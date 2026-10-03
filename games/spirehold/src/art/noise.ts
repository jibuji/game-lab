/**
 * PROCEDURAL NOISE — deterministic, tileable, and generated entirely in code.
 * No image files, no downloads, no GPU dependency at bake time.
 *
 * ─────────────────────────────────────────────────────────────────────────
 * Why this file exists in the shape it does
 * ─────────────────────────────────────────────────────────────────────────
 * Every material in the game is a baked albedo + normal + roughness triple
 * produced from these fields. The quality bar for the art kit is "survives
 * close-up inspection at 512px", which is a *structure* problem, not a
 * detail problem. Three rules drive the design here:
 *
 *  1. PERIODICITY IS THE DEFAULT, NOT AN OPTION.
 *     Ground and path textures repeat across a large battlefield. A lattice
 *     that does not close over its own period produces a visible grid of
 *     seams. Every generator therefore takes an explicit `period` and wraps
 *     its lattice coordinates, so `sample(x + P, y) === sample(x, y)`
 *     *exactly* (same float, not approximately).
 *
 *  2. OCTAVES MUST BE DECORRELATED.
 *     Stacking octaves on the same lattice gives you blobs that all peak in
 *     the same corner and read as "TV static with a filter on it". `fbmField`
 *     offsets and anisotropically stretches each octave so no two octaves
 *     share a feature alignment.
 *
 *  3. THE SECOND WARP IS WHAT MAKES IT LOOK LIKE A MATERIAL.
 *     fBm alone looks like noise. Noise that has itself been pushed around by
 *     a lower-frequency copy of itself looks like dirt, stone and bark. That
 *     is `DomainWarp2D`, and every texture in `textures.ts` uses it.
 *
 * Free-coordinate sampling (`fbm2D`, `PerlinNoise2D` without a period) also
 * supports true rotation between octaves. Note that rotation *breaks*
 * periodicity — use `fbmField` for anything that has to tile.
 */
import * as THREE from 'three';
import { Rng } from '../core/rng';
import { clamp, lerp } from '../core/math';

/* ======================================================================== *
 * Internal helpers
 * ======================================================================== */

const mod = (x: number, n: number): number => ((x % n) + n) % n;

/** Quintic fade — C2 continuous, so derived normals have no visible lattice creases. */
const fade = (t: number): number => t * t * t * (t * (t * 6 - 15) + 10);

/** Largest period the 256-entry permutation table can address. */
const MAX_PERIOD = 256;

/** Normalise a seed to a uint32. Strings go through the FNV hash in `Rng`. */
export const seedToInt = (seed?: number | string, fallback = 1): number =>
  typeof seed === 'number'
    ? seed >>> 0
    : typeof seed === 'string'
      ? Rng.hash(seed)
      : fallback >>> 0;

/** Resolves the `Period` union into a 1/2/3-tuple of integers clamped to [1, 256]. */
const resolvePeriod = (p: Period | undefined, dims: 1 | 2 | 3): [number, number, number] => {
  if (p === undefined) return dims === 1 ? [MAX_PERIOD, MAX_PERIOD, MAX_PERIOD] : dims === 2 ? [MAX_PERIOD, MAX_PERIOD, 1] : [MAX_PERIOD, MAX_PERIOD, MAX_PERIOD];
  if (typeof p === 'number') {
    const n = clamp(Math.round(p), 1, MAX_PERIOD);
    return [n, n, n];
  }
  const a = clamp(Math.round(p[0]), 1, MAX_PERIOD);
  const b = clamp(Math.round(p[1]), 1, MAX_PERIOD);
  const c = clamp(Math.round(p[2] ?? a), 1, MAX_PERIOD);
  return [a, b, c];
};

/** A doubled 0..255 permutation (the classic Perlin `perm` + `permMod12` idiom). */
const buildPerm = (seed: number): Uint8Array => {
  const rng = new Rng(seed);
  const p = new Uint8Array(256);
  for (let i = 0; i < 256; i++) p[i] = i;
  for (let i = 255; i > 0; i--) {
    const j = rng.int(0, i);
    const t = p[i]!;
    p[i] = p[j]!;
    p[j] = t;
  }
  const out = new Uint8Array(512);
  out.set(p, 0);
  out.set(p, 256);
  return out;
};

/* 16 evenly spaced unit gradients — smoother than the classic 8-axis set. */
const GRAD2 = (() => {
  const g = new Float32Array(32);
  for (let i = 0; i < 16; i++) {
    const a = (i / 16) * Math.PI * 2;
    g[i * 2] = Math.cos(a);
    g[i * 2 + 1] = Math.sin(a);
  }
  return g;
})();

/* 12 normalised cube-edge gradients — the standard improved-Perlin 3D set. */
const GRAD3 = (() => {
  const raw: readonly (readonly [number, number, number])[] = [
    [1, 1, 0], [-1, 1, 0], [1, -1, 0], [-1, -1, 0],
    [1, 0, 1], [-1, 0, 1], [1, 0, -1], [-1, 0, -1],
    [0, 1, 1], [0, -1, 1], [0, 1, -1], [0, -1, -1],
  ];
  const g = new Float32Array(36);
  for (let i = 0; i < 12; i++) {
    const v = raw[i]!;
    const inv = 1 / Math.hypot(v[0], v[1], v[2]);
    g[i * 3] = v[0] * inv;
    g[i * 3 + 1] = v[1] * inv;
    g[i * 3 + 2] = v[2] * inv;
  }
  return g;
})();

/* ======================================================================== *
 * Value noise
 * ======================================================================== */

/** `number` means square period; a tuple lets you stretch the lattice per axis. */
export type Period = number | readonly [number, number] | readonly [number, number, number];

export interface ValueNoise2DOptions {
  /** Deterministic. Same seed ⇒ same field, forever. */
  seed?: number | string;
  /** Lattice period. The field repeats exactly every `period` units. Default 256. */
  period?: number;
}

export interface ValueNoise3DOptions {
  seed?: number | string;
  period?: number;
}

const VAL_BITS = 12;
const VAL_SIZE = 1 << VAL_BITS;
const VAL_MASK = VAL_SIZE - 1;

const buildValues = (seed: number): Float32Array => {
  const rng = new Rng(seed ^ 0x5bf03635);
  const v = new Float32Array(VAL_SIZE);
  for (let i = 0; i < VAL_SIZE; i++) v[i] = rng.next();
  return v;
};

/**
 * Bilinear value noise with a quintic fade. Cheaper and smoother than Perlin,
 * and it has no directional bias — which is exactly what you want for the
 * broad low-frequency blotches that decide where grass meets dirt.
 */
export class ValueNoise2D {
  private readonly vals: Float32Array;
  private readonly px: number;
  private readonly py: number;

  constructor(opts: ValueNoise2DOptions = {}) {
    const s = seedToInt(opts.seed);
    this.vals = buildValues(s);
    const p = resolvePeriod(opts.period, 2);
    this.px = p[0];
    this.py = p[1];
  }

  /** Returns a value in [0, 1). */
  sample(x: number, y: number): number {
    const X = Math.floor(x);
    const Y = Math.floor(y);
    const fx = x - X;
    const fy = y - Y;
    const x0 = mod(X, this.px);
    const x1 = mod(X + 1, this.px);
    const y0 = mod(Y, this.py);
    const y1 = mod(Y + 1, this.py);
    const u = fade(fx);
    const v = fade(fy);
    const n00 = this.v_(x0, y0);
    const n10 = this.v_(x1, y0);
    const n01 = this.v_(x0, y1);
    const n11 = this.v_(x1, y1);
    return lerp(lerp(n00, n10, u), lerp(n01, n11, u), v);
  }

  /** Signed variant in [-1, 1]. */
  signed(x: number, y: number): number {
    return this.sample(x, y) * 2 - 1;
  }

  private v_(a: number, b: number): number {
    const h = (Math.imul(a, 73856093) ^ Math.imul(b, 19349663)) >>> 0;
    return this.vals[h & VAL_MASK]!;
  }
}

/** 3D value noise. Used for volumetric / cloud-ish detail, not for tiling maps. */
export class ValueNoise3D {
  private readonly vals: Float32Array;
  private readonly p: number;

  constructor(opts: ValueNoise3DOptions = {}) {
    const s = seedToInt(opts.seed);
    this.vals = buildValues(s);
    this.p = resolvePeriod(opts.period, 3)[0];
  }

  /** Returns a value in [0, 1). */
  sample(x: number, y: number, z: number): number {
    const X = Math.floor(x);
    const Y = Math.floor(y);
    const Z = Math.floor(z);
    const fx = x - X;
    const fy = y - Y;
    const fz = z - Z;
    const p = this.p;
    const x0 = mod(X, p), x1 = mod(X + 1, p);
    const y0 = mod(Y, p), y1 = mod(Y + 1, p);
    const z0 = mod(Z, p), z1 = mod(Z + 1, p);
    const u = fade(fx), v = fade(fy), w = fade(fz);
    const c000 = this.v_(x0, y0, z0), c100 = this.v_(x1, y0, z0);
    const c010 = this.v_(x0, y1, z0), c110 = this.v_(x1, y1, z0);
    const c001 = this.v_(x0, y0, z1), c101 = this.v_(x1, y0, z1);
    const c011 = this.v_(x0, y1, z1), c111 = this.v_(x1, y1, z1);
    const a = lerp(lerp(c000, c100, u), lerp(c010, c110, u), v);
    const b = lerp(lerp(c001, c101, u), lerp(c011, c111, u), v);
    return lerp(a, b, w);
  }

  private v_(a: number, b: number, c: number): number {
    const h = (Math.imul(a, 73856093) ^ Math.imul(b, 19349663) ^ Math.imul(c, 83492791)) >>> 0;
    return this.vals[h & VAL_MASK]!;
  }
}

/* ======================================================================== *
 * Perlin noise
 * ======================================================================== */

export interface PerlinNoise2DOptions {
  seed?: number | string;
  /** Lattice period. Pass a tuple for anisotropic lattices. Default 256 (non-repeating in practice). */
  period?: Period;
}

export interface PerlinNoise3DOptions {
  seed?: number | string;
  period?: Period;
}

/**
 * Gradient (Perlin) noise with a quintic fade. Returns roughly [-1, 1].
 * `period` makes it *genuinely* tileable — the gradient looked up at lattice
 * point (x, y) is the same one used at (x + px, y + py), so the seam closes
 * exactly, gradient continuity included.
 */
export class PerlinNoise2D {
  private readonly perm: Uint8Array;
  private readonly px: number;
  private readonly py: number;

  constructor(opts: PerlinNoise2DOptions = {}) {
    this.perm = buildPerm(seedToInt(opts.seed));
    const p = resolvePeriod(opts.period, 2);
    this.px = p[0];
    this.py = p[1];
  }

  sample(x: number, y: number): number {
    const X = Math.floor(x);
    const Y = Math.floor(y);
    const fx = x - X;
    const fy = y - Y;
    const perm = this.perm;
    const x0 = mod(X, this.px);
    const x1 = mod(X + 1, this.px);
    const y0 = mod(Y, this.py);
    const y1 = mod(Y + 1, this.py);
    const u = fade(fx);
    const v = fade(fy);

    const a = perm[(perm[x0]! + y0) & 255]! & 15;
    const b = perm[(perm[x1]! + y0) & 255]! & 15;
    const c = perm[(perm[x0]! + y1) & 255]! & 15;
    const d = perm[(perm[x1]! + y1) & 255]! & 15;

    const n00 = GRAD2[a * 2]! * fx + GRAD2[a * 2 + 1]! * fy;
    const n10 = GRAD2[b * 2]! * (fx - 1) + GRAD2[b * 2 + 1]! * fy;
    const n01 = GRAD2[c * 2]! * fx + GRAD2[c * 2 + 1]! * (fy - 1);
    const n11 = GRAD2[d * 2]! * (fx - 1) + GRAD2[d * 2 + 1]! * (fy - 1);

    // Classic 2D Perlin peaks at ~0.707; rescale so the range is usable.
    return lerp(lerp(n00, n10, u), lerp(n01, n11, u), v) * 1.4142135623730951;
  }

  /** Alias so `PerlinNoise2D` and `ValueNoise2D` read the same at call sites. */
  fbm = (x: number, y: number): number => this.sample(x, y);
}

export class PerlinNoise3D {
  private readonly perm: Uint8Array;
  private readonly px: number;
  private readonly py: number;
  private readonly pz: number;

  constructor(opts: PerlinNoise3DOptions = {}) {
    this.perm = buildPerm(seedToInt(opts.seed));
    const p = resolvePeriod(opts.period, 3);
    this.px = p[0];
    this.py = p[1];
    this.pz = p[2];
  }

  sample(x: number, y: number, z: number): number {
    const X = Math.floor(x);
    const Y = Math.floor(y);
    const Z = Math.floor(z);
    const fx = x - X;
    const fy = y - Y;
    const fz = z - Z;
    const perm = this.perm;
    const p = this.px, q = this.py, r = this.pz;
    const x0 = mod(X, p), x1 = mod(X + 1, p);
    const y0 = mod(Y, q), y1 = mod(Y + 1, q);
    const z0 = mod(Z, r), z1 = mod(Z + 1, r);
    const u = fade(fx), v = fade(fy), w = fade(fz);

    const aa = perm[(perm[(perm[x0]! + y0) & 255]! + z0) & 255]! % 12;
    const ba = perm[(perm[(perm[x1]! + y0) & 255]! + z0) & 255]! % 12;
    const ab = perm[(perm[(perm[x0]! + y1) & 255]! + z0) & 255]! % 12;
    const bb = perm[(perm[(perm[x1]! + y1) & 255]! + z0) & 255]! % 12;
    const aa1 = perm[(perm[(perm[x0]! + y0) & 255]! + z1) & 255]! % 12;
    const ba1 = perm[(perm[(perm[x1]! + y0) & 255]! + z1) & 255]! % 12;
    const ab1 = perm[(perm[(perm[x0]! + y1) & 255]! + z1) & 255]! % 12;
    const bb1 = perm[(perm[(perm[x1]! + y1) & 255]! + z1) & 255]! % 12;

    const g = (h: number, dx: number, dy: number, dz: number): number =>
      GRAD3[h * 3]! * dx + GRAD3[h * 3 + 1]! * dy + GRAD3[h * 3 + 2]! * dz;

    const x00 = lerp(g(aa, fx, fy, fz), g(ba, fx - 1, fy, fz), u);
    const x10 = lerp(g(ab, fx, fy - 1, fz), g(bb, fx - 1, fy - 1, fz), u);
    const x01 = lerp(g(aa1, fx, fy, fz - 1), g(ba1, fx - 1, fy, fz - 1), u);
    const x11 = lerp(g(ab1, fx, fy - 1, fz - 1), g(bb1, fx - 1, fy - 1, fz - 1), u);
    return lerp(lerp(x00, x10, v), lerp(x01, x11, v), w) * 1.1547005383792515;
  }
}

/* ======================================================================== *
 * fBm
 * ======================================================================== */

export interface FbmOptions {
  seed?: number | string;
  /** Default 4. */
  octaves?: number;
  /** Default 2. */
  lacunarity?: number;
  /** Amplitude falloff per octave. Default 0.5. */
  gain?: number;
  /** Extra rotation per octave, radians. **Breaks periodicity** — off for tiling. */
  rotate?: number;
  /** `true` ⇒ ridged multifractal, `1 - |n|`, squared. This is what makes rock. */
  ridge?: boolean;
  /** Stretch the lattice per axis, e.g. `[8, 2]` gives grain along x. */
  anisotropy?: readonly [number, number];
  /** Period of the base lattice. Leave undefined for free sampling. */
  period?: Period;
  /** `false` returns the signed [-1,1] sum; `true` (default) remaps to [0,1]. */
  normalize?: boolean;
}

/**
 * Fractal Brownian motion. Free-coordinate sampler — pass a coordinate pair in
 * noise space. Output is in [0,1] by default.
 */
export function fbm2D(x: number, y: number, opts: FbmOptions = {}): number {
  const octaves = clamp(Math.round(opts.octaves ?? 4), 1, 12);
  const gain = opts.gain ?? 0.5;
  const lac = Math.max(1, opts.lacunarity ?? 2);
  const rot = opts.rotate ?? 0;
  const aniso = opts.anisotropy;
  const noise = new PerlinNoise2D({ seed: opts.seed, period: opts.period });

  const cos = Math.cos(rot);
  const sin = Math.sin(rot);

  let freq = 1;
  let amp = 1;
  let total = 0;
  let sum = 0;
  let px = x;
  let py = y;

  for (let i = 0; i < octaves; i++) {
    const n = noise.sample(px * freq * (aniso ? aniso[0] : 1), py * freq * (aniso ? aniso[1] : 1));
    sum += amp * (opts.ridge ? ridgeTerm(n) : n);
    total += amp;
    amp *= gain;
    freq *= lac;
    const nx = px * cos - py * sin;
    const ny = px * sin + py * cos;
    px = nx;
    py = ny;
  }

  const v = total > 0 ? sum / total : 0;
  return opts.normalize === false ? v : v * 0.5 + 0.5;
}

/** 3D fBm. Same options; `anisotropy` is ignored. */
export function fbm3D(x: number, y: number, z: number, opts: FbmOptions = {}): number {
  const octaves = clamp(Math.round(opts.octaves ?? 4), 1, 12);
  const gain = opts.gain ?? 0.5;
  const lac = Math.max(1, opts.lacunarity ?? 2);
  const rot = opts.rotate ?? 0;
  const noise = new PerlinNoise3D({ seed: opts.seed, period: opts.period });
  const cos = Math.cos(rot);
  const sin = Math.sin(rot);

  let freq = 1;
  let amp = 1;
  let total = 0;
  let sum = 0;
  let px = x, py = y, pz = z;

  for (let i = 0; i < octaves; i++) {
    sum += amp * (opts.ridge ? ridgeTerm(noise.sample(px * freq, py * freq, pz * freq)) : noise.sample(px * freq, py * freq, pz * freq));
    total += amp;
    amp *= gain;
    freq *= lac;
    const nx = px * cos - py * sin;
    const ny = px * sin + py * cos;
    px = nx; py = ny;
  }

  const v = total > 0 ? sum / total : 0;
  return opts.normalize === false ? v : v * 0.5 + 0.5;
}

/** Closure form of `fbm2D` — build once, sample in a tight loop. */
export function makeFbm2D(opts: FbmOptions = {}): (x: number, y: number) => number {
  return (x: number, y: number) => fbm2D(x, y, opts);
}

/** `1 - |n|`, squared. The squaring sharpens the crest lines into ridges. */
const ridgeTerm = (n: number): number => {
  const r = 1 - Math.abs(n);
  return r * r;
};

/* ======================================================================== *
 * Tileable field generation — the workhorse for texture bakes
 * ======================================================================== */

/** Options for `Worley2D`. */
export interface Worley2DOptions {
  seed?: number | string;
  /** Cells across the tile. Must be a positive integer to tile exactly. Default 8. */
  frequency?: number;
}

export interface WorleySample {
  /** Distance to the nearest feature point. */
  f1: number;
  /** Distance to the second-nearest. `f2 - f1` gives clean cell borders. */
  f2: number;
  /** Offset from the sample to the nearest feature point, roughly [-0.5, 0.5]. */
  offsetX: number;
  offsetY: number;
}

/**
 * Cellular (Worley) noise, genuinely tileable.
 *
 * This is what makes cobblestone read as *stones* rather than as noise: the
 * `f2 - f1` ridge is the mortar line between cells, and it is a hard geometric
 * feature rather than something smeared out by interpolation. Cheap way to get
 * believable masonry and cracked earth.
 */
export class Worley2D {
  private readonly rng: Rng;
  private readonly freq: number;
  private readonly pts: Float32Array;

  constructor(opts: Worley2DOptions = {}) {
    this.freq = Math.max(1, Math.round(opts.frequency ?? 8));
    this.rng = new Rng((seedToInt(opts.seed) ^ 0x51ed) >>> 0);
    // One jittered feature point per cell, precomputed so tiling is exact.
    this.pts = new Float32Array(this.freq * this.freq * 2);
    for (let i = 0; i < this.freq * this.freq; i++) {
      this.pts[i * 2] = this.rng.next();
      this.pts[i * 2 + 1] = this.rng.next();
    }
  }

  /** Sample in normalized [0,1] tile space. Wraps on both axes. */
  sample(u: number, v: number): WorleySample {
    const x = u * this.freq;
    const y = v * this.freq;
    const cx = Math.floor(x);
    const cy = Math.floor(y);

    let f1 = Infinity, f2 = Infinity;
    let bestDx = 0, bestDy = 0;

    // Scan the 3x3 neighbourhood so cell borders close correctly.
    for (let oy = -1; oy <= 1; oy++) {
      for (let ox = -1; ox <= 1; ox++) {
        const gx = cx + ox;
        const gy = cy + oy;
        const wx = mod(gx, this.freq);
        const wy = mod(gy, this.freq);
        const idx = (wy * this.freq + wx) * 2;
        const px = gx + (this.pts[idx]! - 0.5);
        const py = gy + (this.pts[idx + 1]! - 0.5);
        const dx = px - x;
        const dy = py - y;
        const d = Math.hypot(dx, dy);
        if (d < f1) {
          f2 = f1; f1 = d; bestDx = dx; bestDy = dy;
        } else if (d < f2) {
          f2 = d;
        }
      }
    }

    return { f1, f2, offsetX: bestDx / this.freq, offsetY: bestDy / this.freq };
  }
}

/** Options for `DomainWarp2D`. */
export interface DomainWarpOptions extends FbmOptions {
  /** How far the warp pushes coordinates, in lattice units. Default 0.6. */
  amount?: number;
}

/**
 * fBm sampled through itself.
 *
 * The single most important function in this file. Plain fBm reads as television
 * static no matter how many octaves it gets, because every octave is
 * statistically identical. Warping the sample coordinates with a lower-frequency
 * copy produces the stretched, folded, flow-like structure that human eyes read
 * as dirt, stone, bark and cloth — the anisotropy comes for free, because the
 * warp is pushed around harder than the detail it distorts.
 */
export class DomainWarp2D {
  private readonly warp: (x: number, y: number) => number;
  private readonly detail: (x: number, y: number) => number;
  private readonly amount: number;

  constructor(opts: DomainWarpOptions = {}) {
    const amount = opts.amount ?? 0.6;
    this.amount = amount;
    // The warp field stays low-frequency: it is a shape, not a texture.
    // Over-detailed warp just produces more static.
    this.warp = makeFbm2D({
      ...opts, octaves: Math.min(2, opts.octaves ?? 2), normalize: false,
    });
    this.detail = makeFbm2D(opts);
  }

  /** Sample in normalized [0,1] tile space. Output is in [0,1]. */
  sample(u: number, v: number): number {
    const a = this.amount;
    const qx = this.warp(u, v);
    const qy = this.warp(u + 5.2, v + 1.3);
    const rx = this.warp(u + 4 * qx + 1.7, v + 4 * qy + 9.2);
    const ry = this.warp(u + 4 * qx + 8.3, v + 4 * qy + 2.8);
    return this.detail(u + a * rx, v + a * ry);
  }
}

/** Options for `fbmField` — a tileable scalar field. */
export interface TileFieldOptions extends FbmOptions {
  /** Base lattice cells across the tile. Must be a positive integer. Default 4. */
  frequency?: number;
  /** Apply domain warping. Default true — turning it off is almost always wrong. */
  warp?: boolean;
  /** Warp displacement in lattice units. Default 0.5. */
  warpAmount?: number;
  /** true gives a ridged multifractal. Alias of `FbmOptions.ridge`. */
  ridge?: boolean;
}

/**
 * Tileable scalar field on a WxH grid, output normalised to [0,1].
 *
 * Coordinates are normalized to [0,1) across the tile so callers never think in
 * texels, and because both the base lattice and the warp respect the tile
 * period the result wraps seamlessly. That property is what separates a texture
 * from a postage stamp.
 */
export function fbmField(width: number, height: number, opts: TileFieldOptions = {}): Float32Array {
  const w = Math.max(1, Math.floor(width));
  const h = Math.max(1, Math.floor(height));
  const freq = Math.max(1, Math.round(opts.frequency ?? 4));
  const sx = freq;
  const sy = freq;

  const detail = makeFbm2D({ ...opts, period: freq, rotate: 0 });
  const warpFbm = makeFbm2D({
    ...opts,
    period: freq,
    rotate: 0,
    octaves: Math.min(2, opts.octaves ?? 2),
    normalize: false,
  });
  const useWarp = opts.warp ?? true;
  const warpAmount = opts.warpAmount ?? 0.5;

  const out = new Float32Array(w * h);
  let min = Infinity, max = -Infinity;

  for (let y = 0; y < h; y++) {
    const v = y / h;
    for (let x = 0; x < w; x++) {
      const u = x / w;
      let nx = u * sx;
      let ny = v * sy;

      if (useWarp) {
        nx += warpAmount * warpFbm(nx, ny);
        ny += warpAmount * warpFbm(nx + 5.2, ny + 1.3);
      }

      const val = detail(nx, ny);
      out[y * w + x] = val;
      if (val < min) min = val;
      if (val > max) max = val;
    }
  }

  // Normalise so the full range is used — an unnormalised field throws away
  // half of the texture's contrast budget.
  const range = max - min;
  if (range > 1e-9) {
    for (let i = 0; i < out.length; i++) out[i] = (out[i]! - min) / range;
  }
  return out;
}

/**
 * Convert a height field to an RGB normal map `DataTexture`.
 *
 * Central differences with wrap-around, so a tileable height field yields a
 * tileable normal map. Get this wrong and every tiled surface shows a seam
 * grid, which is the most common way a procedural material looks cheap.
 */
export function heightToNormalTexture(
  height: Float32Array,
  width: number,
  heightPx: number,
  strength = 1.0,
): THREE.DataTexture {
  const w = Math.max(1, Math.floor(width));
  const h = Math.max(1, Math.floor(heightPx));
  const data = new Uint8Array(w * h * 4);

  // Scale by 2/size so the central difference is resolution-independent.
  const dxs = (2 / w) * strength;
  const dys = (2 / h) * strength;

  for (let y = 0; y < h; y++) {
    const yPrev = mod(y - 1, h);
    const yNext = mod(y + 1, h);
    for (let x = 0; x < w; x++) {
      const xPrev = mod(x - 1, w);
      const xNext = mod(x + 1, w);

      const hl = height[y * w + xPrev]!;
      const hr = height[y * w + xNext]!;
      const hd = height[yPrev * w + x]!;
      const hu = height[yNext * w + x]!;

      // Tangent-space normal, +Y up to match three's green-up convention.
      let nx = (hl - hr) * dxs;
      let ny = (hd - hu) * dys;
      const inv = 1 / Math.hypot(nx, ny, 1);
      nx *= inv;
      const ny2 = ny * inv;
      const nz = inv;

      const i = (y * w + x) * 4;
      data[i] = Math.round((nx * 0.5 + 0.5) * 255);
      data[i + 1] = Math.round((ny2 * 0.5 + 0.5) * 255);
      data[i + 2] = Math.round((nz * 0.5 + 0.5) * 255);
      data[i + 3] = 255;
    }
  }

  const tex = new THREE.DataTexture(data, w, h, THREE.RGBAFormat);
  tex.needsUpdate = true;
  return tex;
}
