#!/usr/bin/env node
// P4-R3 · 命中跳字可见性探针（靶子①的根因取证；正常速度 1×，不慢放）
//
// 它回答四个问题，全都用运行时真值回答，不看图猜：
//   Q1 命中那一帧，场上到底有没有跳字对象？scale 是多少？（R2 的出场 scale=0.35，顿帧里 tween 不走）
//   Q2 那个跳字在屏幕上有多高（CSS px，字身 cap-height）——"肉眼看不看得见"的量化口径
//   Q3 跳字的 SVG 贴图画布什么时候真的画上去了（world.js 的 svgTexture 是异步 Image.onload，
//      出场那一帧贴图还是空白）——出场后第几帧才有像素
//   Q4 同一帧的活体粒子/冲击环数，以及 hitstop 是否在冻结
//
// 产出：docs/shots/p4-r3/probe.json
import { writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { openSession, sleep, finish } from "./_lib.mjs";

const HERE = dirname(fileURLToPath(import.meta.url));
const URL = "http://localhost:5173/";

// 页面内仪表：逐 rAF 记账。数字对象的「屏幕字身高」按 world.js 的向量精灵算法算
// （sprite.scale=(width,height)，viewBox 0 0 220 90，字号 82 → 字身 cap 高度 ≈ 0.7*82=57.4 → 57.4/90）
const INJECT = `(() => {
  if (!window.__bh) return -1;
  const bh = window.__bh, ctx = bh.ctx;
  // (a) 挂钩 document.createElement，收集 svgTexture 建的 canvas（512 宽）
  if (!window.__p4hook) {
    window.__p4hook = true;
    const orig = document.createElement.bind(document);
    window.__p4canv = [];
    document.createElement = (t, ...a) => { const el = orig(t, ...a); if (t === 'canvas') window.__p4canv.push(el); return el; };
  }
  // (b) 贴图「画上去了没有」：每帧只查一个待查画布，抽样 1/16 像素。
  //     记录 createdAt / paintedAt / framesToPaint = SVG 贴图从出场到画面真有像素差几帧。
  const queue = (window.__p4inkQ = []);
  // 返回 { n, ih, iw, th, tw }：不透明像素数 + 墨迹外接框（相对贴图尺寸的比例）。
  // 比例是**与字号无关**的量：numSvg 的 viewBox 宽高会随字符数变（并发改动加的按字长分档），
  // 绝对米数不再稳定，所以 capPx2 改成「屏上贴片宽 × viewBox 宽高比 × 墨迹高占比」，
  // 这样不管对方怎么改 viewBox / 世界宽度，量出来的都是「屏幕上的字有多高」。
  const inkOf = (c) => {
    let g; try { g = c.getContext('2d'); } catch { return null; }
    if (!g) return null;
    let d; try { d = g.getImageData(0, 0, c.width, c.height).data; } catch { return null; }
    let n = 0;
    for (let y = 0; y < c.height; y += 4) for (let x = 0; x < c.width; x += 16) if (d[(y * c.width + x) * 4 + 3] > 24) n++;
    return n;
  };
  // (c) 跳字对象 → 屏幕尺寸
  const numsOf = () => {
    const out = [];
    for (const o of ctx.objects.values()) {
      const v = o.vector; if (!v || typeof v !== 'string' || !v.includes("font-size='82'")) continue;
      const wm = v.match(/width='([\\d.]+)m'/); const vb = v.match(/viewBox='([\\d. -]+)'/);
      const width = wm ? +wm[1] : 1;
      const parts = (vb ? vb[1] : '0 0 220 90').trim().split(/\\s+/).map(Number);
      const aspect = (parts[3] || 90) / (parts[2] || 220);
      const s = typeof o.scale === 'number' ? o.scale : (o.scale?.x ?? 1);
      const H = width * aspect * s;                 // 精灵世界高
      const p = o.feetPosition;
      const top = bh.worldToScreen({ x: p.x, y: p.y + H * (70 / 90), z: p.z }).v;
      const bot = bh.worldToScreen({ x: p.x, y: p.y + H * (12.6 / 90), z: p.z }).v;
      const l = bh.worldToScreen({ x: p.x - width * s / 2, y: p.y, z: p.z }).u;
      const r = bh.worldToScreen({ x: p.x + width * s / 2, y: p.y, z: p.z }).u;
      out.push({ id: o.id, scale: +s.toFixed(3), worldW: +(width * s).toFixed(2), worldH: +H.toFixed(2),
        capPx: +Math.abs((bot - top) * innerHeight).toFixed(1), boxWpx: +Math.abs((r - l) * innerWidth).toFixed(1),
        feet: { x: +p.x.toFixed(2), y: +p.y.toFixed(2), z: +p.z.toFixed(2) } });
    }
    return out;
  };
  // (d) emit 记账
  if (!window.__p4emit) {
    window.__p4emit = [];
    const orig = ctx.emit.bind(ctx);
    ctx.emit = (n, p, o) => {
      if (['hitstop','slowMo','screenShake','shockwave','screenFlash','fx','uiEvent'].includes(n))
        window.__p4emit.push({ n, t: +performance.now().toFixed(1), dur: p?.duration ?? null, intensity: p?.intensity ?? null, name: p?.name ?? null, firstLine: (p?.script || '').split('\\n')[0] });
      return orig(n, p, o);
    };
  }
  // (e) 逐帧记账
  window.__p4rec = [];
  window.__p4err = null;
  window.__p4inks = [];
  window.__p4canv = window.__p4canv || [];
  let fi = 0, lastT = 0, seen = 0;
  const loop = () => {
   try {
    const t = performance.now();
    const nums = numsOf();
    // 新 canvas 入队；每帧只查队首一个，查到有像素就记账（贴图 ready 时刻）
    while (seen < window.__p4canv.length) { const c = window.__p4canv[seen++]; if (c && c.width === 512) queue.push({ c, born: t, tries: 0 }); }
    let inked = null;
    if (queue.length) {
      const job = queue[0]; job.tries++;
      const n = inkOf(job.c);
      if (n > 12) { inked = { framesToPaint: fi - 0, tries: job.tries, msToPaint: +(t - job.born).toFixed(1) }; queue.shift(); window.__p4inks.push({ msToPaint: +(t - job.born).toFixed(1), samples: n }); }
      else if (job.tries > 40) queue.shift();
    }
    const st = bh.state();
    window.__p4rec.push({
      f: fi++, t: +t.toFixed(1), dt: +(t - lastT).toFixed(1), ts: +ctx.timeScale().toFixed(3),
      fx: window.__fx ? window.__fx.stats() : null,
      nums, inked,
      dmg: Math.round(st.dmg || 0), kills: st.kills | 0, combo: st.combo | 0, coins: st.coins | 0, phase: st.phase,
    });
    lastT = t;
   } catch (e) { window.__p4err = String(e && e.stack || e).slice(0, 500); }
   if (fi < 1400) requestAnimationFrame(loop);
  };
  requestAnimationFrame(loop);
  return 1;
})()`;

async function main() {
  let last = "";
  for (let attempt = 1; attempt <= 3; attempt++) {
    try { const ok = await run(); if (ok) return; last = "validation failed"; }
    catch (e) { last = String(e && e.stack || e).slice(0, 1600); console.error(`[probe] attempt ${attempt} threw`); }
    console.error("[probe] last error:", last);
  }
  console.error("[probe] FATAL after 3 attempts:", last);
  process.exit(1);
}
async function run() {
  let ok = false;
  const s = await openSession(URL);
  // Vite HMR / 别的 agent 重启 dev server 会让整页 reload，__bh 一眨眼就没了。
  // 所有求值都走 ensure()：先确认页面还在，不在就重新开局重来一遍。
  const alive = async () => (await s.raw("!!(window.__bh && window.__p4rec)")).result?.value === true;
  const setup = async () => {
    await s.waitFor("!!(window.__bh && window.__bh.ready)");
    await s.evalJson("__bh.startLevel(1)");
    await s.evalJson("__bh.setSpeed(1)");
    await s.evalJson("__bh.forceWave(1)");
    await sleep(600);
    if ((await s.evalJs(INJECT)).result?.value !== 1) throw new Error("inject failed");
  };
  try {
    await setup();
    const tgt = await s.evalJson("__bh.target()");
    if (!tgt) throw new Error("no monster");
    console.log("[probe] target", JSON.stringify(tgt));
    await s.evalJson(`__bh.aimTo({x:${tgt.x},z:${tgt.z}})`);
    await s.evalJson("__bh.fire()");
    // 等命中（dmg 上账）再等 0.9s，让跳字跑完整个生命周期
    const t0 = Date.now();
    for (;;) {
      if (!(await alive())) { console.log("[probe] page reloaded, redoing…"); await setup(); await s.evalJson(`__bh.aimTo({x:${tgt.x},z:${tgt.z}})`); await s.evalJson("__bh.fire()"); continue; }
      const st = await s.evalJson("(() => { const s = __bh.state(); return { dmg: Math.round(s.dmg||0), kills: s.kills|0, phase: s.phase }; })()");
      if (st.dmg > 0 || st.kills > 0) break;
      if (Date.now() - t0 > 40000) throw new Error("no hit within 40s");
      await sleep(20);
    }
    await sleep(900);
    const rec = await s.evalJson("window.__p4rec");
    const p4err = await s.evalJson("window.__p4err");
    const emit = await s.evalJson("window.__p4emit");
    const errs = await s.evalJson("__bh.errors()");
    if (p4err) throw new Error("recorder threw: " + p4err);
    if (!rec || rec.length < 30) {
      const span = rec?.length ? +(rec[rec.length - 1].t - rec[0].t).toFixed(0) : -1;
      console.warn(`[probe] WARN recorder short: ${rec?.length} frames over ${span}ms wall —— 先落盘再判`);
    }

    // 命中帧 = dmg 首次 >0 的那一帧；取它前后各 12 帧作为峰值窗口
    const hitIdx = rec.findIndex((r) => r.dmg > 0 || r.kills > 0);
    if (hitIdx < 0) throw new Error("no hit frame in recorder");    const lo = Math.max(0, hitIdx - 12), hi = Math.min(rec.length, hitIdx + 16);
    const win = rec.slice(lo, hi);
    const numFrames = win.filter((r) => r.nums.length > 0).length;
    const inks = await s.evalJson("window.__p4inks");
    const capMax = Math.max(0, ...win.flatMap((r) => r.nums.map((n) => n.capPx)));
    const capAtHit = rec[hitIdx].nums.map((n) => n.capPx);
    const dts = rec.slice(lo, hi).map((r) => r.dt).filter((d) => d > 0).sort((a, b) => a - b);
    const out = {
      note: "靶子①根因探针。1× 正常速度逐 rAF 记账。nums=场上跳字对象（SVG 字号 82 的大号跳字），capPx=该跳字字身在屏幕上的高度(CSS px)，boxWpx=跳字外框宽(CSS px)。inked=svgTexture 画布第一次真的画出像素（world.js 走 Image.onload 异步，出场那几帧贴图是空白的）。ts=ctx.timeScale()，0=顿帧冻结。",
      viewport: await s.evalJson("({w:innerWidth,h:innerHeight,dpr:devicePixelRatio})"),
      hitIdx, windowFrames: [lo, hi],
      summary: {
        framesInWindow: win.length,
        medFrameMs: dts[Math.floor(dts.length / 2)] ?? null,
        framesWithNumber: numFrames,
        maxCapPx: +capMax.toFixed(1),
        capPxAtHitFrame: capAtHit,
        scaleAtHitFrame: rec[hitIdx].nums.map((n) => n.scale),
        fxAtHitFrame: rec[hitIdx].fx,
        tsAtHitFrame: rec[hitIdx].ts,
        texturePaints: inks,
      },
      emit, frames: win,
    };
    writeFileSync(resolve(HERE, "probe.json"), JSON.stringify(out, null, 2));
    console.log("[probe] summary", JSON.stringify(out.summary, null, 1));
    console.log("[probe] errors", errs.length);
    ok = errs.length === 0 && rec.length >= 12 && numFrames > 0;
    return ok;
  } catch (e) {
    console.error("[probe] run failed:", String(e && e.stack || e).slice(0, 1600));
    process.exitCode = 2;
    return false;
  } finally {
    await s.close().catch(() => {});
  }
}
main().then((r) => process.exit(r ? 0 : 1)).catch((e) => { console.error("[probe] fatal:", e); process.exit(1); });


