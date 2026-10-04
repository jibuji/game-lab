# THE UI WORK BRIEF

You are one of four agents redesigning the interface of a Three.js lane-defence game
(*Zombie Attack*, a PvZ homage). Each agent owns exactly one stylesheet and the
screens inside it. This file is the whole rulebook. Read it, then do the loop at the
bottom until it tells you to stop.

---

## 1. What you own, and what you must not touch

**You own exactly one file. Edit no other file.**

| agent | file | screens |
|---|---|---|
| A1 | `src/ui/styles/hud.css` | top row, sun counter, seed packets, tooltip, tool buttons, progress bar |
| A2 | `src/ui/styles/help.css` | the help / almanac page |
| A3 | `src/ui/styles/screens.css` | the modal panel, buttons, title screen, seed chooser, pause, win, lose |
| A4 | `src/ui/styles/feedback.css` | wave banners, toasts |

Do not edit `src/ui/style.css` (someone else owns it), do not edit any `.js`, do not
edit another agent's CSS. If you believe a change outside your file is required, say so
in your report instead of making it.

**CSS only.** The DOM is fixed. Every visual improvement must come from colour, depth,
type, spacing, layering, borders, pseudo-elements and transitions. That constraint is
deliberate: it keeps game logic untouched and forces the design work into the medium
that actually matters here. You may use `::before` / `::after` freely — that is how a
"wooden sign" gets built out of an `<h1>`.

`var(--u)` is `1rem` and the root font-size scales with viewport width. **Every size you
write must be `calc(var(--u) * (n/16))`**, never a raw `px`. A raw `px` is the single
most common mistake in this file; it does not scale and it breaks at 900px wide.

---

## 2. Why it looks bad — the actual diagnosis

Not "it needs more decoration". Three concrete things:

1. **Everything is one brown.** Panels, cards, buttons and HUD chrome all sat in a single
   narrow band between `#6b4820` and `#2b1c0a`. Adjacent surfaces had almost no value
   difference, so the interface read as one flat field with boxes drawn on it. Fixing
   this is worth more than any amount of ornament.

2. **No material.** Pure CSS gradients. The 3D lawn behind the UI has real texture and
   lighting; the UI looks unfinished by comparison.

3. **One text colour.** Headings, body and captions were all roughly the same grey.
   Small labels were the first thing to vanish.

---

## 3. The vocabulary (already in `src/ui/style.css`, use these)

```css
/* Surfaces — pick by ROLE. The value steps are deliberate. */
--wood-panel:  #7a5427   /* lightest: a modal screen's face          */
--wood-panel-2:#5f3f1b
--wood-panel-3:#432c12
--wood-chrome: #6a4720   /* HUD chrome floating over the lawn        */
--wood-chrome-2:#4a3016
--wood-card:   #3a2410   /* a card sitting ON a panel                */
--wood-well:   #241608   /* darkest: inset track, plate, recess     */

/* Lit top edge + shaded bottom edge. This pair is what makes a flat
   rectangle read as a solid object. Use on every raised surface. */
--lit:        inset 0 2u 0 rgba(255,236,186,.20);
--lit-strong: inset 0 3u 0 rgba(255,236,186,.30);
--shade:      inset 0 -3u 0 rgba(0,0,0,.30);

/* Static 128px grain tile. Rasterised once, repeated. A second
   background-image layer at low opacity, on LARGE surfaces only. */
--grain: url("data:image/svg+xml,...");

/* Ink — contrast-checked against the wood above */
--ink-primary:   #fdf6e2  /* headings, numbers          >= 12:1 */
--ink-secondary: #ecdcb8  /* body copy, blurbs           >= 7:1  */
--ink-muted:     #c9b488  /* captions, stat keys         >= 4.5:1*/
--ink-faint:     #a08a63  /* decoration only, never a label you must read */

/* Type — four steps, nothing between them */
--t-micro: 10.5u   --t-small: 12.5u   --t-body: 14u
--t-title: 18u     --t-head: 30u       --t-hero: 64u

/* One outline recipe, so outlined text looks like one decision */
--edge:         2u #2a1a08;
--edge-strong:  3u #241406;

/* Radius — four steps, so a card, a plate and a panel never share one */
--r-well: 6u   --r-card: 11u   --r-panel: 20u   --r-pill: 999u;

/* Elevation — three levels, and only three */
--elev-1: 0 3u 0 rgba(0,0,0,.36);
--elev-2: elev-1 + 0 8u 20u rgba(0,0,0,.34);
--elev-3: elev-1 + 0 16u 42u rgba(0,0,0,.46);

/* already in use, keep honouring */
--gold: #ffd24a   --red: #d8402f   --green: #6cc246
--cream: #f8f0d8  --brown-edge: #1a1006
```

A `u` above is shorthand for `calc(var(--u) * (n/16))`.

---

## 4. The performance contract — this is a hard constraint, not a preference

The HUD is DOM sitting on top of a WebGL canvas. The canvas is its own compositing
layer, so a **static** element's colour, gradient, border, shadow or texture costs
essentially nothing: it repaints once, is cached, and never touches the canvas again.

What is NOT free:

| **Never** | why |
|---|---|
| `backdrop-filter` or `filter: blur()` anywhere over the lawn | forces the compositor to read back and blur the live canvas *every frame* |
| animating `width` / `height` / `top` / `left` / `margin` / `padding` | layout every frame |
| animating `box-shadow` / `filter` / `background-position` on anything large | repaints a large area every frame |
| `will-change` on more than a couple of elements | layer explosion, GPU memory |
| adding nodes to the per-frame path | the HUD already dirty-checks; don't make it allocate |

**Always safe:** static paint changes, `transform`, `opacity`, transitions ≤ 200ms,
`::before`/`::after` decoration on existing elements, `contain: layout paint` (it helps).

Existing dead weight you may replace: `.seed-packet` transitions `box-shadow` on hover
and on `.selected`, and the selected state paints a `22u` blur-radius gold ring. That is
a real repaint on every hover and every selection. Rebuild the ring as a `::after`
border plus `transform: scale()` — same look, compositor-only.

### The numbers you must not move

Baseline, measured, 1600×900 and 1280×720 and 900×600, busy board, headless software GL:

```
frame time   16.6ms median  (p95 22ms)   <- the real metric
draw calls   ~739 median                  <- WebGL only; CSS cannot change this
long tasks   0
HUD nodes    260
```

Frame time is measured from rAF timestamps, not from `loop.fps` — `loop.fps` is the
simulation clock and clamps under load, so it reports 32fps while the screen is
presenting a solid 60. Ignore it.

Verify: `node tools/harness.mjs run tools/scenarios/ui-perf.mjs`
It must still read frame ≈ 16.6ms and longTasks = 0. If frame time rises above ~17.5ms
or a long task appears, you have broken something — find it and fix it before you finish.

---

## 5. The loop — this is the whole job

Three commands. Repeat until step 3 says you are done.

```bash
# 1. CAPTURE your screens into shots/cand-<yourname>
ZOO_UI_OUT=shots/cand-a1 ZOO_UI_ONLY=<your groups> ZOO_UI_VP=1600x900,900x600 \
  node tools/harness.mjs run tools/scenarios/uishots.mjs

# 2. BE JUDGED, blind, against the bar
node tools/uibar.mjs --bar shots/bar --cand shots/cand-a1 --only <your slugs> --fast

# 3. read the verdict. WIN on every slug means you are done.
```

Group names for `ZOO_UI_ONLY`: `title` · `chooser` · `hud` · `toast` · `help` · `pause` · `end`.
Slug names for `--only`: use substrings, e.g. `--only hud-` or `--only help-`.

**The dev server must be running at http://127.0.0.1:5180/** — start it with
`npx vite --port 5180 --strictPort` in the project root if it is not answering. The
capture tools do not start it.

### What the judge is

A vision model looking at your frame and the bar frame, side by side, in random order,
with no labels and no file names, asked one question: **which one looks better.** It
cannot see which is which.

It is calibrated and it is harsh:
- it must return a `PICK`, and a refusal to choose counts as a **failure**
- the order is randomised every run, so a lucky coin flip does not survive
- its answer is compared against recorded ground truth; if it describes the frame
  wrongly the round is voided rather than scored

A `LOSS` line tells you exactly what the judge preferred about the bar — read it, and
also read the `REGRESSION` line, which names what your version does worse. That sentence
is your next task. Do not guess; use it.

### Also look at your own frames

The screenshots are in `shots/cand-<yourname>/`. **Open them and look at them** with the
Read tool. The judge is an instrument, not a substitute for your eyes. Check especially:
- is the small text actually readable, or did you just make it grey?
- do cards line up on a grid, or are ragged?
- does anything overlap or collide at 900×600?
- does the thing that matters most look like the most important thing?

---

## 6. What "good" means here

The reference is *Plants vs. Zombies* (2009). Its interface is chunky, warm, confident:
carved wood, cream paper, thick outlines, hard shadows, big numbers. It is not flat,
not grey, not restrained-looking.

- **Depth over decoration.** A surface that is clearly lighter or darker than its
  neighbour, with a lit top edge and a shaded bottom, beats a surface with a gradient
  and nothing else.
- **Material over gradient.** Grain on the big panels. It is one tiled image; it is
  cheap; it is the difference between "wood" and "brown rectangle".
- **The important thing is biggest.** On a seed packet that is the sun cost. On a help
  page that is the plant name. On a card that is the title.
- **Type must say what it is.** A card title at `--t-title` in `--ink-primary` with an
  edge reads as a title. The same words at `--t-small` in `--ink-faint` read as noise.
- **Every surface gets its edge.** `--lit` and `--shade` on raised things. This is
  cheap and it is most of what is missing.
- **Restraint still matters.** If a screen is busier than it needs to be to be read, you
  have overshot. A screen that fights itself scores zero.

---

## 7. Report

When the loop says you are done, write `.uiwork/report-<yourname>.md`:

- the final verdict line from step 3, verbatim
- your perf numbers from step 4
- what you changed, in three lines per file section
- anything that needs a change outside your file, and why
- what you tried that made it worse and you reverted

Be honest about what is still weak. A report that claims everything is perfect when the
critic found three losses will be checked against the transcript.