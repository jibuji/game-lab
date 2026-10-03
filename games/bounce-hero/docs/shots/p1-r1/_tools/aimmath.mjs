#!/usr/bin/env node
// P1-R1 瞄准链路的纯数学复核（不碰浏览器、不依赖 dev server）
// 把 scripts/game.js 的 aim 数学逐字复刻一份，用来扫参数、定位跳变。
// 注意：这是「分析副本」，不是给游戏用的实现；真修只改 scripts/game.js。
// 用法：node docs/shots/p1-r1/_tools/aimmath.mjs
import { resolve, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { B, project, unproject } from "../../../../scripts/lib/board.js";

const R_BALL = 0.14; // T.ballRadius (tuning.yml) —— game.js:14 `const R_BALL = T.ballRadius`
const HERO_LEAN = 40, HERO_Z = B.heroZ + 0.75, HANDS_Y = 1.45, HANDS_X = 0.4;
const GUN_L = 2.7, GUN_BACK = 0.42, TAN_CAM = Math.tan(70 * Math.PI / 180);
const MIN_ELEV = 9 * Math.PI / 180; // aimDir 的最小仰角

// 复刻 game.js: gunTip / pivot / gunAngle / aimDir / launchFrom / muzzle
const gunTip = (heroX, ang) => {
  const a = ang ?? 0, ly = HANDS_Y + Math.cos(a) * (GUN_L - GUN_BACK), lx = HANDS_X + Math.sin(a) * (GUN_L - GUN_BACK), lr = HERO_LEAN * Math.PI / 180;
  return { x: heroX + lx, y: ly * Math.cos(lr), z: HERO_Z - ly * Math.sin(lr) };
};
const handsW = (heroX) => { const lr = HERO_LEAN * Math.PI / 180; return { x: heroX + HANDS_X, y: HANDS_Y * Math.cos(lr), z: HERO_Z - HANDS_Y * Math.sin(lr) }; };
const muzzle = (heroX, asp, ang) => {
  const t = gunTip(heroX, ang);
  if (asp) { const sc = project(t, asp), g = unproject(sc.u, sc.v, asp); t.x = g.x; t.y = B.ballY; t.z = g.z; }
  return { x: Math.max(B.left + R_BALL + 0.02, Math.min(B.right - R_BALL - 0.02, t.x)), z: t.z - (t.y - B.ballY) / TAN_CAM };
};
const scrAng = (a, b, asp) => { const P = project(a, asp), Q = project(b, asp); return Math.atan2((Q.u - P.u) * asp, P.v - Q.v); };
const pivot = (heroX, asp) => { const t = handsW(heroX); if (asp) { const sc = project(t, asp), g = unproject(sc.u, sc.v, asp); return { x: g.x, z: g.z }; } return { x: t.x, z: t.z - (t.y - B.ballY) / TAN_CAM }; };
function gunAngle(heroX, d, asp) {
  if (!asp) return Math.atan2(d.x, -d.z * Math.sin(70 * Math.PI / 180));
  const pv = pivot(heroX, asp), want = scrAng({ x: pv.x, y: B.ballY, z: pv.z }, { x: pv.x + d.x * 3, y: B.ballY, z: pv.z + d.z * 3 }, asp), h = handsW(heroX);
  let lo = -1.65, hi = 1.65;
  for (let i = 0; i < 22; i++) { const m = (lo + hi) / 2; if (scrAng(h, gunTip(heroX, m), asp) < want) lo = m; else hi = m; }
  return (lo + hi) / 2;
}
function aimDir(p, from) {
  const m = from; let dx = p.x - m.x, dz = p.z - m.z;
  let l = Math.hypot(dx, dz);
  if (l < 0.5 || dz > 0.6) return null;
  dx /= l; dz /= l;
  const minZ = Math.sin(MIN_ELEV);
  if (-dz < minZ) { dz = -minZ; dx = Math.sign(dx) * Math.cos(MIN_ELEV); }
  return { x: dx, z: dz };
}
const ASP = 2208 / 968; // 与实测截图同尺寸

console.log("== H0 常量对齐 ==");
console.log("B.left/right/top/heroZ/ballY/half:", B.left, B.right, B.top, B.heroZ, B.ballY, B.half, "HERO_Z=", HERO_Z.toFixed(3));
const pv0 = pivot(0, ASP);
console.log("pivot(heroX=0) @asp", ASP.toFixed(3), "->", { x: +pv0.x.toFixed(3), z: +pv0.z.toFixed(3) });

console.log("\n== H1 aimDir 返回向量的模长（应当恒为 1）==");
{
  let worst = 0, worstAt = null, bad = 0, n = 0;
  for (let i = 0; i <= 4000; i++) {
    const ang = (-45 + (i / 4000) * 90) * Math.PI / 180; // -45..+45 度，含 0 度
    for (const r of [0.6, 1, 2, 5, 9, 12]) {
      const p = { x: pv0.x + Math.sin(ang) * r, z: pv0.z - Math.cos(ang) * r };
      const d = aimDir(p, pv0); n++;
      if (!d) continue;
      const m = Math.hypot(d.x, d.z);
      if (Math.abs(m - 1) > 1e-9) { bad++; if (Math.abs(m - 1) > worst) { worst = Math.abs(m - 1); worstAt = { deg: +(ang * 180 / Math.PI).toFixed(2), r, dir: d, len: m }; } }
    }
  }
  console.log(`  扫 ${n} 个方向，非单位向量 ${bad} 个；最大偏差 ${worst.toExponential(3)}`);
  if (worstAt) console.log("  最差:", JSON.stringify(worstAt));
}

console.log("\n== H2 最小仰角 9° 钳制：方位角 -> 实际发射角（正负号翻转跳变）==");
{
  const rows = [];
  for (const deg of [-6, -4, -2, -1, -0.5, -0.2, 0, 0.2, 0.5, 1, 2, 4, 6, 9, 12, 20, 35, 50, 70, 85]) {
    const a = deg * Math.PI / 180;
    const p = { x: pv0.x + Math.sin(a) * 6, z: pv0.z - Math.cos(a) * 6 };
    const d = aimDir(p, pv0);
    const out = d ? +(Math.atan2(d.x, -d.z) * 180 / Math.PI).toFixed(3) : null;
    const len = d ? +Math.hypot(d.x, d.z).toFixed(4) : null;
    rows.push({ 指的方向deg: deg, 解出的方位deg: out, 模长: len });
  }
  console.table(rows);
  const left = rows.find((r) => r.指的方向deg === -0.2).解出的方位deg;
  const right = rows.find((r) => r.指的方向deg === 0.2).解出的方位deg;
  console.log(`  -> 方位角跨过 0° 时：从 ${left}° 跳到 ${right}°，瞬时跳变 ${Math.abs(right - left).toFixed(2)}°`);
}

console.log("\n== H3 9° 钳制造成的落点误差（球飞 6m / 10m 时）==");
{
  const rows = [];
  for (const deg of [1, 2, 3, 4, 5, 6, 7, 8]) {
    const a = deg * Math.PI / 180;
    for (const r of [6, 10]) {
      const p = { x: pv0.x + Math.sin(a) * r, z: pv0.z - Math.cos(a) * r };
      const d = aimDir(p, pv0); if (!d) continue;
      const hit = { x: pv0.x + d.x * r, z: pv0.z + d.z * r };
      rows.push({ 指deg: deg, 距离m: r, 横向误差m: +(hit.x - p.x).toFixed(3), 纵向误差m: +(hit.z - p.z).toFixed(3) });
    }
  }
  console.table(rows);
}

console.log("\n== H4 枪管可达方位：scrAng(hand, tip) 关于 gunAngle a 是否单调 ==");
{
  const h = handsW(0);
  const rows = [];
  let prev = null, nonMono = 0, turning = null;
  for (let i = 0; i <= 330; i++) {
    const a = -1.65 + (i / 330) * 3.3;
    const s = scrAng(h, gunTip(0, a), ASP);
    if (prev !== null && s < prev - 1e-12) { nonMono++; if (!turning) turning = { aDeg: +(a * 180 / Math.PI).toFixed(2), prevDeg: +(prev * 180 / Math.PI).toFixed(2), nowDeg: +(s * 180 / Math.PI).toFixed(2) }; }
    prev = s;
    if (i % 30 === 0) rows.push({ aDeg: +(a * 180 / Math.PI).toFixed(1), 屏幕角deg: +(s * 180 / Math.PI).toFixed(2) });
  }
  console.table(rows);
  console.log(`  单调性破坏 ${nonMono} 次；首个转折:`, JSON.stringify(turning));
  // 枪管能表达的最大屏幕方位角
  let maxS = -9, minS = 9, maxA = 0, minA = 0;
  for (let i = 0; i <= 3300; i++) { const a = -1.65 + (i / 3300) * 3.3; const s = scrAng(h, gunTip(0, a), ASP); if (s > maxS) { maxS = s; maxA = a; } if (s < minS) { minS = s; minA = a; } }
  console.log(`  枪管屏幕方位范围: ${(minS * 180 / Math.PI).toFixed(2)}° (a=${(minA * 180 / Math.PI).toFixed(1)}°) .. ${(maxS * 180 / Math.PI).toFixed(2)}° (a=${(maxA * 180 / Math.PI).toFixed(1)}°)`);
}

console.log("\n== H5 目标点在屏幕左右边缘时，二分求解出的 a 追不追得上 ==");
{
  const rows = [];
  for (const tx of [-3.4, -3.0, -2.0, -1.0, 0, 1.0, 2.0, 3.0, 3.4]) {
    const p = { x: tx, z: -5.5 };
    const d = aimDir(p, pv0); if (!d) { rows.push({ 目标x: tx, dir: "null(无效区)" }); continue; }
    const want = scrAng({ x: pv0.x, y: B.ballY, z: pv0.z }, { x: pv0.x + d.x * 3, y: B.ballY, z: pv0.z + d.z * 3 }, ASP);
    const a = gunAngle(0, d, ASP);
    const got = scrAng(handsW(0), gunTip(0, a), ASP);
    rows.push({ 目标x: tx, 想要的屏幕角deg: +(want * 180 / Math.PI).toFixed(2), 解出a_deg: +(a * 180 / Math.PI).toFixed(2), 实际屏幕角deg: +(got * 180 / Math.PI).toFixed(2), 残差deg: +((got - want) * 180 / Math.PI).toFixed(2) });
  }
  console.table(rows);
}

console.log("\n== H6 0.5m 最小距离：贴脸区打不到 ==");
{
  const rows = [];
  for (const r of [0.2, 0.4, 0.49, 0.51, 0.6, 0.8, 1.0, 1.5, 2.0]) {
    const p = { x: pv0.x, z: pv0.z - r };
    const d = aimDir(p, pv0);
    rows.push({ 距枪口m: r, 能否瞄准: d ? "yes" : "NO(死区)" });
  }
  console.table(rows);
  // launchFrom 的 -0.45 余量：球实际出发点离手指点最近能有多远
  const p = { x: pv0.x, z: pv0.z - 0.51 };
  const d = aimDir(p, pv0);
  const tip = muzzle(0, ASP, gunAngle(0, d, ASP));
  const t = Math.max(0, Math.min((tip.x - pv0.x) * d.x + (tip.z - pv0.z) * d.z, 0.51 - 0.45));
  console.log(`  刚过死区(reach=0.51)时 launchFrom 的 t = ${t.toFixed(3)}m -> 球实际从指尖前 ${(0.51 - t).toFixed(3)}m 发出`);
}

console.log("\n== H2b 9° 钳制真正生效的区域：目标点与枪支点几乎同高(z≈5.43)的一排 ==");
{
  const rows = [];
  for (const tx of [-3.4, -3.0, -2.0, -1.0, -0.5, -0.1, 0, 0.1, 0.5, 1.0, 2.0, 3.0, 3.4]) {
    for (const tz of [5.40, 5.0, 4.5]) {
      const p = { x: tx, z: tz };
      const d = aimDir(p, pv0);
      if (!d) { rows.push({ 目标x: tx, 目标z: tz, 原始仰角deg: +(Math.atan2(-(tz - pv0.z), tx - pv0.x) * 180 / Math.PI).toFixed(2), 解: "null(死区)" }); continue; }
      const rawBearing = Math.atan2(tx - pv0.x, -(tz - pv0.z)) * 180 / Math.PI;
      const rawElev = Math.atan2(-(tz - pv0.z), tx - pv0.x) * 180 / Math.PI;
      const outBearing = Math.atan2(d.x, -d.z) * 180 / Math.PI;
      rows.push({ 目标x: tx, 目标z: tz, 原始仰角deg: +rawElev.toFixed(2), 原始方位deg: +rawBearing.toFixed(2), 解出方位deg: +outBearing.toFixed(2), 钳制: rawElev < 9 ? "YES" : "", 模长: +Math.hypot(d.x, d.z).toFixed(4) });
    }
  }
  console.table(rows);
  // 同一 x 目标、z 从 5.4 往回退：解出的方位是否连续（不跳变）
  console.log("\n  -- dx=0（正上方）时穿过 9° 钳制边界 --");
  for (const tz of [5.40, 5.35, 5.30, 5.28, 5.26, 5.20, 5.10]) {
    const d = aimDir({ x: pv0.x, z: tz }, pv0);
    console.log(`     z=${tz}  解=${d ? `(${d.x.toFixed(6)}, ${d.z.toFixed(6)}) 模长=${Math.hypot(d.x, d.z).toFixed(6)}` : "null"}`);
  }
}

console.log("\n== H8 BOSS：pickAim 用 B.half=0.42，但碰撞半宽是 T.bossHalf=0.92 ==");
{
  const BOSS_HS = 0.92, HALF = 0.42, ASPm = ASP;
  const rows = [];
  // boss 在 row 0: z = rowZ(0) = -5.5
  for (const off of [-0.9, -0.6, -0.44, -0.3, 0, 0.3, 0.44, 0.6, 0.9]) {
    const bx = 0, bz = -5.5;
    // 模拟 pickAim：指针射线从 y=0.8 往下走，找 |q.x-bx|<=0.48 && |q.z-bz|<=0.48 的怪
    // 指针打在这个 boss 前面的哪个世界点上（屏幕上点 boss 的不同横向位置）
    // 用「从 pivot 指向 boss 上 (bx+off, bz+0.9)」的射线代表「玩家点 boss 的这个位置」
    const face = bz + BOSS_HS + R_BALL;          // 球真正会碰到的近侧面
    const pick = bz + HALF + R_BALL * 0.6;       // pickAim 返回的 zf
    rows.push({ 点boss横向偏移m: off, boss真实近侧面z: +face.toFixed(3), pickAim给的z: +pick.toFixed(3), 差m: +(pick - face).toFixed(3),
      pickAim射线盒半宽: 0.48, boss半宽: BOSS_HS, 落在盒外: Math.abs(off) > 0.48 ? "YES(当空地处理)" : "" });
  }
  console.table(rows);
  console.log(`  -> boss 左右各 ${(BOSS_HS - 0.48).toFixed(2)}m（合计 ${(2 * (BOSS_HS - 0.48)).toFixed(2)}m 宽）不被 pickAim 认作 boss；`);
  console.log(`     认作时瞄点还比真实接触面近 ${(BOSS_HS + R_BALL - (HALF + R_BALL * 0.6)).toFixed(3)}m。`);
}

console.log("\n== H9 普通怪：pickAim 瞄点 vs 真实接触面 ==");
{
  const HALF = 0.42, face = HALF + R_BALL, pick = HALF + R_BALL * 0.6;
  console.log(`  普通怪：真实接触面 = half+R_BALL = ${face.toFixed(3)}m，pickAim 给 ${pick.toFixed(3)}m，差 ${(pick - face).toFixed(3)}m（只影响方向，瞄点与接触面共线）`);
}

