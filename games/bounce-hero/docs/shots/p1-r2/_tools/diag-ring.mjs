#!/usr/bin/env node
// P1-R2 #2 取证：准星环压住怪物血条数字的遮挡率（几何量 + 像素量两路）。
//   遮挡率 = 环的圆环面积里落在「HP 数字精灵」的屏幕矩形内的比例，以及 HP 矩形里被环压住的比例。
// 血条数字是世界里的 vector 子精灵（ctx.objects 里 state.t != null 的那个），不是 DOM。
// 用法：node docs/shots/p1-r2/_tools/diag-ring.mjs [--tag before] [--w 2208] [--h 968] [--shots 6]
import { resolve } from "node:path";
import * as L from "./lib.mjs";

const arg = (n, d) => { const i = process.argv.indexOf("--" + n); return i > 0 ? process.argv[i + 1] : d; };
const W = +arg("w", 2208), H = +arg("h", 968), N = +arg("shots", 6), TAG = arg("tag", "before");

// 环/准星的世界 -> 屏幕圆（球面高度 y=ballY 上的一圈 torus，rotation.pitch=90 平躺）
// 血条精灵：THREE.Sprite，center(0.5,0)，scale=(w,h) 米，锚在它的 feetPosition
const RINGR = `(function(){
  const BALL_Y = 0.35;
  const S = (p) => { const q = __bh.worldToScreen(p); return [q.u * innerWidth, q.v * innerHeight]; };
  const sc = (p) => { const a = S({x:p.x, y:p.y, z:p.z}), b = S({x:p.x + 0.1, y:p.y, z:p.z});
    return Math.hypot(b[0]-a[0], b[1]-a[1]) / 0.1; };  // 该深度处 1 米 = 多少像素
  let ring = null;
  const rings = [], labels = [];
  for (const o of __bh.ctx.objects.values()) {
    const p = o.primitive;
    // 只认锁定环：暖色 #ffd34d / 冷灰 #9aa7b0。暗色描边 #0b1633 和拖动起点小环 #ffe9a8 都要排掉
    if (p?.kind === "torus" && (o.material?.color === "#ffd34d" || o.material?.color === "#9aa7b0")) rings.push(o);
    if (o.state && o.state.t != null && o.visible !== false) labels.push(o);
  }
  ring = rings.find(o => o.visible !== false) || null;
  if (!ring || ring.visible === false) return { ring: null, labels: labels.length };
  const c = S({ x: ring.feetPosition.x, y: BALL_Y, z: ring.feetPosition.z });
  const k = sc({ x: ring.feetPosition.x, y: BALL_Y, z: ring.feetPosition.z });
  const RR = ring.primitive.radius ?? 0.19;
  const out = { ring: { c: c.map(n=>+n.toFixed(1)), ppm: +k.toFixed(1), rIn: +(RR * k).toFixed(1), rOut: +((RR + (ring.primitive.tube ?? 0.056)) * k).toFixed(1), tube: ring.primitive.tube, color: ring.material?.color ?? null }, labels: [] };
  // 四角括号（0.1 x 0.22 的小方块）也算进遮挡：它同样是准星的一部分
  const brk = [];
  for (const o of __bh.ctx.objects.values()) {
    const p = o.primitive;
    if (p?.kind === "box" && p.width === 0.06 && p.depth === 0.12 && o.visible !== false) {
      const yaw = ((o.rotation?.yaw ?? 0) * Math.PI) / 180;
      const hx = Math.sin(yaw) * 0.06, hz = Math.cos(yaw) * 0.06, wx = Math.cos(yaw) * 0.03, wz = -Math.sin(yaw) * 0.03;
      const a = S({ x: o.feetPosition.x - hx - wx, y: BALL_Y, z: o.feetPosition.z - hz - wz });
      const b = S({ x: o.feetPosition.x + hx + wx, y: BALL_Y, z: o.feetPosition.z + hz + wz });
      brk.push({ x0: Math.min(a[0], b[0]), x1: Math.max(a[0], b[0]), y0: Math.min(a[1], b[1]), y1: Math.max(a[1], b[1]) });
    }
  }
  out.brackets = brk.length;
  for (const lb of labels) {
    const v = __bh.view.views.get(lb.id);
    if (!v || !v.node || !v.node.isSprite) continue;
    const w = v.node.scale.x, h = v.node.scale.y;
    // 子精灵的 feetPosition 是**相对父级**的局部坐标，必须走渲染矩阵拿世界位置
    const e = v.group.matrixWorld.elements;
    const W2 = (lx, ly, lz) => S({ x: e[0]*lx + e[4]*ly + e[8]*lz + e[12], y: e[1]*lx + e[5]*ly + e[9]*lz + e[13], z: e[2]*lx + e[6]*ly + e[10]*lz + e[14] });
    const bl = W2(0, 0, 0), br = W2(w, 0, 0), tl = W2(0, h, 0);
    const x0 = Math.min(bl[0], br[0]), x1 = Math.max(bl[0], br[0]), y0 = Math.min(tl[1], bl[1]), y1 = Math.max(tl[1], bl[1]);
    const rw = x1 - x0, rh = y1 - y0;
    // 环带 + 四角括号 与矩形相交面积（40x40 数值积分）
    const inMark = (x, y) => {
      const d = Math.hypot(x - c[0], y - c[1]);
      if (d >= out.ring.rIn && d <= out.ring.rOut) return true;
      for (const q of brk) if (x >= q.x0 && x <= q.x1 && y >= q.y0 && y <= q.y1) return true;
      return false;
    };
    let hit = 0, N2 = 40;
    for (let i = 0; i < N2; i++) for (let k2 = 0; k2 < N2; k2++) {
      const x = x0 + rw * (i + 0.5) / N2, y = y0 + rh * (k2 + 0.5) / N2;
      if (inMark(x, y)) hit++;
    }
    const area = rw * rh;
    out.labels.push({ text: String(lb.state.t), rect: [+x0.toFixed(1), +y0.toFixed(1), +rw.toFixed(1), +rh.toFixed(1)],
      distC: +Math.hypot((x0+x1)/2 - c[0], (y0+y1)/2 - c[1]).toFixed(1),
      occOfLabelPct: +(100 * hit / (N2 * N2)).toFixed(1), labelPx: +area.toFixed(0) });
  }
  return out;
})()`;

async function main() {
  const vp = { w: W, h: H, dsf: 1, mobile: false, touch: false };
  await L.ensureChrome(); await L.connect(); await L.dropStaleTabs();
  const t = await L.openGameTab(L.URL_, vp);
  const sid = t.sid;
  const out = { tag: TAG, viewport: [W, H], cases: [] };
  try {
    await L.boot(sid);
    await L.freshRun(sid, 1, 1);
    if (!(await L.toAim(sid))) throw new Error("could not reach aim phase");
    const w2s = async (x, z) => { for (let k = 0; k < 4; k++) { const r = await L.evalJson(sid, `__bh.worldToScreen({ x: ${x}, z: ${z} })`); if (r && Number.isFinite(r.u)) return { x: r.u * W, y: r.v * H }; await L.sleep(200); } throw new Error("w2s"); };
    // 逐个指着还活着的怪（真实鼠标事件），量它被瞄准时的遮挡
    for (let i = 0; i < N; i++) {
      const ms = (await L.evalJson(sid, "__bh.state().monsters.filter(m => m.visible !== false).sort((a,b) => a.z - b.z)")) || [];
      if (!ms.length) break;
      const m = ms[i % ms.length];
      const p = await w2s(m.x, m.z);
      await L.mouse(sid, "mousePressed", p.x, p.y);
      await L.mouse(sid, "mouseMoved", p.x, p.y);
      await L.sleep(420);
      const g = await L.evalJson(sid, RINGR);
      out.cases.push({ i, monster: { x: m.x, z: m.z, hp: m.hpText }, pointer: p, geo: g });
      // 松在无效区：只清瞄准不发射
      await L.mouse(sid, "mouseMoved", W * 0.5, H * 1.3);
      await L.mouse(sid, "mouseReleased", W * 0.5, H * 1.3);
      await L.sleep(220);
    }
    out.consoleErrors = await L.consoleErrors(sid);
    L.saveJson(`ring-${TAG}.json`, out);
    const rows = out.cases.map((c) => ({ hp: c.monster.hp, labels: (c.geo.labels || []).length, occ: (c.geo.labels || []).map((l) => `${l.text}:${l.occOfLabelPct}%`) }));
    console.log(JSON.stringify({ tag: TAG, cases: out.cases.length, rows, consoleErrors: (out.consoleErrors || []).length, file: resolve(L.SHOTS, `ring-${TAG}.json`) }, null, 1));
    await L.bye(0);
  } finally { await L.send("Target.closeTarget", { targetId: t.targetId }).catch(() => {}); }
}
main().catch((e) => { console.error("[p1r2] fatal:", e?.stack || e); process.exit(1); });
