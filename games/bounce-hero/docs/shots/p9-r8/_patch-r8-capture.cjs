// P9-r8 · the capture tool: R7's, plus the third ring candidate, the menu scenes, and a panel crop.
const { rep, repIn, x, done } = require("./_patchlib.cjs");
const P = "C:/code/projects/empty/game-2/docs/shots/p9-r8/_vp-capture.mjs";
const fs = require("fs");
let src = fs.readFileSync(P, "utf8");
const nl = src.includes("\r\n") ? "\r\n" : "\n";
const done2 = () => fs.writeFileSync(P, src);
const NX = (s) => s.replace(/\r?\n/g, nl);
function rin(marker, replacement, label) {
  const n = src.split(marker).length - 1;
  if (n !== 1) { console.error(`FAIL ${label}: marker found ${n} times`); process.exit(1); }
  src = src.replace(marker, replacement);
  console.log(`ok   ${label}`);
}

// ---- 1 · the third candidate joins the probe's own copy of the rule's constants ----------------
rin('const RING_CANDS = [{ name: "light", rgb: [215, 216, 221] }, { name: "dark", rgb: [46, 51, 112] }];',
    'const RING_CANDS = [{ name: "light", rgb: [215, 216, 221] }, { name: "dark", rgb: [46, 51, 112] },\n'
    + '                  { name: "gold", rgb: [192, 138, 46] }];',
    "1 RING_CANDS += gold");

// ---- 2 · new scenes: the menus item 2 is about ----------------------------------------------
rin('    case "paused": await freshRun(sid, opt.level, 1); await evalJs(sid, "sendAction(\'pause\')"); await sleep(400); break;',
    NX([
      '    case "paused": await freshRun(sid, opt.level, 1); await evalJs(sid, "sendAction(\'pause\')"); await sleep(500); break;',
      '    // P9-r8 · the menus. Item 2 turned their controls into real <button>s, and a menu is the only place',
      '    // that can be photographed — the ring and the wave readout are both measured in the battle HUD.',
      '    // devOpen is the local build\'s 0 key (local/src/hud.js), pressed through the real key path so all 20',
      '    // tiles are open rather than one, which is the long tab-order tail item 3 has to survive.',
      '    case "levels": {',
      '      await freshRun(sid, opt.level, 1);',
      '      await send("Input.dispatchKeyEvent", { type: "keyDown", windowsVirtualKeyCode: 48, code: "Digit0", key: "0", text: "0" }, sid);',
      '      await send("Input.dispatchKeyEvent", { type: "keyUp", windowsVirtualKeyCode: 48, code: "Digit0", key: "0" }, sid);',
      '      await sleep(300);',
      '      await evalJs(sid, "sendAction(\'menu\',{m:\'levels\'})"); await sleep(700);',
      '      break;',
      '    }',
      '    case "board": {',
      '      await freshRun(sid, opt.level, 1);',
      '      await evalJson(sid, "sendAction(\'menu\',{m:\'board\',tab:\'level\'})"); await sleep(1400);',
      '      break;',
      '    }',
      '    case "over": {',
      '      await freshRun(sid, opt.level, 1);',
      '      const t = await evalJson(sid, "__bh.target()");',
      '      await evalJson(sid, `__bh.aimTo({x:${t.x},z:${t.z}})`).catch(() => {});',
      '      await evalJson(sid, "__bh.setHp(1)").catch(() => {});',
      '      await evalJson(sid, "__bh.fire()").catch(() => {});',
      '      await sleep(400);',
      '      await evalJson(sid, "__bh.setHp(0)").catch(() => {});',
      '      await pollJson(sid, "__bh.state().phase", (v) => v === "over", { timeoutMs: 25000, what: "phase over" });',
      '      await sleep(700);',
      '      break;',
      '    }',
    ].join("\n")),
    "2 menu scenes");

// ---- 3 · the panel crop: the menus have to be SEEN, not just measured ------------------------
rin('async function probe(sid) {',
    NX([
      '// P9-r8 · a 2x crop of the open panel. A menu is a layout as much as it is a control set, and two of',
      '// this round\'s edits (the <button> reset and the card row) can only be judged by eye.',
      'async function panelShot(sid, tag) {',
      '  const before = await evalJson(sid, "({w:innerWidth,h:innerHeight})");',
      '  const r = await evalJson(sid, `(() => { const e = document.querySelector("#hud [data-modal]") || document.querySelector("#hud .phead");',
      '    if (!e) return null; const b = e.getBoundingClientRect();',
      '    return {x:Math.max(0,b.x-16),y:Math.max(0,b.y-16),w:Math.min(innerWidth-Math.max(0,b.x-16), b.width+32),h:Math.min(innerHeight-Math.max(0,b.y-16), b.height+32)}; })()`);',
      '  if (!r || r.w < 8 || r.h < 8) return { skipped: "no panel in the DOM" };',
      '  await send("Emulation.setDeviceMetricsOverride", { width: before.w, height: before.h, deviceScaleFactor: 2, mobile: before.w < 700 }, sid);',
      '  await sleep(350);',
      '  const out = await shotOwn(sid, resolve(OUT, `${tag}_panel.png`), 0, 0, { ...r, scale: 1 });',
      '  await send("Emulation.setDeviceMetricsOverride", { width: before.w, height: before.h, deviceScaleFactor: 1, mobile: before.w < 700 }, sid);',
      '  await sleep(300);',
      '  return out;',
      '}',
      '',
      'async function probe(sid) {',
    ].join("\n")),
    "3 panelShot");

done2();
console.log("capture patched");
