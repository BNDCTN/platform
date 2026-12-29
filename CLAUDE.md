# platform — Three.js + ammo.js game sandbox

A TypeScript playground evolving into a small reusable OOP game engine. Current goal: a flyable F16 (flight sim), then reuse the same engine for a shooter and other small games.

## Commands

- `npm run start-dev` — webpack dev server, live reload (http://localhost:8080)
- `npm run build-dev` / `npm run build-prod` — bundle to `dist/`
- `npm run typecheck` — `tsc --noEmit`
- `npm run lint` — ESLint over `src/`
- No tests yet.

## Architecture

**Read [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) before structural changes.** The target three-layer design (`game → core → libraries`) is implemented:

- `src/core/` — engine: `Engine` (fixed-timestep loop), `Time`, `EventBus`, `World` + `GameObject`, and `core/systems/` (Physics, Input, Assets, Cameras + rigs, Render).
- `src/game/flight/` — the flight demo: `FlightGame`, `F16` + `FlightModel`, `environment/` entities.
- `src/ui/` — reusable presentation only: `DomHost` (canvas host, stats, resize), `VerticalTape`. Game-specific HUDs live in the game (`src/game/flight/ui/FlightHud.ts`).

The pre-refactor code (src/controllers, program.ts, …) lives only in git history.

## Hard rules (apply to all new/changed code)

1. **Dependency direction**: `game/*` imports `core/*`, never the reverse. Games must not be needed to reuse the engine.
2. **No god-object reach-through** (`program.controllers.x.y.z`): inject dependencies via constructor or a narrow `EngineContext`.
3. **Time**: per-frame code takes `dt` in seconds. Physics-affecting logic goes in `fixedUpdate` on the fixed 1/60 accumulator step. Never hardcode `1/60` or create private `THREE.Clock`s in entities.
4. **Entities**: one class per file extending `GameObject`; exactly one rigid body per entity, created via `PhysicsSystem`; entities hold opaque physics handles — raw Ammo calls stay inside `PhysicsSystem`.
5. **Input**: gameplay input listeners live only in `InputSystem`; host chrome (canvas mount, window resize) may listen in `DomHost`. Gameplay code polls named actions (`pitchUp`, `fire`), not key codes.
6. **Disposal**: register everything you create with the `GameObject` helpers (`track`, `trackGeometry`, `trackTexture`, `trackBody`) instead of hand-rolling fields; a `dispose()` override must call `super.dispose()`. Anything outside those helpers (event listeners, three-party materials) is disposed by hand.
7. **Types**: no new `any`. Ammo interop is typed (ammojs-typed or local typings in `typings/`).
8. **Events**: cross-cutting notifications go through the typed `EventBus`; direct method calls only owner→owned.
9. **Imports**: cross-folder imports use the `@/` alias (`@/core/...`, `@/ui/...`); relative `./` only within the same folder. The alias is defined in both tsconfig (`paths`) and webpack (`resolve.alias`) — keep them in sync.
10. **Assets**: models/textures live in `src/assets/` and are imported as URLs (`import f16ModelUrl from "@/assets/models/....fbx"`) — webpack asset/resource emits them content-hashed, a missing file fails the build, unimported files don't ship. Never reference an asset by a hardcoded URL string; `public/` holds only index.html and css. Exception to plan for: a model that loads companion files by relative path (external textures next to an FBX/GLTF) can't be hashed — such packages would go back to `public/` verbatim.

11. **Self-documenting code**: prefer a precise name over a comment. Comment only what the code cannot say - a non-obvious constraint, where a measured constant came from, a workaround and why it exists. No comments restating the code, no class-level JSDoc that repeats the class name.
12. **Methods do one thing**: keep them readable at a glance; split into `buildX`/`paintX`/`spawnX` helpers rather than growing one long `init`/`load`. Prefer declarative form - a typed config table iterated once over repeated `.add()` calls, `map`/`filter` over hand-rolled index loops.
13. **No magic numbers**: name every constant and state it in SI - metres, seconds, kilograms, newtons, degrees for angles. Physical behaviour should be derived from published figures (see `REAL_F16` in `FlightModel`) rather than tuned by hand wherever a real figure exists.

## Known gotchas

- ammo.js objects leak unless `Ammo.destroy`ed; reuse scratch `btVector3`/`btTransform` instead of allocating per frame. Typings for the used subset live in `typings/ammo.d.ts` — extend them there when using new Ammo APIs.
- The F16 is 15.06 m long in game; the raw FBX is 1612 units, so it is scaled by `15.06 / 1612.4`. Its z extent is asymmetric because of the wings, so the model is shifted -1.03 m on z to put the fuselage axis on the entity origin. Spawning entities overlapping another body causes violent solver ejection — keep spawn columns clear (see `F16_SPAWN` comment in `src/game/flight/constants.ts`).
- Physics bodies must be created on an entity's root `object3d` (world == local before spawn), positioned first, unrotated; `PhysicsSystem.syncTransforms` writes world transforms into the object's local ones.
- The convex-hull builder samples vertices and adds per-mesh bounding-box corners so extremes (belly, wingtips) are always covered — don't remove that or the plane sinks into the ground.
- **The world is SI: one unit is one metre, mass is kilograms, force is newtons.** Ammo is built for this convention, so its defaults (collision margin, sleeping thresholds, solver tolerances) apply as written, and every constant can be checked against reality without conversion - gravity is `9.81`, the F-16's thrust is `131000`. Never introduce a scale factor; state a dimension in metres and use it directly.
- `carrier.fbx` is authored bow-toward-`-Z` with the island on `+X` and its deck top at model `y=44`; the game rotates it -90 degrees about Y so the bow points `+X` (takeoff direction) and the island lands to starboard. Those model landmarks live in `deckLayout.ts`.
- To measure an FBX without a browser: `global.THREE = require('three')`, then `vm.runInThisContext` on `three/examples/js/libs/inflate.min.js` and `three/examples/js/loaders/FBXLoader.js`, and call `loader.parse(buffer)`. Models with embedded textures also need `window`/`document` stubs.
- In-game measurements are worthless when the browser tab is occluded: Chrome throttles rAF to 1-2 fps, `Time` clamps each frame to 0.1 s, and the simulation crawls at a tenth of real time - a plane at full throttle looks frozen. Always probe the frame rate inside the same script that measures, and abort below ~25 fps.
- Measure angular rates from `body.native.getAngularVelocity()` projected onto the plane's own axes, never by differencing heading/pitch/roll angles - the Euler-style readings are ill-conditioned in a climb and gave answers that were off by 10x.
- three.js is pinned at 0.121 — examples imports (`three/examples/jsm/...`) and geometry classes (`BoxBufferGeometry` era) change across versions; upgrade only as an isolated change.
- `tsconfig.json` has `"types": []` because ammo.js drags in an ancient broken `@types/node` — don't remove it or ts-loader fails on `ffi.d.ts`.
- r121's examples `Water` silently disables its mirror pass when `renderer.toneMapping` is enabled (black, unlit water). WaterSurface feeds it a Proxy facade that reports `NoToneMapping`; never "fix" this by toggling the real `renderer.toneMapping` per frame — that rebuilds shader programs and drops the frame rate to single digits.
