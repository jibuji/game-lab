# heroes-rise — port design

Ship name: 英雄崛起 / Heroes Rise (rebrand, 2026-11-16). The cloned original is sanwan.ai 的 星陨战纪 / Starfall; bundle line numbers and parity notes below keep referring to that original. World nouns (星陨高原 / Starfall Plateau, star lore) are unchanged.

Behavioral source port of the web MOBA at https://sanwan.ai/games/xingyun-moba/
into game-lab. Goal: full parity first ("not worse than the original"), then a
sustained hill-climb loop on top.

## Ground truth

- `recon/original/index.html` — the original single-file game (v0.1), verbatim
  copy. Untracked; the only input the extraction tools read.
- `recon/original/bundle.pretty.js` — its main module beautified (77826 lines).
  Minified identifiers, literal string data intact.
- Line map: vendored three.js r180 ≈ lines 9639–28950 (skip). Game code = 1–9638
  and 28960–77826. Platform additions to STRIP on port: `/stats?p=` beacon,
  `sf-community-plugin` comment script, boot watchdog (we keep the idea, not
  the code).
- The original exposes a test rig: URL params `hero, difficulty(easy|normal|hard),
  seed, skipmenu, auto, speed(0.1..), quality, fps, autobuy, tutorial, hints`
  (parser `Hq` near bundle.js:77383), app API `window.__moba` (phase, world,
  state, renderer, hud, loop, config, session, audio, perf, settings, params,
  matches, errors, restart). `state` = live sim state: `{time, tick, config, map,
  units, heroes, projectiles, areas, teams, camps, playerId, nextWaveIn, wave,
  over, winner}`; hero fields include `pos, hp, mana, stats, buffs, skills,
  items, gold, xp, level, kills/deaths/assists, cs, respawnIn...`. This is the
  parity surface.

## Architecture (data shapes first)

Six layers, strict downward dependencies (no layer imports upward):

- `src/sim/` — pure simulation core. No DOM, no three, no audio. Entities
  (heroes/minions/towers/crystal/camps), movement+collision, combat math,
  buffs, abilities (data-driven cast specs), bot AI, economy, wave spawns,
  match lifecycle. Owns the seeded RNG. Fully runnable headless under node
  (esbuild bundle like spirehold's sim rig). Emits an event log for the view
  layer (VFX/audio triggers) so view stays replacable and the sim stays
  deterministic.
- `src/data/` — literal tables extracted from the bundle by `tools/extract-*`
  scripts: minion/tower/camp stats, hero base stats + growth, ability specs,
  item table, audio recipes, UI copy. Data files carry a `# generated — do not
  hand-edit` header where generated.
- `src/view/` — three.js (npm dep, r1xx) scene: terrain, procedural chibi
  models, camera rig, VFX driven by sim events, minimap canvas.
- `src/ui/` — DOM HUD and screens (title, hero select, shop, scoreboard,
  pause, settings, result, error), reads sim state directly for bars/numbers.
- `src/audio/` — WebAudio synth engine (osc/noise/filt/ring primitives) +
  recipe table; driven by sim events.
- `src/app/` + `main.ts` — boot flow, fixed-step loop wiring (sim ticks +
  view render), URL params equivalent of the original's rig.

## Parity harness (the lever)

The referee is **the original's own sim code running headless in node**:
`tools/oracle-sim.mjs` pulls the sim declarations out of
`recon/original/index.html` (balanced-scan extraction with string-mask,
three.js-region exclusion, automatic dependency pull-in on ReferenceError at
compile time AND mid-run) and drives the original `Mq(config, opts)` tick by
tick. A full 1800 s match runs in ~7 s, wall-clock free.

1. Oracle side: `node tools/oracle-sim.mjs --seed S [--no-bots 1]
   [--script battle.json] --seconds N --out o.jsonl` — writes the same
   trajectory shape the CDP recorder produces.
2. Port side: `node tools/sim-run.mjs ... --out p.jsonl` (esbuild-bundled,
   gitignored `.sim/`).
3. `tools/parity-diff.mjs --original o.jsonl --port p.jsonl` compares
   tick-aligned rows: discrete fields (kills, levels, wave, winner, deaths)
   must be exact; hp/gold/positions carry tolerances — but the working bar is
   **bit-exact** on every sampled field (towers 21791/21791, minions
   36911/36911 over the full no-bot match as of slice 2). Monsters are
   compared as multisets per (type, camp) — twin camps share those keys.
4. `--script` feeds the same `{tick, id, cmd}` command list to both sides for
   ability/bot/item slices (scripted duels, ganks, shop use).
5. The CDP recorder (`tools/record-original.mjs`) stays for slice 6+ only:
   visual/HUD parity against a real render. The recorder patches getContext
   to strip `powerPreference`, which some headless software-GL builds reject
   (AGENTS.md; test env only). Browser boot is load-sensitive; run
   recordings serially.
6. The original renders at software-GL speed; state-based sampling makes that
   irrelevant — trajectories follow sim ticks.

Since #139, bot-combo parity runs are expected to diverge: the port fixes a
scratch-buffer aliasing bug in bot AoE aiming that the original shares. Run
those with `parity-diff --allow-divergence "AoE cluster fix"` — the registry of
accepted labels lives in `tools/parity-diff.mjs` (`DIVERGENCES`). No-bot and
scripted combos must stay bit-exact: run them without the flag.

## Slices (each ends in a check)

1. Extraction levers: data tables out of the bundle → `src/data/` + spot-check
   against HUD values seen in screenshots (e.g. 程咬金 物攻172 护甲104 魔抗55
   移速5.8/6.3, HP 3450, MP 430).
2. Sim core skeleton: world init from seed, tick loop, movement+aggro, minion
   waves, tower attack. Headless node runner prints a trajectory.
3. Combat math + buffs + abilities (hero by hero) — parity-diff against
   original after each hero.
4. Bot AI + difficulty — parity-diff with `auto=1`.
5. Items/shop/economy — parity-diff with `autobuy`.
6. View (three) + HUD — side-by-side screenshots against local original.
7. Audio + menus + settings + tutorial.
8. i18n zh/en + hub registration (site/index.html, sitemap, media) — repo
   pattern: `games/*/i18n` + `npm run i18n` coverage check.
9. Hill climb: decision.tsv loop per poteto hillclimb playbook, regression
   gate = parity diff + visual checks.

## Non-goals

- No code reuse from the minified bundle beyond data extraction; the sim is a
  behavioral port, readable and typed.
- No upstream platform features (comment board, visit counters) in the port.
- The in-game feedback widget is injected by the hub build automatically.
