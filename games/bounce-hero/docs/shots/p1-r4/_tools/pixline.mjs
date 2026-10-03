#!/usr/bin/env node
// P1-R4 像素量测：从 PNG 截图里独立量「线尾 / 可见枪口 / 间距 / 线倾角 / 枪管倾角 / 外推轴偏差」，
// 再从同一张图里量落影的宽度与压暗级数。全部读**屏幕像素**，不读游戏空间变量 ——
// r2 就是死在「游戏空间归零、屏幕还差 65px」上，所以这一半必须独立于 game.js 的任何变量存在。
//
// 量法照抄 critic 的（docs/critic-trials/P1-r2-blind.md「量测方法」可复现一节）：
//   * 线：min(R,G,B) >= 阈值 的近白掩膜（线的自发光白 vs 浅色地砖）；
//   * 枪口：中性深色金属 max<=72 && max-min<=18（排掉红围巾/橄榄绿头盔/肤色）；
//   * 倾角：逐行取左右端点中值作中心，再对 (y,x) 最小二乘；
//   * 共线：把线的拟合方向外推到枪口高度，与该高度枪口掩膜的重心比。
//
// 用法：node docs/shots/P1-R4/_tools/pixline.mjs --tag before [--vp 2208x968] [--out measure-before.json]
import { readFileSync } from "node:fs";
import { resolve, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { readPng } from "./png.mjs";

const HERE = dirname(fileURLToPath(import.meta.url));
const SHOTS = resolve(HERE, "..");
const arg = (n, d) => { const i = process.argv.indexOf("--" + n); return i > 0 ? process.argv[i + 1] : d; };

const LINE_MIN = +arg("lineMin", 245); // 近白阈值（线本体 252,251,250；地砖 218,234,237）
const METAL_MAX = +arg("metalMax", 96); // 枪管中性深色金属的最亮通道上限
const METAL_SPREAD = +arg("metalSpread", 26); // max-min：金属低色度
const MIN_ROW = +arg("minRow", 3); // 一行至少几个近白像素才算「线在这一行」

const lum = (p) => (p[0] + p[1] + p[2]) / 3;

function fit(pts) {
  const n = pts.length; if (n < 2) return null;
  let sy = 0, sx = 0, syy = 0, syx = 0;
  for (const p of pts) { sy += p[0]; sx += p[1]; syy += p[0] * p[0]; syx += p[0] * p[1]; }
  const den = n * syy - sy * sy; if (Math.abs(den) < 1e-9) return null;
  const k = (n * syx - sy * sx) / den, c = (sx - k * sy) / n;
  let e = 0; for (const p of pts) { const d = p[1] - (k * p[0] + c); e += d * d; }
  return { dxdy: k, x0: c, rms: Math.sqrt(e / n), n, deg: Math.atan(k) * 180 / Math.PI };
}

/** 一张图 + 一组锚点 -> 全部像素量测。 */
export function measure(img, anchor, opt = {}) {
  const lineMin = opt.lineMin ?? LINE_MIN, metalMax = opt.metalMax ?? METAL_MAX, metalSpread = opt.metalSpread ?? METAL_SPREAD;
  const { w, h } = img;
  const px = (x, y) => { const i = (y * w + x) * 4; return [img.data[i], img.data[i + 1], img.data[i + 2], img.data[i + 3]]; };
  const isLine = (p) => Math.min(p[0], p[1], p[2]) >= lineMin;
  const isMetal = (p) => Math.max(p[0], p[1], p[2]) <= metalMax && Math.max(p[0], p[1], p[2]) - Math.min(p[0], p[1], p[2]) <= metalSpread;

  // 走廊窗口：从画面上方到锚定的枪口高度、横向以锚定的枪口 x 为中心（±WIN）。
  const tipX = Math.round(anchor.gun.gTip_scr.pxX), tipY = Math.round(anchor.gun.gTip_scr.pxY);
  const WIN = opt.win ?? 340;
  const x0 = Math.max(0, tipX - WIN), x1 = Math.min(w - 1, tipX + WIN);
  // 拟合窗：往上 200px（够拟合出倾角），往下只留 70px —— 再往下就是斑马线（纯白），会把线尾量飞
  const yTop = Math.max(0, Math.round(anchor.dashes[0].pxY) - (opt.up ?? 200));
  const yBot = Math.min(h - 1, Math.round(anchor.dashes[0].pxY) + (opt.down ?? 70));

  // ---- 1. 线：逐行近白像素 ----
  const rows = [];
  for (let y = yTop; y <= yBot; y++) {
    let n = 0, lo = -1, hi = -1;
    for (let x = x0; x <= x1; x++) { if (isLine(px(x, y))) { n++; if (lo < 0) lo = x; hi = x; } }
    if (n >= MIN_ROW) rows.push({ y, n, lo, hi, cx: (lo + hi) / 2 });
  }
  // 虚线有间隔：只取「连续段」的行，尾部取最后一个连续段
  let groups = [], cur = [];
  for (const r of rows) { if (!cur.length || r.y === cur[cur.length - 1].y + 1) cur.push(r); else { groups.push(cur); cur = [r]; } }
  if (cur.length) groups.push(cur);
  const body = groups.filter((g) => g.length >= 4);
  const fitPts = body.flatMap((g) => g.map((r) => [r.y, r.cx]));
  const fitLine = fit(fitPts);
  const lastGroup = body[body.length - 1] || [];
  const tail = lastGroup.length ? lastGroup[lastGroup.length - 1] : null;
  // 末端横向偏差有两个口径：(lo+hi)/2 只取最后一行，而虚线末端的**斜切端面**（0.14m 宽的面，
  // 枪管偏 16° 时两端高低差 2.3px）会被抗锯齿切掉一半 -> 那个中点天生偏 1~3px，量的不是线的轴。
  // 末 4 行的**质心**才是「这条线在这里到底在哪」。
  const tailRows = lastGroup.slice(-Math.min(4, lastGroup.length));
  let sx = 0, sn = 0;
  for (const r of tailRows) { for (let x = r.lo; x <= r.hi; x++) if (isLine(px(x, r.y))) { sx += x; sn++; } }
  const tailCentroid = sn ? { x: sx / sn, y: tailRows[tailRows.length - 1].y, n: sn } : null;
  const headGroup = body[0] || [];
  const head = headGroup.length ? headGroup[0] : null;
  // 虚线节奏
  const dashRects = body.map((g) => ({ y0: g[0].y, y1: g[g.length - 1].y, len: g[g.length - 1].y - g[0].y + 1, wMed: median(g.map((r) => r.n)) }));
  const rhythm = dashRects.length > 1 ? {
    n: dashRects.length,
    dashLenMed: median(dashRects.map((d) => d.len)),
    gapMed: median(dashRects.slice(1).map((d, i) => d.y0 - dashRects[i].y1 - 1)),
    widthMed: median(dashRects.map((d) => d.wMed)),
  } : null;

  // ---- 2. 枪：中性深色金属，在英雄卡附近 ----
  const gx0 = Math.max(0, tipX - 190), gx1 = Math.min(w - 1, tipX + 190);
  const gyTop = Math.max(0, tipY - 60), gyBot = Math.min(h - 1, tipY + 220);
  const mrows = [];
  for (let y = gyTop; y <= gyBot; y++) {
    let n = 0, lo = -1, hi = -1;
    for (let x = gx0; x <= gx1; x++) { if (isMetal(px(x, y))) { n++; if (lo < 0) lo = x; hi = x; } }
    if (n > 0) mrows.push({ y, n, lo, hi, cx: (lo + hi) / 2 });
  }
  // 枪管 = 从上往下第一段连续金属（枪身更宽、往下会断），取它的顶行作「可见枪口」
  let mgroups = [], mcur = [];
  for (const r of mrows) { if (!mcur.length || r.y === mcur[mcur.length - 1].y + 1) mcur.push(r); else { mgroups.push(mcur); mcur = [r]; } }
  if (mcur.length) mgroups.push(mcur);
  const barrel = mgroups[0] || [];
  const barrelTip = barrel.length ? barrel[0] : null;
  // 枪管倾角：取前若干行窄管段拟合（避开护木/手臂）
  const narrow = barrel.filter((r, i) => i > 2 && r.n <= median(barrel.map((b) => b.n)) * 1.35).slice(0, 60);
  const fitGun = fit(narrow.map((r) => [r.y, r.cx]));

  // ---- 3. 线-枪关系 ----
  // opt.tipXY: 用**给定**的枪口像素当参考（英雄卡藏起来时量不到金属掩膜，只能用矩阵声明的那个点）。
  // 声明点本身也是像素坐标，所以这条路径仍然是「屏幕像素 vs 屏幕像素」，不是拿游戏空间变量自证。
  const tipRef = opt.tipXY ? { cx: opt.tipXY[0], y: opt.tipXY[1] } : barrelTip;
  let gap = null;
  if (tail && tipRef) {
    const d = Math.hypot(tail.cx - tipRef.cx, tail.y - tipRef.y);
    gap = { distPx: +d.toFixed(2), dxPx: +(tail.cx - tipRef.cx).toFixed(2), dyPx: +(tail.y - tipRef.y).toFixed(2), ref: opt.tipXY ? "declared-gunTip" : "pixel-metal" };
  }
  let extrap = null;
  if (fitLine && tipRef) {
    const ax = fitLine.x0 + fitLine.dxdy * tipRef.y;
    extrap = { atBarrelTipY: tipRef.y, axisX: +ax.toFixed(2), barrelTipX: +tipRef.cx.toFixed(2), lateralErrPx: +(ax - tipRef.cx).toFixed(2), ref: opt.tipXY ? "declared-gunTip" : "pixel-metal" };
  }
  let gapC = null;
  if (tailCentroid && tipRef) {
    gapC = { distPx: +Math.hypot(tailCentroid.x - tipRef.cx, tailCentroid.y - tipRef.y).toFixed(2), dxPx: +(tailCentroid.x - tipRef.cx).toFixed(2), dyPx: +(tailCentroid.y - tipRef.y).toFixed(2) };
  }
  let extrap2 = null;
  if (fitLine && barrel.length) {
    const deep = barrel[barrel.length - 1];
    const ax = fitLine.x0 + fitLine.dxdy * deep.y;
    extrap2 = { y: deep.y, axisX: +ax.toFixed(2), gunX: +deep.cx.toFixed(2), lateralErrPx: +(ax - deep.cx).toFixed(2) };
  }

  // ---- 4. 落影剖面：穿过某一段虚线的一行，左右各扫 N px ----
  // 「暗带宽」必须按**连续暗带**量，不能量到「最暗的那个像素」就停 —— R2 自测报的「3px」就是这么来的，
  // 实际那一行左边有 11px 连续暗带。判据：亮度 < 该侧地面亮度 - 12，连续到头为止。
  const mid = body.length ? body[Math.floor(body.length / 2)] : null;
  const profRow = opt.profRow ?? (mid ? mid[Math.floor(mid.length / 2)].y : 0);
  let shadow = null;
  const pr = Math.round(profRow);
  if (pr > 0 && pr < h && mid) {
    const lineXs = []; for (let x = x0; x <= x1; x++) if (isLine(px(x, pr))) lineXs.push(x);
    if (lineXs.length) {
      const lx = Math.min(...lineXs), rx = Math.max(...lineXs);
      const scan = (from, to, step) => { const arr = []; for (let x = from; step > 0 ? x <= to : x >= to; x += step) arr.push({ x, rgb: px(x, pr).slice(0, 3) }); return arr; };
      const left = scan(lx - 1, lx - 26, -1), right = scan(rx + 1, rx + 26, 1);
      // 地面本身是**棋盘格**，拿 26px 外的单点当基准会把相邻的深色砖算成「暗带」。
      // 改成取同侧 15~26px 的中位数当地面，再从线的边缘往外走连续段（允许 1px 抗锯齿断点）。
      const med = (a) => { const s = [...a].sort((x, y) => x - y); return s.length ? s[s.length >> 1] : 0; };
      const far = (arr) => arr.slice(Math.min(12, arr.length - 6)).map((s) => lum(s.rgb));
      const gL = far(left).length ? med(far(left)) : lum(left[left.length - 1].rgb);
      const gR = far(right).length ? med(far(right)) : lum(right[right.length - 1].rgb);
      const band = (arr, ground) => {
        const thr = ground - 8; let n = 0, gap = 0, darkest = arr[0];
        for (const s of arr) {
          if (lum(s.rgb) < thr) { n++; gap = 0; if (lum(s.rgb) < lum(darkest.rgb)) darkest = s; }
          else if (n && ++gap > 1) break;
        }
        return { bandPx: n, darkestX: darkest.x, darkestRGB: darkest.rgb, dropLv: +(ground - lum(darkest.rgb)).toFixed(1) };
      };
      const bL = band(left, gL), bR = band(right, gR);
      const cxL = lx - bL.bandPx / 2, cxR = rx + (bR.bandPx + 1) / 2;
      shadow = {
        row: pr, lineX: [lx, rx], lineWidthPx: rx - lx + 1,
        groundLumL: +gL.toFixed(1), groundLumR: +gR.toFixed(1),
        left: bL, right: bR,
        bandSymPx: Math.abs(bL.bandPx - bR.bandPx),
        centreOffsetPx: +(((cxL + cxR) / 2) - ((lx + rx) / 2)).toFixed(2),
        profileLeft: left.map((s) => s.x + ":" + s.rgb.join(",")).join(" "),
        profileRight: right.map((s) => s.x + ":" + s.rgb.join(",")).join(" "),
      };
    }
  }

  // ---- 5. 锚点声明值（游戏空间 -> 屏幕像素，渲染层自己算的） ----
  const A = anchor;
  const declared = {
    gunTip_world: A.gun.gTip, gunTip_px: [A.gun.gTip_scr.pxX, A.gun.gTip_scr.pxY],
    dash0_world: { x: A.dashes[0].x, y: A.dashes[0].y, z: A.dashes[0].z }, dash0_px: [A.dashes[0].pxX, A.dashes[0].pxY],
    declaredGapPx: +(Math.hypot(A.dashes[0].pxX - A.gun.gTip_scr.pxX, A.dashes[0].pxY - A.gun.gTip_scr.pxY)).toFixed(2),
    // 枪管屏幕倾角（锚点：卡顶 -> 卡底），与线的倾角比
    barrelAxisDeg: +(Math.atan2(A.gun.gTip_scr.pxX - A.gun.gBack_scr.pxX, A.gun.gBack_scr.pxY - A.gun.gTip_scr.pxY) * 180 / Math.PI).toFixed(3),
    barrelAxisDegFromLen: +(Math.atan2(A.gun.gTip_scr.pxX - A.gun.gBack_scr.pxX, A.gun.gBack_scr.pxY - A.gun.gTip_scr.pxY) * 180 / Math.PI).toFixed(3),
    gunAxisFromMatrix: null,
    dashAxisDeg: (A.dashes[1] && A.dashes[0]) ? +(Math.atan2(A.dashes[1].pxX - A.dashes[0].pxX, A.dashes[0].pxY - A.dashes[1].pxY) * 180 / Math.PI).toFixed(3) : null,
  };

  return {
    png: [w, h], dpr: A.dpr, css: A.css,
    line: { minThreshold: lineMin, rowsFound: rows.length, segments: body.length, head, tail, tailCentroid, fit: fitLine && { dxdy: +fitLine.dxdy.toFixed(5), deg: +fitLine.deg.toFixed(3), rms: +fitLine.rms.toFixed(2), n: fitLine.n }, rhythm },
    gun: { metalMax, metalSpread, barrelTip, barrelRows: barrel.length, barrelBottom: barrel.length ? barrel[barrel.length - 1] : null, fit: fitGun && { dxdy: +fitGun.dxdy.toFixed(5), deg: +fitGun.deg.toFixed(3), rms: +fitGun.rms.toFixed(2), n: fitGun.n } },
    relation: { gap, gapCentroid: gapC, extrapAtBarrelTip: extrap, extrapAtBarrelBottom: extrap2, angleDeltaDeg: (fitGun && fitLine) ? +(Math.abs(fitGun.deg) - Math.abs(fitLine.deg)).toFixed(3) : null },
    shadow, declared,
  };
}

function median(a) { if (!a.length) return 0; const s = [...a].sort((x, y) => x - y); const m = s.length >> 1; return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2; }

// ---------------- CLI ----------------
/** 裸模式：不带锚点，直接在指定窗口里量一张 PNG。用来复核 critic 报的数字（A.png 那 65px）。 */
export function measureRaw(img, { x0, x1, y0, y1, lineMin = LINE_MIN, metalMax = METAL_MAX, metalSpread = METAL_SPREAD, minRow = MIN_ROW } = {}) {
  const px = (x, y) => { const i = (y * img.w + x) * 4; return [img.data[i], img.data[i + 1], img.data[i + 2], img.data[i + 3]]; };
  const isLine = (p) => Math.min(p[0], p[1], p[2]) >= lineMin;
  const isMetal = (p) => Math.max(p[0], p[1], p[2]) <= metalMax && Math.max(p[0], p[1], p[2]) - Math.min(p[0], p[1], p[2]) <= metalSpread;
  const lrows = [], mrows = [];
  for (let y = y0; y <= y1; y++) {
    let ln = 0, llo = -1, lhi = -1, mn = 0, mlo = -1, mhi = -1;
    for (let x = x0; x <= x1; x++) {
      const p = px(x, y);
      if (isLine(p)) { ln++; if (llo < 0) llo = x; lhi = x; }
      if (isMetal(p)) { mn++; if (mlo < 0) mlo = x; mhi = x; }
    }
    if (ln >= minRow) lrows.push({ y, n: ln, lo: llo, hi: lhi, cx: (llo + lhi) / 2 });
    if (mn > 0) mrows.push({ y, n: mn, lo: mlo, hi: mhi, cx: (mlo + mhi) / 2 });
  }
  const seg = (rows) => { const g = []; let c = []; for (const r of rows) { if (!c.length || r.y === c[c.length - 1].y + 1) c.push(r); else { g.push(c); c = [r]; } } if (c.length) g.push(c); return g; };
  const lgs = seg(lrows).filter((g) => g.length >= 4), mgs = seg(mrows);
  const f = fit(lgs.flatMap((g) => g.map((r) => [r.y, r.cx])));
  const ltail = lgs.length ? lgs[lgs.length - 1][lgs[lgs.length - 1].length - 1] : null;
  const mtip = mgs.length ? mgs[0][0] : null;
  return {
    win: [x0, y0, x1, y1], th: { lineMin, metalMax, metalSpread },
    line: { rows: lrows.length, segs: lgs.length, tail: ltail, head: lgs.length ? lgs[0][0] : null, fit: f && { dxdy: +f.dxdy.toFixed(5), deg: +f.deg.toFixed(3), rms: +f.rms.toFixed(2), n: f.n } },
    metal: { rows: mrows.length, segs: mgs.length, tip: mtip, bottom: mgs.length ? mgs[0][mgs[0].length - 1] : null, first20: mrows.slice(0, 20) },
    gap: (ltail && mtip) ? { dist: +Math.hypot(ltail.cx - mtip.cx, ltail.y - mtip.y).toFixed(2), dx: +(ltail.cx - mtip.cx).toFixed(2), dy: ltail.y - mtip.y } : null,
  };
}

if (process.argv[1] && process.argv[1].endsWith("pixline.mjs") && process.argv.includes("--raw")) {
  // 复核 critic 在 A.png 上报的数字：同样的窗口、同样的阈值（docs/critic-trials/P1-r2-blind.md 的量测方法）
  const file = arg("file", "docs/shots/blind-p1r4/A.png");
  const img = readPng(resolve(process.cwd(), file));
  const win = { x0: +arg("x0", 1020), x1: +arg("x1", 1200), y0: +arg("y0", 150), y1: +arg("y1", 820) };
  const spread = +arg("spread", 26), lmin = +arg("lineMin", 245);
  for (const mx of arg("metalMaxList", "72,96,120,160,220").split(",").map(Number)) {
    const r = measureRaw(img, { ...win, metalMax: mx, metalSpread: spread, lineMin: lmin });
    console.log(`\n--- ${file}  metalMax<=${mx}  spread<=${spread}  lineMin>=${lmin} ---`);
    console.log(`  线尾 ${r.line.tail ? r.line.tail.cx + "," + r.line.tail.y : "n/a"}   线倾角 ${r.line.fit?.deg}° rms ${r.line.fit?.rms}  段数 ${r.line.segs}`);
    console.log(`  金属顶行 ${r.metal.tip ? r.metal.tip.cx + "," + r.metal.tip.y : "n/a"}  (金属行 ${r.metal.rows}, 段 ${r.metal.segs})`);
    console.log(`  间距 ${r.gap?.dist}px   Δx ${r.gap?.dx}px   Δy ${r.gap?.dy}px`);
  }
} else if (process.argv[1] && process.argv[1].endsWith("pixline.mjs")) {
  const TAG = arg("tag", "before");
  const ONLY = arg("vp", "");
  const anchors = JSON.parse(readFileSync(resolve(SHOTS, `anchors-${TAG}.json`), "utf8"));
  const out = { tag: TAG, at: new Date().toISOString(), vp: [] };
  for (const e of anchors.vp) {
    if (ONLY && e.vp !== ONLY) continue;
    const img = readPng(e.shot.file);
    const m = measure(img, e.anchors);
    out.vp.push({ vp: e.vp, shot: e.shot.file, ...m });
    const L = m.line, R = m.relation;
    console.log(`\n=== ${e.vp} (png ${img.w}x${img.h}, dpr=${m.dpr}) ===`);
    console.log(`  线尾 (px)         : ${L.tail ? `${L.tail.cx.toFixed(1)}, ${L.tail.y}` : "n/a"}   线首: ${L.head ? `${L.head.cx.toFixed(1)}, ${L.head.y}` : "n/a"}   段数 ${L.segments}`);
    console.log(`  可见枪口 (px)     : ${m.gun.barrelTip ? `${m.gun.barrelTip.cx.toFixed(1)}, ${m.gun.barrelTip.y}` : "n/a"}  (金属行 ${m.gun.barrelRows})`);
    console.log(`  间距 / 横向偏差   : ${R.gap ? `${R.gap.distPx}px / Δx ${R.gap.dxPx}px (Δy ${R.gap.dyPx})` : "n/a"}`);
    console.log(`  线倾角            : ${L.fit ? `${L.fit.deg}°  rms ${L.fit.rms}px  n=${L.fit.n}` : "n/a"}`);
    console.log(`  枪管倾角(像素拟合): ${m.gun.fit ? `${m.gun.fit.deg}°  rms ${m.gun.fit.rms}px  n=${m.gun.fit.n}` : "n/a"}`);
    console.log(`  外推到枪口高度    : 轴x ${R.extrapAtBarrelTip?.axisX} vs 枪口x ${R.extrapAtBarrelTip?.barrelTipX} -> 横向误差 ${R.extrapAtBarrelTip?.lateralErrPx}px`);
    console.log(`  外推到枪身底部    : 横向误差 ${R.extrapAtBarrelBottom?.lateralErrPx}px @ y=${R.extrapAtBarrelBottom?.y}`);
    console.log(`  [渲染层矩阵声明]   gunTip_px ${m.declared.gunTip_px} dash0_px ${m.declared.dash0_px} 声明间距 ${m.declared.declaredGapPx}px`);
    console.log(`  [渲染层矩阵声明]   卡顶->卡底轴 ${m.declared.barrelAxisDeg}°  前两格虚线轴 ${m.declared.dashAxisDeg}°`);
    if (L.rhythm) console.log(`  虚线节奏          : 单段 ${L.rhythm.dashLenMed}px 间隔 ${L.rhythm.gapMed}px 线宽 ${L.rhythm.widthMed}px`);
    if (m.shadow) console.log(`  落影 (y=${m.shadow.row}) : 左暗带 ${m.shadow.left.bandPx}px 右暗带 ${m.shadow.right.bandPx}px（差 ${m.shadow.bandSymPx}px） 中心偏移 ${m.shadow.centreOffsetPx}px 压暗 ${m.shadow.left.dropLv}/${m.shadow.right.dropLv} 级`);
  }
  const f = resolve(SHOTS, arg("out", `measure-${TAG}.json`));
  const { writeFileSync } = await import("node:fs");
  writeFileSync(f, JSON.stringify(out, null, 1));
  console.log(`\nwrote ${f}`);
}
