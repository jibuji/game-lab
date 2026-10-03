#!/usr/bin/env node
// P4-R4 靶子③的死亡序列 + R3 遗留④金币扇形观感
//
// 冻结手法与 _impact.mjs 同一套（见那里的注释）：命中那一帧把 ctx.hitUntil 顶到未来并每 10ms 重挂，
// 于是 ctx.timeScale()≡0、主循环 update(dt=0) 什么也不做、fx.step(0) —— 场景完全静止。
// 静止之后要「往前走」时**手动步进**，两件事分别调：
//   __bh.ctx.tick(0.03)  → stepTweens：让 kill() 的 scale/roll/feetPosition.y 溶解 tween 走起来
//   __fx.step(0.03)       → 让碎片/尘土/金币粒子飞起来
// 为什么不靠 state.speed：那只慢游戏逻辑，粒子照飞（R3 §4.4）；不靠 slowMo：那是墙钟到期，
// 在这台共享机器上截图往返 1.3-6.8s，抓不住 0.17s 的溶解过程。
//
// 产出：
//   kill/death-NN.png   死亡溶解 5 帧（ROI 200×150）+ 每帧的 scale/roll/y 读数
//   kill/coin-NN.png    金币扇形 4 帧（每帧手动步进 60ms）
//   kill/<tag>.json     全部读数 + 控制台报错
import { mkdirSync, writeFileSync, readFileSync, readdirSync, rmSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { openSession, sleep, decodePng, classify } from "./_lib.mjs";
import { project } from "../../../scripts/lib/board.js";

const HERE = dirname(fileURLToPath(import.meta.url));
const URL = "http://localhost:5173/";
const OUT = resolve(HERE, "kill");
const TAG = process.argv[2] || "x";
const VW = 1600, VH = 900, DSF = 1, ROI_W = 200, ROI_H = 150;
const DEATH_TICKS = 5, TICK_DT = 0.03, COIN_STEPS = 4, COIN_DT = 0.06;

const INJECT = `(() => {
  const c = window.__bh.ctx;
  let seed = 0x51ed270b;
  const rnd = () => { seed = (seed + 0x6D2B79F5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  Math.random = rnd; c.random = rnd;
  window.__bench = { frozen: 0, cp: null, killAt: null, deadId: null, dead0: null, combo: 0 };
  window.__reseed = () => { seed = 0x51ed270b; };
  const orig = c.emit.bind(c);
  c.emit = (n, p) => {
    if (n === 'shockwave' && !window.__bench.frozen) {
      window.__bench.frozen = 1;
      window.__bench.cp = p && p.position ? { x: p.position.x, y: p.position.y, z: p.position.z } : null;
      c.hitUntil = performance.now() + 60000;
      window.__bench.timer = setInterval(() => { c.hitUntil = performance.now() + 400; }, 10);
    }
    if (n === 'flash' && p && p.target) return orig(n, { ...p, duration: 60 });
    if (n === 'screenShake' || n === 'cameraPunch' || n === 'screenFlash') return undefined;
    return orig(n, p);
  };
  return 1; })()`;

// 冻结后手动步进：tween 走 tick，粒子走 fx.step
const ADV = (n, dt) => `(() => { for (let i = 0; i < ${n}; i++) { __bh.ctx.tick(${dt}); if (window.__fx) window.__fx.step(${dt}); } return 1; })()`;

const READ = `(() => {
  const b = window.__bench, c = __bh.ctx;
  const victim = b.victimId ? c.objects.get(b.victimId) : null;
  return {
    frozen: b.frozen, cp: b.cp, ts: +c.timeScale().toFixed(3),
    victim: victim ? { id: b.victimId, scale: +Number(victim.scale).toFixed(3), roll: +(victim.rotation?.roll ?? 0).toFixed(1), y: +victim.feetPosition.y.toFixed(3) } : null,
    tweens: c._tweens.map((t) => ({ id: t.target && t.target.id, paths: t.tracks.map((x) => x.path), t: +t.t.toFixed(3), dur: t.dur })),
    fx: window.__fx ? window.__fx.stats() : null,
    state: (() => { const g = __bh.state(); return { dmg: g.dmg, kills: g.kills, combo: g.combo, coins: g.coins, phase: g.phase }; })(),
  };
})()`;

async function main() {
  mkdirSync(OUT, { recursive: true });
  for (const f of readdirSync(OUT)) if (f.startsWith(TAG + "-")) rmSync(resolve(OUT, f), { force: true });
  const s = await openSession(URL);
  let ok = false, fatal = false;
  const out = { note: `P4-R4 靶子③死亡序列 + R3 遗留④金币扇形。冻结：shockwave 落地那一帧把 ctx.hitUntil 顶到未来
并每 10ms 重挂（hitstop 处理器会把一次性设置夹回 120ms），主循环 update(dt=0)、fx.step(0)。
之后手动步进：ctx.tick(${TICK_DT})×N 走 kill() 的 scale/rotation.roll/feetPosition.y 溶解 tween，
__fx.step(${TICK_DT}) 走碎片/尘土/金币粒子。两趟读数都来自同一帧的同一份 tween。`, steps: [] };
  try {
    await s.bws.send("Emulation.setDeviceMetricsOverride", { width: VW, height: VH, deviceScaleFactor: DSF, mobile: false }, s.sid).catch(() => {});
    await s.waitFor("!!(window.__bh && window.__bh.ready)");
    await sleep(500);
    for (let k = 0; k < 6; k++) {
      if (await s.evalJson("!!(window.__bh && window.__bh.ready && window.__bh.ctx)").catch(() => false)) break;
      if (k === 5) throw new Error("page keeps reloading");
      await sleep(600);
    }
    await s.evalJson(INJECT);
    await s.evalJson("__bh.startLevel(1)");
    await s.evalJson("__bh.setSpeed(1)");
    await s.evalJson("__bh.forceWave(1)");
    await sleep(1200);
    const tgt = await s.evalJson("__bh.target()");
    if (!tgt) throw new Error("no monster");
    await s.evalJson(`__bh.aimTo({x:${tgt.x},z:${tgt.z}})`);
    await s.evalJson("window.__reseed()");
    await s.evalJson("__bh.fire()");
    // 等命中被钉住，并记下被打的那只怪（击杀目标）
    let st = null;
    for (let i = 0; i < 900; i++) {
      st = await s.evalJson("(() => { const b = window.__bench; if (b.frozen && !b.victimId) { const cp = b.cp; const ms = __bh.monsters(); let best = null, bd = 1e9; for (const m of ms) { const d = Math.hypot(m.x - cp.x, m.z - cp.z); if (d < bd) { bd = d; best = m; } } if (best) { b.victimId = best.id; b.victimDist = +bd.toFixed(2); } } return { frozen: b.frozen, kills: __bh.state().kills }; })()");
      if (st.frozen) break;
      await sleep(25);
    }
    if (!st || !st.frozen) throw new Error("no hit within 22s");
    await sleep(300);
    const ts0 = await s.evalJson("+__bh.ctx.timeScale().toFixed(3)");
    if (ts0 !== 0) throw new Error("freeze did not hold: " + ts0);
    const info = await s.evalJson(READ);
    const cp = info.cp;
    const scr = await s.evalJson(`(() => { const s = __bh.worldToScreen({x:${cp.x}, y:${cp.y}, z:${cp.z}}); return { u:s.u, v:s.v, w:innerWidth, h:innerHeight }; })()`);
    const cx = Math.round(scr.u * scr.w), cy = Math.round(scr.v * scr.h);
    const clip = { x: Math.max(0, Math.min(scr.w - ROI_W, cx - ROI_W / 2)), y: Math.max(0, Math.min(scr.h - ROI_H, cy - ROI_H / 2)), width: ROI_W, height: ROI_H, scale: 1 };
    const grab = async (name) => {
      const f = resolve(OUT, name);
      for (let a = 0; a < 3; a++) {           // 共享机器上 captureScreenshot 偶发 15s 超时，重试而不是丢一帧
        try { await s.grab(f, clip); break; } catch (e) { if (a === 2) throw e; await sleep(800); }
      }
      return decodePng(readFileSync(f));
    };

    // ---- A 死亡溶解胶片 ----
    for (let i = 0; i <= DEATH_TICKS; i++) {
      if (i > 0) await s.evalJson(ADV(1, TICK_DT));
      await sleep(140);
      const r = await s.evalJson(READ);
      const img = await grab(`${TAG}-death-0${i}.png`);
      out.steps.push({ kind: "death", i, tGame: +(i * TICK_DT).toFixed(3), file: `kill/${TAG}-death-0${i}.png`, read: r.victim, tweens: r.tweens, fx: r.fx, state: r.state, image: [img.w, img.h] });
      console.log(`  death-${i} t=${(i * TICK_DT).toFixed(2)}s scale=${r.victim ? r.victim.scale : "gone"} roll=${r.victim ? r.victim.roll : "-"} y=${r.victim ? r.victim.y : "-"} tween=${JSON.stringify((r.tweens || []).filter((t) => t.id === (r.victim && r.victim.id)))} 粒子=${JSON.stringify(r.fx)}`);
      if (!r.victim) break;
    }

    // ---- B 金币扇形：直接打生产脚本 POP_COIN（不改寿命、不改参数），手动步进 4×60ms ----
    // 真实 kill() 里金币是 at(R,0.05) 排程的，冻结时 R.t 不走所以永远等不到；这里手动补发同一份脚本。
    const POP_COIN_TEXT = `fx
pop coin burst=13..16 life=.6..0.9 grow=.05 v=up(3.4..5)+sdir()*(1.6..2.8) acc=grav()*1.7+drag(.5) rot=$age*$spin spin=-6..6 size=.15 floor=bounce(.42) col=<1,.66,.07>><(.8,.34,.03)> a=1>0 r=sprite(soft-disc,alpha,velocity,.03)
pop glint burst=6..8 life=.26..0.46 v=up(3..4.4)+sdir()*(1..2) acc=drag(1.4) size=.05..0.08 col=hdr(3.2,2.2,.5)>hdr(1.4,.7,.12) a=1>0 r=sprite(ember,add,velocity,.02)`;
    await s.evalJson(`(() => { __bh.ctx.emit('fx', { position: { x: ${cp.x}, y: 0.4, z: ${cp.z} }, script: ${JSON.stringify(POP_COIN_TEXT)} }); return 1; })()`);
    for (let i = 0; i <= COIN_STEPS; i++) {
      if (i > 0) await s.evalJson(`(() => { if (window.__fx) window.__fx.step(${COIN_DT}); return 1; })()`);
      await sleep(140);
      const r = await s.evalJson("(() => ({ fx: window.__fx ? __fx.stats() : null }))()");
      const img = await grab(`${TAG}-coin-0${i}.png`);
      // 金色连通块：走盲评同一把尺子（classify → gold），数 ≥3px 的块 = 「可数的金币」
      const gold = censusGold(img);
      out.steps.push({ kind: "coin", i, tGame: +(i * COIN_DT).toFixed(3), file: `kill/${TAG}-coin-0${i}.png`, fx: r.fx, gold, image: [img.w, img.h] });
      console.log(`  coin-${i} t=${(i * COIN_DT).toFixed(2)}s 金色块 总${gold.total} ≥3px ${gold.ge3} ≥6px ${gold.ge6} 金色像素${gold.px}`);
    }

    // ---- C 接触点的世界坐标复核（board.js 真投影，与 fx/shock 用的同一个）----
    out.contact = cp;
    out.errs = await s.evalJson("__bh.errors()");
    writeFileSync(resolve(OUT, `${TAG}.json`), JSON.stringify(out, null, 2));
    ok = out.errs.length === 0;
    console.log(`  errors=${out.errs.length}`);
  } catch (e) {
    console.error("[kill] FATAL:", String(e && e.stack || e).slice(0, 1500));
    writeFileSync(resolve(OUT, `${TAG}.json`), JSON.stringify({ ...out, fatal: String(e && e.stack || e).slice(0, 1200) }, null, 2));
    fatal = true;
  } finally {
    await s.close().catch(() => {});
  }
  process.exit(fatal ? 2 : ok ? 0 : 1);
}

/** 金色连通块普查（8 邻接，classify === 'gold'） */
function censusGold(img) {
  const W = img.w, H = img.h, seen = new Uint8Array(W * H);
  const mask = new Uint8Array(W * H);
  let px = 0;
  for (let i = 0; i < W * H; i++) {
    const o = i * img.ch;
    if (classify([img.data[o], img.data[o + 1], img.data[o + 2]]) === "gold") { mask[i] = 1; px++; }
  }
  const comps = [], stack = [];
  for (let i = 0; i < W * H; i++) {
    if (!mask[i] || seen[i]) continue;
    let area = 0; stack.length = 0; stack.push(i); seen[i] = 1;
    while (stack.length) {
      const j = stack.pop(); area++;
      const x = j % W, y = (j / W) | 0;
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
        const X = x + dx, Y = y + dy;
        if (X < 0 || Y < 0 || X >= W || Y >= H) continue;
        const k = Y * W + X;
        if (mask[k] && !seen[k]) { seen[k] = 1; stack.push(k); }
      }
    }
    comps.push(area);
  }
  comps.sort((a, b) => b - a);
  return { total: comps.length, ge3: comps.filter((a) => a >= 3).length, ge6: comps.filter((a) => a >= 6).length, px, top: comps.slice(0, 10) };
}
main();
