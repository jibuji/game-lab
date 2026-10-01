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

// the palette the terrain mesh uses for the same surfaces (places/main/config.yaml terrain.materials), so
// a ribbon edge and the ground it lies on are the same colour and the join is invisible
const ASPHALT = "oklch(0.50 0.013 255)";
const COBBLE = "oklch(0.60 0.022 68)";
const DIRT = "oklch(0.52 0.075 60)";
const GRASS_EDGE = "oklch(0.31 0.07 142)";
const GRAVEL = "oklch(0.80 0.038 80)";
const GRAVEL_RUT = "oklch(0.62 0.042 68)";
const WHITE = "oklch(0.96 0.008 95)";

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
  const quad = (col, a, b, c, d) => { let q = buckets.get(col); if (!q) buckets.set(col, q = []); q.push([a, b, c, d]); };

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
      // the lane narrows, wanders and frays as it goes: `wob` is the roughness you can read at 60 m
      const wob = (k) => sw * (0.80 + 0.30 * Math.sin(k * 0.21 + i * 1.7) + 0.13 * Math.sin(k * 0.83 + i * 3.1)) - (k / m) * 0.5;
      for (let k = 0; k < m; k++) {
        const w = wob(k), w2 = wob(k + 1);
        const rut = (k % 4 < 2) ? GRAVEL_RUT : GRAVEL;
        quad(rut, spt(i, k, -w), spt(i, k + 1, -w2), spt(i, k + 1, w2 * 0.42), spt(i, k, w * 0.42));
        quad(rut, spt(i, k, w * 0.72), spt(i, k + 1, w2 * 0.72), spt(i, k + 1, w2), spt(i, k, w));
      }
    }
  }

  for (const [col, quads] of buckets) {
    ctx.color(col); ctx.roughness(col === WHITE ? 0.55 : 0.92); ctx.metalness(0);
    for (const q of quads) up(ctx, q);
  }
}
export function collider() { return null; }