#!/usr/bin/env node
// 把量测结果画回截图：英雄/枪口区域的放大裁剪 + 标记。
//   红十字 = 渲染层矩阵声明的「画出来的枪口」   青十字 = 第 0 格虚线中心
//   蓝线   = 从虚线像素拟合出来的轴，贯穿裁剪窗
//   品红线 = 枪卡「卡顶 -> 卡底」轴（渲染层矩阵）
//   绿点   = 像素掩膜量到的「可见枪口」顶行
// 这样「游戏空间归零」和「屏幕上还差多少」不会再混成一句话：两种坐标各画各的。
//
// 用法：node docs/shots/P1-R4/_tools/annotate.mjs --src sweep-before-2208x968.json --tag before --aimX -2.8
//       node docs/shots/P1-R4/_tools/annotate.mjs --src anchors-before.json --tag before
import { readFileSync, writeFileSync } from "node:fs";
import { resolve, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { readPng } from "./png.mjs";
import { writePng } from "./pngw.mjs";
import { measure } from "./pixline.mjs";

const HERE = dirname(fileURLToPath(import.meta.url));
const SHOTS = resolve(HERE, "..");
const arg = (n, d) => { const i = process.argv.indexOf("--" + n); return i > 0 ? process.argv[i + 1] : d; };
const TAG = arg("tag", "before"), SRC = arg("src", `anchors-${TAG}.json`), VP = arg("vp", ""), AIMX = arg("aimX", null);
const SCALE = +arg("scale", 6), CW = +arg("cw", 420), CH = +arg("ch", 320), CY = +arg("cy", 0.72);
const RED = [255, 40, 40], CYAN = [0, 240, 255], BLUE = [40, 110, 255], GREEN = [80, 255, 80], MAG = [255, 0, 255];

const src = JSON.parse(readFileSync(resolve(SHOTS, SRC), "utf8"));
// sweep 的每条记录自带 png 与两个锚点像素；anchors 的每条记录自带 png 与完整锚点对象。
const jobs = [];
for (const e of (Array.isArray(src.vp) ? src.vp : [{ vp: src.vp, points: src.points }])) {
  if (e.points) {
    for (const p of e.points) {
      const g = { gTip_scr: { pxX: p.gunTip_px[0], pxY: p.gunTip_px[1] }, gBack_scr: { pxX: null, pxY: null } };
      jobs.push({ name: `${e.vp}-x${p.aimX}`, file: p.file, gun: g, dashes: [{ pxX: p.dash0_px[0], pxY: p.dash0_px[1] }],
        anchors: { dpr: e.vp === "390x844" ? 2 : 1, css: { W: 0, H: 0 }, dashes: [{ pxX: p.dash0_px[0], pxY: p.dash0_px[1] }], gun: g } });
    }
  } else {
    jobs.push({ name: e.vp, file: e.shot.file, gun: e.anchors.gun, dashes: e.anchors.dashes, anchors: e.anchors });
  }
}

const out = { tag: TAG, src: SRC, crops: [] };
for (const j of jobs) {
  if (VP && !j.name.includes(VP)) continue;
  if (AIMX != null && Math.abs(+j.name.split("-x")[1] - AIMX) > 1e-6) continue;
  const img = readPng(j.file);
  const A = j.anchors ?? { dpr: 1, css: { W: img.w, H: img.h }, ...j };
  const m = A.dashes?.length ? measure(img, A) : null;
  const tipX = j.gun.gTip_scr.pxX, tipY = j.gun.gTip_scr.pxY;
  const ox = Math.round(tipX - CW / 2), oy = Math.round(tipY + CH / 2 - CH * CY);
  const W = CW * SCALE, H = CH * SCALE, buf = Buffer.alloc(W * H * 4);
  for (let y = 0; y < H; y++) { const sy = oy + Math.floor(y / SCALE);
    for (let x = 0; x < W; x++) { const sx = ox + Math.floor(x / SCALE), i = (y * W + x) * 4;
      if (sx < 0 || sy < 0 || sx >= img.w || sy >= img.h) { buf[i] = 20; buf[i + 1] = 20; buf[i + 2] = 26; buf[i + 3] = 255; continue; }
      const q = (sy * img.w + sx) * 4; buf[i] = img.data[q]; buf[i + 1] = img.data[q + 1]; buf[i + 2] = img.data[q + 2]; buf[i + 3] = 255; } }
  const put = (px, py, c) => { if (px < 0 || py < 0 || px >= W || py >= H) return; const i = (py * W + px) * 4; buf[i] = c[0]; buf[i + 1] = c[1]; buf[i + 2] = c[2]; };
  const tl = (sx, sy) => [(sx - ox) * SCALE + (SCALE >> 1), (sy - oy) * SCALE + (SCALE >> 1)];
  const dot = (sx, sy, c, r = 4) => { const [a, b] = tl(sx, sy); for (let y = -r; y <= r; y++) for (let x = -r; x <= r; x++) if (x * x + y * y <= r * r + 1) put(a + x, b + y, c); };
  const cross = (sx, sy, c, r = 22) => { const [a, b] = tl(sx, sy); for (let d = -r; d <= r; d++) { put(a + d, b, c); put(a, b + d, c); } };
  const seg = (x1, y1, x2, y2, c) => { const [a, b] = tl(x1, y1), [e, f] = tl(x2, y2), n = Math.max(Math.abs(e - a), Math.abs(f - b), 1);
    for (let t = 0; t <= n; t++) put(Math.round(a + (e - a) * t / n), Math.round(b + (f - b) * t / n), c); };
  cross(tipX, tipY, RED); cross(j.dashes[0].pxX, j.dashes[0].pxY, CYAN);
  if (m?.gun.barrelTip) dot(m.gun.barrelTip.cx, m.gun.barrelTip.y, GREEN, 6);
  if (m?.line.fit) { seg(m.line.fit.x0 + m.line.fit.dxdy * oy, oy, m.line.fit.x0 + m.line.fit.dxdy * (oy + CH), oy + CH, BLUE); }
  if (j.gun.gBack_scr?.pxX != null) seg(tipX, tipY, j.gun.gBack_scr.pxX, j.gun.gBack_scr.pxY, MAG);
  const f = resolve(SHOTS, `annot-${TAG}-${j.name.replace("x", "-x")}.png`);
  writePng(f, W, H, buf);
  out.crops.push({ name: j.name, file: f, ox, oy, cw: CW, ch: CH, scale: SCALE, m });
  console.log(`[annot] ${j.name} -> ${f}`);
}
writeFileSync(resolve(SHOTS, `annot-${TAG}.json`), JSON.stringify(out, null, 1));
