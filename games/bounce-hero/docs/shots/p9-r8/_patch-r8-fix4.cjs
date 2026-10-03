// P9-r8 · rewrite the capture's a11y probe without a template literal.
// The probe was a JS template literal inside the capture file, and one level of ${} and \\s escaping is
// exactly the kind of thing that produces "Unexpected token ';'" with no line number worth reading. The
// replacement is a plain string built by concatenation, so what the page evaluates is what is written here.
const fs = require("fs");
const P = "C:/code/projects/empty/game-2/docs/shots/p9-r8/_vp-capture.mjs";
const BT = String.fromCharCode(96);
let s = fs.readFileSync(P, "utf8");

const start = s.indexOf("const a11yStats");
if (start < 0) { console.error("FAIL: a11yStats not found"); process.exit(1); }
const endMark = "})()" + BT + ").catch((e) => ({ error: String(e && e.message || e) }));";
const end = s.indexOf(endMark, start);
if (end < 0) { console.error("FAIL: a11yStats tail not found"); process.exit(1); }
const old = s.slice(start, end + endMark.length);

const L = [
  "const A11Y_EXPR = [",
  '  "(() => {",',
  '  \'  const all = Array.from(document.querySelectorAll("#hud [data-k]"));\',',
  '  \'  const inTop = (e) => !!(e.closest("#hud .topbar") || e.closest("#hud #coinplate"));\',',
  '  \'  const cs = (e) => getComputedStyle(e);\',',
  '  \'  const visible = (e) => e.getClientRects().length > 0 && cs(e).display !== "none"\',',
  '  \'    && cs(e).visibility !== "hidden" && +cs(e).opacity > 0.05;\',',
  '  "  const bare = [];",',
  '  \'  for (const e of document.querySelectorAll("#hud div[onclick], #hud span[onclick]")) {\',',
  '  \'    if (!visible(e)) continue;\',',
  '  \'    if (e.getAttribute("aria-hidden") === "true") continue;\',',
  '  "    const r = e.getBoundingClientRect();",',
  '  "    if (r.width >= innerWidth * 0.9 && r.height >= innerHeight * 0.9) continue;",',
  '  "    if (inTop(e)) continue;",',
  '  \'    bare.push({ cls: e.getAttribute("class") || "", w: +r.width.toFixed(0), h: +r.height.toFixed(0) });\',',
  "  }",
  "  const nameless = [], unfocus = [], controls = [];",
  "  for (const e of all) {",
  '    const name = ((e.getAttribute("aria-label") || e.textContent) || "").replace(/[^a-zA-Z0-9\\u4e00-\\u9fa5]+/g, " ").trim();',
  '    controls.push({ k: e.dataset.k, tag: e.tagName.toLowerCase(), zone: inTop(e) ? "topbar" : "menu",',
  '      name: name.slice(0, 40), tabIndex: e.tabIndex });',
  "    if (!name) nameless.push(e.dataset.k);",
  '    if (e.tabIndex < 0) unfocus.push({ k: e.dataset.k, tag: e.tagName.toLowerCase() });',
  "  }",
  "  return {",
  "    controls, controlCount: all.length,",
  '    menuControls: controls.filter((c) => c.zone === "menu").length,',
  '    topbarControls: controls.filter((c) => c.zone === "topbar").length,',
  '    realButtons: controls.filter((c) => c.tag === "button").length,',
  "    nameless, unfocus, bare,",
  '    note: "a control is anything carrying a stable data-k; the top bar keeps R5/R6 role=button on a div",',
  '  };',
  '})()"',
  "].join(\"\\n\");",
  "const a11yStats = async (sid) =>",
  "  evalJson(sid, A11Y_EXPR).catch((e) => ({ error: String(e && e.message || e) }));",
].join("\n");

fs.writeFileSync(P, s.slice(0, start) + L + s.slice(end + endMark.length));
console.log("ok   capture · a11y probe rewritten as a plain string (" + old.split("\n").length + " lines -> " + L.split("\n").length + ")");
