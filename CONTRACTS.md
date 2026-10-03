# Module contracts and file ownership

## The one rule

**One file, one owner.** Nobody edits a file they do not own. If you need a
change in someone else's file, describe it in your report and let the integrator
apply it. This is what lets a dozen agents work at once without a merge.

## System shape

Every gameplay system is a class constructed with `game`, registered on the hub,
and ticked by `Game.update(dt)` in registration order:

```js
class System {
  constructor(game) {}
  reset() {}
  update(dt) {}
}
```

Systems reach each other only through the hub (`game.plants`, `game.zombies`, …).
No system imports another system's entity class.

## The hub — `src/game/game.js` (integrator only)

```js
game.sun            // number: the player's sun balance
game.score          // number
game.phase          // "title" | "playing" | "won" | "lost"
game.waveIndex      // number
game.elapsed        // simulated seconds since the level began
game.grid           // Grid: cell <-> world mapping
game.rng            // seeded Rng
game.root           // THREE.Group every gameplay entity is added to
game.bus            // event bus (core/bus.js)

game.plants         // PlantSystem
game.zombies        // ZombieSystem
game.projectiles    // ProjectileSystem
game.sunField       // SunSystem   (NOT `game.sun` — that is the number)
game.lawnmowers     // LawnmowerSystem
game.director       // WaveDirector
game.fx             // Fx
game.hud            // Hud
game.audio          // AudioEngine
game.input          // InputSystem

game.addSun(n)      game.spendSun(n)     game.addScore(n)
game.begin(seed)    game.restart()       game.win()     game.lose()
```

## View (art) contract — this one bites

Art factories return a **`THREE.Group` that is also the view object**, carrying
animation hooks as properties. They are added to the scene with `group.add(view)`.

```js
// plants
makePlantMesh(id) -> THREE.Group & {
  update(dt, plant),        // called every tick while alive
  dispose(),
}

// zombies
makeZombieMesh(id) -> THREE.Group & {
  walkPhase,                // number the logic layer advances
  update(dt, zombie),
  onHit(),                  // took damage
  onArmorBroken(),          // its cone/bucket/door just fell off
  onDeath(),
  dispose(),
}
```

A factory that returns a bare `{group, update}` object will silently render
nothing. This bug shipped once already; do not reintroduce it.

## File ownership map

| File | Owner role | What lives there |
| --- | --- | --- |
| `src/config.js` | integrator | every tunable number |
| `src/core/*` | integrator | bus, loop, rng, math |
| `src/game/game.js`, `grid.js` | integrator | hub and coordinates |
| `src/main.js`, `src/debug.js` | integrator | bootstrap and `window.ZOO` |
| `src/render/lawn.js` | **board artist** | lawn, house, fence, backdrop, cell highlight |
| `src/art/plants.js` | **plant artist** | every plant mesh and its animation |
| `src/art/zombies.js` | **zombie artist** | every zombie mesh and its animation |
| `src/art/props.js` | **board artist** | lawnmower and other props |
| `src/game/plants.js` | **plant systems** | plant behaviour, targeting, placement rules |
| `src/game/zombies.js` | **zombie systems** | zombie AI, eating, armour, damage |
| `src/game/projectiles.js` | **combat** | projectiles, collisions, torchwood, splash |
| `src/game/sun.js` | **economy** | sun drops, pickup, sunflower payout |
| `src/game/lawnmowers.js` | **economy** | mowers and the loss condition |
| `src/game/director.js` | **pacing** | wave planning, budgets, huge waves |
| `src/game/input.js` | **input** | pointer, selection, placement, shovel |
| `src/render/fx.js` | **juice** | particles, impacts, shakes, floating text |
| `src/render/camera.js`, `scene.js`, `toon.js`, `textures.js` | shared | rendering primitives |
| `src/ui/hud.js`, `src/ui/style.css` | **interface** | seed bank, sun counter, progress, screens |
| `src/ui/plant-art.js` | **interface** | the SVG a plant packet shows — shared, never duplicated |
| `src/ui/help.js` | **interface** | the help/almanac page |
| `src/audio/audio.js` | **audio** | SFX and music |
| `src/i18n/index.js` | integrator | locale resolution, `t()`, persistence |
| `src/i18n/locales/*.js` | **interface** | the strings themselves (en, zh) |

## Localisation — `src/i18n/`

Two locales ship: **en** and **zh** (Simplified). Resolution order is
`localStorage["zoo.locale"]` → `navigator.languages` → `navigator.language` → `en`.

```js
import { t, tPlant, tZombie, getLocale, setLocale, onLocaleChange } from "../i18n/index.js";

t("hud.banner.wave", { wave: 3 })   // → "Wave 3"  /  "第 3 波"
tPlant("sunflower")                 // → "Sunflower"  /  "向日葵"
tPlant("sunflower", "blurb")
```

Four rules, each of which exists because breaking it produces a bug that does not
look like a localisation bug:

1. **Never use `def.name` or `def.blurb` for display.** They stay English
   forever, because `ZOO.catalog()` and every scenario assert on them as stable
   ids. Display goes through `tPlant`/`tZombie`. Locale is presentation and must
   never become an identifier that can change under a test.
2. **Emit a `key` next to every `text`.** `bus.emit(EV.MESSAGE, { text, key, params })`.
   `text` stays English for the debug API; the HUD prefers `key`. A system that
   emits only `text` still works — the toast just never translates, which is why
   `tools/i18n-check.mjs` exists.
3. **A refusal reason carries `reasonKey` too.** `canPlant()` returns
   `{ ok, reason, reasonKey }`. Adding a reason without a key is a silent
   regression, and the checker compares the two lists key-for-key.
4. **Anything that bakes text into a texture must re-bake on locale change.**
   The impact words are drawn into canvases once at boot; `fx.js` subscribes to
   `onLocaleChange` and calls `rebuildWordTextures()`. The same applies to
   anything you add that renders to a canvas.

5. **Any number a string quotes is passed in, never typed.** Plant blurbs say
   "20 damage" / "每 19 秒结出 25 阳光"; those come from
   `plantParams(id)` in `src/i18n/index.js`. A blur b with a literal 20 starts
   lying the moment the pea is retuned and nothing complains: the sentence still
   reads, still translates, still passes the key-coverage check. It is just
   false. Pass the number.

6. **Both locales must render the SAME numbers.** `tools/scenarios/i18n.mjs`
   asserts the digit multiset of the help page is identical in en and zh. This
   is the check that catches an empty parameter: the newspaper zombie's line once
   rendered `以 倍速度狂奔` because its helper returned nothing for a zombie whose
   speed equals the baseline. The translation was correct; the data was not, and
   a key-coverage test is blind to that entirely.

`t()` returns the key itself for an unknown key and records it in `missingKeys`,
which the i18n scenario asserts is empty. A missing key fails the check rather
than shipping as a dotted path in the middle of a fight.

`?lang=zh` / `?lang=en` forces a locale for testing without touching storage.

## Events — communicate through the bus

Defined in `src/core/bus.js`. Emit these; do not call other systems directly.

```
GAME_START GAME_OVER GAME_WIN GAME_RESTART
SUN_CHANGED SUN_SPAWNED SUN_COLLECTED
PLANT_PLANTED PLANT_REMOVED PLANT_DAMAGED PLANT_DESTROYED
ZOMBIE_SPAWNED ZOMBIE_DAMAGED ZOMBIE_ARMOR_BROKEN ZOMBIE_EATING ZOMBIE_DIED ZOMBIE_ESCAPED
PROJECTILE_FIRED PROJECTILE_HIT
WAVE_START WAVE_CLEARED WAVE_HUGE WAVE_PROGRESS
MOWER_TRIGGERED SEED_SELECTED SEED_DESELECTED SHOVEL_TOGGLED MESSAGE SFX SHAKE
```

## Gotchas that have already cost real time

Each of these shipped a real bug. They are here because they are not obvious from
reading any single file.

1. **`WAVE.counts` is an ARRAY (the authored wave table), not a count.** Passing
   it where a number is expected coerces to `NaN` and fails *silently* in four
   places at once: the plan loop never runs (progress bar pinned at 0),
   `wave >= totalWaves` is never true (the level cannot be won), `wave ===
   totalWaves` is never true (the final wave never fires), and the spacing
   divide yields `NaN` spawn times. Nothing throws. Use `WAVE.counts.length`.

2. **View factories return a `THREE.Group` that is *also* the view object.** A
   factory returning a bare `{ group, update }` renders nothing, silently.

3. **`Vector3.project()` is destructive.** Any camera-fit bisection that projects
   its corner vectors in place measures garbage from iteration 2 onward and
   returns a plausible-looking wrong distance. Re-seed from a pristine spec array
   on every pass.

4. **`lookAt` with the camera at its own target is degenerate.** The view
   direction is the zero vector, so the basis is garbage. Build a probe
   orientation from a camera *displaced* along the view direction.

5. **`ZOO.advance()` steps the simulation without real time passing**, so
   anything driven by wall-clock `setTimeout` never fires during a fast-forward.
   Banners, toasts and delayed screens must be driven by game time, or they
   accumulate forever and a reviewer fast-forwarding sees four stacked banners.

6. **`ZOO.advance()` also respects the pause flag — and that is deliberate.**
   A test that pauses and then fast-forwards is asserting the pause works, so
   stepping underneath it would make the game look correct to a smoke test and
   wrong to a player. The cost is that a scenario which pauses to stop real-time
   drift and then needs the clock to move cannot use it. Those call
   **`ZOO.advanceDeterministic(seconds)`**, which is the same step with
   `ignorePause`. Use one or the other on purpose; do not quietly un-pause.

7. **`ZOO.startLevel()` must call `game.restart()`, never `game.begin()`.**
   `begin` does not reset the systems, so a second call layered the new level on
   top of the previous run's surviving plants and zombies. Two calls with the
   same seed then produced different levels, which makes every seeded A/B
   comparison worthless — and an unseeded second call silently stacked levels.

6. **Pointer listeners belong on `window`, not the canvas**, when a drag can
   start over the HUD — the canvas never hears those moves.

7. **`Page.captureScreenshot` can return a stale compositor frame** under load.
   A reviewer then judges a picture of a scene that already changed, which is
   worse than no picture. Force two presented frames before capturing.

8. **One owner per transform.** The plant systems layer writes
   `plant.group.scale` (pop, burial, leap, chew); the art layer writes its own
   inner nodes (`view.scale`). They compose. Two owners on one transform fight.

9. **An illegal-placement highlight must survive compositing over grass.** A red
   fill at 0.5 opacity blends to roughly `#A46C34` over green — it reads as
   *mud*, the one thing the player must never misread. Push it toward opaque.

10. **The title screen freezes the simulation.** `phase: "title"` stops
    `Game.update`, so every `advance` is a no-op until the seed chooser is
    dismissed. Any harness that plants through real clicks must call
    `ZOO.startLevel()` first, or the clicks are rejected for the wrong reason
    and the test passes or fails for no real cause.

11. **Zombie view state is pushed onto the VIEW, not the instance.**
    `deathProgress`, `eating`, `enraged` and `chilled` are published on the
    art view, so `zombie.deathProgress` is `undefined` by design — drive death
    from inside `view.update`. Likewise there is no `zombie.speed`; it is
    `baseSpeed` / `currentSpeed`. Pin a target by setting `baseSpeed = 0`.

12. **Draw calls, not polygons, are the budget.** A 60-zombie wave is ~180k
    triangles, which is nothing; it was 5,200 draw calls, which is not. Merging
    per material and building geometry once per zombie TYPE (shared across
    instances) is what buys headroom. A painted texture beats a dozen small
    meshes for anything the outline cannot resolve.

13. **`en` is the catch-all locale, so it must be consulted LAST.** `detectLocale`
    walks the browser's preference list in order and returns the first locale
    that can serve each tag; because `en.match` is `() => true`, putting it
    first made `detectLocale(["zh-CN"])` return `"en"` — a Chinese system
    silently served an English game. Note the asymmetry that makes the obvious
    "fix" wrong too: `["en-GB", "zh-CN"]` must be **en**, not zh. First
    preference wins, even when a later tag is one we translate.

14. **The impact-word font stack needs CJK families, and the fit rule has to
    GROW type.** Impact and Arial Black have no Han glyphs, so the stack fell
    through to whatever the OS offered at an unknown weight — a shout came out
    as a whisper. And Latin shouts are 5-7 narrow glyphs against Chinese's 2-3
    full-width ones, so fitting to a fixed point size made Chinese occupy half
    the box. `fitWordFont` now fits to the BOX, growing up to a cap.

15. **Impact words have a real per-word cooldown (`WORDS[x].cool`).** Firing
    `KABOOM!` twice inside 1.2s silently returns `false` and draws nothing — so
    a screenshot taken immediately after a previous one can be missing its word
    for a reason that has nothing to do with what you were testing. Step past
    the cooldown, and pause the loop before capturing a 0.92s sprite.

16. **Sun pickup is a SCREEN-SPACE question, and it has to stay one.** A sun is
    drawn 0.6 above the grass, so the ray through the sprite meets the ground
    0.76 cells *beyond* it at rest and 6.8 cells beyond it by the top of its
    fall. A world-space radius has to grow with height to compensate, and the
    moment it does it also grows sideways: the old rule
    (`PICKUP_RADIUS + PAD + |y| * 1.9`) reached 2.03 cells at rest, and with
    cell centres 1.0 apart that silently swallowed clicks meant for 13 of the
    45 cells on the board. Because `commitCell` asks the sun before it plants,
    that was a planting click that produced no plant, no sun and no message.
    `tryCollect(client, camera, rect)` now projects the ball and its contact
    shadow and compares in pixels, so the height offset, the perspective and
    the sprite's size are all already correct. `FORGIVE_CELLS` is the measured
    budget: 0.62 cells of radius clears PvZ-level forgiveness (the economy
    scenario requires 0.5) and stays clear of the cells either side (measured
    1.52 / 1.54 / 1.15 — see `tools/scenarios/_measure-sun-margin.mjs`).

17. **The sun check runs BEFORE the "did this click land on a cell" check.**
    The cell lookup is a ray against the ground plane, and a sun on the BACK
    row is drawn high enough that the ray through it leaves the lawn entirely
    and resolves to no cell. Asking the grid first made every back-row sun
    unclickable: the click was dropped, the held seed silently thrown away, and
    the sun sat there until it faded. Measured 4 of 20 coins lost, all row 0.

18. **Planting CONSUMES the seed selection — that is what PvZ does.** The packet
    drops back into the bank the instant the plant lands; you pick it up again
    to place another. Keeping it selected (which this build did, on the strength
    of a comment that asserted the opposite) meant every later click on the
    lawn planted something the player never chose, and a click aimed at a sun
    became an unwanted plant. The assertion that encoded the wrong belief was in
    `tools/scenarios/input-feel.mjs` as `C-keep`; it is now `C-consume`.

19. **A sun legitimately covers the cell BEHIND it.** The ball is drawn 0.6 up
    and the far rows are compressed by perspective, so it lands almost exactly
    over the row behind — measured 0.18 against 1.0 for "last pixel that still
    collects". Clicking that cell gathers the sun, which is correct and matches
    PvZ. Do not "fix" this by shrinking the pick area; the defect was the
    sideways reach, not this.

20. **A balance gate built on a FIXED BUILD ORDER measures the bot, not the
    level.** `gate-replay.mjs` ran three hand-written plant lists and reported
    `lost@w12` for all of them, which was read for many rounds as "the endgame
    is overtuned". The lists are finite: once a bot has bought its last plant it
    buys nothing more, and the trace showed it sitting on 1875 sun at wave 12
    with 24 plants on a 45-cell board. That is a bot hoarding, not a level
    being hard. A need-driven bot that collects its sun and spends the bank
    down a priority list wins 2 seeds of 3, at 291-360s with 2-4 of 5 mowers
    left. **The gate is `tools/scenarios/spend-bot.mjs`.** It is two-sided: a
    competent bot must win at least 2 of 3, AND doing nothing (or building only
    sunflowers) must still lose — a level that cannot be lost is not balanced
    either.

21. **"I can afford it" is not "I can place it".** `canPlant()` also refuses a
    seed that is still recharging. A bot that checks only the purse will report
    purchases that silently did nothing, exhaust its per-tick budget on no-ops
    and conclude the level is unwinnable. Every purchase must be confirmed by
    `place()` returning a plant. Related: `remove()` + `place()` is **not
    atomic** — if the replacement is on cooldown the removal stands and the
    player has been handed a free deletion. Check legality before removing.

22. **A SCENARIO MUST NOT IMPORT `harness.mjs`.** The harness runs a scenario via
    a top-level `await import(...)`, so a scenario that imports the harness back
    forms a cycle through a module with a pending top-level await, and node
    exits with `Warning: Detected unsettled top-level await` and no error you
    can act on. The scenario receives `ctx` as its default-export argument; that
    is the only supported way in. Six files in `tools/` had this shape and were
    dead on arrival; they have been removed. Importing a plain helper module
    from `tools/scenarios/` (see `_spend-policy.mjs`) is fine — the rule is
    about the harness specifically, because it is the only module that imports
    its callers.

23. **A script with side effects must have an `isMain` guard.** Importing
    `round.mjs` to check it parses *ran the whole browser suite*, because nothing
    stopped the module body from executing. `ab.mjs`, `round.mjs` and
    `harness.mjs` all guard on
    `path.resolve(process.argv[1]) === path.resolve(fileURLToPath(import.meta.url))`
    and export their constants for importers.

24. **`tools/judge.mjs` is gone; `tools/ab.mjs` replaced it.** Two judges in one
    repo means someone eventually reaches for the one that produced the
    hallucinated round 6. Its lessons — one frame is a noisy instrument, the
    judge must describe before it scores, and a description that contradicts
    the image voids the round — are written into `ab.mjs` and into the gotchas
    above. `balance-probe.mjs` is gone for the same reason: it was one of the
    fixed-build-order instruments whose verdicts were read as facts about the
    level for many rounds.

25. **The camera's `edgeX` is already spent — do not "reclaim" it.** Three
    numbers are coupled across files and they are not obvious from any one of
    them:

    | what | where | value |
    |---|---|---|
    | camera fit boundary | `src/render/camera.js` `frame.edgeX` | 10.00 |
    | parked lawnmower | `src/game/lawnmowers.js` `homeX` | 10.15 |
    | zombie spawn | `src/config.js` `WORLD.SPAWN_X` | 9.60 |

    The mowers already park 0.15 **outside** the fit, so they are already
    clipped at the right edge — the composition was paid for out of their
    framing long ago. The only headroom left is the 0.4 down to the spawn, and
    spending it puts the opening of a wave back outside the frame, which is
    the exact defect round 3 fixed. The mowers also cannot move left to free
    the space: they were at +0.62, only 0.02 tiles from the spawn, and every
    zombie was arriving standing inside one. They now sit 0.55 clear, and that
    clearance is load-bearing.

    The composition formula that follows from this is in `camera.js`:
    `lawnWidthFrac ≈ 0.953 × COLS / (|houseX0| + edgeX)` — at 16:9 the
    horizontal half-angle always binds, so the lawn's share of the frame is set
    by those two numbers and nothing else. Measured, by projecting the board's
    corners with `ZOO.worldToScreen`:

        houseX0 -2.2  ->  lawn 0.7034, strip left of the lawn 0.1952
        houseX0 -1.4  ->  lawn 0.7511, strip left of the lawn 0.1411

    Note the strip is **not** linear in `houseX0` the way the lawn is — the near
    lane's perspective widens the world span behind it, so shrinking the
    cottage buys less than the model predicts and buys nothing at all below
    about -0.9. The cottage's right eave also cannot pass -0.55, because that
    is `WORLD.LOSE_X` and a zombie has to be gone before it clips the wall.

26. **A gate that runs with the real-time loop live is not reproducible.** This
    one cost a round. `spend-bot.mjs` stepped with plain `advance()` while the
    rAF loop was still running, so every one of its 2400 iterations advanced
    0.25 game-seconds *plus* whatever wall-clock happened to elapse in between.
    Machine load changed that, the bot's decision cadence drifted relative to
    the waves, and the same seed played **40 plants in one run and 30 in the
    next**: 2/3 wins once, 1/3 the next time, identical code, identical seeds.
    Nobody could tell a balance regression from a noisy instrument, and the
    natural reading — "the art pass made the level harder" — was wrong.

    The fix, and the rule for anything that measures rather than demonstrates:
    **pause the loop, then step with `advanceDeterministic`.** Pausing stops
    rAF from advancing time; `advanceDeterministic` steps the fixed timestep
    regardless of the pause flag. Together the run becomes a pure function of
    the seed — verified by running it twice and diffing the output. Plain
    `advance()` is for tests that do not care, and is *not* safe for a gate,
    because a gate exists precisely to be compared against a previous run.

    Verify this the moment you write a gate: run it twice and require the
    numbers to be identical. If they are not, the gate is measuring your
    machine.

27. **`Math.random()` in `core/mathx.js` is a trap, though nothing has fallen
    into it yet.** `randRange`, `randInt` and `shuffled` are unseeded, and
    `mathx.js` is imported by six of the game systems. Today the only things
    imported from it are `clamp`, `clamp01`, `lerp`, `damp`, `easeOutBack` and
    `easeInOutCubic` — all pure — and `director.js` shuffles with the SEEDED
    `rng.shuffle`, so the sim really is reproducible. That is a coincidence of
    imports, not a design. Anyone reaching for `randRange` in game logic will
    quietly destroy seed replay and every gate built on it, with no error and
    no visible symptom except numbers that move.

    If you need randomness in game logic, take it from the seeded `game.rng`.
    The `Math.random()` calls in `fx.js` and `audio.js` are fine: they jitter
    particles and dither audio, and nothing in the simulation reads them back.

28. **A capture instrument must freeze its clock too — `ab-capture.mjs` had the
    same defect as the balance gate.** Its `play(seconds)` ran a `Date.now()`
    budget, so how much game time "play 6 seconds" actually bought depended on
    machine load. Across runs the same four frames were photographed at wave 8,
    wave 10 and wave 12, and the "full board" frame was sometimes a level that
    had already ended. Fixed the same way: pause, step with `advanceDeterministic`,
    and let `play(n)` mean exactly n seconds of game time.

29. **A caption is not evidence. `need` makes the frame contain what its label
    promises.** Three separate frames carried labels the picture did not support:
    one captioned "several lanes firing" contained zero zombies and zero
    projectiles; one captioned "inside the life of a comic impact word" contained
    no impact word at all (the blind `advance(1.18)` guessed past a 0.92s word);
    and one caught a chomper's "GULP!" 0.03s after a cherry bomb was planted,
    when the bomb's 1.1s arming time had not even elapsed.

    The judge is a vision model: it reads the caption and believes it when the
    caption and the picture disagree. So every capture declares what it must
    contain — `{zombies: 4, projectiles: 2, fxWords: 1}` — and `snap()` keeps
    playing until the frame satisfies it or the level ends. It is the same
    discipline as `shot()` refusing a menu, one level deeper: **a frame must
    contain the event it is evidence for.**

    And when the event has an identity, require the identity, not just its type.
    "An impact word" was not enough — the reference's word is SPUDOW!! and ours
    is SPUDOW! for a bomb but GULP! for a chomper, so the guard checks that the
    cherry bomb is *gone* before accepting the word as its own.

30. **`ab-capture.mjs` asserts the game is in English.** The judge is calibrated
    against `reference/pvz/level1-10.png` and audits the impact word as
    "SPUDOW!!"; `ab.mjs` VOIDS a round whose description contradicts the
    reference. A frame reading 向日葵 / 第 1 天 is not a translation of the
    reference, it is a different picture, and comparing the two measures our
    Chinese localisation rather than our art. The scenario now reads
    `ZOO_I18N.getLocale()` and throws with the exact command to re-run if it is
    not `en`, rather than quietly producing a round that gets thrown out later.

31. **If a round of measurements looks too clean, it is probably fiction.** A
    scenario whose override was not filtered by type painted all three
    projectile skins with the last one applied, and produced a tidy table of
    confident numbers in which the pea, the snow pea and the fire pea were all
    exactly the same colour. Nothing crashed. Every number had three decimal
    places. It was caught only because identical values across three things that
    should differ is itself a signal.

    The general form: **an A/B override that mutates shared state silently
    applies to every consumer.** Before trusting a table, check that the rows
    differ from each other in the way they are supposed to, and that the thing
    you changed is the thing that moved. Numbers that agree suspiciously well are
    a measurement bug until proven otherwise.

32. **Reason from the reference, not from our own board.** This one cost two
    rounds on a single pea. The first fix was correct in its own terms — the old
    pea was a dark ring with a bright ball floating inside it, two competing
    edges — and it was justified by an argument about figure-ground that held up
    on our lawn. It was also anchored on our lawn rather than on what PvZ does.
    Measured:

        PvZ green pea   rgb(146,214,36)   L=186.7  hue  82.9  sat 83.2%
        PvZ LAWN        rgb(11,151,22)    L=111.9  hue 124.7  sat 92.7%
        our lawn        rgb(87,173,58)    L=146.4  hue 105.0  sat 66.0%

    PvZ's pea is +75 L **above** its lawn. We had taken ours to 40 L **below**
    ours. Our lawn is 25 L brighter and 20 degrees less yellow, which is why
    copying PvZ's hue verbatim still leaves us 25 degrees of hue gap where PvZ
    enjoys 42.

    Three lessons, and the middle one is the expensive one. First, a locally
    coherent argument is not the same as a correct one. Second, **"PvZ does X"
    is a memory until it has been sampled** — an agent asserted a PvZ delta-L of
    about 10 that turned out to be invented, and the invented number survived
    long enough to justify a real change. Third, when comparing against a
    reference, measure **both** sides: the thing you are copying AND the thing
    you are copying it onto. Half the comparison is the background.

33. **`git add -A src` while an agent is working will commit its half-finished
    file.** This is the third time in this project that a measurement rule I
    wrote down myself got broken in the same session, so it is worth stating as
    a mechanic rather than a intention:

    I ran `git add -A src` to commit the pea work while the zombie agent was
    mid-edit. Its commit `0fabdff` — captioned "Peas: match PvZ's polarity…" —
    contains `shirtHi` in `src/art/zombies.js`, which is that agent's unfinished
    second pass and a **broken intermediate**: it tints a lit plane with a vertex
    colour on a `spec.shirt` material, which multiplies and renders it darker.
    The agent noticed by running `git log -S shirtHi`, re-baselined from
    `b98ebbf`, and recovered — but it should not have had to.

    The rule that actually holds: **commit the specific paths you changed, and
    check `git status --porcelain` immediately before and after `git add`.** If
    the list contains a file you did not expect, you are about to steal somebody's
    work-in-progress. `git add -A` over a whole directory is fine on a quiet tree
    and actively dangerous on a busy one.

34. **The blind judge's individual axes are noise; only the aggregate margin is
    a measurement.** Measured, not assumed — the same four frames judged three
    times with nothing changed between the runs:

    | axis | delta | spread over 3 judgements |
    |---|---|---|
    | READABILITY | −0.5 | −1 .. −0.5 |
    | ART | −2 | −2 .. −1 |
    | COMPOSITION | **+1.5** | **−1 .. +1.5** |
    | FEEL | −2 | −2.5 .. −2 |
    | PARITY | −2 | −2 .. −2 |
    | **mean margin** | **−1.00** | **−1.50 .. −1.00** |

    **COMPOSITION flipped from −1 to +1.5 across judgements of an identical set.**
    The reference's own scores moved too (ART 8→9, READABILITY 9→8): the judge
    does not reliably hold its own ground truth either. The aggregate margin,
    over the same three runs, spanned only half a point.

    The consequence is structural and it has been wrong for several rounds: the
    loop has been steering on `worstAxis`, which this data shows is close to
    random. Round 7 was dispatched on READABILITY −1.5 and round 8 on ART −2,
    and both of those axes move by more than their own value between judgements.

    **Steer on the margin, and on evidence that is not the judge at all.** The
    pea and zombie fixes were justified by measured luminance against the
    reference — numbers that do not move when you ask twice. That is why they
    were worth doing even though the judge could not confirm them.

    `ab.mjs --repeat N` now reports the median with a per-axis spread and the
    margin range, and warns when the sign of the verdict flips. Use it. A round
    without `--repeat` is a single sample, and a single sample cannot answer the
    only question a round exists to answer.

## The critic API — `window.ZOO`

Present in the shipped build. A harness that needs the builder's cooperation is a
harness that can be lied to.

## The blind A/B — `tools/ab.mjs`

```powershell
node tools\ab.mjs --frames shots\f1.png,shots\f2.png,shots\f3.png,shots\f4.png `
                   --theirs reference/pvz/level1-10.png
node tools\ab.mjs --ours shots\a.png --theirs reference/pvz/level1-5.png --noflip
$env:AB_VERBOSE="1"   # also print the judge's raw descriptions
```

**`reference/pvz/level1-10.png` is the right reference. Do not change it.** A
previous note in this repo suggested swapping to `level1-8`/`level1-5`; that was
wrong. `level1-8` is the seed-chooser screen, not a game. `level1-5` is a real
frame but a nearly empty lawn, which is the "quiet frame" trap that made round 4
read 6.5. The judge rejected `level1-10` once by claiming "SPUDOW!! is not from
PvZ" and that it "shows 6 rows" — it is a genuine PvZ frame with 5 rows and the
most PvZ thing in the game on it. The instrument was fine; the reading was not.

`ab.mjs` exists because a single static frame is a noisy instrument for a game
whose whole point is what happens over time: four rounds of one-frame judging
scored 6.2 / 6.9 / 7.4 / 6.5 while the build improved throughout, and the FEEL
axis alone swung 5-7 on whether an impact happened to be on screen at capture.
So a round is now:

1. **Per-image, multi-frame.** Each side scored alone on one rubric, ours as a
   median over several frames. The number that means something.
2. **Describe before judging.** The judge must first report rows, seed bar,
   impact word, HUD text and subject counts.
3. **Void the round on a contradiction.** `REFERENCES` in `ab.mjs` records the
   ground truth per file. A description that contradicts it voids the round
   rather than scoring it. Only unambiguous facts are audited (rows, seed bar,
   impact word) — **column count is collected but never audited**, because
   plants do not fill every column and all three plausible readings are
   legitimate. The first run voided a round over 9-vs-7 columns on a perfectly
   good file; a gate you cannot pass by looking carefully just teaches people to
   ignore gates.
4. **Side by side, blind, last**, so it cannot colour steps 1-2.

A void round prints its numbers but says `NOT SCORED`. Do not quote one.

```js
ZOO.state()                    // full honest snapshot: sun, plants[], zombies[], wave, fps, draw calls
ZOO.catalog()                  // every plant and zombie with its numbers
ZOO.cellToScreen(col, row)     // where to aim a synthetic mouse click
ZOO.worldToScreen(x,y,z)
ZOO.advance(seconds)           // deterministic fast-forward, ignores real time
ZOO.setSpeed(v) / ZOO.pause() / ZOO.resume()
ZOO.restart(seed)              // honours the seed; replays are deterministic
ZOO.startLevel(seedTypes?)     // get past the title screen / seed chooser
ZOO.screenState()              // which overlay and banners are mounted right now
ZOO.threatByLane()             // the one-glance read: nearest zombie per lane, cells to house
ZOO.audioState() / ZOO.audioPlay(name) / ZOO.audioTrack(name)
ZOO.select(id) / ZOO.plant(id,col,row) / ZOO.remove(col,row) / ZOO.shovel(bool)
ZOO.addSun(n) / ZOO.collectAllSun() / ZOO.spawn(type,row) / ZOO.startWave()
ZOO.eventLog                   // [{t, name, payload}] of UI/feedback events that fired
ZOO.help()                     // self-documenting list of the above
```

## Testing your work

```powershell
node tools\harness.mjs shot myshot.png                  # load + screenshot + state
node tools\harness.mjs run tools\scenarios\basic-play.mjs
node tools\harness.mjs look shots\myshot.png --prompt "describe what you see"
```

`tools/scenarios/basic-play.mjs` is the reference scenario. Write your own for
your subsystem. **Always look at the screenshot you produced** before reporting
done — `read_image` on the PNG, not a description of what you intended.

Remember seed recharges: you cannot plant two of the same plant back to back
without advancing game time.

### The console is part of the result

`tools/harness.mjs` prints one line per run:

```
REPORT console: clean, 0 warning(s), 0 request failure(s)
```

`tools/suite.mjs` **fails a scenario whose console had errors**, or that never
printed a line at all. A page that is throwing every frame will otherwise print
its assertions as PASS while the tab is on fire, and that is exactly the class
of bug a critic should not have to find by hand. Warnings are reported but do
not fail the gate — Three.js is chatty about recoverable things.

So: never claim a scenario passes without quoting its `REPORT console` line.

### Scenarios that move something must freeze the clock

`window.ZOO.pause()` at the top, `window.ZOO.advanceDeterministic(s)` to move
time. With the real-time loop running, the gap between "where do I measure this"
and "where do I click" is enough for a moving object to have moved: measured
295 px of drift on a falling sun at y=3.6, which no amount of correctness in
the code under test can survive. A scenario whose only failure is a
moving-target miss is a broken scenario, not a broken game.

### `Zombie.x` is a getter

`z.x = 4.5` is a **silent no-op** — `x` reads `group.position.x`. Set
`z.group.position.x`. A scenario that quietly fails to move a zombie will then
report that whatever it was testing does not work, and you will go looking for
a catastrophic bug in the blast code that was never there.
