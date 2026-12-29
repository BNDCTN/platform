# platform

Three.js + ammo.js sandbox built on a small reusable OOP engine (`src/core/`). It runs three games off the same engine, picked by the `?game=` query: a flight demo (`src/game/flight/`, the default), a low-poly shooter (`?game=shooter`) and a hospital logistics game (`?game=logistics`). See [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) for the design.

## Install & run

```
npm install
npm run start-dev     # dev server with live reload
npm run typecheck     # tsc --noEmit
npm run lint          # eslint src
```

## Flight controls

| Input | Action |
| --- | --- |
| W / S | throttle up / down |
| Arrow Down / Up | pitch: pull up / push down (stick convention) |
| Arrow Left / Right | roll |
| A / D | yaw |

Camera: `chase` follows the plane; switch to `free` in the dat.GUI panel (WASD + Space/Shift; hold the left mouse button on the canvas and drag to look around). Flight-model coefficients are tunable live in the GUI.

## Logistics controls (`?game=logistics`)

| Input | Action |
| --- | --- |
| W A S D / arrows | move the logist and the cart |
| E | put a cylinder from the cart on the nearest rack or truck bed |
| Q | take a cylinder onto the cart |
| Shift + E / Q | move any other cylinder, lowest pressure first |
| M (hold) | overview of the whole floor |
| Esc | pause |
| 1 2 3, N, R, L | menus: choose a shift, next shift, restart, leave |
| arrows + Enter, or a click | menus: move the highlight and take the highlighted option |

The rules, numbers and levels are data in `src/game/logistics/model/`; the UI text is `src/game/logistics/strings.ts`. A ward draws oxygen in proportion to how many of its beds are taken, and each level sets that: some wards are part empty on the first two shifts and all are full on the third.

Its icons and pictures are drawn for the game from flat faces (`src/game/logistics/ui/`). The typeface is [Oxanium](https://github.com/sevmeyer/oxanium), under the SIL Open Font License 1.1; the font ships as `src/assets/fonts/shift-display.woff2` with its license text beside it.

## Layout

```
src/
├─ core/          # engine: loop, world, systems (physics, input, assets, cameras, render)
├─ game/         # one folder per game: flight, shooter, logistics
├─ ui/            # DOM host, HUD
└─ index.ts       # entry: Engine + DomHost + the game picked by ?game=
```
