# Architecture: Analysis & Improvement Plan

Three.js + ammo.js sandbox → reusable OOP mini game framework (flight sim now, shooter and other small games later).

> This document is the *why*: the analysis, the target shape and the plan.
> For *how* to work with the result - what runs when, and the recipe for adding a
> component - see [ENGINE_GUIDE.md](ENGINE_GUIDE.md).

> **Status (2026-08-25): Phases 0–5 are complete bar scene switching.** The layout in §2 is the live code; §1 describes the pre-refactor state, which now survives only in git history. Verified in-browser: the F16 takes off from the carrier deck, climbs under stick input, the chase camera follows, respawn and the camera contexts behave, ~60 FPS. Rotation speed is not measured but calibrated - `FlightModel` derives its lift slope so the aircraft leaves the ground at the published 69 m/s.
>
> `game/shooter/` exists and is the second consumer the plan was aiming for: it uses `EntityPool` for its rounds, `Health` on its targets, collision events for hits and its own input contexts, and it shares the engine with the flight game unchanged. What Phase 5 still owes is switching between them at runtime - today `index.ts` picks one at boot from `?game=`. Of Phase 6, three.js is current (0.185) on TypeScript 5; Vite and Rapier remain untaken. The world is SI throughout: one unit is one metre, mass is kilograms, force is newtons.

---

## 1. The state this plan started from (pre-refactor, kept for context)

> None of the code below still exists; it survives in git history before `d02419e`.
> Everything in this section is the diagnosis that motivated §2 and §3.

### Structure

```
src/
├─ index.ts                  # entry: new Program().main()
├─ program.ts                # Program: owns loop (rAF), ViewManager, Controllers
├─ ViewManager.ts            # DOM glue: body events, stats.js (from CDN), sight overlay
├─ controllers/
│  ├─ Controllers.ts         # aggregates & iterates controllers (initialize/update/dispose)
│  ├─ base/BaseController.ts # empty lifecycle base class
│  ├─ physics/PhysicsController.ts   # Ammo world, body factories, transform sync
│  ├─ scene/SceneController.ts       # scene + ALL content: sky, water, platform, fan, F16…
│  ├─ renderer/RenderController.ts   # WebGLRenderer + dat.GUI
│  ├─ camera/CameraController.ts     # thin wrapper over CameraControl
│  │  └─ controls/CameraControl.ts, SphereControl.ts  # free-fly camera + own input listeners
│  └─ lighting/LightingController.ts
├─ units/F16.ts              # plane: FBX load, (commented) input, impulse movement
├─ events/                   # WildEmitter wrapper + Program events
└─ utils/                    # consts (unused g), singleton decorator, empty helpers
```

### What is good (keep)

- **Controller lifecycle pattern** (`initialize/update/dispose` iterated by an aggregator) — this is the seed of a proper Systems layer.
- **Separation by concern at the top level** (physics / render / camera / scene / lighting) is the right instinct.
- **`units/F16.ts`** — the beginning of an entity concept, separate from controllers.
- TypeScript `strict` mode is on; webpack + dev server work.

### Problems (ranked by impact)

1. **The plane cannot fly — physics setup is wrong for it.**
   `SceneController` traverses the F16 group and creates **one dynamic rigid body per child mesh** (mass 1 each), so the model isn't a single physical object. Meanwhile `F16.update()` reads `this.group.userData.physicsBody`, which is **never set** (bodies land on child meshes), so movement code is a no-op. Input listeners in F16 are commented out. → The plane needs **one** body (compound or convex-hull shape) owned by the entity.

2. **Broken time step.** `Program.animate` passes the rAF **absolute timestamp** (ms since page load) to every controller; `PhysicsController` feeds it into `stepSimulation(deltaTime, 1)` as if it were a delta. It only "works" because `maxSubSteps=1` clamps every frame to one fixed 1/60 step — physics speed is tied to display refresh rate. No shared delta; `SceneController` keeps its own `THREE.Clock`; water hardcodes `1/60`.

3. **God-object coupling.** Every controller receives the whole `Program` and reaches through `program.controllers.xController.…` (e.g. SceneController → cameraController.cameraControl.camera, physicsController; RenderController → sceneController/cameraController; LightingController → sceneController.scene). Implicit initialization-order dependencies, impossible to test or reuse in isolation.

4. **No entity/game-object layer.** `SceneController` mixes world content creation, asset loading, per-frame updates of unrelated things (water, hitboxes, animation mixer, F16). Adding a shooter would mean growing this file indefinitely.

5. **Input is scattered.** `CameraControl` registers its own `window` listeners; F16 had its own (commented); `ViewManager` handles clicks. No central input state, no action mapping, no way to switch contexts (menu vs. gameplay), listeners are never removed.

6. **Type-safety is opted out of.** `any` for everything Ammo, `cameraControl: any`, `stats: any`. The Ammo API is stringly and error-prone precisely where types help most.

7. **Event system is broken/misleading.** `EventEmitter` instances all delegate to a **single module-level WildEmitter** (shared global state); `off()` actually calls `once()`; `createEvents` returns `{}` type so `Events.Update` isn't typed; stray `console.error(Events)`.

8. **Resource & memory discipline.** Ammo objects (`btVector3`, transforms, shapes) are created per call and never destroyed (except in the triangle-mesh path); `dispose()` is empty everywhere; stats.js is loaded from an external CDN at runtime.

9. **Dead weight.** react/react-dom/react-hot-loader are unused; `tslint` is deprecated; `consts.g` unused while gravity is a magic `-75`; CameraController is a shell of commented code; three@0.121 (2020) is very old.

---

## 2. Target architecture

Three layers with a strict dependency direction — **game → engine → libraries** — so new games reuse the engine untouched:

```
src/
├─ index.ts                   # picks a Game, hands it to Engine
├─ core/                      # ENGINE (game-agnostic, reusable)
│  ├─ Engine.ts               # composition root; owns systems + world; runs the loop
│  ├─ EngineContext.ts        # the narrow interface a Game is handed
│  ├─ Game.ts                 # load / update / dispose contract
│  ├─ Time.ts                 # real delta, elapsed, fixed-step accumulator
│  ├─ EventBus.ts             # typed pub/sub, per-instance
│  ├─ events.ts               # the engine event map
│  ├─ GameObject.ts           # abstract entity: lifecycle + resource tracking
│  ├─ World.ts                # entity registry: spawn/sleep/wake/destroy, lifetimes
│  ├─ EntityPool.ts           # parks spent entities so firing one allocates nothing
│  ├─ Health.ts               # hit points as a component, not a base class
│  └─ systems/
│     ├─ System.ts            # abstract lifecycle (initialize/update/dispose)
│     ├─ RenderSystem.ts      # renderer, resize, tone mapping, render(scene, camera)
│     ├─ PhysicsSystem.ts     # Ammo world, body factory, fixed step, transform sync,
│     │                       #   collision/separation dispatch, triggers, reset, park
│     ├─ PhysicsBody.ts       # opaque handle; raw Ammo never leaves the system
│     ├─ shapes.ts            # box / compound / convex-hull builders
│     ├─ InputSystem.ts       # single listener set; keys and mouse buttons resolved through contexts
│     ├─ AssetSystem.ts       # cached async loaders: FBX, texture, HDR; model instancing
│     ├─ AudioSystem.ts       # Web Audio root; resumes past the autoplay block
│     ├─ CameraSystem.ts      # one camera, swappable rigs, clip planes
│     └─ rigs/                # CameraRig contract + ChaseRig, FreeFlyRig, FirstPersonRig
├─ game/                      # GAMES (engine consumers)
│  ├─ flight/
│  │  ├─ FlightGame.ts        # scene composition: environment + player + camera + HUD
│  │  ├─ F16.ts               # GameObject: model + ONE rigid body + FlightModel
│  │  ├─ FlightModel.ts       # thrust/lift/drag/control torques (pure logic, testable)
│  │  ├─ JetEngineSound.ts    # synthesised engine: spool note, roar, hiss, airframe rush
│  │  ├─ Contrails.ts         # wingtip vapour; one ContrailRibbon per origin
│  │  ├─ constants.ts         # input contexts, spawn point, gravity, crate wall
│  │  ├─ deckLayout.ts        # carrier geometry measured off the FBX
│  │  ├─ units.ts             # SI helpers
│  │  ├─ environment/         # Carrier, WaterSurface, Sky, Lights, WindTurbine, Crate
│  │  └─ ui/FlightHud.ts      # game-specific HUD
│  └─ shooter/                # second consumer: arena, pooled rounds, damageable targets
│     ├─ ShooterGame.ts      # arena + targets + projectile pool + scoring
│     ├─ LowPolyObject.ts    # GameObject whose looks are part tables: `assemble` one, `scatter` many
│     ├─ Arena.ts            # meadow, palisade and light over one compound body
│     ├─ Scenery.ts          # everything without a body: forest, mountains, clouds, flowers
│     ├─ Cover.ts            # boulders, bales and crates that stop a round, as one static body
│     ├─ Target.ts           # a critter that owns a Health, flinches and reddens as it takes hits
│     ├─ Player.ts           # the walker: one upright body, runs along the view, jumps
│     ├─ Blaster.ts          # view model parented to the camera; recoil, muzzle flash
│     ├─ Projectile.ts       # Recyclable: the pool parks it, `launch` aims it
│     ├─ constants.ts        # input contexts, arena size, ballistics, target grid
│     ├─ seededRandom.ts     # repeatable layout for the scattered scenery
│     ├─ models/             # part tables (robot, duck, cactus, pig, blaster, scenery) + the merger
│     └─ ui/ShooterHud.ts    # crosshair with bloom and hit marker, readout, banner
└─ ui/                        # reusable presentation only: DomHost, VerticalTape
```

### Key design decisions

- **Systems get explicit dependencies, not `Program`.** Constructor injection (e.g. `new F16(physics, assets, input, audio)`) or the narrow `EngineContext { world, time, events, physics, assets, input, cameras, renderer, audio }` interface. Nothing reaches through a god object; init order is explicit in `Engine`.
- **GameObject owns its parts.** An entity creates/loads its `THREE.Object3D`, requests its rigid body from `PhysicsSystem` (which returns a handle and keeps the sync link), and implements `update(dt)` / `fixedUpdate(dt)`. `World` fans lifecycle out; systems never know concrete entity types.
- **Two-rate loop.** `Engine` computes real `dt`, clamps it at 100 ms, accumulates into fixed 1/60 steps for `physicsSystem` + `fixedUpdate`, then runs variable-rate `update(dt)` and renders. Deterministic physics, refresh-rate independent.
- **Typed events.** `EventBus` over an event map (`{ collision: CollisionEvent; separation: CollisionEvent }`) — per-instance, no global emitter, correct `off()`.
- **Contact events** are first-class: `PhysicsSystem` walks contact manifolds each fixed step and emits `collision` when a pair starts touching and `separation` when it stops, carrying the two bodies and their `entity` back-references. Collisions are delivered only after the walk, because a handler that parks or removes a body makes Bullet reorder the manifold list being walked. This is the hook the shooter needs (projectile hits) and the one a trigger volume reports through.
- **One body per entity.** The F16 gets a single convex hull (a coarse shape beats per-mesh triangle shapes for gameplay; the carrier uses a compound of boxes). Flight = forces/torques on that body: thrust along forward, lift proportional to forward airspeed squared **and** to the sine of the angle of attack, parasitic plus induced drag, torques from control input scaled by dynamic pressure. Load factor is therefore a consequence of how the aircraft is flown, not of a key being held.
- **Ammo hygiene.** Reusable scratch `btVector3`/`btTransform` in PhysicsSystem; every `create*` documents ownership; `dispose()` actually destroys bodies/shapes; the used subset of the Ammo API is typed by hand in `typings/ammo.d.ts`, so no `any` leaks out.
- **Input as actions, grouped into contexts.** `InputSystem` tracks raw state and exposes named actions (`pitchUp`, `throttle`, `fire`); bindings live in named contexts and only the active ones answer, so flying and spectating can claim the same WASD keys without a flag arbitrating between them. Rigs and entities poll actions, they don't add listeners. Mouse look is drag-to-look by default; a first-person game opts into pointer capture (`capturePointer`), which frees the buttons to be bound like keys.
- **Triggers and lifetimes.** A body may be declared a trigger: overlaps are reported through `collision`/`separation`, nothing is pushed. `World` can expire an entity after a set time, and `EntityPool` redirects that expiry into itself so projectiles are recycled rather than rebuilt.

---

## 3. Improvement plan (phased, each phase leaves the app running)

### Phase 0 — Housekeeping ✅
- Remove react / react-dom / react-hot-loader / @hot-loader, `@types/react*`, `@babel/preset-react`; drop `jsx` from tsconfig.
- Replace tslint with ESLint (+ @typescript-eslint, prettier).
- Install `stats.js` from npm instead of CDN injection; delete `includeScript`.
- Delete commented-out code (CameraController shell, F16 dead listeners), stray `console.error`.
- Fix gravity: use a named constant (`GRAVITY = -9.81 * SCALE`), delete or use `consts.g`.

### Phase 1 — Correct game loop & time ✅
- Add `core/Time.ts`; `Program.animate` computes real clamped `dt`.
- Fixed-timestep accumulator for physics: `stepSimulation(fixedDt, maxSubSteps, fixedDt)`; pass `dt` to everything else (water, mixer via shared time — remove SceneController's private Clock).

### Phase 2 — Decouple: controllers → systems ✅
- Introduce `System` base and `EngineContext`; convert each controller, removing every `program.controllers.…` reach-through.
- Replace EventEmitter with typed per-instance `EventBus`; fix `off`.
- Rename `Program` → `Engine`; `ViewManager` shrinks to DOM host glue.

### Phase 3 — Entity layer ✅
- Add `GameObject` + `World`; add `AssetSystem` (cached, promise-based) and `InputSystem` (action mapping).
- Migrate SceneController content into `game/flight/environment/` entities (Platform, WaterSurface, Sky, Mountains, Fan, demo cubes). SceneController dissolves; `FlightGame` composes the scene.
- Type the Ammo layer (`ammojs-typed` or local typings); implement real `dispose()` chain.

### Phase 4 — Make the plane fly ✈ ✅
- F16 becomes a `GameObject` with **one** rigid body (compound/convex shape), `DISABLE_DEACTIVATION`, sensible mass.
- `FlightModel.fixedUpdate`: throttle → thrust, speed² lift, drag, angular damping; input actions → pitch/roll/yaw torques. Start arcade-simple, tune with dat.GUI sliders.
- `ChaseRig` in CameraSystem: camera follows behind/above the plane with smoothing (replaces parenting the camera into the model group).
- Collision events wired (crash into platform/water → event).

### Phase 5 — Game framework polish (shooter-ready) — all but scene switching
- `Game` interface (`load/start/update/dispose`) ✅ + scene switching in Engine ❌ (still boot-time only).
- Projectile support: entity pooling in `World`, spawn/despawn without allocation spikes, TTL.
- Hit detection via collision events + the `entity` back-reference on `PhysicsBody`; `Health` as a component an entity owns. ✅
- HUD layer in `ui/` (crosshair already exists as `.sight`).
- Then: `game/shooter/` as the second consumer proving the engine is reusable. ✅

### Optional Phase 6 — Modernization
- three.js is current (0.185, TypeScript 5) as of 2026-08-23.
- Consider Vite instead of webpack; consider Rapier as a future physics alternative (typed, maintained, WASM) behind the PhysicsSystem interface.

---

## 4. Rules for extension (enforced conventions)

> `CLAUDE.md` carries the full, current list and wins on any disagreement; these are the architectural subset.

1. Dependency direction: `game/*` may import `core/*`; `core/*` never imports `game/*`.
2. No god-object access: a class receives what it needs via constructor/context — never a global `program`/`engine` reach-through.
3. One entity = one file = one class extending `GameObject`; one rigid body per entity, created through `PhysicsSystem`.
4. All per-frame logic receives `dt` (seconds). Never read clocks or hardcode `1/60` inside entities. Physics-affecting logic goes in `fixedUpdate`.
5. All input goes through `InputSystem` actions, grouped into contexts — no `addEventListener` outside `InputSystem`/`DomHost`.
6. Everything created must be disposable: implement `dispose()` (Three geometries/materials, Ammo bodies/shapes, listeners) and call it from the owner.
7. No `any` for new code; Ammo interactions stay inside `PhysicsSystem` — entities hold opaque handles.
8. Cross-cutting notifications use the typed `EventBus`; direct calls for owner→owned, events for everything else.
