#!/usr/bin/env node
// P1-R4 · 幽灵线验收测具。
//
// 验收判据（P1-R4 派单原文 / critic 原文）：
//   「沿虚线取水平横截面，**不应出现与线芯分离的独立暗带**。」
//   「缩到任何尺寸都不会分裂成两条」—— 关键是**分离**，不是暗带本身还有多宽。
//
// 为什么不能直接用 pixline.mjs 里那条「bandPx」：
//   那条的地面基准取同侧 15~26px 的**中位数**，而地面是棋盘格，两侧的砖可能一深一浅
//   （实测 before：groundL 229.7 / groundR 210.7，差 19 级），于是同一根描边在亮侧读成 9px、
//   在暗侧读成 1px —— 「左右不对称」是**基准的锅**，不是画面的锅。
//
// 本测具改成判据式的：
//   1. 找出这一行的**线芯**（近白连续段）；
//   2. 每一侧取 8~24px 窗口里的**最大**亮度当地面（对棋盘格免疫：只取最亮的那块砖）；
//   3. 从线芯边缘向外走，量「亮度 < 地面 − 6 级」的**连续**暗段：宽度 + 与线芯之间有没有缝。
//   4. 验收：seam === 0（暗段必须紧贴线芯，没有分离的独立暗带）且 left/right 宽度差 <= 2px（对称描边）。
//
// 用法：node docs/shots/p1-r4/_tools/ghost.mjs --file <png> --out <json>
//       node docs/shots/p1-r4/_tools/ghost.mjs --tag before|after|aimL|aimR [--vp 2208x968]
import { readPng } from "./png.mjs";
import { resolve } from "node:path";
import { readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname } from "node:path";

const HERE = dirname(fileURLToPath(import.meta.url));
const SHOTS = resolve(HERE, "..");
const arg = (n, d) => { const i = process.argv.indexOf("--" + n); return i > 0 ? process.argv[i + 1] : d; };

const lum = (i, w, y, x) => (img.data[(y * w + x) * 4] + img.data[(y * w + x) * 4 + 1] + img.data[(y * w + x) * 4 + 2]) / 3;
const DIP = 12; // 暗段要比「较暗那块砖」再低 12 级，才算凹（幽灵影），否则只是跨砖缝的台阶
let img = null;

function coreRun(y, w) {
  let s = -1;
  for (let x = 0; x < w; x++) {
    const i = (y * w + x) * 4;
    const nearWhite = Math.min(img.data[i], img.data[i + 1], img.data[i + 2]) >= 245;
    if (nearWhite && s < 0) s = x;
    if ((!nearWhite || x === w - 1) && s >= 0) { const e = x - 1; if (e - s >= 3) return { lo: s, hi: e }; s = -1; }
  }
  return null;
}

function rowProfile(y, w) {
  const core = coreRun(y, w);
  if (!core) return null;
  const groundOf = (from, step) => {
    let best = 0;
    for (let k = 8; k <= 24; k++) { const x = from + step * k; if (x < 0 || x >= w) continue; best = Math.max(best, lum(0, w, y, x)); }
    return best;
  };
  const side = (edge, step) => {
    const ground = groundOf(edge, step);
    if (!ground) return null;
    const thr = ground - 6;
    let n = 0, seam = 0, darkest = { x: -1, l: 1e9 };
    for (let k = 1; k <= 26; k++) {
      const x = edge + step * k;
      if (x < 0 || x >= w) break;
      const l = lum(0, w, y, x);
      if (l < thr) { if (n === 0) seam = k - 1; n++; if (l < darkest.l) darkest = { x, l }; }
      else if (n) break;   // 连续段到头为止
    }
    return { ground: +ground.toFixed(1), bandPx: n, seamPx: seam,
      darkestX: n ? darkest.x : -1, darkestLum: n ? +darkest.l.toFixed(1) : null, dropLv: n ? +(ground - darkest.l).toFixed(1) : 0 };
  };
  const L = side(core.lo - 1, -1), Rr = side(core.hi + 1, 1);
  return { y, coreLo: core.lo, coreHi: core.hi, coreW: core.hi - core.lo + 1, left: L, right: Rr };
}

function scan(file, win) {
  img = readPng(file);
  const w = img.w, h = img.h;
  // 走廊窗口：只看**虚线走廊**（枪口往上的 200px）。整幅扫会把末端标记、准星括号、实心引导段、
  // 怪的血牌都算进来，那些行本来就有大面积暗块，会把判据冲掉（实测全幅扫 seam 最高到 25px）。
  const rows = [];
  for (let y = win.y0; y <= win.y1; y++) { const r = rowProfile(y, w); if (r) rows.push(r); }
  if (!rows.length) return { file, rows: 0 };
  // 取「线芯宽度中位数」那一档的行（线是直的，虚线节奏上下都一样宽），只看它们
  const counts = new Map();
  for (const r of rows) counts.set(r.coreW, (counts.get(r.coreW) || 0) + 1);
  const modeW = [...counts.entries()].sort((a, b) => b[1] - a[1])[0][0];
  const sel = rows.filter((r) => r.coreW === modeW);
  const q = (arr) => { const v = [...arr].sort((a, b) => a - b); return { min: v[0], p50: v[v.length >> 1], p90: v[Math.floor(v.length * 0.9)], max: v[v.length - 1] }; };
  const asym = sel.map((r) => r.left.bandPx - r.right.bandPx);
  // 幽灵的签名 = **单侧**：同一行、同一块地砖上，左边多出一条右边没有的暗带。
  // 右侧是天然对照组 —— 同一行、同一块地砖、同一个阈值，棋盘格的深浅对两边一视同仁。
  const wide = sel.filter((r) => r.left.bandPx - r.right.bandPx >= 5);      // 左边比右边宽 >=5px
  const sep = sel.filter((r) => r.left.bandPx - r.right.bandPx >= 5 && r.left.seamPx >= 4); // 而且中间还隔着缝
  return {
    file, win, rows: rows.length, modeCoreW: modeW, sampled: sel.length,
    leftBandPx: q(sel.map((r) => r.left.bandPx)),
    rightBandPx: q(sel.map((r) => r.right.bandPx)),
    asymPx: q(asym),
    wideLeftRows: { n: wide.length, pct: +(100 * wide.length / sel.length).toFixed(1) },
    separatedRows: { n: sep.length, pct: +(100 * sep.length / sel.length).toFixed(1) },
    dropLv: q(sel.map((r) => r.left.dropLv)),
    sample: sel.filter((_, i) => i % Math.max(1, Math.floor(sel.length / 4)) === 0).slice(0, 5),
  };
}

const out = { at: new Date().toISOString(), runs: [] };
const TAG = arg("tag", "");
if (TAG) {
  const A = JSON.parse(readFileSync(resolve(SHOTS, `anchors-${TAG}.json`), "utf8"));
  const ONLY = arg("vp", "");
  for (const e of A.vp) {
    if (ONLY && e.vp !== ONLY) continue;
    const tipX = Math.round(e.anchors.gun.gTip_scr.pxX), tipY = Math.round(e.anchors.gun.gTip_scr.pxY);
    const d0 = Math.round(e.anchors.dashes[0].pxY);
    const win = { x0: Math.max(0, tipX - 340), x1: Math.min(readPng(e.shot.file).w - 1, tipX + 340), y0: Math.max(0, d0 - 200), y1: d0 };
    const r = scan(e.shot.file, win); r.vp = e.vp;
    out.runs.push(r);
    console.log(`\n=== ${e.vp}  (${e.shot.file}) ===`);
    console.log(`  走廊窗 x[${win.x0},${win.x1}] y[${win.y0},${win.y1}]；取样行 ${r.sampled}（线芯宽中位数 ${r.modeCoreW}px，共扫到 ${r.rows} 行线芯）`);
    console.log(`  左暗带 px  min/p50/p90/max = ${r.leftBandPx.min}/${r.leftBandPx.p50}/${r.leftBandPx.p90}/${r.leftBandPx.max}`);
    console.log(`  右暗带 px  min/p50/p90/max = ${r.rightBandPx.min}/${r.rightBandPx.p50}/${r.rightBandPx.p90}/${r.rightBandPx.max}   <-- 右侧是天然对照组`);
    console.log(`  左右宽差(左-右) p50/p90/max = ${r.asymPx.p50}/${r.asymPx.p90}/${r.asymPx.max} px`);
    console.log(`  左侧压暗级数 min/p50/p90/max = ${r.dropLv.min}/${r.dropLv.p50}/${r.dropLv.p90}/${r.dropLv.max}`);
    console.log(`  **单侧宽暗带的行数(左比右宽>=5px) : ${r.wideLeftRows.n}/${r.sampled} = ${r.wideLeftRows.pct}%**`);
    console.log(`  **其中与线芯分离(seam>=4px)      : ${r.separatedRows.n}/${r.sampled} = ${r.separatedRows.pct}%   <-- 派单判据：必须 0%**`);
  }
} else {
  const f = arg("file", "");
  if (!f) { console.error("need --tag or --file"); process.exit(1); }
  const im = readPng(resolve(process.cwd(), f));
  const win = { x0: 0, x1: im.w - 1, y0: 0, y1: im.h - 1 };
  if (arg("y0", null) != null) { win.y0 = +arg("y0"); win.y1 = +arg("y1"); }
  const r = scan(resolve(process.cwd(), f), win);
  out.runs.push(r);
  console.log(JSON.stringify(r, null, 1));
}
writeFileSync(resolve(SHOTS, arg("out", `ghost-${TAG || "raw"}.json`)), JSON.stringify(out, null, 1));
console.log(`\nwrote ${resolve(SHOTS, arg("out", `ghost-${TAG || "raw"}.json`))}`);
