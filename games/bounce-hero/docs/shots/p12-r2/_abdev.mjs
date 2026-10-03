#!/usr/bin/env node
// Mobile-perf baseline: paired A/B between the vite DEV server and the built dist bundle.
//
// WHY A CUSTOM RUNNER: docs/shots/p11-r1/_paired.mjs pairs "unmerged" vs "merged" scenery on ONE url.
// This task pairs two different servers, so the same discipline (alternate inside one loop so machine
// drift cancels, then report per-pair + median + worst) is re-implemented here. Nothing in p11-r1 is
// modified; this file only imports the harness copy sitting next to it.
//
// Discipline this runner enforces and records:
//   * one browser, one tab, one viewport per case; A and B differ ONLY in the URL
//   * the direction of the pair alternates per rep (A,B / B,A / A,B / B,A) so ordering bias cancels too
//   * every side reports its own whole-machine CPU busy % over its own sample window, so a contaminated
//     side can be identified after the fact instead of being silently dropped
//   * a vite HMR full-reload during a dev sample is DETECTED (performance.timeOrigin changes / n collapses)
//     and flagged, because this repo is edited by other agents in parallel
//
// Usage:
//   P11_CDP_PORT=9477 node _abdev.mjs --vp phone-portrait --sec 12 --reps 4 [--warmup 1] [--no-shot]
import { resolve } from "node:path";
import os from "node:os";
import {
  OUT, ensureChrome, connect, openGameTab, setViewport, evalJs, evalJson, waitForExpr,
  ensureBh, freshRun, sleep, shot, heapUsage, collectGarbage, statsOf, saveJson, appendJsonl,
  send, dropStaleTabs,
} from "./_lib.mjs";

const URL_A = process.env.P11_URL_A || "http://localhost:5173/";   // vite dev
const URL_B = process.env.P11_URL_B || "http://127.0.0.1:5187/";   // built dist (own static server)
const LABEL_A = process.env.P11_LABEL_A || "dev";
const LABEL_B = process.env.P11_LABEL_B || "dist";

const VPS = {
  "phone-portrait": { w: 390, h: 844, dsf: 2, mobile: true, cpu: 4 },
  "phone-landscape": { w: 844, h: 390, dsf: 2, mobile: true, cpu: 4 },
  "tablet-portrait": { w: 768, h: 1024, dsf: 2, mobile: true, cpu: 4 },
  "desktop-ref": { w: 1280, h: 720, dsf: 1, mobile: false, cpu: 1 },
};
const URLS = { [LABEL_A]: URL_A, [LABEL_B]: URL_B };

// P12-R2: --aim swaps the driver for aim-only (never fires). The change under test only affects the
// AIM phase, and the default autoplay driver blows through it in a couple of frames per round — so on
// autoplay the expected effect is far below the noise floor and a null result there says nothing about
// the change. The aim driver keeps the 44-cell guide on screen for the whole sample, which is the frame
// a human player actually sits in while dragging.
const AUTOPLAY = `
window.__p11auto = { on:false, steps:0, err:null, aimOnly: ${process.argv.includes("--aim") ? "true" : "false"} };
window.__p11auto.timer = setInterval(() => {
  const A = window.__p11auto; if (!A.on) return;
  try {
    if (A.aimOnly) { const t = __bh.target(); if (t) __bh.aimTo({x:t.x, z:t.z}); } else { __bh.demoStep(); }
    A.steps++;
  } catch (e) { A.err = String(e && e.message || e); }
}, 60);
window.__p11autoStart = () => { window.__p11auto.on = true; };
window.__p11autoStop = () => { window.__p11auto.on = false; };`;

const median = (a) => { const s = a.filter((x) => x != null).sort((x, y) => x - y); return s.length ? (s.length % 2 ? s[(s.length - 1) / 2] : (s[s.length / 2 - 1] + s[s.length / 2]) / 2) : null; };
const worst = (a) => { const s = a.filter((x) => x != null); return s.length ? Math.max(...s) : null; };
const best = (a) => { const s = a.filter((x) => x != null); return s.length ? Math.min(...s) : null; };
const rnd = (x, d = 2) => (x == null ? null : +x.toFixed(d));

// whole-machine CPU busy %, sampled in-process (no extra child process, no external load)
function cpuMark() {
  const s = os.cpus().reduce((a, c) => a + c.times.user + c.times.nice + c.times.sys + c.times.irq, 0);
  return { busy: s, at: Date.now() };
}
// node reports os.cpus()[].times in MILLISECONDS on win32 and seconds elsewhere
const TICK_S = process.platform === "win32" ? 1 / 1000 : 1;
function cpuBusyPct(m0) {
  const m1 = cpuMark();
  const dt = (m1.at - m0.at) / 1000;
  if (dt <= 0) return null;
  return rnd(((m1.busy - m0.busy) * TICK_S / (dt * os.cpus().length)) * 100, 1);
}

async function runSide(tab, label, vp, sec, opt) {
  const url = URLS[label] + (URLS[label].includes("?") ? "&" : "?") + "perf=1";
  const navT0 = Date.now();
  await send("Page.navigate", { url }, tab.sid);
  await waitForExpr(tab.sid, "!!(window.__bh && window.__bh.ready)", 60000).catch(() => ensureBh(tab.sid, 40));
  const loadMs = Date.now() - navT0;
  await setViewport(tab.sid, { w: vp.w, h: vp.h, dsf: vp.dsf, mobile: vp.mobile });
  await send("Emulation.setCPUThrottlingRate", { rate: vp.cpu }, tab.sid);
  await freshRun(tab.sid, 1, 1);
  await evalJs(tab.sid, AUTOPLAY);

  const origin0 = await evalJson(tab.sid, "performance.timeOrigin");
  const heap0 = await heapUsage(tab.sid);
  const cpu0 = cpuMark();
  await evalJs(tab.sid, "__p11.arm(); __p11autoStart()");
  const t0 = Date.now();
  while (Date.now() - t0 < sec * 1000) await sleep(200);
  const sysBusyPct = cpuBusyPct(cpu0);
  const heap1 = await heapUsage(tab.sid);
  const frames = await evalJson(tab.sid, "(()=>{__p11autoStop(); __p11.disarm(); return __p11.frames;})()").catch(() => null);
  const origin1 = await evalJson(tab.sid, "performance.timeOrigin").catch(() => null);
  const reloaded = origin1 != null && origin0 != null && Math.abs(origin1 - origin0) > 1;

  const ph = await evalJson(tab.sid, "(()=>{const p=window.__perf; return p?{n:p.n,update:p.update,tick:p.tick,hud:p.hud,view:p.view,worst:p.worst,worstPhase:p.worstPhase}:null;})()").catch(() => null);
  const info = await evalJson(tab.sid, "(()=>{const v=__bh.view;return {calls:v.renderer.info.render.calls, tris:v.renderer.info.render.triangles};})()").catch(() => null);
  const st = await evalJson(tab.sid, "({phase:__bh.state().phase,round:__bh.state().round,kills:__bh.state().kills,steps:window.__p11auto?__p11auto.steps:null,err:window.__p11auto?__p11auto.err:null,objects:__bh.ctx.objects.size,coarse:matchMedia('(pointer: coarse)').matches,dpr:devicePixelRatio,cv:[document.querySelector('#app canvas').width,document.querySelector('#app canvas').height]})")
    .catch(() => ({ failed: true }));
  const errs = await evalJson(tab.sid, "__bh.errors()").catch(() => null);

  // Code fingerprint: prove WHICH fx.js / world.js this side actually loaded. Several agents edit
  // local/src in parallel, so a source change between the dist build and a dev sample would silently
  // turn the A/B into "old bundle vs new source". dev serves the files directly; dist has them bundled,
  // so there the script filename (content-hashed by vite) is the fingerprint.
  const codeFp = await evalJson(tab.sid, `(async()=>{
    const sum=(t)=>{let h=0;for(let i=0;i<t.length;i++){h=(h*31+t.charCodeAt(i))|0;}return h;};
    const grab=async(u)=>{try{const r=await fetch(u,{cache:'no-store'});const t=await r.text();
      return {ok:r.ok,len:t.length,sum:sum(t),head:t.slice(0,24).replace(/\\s+/g,' ')};}catch(e){return {err:String(e && e.message || e)}}};
    const scripts=[...document.querySelectorAll('script[src]')].map(s=>s.getAttribute('src'));
    return {scripts, fx: await grab('/src/fx.js'), world: await grab('/src/world.js')};
  })()`).catch(() => null);

  const f = statsOf(frames || []);
  return {
    side: label, url, loadMs, cpuThrottle: vp.cpu,
    frames: f,
    phaseMs: ph && ph.n ? {
      frames: ph.n, update: rnd(ph.update / ph.n), tick: rnd(ph.tick / ph.n),
      hud: rnd(ph.hud / ph.n), view: rnd(ph.view / ph.n),
      worstMs: rnd(ph.worst), worstPhase: ph.worstPhase,
    } : null,
    drawCalls: info?.calls ?? null, tris: info?.tris ?? null,
    heapMB: { start: rnd(heap0.usedSize / 1048576), end: rnd(heap1.usedSize / 1048576) },
    env: { sysCpuBusyPctOverSample: sysBusyPct, freeMemGB: rnd(os.freemem() / 1073741824, 2) },
    reloaded, state: st, consoleErrors: errs, codeFingerprint: codeFp,
  };
}

async function main() {
  const arg = (n, d) => (process.argv.includes(n) ? process.argv[process.argv.indexOf(n) + 1] : d);
  const flag = (n) => process.argv.includes(n);
  const reps = Number(arg("--reps", 4)), sec = Number(arg("--sec", 12)), warmup = Number(arg("--warmup", 1));
  const vpNames = (arg("--vp", "phone-portrait,phone-landscape,tablet-portrait,desktop-ref")).split(",").map((s) => s.trim());
  const wantShot = !flag("--no-shot");

  const chrome = await ensureChrome();
  await connect();
  const dropped = await dropStaleTabs();
  const tab = await openGameTab(URL_A, VPS[vpNames[0]]);
  const m = {
    t: new Date().toISOString(), kind: "perf-baseline-ab", cdpPort: process.env.P11_CDP_PORT || "default",
    sides: { [LABEL_A]: URL_A, [LABEL_B]: URL_B },
    sec, reps, warmup, node: process.version,
    cases: [],
  };
  console.log(`[ab] browser=${chrome} droppedTabs=${dropped} A=${LABEL_A}(${URL_A}) B=${LABEL_B}(${URL_B}) sec=${sec} reps=${reps} warmup=${warmup} vps=${vpNames}`);

  try {
    for (const vpName of vpNames) {
      const vp = VPS[vpName];
      await setViewport(tab.sid, { w: vp.w, h: vp.h, dsf: vp.dsf, mobile: vp.mobile });
      const c = { viewport: vpName, size: `${vp.w}x${vp.h}@${vp.dsf}`, cpuThrottle: vp.cpu, warmup: [], pairs: [] };
      m.cases.push(c);
      console.log(`[ab] === ${vpName} ${c.size} cpu${vp.cpu}x ===`);

      for (let w = 0; w < warmup; w++) {
        for (const s of [LABEL_A, LABEL_B]) {
          const r = await runSide(tab, s, vp, Math.min(sec, 8), { shot: false }).catch((e) => ({ side: s, error: e.message }));
          c.warmup.push({ side: s, meanMs: r.frames?.meanMs ?? null, fps: r.frames?.fpsMean ?? null, error: r.error ?? null });
          console.log(`[ab]   warmup${w + 1} ${s}: mean=${r.frames?.meanMs}ms fps=${r.frames?.fpsMean} n=${r.frames?.n} sysCpu=${r.env?.sysCpuBusyPctOverSample}%${r.error ? " ERR=" + r.error : ""}`);
        }
      }

      for (let rep = 1; rep <= reps; rep++) {
        const order = rep % 2 === 1 ? [LABEL_A, LABEL_B] : [LABEL_B, LABEL_A];
        const pair = { rep, order, sides: {} };
        for (const s of order) {
          const r = await runSide(tab, s, vp, sec, { shot: false }).catch((e) => ({ side: s, error: e.message }));
          pair.sides[s] = r;
          console.log(`[ab] rep${rep} ${s}: n=${r.frames?.n} mean=${r.frames?.meanMs}ms fps=${r.frames?.fpsMean} p95=${r.frames?.p95} p99=${r.frames?.p99} max=${r.frames?.max} >33ms=${r.frames?.longOver33Pct}% >50ms=${r.frames?.longOver50Pct}% sysCpu=${r.env?.sysCpuBusyPctOverSample}% load=${r.loadMs}ms view=${r.phaseMs?.view}ms calls=${r.drawCalls} reloaded=${r.reloaded}${r.error ? " ERR=" + r.error : ""}`);
        }
        c.pairs.push(pair);
        const f = (k) => pair.sides[k].frames?.meanMs;
        if (f(LABEL_A) && f(LABEL_B)) console.log(`[ab] rep${rep} delta(dev/dist)=${(f(LABEL_A) / f(LABEL_B)).toFixed(3)}x`);
      }

      if (wantShot) {
        for (const s of [LABEL_A, LABEL_B]) {
          const f = resolve(OUT, `shot-${vpName}-${s}.png`);
          const r = await shot(tab.sid, f, vp.w * vp.dsf, vp.h * vp.dsf);
          console.log(`[ab] shot ${f} ${r.pngW}x${r.pngH} match=${r.match}`);
          (c.shots ??= []).push({ side: s, file: f, pngW: r.pngW, pngH: r.pngH, expect: `${vp.w * vp.dsf}x${vp.h * vp.dsf}`, match: r.match });
        }
      }
      await collectGarbage(tab.sid);
      await send("Emulation.setCPUThrottlingRate", { rate: 1 }, tab.sid);
    }
    for (const c of m.cases) {
      for (const s of [LABEL_A, LABEL_B]) {
        const rows = c.pairs.map((p) => p.sides[s]).filter((r) => r && r.frames);
        const agg = (pick) => rows.map(pick).filter((x) => x != null);
        const medMean = median(agg((r) => r.frames.meanMs)), medFps = median(agg((r) => r.frames.fpsMean));
        const medP95 = median(agg((r) => r.frames.p95)), medP99 = median(agg((r) => r.frames.p99));
        const medOver33 = median(agg((r) => r.frames.longOver33Pct)), medOver50 = median(agg((r) => r.frames.longOver50Pct));
        const medView = median(agg((r) => r.phaseMs?.view)), medLoad = median(agg((r) => r.loadMs));
        const medSys = median(agg((r) => r.env.sysCpuBusyPctOverSample));
        (c.summary ??= {})[s] = {
          n: rows.length,
          meanMs: agg((r) => r.frames.meanMs), medianMeanMs: rnd(medMean), worstMeanMs: rnd(worst(agg((r) => r.frames.meanMs))), bestMeanMs: rnd(best(agg((r) => r.frames.meanMs))),
          fps: agg((r) => r.frames.fpsMean), medianFps: rnd(medFps, 1), worstFps: rnd(best(agg((r) => r.frames.fpsMean)), 1),
          p95: agg((r) => r.frames.p95), medianP95: rnd(medP95), worstP95: rnd(worst(agg((r) => r.frames.p95))),
          p99: agg((r) => r.frames.p99), medianP99: rnd(medP99), worstP99: rnd(worst(agg((r) => r.frames.p99))),
          frameMax: agg((r) => r.frames.max), worstFrameMax: rnd(worst(agg((r) => r.frames.max))),
          over33: agg((r) => r.frames.longOver33Pct), medianOver33Pct: rnd(medOver33), worstOver33Pct: rnd(worst(agg((r) => r.frames.longOver33Pct))),
          over50: agg((r) => r.frames.longOver50Pct), medianOver50Pct: rnd(medOver50), worstOver50Pct: rnd(worst(agg((r) => r.frames.longOver50Pct))),
          viewMs: agg((r) => r.phaseMs?.view), medianViewMs: rnd(medView),
          loadMs: agg((r) => r.loadMs), medianLoadMs: rnd(medLoad, 0),
          sysCpuBusyPct: agg((r) => r.env.sysCpuBusyPctOverSample), medianSysCpuBusyPct: medSys,
          framesN: agg((r) => r.frames.n),
          spreadPct: (() => { const a = agg((r) => r.frames.meanMs); return a.length > 1 ? rnd(100 * (Math.max(...a) - Math.min(...a)) / Math.min(...a), 1) : null; })(),
          reloaded: rows.filter((r) => r.reloaded).length,
          errors: rows.filter((r) => r.consoleErrors && r.consoleErrors.length).length,
        };
        const a = c.summary[s];
        console.log(`[ab] SUMMARY ${c.viewport} ${s}: medianMean=${a.medianMeanMs}ms worstMean=${a.worstMeanMs}ms medianFps=${a.medianFps} medianP95=${a.medianP95} median>33=${a.medianOver33Pct}% median>50=${a.medianOver50Pct}% spread=${a.spreadPct}% sysCpu~${a.medianSysCpuBusyPct}%`);
      }
      const A = c.summary[LABEL_A], B = c.summary[LABEL_B];
      c.verdict = {
        medianFrameTimeRatioDevOverDist: B.medianMeanMs ? rnd(A.medianMeanMs / B.medianMeanMs, 3) : null,
        worstFrameTimeRatioDevOverDist: B.worstMeanMs ? rnd(A.worstMeanMs / B.worstMeanMs, 3) : null,
        medianFpsRatioDistOverDev: A.medianFps ? rnd(B.medianFps / A.medianFps, 3) : null,
        medianP95RatioDevOverDist: B.medianP95 ? rnd(A.medianP95 / B.medianP95, 3) : null,
      };
      console.log(`[ab] VERDICT ${c.viewport}: ${JSON.stringify(c.verdict)}`);
    }
  } finally {
    const f = saveJson("ab-all.json", m);
    appendJsonl("runs.jsonl", { t: m.t, kind: "perf-baseline-ab", sec, reps, vps: vpNames });
    await send("Target.closeTarget", { targetId: tab.targetId }, undefined).catch(() => {});
    console.log(`[ab] -> ${f}`);
  }
  process.exit(0);
}
main().catch((e) => { console.error("[ab] fatal:", e); process.exit(1); });
