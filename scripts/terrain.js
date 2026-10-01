// Ironbelt Circuit ground: a green valley the loop sits in, hills rising behind it (highest to the east,
// behind the village), a rock-walled gully for the shortcut, and the loop's rises, dips and jumps as
// rows in scripts/lib/data/circuit.yml. The road itself is the `road` mark in places/main/config.yaml.
import T from "./lib/data/track.yml";
import C from "./lib/data/circuit.yml";

const P = T.points;
const G = T.shortcuts[0].points;
const clamp01 = (v) => Math.min(1, Math.max(0, v));
const smooth = (a, b, v) => { const t = clamp01((v - a) / (b - a)); return t * t * (3 - 2 * t); };

// 2026-09-30 phone stutter: the generator ran ~150 ms a chunk on a phone (8.6 us a sample), a hitch each time
// a chunk streamed in. Same heights, fewer sums: segments precomputed with their boxes (a box farther than the
// best so far is skipped), and the hill/wall noise is only sampled where its weight is not zero.
const segCache = new Map();
function segsOf(pts, closed) {
  let s = segCache.get(pts); if (s) return s;
  s = []; const n = pts.length, last = closed ? n : n - 1;
  for (let i = 0; i < last; i++) {
    const a = pts[i], b = pts[(i + 1) % n], dx = b[0] - a[0], dz = b[1] - a[1];
    s.push({ ax: a[0], az: a[1], dx, dz, inv: 1 / (dx * dx + dz * dz), x0: Math.min(a[0], b[0]), x1: Math.max(a[0], b[0]), z0: Math.min(a[1], b[1]), z1: Math.max(a[1], b[1]) });
  }
  segCache.set(pts, s); return s;
}
function polyDist(x, z, pts, closed) {
  let best = 1e18;
  for (const g of segsOf(pts, closed)) {
    const bx = x < g.x0 ? g.x0 - x : x > g.x1 ? x - g.x1 : 0, bz = z < g.z0 ? g.z0 - z : z > g.z1 ? z - g.z1 : 0;
    if (bx * bx + bz * bz >= best) continue;
    const t = clamp01(((x - g.ax) * g.dx + (z - g.az) * g.dz) * g.inv);
    const ex = x - g.ax - g.dx * t, ez = z - g.az - g.dz * t;
    const d = ex * ex + ez * ez;
    if (d < best) best = d;
  }
  return Math.sqrt(best);
}
// heightAt and materialAt ask for the same column back to back: its two corridor distances are kept once
let lx = NaN, lz = NaN, ldT = 0, ldG = 0;
function dists(x, z) {
  if (x !== lx || z !== lz) { lx = x; lz = z; ldT = polyDist(x, z, P, true); ldG = polyDist(x, z, G, false); }
}

// crests laid across the road: centre and driving direction resolved once from track.yml
const CRESTS = (C.crests ?? []).map((c) => {
  const a = P[c.seg % P.length], b = P[(c.seg + 1) % P.length];
  const dx = b[0] - a[0], dz = b[1] - a[1], L = Math.hypot(dx, dz);
  return { ...c, x: a[0] + dx * c.t, z: a[1] + dz * c.t, ux: dx / L, uz: dz / L, reach: Math.sqrt(Math.max(c.broad[1], c.sharp[1]) * 9) };
});
function crests(x, z) {
  let h = 0;
  for (const c of CRESTS) {
    const dx = x - c.x, dz = z - c.z;
    const s = dx * c.ux + dz * c.uz;
    if (Math.abs(s) > c.reach) continue;
    const l = Math.abs(-dx * c.uz + dz * c.ux);
    if (l > c.fade[1]) continue;
    const along = c.broad[0] * Math.exp(-(s * s) / c.broad[1]) + c.sharp[0] * Math.exp(-(s * s) / c.sharp[1]);
    h += along * (1 - smooth(c.fade[0], c.fade[1], l));
  }
  return h;
}
function hills(x, z) {
  let h = 0;
  for (const k of C.hills ?? []) h += k.h * smooth(k.outer, k.inner, Math.hypot(x - k.x, z - k.z));
  return h;
}

function land(ctx) {
  const { x, z, noise, seedOffset } = ctx;
  dists(x, z); const dT = ldT, dG = ldG;
  const corr = Math.min(dT, dG);
  const S = C.start;
  // valley floor: long gentle swells (under ~6% grade), pinned level along the start straight
  let base = 2.2 * noise.fbm2({ x, z, frequency: 1 / 320, octaves: 2, seed: seedOffset(0) });
  const dStart = Math.hypot(x, Math.max(0, Math.abs(z - S.zCentre) - S.halfLength));
  base *= smooth(S.flatInner, S.flatOuter, dStart);
  // hills: rise away from the road, higher behind the far (east) side
  const wH = smooth(28, 150, corr), wW = smooth(5, 11, dG) * (1 - smooth(22, 48, dG)) * smooth(22, 44, dT);
  const lump = wH > 0 || wW > 0 ? noise.fbm2({ x, z, frequency: 1 / 110, octaves: 3, seed: seedOffset(2) }) : 0;
  const ridge = wH > 0 ? noise.ridged({ x, z, frequency: 1 / 380, octaves: 4, seed: seedOffset(1) }) / 1.875 : 0;
  const hillsBack = wH > 0 ? (16 + 30 * ridge + 7 * lump + 26 * smooth(170, 320, x)) * wH : 0;
  // gully: rock walls either side of the shortcut, fading out where it meets the main loop
  const walls = wW > 0 ? (6.5 + 2 * lump) * wW : 0;
  return { h: base + hillsBack + walls + crests(x, z) + hills(x, z), dT, dG };
}

export function heightAt(ctx) {
  return land(ctx).h;
}

export function materialAt(ctx) {
  const { x, z, slope, noise, seedOffset } = ctx;
  const n = noise.fbm2({ x, z, frequency: 1 / 26, octaves: 3, seed: seedOffset(5) });
  dists(x, z); const dT = ldT, dG = ldG;
  const rock = clamp01((slope - 0.22 + n * 0.08) * 5);
  const TW = C.town;
  if (TW) {
    const dTown = polyDist(x, z, TW.pts, false);
    const c = clamp01((TW.reach - dTown) / TW.edge + n * 0.4) * clamp01((dT - 13) / 1.5);
    if (c > 0.02) return { cobble: c, grass: (1 - c) * (1 - rock), rock: (1 - c) * rock };
  }
  if (dG < 16 && dT > 20) {
    const g = clamp01((dG - 6) / 6 + n * 0.3);
    return { rock: Math.max(rock, g * 0.8), gravel: 1 - Math.max(rock, g * 0.8) };
  }
  // trackside: a ~2 m churned dirt verge right at the road edge (6.5 m), grass from ~8.5 m where the lane walls stand
  const runoff = clamp01((C.verge?.outer ?? 8.5) - dT + n * 0.3);
  const dirt = Math.max(runoff * 0.85, clamp01(n * 2.2 - 1.1) * 0.6 * smooth(20, 30, dT));
  return { rock, dirt: dirt * (1 - rock), grass: (1 - dirt) * (1 - rock) };
}
