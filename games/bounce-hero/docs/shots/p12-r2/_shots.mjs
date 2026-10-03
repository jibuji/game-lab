#!/usr/bin/env node
// P12-R1: the three required viewports, real play (autoplay on the real clock), screenshot + console errors
// + draw calls. Also records whether the bake actually engaged at each size.
import { resolve } from "node:path";
import { ensureChrome, connect, openGameTab, setViewport, evalJs, evalJson, waitForExpr, ensureBh, sleep,
  shot, saveJson, appendJsonl, send, dropStaleTabs, OUT } from "./_lib.mjs";

const VPS = [
  { name: "w2208x968", w: 2208, h: 968, dsf: 1, mobile: false },
  { name: "w2241x1115", w: 2241, h: 1115, dsf: 1, mobile: false },
  { name: "w390x844@2", w: 390, h: 844, dsf: 2, mobile: true },
  // P12-R2 extra: the three required viewports are all autoplay, and autoplay NEVER has the aim guide on
  // screen (measured: aim = 0 draw calls at every autoplay checkpoint). So the batching this round is
  // about would not be visible in any of the three. This fourth row drives the aim guide instead.
  { name: "w390x844@2-aimguide", w: 390, h: 844, dsf: 2, mobile: true, aim: true },
];
const AUTOPLAY = `
  window.__p12auto = { on:false, steps:0, err:null };
  window.__p12auto.timer = setInterval(() => { const A = window.__p12auto; if (!A.on) return;
    try { if (A.aimOnly) { const t = __bh.target(); if (t) __bh.aimTo({x:t.x, z:t.z}); } else __bh.demoStep();
          A.steps++; } catch (e) { A.err = String(e && e.message || e); } }, 60);
  window.__p12autoStart = () => { window.__p12auto.on = true; };
  window.__p12autoStop = () => { window.__p12auto.on = false; };
  // P12-R2: aim-only driver (never fires), so the 44-cell guide + its dark bands stay on screen
  window.__p12aimStart = () => { window.__p12auto.on = true; window.__p12auto.aimOnly = true; };`;
const STATE = "(()=>{__p12autoStop(); const s=__bh.state(); const v=__bh.view; const p=window.__perf; return {"
  + "phase:s.phase, round:s.round, monsters:s.monsterCount, objects:__bh.ctx.objects.size,"
  + "steps:window.__p12auto.steps, autoErr:window.__p12auto.err,"
  + "calls:v.renderer.info.render.calls, tris:v.renderer.info.render.triangles, mergeInfo:v.mergeInfo,"
  + "aimInfo:v.aimInfo||null,"
  + "viewMs: p&&p.n ? +(p.view/p.n).toFixed(2) : null, frames: p?p.n:null,"
  + "cv:[v.renderer.domElement.width, v.renderer.domElement.height], dpr:devicePixelRatio,"
  + "coarse:matchMedia('(pointer: coarse)').matches};})()";

async function main() {
  const arg = (n, d) => (process.argv.includes(n) ? process.argv[process.argv.indexOf(n) + 1] : d);
  const secs = Number(arg("--sec", 6));
  const chrome = await ensureChrome();
  await connect();
  await dropStaleTabs();
  const tab = await openGameTab("http://localhost:5173/?perf=1", VPS[0]);
  const m = { t: new Date().toISOString(), kind: "p12-shots", secs, rows: [] };
  try {
    for (const vp of VPS) {
      await send("Page.navigate", { url: "http://localhost:5173/?perf=1" }, tab.sid);
      await waitForExpr(tab.sid, "!!(window.__bh && window.__bh.ready)", 60000).catch(() => ensureBh(tab.sid, 40));
      await setViewport(tab.sid, { w: vp.w, h: vp.h, dsf: vp.dsf, mobile: vp.mobile });
      await sleep(700);
      await evalJson(tab.sid, "__bh.startLevel(1)");
      await evalJson(tab.sid, "__bh.setSpeed(1)");
      await evalJs(tab.sid, AUTOPLAY);
      await evalJs(tab.sid, vp.aim ? "__p12aimStart()" : "__p12autoStart()");
      await sleep(secs * 1000);
      const st = await evalJson(tab.sid, STATE);
      const errs = await evalJson(tab.sid, "__bh.errors()");
      const shotRes = await shot(tab.sid, resolve(process.env.P12_OUT || OUT, `shot-${vp.name}.png`), vp.w * vp.dsf, vp.h * vp.dsf);
      m.rows.push({ viewport: vp.name, size: `${vp.w}x${vp.h}@${vp.dsf}`, driver: vp.aim ? "aim-only" : "autoplay",
        state: st, consoleErrors: errs, shot: shotRes });
      console.log(`[p12/shot] ${vp.name}: png=${shotRes.pngW}x${shotRes.pngH} match=${shotRes.match} calls=${st.calls} tris=${st.tris} cv=${JSON.stringify(st.cv)} dpr=${st.dpr} coarse=${st.coarse} phase=${st.phase} round=${st.round} monsters=${st.monsters} view=${st.viewMs}ms consoleErrors=${JSON.stringify(errs)}`);
      console.log(`[p12/shot]   mergeInfo=${JSON.stringify(st.mergeInfo)} aimInfo=${JSON.stringify(st.aimInfo)}`);
    }
  } finally {
    const f = saveJson("shots.json", m);
    appendJsonl("runs.jsonl", { t: m.t, kind: "p12-shots" });
    await send("Target.closeTarget", { targetId: tab.targetId }).catch(() => {});
    console.log(`[p12/shot] -> ${f}`);
  }
  process.exit(0);
}
main().catch((e) => { console.error("[p12/shot] fatal:", e); process.exit(1); });
