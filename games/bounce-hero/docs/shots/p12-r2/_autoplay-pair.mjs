#!/usr/bin/env node
// P12-R2: the autoplay draw-call pair, done honestly.
//
// WHY THIS FILE EXISTS: running the *identical* URL twice gave two different scenes
// (reproA/reproB: f360 objects fingerprint dea2c2e31d303740 vs 298d471d9e0584f5, 5 vs ... monsters).
// The pinned-scenario method (virtual clock + seeded ctx.random + a fixed action script) is therefore
// NOT perfectly reproducible for the autoplay script — a before/after pair is only valid if BOTH sides
// landed on the same attractor, which is exactly what the ctx-object fingerprint is for.
// (The `aim` script has no such problem: its fingerprint was identical in every single run.)
//
// So: run each side up to N times, keep every fingerprint, and report
//   * the first MATCHED pair (same objects fingerprint at every checkpoint) — that is the citable one;
//   * the flake rate, honestly, as "k/N runs per side landed on the canonical attractor".
import { createHash } from "node:crypto";
import {
  ensureChrome, connect, openGameTab, setViewport, evalJs, evalJson, waitForExpr, ensureBh,
  sleep, saveJson, appendJsonl, send, dropStaleTabs,
} from "./_lib.mjs";
import { VT, PROBE } from "./_probe-core.mjs";

const VP = { w: 1280, h: 720, dsf: 1, mobile: false };
const DT = 1000 / 60, STEP_EVERY = 6, FRAMES = 900, SEED = 0x9E3779B9;
const CPS = [180, 360, 540, 720, 900];
const sha = (s) => createHash("sha256").update(s).digest("hex").slice(0, 16);
// P12-R2: page-load counter. addScriptToEvaluateOnNewDocument re-runs on EVERY document, so this counts
// loads. Vite full-reloads the page when any watched file changes and this repo has several agents in it
// at once — a reload in the middle of a run silently restarts the game on a fresh document (new
// __p12vt, new unseeded ctx.random), which is exactly the kind of thing that shows up as "the same URL
// gave two different scenes". Every snapshot records it so a run that was disturbed can be rejected
// instead of silently averaged in.
const LOADCTR = `window.__p12loads = (window.__p12loads || 0) + 1;`;

async function once(sid, url) {
  await send("Page.navigate", { url }, sid);
  await sleep(1200);                                   // past the navigation commit, see _diag-taint.mjs
  await waitForExpr(sid, "!!(window.__bh && window.__bh.ready)", 60000).catch(() => ensureBh(sid, 40));
  await ensureBh(sid);
  await setViewport(sid, VP);
  await send("Emulation.setCPUThrottlingRate", { rate: 1 }, sid);
  // Vite full-reloads on any watched-file change and this repo has other agents in it; re-wait rather
  // than fail the whole run on one unlucky reload.
  for (let t = 0; t < 8; t++) {
    const ok = await evalJson(sid, "(()=>{ try { return !!(window.__bh && window.__bh.ready); } catch { return false; } })()").catch(() => false);
    if (ok) break;
    await ensureBh(sid);
    await sleep(400);
  }
  await evalJson(sid, "__bh.startLevel(1)");
  await evalJson(sid, "__bh.setSpeed(1)");
  await evalJson(sid, "__bh.forceWave(1)");
  await evalJs(sid, "__p12vt.on()");
  await evalJs(sid, `__bh.ctx.random = __p12vt.mulberry(${SEED});`);
  const load0 = await evalJson(sid, "window.__p12loads || 0").catch(() => -1);
  const out = [];
  for (let cp of CPS) {
    // (cp - prev) frames total, pumped STEP_EVERY at a time — the same arithmetic as _probe-calls.mjs's
    // runScript(). Getting this wrong pumps 6x too many frames and lands on a different attractor.
    const prev = out.length ? out[out.length - 1].cp : 0;
    for (let i = 0; i < (cp - prev) / STEP_EVERY; i++) {
      await evalJson(sid, `(()=>{ __p12vt.step(${STEP_EVERY}, ${DT}); __bh.demoStep(); return 1; })()`);
    }
    // NB: hash in Node, not in the page — `sha` is a module-local function here and is not injected.
    const s = await evalJson(sid, "(()=>{const inv=__p12.inventory(),m=__p12.measure(),fp=__p12.fingerprint();return {phase:inv.phase,round:inv.round,monsters:inv.monsters,calls:m.totalCalls,all:m.allPasses,tris:m.totalTris,cats:Object.fromEntries(Object.entries(m.cats).map(([k,v])=>[k,v.calls])),fpObj:fp.objects,loads:window.__p12loads||0};})()")
      .catch(() => null);
    if (!s) throw new Error("probe eval failed");
    s.fpObj = sha(s.fpObj);
    s.loads ??= 0;
    s.cp = cp;
    out.push(s);
  }
  return { snaps: out, load0, loadEnd: out[out.length - 1].loads, disturbed: out.some((x) => x.loads !== load0) };
}

async function main() {
  const arg = (n, d) => (process.argv.includes(n) ? process.argv[process.argv.indexOf(n) + 1] : d);
  const tries = Number(arg("--tries", 3));
  const base = arg("--url", "http://localhost:5173/");
  const sides = { pre: `${base}?perf=1&noaiminst=1`, post: `${base}?perf=1` };
  const chrome = await ensureChrome();
  await connect();
  await dropStaleTabs();
  const tab = await openGameTab(sides.pre, VP);
  const m = { t: new Date().toISOString(), kind: "p12r2-autoplay-pair", tries, cps: CPS, runs: {}, matched: null };
  try {
    await send("Page.addScriptToEvaluateOnNewDocument", { source: VT }, tab.sid);
    await send("Page.addScriptToEvaluateOnNewDocument", { source: PROBE }, tab.sid);
    await send("Page.addScriptToEvaluateOnNewDocument", { source: LOADCTR }, tab.sid);
    await send("Page.reload", {}, tab.sid);
    await waitForExpr(tab.sid, "!!(window.__bh && window.__bh.ready)", 60000).catch(() => ensureBh(tab.sid, 40));

    for (let i = 1; i <= tries; i++) {
      for (const s of ["pre", "post"]) {
        const r = await once(tab.sid, sides[s]).catch((e) => ({ error: String(e && e.message || e) }));
        if (r.error) { console.log(`[p12r2/pair] ${s} run${i}: ERROR ${r.error}`); (m.runs[s] ||= []).push({ n: i, error: r.error }); continue; }
        (m.runs[s] ||= []).push({ n: i, key: r.snaps.map((x) => x.fpObj).join("/"), disturbed: r.disturbed,
          load0: r.load0, loadEnd: r.loadEnd, snaps: r.snaps });
        console.log(`[p12r2/pair] ${s} run${i}: key=${r.snaps.map((x) => x.fpObj).join("/")} loads=${r.load0}->${r.loadEnd} disturbed=${r.disturbed}`);
        console.log(`[p12r2/pair]    calls=${r.snaps.map((x) => x.calls).join("/")}  monsters=${r.snaps.map((x) => x.monsters).join("/")}`);
      }
    }
    // first MATCHED, UNDISTURBED pair
    outer: for (const a of m.runs.pre) for (const b of m.runs.post) {
      if (a.error || b.error || a.disturbed || b.disturbed) continue;
      if (a.key !== b.key) continue;
      m.matched = { pre: a, post: b, key: a.key };
      break outer;
    }
    const canon = m.matched?.key;
    m.flake = {
      pre: { runs: m.runs.pre.length, canonical: m.runs.pre.filter((r) => r.key === canon).length, distinct: [...new Set(m.runs.pre.map((r) => r.key))].length },
      post: { runs: m.runs.post.length, canonical: m.runs.post.filter((r) => r.key === canon).length, distinct: [...new Set(m.runs.post.map((r) => r.key))].length },
    };
    if (m.matched) {
      console.log(`[p12r2/pair] MATCHED PAIR key=${canon}`);
      for (const s of ["pre", "post"]) {
        const r = m.matched[s].snaps;
        console.log(`[p12r2/pair]   ${s}: main=${r.map((x) => x.calls).join("/")}  +shadow=${r.map((x) => x.all).join("/")}  tris=${r.map((x) => x.tris).join("/")}  monsters=${r.map((x) => x.monsters).join("/")}`);
        console.log(`[p12r2/pair]   ${s} cats@f540=${JSON.stringify(r[2].cats)}`);
      }
    } else console.log(`[p12r2/pair] NO MATCHED PAIR in ${tries}x2 runs`);
    m.disturbedRuns = { pre: m.runs.pre.filter((r) => r.disturbed).length, post: m.runs.post.filter((r) => r.disturbed).length,
      erroredRuns: { pre: m.runs.pre.filter((r) => r.error).length, post: m.runs.post.filter((r) => r.error).length } };
    console.log(`[p12r2/pair] disturbedRuns=${JSON.stringify(m.disturbedRuns)}`);
    console.log(`[p12r2/pair] flake=${JSON.stringify(m.flake)}`);
    m.consoleErrors = await evalJson(tab.sid, "__bh.errors()").catch(() => null);
    console.log(`[p12r2/pair] consoleErrors=${JSON.stringify(m.consoleErrors)}`);
  } finally {
    const f = saveJson("autoplay-pair.json", m);
    appendJsonl("runs.jsonl", { t: m.t, kind: "p12r2-autoplay-pair" });
    await send("Target.closeTarget", { targetId: tab.targetId }).catch(() => {});
    console.log(`[p12r2/pair] -> ${f} (browser=${chrome})`);
  }
  process.exit(0);
}
main().catch((e) => { console.error("[p12r2/pair] fatal:", e); process.exit(1); });
