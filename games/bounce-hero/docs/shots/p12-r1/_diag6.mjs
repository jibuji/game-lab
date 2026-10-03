#!/usr/bin/env node
// P12-R1: magnified crop of exactly the residual pixels, side by side.
// The differing run is raw readPixels buffer x=178..189, row 188 (row 0 = bottom) on a 585x1266 canvas for a
// 390x844 CSS viewport => CSS x = 178/1.5 = 118.7, CSS y = (1266-1-188)/1.5 = 718.0.
import { ensureChrome, connect, openGameTab, setViewport, evalJson, evalJs, waitForExpr, ensureBh, send, dropStaleTabs, shot } from "./_lib.mjs";
import { resolve } from "node:path";
import { VT, PROBE } from "./_probe-core.mjs";
const VP = { w: 390, h: 844, dsf: 2, mobile: true };
const DT = 1000 / 60, STEP_EVERY = 6, FRAMES = 600, SEED = 0x9E3779B9;
const CLIP = { x: 100, y: 706, width: 48, height: 26, scale: 12 };

async function run(sid, url, tag) {
  await send("Page.navigate", { url }, sid);
  await waitForExpr(sid, "!!(window.__bh && window.__bh.ready)", 60000).catch(() => ensureBh(sid, 40));
  await setViewport(sid, VP);
  await evalJson(sid, "__bh.startLevel(1)");
  await evalJson(sid, "__bh.setSpeed(1)");
  await evalJson(sid, "__bh.forceWave(1)");
  await evalJs(sid, "__p12vt.on()");
  await evalJs(sid, `__bh.ctx.random = __p12vt.mulberry(${SEED});`);
  for (let i = 0; i < FRAMES / STEP_EVERY; i++) {
    await evalJson(sid, `(()=>{ __p12vt.step(${STEP_EVERY}, ${DT}); const t = __bh.target(); if (t) __bh.aimTo({x:t.x, z:t.z}); return 1; })()`);
  }
  await evalJs(sid, "__bh.view.scene.traverse(n => { if (n.material && !Array.isArray(n.material)) n.material.needsUpdate = true; })");
  await evalJs(sid, "__bh.view.renderer.render(__bh.view.scene, __bh.view.camera)");
  return await shot(sid, resolve(process.env.P12_OUT, process.argv[3].replace(/\.png$/, tag + ".png")), 0, 0, CLIP);
}

async function main() {
  const base = process.argv[2] || "http://localhost:5173/";
  await ensureChrome(); await connect(); await dropStaleTabs();
  const tab = await openGameTab(base + "?fxiso=none&novcmerge=1", VP);
  try {
    await send("Page.addScriptToEvaluateOnNewDocument", { source: VT }, tab.sid);
    await send("Page.addScriptToEvaluateOnNewDocument", { source: PROBE }, tab.sid);
    await send("Page.reload", {}, tab.sid);
    await waitForExpr(tab.sid, "!!(window.__bh && window.__bh.ready)", 60000).catch(() => ensureBh(tab.sid, 40));
    console.log("A:", JSON.stringify(await run(tab.sid, base + "?fxiso=none&novcmerge=1", "-A")));
    console.log("B:", JSON.stringify(await run(tab.sid, base + "?fxiso=none", "-B")));
  } finally { await send("Target.closeTarget", { targetId: tab.targetId }).catch(() => {}); }
  process.exit(0);
}
main().catch((e) => { console.error("fatal", e); process.exit(1); });
