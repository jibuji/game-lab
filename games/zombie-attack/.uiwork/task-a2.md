You are agent **A2**. Read `.uiwork/BRIEF.md` in the project root FIRST — it is your entire
rulebook: ownership, design vocabulary, performance contract, and the loop.

Your file: `src/ui/styles/help.css`. Nobody else touches it.
Your screen: the help / almanac page (`help-top` through `help-bottom`).
Your capture group: `ZOO_UI_ONLY=help`
Your critic filter: `--only help-`

This is the flattest screen in the game and the one with the most content, so it is
where the diagnosis in the brief is most visible. What the bar actually looks like:

- One enormous flat brown rectangle. Nothing on it has a surface of its own.
- The three opening sections (目标 / 阳光是唯一资源 / 操作) are bare headings with
  paragraphs underneath, floating directly on the panel. There is no card, no rule, no
  division — the eye has nothing to grab.
- The plant cards are the only real cards on the screen, and they are a barely-visible
  `rgba(0,0,0,0.26)` wash. They do not read as objects.
- The plant-card grid is inconsistent: the first group (向日葵, alone) sits in a narrow
  column at the left while the next group runs three across, and the last row of each
  group does not fill its row. The layout looks accidental.
- Section labels (火力 / 防御 …) are small uppercase-ish grey text with nothing
  separating one group from the next.
- Zombie rows are a left border and some text.
- The page is 1614px of content in a 558px window, so it scrolls. There is a mask
  fade at the bottom — keep that working.

Constraints specific to you:

- `.help-scroll` is a real scroll container that a finger must be able to drag. There
  are deliberate comments in the file about `min-height: 0` and the "Back" button being
  outside the scroll region. Do not break either — a help page you cannot escape is a
  bug, not a design problem.
- The bottom mask (`mask-image`) makes the last visible card fade out. If you put
  anything important at the very bottom of the scroll region it will be partly faded.
- The page is longer than the panel at every viewport. After your changes, re-check
  that `help-bottom` is not a screen where everything is faded or clipped.
- Use `--grain` on the panel face and on cards, not on the small text rows.
- 900×600 is a real target, not a formality. Read `shots/cand-a2/help-bottom__900x600.png`
  with the Read tool and check nothing collides.

Do the loop from the brief until `node tools/uibar.mjs --bar shots/bar --cand
shots/cand-a2 --only help- --fast` reports WIN on every help slug. Then run
`node tools/harness.mjs run tools/scenarios/ui-perf.mjs` and confirm frame time is
still ~16.6ms with 0 long tasks. Then write `.uiwork/report-a2.md`.

Start by reading `.uiwork/BRIEF.md` and `src/ui/styles/help.css`.