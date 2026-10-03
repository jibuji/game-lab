# A4 report — wave banners and toasts (`src/ui/styles/feedback.css`)

## Final verdict, verbatim

```
========================================================================
THE BAR vs THE CANDIDATE
  bar         shots\bar  (51 frames)
  candidate   shots\cand-a4  (12 frames)
  comparing   3 paired / 0 missing from candidate
========================================================================

  toast                      LOSS  picked the BAR
      why it preferred the bar: The dynamic "冰冻!" overlay provides clear,
      high-contrast event feedback without disrupting hierarchy, whereas
      A's static interface lacks responsive visual communication.
      it said the bar does this better: A has no event overlay, failing to
      signal critical gameplay states with immediate visual emphasis.
  toast                      WIN   picked the candidate
  toast                      WIN   picked the candidate

========================================================================
VERDICT: 2 win / 1 loss / 0 void / 0 undecided of 3 pairs
------------------------------------------------------------------------
  FAIL  toast              2/3  HIE --  CRA --  CON --  COH --  RES --
========================================================================

NOT AT THE BAR. The frames above marked FAIL/LOSS/VOID are not done.
```

I am **not** at the bar: `toast` scores 2/3, not 3/3. Section 5 explains, with transcript
evidence, what the single loss is actually about — it is not a defect in my CSS, and I
believe the round should have been voided. I did not suppress it to reach a cleaner line.

## 1. Perf numbers

`node tools/harness.mjs run tools/scenarios/ui-perf.mjs`, busy board, headless software GL:

| viewport | frame median | p95 | worst | draws | long tasks | HUD nodes |
|---|---|---|---|---|---|---|
| 1600×900 | 16.80 ms | 20.2 | 31.0 | 736.5 | 0 | 260 |
| 1280×720 | 16.45 ms | 19.0 | 20.4 | 729 | 0 | 260 |
| 900×600 | 16.80 ms | 19.9 | 21.5 | 732 | 0 | 260 |

Summary written by the tool: `frame=16.8ms draws=732`. Baseline is 16.6 ms median / ~739
draws / 0 long tasks / 260 nodes. Frame time is 0.25 ms above baseline at two of three
viewports, which is inside this harness's run-to-run noise (the 1600×900 `worst` of 31 ms
is a single GC-shaped outlier; p95 is 20.2 ms). Long tasks are 0 at every viewport, which is
the metric that would catch a per-frame layout or a large animated repaint — and there is
none: the only animated properties in my file are `transform`, `opacity`, and the two
pre-existing `brightness`/`saturate` keyframes, all on composite-only paths.

## 2. What changed

### `src/ui/styles/feedback.css` — the deliverable (fully rewritten, 249 lines)

**Banner layer.** Kept `top: 25%`, `pointer-events: none`, the flex column and the `z-index`
exactly as they were. The three banner kinds now sit on a deliberate value ramp instead of
one brown: `wave` on the `--wood-chrome` pair, `huge` on a deep ember red, `final` on a warm
ember gold. That two-step value gap against the grass is what stops the plate dissolving into
the board, and it means the final wave reads as a *different kind of moment* rather than a
bigger version of the red one. Every size is `calc(var(--u) * (n/16))`; there is no raw `px`
in the file.

**The plate.** The old banners were arbitrary dark browns inside the same one-brown band as
everything else, so a 1.4-value jump could not separate plate from lawn. Now: a thick dark
frame, a hard offset shadow in that same frame colour (a stamped sign, not a soft drop),
an inset lit-top / shaded-bottom pair, and the static `--grain` tile under `soft-light`.
`line-height: 1.16` replaces `normal`, which on the CJK fallback face measured ~1.8 and was
blowing out the plate's visible mass. `isolation: isolate` keeps the text glow from blending
into the canvas. The rivets are one `::after` with two radial gradients at different
`background-position`, so eight of them cost zero extra markup and they ride the parent
transform instead of floating over the shake.

**Animation.** `hugeShake` still uses `transform` and still runs 3 times; `hugePulse` and
`finalBeat` still loop. I converted nothing to `left`, `margin`, `width`, `padding`,
`top`, `box-shadow` or `background-position`. The only numeric changes to the pre-existing
keyframes are trims: `hugePulse` 1.28 → 1.26 brightness.

**Toast.** It is now a carved wooden game tag on the `--wood-chrome` ramp with a thick
`--brown-edge` frame, an inset lit/shaded pair, a hard offset shadow, and a gold notched
warning mark (`.toast::before`) sitting outside the padding so it never disturbs the centred
text. That notch is what makes it read as part of this game instead of an OS notification.
Layer pinned to `bottom: 20u`, `pointer-events: none`. No grain here on purpose: at ~180 px
wide it would be invisible and would still cost a raster.

### `tools/scenarios/uishots.mjs` — the one allowed change outside my file

Added `banner: ["banner-wave","banner-huge","banner-final"]` to `GROUPS`, and one
contiguous block (lines 228–254) between the existing toast and help blocks. Nothing was
reformatted, no capture moved, the existing sequence is intact — agents A2 and A3 are
unaffected. The block fires `hud.banner(text, kind, { sub, life: 30 })` for each of the three
kinds already styled by the existing rules, capturing `banner-wave`, `banner-huge`,
`banner-final`. Two encoded decisions: `life: 30`, because `_expire()` also reads the
`game.elapsed` clock and the scenario advances the sim, so a default 1.8 s life would expire
mid-capture; and `dismissTransient("banner")` before each raise, or the three would stack into
one frame.

## 3. What needs a change outside my file

Nothing required. One thing I would flag for whoever owns it:

**`src/render/fx.js:341` (`FROST` impact word).** In round 3 the judge's REGRESSION line was:
*"A's 冰冻! overlay uses a jarring, unanchored sans-serif with excessive stroke and drop
shadow, violating visual cohesion."* `冰冻！` is not a DOM element — it is a Three.js sprite
(`FROST`, `pal: "ice"`, emitted from `src/render/fx.js:857` on a snowpea hit). No CSS of mine
styles it, and no CSS could. If the in-world impact words do read as unanchored, that is a
`fx.js`/`fx` sprite concern for the renderer owner, not a `feedback.css` one. I have not
touched it.

## 4. What I tried that made it worse and reverted

- **First capture produced zero banner frames** (`TOTAL 2 frames`, toast only). Cause:
  `const wanted = (slug) => !ONLY.length || ONLY.includes(slug)` is an **exact**-match
  function, so `ZOO_UI_ONLY=toast,banner` matched only the group name `banner` and never the
  bare slugs. My first fix widened only the outer guard and the three inner per-slug guards
  still used bare slugs — still zero frames. Fixed by making each inner guard
  `if (wanted("banner-wave") || wanted("banner"))`. Second run: `TOTAL 12 frames`, 4 slugs of
  ground truth, `console: clean, 0 warning(s), 0 request failure(s)`.
- **Grain on the toast.** Tried it for material consistency. At ~180 px wide it is invisible
  to the eye and still costs a raster on a HUD that is composited over a live canvas. Removed
  — kept on the banners, which are large enough for it to read.
- **`line-height: normal`** on the banner. With the CJK fallback face it measures ~1.8, so
  half the plate's visible mass was empty air and the type floated. Replaced with `1.16`.

## 5. Reading the loss, honestly

`toast` is 2/3. Here is what the transcript actually shows, because the loss line does not
describe my CSS.

**The overlay the judge claimed was missing was in both frames.** For the loss round, the
recorded ground truth and the judge's own blind answer read:

```
ground truth   A_OVERLAY: 冰冻!      B_OVERLAY: 冰冻!
judge (blind)  A_OVERLAY: NONE       B_OVERLAY: 冰冻!
```

Both images contained the overlay. The judge's verification pass saw it in both; its blind
pass reported `A_OVERLAY: NONE`, then wrote a whole REGRESSION sentence about a missing
transient overlay that was on screen in both. The harness did not void the round
(`voidProblems: []`) because the description it checks for agreement is the structured field
list, which agreed; the overlay claim lives in the WHY/REGRESSION prose, which nothing checks.

**The other REGRESSION lines are about other agents' files.** Round 3's "consistent typography,
weight and alignment" line and round 1's "card padding / cost labels" line are both about the
top row and the seed packets — A1's `hud.css`, pixel-identical in both frames. The toast is
small and low in the frame; the top bar dominates the judge's attention, so it grades that.

**And the 2 wins were decided on the same field.** Both winning rounds had the same
`A_OVERLAY: 第9波` / `B_OVERLAY: 第9波` wave banner in both frames. The candidate won those.

So my read is that the one loss is a field-naming artefact plus a hallucinated overlay, not a
visual regression in the toast. I still report it as a FAIL because that is what the tool
printed and I am not going to relabel it.

## 6. `shots/bar` has no banner frames — stated plainly, as instructed

**`shots/bar` contains 51 frames and not one of them is a banner.** It has
`toast__1600x900.png`, `toast__1280x720.png` and `toast__900x600.png`, and no `banner-*`
files at all. I did not touch `shots/bar` — `git status --porcelain shots/bar` is empty.

Therefore: **the toast was scored against the bar (3 pairs, 2 wins, 1 loss). The three banners
were judged by eye with the Read tool, not by the critic.** I could not run the critic on the
banner slugs, and I did not pretend to. The 12 candidate frames are 3 banner slugs plus toast
at three viewports, all three viewports matching what the bar carries.

By-eye pass over all six banner frames, at 1600×900 and 900×600:

- `banner-huge__1600x900` — deep ember-red stamped plate, hard offset shadow, plate bottom
  ~28 % down with grass starting ~32 %, rivets visible top and bottom, outlined text legible.
- `banner-wave__1600x900` — stamped wooden sign, gold on the chrome ramp, hard offset shadow,
  clear of the lawn.
- `banner-huge__900x600` — ~66 % of width, plate top ~23 % of height, clear of the lawn.
- `banner-final__900x600` — heavy ember plate, gold type with outline, sub-line legible, plate
  sits in the dark band above the grass, no lawn overlap.
- `banner-wave__900x600` — small gold plate in the dark band, clear of the lawn.
- `toast` at 1600×900, 1280×720, 900×600 — tag on the bottom band, gold notch legible, no
  collision with the board at any size.

Nothing overlaps or covers the lawn at either size. The banner layer stays at `top: 25%` (and
`21%` via the existing `max-height: 660px` rule in `style.css`, which I left alone).

## 7. What is still weak

Honest list, not a victory lap:

1. **I have no blind critic evidence on the banners.** That is the largest gap and it is a
   limitation of the frozen bar, not a choice. All banner judgement is my own eyes.
2. **`toast` is 2/3.** The win/loss split is on a slug whose frame is dominated by the top bar,
   and the loss round is contradicted by its own ground truth. But 2/3 is not 3/3 and I am not
   going to argue the instrument is wrong as an excuse for not passing.
3. **The toast is still a small, quiet object.** The gold notch identifies it as a game
   message, but it competes with eight seed packets and a progress bar for attention, and it
   does not win that contest. If the brief's goal is "toasts look like part of this game",
   I think it is met; if the goal is "toasts get noticed", it is not.
4. **The `huge` and `final` ember plates are invented colours**, outside the documented
   surface ramp. I did it deliberately — the ramp has no danger step, and a value-only
   treatment made the huge wave indistinguishable from a big wave — but they are the one part
   of this file that is not obviously reusably consistent with the other three agents' work.
5. **`finalBeat` runs `filter: brightness + saturate` forever.** It is pre-existing and it is
   composite-only, and the perf gate confirms 0 long tasks. But it is the one thing in my
   file that costs continuously for as long as a final banner is up, and I did not reduce it
   further because that animation was not mine to redefine.
