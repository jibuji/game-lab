#!/usr/bin/env node
// P4-R3 · 真·对局命中峰值连拍（靶子①③④ 的主证据）
//
// 关键取舍：R2 用 `state.speed=0.02` 拉长对局，但那只慢**游戏逻辑**（R.t）——
//   tween（跳字弹出）与 fx（粒子）在 R2 的 world.js 里都吃未缩放的 real，
//   于是慢放对它们无效，普通截图还是抓不到爆点。
// R3 改用 **ctx.emit("slowMo",{scale,..})**：它把 ctx.timeScale() 拉低，
//   main.js 的 dt = real*timeScale 同时喂给 update / stepTweens /（R3 修好后）fx.step，
//   于是**粒子、冲击环、跳字、世界一起被拉长 50 倍**，普通截图（往返 100-300ms）才够得着爆点。
//   —— 这份脚本能拍到峰值，本身就是 world.js 那一行 timeScale 修好了的直接证据。
//
// 产出：
//   burst/zoom-hit-NN.png  命中点特写（clip 520x330 @2.4x）
//   burst/hit-NN.png       同帧全图
//   burst/manifest.json    逐帧状态 + **像素统计**（自解码 PNG）+ 峰值帧排名 + emit 事件
//   burst/errors.json      控制台报错
// 峰值帧不靠文件名猜：按 flash(白)+金橙+品红 的合计像素数（heat）排序取第一。
import { mkdirSync, writeFileSync, readFileSync, rmSync, readdirSync } from "node:fs";
import { dirname, resolve, relative } from "node:path";
import { fileURLToPath } from "node:url";
import { openSession, sleep, decodePng, frameStats, classify } from "./_lib.mjs";

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(HERE, "../../..");
const URL = "http://localhost:5173/";
const OUT = resolve(HERE, "burst");
mkdirSync(OUT, { recursive: true });
const rel = (p) => relative(ROOT, p).replaceAll("\\", "/");
const readdirSyncSafe = (d) => { try { return readdirSync(d); } catch { return []; } };
const SCALE = Number(process.env.P4_SCALE || 0.05);  // slowMo 倍率（20 倍慢放：0.9s 局内的金币寿命铺成 ~18s 墙钟）
const HOLD = Number(process.env.P4_HOLD || 25);        // 慢动作持续墙钟秒
const POST = Number(process.env.P4_POST || 22);        // 命中后连拍张数
const FULL = Number(process.env.P4_FULL || 8);         // 其中抓整帧的张数（整帧用来判视觉权重，不需要每帧都抓）
const WARM = Number(process.env.P4_WARM || 0);         // 命中前预拍

const INJECT = `(() => {  if (!window.__bh) return -1;
  const ctx = window.__bh.ctx;
  window.__ev = [];
  const orig = ctx.emit.bind(ctx);
  ctx.emit = (n, p) => { if (['hitstop','slowMo','screenShake','shockwave','screenFlash','fx','uiEvent'].includes(n)) window.__ev.push({ n, t: Math.round(performance.now()), dur: p?.duration ?? null, scale: p?.scale ?? null, intensity: p?.intensity ?? null, name: p?.name ?? null, pos: p?.position ? [+p.position.x.toFixed(2), +p.position.z.toFixed(2)] : null, kind: (p?.script||'').split('\\n')[0]||null }); return orig(n, p); };
  return 1;
})()`;

async function main() {
  let last = "";
  for (let a = 1; a <= 7; a++) {
    try { if (await run()) return true; last = "validation failed"; }
    catch (e) { last = String(e && e.stack || e).slice(0, 1800); console.error(`[burst] attempt ${a} threw`); }
    console.error(`[burst] attempt ${a} last error:`, last);
  }
  console.error("[burst] FATAL:", last);
  process.exit(1);
}

async function run() {
  // 每次尝试前清空产出：失败尝试的残帧绝不能混进下一轮的证据（上一轮就被 37/38/42 污染过排名）
  for (const f of readdirSyncSafe(OUT)) if (/^(zoom-)?hit-\d+\.png$/.test(f)) rmSync(resolve(OUT, f), { force: true });
  const s = await openSession(URL);
  const frames = [];
  // 并行 agent 改文件会让 Vite 整页 reload（performance.now() 归零、__bh 重建、ctx 换新）。
  // 一旦发生，本轮的 ctx 记账与 emit 日志全部作废 —— 立刻判废重来，绝不拿半份证据当完整证据。
  let lastMs = -1;
  const guard = async () => {
    const v = await s.evalJson("(() => ({ ms: Math.round(performance.now()), bh: !!(window.__bh && window.__p4ready !== undefined ? window.__bh : window.__bh), ev: (window.__ev||[]).length }))()").catch(() => null);
    if (!v) throw new Error("RELOAD: page gone");
    if (v.ms < lastMs) throw new Error("RELOAD: performance.now() went backwards " + lastMs + " -> " + v.ms);
    lastMs = v.ms;
    return v;
  };
  try {
    await s.waitFor("!!(window.__bh && window.__bh.ready)");
    await s.evalJson("__bh.startLevel(1)");
    await s.evalJson("__bh.setSpeed(1)");
    await s.evalJson("__bh.forceWave(1)");
    await sleep(900);
    await s.evalJson(INJECT);
    const tgt = await s.evalJson("__bh.target()");
    if (!tgt) throw new Error("no monster");
    const sc = await s.evalJson(`(() => { const s = __bh.worldToScreen({x:${tgt.x}, y:1.1, z:${tgt.z}}); return {u:s.u, v:s.v, w:innerWidth, h:innerHeight}; })()`);
    const px = Math.round(sc.u * sc.w), py = Math.round(sc.v * sc.h);
    const clip = { x: Math.max(0, Math.min(sc.w - 520, px - 260)), y: Math.max(0, Math.min(sc.h - 330, py - 250)), width: 520, height: 330, scale: 2.4 };
    console.log("[burst] target", JSON.stringify(tgt), "clip", JSON.stringify(clip));

    // 先把整局拉慢（慢的是 dt，不是 R.t 的倍率），再瞄准发射。
    // 慢放 16 倍时球飞 1s 局内 = 16s 墙钟，所以 keepSlow 必须在等待命中期间反复续杯，
    // 否则慢动作在球飞到之前就到期（ts 回到 1，拍到的还是「粒子早飞完」的帧）。
    const keepSlow = () => s.evalJson(`__bh.ctx.emit('slowMo', {scale:${SCALE}, duration:${HOLD}})`);
    await keepSlow();
    await sleep(300);
    await s.evalJson(`__bh.aimTo({x:${tgt.x},z:${tgt.z}})`);
    await keepSlow();
    await s.evalJson("__bh.fire()");

    // 每帧只抓特写，整帧只抓前 8 张。抓帧循环里一行像素计算都不做：
    // 一次 snap 两次 captureScreenshot + 两次 PNG 自解码在这台共享机器上要 5-6 秒墙钟
    // （折合 ts=0.12 下 0.6s 局内），粒子寿命 0.2-0.9s 会被整帧跨过去，根本拍不到过程。
    // 解码与峰值排名统一交给 _rank.mjs 事后做。
    const snap = async (i, withFull) => {
      const t0 = Date.now();
      const st = await s.evalJson("(() => { const s = __bh.state(); return { ts:+__bh.ctx.timeScale().toFixed(3), phase:s.phase, dmg:s.dmg, combo:s.combo, kills:s.kills, coins:s.coins, fly:s.flyingBalls, fx: window.__fx?__fx.stats():null, ms: Math.round(performance.now()) }; })()");
      const z = resolve(OUT, `zoom-hit-${String(i).padStart(2, "0")}.png`);
      const zb = await s.grab(z, clip);
      let fb = 0, f = null;
      if (withFull) { f = resolve(OUT, `hit-${String(i).padStart(2, "0")}.png`); fb = await s.grab(f, null); }
      frames.push({ i, state: st, zoom: rel(z), hit: f ? rel(f) : null, fullBytes: fb, zoomBytes: zb, snapMs: Date.now() - t0 });
      console.log(`[burst] ${String(i).padStart(2, "0")} ts=${st.ts} dmg=${st.dmg} kills=${st.kills} coins=${st.coins} fx=${JSON.stringify(st.fx)} snapMs=${Date.now() - t0}`);
      return st;
    };

    let i = 0, hitIdx = -1;
    const t0 = Date.now();
    while (hitIdx < 0 && Date.now() - t0 < 180000) {
      if (i % 12 === 0) { await keepSlow(); await guard(); }
      const st = await s.evalJson("(() => { const s = __bh.state(); return { dmg:s.dmg, kills:s.kills, phase:s.phase }; })()").catch((e) => { throw new Error("RELOAD: poll eval failed at i=" + i + ": " + String(e).slice(0, 120)); });
      if (st.dmg > 0 || st.kills > 0) { hitIdx = i; for (let k = 0; k < WARM; k++) await snap(i++, k < FULL); break; }
      if (++i > 4000) break;
      await sleep(25);
    }
    if (hitIdx < 0) throw new Error("no hit within 180s");
    for (let k = 0; k < POST; k++) { if (k > 0) { await keepSlow(); await guard(); } await snap(i++, k < FULL); }

    const evs = await s.evalJson("window.__ev");
    const errs = await s.evalJson("__bh.errors()");
    writeFileSync(resolve(OUT, "manifest.json"), JSON.stringify({
      note: `真·对局命中峰值连拍。用 ctx.emit('slowMo',{scale:${SCALE},duration:${HOLD}}) 把 dt 拉低 —— 世界/跳字/粒子/冲击环一起变慢（粒子变慢正是 world.js 里 fx.step(dt*ctx.timeScale()) 那一行的效果；R2 修之前慢放对粒子无效，峰值根本抓不到）。zoom-hit-NN=命中点 clip@2.4x，hit-NN=同帧全图（只抓前 ${FULL} 张）。像素统计与峰值排名见同目录 roi-rank.json（由 _rank.mjs 事后自解码 PNG 算出，heat=white+gold+magenta，只数接触点 ROI）。ts=ctx.timeScale()，fx=window.__fx.stats()。分类阈值沿用盲评 P4-r2 的同一把尺子。`,
      slowScale: SCALE, holdSec: HOLD, target: tgt, clip, hitSample: hitIdx, fullFrames: FULL,
      events: evs, frames,
    }, null, 2));
    writeFileSync(resolve(OUT, "errors.json"), JSON.stringify({ total: errs.length, list: errs }, null, 2));
    console.log(`[burst] frames=${frames.length} hitSample=${hitIdx} avgSnapMs=${Math.round(frames.reduce((a, f) => a + f.snapMs, 0) / Math.max(1, frames.length))} errors=${errs.length}`);
    return errs.length === 0 && frames.length >= 12;
  } catch (e) {
    const msg = String(e && e.message || e);
    if (!/RELOAD/.test(msg)) console.error("[burst] run failed:", String(e && e.stack || e).slice(0, 1500));
    else console.error("[burst] aborted:", msg);
    return false;
  } finally {
    await s.close().catch(() => {});
  }
}
main().then((r) => process.exit(r ? 0 : 1)).catch((e) => { console.error("[burst] fatal:", e); process.exit(1); });



