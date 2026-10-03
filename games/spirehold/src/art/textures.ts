/**
 * PROCEDURAL TEXTURES — albedo + normal + roughness + AO, generated in code.
 *
 * ─────────────────────────────────────────────────────────────────────────
 * Why procedural
 * ─────────────────────────────────────────────────────────────────────────
 * No image files, no downloads, and crucially: a texture that tiles *exactly*.
 * A hand-painted tile has an obvious repeat; a lattice whose periodicity closes
 * over its own period does not, which is what separates a material from a
 * postage stamp.
 *
 * ─────────────────────────────────────────────────────────────────────────
 * The failure mode this file exists to avoid
 * ─────────────────────────────────────────────────────────────────────────
 * Naive procedural noise reads as television static no matter how many octaves
 * you stack, because every octave is statistically identical. The fix, in order
 * of importance:
 *
 *  1. DOMAIN WARP. Push the sample coordinates around with a lower-frequency
 *     copy of the noise before sampling the detail. This is what makes it look
 *     like dirt or stone rather than like a filter on noise. `DomainWarp2D`
 *     in noise.ts exists for exactly this; see `tileField` below for why the
 *     warp is computed as a field here instead of per sample.
 *
 *  2. STRUCTURE FIRST, DETAIL LAST. Low frequency decides where grass meets
 *     dirt; high frequency only adds grain on top. Getting this backwards is
 *     why most procedural ground looks like crumpled foil.
 *
 *  3. STRONG VALUE RANGE. Real materials have dark crevices and bright
 *     highlights. A texture whose values all sit in the middle third looks
 *     like grey card no matter how much detail it has.
 *
 * ─────────────────────────────────────────────────────────────────────────
 * Every colour comes from tokens.ts
 * ─────────────────────────────────────────────────────────────────────────
 * `MAT` for the object materials, `FIELD` for the battlefield's value ladder.
 * Nothing here invents a colour. The numbers that are not in tokens.ts are the
 * bake constants in `MATERIAL`, each carrying the reason it has its value.
 *
 * ─────────────────────────────────────────────────────────────────────────
 * The tier value is a contract, and it is what the ladder measures
 * ─────────────────────────────────────────────────────────────────────────
 * FIELD defines four ground tiers whose *average* luminance is the tier's
 * value; the separation between them is what makes terrain readable. A
 * procedural bake breaks that contract by accident: a height field whose
 * crevices outnumber its flats, or a joint line that is painted all the way to
 * black, drags the material's average down and two tiers silently land on the
 * same value — which is exactly the "one grey-green mush" the audit found.
 *
 * So every tonal ramp below is centred on the *measured mean of the very field
 * driving it*, and no accent is allowed to move the tier's average on its own:
 *
 *    c *= 1 + (h - mean(h)) * VMOD          // mean multiplier is exactly 1
 *    t  = 0.5 + (field - mean(field)) * K   // 50/50 split between the tones
 *    joints darken the albedo only PARTIALLY; the rest of their darkness comes
 *    from aoMap and roughnessMap, which is where crevice darkness belongs.
 *
 * `terrainValueLadder()` then re-bakes each tier and measures the result, so
 * the numbers an assertion sees are the numbers the texture actually has.
 *
 * ─────────────────────────────────────────────────────────────────────────
 * aoMap and the second UV set — the silent failure to know about
 * ─────────────────────────────────────────────────────────────────────────
 * A material whose `aoMap` is assigned but whose geometry has no matching UV
 * attribute renders *unmodified*: three samples a missing UV as 0 and the AO
 * term silently multiplies by texel (0,0) of the AO map. No warning, no error,
 * just a surface that looks subtly wrong.
 *
 * The mechanism, read off the installed three (r186.1,
 * `src/renderers/webgl/WebGLPrograms.js:46`):
 *
 *     function getChannel( value ) { if ( value === 0 ) return 'uv'; return `uv${value}`; }
 *
 * so `aoMap.channel === 0` (the Texture default) samples the primary `uv`
 * attribute, and `channel === 1` samples `uv1` — the attribute that was called
 * `uv2` before r152 and is still called `uv2` in most tutorials. That is why
 * the folklore says "aoMap needs uv2": it was true before textures grew a
 * channel selector.
 *
 * Both bakes below ship with `channel = 0`, so `mat.aoMap = set.aoMap` works
 * with the geometry's existing UVs and no second set is needed. A caller who
 * deliberately wants AO tiled at its own scale must instead (a) set
 * `aoMap.channel = 1` and (b) add the `uv1` BufferAttribute — `ensureAoUv1()`
 * does (b). Doing one without the other is the silent failure. Both are also
 * `NoColorSpace`: an AO or roughness map decoded as sRGB is wrong everywhere.
 */
import * as THREE from 'three';
import { FIELD, MAT } from '../design/tokens';
import { clamp01, lerp, smoothstep } from '../core/math';
import { Rng } from '../core/rng';
import {
  PerlinNoise2D, Worley2D, heightToNormalTexture,
  type Period,
} from './noise';

/* ================================================================== *
 * BAKE CONSTANTS
 *
 * Not in tokens.ts because they are not colours, sizes or durations — they
 * are calibration of the bake, chosen by measuring the histogram of the
 * result. Each records what it is for.
 * ================================================================== */

const MATERIAL = {
  /** Gradient reference bake. The gradient term is a per-texel finite
      difference, so without this a 1024 bake would come out flatter than a 512
      one and a material would change appearance with resolution. */
  refSize: 512,

  /* --- roughnessMap = clamp(base + |grad h| * gain) --------------------
     0.55 base: neither mirror (0) nor chalk (1). gain 2.2 is calibrated so the
     measured standard deviation lands at ~0.03-0.05 on the bakes below (mean
     ~0.60-0.63): crevices sit ~4x the visible threshold away from flat faces,
     without the map clamping to 0.98 everywhere, which is the same as having
     no map at all. */
  roughBase: 0.55,
  roughGain: 2.2,
  roughMin: 0.45,
  roughMax: 0.98,

  /* --- aoMap = clamp(1 - max(0, hmean - h) * gain) ---------------------
     gain 3.5 turns "this texel sits 0.19 below its neighbourhood" into full
     occlusion. The neighbourhood is three wrapping box blurs at 3/9/27
     reference texels — one blade, one clump, one patch. One radius gives
     contour lines wherever the radius happens to match the feature size;
     three, tightest weighted highest, read as depth instead. */
  aoGain: 3.5,
  aoMin: 0.35,
  aoMax: 1.0,
  aoRadii: [3, 9, 27],
  aoWeights: [0.5, 0.3, 0.2],

  /* --- the value contract ---------------------------------------------
     VMOD is the per-unit contrast of the albedo's value modulation. 0.4 is
     the same contrast the old `lerp(0.72, 1.22, h)` gave, but centred on the
     field's own mean instead of on 0.5 — with 0.5 the road's crevice-heavy
     height field pulled the tier 3 points below FIELD.road. */
  vmod: 0.4,

  /* --- ground ---------------------------------------------------------
     Three scales plus blades. The split matters more than the values: macro
     decides where the ground is lush vs scalded and is the SAME field that
     feeds the macro map the terrain vertex colours read, meso breaks the
     patches into clumps, micro is grain, blades are strokes. Weights sum to 1
     so the height stays in [0,1] and the ladder stays predictable. */
  macroFreq: 3,
  mesoFreq: 11,
  microFreq: 38,
  /** Blades are 10:1 strokes running along v: fast across the stroke, slow
      along it. (The old generator had the two axes the other way round —
      `anisotropy: [1, 14]` multiplies the y coordinate, so what it produced
      was horizontal hatching, which the roughness map still shows as the
      give-away streak pattern.) */
  bladeX: 40,
  bladeY: 4,
  wMacro: 0.34,
  wMeso: 0.26,
  wMicro: 0.18,
  wBlade: 0.22,
  /** Blade highlight threshold above the blade field's own mean, so the amount
      of lit grass does not depend on the field's histogram. */
  bladeHi: 0.18,
  /** Zero-mean high-frequency grain straight into the albedo. The tonal ramp
      alone dilutes micro detail because the macro term dominates it, and a
      ground with soft structure is the "crumpled foil" failure this file's
      header warns about. */
  microGrain: 0.3,

  /* --- road -----------------------------------------------------------
     7 cells across: at the ribbon's uv density that is ~2.7 stones across the
     1-cell-wide path — the read of a real cart track. mortarSharp 3.2 is the
     width of the f2-f1 line: bigger narrows the joint until it aliases into a
     dotted line at tile scale. */
  roadCells: 7,
  /** 3.8 is the width of the f2-f1 seam: bigger narrows the joint until it
      aliases into a dotted line. Measured trade-off — at 3.2 the joints cover
      ~21% of the surface and cost the road tier 3.5 points of average
      luminance, which is most of the gap to FIELD.road. */
  roadMortarSharp: 4.4,
  /** Joint albedo darkening. Deliberately partial, not 1.0: fully painting the
      joint to FIELD.roadEdge moves the tier's average 8 points down and the
      ladder collapses. The other part of the joint's darkness comes from the
      aoMap, which is where a crevice's darkness belongs anyway. */
  roadMortarDark: 0.55,
  /** Per-stone value spread: +/-13%. Below ~8% the stones look like one cast
      object; above ~20% it looks like a checkerboard. */
  roadStoneSpread: 0.26,
  /** Cellular lattice displacement, in uv units. 0.14 uv = one cell at 7
      cells/tile: enough to destroy the Worley grid, not enough to shear the
      stones into slivers. */
  roadWarp: 0.14,
  /** The worn band. Half-width 0.55 of the road's own u range, feathered over
      the outer 0.35 so the edge is a gradient, not a painted stripe. */
  roadWearHalf: 0.62,
  roadWearSoft: 0.35,
  /** How far the wear brightens toward FIELD.roadWorn. 1.0 erases the stone
      value spread inside the band — which is exactly where feet walk. */
  roadWearAmount: 0.85,
  roadWearJitter: 0.18,
  /** How much of the cobble field's own contrast survives the bake. Same reason
      as EARTH.spread, and the same fix: the road's vertex colour divides the
      map's mean out, so an unbaked contrast of 4x lands as a 4x value spike. */
  roadSpread: 0.3,

  /* --- pad -------------------------------------------------------------
     3 slabs per tile: the buildable pad is one cell of the board, so a 3x3
     cut-stone face reads as masonry at board scale instead of as gravel. */
  padCells: 3,
  padMortarSharp: 5.0,
  padMortarDark: 0.55,

  /* --- macro distribution ---------------------------------------------
     frequency 2 = the "repeat 2x2" the audit asked for: across a board-sized
     surface the macro pattern shows two patches each way, the largest scale a
     player reads as terrain rather than as noise. */
  macroSize: 256,
  macroRepeat: 2,
  macroMapFreq: 2,
  macroMoistFreq: 3,
  macroScatterFreq: 4,
  /** Vertex-colour multiplier, centred on WHITE. Multiplying the material
      colour as well as the texture drives reflectance to ~0.07 and reads as
      black mud, so this modulates luminance only. */
  vcLo: 0.76,
  vcHi: 1.24,

  /** Resolution the value ladder is measured at. 128 is enough for the noise
      statistics to match 512 (frequencies are in lattice cells, not texels)
      and it keeps a ladder call at a few milliseconds. */
  ladderSize: 128,

  /* --- normal map ------------------------------------------------------
     `heightToNormalTexture` scales the central difference by 2/size, so the
     slope it emits is `4 * meanGradient * strength / size`. With the strengths
     this file used to pass (2.2-3.4) and a height field whose per-texel
     gradient is ~0.01, that is a mean tilt of 1e-4 radians: a normal map that
     is mathematically present and visually absent, which is why every relief
     cue had to come from the albedo.

     So the recipes below declare a TARGET MEAN TILT in tangent space instead
     of a multiplier, and `bakeMaterial` measures the field's own gradient to
     hit it. That is resolution-independent (a 1024 bake gets the same relief
     as a 512 one) and field-independent (a crevice-heavy road and a soft
     grass land on the same visible relief). */
  slopeGrass: 0.30,
  slopeRoad: 0.36,
  slopePad: 0.33,
  slopeStone: 0.30,
  slopeMetal: 0.26,
  slopeWood: 0.28,
  slopeGold: 0.20,
  slopeParchment: 0.16,
  slopeRock: 0.40,
  slopeCloth: 0.22,
  /** Ceiling on the derived strength: a flat field (gradient ~ 0) would ask
      for an infinite multiplier and produce pure noise. */
  slopeMaxStrength: 6000,

  /* --- bake size --------------------------------------------------------
     The albedo is meaningful at any size, but the maps built from the LOCAL
     gradient (roughness, and the normal strength derived from it) need the
     high-frequency lattices to be representable: at 64x64 a 38-46 cell
     lattice is under 2 texels per cell, the gradient aliases and the
     roughness map saturates at its 0.98 ceiling (measured: mean 0.97 at 64
     against 0.60 at 512). 256 is the floor for these materials; the ladder
     measures the albedo only, so its 128 bake is unaffected. */
  minDerivativeBakeSize: 256,
} as const;

/** Suggested additions to tokens.ts — the main agent owns that file. */
export const SUGGESTED_TOKENS = {
  texRoughBase: MATERIAL.roughBase,
  texRoughGain: MATERIAL.roughGain,
  texRoughMin: MATERIAL.roughMin,
  texRoughMax: MATERIAL.roughMax,
  texAoGain: MATERIAL.aoGain,
  texAoMin: MATERIAL.aoMin,
  texAoRadii: MATERIAL.aoRadii,
  texVmod: MATERIAL.vmod,
  roadMortarDark: MATERIAL.roadMortarDark,
  macroRepeat: MATERIAL.macroRepeat,
  macroVcLo: MATERIAL.vcLo,
  macroVcHi: MATERIAL.vcHi,
} as const;

export interface MatSet {
  /** Albedo, sRGB. */
  map: THREE.DataTexture;
  /** Tangent-space normal, linear. */
  normalMap: THREE.DataTexture;
  /** Linear, single channel packed into RGB. three reads roughness from .g. */
  roughnessMap?: THREE.DataTexture;
  /** Linear AO, channel 0 ⇒ the primary uv. three reads occlusion from .r. */
  aoMap?: THREE.DataTexture;
  /** Kept so callers can drive parallax or debug the bake. */
  height?: Float32Array;
}

/**
 * Ground additionally ships the macro distribution the terrain vertex colours
 * read. It is the *same* field the albedo's large-scale patches come from, so
 * the vertex tint and the texture agree instead of stacking two unrelated
 * patterns.
 */
export interface GroundMatSet extends MatSet {
  /** R = distribution, G = moisture, B = scatter density. Linear. */
  macroMap: THREE.DataTexture;
  /** R channel of the above, for CPU vertex colours. */
  macro: Float32Array;
  macroSize: number;
  /** How many times the macro map spans the intended surface (2 = 2x2). */
  macroRepeat: number;
}

export interface TexOptions {
  /** Square resolution. 256/512/1024. Default 512. */
  size?: number;
  seed?: number | string;
  /** Base colour, as hex. Defaults come from the token palette. */
  base?: string;
  /** Secondary colour mixed in by the low-frequency structure. */
  alt?: string;
  /** Tile repeats baked into UVs are the caller's job; this is the bake scale. */
  contrast?: number;
}

export interface GroundOptions extends TexOptions {
  /** Macro map resolution. Default 256. */
  macroSize?: number;
  /**
   * Packed-earth floor options.
   *
   * The act floor, as opposed to the lawn `groundMatSet` still exports for the
   * map/overworld. Four stops, all from FIELD:
   * `lo` (hollows, the darkest earth), `moss` (the cool green in the low
   * patches), `stone` (the embedded paving stones) and `warm` (the trodden
   * highs). All four default to tokens so nothing here invents a colour.
   */
  lo?: string;
  moss?: string;
  stone?: string;
  warm?: string;
}

export interface RoadOptions extends TexOptions {
  /** `shoulder` is the strip where grass meets the road: same cobble read,
      its own (darker, unworn) tier so the four tiers stay separable. */
  variant?: 'road' | 'shoulder';
  /** How much of the centre band is worn brighter, 0..1. */
  wear?: number;
}

const DEFAULT_SIZE = 512;
const DEFAULT_MACRO_SIZE = MATERIAL.macroSize;

/* ------------------------------------------------------------------ *
 * Low-level helpers
 * ------------------------------------------------------------------ */

const hexToRgb01 = (hex: string): [number, number, number] => {
  const h = hex.replace('#', '');
  return [
    parseInt(h.slice(0, 2), 16) / 255,
    parseInt(h.slice(2, 4), 16) / 255,
    parseInt(h.slice(4, 6), 16) / 255,
  ];
};

/** sRGB-encoded luma with the same weights tools/meter.mjs uses, so a number
    printed here and a number printed by the meter mean the same thing. */
export const lumaOfHex = (hex: string): number => {
  const [r, g, b] = hexToRgb01(hex);
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};

const mod = (n: number, m: number): number => ((n % m) + m) % m;

const seedOf = (seed: number | string | undefined, fallback: number): number =>
  typeof seed === 'string' ? Rng.hash(seed) : (seed ?? fallback);

/** Deterministic 2D integer hash. Math.random() is banned: the screenshot
    harness needs a bake to be byte-identical across runs. */
const hash2i = (x: number, y: number): number => {
  let h = Math.imul(x | 0, 0x27d4eb2d) ^ Math.imul(y | 0, 0x165667b1);
  h = Math.imul(h ^ (h >>> 15), 0x2545f491);
  return ((h ^ (h >>> 13)) >>> 0) / 4294967296;
};

/* ------------------------------------------------------------------ *
 * Tileable fields
 * ------------------------------------------------------------------ */

/**
 * Perlin fBm with the noise instance hoisted out of the sample loop.
 *
 * noise.ts's `fbm2D` builds a `PerlinNoise2D` inside its own body — once per
 * texel, per octave, per bake. Filling that permutation table dominates
 * everything else: measured, one 512x512 ground bake spent 9.6s in table
 * construction alone, and the app could not present its first frame for 19s.
 * This is the same class, the same fade, the same octave stacking; only the
 * lifetime changed. (The general fix belongs in noise.ts — hoist the
 * construction out of `fbm2D`/`makeFbm2D` — which is why it is listed as a
 * suggested change instead of being patched in place.)
 */
function perlinFbm(opts: {
  seed?: number | string;
  period?: Period;
  octaves?: number;
  gain?: number;
  lacunarity?: number;
  ridge?: boolean;
}): (x: number, y: number) => number {
  const octaves = Math.max(1, Math.min(12, Math.round(opts.octaves ?? 4)));
  const gain = opts.gain ?? 0.5;
  const lac = Math.max(1, opts.lacunarity ?? 2);
  const ridge = opts.ridge ?? false;
  const noise = new PerlinNoise2D({ seed: opts.seed, period: opts.period });
  return (x, y) => {
    let freq = 1, amp = 1, sum = 0, total = 0;
    for (let i = 0; i < octaves; i++) {
      const n = noise.sample(x * freq, y * freq);
      // noise.ts's `ridgeTerm`: 1-|n|, squared. The squaring is what sharpens
      // the crest lines into ridges.
      if (ridge) { const r = 1 - Math.abs(n); sum += amp * r * r; }
      else sum += amp * n;
      total += amp;
      amp *= gain;
      freq *= lac;
    }
    return total > 0 ? sum / total : 0;
  };
}

export interface Field {
  data: Float32Array;
  /** Measured mean. Every tonal ramp in a recipe is centred on this. */
  mean: number;
}

/**
 * Tileable scalar field, normalised to [0,1], with the domain warp applied.
 *
 * The local equivalent of noise.ts's `fbmField`, with one structural change:
 * `DomainWarp2D.sample()` wraps two `makeFbm2D` closures, and `makeFbm2D`
 * rebuilds its Perlin table per call, so warping per texel costs three table
 * constructions per pixel. Here the warp is two low-frequency fields sampled
 * through the same bilinear path as everything else — the technique is
 * identical (displace the sample coordinates by a lower-frequency copy of the
 * noise), the cost is not.
 *
 * `frequency` and `frequencyY` are the base lattice cells across the tile and
 * double as the period, which is what makes the result tile exactly on both
 * axes even when the lattice is stretched.
 */
function tileField(size: number, o: {
  seed?: number | string;
  octaves?: number;
  frequency?: number;
  frequencyY?: number;
  ridge?: boolean;
  warp?: boolean;
  warpAmount?: number;
}): Field {
  const fx = Math.max(1, Math.round(o.frequency ?? 4));
  const fy = Math.max(1, Math.round(o.frequencyY ?? fx));
  const period: Period = [fx, fy];
  const detail = perlinFbm({ seed: o.seed, period, octaves: o.octaves ?? 4, ridge: o.ridge });
  const useWarp = o.warp ?? true;
  const amount = o.warpAmount ?? 0.5;
  const s = seedOf(o.seed, 0);
  const warpX = useWarp ? perlinFbm({ seed: s + 991, period, octaves: 2 }) : null;
  const warpY = useWarp ? perlinFbm({ seed: s + 997, period, octaves: 2 }) : null;

  const data = new Float32Array(size * size);
  let min = Infinity, max = -Infinity, sum = 0;
  for (let y = 0; y < size; y++) {
    const v = (y + 0.5) / size;
    for (let x = 0; x < size; x++) {
      const u = (x + 0.5) / size;
      let nx = u * fx;
      let ny = v * fy;
      if (warpX && warpY) {
        nx += amount * warpX(nx, ny);
        ny += amount * warpY(nx + 5.2, ny + 1.3);
      }
      const val = detail(nx, ny);
      data[y * size + x] = val;
      sum += val;
      if (val < min) min = val;
      if (val > max) max = val;
    }
  }
  const range = max - min;
  if (range > 1e-9) {
    for (let i = 0; i < data.length; i++) data[i] = (data[i]! - min) / range;
    sum = 0;
    for (let i = 0; i < data.length; i++) sum += data[i]!;
  }
  return { data, mean: sum / data.length };
}

/** Bilinear sample of a wrapping scalar field, in normalized [0,1) tile space. */
function sampleFieldBilinear(field: Float32Array, size: number, u: number, v: number): number {
  const fx = u * size - 0.5;
  const fy = v * size - 0.5;
  const x0 = Math.floor(fx), y0 = Math.floor(fy);
  const tx = fx - x0, ty = fy - y0;
  const xa = mod(x0, size), xb = mod(x0 + 1, size);
  const ya = mod(y0, size), yb = mod(y0 + 1, size);
  const h00 = field[ya * size + xa]!, h10 = field[ya * size + xb]!;
  const h01 = field[yb * size + xa]!, h11 = field[yb * size + xb]!;
  return lerp(lerp(h00, h10, tx), lerp(h01, h11, tx), ty);
}

/** Wrapping separable box blur, prefix-sum form: cost is independent of
    radius, which is what makes the 27-texel AO scale affordable. */
function boxBlurWrap(src: Float32Array, size: number, radius: number): Float32Array {
  const r = Math.max(1, Math.round(radius));
  const inv = 1 / (2 * r + 1);
  const tmp = new Float32Array(size * size);
  const out = new Float32Array(size * size);

  for (let y = 0; y < size; y++) {
    const row = y * size;
    let sum = 0;
    for (let k = -r; k <= r; k++) sum += src[row + mod(k, size)]!;
    for (let x = 0; x < size; x++) {
      tmp[row + x] = sum * inv;
      sum += src[row + mod(x + r + 1, size)]! - src[row + mod(x - r, size)]!;
    }
  }
  for (let x = 0; x < size; x++) {
    let sum = 0;
    for (let k = -r; k <= r; k++) sum += tmp[mod(k, size) * size + x]!;
    for (let y = 0; y < size; y++) {
      out[y * size + x] = sum * inv;
      sum += tmp[mod(y + r + 1, size) * size + x]! - tmp[mod(y - r, size) * size + x]!;
    }
  }
  return out;
}

/* ------------------------------------------------------------------ *
 * The bake
 * ------------------------------------------------------------------ */

type ColorFn = (u: number, v: number, h: number, out: number[]) => void;

/** Albedo bytes for a height field + colour function. Shared by the texture
    bake and by `terrainValueLadder`, so the ladder cannot drift from the
    texture it claims to describe. */
function bakeAlbedoBytes(size: number, height: Float32Array, colorFn: ColorFn): Uint8Array {
  const data = new Uint8Array(size * size * 4);
  const out: number[] = [0, 0, 0];
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const u = (x + 0.5) / size;
      const v = (y + 0.5) / size;
      const h = height[y * size + x]!;
      colorFn(u, v, h, out);
      const i = (y * size + x) * 4;
      data[i] = Math.round(clamp01(out[0]!) * 255);
      data[i + 1] = Math.round(clamp01(out[1]!) * 255);
      data[i + 2] = Math.round(clamp01(out[2]!) * 255);
      data[i + 3] = 255;
    }
  }
  return data;
}

/**
 * roughnessMap from the height gradient.
 * three reads roughness from .g (`roughnessmap_fragment`), so the single
 * channel is written into R, G and B alike: the map also reads as an ordinary
 * grey image and no consumer has to know which channel three picked.
 */
function bakeRoughnessMap(size: number, height: Float32Array): THREE.DataTexture {
  const data = new Uint8Array(size * size * 4);
  // Gradient is per texel; rescale to the reference bake so the constant keeps
  // its meaning at 256/512/1024 instead of silently flattening with size.
  const res = MATERIAL.refSize / size;

  for (let y = 0; y < size; y++) {
    const yp = mod(y - 1, size) * size, yn = mod(y + 1, size) * size, row = y * size;
    for (let x = 0; x < size; x++) {
      const xp = mod(x - 1, size), xn = mod(x + 1, size);
      const dhdx = (height[row + xn]! - height[row + xp]!) * 0.5 * res;
      const dhdy = (height[yn + x]! - height[yp + x]!) * 0.5 * res;
      const r = Math.min(
        MATERIAL.roughMax,
        Math.max(MATERIAL.roughMin, MATERIAL.roughBase + Math.hypot(dhdx, dhdy) * MATERIAL.roughGain),
      );
      const b = Math.round(r * 255);
      const i = (row + x) * 4;
      data[i] = b; data[i + 1] = b; data[i + 2] = b; data[i + 3] = 255;
    }
  }

  const tex = new THREE.DataTexture(data, size, size, THREE.RGBAFormat);
  tex.colorSpace = THREE.NoColorSpace;
  applyWrap(tex);
  return tex;
}

/**
 * aoMap from multi-scale occlusion: how far this texel sits below its own
 * neighbourhood, at blade / clump / patch scale. three reads occlusion from
 * .r (`aomap_fragment`), hence the value in R.
 */
function bakeAoMap(size: number, height: Float32Array): THREE.DataTexture {
  const data = new Uint8Array(size * size * 4);
  const scale = size / MATERIAL.refSize;
  const [w0, w1, w2] = MATERIAL.aoWeights;
  const b0 = boxBlurWrap(height, size, MATERIAL.aoRadii[0] * scale);
  const b1 = boxBlurWrap(height, size, MATERIAL.aoRadii[1] * scale);
  const b2 = boxBlurWrap(height, size, MATERIAL.aoRadii[2] * scale);

  for (let i = 0, p = 0; p < size * size; i += 4, p++) {
    const h = height[p]!;
    const hmean = w0 * b0[p]! + w1 * b1[p]! + w2 * b2[p]!;
    const ao = Math.min(
      MATERIAL.aoMax,
      Math.max(MATERIAL.aoMin, 1 - Math.max(0, hmean - h) * MATERIAL.aoGain),
    );
    const b = Math.round(ao * 255);
    data[i] = b; data[i + 1] = b; data[i + 2] = b; data[i + 3] = 255;
  }

  const tex = new THREE.DataTexture(data, size, size, THREE.RGBAFormat);
  tex.colorSpace = THREE.NoColorSpace;
  applyWrap(tex);
  return tex;
}

/** Mean magnitude of the height field's per-texel central difference. Used to
    derive the normal strength, so the relief is a measured property of the
    field rather than a number someone tuned once at 512. */
function meanAbsGradient(height: Float32Array, size: number): number {
  let sum = 0;
  for (let y = 0; y < size; y++) {
    const yp = mod(y - 1, size) * size, yn = mod(y + 1, size) * size, row = y * size;
    for (let x = 0; x < size; x++) {
      const dx = (height[row + mod(x + 1, size)]! - height[row + mod(x - 1, size)]!) * 0.5;
      const dy = (height[yn + x]! - height[yp + x]!) * 0.5;
      sum += Math.hypot(dx, dy);
    }
  }
  return sum / (size * size);
}

/** Build albedo + normal + roughness + AO from one height field. */
function bakeMaterial(
  size: number,
  height: Float32Array,
  colorFn: ColorFn,
  targetSlope: number,
): MatSet {
  const map = new THREE.DataTexture(
    bakeAlbedoBytes(size, height, colorFn), size, size, THREE.RGBAFormat,
  );
  map.colorSpace = THREE.SRGBColorSpace;

  // See MATERIAL.slopeGrass: strength is back-solved from the field's own
  // gradient so `targetSlope` means what it says in tangent space.
  const grad = meanAbsGradient(height, size);
  const strength = grad > 1e-6
    ? Math.min(MATERIAL.slopeMaxStrength, (targetSlope * size) / (4 * grad))
    : 0;
  const normalMap = heightToNormalTexture(height, size, size, strength);
  normalMap.colorSpace = THREE.NoColorSpace;

  applyWrap(map);
  applyWrap(normalMap);

  return {
    map,
    normalMap,
    roughnessMap: bakeRoughnessMap(size, height),
    aoMap: bakeAoMap(size, height),
    height,
  };
}

function applyWrap(tex: THREE.DataTexture): void {
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.generateMipmaps = true;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.anisotropy = 8;
  tex.needsUpdate = true;
}

/**
 * Copy the geometry's primary UVs into `uv1` at a different density.
 *
 * Only needed when a caller points a texture at channel 1: three resolves
 * `channel === 1` to the `uv1` attribute and a missing attribute samples as 0,
 * which is the silent-AO failure described at the top of this file. The bakes
 * ship with channel 0, so this is for callers who deliberately want AO at the
 * ground texture's own 9x7 tiling rather than at the material's scale.
 */
export function ensureAoUv1(
  geo: { getAttribute(n: string): { count: number; getX(i: number): number; getY(i: number): number } | undefined; setAttribute(n: string, a: THREE.BufferAttribute): unknown },
  repeatX: number,
  repeatY: number,
): void {
  const uv = geo.getAttribute('uv');
  if (!uv) return;
  const arr = new Float32Array(uv.count * 2);
  for (let i = 0; i < uv.count; i++) {
    arr[i * 2] = uv.getX(i) * repeatX;
    arr[i * 2 + 1] = uv.getY(i) * repeatY;
  }
  geo.setAttribute('uv1', new THREE.BufferAttribute(arr, 2));
}

/* ------------------------------------------------------------------ *
 * Caching — baking 512x512 noise is not cheap and every generator here is
 * called more than once (ground, path, preview, and again per material).
 * ------------------------------------------------------------------ */

const cache = new Map<string, MatSet>();

function cached<T extends MatSet>(key: string, build: () => T): T {
  const hit = cache.get(key);
  if (hit) return hit as T;
  const built = build();
  cache.set(key, built);
  return built;
}

/** Any change to FIELD must invalidate both kinds of cache below. */
const FIELD_SIG = [
  FIELD.grass, FIELD.grassHi, FIELD.grassLo, FIELD.shoulder,
  FIELD.road, FIELD.roadWorn, FIELD.roadEdge,
  FIELD.pad, FIELD.padHi, FIELD.padLo,
].join('|');

export function disposeTextureCache(): void {
  for (const set of cache.values()) {
    set.map.dispose();
    set.normalMap.dispose();
    set.roughnessMap?.dispose();
    set.aoMap?.dispose();
    (set as { macroMap?: THREE.DataTexture }).macroMap?.dispose();
  }
  cache.clear();
  ladderCache = null;
}

/* ------------------------------------------------------------------ *
 * Recipes — height field + colour function, shared by the bakers and by the
 * value ladder so the two can never disagree.
 * ------------------------------------------------------------------ */

interface Recipe {
  height: Float32Array;
  colorFn: ColorFn;
  /** Target mean tangent-space tilt for the normal map. See MATERIAL.slope*. */
  targetSlope: number;
}

/**
 * Ground: grass / grassHi / grassLo in three noise scales plus a stretched
 * blade lattice. The macro field feeding the albedo's patches is the same one
 * that is exported as the macro map, so the vertex tint cannot disagree with
 * the texture under it.
 */
function groundRecipe(
  size: number, seed: number, loHex: string, midHex: string, hiHex: string,
): Recipe {
  const lo = hexToRgb01(loHex);
  const mid = hexToRgb01(midHex);
  const hi = hexToRgb01(hiHex);

  const macro = tileField(size, {
    seed, octaves: 4, frequency: MATERIAL.macroFreq, warpAmount: 0.9,
  });
  const meso = tileField(size, {
    seed: seed + 91, octaves: 4, frequency: MATERIAL.mesoFreq, warpAmount: 0.55,
  });
  const micro = tileField(size, {
    seed: seed + 17, octaves: 5, frequency: MATERIAL.microFreq, ridge: true, warp: false,
  });
  const blade = tileField(size, {
    seed: seed + 53, octaves: 4, frequency: MATERIAL.bladeX, frequencyY: MATERIAL.bladeY,
    ridge: true, warp: false,
  });

  const height = new Float32Array(size * size);
  const hMean =
    macro.mean * MATERIAL.wMacro + meso.mean * MATERIAL.wMeso +
    micro.mean * MATERIAL.wMicro + blade.mean * MATERIAL.wBlade;
  for (let i = 0; i < height.length; i++) {
    height[i] = clamp01(
      macro.data[i]! * MATERIAL.wMacro +
      meso.data[i]! * MATERIAL.wMeso +
      micro.data[i]! * MATERIAL.wMicro +
      blade.data[i]! * MATERIAL.wBlade,
    );
  }

  const bladeHiAt = blade.mean + MATERIAL.bladeHi;
  const colorFn: ColorFn = (u, v, h, out) => {
    // Bilinear, not nearest: the macro field is a low-frequency shape and
    // nearest sampling would print its 256-texel grid onto the grass.
    const vm = sampleFieldBilinear(macro.data, size, u, v) - macro.mean;
    const ve = sampleFieldBilinear(meso.data, size, u, v) - meso.mean;
    const i = mod(Math.floor(v * size), size) * size + mod(Math.floor(u * size), size);
    const vmi = micro.data[i]! - micro.mean;
    const bl = blade.data[i]!;

    // Three-stop ramp, centred on the fields' own means: the macro field is
    // the authority on which third of the tile is scalded, normal or lush, and
    // because every term is centred the split is even regardless of how the
    // noise histogram happens to fall. The weights are ordered the way the eye
    // reads a ground: shape, then clumps, then grain.
    const t = clamp01(0.5 + vm * 1.0 + ve * 0.65 + vmi * 0.45);
    const a = clamp01(t * 2);
    const b = clamp01(t * 2 - 1);

    for (let ch = 0; ch < 3; ch++) {
      let c = lerp(lo[ch]!, mid[ch]!, a);
      c = lerp(c, hi[ch]!, b);
      // Blade tips catch the light — the one specular a flat-lit ground gets.
      c = lerp(c, Math.min(1, c * 1.25), smoothstep((bl - bladeHiAt) * 3.2) * 0.6);
      // Fine grain, zero-mean, so the albedo carries visible structure without
      // moving the tier's average luminance off FIELD.grass.
      c *= 1 + vmi * MATERIAL.microGrain;
      c *= 1 + (h - hMean) * MATERIAL.vmod;
      out[ch] = c;
    }
  };

  return { height, colorFn, targetSlope: MATERIAL.slopeGrass };
}

/* ------------------------------------------------------------------ *
 * Packed earth — the act floor
 *
 * StS combat floors are not lawn. Measured off sts2-1 (port) and sts2-3
 * (tent): the floor is packed earth, stone or planking, and the thing that
 * makes it read is not colour — it is that the DARK joints between embedded
 * stones sit in a floor whose own value is low. Our first pass used
 * `groundRecipe`, i.e. a blade lattice, over FIELD.grass: a saturated
 * high-frequency green field with no structure at board scale, which measured
 * meanL 73.8, tier.mid 68.6%, topHueShare 33.6%.
 *
 * So this recipe drops the blade lattice entirely and builds the read the
 * references actually have:
 *
 *   1. a low-frequency PATCH field deciding bare earth vs mossed earth,
 *   2. clods at the scale of a boot print,
 *   3. Worley stones EMBEDDED in the earth, their f2-f1 seam as a dark line,
 *   4. ridge grain on top.
 *
 * The stones are what do the work: they give the floor a readable object size
 * at board scale, they break the hue (warm stone vs cool moss) which is what
 * takes topHueShare down, and their joints are the "strong value range" this
 * file's own header asks for.
 * ------------------------------------------------------------------ */

/**
 * Bake constants for the packed-earth floor. Not colours, so not tokens.
 *
 * These were halved, then halved again, after the first bake.
 *
 * The failure they are tuned against is specific: this texture covers the
 * ENTIRE frame, seen from 50 degrees at about 79 px per world unit, and at
 * that scale any cellular pattern with dark joints becomes "crazy paving" —
 * the first version measured a topHueShare of 0.53 and a picture that read as
 * a cracked mosaic laid over a game board, not as ground.
 *
 * So the Worley stones are down to a whisper (presence 0.14, joints 0.22 of the
 * way to the dark stop), the earth's own patch field carries the structure, and
 * the whole recipe is held inside a +/-18% value band. Ground at this scale
 * wants to be a dark mottled surface, not an interesting one.
 */
const EARTH = {
  /** Where bare earth gives way to mossed earth. Deliberately LOW frequency:
      two or three patches across the whole board, because at 79 px/unit a
      higher-frequency field prints its own lattice. */
  patchFreq: 2.5,
  /** Clods — the scale of a boot print. */
  clodFreq: 13,
  /** Ridge grain, the finest structure the eye resolves at this camera. */
  grainFreq: 30,
  /** Embedded stones per tile. Small and sparse on purpose. */
  stoneCells: 9,
  /** Lattice displacement so the Worley grid never shows. */
  stoneWarp: 0.19,
  /** Width of the f2-f1 seam. */
  stoneMortarSharp: 7.0,
  /** Partial joint darkening — the rest of the depth comes from aoMap. */
  stoneMortarDark: 0.22,
  /** Per-stone value spread. */
  stoneSpread: 0.2,
  /** How much of the Worley lattice wins against the earth ramp. At 0.45 the
      floor was a cobbled street; the references show ground with the odd
      stone in it, which is 0.14. */
  stonePresence: 0.07,
  /** Height weights. Sum to 1 so the field stays in [0,1]. */
  wPatch: 0.42, wClod: 0.34, wGrain: 0.14, wStone: 0.1,
  /** Zero-mean grain amplitude in the albedo. */
  grainAmt: 0.22,
  /**
   * How much of the field's own contrast survives the bake.
   *
   * This is the second-most load-bearing number in the file. The renderer
   * multiplies the map by `k / albedoMean(set)`, so every texel's RATIO TO THE
   * MEAN is handed straight to the frame. The four colour stops here are 3.7x
   * apart in linear reflectance — FIELD.roadEdge at linear 0.027 against
   * FIELD.shoulder at 0.102 — so at spread 1.0 the moss patches measured V45
   * against an aim of V23, the floor read as a lawn, and meanL sat at 72
   * against a ceiling of 52.
   *
   * A distant ground plane at this exposure wants to be nearly uniform. The
   * STRUCTURE survives compression; only the range goes.
   */
  spread: 0.22,
  /** Chroma expansion for the act floor, applied after the value compression.
   *
   * 1.0 is the identity. The floor averages four token families and the
   * averaging cancels chroma: measured meanSat 0.33 against a 0.40 floor in
   * the law. 1.7 is the value that carries the act's green-teal out of a dark
   * frame without touching its value. */
  chroma: 2.9,
  /** Moss coverage. The references are mostly bare earth; the greens are an
      accent that lives in the hollows, never a lawn. */
  mossT: 0.5,
  /** Moss strength. 0.6 made the patch field print leaf-shaped blobs at this
      scale: the transition was narrow enough to have an edge, and an edge at
      79 px/unit is a leaf. */
  mossAmt: 0.34,
  /** Width of the moss transition. Wide, so it is a stain and not a shape. */
  mossSoft: 0.62,
  /** Target mean tangent-space tilt. */
  slope: 0.3,
} as const;

function packedEarthRecipe(
  size: number, seed: number,
  loHex: string, mossHex: string, stoneHex: string, warmHex: string,
): Recipe {
  const lo = hexToRgb01(loHex);
  const moss = hexToRgb01(mossHex);
  const stone = hexToRgb01(stoneHex);
  const warm = hexToRgb01(warmHex);

  const patch = tileField(size, { seed, octaves: 4, frequency: EARTH.patchFreq, warpAmount: 1.1 });
  const clod = tileField(size, { seed: seed + 91, octaves: 4, frequency: EARTH.clodFreq, warpAmount: 0.7 });
  const grain = tileField(size, { seed: seed + 17, octaves: 5, frequency: EARTH.grainFreq, ridge: true, warp: false });
  const offX = tileField(size, { seed: seed + 41, octaves: 2, frequency: 2, warp: false });
  const offY = tileField(size, { seed: seed + 43, octaves: 2, frequency: 2, warp: false });
  const stones = new Worley2D({ seed: seed + 17, frequency: EARTH.stoneCells });

  const height = new Float32Array(size * size);
  const joint = new Float32Array(size * size);
  const stoneMask = new Float32Array(size * size);
  const stoneValue = new Float32Array(size * size);
  let hSum = 0;

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const i = y * size + x;
      const u = (x + 0.5) / size;
      const v = (y + 0.5) / size;
      const cell = stones.sample(
        u + (offX.data[i]! - 0.5) * EARTH.stoneWarp,
        v + (offY.data[i]! - 0.5) * EARTH.stoneWarp,
      );
      // f2 - f1 is the seam between stones; used as a DARK line, never a lit
      // bevel. A lit bevel on every joint is what makes procedural cobble look
      // printed.
      joint[i] = clamp01(1 - (cell.f2 - cell.f1) * EARTH.stoneMortarSharp);
      // A stable per-stone id: identical for every texel of one stone, and it
      // wraps with the lattice, so a stone keeps its lightness across the seam.
      const px = u * EARTH.stoneCells + cell.offsetX * EARTH.stoneCells;
      const py = v * EARTH.stoneCells + cell.offsetY * EARTH.stoneCells;
      const sid = hash2i(Math.round(px), Math.round(py));
      stoneMask[i] = sid < EARTH.stonePresence ? 1 : 0;
      stoneValue[i] = 1 + (sid - 0.5) * EARTH.stoneSpread;

      const dome = 0.5 + cell.offsetX * 0.3 - cell.offsetY * 0.22;
      const h = clamp01(
        patch.data[i]! * EARTH.wPatch +
        clod.data[i]! * EARTH.wClod +
        grain.data[i]! * EARTH.wGrain +
        dome * stoneMask[i]! * EARTH.wStone -
        joint[i]! * 0.18,
      );
      height[i] = h;
      hSum += h;
    }
  }
  /* ---------------------------------------------------------------- *
   * TWO PASSES, and the second one is the important one.
   *
   * The renderer reaches this texture through `gain = k / albedoMean(set)`, so
   * a texel sitting at 3x the map's mean lands at 3x the aim point: the map's
   * INTERNAL contrast is, quite literally, the frame's contrast, in linear
   * light, where 3x is a long way.
   *
   * That is why the first packed-earth floor rendered as pale leaf-shaped
   * blobs on camouflage at V70: the colour stops (FIELD.roadEdge at V18,
   * FIELD.pad at V42) are three times apart in linear reflectance, and every
   * stone texel inherited the top of that range. Nothing downstream can pull
   * that back without also pulling down the mean.
   *
   * So the recipe builds its albedo, MEASURES it, and then compresses the
   * whole field toward its own mean by EARTH.spread. A procedural material's
   * job at this scale is structure, not range — the range is the value
   * ladder's job, and the ladder is expressed in target V per SURFACE, not
   * per texel. The same treatment is applied to the road below.
   * ---------------------------------------------------------------- */
  const rgb = new Float32Array(size * size * 3);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const i = y * size + x;
      const u = (x + 0.5) / size;
      const v = (y + 0.5) / size;
      // Bilinear for the low-frequency terms: a 256-texel nearest lookup
      // prints its own grid onto the floor.
      const vp = sampleFieldBilinear(patch.data, size, u, v) - patch.mean;
      const vc = sampleFieldBilinear(clod.data, size, u, v) - clod.mean;
      const vg = grain.data[i]! - grain.mean;
      const j = joint[i]!;
      const sm = stoneMask[i]!;
      const sv = stoneValue[i]!;

      /* Two centred ramps, so the split is even regardless of how the noise
         histogram happens to fall. `earthT` is the whole picture: a
         low-frequency drift between the packed dark and the trodden light,
         which is the only structure this surface is allowed to have at this
         scale. */
      const earthT = clamp01(0.5 + vp * 1.15 + vc * 0.42);
      const mossT = clamp01(0.5 + vp * 1.3 + vc * 0.55);

      for (let ch = 0; ch < 3; ch++) {
        let c = lerp(lo[ch]!, warm[ch]!, earthT);
        // Moss sits in the hollows only — moss grows where water sits, and the
        // patch field is low-frequency enough to read as ground cover.
        c = lerp(c, moss[ch]!, smoothstep((mossT - EARTH.mossT) / EARTH.mossSoft) * EARTH.mossAmt);
        // Embedded stone replaces, it does not tint: a translucent stone reads
        // as a stain. At 14% coverage this is an accent, not a pavement.
        c = lerp(c, stone[ch]! * sv, sm * 0.5);
        // Joint: a darker version of the stone's own hue, not black.
        c = lerp(c, stone[ch]! * 0.42, j * EARTH.stoneMortarDark);
        c *= 1 + vg * EARTH.grainAmt;
        rgb[i * 3 + ch] = c;
      }
    }
  }
  compressTowardMean(rgb, size, EARTH.spread);
  expandChroma(rgb, size, EARTH.chroma);

  const colorFn: ColorFn = (u, v, _h, out) => {
    const i = mod(Math.floor(v * size), size) * size + mod(Math.floor(u * size), size);
    for (let ch = 0; ch < 3; ch++) out[ch] = rgb[i * 3 + ch]!;
  };

  return { height, colorFn, targetSlope: EARTH.slope };
}

/**
 * Pull a baked albedo toward its own mean by `spread`.
 *
 * `spread` 1.0 is the identity. Below 1.0 the field's contrast about its mean
 * is reduced; the mean itself is untouched, so `albedoMean()` still reports
 * what the caller asked for and only the peak-to-trough range changes.
 *
 * Per channel independently, and the hue at the mean is preserved, so this
 * compresses VALUE without greying the material.
 */
function compressTowardMean(rgb: Float32Array, size: number, spread: number): void {
  const n = size * size;
  const mean = [0, 0, 0];
  for (let i = 0; i < n; i++) {
    mean[0]! += rgb[i * 3]!; mean[1]! += rgb[i * 3 + 1]!; mean[2]! += rgb[i * 3 + 2]!;
  }
  mean[0]! /= n; mean[1]! /= n; mean[2]! /= n;
  if (Math.abs(spread - 1) < 1e-3) return;
  for (let i = 0; i < n; i++) {
    for (let ch = 0; ch < 3; ch++) {
      rgb[i * 3 + ch] = mean[ch]! + (rgb[i * 3 + ch]! - mean[ch]!) * spread;
    }
  }
}

/**
 * Push each texel's chroma away from its own luma.
 *
 * The packed-earth albedo averages four token families — roadEdge, grassLo,
 * pad, shoulder — and averaging hues that sit at different angles on the wheel
 * cancels chroma. The result measured meanSat 0.33 against the 0.40 floor in
 * the law: a dark frame that is also a grey one, which is the fastest way to
 * look like an engine test.
 *
 * `amount` 1.0 is the identity. This is applied to ALBEDO, before the bake,
 * and the bake divides the map's own mean back out, so it changes chroma
 * without moving the surface's value — which is the whole point: saturation is
 * a hue decision and value is the ladder's decision, and they should not be
 * the same knob.
 */
function expandChroma(rgb: Float32Array, size: number, amount: number): void {
  if (Math.abs(amount - 1) < 1e-3) return;
  const n = size * size;
  for (let i = 0; i < n; i++) {
    const r = rgb[i * 3]!, g = rgb[i * 3 + 1]!, b = rgb[i * 3 + 2]!;
    const luma = 0.2126 * r + 0.7152 * g + 0.0722 * b;
    for (let ch = 0; ch < 3; ch++) {
      const c = rgb[i * 3 + ch]!;
      rgb[i * 3 + ch] = Math.max(0, luma + (c - luma) * amount);
    }
  }
}

interface RoadPalette {
  base: string;
  worn: string;
  edge: string;
}

/** Road / shoulder: cobbles whose joints are DARK lines, per-stone lightness,
    and a worn band down the centre where the feet actually fall. */
function roadRecipe(size: number, seed: number, pal: RoadPalette, wear: number): Recipe {
  const base = hexToRgb01(pal.base);
  const wornC = hexToRgb01(pal.worn);
  const edge = hexToRgb01(pal.edge);

  const cells = MATERIAL.roadCells;
  const stones = new Worley2D({ seed: seed + 17, frequency: cells });
  // Displacement of the cellular lattice. Two independent low-frequency
  // fields, i.e. the same domain warp as everywhere else in this file.
  const offX = tileField(size, { seed: seed + 41, octaves: 2, frequency: 2, warp: false });
  const offY = tileField(size, { seed: seed + 43, octaves: 2, frequency: 2, warp: false });
  const wander = tileField(size, { seed: seed + 29, octaves: 3, frequency: 5, warpAmount: 0.6 });
  const grain = tileField(size, {
    seed: seed + 5, octaves: 5, frequency: 30, ridge: true, warp: false,
  });

  const height = new Float32Array(size * size);
  const mortar = new Float32Array(size * size);
  const stoneValue = new Float32Array(size * size);
  const worn = new Float32Array(size * size);
  let hSum = 0;

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const i = y * size + x;
      const u = (x + 0.5) / size;
      const v = (y + 0.5) / size;
      const cell = stones.sample(
        u + (offX.data[i]! - 0.5) * MATERIAL.roadWarp,
        v + (offY.data[i]! - 0.5) * MATERIAL.roadWarp,
      );

      // f2-f1 is the seam between stones. It is used as a DARK line: a lit
      // bevel on every joint is what makes procedural cobble look printed.
      const m = clamp01(1 - (cell.f2 - cell.f1) * MATERIAL.roadMortarSharp);
      mortar[i] = m;

      // The nearest feature point's own cell, recovered from the sample, is a
      // stable stone id: the same integer for every texel of one stone, and it
      // wraps with the lattice so a stone keeps its lightness across the seam.
      const px = u * cells + cell.offsetX * cells;
      const py = v * cells + cell.offsetY * cells;
      stoneValue[i] = 1 + (hash2i(Math.round(px), Math.round(py)) - 0.5) * MATERIAL.roadStoneSpread;

      // Each stone domes slightly, off its own cell centre.
      const g = grain.data[i]!;
      const stoneH = 0.5 + cell.offsetX * 0.35 - cell.offsetY * 0.25;
      const h = clamp01(
        stoneH * 0.5 + wander.data[i]! * 0.2 + g * 0.3 - m * 0.55,
      );
      height[i] = h;
      hSum += h;

      // Wear runs down the middle of the ribbon's u range; the band's centre
      // is pushed by the wander field so both edges are irregular.
      const centre = Math.abs(u - 0.5) * 2 + (wander.data[i]! - 0.5) * MATERIAL.roadWearJitter;
      worn[i] = smoothstep((MATERIAL.roadWearHalf - centre) / MATERIAL.roadWearSoft) * wear;
    }
  }
  /* Same two-pass treatment as the packed earth, and for the same reason: the
     road's vertex colour divides the map's mean out, so a cobble at 2.5x the
     mean lands at 2.5x the road's aim point. The cobble recipe's stops
     (FIELD.roadEdge V18 against FIELD.roadWorn V77) are four times apart in
     linear reflectance, which is exactly enough to render the ribbon as a pale
     sock with black cracks in it. */
  const rgb = new Float32Array(size * size * 3);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const i = y * size + x;
      const m = mortar[i]!;
      const sv = stoneValue[i]!;
      const wr = worn[i]!;
      for (let ch = 0; ch < 3; ch++) {
        // Worn centre first: feet polish the stone before the joint darkens it.
        let c = lerp(base[ch]!, wornC[ch]!, wr * MATERIAL.roadWearAmount);
        c *= sv;
        // Joint: darker and in its own grime hue (FIELD.roadEdge), never
        // brighter. Partial by design — aoMap supplies the rest of the depth, so
        // the joint reads dark in the render without dragging the tier's own
        // average luminance off FIELD.road.
        c = lerp(c, edge[ch]!, m * MATERIAL.roadMortarDark);
        rgb[i * 3 + ch] = c;
      }
    }
  }
  compressTowardMean(rgb, size, MATERIAL.roadSpread);

  const colorFn: ColorFn = (u, v, _h, out) => {
    const i = mod(Math.floor(v * size), size) * size + mod(Math.floor(u * size), size);
    for (let ch = 0; ch < 3; ch++) out[ch] = rgb[i * 3 + ch]!;
  };

  return { height, colorFn, targetSlope: MATERIAL.slopeRoad };
}

/** Buildable pad: cut stone slabs, darker than the road so the road keeps
    reading as the route (FIELD.pad sits ~22 points below FIELD.road). */
function padRecipe(
  size: number, seed: number, baseHex: string, hiHex: string, loHex: string,
): Recipe {
  const base = hexToRgb01(baseHex);
  const hi = hexToRgb01(hiHex);
  const lo = hexToRgb01(loHex);

  const cells = MATERIAL.padCells;
  const slabs = new Worley2D({ seed: seed + 3, frequency: cells });
  const offX = tileField(size, { seed: seed + 61, octaves: 2, frequency: 2, warp: false });
  const offY = tileField(size, { seed: seed + 67, octaves: 2, frequency: 2, warp: false });
  const crack = tileField(size, {
    seed: seed + 7, octaves: 5, frequency: 14, ridge: true, warp: false,
  });
  const grain = tileField(size, {
    seed: seed + 19, octaves: 4, frequency: 46, ridge: true, warp: false,
  });

  const height = new Float32Array(size * size);
  const mortar = new Float32Array(size * size);
  let hSum = 0;

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const i = y * size + x;
      const u = (x + 0.5) / size;
      const v = (y + 0.5) / size;
      const cell = slabs.sample(
        u + (offX.data[i]! - 0.5) * MATERIAL.roadWarp,
        v + (offY.data[i]! - 0.5) * MATERIAL.roadWarp,
      );
      // A tighter joint than the road's: cut slabs are fitted, cobbles are not.
      const m = clamp01(1 - (cell.f2 - cell.f1) * MATERIAL.padMortarSharp);
      mortar[i] = m;
      const slabH = 0.5 + cell.offsetX * 0.25 - cell.offsetY * 0.2;
      const h = clamp01(slabH * 0.45 + crack.data[i]! * 0.3 + grain.data[i]! * 0.25 - m * 0.5);
      height[i] = h;
      hSum += h;
    }
  }
  const hMean = hSum / height.length;

  const colorFn: ColorFn = (u, v, h, out) => {
    const i = mod(Math.floor(v * size), size) * size + mod(Math.floor(u * size), size);
    const m = mortar[i]!;
    // Tone ramp centred on the field's mean, so the slab faces and the grooves
    // split the tier evenly instead of the ramp landing wherever the field's
    // histogram happens to be.
    const t = clamp01(0.5 + (h - hMean) * 1.6);
    const a = clamp01(t * 2);
    const b = clamp01(t * 2 - 1);
    for (let ch = 0; ch < 3; ch++) {
      let c = lerp(lo[ch]!, base[ch]!, a);
      c = lerp(c, hi[ch]!, b);
      c = lerp(c, lo[ch]!, m * MATERIAL.padMortarDark);
      c *= 1 + (h - hMean) * MATERIAL.vmod;
      out[ch] = c;
    }
  };

  return { height, colorFn, targetSlope: MATERIAL.slopePad };
}

/* ------------------------------------------------------------------ *
 * Battlefield bakers
 * ------------------------------------------------------------------ */

/**
 * Ground. Albedo, height, roughness and AO all come from the same height
 * field, so crevices are dark, rough and occluded together instead of being
 * three unrelated patterns fighting on one surface.
 */
export function groundMatSet(opts: GroundOptions = {}): GroundMatSet {
  const size = opts.size ?? DEFAULT_SIZE;
  const seed = seedOf(opts.seed, 11);
  const macroSize = opts.macroSize ?? DEFAULT_MACRO_SIZE;
  const loHex = opts.alt ?? FIELD.grassLo;
  const midHex = opts.base ?? FIELD.grass;
  const hiHex = FIELD.grassHi;

  return cached(`ground:${size}:${macroSize}:${seed}:${loHex}:${midHex}:${FIELD_SIG}`, () => {
    const recipe = groundRecipe(size, seed, loHex, midHex, hiHex);
    const set = bakeMaterial(
      size, recipe.height, recipe.colorFn, recipe.targetSlope,
    ) as GroundMatSet;

    // Macro distribution at 2x2 across the surface: the scale a player reads
    // as terrain rather than as texture.
    const macro = tileField(macroSize, {
      seed: seed + 301, octaves: 4, frequency: MATERIAL.macroMapFreq, warpAmount: 0.8,
    });
    const moist = tileField(macroSize, {
      seed: seed + 302, octaves: 3, frequency: MATERIAL.macroMoistFreq, warpAmount: 0.7,
    });
    const scatter = tileField(macroSize, {
      seed: seed + 303, octaves: 2, frequency: MATERIAL.macroScatterFreq, warp: false,
    });

    const macroData = new Uint8Array(macroSize * macroSize * 4);
    for (let i = 0, p = 0; p < macroSize * macroSize; i += 4, p++) {
      macroData[i] = Math.round(macro.data[p]! * 255);
      macroData[i + 1] = Math.round(moist.data[p]! * 255);
      macroData[i + 2] = Math.round(scatter.data[p]! * 255);
      macroData[i + 3] = 255;
    }
    const macroMap = new THREE.DataTexture(macroData, macroSize, macroSize, THREE.RGBAFormat);
    // Linear data, not a picture: it must not be sRGB-decoded before use as a
    // multiplier.
    macroMap.colorSpace = THREE.NoColorSpace;
    applyWrap(macroMap);

    set.macroMap = macroMap;
    set.macro = macro.data;
    set.macroSize = macroSize;
    set.macroRepeat = MATERIAL.macroRepeat;
    return set;
  });
}

/** Road / shoulder. See `roadRecipe` for what the joints and the worn band do. */
export function roadMatSet(opts: RoadOptions = {}): MatSet {
  const size = opts.size ?? DEFAULT_SIZE;
  const seed = seedOf(opts.seed, 5);
  const variant = opts.variant ?? 'road';
  const pal: RoadPalette = variant === 'shoulder'
    ? { base: FIELD.shoulder, worn: FIELD.shoulder, edge: FIELD.roadEdge }
    : { base: opts.base ?? FIELD.road, worn: opts.alt ?? FIELD.roadWorn, edge: FIELD.roadEdge };
  // A shoulder is nobody's walking surface: no wear band, or the tiers
  // collapse back into one another.
  const wear = opts.wear ?? (variant === 'shoulder' ? 0 : 1);

  return cached(
    `road:${size}:${seed}:${variant}:${pal.base}:${pal.worn}:${wear}:${FIELD_SIG}`,
    () => {
      const recipe = roadRecipe(size, seed, pal, wear);
      return bakeMaterial(size, recipe.height, recipe.colorFn, recipe.targetSlope);
    },
  );
}

/** Buildable pad. */
export function padMatSet(opts: TexOptions = {}): MatSet {
  const size = opts.size ?? DEFAULT_SIZE;
  const seed = seedOf(opts.seed, 23);
  const baseHex = opts.base ?? FIELD.pad;
  const hiHex = FIELD.padHi;
  const loHex = opts.alt ?? FIELD.padLo;
  return cached(`pad:${size}:${seed}:${baseHex}:${loHex}:${FIELD_SIG}`, () => {
    const recipe = padRecipe(size, seed, baseHex, hiHex, loHex);
    return bakeMaterial(size, recipe.height, recipe.colorFn, recipe.targetSlope);
  });
}

/** Back-compat alias: the old ground is the battlefield ground. */
export function groundTexture(opts: TexOptions = {}): MatSet {
  return groundMatSet(opts);
}

/** Back-compat alias: the old path is the road material. */
export function pathTexture(opts: TexOptions = {}): MatSet {
  return roadMatSet(opts);
}

/**
 * Packed-earth act floor. See `packedEarthRecipe` for what the four fields are
 * doing and why the blade lattice was dropped.
 *
 * The four colour stops default to FIELD values chosen for their hue FAMILY
 * rather than their exact value — the caller bakes the lighting into the
 * vertex colours, because the light rig belongs to the post track and the
 * terrain cannot change it.
 */
export function packedEarthMatSet(opts: GroundOptions = {}): GroundMatSet {
  const size = Math.max(
    MATERIAL.minDerivativeBakeSize,
    opts.size ?? DEFAULT_SIZE,
  );
  const seed = seedOf(opts.seed, 11);
  const macroSize = opts.macroSize ?? DEFAULT_MACRO_SIZE;
  /* The four stops, as packed earth rather than as lawn.
   *
   * `lo` is the hollows, `warm` the trodden highs, `stone` the paving set into
   * it, and `moss` the green that only grows where water sits. The hues come
   * from three different token families on purpose: a floor built from one
   * token is a floor that owns the frame, and topHueShare measures exactly
   * that at 0.53 the first time this ran. */
  const loHex = opts.lo ?? FIELD.roadEdge;
  const mossHex = opts.moss ?? FIELD.grassLo;
  const stoneHex = opts.stone ?? FIELD.pad;
  const warmHex = opts.warm ?? FIELD.shoulder;

  return cached(`earth:${size}:${macroSize}:${seed}:${loHex}:${mossHex}:${stoneHex}:${warmHex}:${FIELD_SIG}`, () => {
    const recipe = packedEarthRecipe(size, seed, loHex, mossHex, stoneHex, warmHex);
    const set = bakeMaterial(
      size, recipe.height, recipe.colorFn, recipe.targetSlope,
    ) as GroundMatSet;

    /* Same macro distribution as the lawn, so the terrain vertex colours can
       read one set of helpers for both floors. */
    const macro = tileField(macroSize, {
      seed: seed + 301, octaves: 4, frequency: MATERIAL.macroMapFreq, warpAmount: 0.8,
    });
    const moist = tileField(macroSize, {
      seed: seed + 302, octaves: 3, frequency: MATERIAL.macroMoistFreq, warpAmount: 0.7,
    });
    const scatter = tileField(macroSize, {
      seed: seed + 303, octaves: 2, frequency: MATERIAL.macroScatterFreq, warp: false,
    });

    const macroData = new Uint8Array(macroSize * macroSize * 4);
    for (let i = 0, p = 0; p < macroSize * macroSize; i += 4, p++) {
      macroData[i] = Math.round(macro.data[p]! * 255);
      macroData[i + 1] = Math.round(moist.data[p]! * 255);
      macroData[i + 2] = Math.round(scatter.data[p]! * 255);
      macroData[i + 3] = 255;
    }
    const macroMap = new THREE.DataTexture(macroData, macroSize, macroSize, THREE.RGBAFormat);
    macroMap.colorSpace = THREE.NoColorSpace;
    applyWrap(macroMap);

    set.macroMap = macroMap;
    set.macro = macro.data;
    set.macroSize = macroSize;
    set.macroRepeat = MATERIAL.macroRepeat;
    return set;
  });
}

/* ------------------------------------------------------------------ *
 * Macro distribution helpers — what the terrain vertex colours read
 * ------------------------------------------------------------------ */

/** R channel (distribution), bilinear, wrapping. 0 = scalded, 1 = lush. */
export function sampleMacro01(set: GroundMatSet, u: number, v: number): number {
  return sampleFieldBilinear(set.macro, set.macroSize, u, v);
}

/** R/G/B of the macro map: distribution, moisture, scatter density. */
export function sampleMacroRGB(
  set: GroundMatSet, u: number, v: number, out: [number, number, number],
): void {
  out[0] = sampleFieldBilinear(set.macro, set.macroSize, u, v);
  out[1] = sampleMacroChannel(set, 1, u, v);
  out[2] = sampleMacroChannel(set, 2, u, v);
}

/** Bilinear read of a non-R macro channel, straight from the packed texture. */
function sampleMacroChannel(
  set: GroundMatSet, channel: 1 | 2, u: number, v: number,
): number {
  const s = set.macroSize;
  const data = set.macroMap.image.data as Uint8Array;
  const fx = u * s - 0.5, fy = v * s - 0.5;
  const x0 = Math.floor(fx), y0 = Math.floor(fy);
  const tx = fx - x0, ty = fy - y0;
  const xa = mod(x0, s), xb = mod(x0 + 1, s);
  const ya = mod(y0, s), yb = mod(y0 + 1, s);
  const at = (x: number, y: number): number => data[(y * s + x) * 4 + channel]! / 255;
  return lerp(lerp(at(xa, ya), at(xb, ya), tx), lerp(at(xa, yb), at(xb, yb), tx), ty);
}

/**
 * Vertex-colour multiplier for the terrain, centred on WHITE.
 *
 * `u`,`v` are the coordinates the caller tiles the macro map with: one span of
 * `set.macroRepeat` across the board gives the 2x2 the audit specified. The
 * result modulates luminance only — multiplying the material colour as well
 * drives reflectance to ~0.07 and reads as black mud.
 */
export function macroVertexTint(set: GroundMatSet, u: number, v: number): number {
  return lerp(MATERIAL.vcLo, MATERIAL.vcHi, sampleMacro01(set, u, v));
}

/* ------------------------------------------------------------------ *
 * The value ladder, measured from the bakes
 * ------------------------------------------------------------------ */

export interface ValueTier {
  tier: 'grass' | 'shoulder' | 'road' | 'pad';
  /** MEASURED mean sRGB luma of the baked albedo (0..1). */
  value: number;
  /** Luma of the tier's FIELD token — the bake's target. */
  target: number;
  /** value - previous tier's value. First entry is 0. */
  delta: number;
}

let ladderCache: ValueTier[] | null = null;

/** Mean sRGB luma of an albedo byte buffer. Same weights as meter.mjs. */
function meanAlbedoLuma(bytes: Uint8Array): number {
  const n = bytes.length / 4;
  let sum = 0;
  for (let i = 0; i < bytes.length; i += 4) {
    sum += (0.2126 * bytes[i]! + 0.7152 * bytes[i + 1]! + 0.0722 * bytes[i + 2]!) / 255;
  }
  return sum / n;
}

/**
 * The map's MEAN LINEAR reflectance, per channel.
 *
 * This is the number that makes "bake the light into the albedo" possible.
 *
 * In three, a lit surface's outgoing radiance is `map x vertexColor x
 * materialColor x rigResponse`, so a vertex colour is a MULTIPLIER and not the
 * albedo. Solving for a vertex colour that lands the surface on a target V,
 * while ignoring the map, therefore lands it roughly 5x too dark — measured:
 * a floor asked for at V30 rendered at V9.
 *
 * So the caller divides this out: `vertexColor = k / albedoMean(set)`, and the
 * product's mean becomes `k` exactly, with the map's own contrast preserved in
 * proportion. Without it, "target V" is not a target, it is a wish.
 *
 * Linear, because the whole point of the light rig is that the renderer works
 * in linear and tone-maps at the end.
 */
export function albedoMean(set: MatSet): [number, number, number] {
  const bytes = (set.map.image as { data?: Uint8Array } | undefined)?.data;
  if (!bytes) return [0.03, 0.03, 0.03];
  const n = bytes.length / 4;
  let r = 0, g = 0, b = 0;
  for (let i = 0; i < bytes.length; i += 4) {
    r += srgbToLinear(bytes[i]! / 255);
    g += srgbToLinear(bytes[i + 1]! / 255);
    b += srgbToLinear(bytes[i + 2]! / 255);
  }
  return [r / n, g / n, b / n];
}

/** The largest of the three channels of `albedoMean` — the scalar the floor's
 *  vertex colour divides by. */
export function albedoMeanV(set: MatSet): number {
  const m = albedoMean(set);
  return Math.max(m[0], m[1], m[2]);
}

/** sRGB -> linear. Matches THREE.ColorManagement's default working space. */
export const srgbToLinear = (c: number): number =>
  (c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4));

/**
 * The four battlefield value tiers, measured by baking each tier's albedo
 * through the same recipe the material uses and averaging the bytes — not
 * constants restating FIELD. Change a bake so a tier drifts off its token and
 * this moves, which is the point of exposing it.
 *
 * Measured deltas are the tokens' deltas: shoulder -> road and road -> pad
 * clear the audit's 20-point adjacent step. grass -> shoulder does NOT, and
 * cannot: FIELD.grass (luma 0.211) and FIELD.shoulder (0.258) are only ~5
 * points apart by construction, so no bake can satisfy a 20-point rule there.
 * That is a token-level finding, reported rather than papered over.
 */
export function terrainValueLadder(): ValueTier[] {
  if (ladderCache) return ladderCache;
  const s = MATERIAL.ladderSize;

  const entries: { tier: ValueTier['tier']; recipe: Recipe; target: number }[] = [
    {
      tier: 'grass',
      recipe: groundRecipe(s, 11, FIELD.grassLo, FIELD.grass, FIELD.grassHi),
      target: lumaOfHex(FIELD.grass),
    },
    {
      tier: 'shoulder',
      recipe: roadRecipe(s, 5, {
        base: FIELD.shoulder, worn: FIELD.shoulder, edge: FIELD.roadEdge,
      }, 0),
      target: lumaOfHex(FIELD.shoulder),
    },
    {
      tier: 'road',
      recipe: roadRecipe(s, 5, {
        base: FIELD.road, worn: FIELD.roadWorn, edge: FIELD.roadEdge,
      }, 1),
      target: lumaOfHex(FIELD.road),
    },
    {
      tier: 'pad',
      recipe: padRecipe(s, 23, FIELD.pad, FIELD.padHi, FIELD.padLo),
      target: lumaOfHex(FIELD.pad),
    },
  ];

  let prev = 0;
  ladderCache = entries.map((e) => {
    const value = meanAlbedoLuma(bakeAlbedoBytes(s, e.recipe.height, e.recipe.colorFn));
    const tier: ValueTier = {
      tier: e.tier,
      value: Math.round(value * 10000) / 10000,
      target: Math.round(e.target * 10000) / 10000,
      delta: Math.round((value - prev) * 10000) / 10000,
    };
    prev = value;
    return tier;
  });
  return ladderCache;
}

/* ------------------------------------------------------------------ *
 * Stone / metal / wood / gold / parchment / grass / rock / cloth — the object
 * materials. Bases come from MAT; nothing here defines a colour.
 * ------------------------------------------------------------------ */

export function stoneTexture(opts: TexOptions = {}): MatSet {
  const size = opts.size ?? DEFAULT_SIZE;
  const seed = seedOf(opts.seed, 21);
  return cached(`stone:${size}:${seed}:${opts.base ?? ''}:${opts.alt ?? ''}`, () => {
    const base = hexToRgb01(opts.base ?? MAT.stoneBase);
    const dark = hexToRgb01(opts.alt ?? MAT.stoneDark);
    const warp = tileField(size, { seed, octaves: 4, frequency: 5, warpAmount: 0.7 });
    const grain = tileField(size, {
      seed: seed + 3, octaves: 5, frequency: 22, ridge: true, warp: false,
    });

    const height = new Float32Array(size * size);
    for (let i = 0; i < height.length; i++) {
      // Pitted stone: blocky structure with fine pockmarks on top.
      height[i] = clamp01(warp.data[i]! * 0.7 + grain.data[i]! * 0.3);
    }

    return bakeMaterial(size, height, (_u, _v, h, out) => {
      for (let ch = 0; ch < 3; ch++) {
        let c = lerp(dark[ch]!, base[ch]!, clamp01(h * 1.1));
        c *= lerp(0.65, 1.3, smoothstep(h));
        out[ch] = c;
      }
    }, MATERIAL.slopeStone);
  });
}

export function metalTexture(opts: TexOptions = {}): MatSet {
  const size = opts.size ?? DEFAULT_SIZE;
  const seed = seedOf(opts.seed, 33);
  return cached(`metal:${size}:${seed}:${opts.base ?? ''}:${opts.alt ?? ''}`, () => {
    const base = hexToRgb01(opts.base ?? MAT.metalBase);
    const rust = hexToRgb01(opts.alt ?? MAT.metalRust);
    const warp = tileField(size, { seed, octaves: 3, frequency: 4, warpAmount: 0.4 });
    const grain = tileField(size, {
      seed: seed + 2, octaves: 6, frequency: 30, ridge: true, warp: false,
    });

    const height = new Float32Array(size * size);
    const oxid = new Float32Array(size * size);
    for (let i = 0; i < height.length; i++) {
      const w = warp.data[i]!;
      height[i] = clamp01(w * 0.35 + grain.data[i]! * 0.65);
      // Oxidation pools in the low areas, where the hammered grain dips.
      oxid[i] = clamp01(smoothstep((0.5 - w) * 1.8) * 0.8);
    }

    return bakeMaterial(size, height, (u, v, h, out) => {
      const i = mod(Math.floor(v * size), size) * size + mod(Math.floor(u * size), size);
      const o = oxid[i]!;
      for (let ch = 0; ch < 3; ch++) {
        let c = base[ch]! * lerp(0.75, 1.25, h);
        c = lerp(c, rust[ch]!, o * 0.55);
        out[ch] = c;
      }
    }, MATERIAL.slopeMetal);
  });
}

export function woodTexture(opts: TexOptions = {}): MatSet {
  const size = opts.size ?? DEFAULT_SIZE;
  const seed = seedOf(opts.seed, 41);
  return cached(`wood:${size}:${seed}:${opts.base ?? ''}:${opts.alt ?? ''}`, () => {
    const base = hexToRgb01(opts.base ?? MAT.woodBase);
    const dark = hexToRgb01(opts.alt ?? MAT.woodDark);
    // Grain runs one way: a period-locked 8:26 lattice, not `anisotropy` on a
    // square period — a stretched lattice whose period is not stretched too
    // wraps on one axis only, which is the seam this generator used to have.
    const grain = tileField(size, {
      seed, octaves: 5, frequency: 4, frequencyY: 26, ridge: true, warpAmount: 0.3,
    });

    const height = new Float32Array(size * size);
    for (let i = 0; i < height.length; i++) {
      height[i] = clamp01(grain.data[i]! * 0.9 + 0.05);
    }

    return bakeMaterial(size, height, (u, _v, h, out) => {
      // Plank seams every 1/4 of the tile, in uv space. `plank` is 1 at the
      // tile edge and 0 at the plank centre, so the seam is 1 - smoothstep:
      // written the other way round (as it was) the term sat at 1 for 96% of
      // the surface and darkened the whole material to luma 0.12 against its
      // own MAT.woodBase of 0.37 — a joint that would not close.
      const plank = Math.abs(((u * 4) % 1) - 0.5) * 2;
      const seam = 1 - smoothstep(clamp01((0.92 - plank) * 8));
      for (let ch = 0; ch < 3; ch++) {
        let c = lerp(dark[ch]!, base[ch]!, clamp01(h * 1.25));
        c = lerp(c, dark[ch]! * 0.5, seam);
        out[ch] = c;
      }
    }, MATERIAL.slopeWood);
  });
}

export function goldTexture(opts: TexOptions = {}): MatSet {
  const size = opts.size ?? DEFAULT_SIZE;
  const seed = seedOf(opts.seed, 57);
  return cached(`gold:${size}:${seed}:${opts.base ?? ''}:${opts.alt ?? ''}`, () => {
    const base = hexToRgb01(opts.base ?? MAT.goldBase);
    const deep = hexToRgb01(opts.alt ?? MAT.goldDark);
    const warp = tileField(size, { seed, octaves: 3, frequency: 4, warpAmount: 0.35 });
    // Scratches: a ridged field, which gives thin bright lines, not blotches.
    const scratch = tileField(size, {
      seed: seed + 9, octaves: 4, frequency: 26, ridge: true, warp: false,
    });

    const height = new Float32Array(size * size);
    for (let i = 0; i < height.length; i++) {
      height[i] = clamp01(warp.data[i]! * 0.5 + scratch.data[i]! * 0.5);
    }

    return bakeMaterial(size, height, (u, v, h, out) => {
      const i = mod(Math.floor(v * size), size) * size + mod(Math.floor(u * size), size);
      const s = scratch.data[i]!;
      for (let ch = 0; ch < 3; ch++) {
        let c = lerp(deep[ch]!, base[ch]!, clamp01(h * 1.3));
        // Scratches catch the light: a hard highlight along the ridge.
        c = lerp(c, Math.min(1, c * 1.35), smoothstep((s - 0.72) * 3) * 0.7);
        out[ch] = c;
      }
    }, MATERIAL.slopeGold);
  });
}

export function parchmentTexture(opts: TexOptions = {}): MatSet {
  const size = opts.size ?? DEFAULT_SIZE;
  const seed = seedOf(opts.seed, 61);
  return cached(`parch:${size}:${seed}:${opts.base ?? ''}:${opts.alt ?? ''}`, () => {
    const base = hexToRgb01(opts.base ?? MAT.parchmentBase);
    const shade = hexToRgb01(opts.alt ?? MAT.parchmentDark);
    const warp = tileField(size, { seed, octaves: 4, frequency: 5, warpAmount: 0.5 });
    const fibre = tileField(size, {
      seed: seed + 4, octaves: 4, frequency: 40, ridge: true, warp: false,
    });

    const height = new Float32Array(size * size);
    for (let i = 0; i < height.length; i++) {
      height[i] = clamp01(warp.data[i]! * 0.6 + fibre.data[i]! * 0.4);
    }

    return bakeMaterial(size, height, (u, v, h, out) => {
      const i = mod(Math.floor(v * size), size) * size + mod(Math.floor(u * size), size);
      const f = fibre.data[i]!;
      for (let ch = 0; ch < 3; ch++) {
        let c = lerp(shade[ch]!, base[ch]!, clamp01(h * 1.2));
        c = lerp(c, shade[ch]!, smoothstep((f - 0.6) * 2) * 0.3);
        out[ch] = c;
      }
    }, MATERIAL.slopeParchment);
  });
}

export function grassTexture(opts: TexOptions = {}): MatSet {
  const size = opts.size ?? DEFAULT_SIZE;
  const seed = seedOf(opts.seed, 71);
  return cached(`grass:${size}:${seed}:${opts.base ?? ''}:${opts.alt ?? ''}`, () => {
    const base = hexToRgb01(opts.base ?? FIELD.grass);
    const dark = hexToRgb01(opts.alt ?? FIELD.grassLo);
    const warp = tileField(size, { seed, octaves: 3, frequency: 5, warpAmount: 0.8 });
    const blades = tileField(size, {
      seed: seed + 1, octaves: 4, frequency: 3, frequencyY: 48, ridge: true, warp: false,
    });

    const height = new Float32Array(size * size);
    for (let i = 0; i < height.length; i++) {
      height[i] = clamp01(warp.data[i]! * 0.4 + blades.data[i]! * 0.6);
    }

    return bakeMaterial(size, height, (u, v, h, out) => {
      const i = mod(Math.floor(v * size), size) * size + mod(Math.floor(u * size), size);
      const b = blades.data[i]!;
      for (let ch = 0; ch < 3; ch++) {
        let c = lerp(dark[ch]!, base[ch]!, clamp01(h * 1.3));
        c = lerp(c, base[ch]! * 1.2, smoothstep((b - 0.7) * 2.5) * 0.5);
        out[ch] = c;
      }
    }, MATERIAL.slopeGrass);
  });
}

export function rockTexture(opts: TexOptions = {}): MatSet {
  const size = opts.size ?? DEFAULT_SIZE;
  const seed = seedOf(opts.seed, 81);
  return cached(`rock:${size}:${seed}:${opts.base ?? ''}:${opts.alt ?? ''}`, () => {
    const base = hexToRgb01(opts.base ?? MAT.rockBase);
    const dark = hexToRgb01(opts.alt ?? MAT.rockDark);
    const warp = tileField(size, { seed, octaves: 5, frequency: 4, warpAmount: 0.9 });
    const crack = tileField(size, {
      seed: seed + 6, octaves: 5, frequency: 8, ridge: true, warp: false,
    });

    const height = new Float32Array(size * size);
    for (let i = 0; i < height.length; i++) {
      // The ridged field inverted makes fissures; the warp breaks the grid.
      height[i] = clamp01(warp.data[i]! * 0.75 + (1 - crack.data[i]!) * 0.25);
    }

    return bakeMaterial(size, height, (_u, _v, h, out) => {
      for (let ch = 0; ch < 3; ch++) {
        let c = lerp(dark[ch]!, base[ch]!, clamp01(h * 1.15));
        c *= lerp(0.6, 1.3, smoothstep(h));
        out[ch] = c;
      }
    }, MATERIAL.slopeRock);
  });
}

export function fabricTexture(opts: TexOptions = {}): MatSet {
  const size = opts.size ?? DEFAULT_SIZE;
  const seed = seedOf(opts.seed, 91);
  return cached(`fabric:${size}:${seed}:${opts.base ?? ''}:${opts.alt ?? ''}`, () => {
    const base = hexToRgb01(opts.base ?? MAT.clothBase);
    const dark = hexToRgb01(opts.alt ?? MAT.clothDark);
    // A weave: a high-frequency ridge, plus low-frequency wear.
    const weave = tileField(size, {
      seed, octaves: 3, frequency: 24, ridge: true, warp: false,
    });
    const wear = tileField(size, { seed: seed + 8, octaves: 4, frequency: 5, warpAmount: 0.6 });

    const height = new Float32Array(size * size);
    for (let i = 0; i < height.length; i++) {
      height[i] = clamp01(weave.data[i]! * 0.5 + wear.data[i]! * 0.5);
    }

    return bakeMaterial(size, height, (u, v, h, out) => {
      const i = mod(Math.floor(v * size), size) * size + mod(Math.floor(u * size), size);
      const w = weave.data[i]!;
      for (let ch = 0; ch < 3; ch++) {
        let c = lerp(dark[ch]!, base[ch]!, clamp01(h * 1.2));
        c = lerp(c, base[ch]! * 1.15, smoothstep((w - 0.65) * 2.6) * 0.4);
        out[ch] = c;
      }
    }, MATERIAL.slopeCloth);
  });
}

/* ------------------------------------------------------------------ *
 * A soft radial blob used as a contact shadow under every unit. This is
 * the single highest-value readability trick in a top-down board game: it
 * anchors units to the ground when real-time shadows are too soft or fall
 * at a grazing angle.
 * ------------------------------------------------------------------ */

let blobCache: THREE.DataTexture | null = null;

export function shadowBlobTexture(): THREE.DataTexture {
  if (blobCache) return blobCache;
  const size = 128;
  const data = new Uint8Array(size * size * 4);
  const rng = new Rng(7);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const dx = (x + 0.5) / size - 0.5;
      const dy = (y + 0.5) / size - 0.5;
      const d = Math.hypot(dx, dy) * 2;
      // Smooth falloff, never a hard disc edge.
      let a = clamp01(1 - d);
      a = a * a * (3 - 2 * a);
      // Slight irregularity so it doesn't look like a perfect circle.
      a *= 0.85 + rng.next() * 0.15;
      const i = (y * size + x) * 4;
      data[i] = 0; data[i + 1] = 0; data[i + 2] = 0;
      data[i + 3] = Math.round(clamp01(a) * 255);
    }
  }
  const tex = new THREE.DataTexture(data, size, size, THREE.RGBAFormat);
  tex.needsUpdate = true;
  blobCache = tex;
  return tex;
}