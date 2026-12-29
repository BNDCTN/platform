# platform — Three.js + ammo.js game sandbox

A TypeScript playground evolving into a small reusable OOP game engine. Current goal: a flyable F16 (flight sim), then reuse the same engine for a shooter and other small games.

## Commands

- `npm run start-dev` — webpack dev server, live reload (http://localhost:8080)
- `npm run build-dev` / `npm run build-prod` — bundle to `dist/`
- `npm run typecheck` — `tsc --noEmit`
- `npm run lint` — ESLint over `src/`
- `npm run docs:check` — fails when `src/core/` grew a file or an event the docs never mention.
- No tests yet.

## Architecture

**Read [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) before structural changes.** The target three-layer design (`game → core → libraries`) is implemented:

- `src/core/` — engine: `Engine` (fixed-timestep loop), `Time`, `EventBus`, `World` + `GameObject`, `core/systems/` (Physics, Input, Assets, Cameras + rigs, Render) and `core/lowpoly/` (models as part tables, shared by the games that have no model files).
- `src/game/flight/` — the flight demo: `FlightGame`, `F16` + `FlightModel`, `environment/` entities.
- `src/game/shooter/` — `?game=shooter`: arena, pooled rounds, damageable targets.
- `src/game/logistics/` — `?game=logistics`: a top-down hospital logistics game. Its rules live in `model/`, pure TypeScript with no three or ammo imports, so a level's balance can be checked headless; keep it that way.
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
12. **Docs track the engine**: adding, renaming or repurposing anything in `src/core/` means updating [docs/ENGINE_GUIDE.md](docs/ENGINE_GUIDE.md) — what it is and how to use it — and [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) if it changes a design decision. `npm run docs:check` catches a name the docs never mention; it cannot catch a description that quietly went stale, so fix the sentence too.
13. **Methods do one thing**: keep them readable at a glance; split into `buildX`/`paintX`/`spawnX` helpers rather than growing one long `init`/`load`. Prefer declarative form - a typed config table iterated once over repeated `.add()` calls, `map`/`filter` over hand-rolled index loops.
14. **No magic numbers**: name every constant and state it in SI - meters, seconds, kilograms, newtons, degrees for angles. Physical behavior should be derived from published figures (see `REAL_F16` in `FlightModel`) rather than tuned by hand wherever a real figure exists.

## Known gotchas

- ammo.js objects leak unless `Ammo.destroy`ed; reuse scratch `btVector3`/`btTransform` instead of allocating per frame. Typings for the used subset live in `typings/ammo.d.ts` — extend them there when using new Ammo APIs.
- The F16 is 15.06 m long in game; the raw FBX is 1612 units, so it is scaled by `15.06 / 1612.4`. Its z extent is asymmetric because of the wings, so the model is shifted -1.03 m on z to put the fuselage axis on the entity origin. Nothing corrects the vertical, though: the entity origin is at the belly (mesh y runs 0.03 to 4.18), not on the fuselage axis, so anything attached to the airframe by hand needs a measured y - the wing surface at the tip is at y = 1.0, and the mesh spans 9.6 m, less than a real F-16C. Spawning entities overlapping another body causes violent solver ejection — keep spawn columns clear (see `F16_SPAWN` comment in `src/game/flight/constants.ts`).
- Physics bodies must be created on an entity's root `object3d` (world == local before spawn), positioned first, unrotated; `PhysicsSystem.syncTransforms` writes world transforms into the object's local ones.
- The convex-hull builder samples vertices and adds per-mesh bounding-box corners so extremes (belly, wingtips) are always covered — don't remove that or the plane sinks into the ground.
- **The world is SI: one unit is one meter, mass is kilograms, force is newtons.** Ammo is built for this convention, so its defaults (collision margin, sleeping thresholds, solver tolerances) apply as written, and every constant can be checked against reality without conversion - gravity is `9.81`, the F-16's thrust is `131000`. Never introduce a scale factor; state a dimension in meters and use it directly.
- `carrier.fbx` is authored bow-toward-`-Z` with the island on `+X` and its deck top at model `y=44`; the game rotates it -90 degrees about Y so the bow points `+X` (takeoff direction) and the island lands to starboard. Those model landmarks live in `deckLayout.ts`.
- To measure or inspect an FBX without a browser, write an ESM script that imports `three` and `three/examples/jsm/loaders/FBXLoader.js` and calls `loader.parse(arrayBuffer, resourceDirectory)`. three no longer ships the legacy `examples/js` UMD builds. Stub `document.createElement` and `createElementNS` to return an object with `addEventListener`, or `ImageLoader` throws on any model carrying a texture.
- `unwrapF16_details.fbx` was authored before color management, so its material colors are meant to be read as linear; `restoreAuthoredPaint` in `F16.ts` converts them back, without which the jet renders about half as bright as the rest of the scene.
- In-game measurements are worthless when the browser tab is occluded: Chrome throttles rAF to 1-2 fps, `Time` clamps each frame to 0.1 s, and the simulation crawls at a tenth of real time - a plane at full throttle looks frozen. Always probe the frame rate inside the same script that measures, and abort below ~25 fps. Read the resulting state back too - anything driven by simulated time, engine sound level included, lags far behind wall clock, so never assume a held key has had time to take effect.
- Measure angular rates from `body.native.getAngularVelocity()` projected onto the plane's own axes, never by differencing heading/pitch/roll angles - the Euler-style readings are ill-conditioned in a climb and gave answers that were off by 10x.
- three.js is at 0.185 and needs TypeScript 5 to parse `@types/three` — a TS 4.x toolchain fails with parser errors inside `node_modules/@types/three/src/nodes/**`, not in our code.
- Light intensities are in physical units: three dropped the legacy PI multiplier in r155, so a value carried over from an older release renders about three times too dark. `PointLight` also decays with the inverse square of distance now, which makes it a tight hotspot rather than a wide fill.
- Color management is on since r152: a canvas or image texture used as a color `map` must set `colorSpace = THREE.SRGBColorSpace`, while alpha and normal maps stay linear.
- `tsconfig.json` has `"types": []` because ammo.js drags in an ancient broken `@types/node` — don't remove it or ts-loader fails on `ffi.d.ts`.
- The target is ES2022, which silently turns on `useDefineForClassFields`: a declared-but-uninitialized field is *defined* as undefined rather than left alone, so a subclass field can no longer shadow something a base constructor set. Field initializers still run in declaration order, and parameter properties are still assigned before the constructor body.
- ts-loader reads `tsconfig.json` once at startup, so a running dev server keeps compiling against the old config and reports errors that no longer exist. Restart it after touching tsconfig.
