#!/usr/bin/env node
// P11-R1 §1 frame rate + §5 heat/power: measure frame times while a real input run plays.
//
// HOW IT IS MEASURED (the numbers in docs/logs/P11-r1.md all come from here):
//   viewport   Emulation.setDeviceMetricsOverride (390x844@2 / 844x390@2 / 768x1024@2 / 1280x720@1)
//   cpu        Emulation.setCPUThrottlingRate (4x = a mid/low phone; 1x = desktop reference)
//   frames     an in-page rAF loop records raw performance.now() timestamps; frame time = delta between
//              consecutive timestamps. p50/p95/p99/max, and the share of frames over 33.4ms / 50ms.
//   input      window.__bh.demoStep() on a 60ms in-page timer: aim -> fire -> pick card, i.e. the real
//              pushInput path (no state poking), so the numbers include a real player's load.
//   memory     Runtime.getHeapUsage at t0 and every 5s, plus a post-GC reading after each round
//              (HeapProfiler.collectGarbage) so "used size" is live objects, not uncollected garbage.
//
// Usage:
//   node docs/shots/p11-r1/_perf.mjs --tag base
//   node docs/shots/p11-r1/_perf.mjs --tag boss --boss
//   node docs/shots/p11-r1/_perf.mjs --tag leak --cycles 3 --sec 20
import { resolve } from "node:path";
import {
  OUT, URL_, ensureChrome, connect, openGameTab, setViewport, evalJs, evalJson, waitForExpr,
  ensureBh, freshRun, sleep, shot, heapUsage, collectGarbage, perfMetrics, statsOf,
  saveJson, appendJsonl, CDP_PORT, INSTRUMENT, send, dropStaleTabs,
} from "./_lib.mjs";

function parseArgs(argv) {
  const o = { tag: "base", sec: 20, boss: false, cycles: 1, level: 1, speed: 1, shot: true, vps: null };
  for (let i = 2; i < argv.length; i++) {
    const a = argv[i], next = () => argv[++i];
    if (a === "--tag") o.tag = next();
    else if (a === "--sec") o.sec = +next();
    else if (a === "--cycles") o.cycles = +next();
    else if (a === "--level") o.level = +next();
    else if (a === "--speed") o.speed = +next();
    else if (a === "--vps") o.vps = next().split(",").map((x) => x.trim());
    else if (a === "--boss") o.boss = true;
    else if (a === "--noshot") o.shot = false;
    else throw new Error("unknown arg " + a);
  }
  return o;
}

// the three phone/tablet viewports P11 must cover + a desktop reference
const VIEWPORTS = [
  { name: "phone-portrait", w: 390, h: 844, dsf: 2, mobile: true, cpu: 4 },
  { name: "phone-landscape", w: 844, h: 390, dsf: 2, mobile: true, cpu: 4 },
  { name: "tablet-portrait", w: 768, h: 1024, dsf: 2, mobile: true, cpu: 4 },
  { name: "desktop-ref", w: 1280, h: 720, dsf: 1, mobile: false, cpu: 1 },
];

// the in-page autoplayer: real input path only
const AUTOPLAY = `
window.__p11auto = { on:false, steps:0, last:null, err:null };
window.__p11auto.timer = setInterval(() => {
  const A = window.__p11auto; if (!A.on) return;
  try { const r = __bh.demoStep(); A.steps++; A.last = r && r.action; }
  catch (e) { A.err = String(e && e.message || e); }
}, 60);
window.__p11autoStart = () => { const A = window.__p11auto; A.on = true; A.steps = 0; A.err = null; };
window.__p11autoStop = () => { window.__p11auto.on = false; };`;

async function runOne(sid, vp, opt, round) {
  await setViewport(sid, { w: vp.w, h: vp.h, dsf: vp.dsf, mobile: vp.mobile });
  await send("Emulation.setCPUThrottlingRate", { rate: vp.cpu }, sid);
  await sleep(400);
  await freshRun(sid, opt.level, opt.speed);
  await evalJs(sid, AUTOPLAY);
  if (opt.boss) {
    await evalJs(sid, "__bh.forceWave(9)");
    // one volley to clear the current wave so wave 10 (boss) actually spawns
    await aimFire(sid);
    const t0 = Date.now();
    while (Date.now() - t0 < 25000) {
      const ph = await evalJson(sid, "__bh.state().phase").catch(() => null);
      if (ph === "aim" && (await evalJson(sid, "__bh.state().round")) >= 10) break;
      if (ph === "cards") await evalJson(sid, "__bh.pickCard(0)");
      if (ph === "aim") await aimFire(sid);
      await sleep(400);
    }
  }

  const t0 = Date.now();
  const heap = [{ t: 0, ...(await heapUsage(sid)) }];
  const perf0 = await perfMetrics(sid);
  const ph0 = await evalJson(sid, "(() => { const p = window.__perf; return p ? { ...p } : null; })()").catch(() => null);
  await evalJs(sid, "__p11.arm(); __p11autoStart()");
  for (let s = 5; s <= opt.sec; s += 5) {
    while (Date.now() - t0 < s * 1000) await sleep(200);
    heap.push({ t: s, ...(await heapUsage(sid)) });
  }
  // another agent editing a watched file can reload the page mid-window; keep whatever frames the instrument
// already collected instead of throwing the whole round away
  const frames = await evalJson(sid, "(()=>{try{__p11autoStop();}catch(e){} __p11.disarm(); return __p11.frames;})()").catch(() => null);
  const perf1 = await perfMetrics(sid);
  const ph1 = await evalJson(sid, "(() => { const p = window.__perf; return p ? { ...p } : null; })()").catch(() => null);
  const state = await evalJson(sid, "({phase:__bh.state().phase, round:__bh.state().round, hp:__bh.state().hp, kills:__bh.state().kills, combo:__bh.state().bestCombo, coins:__bh.state().coins, monsters:__bh.state().monsterCount, objects:__bh.ctx.objects.size, tweens:__bh.ctx._tweens.length, steps:window.__p11auto ? __p11auto.steps : null, autoErr:window.__p11auto ? __p11auto.err : null, coarse:matchMedia('(pointer: coarse)').matches, dpr:devicePixelRatio, cv:[document.querySelector('#app canvas').width, document.querySelector('#app canvas').height], camAsp:__bh.ctx.world.camera.aspect})")
    .catch(() => ({ reloaded: true }));

  // per-5s buckets: does the frame time get worse as the run heats up?
  const buckets = [];
  if (frames?.length > 2) {
    const span = frames[frames.length - 1] - frames[0];
    const stepMs = span / Math.max(1, Math.ceil(opt.sec / 5));
    for (let b = 0; b * stepMs < span; b++) {
      const seg = frames.filter((t) => t >= frames[0] + b * stepMs && t < frames[0] + (b + 1) * stepMs);
      const s2 = statsOf(seg);
      if (s2 && s2.n > 5) buckets.push({ bucket: b + 1, fromS: +(b * stepMs / 1000).toFixed(1), ...s2 });
    }
  }

  const shots = [];
  if (opt.shot) {
    const f = resolve(OUT, `perf-${opt.tag}-${vp.name}.png`);
    shots.push({ scene: "play", viewport: vp.name, ...(await shot(sid, f, vp.w * vp.dsf, vp.h * vp.dsf)), state });
  }

  await send("Emulation.setCPUThrottlingRate", { rate: 1 }, sid);
  return {
    viewport: vp.name, size: `${vp.w}x${vp.h}@${vp.dsf}`, cpuThrottle: vp.cpu, round,
    frames: statsOf(frames || []),
    buckets,
    heap,
    cpu: perf1 && perf0 ? {
      scriptDeltaS: +(perf1.ScriptDuration - perf0.ScriptDuration).toFixed(3),
      layoutDeltaS: +(perf1.LayoutDuration - perf0.LayoutDuration).toFixed(3),
      taskDeltaS: +(perf1.TaskDuration - perf0.TaskDuration).toFixed(3),
      styleAndLayout: perf1.RecalcStyleDuration != null ? +(perf1.RecalcStyleDuration - (perf0.RecalcStyleDuration || 0)).toFixed(3) : null,
      nodes: perf1.Nodes, jsEventListeners: perf1.JSEventListeners, documents: perf1.Documents,
    } : null,
    state, shots,
    framePhases: ph0 && ph1 && ph1.n > ph0.n ? {
      frames: ph1.n - ph0.n,
      updateMs: +((ph1.update - ph0.update) / (ph1.n - ph0.n)).toFixed(2),
      tickMs: +((ph1.tick - ph0.tick) / (ph1.n - ph0.n)).toFixed(2),
      hudMs: +((ph1.hud - ph0.hud) / (ph1.n - ph0.n)).toFixed(2),
      viewMs: +((ph1.view - ph0.view) / (ph1.n - ph0.n)).toFixed(2),
      worstMs: +ph1.worst.toFixed(2), worstPhase: ph1.worstPhase,
    } : null,
  };
}

async function aimFire(sid) {
  const t = await evalJson(sid, "__bh.target()").catch(() => null);
  if (!t) return false;
  await evalJson(sid, `__bh.aimTo({x:${t.x},z:${t.z}})`).catch(() => {});
  const f = await evalJson(sid, "__bh.fire()").catch(() => null);
  return !!f?.ok;
}

async function main() {
  const opt = parseArgs(process.argv);
  const chrome = await ensureChrome();
  await connect();
  const dropped = await dropStaleTabs();
  const tab = await openGameTab(URL_ + (URL_.includes("?") ? "&" : "?") + "perf=1", { w: 390, h: 844, dsf: 2, mobile: true });
  console.log(`[perf] browser=${chrome} cdp=${CDP_PORT} dropped=${dropped} tag=${opt.tag} sec=${opt.sec} boss=${opt.boss} cycles=${opt.cycles}`);
  const manifest = { t: new Date().toISOString(), tag: opt.tag, sec: opt.sec, boss: opt.boss, level: opt.level, runs: [], leakRounds: [] };
  try {
    await waitForExpr(tab.sid, "!!(window.__bh && window.__bh.ready)", 60000).catch(async () => { await ensureBh(tab.sid, 40); });
    for (const vp of VIEWPORTS) {
      if (opt.vps && !opt.vps.includes(vp.name)) continue;
      for (let round = 1; round <= opt.cycles; round++) {
        try {
          const r = await runOne(tab.sid, vp, opt, round);
          manifest.runs.push(r);
          const f = r.frames;
          console.log(`[perf] ${vp.name} cpu${vp.cpu}x round${round}: n=${f?.n} mean=${f?.meanMs}ms fps=${f?.fpsMean} p95=${f?.p95}ms p99=${f?.p99} max=${f?.max}ms >50ms=${f?.longOver50Pct}% heap=${(r.heap.at(-1).usedSize / 1048576).toFixed(1)}MB phases=${JSON.stringify(r.framePhases)}`);
          if (opt.cycles > 1) {
            await collectGarbage(tab.sid);
            const h = await heapUsage(tab.sid);
            const st = await evalJson(tab.sid, "({objects:__bh.ctx.objects.size, tweens:__bh.ctx._tweens.length, bursts:__bh.ctx.bursts.length, shakes:__bh.ctx.shakes.length, flashes:__bh.ctx.flashes.size, squashes:__bh.ctx.squashes.size})");
            manifest.leakRounds.push({ viewport: vp.name, round, postGcUsedMB: +(h.usedSize / 1048576).toFixed(2), totalMB: +(h.totalSize / 1048576).toFixed(2), ...st });
            console.log(`[perf]   post-GC heap ${(h.usedSize / 1048576).toFixed(2)}MB  ctx=${JSON.stringify(st)}`);
          }
        } catch (e) {
          manifest.runs.push({ viewport: vp.name, round, error: e.message });
          console.error(`[perf] ${vp.name} round${round} FAILED: ${e.message}`);
        }
      }
    }
    manifest.consoleErrors = await evalJson(tab.sid, "__bh.errors()").catch(() => null);
  } finally {
    const f = saveJson(`perf-${opt.tag}.json`, manifest);
    appendJsonl("runs.jsonl", { t: manifest.t, kind: "perf", tag: opt.tag });
    await send("Target.closeTarget", { targetId: tab.targetId }, undefined).catch(() => {});
    console.log(`[perf] -> ${f}`);
  }
  process.exit(0);
}
main().catch((e) => { console.error("[perf] fatal:", e); process.exit(1); });