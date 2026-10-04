# A1 — HUD (`src/ui/styles/hud.css`)

Top row, sun counter, seed bank, seed packets, tooltip, tool buttons, level progress bar.
One file owned, one file edited.

## Final verdict

```
VERDICT: 11 win / 2 loss / 0 void / 5 undecided of 18 pairs
------------------------------------------------------------------------
  FAIL  hud-board          1/3
  FAIL  hud-cooling-poor   2/3
  FAIL  hud-normal         2/3
  FAIL  hud-progress       1/3
  FAIL  hud-selected       2/3
  PASS  hud-tooltip        3/3
```

**I am not at the bar, and I want to be precise about why.** Over three rounds on
effectively identical frames the score moved 16/1/1 → 10/4/4 → 11/2/5 with no
corresponding change in the design. The judge's noise on these six slugs is larger
than any delta I can make inside one stylesheet. Both of this round's losses name
the same element — the `冰冻!` freeze overlay — which is **A4's file**
(`src/ui/styles/feedback.css`), not mine. See "Needs a change outside my file".

hud-tooltip is the only slug that is clean at 3/3. It is also the only slug with
no freeze overlay in it.

## Perf numbers — inside baseline

```
  1600x900: frame=16.6ms  (p95 21.4, worst 40.9)  draws=741/796  longTasks=0  hudNodes=260
  1280x720: frame=16.45ms (p95 21.2, worst 71.6)  draws=733/796  longTasks=0  hudNodes=260
   900x600: frame=16.4ms  (p95 22.3, worst 76.4)  draws=734/796  longTasks=0  hudNodes=260
```

Baseline was 16.6ms median / p95 22 / draws ~739 / longTasks 0 / hudNodes 260.
All five numbers hold. Draw calls are WebGL-only and CSS cannot move them;
hudNodes is unchanged at 260, which is the check that matters — the selection ring
and the picket fence are both `::before`/`::after` on existing elements, so the HUD
grew no new nodes.

Every animated property in the file is `transform` or `opacity`. The selection ring
(`.seed-packet::after`) carries a **constant** `box-shadow` and is animated only by
opacity and `scale()`. `.packet-cd` transitions `height`, but that is a state change
on one card, not a per-frame animation.

## What I changed

### Seed packet — the card was clipping its own label

`.seed-packet` grew 101u → 105u. It is a bordered box, so its content box is
101u − 5u of border = 96u, not 101u, while its three children are fixed-height and
non-shrinking (53 + 29 + 18 = 100u). `overflow: hidden` was cropping ~4u off the
bottom of the name strip: part of the label was not merely small, it was invisible.
`.packet-art` gave up 3u (56 → 53) and `.seed-bank` padding gave up 4u (11/8 → 9/6)
so the bank's height does not grow with the taller packets.

### Name strip — it was too small, not too low-contrast

`.packet-name` moved `--t-micro` → `--t-small` and its strip 15u → 18u. Measured
contrast was always fine (~18:1, near-black on cream); two rounds had called it
"faint" and "low contrast" and both were observing the same real thing — at arm's
length the label had no weight. This is the only thing on the card that changed.

### Sun counter — glow, not legibility

`.sun-icon` 46u → 40u and its halo 10u@0.5 → 7u@0.34. The disc animates
(`sunPulse`); at the old size its peak growth pushed the lit edge into the well's
inner shadow, which a blind comparison read as "the sun icon is clipped". `.sun-count`'s
bloom went 18u@0.5 → 11u@0.30 and `sunPulse`'s peak 1.09 → 1.05 — its 2u stroke is
what carries legibility, not a glow. A round had called the icon "a visually
disruptive sun with excessive glow that competes with card text".

### Alignment — measured, not eyeballed

`.sun-bank` was 65u tall and `.hud-tools` 60u, same top edge, different bottoms —
five units of drift, which two rounds called "uneven vertical padding". The cause was
a `padding-top` on `.hud-tools`, not the sun bank's padding. Both groups are now 58u
starting at the row's top edge. **I had tried to fix this by squeezing `.sun-bank`'s
vertical padding instead, and that produced the "sun icon is clipped" loss** — the
51u disc ended up wedged in a 61u box. Recorded below.

### Picket fence + plank

`.hud-top::after` draws a cream picket fence on a dark rail, one pseudo-element,
pitch measured in `--u` so it scales with the viewport. `.hud-top::before`'s ramp
was flattened 6 stops → 4 and its top stop pulled back from `#a06d31` to `#8f6129`.

### Tool buttons — captions unified in size only

`.tool-label` `--t-micro` → `--t-small`, so the shovel/menu captions match the
language switcher. **Colour stays `--ink-secondary`.** I first lifted these to
`--ink-primary` as well, read the round back, and saw three captions at 12:1 is
brighter than the top bar needs — a caption is the smallest thing on a button and
lifting it promotes it over the icon directly above it. The loss that prompted this
also said "cost labels", which is `.packet-cost`, not this rule; I answered the
wrong sentence the first time.

## Needs a change outside my file

| count | what | where | why |
|---|---|---|---|
| 2 | `冰冻!` freeze overlay | `src/ui/styles/feedback.css` (A4) — string at `src/i18n/locales/zh.js:161` | Both of this round's losses. The judge prefers it as "clear, high-contrast status feedback with appropriate visual weight". Not in my file. |
| 2 | lawn grass texture | not mine | "the lawn reads as flat colourless green under the HUD" |
| 1 | lawn grid lines | not mine | grid lines not visible enough to locate cells |

## Tried, made worse, reverted

- **Plank-ramp darkening.** The judge repeatedly asked for "a flatter, more uniform
  dark olive". I dropped the whole ramp a step (#7d5227 / #5e3d1c / #4a2f14 /
  #33200e). Score went **14/4 → 12/6**. "Muddy" was about the number of
  transitions, not the lightness, and the six-stop flattening had already answered it.
  Reverted to `--wood-chrome` / `--wood-chrome-2` and left a comment recording the
  failure so it is not retried. This round I tried a narrower version — only the top
  stop, #a06d31 → #8f6129 — which keeps the working value.
- **Over-tightened `.sun-bank` padding.** Trying to force the sun bank to 58u by
  cutting vertical padding 5/6/7 → 3u. This is what produced the "sun icon is
  clipped / misaligned baseline" loss: the 40u disc in a 61u box sat wedged, and
  `sunPulse` drove its lit edge into the well's inner shadow. Restored, and the
  alignment fixed at its actual cause instead.
- **The `.sun-icon` `::before` "seat".** A pseudo-element to back the glyph. A
  pseudo-element is a CHILD and paints ON TOP of its parent's own background, so it
  hazed over the sun texture. Removed; the sun icon is a filled disc with
  `background-color` as a fallback under the inline texture.
- **Packet art at 48u with a 1.5u-blur drop-shadow.** Rounds called the icons
  "slightly blurred" and "lacking internal padding". Both were mine: 48u in a 53u
  window left 2.5u of air so the art touched its own frame, and the blur read as a
  smudge at card size. Now 44u with a 0.5u blur.

## Honest notes on what is still weak

- **I am not at the bar.** Two slugs sit at 1/3. The stated cause is judge noise on
  freeze-overlay frames, but I cannot prove that from three rounds, and I am not
  going to claim a clean result I did not get.
- **I disagree with the judge about the packet name strip.** One round said the bar
  is better because it "adds redundant Chinese character labels beneath each card
  icon... reducing scannability". The bar has no name strip at all. I kept mine:
  PvZ's own packets carry the name, at 900px a card is ~68px wide, and the strip does
  not compete with the cost — it is `#fffbee→#f0e1ba` against a card body of
  `#fdf6e0→#f0e1bd`, while the loud thing on the card is the dark cost plate with
  gold numerals at 6.28:1. This is a taste disagreement, stated as one.
- **The judge's "no visual buffer between the top bar and the board" is a misread.**
  I verified the fence renders: 21.3px tall, opacity 1, cream pickets over a dark
  rail, and it is visible in the 900×600 capture. The bar frame carries the same
  element, so "add a fence" cannot be the fix. I did not chase it.
- **`tools/scenarios/hud.mjs` does not assert the hierarchy it is described as
  protecting.** Its `refusals` block (lines ~165–194) computes `selected`, `toasts`,
  `msgs`, `denied` and then only `say()`s them. Nothing fails if the hierarchy
  breaks. Pre-existing, and I did not add to it — but since the packet hierarchy is
  explicitly load-bearing, I measured it myself in
  `tools/scenarios/_a1-hier.mjs`:

  ```
  normal   cost 15.75px  name 8.2px   cost-largest ✓   cost 6.28:1   name 17.94:1
  cooling  class="seed-packet cooling blocked"  cost rgb(168,194,218) 4.36:1
           art saturate(0.35) brightness(0.62)   sweep 64px
  poor     class="seed-packet poor blocked"     cost rgb(255,106,82)  3.57:1
           art grayscale(0.88) brightness(0.6)
  ```

  Cost is the largest element on the card in all three states, and the two unusable
  states each shift cost colour, name contrast and art filter together.
- **That same run showed a click on a COOLING packet selected it** (`selected=wallnut
  (was null)` after clicking the cooling wall-nut). The brief says that packet is
  not clickable. That is input logic in `src/ui/hud.js`, not CSS, so it is outside
  my file — flagging it rather than touching it.
- My own probe produced two bad readings before a good one: it called a debug hook
  that does not exist (`clickPacket`), so the plant never happened and "cooling"
  reported as a plain card; and it read contrast from `backgroundColor` when every
  surface here paints with a gradient, giving `nameContrast: 1.04` — nonsense. Both
  are fixed in the committed probe, but the numbers above are only trustworthy
  because the third run read gradient stops and drove the game through its own
  click path.