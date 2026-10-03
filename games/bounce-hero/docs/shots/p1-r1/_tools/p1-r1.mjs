#!/usr/bin/env node
// P1-R1 续作：瞄准/弹道预览量化。接前任 measure.mjs 的架子，修掉它的两个测具 bug
//   (1) S.shots 只有 .slice(-8)，用长度差取新记录会漏掉第 9 条以后 —— 改成永远取最后一条；
//   (2) shownVsDirDeg 直接对 3 位小数的截断向量做点积，自身就带 ~2.7° 假误差 —— 改成先归一化。
// 三个重点：
//   ring  (②可信度) 屏幕上的目标圈(预览说打哪) vs 实际飞行第一落点(实际打哪) vs 手指的世界点(指哪)
//   drag  (①跟手 ④枪口) 拖动时逐帧：目标圈位移、枪管 roll 阶梯、收敛时间、阶跃响应
//   touch (③一致性) 直点分支 vs 弹弓分支等价性 + 9°最小仰角/0.5m最小距离的钳制行为
// 用法：node docs/shots/p1-r1/_tools/p1-r1.mjs --exp ring,drag,touch --shots 14
import { resolve, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { openTab, closeTab, evalJs, evalJson, waitFor, pollJson, sleep, screenshot, wake } from "../../../../tools/lib/cdp.mjs";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..", "..", "..", "..");
const URL = process.env.P1_URL || "http://localhost:5173/";
const arg = (n, d) => { const i = process.argv.indexOf("--" + n); return i > 0 ? process.argv[i + 1] : d; };
const EXPS = arg("exp", "ring,drag,touch").split(",");
const N = +arg("shots", "14");

// 本机已知暂态：CDP /eval 偶发 HTTP 400 {"error":"Uncaught"}。原样重试即可恢复。
async function ev(t, expr) {
  let last;
  for (let k = 0; k < 5; k++) {
    try { return await evalJson(t, expr); } catch (e) { last = e; await sleep(250); }
  }
  throw last;
}
async function evRaw(t, expr) {
  let last;
  for (let k = 0; k < 5; k++) {
    try { return await evalJs(t, expr); } catch (e) { last = e; await sleep(250); }
  }
  throw last;
}
const act = (t, expr) => evRaw(t, `(() => { ${expr}; return 'ok'; })()`); // pushInput 返回 undefined
// 时间戳必须在页面侧取：Node 的 performance.now() 和浏览器的原点不同，混用会让 settle/step 全是负数
// （前任 exp-b 的 step 子实验就是这么坏的）。这里推完输入立刻回页面时钟。
const actT = (t, expr) => ev(t, `(() => { ${expr}; return performance.now(); })()`);

const SAFE_CARDS = ["heal", "vigor", "strong", "power", "multi", "crit", "rocket", "burn", "pierce", "freeze", "blast", "chain", "poison"];
async function pickSafestCard(t) {
  const s = await ev(t, "__bh.state()");
  if (s.phase !== "cards" || !s.cards) return false;
  let best = 0, bestRank = 1e9;
  s.cards.forEach((c, i) => { const r = SAFE_CARDS.indexOf(c); if (r >= 0 && r < bestRank) { bestRank = r; best = i; } });
  await act(t, `__bh.pickCard(${best})`);
  return true;
}
async function freshLevel(t, level = 1) {
  await ev(t, `__bh.startLevel(${level})`);
  await act(t, `__bh.setSpeed(1)`);
  await sleep(900);
}
// 进 aim 阶段：cards 可能连着出（问号怪补卡 / 回合结束选卡），一张不够就接着选；
// 中途打死了（over）就重开第 1 关继续取样。
async function toAim(t) {
  for (let k = 0; k < 12; k++) {
    let ph;
    try { ph = await ev(t, "__bh.state().phase"); } catch { await sleep(300); continue; }
    if (ph === "aim") return true;
    if (ph === "over" || ph === "win") { await ev(t, `__bh.startLevel(1)`); await sleep(1000); continue; }
    if (ph === "cards") { await pickSafestCard(t); await sleep(260); continue; }
    await sleep(300);
  }
  return false;
}
// 目标圈 = 半径 0.19 的白色圆环（另一个同尺寸的是深色描边，color 不同）
const RING_JS = `(() => { for (const o of __bh.ctx.objects.values()) { const p = o.primitive;
  if (p?.kind === "torus" && p.radius === 0.19 && o.material?.color === "#ffffff" && o.visible !== false)
    return { x: +(+o.feetPosition.x).toFixed(4), z: +(+o.feetPosition.z).toFixed(4) }; } return null; })()`;
const GUN_JS = `(() => { for (const o of __bh.ctx.objects.values()) if (o.sprite?.texture?.includes("value.e612f29")) return { roll: +(o.rotation?.roll ?? 0).toFixed(3), x: +(+o.feetPosition.x).toFixed(3) }; return null; })()`;
const RING_ANY_JS = `(() => { for (const o of __bh.ctx.objects.values()) { const p = o.primitive;
  if (p?.kind === "torus" && p.radius === 0.19 && o.material?.color === "#ffffff") return o.visible !== false; } return false; })()`;

// ==================================================================== ② 可信度
// 测点：怪物脸 / 航道 / 墙边 / 极浅角(9°钳制区) / 贴英雄(0.5m死区)
const RING_POINTS = [
  { name: "monster-L3", w: [-3, -2.5] }, { name: "monster-C2", w: [0, -3.5] }, { name: "monster-R1", w: [3, -4.5] },
  { name: "lane-center", w: [0, -6.0] }, { name: "lane-near-top", w: [0, -6.8] },
  { name: "wall-L-top", w: [-3.45, -6.2] }, { name: "wall-R-top", w: [3.45, -6.2] },
  { name: "wall-L-mid", w: [-3.45, -1.0] }, { name: "wall-R-mid", w: [3.45, -1.0] },
  { name: "shallow-L", w: [-3.2, 5.0] }, { name: "shallow-R", w: [3.2, 5.0] },
  { name: "hero-face", w: [0.0, 4.6] }, { name: "behind-L", w: [-2.0, 6.2] }, { name: "far-corner-L", w: [-3.4, 0.5] },
];
async function expRing(t) {
  const out = { rows: [] };
  await ev(t, '(() => { __bh.ctx.world.mode = "dev"; return __bh.ctx.world.mode; })()');
  await freshLevel(t, 1);
  for (let i = 0; i < N; i++) {
    const pt = RING_POINTS[i % RING_POINTS.length];
    const okAim = await toAim(t);
    if (!okAim || (await ev(t, "__bh.state().phase")) !== "aim") { out.rows.push({ i, name: pt.name, skip: "could not reach aim phase" }); continue; }
    // 屏幕点：世界点 -> 屏幕
    const sc = await ev(t, `__bh.worldToScreen({ x: ${pt.w[0]}, z: ${pt.w[1]} })`);
    if (!sc || !Number.isFinite(sc.u) || !Number.isFinite(sc.v)) { out.rows.push({ i, name: pt.name, skip: "worldToScreen not finite" }); continue; }
    const unproj = await ev(t, `__bh.screenToWorld({ u: ${sc.u}, v: ${sc.v} })`); // 手指射线落在球面平面上的点
    await act(t, `__bh.ctx.pushInput("aim", { p: "down", u: ${sc.u}, v: ${sc.v}, a: ${sc.a} })`);
    await act(t, `__bh.ctx.pushInput("aim", { p: "move", u: ${sc.u}, v: ${sc.v}, a: ${sc.a} })`);
    await sleep(400); // 让 ~40ms 缓动收敛
    const ring = await ev(t, RING_JS);          // 屏幕上真正画出来的「打哪」
    const gun = await ev(t, GUN_JS);
    // 每次发射前重新确认 dev 开关（endVolley 的遥测是 dev 门控的）
    await ev(t, '(() => { __bh.ctx.world.mode = "dev"; return __bh.ctx.world.mode; })()');
    await act(t, `__bh.ctx.pushInput("aim", { p: "up", u: ${sc.u}, v: ${sc.v}, a: ${sc.a} })`);
    const fired = (await ev(t, "__bh.state().phase")) === "fire";
    await pollJson(t, "__bh.state().phase", (v) => v !== "fire", { timeoutMs: 90000, intervalMs: 120, what: "volley end" });
    // 一次 eval 读完，避免跨调用竞态；顺带记下 mode/长度用于诊断
    const st = await ev(t, `({ mode: __bh.ctx.world.mode, phase: __bh.ctx.self.state.phase,
      len: (__bh.ctx.self.state.shots ?? []).length,
      rec: (__bh.ctx.self.state.shots ?? []).slice(-1)[0] ?? null,
      dbg: __bh.ctx.self.state.dbg ?? null })`);
    const rec = st.rec;
    const row = { i, name: pt.name, aimed: { x: pt.w[0], z: pt.w[1] }, finger: { x: +unproj.x.toFixed(3), z: +unproj.z.toFixed(3) }, fired, ring, gunRoll: gun?.roll ?? null, diag: { mode: st.mode, phase: st.phase, shotsLen: st.len, hasDbg: !!st.dbg } };
    if (rec) {
      const d = (a, b) => (a && b ? +Math.hypot(a.x - b.x, a.z - b.z).toFixed(3) : null);
      row.pred = rec.pred; row.real = rec.real; row.dir = rec.dir; row.end = rec.end ?? null;
      // R1 新增的 dev 遥测字段：end = 圈真正落在弹道的哪一点（aimEnd，和画圈同一个函数）。
      // pred 只压 3 个点，球先撞几次侧墙再打中怪时 target 会被截掉 —— 别再用 pred 猜圈在哪。
      if (rec.end) row.endVsNearestReal = +Math.min(...(rec.real ?? []).map((q) => Math.hypot(q.x - rec.end.x, q.z - rec.end.z))).toFixed(3);
      // 目标圈画在 tracePath 的「第一个 target（怪/后墙）」上，不是第一个任意反弹。
      // pred/real 是同一串接触点的两个来源、按下标一一对应，所以先定位圈落在 pred 的第几个，
      // 再拿同一下标的 real 比 —— 这才是「预览说打哪 vs 实际打哪」。
      let k = -1, best = 1e9;
      if (ring) (rec.pred ?? []).forEach((p, j) => { const dd2 = Math.hypot(p.x - ring.x, p.z - ring.z); if (dd2 < best) { best = dd2; k = j; } });
      row.ringPredIndex = k;
      row.err = { ringVsPred_k: ring ? +best.toFixed(3) : null, pred_kVsReal_k: d(rec.pred?.[k], rec.real?.[k]), ringVsReal_k: d(ring, rec.real?.[k]), fingerVsRing: d(unproj, ring) };
      // 手指的点相对弹道直线的法向偏差（「打偏」；0.45m 的提前发球是沿轨的，不算在这���）
      const o = rec.real?.[0], dd = rec.dir;
      if (o && dd) { const wx = unproj.x - o.x, wz = unproj.z - o.z; row.perpErr = +Math.abs(wx * dd.z - wz * dd.x).toFixed(3); row.alongErr = +(wx * dd.x + wz * dd.z).toFixed(3); }
      // 展示方向 vs 发射方向（先归一化再算角，修掉前任用 3 位截断向量做点积的 ~2.7° 假误差）
      if (rec.shown && dd) { const a = rec.shown, l = Math.hypot(a.x, a.z) || 1; row.shownVsDirDeg = +(Math.acos(Math.max(-1, Math.min(1, (a.x / l) * dd.x + (a.z / l) * dd.z))) * 180 / Math.PI).toFixed(3); }
    } else row.rec = null;
    out.rows.push(row);
  }
  out.consoleErrors = await ev(t, "__bh.errors()");
  return out;
}

// ==================================================================== ① 跟手 + ④ 枪口联动
const SAMPLER = `(() => {
  const find = () => { const dots = []; let ring = null, gun = null;
    for (const o of __bh.ctx.objects.values()) { const p = o.primitive;
      if (p?.kind === "box" && p.width === 0.14 && p.depth === 0.35) dots.push(o);
      else if (p?.kind === "torus" && p.radius === 0.19 && o.material?.color === "#ffffff") ring = o;
      else if (o.sprite?.texture?.includes("value.e612f29")) gun = o; }
    return { dots, ring, gun }; };
  const st = { on: true, samples: [], t0: performance.now(), find, cur: null, loopOn: false };
  const step = () => { if (!st.on) { st.loopOn = false; return; }
    const { dots, ring, gun } = st.cur || (st.cur = st.find());
    const s = { t: +(performance.now() - st.t0).toFixed(1) };
    if (ring) { s.ring = [+ring.feetPosition.x.toFixed(4), +ring.feetPosition.z.toFixed(4)]; s.rv = ring.visible !== false; }
    s.nvis = dots.filter(d => d.visible !== false).length;
    if (gun) s.roll = +(gun.rotation?.roll ?? 0).toFixed(3);
    st.samples.push(s); st.loopOn = true; requestAnimationFrame(step); };
  requestAnimationFrame(step); window.__p1 = st; return "on";
})()`;
async function expDrag(t) {
  const out = {};
  await freshLevel(t, 1);
  await toAim(t);
  const w2s = async (x, z) => { for (let k = 0; k < 4; k++) { const r = await ev(t, `__bh.worldToScreen({ x: ${x}, z: ${z} })`); if (r && Number.isFinite(r.u) && Number.isFinite(r.v)) return r; await sleep(200); } throw new Error("w2s"); };
  // 宽横扫：远端左右各 2.6m，方位变化 ~28°，够看出枪口的连续摆动（原来那条斜线只摆 3.8°）
  const A = await w2s(2.6, -6.0), Bp = await w2s(-2.6, -6.0);
  const w = await ev(t, "innerWidth"), h = await ev(t, "innerHeight"), a = w / h;
  await evRaw(t, SAMPLER);
  await sleep(200);
  // --- 匀速拖动：30 步，每步之间用 sleep 把节奏拉齐，步进点逐条记时间戳
  const steps = 30, stepMs = 40, marks = [];
  await act(t, `__bh.ctx.pushInput("aim", { p: "down", u: ${A.u}, v: ${A.v}, a: ${a} })`);
  marks.push({ ev: "down", t: await ev(t, "performance.now()") });
  for (let i = 1; i <= steps; i++) {
    const f = i / steps, u = A.u + (Bp.u - A.u) * f, v = A.v + (Bp.v - A.v) * f;
    const tm = await actT(t, `__bh.ctx.pushInput("aim", { p: "move", u: ${u.toFixed(5)}, v: ${v.toFixed(5)}, a: ${a} })`);
    marks.push({ ev: "move" + i, t: tm });
    await sleep(stepMs);
  }
  const tStopPage = await ev(t, "performance.now()"); // 页面时钟：最后一次指针步进的时刻
  await sleep(1400);
  const nSamp = await ev(t, "(() => { if (window.__p1) __p1.on = false; return (window.__p1?.samples ?? []).length; })()");
  const samples = (await ev(t, "((window.__p1 ?? {}).samples ?? [])")) || [];
  await act(t, `__bh.ctx.pushInput("aim", { p: "up", u: 0.5, v: 1.35, a: ${a} })`); // 松在无效区：只清瞄准不发射

  const t0s = await ev(t, "window.__p1.t0"), tStopS = tStopPage - t0s;
  const ring = samples.filter(s => s.ring);
  const settled = ring.length ? ring[ring.length - 1].ring : null;
  let convMs = null, maxAfter = null;
  if (settled) for (const s of ring) { const d = Math.hypot(s.ring[0] - settled[0], s.ring[1] - settled[1]); if (s.t >= tStopS && convMs === null && d < 0.02) convMs = +(s.t - tStopS).toFixed(1); if (s.t >= tStopS && (maxAfter === null || d > maxAfter)) maxAfter = +d.toFixed(4); }
  // 帧间隔
  const dts = []; for (let i = 1; i < ring.length; i++) dts.push(ring[i].t - ring[i - 1].t);
  dts.sort((x, y) => x - y);
  const fps = dts.length ? +(1000 / dts[Math.floor(dts.length / 2)]).toFixed(1) : null;
  // 跟手性：拖动期间目标圈相对「上一帧指针」的落后距离；用 marks 的时间戳把每帧归到最近的一次指针步进
  const drag = ring.filter(s => s.t <= tStopS);
  const track = marks.filter(m => m.ev.startsWith("move"));
  // 枪口联动：roll 的逐帧步长分布（阶梯 = 有死区）
  const rolls = drag.filter(s => s.roll != null);
  const steps2 = []; for (let i = 1; i < rolls.length; i++) steps2.push(+(Math.abs(rolls[i].roll - rolls[i - 1].roll)).toFixed(3));
  const nz = steps2.filter(x => x > 0);
  const sorted = [...nz].sort((x, y) => x - y);
  const p = q => (sorted.length ? sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * q))] : null);
  // 枪管真正「动起来」的帧占比
  out.drag = {
    from: A, to: Bp, steps, stepMs, samples: nSamp, fps, settleMs: convMs, maxRingMoveAfterStop: maxAfter,
    ringFrames: drag.length, movedFrames: nz.length, movedPct: drag.length ? +(100 * nz.length / drag.length).toFixed(1) : null,
    rollStepDeg: { frames: steps2.length, nonzero: nz.length, p50: p(0.5), p90: p(0.9), max: sorted.length ? sorted[sorted.length - 1] : null },
    rollTotalDeg: rolls.length ? +(rolls[rolls.length - 1].roll - rolls[0].roll).toFixed(2) : null,
  };
  out.drag.rollSeries = rolls.map(s => [s.t, s.roll]);
  // --- 阶跃响应：稳停后一次大幅甩指
  await pollJson(t, "__bh.state().phase", (v) => v === "aim" || v === "cards", { timeoutMs: 60000, intervalMs: 120, what: "aim after clear" });
  await toAim(t);
  await act(t, `__bh.ctx.pushInput("aim", { p: "down", u: ${A.u}, v: ${A.v}, a: ${a} })`);
  await sleep(700);
  await evRaw(t, `(() => { if (!window.__p1) return "none"; __p1.samples = []; __p1.t0 = performance.now(); __p1.on = true; __p1.cur = null;
    if (!__p1.loopOn) { const s2 = () => { if (!__p1.on) { __p1.loopOn = false; return; }
      const { dots, ring, gun } = __p1.cur || (__p1.cur = __p1.find()); const s = { t: +(performance.now() - __p1.t0).toFixed(1) };
      if (ring) { s.ring = [+ring.feetPosition.x.toFixed(4), +ring.feetPosition.z.toFixed(4)]; }
      s.nvis = dots.filter(d => d.visible !== false).length; if (gun) s.roll = +(gun.rotation?.roll ?? 0).toFixed(3);
      __p1.samples.push(s); requestAnimationFrame(s2); }; requestAnimationFrame(s2); } return "restarted"; })()`);
  const tJumpS = (await actT(t, `__bh.ctx.pushInput("aim", { p: "move", u: ${Bp.u}, v: ${Bp.v}, a: ${a} })`)) - (await ev(t, "window.__p1.t0"));
  await sleep(1000);
  const s2 = (await ev(t, "((window.__p1 ?? {}).samples ?? [])")) || [];
  await act(t, `__bh.ctx.pushInput("aim", { p: "up", u: 0.5, v: 1.35, a: ${a} })`);
  const r2 = s2.filter(s => s.ring), set2 = r2.length ? r2[r2.length - 1].ring : null;
  let conv2 = null, firstMove = null, half = null;
  const frames = [];
  if (set2) { const total = Math.hypot(set2[0] - r2[0].ring[0], set2[1] - r2[0].ring[1]);
    for (const s of r2) { const d = Math.hypot(s.ring[0] - set2[0], s.ring[1] - set2[1]);
      frames.push({ t: +(s.t - tJumpS).toFixed(1), err: +d.toFixed(3), pct: +(100 * (1 - d / total)).toFixed(1) });
      if (firstMove === null && d > total * 0.5) firstMove = +(s.t - tJumpS).toFixed(1);
      if (half === null && d < total * 0.5) half = +(s.t - tJumpS).toFixed(1);
      if (conv2 === null && d < 0.02) conv2 = +(s.t - tJumpS).toFixed(1); } }
  out.step = { totalTravel: frames.length ? +(100 - frames[frames.length - 1].pct).toFixed(1) : null, halfMs: half, settleMs: conv2, frames: frames.slice(0, 12) };
  out.consoleErrors = await ev(t, "__bh.errors()");
  return out;
}

// ==================================================================== ③ 触屏/鼠标一致性
async function expTouch(t) {
  const out = { cases: [] };
  await freshLevel(t, 1);
  await toAim(t);
  const ringPos = async () => { await sleep(420); return ev(t, RING_JS); };
  const clear = `__bh.ctx.pushInput("aim", { p: "up", u: 0.5, v: 1.35, a: innerWidth/innerHeight })`;
  // 枪的支点在屏幕上的位置（弹弓分支以它为原点反推）
  const H = await (async () => { for (let k = 0; k < 4; k++) { const r = await ev(t, `(() => { const a = innerWidth/innerHeight, lr = 40*Math.PI/180;
    const q = __bh.worldToScreen({ x: 0.4, y: 1.45*Math.cos(lr), z: 5.75 + 0.75 - 1.45*Math.sin(lr) }); return q; })()`); if (r && Number.isFinite(r.u) && Number.isFinite(r.v)) return r; await sleep(200); } throw new Error("handsW"); })();
  // 拉量 s（弹弓）与它应当等价到的直点 u,v
  const cases = [
    { name: "pull-left-down", s: [-0.13, 0.17] }, { name: "pull-right-down", s: [0.11, 0.13] },
    { name: "pull-steep", s: [-0.04, 0.30] }, { name: "pull-small", s: [0.035, 0.06] },
    { name: "pull-shallow", s: [0.20, 0.05] }, { name: "pull-far-left", s: [-0.28, 0.10] },
  ];
  for (const c of cases) {
    const mapped = await ev(t, `(() => { const a = innerWidth/innerHeight, h = { u: ${H.u}, v: ${H.v} };
      return { u: h.u - ${c.s[0]} * 3, v: h.v - ${c.s[1]} * 3, a }; })()`);
    // 弹弓分支：给一个无关触点 + s；游戏侧用 h - s*3 重算出同一个 u,v
    await act(t, `__bh.ctx.pushInput("aim", { p: "down", u: ${(mapped.u + 0.2).toFixed(5)}, v: ${(mapped.v + 0.25).toFixed(5)}, a: ${H.a}, s: [${c.s[0]}, ${c.s[1]}] })`);
    const sling = await ringPos();
    await act(t, clear); await sleep(150);
    // 直点分支：直接给重算后的 u,v
    await act(t, `__bh.ctx.pushInput("aim", { p: "down", u: ${mapped.u.toFixed(5)}, v: ${mapped.v.toFixed(5)}, a: ${H.a} })`);
    const direct = await ringPos();
    await act(t, clear); await sleep(150);
    out.cases.push({ name: c.name, s: c.s, mapped: { u: +mapped.u.toFixed(5), v: +mapped.v.toFixed(5) }, slingRing: sling, directRing: direct,
      ringErr_m: sling && direct ? +Math.hypot(sling.x - direct.x, sling.z - direct.z).toFixed(4) : null });
  }
  out.handsScreen = { u: +H.u.toFixed(4), v: +H.v.toFixed(4) };
  // 钳制：9° 最小仰角 + 0.5m 最小距离 + dz>0.6（指回自己）
  out.clamp = [];
  const probes = [
    { name: "shallow-L-9deg", w: [-3.3, 5.0] }, { name: "shallow-R-9deg", w: [3.3, 5.0] },
    { name: "side-sameRow-L", w: [-3.3, 5.3] }, { name: "side-sameRow-R", w: [3.3, 5.3] },
    { name: "hero-tap", w: [0, 5.5] }, { name: "behind-hero", w: [0, 6.6] }, { name: "behind-left", w: [-2.0, 6.4] },
    { name: "corner-br", w: [3.45, 4.0] }, { name: "corner-bl", w: [-3.45, 4.0] },
  ];
  for (const p of probes) {
    const sc = await ev(t, `__bh.worldToScreen({ x: ${p.w[0]}, z: ${p.w[1]} })`);
    if (!sc || !Number.isFinite(sc.u)) { out.clamp.push({ name: p.name, skip: "offscreen" }); continue; }
    await act(t, `__bh.ctx.pushInput("aim", { p: "down", u: ${sc.u}, v: ${sc.v}, a: ${sc.a} })`);
    await act(t, `__bh.ctx.pushInput("aim", { p: "move", u: ${sc.u}, v: ${sc.v}, a: ${sc.a} })`);
    const ring = await ringPos();
    const gun = await ev(t, GUN_JS);
    const w2 = await ev(t, `__bh.screenToWorld({ u: ${sc.u}, v: ${sc.v} })`);
    // 从枪支点到手指点的方位/仰角，判断钳制是否介入
    const hx = null;
    out.clamp.push({ name: p.name, aimed: { x: p.w[0], z: p.w[1] }, finger: { x: +w2.x.toFixed(3), z: +w2.z.toFixed(3) }, ring, gunRoll: gun?.roll ?? null });
    await act(t, clear); await sleep(150);
  }
  out.consoleErrors = await ev(t, "__bh.errors()");
  return out;
}

const t = await openTab(URL);
try {
  await wake(t);
  await waitFor(t, "!!(window.__bh && __bh.ready)", 20000, 250);
  const res = {};
  for (const e of EXPS) {
    console.error(`[p1] run ${e} ...`);
    res[e] = e === "ring" ? await expRing(t) : e === "drag" ? await expDrag(t) : await expTouch(t);
  }
  console.log(JSON.stringify(res, null, 1));
} finally { await closeTab(t).catch(() => {}); }
process.exit(0);
