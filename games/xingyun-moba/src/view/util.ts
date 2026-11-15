// Small shared helpers ported from the bundle: deterministic RNG `ke` (26126),
// value noise nn/u1/un (26126-26160), canvas texture makers fx/GM/nh (26162+),
// rgb triplet helpers yt/Pt/Ht (37899), polygon geometry yo/Ah/p8/Er/o2
// (37510/37519/37528/37544), and misc math.
import {
  CanvasTexture,
  ClampToEdgeWrapping,
  Color,
  LinearFilter,
  LinearMipmapLinearFilter,
  NearestFilter,
  NoColorSpace,
  RepeatWrapping,
  SRGBColorSpace,
  Texture,
} from "three";

export interface Vec2 {
  x: number;
  y: number;
}

export type Rgb = [number, number, number];

// RNG `ke` — mulberry-style with golden-ratio increment (same shape as sim om).
export class Ke {
  private s: number;
  constructor(seed: number) {
    this.s = seed >>> 0 || 1;
  }
  next(): number {
    this.s = (this.s + 1831565813) >>> 0;
    let t = this.s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }
  range(a: number, b: number): number {
    return a + (b - a) * this.next();
  }
  int(n: number): number {
    return Math.floor(this.next() * n);
  }
  pick<T>(arr: T[]): T {
    return arr[this.int(arr.length)];
  }
  chance(p: number): boolean {
    return this.next() < p;
  }
  gauss(): number {
    return (this.next() + this.next() + this.next()) / 1.5 - 1;
  }
}

export function nn(x: number, y: number, seed = 0): number {
  let s =
    (Math.imul(x | 0, 374761393) + Math.imul(y | 0, 668265263) + Math.imul(seed | 0, 2147483647)) | 0;
  s = Math.imul(s ^ (s >>> 13), 1274126177);
  s ^= s >>> 16;
  return (s >>> 0) / 4294967296;
}

const sb = (t: number): number => t * t * (3 - 2 * t);

export function u1(x: number, y: number, seed = 0, periodX = 0, periodY = periodX): number {
  const xi = Math.floor(x);
  const yi = Math.floor(y);
  const fx = sb(x - xi);
  const fy = sb(y - yi);
  const wrapX = (v: number): number => (periodX > 0 ? (v % periodX + periodX) % periodX : v);
  const wrapY = (v: number): number => (periodY > 0 ? (v % periodY + periodY) % periodY : v);
  const a = nn(wrapX(xi), wrapY(yi), seed);
  const b = nn(wrapX(xi + 1), wrapY(yi), seed);
  const c = nn(wrapX(xi), wrapY(yi + 1), seed);
  const d = nn(wrapX(xi + 1), wrapY(yi + 1), seed);
  return a + (b - a) * fx + (c - a) * fy + (a - b - c + d) * fx * fy;
}

export function un(
  x: number,
  y: number,
  octaves = 4,
  seed = 0,
  scaleX = 0,
  scaleY = scaleX,
): number {
  let amp = 0.5;
  let sum = 0;
  let norm = 0;
  let freq = 1;
  for (let o = 0; o < octaves; o++) {
    sum += amp * u1(x * freq, y * freq, seed + o * 17, scaleX > 0 ? scaleX * freq : 0, scaleY > 0 ? scaleY * freq : 0);
    norm += amp;
    amp *= 0.5;
    freq *= 2;
  }
  return sum / norm;
}

export const so = (v: number): number => (v < 0 ? 0 : v > 255 ? 255 : v);

interface TexOpts {
  repeat?: boolean;
  srgb?: boolean;
  nearest?: boolean;
  mipmaps?: boolean;
  anisotropy?: number;
}

// GM (26166): texture setup from options.
export function GM(tex: Texture, opts: TexOpts = {}): void {
  const repeat = opts.repeat ?? true;
  tex.wrapS = tex.wrapT = repeat ? RepeatWrapping : ClampToEdgeWrapping;
  tex.colorSpace = (opts.srgb ?? true ? SRGBColorSpace : NoColorSpace) as typeof SRGBColorSpace;
  const mipmaps = opts.mipmaps ?? true;
  tex.generateMipmaps = mipmaps;
  tex.minFilter = opts.nearest ? NearestFilter : mipmaps ? LinearMipmapLinearFilter : LinearFilter;
  tex.magFilter = opts.nearest ? NearestFilter : LinearFilter;
  tex.anisotropy = opts.anisotropy ?? 4;
  tex.needsUpdate = true;
}

// fx (26173): draw into an offscreen canvas, return a CanvasTexture.
export function fx(
  width: number,
  height: number,
  draw: (ctx: CanvasRenderingContext2D, w: number, h: number) => void,
  opts: TexOpts = {},
): CanvasTexture {
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d", { willReadFrequently: false }) as CanvasRenderingContext2D;
  draw(ctx, width, height);
  const tex = new CanvasTexture(canvas);
  GM(tex, opts);
  return tex;
}

// nh (26174): iterate a draw callback over the 9 wrap-around copies of (cx,cy).
export function nh(
  span: number,
  cx: number,
  cy: number,
  pad: number,
  cb: (x: number, y: number) => void,
): void {
  for (let oy = -1; oy <= 1; oy++)
    for (let ox = -1; ox <= 1; ox++) {
      const x = cx + ox * span;
      const y = cy + oy * span;
      if (x + pad < 0 || x - pad > span || y + pad < 0 || y - pad > span) continue;
      cb(x, y);
    }
}

// k8 (42884): tile a procedurally generated pixel block over the canvas.
export function k8(
  ctx: CanvasRenderingContext2D,
  size: number,
  block: number,
  pixel: (u: number, v: number) => [number, number, number],
): void {
  const cv = document.createElement("canvas");
  cv.width = cv.height = block;
  const c2 = cv.getContext("2d");
  if (!c2) return;
  const img = c2.createImageData(block, block);
  const data = img.data;
  for (let y = 0; y < block; y++)
    for (let x = 0; x < block; x++) {
      const [r, g, b] = pixel(x / block, y / block);
      const i = (y * block + x) * 4;
      data[i] = so(r);
      data[i + 1] = so(g);
      data[i + 2] = so(b);
      data[i + 3] = 255;
    }
  c2.putImageData(img, 0, 0);
  const pattern = ctx.createPattern(cv, "repeat");
  if (!pattern) return;
  const scale = size / block;
  ctx.save();
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = "high";
  ctx.scale(scale, scale);
  ctx.fillStyle = pattern;
  ctx.fillRect(0, 0, block, block);
  ctx.restore();
}

// rgb triplet helpers yt/Pt/Ht (37899-37905).
export function yt(hex: number): [number, number, number] {
  const c = new Color(hex);
  return [c.r, c.g, c.b];
}
export function Pt(
  a: number[],
  b: number[],
  t: number,
): [number, number, number] {
  return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
}
export function Ht(a: number[], t: number): [number, number, number] {
  return [a[0] * t, a[1] * t, a[2] * t];
}

export const g8 = (v: number): number => (v < 0 ? 0 : v > 1 ? 1 : v);
export const Mn = (a: number, b: number, t: number): number => a + (b - a) * t;
export const ci = (a: number, b: number, v: number): number => {
  const t = g8((v - a) / (b - a));
  return t * t * (3 - 2 * t);
};

// Polygon helpers (37510-37544).
export function yo(p: Vec2, poly: Vec2[]): boolean {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const a = poly[i];
    const b = poly[j];
    if (a.y > p.y !== b.y > p.y && p.x < ((b.x - a.x) * (p.y - a.y)) / (b.y - a.y) + a.x)
      inside = !inside;
  }
  return inside;
}

export function Ah(p: Vec2, a: Vec2, b: Vec2): number {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const len2 = dx * dx + dy * dy;
  let t = len2 > 0 ? ((p.x - a.x) * dx + (p.y - a.y) * dy) / len2 : 0;
  t = Math.max(0, Math.min(1, t));
  return Math.hypot(p.x - (a.x + dx * t), p.y - (a.y + dy * t));
}

export function p8(p: Vec2, poly: Vec2[]): number {
  let best = Infinity;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++)
    best = Math.min(best, Ah(p, poly[j], poly[i]));
  return best;
}

export interface PolyBB {
  poly: Vec2[];
  minX: number;
  maxX: number;
  minY: number;
  maxY: number;
}

export function o2(poly: Vec2[]): PolyBB {
  let minX = Infinity,
    maxX = -Infinity,
    minY = Infinity,
    maxY = -Infinity;
  for (const p of poly) {
    minX = Math.min(minX, p.x);
    maxX = Math.max(maxX, p.x);
    minY = Math.min(minY, p.y);
    maxY = Math.max(maxY, p.y);
  }
  return { poly, minX, maxX, minY, maxY };
}

// Signed distance to a polygon: negative inside, positive outside (Er 37544).
export function Er(p: Vec2, poly: Vec2[]): number {
  const d = p8(p, poly);
  return yo(p, poly) ? -d : d;
}

export function xf(poly: Vec2[]): Vec2 {
  let x = 0;
  let y = 0;
  for (const p of poly) {
    x += p.x;
    y += p.y;
  }
  return { x: x / poly.length, y: y / poly.length };
}

// Qz signed area (38151).
export function Qz(poly: Vec2[]): number {
  let area = 0;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++)
    area += poly[j].x * poly[i].y - poly[i].x * poly[j].y;
  return area / 2;
}

// Camp radius by monster type (37543).
export function Bf(monsterType: string): number {
  switch (monsterType) {
    case "abyss_drake":
    case "star_colossus":
      return 5.2;
    case "frost_golem":
    case "ember_golem":
      return 3.6;
    default:
      return 2.8;
  }
}

export const $1 = (a: number, b: number, v: number): number => {
  const t = Math.min(1, Math.max(0, (v - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

// Scatter rank helper gs (37926): hash into 1/x8/2/3 buckets.
export const Lx = -1;
export const Ir = 0;
export const li = 1;
export const x8 = 2;
export const Ix = 3;

export function gs(x: number, y: number, p0 = 0.45, p1 = 0.3): number {
  let h =
    Math.imul(Math.round(x * 97) | 0, 374761393) ^ (Math.imul(Math.round(y * 89) | 0, 668265263) | 0);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  const r = ((h ^ (h >>> 16)) >>> 0) / 4294967296;
  return r < p0 ? li : r < p0 + p1 ? x8 : Ix;
}
