// P9-r8 · the menu accessibility probe, in its own file on purpose.
//
// It started life inside _vp-capture.mjs as a JS template literal, and one level of ${} and backslash
// escaping is enough to turn a probe into "SyntaxError: Unexpected token ';'" — an error that names
// nothing and points nowhere. Here the page source is an ordinary string in an ordinary module, and the
// capture imports it. If this file ever has a syntax error, `node --check` says so, on this file.
//
// What it asks of the live DOM, and why each question is asked of the DOM and not of the markup:
//   bare      a div/span with an inline onclick that a player can see and click. The TOP BAR is excluded
//             on purpose: R5/R6 gave it role=button on a div and that is a preserved win this round does
//             not re-open. A full-bleed dismiss layer is excluded because it is not a control — ui.js
//             marks it aria-hidden, so that is stated rather than inferred from its size.
//   nameless  a control carrying a stable data-k but no accessible name.
//   unfocus   a control that is not in the tab ring: tabIndex < 0, i.e. the R5 disease in a new costume.
export const A11Y_EXPR = [
  "(() => {",
  '  const all = Array.from(document.querySelectorAll("#hud [data-k]"));',
  '  const inTop = (e) => !!(e.closest("#hud .topbar") || e.closest("#hud #coinplate"));',
  '  const cs = (e) => getComputedStyle(e);',
  '  const visible = (e) => e.getClientRects().length > 0 && cs(e).display !== "none"',
  '    && cs(e).visibility !== "hidden" && +cs(e).opacity > 0.05;',
  "  const bare = [];",
  '  for (const e of document.querySelectorAll("#hud div[onclick], #hud span[onclick]")) {',
  "    if (!visible(e)) continue;",
  '    if (e.getAttribute("aria-hidden") === "true") continue;',
  "    const r = e.getBoundingClientRect();",
  "    if (r.width >= innerWidth * 0.9 && r.height >= innerHeight * 0.9) continue;",
  "    if (inTop(e)) continue;",
  '    bare.push({ cls: e.getAttribute("class") || "", w: +r.width.toFixed(0), h: +r.height.toFixed(0) });',
  "  }",
  "  const nameless = [], unfocus = [], controls = [];",
  "  for (const e of all) {",
  '    const name = ((e.getAttribute("aria-label") || e.textContent) || "").trim();',
  '    controls.push({ k: e.dataset.k, tag: e.tagName.toLowerCase(), zone: inTop(e) ? "topbar" : "menu",',
  "      name: name.slice(0, 40), tabIndex: e.tabIndex });",
  "    if (!name) nameless.push(e.dataset.k);",
  "    if (e.tabIndex < 0) unfocus.push({ k: e.dataset.k, tag: e.tagName.toLowerCase() });",
  "  }",
  "  return {",
  "    controls, controlCount: all.length,",
  '    menuControls: controls.filter((c) => c.zone === "menu").length,',
  '    topbarControls: controls.filter((c) => c.zone === "topbar").length,',
  '    realButtons: controls.filter((c) => c.tag === "button").length,',
  "    nameless, unfocus, bare,",
  '    note: "a control is anything carrying a stable data-k; the top bar keeps R5/R6 role=button on a div",',
  "  };",
  '})()',
].join("\n");

export function makeA11yStats(evalJson) {
  return async (sid) => evalJson(sid, A11Y_EXPR).catch((e) => ({ error: String((e && e.message) || e) }));
}
