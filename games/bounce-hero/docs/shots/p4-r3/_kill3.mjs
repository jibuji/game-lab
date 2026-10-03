#!/usr/bin/env node
// P4-R3 · 三连杀慢动作取证（R2 已有路径的复跑确认 + R3 新增「粒子跟着一起慢」）
// kill() 里 killChain>=2（0.55s 局内时间连杀到第 3 个）→ ctx.emit("slowMo",{scale:0.55,duration:0.16})。
// 局内时间随 S.speed 走，所以把 speed 拉高，0.55s 局内只占 0.14s 墙钟，连杀条件才容易凑齐。
// R3 新看的点：慢动作期间 fx.step 收到的 dt 应当 ≈ 0.55×帧长（world.js 改之前是 1.0×帧长）。
// 产出：docs/shots/p4-r3/slowmo3.json
import { writeFileSync } from "node:fs";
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
  ctx.emit = (n, p) => { if (['hitstop','slowMo','screenShake','screenFlash'].includes(n)) window.__emitLog.push({ n, t: +performance.now().toFixed(1), dur: p?.duration ?? null, scale: p?.scale ?? null, intensity: p?.intensity ?? null, color: p?.color ?? null }); return orig(n, p); };
  window.__probe = [];
  let last = performance.now();
  const loop = () => {
    const now = performance.now();
    const s = bh.state();
    const fx = window.__fx;
    window.__probe.push({ t: +now.toFixed(1), dt: +(now - last).toFixed(1), ts: +ctx.timeScale().toFixed(3),
      fx: fx ? fx.stats() : null, p: fx ? fx.probe() : null, kills: s.kills | 0, combo: s.combo | 0, dmg: Math.round(s.dmg || 0) });
    last = now;
    if (window.__probe.length < 6000) requestAnimationFrame(loop);
  };
  requestAnimationFrame(loop);
  // 高密度时间采样：慢动作窗只有 160ms 墙钟，渲染帧率 15-27fps 时根本采不到几帧。
  // timeScale() 是 performance.now() 的纯函数，用 setInterval(4ms) 独立采样能得到完整的时间曲线
  // （这测的是「时间轴上的缩放」，与渲染帧率无关，另有一份 rAF 采样做交叉验证）。
  window.__ts = [];
  setInterval(() => { const fx = window.__fx; window.__ts.push({ t: +performance.now().toFixed(1), ts: +ctx.timeScale().toFixed(3), lastDt: fx ? fx.probe().lastDt : null, n: fx ? fx.stats().alpha + fx.stats().add : 0 }); }, 4);
  return 1;
})()`;

async function main() {
  let lastErr = "";
  for (let a = 1; a <= 3; a++) {
    try { if (await run()) return true; lastErr = "no slowmo window captured"; }
    catch (e) { lastErr = String(e && e.stack || e).slice(0, 1200); console.error("[kill3] threw"); }
  }
  console.error("[kill3] FATAL:", lastErr);
  process.exit(1);
}
async function run() {
  const s = await openSession(URL);
  try {
    await s.bws.send("Emulation.setDeviceMetricsOverride", { width: 760, height: 440, deviceScaleFactor: 1, mobile: false }, s.sid).catch(() => {});
    await s.evalJs("location.reload()");
    await sleep(2600);
    await s.front();
    await s.waitFor("!!(window.__bh && window.__bh.ready)");
    await s.evalJson("__bh.startLevel(1)");
    await s.evalJson("__bh.setSpeed(4)");
    await s.evalJson("__bh.forceWave(9)");
    await sleep(800);
    await s.evalJson(INJECT);
    for (let v = 0; v < 12; v++) {
      for (let i = 0; i < 80; i++) {
        const p = await s.evalJson("__bh.state().phase");
        if (p === "cards") { await s.evalJson("__bh.pickCard(0)"); continue; }
        if (p === "aim" || p === "over" || p === "win") break;
        await sleep(40);
      }
      const t = await s.evalJson("__bh.target()");
      if (!t) break;
      await s.evalJson(`__bh.aimTo({x:${t.x},z:${t.z}})`);
      await s.evalJson("__bh.fire()");
      await sleep(1800);
    }
    await sleep(800);
    const probe = await s.evalJson("window.__probe");
    const tsSamples = await s.evalJson("window.__ts");
    const emit = await s.evalJson("window.__emitLog");
    const errs = await s.evalJson("__bh.errors()");
    // 高密度时间轴上的慢动作窗（0<ts<0.999 的连续采样段）
    const tWins = []; let curT = null;
    const tClose = () => { if (curT && curT.samples.length >= 2) tWins.push(curT); curT = null; };
    for (const s0 of tsSamples) {
      if (s0.ts > 0 && s0.ts < 0.999) {
        if (!curT) curT = { from: s0.t, to: s0.t, samples: [], tsMin: 1 };
        curT.to = s0.t; curT.tsMin = Math.min(curT.tsMin, s0.ts);
        if (curT.samples.length < 60) curT.samples.push(s0);
      } else tClose();
    }
    tClose();
    const tReal = tWins.filter((w) => w.tsMin < 0.9);
    // 把 0.55× 的三连杀窗标出来（emit 里 scale=0.55 dur=0.16）
    const t55 = [];
    for (const e of emit.filter((x) => x.n === "slowMo" && x.scale === 0.55)) {
      const near = tWins.map((w) => ({ w, d: Math.abs(w.from - e.t) })).sort((a, b) => a.d - b.d)[0];
      t55.push({ emitT: e.t, dur: e.dur, scale: e.scale, windowFrom: near?.w.from, windowTo: near?.w.to, tsMin: near?.w.tsMin, samples: near?.w.samples ?? [] });
    }
    // 慢动作窗：0 < ts < 0.999 的连续段（rAF 采样）
    const wins = []; let cur = null;
    const close = () => { if (cur && cur.frames) wins.push(cur); cur = null; };
    for (const p of probe) {
      if (p.ts > 0 && p.ts < 0.999) {
        if (!cur) cur = { from: p.t, to: p.t, frames: 0, tsMin: 1, tsSeq: [], dtSeq: [], lastDtSeq: [], nSeq: [] };
        cur.to = p.t; cur.frames++; cur.tsMin = Math.min(cur.tsMin, p.ts);
        if (cur.tsSeq.length < 12) { cur.tsSeq.push(p.ts); cur.dtSeq.push(p.dt); cur.lastDtSeq.push(p.p?.lastDt ?? null); cur.nSeq.push(p.p?.n ?? 0); }
      } else close();
    }
    close();
    const real = wins.filter((w) => w.tsMin < 0.9);
    const slowEmits = emit.filter((e) => e.n === "slowMo");
    const out = {
      note: "三连杀慢动作取证。speed=4（局内时间倍率）+ wave9 怪阵，逼出 kill() 的 killChain>=2 分支。win.tsSeq 是慢动作窗内逐帧 ctx.timeScale()，win.lastDtSeq 是同帧 fx.step 真正吃到的 dt —— R3 修完 world.js 之后 lastDt 应当跟着 ts 一起掉到 0.55×帧长（修之前恒为 1.0×帧长）。",
      speed: 4, viewport: await s.evalJson("({w:innerWidth,h:innerHeight,dpr:devicePixelRatio})"),
      slowMoEmits: slowEmits, slowMoWindowCount: real.length, windows: real.slice(0, 10), allWindows: wins.length,
      tripleKillSlowMo: t55,
      allTimeWindows: tWins.map((w) => ({ from: w.from, to: w.to, spanMs: +(w.to - w.from).toFixed(1), tsMin: +w.tsMin.toFixed(3), samples: w.samples.length })),
      tsAxisNote: "ts 轴用 setInterval(4ms) 独立采样（与渲染帧率无关）。每个采样点记 ts=ctx.timeScale() 与 lastDt=fx.step 上一帧吃到的 dt。dtRatio=lastDt/0.05（0.05 是 main.js 的 real 上限）用来核对 lastDt 是否等于 min(0.05,帧长)×ts。",
      kills: probe.reduce((m, p) => Math.max(m, p.kills | 0), 0), consoleErrors: errs.length, errorList: errs.slice(0, 5),
      probeTail: probe.slice(-600), tsSamples: tsSamples.slice(0, 4000),
    };
    writeFileSync(resolve(HERE, "slowmo3.json"), JSON.stringify(out, null, 2));
    for (const w of real.slice(0, 4)) console.log(`[kill3] rAF win frames=${w.frames} span=${(w.to - w.from).toFixed(0)}ms tsMin=${w.tsMin} ts=[${w.tsSeq.map((x) => x.toFixed(2)).join(",")}] lastDt=[${w.lastDtSeq.map((x) => Number(x).toFixed(4)).join(",")}] frameDt=[${w.dtSeq.map((x) => x.toFixed(0)).join(",")}]`);
    for (const k of t55.slice(0, 4)) console.log(`[kill3] 0.55x win emitT=${k.emitT} dur=${k.dur} win=[${k.windowFrom},${k.windowTo}] tsMin=${k.tsMin} ts=[${k.samples.map((s) => s.ts.toFixed(2)).join(",")}]`);
    console.log("[kill3] slowMo emits:", slowEmits.length, "0.55x windows:", t55.length, "rAF windows:", real.length, "errors:", errs.length, "kills:", out.kills);
    return t55.length > 0 && errs.length === 0;
  } catch (e) { console.error("[kill3] run failed:", String(e && e.stack || e).slice(0, 1200)); return false; }
  finally { await s.close().catch(() => {}); }
}
main().then((r) => process.exit(r ? 0 : 1)).catch((e) => { console.error("[kill3] fatal:", e); process.exit(1); });


