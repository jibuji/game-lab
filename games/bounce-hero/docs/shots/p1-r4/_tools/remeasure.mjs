#!/usr/bin/env node
// 用**当前**这套像素量测离线重算一轮已存下来的截图（改判据不改画面）。
// 用途：before 的图是改动前拍的，判据后来修过两次（暗带宽度、末端质心），
// 不重算的话 before/after 两列就不是同一把尺子量的。
// 用法：node remeasure.mjs --src sweep-before-2208x968.json --tag before
import { readFileSync, writeFileSync } from "node:fs";
import { resolve, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { readPng } from "./png.mjs";
import { measure } from "./pixline.mjs";

const HERE = dirname(fileURLToPath(import.meta.url));
const SHOTS = resolve(HERE, "..");
const arg = (n, d) => { const i = process.argv.indexOf("--" + n); return i > 0 ? process.argv[i + 1] : d; };
const SRC = arg("src", "sweep-before-2208x968.json"), TAG = arg("tag", "before");

const src = JSON.parse(readFileSync(resolve(SHOTS, SRC), "utf8"));
const list = Array.isArray(src.vp) ? src.vp : [{ vp: src.vp, points: src.points }];
const rows = [];
for (const e of list) {
  for (const p of e.points || []) {
    const A = { dpr: e.vp === "390x844" ? 2 : 1, css: { W: 0, H: 0 }, dashes: p.dashes || [{ pxX: p.dash0_px[0], pxY: p.dash0_px[1] }], gun: p.gun || { gTip_scr: { pxX: p.gunTip_px[0], pxY: p.gunTip_px[1] }, gBack_scr: { pxX: null, pxY: null } } };
    const m = measure(readPng(p.file), A);
    const m2 = p.nocov?.file ? measure(readPng(p.nocov.file), A, { tipXY: [A.gun.gTip_scr.pxX, A.gun.gTip_scr.pxY] }) : null;
    const r = {
      aimX: p.aimX, file: p.file, barrelAxisDeg: p.barrelAxisDeg,
      declaredGapPx: p.declaredGapPx,
      withCover: { tail: m.line.tail && [m.line.tail.cx, m.line.tail.y], gapDx: m.relation.gap?.dxPx, gapDist: m.relation.gap?.distPx, extrap: m.relation.extrapAtBarrelTip?.lateralErrPx },
      noCover: m2 && { tail: m2.line.tail && [m2.line.tail.cx, m2.line.tail.y], gapDx: m2.relation.gap?.dxPx, gapDist: m2.relation.gap?.distPx, gapDxCentroid: m2.relation.gapCentroid?.dxPx, gapDistCentroid: m2.relation.gapCentroid?.distPx, extrap: m2.relation.extrapAtBarrelTip?.lateralErrPx, lineDeg: m2.line.fit?.deg, lineRms: m2.line.fit?.rms, n: m2.line.fit?.n },
      lineDeg: m.line.fit?.deg, lineRms: m.line.fit?.rms,
      shadow: m.shadow && { row: m.shadow.row, lineW: m.shadow.lineWidthPx, bandL: m.shadow.left.bandPx, bandR: m.shadow.right.bandPx, sym: m.shadow.bandSymPx, off: m.shadow.centreOffsetPx, dropL: m.shadow.left.dropLv, dropR: m.shadow.right.dropLv },
      rhythm: m.line.rhythm,
    };
    rows.push(r);
    console.log(`x=${String(p.aimX).padStart(5)} 枪管${String(r.barrelAxisDeg).padStart(8)}° 线${String(r.lineDeg).padStart(8)}° | 带遮挡 Δ${r.withCover.gapDx} 距${r.withCover.gapDist} 外推${r.withCover.extrap} | 无遮挡 线尾Δ${r.noCover?.gapDx} 质心Δ${r.noCover?.gapDxCentroid} 距${r.noCover?.gapDistCentroid} 外推${r.noCover?.extrap} | 落影 左${r.shadow?.bandL} 右${r.shadow?.bandR} 差${r.shadow?.sym} 偏心${r.shadow?.off} 压暗${r.shadow?.dropL}/${r.shadow?.dropR}`);
  }
}
writeFileSync(resolve(SHOTS, `remeasure-${TAG}.json`), JSON.stringify({ tag: TAG, src: SRC, rows }, null, 1));
console.log(`\nwrote remeasure-${TAG}.json`);
