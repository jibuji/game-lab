// The Ironbelt loop's laid edges and centre line, on the SAME straight polyline the `circuit` road mark
// grades and paints (track.yml points, places/main/config.yaml marks.circuit; measured: the terrain's
// asphalt centreline sits within ~0.1 m of the polyline). Each side, from the asphalt's solid core
// (coreIn) out to the mark's edge (shoulder): a dark tarmac band that lies over the terrain's ragged
// asphalt/dirt blend so the road ends in one ruler-straight line against the verge, and on it a bold
// white edge line. Offsets meet at every corner in a mitred joint, so each stretch is one straight edge.
// A dashed white centre line runs down the middle. Strips split only where the ground bends (tol m).
// Drawn only. Feet at the origin.
import T from "../lib/data/track.yml";
import { up } from "../lib/mesh.js";
export function geometry(ctx) {
  const half = (T.width ?? 13) / 2;
  const { coreIn = half - 2.4, lineIn = half - 0.75, lineOut = half - 0.35, shoulder = half + 0.1,
    dash = 3, gap = 4, lineW = 0.32, tol = 0.03, maxRun = 24, paintLift = 0.05, shoulderLift = 0.03 } = ctx.params;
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
  const gy = new Map();
  const pt = (i, m, k, off, lift) => {
    const A = miter(i, off), B = miter(i + 1, off), t = k / m;
    const x = A[0] + (B[0] - A[0]) * t, z = A[1] + (B[1] - A[1]) * t, key = `${i}|${k}|${off}`;
    if (!gy.has(key)) gy.set(key, ctx.groundY(x, z));
    return [x, gy.get(key) + lift, z];
  };
  // longest run k..j on segment i whose straight chord keeps the ground within tol at every offset
  const run = (i, m, k, end, offs) => {
    let j = k + 1;
    for (let c = k + 2; c <= Math.min(end, k + maxRun); c++) {
      let ok = true;
      for (const off of offs) {
        const A = pt(i, m, k, off, 0), B = pt(i, m, c, off, 0);
        for (let q = k + 1; q < c && ok; q++) {
          const y = pt(i, m, q, off, 0)[1], t = (q - k) / (c - k);
          if (Math.abs(y - (A[1] + (B[1] - A[1]) * t)) > tol) ok = false;
        }
        if (!ok) break;
      }
      if (!ok) break;
      j = c;
    }
    return j;
  };
  const band = (i, m, a, b, o0, o1, lift) =>
    up(ctx, [pt(i, m, a, o0, lift), pt(i, m, b, o0, lift), pt(i, m, b, o1, lift), pt(i, m, a, o1, lift)]);
  const white = "oklch(0.97 0.005 90)", tarmac = "oklch(0.40 0.012 255)";
  ctx.roughness(0.6);
  for (let i = 0; i < n; i++) {
    const m = Math.max(1, Math.round(seg[i].L));
    for (const sg of [-1, 1]) {
      const offs = [sg * coreIn, sg * lineIn, sg * lineOut, sg * shoulder];
      for (let k = 0; k < m; ) {
        const j = run(i, m, k, m, offs);
        ctx.color(tarmac); band(i, m, k, j, sg * coreIn, sg * shoulder, shoulderLift);
        ctx.color(white); band(i, m, k, j, sg * lineIn, sg * lineOut, paintLift);
        k = j;
      }
    }
    // centre dashes, phased along the whole loop
    ctx.color(white);
    const s0 = seg.slice(0, i).reduce((a, s) => a + s.L, 0), per = dash + gap, step = seg[i].L / m;
    for (let d = Math.ceil(s0 / per) * per; d < s0 + seg[i].L; d += per) {
      const a = Math.round((d - s0) / step), b = Math.min(m, Math.round((d + dash - s0) / step));
      for (let k = a; k < b; ) { const j = run(i, m, k, b, [-lineW / 2, lineW / 2]); band(i, m, k, j, -lineW / 2, lineW / 2, paintLift); k = j; }
    }
  }
}
export function collider() { return null; }
