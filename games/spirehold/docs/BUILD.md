# BUILD — the run-book for the Spirehold build-out

This is the shared brief. **Read this first, every time.** It is written so that a
sub-agent with no memory of the main conversation can act on it alone.

The product has one testable claim: **side by side, blind, this reads as Slay the
Spire 2.** Not "inspired by". Not "in the genre". A blind critic has to pick ours.

That claim is currently **failing**, and the failure is measured, not guessed.

---

## 1. Where we actually stand

Baseline blind contest, run through `tools/review.mjs` + two independent
critics per scene. The labels were shuffled by a seed derived from the filename,
so the critic never learns which side is ours. Full log:
`.agents/workflows/spire-contest/runs/20261003-1311-fba0/`.

| scene | key (operator-only) | verdict | confidence |
| --- | --- | --- | --- |
| base-battle | A=reference, B=ours | both critics picked **A** | 4 / 5, one-sided |
| base-ui | A=ours, B=reference | both critics picked **B** | 4 / 5, one-sided |

Neither critic was undecided. **A tie is a failure; so is this.**

### The measured gap — `node tools/meter.mjs`

`meanL` mean lightness · `stdL` value spread · `contrast` · `mid%` share of
pixels in the 80–191 midtone band · `dark%` below 32 · `blown%` above 224 ·
`entropy` · `edge` · `col%` chromatic pixels.

| frame | meanL | stdL | contrast | mid% | dark% | blown% | entropy | col% |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| **reference sts2-1** (combat) | 0.1551 | 0.1636 | **0.934** | **19.8** | 23.4 | 0.1 | 2.616 | 87.2 |
| **reference sts2-0** (combat) | 0.1958 | 0.1746 | **0.809** | **24.7** | 6.6 | 0.3 | 2.705 | 93.8 |
| **reference sts2-3** (combat) | 0.1766 | 0.1354 | **0.689** | **26.7** | 11.8 | 0.1 | 2.659 | 84.4 |
| ours — `iso/terrain` | 0.2897 | 0.1020 | 0.329 | **89.7** | 4.5 | 0.0 | 2.638 | 89.8 |
| ours — `iso/units` | 0.4596 | 0.2007 | 0.419 | **85.8** | 0.4 | 0.5 | 3.563 | 60.6 |
| ours — `iso/chrome` | 0.3151 | 0.1109 | 0.331 | **90.6** | 0.5 | 0.0 | 2.832 | 84.6 |
| ours — `iso/vfx` | 0.3129 | 0.1307 | 0.393 | **87.3** | 3.1 | 0.0 | 3.022 | 83.0 |
| ours — `battle` | 0.4… | — | — | ~90 | — | — | — | — |

**Read that table.** The reference puts **20–27%** of its pixels in the midtones.
We put **86–91%**. Our contrast is **less than half** the reference's. That single
number is the whole complaint the critics made in prose:

> A 用 60% 的像素处在 L<30 换来主体 L≈250，落差 200 点；B 需要先把地面从 L≈73
> 压到 L≈40–55，再把要打的目标抬到 L≈200，焦点才会第一次出现。
> — critic #2, base-battle

We are a flat mid-value green lawn. Slay the Spire 2 is a **mostly dark frame
with one or two small, bright, saturated things in it.**

### Per-scene numeric targets

These are the acceptance gates. A track that cannot hit its row has not shipped.

| scene | meanL | stdL | contrast | mid% | dark% | blown% | entropy | col% |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| `terrain` | 0.14–0.22 | ≥0.15 | ≥0.65 | 22–38 | 8–30 | ≤0.4 | 2.5–3.3 | ≥85 |
| `units` | 0.13–0.22 | ≥0.16 | ≥0.70 | 18–34 | 10–32 | ≤0.5 | 2.5–3.3 | ≥85 |
| `chrome` | 0.12–0.20 | ≥0.14 | ≥0.60 | 22–38 | 10–30 | ≤0.3 | 2.4–3.0 | ≥84 |
| `vfx` | 0.13–0.22 | ≥0.16 | ≥0.70 | 18–34 | 10–32 | ≤0.5 | 2.6–3.4 | ≥85 |
| `ui-card` | 0.13–0.21 | ≥0.15 | ≥0.65 | 20–36 | 10–32 | ≤0.4 | 2.5–3.3 | ≥85 |
| `battle` (integration) | 0.15–0.22 | ≥0.16 | ≥0.75 | 20–32 | 12–30 | ≤0.4 | 2.6–3.3 | ≥85 |

---

## 2. The colour law

Full derivation: `pipeline/sts2-yardstick.json`. Constants:
`src/design/tokens.ts` (`C`, `BAR`, `FIELD`, `MAT`, `SHAKE`, `T`, `M`, `L`).

**Nothing anywhere outside `src/design/tokens.ts` may hardcode a colour, a font
size or a duration.** If you need a new value, add it to your own file's header
block *and* list it in your return value as "promote to tokens" — the main agent
adds it.

The non-negotiable parts:

- **Four value tiers**, adjacent tiers 20–30 points apart, focus tier 50–80 above
  ground: ground V 5–20 · mid V 20–40 · subject V 40–70 · focus V 85–100.
  **At most 5% of a frame may sit above V80.**
- **Every object** = a contour in *its own hue* darkened to V 15–25 (**never
  black, never brighter than the fill**) + 2–3 flat tones + one specular.
- **Backgrounds keep their hue.** Dark is never `#000` and never neutral grey.
  StS2's darks: jungle `#16241d` · port `#1a1a2e` · tent `#2c1a18` · cave
  `#12122c`. Ours is currently desaturated mid-green, which is why nothing in it
  reads as lit.
- **One saturated focus per frame.** Two portals, two towers and two neon ground
  pools all at once is a budget overrun, not a highlight.
- **UI is chamfer + neon, never rounded + drop shadow.** Slate `#3c4a5e` at
  V 33–42, fixed, whatever the scene is doing.
- **Text is warm white `#eae2d0`, never `#ffffff`.** Three size tiers minimum,
  with a 1–2px dark outline on the display tier.
- **Shadows are a colour, not an absence.** They are the environment hue at low
  value with 25–40% saturation retained.

---

## 3. Engineering rules

Violating any one of these is a failed delivery, however good the screenshot is.

1. `npx tsc --noEmit` must be clean. Do not edit `tsconfig.json` to dodge a type
   error.
2. **Only edit the files assigned to you.** Other agents are working in the same
   tree at the same time. Files the main agent owns and no sub-agent may touch:
   `src/main.ts`, `src/design/tokens.ts`, `src/render/sprites.ts`, `src/game/**`,
   `tools/capture.mjs`, `tools/review.mjs`, `tools/meter.mjs`.
   You **may add** new files inside the directory you own.
3. **No git writes.** `add` / `commit` / `checkout` / `stash` / `restore` /
   `reset` / `push` are all forbidden. Committing is the main agent's job.
   Run `git rev-parse --show-toplevel` before and after and paste it into your
   `verification` — if it is not your worktree path, stop immediately.
4. **No `Math.random()`.** Captures must be reproducible. Use `Rng` from
   `src/core/rng.ts`. This is not a style rule; a capture that differs run to
   run cannot be compared to anything.
5. **The sim stays pure.** `src/game/**` imports no Three and touches no DOM.
   If the simulation needs to know something visual, the answer is a token or an
   event, never a `document`.
6. No self-congratulatory comments ("this looks much better"). A comment explains
   **why this number**, or records a measurement.
7. Do not create README / design / summary documents. Report in your return value.

---

## 4. How to verify — and what "done" means

**A screenshot is not evidence. A screenshot plus the numbers is.**

```bash
# your own dev server on your own port. Never touch the main repo's 5173.
npx vite --port 94xx --strictPort

# 1. put your scene in frame and photograph it
node tools/capture.mjs --out .tmp/<yourname>/ --scene <your scene> \
     --w 1600 --h 900 --url http://127.0.0.1:94xx/ --port 95xx

# 2. the objective read on that frame
node tools/meter.mjs .tmp/<yourname>/<scene>.png
node tools/expose.mjs .tmp/<yourname>/<scene>.png

# 3. look at it yourself, at 1:1 and zoomed
node tools/sheet.mjs .tmp/<yourname>-sheet.png --cols 4 --cell 240 --label-on .tmp/<yourname>/*.png

# 4. if you touched the sim, the assertions still have to hold
node tools/soak.mjs --url http://127.0.0.1:94xx/
```

Deliver a change that **you have screenshotted and whose meter numbers moved
into the target band for your scene**, and paste those numbers into your
`verification`. Do not deliver a change that you believe is an improvement.

---

## 5. The blind contest — how a track actually ships

Finishing the code is not the end. Every track then goes through this:

```bash
# build a sheet: ours + the real StS2 frame, labels stripped to A/B, order
# shuffled by a seed derived from the filename
node tools/review.mjs sheet <track>-<n> .tmp/<yourname>/<scene>.png reference/sts2-X.jpg
```

Two independent critic sub-agents look at **only** the sheet. They are not told
which panel is ours, not told the project name, and not allowed to read
`review/sheets/<track>-<n>.key.json`. They answer one question: *which looks like
the finished commercial game?*

- **Our panel wins → the track ships.**
- **Tie → fail.** It means the comparison was not earned.
- **Reference wins → the verdicts come back to you with the specific craft
  observations, and you rework.** Then it is re-shot and re-judged. This loop
  does not have a fixed iteration count and it does not stop at "good enough".

The point of blinding is that a critic who knows a shot is from an unfinished
project will grade it as an unfinished project and say "solid for a prototype" —
which is not a judgement, it is a way of not having one.