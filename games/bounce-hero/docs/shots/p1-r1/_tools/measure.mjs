#!/usr/bin/env node
// P1-R1 瞄准/弹道预览测量（builder 自用取证工具，走 __bh 真实输入路径）
// 用法：
//   node docs/shots/p1-r1/_tools/measure.mjs --exp probe            # 环境/对象探测
//   node docs/shots/p1-r1/_tools/measure.mjs --exp a --shots 12     # 预览 vs 实际飞行误差表
//   node docs/shots/p1-r1/_tools/measure.mjs --exp b                # 拖动时序/延迟/抖动 + 枪角
//   node docs/shots/p1-r1/_tools/measure.mjs --exp c                # 直点 vs 弹弓等价性 + 钳制
//   node docs/shots/p1-r1/_tools/measure.mjs --exp dragshots        # 拖动中截帧
// 输出 JSON 到 stdout（供日志引用），截图进 docs/shots/p1-r1/。
import { resolve, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { openTab, closeTab, evalJs, evalJson, waitFor, pollJson, sleep, screenshot, wake } from "../../../../tools/lib/cdp.mjs";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..", "..", "..", "..");
const URL = "http://localhost:5173/";

function arg(name, def) {
  const i = process.argv.indexOf("--" + name);
  return i > 0 ? process.argv[i + 1] : def;
}
const EXPS = (arg("exp", "probe")).split(",");
const N_SHOTS = +arg("shots", "12");

// ---------- 页面侧采样器：rAF 逐帧记 ring(目标圈)/前几个虚线点/枪管 roll ----------
function samplerSrc() {
  return `(() => {
    const B = __bh.board;
    const find = () => {
      const dots = [], objs = [...__bh.ctx.objects.values()];
      let ring = null, gun = null;
      for (const o of objs) {
        const pr = o.primitive;
        if (pr?.kind === "box" && pr.width === 0.14 && pr.depth === 0.35) dots.push(o);
        else if (pr?.kind === "torus" && pr.radius === 0.19 && o.material?.color === "#ffffff") ring = o;
        else if (o.sprite?.texture?.includes("value.e612f29")) gun = o;
      }
      return { dots, ring, gun };
    };
    const st = { on: true, samples: [], t0: performance.now(), find };
    const loop = () => {
      if (!st.on) return;
      const { dots, ring, gun } = st.cur || (st.cur = find());
      const s = { t: performance.now() - st.t0 };
      if (ring) s.ring = [+(+ring.feetPosition.x).toFixed(3), +(+ring.feetPosition.z).toFixed(3)];
      s.dots = dots.filter(d => d.visible !== false).slice(0, 4).map(d => [+(+d.feetPosition.x).toFixed(3), +(+d.feetPosition.z).toFixed(3)]);
      s.nvis = dots.filter(d => d.visible !== false).length;
      if (gun) s.roll = +(gun.rotation?.roll ?? 0).toFixed(2);
      st.samples.push(s);
      if (st.samples.length > 6000) st.samples.shift();
      requestAnimationFrame(loop);
    };
    requestAnimationFrame(loop);
    window.__p1 = st;
    return "sampler on";
  })()`;
}
const act = (tt, expr) => evalJson(tt, `(() => { ${expr}; return 'ok'; })()`); // pushInput 返回 undefined，JSON.stringify(undefined) 会让代理吐 '[object Object]'
const stopSampler = `(() => { if (window.__p1) __p1.on = false; return (window.__p1?.samples ?? []).length; })()`;

async function rescan(t) {
  // startLevel/newRun 会重建对象，采样器里的缓存要换新
  await evalJs(t, `(() => { if (window.__p1) __p1.cur = null; return "reset"; })()`);
}

// 挑最安全的卡（不影响弹道物理优先）：heal/vigor/strong/power/multi 排前，概率弹种类排最后
const SAFE_CARDS = ["heal", "vigor", "strong", "power", "multi", "crit", "rocket", "burn", "pierce", "freeze", "blast", "chain", "poison"];
async function pickSafestCard(t) {
  const s = await evalJson(t, "__bh.state()");
  if (s.phase !== "cards" || !s.cards) return false;
  let best = 0, bestRank = 1e9;
  s.cards.forEach((c, i) => { const r = SAFE_CARDS.indexOf(c); if (r >= 0 && r < bestRank) { bestRank = r; best = i; } });
  await evalJson(t, `__bh.pickCard(${best})`);
  return true;
}

async function freshLevel(t, level = 1) {
  await evalJson(t, `__bh.startLevel(${level})`);
  await evalJs(t, "__bh.setSpeed(1)");
  await sleep(900);
  await rescan(t);
}

// ---------- 实验 A：预览 vs 实际飞行误差表 ----------
async function expA(t) {
  const out = { mode: await evalJson(t, "__bh.ctx.world.mode"), shots: [] };
  // 测试侧打开 dev 遥测（S.dbg/S.shots 只在 dev 模式写；仅影响取证记录，不改玩法）
  await evalJson(t, '(() => { __bh.ctx.world.mode = "dev"; return __bh.ctx.world.mode; })()');
  out.modeAfterFlip = await evalJson(t, "__bh.ctx.world.mode");
  await freshLevel(t, 1);
  for (let i = 0; i < N_SHOTS; i++) {
    // 等进 aim（跳过 cards）
    await pollJson(t, "__bh.state().phase", (v) => v === "aim" || v === "cards", { timeoutMs: 60000, intervalMs: 100, what: "aim/cards" });
    await pickSafestCard(t);
    await pollJson(t, "__bh.state().phase", (v) => v === "aim", { timeoutMs: 60000, intervalMs: 100, what: "aim" });
    await sleep(250);
    const st = await evalJson(t, "__bh.state()");
    // 目标点：轮换 [怪物脸] 与 [航道点/墙边点]
    const mons = st.monsters.filter((m) => m.visible);
    let aimPt, kind;
    if (i % 2 === 0 && mons.length) {
      const m = mons[Math.floor(i / 2) % mons.length];
      aimPt = { x: m.x, z: m.z }; kind = "monster:" + m.kind;
    } else {
      const lanes = [
        { x: -2.0, z: -6.2 }, { x: 2.0, z: -6.2 }, { x: -3.2, z: -2.5 },
        { x: 3.2, z: -2.5 }, { x: 0.0, z: -6.8 }, { x: -1.0, z: -4.0 }, { x: 1.0, z: -4.0 },
      ];
      aimPt = lanes[i % lanes.length]; kind = "lane";
    }
    await evalJson(t, `__bh.aimTo({x:${aimPt.x},z:${aimPt.z}})`);
    await sleep(320); // 让预览收敛
    const before = await evalJson(t, "(__bh.ctx.self.state.shots ?? []).length");
    const f = await evalJson(t, "__bh.fire()");
    const shot = { i, aimed: aimPt, kind, fire: f };
    // 等打完回到 aim/cards
    await pollJson(t, "__bh.state().phase", (v) => v === "aim" || v === "cards" || v === "over" || v === "win", { timeoutMs: 90000, intervalMs: 120, what: "volley end" });
    const shots = await evalJson(t, "(__bh.ctx.self.state.shots ?? [])");
    const rec = shots.length > before ? shots[shots.length - 1] : null;
    if (rec) {
      const d = (a, b) => a && b ? +Math.hypot(a.x - b.x, a.z - b.z).toFixed(3) : null;
      shot.rec = rec;
      shot.err = {
        launch: d(rec.pred?.[0], rec.real?.[0]),
        firstHit: d(rec.pred?.[1], rec.real?.[1]),
        legEnd: d(rec.pred?.[2], rec.real?.[2]),
      };
      shot.realMonster = rec.real?.[1] ?? null;
    } else shot.rec = "MISSING (dev mode off?)";
    // 预览展示方向 vs 实际发射方向（松手滞后）：S.dbg.shown 是最后一帧展示的 aimS
    const dbg = await evalJson(t, "(__bh.ctx.self.state.dbg ?? null)");
    if (dbg?.shown && dbg?.dir) {
      const dot = dbg.shown.x * dbg.dir.x + dbg.shown.z * dbg.dir.z;
      shot.shownVsDirDeg = +(Math.acos(Math.max(-1, Math.min(1, dot))) * 180 / Math.PI).toFixed(2);
    }
    shot.dbg = dbg ? { shown: dbg.shown, dir: dbg.dir, pred: dbg.pred, ok: dbg.ok } : null;
    out.shots.push(shot);
    if ((await evalJson(t, "__bh.state().phase")) === "over") break;
  }
  out.consoleErrors = await evalJson(t, "__bh.errors()");
  return out;
}

// ---------- 实验 B：拖动时序（延迟/抖动/枪角） ----------
async function expB(t) {
  const out = {};
  await freshLevel(t, 1);
  await evalJs(t, samplerSrc());
  await sleep(150);

  // 拖动路线：屏幕上从中下部匀速斜向上拖到上部（0.9s、30ms 一步），停在 Valid 区
  // 注意：screen 点分开算并校验（代理偶发把 NaN/Infinity 序列化成 null，算术前必须把 null 拦下来）
  const w2s = async (x, z) => {
    for (let k = 0; k < 3; k++) {
      const r = await evalJson(t, `__bh.worldToScreen({ x: ${x}, z: ${z} })`);
      if (r && Number.isFinite(r.u) && Number.isFinite(r.v)) return r;
      await sleep(200);
    }
    throw new Error(`worldToScreen(${x},${z}) not finite after retries`);
  };
  const scr = { A: await w2s(-0.8, 2.2), Bp: await w2s(0.9, -5.5) };
  scr.w = await evalJson(t, "innerWidth"); scr.h = await evalJson(t, "innerHeight");
  const steps = 30, dragMs = 33;
  const marks = [];
  await act(t, `__bh.ctx.pushInput("aim", { p: "down", u: ${scr.A.u}, v: ${scr.A.v}, a: ${scr.w / scr.h} })`);
  marks.push({ ev: "down", t: performance.now() });
  for (let i = 1; i <= steps; i++) {
    const f = i / steps;
    const u = scr.A.u + (scr.Bp.u - scr.A.u) * f, v = scr.A.v + (scr.Bp.v - scr.A.v) * f;
    await act(t, `__bh.ctx.pushInput("aim", { p: "move", u: ${u}, v: ${v}, a: ${scr.w / scr.h} })`);
    marks.push({ ev: "move" + i, t: performance.now(), u: +u.toFixed(4), v: +v.toFixed(4) });
    await sleep(dragMs);
  }
  const tStop = performance.now();
  await sleep(1300); // 收敛观察窗
  const n = await evalJson(t, stopSampler);
  let samples = await evalJson(t, "((window.__p1 ?? {}).samples ?? [])");
  if (!samples.length) throw new Error("expB aborted: window.__p1 gone (page reloaded mid-experiment?)");
  await act(t, `__bh.ctx.pushInput("aim", { p: "up", u: ${scr.Bp.u}, v: ${scr.Bp.v}, a: ${scr.w / scr.h} })`);
  await sleep(400);

  // 分析：收敛延迟 + 抖动 + 枪角
  const t0s = await evalJson(t, "window.__p1.t0");
  const tStopS = tStop - t0s; // 样本 t 以 sampler t0 为原点
  const ring = samples.filter((s) => s.ring);
  const settled = ring[ring.length - 1]?.ring;
  let convergeMs = null, maxAfter = null;
  if (settled) {
    for (const s of ring) {
      const d = Math.hypot(s.ring[0] - settled[0], s.ring[1] - settled[1]);
      if (s.t >= tStopS && convergeMs === null && d < 0.02) convergeMs = +(s.t - tStopS).toFixed(1);
      if (s.t >= tStopS && (maxAfter === null || d > maxAfter)) maxAfter = +d.toFixed(3);
    }
  }
  // 抖动：拖动期间 ring 位移方向反转（>90°）计数；枪 roll 帧间最大跳变
  let reversals = 0, maxRollStep = 0, rollRevs = 0, prevDir = null, prevRoll = null, prevRollStep = null, prevRollStepDir = null;
  const revEvents = [];
  const dragSamples = ring.filter((s) => s.t <= tStopS);
  for (let i = 1; i < dragSamples.length; i++) {
    const a = dragSamples[i - 1].ring, b = dragSamples[i].ring;
    const vx = b[0] - a[0], vz = b[1] - a[1], l = Math.hypot(vx, vz);
    if (l > 0.004) {
      const dir = Math.atan2(vz, vx);
      if (prevDir !== null) {
        let dd = Math.abs(dir - prevDir); if (dd > Math.PI) dd = 2 * Math.PI - dd;
        if (dd > Math.PI / 2) { reversals++; revEvents.push({ t: +dragSamples[i].t.toFixed(0), from: a, to: b, deg: +(dd * 180 / Math.PI).toFixed(0) }); }
      }
      prevDir = dir;
    }
    const roll = dragSamples[i].roll;
    if (roll != null) {
      if (prevRoll != null) {
        const dr = Math.abs(roll - prevRoll);
        if (dr > maxRollStep) maxRollStep = +dr.toFixed(2);
        const sgn = Math.sign(roll - prevRoll);
        if (dr > 0.3 && sgn !== 0 && prevRollStepDir != null && prevRollStepDir !== 0 && sgn !== prevRollStepDir) rollRevs++;
        if (sgn !== 0) { prevRollStep = dr; prevRollStepDir = sgn; }
      }
      prevRoll = roll;
    }
  }
  out.drag = { from: scr.A, to: scr.Bp, steps, stepMs: dragMs, samples: n, settleDist02: convergeMs, maxDistAfterStop: maxAfter, ringReversals: reversals, revEvents, maxRollStepDeg: maxRollStep, rollReversals: rollRevs, settledRing: settled };
  out.drag.rollSeries = dragSamples.filter((s) => s.roll != null).map((s) => [+s.t.toFixed(0), s.roll]); // [ms, roll°] 逐帧枪角（抽搐证据）
  out.marksTail = marks.slice(-4);

  // ---- 阶跃响应（甩指最坏情况）：稳停后一个 move 跳到远处，测 ring 收敛时间与首帧跟随 ----
  // 注意：上面的 up 是真发射，要等 volley 结束回到 aim 才能继续瞄准
  await pollJson(t, "__bh.state().phase", (v) => v === "aim" || v === "cards", { timeoutMs: 60000, intervalMs: 120, what: "aim after volley" });
  await pickSafestCard(t);
  await pollJson(t, "__bh.state().phase", (v) => v === "aim", { timeoutMs: 60000, intervalMs: 120, what: "aim" });
  await act(t, `__bh.ctx.pushInput("aim", { p: "down", u: ${scr.A.u}, v: ${scr.A.v}, a: ${scr.w / scr.h} })`);
  await sleep(600); // 稳定在 A
  // 重置采样窗并重启采样循环（stopSampler 已把 on 关掉）
  await evalJs(t, `(() => {
    if (!window.__p1) return "no sampler";
    __p1.samples = []; __p1.t0 = performance.now(); __p1.on = true; __p1.cur = null;
    if (__p1.loopOn) return "reset-only";
    __p1.loopOn = true;
    const loop = () => {
      if (!__p1.on) { __p1.loopOn = false; return; }
      const { dots, ring, gun } = __p1.cur || (__p1.cur = __p1.find());
      const s = { t: performance.now() - __p1.t0 };
      if (ring) s.ring = [+(+ring.feetPosition.x).toFixed(3), +(+ring.feetPosition.z).toFixed(3)];
      s.nvis = dots.filter(d => d.visible !== false).length;
      if (gun) s.roll = +(gun.rotation?.roll ?? 0).toFixed(2);
      __p1.samples.push(s);
      requestAnimationFrame(loop);
    };
    requestAnimationFrame(loop);
    return "restarted";
  })()`);
  const tJump = performance.now();
  await act(t, `__bh.ctx.pushInput("aim", { p: "move", u: ${scr.Bp.u}, v: ${scr.Bp.v}, a: ${scr.w / scr.h} })`);
  await sleep(900);
  const s2 = await evalJson(t, "((window.__p1 ?? {}).samples ?? [])");
  await act(t, `__bh.ctx.pushInput("aim", { p: "up", u: 0.5, v: 1.35, a: ${scr.w / scr.h} })`);
  const r2 = s2.filter((s) => s.ring);
  const set2 = r2[r2.length - 1]?.ring;
  const tJumpS = tJump - (await evalJson(t, "window.__p1.t0"));
  let conv2 = null, first2 = null, frames = [];
  if (set2) {
    for (const s of r2) {
      const d = Math.hypot(s.ring[0] - set2[0], s.ring[1] - set2[1]);
      frames.push({ t: +(s.t - tJumpS).toFixed(1), d: +d.toFixed(3), nvis: s.nvis });
      if (first2 === null) first2 = { t: +(s.t - tJumpS).toFixed(1), d: +d.toFixed(3) };
      if (conv2 === null && d < 0.02) conv2 = +(s.t - tJumpS).toFixed(1);
    }
  }
  out.step = { tJumpS: +tJumpS.toFixed(1), convergeMs: conv2, firstSampleAfterJump: first2, frames: frames.slice(0, 14) };
  out.consoleErrors = await evalJson(t, "__bh.errors()");
  return out;
}

// ---------- 实验 C：直点 vs 弹弓等价性 + 钳制行为 ----------
async function expC(t) {
  const out = { cases: [] };
  await freshLevel(t, 1);
  // handsW 复算（game.js 常量）：{x: heroX+0.4, y: 1.45*cos40°, z: heroZ+0.75 - 1.45*sin40°}
  let H = null;
  for (let k = 0; k < 3 && !H; k++) {
    const r = await evalJson(t, `(() => {
      const lr = 40 * Math.PI / 180;
      return __bh.worldToScreen({ x: 0.4, y: 1.45 * Math.cos(lr), z: 5.75 + 0.75 - 1.45 * Math.sin(lr) });
    })()`);
    if (r && Number.isFinite(r.u) && Number.isFinite(r.v)) H = r; else await sleep(200);
  }
  if (!H) throw new Error("handsW screen point not finite");
  const ringPos = async () => {
    await sleep(380); // 收敛
    return evalJson(t, `(() => {
      for (const o of __bh.ctx.objects.values()) {
        const pr = o.primitive;
        if (pr?.kind === "torus" && pr.radius === 0.19 && o.material?.color === "#ffffff" && o.visible !== false)
          return [+(+o.feetPosition.x).toFixed(3), +(+o.feetPosition.z).toFixed(3)];
      }
      return null;
    })()`);
  };
  const clearAim = `__bh.ctx.pushInput("aim", { p: "up", u: 0.5, v: 1.35, a: innerWidth/innerHeight })`; // 松在无效区：不发射只清瞄准
  const cases = [
    { name: "pull-left-down", s: [-0.13, 0.17] },
    { name: "pull-right-down", s: [0.11, 0.13] },
    { name: "pull-steep", s: [-0.04, 0.30] },
    { name: "pull-small", s: [0.035, 0.06] },
    { name: "pull-shallow", s: [0.20, 0.05] },
  ];
  for (const c of cases) {
    const mapped = await evalJson(t, `(() => {
      const a = innerWidth / innerHeight, h = { u: ${H.u}, v: ${H.v} };
      return { u: h.u - ${c.s[0]} * 3, v: h.v - ${c.s[1]} * 3, a };
    })()`);
    // 弹弓分支：任取一个触点 + s 拉量（游戏侧用 h - s*3 重算）
    await act(t, `__bh.ctx.pushInput("aim", { p: "down", u: ${(mapped.u + 0.2).toFixed(4)}, v: ${(mapped.v + 0.25).toFixed(4)}, a: ${H.a}, s: [${c.s[0]}, ${c.s[1]}] })`);
    const slingRing = await ringPos();
    await act(t, clearAim);
    await sleep(120);
    // 直点分支：直接给映射后的 u,v
    await act(t, `__bh.ctx.pushInput("aim", { p: "down", u: ${mapped.u.toFixed(4)}, v: ${mapped.v.toFixed(4)}, a: ${H.a} })`);
    const directRing = await ringPos();
    await act(t, clearAim);
    await sleep(120);
    const err = slingRing && directRing ? +Math.hypot(slingRing[0] - directRing[0], slingRing[1] - directRing[1]).toFixed(3) : null;
    out.cases.push({ name: c.name, s: c.s, mapped: { u: +mapped.u.toFixed(4), v: +mapped.v.toFixed(4) }, slingRing, directRing, ringErr: err });
  }
  // 钳制行为：浅角点 + 贴英雄点（无效区）——分开算并校验有限性
  const w2sC = async (x, z) => {
    for (let k = 0; k < 3; k++) {
      const r = await evalJson(t, `__bh.worldToScreen({ x: ${x}, z: ${z} })`);
      if (r && Number.isFinite(r.u) && Number.isFinite(r.v)) return r;
      await sleep(200);
    }
    throw new Error(`worldToScreen(${x},${z}) not finite`);
  };
  const clamp = {
    corner: await w2sC(3.36, 4.6),
    lowMid: await w2sC(0, 4.9),
    heroTap: await w2sC(0, 5.6),
  };
  out.clamp = {};
  for (const [k, pt] of Object.entries(clamp)) {
    await act(t, `__bh.ctx.pushInput("aim", { p: "down", u: ${pt.u}, v: ${pt.v}, a: ${H.a} })`);
    out.clamp[k] = { aimed: { x: pt.u, v: pt.v }, ring: await ringPos() };
    await act(t, clearAim);
    await sleep(120);
  }
  out.consoleErrors = await evalJson(t, "__bh.errors()");
  return out;
}

// ---------- 拖动中截帧（预览跟手证据） ----------
async function expDragShots(t) {
  await freshLevel(t, 1);
  const w2sD = async (x, z) => {
    for (let k = 0; k < 3; k++) {
      const r = await evalJson(t, `__bh.worldToScreen({ x: ${x}, z: ${z} })`);
      if (r && Number.isFinite(r.u) && Number.isFinite(r.v)) return r;
      await sleep(200);
    }
    throw new Error(`worldToScreen(${x},${z}) not finite`);
  };
  const scr = { A: await w2sD(-1.2, 3.0), Bp: await w2sD(1.4, -6.0), w: await evalJson(t, "innerWidth"), h: await evalJson(t, "innerHeight") };
  const shotAt = [1, 10, 20, 30];
  let si = 0;
  const files = [];
  const steps = 31;
  await act(t, `__bh.ctx.pushInput("aim", { p: "down", u: ${scr.A.u}, v: ${scr.A.v}, a: ${scr.w / scr.h} })`);
  for (let i = 1; i <= steps; i++) {
    const f = i / steps;
    await act(t, `__bh.ctx.pushInput("aim", { p: "move", u: ${scr.A.u + (scr.Bp.u - scr.A.u) * f}, v: ${scr.A.v + (scr.Bp.v - scr.A.v) * f}, a: ${scr.w / scr.h} })`);
    if (si < shotAt.length && i === shotAt[si]) {
      const file = resolve(ROOT, `docs/shots/p1-r1/drag-${String(si + 1).padStart(2, "0")}-step${i}.png`);
      await screenshot(t, file);
      files.push(file);
      si++;
    }
    await sleep(33);
  }
  await sleep(300);
  const file = resolve(ROOT, "docs/shots/p1-r1/drag-04-settled.png");
  await screenshot(t, file); files.push(file);
  await act(t, `__bh.ctx.pushInput("aim", { p: "up", u: 0.5, v: 1.35, a: ${scr.w / scr.h} })`);
  return { files, consoleErrors: await evalJson(t, "__bh.errors()") };
}

// ---------- probe：环境与对象结构 ----------
async function expProbe(t) {
  await waitFor(t, "!!(window.__bh && __bh.ready)", 20000, 250);
  const out = {
    version: await evalJson(t, "__bh.version"),
    mode: await evalJson(t, "__bh.ctx.world.mode"),
    board: await evalJson(t, "__bh.board"),
    inner: await evalJson(t, "({w: innerWidth, h: innerHeight})"),
  };
  await freshLevel(t, 1);
  out.objects = await evalJson(t, `(() => {
    const kinds = {};
    for (const o of __bh.ctx.objects.values()) {
      const k = o.primitive?.kind ?? (o.sprite ? "sprite" : o.vector ? "vector" : "other");
      const key = k + (o.primitive?.width ? ":" + o.primitive.width : "") + (o.primitive?.radius ? ":r" + o.primitive.radius : "");
      kinds[key] = (kinds[key] ?? 0) + 1;
    }
    return kinds;
  })()`);
  out.state = await evalJson(t, "__bh.state()");
  return out;
}

// ---------- main ----------
const t = await openTab(URL);
try {
  await wake(t);
  await waitFor(t, "!!(window.__bh && __bh.ready)", 20000, 250);
  const res = {};
  for (const e of EXPS) {
    console.error(`[measure] run ${e} ...`);
    res[e] = e === "a" ? await expA(t)
      : e === "b" ? await expB(t)
      : e === "c" ? await expC(t)
      : e === "dragshots" ? await expDragShots(t)
      : await expProbe(t);
  }
  console.log(JSON.stringify(res, null, 1));
} finally {
  await closeTab(t).catch(() => {});
}
process.exit(0); // cdp.mjs 的 browser WebSocket 会挂住事件循环，必须显式退出




