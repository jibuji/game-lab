#!/usr/bin/env node
// 验证 pickAim 的等价性改写：原来每个指针事件解 41 次 unproject，现在用仿射插值只解 2 次。
// 对同一批指针位置，比对「旧实现 vs 新实现」的瞄点，并列出 boss 场景下的差异。
import { B, project, unproject } from "../../../../scripts/lib/board.js";
const R_BALL = 0.14, BOSS_HS = 0.92;

// ---- 旧实现（原样照抄 R1 之前的 game.js）
function pickAimOld(R, a) {
  const lo = unproject(a.u, a.v, a.a, 0), hi = unproject(a.u, a.v, a.a, 1);
  for (let y = 0.8; y >= 0; y -= 0.02) {
    const q = unproject(a.u, a.v, a.a, y);
    for (const b of R.blocks) if (!b.dead && Math.abs(q.x - b.x) <= 0.48 && Math.abs(q.z - b.z) <= 0.48) {
      const zf = b.z + B.half + R_BALL * 0.6, t = (zf - lo.z) / ((hi.z - lo.z) || 1e-6);
      const x = Math.max(b.x - B.half, Math.min(b.x + B.half, lo.x + t * (hi.x - lo.x)));
      return { x, y: B.ballY, z: zf };
    }
  }
  return unproject(a.u, a.v, a.a);
}
// ---- 新实现（仿射插值 + 碰撞半宽）
function pickAimNew(R, a) {
  const q0 = unproject(a.u, a.v, a.a, 0), q8 = unproject(a.u, a.v, a.a, 0.8);
  const ix = (q8.x - q0.x) / 0.8, iz = (q8.z - q0.z) / 0.8;
  for (let y = 0.8; y >= -1e-9; y -= 0.02) {
    const qx = q0.x + ix * y, qz = q0.z + iz * y;
    for (const b of R.blocks) {
      if (b.dead) continue;
      const hs = b.hs ?? B.half;
      if (Math.abs(qx - b.x) > hs + 0.06 || Math.abs(qz - b.z) > hs + 0.06) continue;
      const zf = b.z + hs + R_BALL * 0.6, t = (zf - q0.z) / ((q8.z - q0.z) || 1e-6);
      const x = Math.max(b.x - hs, Math.min(b.x + hs, q0.x + t * (q8.x - q0.x)));
      return { x, y: B.ballY, z: zf };
    }
  }
  return { x: q0.x + ix * B.ballY, y: B.ballY, z: q0.z + iz * B.ballY };
}

// 纯普通怪的板子：3x3 普通怪（B.half）
const normal = { blocks: [
  { x: -3, z: -2.5 }, { x: 0, z: -2.5 }, { x: 3, z: -2.5 },
  { x: -3, z: -4.5 }, { x: 0, z: -4.5 }, { x: 3, z: -4.5 },
].map((b) => ({ ...b, dead: false })) };
// 一个 boss 在 row0 (z=-5.5)
const boss = { blocks: [{ x: 0, z: -5.5, hs: BOSS_HS, boss: true, dead: false }] };

let n = 0, same = 0, worst = 0, worstAt = null;
for (let i = 0; i <= 120; i++) for (let j = 0; j <= 120; j++) {
  const a = { u: i / 120, v: j / 120, a: 2.282 };
  const o = pickAimOld(normal, a), w = pickAimNew(normal, a);
  n++;
  const d = Math.hypot(o.x - w.x, o.z - w.z);
  if (d < 1e-9) same++; else if (d > worst) { worst = d; worstAt = { u: +a.u.toFixed(3), v: +a.v.toFixed(3), old: [+o.x.toFixed(3), +o.z.toFixed(3)], now: [+w.x.toFixed(3), +w.z.toFixed(3)] }; }
}
console.log(`== 普通怪板：旧 vs 新 pickAim ==`);
console.log(`  扫 ${n} 个指针位置；逐位相同 ${same} 个（${(100 * same / n).toFixed(2)}%）；最大差异 ${worst.toExponential(2)} m`);
if (worstAt) console.log("  最大差异处:", JSON.stringify(worstAt));

console.log(`\n== BOSS 板：指向 boss 上不同横向位置，瞄点差多少 ==`);
const rows = [];
for (const off of [-0.9, -0.7, -0.5, -0.44, -0.2, 0, 0.2, 0.44, 0.5, 0.7, 0.9]) {
  // 屏幕上点 boss 的这个横向位置：世界点 (bx+off, bz)，用 project 造一个指针
  const wpt = { x: off, y: B.ballY, z: -5.5 };
  const s = project(wpt, 2.282);
  const a = { u: s.u, v: s.v, a: 2.282 };
  const o = pickAimOld(boss, a), w = pickAimNew(boss, a);
  rows.push({ 点boss横向偏移m: off, 旧瞄点: o ? [+o.x.toFixed(3), +o.z.toFixed(3)] : "当空地(落射线末端)", 新瞄点: [+w.x.toFixed(3), +w.z.toFixed(3)],
    瞄点差m: o ? +Math.hypot(o.x - w.x, o.z - w.z).toFixed(3) : "旧=没认出来", boss真实接触面z: +(-5.5 + BOSS_HS + R_BALL).toFixed(3) });
}
console.table(rows);
const missed = rows.filter((r) => typeof r.旧瞄点 === "string").length;
console.log(`  -> 旧实现有 ${missed}/${rows.length} 个点没把 boss 认出来；boss 真实近侧面 z = ${(-5.5 + BOSS_HS + R_BALL).toFixed(3)}，新实现给的 z = ${(-5.5 + BOSS_HS + R_BALL * 0.6).toFixed(3)}`);
