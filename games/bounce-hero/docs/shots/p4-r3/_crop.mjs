#!/usr/bin/env node
// P4-R3 · 放大镜：从 burst/zoom 帧里裁一块出来放大保存，并打印若干采样点的真实像素值。
// 用途：整帧特写里看不清的细节（粒子是金橙还是发灰发黑、环有多细）靠这个判。
// 用法：node _crop.mjs <png> <x> <y> <w> <h> [zoom] [out]
import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { dirname, resolve, basename } from "node:path";
import { fileURLToPath } from "node:url";
import { deflateSync } from "node:zlib";
import { decodePng, classify } from "./_lib.mjs";

const HERE = dirname(fileURLToPath(import.meta.url));

function encodePng(w, h, rgb) { // rgb: Buffer(w*h*3)
  const raw = Buffer.alloc(h * (w * 3 + 1));
  for (let y = 0; y < h; y++) { raw[y * (w * 3 + 1)] = 0; rgb.copy(raw, y * (w * 3 + 1) + 1, y * w * 3, (y + 1) * w * 3); }
  const crcTable = (() => { const t = new Int32Array(256); for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; t[n] = c; } return t; })();
  const crc = (b) => { let c = -1; for (const x of b) c = crcTable[(c ^ x) & 255] ^ (c >>> 8); return (c ^ -1) >>> 0; };
  const chunk = (type, data) => {
    const len = Buffer.alloc(4); len.writeUInt32BE(data.length);
    const td = Buffer.concat([Buffer.from(type, "ascii"), data]);
    const c = Buffer.alloc(4); c.writeUInt32BE(crc(td));
    return Buffer.concat([len, td, c]);
  };
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(w, 0); ihdr.writeUInt32BE(h, 4); ihdr[8] = 8; ihdr[9] = 2; ihdr[10] = 0; ihdr[11] = 0; ihdr[12] = 0;
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk("IHDR", ihdr), chunk("IDAT", deflateSync(raw)), chunk("IEND", Buffer.alloc(0))]);
}

function main() {
  let ok = false;
  try {
    const [file, X, Y, W, H, Z, OUT] = process.argv.slice(2);
    if (!file) throw new Error("usage: _crop.mjs <png> <x> <y> <w> <h> [zoom] [out]");
    const x = +X, y = +Y, w = +W, h = +H, z = Math.max(1, Math.round(+(Z || 3)));
    const img = decodePng(readFileSync(file));
    const ow = w * z, oh = h * z;
    const rgb = Buffer.alloc(ow * oh * 3);
    for (let j = 0; j < oh; j++) for (let i = 0; i < ow; i++) {
      const sx = Math.min(img.w - 1, x + Math.floor(i / z)), sy = Math.min(img.h - 1, y + Math.floor(j / z));
      const o = (sy * img.w + sx) * img.ch, d = (j * ow + i) * 3;
      rgb[d] = img.data[o]; rgb[d + 1] = img.data[o + 1]; rgb[d + 2] = img.data[o + 2];
    }
    const out = OUT || resolve(HERE, "crop", basename(file).replace(".png", `-${x}_${y}_${w}x${h}@${z}.png`));
    mkdirSync(dirname(out), { recursive: true });
    writeFileSync(out, encodePng(ow, oh, rgb));
    // 采样：把裁剪区里分类计数与最暗/最亮像素打出来
    const c = { white: 0, gold: 0, magenta: 0, red: 0, cool: 0, other: 0 };
    let darkest = [255, 255, 255], brightest = [0, 0, 0];
    for (let j = 0; j < oh; j++) for (let i = 0; i < ow; i++) {
      const d = (j * ow + i) * 3, p = [rgb[d], rgb[d + 1], rgb[d + 2]];
      c[classify(p)]++;
      if (p[0] + p[1] + p[2] < darkest[0] + darkest[1] + darkest[2]) darkest = p;
      if (p[0] + p[1] + p[2] > brightest[0] + brightest[1] + brightest[2]) brightest = p;
    }
    console.log(`[crop] ${file} ${w}x${h}@${z} -> ${out}`);
    console.log(`[crop] classes: ${JSON.stringify(c)}  (${ow * oh} px)`);
    console.log(`[crop] darkest=${darkest}  brightest=${brightest}`);
    ok = true;
  } catch (e) { console.error("[crop] FATAL:", String(e && e.stack || e).slice(0, 900)); process.exitCode = 2; }
  process.exit(ok ? 0 : 1);
}
main();
