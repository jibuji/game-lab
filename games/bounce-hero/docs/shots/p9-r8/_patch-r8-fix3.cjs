// P9-r8 · two corrections.
//  1 · the top bar must not have the fallback at all. It sits on R6's .topscrim, which is the HUD's OWN
//      paint: a backdrop whose whole job is to flatten the band under the controls. On a flattened band
//      the worst case IS the mean case, so R7's lightness switch is the right rule there and a third tier
//      has nothing to add — and when it did fire, it flipped all eight top-bar rings from #d6d7dd to
//      #2e3370 and cost the language chip 36.27 -> 22.86. The footer's band is the raw road, which is a
//      different question, so the fallback is a property of the GROUP.
//  2 · the capture's a11y probe lost its closing backtick, so it never defined and the gate reported a
//      syntax error where it should have reported a measurement.
const fs = require("fs");
const BT = String.fromCharCode(96);          // a backtick, without writing one
const CR = String.fromCharCode(13) + String.fromCharCode(10);

function edit(path, pairs) {
  let s = fs.readFileSync(path, "utf8");
  for (const [label, from, to] of pairs) {
    const n = s.split(from).length - 1;
    if (n !== 1) { console.error(`FAIL ${label}: found ${n} times`); process.exit(1); }
    s = s.replace(from, to);
    console.log("ok   " + label);
  }
  fs.writeFileSync(path, s);
}

const UI = "C:/code/projects/empty/game-2/scripts/ui.js";
const CAP = "C:/code/projects/empty/game-2/docs/shots/p9-r8/_vp-capture.mjs";

edit(UI, [
  ["ui · footer-only fallback (group table)",
   ['  { name: "topbar", apply: [".topbar", "#coinplate"], measure: [".rbtn", ".waveplate", ".lvchip", ".langchip", "#coinplate"] },',
    '  { name: "footer", apply: [".heroplate"], measure: [".ballchip", ".hpchip"] },'].join(CR),
   [
    '  // `fallback` is per GROUP, and the two groups genuinely differ — which is the whole reason a third',
    "  // candidate can be needed at all. The top bar sits on R6's .topscrim, and that scrim is the HUD's OWN",
    '  // paint: a backdrop whose job is to flatten the band under the controls, so on it the worst case IS',
    "  // the mean case and R7's lightness switch is the whole rule. The footer's band is the raw road —",
    '  // unflattened, and two-ended at once on the boss frame — and there both candidates can fail.',
    '  // Letting the fallback reach the top bar flipped all eight of its rings to navy and cost the',
    '  // language chip 36.27 -> 22.86; this flag is how that is now said out loud instead of happening.',
    '  { name: "topbar", apply: [".topbar", "#coinplate"], measure: [".rbtn", ".waveplate", ".lvchip", ".langchip", "#coinplate"], fallback: false },',
    '  { name: "footer", apply: [".heroplate"], measure: [".ballchip", ".hpchip"], fallback: true },',
   ].join(CR)],
  ["ui · the decision honours it",
   ['    let best = primary;', '    let why = "r7-lightness";', '    if (shellN < 12) {'].join(CR),
   ['    let best = primary;', '    let why = "r7-lightness";', '    if (!g.fallback) {',
    "      // top bar: R7's rule, unchanged and complete. Not a shortcut — see RING_GROUPS.",
    '    } else if (shellN < 12) {'].join(CR)],
]);

{
  const TAIL_BODY = ').catch((e) => ({ error: String(e && e.message || e) }));';
  const BROKEN = "})()" + TAIL_BODY;
  const FIXED = "})()" + BT + ")" + TAIL_BODY;
  let s = fs.readFileSync(CAP, "utf8");
  const n = s.split(BROKEN).length - 1;
  if (n < 1) { console.error("FAIL capture: unclosed tail not found"); process.exit(1); }
  const i = s.indexOf(BROKEN);
  fs.writeFileSync(CAP, s.slice(0, i) + FIXED + s.slice(i + BROKEN.length));
  console.log("ok   capture · a11y probe closing backtick (" + n + " site(s) matched, first one fixed)");
}
