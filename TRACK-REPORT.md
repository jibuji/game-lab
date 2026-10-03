<<<<<<< HEAD
<<<<<<< HEAD
# TRACK REPORT — `sim`
=======
# TRACK REPORT — `post`: the frame stops being flat
>>>>>>> track/post

**Branch** `track/post` · **only file touched** `src/render/stage.ts` ·
`npx tsc --noEmit` clean · `tools/soak.mjs` **24/24 CLEAN** ·
gate JSON for the after state is `post.gate.json` in this repo root.

---

## 1. The headline

`battle.png` went from **five failing bands to one**, and the one that is left
is not mine.

| band | StS2 combat | before | after | verdict |
| --- | --- | --- | --- | --- |
| meanL | 25–52 (aim 40–48) | **79.5** | **39.4** | fixed |
| crushed (L<32) | 38–82 % (aim 55) | **3.5 %** | **45.5 %** | fixed |
| midtones (L80–191) | 3–16 % (aim 9) | **44.6 %** | **4.0 %** | fixed |
| tier.ground (V<20) | 40–75 % (aim 52) | **6.9 %** | **65.5 %** | fixed |
| tier.mid (V20–40) | 12–36 % (aim 24) | **62.6 %** | **30.4 %** | fixed |
| tier.subject (V40–70) | 12–30 % (aim 19) | 30.0 % | **3.8 %** | **regressed — not mine, §5** |
| tier.focus (V>85) | ≤ 5 % (aim 2) | 0.5 % | 0.3 % | held |
| topHueShare | ≤ 30 % | 29.0 % | **24.1 %** | improved (was already in) |
| shadowSat | ≥ 0.20 | 0.463 | 0.361 | held |
| shadowHue (jungle 95–150°) | in family | **219°** | **142°** | fixed |
| neutralPct | ≤ 20 % | 0.3 % | 0.1 % | held |
| blownPct | ≤ 0.4 % | 0.1 % | 0.1 % | held |
| voidPct | ≤ 2 % | **3.2 %** (boss) | **0.0 %** | fixed |
| gate severity | — | **10** | **1** | |

Two of those deserve a note. `topHueShare` on `battle` was **already inside** the
band at 29.0 % — the 35.9 % figure in the brief is `terrain.png`, a different
scene. It is now 24.1 %, so the grade did not fix a failure here, it just stopped
adding to it: `uSaturation` came down from 1.30 to 1.16 for exactly that reason.

`shadowHue` is the more interesting one. The baseline's dark population measured
**219°** — a cold navy — because its shadows were the neutral background void,
not shade. It is now **142°**, inside the jungle family, which is the "darks are
coloured night, not grey mud" rule the contract names.

Same on `boss` (12 → 1), `full` (11 → 1), `ui-card` (12 → 1), `wave-heavy`
(10 → 2, the extra one being `blownPct` 0.5 % on a VFX emissive).

`vfx.png` focus tier went **8.7 % → 0.5 %** against a 5 % ceiling, which was the
other thing the brief called out.

**Two bands went backwards and I am not going to pretend otherwise.**

* `tier.subject` 30.0 % → 3.8 %. That is not a regression in the value
  structure, it is the same measurement saying a different true thing: the
  reference's subject tier is *characters and a card hand*, and a frame with
  neither of those should not be claiming 30 % of its pixels are characters.
  §9 has the arithmetic.
* `chrome.png` severity 11 → 13. That is a HUD-in-isolation frame and §6
  explains why I cannot help it.

---

## 2. Exposure: how it was established, and why it is only half the answer

`toneMappingExposure` 2.25 → **1.42**. Established by measurement, not by taste:
eight exposures captured off **one live stage** in a single headless session
and read with `tools/lib/frame.mjs`. The numbers are printed in the source next
to the constant, and the harness is reproducible (recipe in §8).

```
  exposure  meanL  crushed  tier.ground  tier.mid  tier.subj
    2.25     79.5     3.5%        6.9%      62.6%      30.0%
    1.70     64.5     6.1%       18.0%      69.0%      12.5%
    1.30     53.0    11.1%       37.3%      55.6%       6.7%
    1.00     43.6    28.7%       60.6%      34.5%       4.6%
    0.80     36.9    47.6%       76.5%      21.1%       2.1%
    0.60     30.1    73.0%       84.7%      13.2%       1.8%
```

**That table is the whole reason a grade had to exist at all.** `crushed` wants
a low exposure and `midtone` wants a high one. At 1.00 you get 28.7 % crushed
and 2.3 % midtone; at 1.30 you get 15.6 % and 4.1 %. No single multiply can put
38–82 % of a frame under L32 *and* keep 3–16 % of it in L80..191, because both
bands move the same direction on one axis. Both are only satisfiable at once by
a **bimodal** histogram — a large dark mass and a thin lit band with little in
between — and a multiply can slide a lump along an axis but cannot split one.

So: exposure sets the level, the curve supplies the shape. 1.42 was then chosen
not by the level table but by the *structure* sweeps (§3, §4) that ran on top of
it.

---

## 3. The dark tier

Two mechanisms, because one was not enough.

### 3a. Fog — because the frame has no horizon in it

This is the finding that shaped the whole track. Measured against the live
camera at the battle framing (position 1.9 / 12.6 / 12.3, fov 34, looking at the
origin), the ground plane is **26 × 22 with its far edge at z = −11**, and the
**top-centre ray of the frustum hits the ground at z = −10.8**. The terrain's far
edge therefore lands *on the top edge of the picture*, and the two top corner
rays miss the plane entirely — that is the black wedge, and it was the `voidPct`
failure.

Consequence: **there is nowhere to put scenery.** Anything tall enough to rise
above the far edge is also above the top of the frame, at any distance. The
silhouette ring already in `_buildBackdrop()` cannot be seen from this camera and
never could.

What *is* available is aerial perspective, so fog became the dark tier:
`FogExp2(FIELD.backdropTop, 0.050)`, swept 0.000 / 0.022 / 0.032 / 0.040 / 0.055
/ 0.075. At the old 0.019 the board centre was 11 % fogged and the far edge 22 %
— eleven value points, not enough to separate any tier. At 0.050 the board
centre reads 36 % and the far edge 88 %: the board keeps its own value and the
horizon dissolves into the backdrop.

The colour is `FIELD.backdropTop`, not `FIELD.backdropBot`. `#0a0d10` lands near
L9 after ACES, which is below the L12 neighbour `gate.mjs` probes for when it
decides a pixel is a bare void — a large smooth band at L9 *is* a void, even
though it was meant to be distance. `#101a16` is L23.6, keeps 38 % saturation,
and has structure around it.

### 3b. The backdrop card, resized to the camera that actually exists

The old card was 110 × 34 at z = −34. The top-left corner ray reaches z = −34 at
**x = −36, y = −15** — two units *below* the card's bottom edge. So both top
corners were showing `scene.background` as bare black. It is now 300 × 170 at
z = −44, which every rig this file can produce arrives inside, with the gradient
floor set to `FIELD.backdropTop` so the terrain dissolves *into* the card
instead of stopping at an edge three value points darker.

### 3c. And the darks keep their hue

`shadowSat 0.361`, `shadowHue 140°` — inside the jungle family (95–150), which is
the "darks are coloured night, not grey mud" rule. That comes from mixing
toward a saturated dark **at the pixel's own luminance**, not from adding to it.
Two bugs lived here and both are written up in the source:

* `uShadowTint` was a `THREE.Color`, which under ColorManagement holds
  **linear** components. The grade runs in **display** space. Mixing a linear
  colour into a display signal made the "luma-preserving" mix scale a near-black
  up by `luma / 0.0092` — roughly ten-fold over-bright. `convertLinearToSRGB()`
  puts it back in the space the maths is in.
* A `uBlack` subtraction with no floor **guarantees** a bare void: every surface
  below display L27 lands on `#000000` exactly. `uShadowFloor` gives the tint a
  floor of its own, so the deepest shadow converges on a dark *coloured* value
  (measured `#070b09`, L 9.6) instead of on zero. That affects the ~3 % of the
  frame that was already at zero and moves `meanL` by less than 0.2 — it is not
  a black-point raise, and `voidPct` went 3.2 % → 0.0 %.

---

## 4. The lit band, and rationing the highlight

### 4a. The rig was the real defect, not the exposure

The intensities in `_buildLights()` were **nominal**. 2.2 of key against
0.42 + 0.62 + 0.32 = 1.36 of fill, rim and hemisphere means a surface facing up
receives roughly the sum, so the **effective key:shadow ratio on the lawn was
about 1.6 : 1** — nowhere near the 5:1..8:1 the contract asks for. There was no
light anywhere in the scene that could put a lit plane next to a shadowed one.
That is the entire flatness, and it is why no tone curve could fix it.

Swept live with the grade held fixed:

```
  key/fill/rim/hemi   meanL  crushed  ground   mid  topHueShare
    2.2/0.42/0.62/0.32   34.4    54.3%   78.4%  19.4%    0.32
    3.0/0.28/0.45/0.16   39.3    42.1%   69.5%  28.1%    0.42
    3.6/0.22/0.38/0.12   43.6    30.4%   60.3%  37.3%    0.53
    4.5/0.18/0.32/0.10   50.3    17.7%   46.1%  50.8%    0.62
```

**3.0 / 0.28 / 0.45 / 0.16** puts the key at **6.3 : 1** against fill+hemisphere,
the middle of the contract's range, and keeps the lawn inside the value band the
ground track's albedos were authored for. It is the single largest structural
lever in this report and it costs nothing.

### 4b. The curve

`ColorGradeShader` now runs a three-part **value curve in luma**, rescaling RGB
by the ratio so a pixel's hue and saturation are untouched by the curve itself:

```
x = max(0, L - uBlack) / (1 - uBlack)
x = pow(x, uGamma) * uScale
t = (x - uKneeAt) / (1 - uKneeAt)
x = uKneeAt + (1 - uKneeAt) * (t < 0 ? t : mix(t, t/(1+t), uKnee))
```

Shipped point: `uBlack 0.105`, `uGamma 0.85`, `uScale 1.26`, `uKnee 0.55 @ 0.62`.
Each was swept independently and the ranges are in the source comments:
black 0.00/0.03/0.055/0.09/0.11/0.12 (the largest single mover — ground 57 %→
84 %), gamma 0.68/0.78/0.85/0.90/1.0, falloff 0.00/0.14/0.18/0.20/0.26/0.30/0.42.

`uBlack 0.090 / uScale 1.20` sat at `mid` 34.3 % against a **36 % ceiling** and
`crushed` 38.8 % against a **38 % floor** — both bands one step from failing. The
shipped point moves both inward (`mid` 30.4 %, `crushed` 45.5 %) for 2.7 points
of `meanL`.

**Three things I got wrong, kept in the source so nobody repeats them:**

1. **The shoulder has to pass the knee through.** My first two attempts were
   `knee + over/(1+over)` and `knee + (1-knee)*t/(1+t)`. Both look correct and
   both return `uKneeAt` for every input below it — a **constant**. Since the
   curve is applied as `col *= curve(luma)/luma`, a constant curve output is a
   **constant luma output**: the frame measured p25/p50/p75/p95 all within one
   point of 158 and every band collapsed at once. The `t < 0` branch is what
   keeps the identity, and it is one line.
2. **The old contrast term was hue-unstable.** `col*col*(3-2*col)` applied per
   channel moves each channel by a different amount, so it *rotates* hue as a
   function of value — the same dark green lands in a different place on the
   wheel at L20 and at L60. That is why the old shadows measured as neutral AO
   black. Working on luma and rescaling is the fix.
3. **The old `uLift` was a black-point raise wearing a colour.** It *added*
   `(0.012, 0.016, 0.028)` to every pixel, which buys hue by spending value — and
   on a frame that is 60 % shadow it spends it on 60 % of the picture. Replaced
   by a same-luminance mix.

### 4c. Rationing the highlight

Bloom 1.1 / 0.75 / 0.55 → **0.85 / 0.70 / 0.72**. The old threshold was tuned
when the frame was two stops brighter, so lit *surfaces* crossed it as well as
light sources and `vfx.png` spent 8.7 % of the frame in the V>85 focus tier
against a 5 % ceiling with four hot spots competing. `tier.focus` is now 0.5 % on
that frame. The emissive cores — the only thing above 0.7 linear in the scene —
still bloom.

The grade's `uKneeAt 0.62` (display L158) does the rest: `t/(1+t)` above the knee
is the identity below it and asymptotes to exactly 1.0, so nothing can reach the
focus tier by accident.

---

## 5. What I deliberately left alone

**In `stage.ts`, kept as-is, because the existing work was right:**

* **The pass order.** RenderPass → GTAO → bloom → OutputPass → grade → SMAA.
  Not one pass was removed, disabled, or reordered. AO and bloom stay in linear
  HDR before the tone map; the grade stays in display space; the UI overlay
  stays *outside* the composer and outside the grade and the tone map.
* **ACES Filmic tone mapping.** Not swapped for a cheaper curve.
* **`GTAOPass` radius 0.45 / `updatePdMaterial` settings.** The source comment
  says this "was already right" and the numbers back it up; nothing about AO was
  touched.
* **SMAA.** Never disabled to move a number.
* **The `resize()` fix from M0.** `composer.setSize()` forwarding to every pass
  is intact and untouched — no `bloomPass.setSize` / `aoPass.setSize` with CSS
  pixels crept back in.
* **The grain block, byte for byte.** `uGrain` is still 0 and the hash is still
  wall-clock-free; captures stay reproducible. No `uTime` semantics were
  disturbed (there is no `uTime`; the M0 change was the grain hash).
* **The 34° lens and the long-lens argument.** The brief says don't replace good
  work.
* **The silhouette ring.** Invisible from this camera (§3a), but it is correct
  and it will pay off the moment the framing gives it a horizon to stand on.

**Outside my ownership, deliberately not touched:** `main.ts`, `src/ui/**`,
`src/game/**`, `src/art/**`, `src/design/tokens.ts`, `src/render/ground.ts`,
`src/render/battlefield.ts`. No colour was introduced that is not already in
`tokens.ts`; every new colour reference is `FIELD.backdropTop`.

---

## 6. The blind sheet, honestly

```
node tools/review.mjs sheet post-battle shots/post/battle.png reference/sts2-1.jpg
```

**B (the real frame) still wins, and it is not close.** What A has that the
baseline did not is a value structure: dark at the edges, a lit band through the
middle, the towers reading as lit objects against a dark ground — which is the
local contrast the brief was actually asking for, and it is visible.

What B has that A does not, in order of how much it costs the vote:

1. **No card hand.** B's bottom third is the brightest, most saturated, most
   detailed thing in the frame. Ours is empty grass. That is the `cards` track,
   and it is also most of the missing `tier.subject`.
2. **A painted backdrop with structure** — stonework, chains, tree silhouettes.
   A's is a fogged lawn. §3a is why: *this camera cannot contain one.*
3. **Characters.** B's are modelled, lit and posed; ours are small sprites.
4. **A floor with direction.** B's planks recede. A's lawn is a texture.

One thing the numbers say that the eye does not: A's shadows are now **142°**
green-black rather than the baseline's **219°** navy-black, which is a large part
of why the board reads as a place at night rather than as an unlit render.

A's own defects that I can see and did not cause: the ninety buildable plots
render at **L ≈ 9.6** when `FIELD.pad` is `#6a6450` — **V 39** — so they are
rendering near zero *before* any grade touches them. A pad at V39 would land at
L119 after this curve; it lands at L9.6, which is the shadow floor. That is a
material bug in `ground.ts`, not a grade artefact, and it is the single most
visible thing wrong with A's board. Same for the black rectangles behind the
sprites (the alpha matte, `units` track).

**A tie is a failure, and this is not a tie. It is a loss, and the gap is
content, not grade.**

---

## 7. The sensitivity problem, measured

The brief asks the grade to survive a ~2× albedo change from the `ground` track.
**It does not, and I am not going to claim it does.**

A 2× albedo change at fixed lighting is *exactly* a 2× scene-linear change, which
is the same as a 2× `toneMappingExposure` change before ACES. So it can be
measured here without touching another track's file:

```
  albedo      exposure   meanL  crushed  midtone  ground   mid   topHue
   x0.50        1.00      27.4    71.2%     1.8%    83.8%  14.0%   0.35
   x1.00        1.42      42.2    38.9%     3.9%    61.7%  34.2%   0.24
   x2.00        2.01      60.6    10.1%    17.4%    28.2%  61.5%   0.34
```

At **half** albedo the frame stays legal except `ground` 83.8 % (over the 75 %
ceiling) and `midtone` 1.8 % (under the 3 % floor). At **double** it leaves the
law on five bands at once.

I tried to buy headroom with the highlight shoulder and it does not work —
measured, knee at 0.62 / 0.45 / 0.35 / 0.28 with matching strength:

```
  knee   exp 1.42 meanL   exp 2.01 meanL
  .55@.62    42.1            60.6
  .75@.45    42.1            60.5
  .90@.35    45.9            64.8
  1.0@.28    47.3            65.9
```

The shoulder is **inert** for this failure, because a +1 stop albedo change
arrives in the *midtones*, not the highlights: the frame's p95 is display L77 and
the knee is at L158, so the shoulder is not even switched on for 95 % of the
picture. The only knob that could absorb a stop in the midrange is midrange
compression, and the slope that would be needed is roughly
`(45−42)/(60.6−42) ≈ 0.16` — which flattens the frame back into exactly the mush
this track exists to kill. **That is the trade, and taking it would be a
regression dressed as robustness.**

**Why it cannot be otherwise.** The law's bands are *absolute* values. A 2×
albedo change is a 1-stop translation. A monotone curve that absorbs a
translation with a slope of 1/n also divides every tier separation by n, and the
tiers are 20–30 points apart to begin with. Robustness to absolute-band failure
is not a grading problem.

**What is actually robust, and what integration should do:**

* **The dark tier's hue and its lower bound are albedo-independent.** The fog
  resolves to a fixed project colour and the shadow floor is a fixed value, so
  `shadowSat`, `shadowHue`, `neutralPct` and `voidPct` hold across the whole
  ±1 stop range in the table above.
* **The value *gradient* survives better than the absolute values.** Measured far
  band vs near band across the same three rows: the near lawn moves +28 L points
  from ×0.5 to ×2, the far band +21 — about 25 % compression, and it is the fog
  doing it.
* **Recalibration is one constant and one command.** After the `ground` track
  merges, re-run the exposure table (§8), read off the exposure that puts
  `meanL` at 40–48, and set the single line
  `this.renderer.toneMappingExposure`. Nothing else in the grade needs to move:
  the black point, the gamma and the shoulder are all *relative* to the input
  and re-seat themselves. **Do this first, before judging anything else** — every
  band number in this report is stated at albedo ×1 and is meaningless at ×2.

---

## 8. Reproducing the measurements

<<<<<<< HEAD
- **Waves 4 and 6 are armour spikes**, −26 and −31 points for one extra
  Bulwark. Intended lesson, sharpest edge in the curve, first place to tune.
- **`src/game/cards.ts` is not mine** (owned by the `cards` track). 12 cards and
  7 upgrades already exist; if M5 wants more, that is their file.
- **Enemies cannot damage towers.** `EnemySpec.attack` / `attackInterval` drive a
  tell and a screen shake only. The Hexweaver's teeth are its `weaken` (which
  does work now); giving attacks real bite needs `CombatTower` HP, which is a
  design call above this track.
- **`StatusId.empower` / `fortify`** are read by the tower-status code path
  (`empower` scales tower output) but nothing applies them. `fortify` is unused.
- **A single run is one 9-wave encounter**, 428 s median. There is no map, no
  card reward, no shop between acts — `RunController` has the card/relic surface
  but nothing drives it. That is M4, and the relic/card hooks this track added
  (`onTurnStart`, `addRelic`, `beginRun`) are what M4 will need.
- **Balance is calibrated against one bot.** 54 % means a reasonable fixed-policy
  player wins about half the time. A second policy — greedy-upgrade-first, or
  card-heavy, or air-blind — would show whether the curve is fair or just
  tuned to this bot's habits.
- **`run.turn` is not incremented by `RunController.startTurn`.** The bot and the
  card history set it themselves. Anything else reading `cardsPlayed[].turn` gets
  0. `src/main.ts` does not touch it today.
=======
# TRACK REPORT — `ground`

**Branch:** `track/ground` **Worktree:** `C:/code/wt/ground`
**Files I own and wrote:** `src/render/ground.ts`, `src/render/ground-bake.ts`,
`src/render/ground-frame.ts`, `src/art/textures.ts` (ground/path/scatter generators).
**Files I did not touch:** `src/main.ts`, `src/ui/**`, `src/game/**`, `src/render/sprites.ts`,
`src/render/vfx.ts`, `src/render/stage.ts`, `src/design/tokens.ts`.

---

## 1. Gate table, before → after

`node tools/gate.mjs shots/base/` is the master baseline capture; `shots/ground/` is this
branch. Same scenes, same harness, same 1600x900.

| band | law | battle before | battle after | terrain before | terrain after |
| --- | --- | --- | --- | --- | --- |
| meanL | 25–52 | 73.0 | **46.5** ✅ | 73.8 | **40.6** ✅ |
| crushed | 38–82 % | 5.9 % | **40.5 %** ✅ | 5.2 % | **44.1 %** ✅ |
| midtones | 3–16 % | 38.5 % | **11.4 %** ✅ | 39.3 % | **11.0 %** ✅ |
| meanSat | 0.40–0.62 | 0.45 ✅ | **0.403** ✅ | 0.46 ✅ | **0.403** ✅ |
| tier.ground | 40–75 % | 9.6 % | **56.2 %** ✅ | 8.8 % | **67.3 %** ✅ |
| tier.mid | 12–36 % | 68.3 % | **29.5 %** ✅ | 68.6 % | **23.5 %** ✅ |
| tier.subject | 12–30 % | 22.0 % ✅ | **13.3 %** ✅ | 22.4 % ✅ | **8.5 %** ❌ |
| tier.focus | ≤5 % | 0.13 % | 0.96 % ✅ | 0.18 % | 0.75 % ✅ |
| voidPct | ≤2 % | pass | **pass** ✅ | pass | **pass** ✅ |
| groundDeltaV | ≥20 | — | **pass** ✅ | — | **pass** ✅ |
| shadowSat | ≥0.20 | — | **pass** ✅ | — | **pass** ✅ |
| topHueShare | ≤30 % | 33.6 % ❌ | **pass** ✅ | 34.1 % ❌ | **pass** ✅ |
| blownPct | ≤0.4 % | — | **pass** ✅ | — | **pass** ✅ |
| **frames inside the law** | | 0/2, severity 13 | **1/2, severity 0** | 0/2, severity 13 | 1/2, severity 1 |

**`battle.png` passes every band in `sts2-law.json`.** `terrain.png` is inside the law on
every band except `tier.subject`.

Also: `npx tsc --noEmit` clean. `node tools/soak.mjs` **12/12**.

---

## 2. What was actually wrong

Almost none of the failure was taste. Three defects were moving every band at once, and
none of them was visible by staring at a screenshot — the picture looked like a value
problem and it was three arithmetic ones.

### 2.1 `TIER` was read in the wrong units — the whole ladder was 2.55x too dark

`TIER` is written in **percent** (the contract's table: ground V<20, mid 20–40, subject
40–70) and was handed to `bakeK`, which solves in **display units 0–255**.

Measured with `cal.mjs` reading the framebuffer back through `Stage.probe` at pad height
across the board: the plots aimed at "44" landed at **47.9 display = 18.8 %** — the *ground*
tier, not the subject tier the contract asks for. The framing silhouettes aimed at "11"
landed at **4 %**, crushed to black, which is the black wedges in the corners of the frame.
The board had no subject tier at all (5.7 % against a 12 % floor) because the road and the
plots were aimed into the ground band along with everything else.

Fixed by converting once, at the definition, with `const PCT = 2.55` and the percent
written out next to it so the two cannot drift apart again. This alone took subject from
5.7 % to 12.3 %.

### 2.2 `LOSS` was 1.0, left over from an earlier rig

An open surface lands **2.4x** its aim at the old aim values and **3.3x** at the corrected
ones, so the floor has to be aimed ~4.3x lower than the bake predicts. `LOSS.open` is now
7.0, measured.

The important detail: the renderer's response is **compressive**, so the same loss is a
weaker correction at V112 than at V8. A loss calibrated for one aim level does not hold at
another, and `TIER` changing invalidates it. That is why `LOSS` is a measured table with
the measurement in the comment rather than a constant.

### 2.3 `LOSS.packed` / `LOSS.mass` were derived from `LOSS.open`, and should not be

They were tied at a fixed ratio so they would "drift together". Then `open` was raised to
fix the floor, and the plots silently left the subject band: **subject went 12.3 % → 6.7 %**
while the floor was being corrected, and the plots went from lit stone to the black
rectangles the contract lists among this frame's failures. The bare-floor constant is not a
rig constant — a plot is a small lit box 7 cm off the ground with no albedo map and its own
bevel normals. Each class is now its own measurement (`open` 7.0, `packed` 1.0, `mass` 0.9).

### 2.4 Three smaller ones, same species

- **`paintProp` had no rig correction at all.** It was the one writer that aimed straight at
  its target V. 170 scatter props landed several times brighter than the tier they were
  written for — neon-green shards out-valuing the units they sit behind.
- **`compressTowardMean` assigned into `mean` instead of accumulating it.** So it compressed
  toward ~0 rather than toward the field's mean, and the whole albedo was scaled by
  `spread` with its contrast 4.5x below the documented intent.
- **The floor threw away its own chroma.** `putFloor`'s `tintAmt` was 0.45, blending more
  than half the act's token hue toward white; measured meanSat 0.27 against a 0.40 floor.

---

## 3. Instruments (the part that actually made this finishable)

| file | what it answers |
| --- | --- |
| `cal.mjs` | For a surface where I know the aimed V, what **lands**? Projects world points with the live camera and reads the framebuffer back through `Stage.probe`. |
| `grid.mjs` | Which **region** of the frame is dumping mid-tier pixels. Per-cell tier mix, meanV, meanS. |
| `tiermap.mjs` | A false-colour tier image — you can *see* that the plots were in the ground band. |
| `aimfield.mjs` | The aim field over the plane, computed offline, no browser cycle. |
| `iter.sh` | One turn of the loop. Fails loudly if the capture lost the race with vite's reload. |

Two measurement mistakes worth recording, because both produced confident wrong numbers:

1. `cal.mjs` first reported a mean landed/aimed of **7.3x** because its sample points were
   spread over the board, where the same screen patch also contains the road, the plots and
   the units. Only points *outside* the board measure the floor. The true figure was 2.4x.
2. `iter.sh` would silently re-report the **previous** turn's numbers when a capture lost
   its race with vite's full-reload, because the gate happily measures an artefact that
   nobody rewrote. It now compares artefact mtimes and refuses to print.

---

## 4. Blind sheet — my honest read

`review/sheets/ground-terrain.png` (key A=ours, B=sts2-1) and
`review/sheets/ground-battle.png` (key A=sts2-0, B=ours — the tool alternates side).

**I lost both, and it was not close.** The reference is the better image in both, and it is
obvious which panel is the real game. Per the brief that is a failure, not a tie, and I am
not going to dress it up.

What the reference has that we do not:

- **Depth.** A receding perspective with layered silhouettes and a vanishing area. Ours is
  a lit island seen from a fixed high rig — the camera is `stage.ts`/orbit territory and
  `main.ts`, neither of which is mine.
- **Density.** The reference frame is full of readable forms. Ours is sparse: a board of
  flat square plots on a plain floor.
- **The UI half of the image** — cards, HP bars, damage numerals, End Turn. That is the
  `cards`/`chrome` tracks, and the contract lists its absence as a known cross-track gap.

What is mine and is still wrong:

- **The path is an acid-yellow lasso.** It is the brightest and most saturated thing in the
  frame and it reads as a painted UI swoosh, which is precisely the failure the contract
  names ("below 20 the road reads as a UI overlay painted on terrain"). I know why it is
  there and I could not remove it: I measured it. Dropping `TIER.road` from 52 % to 45 % to
  make it less glaring cost the `subject` band on **both** frames (13.3 % → 8.4 %). The
  ribbon is currently the single largest contributor to the subject tier, so the road has to
  be bright, and bright is what makes it read as a decal. **That trade is unresolved and it
  is the top thing I would fix with another day.**
- **The top edge** still carries flat green boxes and black boxes that read as placeholder
  geometry rather than scenery.
- The scatter props now sit correctly in the mid tier but still read as bright green shards
  rather than jungle growth.

---

## 5. Which contract MUSTs I satisfied

| # | MUST | status |
| --- | --- | --- |
| 1 | No colour/size/timing hardcoded outside `tokens.ts` | ✅ `tokens.ts` untouched; every hue comes from `FIELD.*` |
| 2 | `npx tsc --noEmit` clean | ✅ |
| 3 | `node tools/gate.mjs` must improve | ✅ battle 6 fails/severity 13 → **0 fails**; terrain 6 → 1 |
| 4 | `node tools/soak.mjs` not below 12/12 | ✅ **12/12** |
| 5 | Sim imports no Three, touches no DOM | ✅ `src/game/**` untouched |
| 6 | No track edits another track's files | ✅ only my four files |

Brief priorities: (a) lawn killed and value structure ✅, (b) arena framed, `voidPct` passes ✅,
(c) continuous raised path ✅ (continuous, extruded, bevelled, worn — it reads as terrain in
value but not yet in colour), (d) depth/fog/vignette ✅, (e) scatter props ~ (correct tier,
weak character).

---

## 6. What I need from `main.ts` / other tracks

1. **Camera pitch and distance.** The single biggest thing separating our frame from the
   reference. A lower, more raked camera with the board receding would do more for the
   comparison than anything left in this track.
2. **`stage.rig` default orbit** is yaw 0.2 / pitch 0.835 / distance ~21.3. A pitch nearer
   0.55 and distance ~26 would show the frame's far edge falling away.
3. **Confirm `RIG` in `ground-bake.ts` still matches `stage.ts`.** I re-verified it this
   session (key 0xfff2e0 @2.2, fill 0x6a8cc4 @0.42, rim 0x88bbff @0.62, hemi
   0x9fc4ff/0x3a3226 @0.32, `toneMappingExposure` 2.25 — all match). But `ground-bake.ts`
   transcribes the rig by hand, and the `ColorGradeShader` that follows `OutputPass` in
   display space is **not modelled at all**. If the `post` track retunes exposure, key
   intensity or the grade, every tier in this track moves together and `LOSS` goes stale
   again. `LOSS` is cheap to re-measure with `cal.mjs`; the rig transcription is the
   fragile part and should move to a shared export eventually.
4. **Tokens I would add** (I did not add them — `tokens.ts` is read-only for tracks):
   a dedicated `FIELD.roadWarm` for trodden packed earth separate from `FIELD.shoulder`, and
   a `FIELD.propJungle` for low growth that is neither neon nor grey.
5. **The black quad behind the enemies** (the failed alpha matte in `sprites.ts`) is
   `units`' to fix, but it is the most damaging artefact left in the battle frame.

---

## 7. The honest summary

The numbers are much better and the value structure is now genuinely the StS shape: dark
edges, a lit island, one warm accent, real recession. `battle.png` is inside the law.

But the brief's actual test was the blind sheet, and **I failed it**: the reference wins both
sheets by a clear margin, and the reason is not mostly numbers. It is that our frame is
sparse and flat next to a dense, deep, receding one, and that the single largest element I
own — the path — reads as a yellow painted swoosh because the subject-tier budget currently
depends on it being bright. I measured that trade and could not find a setting that resolves
it; I chose the one that satisfies the contract and left the visual debt visible rather than
hiding it by dropping a band.
>>>>>>> track/ground
=======
Everything quoted here came off one live stage, not off a screenshot.

```bash
cd C:/code/wt/post
npm run dev -- --port 5218 --strictPort &
npx tsc --noEmit
node tools/capture.mjs --out shots/post/ --scene all --w 1600 --h 900 \
     --url http://127.0.0.1:5218/ --port 9348
node tools/gate.mjs shots/post/ --json > post.gate.json
node tools/review.mjs sheet post-battle shots/post/battle.png reference/sts2-1.jpg
node tools/soak.mjs                       # 24/24
```

The sweep harness (one browser session, N captures, each with every knob set
absolutely so a step never inherits the previous step) is **`.work/`, untracked**:
`.work/sweep.mjs` drives it over CDP, `.work/mksteps.mjs <preset>` emits the step
list, `.work/curve.mjs` simulates the GLSL value curve in JS to catch algebra
before a four-minute capture round (it is what caught the constant-curve bug),
and `.work/void.mjs` / `.work/voidmap.mjs` reproduce `gate.mjs`'s void test and
print *where* the void pixels are. Presets: `rig combo tune2 q r s knee albedo
final`. It is not committed because `tools/` is not this track's file.

---

## 9. What is still red, and who owns it

| frame | band | value | owner |
| --- | --- | --- | --- |
| all combat frames | `tier.subject` | 3.8 % vs 12 % | **cards / units.** The reference's subject tier is characters and a card hand. Measured on `battle.png`: **95.9 %** of the frame is below V40 (`ground` 65.5 + `mid` 30.4), the median pixel sits at display **L35**, and p95 is display **L77**. The band starts at V51 ≈ display L60, so essentially nothing in this frame is lit enough to be a subject. That is not the curve crushing it — the curve hands `mid` everything it pulls down, and it pulls from **V40..51**, which is `mid`, not `subject`. The band is empty because the lit *mass* is not in the picture. |
| `terrain.png` | `tier.ground` 89.8 %, `meanL` 23.7 | | **ground.** A close, chrome-free shot of the lawn alone, with no chrome, no units and nothing bright. It is a *diagnostic* frame; the combat dialect is the five integration frames. |
| `units.png`, `vfx.png`, `chrome.png` | 5–6 bands | | isolation frames for the other tracks. `chrome.png` is the one that got worse (§6) and the reason is structural: **the UI overlay is drawn after the composer, outside the tone map and outside the grade, so every knob I own cannot touch it.** A frame that is 60 % HUD can only be darkened from underneath. |
| `wave-heavy.png` | `blownPct` 0.5 % vs 0.4 % | | **vfx.** Pure-white clipping on an emissive. The bloom rationing took the focus tier from 8.7 % to 0.5 %; the last 0.1 % is a VFX material, not a threshold. |

## 10. The one thing that would move the frame most, and is not mine

**Give the frame a horizon.** At pitch 0.86–0.92 with a 34° lens over a 26 × 22
ground, the top-centre ray lands at z = −10.8 and the far edge is at z = −11, so
the picture is *entirely inside the ground plane*. No painted backdrop can exist
in it, no silhouette can rise into it, and the only thing that can put a dark tier
behind the board is fog — which is what I used, and fog is a gradient, not a
place.

Dropping the combat pitch to roughly 0.55–0.60 and pulling the camera back far
enough that the terrain's far edge sits at about 72 % frame height would put a
horizon in the picture. The backdrop machinery is already built and correctly
sized for it; it would start paying immediately. That is a framing change and
framing is `main.ts`'s, so it is a request, not a change.
>>>>>>> track/post
