#!/usr/bin/env node
// Turn docs/shots/perf-baseline/ab-all.json into the tables the report quotes.
// READ-ONLY on the measurement JSON; writes only CSV + a JSON summary next to it.
import { readFileSync, writeFileSync } from "node:fs";
import { resolve, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const HERE = dirname(fileURLToPath(import.meta.url));
const m = JSON.parse(readFileSync(resolve(HERE, "ab-all.json"), "utf8"));
const A = Object.keys(m.sides)[0], B = Object.keys(m.sides)[1];

const med = (a) => { const s = a.filter((x) => x != null).sort((x, y) => x - y); if (!s.length) return null;
  return s.length % 2 ? s[(s.length - 1) / 2] : +(((s[s.length / 2 - 1] + s[s.length / 2]) / 2).toFixed(2)); };
const mx = (a) => { const s = a.filter((x) => x != null); return s.length ? +Math.max(...s).toFixed(2) : null; };
const mn = (a) => { const s = a.filter((x) => x != null); return s.length ? +Math.min(...s).toFixed(2) : null; };
const r2 = (x) => (x == null ? null : +x.toFixed(2));
const pearson = (xs, ys) => {
  const n = xs.length; if (n < 3) return null;
  const mx = xs.reduce((a, b) => a + b, 0) / n, my = ys.reduce((a, b) => a + b, 0) / n;
  let num = 0, dx = 0, dy = 0;
  for (let i = 0; i < n; i++) { const a = xs[i] - mx, b = ys[i] - my; num += a * b; dx += a * a; dy += b * b; }
  return dx && dy ? +(num / Math.sqrt(dx * dy)).toFixed(2) : null;
};
// two-sided sign test on paired ratios; n=4 is the smallest sample that can show anything
const signTest = (ratios) => {
  const pos = ratios.filter((r) => r > 1).length, neg = ratios.filter((r) => r < 1).length;
  const n = pos + neg; if (!n) return null;
  const k = Math.min(pos, neg);
  let p = 1; for (let i = 0; i <= k; i++) p += (2 * Math.pow(0.5, n)) * 0 + 0; // placeholder, computed below
  // exact two-sided binomial p at p=0.5
  const C = (n, i) => { let r = 1; for (let j = 0; j < i; j++) r = (r * (n - j)) / (j + 1); return r; };
  let tail = 0; for (let i = 0; i <= k; i++) tail += C(n, i);
  p = +(2 * tail / Math.pow(2, n)).toFixed(3);
  return { n, devSlower: pos, distSlower: neg, twoSidedP: Math.min(1, p) };
};

const sampleRows = [], pairRows = [], summary = [];
for (const c of m.cases) {
  for (const p of c.pairs) {
    for (const s of [A, B]) {
      const r = p.sides[s]; if (!r || !r.frames) continue;
      sampleRows.push({
        viewport: c.viewport, size: c.size, cpuThrottle: c.cpuThrottle, rep: p.rep, orderIndex: p.order.indexOf(s) + 1,
        side: s, meanMs: r.frames.meanMs, fps: r.frames.fpsMean, p50: r.frames.p50, p95: r.frames.p95, p99: r.frames.p99,
        maxFrameMs: r.frames.max, over33Pct: r.frames.longOver33Pct, over50Pct: r.frames.longOver50Pct, framesN: r.frames.n,
        viewMs: r.phaseMs?.view ?? "", updateMs: r.phaseMs?.update ?? "", hudMs: r.phaseMs?.hud ?? "", tickMs: r.phaseMs?.tick ?? "",
        worstPhase: r.phaseMs?.worstPhase ?? "", worstPhaseMs: r.phaseMs?.worstMs ?? "",
        drawCalls: r.drawCalls ?? "", tris: r.tris ?? "", heapStartMB: r.heapMB?.start ?? "", heapEndMB: r.heapMB?.end ?? "",
        loadMs: r.loadMs, sysCpuBusyPct: r.env?.sysCpuBusyPctOverSample ?? "", freeMemGB: r.env?.freeMemGB ?? "",
        gameRound: r.state?.round ?? "", kills: r.state?.kills ?? "", objects: r.state?.objects ?? "",
        autoSteps: r.state?.steps ?? "", reloaded: r.reloaded, consoleErrors: (r.consoleErrors || []).length,
      });
    }
    const da = p.sides[A]?.frames?.meanMs, db = p.sides[B]?.frames?.meanMs;
    pairRows.push({
      viewport: c.viewport, size: c.size, cpuThrottle: c.cpuThrottle, rep: p.rep, order: p.order.join("->"),
      devMeanMs: da ?? "", distMeanMs: db ?? "", ratioDevOverDist: da && db ? +(da / db).toFixed(3) : "",
      devSysCpu: p.sides[A]?.env?.sysCpuBusyPctOverSample ?? "", distSysCpu: p.sides[B]?.env?.sysCpuBusyPctOverSample ?? "",
      devFps: p.sides[A]?.frames?.fpsMean ?? "", distFps: p.sides[B]?.frames?.fpsMean ?? "",
    });
  }
  const rows = (s) => c.pairs.map((p) => p.sides[s]).filter((r) => r && r.frames);
  const rep = (side) => {
    const R = rows(side);
    const mean = R.map((r) => r.frames.meanMs), fps = R.map((r) => r.frames.fpsMean);
    const o33 = R.map((r) => r.frames.longOver33Pct), o50 = R.map((r) => r.frames.longOver50Pct);
    const p95 = R.map((r) => r.frames.p95), view = R.map((r) => r.phaseMs?.view);
    const sys = R.map((r) => r.env?.sysCpuBusyPctOverSample);
    return {
      reps: R.length, allMeanMs: mean,
      medianMeanMs: med(mean), worstMeanMs: mx(mean), bestMeanMs: mn(mean),
      spreadPct: mean.length > 1 ? +((100 * (Math.max(...mean) - Math.min(...mean)) / Math.min(...mean)).toFixed(1)) : null,
      allFps: fps, medianFps: med(fps), worstFps: mn(fps),
      medianP95: med(p95), worstP95: mx(p95), medianOver33Pct: med(o33), worstOver33Pct: mx(o33),
      medianOver50Pct: med(o50), worstOver50Pct: mx(o50), medianViewMs: med(view), worstViewMs: mx(view),
      sysCpu: sys, medianSysCpuPct: med(sys),
      corrFrameTimeVsSysCpu: pearson(mean, sys),
      medianLoadMs: med(R.map((r) => r.loadMs)),
      reloaded: R.filter((r) => r.reloaded).length,
      consoleErrorRuns: R.filter((r) => (r.consoleErrors || []).length).length,
    };
  };
  const ra = rep(A), rb = rep(B);
  const ratios = c.pairs.map((p) => p.sides[A]?.frames?.meanMs / p.sides[B]?.frames?.meanMs).filter((x) => isFinite(x));
  const st = signTest(ratios);
  const noiseFloorPct = Math.max(ra.spreadPct ?? 0, rb.spreadPct ?? 0);
  const effectPct = +((ra.medianMeanMs / rb.medianMeanMs - 1) * 100).toFixed(1);
  summary.push({
    viewport: c.viewport, size: c.size, cpuThrottle: c.cpuThrottle,
    dev: ra, dist: rb, allRatios: ratios.map((r) => +r.toFixed(3)), signTest: st,
    medianRatioDevOverDist: +(ra.medianMeanMs / rb.medianMeanMs).toFixed(3),
    worstRatioDevOverDist: +(ra.worstMeanMs / rb.worstMeanMs).toFixed(3),
    effectPctDevVsDist: effectPct,
    noiseFloorPct: +noiseFloorPct.toFixed(1),
    resolvable: noiseFloorPct < Math.abs(effectPct) * 2,
  });
}

const toCsv = (rows) => {
  if (!rows.length) return "";
  const cols = Object.keys(rows[0]);
  const esc = (v) => { const s = String(v ?? ""); return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; };
  return [cols.join(","), ...rows.map((r) => cols.map((c) => esc(r[c])).join(","))].join("\n") + "\n";
};
writeFileSync(resolve(HERE, "samples.csv"), toCsv(sampleRows));
writeFileSync(resolve(HERE, "paired.csv"), toCsv(pairRows));
writeFileSync(resolve(HERE, "summary.json"), JSON.stringify({ generatedAt: new Date().toISOString(), sides: m.sides, sec: m.sec, reps: m.reps, cases: summary }, null, 2));

// console tables
for (const s of summary) {
  console.log(`\n### ${s.viewport}  ${s.size}  CPU ${s.cpuThrottle}x   (${s.sec ?? m.sec}s per sample)`);
  console.log(`  dev  meanMs per rep : ${s.dev.allMeanMs.join(", ")}`);
  console.log(`  dist meanMs per rep : ${s.dist.allMeanMs.join(", ")}`);
  console.log(`  dev  median=${s.dev.medianMeanMs}ms worst=${s.dev.worstMeanMs}ms spread=${s.dev.spreadPct}% fps(med)=${s.dev.medianFps} >33ms(med)=${s.dev.medianOver33Pct}% >50ms(med)=${s.dev.medianOver50Pct}% view(med)=${s.dev.medianViewMs}ms`);
  console.log(`  dist median=${s.dist.medianMeanMs}ms worst=${s.dist.worstMeanMs}ms spread=${s.dist.spreadPct}% fps(med)=${s.dist.medianFps} >33ms(med)=${s.dist.medianOver33Pct}% >50ms(med)=${s.dist.medianOver50Pct}% view(med)=${s.dist.medianViewMs}ms`);
  console.log(`  ratio dev/dist per rep: ${s.allRatios.join(", ")}`);
  console.log(`  median ratio=${s.medianRatioDevOverDist}  worst ratio=${s.worstRatioDevOverDist}  effect=${s.effectPctDevVsDist}%  noiseFloor=${s.noiseFloorPct}%  resolvable=${s.resolvable}`);
  console.log(`  sign test: ${JSON.stringify(s.signTest)}`);
  console.log(`  corr(frameTime, machineCpuBusy) dev=${s.dev.corrFrameTimeVsSysCpu} dist=${s.dist.corrFrameTimeVsSysCpu}`);
  console.log(`  sysCpuBusy%% per sample  dev: ${s.dev.sysCpu.join(", ")}   dist: ${s.dist.sysCpu.join(", ")}`);
  console.log(`  reloads dev=${s.dev.reloaded} dist=${s.dist.reloaded}  consoleErrorRuns dev=${s.dev.consoleErrorRuns} dist=${s.dist.consoleErrorRuns}`);
}
console.log(`\n-> samples.csv (${sampleRows.length} rows), paired.csv (${pairRows.length} rows), summary.json`);
