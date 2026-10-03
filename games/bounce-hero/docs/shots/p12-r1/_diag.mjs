#!/usr/bin/env node
// P12-R1 quick diagnostic: is the level actually starting, and does the virtual clock pump frames?
import { ensureChrome, connect, openGameTab, setViewport, evalJson, evalJs, waitForExpr, ensureBh, sleep, send, dropStaleTabs } from "./_lib.mjs";
import { VT, PROBE } from "./_probe-core.mjs";

const VPS = { "desktop-ref": { w: 1280, h: 720, dsf: 1, mobile: false } };
async function main() {
  const url = (process.argv[2] || "http://localhost:5173/") + "?perf=1";
  const vp = VPS[process.argv[3] || "desktop-ref"];
  await ensureChrome(); await connect(); await dropStaleTabs();
  const tab = await openGameTab(url, vp);
  try {
    await send("Page.addScriptToEvaluateOnNewDocument", { source: VT }, tab.sid);
    await send("Page.addScriptToEvaluateOnNewDocument", { source: PROBE }, tab.sid);
    await send("Page.reload", {}, tab.sid);
    await waitForExpr(tab.sid, "!!(window.__bh && window.__bh.ready)", 60000).catch(() => ensureBh(tab.sid, 40));
    await sleep(800);
    const j = async (e) => { try { return await evalJson(tab.sid, e); } catch (x) { return "THROW " + x.message; } };
    console.log("inst:", await j("({vt:!!window.__p12vt, p12:!!window.__p12, bh:!!window.__bh})"));
    console.log("pre-startLevel:", await j("({phase:__bh.state().phase, objects:__bh.ctx.objects.size, pending:__p12vt.pending(), perfN: (window.__perf||{}).n})"));
    console.log("startLevel ->", await j("__bh.startLevel(1)"));
    console.log("setSpeed ->", await j("__bh.setSpeed(1)"));
    console.log("forceWave ->", await j("__bh.forceWave(1)"));
    console.log("after-start:", await j("({phase:__bh.state().phase, objects:__bh.ctx.objects.size, views:__bh.view.views.size})"));
    console.log("pump 60:", await j("(()=>{__p12vt.on(); const p=__p12vt.step(60, 1000/60); return {pendingAfter:p, phase:__bh.state().phase, objects:__bh.ctx.objects.size, views:__bh.view.views.size, perfN:(window.__perf||{}).n, perfView:(window.__perf||{}).view};})()"));
    console.log("errors:", await j("__bh.errors()"));
    console.log("demoStep:", await j("(()=>{const r=__bh.demoStep(); return {r, phase:__bh.state().phase};})()"));
    console.log("pump 60 more:", await j("(()=>{__p12vt.step(60, 1000/60); return {phase:__bh.state().phase, objects:__bh.ctx.objects.size, views:__bh.view.views.size, perfN:(window.__perf||{}).n};})()"));
  } finally {
    await send("Target.closeTarget", { targetId: tab.targetId }).catch(() => {});
  }
  process.exit(0);
}
main().catch((e) => { console.error("fatal", e); process.exit(1); });
