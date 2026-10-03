#!/usr/bin/env node
// P11-R1 §1 paired A/B for the static-scenery merge. Several agents share this machine (other headless
// Chromes + vite servers running), so two runs minutes apart are NOT comparable — the drift is bigger than
// the effect. This alternates unmerged / merged inside one loop and reports per-pair numbers plus the
// median of each side, so drift cancels.
//
// Usage: node docs/shots/p11-r1/_paired.mjs [--vp phone-portrait] [--cpu 4] [--sec 10] [--reps 3]
import { resolve } from "node:path";
import {
  OUT, URL_, ensureChrome, connect, openGameTab, evalJs, evalJson, waitForExpr, ensureBh,
  freshRun, sleep, statsOf, saveJson, appendJsonl, send, dropStaleTabs,
} from "./_lib.mjs";

const VPS = {
  "phone-portrait": { w: 390, h: 844, dsf: 2, mobile: true },
  "phone-landscape": { w: 844, h: 390, dsf: 2, mobile: true },
  "tablet-portrait": { w: 768, h: 1024, dsf: 2, mobile: true },
  "desktop-ref": { w: 1280, h: 720, dsf: 1, mobile: false },
};
const AUTOPLAY = `
window.__p11auto = { on:false, steps:0, err:null };
window.__p11auto.timer = setInterval(() => {
  const A = window.__p11auto; if (!A.on) return;
  try { __bh.demoStep(); A.steps++; } catch (e) { A.err = String(e && e.message || e); }
}, 60);
window.__p11autoStart = () => { window.__p11auto.on = true; };
window.__p11autoStop = () => { window.__p11auto.on = false; };`;

const median = (a) => { const s = [...a].sort((x, y) => x - y); return s.length ? s[Math.floor(s.length / 2)] : null; };
const mean = (a) => (a.length ? a.reduce((x, y) => x + y, 0) / a.length : null);

async function run(tab, url, vp, cpu, sec) {
  await send("Page.navigate", { url }, tab.sid);
  await waitForExpr(tab.sid, "!!(window.__bh && window.__bh.ready)", 60000).catch(() => ensureBh(tab.sid, 40));
  await send("Emulation.setCPUThrottlingRate", { rate: cpu }, tab.sid);
  await freshRun(tab.sid, 1, 1);
  await evalJs(tab.sid, AUTOPLAY);
  await evalJs(tab.sid, "__p11.arm(); __p11autoStart()");
  await sleep(sec * 1000);
  const frames = await evalJson(tab.sid, "(()=>{__p11autoStop(); __p11.disarm(); return __p11.frames;})()");
  const ph = await evalJson(tab.sid, "(()=>{const p=window.__perf; return p?{...p}:null;})()").catch(() => null);
  const info = await evalJson(tab.sid, "(()=>{const v=__bh.view;return {calls:v.renderer.info.render.calls, tris:v.renderer.info.render.triangles};})()");
  const st = await evalJson(tab.sid, "({round:__bh.state().round, kills:__bh.state().kills, steps:__p11auto.steps, err:__p11auto.err})");
  const f = statsOf(frames || []);
  return { frames: f, viewMs: ph ? +(ph.view / ph.n).toFixed(2) : null, hudMs: ph ? +(ph.hud / ph.n).toFixed(2) : null, info, state: st };
}

async function main() {
  const arg = (n, d) => (process.argv.includes(n) ? process.argv[process.argv.indexOf(n) + 1] : d);
  const vpName = arg("--vp", "phone-portrait"), cpu = Number(arg("--cpu", 4)), sec = Number(arg("--sec", 10)), reps = Number(arg("--reps", 3));
  const vp = VPS[vpName];
  const chrome = await ensureChrome(); await connect(); await dropStaleTabs();
  const tab = await openGameTab(URL_ + "?perf=1", vp);
  const m = { t: new Date().toISOString(), viewport: vpName, size: `${vp.w}x${vp.h}@${vp.dsf}`, cpuThrottle: cpu, sec, reps, pairs: [] };
  console.log(`[paired] browser=${chrome} vp=${vpName} cpu=${cpu}x sec=${sec} reps=${reps}`);
  try {
    await waitForExpr(tab.sid, "!!(window.__bh && window.__bh.ready)", 60000).catch(() => ensureBh(tab.sid, 40));
    for (let r = 1; r <= reps; r++) {
      for (const side of ["unmerged", "merged"]) {
        const url = side === "merged" ? URL_ + "?perf=1" : URL_ + "?perf=1&nomerge=1";
        const res = await run(tab, url, vp, cpu, sec);
        m.pairs.push({ rep: r, side, frames: res.frames, viewMs: res.viewMs, hudMs: res.hudMs, calls: res.info.calls, tris: res.info.tris, state: res.state });
        console.log(`[paired] rep${r} ${side}: n=${res.frames?.n} mean=${res.frames?.meanMs}ms p95=${res.frames?.p95}ms fps=${res.frames?.fpsMean} >50ms=${res.frames?.longOver50Pct}% view=${res.viewMs}ms calls=${res.info.calls} (${JSON.stringify(res.state)})`);
      }
    }
    const sides = {};
    for (const side of ["unmerged", "merged"]) {
      const rows = m.pairs.filter((p) => p.side === side);
      sides[side] = {
        meanMs: rows.map((r) => r.frames.meanMs), medianMeanMs: median(rows.map((r) => r.frames.meanMs)),
        fps: rows.map((r) => r.frames.fpsMean), medianFps: median(rows.map((r) => r.frames.fpsMean)),
        p95: rows.map((r) => r.frames.p95), medianP95: median(rows.map((r) => r.frames.p95)),
        longOver50Pct: rows.map((r) => r.frames.longOver50Pct), medianLongOver50Pct: median(rows.map((r) => r.frames.longOver50Pct)),
        viewMs: rows.map((r) => r.viewMs), medianViewMs: median(rows.map((r) => r.viewMs)),
        calls: rows.map((r) => r.calls),
      };
    }
    m.summary = sides;
    m.verdict = {
      medianFrameTimeGainPct: sides.unmerged.medianMeanMs ? +(100 * (1 - sides.merged.medianMeanMs / sides.unmerged.medianMeanMs)).toFixed(1) : null,
      medianViewMsGainPct: sides.unmerged.medianViewMs ? +(100 * (1 - sides.merged.medianViewMs / sides.unmerged.medianViewMs)).toFixed(1) : null,
      drawCalls: { unmerged: sides.unmerged.calls, merged: sides.merged.calls },
    };
    console.log(`[paired] verdict: ${JSON.stringify(m.verdict)}`);
    m.consoleErrors = await evalJson(tab.sid, "__bh.errors()").catch(() => null);
  } finally {
    const f = saveJson(`paired-${vpName}.json`, m);
    appendJsonl("runs.jsonl", { t: m.t, kind: "paired", vp: vpName });
    await send("Target.closeTarget", { targetId: tab.targetId }).catch(() => {});
    console.log(`[paired] -> ${f}`);
  }
  process.exit(0);
}
main().catch((e) => { console.error("[paired] fatal:", e); process.exit(1); });