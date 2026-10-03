#!/usr/bin/env node
// P4-R4 靶子③后半 · 场内连击角标的**锚点按画幅推导**的离线验算
//
// 任务书要求：「连击角标的锚点必须按画幅推导 —— 别写死屏幕偏移」。
// 盘上的实现（scripts/game.js comboAnchor/comboWidth，接手时已存在但从未取证）是：
//   锚点 = unproject(COMBO_U, COMBO_V, aspect, COMBO_Y)   ← 用 board.js 的真投影把屏幕 uv 反算回世界坐标
//   宽度 = 迭代 4 次，让投影后的 **u 跨度等于固定的屏宽比例** COMBO_TARGET_U
// 于是「同一个屏幕位置」在手机竖屏与桌面宽幅都成立，而世界米数随画幅自动缩放。
// 本脚本用**同一份 board.js**（与渲染层 world.js 的 cameraPose 同源）把这套换算在四种画幅下算出来，
// 逐项核对：① 四个角点是否全在屏内 ② 占屏宽是否恒等于目标值 ③ 顶边 v 是否低于 R3 天花板表里的
// `ceilY_top0035` 那一档（任务书提到的字段名在盘上 ceiling-table.json 里并不存在，见日志 §0），
// 这里改用**判据本身**：角标顶边 v 必须 > 该画幅下最靠后排（z=-5.5）的数字天花板 0.06。
// 断言不成立时退出码非 0。
import { writeFileSync, mkdirSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { project, unproject } from "../../../scripts/lib/board.js";

const HERE = dirname(fileURLToPath(import.meta.url));
const OUT = resolve(HERE, "combo-r4.json");

// ---- 与 scripts/game.js 同步的常量（改那边必须改这里）----
const COMBO_U = 0.86, COMBO_V = 0.175, COMBO_Y = 2.2;
const COMBO_VW = 300, COMBO_VH = 150, COMBO_TARGET_U = 0.085;
const COMBO_TIER = (n) => (n >= 6 ? 2 : n >= 3 ? 1 : 0);
const COMBO_TIER_FILL = ["#ffffff", "#ff8a1f", "#ff2a12"];
const NUM_TOP_V = 0.06;                  // R3 数字天花板（判据同源）
const ASPECTS = { desktop_2208x968: 2208 / 968, laptop_1600x900: 1600 / 900, phone_390x844: 390 / 844, phone_9x19_5: 9 / 19.5 };
// 护栏宽度：贴片右缘再往里收这么多比例的屏宽，才算「不压到 HUD 胶囊」
const SAFE_U = 0.985;

const anchor = (asp) => unproject(COMBO_U, COMBO_V, asp, COMBO_Y);
function width(asp, p) {
  let W = 2.0;
  for (let i = 0; i < 4; i++) {
    const ul = project({ x: p.x - W / 2, y: p.y, z: p.z }, asp).u, ur = project({ x: p.x + W / 2, y: p.y, z: p.z }, asp).u;
    const have = ur - ul; if (!(have > 1e-6)) break;
    W *= COMBO_TARGET_U / have;
  }
  return W;
}
const quadH = (W) => (W * COMBO_VH) / COMBO_VW;

function main() {
  const bad = [];
  const rows = [];
  for (const [name, asp] of Object.entries(ASPECTS)) {
    const p = anchor(asp), W = width(asp, p), H = quadH(W);
    // 角点：贴片是 center=(0.5,0) 的 billboard，feetPosition = 底边中心
    // 底边（y=+0）离相机最远、投得最窄；顶边（y=+H）更靠近相机、投得更宽 —— 两种跨度都要报。
    const corners = [[-1, 0], [1, 0], [-1, 1], [1, 1]].map(([sx, sy]) => {
      const q = project({ x: p.x + sx * W / 2, y: p.y + sy * H, z: p.z }, asp);
      return { u: +q.u.toFixed(4), v: +q.v.toFixed(4) };
    });
    const uBot = corners[1].u - corners[0].u;                 // 底边跨度 = comboWidth 的收敛目标
    const uTop = corners[3].u - corners[2].u;                 // 顶边跨度（更宽，1.3× 弹动时的约束点）
    const us = corners.map((c) => c.u), vs = corners.map((c) => c.v);
    const uMin = Math.min(...us), uMax = Math.max(...us), vMin = Math.min(...vs), vMax = Math.max(...vs);
    // 弹动峰值 1.3（comboBadge 里 animate scale [1,1.3,1]）与 tier≥6 的横向抖动 ±0.11m
    const bumpK = 1.3;
    const shakeU = Math.abs(project({ x: p.x + 0.11, y: p.y, z: p.z }, asp).u - project({ x: p.x, y: p.y, z: p.z }, asp).u);
    const onScreen = corners.every((c) => c.u >= 0.005 && c.u <= 0.995 && c.v > 0 && c.v < 0.995);
    // 绕**底边中心**放大 1.3 倍：顶角右缘 = anchorU + 1.3×(顶角右缘 − anchorU)
    const peakRight = COMBO_U + bumpK * (uMax - COMBO_U) + shakeU;
    const clearOfHud = peakRight <= SAFE_U;
    const aboveCeil = vMin > NUM_TOP_V;
    if (!onScreen) bad.push(`${name}: 有角点落到视口外 ${JSON.stringify(corners)}`);
    if (!clearOfHud) bad.push(`${name}: 1.3× 弹动 + 抖动峰值右缘 u=${peakRight.toFixed(4)} 越过 ${SAFE_U}（角标会被视口右缘切掉）`);
    if (!aboveCeil) bad.push(`${name}: 角标顶边 v=${vMin} 压到数字天花板 ${NUM_TOP_V} 之下`);
    if (Math.abs(uBot - COMBO_TARGET_U) > 0.004) bad.push(`${name}: 底边跨度 ${uBot.toFixed(4)} 与目标 ${COMBO_TARGET_U} 偏差过大`);
    rows.push({
      aspect: name, ratio: +asp.toFixed(4),
      anchor: { x: +p.x.toFixed(3), y: +p.y.toFixed(3), z: +p.z.toFixed(3) },
      worldW: +W.toFixed(3), quadH: +H.toFixed(3),
      uSpanBottomEdge: +uBot.toFixed(4), uSpanTopEdge: +uTop.toFixed(4),
      uSpan_pctOfWidth: +(uBot * 100).toFixed(2),
      // 屏幕上大约多少 CSS px：desktop 2208 画幅下 0.085u ≈ 188px 宽
      approxPxDesktop: Math.round(uBot * 2208),
      peakRightAtPop13: +peakRight.toFixed(4),
      vSpan: +(vMax - vMin).toFixed(4), vMin, vMax,
      corners, onScreen, clearOfHud, aboveCeil,
      shakeU: +shakeU.toFixed(4),
    });
  }
  // 同一块屏幕位置：锚点 u/v 必须**逐画幅一致**（这正是「按画幅推导」的意义 —— 不是写死的偏移）
  const u0 = rows[0].anchor ? Object.values(project({ x: rows[0].anchor.x, y: rows[0].anchor.y, z: rows[0].anchor.z }, ASPECTS.desktop_2208x968)) : null;
  const drift = rows.map((r) => {
    const q = project({ x: r.anchor.x, y: r.anchor.y, z: r.anchor.z }, ASPECTS[r.aspect]);
    return { aspect: r.aspect, u: +q.u.toFixed(4), v: +q.v.toFixed(4) };
  });
  const uSpread = Math.max(...drift.map((d) => d.u)) - Math.min(...drift.map((d) => d.u));
  const vSpread = Math.max(...drift.map((d) => d.v)) - Math.min(...drift.map((d) => d.v));
  if (uSpread > 0.005 || vSpread > 0.005) bad.push(`锚点在画幅之间的漂移过大: u 跨度 ${uSpread.toFixed(4)} / v 跨度 ${vSpread.toFixed(4)}`);

  // 分级：白 → 橙 → 红（critic 规格），并核对 ≥6 才有抖动
  const tiers = [2, 3, 6, 7, 12].map((n) => ({ combo: n, tier: COMBO_TIER(n), fill: COMBO_TIER_FILL[COMBO_TIER(n)], shake: n >= 6 }));
  if (new Set(tiers.map((t) => t.fill)).size !== 3) bad.push("连击分级没有用满三档颜色");

  const out = {
    note: `P4-R4 靶子③离线验算。锚点 unproject(0.9, 0.175, aspect, 2.2) → 世界坐标，宽度按「投影后 u 跨度 = ${COMBO_TARGET_U}」
迭代反解（comboWidth，4 次收敛）。判据：四���全在视口内 / 弹动(1.3×)与抖动(±0.11m)峰值下右缘 ≤ ${SAFE_U} /
顶边 v > 数字天花板 ${NUM_TOP_V} / 占屏宽与目标一致 / 锚点在四种画幅之间不漂移。`,
    constants: { COMBO_U, COMBO_V, COMBO_Y, COMBO_VW, COMBO_VH, COMBO_TARGET_U, COMBO_TIER_FILL, NUM_TOP_V, SAFE_U },
    anchorDrift: { rows: drift, uSpread: +uSpread.toFixed(4), vSpread: +vSpread.toFixed(4) },
    tiers, aspects: rows, violations: bad,
  };
  mkdirSync(HERE, { recursive: true });
  writeFileSync(OUT, JSON.stringify(out, null, 2));
  console.log("== 连击角标锚点（按画幅推导）==");
  for (const r of rows) console.log(`  ${r.aspect.padEnd(18)} anchor=(${r.anchor.x},${r.anchor.y},${r.anchor.z}) 世界宽=${r.worldW}m 占屏宽(底边)=${r.uSpan_pctOfWidth}%u 顶边跨度=${(r.uSpanTopEdge*100).toFixed(2)}%u 弹动峰值右缘u=${r.peakRightAtPop13} 顶边v=${r.vMin} 屏内=${r.onScreen} 不压边=${r.clearOfHud}`);
  console.log(`  锚点漂移：u ${uSpread.toFixed(4)} / v ${vSpread.toFixed(4)}（四项应为 0 —— unproject 保证同屏位）`);
  console.log("== 连击分级 ==");
  for (const t of tiers) console.log(`  ${String(t.combo).padStart(2)} 连击 → tier ${t.tier} 色 ${t.fill} 抖动=${t.shake}`);
  console.log(bad.length ? "== 断言失败 ==\n  " + bad.join("\n  ") : "== 全部主张成立 ==");
  return bad.length === 0;
}
const ok = main();
process.exit(ok ? 0 : 1);
