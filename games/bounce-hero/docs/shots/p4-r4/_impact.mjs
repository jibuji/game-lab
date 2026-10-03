#!/usr/bin/env node
// P4-R4 · 命中瞬间的「暖芯」与「粒子质量」取证（靶子①②的单变量 A/B）
//
// 为什么这么做：
//   R3 盲评的两条差评都指向**接触点**这一个位置，但整幅统计会被护栏黄柱 / 怪物黄血条 / 顶部黄条吃掉
//   （盲评 P4-r2 就栽在这上面）。所以这里只量接触点周围两个窗口：
//     win20 = 以接触点为中心、边长 **20 图上像素** 的窗口（任务书指定的暖核读数口径）
//     roi   = 200×150 图上像素的命中区（粒子连通块普查口径）
//
// A/B 怎么保证单变量：
//   两趟跑的是**同一份固定种子**（mulberry32 接管 Math.random 与 ctx.random）→ 同一盘面、同一发、
//   同一个接触点；control 趟只把 `__fx.burst` / `__fx.shock` 换成空函数，其余（怪物白闪、跳字、
//   顿帧、震屏）一字不改。于是 treatment−control 的逐像素差 = **fx 粒子+冲击环这一层**，
//   不是「这一帧 vs 上一帧」（那样会把球位移、怪物姿态一起算进来）。
//
// 怎么把命中那一帧**钉住**：
//   不用 state.speed（R3 §4.4：那只慢游戏逻辑，粒子照飞）。这里在 `ctx.emit("shockwave")`
//   的第一时间把 `ctx.hitUntil` 顶到 60 秒后 —— ctx.timeScale() 于是恒为 0，fx.step(0)，
//   粒子停在 age=0，也就是**玩家在撞击那一帧真正看到的那张图**（R3 §1.5 同一件事的两半）。
//   之后再用 `__fx.step(0.012)` 手动步进 2 次拿「暖核接管后」的第二张，两趟步进量完全相同。
//
// 产出：
//   impact/<tag>-A0.png / -A1.png   处理组：命中帧 / 再步进 2 帧（dpr 1，1600×900）
//   impact/<tag>-C0.png / -C1.png   对照组：同位置同帧，但 fx 层被摘掉
//   impact/<tag>.json               窗口统计 + 连通块普查 + 控制台报错
import { mkdirSync, writeFileSync, readFileSync, readdirSync, rmSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { openSession, sleep, decodePng, classify } from "./_lib.mjs";

const HERE = dirname(fileURLToPath(import.meta.url));
const URL = "http://localhost:5173/";
const OUT = resolve(HERE, "impact");
const TAG = process.argv[2] || "x";
const MODE = process.argv[3] === "control" ? "control" : process.argv[3] === "bench" ? "bench" : "fx";   // control = 摘掉 fx 层
const VW = 1600, VH = 900, DSF = 1;                              // 固定取景，dsf=1 让「图上像素 = CSS px」
const WIN = 20, ROI_W = 200, ROI_H = 150, STEP_DT = 0.012, STEPS = 2;
const NONUM = process.env.P4_NONUM !== "0";   // 掐掉 "num" 跳字（见 runPassOnce 里的说明）；P4_NONUM=0 保留

// bench 模式用的固定世界点 = 真·对局那一趟实测到的接触点（impact/*.json 的 contact）
const BENCH_POINT = [-0.96, 0.35, -4.08];
const BENCH_AGES = [36, 36, 40, 60];   // 在 24ms 之后再逐档推进的毫秒数（合计到 ~200ms）
// 与 scripts/game.js 逐字一致的两份生产脚本（POP_GREEN / SPARK）。改那边必须改这里。
const SPARK_TEXT = `fx
pop spark burst=12..16 life=.2..0.34 v=<%n|0,0,1>*(4..6.5)+sdir()*(1.2..2) size=.1..0.17 spin=-7..7 acc=drag(2) col=<1,.66,.12>><.72,.36,.05> a=1>0 rot=$age*$spin r=sprite(ember,alpha)
pop bolt burst=6..8 life=.25..0.42 v=sdir()*(2.5..4.5)+up(1) size=.08..0.13 acc=drag(2) col=<1,.78,.28>><.85,.45,.08> a=.95>0 r=sprite(soft-disc,alpha)
pop streak burst=4..6 life=.12..0.18 v=sdir()*(7..10) size=.07..0.11 acc=drag(2) col=<.4,.48,.62> a=.85>0 r=sprite(ember,alpha,velocity,.02)
pop chip burst=4..6 life=.25..0.4 v=<%n|0,0,1>*(1.5..3)+sdir()*(1..2)+up(1.5) size=.08..0.13 spin=-9..9 acc=grav()*1.4+drag(.8) col=<%c|.42,.78,.32> a=1>0 rot=$age*$spin r=sprite(chip,alpha)
pop shard burst=7..10 life=.3..0.52 v=<%n|0,0,1>*(2.2..4.4)+sdir()*(1.4..3.2)+up(1.2..2.6) size=.1..0.16 spin=-15..15 acc=grav()*1.7+drag(.7) col=<1,.74,.22>><.7,.32,.05> a=1>0 rot=$age*$spin r=sprite(shard,alpha)
pop dust burst=4..6 life=.45..0.8 v=sdir()*(.5..1.2)+up(.35..1) size=.22..0.4 acc=drag(2.1)+buoy(.22) sz=$size*(.55>1.55) col=<.74,.64,.5> a=.32>0 r=sprite(smoke-puff,alpha)
pop heat burst=1 life=.17 size=.58 sz=$size*(.7>1.15) col=<1,.46,.05>><(.92,.22,.02)> a=1>0 r=sprite(heat-core,alpha)
pop core burst=6..8 life=.14..0.24 v=sdir()*(2..3.5)+up(1) size=.06..0.1 acc=drag(2.5) col=hdr(5.6,3.1,.85)>hdr(2.6,1.1,.18) a=1>0 r=sprite(ember,add,velocity,.02)
pop ring burst=1 life=.17 size=1.5 sz=$size*(.35>1) col=hdr(3.4,1.7,.5) a=.9>0 r=sprite(ring,add)
pop ring2 burst=1 life=.1 size=1.05 sz=$size*(.5>1.15) col=hdr(5,2.5,.55) a=1>0 r=sprite(ring,add)
pop pin burst=1 life=.07 size=1.5 sz=$size*(.3>1.25) col=hdr(5.5,2.7,.6) a=1>0 r=sprite(ring,add)
pop flash burst=1 life=.1 size=.42 sz=$size*(.7>1.4) col=hdr(4.6,4,2.9) a=1>0 rot=0..6.28 r=sprite(star,add)`;
const POP_TEXT = `fx
pop chunks burst=22..30 life=.45..0.8 v=sdir()*(2.5..5)+up(2..3.5) size=.12..0.24 spin=-8..8 acc=grav()*1.6+drag(.6) col=<.45,.9,.35>><.25,.6,.2> a=1>.7:1>0 sz=$size rot=$age*$spin floor=bounce(.35) r=sprite(soft-disc,alpha)
pop shards burst=9..13 life=.4..0.75 v=sdir()*(2.5..5)+up(1.4..3.2) size=.11..0.19 spin=-13..13 acc=grav()*1.8+drag(.6) col=hdr(3.2,1.6,.45)>hdr(1.2,.42,.08) a=1>0 rot=$age*$spin floor=bounce(.3) r=sprite(shard,add)
pop dust burst=6..9 life=.55..1 v=sdir()*(.4..1.1)+up(.3..0.9) size=.3..0.52 acc=drag(2.2)+buoy(.2) sz=$size*(.5>1.75) col=<.66,.56,.46> a=.3>0 r=sprite(smoke-puff,alpha)
pop heat burst=1 life=.2 size=.72 sz=$size*(.7>1.2) col=<1,.46,.05>><(.92,.22,.02)> a=1>0 r=sprite(heat-core,alpha)
pop flash burst=1 life=.16 size=.7 sz=$size*(.35>1.25) col=hdr(5.5,3.6,1.6) a=.95>0 rot=0..6.28 r=sprite(star,add)
pop ring burst=1 life=.3 size=2.2 sz=$size*(.25>1) col=hdr(3,1.5,.35) a=.8>0 r=sprite(ring,add)
pop smoke burst=4 life=.5..0.8 v=sdir()*(.6..1.2)+up(.5) size=.3..0.44 acc=drag(2) sz=$size*(.6>1.6) col=<.95,.97,1> a=.3>0 r=sprite(smoke-puff,alpha)`;

// bench 模式的注入：没有球、没有逐帧 RNG 消耗，粒子序列只由种子决定
const INJECT2 = `(() => {
  const c = window.__bh.ctx;
  let seed = 0x1a2b3c4d;
  const rnd = () => { seed = (seed + 0x6D2B79F5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  Math.random = rnd; c.random = rnd;
  window.__bench = { frozen: 0, cp: null };
  window.__reseed = () => { seed = 0x1a2b3c4d; };
  ${NONUM ? 'const os = c.spawn.bind(c); c.spawn = (sp) => (sp && sp.tags && sp.tags.indexOf("num") >= 0 ? "skipped-num" : os(sp));' : ""}
  const orig = c.emit.bind(c);
  c.emit = (n, p) => {
    if (n === 'flash' && p && p.target) return orig(n, { ...p, duration: 60 });
    if (n === 'screenShake' || n === 'cameraPunch' || n === 'screenFlash') return undefined;
    return orig(n, p);
  };
  /*STUB*/
  return 1; })()`;

// ---------- 页面注入：固定种子 + 命中即冻 + (control) 摘掉 fx 层 ----------
// （实际注入写在 runPass 里，因为要按趟切换 fx 开关）

// ---------- 颜色统计 ----------
function rgb2hsv(r, g, b) {
  r /= 255; g /= 255; b /= 255;
  const mx = Math.max(r, g, b), mn = Math.min(r, g, b), d = mx - mn;
  let h = 0;
  if (d > 1e-6) {
    if (mx === r) h = 60 * (((g - b) / d) % 6);
    else if (mx === g) h = 60 * ((b - r) / d + 2);
    else h = 60 * ((r - g) / d + 4);
    if (h < 0) h += 360;
  }
  return [h, mx <= 1e-6 ? 0 : d / mx, mx];
}
const isWarm = (h, s, v) => v >= 0.5 && s >= 0.15 && h >= 12 && h <= 55;

/**
 * 中心 win×win 窗口的统计。
 *  - 全窗：400 个像素的均值（含背景，所以会被地砖/怪物本体拉偏）
 *  - 仅 fx 变过的像素（|A-C| 最大通道差 >= dThr）：**这一层就是 fx 粒子+冲击环本身**，
 *    它的色相/饱和度才是「暖芯」的可信读数（怪物白闪、地砖、金币不在里面）。
 * 暖像素判据：V>=0.5 && S>=0.15 && 12°<=H<=55°（琥珀到金橙）。
 */
function windowStats(img, cx, cy, win, imgB, dThr) {
  const x0 = Math.round(cx - win / 2), y0 = Math.round(cy - win / 2);
  const n = win * win;
  const acc = () => ({ sr: 0, sg: 0, sb: 0, n: 0, nHot: 0, hHot: 0, sHot: 0, nWarm: 0, cls: {} });
  const all = acc(), dly = acc();
  for (let dy = 0; dy < win; dy++) for (let dx = 0; dx < win; dx++) {
    const X = x0 + dx, Y = y0 + dy;
    if (X < 0 || Y < 0 || X >= img.w || Y >= img.h) continue;
    const o = (Y * img.w + X) * img.ch;
    const r = img.data[o], g = img.data[o + 1], b = img.data[o + 2];
    let d = 255;
    if (imgB) {
      d = Math.max(Math.abs(r - imgB.data[o]), Math.abs(g - imgB.data[o + 1]), Math.abs(b - imgB.data[o + 2]));
      if (d < dThr) d = -1;
    }
    for (const A of imgB ? [all, d >= 0 ? dly : null].filter(Boolean) : [all]) {
      A.sr += r; A.sg += g; A.sb += b; A.n++;
      const [h, s, v] = rgb2hsv(r, g, b);
      if (v >= 0.5) { A.nHot++; A.hHot += h * s; A.sHot += s; if (isWarm(h, s, v)) A.nWarm++; }
      const k = classify([r, g, b]); A.cls[k] = (A.cls[k] || 0) + 1;
    }
  }
  const one = (A, denom) => {
    if (!A.n) return null;
    const m = [A.sr / A.n, A.sg / A.n, A.sb / A.n];
    const [h, s, v] = rgb2hsv(m[0], m[1], m[2]);
    return {
      px: A.n, pxFrac: +(A.n / denom).toFixed(3),
      meanRGB: m.map((q) => +q.toFixed(1)),
      meanHSV: [h, s, v].map((q) => +q.toFixed(3)),
      hotPx: A.nHot,
      meanHueWarmW: A.nHot ? +(A.hHot / A.sHot).toFixed(1) : null,   // 亮像素上按饱和度加权的平均色相
      meanSatHot: A.nHot ? +(A.sHot / A.nHot).toFixed(3) : null,
      warmPx: A.nWarm,
      warmFrac: +(A.nWarm / denom).toFixed(3),
      classifyTop: A.cls,
    };
  };
  return { win, x0, y0, all: one(all, n), fxOnly: one(dly, n) };
}


/** 连通块普查（8 邻接）：掩码 = |treatment-control| 逐通道最大差 >= Δ 阈值 */
function components(a, b, thr) {
  const W = a.w, H = a.h, seen = new Uint8Array(W * H);
  const mask = new Uint8Array(W * H);
  for (let i = 0; i < W * H; i++) {
    const o = i * a.ch;
    const d = Math.max(Math.abs(a.data[o] - b.data[o]), Math.abs(a.data[o + 1] - b.data[o + 1]), Math.abs(a.data[o + 2] - b.data[o + 2]));
    if (d >= thr) mask[i] = 1;
  }
  const comps = [];
  const stack = [];
  for (let i = 0; i < W * H; i++) {
    if (!mask[i] || seen[i]) continue;
    let area = 0, bx0 = 1e9, bx1 = -1, by0 = 1e9, by1 = -1, sr = 0, sg = 0, sb = 0, dmax = 0;
    stack.length = 0; stack.push(i); seen[i] = 1;
    while (stack.length) {
      const j = stack.pop();
      const x = j % W, y = (j / W) | 0;
      area++; bx0 = Math.min(bx0, x); bx1 = Math.max(bx1, x); by0 = Math.min(by0, y); by1 = Math.max(by1, y);
      const o = j * a.ch;
      sr += a.data[o]; sg += a.data[o + 1]; sb += a.data[o + 2];
      dmax = Math.max(dmax, Math.max(Math.abs(a.data[o] - b.data[o]), Math.abs(a.data[o + 1] - b.data[o + 1]), Math.abs(a.data[o + 2] - b.data[o + 2])));
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
        if (!dx && !dy) continue;
        const X = x + dx, Y = y + dy;
        if (X < 0 || Y < 0 || X >= W || Y >= H) continue;
        const k = Y * W + X;
        if (mask[k] && !seen[k]) { seen[k] = 1; stack.push(k); }
      }
    }
    const mr = sr / area, mg = sg / area, mb = sb / area;
    const [h, s, v] = rgb2hsv(mr, mg, mb);
    comps.push({ area, bbox: [bx0, by0, bx1 - bx0 + 1, by1 - by0 + 1], meanRGB: [mr, mg, mb].map((q) => +q.toFixed(0)), hue: +h.toFixed(0), sat: +s.toFixed(2), val: +v.toFixed(2), dmax, cls: classify([mr, mg, mb]) });
  }
  comps.sort((p, q) => q.area - p.area);
  const areas = comps.map((c) => c.area);
  const band = (lo, hi) => {
    const inb = comps.filter((c) => c.area >= lo && (hi ? c.area < hi : true));
    return { n: inb.length, px: inb.reduce((a, c) => a + c.area, 0), warm: inb.filter((c) => isWarm(c.hue, c.sat, c.val)).length, gold: inb.filter((c) => c.cls === "gold").length, white: inb.filter((c) => c.cls === "white").length };
  };
  return {
    totalComponents: comps.length,
    componentsGe3px: areas.filter((a) => a >= 3).length,
    componentsGe6px: areas.filter((a) => a >= 6).length,
    componentsGe12px: areas.filter((a) => a >= 12).length,
    changedPx: areas.reduce((x, y) => x + y, 0),
    areaMedian: areas.length ? areas[areas.length >> 1] : 0,
    // 分档：3-11px = 「可数的火花」；12-39px = 碎屑/尘团；≥40px = 冲击核/环这类大件
    bands: { "3-11px": band(3, 12), "12-39px": band(12, 40), "40px+": band(40, 0) },
    top: comps.slice(0, 12),
  };
}

async function runPass(mode, tagSuffix) {
  // 并行 agent 改文件会让 Vite 整页 reload（__bh 重建、ctx 换新）——一次 reload 就把这趟作废，重来。
  let last = "";
  for (let a = 1; a <= 5; a++) {
    try { return await runPassOnce(mode, tagSuffix); }
    catch (e) { last = String(e && e.message || e); console.error(`[impact:${TAG}/${mode}] attempt ${a}: ${last.slice(0, 200)}`); }
  }
  throw new Error(`[impact:${TAG}/${mode}] 5 次尝试都失败: ${last}`);
}

async function runPassOnce(mode, tagSuffix) {
  const s = await openSession(URL);
  try {
    await s.bws.send("Emulation.setDeviceMetricsOverride", { width: VW, height: VH, deviceScaleFactor: DSF, mobile: false }, s.sid).catch(() => {});
    await s.waitFor("!!(window.__bh && window.__bh.ready)");
    await sleep(500);
    // 注入要在 startLevel 之前（种子必须先接管）。前两拍先确认页面没被 reload 掉。
    for (let k = 0; k < 5; k++) {
      const ok = await s.evalJson("!!(window.__bh && window.__bh.ready && window.__bh.ctx)").catch(() => false);
      if (ok) break;
      if (k === 4) throw new Error("page keeps reloading (no __bh)");
      await sleep(600);
    }
    await s.evalJson(INJECT2.replace("/*STUB*/", mode === "control" ? "if (window.__fx) { window.__fx.burst = () => {}; window.__fx.shock = () => {}; }" : "").replace("const c = window.__bh.ctx;", "if (!window.__bh || !window.__bh.ctx) return 'no ctx'; const c = window.__bh.ctx;"));
    await s.evalJson("__bh.startLevel(1)");
    await s.evalJson("__bh.setSpeed(1)");
    await s.evalJson("__bh.forceWave(1)");
    await sleep(1200);
    // ---- bench 模式：不开球，直接在固定世界点上打生产脚本 ----
    // 真·对局那一趟（fx 模式）的计数**不可复现**：球飞行途中每一帧的相机抖动都消耗 Math.random，
    // 固定种子锁得住盘面与接触点，锁不住粒子方向（实测同一份代码两次跑，3-11px 档 18 vs 2）。
    // bench 模式从一开始就冻住（于是 update(dt=0)、相机不抖、无逐帧 RNG 消耗），复位种子后
    // 手动 emit SPARK / POP_GREEN / shockwave —— 粒子序列只由种子决定，连拍两次必然一致。
    if (MODE === "bench") {
      const CP = BENCH_POINT;
      await s.evalJson(`(() => { const c = __bh.ctx; c.hitUntil = performance.now() + 60000; window.__bench.timer = setInterval(() => { c.hitUntil = performance.now() + 400; }, 10); return 1; })()`);
      const ts0 = await s.evalJson("+__bh.ctx.timeScale().toFixed(3)");
      if (ts0 !== 0) throw new Error("bench freeze did not hold: " + ts0);
      await s.evalJson("window.__reseed()");
      await s.evalJson(`(() => {
        const c = __bh.ctx, p = { x: ${CP[0]}, y: ${CP[1]}, z: ${CP[2]} };
        c.emit('fx', { position: p, script: ${JSON.stringify(SPARK_TEXT)} });
        c.emit('fx', { position: p, script: ${JSON.stringify(POP_TEXT)} });
        c.emit('shockwave', { position: p, speed: 9, thickness: 0.5, intensity: 0.26 });
        window.__bench.cp = p; window.__bench.frozen = 1;
        return 1; })()`);
      await sleep(320);
      const scr = await s.evalJson(`(() => { const s = __bh.worldToScreen({x:${CP[0]}, y:${CP[1]}, z:${CP[2]}}); return { u: s.u, v: s.v, w: innerWidth, h: innerHeight, dpr: devicePixelRatio, cp: {x:${CP[0]}, y:${CP[1]}, z:${CP[2]}} }; })()`);
      const cx = Math.round(scr.u * scr.w), cy = Math.round(scr.v * scr.h);
      const clip = { x: Math.max(0, Math.min(scr.w - ROI_W, cx - ROI_W / 2)), y: Math.max(0, Math.min(scr.h - ROI_H, cy - ROI_H / 2)), width: ROI_W, height: ROI_H, scale: 1 };
      const f0 = resolve(OUT, `${TAG}-${tagSuffix}0.png`);
      await s.grab(f0, clip);
      const pr0 = await s.evalJson("(() => ({ ts: +__bh.ctx.timeScale().toFixed(3), probe: window.__fx ? __fx.probe() : null, stats: window.__fx ? __fx.stats() : null }))()");
      await s.evalJson(`(() => { for (let i = 0; i < ${STEPS}; i++) window.__fx.step(${STEP_DT}); return 1; })()`);
      await sleep(220);
      const f1 = resolve(OUT, `${TAG}-${tagSuffix}1.png`);
      await s.grab(f1, clip);
      const pr1 = await s.evalJson("(() => ({ ts: +__bh.ctx.timeScale().toFixed(3), probe: window.__fx ? __fx.probe() : null, stats: window.__fx ? __fx.stats() : null }))()");
      // 再往后逐档采样：**age=0 时所有粒子完全同心，差分是一整块**（本轮实测 1 个连通块 / 2024px，
      // 3-11px 档为 0），「可数的火花」只有在 2-3 帧之后才散得开。要量质量必须量这个时刻。
      const extra = [];
      let age = STEPS * STEP_DT;
      for (const stepMs of BENCH_AGES) {
        await s.evalJson(`(() => { window.__fx.step(${stepMs / 1000}); return 1; })()`);
        age += stepMs / 1000;
        await sleep(200);
        const fe = resolve(OUT, `${TAG}-${tagSuffix}a${String(Math.round(age * 1000)).padStart(3, "0")}.png`);
        await s.grab(fe, clip);
        extra.push({ age: +age.toFixed(3), file: fe, img: readFileSync(fe) });
      }
      const errs = await s.evalJson("__bh.errors()");
      return { mode, img0: readFileSync(f0), img1: readFileSync(f1), extra, cp: scr.cp, center: [cx, cy], clip, viewport: [scr.w, scr.h], dpr: scr.dpr, state: { bench: true, combo: 0, kills: 0, dmg: 0 }, pr0, pr1, errs };
    }
    const tgt = await s.evalJson("__bh.target()");
    if (!tgt) throw new Error("no monster on board");
    await s.evalJson(`__bh.aimTo({x:${tgt.x},z:${tgt.z}})`);
    // 开火前把 RNG 复位到同一个种子：盘面在 startLevel 时已经建好（两趟一致），
    // 复位之后这一发用到的随机数（暴击判定、伤害浮动、粒子方向）也逐个一致。
    await s.evalJson("window.__reseed()");
    await s.evalJson("__bh.fire()");
    // 等命中被钉住
    let st = null;
    for (let i = 0; i < 900; i++) {
      st = await s.evalJson("(() => { const b = window.__bench; return { frozen: b.frozen, cp: b.cp, ts: +__bh.ctx.timeScale().toFixed(3), probe: window.__fx ? __fx.probe() : null, state: (() => { const g = __bh.state(); return { dmg: g.dmg, kills: g.kills, combo: g.combo, phase: g.phase }; })() }; })()");
      if (st.frozen) break;
      await sleep(25);
    }
    if (!st || !st.frozen) throw new Error("no hit within 22s");
    // 让 render 至少跑一帧把 burst 消化掉（冻结期间 dt=0，粒子停在 age=0）
    await sleep(300);
    const ts0 = await s.evalJson("+__bh.ctx.timeScale().toFixed(3)");
    if (ts0 !== 0) throw new Error("freeze did not hold: timeScale=" + ts0);
    const cp = await s.evalJson("window.__bench.cp");
    const scr = await s.evalJson(`(() => { const s = __bh.worldToScreen({x:${cp.x}, y:${cp.y}, z:${cp.z}}); return { u: s.u, v: s.v, w: innerWidth, h: innerHeight, dpr: devicePixelRatio, cp: {x:${cp.x}, y:${cp.y}, z:${cp.z}} }; })()`);
    const cx = Math.round(scr.u * scr.w), cy = Math.round(scr.v * scr.h);
    // ROI 裁剪：以接触点为中心 200×150（dsf=1 出图 ⇒ 图上像素 = CSS 像素）
    const rx = Math.max(0, Math.min(scr.w - ROI_W, cx - ROI_W / 2)), ry = Math.max(0, Math.min(scr.h - ROI_H, cy - ROI_H / 2));
    const clip = { x: rx, y: ry, width: ROI_W, height: ROI_H, scale: 1 };
    const f0 = resolve(OUT, `${TAG}-${tagSuffix}0.png`);
    await s.grab(f0, clip);
    const pr0 = await s.evalJson("(() => ({ ts: +__bh.ctx.timeScale().toFixed(3), probe: window.__fx ? __fx.probe() : null, stats: window.__fx ? __fx.stats() : null, numObjs: (() => { let n = 0; for (const o of __bh.ctx.objects.values()) if (o.tags && o.tags.indexOf('num') >= 0) n++; return n; })(), dmg: __bh.state().dmg, objCount: __bh.ctx.objects.size }))()");
    // 手动步进 2 × 12ms（两趟完全相同）→ 暖芯接管后的那一帧
    await s.evalJson(`(() => { for (let i = 0; i < ${STEPS}; i++) window.__fx.step(${STEP_DT}); return 1; })()`);
    await sleep(220);
    const f1 = resolve(OUT, `${TAG}-${tagSuffix}1.png`);
    await s.grab(f1, clip);
    const pr1 = await s.evalJson("(() => ({ ts: +__bh.ctx.timeScale().toFixed(3), probe: window.__fx ? __fx.probe() : null, stats: window.__fx ? __fx.stats() : null }))()");
    const errs = await s.evalJson("__bh.errors()");
    return { mode, img0: readFileSync(f0), img1: readFileSync(f1), cp: scr.cp, center: [cx, cy], clip, viewport: [scr.w, scr.h], dpr: scr.dpr, state: st.state, pr0, pr1, errs };
  } finally {
    await s.close().catch(() => {});
  }
}

async function main() {
  mkdirSync(OUT, { recursive: true });
  for (const f of readdirSync(OUT)) if (f.startsWith(TAG + "-")) rmSync(resolve(OUT, f), { force: true });
  // 两趟都跑：A = 带 fx 层，C = 摘掉 fx 层。MODE 只是本次运行的标签（写进 JSON），不改变产出格式。
  const ck = await runPass("control", "C");
  const fx = await runPass("fx", "A");
  const A0 = decodePng(fx.img0), A1 = decodePng(fx.img1);
  const C0 = decodePng(ck.img0), C1 = decodePng(ck.img1);
  // 裁剪原点在两趟之间可能差 1px（浮点→整像素取整），对齐：以各自裁剪块左上为基准
  const [ax, ay] = fx.center, [cxr, cyr] = ck.center;
  if (ax !== cxr || ay !== cyr) throw new Error(`A/C 两趟接触点像素不一致 (${ax},${ay}) vs (${cxr},${cyr}) —— 固定种子失效，差分没有意义`);
  const lx = ax - fx.clip.x, ly = ay - fx.clip.y;   // 接触点在裁剪块内的局部坐标
  const res = {
    note: `P4-R4 靶子①②单变量 A/B。同一固定种子（mulberry32 接管 Math.random 与 ctx.random）两趟跑，
control 趟只把 __fx.burst/__fx.shock 换成空函数，其余（怪物白闪、跳字、顿帧、震屏）一字不改。
命中瞬间在 shockwave emit 里把 ctx.hitUntil 顶到未来并每 10ms 重挂（hitstop 处理器会把它夹回 120ms，
一次性设置无效），于是 ctx.timeScale() 恒 0、fx.step(0)、粒子停在 age=0 —— 正是撞击那一帧玩家看到的那张图；
之后 __fx.step(0.012) 手动步进 ${STEPS} 次拿第二帧（两趟步进量完全相同）。
怪物白闪按墙钟计时，抓图前早过期，且 A/C 亮灭时刻不同会在差分里留白斑 —— 故两趟同样把 flash 时长延到 60s，
差分里就只剩 fx 粒子+冲击环这一层。win20 = 以接触点为中心的 ${WIN}×${WIN} 图上像素窗口，
其中 fxOnly = 只统计 |A-C|≥24 的像素（这一层自己的色相/饱和度 = 「暖芯」读数）。
连通块 = |A-C| 逐通道最大差 ≥ 24 的 8 邻接块，范围 = 整块 ${ROI_W}×${ROI_H} ROI。`,
    tag: TAG, viewport: fx.viewport, dpr: fx.dpr, clip: fx.clip,
    contact: fx.cp, centerPx: { fx: [ax, ay], control: [cxr, cyr] }, centerLocal: [lx, ly],
    frames: {
      A0: { file: `impact/${TAG}-A0.png`, mode: "fx（age=0 撞击帧）", state: fx.state, probe: fx.pr0, win20: windowStats(A0, lx, ly, WIN, C0, 24), comp: components(A0, C0, 24) },
      A1: { file: `impact/${TAG}-A1.png`, mode: `fx（手动步进 ${STEPS}×${STEP_DT}s）`, probe: fx.pr1, win20: windowStats(A1, lx, ly, WIN, C1, 24), comp: components(A1, C1, 24) },
      C0: { file: `impact/${TAG}-C0.png`, mode: "control（无 fx 层）", win20: windowStats(C0, lx, ly, WIN, null, 24) },
      C1: { file: `impact/${TAG}-C1.png`, mode: `control（无 fx 层，步进后）`, win20: windowStats(C1, lx, ly, WIN, null, 24) },
    },
    consoleErrors: (fx.errs.length ? fx.errs : ck.errs).length,
    errorList: (fx.errs.length ? fx.errs : ck.errs).slice(0, 5),
  };
  if (MODE === "bench") {
    // 逐档年龄的连通块普查（改前/改后用同一份判据、同一串年龄）
    const ckExtra = (ck.extra || []).map((e, i) => ({ ...e, img: undefined }));
    res.ageCensus = [];
    for (let i = 0; i < Math.min(fx.extra?.length || 0, ck.extra?.length || 0); i++) {
      const A = decodePng(fx.extra[i].img), C = decodePng(ck.extra[i].img);
      res.ageCensus.push({ age: fx.extra[i].age, file: `impact/${fx.extra[i].file.split(/[\\/]/).pop()}`, comp: components(A, C, 24) });
      console.log(`  age=${(fx.extra[i].age * 1000).toFixed(0)}ms 连通块 总${res.ageCensus[i].comp.totalComponents} ≥3px ${res.ageCensus[i].comp.componentsGe3px} | 3-11px:${res.ageCensus[i].comp.bands["3-11px"].n}(暖${res.ageCensus[i].comp.bands["3-11px"].warm}) 12-39px:${res.ageCensus[i].comp.bands["12-39px"].n} 40px+:${res.ageCensus[i].comp.bands["40px+"].n} 变化像素${res.ageCensus[i].comp.changedPx}`);
    }
  }
  writeFileSync(resolve(OUT, `${TAG}.json`), JSON.stringify(res, null, 2));
  const A = res.frames.A0, A1f = res.frames.A1, C = res.frames.C0;
  console.log(`[impact:${TAG}] viewport=${fx.viewport} contact=(${fx.cp.x},${fx.cp.y},${fx.cp.z}) centerPx=(${ax},${ay}) 粒子=${JSON.stringify(fx.pr0.stats)} ts=${fx.pr0.ts}/${fx.pr1.ts}`);
  for (const [n, f] of [["A0 命中帧", A], ["A1 步进后", A1f], ["C0 对照", C]]) {
    const w = f.win20.all, q = f.win20.fxOnly;
    console.log(`  ${n.padEnd(9)} win20 全窗 HSV=${JSON.stringify(w.meanHSV)} 暖像素${w.warmPx}(${(w.warmFrac * 100).toFixed(0)}%)` +
      (q ? ` | fxOnly ${q.px}px HSV=${JSON.stringify(q.meanHSV)} 暖像素${q.warmPx}(${(q.warmFrac * 100).toFixed(0)}%) 色相(饱和度加权)=${q.meanHueWarmW}°` : ""));
  }
  for (const [n, f] of [["A0", A.comp], ["A1", A1f.comp]]) console.log(`  ${n} 连通块 总${f.totalComponents} ≥3px ${f.componentsGe3px} ≥6px ${f.componentsGe6px} 变化像素 ${f.changedPx} 中位面积 ${f.areaMedian} | 分档 3-11px:${f.bands["3-11px"].n}(暖${f.bands["3-11px"].warm}) 12-39px:${f.bands["12-39px"].n} 40px+:${f.bands["40px+"].n}`);
  console.log(`  状态一致？ A.dmg=${fx.state.dmg} C.dmg=${ck.state.dmg} A.combo=${fx.state.combo} C.combo=${ck.state.combo} 跳字已掐掉=${NONUM}`);
  console.log(`  errors=${res.consoleErrors}`);
  process.exit(res.consoleErrors === 0 ? 0 : 1);
}
main().catch((e) => { console.error("[impact] FATAL:", String(e && e.stack || e).slice(0, 1600)); process.exit(2); });
