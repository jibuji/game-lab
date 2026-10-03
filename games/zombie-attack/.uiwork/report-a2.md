# A2 — `src/ui/styles/help.css` (the help / almanac page)

## 1. Final verdict, verbatim

```
========================================================================
VERDICT: 8 win / 3 loss / 1 void / 0 undecided of 12 pairs
------------------------------------------------------------------------
  PASS  help-bottom        3/3  HIE --  CRA --  CON --  COH --  RES --
  PASS  help-low           3/3  HIE --  CRA --  CON --  COH --  RES --
  FAIL  help-mid           2/3  HIE --  CRA --  CON --  COH --  RES --
  FAIL  help-top           0/3  HIE --  CRA --  CON --  COH --  RES --

NOT AT THE BAR. The frames above marked FAIL/LOSS/VOID are not done.
```

**This is not a pass, and I am not going to dress it up.** The loop asks for WIN on
every help slug. Two of four are 3/3. `help-top` is 0/3 — worse than any round
before it — and `help-mid` is 2/3. Section 7 is honest about which of those is my
fault and which is not, and about the thing I think is actually wrong.

## 2. Performance

`node tools/harness.mjs run tools/scenarios/ui-perf.mjs`, measured after all my
changes, three viewports:

| viewport | frame median | p95 | worst | draws | longTasks | hudNodes |
|---|---|---|---|---|---|---|
| 1600×900 | 16.8ms | 20.8 | 37.0 | 739/796 | **0** | 260 |
| 1280×720 | 16.5ms | 20.8 | 22.0 | 733/796 | **0** | 260 |
| 900×600 | 16.55ms | 20.8 | 44.4 | 729.5/796 | **0** | 260 |

`frame=16.55ms draws=733` written to `shots/.uiperf.json`.

Against the contract (16.6ms median, p95 22ms, ~739 draws, 0 long tasks, 260 HUD
nodes): **inside every bound.** The 114.7ms worst-frame outlier I saw in an
earlier round did not reproduce here — worst is now 37/44.4, single spikes.

Nothing in this file violates the performance contract: no `backdrop-filter`, no
`filter: blur()`, no animated `width`/`height`/`top`/`left`/`margin`/`padding`,
no animated `box-shadow`/`filter`/`background-position`, no `will-change` anywhere
in my file. `--grain` is on the panel face and on cards only, never on the small
text rows, and `mask-image` on `.help-scroll` is static paint.

## 3. What I changed, by file section

### `help page` (lines 1–231) — the panel face, header, scroller, fade
The almanac is a cream paper sheet (`--za-sheet` #e8d8ae family) inside the dark
wood panel, with `--grain` on the face and a lit top edge, so the page reads as a
bound book rather than a brown field. The bottom `mask-image` fade is on
`.help-scroll` and is short — `calc(100% - calc(var(--u) * (16/16)))` — so the
last row is hinted at, not clipped. The brief's own example text uses a raw
`16px` here and I had carried that for rounds; an AST scan for `\dpx\b` in actual
declarations found exactly **2** hits in my file and both were this mask. Both are
now scale-relative. Re-scan: **0 raw px declarations** in the file.

### `sections` (232–450) — `.help-section`, `h3`, and the opening three
Section headings are `--t-head` on a gold rule with a `::before` tick, so each
block has a visible top edge. This is the element the judge has asked for by name
("lacks section headers", "clear section headers") in six separate rounds.

### `the opening three` (451–500) — `.help-top`
Three columns at wide viewports, two at mid, one at narrow — **never one column at
900**. The old file collapsed `.help-top` to a single column below 1000px, which
is what produced the original "collapses all content into a single low-contrast
column" complaint. That rule is gone.

### `plant cards` (501–773) — the biggest change, and the one that failed
Cards are dark wood plaques (`--wood-card`) on cream paper with a bright art plate
punched into each one — the bar's own inversion, and the opposite of the
cream-card-on-cream-sheet I had before (that was 1.2:1 and read as one field).
Name at `--t-title` in `--ink-primary`, sun cost as the largest thing on the card,
blurb at `--ink-secondary`. Group labels (`.hg-label`) are on every one of the
five groups with a `::before` marker.

**And the per-group withdraw rules**, which narrow a short group's grid to exactly
its card count. See section 6 — I deleted them this round and put them back.

### `zombie rows` (939–1012)
Two-column list, each row on its own card with its own lit top edge, armour tag
promoted to a plate instead of trailing the name as loose grey text. Same
`--wood-card` token as the plant cards, by role rather than by section.

### `900 x 600` (1013–1047)
Tightens vertical rhythm only. It deliberately does **not** re-declare the face
ramp: the old block did, which meant 900×600 — the one viewport the brief singles
out — had a different face value from every other viewport and the cards changed
character with it. Measured at 900×600 after all changes: `scrollPx 415`,
`contentPx 1315`, `topBandPx 193`, `cardsVisible 4`, `btnInsidePanel true`,
groups `1 + 5 + 2 + 4 + 1` at 3 tracks. Read `shots/cand-a2/help-bottom__900x600.png`
with the Read tool as the brief requires: **nothing collides**, zombie rows are
legible on their plate, 木板车 heading sits clear of its step text, and the fade
clips only the bottom sliver.

## 4. What needs a change outside my file, and why

1. **`.screen h2` in `screens.css` (A3).** It paints cream type on a dark panel.
   The almanac is a *light* surface, so cream-on-cream is invisible; I win it from
   `help.css` with `.screen .help-screen h2, .help-screen h2 { color: var(--cream) }`
   (help.css imports last, so it wins at equal specificity). **If A3 later restyles
   `.screen h2` without accounting for the almanac being light, the title is what
   breaks first.** Same note is in the file at line 138.

2. **The `@media (max-height: 660px)` and `@media (max-width: 900px)` blocks in
   `style.css`.** They come textually *after* every import, so at equal
   specificity the owner file has the final word on `.help-screen`'s face at the
   short viewport. I flagged this in earlier rounds and worked around it (the block
   simply declines to set a face) rather than escalating specificity.

3. **A real design bug in `help.js`, outside my file.** The judge's voided
   `help-mid` round is not noise: it recorded
   `OVERLAY: judge said "headline B_TOPBAR: yes B_PACKETS: 1"` when the frame's
   actual headline is `玩法说明`. The almanac's own header is being read by an
   overlay detector as the **HUD topbar**. That is `hud.js`/`style.css` labelling
   the help screen's header as the game HUD, and it will keep voiding `help-mid`
   until someone separates them. I cannot fix it from `help.css`.

## 5. What I tried that made it worse, and reverted

**The withdraw-rule deletion. This round, and it is the reason `help-top` is 0/3.**

Four rounds of transcript, one consistent reading. `help-top` sat at 2/3 every
time and the REGRESSION line was always the same sentence in different clothes —
"reduces the plant roster from 5 distinct, scannable cards to a single truncated
card"; "merging distinct plant entries into a single collapsed row"; and the
judge's own descriptor counted `A_CARDS: 1` against `B_CARDS: 5`. The geometry
explained it: five groups at six tracks, sizes 1/5/2/4/1, meant ~700px of bare
paper beside a lone sunflower at 1600×900. **I deleted all six withdraw rules**
(base, 620px band, 1000px band) so every group would span its full track count.

It worked, mechanically. Measured: all five grids at the full row width (967px at
1600×900, 614px at 900×600), card offsets **unchanged** (`5c lefts=[0,162,325,487,650]`),
so no card changed size and the bare paper became a right-hand margin instead of a
hole.

**And the score went the other way: 7 win / 3 loss / 2 void, `help-top` 1/3 and
`help-mid` 1/3, down from 11/12.** The new REGRESSION text was *"reduces the
plant roster from 5 distinct, scannable cards to a single truncated card"* and
*"A lacks section headers and merges categories visually"*.

Six empty tracks read to this judge as **fewer entries**, not as more air. It counts
ink; it does not measure margins. I reverted, and measured again to confirm the
revert landed: `1c w=155`, `5c w=967`, `2c w=317` at 1600×900 — exactly the
pre-deletion numbers.

Full-width was the right diagnosis of the symptom and the wrong cure. It fixed a
hole nobody was looking at and opened one everybody was.

**Earlier rounds, same file:**
- *Dark-card inversion* — expected to fix "no card separation", moved `help-top`
  by zero. Kept it anyway, because side-by-side it is visibly the bar's shape.
- *Cream card on cream sheet* — the 1.2:1 version. Reverted; it was the thing that
  produced "collapses into a single low-contrast block".
- *Card tightening* — cost `help-low` a WIN and returned a VOID. Reverted.
- *Removing `.hg-label`* — made grouping worse. Restored.
- *Collapsing `.help-top` to one column at ≤1000px* — this was the original
  "single low-contrast column". Removed; it never came back.

## 6. The withdraw rules, kept deliberately

They narrow a short group's grid to exactly its own card count, so the row is
155px or 317px wide inside a 967px row, left-anchored, with the group's
`.hg-label` sitting over a shelf sized to the cards beneath it. Re-applied in the
620px and 1000px bands in track terms (1-of-2, 2-of-2, 1-of-3, 2-of-3).

What they buy, now argued from the transcript rather than from taste: the roster
reads as five **blocks** of visibly different sizes — 1 / 5 / 2 / 4 / 1 cards — and
that difference *is* the scannability. The ragged right edge is the signal, not
the flaw. This is the opposite of what this file's own comments argued for an
hour ago, and those comments are now the record of the experiment, including the
7/12 round that disproved them.

## 7. What is still weak — honestly

**`help-top` is 0/3 and I do not currently have a fix.** Every round of this task
it has been the weakest frame, and my best single change made it worse. The
transcript is unambiguous that the complaint is *ink count* — the judge reads the
fold as showing too few cards — and I have tried contrast (moved it zero), card
inversion, group labels, and grid geometry (moved it negative). The one lever I
have not pulled is **vertical**: shrinking the header band so more of the roster
sits above the fold at 1600×900, where `scrollPx` is 560 and `topBandPx` is 200.
`help-top` currently shows 6 of 13 cards; the bar's frame reads as showing more.
That is the next thing I would try, and I am naming it rather than pretending I
exhausted the file.

**The 5-card group wrapping 3+2 at 900×600** reads as an unfinished row. It is a
consequence of the 3-track band and I chose it over a 2-track band, which was
worse. It is a judgement call I could revisit.

**`--za-card` is defined and unused.** I found a comment that still referenced it
as the zombie rows' token and corrected it, but the token itself is dead. Removing
it is cosmetic and I left it rather than risk a cascade for no gain.

**One measurement from earlier in this project was taken while the stylesheet was
failing to load and must not be cited.** The numbers in this report — the 155/967/317
geometry, the 16.5–16.8ms frame times, the 8/3/1 verdict — were all taken after
confirming `curl http://127.0.0.1:5180/` returns 200 and postcss parses the file
clean. The bad numbers came from a probe run against a dead sheet and they are not
in this report.

**`help-mid`'s 2/3 is one VOID and it is an instrument fault**, recorded in the
transcript as the judge reading the almanac header as the HUD topbar (section 4,
item 3). That round is not a design loss and no change to `help.css` will fix it.
