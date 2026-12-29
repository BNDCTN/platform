# platform — Three.js + ammo.js game sandbox

A TypeScript playground evolving into a small reusable OOP game engine. Current goal: a flyable F16 (flight sim), then reuse the same engine for a shooter and other small games.

## Commands

- `npm run start-dev` — webpack dev server with HMR (http://localhost:8080)
- `npm run build-dev` / `npm run build-prod` — bundle to `dist/`
- `npm run typecheck` — `tsc --noEmit`
- `npm run lint` — ESLint over `src/`
- No tests yet.

## Architecture

**Read [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) before structural changes.** The target three-layer design (`game → core → libraries`) is implemented:

- `src/core/` — engine: `Engine` (fixed-timestep loop), `Time`, `EventBus`, `World` + `GameObject`, `ObjectPool`, and `core/systems/` (Physics, Input, Assets, Cameras + rigs, Render).
- `src/game/flight/` — the flight demo: `FlightGame`, `F16` + `FlightModel`, `environment/` entities.
- `src/ui/` — reusable presentation only: `DomHost` (canvas host, stats, resize), `VerticalTape`. Game-specific HUDs live in the game (`src/game/flight/ui/FlightHud.ts`).

The pre-refactor code (src/controllers, program.ts, …) lives only in git history.

## Hard rules (apply to all new/changed code)

1. **Dependency direction**: `game/*` imports `core/*`, never the reverse. Games must not be needed to reuse the engine.
2. **No god-object reach-through** (`program.controllers.x.y.z`): inject dependencies via constructor or a narrow `EngineContext`.
3. **Time**: per-frame code takes `dt` in seconds. Physics-affecting logic goes in `fixedUpdate` on the fixed 1/60 accumulator step. Never hardcode `1/60` or create private `THREE.Clock`s in entities.
4. **Entities**: one class per file extending `GameObject`; exactly one rigid body per entity, created via `PhysicsSystem`; entities hold opaque physics handles — raw Ammo calls stay inside `PhysicsSystem`.
5. **Input**: gameplay input listeners live only in `InputSystem`; host chrome (canvas mount, window resize) may listen in `DomHost`. Gameplay code polls named actions (`pitchUp`, `fire`), not key codes.
6. **Disposal**: everything created gets a working `dispose()` — Three geometries/materials, Ammo bodies/shapes (`Ammo.destroy`), event listeners.
7. **Types**: no new `any`. Ammo interop is typed (ammojs-typed or local typings in `typings/`).
8. **Events**: cross-cutting notifications go through the typed `EventBus`; direct method calls only owner→owned.
9. **Imports**: cross-folder imports use the `@/` alias (`@/core/...`, `@/ui/...`); relative `./` only within the same folder. The alias is defined in both tsconfig (`paths`) and webpack (`resolve.alias`) — keep them in sync.
10. **Assets**: models/textures live in `src/assets/` and are imported as URLs (`import f16ModelUrl from "@/assets/models/....fbx"`) — webpack asset/resource emits them content-hashed, a missing file fails the build, unimported files don't ship. Never reference an asset by a hardcoded URL string; `public/` holds only index.html and css. Exception to plan for: a model that loads companion files by relative path (external textures next to an FBX/GLTF) can't be hashed — such packages would go back to `public/` verbatim.

## Known gotchas

- ammo.js objects leak unless `Ammo.destroy`ed; reuse scratch `btVector3`/`btTransform` instead of allocating per frame. Typings for the used subset live in `typings/ammo.d.ts` — extend them there when using new Ammo APIs.
- The F16 FBX is ~128×62×128 **world units** with its origin near the belly line. Spawning entities overlapping another body causes violent solver ejection — keep spawn columns clear (see `F16_SPAWN` comment in `src/game/flight/constants.ts`).
- Physics bodies must be created on an entity's root `object3d` (world == local before spawn), positioned first, unrotated; `PhysicsSystem.syncTransforms` writes world transforms into the object's local ones.
- The convex-hull builder samples vertices and adds per-mesh bounding-box corners so extremes (belly, wingtips) are always covered — don't remove that or the plane sinks into the ground.
- three.js is pinned at 0.121 — examples imports (`three/examples/jsm/...`) and geometry classes (`BoxBufferGeometry` era) change across versions; upgrade only as an isolated change.
- `tsconfig.json` has `"types": []` because ammo.js drags in an ancient broken `@types/node` — don't remove it or ts-loader fails on `ffi.d.ts`.
- r121's examples `Water` silently disables its mirror pass when `renderer.toneMapping` is enabled (black, unlit water). WaterSurface feeds it a Proxy facade that reports `NoToneMapping`; never "fix" this by toggling the real `renderer.toneMapping` per frame — that rebuilds shader programs and drops the frame rate to single digits.
