// 极简 PNG 编码器（零依赖）：把「掩膜 / 差分 / 连通块染色」落成图，方便肉眼看口径对不对。
// 只支持 8bit RGB 非隔行 —— 正好是取证图需要的（诊断用，不进盘上）。
import { deflateSync } from "node:zlib";

const CRC = (() => {
  const t = new Int32Array(256);
  for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; t[n] = c; }
  return (buf) => { let c = -1; for (let i = 0; i < buf.length; i++) c = t[(c ^ buf[i]) & 0xff] ^ (c >>> 8); return (c ^ -1) >>> 0; };
})();

function chunk(type, data) {
  const len = Buffer.alloc(4); len.writeUInt32BE(data.length, 0);
  const td = Buffer.concat([Buffer.from(type, "ascii"), data]);
  const crc = Buffer.alloc(4); crc.writeUInt32BE(CRC(td), 0);
  return Buffer.concat([len, td, crc]);
}

/** rgb: Uint8Array(w*h*3)。alpha 可选 Uint8Array(w*h) —— 有 alpha 时输出 RGBA。 */
export function encodePng(w, h, rgb, alpha = null) {
  const ch = alpha ? 4 : 3;
  const stride = w * ch;
  const raw = Buffer.alloc(h * (stride + 1));
  for (let y = 0; y < h; y++) {
    raw[y * (stride + 1)] = 0;                       // filter type 0 (None)
    for (let i = 0; i < w; i++) {
      const s = (y * w + i), d = y * (stride + 1) + 1 + i * ch;
      raw[d] = rgb[s * 3]; raw[d + 1] = rgb[s * 3 + 1]; raw[d + 2] = rgb[s * 3 + 2];
      if (alpha) raw[d + 3] = alpha[s];
    }
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(w, 0); ihdr.writeUInt32BE(h, 4);
  ihdr[8] = 8; ihdr[9] = alpha ? 6 : 2; ihdr[10] = 0; ihdr[11] = 0; ihdr[12] = 0;
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk("IHDR", ihdr),
    chunk("IDAT", deflateSync(raw, { level: 6 })),
    chunk("IEND", Buffer.alloc(0)),
  ]);
}

/** 差分可视化：|A−B| 逐通道最大差 >= thr 的像素画成洋红，其余压暗成灰。 */
export function diffImage(A, B, thr = 24, scale = 1) {
  const w = A.w, h = A.h, n = Math.min(w * h, B.w * B.h);
  const out = new Uint8Array(n * 3);
  let hot = 0;
  for (let i = 0; i < n; i++) {
    const o = i * A.ch;
    const g = (A.data[o] * 0.3 + A.data[o + 1] * 0.5 + A.data[o + 2] * 0.2) * 0.28;
    const d = Math.max(Math.abs(A.data[o] - B.data[o]), Math.abs(A.data[o + 1] - B.data[o + 1]), Math.abs(A.data[o + 2] - B.data[o + 2]));
    const on = d >= thr;
    if (on) hot++;
    const v = on ? 255 : g;
    out[i * 3] = on ? 255 : v; out[i * 3 + 1] = on ? 0 : v; out[i * 3 + 2] = on ? 255 : v;
  }
  if (scale === 1) return { buf: encodePng(w, h, out), hot, w, h };
  // 最近邻降采样（只看布局，不需要插值）
  const W = Math.round(w / scale), H = Math.round(h / scale);
  const o2 = new Uint8Array(W * H * 3);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const s = (Math.min(h - 1, y * scale) * w + Math.min(w - 1, x * scale)) * 3, d = (y * W + x) * 3;
    o2[d] = out[s]; o2[d + 1] = out[s + 1]; o2[d + 2] = out[s + 2];
  }
  return { buf: encodePng(W, H, o2), hot, w: W, h: H };
}
