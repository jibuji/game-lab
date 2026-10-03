#!/usr/bin/env node
// P1-R4 · 枪管倾角 vs 瞄准线倾角：把 critic 的口径逐字搬过来，解决 P1-R3 自测与 P1-R3 盲评的冲突。
//
// 冲突原文：critic 量 B(2208x968) 枪管「向上偏左 0.64°」、瞄准线「向上偏右 0.69°」，夹角差 1.33° 且**符号相反**；
// P1-R3 自测「枪卡轴 vs 虚线轴 Δ≤0.03°」。两者必有一个量错了东西。
//
// 三个可能的口径差异，本工具逐个拆开量：
//   (1) **量的是卡还是画出来的枪管**。P1-R3 的 0.03° 是「渲染层矩阵里卡顶→卡底的轴」对「前两格虚线的轴」
//       —— 两个都是矩阵点，没有像素。critic 量的是 PNG 上**画出来的枪管细尖**。如果美术图里的枪管
//       在卡内就不是竖直的，这两个数天生差一个常数。gunart.mjs 负责第三段（美术图）。
//   (2) **枪管的像素拟合有没有把头盔/机匣吃进去**。critic 自己踩过：整段拟合得到 −0.0171（偏右 0.98°），
//       限定「逐行宽度 ≤11px」才得到 +0.0112。P1-R3 的 pixline.mjs 用的是「n ≤ 中位数×1.35」，
//       在 2208 画幅上会把头盔算进去（实测 -21.5°、rms 10.4px，纯属噪声）。
//   (3) **线芯和描边/暗带有没有被混进同一次拟合**。用近白阈值把线芯单独摘出来。
//
// 判据（critic 原文）：
//   线芯   min(RGB) >= 232 && max-min <= 20
//   深色金属 max(RGB) <= 118
//   枪管   只用逐行宽度 <= 11px 的细行（枪管在头盔以上是细尖）
//   瞄准线 只用线芯宽度 6..11px 的行
//
// 用法：node docs/shots/p1-r4/_tools/angconf.mjs --file <png> [--x0 --x1 --y0 --y1]
//       node docs/shots/p1-r4/_tools/angconf.mjs --from-anchors before
import { readPng } from "./png.mjs";
import { resolve } from "node:path";
import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname } from "node:path";

const HERE = dirname(fileURLToPath(import.meta.url));
const SHOTS = resolve(HERE, "..");
const arg = (n, d) => { const i = process.argv.indexOf("--" + n); return i > 0 ? process.argv[i + 1] : d; };

const TH = { lineMin: +arg("lineMin", 232), lineSpread: 20, metalMax: +arg("metalMax", 118), metalSpread: +arg("metalSpread", 40), thinMax: +arg("thinMax", 11) };

function fit(pts) {
  const n = pts.length; if (n < 2) return null;
  let sy = 0, sx = 0, syy = 0, syx = 0;
  for (const p of pts) { sy += p[0]; sx += p[1]; syy += p[0] * p[0]; syx += p[0] * p[1]; }
  const den = n * syy - sy * sy; if (Math.abs(den) < 1e-9) return null;
  const k = (n * syx - sy * sx) / den, c = (sx - k * sy) / n;
  let e = 0; for (const p of pts) { const d = p[1] - (k * p[0] + c); e += d * d; }
  return { dxdy: k, x0: c, deg: Math.atan(k) * 180 / Math.PI, rms: Math.sqrt(e / n), n };
}

export function angles(img, gunWin, lineWin) {
  const { w } = img;
  const px = (x, y) => { const i = (y * w + x) * 4; return [img.data[i], img.data[i + 1], img.data[i + 2]]; };
  const isLine = (p) => Math.min(p[0], p[1], p[2]) >= TH.lineMin && Math.max(p[0], p[1], p[2]) - Math.min(p[0], p[1], p[2]) <= TH.lineSpread;
  const isMetal = (p) => Math.max(p[0], p[1], p[2]) <= TH.metalMax && Math.max(p[0], p[1], p[2]) - Math.min(p[0], p[1], p[2]) <= TH.metalSpread;

  // ---- 枪管：在枪口附近的小窗里做**连通游程**跟踪 ----
  // 踩过的坑：只按「整行有多少个深色像素」取 lo/hi 是不行的 —— 同一行里 93px 外有一小块建筑阴影时，
  // lo..hi 会横跨 100 多 px，cx 直接飞到 1231（实测 y=654 n=9 cx=1231），拟合 rms 冲到 22px。
  // 正确做法：每行切成若干「连续段（允许 1px 抗锯齿断点）」，从细尖顶行往下选**离上一行中心最近**的那一段。
  const runsOf = (y) => {
    const out = []; let s = -1, last = -2;
    for (let x = gunWin.x0; x <= gunWin.x1; x++) {
      if (isMetal(px(x, y))) { if (x - last > 2) { if (s >= 0) out.push({ lo: s, hi: last }); s = x; } last = x; }
    }
    if (s >= 0) out.push({ lo: s, hi: last });
    return out.map((r) => ({ ...r, n: r.hi - r.lo + 1, cx: (r.lo + r.hi) / 2 }));
  };
  const track = []; let cur = null;
  for (let y = gunWin.y0; y <= gunWin.y1; y++) {
    const runs = runsOf(y).filter((r) => r.n >= 3);
    if (!runs.length) { if (track.length) break; else continue; }      // 还没起步就跳过空洞；起步后断开即停
    if (cur === null) { const r = runs[0]; track.push({ y, ...r }); cur = r.cx; continue; }
    const r = runs.reduce((a, b) => (Math.abs(b.cx - cur) < Math.abs(a.cx - cur) ? b : a));
    track.push({ y, ...r }); cur = r.cx;
  }
  const top = track;
  const seg = (rows) => { const g = []; let c = []; for (const r of rows) { if (!c.length || r.y === c[c.length - 1].y + 1) c.push(r); else { g.push(c); c = [r]; } } if (c.length) g.push(c); return g; };

  // ---- 瞄准线：整条线的窗（critic 拟合了 390~444 行），只用线芯宽度 6..11 的行 ----
  const lrows = [];
  for (let y = lineWin.y0; y <= lineWin.y1; y++) {
    let ln = 0, llo = -1, lhi = -1;
    for (let x = lineWin.x0; x <= lineWin.x1; x++) { if (isLine(px(x, y))) { ln++; if (llo < 0) llo = x; lhi = x; } }
    if (ln) lrows.push({ y, n: ln, lo: llo, hi: lhi, cx: (llo + lhi) / 2 });
  }
  const lgs = seg(lrows).filter((g) => g.length >= 4);

  // 瞄准线：只用线芯宽度 6..11 的行（critic 的口径），逐行取左右端点中值
  const lf = fit(lgs.flatMap((g) => g.filter((r) => r.n >= 6 && r.n <= 11).map((r) => [r.y, r.cx])));
  const lfAll = fit(lgs.flatMap((g) => g.map((r) => [r.y, r.cx])));
  // 枪管：从细尖顶行往下**连续**取窄行，一旦变宽（机匣/护木）就停 —— critic 的宽度剖面就是这么截的
  // （B: y=631 n=7 … y=655 n=10，y=656 n=14 <- 这里是机匣）。
  // 注意：不能对整段做 `n <= 11` 的过滤 —— 段一直延伸到地上的影子，中途的散点会污染拟合
  // （实测 rms 24px）。必须取「从顶行开始的连续窄行」。
  const thinRun = [];
  for (const r of top) { if (r.n >= 3 && r.n <= TH.thinMax) thinRun.push(r); else break; }
  const gthin = fit(thinRun.map((r) => [r.y, r.cx]));
  // 对照口径：不限宽度的整段（critic 说过这是错的）
  const gAll = fit(top.map((r) => [r.y, r.cx]));
  // **去掉顶上 1~3 行**的稳健口径。枪管尖那一行是半覆盖的抗锯齿行，深色阈值会把它的左右切得不对���
  // 实测 2208 画幅 y=631 只有 4px 宽、质心 1136.5，而紧接着 y=632~637 是 9px 宽、质心 1138 ——
  // 顶上那一行比下面整段左偏 1.5px，把它放进最小二乘就把斜率从 -0.065 拉到 -0.048（0.9° 的假差）。
  const gDrop = [1, 2, 3].map((k) => ({ drop: k, f: fit(thinRun.slice(k).map((r) => [r.y, r.cx])) }));
  // 逐相邻行的斜率取中位数：对单行噪声免疫，也能看出有没有中途跳变
  const deltas = [];
  for (let i = 1; i < thinRun.length; i++) deltas.push((thinRun[i].cx - thinRun[i - 1].cx) / (thinRun[i].y - thinRun[i - 1].y));
  const medDelta = deltas.length ? [...deltas].sort((a, b) => a - b)[deltas.length >> 1] : null;
  const gMed = medDelta == null ? null : { dxdy: +medDelta.toFixed(5), deg: +(Math.atan(medDelta) * 180 / Math.PI).toFixed(3), n: deltas.length };

  return {
    th: TH, gunWin, lineWin,
    barrelTipRow: top[0] ?? null,
    barrelRows: { rows: top.length, first: top[0]?.y ?? null, last: top[top.length - 1]?.y ?? null },
    barrelThin: gthin && { dxdy: +gthin.dxdy.toFixed(5), deg: +gthin.deg.toFixed(3), rms: +gthin.rms.toFixed(2), n: gthin.n },
    barrelThinDrop: gDrop.map((d) => ({ drop: d.drop, dxdy: d.f && +d.f.dxdy.toFixed(5), deg: d.f && +d.f.deg.toFixed(3), rms: d.f && +d.f.rms.toFixed(2), n: d.f && d.f.n })),
    barrelThinMedianDelta: gMed,
    barrelWhole: gAll && { dxdy: +gAll.dxdy.toFixed(5), deg: +gAll.deg.toFixed(3), rms: +gAll.rms.toFixed(2), n: gAll.n },
    lineCore: lf && { dxdy: +lf.dxdy.toFixed(5), deg: +lf.deg.toFixed(3), rms: +lf.rms.toFixed(2), n: lf.n },
    lineAll: lfAll && { dxdy: +lfAll.dxdy.toFixed(5), deg: +lfAll.deg.toFixed(3), rms: +lfAll.rms.toFixed(2), n: lfAll.n },
    deltaDeg_thinVsCore: (gthin && lf) ? +(gthin.deg - lf.deg).toFixed(3) : null,
    deltaDeg_drop2VsCore: (gDrop[1].f && lf) ? +(gDrop[1].f.deg - lf.deg).toFixed(3) : null,
    deltaDeg_medianVsCore: (gMed && lf) ? +(gMed.deg - lf.deg).toFixed(3) : null,
    deltaDeg_thinVsAll: (gthin && lfAll) ? +(gthin.deg - lfAll.deg).toFixed(3) : null,
    deltaDeg_wholeVsCore: (gAll && lf) ? +(gAll.deg - lf.deg).toFixed(3) : null,
    barrelWidthProfile: top.slice(0, 40).map((r) => ({ y: r.y, n: r.n, cx: +r.cx.toFixed(1) })),
    barrelThinRows: thinRun.map((r) => ({ y: r.y, n: r.n, cx: +r.cx.toFixed(1) })),
    lineRows: lgs.length,
  };
}

if (process.argv[1] && process.argv[1].endsWith("angconf.mjs")) {
  const fromAnchors = arg("fromAnchors", "");
  const out = { at: new Date().toISOString(), th: TH, runs: [] };
  if (fromAnchors) {
    const A = JSON.parse(readFileSync(resolve(SHOTS, `anchors-${fromAnchors}.json`), "utf8"));
    for (const e of A.vp) {
      const img = readPng(e.shot.file);
      const tipX = Math.round(e.anchors.gun.gTip_scr.pxX), tipY = Math.round(e.anchors.gun.gTip_scr.pxY);
      const r = angles(img,
        { x0: Math.max(0, tipX - 190), x1: Math.min(img.w - 1, tipX + 190), y0: Math.max(0, tipY - 60), y1: Math.min(img.h - 1, tipY + 220) },
        { x0: Math.max(0, tipX - 340), x1: Math.min(img.w - 1, tipX + 340), y0: Math.max(0, Math.round(e.anchors.dashes[0].pxY) - 200), y1: Math.round(e.anchors.dashes[0].pxY) });
      r.vp = e.vp; r.shot = e.shot.file;
      out.runs.push(r);
      console.log(`\n=== ${e.vp} ===`);
      console.log(`  枪口细尖行        : y=${r.barrelTipRow?.y}  n=${r.barrelTipRow?.n}  cx=${r.barrelTipRow?.cx}`);
      console.log(`  枪管倾角(细行<=${TH.thinMax}) : ${r.barrelThin?.deg}°  dx/dy=${r.barrelThin?.dxdy}  rms=${r.barrelThin?.rms}  n=${r.barrelThin?.n}`);
      console.log(`  枪管倾角(去顶1/2/3行)      : ${(r.barrelThinDrop || []).map((d) => `${d.drop}:${d.deg}°(n${d.n})`).join("  ")}`);
      console.log(`  枪管倾角(逐行斜率中位数)    : ${r.barrelThinMedianDelta?.deg}°  dx/dy=${r.barrelThinMedianDelta?.dxdy}  n=${r.barrelThinMedianDelta?.n}`);
      console.log(`  枪管倾角(整段对照)          : ${r.barrelWhole?.deg}°  rms=${r.barrelWhole?.rms}  n=${r.barrelWhole?.n}`);
      console.log(`  瞄准线倾角(线芯6..11px)     : ${r.lineCore?.deg}°  dx/dy=${r.lineCore?.dxdy}  rms=${r.lineCore?.rms}  n=${r.lineCore?.n}`);
      console.log(`  瞄准线倾角(全部行对照)      : ${r.lineAll?.deg}°  rms=${r.lineAll?.rms}  n=${r.lineAll?.n}`);
      console.log(`  **夹角差 细行-线芯 ${r.deltaDeg_thinVsCore}° | 去顶2行-线芯 ${r.deltaDeg_drop2VsCore}° | 中位-线芯 ${r.deltaDeg_medianVsCore}°**   (整段-线芯 ${r.deltaDeg_wholeVsCore}°)`);
      const m = e.anchors.gun;
      const cardDeg = +(Math.atan2(m.gTip_scr.pxX - m.gBack_scr.pxX, m.gBack_scr.pxY - m.gTip_scr.pxY) * 180 / Math.PI).toFixed(3);
      const d = e.anchors.dashes;
      const dashDeg = (d[1] && d[0]) ? +(Math.atan2(d[1].pxX - d[0].pxX, d[0].pxY - d[1].pxY) * 180 / Math.PI).toFixed(3) : null;
      console.log(`  [矩阵] 卡轴 ${cardDeg}°  前两格虚线轴 ${dashDeg}°  Δ=${(cardDeg != null && dashDeg != null) ? +(cardDeg - dashDeg).toFixed(3) : null}°`);
    }
  } else {
    const f = arg("file", "");
    if (!f) { console.error("need --file or --fromAnchors"); process.exit(1); }
    const img = readPng(resolve(process.cwd(), f));
    const r = angles(img,
      { x0: +arg("gx0", 0), x1: +arg("gx1", img.w - 1), y0: +arg("gy0", 0), y1: +arg("gy1", img.h - 1) },
      { x0: +arg("x0", 0), x1: +arg("x1", img.w - 1), y0: +arg("y0", 0), y1: +arg("y1", img.h - 1) });
    out.runs.push({ file: f, ...r });
    console.log(JSON.stringify(r, null, 1));
  }
  mkdirSync(SHOTS, { recursive: true });
  writeFileSync(resolve(SHOTS, arg("out", `angconf-${fromAnchors || "raw"}.json`)), JSON.stringify(out, null, 1));
  console.log(`\nwrote ${resolve(SHOTS, arg("out", `angconf-${fromAnchors || "raw"}.json`))}`);
}
