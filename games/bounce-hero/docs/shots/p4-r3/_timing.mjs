#!/usr/bin/env node
// P4-R3 · 时序探针（靶子④ 的验收口径 + 顿帧分级 + 三连杀慢动作 + 手机视口 perf + 0 报错）
//
// 靶子④「fx.step 无视 ctx.timeScale()」怎么才算修好？唯一硬口径是：
//   **顿帧帧（ts===0）上，活体粒子的 age 总和必须一帧不动。**
//   —— world.js 改成 fx.step(dt*ctx.timeScale()) 之前，顿帧期间 dt 是未缩放的 real，
//      粒子的 age 照常推进、短寿命的当场死光，「整帧定格在爆点」拿不到。
//   本脚本逐 rAF 同时记 ts / __fx.stats() / __fx.probe()，把这条口径算成一张表。
//
// 产出：
//   timing-probe.json  桌面逐帧 ts/dt + 粒子 age + emit 事件日志
//   freeze-check.json  顿帧/慢动作窗口内「粒子 age 变化量」的判定（靶子④ 验收表）
//   slowmo.json        顿帧分级命中次数 + 三连杀慢动作窗口的逐帧 ts/粒子 age
//   perf.json          手机视口(390x844 mobile+touch) 逐帧 dt 统计
//   errors.json        __bh.errors()
import { writeFileSync, mkdirSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { openSession, sleep } from "./_lib.mjs";

const HERE = dirname(fileURLToPath(import.meta.url));
const URL = "http://localhost:5173/";

const INJECT = `(() => {
  if (!window.__bh) return -1;
  const bh = window.__bh, ctx = bh.ctx;
  window.__emitLog = [];
  const orig = ctx.emit.bind(ctx);
  ctx.emit = (n, p, o) => {
    if (['hitstop','slowMo','screenShake','shockwave','screenFlash'].includes(n))
      window.__emitLog.push({ n, pt: +performance.now().toFixed(1), dur: p?.duration ?? null, scale: p?.scale ?? null, intensity: p?.intensity ?? null, color: p?.color ?? null });
    return orig(n, p, o);
  };
  window.__probe = [];
  let last = performance.now();
  const loop = () => {
    const now = performance.now();
    const s = bh.state();
    const fx = window.__fx;
    window.__probe.push({
      t: +now.toFixed(1), dt: +(now - last).toFixed(1), ts: +ctx.timeScale().toFixed(3),
      fx: fx ? fx.stats() : null, p: fx ? fx.probe() : null,
      combo: s.combo | 0, dmg: Math.round(s.dmg || 0), kills: s.kills | 0, fly: s.flyingBalls | 0,
    });
    last = now;
    if (window.__probe.length < 4000) requestAnimationFrame(loop);
  };
  requestAnimationFrame(loop);
  return 1;
})()`;

const sleepPhase = async (s, ms = 120) => { const t0 = Date.now(); for (;;) { const p = await s.evalJson("__bh.state().phase"); if (p === "aim" || p === "cards" || p === "over" || p === "win") return p; if (Date.now() - t0 > ms) return p; await sleep(40); } };
async function volley(s, n) {
  for (let v = 0; v < n; v++) {
    const p = await sleepPhase(s, 30000);
    if (p === "cards") { await s.evalJson("__bh.pickCard(0)"); continue; }
    if (p !== "aim") break;
    const t = await s.evalJson("__bh.target()");
    if (!t) break;
    await s.evalJson(`__bh.aimTo({x:${t.x},z:${t.z}})`);
    await s.evalJson("__bh.fire()");
    await sleep(400);
  }
}
function summarize(probe) {
  const dts = probe.map((p) => p.dt).filter((d) => d > 0).sort((a, b) => a - b);
  const avg = dts.reduce((a, b) => a + b, 0) / Math.max(1, dts.length);
  const zeros = probe.filter((p) => p.ts === 0), slows = probe.filter((p) => p.ts > 0 && p.ts < 0.999);
  let run = 0, mz = 0, ms = 0;
  for (const p of probe) { if (p.ts === 0) { run += p.dt; mz = Math.max(mz, run); } else run = 0; }
  run = 0;
  for (const p of probe) { if (p.ts > 0 && p.ts < 0.999) { run += p.dt; ms = Math.max(ms, run); } else run = 0; }
  return { frames: probe.length, avgFrameMs: +avg.toFixed(2), p95: dts[Math.floor(dts.length * 0.95)] ?? null, max: dts[dts.length - 1] ?? null, estFps: +(1000 / avg).toFixed(1), hitstopFrames: zeros.length, maxHitstopRunMs: +mz.toFixed(0), slowmoFrames: slows.length, maxSlowmoRunMs: +ms.toFixed(0) };
}

/**
 * 靶子④判定（无偏口径）。
 * 逐帧比较 (fx 本帧吃到的 lastDt) 与 (活体粒子年龄总和的变化量 dAge)：
 *   · lastDt === 0  ⇒ fx.step(dt*ctx.timeScale()) 真的吃到了 0（顿帧/完全冻结生效）
 *   · dAge   === 0  ⇒ 这一帧粒子一个 age 都没涨（粒子被冻住）
 * 两条必须**逐帧一致**。同时统计「ts=0 的帧里 lastDt 是不是 0」——
 * ts 在页面侧读、lastDt 在 step 里记，存在一帧错位，所以以「一致性」为准、以 ts 为佐证。
 */
function freezeCheck(probe) {
  const rows = [];
  let zeroDt = 0, zeroAge = 0, mismatch = 0, ts0Frames = 0, ts0WithZeroDt = 0, withParts = 0;
  let maxLastDtOnHitstop = 0, effDtSamples = [];
  for (let i = 1; i < probe.length; i++) {
    const a = probe[i - 1], b = probe[i];
    if (!a.p || !b.p) continue;
    if (a.p.n === 0 && b.p.n === 0) continue; // 空场帧 ageSum 恒为 0，算「冻结」是自欺欺人，跳过
    const dAge = +(b.p.ageSum - a.p.ageSum).toFixed(4);
    const dt0 = b.p.lastDt === 0, age0 = dAge === 0;
    if (b.p.n > 0) withParts++;
    if (dt0) zeroDt++; if (age0) zeroAge++;
    if (dt0 !== age0) mismatch++;
    if (b.ts === 0) { ts0Frames++; if (dt0) ts0WithZeroDt++; maxLastDtOnHitstop = Math.max(maxLastDtOnHitstop, b.p.lastDt); }
    if (!dt0 && b.p.n > 0 && a.p.n > 0 && a.p.n === b.p.n) effDtSamples.push(+(dAge / b.p.n).toFixed(5));
    rows.push({ t: b.t, ts: b.ts, frameMs: b.dt, lastDt: b.p.lastDt, dAge, n: b.p.n, age0, dt0, agree: dt0 === age0 });
  }
  effDtSamples.sort((x, y) => y - x);
  return {
    note: "靶子④判定。逐帧比 fx.step 真正吃到的 lastDt 与活体粒子年龄变化量 dAge：lastDt===0 ⟺ dAge===0 必须逐帧成立（agree）。空场帧（前后两帧都没粒子）直接跳过 —— ageSum 恒为 0，拿它算「冻结」没有意义。ts 是页面侧另读的 ctx.timeScale()，与 lastDt 存在一帧错位，只作佐证。effDtSample 是非冻结帧上 dAge/粒子数 推出的「每颗粒子这一帧涨了多少 age」，应当 ≈ lastDt。",
    framesCompared: rows.length,
    framesWithParticles: withParts,
    zeroLastDtFrames: zeroDt, frozenAgeFrames: zeroAge, mismatches: mismatch,
    ts0Frames, ts0WithZeroDt, maxLastDtSeenOnTs0Frame: maxLastDtOnHitstop,
    effDtSampleTop: effDtSamples.slice(0, 6), effDtSampleMedian: effDtSamples[Math.floor(effDtSamples.length / 2)] ?? null,
    agreeRate: rows.length ? +(rows.filter((r) => r.agree).length / rows.length).toFixed(4) : null,
    rows: rows.filter((r) => r.ts === 0 || r.lastDt === 0 || r.dAge === 0).slice(0, 120),
  };
}

async function main() {
  let last = "";
  for (let a = 1; a <= 3; a++) {
    try { if (await run()) return true; last = "validation failed"; }
    catch (e) { last = String(e && e.stack || e).slice(0, 1600); console.error(`[timing] attempt ${a} threw`); }
    console.error("[timing] last:", last);
  }
  console.error("[timing] FATAL:", last);
  process.exit(1);
}

async function run() {
  const s = await openSession(URL);
  try {
    // ---------- A：60fps 视口（760x440 dpr1），顿帧分级 + 靶子④ 冻结判定 ----------
    // 为什么换小视口：共享 Chrome 上大视口只有 12-20fps，18-62ms 的顿帧连一帧都采样不到，
    // 冻结判定会得到「runs=0」这种没有信息量的结果。760x440 dpr1 下页面能跑满 60fps，
    // 42ms 顿帧 = 2-3 个连续 ts=0 帧，判定才有意义。perf 另在 C 阶段用手机视口量。
    await s.bws.send("Emulation.setDeviceMetricsOverride", { width: 760, height: 440, deviceScaleFactor: 1, mobile: false }, s.sid).catch(() => {});
    await s.evalJs("location.reload()");
    await sleep(2600);
    await s.front();
    await s.waitFor("!!(window.__bh && window.__bh.ready)");
    await s.evalJson("__bh.startLevel(1)");
    await s.evalJson("__bh.setSpeed(1)");
    await s.evalJson("__bh.forceWave(6)");
    await sleep(700);
    await s.evalJson(INJECT);
    await volley(s, 9);
    await sleep(2000);
    let probe = await s.evalJson("window.__probe");
    let emit = await s.evalJson("window.__emitLog");
    const viewport = await s.evalJson("({w:innerWidth,h:innerHeight,dpr:devicePixelRatio})");
    const sum = summarize(probe), fz = freezeCheck(probe);
    // 顿帧分级：按 emit 的 duration 归类计数（ctx 里的连撞递减不体现在 duration 上，只统计名义档）
    const grades = {};
    for (const e of emit) if (e.n === "hitstop") { const k = String(e.dur); grades[k] = (grades[k] || 0) + 1; }
    // 分开数：顿帧窗（ts===0）与真正的慢动作窗（0<ts<1，后者才是 kill() 的三连杀 0.55×）
    const winOf = (kind) => {
      const out = []; let cur = null;
      const close = () => { if (cur && cur.frames >= 1) out.push({ frames: cur.frames, spanMs: +(cur.to - cur.from).toFixed(1), minTs: +cur.minTs.toFixed(3), lastDtMax: +cur.lastDtMax.toFixed(5), zeroDtFrames: cur.zeroDt, nEnd: cur.nEnd }); cur = null; };
      for (const p of probe) {
        if (!p.p) continue;
        const k = p.ts === 0 ? "zero" : p.ts < 0.999 ? "slow" : null;
        if (k !== kind) { close(); continue; }
        if (!cur) cur = { from: p.t, to: p.t, frames: 0, minTs: p.ts, lastDtMax: 0, zeroDt: 0, nEnd: p.p.n };
        cur.to = p.t; cur.frames++; cur.minTs = Math.min(cur.minTs, p.ts);
        cur.lastDtMax = Math.max(cur.lastDtMax, p.p.lastDt); if (p.p.lastDt === 0) cur.zeroDt++;
        cur.nEnd = p.p.n;
      }
      close();
      return out;
    };
    const hitstopWindows = winOf("zero");
    const slowmoWindows = winOf("slow").filter((w) => w.minTs < 0.9);
    writeFileSync(resolve(HERE, "timing-probe.json"), JSON.stringify({
      note: "逐 rAF 采样（无截图干扰）。ts=ctx.timeScale()：0=顿帧冻结，0<ts<1=慢动作，1=正常。p=window.__fx.probe()（活体粒子年龄总和/个数/冲击环年龄/**fx.step 本帧吃到的 dt**）——R3 新增。emitLog=ctx.emit 拦截的反馈事件。",
      viewport, summary: sum, freezeCheck: fz, hitstopGrades: grades,
      hitstopWindows, slowmoWindows: slowmoWindows.slice(0, 12), slowmoWindowCount: slowmoWindows.length,
      emitLog: emit, probe: probe.slice(0, 1400),
    }, null, 2));
    writeFileSync(resolve(HERE, "freeze-check.json"), JSON.stringify({ viewport, summary: sum, hitstopGrades: grades, hitstopWindows, slowmoWindowCount: slowmoWindows.length, ...fz }, null, 2));
    writeFileSync(resolve(HERE, "slowmo.json"), JSON.stringify({
      note: "顿帧分级 + 慢动作窗口。hitstopGrades 是 ctx.emit('hitstop') 的名义时长分布（普通 0.018 / 击杀 0.042 / 暴击 0.062 / boss 0.1）。hitstopWindows 是 ts===0 的连续段（lastDtMax 必须为 0 才算粒子也被冻住）；slowmoWindows 是 0<ts<1 的连续段，minTs 接近 0.55 的就是 kill() 的三连杀慢动作。",
      hitstopGrades: grades, hitstopWindows, slowmoWindowCount: slowmoWindows.length, slowmoWindows: slowmoWindows.slice(0, 14),
    }, null, 2));
    const errsA = await s.evalJson("__bh.errors()");
    const errsALen = errsA.length;
    if (errsALen) console.log("[timing] A errors:", errsALen, String(errsA[0].msg).slice(0, 180));
    console.log("[timing] A", JSON.stringify(sum), "grades", JSON.stringify(grades));
    console.log("[timing] FREEZE", JSON.stringify({ compared: fz.framesCompared, zeroLastDt: fz.zeroLastDtFrames, frozenAge: fz.frozenAgeFrames, mismatch: fz.mismatches, agreeRate: fz.agreeRate, ts0: fz.ts0Frames, ts0WithZeroDt: fz.ts0WithZeroDt, maxLastDtOnTs0: fz.maxLastDtSeenOnTs0Frame, effDtMedian: fz.effDtSampleMedian }),
      "hitstopWins", hitstopWindows.length, "slowmoWins", slowmoWindows.length, "errors", errsALen);

    // ---------- B：手机视口 perf ----------
    await s.bws.send("Emulation.setDeviceMetricsOverride", { width: 390, height: 844, deviceScaleFactor: 2, mobile: true }, s.sid);
    await s.bws.send("Emulation.setTouchEmulationEnabled", { enabled: true, maxTouchPoints: 5 }, s.sid);
    await s.evalJs("location.reload()");
    await sleep(3000);
    await s.front();
    await s.waitFor("!!(window.__bh && window.__bh.ready)");
    await s.evalJson("__bh.startLevel(1)");
    await s.evalJson("__bh.setSpeed(2)");
    await s.evalJson("__bh.forceWave(6)");
    await sleep(600);
    await s.evalJson(INJECT);
    await volley(s, 5);
    await sleep(1500);
    const probeM = await s.evalJson("window.__probe");
    const emitM = await s.evalJson("window.__emitLog");
    const vw = await s.evalJson("({w:innerWidth,h:innerHeight,coarse:matchMedia('(pointer: coarse)').matches})");
    writeFileSync(resolve(HERE, "perf.json"), JSON.stringify({
      note: "手机视口(390x844, mobile+touch, dpr2) 整页 reload 后逐帧统计，含命中反馈全链路。共享 Chrome + 并行 agent，只证明「没崩、没长尾尖峰」，不是性能基线。",
      viewport: vw, summary: summarize(probeM), freezeCheck: freezeCheck(probeM), emitCount: emitM.length, probe: probeM.slice(0, 600),
    }, null, 2));
    const errsB = (await s.evalJson("__bh.errors()")).length;
    console.log("[timing] B mobile", JSON.stringify(vw), JSON.stringify(summarize(probeM)), "errors", errsB);

    await s.bws.send("Emulation.clearDeviceMetricsOverride", {}, s.sid).catch(() => {});
    const errs = await s.evalJson("__bh.errors()");
    writeFileSync(resolve(HERE, "errors.json"), JSON.stringify({ phases: { fps60: errsALen, mobile: errsB }, total: errs.length, list: errs.slice(0, 20) }, null, 2));
    console.log("[timing] console errors total:", errs.length);
    return errs.length === 0 && fz.zeroLastDtFrames > 0 && fz.ts0WithZeroDt === fz.ts0Frames && fz.agreeRate >= 0.95;
  } catch (e) {
    console.error("[timing] run failed:", String(e && e.stack || e).slice(0, 1500));
    return false;
  } finally { await s.close().catch(() => {}); }
}
main().then((r) => process.exit(r ? 0 : 1)).catch((e) => { console.error("[timing] fatal:", e); process.exit(1); });

