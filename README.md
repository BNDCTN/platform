# platform

Three.js + ammo.js sandbox built on a small reusable OOP engine (`src/core/`). It runs three games off the same engine, each at its own address: a hospital logistics game at `/logistics` (`src/game/logistics/`, also what `/` shows), a flight demo at `/flight` and a low-poly shooter at `/shooter`. See [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) for the design.

## Install & run

```
npm install
npm run start-dev     # dev server with live reload
npm run typecheck     # tsc --noEmit
npm run lint          # eslint src
```

## Deploy

`npm run build-prod` writes a static site to `dist/`. The three addresses are one page, so the host has to serve `index.html` at each: `public/_redirects` tells Netlify to (build command `npm run build-prod`, publish directory `dist`). Each game's code is a chunk of its own, fetched only at its address. File URLs are absolute, so the site has to sit at the root of its domain.

## Flight controls

| Input | Action |
| --- | --- |
| W / S | throttle up / down |
| Arrow Down / Up | pitch: pull up / push down (stick convention). Full stick is the hardest turn the flight computer allows: 9 g, or all the wing has below 190 m/s |
| Hold Left Shift and pull | the flight computer's limits come off: the nose goes far past the stall, the airplane flies belly-first and brakes hard. A liberty - the real one cannot be talked out of them |
| Arrow Left / Right | roll |
| Hold the left mouse button | the mouse becomes the stick; release and it springs back |
| A / D | yaw; nosewheel steering on the deck |
| Space | cannon - put a target inside the sight's ring and the gun locks onto it (the sight turns red) |
| G | landing gear (the flaps follow the gear lever) |
| B | wheel brakes |
| R | respawn on the deck; after the mission, fly it again |

The mission is four waves of targets around the carrier: balloons, drones, gunboats, then all three. The gun carries fifteen seconds of fire and locks onto a target put inside the ring of its sight, leading it by itself. Clearing a wave reloads it, and so do a respawn (R) and a landing: come down gear-down onto the four arresting wires painted across the stern end of the runway and the hook stops the airplane. Flying into the sea, the ship, an island, the town or a target costs the airplane and 200 points.

The world is a small planet, 12 km in radius, with the carrier on top of it: there are no map edges, the horizon curves, and a lap around it at cruise takes about six minutes. A town stands on an island three kilometers off the starboard bow. The planet turns once in twenty minutes, so it is day on one side and a moonlit night on the other, and each place passes through both. The `Day` folder of the dat.GUI panel sets how long a day lasts (0 stops the sun) and what time it is.

Camera: `chase` follows the plane; switch to `free` in the dat.GUI panel (WASD + Space/Shift; hold the left mouse button on the canvas and drag to look around). Flight-model coefficients are tunable live in the GUI.

## Logistics controls (`/logistics`)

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

Its icons and pictures are drawn for the game from flat faces (`src/game/logistics/ui/`). The typeface, shared with the flight HUD (`src/ui/typeface.ts`), is [Oxanium](https://github.com/sevmeyer/oxanium), under the SIL Open Font License 1.1; the font ships as `src/assets/fonts/shift-display.woff2` with its license text beside it.

## Layout

```
src/
├─ core/          # engine: loop, world, systems (physics, input, assets, cameras, render)
├─ game/         # one folder per game: flight, shooter, logistics
├─ ui/            # DOM host, HUD
└─ index.ts       # entry: Engine + DomHost + the game picked by the page's path
```
