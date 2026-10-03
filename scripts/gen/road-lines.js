// The Ironbelt surface, drawn on the SAME straight polyline the terrain grades against (track.yml points).
// From the centreline out: grey asphalt carriageway, a white edge line down each side and a broken white
// centre line down the middle; outside the kerb line a brown dirt verge; then one hard dark line and the
// grass begins. The gully shortcut gets a rutted gravel run instead of tarmac. Where the High Street runs
// through town the carriageway is laid in cobbles.
//
// Every ribbon is collected by colour and emitted colour by colour, so the whole loop — verge, tarmac,
// paint, gravel, cobbles and all — costs a handful of draw calls instead of one per strip.
// Offsets meet at every corner in a mitred joint. Strips split only where the ground bends (tol m).
// Drawn only. Feet at the origin.
import T from "../lib/data/track.yml";
import C from "../lib/data/circuit.yml";
import { up } from "../lib/mesh.js";

// THE SURFACE PALETTE, chosen from pixels and not by eye. The reference's tarmac samples at (104, 109, 116):
// light, and BLUE-tinted. Ours sampled at (60, 61, 63) — 45% down and dead neutral, which is why the white
// lane dashes carried about half the contrast and the right-hand third of a frame went dead grey. The hue is
// the point as much as the value: a cool grey road puts the warm cream paint and the red kerbs on top of it,
// and a neutral one puts them on top of nothing. (The renderer stores a parsed colour as a LINEAR albedo, so
// the number that lands at 109 on screen is far lighter than the number that looks right in a colour picker;
// these were solved against sampled frames, and tools/p22-road.py re-measures them.)
//
// Every surface names its grain recipe outright below. It did not used to: Renderer._materialFor looks a
// material's recipe up by matching its colour against the place's ground tints, so the road ribbon only had
// its tarmac grain because it happened to be painted exactly the colour the terrain mesh paints the road.
// That is a real trap — change the ribbon's colour without naming the recipe and the carriageway silently
// becomes a flat untextured plane. Naming it decouples the two, which is what lets the road be its own value.
const ASPHALT = "oklch(0.722 0.032 261)";
// Two wheel tracks, a shade under the crown between them. Not decoration: a carriageway with one value across
// it has no scale and no direction, and the reference's is not one value across it either.
const ASPHALT_TRACK = "oklch(0.686 0.030 261)";
const COBBLE = "oklch(0.62 0.022 68)";
const DIRT = "oklch(0.52 0.075 60)";
const GRASS_EDGE = "oklch(0.31 0.07 142)";
const GRAVEL = "oklch(0.80 0.038 80)";
const GRAVEL_RUT = "oklch(0.62 0.042 68)";
const WHITE = "oklch(0.96 0.008 95)";
// colour -> the grain recipe that goes with it (null = flat, which is right for paint)
const GRAIN = {
  [ASPHALT]: "asphalt", [ASPHALT_TRACK]: "asphalt", [COBBLE]: "cobblestone",
  [DIRT]: "dirt", [GRAVEL]: "gravel", [GRAVEL_RUT]: "gravel", [WHITE]: null, [GRASS_EDGE]: null,
};

export function geometry(ctx) {
  const R = C.road ?? {};
  const half = R.half ?? (T.width ?? 20) / 2;
  const {
    vergeOuter = half + 4.2, edgeLine = [half - 0.45, half - 0.8],
    dash = 3.2, gap = 5, lineW = 0.34, townSegs = [],
    tol = 0.04, maxRun = 24, step = 1,
    lift = { verge: 0.018, road: 0.055, paint: 0.082, grassEdge: 0.028, gravel: 0.05 },
  } = ctx.params;

  const P = T.points, n = P.length;
  const seg = P.map((a, i) => {
    const b = P[(i + 1) % n], L = Math.hypot(b[0] - a[0], b[1] - a[1]);
    return { a, b, L, tx: (b[0] - a[0]) / L, tz: (b[1] - a[1]) / L };
  });
  // mitred offset of vertex i (right of travel = +off)
  const miter = (i, off) => {
    const s0 = seg[(i - 1 + n) % n], s1 = seg[i % n];
    let mx = -(s0.tz + s1.tz), mz = s0.tx + s1.tx;
    const ml = Math.hypot(mx, mz) || 1; mx /= ml; mz /= ml;
    const k = 1 / Math.max(0.5, mx * -s1.tz + mz * s1.tx);
    const v = P[i % n];
    return [v[0] + mx * off * k, v[1] + mz * off * k];
  };

  // --- the surface of the loop ---------------------------------------------------------------------
  const gy = new Map();
  const pt = (i, k, off, dz) => {
    const m = Math.max(1, Math.round(seg[i % n].L));
    const A = miter(i, off), B = miter(i + 1, off), t = k / m;
    const x = A[0] + (B[0] - A[0]) * t, z = A[1] + (B[1] - A[1]) * t;
    const key = `${i}|${k}|${off.toFixed(2)}`;
    if (!gy.has(key)) gy.set(key, ctx.groundY(x, z));
    return [x, gy.get(key) + dz, z];
  };
  // longest run k..j on segment i whose straight chord keeps the ground within tol at every offset
  const run = (i, m, k, end, offs, dz) => {
    let j = k + 1;
    for (let c = k + 2; c <= Math.min(end, k + maxRun); c++) {
      let ok = true;
      for (const off of offs) {
        const A = pt(i, k, off, dz), B = pt(i, c, off, dz);
        for (let q = k + 1; q < c && ok; q++) {
          const y = pt(i, q, off, dz)[1], t = (q - k) / (c - k);
          if (Math.abs(y - (A[1] + (B[1] - A[1]) * t)) > tol) ok = false;
        }
        if (!ok) break;
      }
      if (!ok) break;
      j = c;
    }
    return j;
  };
  // collect quads by colour so each surface is one contiguous draw group
  const buckets = new Map();
  const quad = (col, a, b, c, d) => {
    let q = buckets.get(col);
    if (!q) buckets.set(col, q = { quads: [], grain: GRAIN[col] ?? null });
    q.quads.push([a, b, c, d]);
  };

  // one continuous strip between two offsets, split only where the ground bends
  const ribbon = (o0, o1, col, dz, only = null) => {
    for (let i = 0; i < n; i++) {
      if (only && !only(i)) continue;
      const m = Math.max(1, Math.round(seg[i].L)), ks = Math.max(1, Math.round(seg[i].L / step));
      for (let k = 0; k < ks; ) {
        const j = run(i, ks, k, ks, [o0, o1], dz);
        quad(col, pt(i, k, o0, dz), pt(i, j, o0, dz), pt(i, j, o1, dz), pt(i, k, o1, dz));
        k = j;
      }
    }
  };
  // a broken strip: `on` metres of colour every `on + gap` metres, phased along the whole loop
  const dashes = (o0, o1, col, dz, on, off) => {
    const per = on + off;
    let s0 = 0;
    for (let i = 0; i < n; i++) {
      const ks = Math.max(1, Math.round(seg[i].L / step));
      for (let d = Math.ceil(s0 / per) * per; d < s0 + seg[i].L; d += per) {
        const a = Math.round(((d - s0) / seg[i].L) * ks), b = Math.min(ks, Math.round(((d + on - s0) / seg[i].L) * ks));
        for (let k = a; k < b; ) {
          const j = run(i, ks, k, b, [o0, o1], dz);
          quad(col, pt(i, k, o0, dz), pt(i, j, o0, dz), pt(i, j, o1, dz), pt(i, k, o1, dz));
          k = j;
        }
      }
      s0 += seg[i].L;
    }
  };
  const isTown = (i) => townSegs.includes(i % n);
  const town = (i) => isTown(i);
  const notTown = (i) => !isTown(i);

  // outside in, so the higher-lift ribbon always wins the overlap: dirt verge, dark grass edge, tarmac
  for (const s of [-1, 1]) {
    ribbon(s * (half - 1.6), s * (vergeOuter - 0.35), DIRT, lift.verge);
    ribbon(s * (vergeOuter - 0.35), s * (vergeOuter + 0.25), GRASS_EDGE, lift.grassEdge);
    ribbon(s * edgeLine[0], s * edgeLine[1], WHITE, lift.paint);
  }
  ribbon(-half - 0.15, half + 0.15, ASPHALT, lift.road, notTown);
  ribbon(-half - 0.15, half + 0.15, COBBLE, lift.road, town);
  // the two wheel tracks, a hair above the tarmac they are worn into. Not on the cobbled High Street: the
  // High Street is stone setts and wears no tracks.
  for (const s of [-1, 1]) ribbon(s * 2.1, s * 4.3, ASPHALT_TRACK, lift.road + 0.008, notTown);
  dashes(-lineW / 2, lineW / 2, WHITE, lift.paint, dash, gap);

  // --- the gully: a narrow, rutted gravel cut, the risky line that saves the corner -------------------
  const S = T.shortcuts?.[0];
  if (S?.points?.length > 1) {
    const sw = (S.width ?? 8) / 2;
    const SP = S.points, sn = SP.length;
    const sseg = SP.map((a, i) => {
      const b = SP[Math.min(i + 1, sn - 1)], L = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
      return { L, tx: (b[0] - a[0]) / L, tz: (b[1] - a[1]) / L };
    });
    const smiter = (i, off) => {
      const s0 = sseg[Math.max(0, Math.min(i - 1, sn - 2))], s1 = sseg[Math.min(i, sn - 2)];
      let mx = -(s0.tz + s1.tz), mz = s0.tx + s1.tx;
      const ml = Math.hypot(mx, mz) || 1; mx /= ml; mz /= ml;
      const k = 1 / Math.max(0.5, mx * -s1.tz + mz * s1.tx);
      const v = SP[Math.min(i, sn - 1)];
      return [v[0] + mx * off * k, v[1] + mz * off * k];
    };
    const sgy = new Map();
    const spt = (i, k, off) => {
      const m = Math.max(1, Math.round(sseg[i].L));
      const A = smiter(i, off), B = smiter(i + 1, off), t = k / m;
      const x = A[0] + (B[0] - A[0]) * t, z = A[1] + (B[1] - A[1]) * t;
      const key = `${i}|${k}|${off.toFixed(2)}`;
      if (!sgy.has(key)) sgy.set(key, ctx.groundY(x, z));
      return [x, sgy.get(key) + lift.gravel, z];
    };
    for (let i = 0; i < sn - 1; i++) {
      const m = Math.max(1, Math.round(sseg[i].L));
      // the lane narrows, wanders and frays as it goes: `wob` is the roughness you can read at 60 m. It
      // swings about the half-width with a small amplitude — the old 0.80 + 0.30 + 0.13 let the drawn
      // gravel wander between 3 m and 17 m on a 14 m lane, so from the chase camera the shortcut read as a
      // 5-10 m track that wandered about inside its own walls.
      const wob = (k) => sw * (0.93 + 0.09 * Math.sin(k * 0.21 + i * 1.7) + 0.05 * Math.sin(k * 0.83 + i * 3.1)) - (k / m) * 0.5;
      for (let k = 0; k < m; k++) {
        const w = wob(k), w2 = wob(k + 1);
        const rut = (k % 4 < 2) ? GRAVEL_RUT : GRAVEL;
        quad(rut, spt(i, k, -w), spt(i, k + 1, -w2), spt(i, k + 1, w2 * 0.42), spt(i, k, w * 0.42));
        quad(rut, spt(i, k, w * 0.72), spt(i, k + 1, w2 * 0.72), spt(i, k + 1, w2), spt(i, k, w));
      }
    }
  }

  for (const [col, bucket] of buckets) {
    ctx.color(col); ctx.albedo(bucket.grain);
    ctx.roughness(col === WHITE ? 0.55 : 0.92); ctx.metalness(0);
    for (const q of bucket.quads) up(ctx, q);
  }
}
export function collider() { return null; }