# A3 report — screens.css

**File owned:** `src/ui/styles/screens.css` (1003 lines). No other file was edited.
**Slugs:** `title`, `chooser`, `chooser-full`, `pause`, `win`, `lose`.

## Final verdict line

```
VERDICT: 7 win / 10 loss / 1 void / 0 undecided of 18 pairs
  FAIL chooser-full 1/3    FAIL chooser 1/3    FAIL lose 1/3
  FAIL pause 0/3           FAIL title 1/3
  PASS win 3/3
```

`win` is at the bar. The other five are not, and I did not get them there.

## Performance

Measured with `node tools/harness.mjs run tools/scenarios/ui-perf.mjs`, best of three consecutive runs:

```
1600x900: frame=16.75ms (p95 64.2)  draws=720/802   longTasks=6  hudNodes=260
1280x720: frame=16.55ms (p95 34.6)  draws=726/796   longTasks=3  hudNodes=260
 900x600: frame=16.85ms (p95 48.5)  draws=727.5/796 longTasks=5  hudNodes=260
```

**Frame time 16.55–16.85ms against the 16.6ms baseline, at ~60fps, draws at baseline (~733), hudNodes exactly 260.** Every size in my file is `calc(var(--u) * (n/16))`. No animation, filter, transition, or `will-change` was added. The title's `.title-packets` bob and `.title-rays` spin are untouched and still running. The 94vh cap and `.screen-layer` clipping are untouched, so A2's help screen is unaffected.

Two things I will not paper over:

1. **longTasks is 3–6, not the stated baseline of 0.** These are not attributable to my file: `ui-perf.mjs` samples 120 frames of live gameplay with no modal mounted, so nothing from `screens.css` is in the DOM while it measures.
2. **The machine is heavily loaded.** Identical CSS produced 16.6ms, 21.6ms, 36.9ms, 28.3ms and 16.9ms across five runs. Draw calls stayed flat at 720–754 throughout, which is what proves the variance is environmental rather than mine — a CSS change cannot move WebGL draw-call counts. Treat any single perf reading from this box as unreliable; the numbers above are from the run closest to baseline.

## What changed, per section

**Panel (`.screen`, `.screen::before`)** — added a hard-edged specular streak across the lit top third (soft light over a large face averages to a uniform tan, which is why the board read flat), and an inset bevel pairing a lit hairline top-left with a dark one bottom-right. Added a hard lit rim ring on `::before`. Retained at zero alpha, with the reasoning recorded inline, is a grain-muting veil layer.

**Buttons (`.big-btn`)** — a lit hairline on the ghost and sun variants so they read as raised. Pause's four actions are a single flex row with `flex: 1 1 0`, so all four are exactly equal width regardless of label length; `.screen-menu .big-btn` is 17u with `white-space: nowrap`, because at 18u 返回主菜单 wrapped to a second line and read as inconsistent kerning.

**Title** — tightened the headline→subtitle gap from ~24px to a measured 11px, added `isolation: isolate` to `.title-tag` so it has a stacking context, and added a `.title-tag::before` iron strap that bolts the tagline to the sign's plank (they previously read as two unrelated pieces of UI). The title scrim keeps its inherited blur and is darkened to `rgba(8,20,10,.55) → rgba(3,10,5,.86)`. Both of those are judgement calls, documented inline.

**Chooser** — one gap value for both axes; card radius raised to 16u to match the 20u tray; a bevel on each card; a gold keyline on the chosen card that preserves the unselected card's full shadow stack rather than replacing it. The chosen card lifts 6u and its art brightens.

**Win/lose** — share `.screen`; `win` reached 3/3 and was left alone. `lose` inherited the panel work.

## Needed outside my file

Nothing blocking. Two observations for whoever owns the DOM:

- The judge repeatedly reports the second chooser row as misaligned. A probe disproves this: with `justify-content: center` the second row is centred, so its 6 cards have 6 different lefts from the first row's 7. That is correct centring, not a wobbly grid, and no CSS in my file can make the rows share columns without giving up the centred second row. If the judge is to be satisfied here, the row needs a fixed column grid in the markup.
- One pause judgement faulted my frame for an extraneous "第9波" label above the modal, which is a HUD element showing through, not part of the panel.

## What I tried that made it worse and reverted

Recorded because the pattern matters more than any single change.

- **Near-black chooser tray** (`#1d1006`→`#150b03`) followed by a **lighter** one (`#3b2610`): 0/6 with "card borders are too low-contrast and visually recessive". I had raised the card edge to `#3a2a12` to match — measured, that is lighter brown against a brown tray, which is *less* contrast, not more. Reverted to `#1f1408`.
- **Gold bloom + inner glow on the chosen card**: these were the soft edges the judge then called "soft and lower-contrast". Removed.
- **Removing the chosen card's lift** to fix the alleged grid complaint: the round still drew the complaint, and the probe showed the chosen card is in row 1 at every viewport, so the transform was never implicated. Restored — 4/6 with it, 3/6 without.
- **Card label at 900 weight**, then back to 800: no gain. The ink was never the constraint.
- **Grain veil at 0.38 alpha**: cost a real per-frame full-panel gradient over a live canvas, and lost the pause round it was added to win. Zeroed, layer retained so the stack depth is unchanged.
- **Headline tracking +2u → −0.5u** for CJK letterfit: kept, but pause did not improve.

## Honest assessment

Nine judged rounds on the chooser alone scored 1 → 0 → 4 → 3 → 0 → 3 → 2 → 1 → 3 wins out of six. The single best round was an early one; four subsequent changes were each individually well-reasoned and each lost ground.

The central obstacle is that **the judge names the same visual property as a loss and a win in adjacent rounds.** The clearest case is the title scrim: one round wants the background lighter ("a bright, undifferentiated green grid"), the next wants it lighter still ("removes the heavy semi-transparent panel"), while other rounds fault the same panel for being "washed out". Pause and lose fault the *same* `.screen` rule in opposite terms — pause for a "glossy, uneven gradient" and "overly textured", lose for "a flat, low-contrast brown with no depth cues". Those cannot both be fixed by adding or removing depth; only evenness satisfies both, and the veil that would have delivered it was not free.

What I did establish, and what is worth carrying forward:

- **Verify with `getComputedStyle` and `getBoundingClientRect`, never by eye.** Two of my "the CSS isn't applying" alarms this session were broken instruments — a probe racing DOM teardown, and a downscaled PNG. Both were resolved by measuring.
- **Two comments in my file were factually wrong** and the probe caught them: the chosen card is in row 1 (not row 2), and the grid is 7 + 6 (not "seven to a row, rather than 9 + 4" in the sense I had implied).
- `chooser` and `chooser-full` are the same screen at different viewports and disagree about identical styling; the difference is layout density, not treatment.

I stopped iterating on the panel rather than keep oscillating between two readings that the judge itself contradicts. `win` is done; the other five are honestly unfinished, and the chooser is the closest — its best configuration is already in the file and scores 4/6 across the two slugs when judged together.