# ROUND 2 — the measured diagnosis

The four round-1 agents finished. A single central judgement then ran the harsh critic
over all 60 frames (20 screens × 3 viewports), blind and side by side, against the frozen
bar in `shots/bar`. Here is what it said. **Read this before touching anything.**

```
VERDICT: 26 win / 17 loss / 12 void / 5 undecided of 60 pairs

  FAIL banner-final    1/3      FAIL hud-selected      0/3
  FAIL banner-huge     2/3      FAIL hud-tooltip       2/3
  FAIL banner-wave     1/3      FAIL hud-progress      1/3
  FAIL chooser         1/3      FAIL help-bottom       0/3
  FAIL chooser-full    1/3      FAIL help-mid          2/3
  FAIL help-top        0/3      FAIL hud-board         0/3
  FAIL hud-cooling-poor 1/3      FAIL lose / pause / title / toast / win  (1-2 of 3)
  PASS help-low        3/3      PASS hud-normal        3/3
```

## The two numbers that matter

Summed across every scored pair, the candidate versus the bar:

```
HIERARCHY    -2
CRAFT        -5
COHESION    -13
CONTRAST    -31     <-- the big one
RESTRAINT   -28     <-- the other big one
```

**This is not a "not quite good enough" result. Two axes went backwards, hard, and they
went backwards in the same direction across four different agents' files.** Whatever was
added took contrast out of the interface and added more than it removed. That is a
specific, fixable thing and it is the whole job of this round.

Read every `LOSS` line's "it said the bar does this better" sentence in
`shots/.uibar-cand-all.json` — `results[].sbs[0]` holds the judge's own words. They are
remarkably consistent:

> "B's bar employs low-contrast light text on a desaturated brown with blurred edges and
> weaker visual hierarchy"
>
> "B's top bar has significantly reduced text contrast and softer icon delineation,
> impairing legibility and perceived polish"
>
> "Image B's panel has flatter, lower-contrast shading with weaker separation from the
> background, making the interface feel less crafted and slightly recessed"
>
> "A uses a visually dominant, wood-textured title panel that competes with the card row
> and diminishes contrast for the subtitle"

## What this round is

**Restore what was taken away, then re-add the material.**

Order of work, highest value first:

1. **Contrast.** Every element that got a "softer", "recessed", "lower-contrast" or
   "desaturated" treatment gets a real one back. A translucent wash, a reduced opacity, a
   lowered-contrast edge or a lighter surface colour is not depth — it is the absence of
   it. Depth is a lit top edge, a shaded bottom edge, and a value step between neighbouring
   surfaces. Those do not cost legibility.
2. **Restraint.** Three specific overreaches to undo or dial back:
   - the title screen's panel/sign is competing with the card row and eating the
     subtitle's contrast — it is supposed to be the loudest thing on screen, but it is now
     the *heaviest*, which is not the same thing
   - the banner-huge treatment is fighting the game's own combat callouts
   - anything that grew a second border, a second inner shadow and a second outline on top
     of what was already there
3. **Then, and only then**, re-add material where contrast allows.

## Rules unchanged

Everything in `.uiwork/BRIEF.md` still holds: your file, CSS only, `--u` sizing, the
performance contract, and the loop. The performance numbers from round 1 were good
(frame 16.5–16.8ms, 0 long tasks, draws unchanged) and must stay that way.

## One instrument note so you do not chase ghosts

The 12 voids were the critic's fault, not the design's. It called the sun-counter chip and
the wave banner "a tooltip", and counted between 1 and 15 "cards" on the same help page.
Those two assertions have been removed. When you re-run the critic, prefer:

- **the axis deltas** (HIE / CRA / CON / COH / RES) — the stable signal
- **the judge's own stated reason** on a LOSS line — the actionable signal

...over the bare WIN/LOSS coin, which is noisy at `judge-repeat 1`. Re-run with
`--judge-repeat 2` when you want a verdict you can trust.