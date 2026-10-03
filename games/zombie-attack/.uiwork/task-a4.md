You are agent **A4**. Read `.uiwork/BRIEF.md` in the project root FIRST — it is your
entire rulebook: ownership, design vocabulary, performance contract, and the loop.

Your file: `src/ui/styles/feedback.css`. Nobody else touches it.
Your screens: the wave banners (the "a huge wave of zombies is approaching" moment and
its variants) and the toasts (the bottom-edge messages).
Your capture group: `ZOO_UI_ONLY=toast`
Your critic filter: `--only toast`

Note on coverage: the banner states do not have a capture slug yet, and the capture
script lives in a file you do not own. So **you will also need one addition to the
capture script**, which is explicitly allowed and expected — see below. Your other work
is confined to your own file.

Your screens are the game's loudest moments and they currently do not earn it:

- **The huge-wave banner** ("一大波僵尸正在接近！" and the final-wave variant) is one of
  the most important beats in the whole game. On the bar it is a line of text with a
  shake. It should hit like a stamped sign.
- The banner layer sits at `top: 25%`, in the band between the top row and the lawn.
  It must not end up covering the board.
- **Toasts** are small messages parked at the very bottom so they never sit on the
  lawn. Right now they are a thin brown bar that reads as a system notification from
  2009. They should look like part of this game.

### The one addition you are allowed outside your file

Add three banner captures to `tools/scenarios/uishots.mjs`:

- In the `toast` block (or a new `banner` block just after it), fire a plain wave
  banner, a huge-wave banner and a final-wave banner with
  `window.ZOO.game.hud.banner(...)` and capture each as `banner-wave`,
  `banner-huge`, `banner-final`.
- Use the `kind` argument the existing rules already style (`"wave"`, `"huge"`,
  `"final"`); read `src/ui/hud.js`'s `banner(text, kind, opts)` to see how to call it
  and what `kind` values exist.
- Add explicit ground-truth `expect` objects in the same style as the existing ones,
  and add a `banner` guard to the `wanted()` group check if one fits.
- Make **no other change** to that file. Do not reformat it, do not "improve" it, do not
  change the capture order — agent A2 and agent A3 depend on the existing sequence and
  a reordering would invalidate their bars.

After adding the slugs, re-run the capture once so `shots/bar` is missing them too —
actually no: do NOT touch `shots/bar`. The bar is frozen. The critic reports missing
bar frames as failures, so verify your new slugs with `--fast` against the bar only on
the slugs that exist in it (`toast`), and judge your banner work by eye with the Read
tool. Say so plainly in your report.

Constraints specific to you:

- Banners animate: `hugeShake` runs 3 times, `hugePulse` and `finalBeat` loop forever.
  `hugeShake` uses `transform` — keep it that way. Do not convert any banner animation
  to `left`, `margin` or `width`, or it will thrash layout for the whole banner.
- The banner layer is `pointer-events: none` so a player cannot click a banner. Keep
  that.
- A banner is up while the lawn is running. Anything you add must not cost frames.

Do the loop from the brief until `node tools/uibar.mjs --bar shots/bar --cand
shots/cand-a4 --only toast --fast` reports WIN on the toast slug, and you are satisfied
with the three banner frames judged by eye. Then run
`node tools/harness.mjs run tools/scenarios/ui-perf.mjs` and confirm frame time is still
~16.6ms with 0 long tasks. Then write `.uiwork/report-a4.md`.

Start by reading `.uiwork/BRIEF.md` and `src/ui/styles/feedback.css`.