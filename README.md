# Tank Rally

A third-person 3D tank racing game that runs entirely on your own machine. Chunky tanks race three laps
of a dressed countryside circuit; you win by crossing the line first, not by killing. Cannons and items
only slow your rivals down.

No server, no account, no network calls. `npm install && npm run dev` and it plays.

## Run

```
npm install
npm run dev        # http://localhost:5173
```

```
npm test           # the pure logic suite
npm run build      # a static bundle in dist/
```

## Controls

| | |
|---|---|
| `W` / `S` | throttle / brake |
| `A` / `D` | steer |
| `Shift` | turbo |
| click | fire at the point you point at |
| `E` | use the item you picked up |
| `R` | reset onto the track |
| `H` | the how-to-play card |

On a phone or tablet the left half of the screen is a driving stick and the right half carries
FIRE / TURBO / ITEM / RESET.

## Your own media

The game ships with **no** audio or texture files — the tree references paths, and you supply the files:

- `assets/audio/*.mp3` — sounds and music (the full list, with durations, is in `world.facts.yaml`)
- `assets/textures/*.png` — terrain and scenery textures
- `assets/ui/scope.png` — the crosshair cursor

Until you add them the game is silent and textures render as flat colour. A missing file is never an
error: sounds are skipped and textures fall back. Both manifests are plain YAML, so renaming a file means
editing the reference too.

### Where those paths resolve to

Media is not in this repository — it is 40-odd mp3s and a texture set, and that is not what a git
repository is for. `runtime/loader/asset.js` is the single place that turns a tree path into a URL, and by
default it points at OSS:

```
https://pub-static1.oss-cn-qingdao.aliyuncs.com/game-lab/tank-rally/assets/audio/…
```

Override it when you want the files served from somewhere else:

```bash
VITE_ASSET_BASE=/ npm run dev     # serve your own assets/ directory from the web root
```

Because a missing file is already a supported state (silent / flat colour), moving media off-box costs
nothing: point `VITE_ASSET_BASE` somewhere, put the files there, and the tree does not know the
difference.

## How the project is laid out

- `world.config.yaml`, `places/`, `templates/`, `scripts/`, `ui/`, `sim.js` — **the game**
- `runtime/` — **the engine**: a small three.js runtime written for this project (loader, object model,
  `ctx` API, physics, renderer, input, audio, HUD)
- `tests/` — the pure logic suite
- `design.md` — the game's design and decision log; read it before changing the game

`AGENTS.md` is the working guide: the tree format, the `ctx` API in one screen, and where the boundary
between game data and engine source runs.

## The race

Six tanks on the grid, three laps, first across the line wins. AI rivals ride the racing line as
kinematic arcade drivers; you drive a full physics hull with belt contact, side grip and a turbo meter.
Cannons, mines, oil slicks, homing shells, shields and smoke grenades are there to slow the car in front,
never to end your race. Get stuck or beach yourself and the referee puts you back on the road facing the
race.
