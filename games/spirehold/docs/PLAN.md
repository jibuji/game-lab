# Spirehold — build plan

The claim under test: **side by side, blind, this reads as Slay the Spire 2.**
Not "inspired by". Not "in the genre". Indistinguishable.

## Where we start

Verified state of `C:\code\projects\spirehold` (measured, not assumed):

- Three.js 0.186 + Vite 8 + TS 6, ~4,500 lines across 14 files. No git repo.
- `src/render/stage.ts` — a real post chain: GTAO → bloom → **OutputPass** → colour grade → SMAA.
  Correct ordering, documented why. 34° camera. Four-light budget at 2.55 total.
- `src/art/noise.ts` — genuinely good tileable value/Perlin/Worley/domain-warp fBm.
  Periodicity is enforced, octaves decorrelated. 7 of 9 texture generators written, 2 wired.
- `src/art/textures.ts` — nine procedural material bakers (stone, metal, wood, gold,
  parchment, grass, rock, fabric) plus `shadowBlobTexture()`. **All written, none called.**
- `src/game/combat.ts` — pure sim, no Three, no DOM. Targeting, resists, armour, crit,
  six statuses, shock chaining, wave director. Typed `Emitter` bus with **zero subscribers**.
- `src/game/content.ts` — 7 enemies, 4 towers, 9 waves. `shred`/`corrode` corrupt the shared
  `EnemySpec` — a real bug, listed below.
- `src/design/tokens.ts` — a full StS-derived token system: palette, type scale, motion
  timings, card layout metrics. **Entirely unused.** `style.css` has drifted from it.
- `window.__td` + `tools/capture.mjs` — deterministic screenshot harness. Works.
- 26 AI-painted assets generated and matted into `assets/generated/`.

`shots/battle.png` is a dark hazy board with three geometric towers. Nowhere near the bar.

## Bugs to fix before anything is built on top

These are in the sim; anything that reads state will read wrong data.

1. `combat.ts` `shred`/`corrode` mutate `target.spec.base.armour` — the shared module-level
   `EnemySpec`. One Arcanist hit permanently strips armour from every Bulwark, Crusher and
   boss, now and forever. Needs per-instance armour.
2. `run.lives` never decrements — `_leak` emits `leak` but nothing listens.
3. `_kill` emits `death {bounty}` but gold is never added. Gold only ever goes down.
4. `Math.random()` in `battlefield.ts` enemy bob breaks capture determinism. Use the seeded `Rng`.
5. `TweenHandle.update(dt)` advances every tween, not its own.
6. `stats().fps` always 0 — `now0` set once at module scope.
7. `GTAOPass` never resized in `Stage.resize()`. `ColorGradeShader.uTime` never updated,
   so film grain is frozen.

## Seams that are already cut — build here, not around

- `combat.bus.on('e', h)` is the typed sim→presentation channel. Everything visual subscribes.
- `Pool<T>` in `core/pool.ts`, written for projectiles/particles/damage numbers.
- `Battlefield` pads carry `userData.cell = {c,r}` and `worldToCell()` exists. Picking is pre-staged.
- `M`, `L`, `T`, `ELEV` in tokens.ts: every timing and measurement for cards, already decided.

## Milestones

Each ends in a blind sheet. Not passing means rework, not shipping.

### M0 — fix the sim, close the tokens drift ✅
Bugs 1–7, plus two the soak suite found that mattered more than all of them:
- **`interWaveTimer` was re-armed every frame the board was clear**, so the
  countdown restarted forever and a run could never advance past wave 0. The
  game was literally unfinishable. Only visible as a soak assertion.
- **Dead enemies were reaped on the same frame `death` was emitted**, so the
  renderer never had a corpse to attach an effect to. Fixed by holding bodies
  for 1.2s — which then required `allDead` to mean "nothing alive" rather than
  "map is empty", or the wave logic deadlocked again.

`RunController` added: the sim→run seam. Lives fall, bounties are collected,
towers can be placed/sold/upgraded, all in one place. `Battlefield.placeTower`
now delegates to it so gold has exactly one authority.
`TweenHandle.update` steps one tween, not all of them.
`tools/soak.mjs` + `window.__td.soak` — 12 assertions, all passing.
**Gate: 12/12 soak, `tsc` clean, captures render at 38–43fps.**

### M1 — units and terrain (the battlefield stops being a test scene)
Paint the towers and enemies onto billboards over the procedural geometry: AI art for the
sprite, procedural stone/metal/wood for the plinth, a contact-shadow blob under each unit
(`shadowBlobTexture`, finally called), per-status emissive, real HP bars that scale with
numbers. Wire `showRange`, `pulseTower`. Terrain: bevelled path extrusion with real height,
not a flat ribbon at y=0.01.
**Gate:** a blurred screenshot must read as *a place*. A critic who has played StS says so.

### M2 — VFX and feel
Subscribe everything to `combat.bus`. Projectiles (pooled), impact decals, damage numbers in
the `T.damage` style, crit pops, death dissolve, screen shake via `Stage.shake`. Wave
transitions. Every timing comes from `M`.
**Gate:** 3 seconds of combat, muted, must read as impact. Not "a hit registered" — impact.

### M3 — the card system, in full
This is the load-bearing one. `T` and `L` already specify the card: 300×422, radius 18, the
banner wider than the body on purpose, the 64px orb overhanging the top, 0.70 overlap, 2.2°
max rotation, fan radius 1400, hover lift 90 and scale 1.15. Build exactly that.
Draw animation at `M.cardDraw` .20s with .04 stagger. Energy orb with `M.energyRefill`.
Drag to play, targeting reticle, `PlayContext` resolution.
**Gate:** the hand must look like StS's hand. This is the single most recognisable frame
in the genre and the easiest to get wrong.

### M4 — run structure
Branching map (12 floors, 7 paths, `MapNodeData`), card rewards, relics, shop, rest, boss.
Map screen with the same hand-drawn weight as the combat screen.
**Gate:** blind vs. the real StS map screen.

### M5 — content and balance
12 cards with upgrades, 12 relics, 6 enemies, 3 towers, 3 bosses with distinct phases.
Wave curves that ramp. A run is winnable and losable.
**Gate:** a bot that plays 100 runs with a fixed seed has a win rate in 40–60%.

### M6 — polish
Audio. Title screen. Run summary. Save/load. Settings. Reduced-motion.
**Gate:** no console errors across a full run; 60fps at 1600×900.

## How the loop works

```
implement → capture → blind sheet vs real StS2 → harsh critic
                                              ↓
                                    passes? ──no──→ rework
                                              ↓ yes
                                          next milestone
```

`tools/review.mjs` builds sheets with labels stripped to A/B/C and the order
shuffled by a seed derived from the filename — so the same contest is reproducible,
and the critic can never learn which side is ours. The key is written to a sidecar
JSON that the critic must not read.

**A tie is a failure.** It means we have not earned the comparison.

Priorities when time is short, in order: M3 (cards) → M1 (units) → M2 (feel) →
M4 (map) → M5 (content) → M6. A game that plays like Slay the Spire with twelve
units beats a beautiful one that does not.

## Non-negotiables

- No colour, font size or timing is hardcoded anywhere outside `tokens.ts`.
- `npm run build` must be clean before any milestone is called done.
- Every milestone ships with a screenshot, not a description.