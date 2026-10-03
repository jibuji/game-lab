// Ironbelt Circuit ground: a valley the loop sits in, hills rising all round it, a rock-walled gully for
// the shortcut, and the loop's rises, dips and jumps as rows in scripts/lib/data/circuit.yml.
//
// THE SURFACE IS PAINTED HERE. The terrain mesh takes its vertex colour from materialAt and from nowhere
// else (runtime/engine/renderer.js blends the weights this returns against terrain.materials tints) — the
// `marks` in places/main/config.yaml never reach the ground. So the carriageway has to be named here as
// asphalt, or the road renders as whatever the verge is made of. The crisp white edge lines, the broken
// centre dashes and the opaque verge are laid over the top by scripts/gen/road-lines.js.
import T from "./lib/data/track.yml";
import C from "./lib/data/circuit.yml";

const P = T.points;
const G = T.shortcuts[0].points;
// The lane's own half-width, from the one number every reader uses. The gully's rock and gravel are painted
// from hardcoded bands below; when the lane was widened from 8 m to 14 m they were not, and the walls came
// up through the middle of a 14 m road. Reading the file keeps the ground and the lane the same width.
const GHW = (T.shortcuts[0].width ?? 8) / 2;
const clamp01 = (v) => Math.min(1, Math.max(0, v));
const smooth = (a, b, v) => { const t = clamp01((v - a) / (b - a)); return t * t * (3 - 2 * t); };

// THE GROUND'S OWN NOISE. The engine's kit (runtime/engine/world.js makeNoiseKit) multiplies 32-bit hash
// constants in float64 and takes its seeds from seedOffset(), whose values run to 5e4 — the low bits fall
// off the end of the mantissa and every sample lands in a narrow band around -0.5. Measured over this
// circuit, `fbm2` returned -0.91..-0.62 no matter where it was asked. A flat land with one flat green.
// So the ground brings its own hash: Math.imul keeps every bit, and the noise is finally centred on zero
// and actually varies, which is what puts shape in the hills and tone in the grass.
function hashi(x, y, s) {
  let h = Math.imul(x | 0, 0x27d4eb2d) ^ Math.imul(y | 0, 0x165667b1) ^ Math.imul(s | 0, 0x9e3779b9);
  h = Math.imul(h ^ (h >>> 15), 0x85ebca6b);
  h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}
function vnoise(x, y, s) {
  const xi = Math.floor(x), yi = Math.floor(y), xf = x - xi, yf = y - yi;
  const u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf);
  const a = hashi(xi, yi, s), b = hashi(xi + 1, yi, s), c = hashi(xi, yi + 1, s), d = hashi(xi + 1, yi + 1, s);
  const t = a + (b - a) * u;
  return t + ((c + (d - c) * u) - t) * v;
}
// -1..1, centred
const fbm = (x, y, freq, oct, s) => {
  let sum = 0, amp = 1, f = freq, norm = 0;
  for (let o = 0; o < oct; o++) { sum += amp * vnoise(x * f, y * f, s + o * 101); norm += amp; amp *= 0.5; f *= 2; }
  return (sum / norm) * 2 - 1;
};
// 0..1.875, ridged
const ridge = (x, y, freq, oct, s) => {
  let sum = 0, amp = 1, f = freq, norm = 0;
  for (let o = 0; o < oct; o++) {
    const q = 1 - Math.abs(vnoise(x * f, y * f, s + o * 131) * 2 - 1);
    sum += amp * q * q; norm += amp; amp *= 0.5; f *= 2;
  }
  return (sum / norm) * 1.875;
};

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

// THE HORIZON. Three stages, every one of them weighted by how far the column is from BOTH corridors, so
// the loop and the gully stay carved flat and the land only climbs once you are clear of the road: a long
// rolling swell, then the backdrop hills, which are far enough out to stand 40 m tall without being a
// cliff. The whole landscape settles to a low plateau over the last stretch before the terrain grid runs
// out, because the grid is a rectangle: left alone, its far corner stands 70 m tall 375 m away and reads as
// one enormous pale wall of fog. It keeps a quarter of its height at the boundary, so the horizon still
// lands on land and not on a hole.
const GRID_MARGIN = 90;             // must match the margin runtime/engine/renderer.js builds the grid with
const GX0 = Math.min(...P.map((p) => p[0])) - GRID_MARGIN, GX1 = Math.max(...P.map((p) => p[0])) + GRID_MARGIN;
const GZ0 = Math.min(...P.map((p) => p[1])) - GRID_MARGIN, GZ1 = Math.max(...P.map((p) => p[1])) + GRID_MARGIN;
const EDGE_TAPER = 110, EDGE_FLOOR = 0.25;
function edge(room) {
  return room <= 0 ? 0 : EDGE_FLOOR + (1 - EDGE_FLOOR) * smooth(0, EDGE_TAPER, room);
}
function backdrop(x, z, w) {
  if (w <= 0) return 0;
  let h = 0;
  for (const k of C.backdrop ?? []) h += k.h * smooth(k.far, k.rise, Math.hypot(x - k.x, z - k.z));
  return h * w;
}

function land(ctx) {
  const { x, z } = ctx;
  dists(x, z); const dT = ldT, dG = ldG;
  const corr = Math.min(dT, dG);
  const S = C.start;
  // valley floor: long gentle swells, pinned level along the start straight
  let base = 2.6 * fbm(x, z, 1 / 320, 2, 11);
  const dStart = Math.hypot(x, Math.max(0, Math.abs(z - S.zCentre) - S.halfLength));
  base *= smooth(S.flatInner, S.flatOuter, dStart);
  // rolling country: starts just past the verge, only at full strength 150 m out, so the hillside grade
  // never passes ~0.35 and the hills stay grass rather than turning to rock
  const wH = smooth(26, 150, corr), wW = smooth(GHW + 1, GHW + 5, dG) * (1 - smooth(GHW + 13, GHW + 30, dG)) * smooth(22, 44, dT);
  const wE = edge(Math.min(x - GX0, GX1 - x, z - GZ0, GZ1 - z));
  const lump = wH > 0 || wW > 0 ? fbm(x, z, 1 / 110, 3, 23) : 0;
  const rg = wH > 0 ? ridge(x, z, 1 / 380, 4, 37) : 0;
  const swell = wH > 0 ? (12 + 7 * lump + 5 * rg) * wH * wE : 0;
  const east = wH > 0 ? 14 * smooth(170, 320, x) * wH * wE : 0;   // higher behind the far (east) side
  // gully: rock walls either side of the shortcut, fading out where it meets the main loop
  const walls = wW > 0 ? (6.5 + 2 * lump) * wW : 0;
  return { h: base + swell + east + backdrop(x, z, smooth(50, 210, corr) * wE) + walls + crests(x, z) + hills(x, z), dT, dG };
}

export function heightAt(ctx) {
  return land(ctx).h;
}

// The gully is a gravel cut, not a sand one: gravel gets the lane and rock climbs the walls.
// This is a green country, so the slope test that finds bare rock is left so high that no hillside the
// loop could stand on ever turns to stone — and the gully, which does have rock, is named outright below
// rather than left to depend on a threshold its own shape would fail.
export function materialAt(ctx) {
  const { x, z, slope } = ctx;
  const n = fbm(x, z, 1 / 26, 3, 53);
  dists(x, z); const dT = ldT, dG = ldG;
  const rock = clamp01((slope - 1.6 + n * 0.12) * 3);
  const TW = C.town;
  if (TW) {
    const dTown = polyDist(x, z, TW.pts, false);
    const c = clamp01((TW.reach - dTown) / TW.edge + n * 0.4) * clamp01((dT - 13) / 1.5);
    if (c > 0.02) return { cobble: c, grass: (1 - c) * (1 - rock), rock: (1 - c) * rock };
  }
  // The gully is a gravel cut, not a sand one: gravel gets the lane and rock climbs the walls. The rock band
  // is kept tight to the EDGE of the lane, not the centreline: the cut has to read as a cut you can see
  // the width of from the loop. Both edges come off the lane own half-width, so widening the lane widens
  // the floor with it instead of bringing the walls up through the middle of the road.
  if (dG < GHW + 13 && dT > 20) {
    const g = clamp01((dG - GHW) / 4.5 + n * 0.35);
    return { rock: Math.max(rock, g), gravel: 1 - Math.max(rock, g) };
  }
  // The road corridor, straight off circuit.yml. Both blends tuck under the opaque ribbons road-lines.js lays
  // over this ground, so the terrain grid's 2 m soft edge is never an edge anyone can see.
  const R = C.road, half = R?.half ?? (T.width / 2);
  const ab = R?.asphaltBlend ?? [half + 1.5, half - 1];
  const vb = R?.vergeBlend ?? [half + 3.6, half + 1.6];
  const road = clamp01((ab[0] - dT) / (ab[0] - ab[1]));
  const verge = clamp01((vb[0] - dT) / (vb[0] - vb[1])) * (1 - road);
  const g = (1 - road - verge) * (1 - rock);
  if (g <= 0.002) return { asphalt: road * (1 - rock), dirt: verge * (1 - rock), rock };
  // Grass is never one flat green: broad patches of sun-bleached and deep grass, a fine mottle over the
  // top, and a darker belt in the 20-70 m band where the tree lines stand.
  const patch = fbm(x, z, 1 / 78, 2, 71);
  const mottle = fbm(x, z, 1 / 15, 2, 89);
  const belt = smooth(16, 30, dT) * (1 - smooth(52, 82, dT));
  const lit = g * clamp01(0.28 + patch * 1.0 + mottle * 0.3 - belt * 0.45);
  const dry = g * clamp01(0.20 + mottle * 0.95 + patch * 0.5) * (1 - belt * 0.7);
  const deep = Math.max(0, g - lit - dry);
  return {
    asphalt: road * (1 - rock), dirt: verge * (1 - rock), rock,
    grass: deep, grassLit: lit, grassShade: dry,
  };
}