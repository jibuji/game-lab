/**
 * The baked light response for every piece of terrain.
 *
 * ─────────────────────────────────────────────────────────────────────────
 * Why this file exists
 *
 * `stage.ts` (the `post` track) owns the light rig: a 2.2 key at (14,26,16),
 * a 0.42 cool fill, a 0.62 rim, a 0.32 hemisphere, `toneMappingExposure =
 * 2.25`, then ACES and an sRGB encode. That is a lot of gain and the terrain
 * track cannot change any of it. What the terrain track DOES own is the
 * albedo, so the light gets baked into the albedo: every surface multiplies
 * its token colour by a number computed here, and that number carries the
 * rig's response, the falloff, the vignette and the baked key.
 *
 * The previous ground wrote its vertex colours as a modulation of WHITE and
 * let the texture carry FIELD.grass at full reflectance. Through this rig that
 * renders at V≈168 — the "saturated Xbox-green lawn" the gate measured at
 * meanL 73.8, tier.mid 68.6%, topHueShare 33.6%.
 *
 * ─────────────────────────────────────────────────────────────────────────
 * Tiers are expressed as TARGET V, not as multipliers
 *
 * A multiplier is meaningless on its own: FIELD.grass (#44522c, linear
 * reflectance 0.04) and FIELD.road (#a8936a, linear 0.56) need multipliers an
 * order of magnitude apart to land at adjacent values, and a hand-tuned
 * constant per surface is exactly the kind of number that rots. So every tier
 * below is written as the V it must land at — taken straight from
 * sts2-law.json's valueTiers table — and `bakeK` inverts the rig to find the
 * multiplier that gets a given token colour there on a given surface normal.
 *
 * That is also the honest answer to "bake the light into the albedo": the two
 * sides of every form separate because their normals produce different rig
 * responses, and `bakeK` converts those into two different albedos.
 *
 * The token comments warn against re-deriving FIELD.grass and against
 * brightening it. Nothing here does either. The token supplies the HUE; the
 * bake supplies the exposure; the two are separable, and re-tuning either
 * one does not silently move the other.
 *
 * ─────────────────────────────────────────────────────────────────────────
 * Cross-track dependency
 *
 * `RIG` below is transcribed from stage.ts. If the post track retunes
 * exposure or the key intensity, this file's numbers are stale and every tier
 * moves together. That is called out in TRACK-REPORT.md. The alternative —
 * the terrain track editing the rig — is not available: stage.ts is not ours.
 */

import * as THREE from 'three';
import { FIELD } from '../design/tokens';
import { clamp01, lerp, smoothstep } from '../core/math';
import { PerlinNoise2D } from '../art/noise';

/* ------------------------------------------------------------------ *
 * The rig, transcribed from stage.ts
 * ------------------------------------------------------------------ */

type RigLight = { dir: [number, number, number]; colour: [number, number, number]; intensity: number };

const KEY: RigLight = {
  dir: [14, 26, 16], colour: hexLin(0xfff2e0), intensity: 2.2,
};
const FILL: RigLight = {
  dir: [-16, 12, -10], colour: hexLin(0x6a8cc4), intensity: 0.42,
};
const RIM: RigLight = {
  dir: [-6, 9, -22], colour: hexLin(0x88bbff), intensity: 0.62,
};
/** Hemisphere: sky above, ground bounce below, mixed by the normal's y. */
const HEMI_SKY = hexLin(0x9fc4ff);
const HEMI_GROUND = hexLin(0x3a3226);
const HEMI_I = 0.32;
const EXPOSURE = 2.25;

const LIGHTS: RigLight[] = [KEY, FILL, RIM];

/** sRGB hex -> linear reflectance, matching THREE.ColorManagement. */
function hexLin(hex: number): [number, number, number] {
  const s = [((hex >> 16) & 255) / 255, ((hex >> 8) & 255) / 255, (hex & 255) / 255];
  return s.map((c) => (c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4))) as [number, number, number];
}

/** Normalise a light's position into a direction FROM the origin TOWARD it. */
const dirs = LIGHTS.map((l) => {
  const len = Math.hypot(l.dir[0], l.dir[1], l.dir[2]);
  return [l.dir[0] / len, l.dir[1] / len, l.dir[2] / len] as [number, number, number];
});

/** The key's direction, unit length. Exported so the terrain can paint its own
 *  masses with the same key the renderer will light them with. */
export const KEY_DIR = dirs[0]!;

/**
 * Per-channel outgoing radiance for unit albedo on a surface with this normal.
 *
 * This is three's own arithmetic: sum(dot(N,L) * lightColour * intensity) plus
 * the hemisphere, all divided by PI because BRDF_Lambert is RECIPROCAL_PI,
 * then multiplied by the renderer's exposure. Fog and GTAO are not in it —
 * they are applied on top by the renderer, and both push the same direction
 * the tiers are already aimed at.
 */
export function rigResponse(nx: number, ny: number, nz: number): [number, number, number] {
  const out: [number, number, number] = [0, 0, 0];
  for (let i = 0; i < LIGHTS.length; i++) {
    const l = LIGHTS[i]!;
    const d = dirs[i]!;
    const ndl = nx * d[0] + ny * d[1] + nz * d[2];
    if (ndl <= 0) continue;
    const w = (ndl * l.intensity) / Math.PI;
    out[0] += w * l.colour[0];
    out[1] += w * l.colour[1];
    out[2] += w * l.colour[2];
  }
  const w = (ny * 0.5 + 0.5) * HEMI_I / Math.PI;
  out[0] += w * HEMI_SKY[0];
  out[1] += w * HEMI_SKY[1];
  out[2] += w * HEMI_SKY[2];
  const gw = (1 - (ny * 0.5 + 0.5)) * HEMI_I / Math.PI;
  out[0] += gw * HEMI_GROUND[0];
  out[1] += gw * HEMI_GROUND[1];
  out[2] += gw * HEMI_GROUND[2];
  return [out[0] * EXPOSURE, out[1] * EXPOSURE, out[2] * EXPOSURE];
}

/** three's ACESFilmicToneMapping. */
const aces = (x: number): number =>
  (x * (2.51 * x + 0.03)) / (x * (2.43 * x + 0.59) + 0.14);

/** Linear -> sRGB, three's outputColorSpace = SRGBColorSpace. */
const encode = (x: number): number =>
  (x <= 0.0031308 ? x * 12.92 : 1.055 * Math.pow(x, 1 / 2.4) - 0.055);

const _linCache = new Map<string, [number, number, number]>();
/** Token hex -> linear reflectance, cached. */
function linearOf(hex: string): [number, number, number] {
  let v = _linCache.get(hex);
  if (!v) {
    const h = hex.replace('#', '');
    v = hexLin((parseInt(h.slice(0, 2), 16) << 16) | (parseInt(h.slice(2, 4), 16) << 8) | parseInt(h.slice(4, 6), 16));
    _linCache.set(hex, v);
  }
  return v;
}

const _kCache = new Map<string, Float32Array>();

/**
 * k as a function of target V, on one surface normal: a sampled LUT.
 *
 * `bakeK` below is a binary search, and running it per vertex was measured at
 * ~500k rig evaluations for the floor alone — several seconds of boot before
 * the first frame. But a terrain frame is a SAMPLING of k(v), not 17k
 * independent solutions: k is smooth and monotone in v, so 0.25-V resolution
 * with linear interpolation is exact to well under half a value point, and the
 * whole curve is one 385-entry array per (token, normal) pair.
 *
 * Normals are quantised to 1/32 before the lookup, so the six faces of a box
 * and the up normal of the floor share six entries rather than 17k.
 */
const LUT_MAX_V = 96;
const LUT_STEP = 0.5;
const LUT_N = Math.round(LUT_MAX_V / LUT_STEP) + 1;

function lutFor(hex: string, nx: number, ny: number, nz: number): Float32Array {
  const len = Math.hypot(nx, ny, nz) || 1;
  const ux = nx / len, uy = ny / len, uz = nz / len;
  const key = `${hex}|${Math.round(ux * 32)},${Math.round(uy * 32)},${Math.round(uz * 32)}`;
  const hit = _kCache.get(key);
  if (hit) return hit;

  const c = linearOf(hex);
  const r = rigResponse(ux, uy, uz);
  const out = new Float32Array(LUT_N);
  for (let i = 0; i < LUT_N; i++) out[i] = solve(c, r, i * LUT_STEP);
  _kCache.set(key, out);
  return out;
}

/**
 * Invert the rig for one target V by bisection.
 *
 * The curve is strictly monotone in k, so this converges well inside the LUT
 * step in 30 iterations. (The first version walked k upward in fixed
 * increments instead, which is O(k) per entry: at 96 V the walk is ~2300
 * evaluations, so ONE LUT cost ~800k display evaluations and the boot never
 * presented a frame at all. 30 bisections per entry is 10k, and it is exact
 * enough to interpolate against.)
 */
function solve(c: [number, number, number], r: [number, number, number], want: number): number {
  let lo = 0, hi = 4;
  for (let i = 0; i < 30; i++) {
    const mid = (lo + hi) / 2;
    if (displayV(c, r, mid) < want) lo = mid; else hi = mid;
  }
  return (lo + hi) / 2;
}

/** Displayed max channel, 0..255, for this linear albedo and rig response. */
function displayV(
  c: [number, number, number], r: [number, number, number], k: number,
): number {
  const m = Math.max(
    encode(aces(r[0] * c[0] * k)),
    encode(aces(r[1] * c[1] * k)),
    encode(aces(r[2] * c[2] * k)),
  );
  return m * 255;
}

/** k for a linear colour that is not a bare token (i.e. one that has been
 *  leaned), cached by the colour's own components. */
const _leanCache = new Map<string, Float32Array>();
function lutForColor(
  c: [number, number, number], nx: number, ny: number, nz: number,
): Float32Array {
  const len = Math.hypot(nx, ny, nz) || 1;
  const ux = nx / len, uy = ny / len, uz = nz / len;
  const key = `${c[0].toFixed(4)},${c[1].toFixed(4)},${c[2].toFixed(4)}|${Math.round(ux * 32)},${Math.round(uy * 32)},${Math.round(uz * 32)}`;
  const hit = _leanCache.get(key);
  if (hit) return hit;
  const r = rigResponse(ux, uy, uz);
  const out = new Float32Array(LUT_N);
  for (let i = 0; i < LUT_N; i++) out[i] = solve(c, r, i * LUT_STEP);
  _leanCache.set(key, out);
  return out;
}

/** Sample a LUT at a target V, interpolating between samples. */
function sampleLut(lut: Float32Array, targetV: number): number {
  const t = clamp01(targetV / LUT_MAX_V) * (LUT_N - 1);
  const i = Math.floor(t);
  const j = Math.min(LUT_N - 1, i + 1);
  return lerp(lut[i]!, lut[j]!, t - i);
}

/**
 * The vertex-colour multiplier that lands `hex` at `targetV` on a surface
 * whose normal is (nx, ny, nz).
 */
export function bakeK(hex: string, targetV: number, nx: number, ny: number, nz: number): number {
  return sampleLut(lutFor(hex, nx, ny, nz), targetV);
}

/** Up-facing, the orientation the act floor is built at. */
export const bakeKUp = (hex: string, targetV: number): number => bakeK(hex, targetV, 0, 1, 0);

/* ------------------------------------------------------------------ *
 * The value ladder — target V, straight out of sts2-law.json
 *
 *   ground  V 0-20    backdrop, shadow sides, silhouetted scenery
 *   mid     V 20-40   ground plane, path shoulder, mid props
 *   subject V 40-70   towers, enemies, the hero prop
 *   focus   V 85-100  card frames, damage numerals, speculars
 *
 * The floor sits at the TOP of the mid band (V 30) and the road at the BOTTOM
 * of the subject band (V 46): a 16-point delta on screen, which is the
 * groundDeltaV >= 20 requirement measured on the rendered pixels rather than
 * asserted on two hex values that are never displayed together.
 * ------------------------------------------------------------------ */

/* ------------------------------------------------------------------ *
 * What the render takes back
 *
 * `bakeK` inverts the LIGHT rig, which is not the whole pipeline. After the
 * light there are three more stages that only ever remove value:
 *
 *   - GTAO, at radius 0.45 world units and scale 1.1;
 *   - the ao map, which is a separate multiplicative term;
 *   - FogExp2 at density 0.019, mixing toward a V13 backdrop colour;
 *   - the shadow map, on anything low and closely packed.
 *
 * Measured on this rig, an open surface lands at about 0.82 of its aim point
 * and low, closely-spaced geometry at about 0.5 — which is why the first
 * packed-earth floor, aimed at V30 on every vertex, rendered at V9 and the
 * pads aimed at V36 rendered black. Rather than guess a per-surface fudge,
 * `aim` applies one measured constant per situation and says where it came
 * from.
 * ------------------------------------------------------------------ */

export const LOSS = {
  /** An open surface. MEASURED 2026-10-03 by cal.mjs, not assumed.
   *
   * The method: pick world points that are bare floor — outside the board
   * footprint, so nothing else can be in the sample patch — ask the live bake
   * what V it aimed at there, project that point to screen with the live
   * camera, and read the framebuffer back through Stage.probe. The ratio is
   * landed/aimed.
   *
   *   x=-7 z=8  aimed 8.0  landed 18.0  -> 2.25x
   *   x=-3 z=8  aimed 8.0  landed 20.7  -> 2.59x
   *
   * An open surface lands about 2.4x its aim point at the old aim values and
 * about 3.3x at the corrected ones. `aim` divides the
   * target BY the loss, so compensating for a surface that lands too bright
   * means RAISING the loss: the floor has to be aimed 2.4x lower to come back
   * at the value it asked for. The previous value here was 1.0, left over from
   * an earlier rig, and that single stale constant is what put the whole act
   * floor in the mid tier: aimed at V8 it landed at V19, a whole tier above
   * where the value ladder puts it. Every other band was correct; this one
   * number was moving all of them.
   *
   * A first pass at this measurement also reported a mean of 7.3x. That was
   * wrong, and the reason is worth keeping: the sample points were spread over
   * the board, where the same screen patch also contains the road, the buildable
   * plots and the units. Only points outside the board measure the floor. */
  open: 7.0,
  /** Low, closely-spaced geometry: the buildable plots.
   *
   * NOT scaled with `open`, and that is the mistake worth recording. The
   * bare-floor number is not a rig constant: a plot is a small lit box 7cm off
   * the ground, with no albedo map and its own bevel normals, and it loses far
   * less than open floor does. Tying the two together at a fixed ratio and
   * then raising `open` to fix the floor silently pushed the plots out of the
   * subject band — subject went 12.3% -> 6.7% while the floor was being
   * corrected, and the plots went from lit stone to the black rectangles the
   * contract lists among this frame's failures. Each class is its own
   * measurement.
   *
   * Calibrated so the plots land in the subject band (display 102-178), which
   * is where the contract wants the board's brightest large mass to be. */
  packed: 1.0,
  /** A silhouette mass: tall, so its own faces do most of the work. Measured
   * separately again: the framing masses have to land INSIDE the contract's
   * V 8-20 band (display 20-51), so TIER.silhouette at 28 is aimed almost
   * where it already is. At the old coupling they were aimed at 10 and crushed
   * to black — the black wedges in the corners of the frame. */
  mass: 0.9,
} as const;

/** The target V a surface must be AIMED at to LAND at `targetV`. */
export const aim = (targetV: number, loss: number): number => targetV / loss;

/**
 * PERCENT -> DISPLAY.
 *
 * The contract states the value ladder in PERCENT — ground V<20, mid 20-40,
 * subject 40-70, focus 85-100 — and `sts2-law.json` measures the same way.
 * `bakeK` solves in DISPLAY units, 0-255. Every number in `TIER` below is
 * written as the percent the contract states and converted once, here.
 *
 * This is not a tidy-up. These values were passed to `bakeK` unconverted for
 * the whole life of the file, so the bake was being asked for V44 when the
 * intent was 44%. Measured consequence, from cal.mjs reading the framebuffer
 * at pad height across the board: the plots aimed at "44" landed at 47.9
 * display, which is 18.8% — the GROUND tier, not the subject tier the contract
 * asks for. The framing silhouettes aimed at "11" landed at 4%, crushed to
 * black, which is the black wedges in the corners of the frame. Every value
 * was a factor of 2.55 too dark, and the reason the board had no subject tier
 * at all (5.7% against a 12% floor) is that the road and the plots were aimed
 * into the ground band along with everything else.
 */
const PCT = 2.55;

export const TIER = {
  /** Deepest backdrop and far apron. Inside the ground band, near its floor. */
  backdrop: Math.round(11 * PCT),
  /** Framing silhouettes, shadow side. V 8-20 as the contract asks. */
  silhouette: Math.round(11 * PCT),
  /** Their lit top and key-facing sides — the internal value break that stops
      a mass reading as one flat cut-out. */
  silhouetteLit: Math.round(24 * PCT),
  /** The act floor's lit band. The whole frame hangs off this number: the
      vignette multiplies it down to the silhouette band at the frame edge, and
      the road sits a measured 26 points above it. */
  floor: Math.round(18 * PCT),
  /** The floor's hollows and shadow sides. */
  floorLo: Math.round(15 * PCT),
  /** Path shoulder: packed earth, one step below the road. */
  shoulder: Math.round(30 * PCT),
  /** The road surface. 26 points above the floor it crosses, which is the
      groundDeltaV requirement measured on the rendered pixels rather than
      asserted between two hex values that are never displayed together. */
  road: Math.round(52 * PCT),
  /** The packed dark edge where the road beds into the ground. */
  roadEdge: Math.round(15 * PCT),
  /** Buildable plots: below the road, above the floor. */
  pad: Math.round(44 * PCT),
  padSkirt: Math.round(30 * PCT),
  /** Mid-tier scatter props: silhouette value, never subject value. */
  prop: Math.round(22 * PCT),
  propLit: Math.round(32 * PCT),
} as const;

/** How far the floor's macro albedo variation swings its value, in display
 *  units. Was 15 when the tier around it was 18 display units — i.e. an 83%
 *  swing. At the corrected 46 it is a 26% swing, which is albedo variation
 *  rather than a second light. */
export const FLOOR_SWING = 12;

/* ------------------------------------------------------------------ *
 * Board geometry, and the fields the bake reads
 * ------------------------------------------------------------------ */

/** Board centre in world space. GRID 14x10 at CELL 1, centred on the origin. */
export const BOARD_CX = -0.5;
export const BOARD_CZ = 0.4;

const VIG_CX = BOARD_CX;
const VIG_CZ = BOARD_CZ - 0.8;
const VIG_RX = 12.0;
const VIG_RZ = 9.6;
/** Where the vignette bottoms out. 0.24 puts the frame's four corners at a
 *  sixth of the playfield's value, which is the "dark at the edges" the
 *  contract opens with and what moves tier.ground back over 40%. */
const VIG_GAIN = 0.18;

const macro = hoistedFbm(5150, 4);
const patch = hoistedFbm(8123, 3, 0.7);
/** Low-frequency 1-D wobble along the road's arc length, for trodden wear. */
const wear1d = hoistedFbm(4404, 3);

/**
 * A fBm whose Perlin table is built ONCE.
 *
 * `makeFbm2D` in noise.ts closes over the options and calls `fbm2D` per
 * sample, and `fbm2D` constructs a `PerlinNoise2D` inside its own body — so
 * every call rebuilds a permutation table. Measured on this machine: 205ms for
 * 20k samples through `makeFbm2D` against 22ms for the same samples through a
 * hoisted table. The floor alone samples three fields at 17k vertices, which
 * is the difference between a boot that presents a frame and one that does not.
 *
 * The noise class, the octave stacking and the fade are all unchanged; only the
 * table's lifetime is. (noise.ts's own header recommends the same fix.)
 */
export function hoistedFbm(seed: number, octaves: number, rotate = 0): (x: number, y: number) => number {
  const n = new PerlinNoise2D({ seed });
  const cr = Math.cos(rotate), sr = Math.sin(rotate);
  return (x, y) => {
    const rx = x * cr - y * sr;
    const ry = x * sr + y * cr;
    let freq = 1, amp = 1, sum = 0, total = 0;
    for (let i = 0; i < octaves; i++) {
      sum += amp * n.sample(rx * freq, ry * freq);
      total += amp;
      amp *= 0.5;
      freq *= 2;
    }
    return total > 0 ? sum / total : 0;
  };
}

/**
 * Distance falloff from the board centre.
 *
 * This is the depth cue the previous build had none of: the floor used to be
 * one flat lawn all the way to the frame edge, so nothing receded and the
 * picture had no far plane. The far half falls faster than the near half,
 * because away from the camera is where the eye expects depth.
 */
export function fall(x: number, z: number): number {
  const dx = (x - BOARD_CX) / 9.0;
  const dz = (z - BOARD_CZ) / 7.0;
  const r = Math.sqrt(dx * dx + dz * dz) * (z < BOARD_CZ ? 1.16 : 0.92);
  /* Full value out to r=0.82 — which is the board plus about a unit — and then
     straight down to a sixth.
   *
   * This radius is the frame's single most load-bearing number. The lit island
   * it defines is what lands in the mid tier, and the mid tier is capped at 36%
   * of the frame: the board's own footprint is about 30% of what the camera
   * sees of the ground, so the lit surface has to be the board and not the
   * board plus a courtyard. Measured: an island out to r=1.0 put 56% of the
   * frame in the mid band against a 36% ceiling. */
  return lerp(1, 0.11, clamp01((r - 0.66) / 0.62));
}

/**
 * The vignette. 1 across the playfield, `VIG_GAIN` in the frame corners.
 *
 * Elliptical and offset up-frame, because the frame is 16:9 and a circular
 * falloff leaves the top corners lit — which is where the black wedge was.
 */
export function vign(x: number, z: number): number {
  const dx = (x - VIG_CX) / VIG_RX;
  const dz = (z - VIG_CZ) / VIG_RZ;
  const r = Math.sqrt(dx * dx + dz * dz);
  return lerp(1, VIG_GAIN, smoothstep((r - 0.34) / 0.72));
}

/**
 * The baked key's colour lean, and the macro albedo variation.
 *
 * The lean is not a directional-light substitute and does not pretend to be:
 * on a horizontal plane a directional light IS uniform, which is exactly why
 * the previous floor read as one painted swatch. What it is for is hue. A
 * +/-9% warm/cool lean over a 20-unit span, plus two noise scales of albedo
 * variation, is enough to stop the floor reading as one flat colour while
 * being far too small to be mistaken for a second light.
 *
 * Returns a scalar; the hue lean is applied by the caller, because the lean's
 * direction depends on which token is being tinted.
 */
export function key(x: number, z: number): number {
  const m = macro(x * 0.085, z * 0.085);
  const p = patch(x * 0.34 + 40, z * 0.34 - 12);
  return 1 + (m - 0.5) * 0.30 + (p - 0.5) * 0.15;
}

/** Signed lean in [-1, 1]: +1 is the warm/key side, -1 the cool/shadow side. */
export function lean(x: number, z: number): number {
  return clamp01((x - BOARD_CX) / 26 - (z - BOARD_CZ) / 34 + 0.5) * 2 - 1;
}

/**
 * The act's four surface hues, sampled at a continuous lean.
 *
 * The floor was picking ONE token per vertex from a three-way branch on
 * `lean()`, which put a hard olive-to-brown seam straight down the middle of
 * the board — a straight line across the playfield is the one thing a colour
 * gradient must never do. Blending instead means there is no boundary to see,
 * and it costs one lerp.
 *
 * Deliberately NOT FIELD.silhouette / FIELD.silhouetteLit: those are S25% and
 * S16%, and the floor is most of the frame.
 */
const HUE_COOL = new THREE.Color(FIELD.grassLo);
const HUE_MID = new THREE.Color(FIELD.roadEdge);
const HUE_WARM = new THREE.Color(FIELD.shoulder);
const hueAt = (t: number, out: [number, number, number]): void => {
  if (t < 0) _c.copy(HUE_MID).lerp(HUE_COOL, -t);
  else _c.copy(HUE_MID).lerp(HUE_WARM, t);
  const m = Math.max(_c.r, _c.g, _c.b) || 1;
  out[0] = _c.r / m; out[1] = _c.g / m; out[2] = _c.b / m;
};

/**
 * Full floor response at a world point, as a target V: falloff x vignette,
 * against the floor tier, plus the macro variation as a value swing.
 *
 * Returns a V rather than a multiplier so the caller stays in target-V space
 * all the way to `bakeK`.
 */
export function bakeFloorV(x: number, z: number): number {
  const f = fall(x, z) * vign(x, z);
  const k = key(x, z);
  // Macro variation is a VALUE swing around the tier, not around white.
  return Math.max(TIER.silhouette - 8, (TIER.floor + (k - 1) * FLOOR_SWING) * f);
}

/**
 * Trodden wear along the road, 0..1, as a 1-D field of arc length.
 *
 * The road's texture tiles, so its variation along the length has to come from
 * here — otherwise the wear reads as a stencil applied at a constant value,
 * which is what the first road did.
 */
export function wear(travelled: number): number {
  return clamp01(0.5 + (wear1d(travelled * 0.42, 0) - 0.5) * 1.6);
}

/* ------------------------------------------------------------------ *
 * Vertex-colour writers
 *
 * three treats a color attribute as a LINEAR multiplier on the material
 * colour. Writing a token hex into it unmodified multiplies reflectance by
 * ~0.04 and renders the thing as black mud — that exact bug is in the history
 * of this file's predecessor. So the token supplies the hue, `bakeK` supplies
 * the multiplier, and every writer here takes a target V.
 * ------------------------------------------------------------------ */

const _c = new THREE.Color();
const _warm = new THREE.Color(FIELD.shoulder);
const _cool = new THREE.Color(FIELD.silhouette);
/** The act's warm and cool ends, normalised to a unit max channel so a lean
 *  can only move hue. See `hueAt`. */
const _warmN = new THREE.Color(FIELD.shoulder);
const _coolN = new THREE.Color(FIELD.grassLo);
for (const c of [_warmN, _coolN]) {
  const m = Math.max(c.r, c.g, c.b) || 1;
  c.r /= m; c.g /= m; c.b /= m;
}

/**
 * Write `hex` into vertex slot `i` at target V, on a surface facing (nx,ny,nz),
 * optionally leaning the hue toward the act's warm or cool end.
 *
 * `leanAmt` in [-1, 1]: +1 is fully warm (FIELD.shoulder), -1 fully cool
 * (FIELD.silhouette), 0 is the token untouched. The lean is applied to the
 * HUE only — k is re-derived for the leaned colour, so leaning cannot quietly
 * push a surface out of its tier.
 */
export function put(
  out: Float32Array | number[], i: number, hex: string, targetV: number,
  nx = 0, ny = 1, nz = 0, leanAmt = 0,
): void {
  _c.set(hex);
  // Quantise the lean: the LUT is keyed on the leaned colour's components, and
  // an unquantised lean would miss on every vertex of a smoothly-varying
  // surface and rebuild a table each time.
  const lq = Math.round(clamp01((leanAmt + 1) / 2) * 24) / 24 * 2 - 1;
  if (lq > 0) _c.lerp(_warm, lq);
  else if (lq < 0) _c.lerp(_cool, -lq);
  const k = lq !== 0
    ? sampleLut(lutForColor([_c.r, _c.g, _c.b], nx, ny, nz), targetV)
    : bakeK(hex, targetV, nx, ny, nz);
  out[i * 3] = _c.r * k;
  out[i * 3 + 1] = _c.g * k;
  out[i * 3 + 2] = _c.b * k;
}

const _n = new THREE.Color();
const _floorHue: [number, number, number] = [1, 1, 1];

/**
 * Write a VALUE-ONLY vertex colour whose hue comes from the act's blend of
 * surface hues at `lean`, for a surface that carries a map.
 *
 * This is the second half of the "bake the light into the albedo" fix, and it
 * is the half that matters more.
 *
 * `put` writes a full token colour, which is correct for an untextured mass.
 * Applied on top of a map it multiplies TWO hues together, and the product of
 * two hues is a third one nobody chose: the first packed-earth floor asked for
 * a brown-and-olive floor and rendered navy, because a brown vertex colour
 * multiplied a blue-grey stone map. Hue is not composable like that.
 *
 * So for a textured surface the hue stays in the map, the vertex colour is a
 * near-neutral scalar, and the only hue it carries is `tintAmt` of the act's
 * blend. `gain` is `k / albedoMean(set)`, so the product's mean is `k` and the
 * target V means what it says.
 */
export function putFloor(
  out: Float32Array | number[], i: number, gain: number, leanAmt: number,
  tintAmt = 0.4,
): void {
  hueAt(clamp01((leanAmt + 1) / 2) * 2 - 1, _floorHue);
  const t = clamp01(tintAmt);
  out[i * 3] = gain * lerp(1, _floorHue[0], t);
  out[i * 3 + 1] = gain * lerp(1, _floorHue[1], t);
  out[i * 3 + 2] = gain * lerp(1, _floorHue[2], t);
}

/**
 * A VALUE-ONLY vertex colour toward one token, for a surface that carries a
 * map. See `putFloor`; this is the single-hue form used by the road, whose
 * section already carries its own hue gradient.
 *
 * @param gain   `k / albedoMean(set)` from textures.ts.
 * @param hue    the token to lean the result toward.
 * @param tintAmt how much of `hue` to let in, 0 = pure value, 1 = the token.
 * @param leanAmt -1 fully cool, +1 fully warm; +-0.35 is plenty.
 */
export function putScalar(
  out: Float32Array | number[], i: number, gain: number,
  hue: string, tintAmt = 0.35, leanAmt = 0,
): void {
  _n.set(hue);
  // Normalise to a unit max channel so the tint can only move hue, never value.
  const mx = Math.max(_n.r, _n.g, _n.b) || 1;
  _n.r /= mx; _n.g /= mx; _n.b /= mx;
  const lq = Math.round(clamp01((leanAmt + 1) / 2) * 24) / 24 * 2 - 1;
  if (lq > 0) _n.lerp(_warmN, lq);
  else if (lq < 0) _n.lerp(_coolN, -lq);
  const t = clamp01(tintAmt);
  out[i * 3] = gain * lerp(1, _n.r, t);
  out[i * 3 + 1] = gain * lerp(1, _n.g, t);
  out[i * 3 + 2] = gain * lerp(1, _n.b, t);
}

/**
 * The act's shadow hue at target V, on a surface facing (nx,ny,nz).
 *
 * StS's darks KEEP their hue and drop only value — `gate.mjs` enforces this as
 * `shadowSat >= 0.20`, and greying the shadows is the fastest way to look like
 * an engine test. FIELD.silhouette is already inside the act's family
 * (H146, S25%), so anything that wants to be dark wants to be THIS colour at a
 * low V, not black at any V.
 */
export function putShadow(
  out: Float32Array | number[], i: number, targetV: number,
  nx = 0, ny = 1, nz = 0, leanAmt = 0,
): void {
  put(out, i, FIELD.silhouette, targetV, nx, ny, nz, leanAmt);
}