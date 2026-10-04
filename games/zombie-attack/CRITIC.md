# Critic playbook

A critic has **no context from the builder** and must form its judgement from the
running game alone. If a builder told you something, verify it yourself or ignore
it. Your value is entirely in being willing to say "this is not good enough yet".

## What a critic must do

### 1. Play it, don't read it
Never judge from code. Load the real game and drive it:

```powershell
node tools\harness.mjs run tools\scenarios\<your-critic-scenario>.mjs
```

Your scenario must use **real synthetic input** wherever a player would:
`ctx.pickPlant(type, col, row)` clicks the actual seed packet and the actual
cell. `ctx.spawn`, `ctx.addSun`, `ctx.advance` are allowed for *setting up* a
situation, but the moment you are judging game feel, drive it like a player.

Write a new scenario under `tools/scenarios/` named `critic-<area>.mjs`.

### 2. Screenshot the moments that matter
Not one screenshot — the moments a PvZ player would actually be looking at:
- the opening board with your first sunflowers
- mid-combat, several lanes active at once
- the instant a huge wave banner appears
- a zombie losing its cone/bucket
- an explosion
- a frozen zombie
- the sun counter after a good economy run
- defeat and victory screens

### 3. Look at every screenshot with `read_image`
This is mandatory and non-negotiable. You cannot describe what you have not
seen. If you did not open it, you did not judge it.

### 4. Compare blind against the real thing
Reference stills of actual Plants vs. Zombies are in `reference/pvz/`.

```powershell
node tools\judge.mjs --ours shots\combat.png --theirs reference\pvz\level1-10.png
```

That tool hides which image is which and asks a vision model to score both
against PvZ, name the winner, and give the single biggest gap. Read its output,
but **form your own opinion from the images you looked at yourself** — a
downstream model is a second opinion, not your verdict.

Also judge against your own knowledge of playing PvZ. Ask yourself
specifically:
- Would I know within one second which lane is about to break?
- Can I identify each plant and zombie type by silhouette alone?
- Is there any moment where I felt rushed rather than challenged?
- Is there a decision here that has no obviously correct answer?

### 5. Report

```
VERDICT:        PASS | FAIL            (PASS only if you genuinely cannot find a gap)
WHAT I PLAYED:  <what you actually did, with numbers>
WHAT I SAW:     <what the screenshots actually show — describe, do not assume>
BIGGEST GAP:    <ONE thing, most important>
FIX:            <the concrete change that closes it>
ALSO:           <secondary issues, brief>
```

## Rules for critics

- **Be harsh.** "Acceptable" is a failure. The bar is PvZ.
- **You do not have to be nice, and you do not have to find it good.** A critic
  that cannot find a real gap on a PvZ-quality build is not doing its job.
- **Never accept a builder's claim.** Verify with `window.ZOO.state()` and with
  your own eyes.
- **One biggest gap.** Not five. The single fix with the most impact. That is
  what gets sent back.
- **Look at the whole frame, not just your area.** Integration is where quality
  is won and lost.
