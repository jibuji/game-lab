# STATUS — 2026-10-03

Where this actually is, measured, with the parts that do not work named
plainly. Written at the end of a seven-track fan-out and before anyone picks it
up again.

---

## The one-sentence version

The simulation is correct, complete and measured; the frame no longer looks
like an engine test; **the image still does not beat Slay the Spire 2 and the
gate says so, 0/9.**

---

## What is genuinely finished

**The simulation. `tools/soak.mjs` is 36/36 CLEAN and `tsc` is clean.**

- `Combat.canPlace` accepted any plot the lane never reached, so the suite's
  tower landed on a corner covering 6.4 % of the path. Towers dealt damage and
  killed nothing. `126 -> 304 damage, 0 -> 2 kills`.
- Six more defects found while measuring: `projectiles` never read, `splash`
  never read, **DoT ticked per frame** (240 dps at 60 fps, 960 at 240 — a
  determinism bug the suite structurally could not see), statuses refreshing
  their own timer forever, `run.block` written by four cards and read by
  nothing, `waveEnd` re-emitted ~1800×/wave.
- 3 bosses with real threshold phases, 12 relics with live hooks, ramping waves.
- **Balance gate met: 54/100 bot wins over seeds 1000–1099** (target 40–60 %),
  asserted in `soak.mjs` rather than run by hand.

**The measurement apparatus.** This is the part that was actually missing:

| tool | what it settles |
| --- | --- |
| `tools/gate.mjs` | pass/fail against `pipeline/sts2-law.json` — the measured bands off six real StS2 frames |
| `tools/critic.mjs` | a sub-agent that sees only a blind sheet and must pick a winner |
| `tools/capture.mjs` | verifies the **saved artefact** and re-takes flat frames |
| `tools/lib/png.mjs` `frame.mjs` | dependency-free decode + value tiers, hue share, shadow-hue retention |
| `tools/integrate.sh` `salvage.sh` `expose-sweep.mjs` | merge worktrees, protect work from a wall-clock death, re-fit exposure |

**The frame's value structure.** `battle.png`, measured:

| band | law | before | now |
| --- | --- | --- | --- |
| meanL | 25–52 | **77.6** | 31.0 |
| crushed | 38–82 % | **4.5 %** | 43 % |
| midtones | 3–16 % | **38.5 %** | 9 % |
| tier.ground | 40–75 % | **7.5 %** | 63 % |
| tier.mid | 12–36 % | **65 %** | 22 % |

The frame went from *flat* to *dark-with-a-lit-path*. That is the single
biggest change and it is real.

---

## What is not finished, in the order it will cost you

### 1. `0/9 frames inside the law`, and it is four bands

```
meanSat      x8   one hue owns a third of the frame
topHueShare  x8   same defect, measured twice
blownPct     x8   pure-white clipping — the path glow is clipping
subject      x7   6-12% against a 12-30% floor
```

`meanSat` + `topHueShare` + `blownPct` are **one problem**: the serpentine path
is a neon orange emitter that clips, and it owns the frame's saturation. In the
reference the path is dark packed earth and the brightest thing on screen is a
card. **Fix: kill the path glow.** It is the highest ratio of improvement to
effort left in the project.

`subject` is the same problem from the other side: with the path no longer
burning the focus budget and the units lit properly, the V40–70 band fills.

### 2. Black rectangles behind sprites are still there

Visible behind the portal and around both towers in every frame.

`track/units` **found the root cause and it is correct**:
`alphaTest: 0.02` lets near-transparent texels through the cut while
`depthWrite` is on, so the quad punches a depth hole and the dark board shows
through. The fix is in its branch. It was cut off before the frame was
re-verified — **run `node tools/alphacheck.mjs assets/generated/*.png` and
re-capture to confirm it landed.**

### 3. `terrain.png` and `vfx.png` are still near-black

`terrain` meanL 17.5 against a 25 floor, `tier.ground` 91.6 % against a 75
ceiling. These two scenes have almost no lit objects, so exposure cannot help —
`tools/expose-sweep.mjs` proves it: no exposure between 1.67 and 2.50 fixes
them. They need *stuff in frame*, not a grade.

### 4. The hand is clipped

It renders now — 10 cards, fanned, with cost orbs, title banners, art and type
banners — but the bottom ~15 % is cut off by the viewport. `L.cardHoverLift`
and the fan radius want the row sitting higher. Small fix, big payoff: this is
the frame a player looks at more than any other.

### 5. Camera

`track/ground`'s top integration ask, never actioned: the rig sits too high and
too far. A lower, more raked camera does more for the comparison than anything
left in the ground track.

---

## Two process facts worth keeping

**1. `integrate.sh` reported success on a merge that never happened.** It piped
`git merge` into `tail` and then tested `$?`, which is `tail`'s status, not
git's. `cards`, `chrome` and `shell` silently did not merge; `hand.ts` was in
the tree the whole time and the hand was empty because the file was absent. The
bug is fixed but **the lesson is that a summary line which is printed
unconditionally is not evidence.** Check `git ls-tree` for the file you expect.

**2. `--format quiet` cost a full round.** Six agents hit acpx's 90-minute
ceiling mid-edit and, with quiet logging, left no record of what they had found.
The diagnosis is the expensive part. Now: `--format text`, a four-hour ceiling,
`salvage.sh` before every relaunch, and continuation prompts that hand each
agent back what it already established rather than restarting it.

---

## How to pick this up

```bash
npm run dev &
node tools/capture.mjs --out shots/x/ --scene all --w 1600 --h 900
node tools/gate.mjs shots/x/           # the numbers
node tools/critic.mjs --shot shots/x/battle.png --ref reference/sts2-1.jpg
node tools/soak.mjs                    # must stay 36/36
```

Read `docs/VISUAL-CONTRACT.md` before changing anything visual. The tracks are
still on disk at `C:/code/wt/<name>` if their work is worth resuming rather than
redoing — `track/units`, `track/cards`, `track/post` in particular.
