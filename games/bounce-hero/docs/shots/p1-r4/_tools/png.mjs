// Zero-dependency PNG reader (8-bit, colour type 2/6, non-interlaced) — Chrome screenshots and the CDN art.
// Kept tiny on purpose: the point of P1-R4 is that every "it looks attached" claim gets measured in REAL
// screen pixels, and that means the harness must be able to read pixels without asking anyone's opinion.
import { readFileSync } from "node:fs";
import { inflateSync } from "node:zlib";

export function readPng(file) {
  const b = readFileSync(file);
  const sig = b.subarray(0, 8);
  if (sig.readUInt32BE(0) !== 0x89504e47 || sig.readUInt32BE(4) !== 0x0d0a1a0a) throw new Error("not a png: " + file);
  let off = 8, ihdr = null, idat = [], palette = null, trns = null;
  while (off < b.length) {
    const len = b.readUInt32BE(off), type = b.toString("ascii", off + 4, off + 8);
    const data = b.subarray(off + 8, off + 8 + len);
    if (type === "IHDR") {
      ihdr = { w: data.readUInt32BE(0), h: data.readUInt32BE(4), depth: data[8], color: data[9], comp: data[10], filter: data[11], interlace: data[12] };
    } else if (type === "PLTE") palette = Buffer.from(data);
    else if (type === "tRNS") trns = Buffer.from(data);
    else if (type === "IDAT") idat.push(Buffer.from(data));
    else if (type === "IEND") break;
    off += 12 + len;
  }
  if (!ihdr) throw new Error("no IHDR");
  if (ihdr.interlace) throw new Error("interlaced png unsupported");
  if (ihdr.depth !== 8) throw new Error("bit depth " + ihdr.depth + " unsupported");
  const chan = { 0: 1, 2: 3, 3: 1, 4: 2, 6: 4 }[ihdr.color];
  if (!chan) throw new Error("colour type " + ihdr.color + " unsupported");
  const raw = inflateSync(Buffer.concat(idat));
  const { w, h } = ihdr, bpp = chan, stride = w * bpp;
  const px = Buffer.alloc(h * stride);
  let p = 0;
  for (let y = 0; y < h; y++) {
    const f = raw[p++];
    const row = px.subarray(y * stride, y * stride + stride);
    const prev = y ? px.subarray((y - 1) * stride, y * stride) : null;
    for (let i = 0; i < stride; i++) {
      const x = raw[p + i], a = i >= bpp ? row[i - bpp] : 0, bb = prev ? prev[i] : 0, c = i >= bpp && prev ? prev[i - bpp] : 0;
      let v;
      switch (f) {
        case 0: v = x; break;
        case 1: v = x + a; break;
        case 2: v = x + bb; break;
        case 3: v = x + ((a + bb) >> 1); break;
        case 4: {
          const pp = a + bb - c, pa = Math.abs(pp - a), pb = Math.abs(pp - bb), pc = Math.abs(pp - c);
          v = x + (pa <= pb && pa <= pc ? a : pb <= pc ? bb : c); break;
        }
        default: throw new Error("bad filter " + f);
      }
      row[i] = v & 255;
    }
    p += stride;
  }
  // normalise everything to RGBA so callers never branch on the source colour type
  if (ihdr.color === 6) return { w, h, data: px, kind: "rgba" };
  const out = Buffer.alloc(w * h * 4);
  for (let i = 0, n = w * h; i < n; i++) {
    let r, g, b, a = 255;
    if (ihdr.color === 2) { r = px[i * 3]; g = px[i * 3 + 1]; b = px[i * 3 + 2]; }
    else if (ihdr.color === 0) { r = g = b = px[i]; }
    else if (ihdr.color === 4) { r = g = b = px[i * 2]; a = px[i * 2 + 1]; }
    else if (ihdr.color === 3) { const q = px[i] * 3; r = palette[q]; g = palette[q + 1]; b = palette[q + 2]; if (trns && px[i] < trns.length) a = trns[px[i]]; }
    out[i * 4] = r; out[i * 4 + 1] = g; out[i * 4 + 2] = b; out[i * 4 + 3] = a;
  }
  return { w, h, data: out, kind: "rgba" };
}

export const at = (img, x, y) => {
  const i = (y * img.w + x) * 4;
  return [img.data[i], img.data[i + 1], img.data[i + 2], img.data[i + 3]];
};
