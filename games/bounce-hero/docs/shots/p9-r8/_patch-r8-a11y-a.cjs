// P9-r8 · item 2 + 3: menu chrome becomes real buttons, and focus survives the whole-HUD rewrite.
const { rep, done } = require("./_patchlib.cjs");
const nl = "\r\n";
const x = (s) => s.replace(/\r?\n/g, nl);
const T = (s) => s.replace(/\r?\n/g, nl);
const L = (arr) => T(arr.join("\n"));

// ================= B0 · CSS: the <button> reset ===================================================
// Placed immediately after #hud's own declarations and BEFORE every component rule, so each component's
// own background / border / padding wins on source order without having to repeat itself. Specificity
// agrees: #hud button is (1,0,1), #hud .card is (1,1,0).
const HUD_BASE = "#hud{--ink:#1d2340;--red:#ff2d2d;--gold:#ffc21a;--green:#2fc265;--blue:#3b82f6;--panel:#f3f7ff;color:#fff;user-select:none;-webkit-user-select:none;-webkit-touch-callout:none;touch-action:manipulation;font-weight:700}";
rep(x(HUD_BASE), L([
  HUD_BASE,
  "/* P9-r8 · the menu's controls are real <button>s now, so the UA's button styling has to be taken back",
  "   before the components below can be the single source of truth. font:inherit is the load-bearing part:",
  "   a button does not inherit its font, so without it the resume and no-thanks keys would render in the",
  "   UA default while every div around them rendered in the HUD's — one control, two typefaces, and a 15px",
  "   line quietly becoming 13.33px. Everything else here is what the UA adds that a div never had. */",
  "#hud button{font:inherit;color:inherit;text-align:inherit;padding:0;background:none;border:0;border-radius:0;box-shadow:none;appearance:none;-webkit-appearance:none;line-height:inherit}",
  "#hud button:disabled{cursor:default}",
  "/* the underline link-style control (no thanks, the progress board close): a button with no chrome */",
  "#hud .lnkbtn{background:none;border:0;box-shadow:none;text-decoration:underline;cursor:pointer}",
  "/* the leaderboard level stepper: two small square keys flanking my rank */",
  "#hud .navstep{background:#fff;border:2px solid #d5e0f3;border-radius:8px;cursor:pointer;padding:2px 10px;font-size:14px;color:var(--ink);min-width:34px}",
]), "B0 button reset");

// ================= B1 · the shared button helper ==================================================
// Anchored on the fmt() line rather than on esc(): the esc() line carries quotes, backslashes and an
// apostrophe inside a character class, and retyping it by hand in a patch script is exactly how a
// one-character regex change gets in without anybody noticing.
const FMT = 'const fmt = (n) => Math.max(0, Math.round(n ?? 0)).toLocaleString("en-US");';
rep(x(FMT), L([
  "// P9-r8 · one way to write a menu control. The top bar keeps a11y() (R5/R6) and is not touched:",
  "// role=button on a div is a preserved win and re-deciding it is not this round's business. What was",
  "// wrong with it was that it was never applied to the MENU, where every control was a bare <div onclick>",
  "// — no role, no accessible name, and not in the tab ring at all, so the whole menu was a mouse-only room.",
  "//",
  "// A real <button> is strictly better than role=button on a div for the same amount of markup: the element",
  "// brings focusability, Enter and Space activation, the disabled state and the correct role for free, so",
  "// the inline onkeydown dance the top bar still needs is not repeated here. Every one of them also gets a",
  "// STABLE data-k, and that is what makes item 3 possible at all: #hud is rebuilt from a string on every",
  "// state tick, so a node identity is worth nothing across a tick and a NAME is everything.",
  'const mbtn = (k, zh, en, extra = "") => `type="button" data-k="${k}" aria-label="${esc(L(zh, en))}"${extra}`;',
  "// a full-bleed dismiss layer is not a control, and putting one in the tab ring is a bug of its own. It is",
  "// marked as what it is so an accessibility audit can skip it instead of guessing from its size.",
  'const SCRIM = \'aria-hidden="true"\';',
  "",
  FMT,
]), "B1 mbtn helper");

// ================= B3 · item 3: the focus hook ====================================================
rep(x("  queueMicrotask(armRing);"), L([
  "  queueMicrotask(armRing);",
  "  // P9-r8 · the HUD is a STRING assigned to innerHTML on every state tick (local/src/hud.js), so every",
  "  // tick destroys the node that had focus and focus lands on <body>. That is backlog item B: found in R5",
  "  // and carried through R6 and R7 because the fix is structural — keyboard reachability was \"the first",
  "  // key\" and no more, and a menu in that state is worse than useless, because the skill cards are the only",
  "  // way to spend a pick.",
  "  //",
  "  // The fix is two functions and it does not touch the render path: remember WHICH control had focus by",
  "  // its stable data-k, and put it back. The timing is the microtask armRing already uses, for the same",
  "  // reason — render() is called from inside hud.sync, so a microtask queued here runs after that callback",
  "  // returns, which is after view.innerHTML = render(...) has already replaced the DOM.",
  "  captureFocus();",
  "  queueMicrotask(restoreFocus);",
]), "B3 focus hook in render()");

done();
