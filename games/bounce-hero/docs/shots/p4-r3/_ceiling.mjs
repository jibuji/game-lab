#!/usr/bin/env node
// P4-R3 · 跳字排版 / 天花板 / 连击角标 的**离线验算**（不开浏览器，用 scripts/lib/board.js 的真投影）
//
// 为什么要有这个：三条主张都得能被数字复核，而不是靠肉眼看截图。
//   A「字号分档封顶 + 不再出屏」→ 各字符数在四种取景下的世界尺寸、峰值屏高占比、以及出生点的墨迹顶 v；
//   B「任何连撞下数字都完整在屏内」→ 天花板 y、出生 y、上飘量、数字塔能叠几级；
//   C「连击角标钉在同一屏幕位置」→ 三种取景下的锚点世界坐标、占屏宽、顶边 v。
// 常量与 scripts/game.js 一一对应（改那边必须改这边），断言不成立时退出码非 0。
// 输出：docs/shots/p4-r3/ceiling-table.json
import { writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { project, unproject } from "../../../scripts/lib/board.js";

const HERE = dirname(fileURLToPath(import.meta.url));

// ---- 与 scripts/game.js 同步的常量 ----
const NUM_FS = 82, NUM_ADV = NUM_FS * 0.6, NUM_PAD = NUM_FS * 0.5;
const NUM_VH = 104, NUM_INK = NUM_VH - 9;
const NUM_SCREEN_H = 0.038, NUM_SCREEN_STEP = 0.07, NUM_SCREEN_MIN = 0.72;
const NUM_TOP_V = 0.06;
const PEAK = { hit: 1.5, crit: 1.72, rally: 1.9, freeze: 1.5, heal: 1.5, hurt: 1.5, blast: 1.5, zap: 1.5, poison: 1.5, burn: 1.5, rocket: 1.5 };
const MUL = { hit: 1.0, crit: 1.22, rally: 1.1, freeze: 0.82, heal: 0.92, hurt: 0.96, blast: 0.94, zap: 0.85, poison: 0.85, burn: 0.88, rocket: 0.98 };
const RISE = { hit: 0.5, crit: 0.7, rally: 0.9, freeze: 0.5, heal: 0.5, hurt: 0.5, blast: 0.5, zap: 0.5, poison: 0.5, burn: 0.5, rocket: 0.5 };
const SPAWN_Y = 0.98;
const ASPECTS = { desktop_2208x968: 2208 / 968, laptop_1600x900: 1600 / 900, phone_9x16: 9 / 16, phone_9x19_5: 9 / 19.5 };
const ROWS = [-5.5, -4.5, -2.5, 0, 2, 4];   // 最后排 -> 前排

const viewW = (text) => { const len = Math.max(1, String(text).length); return Math.max(200, Math.ceil((len * NUM_ADV + NUM_PAD) / 8) * 8); };
const targetH = (text, mul) => NUM_SCREEN_H * Math.max(NUM_SCREEN_MIN, 1 - NUM_SCREEN_STEP * Math.max(0, String(text).length - 3)) * mul;
const inkH = (a, x, z, baseY, peakK, tv) => {
  const vAt = (h) => project({ x, y: baseY + h, z }, a).v, v0 = vAt(0);
  let h = 1;
  for (let i = 0; i < 6; i++) { const have = Math.abs(vAt(h) - v0); if (!(have > 1e-7)) break; h *= tv / have; }
  return h / peakK;
};
const ceilY = (a, z, inkTopH) => {
  const topV = (y) => project({ x: 0, y: y + inkTopH, z }, a).v;
  const LO = 0.05, HI = 20;
  if (topV(LO) <= NUM_TOP_V) return Infinity;      // 前排：约束不起作用
  if (topV(HI) > NUM_TOP_V) return LO;
  let lo = LO, hi = HI;
  for (let i = 0; i < 14; i++) { const m = (lo + hi) / 2; if (topV(m) > NUM_TOP_V) lo = m; else hi = m; }
  return hi - 0.01;
};
// 数字塔能叠几级（复刻 popNumber 里的 step/lim 逻辑）
const towerDepth = (a, z, inkTopH) => {
  const lim = ceilY(a, z, inkTopH);
  const y0 = Math.min(SPAWN_Y, lim), rise = lim - y0 <= 0.02 ? -0.5 * 0.75 : Math.min(0.5, lim - y0);
  let y = y0 + Math.max(0, rise), d = 1;
  for (let i = 0; i < 8; i++) { const step = Math.min(0.52, Math.max(0.12, (lim - y) / 3)); if (y + step > lim + 1e-6) break; y += step; d++; }
  return { levels: lim === Infinity ? 9 : d, topY: lim === Infinity ? null : +y.toFixed(3), lim: lim === Infinity ? null : +lim.toFixed(3) };
};

function main() {
  const bad = [];
  // ---- A 字号分档 ----
  const a = ASPECTS.desktop_2208x968;
  const sizes = [];
  for (const text of ["-55", "-330", "-1024", "-14235", "-1234567"]) {
    for (const kind of ["hit", "crit"]) {
      const pk = PEAK[kind], tv = targetH(text, MUL[kind]), ih = inkH(a, 0, -5.5, SPAWN_Y, pk, tv);
      const w = (ih / NUM_INK) * viewW(text);
      sizes.push({ text, kind, len: String(text).length, viewBoxW: viewW(text), targetScreenH: +tv.toFixed(4), inkWorldM: +ih.toFixed(3), worldW_m: +w.toFixed(3), clippedInViewBox: String(text).length * NUM_ADV > viewW(text) });
    }
  }
  const h3 = sizes.find((s) => s.text === "-330" && s.kind === "hit"), h6 = sizes.find((s) => s.text === "-14235" && s.kind === "hit");
  // 旧口径对照：R3 之前固定 4.6m / viewBox 220 / 无屏高归一
  const OLD_K = 4.6 / 220;
  const oldPerM = Math.abs(project({ x: 0, y: 3, z: -5.5 }, a).v - project({ x: 0, y: 2.5, z: -5.5 }, a).v) / 0.5;
  const oldBackScreenH = +(82 * OLD_K * 1.5 * oldPerM).toFixed(4);
  const newBackScreenH = +(sizes.find((s) => s.text === "-330" && s.kind === "hit").targetScreenH).toFixed(4);
  if (sizes.some((s) => s.clippedInViewBox)) bad.push("A1: 有字号在自适应 viewBox 里仍被横向裁切");
  if (oldBackScreenH <= 0.09) bad.push("A2: 对照组失效（旧固定 4.6m 在最后一排的峰值屏高占比应 >9%）");
  if (newBackScreenH >= oldBackScreenH * 0.6) bad.push(`A3: 屏高归一没生效（新 ${newBackScreenH} vs 旧 ${oldBackScreenH}）`);
  if (!(h6.worldW_m > h3.worldW_m * 1.1)) bad.push("A4: 六位数的世界宽度没有随 viewBox 变宽而增加（屏高归一 + 字符数分档后应当变宽）");

  // ---- B 天花板 / 出生 / 上飘 / 塔深 ----
  const ceil = [];
  for (const [name, asp] of Object.entries(ASPECTS)) {
    for (const z of ROWS) {
      for (const [text, kind] of [["-330", "hit"], ["-14235", "hit"], ["-330", "crit"], ["-1024", "rally"]]) {
        const pk = PEAK[kind], ih = inkH(asp, 0, z, SPAWN_Y, pk, targetH(text, MUL[kind])), it = ih * pk;
        const lim = ceilY(asp, z, it), y0 = Math.min(SPAWN_Y, lim), rise = lim - y0 <= 0.02 ? -RISE[kind] * 0.75 : Math.min(RISE[kind], lim - y0);
        const topV = project({ x: 0, y: y0 + Math.max(0, rise) + it, z }, asp).v;
        const t = towerDepth(asp, z, it);
        const towerTopV = t.topY == null ? null : project({ x: 0, y: t.topY + it, z }, asp).v;
        ceil.push({ aspect: name, z, kind, text, inkTopM: +it.toFixed(3), ceilY: lim === Infinity ? "inf" : +lim.toFixed(3), spawnY: +y0.toFixed(3), rise: +rise.toFixed(3), inkTopV_at_peak: +topV.toFixed(4), ok: topV >= NUM_TOP_V - 1e-4, towerLevels: t.levels, towerTopV: towerTopV == null ? "inf(前排不设限)" : +towerTopV.toFixed(4) });
      }
    }
  }
  if (ceil.some((c) => !c.ok)) bad.push("B1: 有条目在峰值那一帧的墨迹顶仍越过 NUM_TOP_V");
  if (ceil.some((c) => typeof c.towerTopV === "number" && c.towerTopV < NUM_TOP_V - 1e-4)) bad.push("B2: 数字塔的顶层仍越过 NUM_TOP_V");
  if (ceil.some((c) => c.spawnY < 0.9)) bad.push("B4: 有条目的出生点被压到 0.9m 以下（数字会糊进怪身里）");
  const backHit = ceil.filter((c) => c.z === -5.5 && c.aspect === "desktop_2208x968" && c.kind === "hit" && c.text === "-330");
  const midHit = ceil.filter((c) => c.z === -2.5 && c.aspect === "desktop_2208x968" && c.kind === "hit" && c.text === "-330");
  if (backHit[0].towerLevels < 2) bad.push("B3: 最后一排的数字塔深度 <2 级");
  if (midHit[0].towerLevels < 6) bad.push("B5: 中排的数字塔深度 <6 级（压测场景下应当仍能叠出可读的塔）");

  // ---- C 连击角标 ----
  const combo = [];
  for (const [name, asp] of Object.entries(ASPECTS)) {
    const p = unproject(0.86, 0.175, asp, 2.2);
    let W = 2.0;
    for (let i = 0; i < 6; i++) { const ul = project({ x: p.x - W / 2, y: p.y, z: p.z }, asp).u, ur = project({ x: p.x + W / 2, y: p.y, z: p.z }, asp).u; W *= 0.085 / (ur - ul); }
    const quadH = W * (150 / 300);
    const corners = [[-1, 0], [1, 0], [-1, 1], [1, 1]].map(([sx, sy]) => { const q = project({ x: p.x + sx * W / 2, y: p.y + sy * quadH, z: p.z }, asp); return { u: +q.u.toFixed(3), v: +q.v.toFixed(3) }; });
    combo.push({ aspect: name, anchor: { x: +p.x.toFixed(2), y: +p.y.toFixed(2), z: +p.z.toFixed(2) }, worldW: +W.toFixed(3), quadH: +quadH.toFixed(3), uWidth: +(2 * 0.085).toFixed(4), corners,
      // 弹出 1.3 倍是绕**底边中心**放大：总宽 0.085u → 峰值 0.1105u，半宽 0.0553u
      rightMarginAtPop: +(1 - (0.86 + (0.085 * 1.3) / 2)).toFixed(4),
      fullyOnScreen: corners.every((c) => c.u >= 0.005 && c.u <= 0.995 && c.v > 0) });
  }
  if (combo.some((c) => !c.fullyOnScreen)) bad.push("C1: 连击角标在某种取景下有角点落到屏外");
  if (combo.some((c) => c.rightMarginAtPop < 0.05)) bad.push("C2: 角标右缘在弹出峰值时离屏边不足 5%");

  writeFileSync(resolve(HERE, "ceiling-table.json"), JSON.stringify({
    note: "P4-R3 离线验算。inkTopV_at_peak = 出生点上飘到位、且弹出曲线处在峰值缩放时的墨迹顶屏幕 v；towerTopV = 数字塔叠满之后的同一量。判据 >= NUM_TOP_V(0.06)。",
    constants: { NUM_FS, NUM_ADV, NUM_PAD, NUM_VH, NUM_INK, NUM_SCREEN_H, NUM_SCREEN_STEP, NUM_SCREEN_MIN, NUM_TOP_V, SPAWN_Y },
    screenHeightComparison: { old_fixed_4_6m_backRow: oldBackScreenH, new_normalized_backRow: newBackScreenH, ratio: +(oldBackScreenH / newBackScreenH).toFixed(2) },
    sizes, ceiling: ceil, combo, violations: bad,
  }, null, 2));

  console.log("== A 字号分档（最后一排 z=-5.5）==");
  for (const s of sizes) console.log(`  ${s.text.padEnd(9)} ${s.kind.padEnd(5)} viewBoxW=${String(s.viewBoxW).padStart(3)} 目标屏高=${(s.targetScreenH * 100).toFixed(2)}% 世界宽=${s.worldW_m}m 墨迹高=${s.inkWorldM}m 横向裁切=${s.clippedInViewBox}`);
  console.log(`  对照：R3 之前固定 4.6m 在最后一排的峰值屏高 = ${(oldBackScreenH * 100).toFixed(2)}%（新口径 ${(newBackScreenH * 100).toFixed(2)}%，缩小 ${(oldBackScreenH / newBackScreenH).toFixed(1)}×）`);
  console.log("== B 天花板（判据 墨迹顶 v >= 0.06）==");
  for (const c of ceil.filter((x) => x.aspect === "desktop_2208x968" || (x.aspect === "phone_9x19_5" && x.z === -5.5)))
    console.log(`  ${c.aspect.padEnd(18)} z=${String(c.z).padStart(5)} ${c.kind.padEnd(5)} ${c.text.padEnd(8)} 墨迹顶高=${c.inkTopM}m 天花板=${c.ceilY} 出生=${c.spawnY} 上飘=${c.rise} 峰值墨迹顶v=${c.inkTopV_at_peak} 塔深=${c.towerLevels} 塔顶v=${c.towerTopV} 合规=${c.ok}`);
  console.log("== C 连击角标 ==");
  for (const c of combo) console.log(`  ${c.aspect.padEnd(18)} anchor=(${c.anchor.x},${c.anchor.y},${c.anchor.z}) 世界宽=${c.worldW}m 占屏宽=${(c.uWidth * 100).toFixed(1)}%u 角点u=[${c.corners.map((k) => k.u).join(",")}] 弹出峰值右缘余量=${(c.rightMarginAtPop * 100).toFixed(1)}%u 全部在屏内=${c.fullyOnScreen}`);
  console.log(bad.length ? "== 断言失败 ==\n  " + bad.join("\n  ") : "== 全部主张成立 ==");
  return bad.length === 0;
}
main() && process.exit(0);
process.exit(1);
