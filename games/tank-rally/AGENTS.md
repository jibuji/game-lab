# Tank Rally — a local 3D tank racing game

This repository is the whole game. It runs entirely on your machine: `npm install && npm run dev`,
then open the printed URL. There is no server, no account, no API, no telemetry and nothing leaves the
computer. The runtime in `runtime/` is a small three.js engine written for this project; the game itself
is the data tree described below.

## Run it

```
npm install
npm run dev        # http://localhost:5173
npm test           # the pure logic suite (track math, referee, HUD, YAML)
npm run build      # a static bundle in dist/, servable by any static file server
```

Drop your own media into `assets/` (see **Assets** below). Until you do, the game is silent and the
textures fall back to flat colour — it still plays.

## Controls

`W/S` throttle and brake · `A/D` steer · `Shift` turbo · click to fire where you point · `E` item ·
`R` reset · `H` the how-to-play card. On a phone the left half of the screen is a driving stick and the
right half carries FIRE / TURBO / ITEM / RESET.

## The tree

- `world.config.yaml` — the root: engine settings, inputs, the player and camera templates, the default
  place, the HUD and nametag scripts.
- `places/<place>/config.yaml` — one place's atmosphere, terrain, physics and default spawn.
- `places/<place>/cells/x<cx>z<cz>.scene` — scenery placements, bucketed by 128 m cell over the object's
  feet: `cx = Math.round(x / 128)`, `cz = Math.round(z / 128)`, rounded half-up, so `x0z0` holds
  −64 ≤ x < 64 (z alike). Line 1 is the header `# scene v2 yaml <cellKey>`; then one block per
  placement. `objects.scene` holds placements with no plain world xz.
- `templates/<name>.js` — a module when several things share one definition. Export the object; a row
  uses `template: "templates/<name>.js#<export>"` plus `overrides:`.
- `scripts/**/*.js` — behaviour modules exporting `onSpawn(ctx)`, `update(ctx, dt)`,
  `onCollide(ctx, other, contact)`, `onInput(ctx, input)` and others. `scripts/lib/data/*.yml` is
  importable. `sim.js` and `places/main/sim.js` run the game's own program on a timer.
- `ui/nametag.js` — the tag over another player's head.
- `scripts/i18n/` — the bilingual layer (en/zh, storage key `gl.locale`, site-wide). HUD and boot strings
  read `t()`; the race.yml callsigns read `tRacer()`. `npm run i18n` (tools/i18n-check.mjs) fails on a
  key missing from either dictionary, an untranslated zh value, or a placeholder mismatch — run it when
  you touch user-visible copy.
- `design.md` — the game's one page: what it is, how a player wins and loses, the loop, who decided
  what. Read it whole before changing the game, and keep it current when you do.
- `invariant.md` — the design facts that must not change. Read it before a review or a bug fix; a
  change that breaks one of them is wrong, not the invariant.
- `runtime/` — the local engine (NOT game data; see below).
- `tests/` — the pure logic suite.

## One placement, whole

`places/main/cells/x0z0.scene` — the row IS the object: one barrier standing at the origin, placed by
cell. An object's fields (primitive, material, physics, feetPosition, …) sit flat beside its frame
(id, tags, state, behavior, parent, children).

```yaml
# scene v2 yaml x0z0
"cube-1":
  feetPosition: {x: 4, y: 0, z: 6}
  id: cube-1
  material: {color: "oklch(0.72 0.19 30)"}
  physics: static
  primitive: {kind: box, size: 2}
  tags: [cube]
```

`physics` omitted = no collider; `"static"` = solid and still; `{ body: dynamic, mass: 2500 }` = a
moving body. For several similar objects write the definition once in `templates/cube.js`:

```js
export const cube = { primitive: { kind: "box", size: 2 }, material: { color: "oklch(0.72 0.19 30)" }, physics: "static", tags: ["cube"] };
```

## The API, in one screen

`ctx` is the first argument of every hook — `onSpawn(ctx)`, `update(ctx, dt)`,
`onCollide(ctx, other, contact)` — and there are no ambient globals. `ctx` carries the scopes
(`ctx.world`, `ctx.place`, `ctx.self`, `ctx.session`) and the eight verbs: `ctx.spawn(spec)` /
`ctx.spawn(id, spec)`, `ctx.destroy(id)`, `ctx.getObject(id)` / `ctx.query(sel)`, a dot assignment is
the write (`ctx.self.state.hp = 3`), `ctx.attach(a, b)`, `ctx.cross(entity, link)`, `ctx.emit(topic,
payload)` (+ `ctx.on`). `ctx.now()` is the only clock; `ctx.random()` is the randomness;
`ctx.after(seconds, "export", payload)` is the one-shot timer. `ctx.log(...)` writes to the console.

Durable per-player data is `player.state.*`; place-shared is `ctx.place.state.*`; room-life-only is
`ctx.session.*`. Module imports resolve three ways: a relative path (`./lib/data/tank.yml`), a tree path
(`scripts/lib/mesh.js`), or a builtin (`builtin/vec3`, `builtin/physics`, `builtin/tween`, `builtin/tsl`,
`builtin/three`).

## The runtime (`runtime/`)

This is the engine, and it is ordinary source you can change:

- `runtime/loader/yaml-parse.js` — the YAML parser every config and data file is read through.
- `runtime/loader/tree.js` — loads `world.config.yaml`, the place config, the scene cells, templates and
  script modules; turns a tree path into a URL.
- `runtime/loader/color.js` — hex, `rgb()` and `oklch()` to RGB.
- `runtime/engine/world.js` — the object model, the `ctx` scopes and verbs, the behaviour dispatch, the
  terrain sampling and the noise kit.
- `runtime/engine/renderer.js` — the three.js scene, the terrain mesh, scripted geometry, materials,
  lighting and the camera.
- `runtime/engine/physics` (`runtime/builtins/physics.js`) — raycast against terrain and bodies, the
  input ray, and the dynamic-body integrator.
- `runtime/engine/input.js`, `audio.js`, `hud.js` — input mapping, local audio, the HUD bridge.
- `runtime/main.js` — boot and the frame loop.

A **scripted** object draws itself: `primitive: { kind: scripted, script: "scripts/gen/tank.js",
params: {...} }` calls that module's `geometry(ctx)`, which draws with `ctx.tri` / `ctx.quad` and sets
material with `ctx.color` / `ctx.albedo` / `ctx.roughness` / `ctx.metalness` / `ctx.emissive`, and may
read `ctx.groundY(x, z)` and `ctx.random()`.

## Assets

Art and audio are referenced by a **local path**, never by a remote name:

- `assets/audio/<name>.mp3` — sounds and music (see `world.facts.yaml` for the full list)
- `assets/textures/<name>.png` — terrain and scenery textures
- `assets/ui/<name>.png` — interface images (see `world.assets.yaml`)

The files are not committed. Put your own media at those paths and it loads; a missing file is a silent
no-op (sound) or a flat colour (texture), never an error. Both manifests are plain YAML and are yours to
edit.

## Test the game

`npm test` runs the pure suite in `tests/`: the track math and the rescue credit rule (`race.test.js`),
the race table's membership, order and finishing places (`referee.test.js`), the HUD's rendering and
its memos (`ui.test.js`), and the YAML parser against the real data files (`yaml.test.js`). None of it
needs a browser. Run it before you commit a change to the referee, the HUD or the data files.

For anything visual, run `npm run dev` and drive: the referee logs rescues to the browser console, and
the tank scripts log item and hit failures the same way.

## Ground rules

- The game data is `world.config.yaml`, `places/`, `templates/`, `scripts/`, `ui/` and the root `sim.js`.
  The runtime is `runtime/`. Keep the boundary clear: game code never imports from `node_modules`
  directly, only through `builtin/*` or three.js re-exports.
- Small commits, one concern each. Write the subject as one plain sentence about what changed for the
  player — "the gully shortcut is worth taking again" — never a file name or a function.
- Never commit a binary asset under `assets/` without saying so in the commit body; the tree is meant to
  stay text-first.
- When you change a number that several systems read (the road width, the lap count, the grid), update
  every reader and say in `design.md` which decision moved.
