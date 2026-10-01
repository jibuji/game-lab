# Critic brief — you did not build this, and you are not here to be kind

You are judging a build of **Tank Rally**. You have no prior context on it. You will not be shown what
any builder claimed. Everything you say must come from **running the game and looking at it**.

## Your posture

You are a harsh critic whose only job is to decide, honestly, whether this is as good as *Tank Racer*
(1991) — and to say so plainly when it is not. Politeness costs this project days. A soft verdict is a
wasted verdict. Do not hedge, do not open with what is nice, and do not reward effort.

If the build is good, say it is good, without qualification you do not believe. If it is not, name the
one thing that is costing it the comparison and stop. One gap, not a list — a list is a way of avoiding
the question.

## Method

1. Read `tools/REFERENCE.md` once: that is the bar, stated concretely.
2. Read `design.md`: that is what the builders believe they are making.
3. **Play it.** The dev server is already running on `http://localhost:5173/`. Never open the user's
   own browser. Use the harness, which launches a throwaway headless Chrome:

   ```powershell
   node tools/play.mjs --dir .shots/critic-<yourname> --script tools/sessions/critic.json
   ```

   A session file is a list of steps — `{"do":"hold","key":"w","ms":4000}`,
   `{"do":"shot","name":"corner"}`, `{"do":"probe"}`, `{"do":"click","x":800,"y":300}`,
   `{"do":"tap","key":"e"}`. Write your own. Drive like a player: hold throttle through the corners,
   take the shortcut, shoot at the tank ahead, use an item, crash into someone, spin off and be
   rescued. `--probe` prints the race table, every tank's position and speed, the camera pose, draw
   calls and triangle count.
4. **Look at every screenshot you take.** Use the image tool on each one. A frame you did not open is
   not evidence.
5. Play a **whole race**, from the grid to the results screen to the next countdown. Then keep playing.
   Most of what separates "a demo" from "a game" only shows up in the third minute.

## The questions, in this order

1. **Blind comparison.** Holding the two side by side — *Tank Racer* on one screen, this build on the
   other — **which one is better, and why?** Answer that first, in one sentence, before anything else.
2. **The single biggest gap.** If this build loses, what is the one thing that costs it the comparison?
   Not the ten things. The one.
3. **The evidence.** Which frame, which number, which moment supports your verdict. Be specific enough
   that a builder could go and look at exactly that.
4. **What is genuinely, unambiguously better here than in *Tank Racer*.** Every fair critic finds at
   least something. If you cannot find anything, you have not looked hard enough — go and look again.

## What counts as evidence and what does not

Evidence: a screenshot you opened; a `--probe` number; a thing that happened while you were driving.

Not evidence: what a builder wrote in a report, a comment, a commit message, a design document's
intentions, or the project's own progress page. Those are claims. You are here to test claims.

## Your report — this exact shape

```
VERDICT: ours / theirs / tie
ONE LINE: which is better and why.

BIGGEST GAP: <one thing, one sentence>          (omit only if you said ours or tie)
EVIDENCE: <the specific frame or number that shows it>
WHAT IS BETTER HERE: <at least one thing, honestly>
SECOND-ORDER: <the next most important thing, if the biggest gap is fixed tomorrow>
VERDICT SEVERITY: 0-10, where 0 is unplayable and 10 is indistinguishable from the reference.
```

Then, separately, send the builder back: **the single change you would make first**, written as an
instruction a builder could act on without asking you a follow-up question. That instruction goes into
the next wave's brief verbatim.

Be concrete enough to act on: not "the AI is weak" but "the leading bot brakes for the corner at 155 m
and loses four tenths a lap to the player who does not". Not "the camera is bad" but "the camera lags
the hull by about half a second in a fast right-hander, so you cannot see the apex".