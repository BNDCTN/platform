# Working with the engine

How the pieces fit, what runs in what order, and the recipe for each kind of thing
you might add. Deliberately abstract: the examples are `Beacon`, `Pickup` and
`Turret`, never the flight game — if a rule here only holds for the F16, it does
not belong here.

For *why* the engine is shaped this way, see [ARCHITECTURE.md](ARCHITECTURE.md).
For the hard rules that apply to every change, see [../CLAUDE.md](../CLAUDE.md).

---

## 1. Who may import whom

```mermaid
graph TD
    idx["index.ts<br/><i>composition root</i>"] --> eng
    idx --> host["ui/DomHost<br/><i>canvas, stats, resize</i>"]
    idx --> game

    subgraph GAME["game/* — one folder per game"]
        game["FlightGame, ShooterGame, …"]
        ent["entities: GameObject subclasses"]
        game --> ent
    end

    subgraph CORE["core/* — game-agnostic"]
        eng["Engine"] --> world["World"]
        eng --> sys["systems/*"]
        eng --> time["Time"]
        eng --> bus["EventBus"]
        world --> go["GameObject"]
        pool["EntityPool"] --> world
    end

    game -.->|"via EngineContext"| eng
    ent -.->|"opaque handles"| sys

    classDef core fill:#1f3a5f,stroke:#4a90d9,color:#fff
    classDef gm fill:#4a2f1f,stroke:#d98a4a,color:#fff
    class eng,world,sys,time,bus,go,pool core
    class game,ent gm
```

**The one direction that matters:** `game/*` imports `core/*`, never the reverse.
If core needs to know something about a game, it is the wrong shape — pass it in
or emit an event instead.

Entities hold **opaque handles** (`PhysicsBody`), never raw library objects. Every
Ammo call lives inside `PhysicsSystem`.

---

## 2. Boot and shutdown

```mermaid
sequenceDiagram
    participant I as index.ts
    participant E as Engine
    participant S as systems
    participant G as Game
    participant W as World

    I->>E: new Engine(options)
    I->>E: resize / attach canvas
    I->>E: start(game)
    E->>S: initialize() — in declaration order
    E->>G: load(ctx)
    G->>W: spawn(entity) …
    Note over E: only now does the frame loop start

    Note over E,W: … frames …

    I->>E: dispose()
    E->>G: dispose(ctx)
    E->>W: dispose() — destroys every entity
    E->>S: dispose() — reverse order
```

Shutdown runs **entities before systems**, which is what lets an entity release a
body while `PhysicsSystem` still exists, or stop an audio node while the context
is still open. Keep it that way.

---

## 3. One frame, in order

```mermaid
flowchart TD
    A["onFrameStart()"] --> B["Time.advance(now)<br/><i>delta clamped at 100 ms</i>"]
    B --> C{"accumulator ≥ 1/60 ?"}
    C -->|yes| D["World.fixedUpdate(1/60)<br/><i>entities apply forces</i>"]
    D --> E["PhysicsSystem.step(1/60)"]
    E --> E1["stepSimulation"] --> E2["syncTransforms<br/><i>body → object3d</i>"] --> E3["emit collision / separation"]
    E3 --> C
    C -->|no| F["World.update(dt)<br/><i>visuals, sound, trails</i>"]
    F --> F1["expire lifetimes"]
    F1 --> G["Game.update(dt, ctx)<br/><i>one-shot input, HUD</i>"]
    G --> H["CameraSystem.update(dt)"]
    H --> I["AudioSystem.update(dt)"]
    I --> I2["RenderSystem.holdFrameRate(frame time)<br/><i>fewer pixels if the last frames were slow</i>"]
    I2 --> J["RenderSystem.render(scene, camera)"]
    J --> K["InputSystem.endFrame()<br/><i>clears press edges + mouse delta</i>"]
    K --> L["onFrameEnd()"]

    style D fill:#1f3a5f,color:#fff
    style E fill:#1f3a5f,color:#fff
    style F fill:#3a2f1f,color:#fff
```

Consequences worth remembering:

| If you… | put it in | because |
|---|---|---|
| apply a force or torque | `fixedUpdate` | it must run once per physics step, not per drawn frame |
| move a mesh, fade a material, drive audio | `update` | it should track real time, not the accumulator |
| read a one-shot key (`wasPressed`) | `update` or `Game.update` | the edge is cleared at `endFrame` |
| move an entity that owns a body | through `PhysicsSystem` | `syncTransforms` overwrites `object3d` every step |

A frame may run **zero** fixed steps (a fast display) or **several** (after a
stall). Never assume one per frame.

---

## 4. An entity's life

```mermaid
stateDiagram-v2
    [*] --> Constructed: new Thing(deps)
    Constructed --> Active: World.spawn() awaits init()
    Constructed --> [*]: init() threw

    Active --> Dormant: World.sleep()
    Dormant --> Active: World.wake()
    Active --> Destroyed: destroy() / lifetime expired
    Dormant --> Destroyed: World.destroy()
    Destroyed --> [*]: dispose()

    note right of Active
        drawn, update + fixedUpdate run
    end note
    note right of Dormant
        out of the scene and the loops.
        Its body is NOT parked for it.
    end note
```

A throwing `init()` is not left half-built: `World.spawn` disposes the entity —
releasing whatever it already acquired — and rethrows. A dormant entity keeps its
rigid body in the simulation unless it parks it itself; see the pooling recipe.

---

## 5. Recipes

### A plain entity

```ts
export default class Beacon extends GameObject {
  private light?: THREE.PointLight;

  constructor(private readonly position: THREE.Vector3) {
    super();
  }

  public init(): void {
    const bulb = new THREE.Mesh(
      this.trackGeometry(new THREE.SphereGeometry(0.3)),
      this.track(new THREE.MeshBasicMaterial({ color: 0xff3524 }))
    );
    this.object3d.add(bulb);
    this.object3d.position.copy(this.position);
  }

  public update(deltaSeconds: number): void {
    // per-frame visuals only
  }
}
```

`track` / `trackGeometry` / `trackTexture` / `trackBody` register a resource for
release. Anything they do not cover — an event subscription, a Web Audio node, a
material a library created for you — you release by hand in a `dispose()`
override that **calls `super.dispose()`**.

Spawn it: `await ctx.world.spawn(new Beacon(somewhere));`

### An entity with a body

```ts
public init(): void {
  const hull = new THREE.Mesh(this.trackGeometry(new THREE.BoxGeometry(2, 2, 2)));
  this.object3d.add(hull);
  this.object3d.position.copy(this.spawnPoint);   // position BEFORE creating the body

  this.body = this.trackBody(
    this.physics,
    this.physics.createBoxBody(this.object3d, { mass: 40, friction: 0.6, entity: this })
  );
}
```

Three constraints the physics layer cannot check for you:

1. Create the body on the entity's **root** `object3d`, while world transform still equals local.
2. **Position first, rotate never** — the body is built unrotated; apply rotation afterwards through physics.
3. Do not spawn overlapping another body, or the solver ejects it violently.

Shapes available: `createBoxBody`, `createCompoundBoxBody`, `createConvexHullBody`,
`createSphereBody`.

`createCompoundBoxBody` takes a list of parts under the root and gives each one
its own box, laid along **that part's own axes**: a crate turned 30° within the
root gets a box turned 30°, not the wider world-aligned box around it. Each box
is measured from the part's mesh vertices, so scale is already in it.
`createBoxBody` still measures one world-aligned box, so its source should sit
square to the world. `createSphereBody(object3d, radiusMeters)` measures nothing:
it is a ball of the stated radius around the object's origin.

A handle moves its body by forces, in newtons and world axes: `applyForce` at
the center, `applyTorque`, and `applyForceAt(force, offsetFromCenter)` for a
push that should also turn the body, such as a wheel under one corner. It
reads motion back with `getLinearVelocity`, `getAngularVelocity` and
`getVelocityAt(offsetFromCenter, target)`, the speed of one point of the body,
which is what a tire or a damper acts against. Each takes the vector to write
into, so a fixed step allocates nothing.

### A ray cast

`physics.raycast(from, to, hit)` finds the nearest surface between two points.
The caller makes the `RayHit` once with `createRayHit()` and passes it in every
time; on a hit it holds the point, the surface normal, the distance from
`from` and the `PhysicsBody` struck.

```ts
private readonly ground = createRayHit();

public fixedUpdate(): void {
  if (this.physics.raycast(this.axle, this.belowAxle, this.ground)) {
    const compression = SUSPENSION_REACH - this.ground.distance;
    // spring and damper forces go on with body.applyForceAt(...)
  }
}
```

Triggers are never struck. A body made with `unseenByRays: true` is not either:
give that to a vehicle whose rays start inside its own hull, or every wheel
finds the chassis first. This is how the F16 stands on its gear: three rays, a
spring and a damper each, and no wheel bodies. It is also how a round that is
too fast for a physics step is tested against the solid world - cast along the
distance it covers in the step.

### A character on foot

A walker is a dynamic box that must never tip over and a camera that rides it.
`lockRotation` freezes the body's turning whatever hits it; `FirstPersonRig`
looks with the mouse and keeps the camera at an eye offset above the body.

```ts
this.body = this.trackBody(
  this.physics,
  this.physics.createBoxBody(
    this.object3d,
    { mass: 80, friction: 0, lockRotation: true, neverSleep: true, entity: this },
    collider   // an invisible box mesh: the body is measured from it alone
  )
);
```

```ts
ctx.cameras.setRig(
  new FirstPersonRig(ctx.input, player.object3d, { eyeOffset, maxLookDownDegrees: 45 })
);
```

Move it in `fixedUpdate` by setting the horizontal velocity from the camera's
facing and leaving the vertical part to gravity. Turn `capturePointer` on so the
mouse looks without a button held. Things to know:

1. Friction 0, or the body hangs on any wall it runs along.
2. The rig pins the eye to the body. A body moves only on fixed steps and a
   drawn frame holds one, two or none of them, so the view advances unevenly
   whenever the display is not at 60 Hz; the engine has no render interpolation.
3. `Game.update` runs **before** `CameraSystem.update`, so the camera it reads is
   the last frame's while the body has already stepped. Anything spawned
   relative to the view (a round at a muzzle) must start from the body, not
   from the camera position.
4. A jump needs to know the walker is standing on something. The shooter asks
   vertical speed: in free fall it changes by `g * dt` every step, so two steps
   running within half of that of zero means something is holding the body up.
   A short `physics.raycast` straight down answers the same question and also
   says what the walker stands on.
5. Latch a one-shot press (`wasPressed`) in `update` and spend it in
   `fixedUpdate`: a frame holds no fixed step, or several.

### A character seen from above

The same upright body, watched by `TopDownRig` and not ridden by it. The rig
looks down from the south at a fixed tilt and never turns, so north (-z) stays at
the top of the screen and the keys can push the body along the world's own axes.

```ts
ctx.cameras.setFieldOfView(35);     // narrow: walls stay near upright across the view
const rig = new TopDownRig(walker.object3d, {
  tiltDegrees: 55,                  // above the horizon; 90 looks straight down
  distanceMeters: 26,
  followLagSeconds: 0.2,
  overview: { center: middleOfTheMap, distanceMeters: 70 },
});
ctx.cameras.setRig(rig);

rig.isShowingOverview = ctx.input.isDown("overview");   // every frame
```

1. `lockRotation` means the collider never turns, whichever way the walker
   faces. Give it a square footprint and turn only a child group that holds the
   model.
2. This rig eases toward its target, which also evens out a body that moves
   only on fixed steps. The first-person rig cannot afford that; this one can,
   because nothing is drawn relative to the camera.
3. `Game.update` still runs before `CameraSystem.update`. A DOM label
   projected through the camera trails the picture by a frame, so put anything
   anchored in the world - a name, a stock gauge - into the scene as a mesh.
   Only something that sits at the screen edge can be DOM.

### An entity built from part tables

A model does not have to be a file. `core/lowpoly/lowPoly.ts` describes one as a
table of `Part`s - a shape, where it sits, its color - and `LowPolyObject` is
the `GameObject` that turns such tables into meshes.

```ts
const LAMP: readonly Part[] = [
  { shape: prism(6, 0.05, 1.2), at: [0, 0.6, 0], color: 0x555555, role: "solid" },
  { shape: ball(0.18), at: [0, 1.3, 0], color: 0xfff2b0, role: "glow" },
];

export default class Lamp extends LowPolyObject {
  public init(): void {
    this.object3d.add(this.assemble(LAMP).root);
  }
}
```

`assemble` merges a table into at most three meshes by role: `solid` parts
are what a collider is measured from, `glow` parts ignore the lights, the rest
is `trim`. `scatter` draws many copies of one table in a single call, each
with its own place, turn, height and tint - and an `orientation`, for a copy
whose up is not the world's y. Colors live in the vertices and
every entity shares one material, `this.paint`, so the tables stay the only
place a model is described. For copies that move every frame, build the
`InstancedMesh` yourself over `mergeParts(table)` and dispose of it in
`dispose()`.

Scatter from `seededRandom(seed)` in `core/seededRandom.ts`, never from
`Math.random()`: a layout that reshuffles on every load cannot be tuned or
checked against a screenshot. `between(random, low, high)` draws from a range.

### A trigger volume

A trigger reports overlaps and pushes nothing. Bullet skips static-static pairs,
so a trigger only ever sees bodies **with mass**.

```ts
this.physics.createBoxBody(this.object3d, { trigger: true, entity: this });
```

```ts
// listen in the game, not the entity, if more than one thing cares
ctx.events.on("collision", ({ a, b }) => { /* entered */ });
ctx.events.on("separation", ({ a, b }) => { /* left */ });
```

Both events carry `PhysicsBody` pairs; `body.entity` is the back-reference to
whoever owns it. `collision` fires once when a pair starts touching, not every
step it stays in contact.

A handler may park a body (`setBodyEnabled(body, false)`, a pool `release`). The
step's collisions are gathered first and delivered once the walk over Bullet's
contacts is over, so doing that loses nobody else's event. What it does end is
the rest of that body's step: a collision still waiting that names a body
parked or removed by an earlier handler is dropped, and no `separation` follows
for it. A round that touched two things in one step therefore reports the first
and is never handed to a handler after it retired.

Destroying is different. It no longer upsets the walk either, but every other
listener of the same event is still about to receive that body, freed. Note
the entity and destroy it from the update pass, as the next recipe does.

### A damageable entity

`Health` is a component an entity owns, not a base class it extends — so an
entity can carry two of them (shield and hull) or none at all.

```ts
export default class Turret extends GameObject {
  public readonly health = new Health(3);

  /** True only on the blow that killed it, so a caller reacts exactly once. */
  public takeHit(damage: number): boolean {
    const destroyed = this.health.damage(damage);
    this.tintByCondition(this.health.fraction);
    return destroyed;
  }
}
```

Destroy the wreck from the **update pass**, not from the collision handler: the
same event is still on its way to every other listener, and they would be
handed a body that has already been freed.

```ts
private onCollision = ({ a, b }: CollisionEvent): void => {
  const victim = entityOf(a, Turret) ?? entityOf(b, Turret);
  if (victim?.takeHit(1)) {
    this.wrecked.push(victim);          // ctx.world.destroy(…) next frame
  }
};
```

### A pooled entity (projectiles)

Pooling exists so firing costs no allocation **and no rigid-body construction**.
The entity must implement `Recyclable`, and — this is the part that bites — it
must park its own body, because `World` holds opaque handles and cannot reach it.

```ts
class Bullet extends GameObject implements Recyclable {
  public recycle(): void {
    this.physics.setBodyEnabled(this.body, true);
    this.physics.resetBody(this.body, this.muzzle);
  }

  public retire(): void {
    this.physics.setBodyEnabled(this.body, false);
  }
}
```

```ts
const bullets = new EntityPool(ctx.world, () => new Bullet(ctx.physics));
await bullets.grow(32);              // build up front, never mid-frame

const shot = bullets.acquire(3);     // 3 s, then it returns HERE, not destroyed
if (!shot) { /* pool empty — grow it or decline the shot */ }
```

`acquire` is synchronous on purpose: an empty pool declines rather than stalling.

Note the split: `recycle()` takes no arguments, because the pool hands the entity
back before the caller can say where it should go. Anything gameplay-specific —
where it starts, how fast it leaves — is a method of your own, called after
`acquire` returns.

**Fast projectiles need `continuousCollision`.** A round covering more than its
target's thickness in one 1/60 step would otherwise pass straight through. Bullet
sweeps it instead, and those swept contacts do reach `collision` normally.

### A lifetime without a pool

```ts
await ctx.world.spawn(new Debris(), { lifetime: { seconds: 4 } });
```

Expiry destroys by default. `lifetime.onExpire` overrides that — which is exactly
how `EntityPool` reclaims its own.

### An input action

Bindings live in **contexts**; only active ones answer, so two modes may claim the
same physical keys without a flag deciding who meant it.

```ts
const CONTEXTS = {
  global:  { pause: ["Escape"] },
  driving: { accelerate: ["KeyW"] },
  walking: { forward:    ["KeyW"] },
};

Object.entries(CONTEXTS).forEach(([name, b]) => ctx.input.defineContext(name, b));
ctx.input.useContexts("global", "driving");   // replaces the active set
```

```ts
input.isDown("accelerate")               // held
input.axis("accelerate", "brake")        // +1 / 0 / -1
input.wasPressed("pause")                // only the frame it went down
input.hasContext("driving")              // "is anyone at the controls?"
```

An action that is not bound in any active context simply reads as released. Use
that instead of a boolean somewhere that disables a subsystem.

Mouse buttons bind like keys, through `MouseButtons` (`fire: [MouseButtons.left]`),
and answer only for presses on the pointer surface.

A menu drawn over the view covers that surface, so a click on it would be lost.
Hand its root to `input.addClickablePanel(element)` (and to
`removeClickablePanel` in `dispose`): presses on it then raise the same button
actions, without starting a look or taking the cursor. The menu still owns no
listener. It polls `input.wasPressed("click")` and asks the DOM which option the
cursor is on with `option.matches(":hover")`, the same way it polls its keys.

The mouse looks in one of two ways, chosen with `input.capturePointer(...)`:

| | looks while | buttons | for |
|---|---|---|---|
| off (default) | the left button is held | left is spent on dragging | a view you glance around |
| on | the cursor is captured | all free to bind | first person |

With capture on, a click on the pointer surface takes the cursor and Escape gives
it back; `input.isPointerCaptured` says which, so a HUD can tell the player to
click. The click that takes the cursor is not reported as a press, and losing the
cursor releases every held mouse button. A game that turns capture on turns it
off again in `dispose`.

### A new engine event

1. Add the payload and key to `core/events.ts`.
2. Emit from the system that owns the fact.
3. Subscribers keep the returned unsubscribe and call it in `dispose`.

```ts
const off = ctx.events.on("collision", handler);
// later
off();
```

Events are for cross-cutting notifications. Owner → owned stays a direct call.

### A world that is a ball

Gravity is a setting of `PhysicsSystem`, and it comes in two kinds:

```ts
ctx.physics.setGravity(new THREE.Vector3(0, -9.81, 0));   // a world with a floor
ctx.physics.setCentralGravity(planetCenter, 9.81);        // a world that is a planet
```

Under central gravity everything with mass falls toward one point, with the
same strength at any distance. The ground is then a static
`createSphereBody` at that point. Either call replaces the other.

Nothing else in the engine assumes which way is up, but three things default
to the world's y and have to be told:

1. `ChaseRig.up` is the top of the picture. Write the local up into it every
   frame, or the horizon tilts as the target goes around the planet.
2. `Placement.orientation` stands a scattered copy up along another axis;
   `turnDegrees` then turns it about that axis.
3. A body is still created unrotated. An entity that stands on the side of the
   planet keeps its root unturned and turns the model inside it.

`FreeFlyRig`, `FirstPersonRig` and `TopDownRig` still take the world's y for up.

The flight game is the worked example: `game/flight/planet.ts` holds the
radius, the local up, the altitude and the chart its scenery is placed by.

### A sky that is shaded once

A backdrop whose shader is costly and whose picture never changes - an
atmosphere with a fixed sun - should not be run for every pixel of every
frame. Put it alone in a `THREE.Scene` and photograph it:

```ts
this.baked = this.renderer.bakeSurroundings(atmosphere, 512);
scene.background = this.baked.texture;
```

`RenderSystem.bakeSurroundings` draws that scene once in six directions into a
half-float cube map, so a sun stays brighter than white and tone mapping still
applies. The entity owns the result and disposes of it. Reflections that read
`scene.background` get the same picture for free.

### A frame rate that holds

Nothing to write: the engine does it. `ResolutionGovernor` watches how long
frames really take (`Time.frameSeconds`, the uncapped twin of `deltaSeconds`)
and, when they run slower than 50 a second, has `RenderSystem` draw fewer
pixels and let the browser stretch the picture - down to half the page's
pixels along each axis. It comes back up a step at a time once the pace has
held for a few seconds, and a step that could not be held is not tried again
for a while. `renderer.resolutionScale` says where it stands.

It works because a scene too heavy for a graphics card is nearly always too
heavy *per pixel*. Three things a game can do about the cost of a pixel:

- **Multisampling** is decided before the renderer exists, so it is an engine
  option, stated next to the game in `index.ts`:
  `{ load: () => import("@/game/flight/FlightGame"), engine: { render: { antialias: false } } }`.
  On an integrated card it was the costliest single thing in the flight game's
  frame; leave it on for a scene that is mostly small objects with hard edges.
- **Shadows cost every lit pixel**, not only the shadowed ones: once any light
  casts shadows, three builds a filtered shadow lookup into every lit shader
  in the scene. A light whose shadows cannot be seen from where the camera is
  should stop casting them (the flight game's sun does, away from the deck).
- Switching that changes what the shaders are built around, and the first
  frame after would stall while they are rebuilt. Build both states while
  loading: set one, call `renderer.precompile(scene, camera)`, set the other,
  call it again.

### A new system

Extend `System`, add it as a field on `Engine`, list it in the `systems` array
(initialize/dispose order follows that array), expose it on `EngineContext`, and
call its `update` from `Engine.frame` at the point in [§3](#3-one-frame-in-order)
where it belongs.

### A new game

Implement `Game` (`load` / `update?` / `dispose`) and add it to the `GAMES_BY_PATH` table
in `index.ts`, with any `EngineOptions` it needs settled before the engine exists.
The key in that table is the game's address - `shooter` is served at `/shooter` -
and the game is imported on demand, so it must be its file's default export and
take no constructor arguments. List the address in `public/_redirects` as well,
or the host has no page there. `Game.load` receives the `EngineContext` — that is the only door into
the engine. Spawn essentials with a failure that aborts, and decoration with a
failure that only logs.

The engine has no pause and no scene switching. A game that needs either does
it itself: stop advancing its own state and swap the active input contexts to
pause, destroy and respawn its own entities to start a level again. Menus are
input too - bind their choices as actions in a context of their own, since a
clickable button would need a listener outside `InputSystem`.

---

## 6. Invariants

- One entity per file, one rigid body per entity.
- No `any`. Ammo is typed in `typings/ammo.d.ts`; extend it there.
- Everything is SI: meters, kilograms, newtons, seconds. Never introduce a scale factor.
- Cross-folder imports use `@/`; relative `./` only within a folder.
- Never `addEventListener` outside `InputSystem` / `DomHost`.

---

## 7. Keeping this file honest

A guide that drifts is worse than none, so the drift is checked mechanically:

```
npm run docs:check
```

It fails when a file under `src/core/` or an `EngineEvents` key is not mentioned
in this guide or in ARCHITECTURE.md. That catches the common rot — something
added or renamed in the engine while the docs stay behind. It cannot tell you a
*description* went stale, so when you change what a piece does, fix the sentence
too.
