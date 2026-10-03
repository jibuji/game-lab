// P9-r8 · wire the panel crop + the R8 acceptance block into the capture's main loop and gate.
const fs = require("fs");
const P = "C:/code/projects/empty/game-2/docs/shots/p9-r8/_vp-capture.mjs";
let src = fs.readFileSync(P, "utf8");
const nl = src.includes("\r\n") ? "\r\n" : "\n";
const NX = (s) => s.replace(/\r?\n/g, nl);
function rin(marker, replacement, label) {
  const n = src.split(marker).length - 1;
  if (n !== 1) { console.error(`FAIL ${label}: marker found ${n} times`); process.exit(1); }
  src = src.replace(marker, replacement);
  console.log(`ok   ${label}`);
}

// ---- the a11y probe -----------------------------------------------------------------------------
rin('async function probe(sid) {',
    NX([
      '// P9-r8 · the menu a11y probe. Three questions, all asked of the LIVE DOM rather than of the markup,',
      '// because a grep cannot tell a control that a screen reader can reach from one that is only painted:',
      '//   bare      a div/span with an inline onclick, visible, outside the top bar. The top bar is excluded',
      '//             ON PURPOSE: R5/R6 gave it role=button on a div and that is a preserved win this round',
      '//             does not re-open. A full-bleed dismiss layer is excluded because it is not a control,',
      '//             and ui.js marks it aria-hidden so that is stated rather than inferred from its size.',
      '//   nameless  a [data-k] control with no accessible name.',
      '//   unfocus   a [data-k] control that is not in the tab ring (tabIndex < 0, or a bare div with no',
      '//             tabindex at all — the R5 disease).',
      'const a11yStats = async (sid) => evalJson(sid, `(() => {',
      '  const all = [...document.querySelectorAll("#hud [data-k]")];',
      '  const inTop = (e) => !!(e.closest("#hud .topbar") || e.closest("#hud #coinplate"));',
      '  const visible = (e) => e.getClientRects().length > 0 && getComputedStyle(e).display !== "none"',
      '    && getComputedStyle(e).visibility !== "hidden" && +getComputedStyle(e).opacity > 0.05;',
      '  const bare = [];',
      '  for (const e of document.querySelectorAll("#hud div[onclick], #hud span[onclick]")) {',
      '    if (!visible(e)) continue; if (e.getAttribute("aria-hidden") === "true") continue;',
      '    const r = e.getBoundingClientRect();',
      '    if (r.width >= innerWidth * 0.9 && r.height >= innerHeight * 0.9) continue;   // dismiss scrim',
      '    if (inTop(e)) continue;                                                        // R5/R6, untouched',
      '    bare.push({ cls: e.getAttribute("class") || "", w: +r.width.toFixed(0), h: +r.height.toFixed(0) });',
      '  }',
      '  const nameless = [], unfocus = [], controls = [];',
      '  for (const e of all) {',
      '    const name = (e.getAttribute("aria-label") || e.textContent || "").replace(/\\\\s+/g, " ").trim();',
      '    controls.push({ k: e.dataset.k, tag: e.tagName.toLowerCase(), zone: inTop(e) ? "topbar" : "menu", name: name.slice(0, 40), tabIndex: e.tabIndex });',
      '    if (!name) nameless.push(e.dataset.k);',
      '    if (e.tabIndex < 0) unfocus.push({ k: e.dataset.k, tag: e.tagName.toLowerCase() });',
      '  }',
      '  return { controls, controlCount: all.length, menuControls: controls.filter((c) => c.zone === "menu").length,',
      '           topbarControls: controls.filter((c) => c.zone === "topbar").length,',
      '           realButtons: controls.filter((c) => c.tag === "button").length,',
      '           nameless, unfocus, bare,',
      '           note: "a control is anything carrying a stable data-k; the top bar keeps R5/R6 role=button on a div";',
      '})()`).catch((e) => ({ error: String(e && e.message || e) }));',
      '',
      'async function probe(sid) {',
    ].join("\n")),
    "4 a11yStats");

// ---- call it, and take the panel crop -----------------------------------------------------------
rin('          p.r7.center = await centerStats(tab.sid);',
    NX([
      '          p.r7.center = await centerStats(tab.sid);',
      '          p.r8 = { a11y: await a11yStats(tab.sid) };',
    ].join("\n")),
    "5 call a11yStats");
rin('          if (opt.detail) manifest.shots.push(...(await detailCrops(tab.sid, `${opt.tag}_${scene}`)).map((d) => ({ scene, detail: true, ...d })));',
    NX([
      '          if (opt.detail) manifest.shots.push(...(await detailCrops(tab.sid, `${opt.tag}_${scene}`)).map((d) => ({ scene, detail: true, ...d })));',
      '          if (PANEL_SCENES.has(scene)) {',
      '            const ps = await panelShot(tab.sid, `${opt.tag}_${scene}`);',
      '            if (ps && !ps.skipped) manifest.shots.push({ scene, panel: true, ...ps });',
      '          }',
    ].join("\n")),
    "6 panel crop in main");
rin('    const scenes = opt.scenes.length ? opt.scenes : ["start", "aim"];',
    '    const scenes = opt.scenes.length ? opt.scenes : ["start", "aim"];',
    "7 anchor for PANEL_SCENES");
rin('async function main() {',
    NX([
      '// the scenes whose subject is a panel rather than the battlefield; only these get the 2x panel crop',
      'const PANEL_SCENES = new Set(["levels", "board", "card", "cards", "over", "paused", "help", "start", "aim", "boss"]);',
      '',
      'async function main() {',
    ].join("\n")),
    "7b PANEL_SCENES");

// ---- the R8 acceptance block ---------------------------------------------------------------------
rin('    // 3 · the trophy against the "?". The brief asks for the same visual WEIGHT in size and brightness,',
    NX([
      '    // ================= P9-r8 acceptance =================',
      '    // The bottom-chip line above is the one that was failing: it is written as dE >= 18 per chip per',
      '    // scene, and R8\'s third ring tier is what makes the boss frame clear it. Nothing about that line',
      '    // was relaxed to get here — if the tier had not worked it would still be failing.',
      '    //',
      '    // 6 · the menu is reachable by keyboard and stays reachable across a HUD rebuild (items 2 and 3).',
      '    //     The DEPTH of item 3 — that focus survives an innerHTML rewrite — is measured with real key',
      '    //     events in docs/shots/p9-r8/_kb.mjs, because it needs a Tab between two state changes and a',
      '    //     single-frame probe cannot press a key. What is checked here is the static half: every control',
      '    //     the menu owns is focusable and named, and nothing in it is still a bare <div onclick>.',
      '    const a11 = p.r8?.a11y;',
      '    if (!a11 || a11.error) f.push("R8: the a11y probe did not run: " + (a11?.error ?? "missing"));',
      '    else {',
      '      if (a11.bare.length) f.push(`R8: ${a11.bare.length} bare <div/span onclick> control(s) left in the menu: ${a11.bare.map((b) => b.cls).join(", ")}`);',
      '      if (a11.nameless.length) f.push(`R8: ${a11.nameless.length} control(s) with no accessible name: ${a11.nameless.join(", ")}`);',
      '      if (a11.unfocus.length) f.push(`R8: ${a11.unfocus.length} control(s) not in the tab ring: ${a11.unfocus.map((u) => u.k).join(", ")}`);',
      '    }',
      '',
      '    // 3 · the trophy against the "?". The brief asks for the same visual WEIGHT in size and brightness,',
    ].join("\n")),
    "8 R8 gate block");

// ---- summarise: show the ring decision and the a11y counts ---------------------------------------
rin('    ` waveRatio=${p.verdict.waveSizeRatio} inkRatio=${p.r7?.waveGlyph?.inkHeightRatio ?? "?"}]`;',
    '    ` waveRatio=${p.verdict.waveSizeRatio} inkRatio=${p.r7?.waveGlyph?.inkHeightRatio ?? "?"}` +\n'
    + '    ` R8[ring=${(p.r7?.ring?.live?.footer ?? []).map((x) => x.border).join("+")} a11y={ctl:${p.r8?.a11y?.controlCount ?? "?"} btn:${p.r8?.a11y?.realButtons ?? "?"} bare:${p.r8?.a11y?.bare?.length ?? "?"}}]`;',
    "9 summarise");

fs.writeFileSync(P, src);
console.log("capture patched");
