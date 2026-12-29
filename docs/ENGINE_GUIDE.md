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

    I->>E: new Engine()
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
    I --> J["RenderSystem.render(scene, camera)"]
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

Shapes available: `createBoxBody`, `createCompoundBoxBody`, `createConvexHullBody`.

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

### A new system

Extend `System`, add it as a field on `Engine`, list it in the `systems` array
(initialize/dispose order follows that array), expose it on `EngineContext`, and
call its `update` from `Engine.frame` at the point in [§3](#3-one-frame-in-order)
where it belongs.

### A new game

Implement `Game` (`load` / `update?` / `dispose`) and hand it to `engine.start()`
in `index.ts`. `load` receives the `EngineContext` — that is the only door into
the engine. Spawn essentials with a failure that aborts, and decoration with a
failure that only logs.

---

## 6. Invariants

- One entity per file, one rigid body per entity.
- No `any`. Ammo is typed in `typings/ammo.d.ts`; extend it there.
- Everything is SI: metres, kilograms, newtons, seconds. Never introduce a scale factor.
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
