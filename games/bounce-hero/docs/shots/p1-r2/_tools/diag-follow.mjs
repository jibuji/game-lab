#!/usr/bin/env node
// P1-R2 #1 诊断：枪管实际角 vs 瞄准角的逐帧曲线（拖动中 + 松手后两段）。
// 量的是**渲染出来的东西**，不是 game.js 里存的数：
//   gunDeg  = 枪卡渲染矩阵里「卡中心 -> 卡顶端(枪口)」的屏幕角
//   lineDeg = 第一段虚线中心 -> 目标圈 的屏幕角（屏幕上真的那条线）
//   wantDeg = 枪支点 -> 指针点 的屏幕角（这一帧手指要的角度）
// 屏幕像素全部用 board.js 的 project（与渲染同一台相机），视口走 Emulation。
// 用法：node docs/shots/p1-r2/_tools/diag-follow.mjs [--url ...] [--w 2208] [--h 968] [--tag before]
import { resolve } from "node:path";
import * as L from "./lib.mjs";

const arg = (n, d) => { const i = process.argv.indexOf("--" + n); return i > 0 ? process.argv[i + 1] : d; };
const W = +arg("w", 2208), H = +arg("h", 968);
const TAG = arg("tag", "before");

// ---- 页面内探针：装一个 rAF 采样器，逐帧记一行 ----
const SAMPLER = `window.__fp = { rows: [], on: false, t0: 0, cur: null };
(function(){
  const GUN = "value.e612f29", HERO = "value.0cb315f9";
  const PITCH = 40 * Math.PI / 180, HANDS_Y = 1.45, HANDS_X = 0.4, HERO_Z = 6.5, HERO_SIZE = 3.0;
  const TAN = Math.tan(70 * Math.PI / 180), BALL_Y = 0.35;
  const F = window.__fp;
  function find() {
    let gun = null, hero = null; const dots = [], labels = [], rings = [];
    let i = 0;
    for (const o of __bh.ctx.objects.values()) {
      const tx = o.sprite?.texture ?? "";
      if (tx.includes(GUN)) gun = o; else if (tx.includes(HERO)) hero = o;
      const p = o.primitive;
      // 记下在 objects Map 里的序号 = R.dots 的下标（spawn 顺序），第一格虚线就是线的起点
      if (p?.kind === "box" && p.width === 0.14 && p.depth === 0.35) { dots.push({ o, i }); }
      // 准星环按**颜色**认（暖色 #ffd34d 锁怪 / 冷灰 #9aa7b0 打墙）；暗色描边与起点小环不算
      if (p?.kind === "torus" && (o.material?.color === "#ffd34d" || o.material?.color === "#9aa7b0")) rings.push(o);
      if (o.state && o.state.t != null) labels.push(o);
      i++;
    }
    dots.sort((a, b) => a.i - b.i);
    // 注意：find() 的结果会被 F.cur 缓存，可见性必须每帧现算 —— 缓存住「还没瞄准时」的
    // 空环列表，后面整轮都量不到线（第一版就栽在这里）。
    return { gun, hero, rings, dots, labels };
  }
  // 渲染矩阵里的局部点 -> 世界（matrixWorld 是列主序 4x4）
  function worldOf(group, lx, ly, lz) {
    const e = group.matrixWorld.elements;
    return { x: e[0]*lx + e[4]*ly + e[8]*lz + e[12], y: e[1]*lx + e[5]*ly + e[9]*lz + e[13], z: e[2]*lx + e[6]*ly + e[10]*lz + e[14] };
  }
  const S = (p) => { const q = __bh.worldToScreen(p); return [q.u * innerWidth, q.v * innerHeight]; };
  const ang = (a, b) => Math.atan2(b[0] - a[0], a[1] - b[1]) * 180 / Math.PI; // 屏幕上「从 a 指到 b」，正 = 顺时针
  const dist = (a, b) => Math.hypot(b[0] - a[0], b[1] - a[1]);
  function row() {
    if (!F.on) return;
    const c = F.cur || (F.cur = find());
    const r = { t: +(performance.now() - F.t0).toFixed(1) };
    const pv = (window.__p1 && window.__p1.ptr) || null;
    r.ptr = pv && Number.isFinite(pv.x) ? [Math.round(pv.x), Math.round(pv.y)] : null;
    if (c.hero) {
      const hx = c.hero.feetPosition.x;
      const hands = { x: hx + HANDS_X, y: HANDS_Y * Math.cos(PITCH), z: HERO_Z - HANDS_Y * Math.sin(PITCH) };
      const pv = { x: hands.x, y: BALL_Y, z: hands.z - (hands.y - BALL_Y) / TAN };
      const heroTop = worldOf(__bh.view.views.get(c.hero.id).group, 0, HERO_SIZE, 0);
      r.pivot = S(pv).map(n => +n.toFixed(1));
      r.heroTopY = +S(heroTop)[1].toFixed(1);
      if (c.gun) {
        const g = __bh.view.views.get(c.gun.id).group;
        const ctr = worldOf(g, 0, 0, 0), top = worldOf(g, 0, 1.35, 0); // 卡高 GUN_L/2 = 1.35
        const ctrS = S(ctr), topS = S(top);
        r.gunDeg = +ang(ctrS, topS).toFixed(2);
        r.muzzle = topS.map(n => +n.toFixed(1));
        r.roll = +(c.gun.rotation?.roll ?? 0).toFixed(2);
        r.travelX = +(topS[0] - ctrS[0]).toFixed(1);
      }
      const ring = c.rings.find((o) => o.visible !== false) || null;
      r.ringColor = ring ? ring.material?.color ?? null : null;
      if (ring) {
        const ringS = S({ x: ring.feetPosition.x, y: BALL_Y, z: ring.feetPosition.z });
        r.ring = [+ring.feetPosition.x.toFixed(3), +ring.feetPosition.z.toFixed(3)];
        r.ringPx = ringS.map(n => +n.toFixed(1));
        r.ringVisible = true;
        const vis = c.dots.filter(d => d.o.visible !== false);
        r.dashN = vis.length;
        r.v = 2;
        if (vis.length && r.muzzle) {
          // 线的起点 = 屏幕上离枪口最近的那一格（不依赖 spawn 顺序）
          const rank = vis.map(d => { const p = d.o.feetPosition; const s = S({ x: p.x, y: BALL_Y, z: p.z }); return { s, m: dist(s, r.muzzle) }; }).sort((a, b) => a.m - b.m);
          const s0 = rank[0].s, s1 = rank[1] ? rank[1].s : ringS;
          r.tailPx = s0.map(n => +n.toFixed(1));
          r.lineDeg = +ang(s0, s1).toFixed(2);
          r.wantDeg = +ang(r.pivot, s0).toFixed(2);
          r.ptrDeg = r.ptr ? +ang(r.pivot, r.ptr).toFixed(2) : null;
          r.ptrN = (window.__p1 && window.__p1.ptrN) || 0;
          r.gapTailMuzzlePx = r.muzzle ? +dist(r.muzzle, s0).toFixed(1) : null;
          r.gapTailMuzzleY = r.muzzle ? +(r.muzzle[1] - s0[1]).toFixed(1) : null; // 正 = 线尾在枪口上方
          r.gapTailMuzzleX = r.muzzle ? +(s0[0] - r.muzzle[0]).toFixed(1) : null;
          r.ringPxFromTail = +dist(s0, ringS).toFixed(1);
        }
      } else r.ringVisible = false;
    }
    F.rows.push(r);
    requestAnimationFrame(row);
  }
  F.arm = () => { F.rows = []; F.cur = null; F.t0 = performance.now(); F.on = true; if (!F.looped) { F.looped = true; requestAnimationFrame(row); } return "armed"; };
  F.disarm = () => { F.on = false; return F.rows.length; };
})();`;

async function main() {
  const vp = { w: W, h: H, dsf: 1, mobile: false, touch: false };
  await L.ensureChrome(); await L.connect(); await L.dropStaleTabs();
  const t = await L.openGameTab(L.URL_, vp);
  const sid = t.sid;
  try {
    await L.waitForExpr(sid, "!!(window.__bh && __bh.ready)", 30000, 250);
    await L.boot(sid);
    await L.evalJs(sid, SAMPLER);
    await L.freshRun(sid, 1, 1);
    if (!(await L.toAim(sid))) throw new Error("could not reach aim phase");

    // 目标点：远端一排，方位从右扫到左（约 ±20°）
    const w2s = async (x, z) => { for (let k = 0; k < 4; k++) { const r = await L.evalJson(sid, `__bh.worldToScreen({ x: ${x}, z: ${z} })`); if (r && Number.isFinite(r.u)) return { x: r.u * W, y: r.v * H }; await L.sleep(200); } throw new Error("w2s " + x + "," + z); };
    const A = await w2s(2.6, -6.2), B = await w2s(-2.6, -6.2);
    await L.evalJs(sid, SAMPLER);
    await L.evalJs(sid, "window.__fp.arm()");
    await L.sleep(120);

    // ---- 段 A：拖动中（真实鼠标事件） ----
    await L.mouse(sid, "mousePressed", A.x, A.y);
    const steps = 26;
    for (let i = 1; i <= steps; i++) {
      await L.mouse(sid, "mouseMoved", A.x + ((B.x - A.x) * i) / steps, A.y + ((B.y - A.y) * i) / steps);
      await L.sleep(34);
    }
    const tLast = await L.evalJson(sid, "performance.now()");
    // ---- 段 B：停住不动 400ms（枪管应已落定） ----
    await L.sleep(400);
    // ---- 段 C：甩到另一侧再松手（阶跃 + 松手收敛） ----
    const C = await w2s(2.4, -4.0);
    await L.mouse(sid, "mouseMoved", C.x, C.y);
    await L.sleep(30);
    const tJump = await L.evalJson(sid, "performance.now()");
    await L.sleep(260);
    const tUp = await L.evalJson(sid, "performance.now()");
    await L.mouse(sid, "mouseReleased", C.x, C.y);
    const tRel = await L.evalJson(sid, "performance.now()");
    await L.sleep(500);
    const n = await L.evalJs(sid, "window.__fp.disarm()");
    const rows = (await L.evalJson(sid, "window.__fp.rows")) || [];
    const st = await L.evalJson(sid, "__bh.state()");
    const ins = (await L.evalJson(sid, "(window.__p1?.inputs ?? []).slice(-6)")) || [];
    const errs = await L.consoleErrors(sid);

    const t0 = (await L.evalJson(sid, "window.__fp.t0")) || 0;
    const out = {
      tag: TAG, viewport: [W, H], samples: n, t0, phase: st.phase,
      marks: { tLastMove: tLast - t0, tJump: tJump - t0, tUp: tUp - t0, tRelease: tRel - t0 },
      lastInputs: ins, consoleErrors: errs, rows,
    };
    L.saveJson(`follow-${TAG}.json`, out);
    // 摘要
    const withDeg = rows.filter((r) => r.gunDeg != null && r.lineDeg != null);
    const d1 = withDeg.map((r) => +(r.gunDeg - r.lineDeg).toFixed(2));
    const d2 = withDeg.map((r) => +(r.gunDeg - r.wantDeg).toFixed(2));
    const d3 = withDeg.filter((r) => r.ptrDeg != null).map((r) => +(r.gunDeg - r.ptrDeg).toFixed(2));
    const gaps = withDeg.filter((r) => r.gapTailMuzzlePx != null).map((r) => r.gapTailMuzzleY);
    const q = (a, p) => { const s = [...a].sort((x, y) => x - y); return s.length ? s[Math.min(s.length - 1, Math.floor(s.length * p))] : null; };
    console.log(JSON.stringify({
      tag: TAG, samples: n, phase: st.phase, consoleErrors: errs?.length ?? null,
      withDeg: withDeg.length,
      gunMinusLine_deg: { min: q(d1, 0), p50: q(d1, 0.5), max: q(d1, 0.99), absMax: d1.length ? Math.max(...d1.map(Math.abs)) : null },
      gunMinusWant_deg: { min: q(d2, 0), p50: q(d2, 0.5), max: q(d2, 0.99), absMax: d2.length ? Math.max(...d2.map(Math.abs)) : null },
      gunMinusPtr_deg: { min: q(d3, 0), p50: q(d3, 0.5), max: q(d3, 0.99), absMax: d3.length ? Math.max(...d3.map(Math.abs)) : null },
      tailMinusMuzzleY_px: { n: gaps.length, min: q(gaps, 0), p50: q(gaps, 0.5), max: q(gaps, 0.99) },
      file: resolve(L.SHOTS, `follow-${TAG}.json`),
    }, null, 1));
    await L.bye(0);
  } finally {
    await L.send("Target.closeTarget", { targetId: t.targetId }).catch(() => {});
  }
}
main().catch((e) => { console.error("[p1r2] fatal:", e?.stack || e); process.exit(1); });
