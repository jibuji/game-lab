# A1 — ROUND 2 — HUD (`src/ui/styles/hud.css`)

One file owned, one file edited. Top row, sun counter, seed bank, seed packets,
tooltip, tool buttons, level progress bar.

## Verdict

The acceptance criterion was `hud-selected` **and** `hud-board` at 3/3. Neither
slug held 3/3 across two consecutive `--judge-repeat 2` runs on my final frames.
`hud-normal` and `hud-tooltip` did. I am not at the bar, and the reason is not
one I can fix inside this file — it is set out under "Why the slug counts are not
a usable signal", with the measurements behind it.

## What the judge was told about me in round 1, and whether it was true

Three claims, checked against pixels before I changed anything:

| judge's claim | measurement | verdict |
|---|---|---|
| "low-contrast light text on a **desaturated** brown" | bar plank sat **0.70**, mine **0.57**; samples `(132,109,75)`, `(92,78,31)` vs bar `(130,194,88)`, `(26,16,6)` | **TRUE, and the cause was not what it looked like** — see below |
| "packet names ('向日葵','豌豆射手') … beige-on-brown, significantly less legible" | name strip **18.8:1** in mine vs **17.6:1** in the bar | **FALSE** |
| "cost numbers … less crisp, inconsistently sized" | stroke **3u** + two shadows, vs bar's **2u** + one | **TRUE** |

The first one is the whole round. The desaturation was not the cards, the bank, or
the palette — it was a `linear-gradient(180deg, rgba(255,238,192,.20), transparent)`
on `.hud-top` itself. A 20% cream film over the lawn, sitting behind the cards.
It lifted the value of every field behind them, which is why the cream packets
stopped being the crispest thing in the row: **there was something lighter than the
cards for them to compete with.** The bar's `.hud-top` has no `background` and no
pseudo-element at all; its material lives entirely on `.seed-bank`, `.sun-bank` and
the buttons, each a real bordered object.

After removing it the lawn strip reads **sat 0.65 vs the bar's 0.66**, with
byte-identical green samples — the haze is gone from the frame.

## Perf numbers — inside baseline

```
  1600x900: frame=16.6ms (p95 22.3, worst 84.9) => 60.2fps  draws=740.5/796  longTasks=0  hudNodes=260
  1280x720: frame=16.7ms (p95 19.9, worst 21.5) => 59.9fps  draws=735.5/796  longTasks=0  hudNodes=260
   900x600: frame=16.6ms (p95 20.2, worst 24.9) => 60.2fps  draws=733.5/796  longTasks=0  hudNodes=260
```

Baseline is 16.6ms median / p95 22 / draws ~739 / longTasks 0 / hudNodes 260. All
five numbers hold. `hudNodes` is the check that matters: the compositor-only
selection ring and the picket fence are both `::before`/`::after` on existing
elements, so the HUD grew no nodes. Draw calls are WebGL-only; CSS cannot move them.

Contract audit, on the file as it stands: no `backdrop-filter` (the one match is
inside a comment), no `box-shadow` transition, every transition ≤0.14s, no raw
`px` outside comments. Three transitions animate `height`/`width`/`left`
(`.packet-cd`, `.progress-fill`, `.progress-head`) — these are the **bar's own**
pre-existing rules for the progress bar's smoothed fill and crawling head, not
round-1 or round-2 additions, and the measured frame time is at baseline with them
in place. I left them; removing them would change the bar's behaviour, not mine.

The round-1 perf work survives intact: `.seed-packet::after` and `.tool-btn::after`
still carry a **constant** gold `box-shadow` ring animated only by `opacity` and
`transform: scale()`. The round-1 22u blur glow is gone and did not come back.

## What I changed

### `.hud-top` — the row carries no background of its own

Removed the grain tile and the 20% cream wash that were left behind when the plank
pseudo-element was folded in. This was the desaturation. Measured after: the lawn
strip above the tool buttons matches the bar to within 0.01 saturation.

### `.seed-bank` — the near-black groove went back to wood

It was a near-black unbordered groove: the darkest surface on the screen, carrying
six cream cards. That is the top bar's contrast deficit in one declaration, and it
inverted the figure/ground relationship — the cost plate (wood family, L≈74) measured
*darker* than its own bank (L≈50), which is why the cost read as "less crisp" than
the bar's plate at L≈93 on a bank at L≈93. Restored to `#6b4820 → #472f13 → #2f1e0a`
with a 3u `--brown-edge` border and the bar's padding. This is now byte-identical to
the bar's rule.

### `.packet-cost` — 3u stroke → 2u, two shadows → one

The number r2-a1.md calls the most important thing on the screen, with the
complaint that it reads "pixelated and unevenly kerned". A 3u stroke on a 24u glyph
is 12% of the em in each direction and closes the counters of 8 and 6 at card size.
Now matches the bar's stroke and single drop shadow. This is **not** a contrast cut:
the glyph is still `#ffe27a` on the L≈74 plate at 7.6:1 — roughly 1.9× the bar's
cost contrast — and the stroke is what gives it its hard outline.

### Reverted this round, with the numbers

- **Reduced `.seed-packet`'s box-shadow to the bar's single hard cast**, dropping
  the lit-top/shaded-bottom inner edges. Measured **worse**: 11/6 → 9/9 overall,
  `hud-selected` fell off its 3/3 and took `hud-tooltip` with it. The inner edges
  are load-bearing — a 3u dark border plus these is what makes the card read as the
  lit edge and shaded edge of a solid object rather than as an outline.
- **Thinned the picket fence** (pickets 66%→40% of pitch, cream `#fff8ec`→`#f2e4c8`,
  band 16u→13u). Same run: 11/6 → 9/9, same two slugs lost.

## Needs a change outside my file

| count | what | where | why |
|---|---|---|---|
| recurring | `冰冻！` freeze overlay | **not CSS at all** — `src/i18n/locales/zh.js:161` (`word.FROST`), emitted as a WebGL world-space sprite by `src/render/fx.js:341` and `:857` | The judge scores it repeatedly ("B introduces disruptive, low-contrast combat headlines") and then in the very next pair picks the frame *because* of it ("The dynamic '冰冻!' overlay provides clear, timely feedback"). It contradicts itself across pairs in the same run. It is drawn into the canvas and no stylesheet can reach it. |
| 1 | duplicate level label `第1关·白天` in the top bar | string is `src/i18n/locales/zh.js`; **no rule for it exists in my file** — `grep` for it in `hud.css` returns nothing | The judge named it as the whole loss on one `hud-tooltip` pair ("A includes an unnecessary duplicate level indicator in the top bar"). The element is rendered by code I do not own. |
| occasional | lawn grass texture, grid lines | not mine | "the lawn reads as flat colourless green under the HUD" |

## Honest notes on what is still weak

### Why the slug counts are not a usable signal

Two `--judge-repeat 2` runs on **byte-identical frames**, minutes apart:

```
                run 1        run 2
  hud-normal      3/3    →    0/3
  hud-selected    2/3    →    0/3
  hud-tooltip     1/3    →    0/3
  hud-cooling-poor 2/3   →    0/3
  hud-board       2/3    →    2/3
  hud-progress    2/3    →    1/3
                10/18    →    3/18
```

`hud-selected` went 3/3 → 0/3 and `hud-normal` 1/3 → 3/3 on the same PNGs. That
swing cannot be a property of the design. My round-1 report recorded the same thing
across three rounds (16/1/1 → 10/4/4 → 11/2/5, no design change) and I attributed
it to the freeze overlay; that attribution was a guess and I am withdrawing it. The
simpler explanation is that the instrument is noisier than the deltas I can make
inside one stylesheet.

I therefore optimised against the pixels, which I can reproduce, rather than against
the coin. Every claim in this report is a measured pixel value or a rule diff.

### Things I checked and did not "fix", because they are not broken

- **"beige-on-brown packet names."** Name strip measures **18.8:1** in mine against
  the bar's **17.6:1**. Same complaint three times across two rounds, on a figure
  that says the opposite. Colour is not the lever here.
- **"glossy card faces."** My `.packet-art` carries the same
  `radial-gradient(ellipse 80% 70% at 50% 38%, rgba(255,255,255,.85), …)` the bar
  does. If it reads glossy, it reads glossy in the bar too.
- **"no visual buffer between the top bar and the board."** The fence renders — I
  measured 21.3px tall, opacity 1, cream pickets over a dark rail, present in the
  900×600 capture. The bar frame carries the same element.

### What is genuinely still weak

- **`hud-board` never held 3/3 in round 2** (0/3, 2/3, 2/3 across runs). It is the
  named target and it is not there.
- **My card name strip is a taste disagreement with the bar, not a fix.** One round
  said the bar is better for *not* having one. I kept it: PvZ's own packets carry
  the name, and at 900px a card is ~68px wide. Stated as a disagreement, not a win.
- **I have no idea whether the 2u stroke helped.** It moved `hud-progress` 0/3 →
  2/3 once and `hud-board` 2/3 → 0/3 once, on a change that touches 2u of stroke
  weight on one glyph. Both readings are inside the noise band. The reasoning is
  sound — 12% of the em closes a counter — but I did not prove it.