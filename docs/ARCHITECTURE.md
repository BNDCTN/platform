# Architecture: Analysis & Improvement Plan

Three.js + ammo.js sandbox → reusable OOP mini game framework (flight sim now, shooter and other small games later).

> **Status (2026-08-22): Phases 0–5 are implemented.** The layout in §2 is the live code; §1 describes the pre-refactor state (preserved in `_legacy/`). Verified in-browser: the F16 takes off at ~112 speed, climbs under stick input, chase camera follows, 60 FPS. Remaining: Phase 6 (three.js upgrade / Vite / Rapier) and the actual `game/shooter/`. The webpack stack was already bumped to current v5 (old webpack 5.2 could not run on modern Node).

---

## 1. Current state (as of develop/flight)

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
├─ core/                      # ENGINE (game-agnostic, reusable)
│  ├─ Engine.ts               # composition root; owns systems + world; runs the loop
│  ├─ Time.ts                 # real delta, elapsed, fixed-step accumulator
│  ├─ EventBus.ts             # typed pub/sub (replaces wildemitter wrapper)
│  ├─ GameObject.ts           # abstract entity: init/update/fixedUpdate/dispose
│  ├─ World.ts                # entity registry: spawn(), destroy(), update fan-out
│  └─ systems/
│     ├─ System.ts            # abstract lifecycle (initialize/update/dispose)
│     ├─ RenderSystem.ts      # renderer, resize, render(scene, activeCamera)
│     ├─ PhysicsSystem.ts     # Ammo world, body factory, fixed-step, transform sync,
│     │                       #   collision-event dispatch, Ammo memory discipline
│     ├─ InputSystem.ts       # single listener set; key/mouse state + action mapping
│     ├─ AssetSystem.ts       # cached async loaders: FBX, texture, HDR
│     └─ CameraSystem.ts      # camera rigs: FreeFlyRig, ChaseRig, OrbitRig
├─ game/                      # GAMES (engine consumers)
│  ├─ flight/
│  │  ├─ FlightGame.ts        # scene composition: environment + player + camera rig
│  │  ├─ F16.ts               # GameObject: model + ONE rigid body + FlightModel
│  │  ├─ FlightModel.ts       # thrust/lift/drag/control torques (pure logic, testable)
│  │  └─ environment/         # Platform, WaterSurface, Sky, Mountains, Fan — one file each
│  └─ shooter/                # (future) reuses core/ wholesale
├─ ui/                        # HUD, dat.GUI panels, sight overlay
└─ index.ts                   # picks a Game, hands it to Engine
```

### Key design decisions

- **Systems get explicit dependencies, not `Program`.** Constructor injection (e.g. `RenderSystem(canvasHost)`, `new F16(assets, physics)`) or a narrow `EngineContext { physics, assets, input, events, world }` interface. Nothing reaches through a god object; init order is explicit in `Engine`.
- **GameObject owns its parts.** An entity creates/loads its `THREE.Object3D`, requests its rigid body from `PhysicsSystem` (which returns a handle and keeps the sync link), and implements `update(dt)` / `fixedUpdate(dt)`. `World` fans lifecycle out; systems never know concrete entity types.
- **Two-rate loop.** `Engine` computes real `dt`, clamps it (e.g. ≤ 100 ms), accumulates into fixed 1/60 steps for `physicsSystem` + `fixedUpdate`, then runs variable-rate `update(dt)` and renders. Deterministic physics, refresh-rate independent.
- **Typed events.** `EventBus` with an event-map interface (`interface Events { collision: CollisionEvent; entitySpawned: GameObject; … }`) — per-instance, no global emitter, correct `off()`.
- **Collision events** are first-class: `PhysicsSystem` walks contact manifolds each fixed step and emits `collision` with the two entities involved. This is the hook the shooter needs (projectile hits) and costs little now.
- **One body per entity.** The F16 gets a single `btCompoundShape` (or a simple convex hull / box approximation — for gameplay a coarse shape is better than per-mesh triangle shapes). Flight = forces/torques on that body: thrust along forward, lift ∝ speed², drag, torques from control input.
- **Ammo hygiene.** Reusable scratch `btVector3`/`btTransform` in PhysicsSystem; every `create*` documents ownership; `dispose()` actually destroys bodies/shapes; use `ammojs-typed` (or minimal hand-written `.d.ts`) to eliminate `any`.
- **Input as actions.** `InputSystem` tracks raw state and exposes named actions (`pitchUp`, `throttle`, `fire`) bound to keys/mouse — games rebind without touching entities; rigs and entities poll actions, they don't add listeners.

---

## 3. Improvement plan (phased, each phase leaves the app running)

### Phase 0 — Housekeeping (small, do first)
- Remove react / react-dom / react-hot-loader / @hot-loader, `@types/react*`, `@babel/preset-react`; drop `jsx` from tsconfig.
- Replace tslint with ESLint (+ @typescript-eslint, prettier).
- Install `stats.js` from npm instead of CDN injection; delete `includeScript`.
- Delete commented-out code (CameraController shell, F16 dead listeners), stray `console.error`.
- Fix gravity: use a named constant (`GRAVITY = -9.81 * SCALE`), delete or use `consts.g`.

### Phase 1 — Correct game loop & time
- Add `core/Time.ts`; `Program.animate` computes real clamped `dt`.
- Fixed-timestep accumulator for physics: `stepSimulation(fixedDt, maxSubSteps, fixedDt)`; pass `dt` to everything else (water, mixer via shared time — remove SceneController's private Clock).

### Phase 2 — Decouple: controllers → systems
- Introduce `System` base and `EngineContext`; convert each controller, removing every `program.controllers.…` reach-through.
- Replace EventEmitter with typed per-instance `EventBus`; fix `off`.
- Rename `Program` → `Engine`; `ViewManager` shrinks to DOM host glue.

### Phase 3 — Entity layer
- Add `GameObject` + `World`; add `AssetSystem` (cached, promise-based) and `InputSystem` (action mapping).
- Migrate SceneController content into `game/flight/environment/` entities (Platform, WaterSurface, Sky, Mountains, Fan, demo cubes). SceneController dissolves; `FlightGame` composes the scene.
- Type the Ammo layer (`ammojs-typed` or local typings); implement real `dispose()` chain.

### Phase 4 — Make the plane fly ✈ (the payoff)
- F16 becomes a `GameObject` with **one** rigid body (compound/convex shape), `DISABLE_DEACTIVATION`, sensible mass.
- `FlightModel.fixedUpdate`: throttle → thrust, speed² lift, drag, angular damping; input actions → pitch/roll/yaw torques. Start arcade-simple, tune with dat.GUI sliders.
- `ChaseRig` in CameraSystem: camera follows behind/above the plane with smoothing (replaces parenting the camera into the model group).
- Collision events wired (crash into platform/water → event).

### Phase 5 — Game framework polish (shooter-ready)
- `Game` interface (`load/start/update/dispose`) + scene switching in Engine.
- Projectile support: entity pooling in `World`, spawn/despawn without allocation spikes, TTL.
- Hit detection via collision events + `userData.entity` back-references; simple `Health` mixin/component.
- HUD layer in `ui/` (crosshair already exists as `.sight`).
- Then: `game/shooter/` as the second consumer proving the engine is reusable.

### Optional Phase 6 — Modernization
- Upgrade three.js to a current release (breaking changes in Water/loaders/color management — do as an isolated PR); consider Vite instead of webpack; consider Rapier as a future physics alternative (typed, maintained, WASM) behind the PhysicsSystem interface.

---

## 4. Rules for extension (enforced conventions)

1. Dependency direction: `game/*` may import `core/*`; `core/*` never imports `game/*`.
2. No god-object access: a class receives what it needs via constructor/context — never a global `program`/`engine` reach-through.
3. One entity = one file = one class extending `GameObject`; one rigid body per entity, created through `PhysicsSystem`.
4. All per-frame logic receives `dt` (seconds). Never read clocks or hardcode `1/60` inside entities. Physics-affecting logic goes in `fixedUpdate`.
5. All input goes through `InputSystem` actions — no `addEventListener` outside `InputSystem`/`ViewManager`.
6. Everything created must be disposable: implement `dispose()` (Three geometries/materials, Ammo bodies/shapes, listeners) and call it from the owner.
7. No `any` for new code; Ammo interactions stay inside `PhysicsSystem` — entities hold opaque handles.
8. Cross-cutting notifications use the typed `EventBus`; direct calls for owner→owned, events for everything else.
