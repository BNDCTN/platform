# platform

Three.js + ammo.js sandbox built on a small reusable OOP engine (`src/core/`), currently running a flight demo (`src/game/flight/`). See [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) for the design.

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

## Layout

```
src/
├─ core/          # engine: loop, world, systems (physics, input, assets, cameras, render)
├─ game/flight/   # the flight demo (entities + game composition)
├─ ui/            # DOM host, HUD
└─ index.ts       # entry: Engine + DomHost + FlightGame
```
