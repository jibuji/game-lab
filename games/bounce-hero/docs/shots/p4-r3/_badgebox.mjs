#!/usr/bin/env node
// P4-R3 · 连击角标的**像素级**外接框实测（不信肉眼、不信公式，只数像素）
//
// 为什么单独写一个：离线验算说四角 u ∈ [0.857, 0.969]（在屏内），但全图上角标的红色看着
// 快贴到右边缘了。公式与画面对不上时，先量像素，别猜。角标是红框(#c4122f)+红字，
// 在右上区域按「红」的分类阈值找连通块，直接报外接框换算成 u/v。
import { readFileSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { decodePng } from "./_lib.mjs";

const HERE = dirname(fileURLToPath(import.meta.url));
const FRAME_H = 968;

function badgeBox(img, label) {
  const { w, h, ch, data } = img;
  // 只看右上角 u>0.70 / v<0.40 —— HUD 金币胶囊在 v<0.10，排除掉免得把它算进来
  const x0 = Math.floor(w * 0.70), x1 = w, y0 = 0, y1 = Math.floor(h * 0.40);
  let minX = 1e9, maxX = -1, minY = 1e9, maxY = -1, n = 0;
  for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) {
    const o = (y * w + x) * ch, r = data[o], g = data[o + 1], b = data[o + 2];
    // 角标的红：边框 #c4122f (196,18,47)、数字 #ff2a12 / #ff8a1f，以及暖白底 #fffdf6 上的红字
    const isRed = (r >= 150 && g <= 90 && b <= 110) || (r >= 200 && g >= 60 && g <= 140 && b <= 70);
    if (!isRed) continue;
    n++; if (x < minX) minX = x; if (x > maxX) maxX = x; if (y < minY) minY = y; if (y > maxY) maxY = y;
  }
  if (!n) return { label, redPixels: 0 };
  return {
    label, redPixels: n,
    boxPx: { x0: minX, y0: minY, x1: maxX, y1: maxY },
    u: { left: +(minX / w).toFixed(4), right: +(maxX / w).toFixed(4), width: +((maxX - minX) / w).toFixed(4) },
    v: { top: +(minY / h).toFixed(4), bottom: +(maxY / h).toFixed(4) },
    cssPx: { w: maxX - minX, h: maxY - minY },
    fullyOnScreen: minX >= 0 && maxX < w && minY >= 0 && maxY < h,
    touchesRightEdge: maxX >= w - 4,
  };
}

/** 角标外接框：用「有角标帧 − 无角标基线帧」的**差分**量。
 *  直接按红阈值找连通块会被静态布景污染 —— 街景右侧本来就有红橙色建筑面板，
 *  单帧量出来的 x[1896,2177] 里混着一堆与角标无关的红（基线帧同一区域就有 121 个红像素）。 */
function badgeBoxDiff(withBadge, base, label) {
  const { w, h, ch, data } = withBadge;
  const b = base.data;
  let minX = 1e9, maxX = -1, minY = 1e9, maxY = -1, n = 0;
  // 只在角标自己的角落里做差分：整幅差分会被球拖尾/撞击闪光/怪物移动淹没（bbox 直接铺满全帧）
  for (let y = 0; y < Math.floor(h * 0.34); y++) for (let x = Math.floor(w * 0.78); x < w; x++) {
    const o = (y * w + x) * ch;
    const d = Math.abs(data[o] - b[o]) + Math.abs(data[o + 1] - b[o + 1]) + Math.abs(data[o + 2] - b[o + 2]);
    if (d < 90) continue;                       // 没变的像素不是角标
    n++; if (x < minX) minX = x; if (x > maxX) maxX = x; if (y < minY) minY = y; if (y > maxY) maxY = y;
  }
  if (n < 200) return { label, changedPixels: n, note: "变化像素太少，判为「这一帧没有角标」" };
  return {
    label, changedPixels: n,
    boxPx: { x0: minX, y0: minY, x1: maxX, y1: maxY },
    u: { left: +(minX / w).toFixed(4), right: +(maxX / w).toFixed(4), width: +((maxX - minX) / w).toFixed(4) },
    v: { top: +(minY / h).toFixed(4), bottom: +(maxY / h).toFixed(4) },
    cssPx: { w: maxX - minX, h: maxY - minY },
    fullyOnScreen: minX >= 0 && maxX < w && minY >= 0 && maxY < h,
    touchesRightEdge: maxX >= w - 4,
  };
}

function main() {
  const out = [];
  const base = decodePng(readFileSync(resolve(HERE, "tower", "tower-00.png")));   // 命中前基线，无角标
  for (const f of ["tower-01.png", "tower-02.png"]) {
    const p = resolve(HERE, "tower", f);
    let img; try { img = decodePng(readFileSync(p)); } catch { continue; }
    out.push(badgeBoxDiff(img, base, `docs/shots/p4-r3/tower/${f} 减去基线 tower-00  (画幅 ${img.w}x${img.h})`));
  }
  out.push({ label: "离线验算 _ceiling.mjs 预期（角标含外框）", changedPixels: null, u: { left: 0.857, right: 0.969, width: 0.085 }, v: { top: 0.121, bottom: 0.175 }, note: "COMBO_U=0.90 居中、目标屏宽 0.085" });
  writeFileSync(resolve(HERE, "badge-box.json"), JSON.stringify(out, null, 2));
  for (const o of out) {
    if (!o.changedPixels || o.changedPixels < 200) { console.log(`${o.label}\n  ${JSON.stringify(o)}`); continue; }
    console.log(`${o.label}\n  变化像素=${o.changedPixels}  外接框 x[${o.boxPx.x0},${o.boxPx.x1}] y[${o.boxPx.y0},${o.boxPx.y1}] (${o.cssPx.w}x${o.cssPx.h})`);
    console.log(`  u=[${o.u.left}, ${o.u.right}] 宽=${(o.u.width * 100).toFixed(1)}%   v=[${o.v.top}, ${o.v.bottom}] 高=${((o.v.bottom - o.v.top) * 100).toFixed(1)}%`);
    console.log(`  完整在屏内=${o.fullyOnScreen}  贴右边缘=${o.touchesRightEdge}  右边距=${Math.round((1 - o.u.right) * 2208)}px`);
  }
  return true;
}
main() && process.exit(0);
process.exit(1);
