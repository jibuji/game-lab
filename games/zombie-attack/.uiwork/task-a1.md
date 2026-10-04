You are agent **A1**. Read `.uiwork/BRIEF.md` in the project root FIRST — it is your entire
rulebook: ownership, design vocabulary, performance contract, and the loop.

Your file: `src/ui/styles/hud.css`. Nobody else touches it.
Your screens: the top row — sun counter, seed packet bank, seed packets, tooltip,
tool buttons (shovel / menu / language), and the level progress bar with its flag
markers and crawling zombie head.
Your capture group: `ZOO_UI_ONLY=hud`
Your critic filter: `--only hud-`

The specific problems the bar has, from looking at it:

- The four elements of the top row — sun counter, seed bank, progress bar, tool
  buttons — each float on the lawn as an independent brown box. There is no unifying
  frame, so the top of the screen reads as debris rather than as a designed bar.
- The three tool buttons are three different shapes: the language button is a text
  pill, the shovel and menu are square icon buttons with captions. Three objects,
  three silhouettes.
- The progress label ("第 1 关 · 白天 · 第 6/12 波") floats as bare text with only a
  drop shadow, attached to nothing.
- The zombie head crawling the progress bar is small and its flag markers are easy
  to miss entirely.
- Secondary labels on the packets are low-contrast grey.

Constraints specific to you:

- The seed packet's information hierarchy is load-bearing and tested elsewhere in the
  repo: the sun cost must stay the largest thing on the card, and the two unusable
  states (recharging / too poor) must stay unmistakable. There is a scenario
  (`tools/scenarios/hud.mjs`) that asserts these. Do not weaken them in pursuit of
  prettiness. Improve the material and the frame; leave the hierarchy intact.
- `.seed-packet` currently transitions `box-shadow` and `.selected` paints a
  `22u`-blur gold ring. That is a real repaint on every hover and selection. Rebuild
  the ring from a `::after` border plus `transform: scale()` — same look, no repaint.
- The `.hud` element and `#stage` carry `touch-action` rules that exist so a phone can
  drag a packet onto the lawn. Do not weaken any `touch-action` declaration.
- Do not add `backdrop-filter` to anything. The tool buttons sit directly over live
  canvas and a backdrop filter there would blur and read back the scene every frame.

Do the loop from the brief until `node tools/uibar.mjs --bar shots/bar --cand
shots/cand-a1 --only hud- --fast` reports WIN on every hud slug. Then run
`node tools/harness.mjs run tools/scenarios/ui-perf.mjs` and confirm frame time is
still ~16.6ms with 0 long tasks. Then write `.uiwork/report-a1.md`.

Start by reading `.uiwork/BRIEF.md` and `src/ui/styles/hud.css`.