// P9-r8 · regenerate the A11Y_EXPR array as one block, with every entry a quoted string and every entry
// carrying its comma. Two earlier attempts lost a comma each time; the array is written whole instead.
const fs = require("fs");
const C = "C:/code/projects/empty/game-2/docs/shots/p9-r8/_vp-capture.mjs";
const lines = fs.readFileSync(C, "utf8").split(/\r?\n/);
const a = lines.findIndex((l) => l.startsWith("const A11Y_EXPR"));
const b = lines.findIndex((l) => l.startsWith("const a11yStats"));
if (a < 0 || b < 0 || b <= a) { console.error("FAIL: anchors " + a + " " + b); process.exit(1); }
// drop the old a11yStats body too: it runs until the blank line before `async function probe`
let e = b;
while (e < lines.length && lines[e].trim() !== "") e++;
const body = [
  '  "  return {",',
  '  "    controls, controlCount: all.length,",',
  '  "    menuControls: controls.filter((c) => c.zone === \\"menu\\").length,",',
  '  "    topbarControls: controls.filter((c) => c.zone === \\"topbar\\").length,",',
  '  "    realButtons: controls.filter((c) => c.tag === \\"button\\").length,",',
  '  "    nameless, unfocus, bare,",',
  '  "    note: \\"a control is anything carrying a stable data-k; the top bar keeps R5/R6 role=button on a div\\",",',
  '  "  };",',
  '  "})()",',
  '].join("\n");
const fixed = [
  "const A11Y_EXPR = [",
  '  "(() => {",',
  '  "  const all = Array.from(document.querySelectorAll(\\"#hud [data-k]\\"));",',
  '  "  const inTop = (e) => !!(e.closest(\\"#hud .topbar\\") || e.closest(\\"#hud #coinplate\\"));",',
  '  "  const cs = (e) => getComputedStyle(e);",',
  '  "  const visible = (e) => e.getClientRects().length > 0 && cs(e).display !== \\"none\\"",',
  '  "    && cs(e).visibility !== \\"hidden\\" && +cs(e).opacity > 0.05;",',
  '  "  const bare = [];",',
  '  "  for (const e of document.querySelectorAll(\\"#hud div[onclick], #hud span[onclick]\\")) {",',
  '  "    if (!visible(e)) continue;",',
  '  "    if (e.getAttribute(\\"aria-hidden\\") === \\"true\\") continue;",',
  '  "    const r = e.getBoundingClientRect();",',
  '  "    if (r.width >= innerWidth * 0.9 && r.height >= innerHeight * 0.9) continue;",',
  '  "    if (inTop(e)) continue;",',
  '  "    bare.push({ cls: e.getAttribute(\\"class\\") || \\"\\", w: +r.width.toFixed(0), h: +r.height.toFixed(0) });",',
  '  "  }",',
  '  "  const nameless = [], unfocus = [], controls = [];",',
  '  "  for (const e of all) {",',
  '  "    const name = ((e.getAttribute(\\"aria-label\\") || e.textContent) || \\"\\").replace(/[^a-zA-Z0-9\\\\u4e00-\\\\u9fa5]+/g, \\" \\").trim();",',
  '  "    controls.push({ k: e.dataset.k, tag: e.tagName.toLowerCase(), zone: inTop(e) ? \\"topbar\\" : \\"menu\\",",',
  '  "      name: name.slice(0, 40), tabIndex: e.tabIndex });",',
  '  "    if (!name) nameless.push(e.dataset.k);",',
  '  "    if (e.tabIndex < 0) unfocus.push({ k: e.dataset.k, tag: e.tagName.toLowerCase() });",',
  '  "  }",',
  body,
  '].join("\\n");',
  "const a11yStats = async (sid) =>",
  "  evalJson(sid, A11Y_EXPR).catch((e) => ({ error: String(e && e.message || e) }));",
].join("\n");
fs.writeFileSync(C, lines.slice(0, a).concat(fixed, lines.slice(e)).join("\r\n"));
console.log("ok   A11Y_EXPR regenerated (" + (b - a) + " -> " + fixed.split("\n").length + " lines)");
