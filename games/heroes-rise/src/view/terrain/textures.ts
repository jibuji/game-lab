// Ground texture generators: value-noise detail cL (26183), rock strokes hL
// (26232), grass DF (42894), dirt zF (42963), voronoi stone FF (43004),
// caustics UF (43111), staged bundle T8 (43726) and river flow dir S8 (43718).
import {
  CanvasTexture,
  LinearMipmapLinearFilter,
  LinearFilter,
  RepeatWrapping,
  RGBAFormat,
  SRGBColorSpace,
  DataTexture,
  UnsignedByteType,
  Vector2,
} from "three";
import { Ke, fx, GM, nh, nn, so, un, u1 } from "../util";
import { as } from "../palette";
import type { qz } from "./terrainMap";

// cL (26183): tiling 4-channel value noise (rgb scales + worley-ish voronoi).
export function noiseTexture(size = 256, seed = 7): DataTexture {
  const data = new Uint8Array(size * size * 4);
  const cells = 16;
  const points: number[] = [];
  for (let i = 0; i < cells; i++)
    for (let j = 0; j < cells; j++) points.push(j + nn(j, i, seed + 91), i + nn(j, i, seed + 92));
  for (let y = 0; y < size; y++)
    for (let x = 0; x < size; x++) {
      const u = x / size;
      const v = y / size;
      const i = (y * size + x) * 4;
      data[i] = un(u * 4, v * 4, 4, seed, 4) * 255;
      data[i + 1] = un(u * 12, v * 12, 4, seed + 31, 12) * 255;
      data[i + 2] = un(u * 40, v * 40, 3, seed + 67, 40) * 255;
      // Worley distance over the wrapped 16x16 point grid.
      const fu = u * cells;
      const fv = v * cells;
      const cx = Math.floor(fu);
      const cy = Math.floor(fv);
      let best = 9;
      for (let oy = -1; oy <= 1; oy++)
        for (let ox = -1; ox <= 1; ox++) {
          const gx = (cx + ox + cells) % cells;
          const gy = (cy + oy + cells) % cells;
          const p = (gy * cells + gx) * 2;
          const dx = points[p] - gx + (cx + ox) - fu;
          const dy = points[p + 1] - gy + (cy + oy) - fv;
          const d2 = dx * dx + dy * dy;
          if (d2 < best) best = d2;
        }
      data[i + 3] = Math.min(1, Math.sqrt(best)) * 255;
    }
  const tex = new DataTexture(data, size, size, RGBAFormat, UnsignedByteType);
  GM(tex, { srgb: false, repeat: true, mipmaps: true });
  return tex;
}

// Cache of canvas-built textures keyed by name (F1 26231).
const texCache = new Map<string, CanvasTexture>();

// hL (26232): rock face strokes used by the cliff material.
export function rockTexture(): CanvasTexture {
  let tex = texCache.get("rock");
  if (tex) return tex;
  tex = fx(
    256,
    256,
    (ctx, size) => {
      const img = ctx.createImageData(size, size);
      const data = img.data;
      for (let y = 0; y < size; y++)
        for (let x = 0; x < size; x++) {
          const u = x / size;
          const v = y / size;
          const n4 = un(u * 4, v * 4, 3, 3, 4);
          const d = un(u * 2 + n4 * 0.6, v * 9 + n4 * 1.6, 3, 11, 2, 9);
          const h = Math.abs(((v * 7 + n4 * 1.4) % 1) - 0.5);
          let g = 196 + (d - 0.5) * 56;
          if (h < 0.04) g -= 18 * (1 - h / 0.04);
          const m = un(u * 48, v * 48, 2, 23, 48);
          g += (m - 0.5) * 30;
          const i = (y * size + x) * 4;
          data[i] = so(g);
          data[i + 1] = so(g * 0.985);
          data[i + 2] = so(g * 1);
          data[i + 3] = 255;
        }
      ctx.putImageData(img, 0, 0);
      const rng = new Ke(99);
      ctx.lineCap = "round";
      for (let i = 0; i < 46; i++) {
        const cx = rng.range(0, size);
        const cy = rng.range(0, size);
        const len = rng.range(10, 42);
        const ang = rng.range(-0.25, 0.25);
        ctx.strokeStyle = rng.chance(0.5) ? "rgba(255,255,255,0.16)" : "rgba(40,44,60,0.14)";
        ctx.lineWidth = rng.range(1, 2.6);
        nh(size, cx, cy, len, (px, py) => {
          ctx.beginPath();
          ctx.moveTo(px - Math.cos(ang) * len * 0.5, py - Math.sin(ang) * len * 0.5);
          ctx.lineTo(px + Math.cos(ang) * len * 0.5, py + Math.sin(ang) * len * 0.5);
          ctx.stroke();
        });
      }
    },
    { repeat: true, anisotropy: 4 },
  );
  texCache.set("rock", tex);
  return tex;
}

export function disposeTextureCache(): void {
  for (const tex of texCache.values()) tex.dispose();
  texCache.clear();
}

// DF (42894): grass turf texture — noisy base + blade strokes.
function grassTexture(size = 1024): CanvasTexture {
  return fx(
    size,
    size,
    (ctx, s) => {
      const e = s / 512;
      // Pixel base via a tiled 256 block.
      {
        const block = 256;
        const cv = document.createElement("canvas");
        cv.width = cv.height = block;
        const c2 = cv.getContext("2d") as CanvasRenderingContext2D;
        const img = c2.createImageData(block, block);
        const data = img.data;
        for (let y = 0; y < block; y++)
          for (let x = 0; x < block; x++) {
            const a = un((x / block) * 7, (y / block) * 7, 4, 13, 7);
            const b = un((x / block) * 48, (y / block) * 48, 2, 29, 48);
            const g = 120 + (a - 0.5) * 40 + (b - 0.5) * 16;
            const i = (y * block + x) * 4;
            data[i] = so(g * 0.98);
            data[i + 1] = so(g * 1.02);
            data[i + 2] = so(g * 0.96);
            data[i + 3] = 255;
          }
        c2.putImageData(img, 0, 0);
        const pattern = ctx.createPattern(cv, "repeat");
        if (pattern) {
          const scale = s / block;
          ctx.save();
          ctx.imageSmoothingEnabled = true;
          ctx.imageSmoothingQuality = "high";
          ctx.scale(scale, scale);
          ctx.fillStyle = pattern;
          ctx.fillRect(0, 0, block, block);
          ctx.restore();
        }
      }
      const rng = new Ke(2024);
      ctx.lineCap = "round";
      // Blade clump with radial shading + quadratic blades.
      const blade = (
        px: number,
        py: number,
        ang: number,
        len: number,
        width: number,
        bulge: number,
        tone: number,
        alpha: number,
      ) => {
        const ex = px + Math.cos(ang) * len;
        const ey = py + Math.sin(ang) * len;
        const nx = Math.cos(ang + Math.PI / 2);
        const ny = Math.sin(ang + Math.PI / 2);
        const mx = (px + ex) / 2 + nx * bulge * len;
        const my = (py + ey) / 2 + ny * bulge * len;
        const grad = ctx.createLinearGradient(px, py, ex, ey);
        const dark = Math.round(tone * 0.55);
        grad.addColorStop(0, `rgba(${dark},${Math.round(dark * 1.06)},${Math.round(dark * 0.95)},${alpha * 0.5})`);
        grad.addColorStop(1, `rgba(${Math.round(tone)},${Math.round(Math.min(255, tone * 1.05))},${Math.round(tone * 0.78)},${alpha})`);
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.moveTo(px - nx * width, py - ny * width);
        ctx.quadraticCurveTo(mx - nx * width * 0.6, my - ny * width * 0.6, ex, ey);
        ctx.quadraticCurveTo(mx + nx * width * 0.6, my + ny * width * 0.6, px + nx * width, py + ny * width);
        ctx.closePath();
        ctx.fill();
      };
      const clumps = Math.round(150 * e * e);
      for (let i = 0; i < clumps; i++) {
        const cx = rng.range(0, s);
        const cy = rng.range(0, s);
        const baseAng = -Math.PI / 2 + rng.range(-0.7, 0.7);
        const blades = 4 + rng.int(5);
        const bright = rng.chance(0.6);
        const spread = rng.range(22, 44) * e;
        nh(s, cx, cy, spread * 1.3, (px, py) => {
          const grad = ctx.createRadialGradient(px, py, 0, px, py, spread * 0.55);
          grad.addColorStop(0, "rgba(46,62,44,0.3)");
          grad.addColorStop(1, "rgba(46,62,44,0)");
          ctx.fillStyle = grad;
          ctx.beginPath();
          ctx.arc(px, py, spread * 0.55, 0, Math.PI * 2);
          ctx.fill();
        });
        for (let b = 0; b < blades; b++) {
          const ang = baseAng + ((b + 0.5) / blades - 0.5) * 1.5 + rng.range(-0.1, 0.1);
          const len = spread * rng.range(0.65, 1.1);
          const width = rng.range(2.2, 3.8) * e;
          const bulge = rng.range(-0.22, 0.22);
          const tone = bright ? rng.range(165, 215) : rng.range(120, 160);
          const alpha = rng.range(0.4, 0.62);
          nh(s, cx, cy, len + 6, (px, py) => blade(px, py, ang, len, width, bulge, tone, alpha));
        }
      }
      // Sparse long dry strands.
      const strands = Math.round((s * s) / (420 * e * e));
      for (let i = 0; i < strands; i++) {
        const cx = rng.range(0, s);
        const cy = rng.range(0, s);
        const baseAng = -Math.PI / 2 + rng.range(-0.9, 0.9);
        const bright = rng.chance(0.5);
        const count = 3 + rng.int(4);
        for (let b = 0; b < count; b++) {
          const px = cx + rng.range(-7, 7) * e;
          const py = cy + rng.range(-5, 5) * e;
          const len = rng.range(7, 15) * e;
          const ang = baseAng + rng.range(-0.45, 0.45);
          const tone = bright ? rng.range(150, 200) : rng.range(66, 104);
          const alpha = rng.range(0.2, 0.42);
          ctx.strokeStyle = `rgba(${Math.round(tone * (bright ? 1 : 0.92))},${Math.round(tone * 1.04)},${Math.round(tone * (bright ? 0.8 : 0.95))},${alpha})`;
          ctx.lineWidth = rng.range(1.2, 2.4) * e;
          nh(s, px, py, len + 4, (qx, qy) => {
            ctx.beginPath();
            ctx.moveTo(qx, qy);
            ctx.lineTo(qx + Math.cos(ang) * len, qy + Math.sin(ang) * len);
            ctx.stroke();
          });
        }
      }
    },
    { repeat: true, anisotropy: 8 },
  );
}

// zF (42963): dirt/pebble texture (512, biased by sun direction).
function dirtTexture(size = 512, sunX = -0.53, sunY = 0.33): CanvasTexture {
  return fx(
    size,
    size,
    (ctx, s) => {
      const block = 256;
      const cv = document.createElement("canvas");
      cv.width = cv.height = block;
      const c2 = cv.getContext("2d") as CanvasRenderingContext2D;
      const img = c2.createImageData(block, block);
      const data = img.data;
      for (let y = 0; y < block; y++)
        for (let x = 0; x < block; x++) {
          const a = un((x / block) * 5, (y / block) * 5, 4, 51, 5);
          const b = un((x / block) * 60, (y / block) * 60, 2, 63, 60);
          const c = un((x / block) * 10 + 4.1, (y / block) * 10, 3, 77, 10);
          let g = 126 + (a - 0.5) * 50 + (b - 0.5) * 26;
          if (Math.abs(c - 0.5) < 0.014) g -= 22;
          const i = (y * block + x) * 4;
          data[i] = so(g * 1.02);
          data[i + 1] = so(g * 0.99);
          data[i + 2] = so(g * 0.94);
          data[i + 3] = 255;
        }
      c2.putImageData(img, 0, 0);
      const pattern = ctx.createPattern(cv, "repeat");
      if (pattern) {
        const scale = s / block;
        ctx.save();
        ctx.imageSmoothingEnabled = true;
        ctx.imageSmoothingQuality = "high";
        ctx.scale(scale, scale);
        ctx.fillStyle = pattern;
        ctx.fillRect(0, 0, block, block);
        ctx.restore();
      }
      const rng = new Ke(808);
      const count = Math.round((s * s) / 3200);
      for (let i = 0; i < count; i++) {
        const cx = rng.range(0, s);
        const cy = rng.range(0, s);
        const r = rng.range(2, 7.5) * (rng.chance(0.12) ? 1.8 : 1);
        const rot = rng.range(0, Math.PI);
        const tone = rng.range(128, 190);
        const squish = rng.range(0.6, 0.95);
        nh(s, cx, cy, r + 4, (px, py) => {
          ctx.fillStyle = "rgba(40,34,30,0.32)";
          ctx.beginPath();
          ctx.ellipse(px + sunX * r * 0.4, py + sunY * r * 0.4, r, r * squish, rot, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = `rgb(${Math.round(tone)},${Math.round(tone * 0.97)},${Math.round(tone * 0.92)})`;
          ctx.beginPath();
          ctx.ellipse(px, py, r, r * squish, rot, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = "rgba(255,255,250,0.3)";
          ctx.beginPath();
          ctx.ellipse(px - sunX * r * 0.3, py - sunY * r * 0.3, r * 0.5, r * squish * 0.42, rot, 0, Math.PI * 2);
          ctx.fill();
        });
      }
    },
    { repeat: true, anisotropy: 8 },
  );
}

const lh = (v: number): number => (v < 0 ? 0 : v > 1 ? 1 : v);
const Vc = (a: number, b: number, v: number): number => {
  const t = lh((v - a) / (b - a));
  return t * t * (3 - 2 * t);
};

function dataTextureFromBytes(
  bytes: Uint8Array,
  size: number,
  aniso: number,
): DataTexture {
  const tex = new DataTexture(bytes, size, size, RGBAFormat, UnsignedByteType);
  tex.wrapS = tex.wrapT = RepeatWrapping;
  tex.colorSpace = SRGBColorSpace;
  tex.generateMipmaps = true;
  tex.minFilter = LinearMipmapLinearFilter;
  tex.magFilter = LinearFilter;
  tex.anisotropy = aniso;
  tex.needsUpdate = true;
  return tex;
}

interface StoneTex {
  data: DataTexture;
  normal: DataTexture;
}

const NF = 5;

// FF (43004): voronoi stone slabs — rgb id/bevel lighting + normal/atlas.
function stoneTexture(sun: { x: number; y: number; z: number }, size = 512, aniso = 8): StoneTex {
  const rng = new Ke(4127);
  const n = NF * NF;
  const px = new Float32Array(n);
  const py = new Float32Array(n);
  const kind = new Uint8Array(n);
  const offA = new Float32Array(n);
  const offB = new Float32Array(n);
  const split = new Uint8Array(n);
  for (let i = 0; i < n; i++) {
    px[i] = (i % NF) + 0.5 + rng.range(-0.26, 0.26);
    py[i] = Math.floor(i / NF) + 0.5 + rng.range(-0.26, 0.26);
    const k = rng.next();
    kind[i] = k < 0.3 ? 0 : k < 0.58 ? 1 : k < 0.8 ? 2 : 3;
    offA[i] = rng.range(-0.13, 0.13);
    offB[i] = rng.range(-0.13, 0.13);
    split[i] = rng.chance(0.5) ? 1 : 0;
  }
  const toneA = new Float32Array(n * 3);
  const toneB = new Float32Array(n * 3);
  const toneC = new Float32Array(n * 3);
  const toneD = new Float32Array(n * 3);
  const flagged = new Uint8Array(n * 3);
  for (let i = 0; i < n * 3; i++) {
    toneA[i] = rng.range(-1, 1);
    toneB[i] = rng.range(0.06, 1);
    toneC[i] = rng.range(-1, 1);
    toneD[i] = rng.range(-1, 1);
    flagged[i] = rng.chance(0.16) ? 1 : 0;
  }
  const total = size * size;
  const shade = new Float32Array(total);
  const tint = new Float32Array(total);
  const edge = new Float32Array(total);
  const cellIdx = new Uint16Array(total);
  const moss = new Float32Array(total);
  const S = 0.05;
  for (let y = 0; y < size; y++)
    for (let x = 0; x < size; x++) {
      const u = x / size;
      const v = y / size;
      const fu = u * NF;
      const fv = v * NF;
      const cx = Math.floor(fu);
      const cy = Math.floor(fv);
      let best = 9;
      let second = 9;
      let cell = 0;
      let dx1 = 0;
      let dy1 = 0;
      for (let oy = -1; oy <= 1; oy++)
        for (let ox = -1; ox <= 1; ox++) {
          const gx = (cx + ox + NF) % NF;
          const gy = (cy + oy + NF) % NF;
          const idx = gy * NF + gx;
          const ddx = fu - (px[idx] - gx + cx + ox);
          const ddy = fv - (py[idx] - gy + cy + oy);
          const adx = Math.abs(ddx);
          const ady = Math.abs(ddy);
          const d = Math.hypot(ddx, ddy) * 0.2 + Math.max(adx, ady) * 0.8;
          if (d < best) {
            second = best;
            best = d;
            cell = idx;
            dx1 = ddx;
            dy1 = ddy;
          } else if (d < second) second = d;
        }
      let border = (second - best) * 0.5;
      let splitSide = 0;
      const k = kind[cell];
      if (k === 1 || k === 3) {
        const d = dx1 - offA[cell];
        splitSide = d > 0 ? 1 : 0;
        border = Math.min(border, Math.abs(d));
        if (k === 3 && splitSide === split[cell]) {
          const d2 = dy1 - offB[cell];
          if (d2 > 0) splitSide = 2;
          border = Math.min(border, Math.abs(d2));
        }
      } else if (k === 2) {
        const d = dy1 - offB[cell];
        splitSide = d > 0 ? 1 : 0;
        border = Math.min(border, Math.abs(d));
      }
      const toneIdx = cell * 3 + splitSide;
      const nLow = un(u * 6, v * 6, 3, 5, 6);
      const nMid = u1(u * 28, v * 28, 9, 28);
      const nHigh = u1(u * 90, v * 90, 13, 90);
      border += (nMid - 0.5) * 0.008;
      const edge0 = 0.0085 + (nLow - 0.5) * 0.003;
      const i = y * size + x;
      const bevel = lh((border - edge0) / 0.009);
      const face = lh((border - edge0) / S);
      let shadeV = (1 - (1 - face) * (1 - face)) * (0.86 + (nLow - 0.5) * 0.3 + (nHigh - 0.5) * 0.07);
      let tintV = 0.5 + toneA[toneIdx] * 0.055 + (nLow - 0.5) * 0.09 + (nHigh - 0.5) * 0.035;
      const crack = Vc(0.78, 0.92, u1(u * 19 + 3.7, v * 19, 31, 19)) * (1 - Vc(0.02, 0.13, border - edge0));
      shadeV -= crack * 0.4;
      tintV -= crack * 0.05;
      if (flagged[toneIdx] && border > edge0 + 0.035) {
        const g = un(u * 7 + toneB[toneIdx] * 13, v * 7 + toneB[toneIdx] * 5, 2, 77, 7);
        const dk = 1 - Vc(0.004, 0.013, Math.abs(g - 0.5));
        shadeV -= dk * 0.5;
        tintV -= dk * 0.1;
      }
      shade[i] = bevel > 0 ? Math.max(0.02, shadeV) * bevel : 0;
      tint[i] = tintV;
      edge[i] = bevel;
      cellIdx[i] = toneIdx;
      moss[i] = lh(un(u * 4 + 9.3, v * 4 + 2.1, 3, 41, 4) * 0.8 + (1 - Vc(0, 0.13, border - edge0)) * 0.34 - 0.05);
    }
  const rgbaData = new Uint8Array(total * 4);
  const rgbaNormal = new Uint8Array(total * 4);
  const sample = (x: number, y: number): number =>
    shade[((y + size) % size) * size + ((x + size) % size)];
  const gradScale = (2.4 / (800 / size)) / 2;
  for (let y = 0; y < size; y++)
    for (let x = 0; x < size; x++) {
      const i = y * size + x;
      const ci = cellIdx[i];
      const e = edge[i];
      let nx = -(sample(x + 1, y) - sample(x - 1, y)) * gradScale + toneC[ci] * 0.03 * e;
      let ny = -(sample(x, y + 1) - sample(x, y - 1)) * gradScale + toneD[ci] * 0.03 * e;
      const inv = 1 / Math.hypot(nx, ny, 1);
      nx *= inv;
      ny *= inv;
      const proj = (nx * sun.x + inv * sun.y + ny * sun.z) / sun.y;
      rgbaData[i * 4] = so(tint[i] * 255);
      rgbaData[i * 4 + 1] = so(e * 255);
      rgbaData[i * 4 + 2] = so(toneB[ci] * 255);
      rgbaData[i * 4 + 3] = so(proj * 127.5);
      rgbaNormal[i * 4] = so((nx * 0.5 + 0.5) * 255);
      rgbaNormal[i * 4 + 1] = so((ny * 0.5 + 0.5) * 255);
      rgbaNormal[i * 4 + 2] = so(shade[i] * 255);
      rgbaNormal[i * 4 + 3] = so(moss[i] * 255);
    }
  return {
    data: dataTextureFromBytes(rgbaData, size, aniso),
    normal: dataTextureFromBytes(rgbaNormal, size, aniso),
  };
}

// UF (43111): animated caustic tiles (two phase-shifted worley masks).
function causticTexture(size = 256): DataTexture {
  const TAU = Math.PI * 2;
  const pts: number[] = [];
  for (let i = 0; i < 7; i++)
    for (let j = 0; j < 7; j++)
      pts.push(j + 0.5 + (nn(j, i, 311) - 0.5) * 0.86, i + 0.5 + (nn(j, i, 313) - 0.5) * 0.86);
  const field = new Float32Array(size * size);
  for (let y = 0; y < size; y++)
    for (let x = 0; x < size; x++) {
      const u = x / size;
      const v = y / size;
      const du = u + 0.03 * Math.sin(TAU * (2 * v + u) + 1.3) + 0.014 * Math.sin(TAU * (5 * v - 3 * u) + 4);
      const dv = v + 0.03 * Math.sin(TAU * (2 * u - v) + 2.9) + 0.014 * Math.sin(TAU * (4 * u + 5 * v) + 0.6);
      const fu = (((du % 1) + 1) % 1) * 7;
      const fv = (((dv % 1) + 1) % 1) * 7;
      const cx = Math.floor(fu);
      const cy = Math.floor(fv);
      let best = 9;
      let second = 9;
      for (let oy = -1; oy <= 1; oy++)
        for (let ox = -1; ox <= 1; ox++) {
          const gx = (cx + ox + 7) % 7;
          const gy = (cy + oy + 7) % 7;
          const p = (gy * 7 + gx) * 2;
          const d = Math.hypot(pts[p] - gx + cx + ox - fu, pts[p + 1] - gy + cy + oy - fv);
          if (d < best) {
            second = best;
            best = d;
          } else if (d < second) second = d;
        }
      const diff = second - best;
      const k = 1 - Vc(0, 0.13, diff);
      field[y * size + x] = lh(k * k * 0.85 + (1 - Vc(0, 0.5, diff)) * 0.2);
    }
  const bytes = new Uint8Array(size * size * 4);
  const half = size >> 1;
  for (let y = 0; y < size; y++)
    for (let x = 0; x < size; x++) {
      const i = (y * size + x) * 4;
      bytes[i] = field[y * size + x] * 255;
      bytes[i + 1] = field[((size - 1 - y + half) % size) * size + ((x + half + 37) % size)] * 255;
      bytes[i + 2] = 0;
      bytes[i + 3] = 255;
    }
  return dataTextureFromBytes(bytes, size, 2);
}

export interface GroundTextures {
  grass: CanvasTexture;
  dirt: CanvasTexture;
  stone: StoneTex;
  caust: DataTexture;
}

// T8 (43726): staged generator over the ground textures.
export function* groundTextures(aniso: number): Generator<void, GroundTextures, void> {
  const detail = Math.min(8, aniso);
  const grass = grassTexture(1024);
  yield;
  const len = Math.hypot(as.x, as.z) || 1;
  const dirt = dirtTexture(512, as.x / len, as.z / len);
  yield;
  const stone = stoneTexture(as, 512, detail);
  yield;
  const caust = causticTexture(256);
  grass.anisotropy = detail;
  dirt.anisotropy = detail;
  return { grass, dirt, stone, caust };
}

// S8 (43718): river flow direction.
export function riverFlow(ctx: qz): Vector2 {
  const line = ctx.riverLine;
  const first = line[0];
  const last = line[line.length - 1];
  return new Vector2(last.x - first.x, last.y - first.y).normalize();
}
