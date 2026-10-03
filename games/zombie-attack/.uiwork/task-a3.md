You are agent **A3**. Read `.uiwork/BRIEF.md` in the project root FIRST — it is your
entire rulebook: ownership, design vocabulary, performance contract, and the loop.

Your file: `src/ui/styles/screens.css`. Nobody else touches it.
Your screens: the modal panel and its buttons, the title screen, the seed chooser, the
pause menu, and the win / lose screens.
Your capture groups: `ZOO_UI_ONLY=title,chooser,pause,end`
Your critic filter: `--only title,chooser,pause,win,lose`

These are the first and last screens a player sees, and the title screen is currently
the weakest thing in the game. What the bar actually looks like:

- **Title.** "僵尸 进攻" is the least impressive element on the screen: small, plain
  white, no outline, wrapping onto two lines, sitting on a green radial burst. The most
  memorable moment of the game looks like a browser heading. It should be the loudest
  thing on screen — a carved wooden sign, built out of the existing `<h1>` using
  `::before`/`::after`, borders, layered shadows and `--t-hero`.
- **Title, again.** The instructional paragraph under the card row is low-contrast grey
  on dark green and is close to unreadable. The key hints below the buttons
  ("点击阳光收集 / S 铲子 / Esc 菜单") are smaller still.
- **Seed chooser.** The best-looking screen already, and the reference for how the
  rest should feel. Its weakness is the subtitle and the "种子槽位 8/8" line, which
  are weak and get lost, and the panel is a large flat brown field.
- **Pause / win / lose.** Functional but anonymous: a brown box, some text, some
  buttons. The stat boxes do not read as cards. The win and lose headlines are the one
  place where a strong colour treatment would land hard, and they currently barely try.
- The `.screen-layer` scrim uses `backdrop-filter: blur(3px)` over the whole viewport.
  You may keep it — the game loop is paused whenever a menu is up, so it costs
  nothing in play. You may NOT add any new one.

Constraints specific to you:

- `.screen-layer` clips its content and `.screen` is capped at `94vh`. The help screen
  (owned by another agent) depends on that behaviour; do not change the clamping or
  the scroll behaviour.
- `.hud button` in `src/ui/style.css` carries a high-specificity font and touch
  declaration. Your `.big-btn` rules must work with it, not fight it.
- The title screen's `.title-packets` row is eight bobbing attract cards on a
  `titleDrop` / `titleFloat` animation, and `.title-rays` spins on a 110s loop. Those
  animations must keep running — they are the only motion on that screen.
- The `screen-menu` / `screen-win` / `screen-lose` / `screen-lose h1` / `screen-win h1`
  class hooks are used by the pause and end screens; keep them matching.

Do the loop from the brief until `node tools/uibar.mjs --bar shots/bar --cand
shots/cand-a3 --only title,chooser,pause,win,lose --fast` reports WIN on every one of
those slugs. Then run `node tools/harness.mjs run tools/scenarios/ui-perf.mjs` and
confirm frame time is still ~16.6ms with 0 long tasks. Then write
`.uiwork/report-a3.md`.

Start by reading `.uiwork/BRIEF.md` and `src/ui/styles/screens.css`.