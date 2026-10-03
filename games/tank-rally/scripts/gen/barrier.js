// A trackside barrier along params.pts ([[x,z]] local): style "tyre" = stacked tyre wall with painted
// caps, "hay" = two-high rows of straw bales. A solid collider wall follows the same line.
import { box, cyl, hull8, resample, face } from "../lib/mesh.js";
export function geometry(ctx) {
  const { pts = [[0, 0], [10, 0]], style = "tyre" } = ctx.params;
  if (style === "jersey") return jersey(ctx, pts);
  if (ctx.lod >= 4) { ctx.color(style === "hay" ? "oklch(0.78 0.1 85)" : "oklch(0.2 0.01 260)"); return collider(ctx); }
  if (style === "hay") return hay(ctx, pts);
  const S = resample(pts, 0.78);
  const n = ctx.lod >= 3 ? 6 : 8;
  S.forEach((p, i) => {
    const g = ctx.groundY(p.x, p.z) - 0.05;
    for (let k = 0; k < 3; k++) {
      const cap = k === 2 && i % 3 === 0;
      ctx.color(cap ? (i % 6 === 0 ? "oklch(0.95 0.01 90)" : "oklch(0.56 0.2 27)") : "oklch(0.2 0.01 260)");
      ctx.roughness(0.85);
      const y = g + k * 0.3;
      cyl(ctx, p.x, y, p.z, 0.4, 0.4, 0.29, n, false);
      if (k < 2) continue; // a lower tyre's top and hole sit under the one above: sides only
      if (ctx.lod <= 2) {
        // the tread face and the hole: a top annulus, the hole dark inside
        for (let j = 0; j < n; j++) {
          const a0 = (j / n) * 6.283, a1 = ((j + 1) / n) * 6.283;
          const q = (a, r) => [p.x + Math.cos(a) * r, y + 0.29, p.z + Math.sin(a) * r];
          face(ctx, [p.x, y - 1, p.z], [q(a0, 0.4), q(a1, 0.4), q(a1, 0.2), q(a0, 0.2)]);
        }
        ctx.color("oklch(0.12 0.01 260)");
        cyl(ctx, p.x, y + 0.02, p.z, 0.2, 0.2, 0.26, n, false);
      } else cyl(ctx, p.x, y + 0.29, p.z, 0.4, 0.001, 0.001, n, false);
    }
  });
}
// red/white concrete jersey blocks, 2 m long, safety-shape profile (two convex bands per block)
function jersey(ctx, pts) {
  const BANDS = [[[0.3, 0], [0.3, 0.08], [0.16, 0.26]], [[0.16, 0.26], [0.1, 0.82]]];
  for (let i = 0; i < pts.length - 1; i++) {
    const [ax, az] = pts[i], [bx, bz] = pts[i + 1], L = Math.hypot(bx - ax, bz - az), tx = (bx - ax) / L, tz = (bz - az) / L, n = Math.max(1, Math.round(L / 2));
    for (let k = 0; k < n; k++) {
      const s0 = (L * k) / n + 0.03, s1 = (L * (k + 1)) / n - 0.03, sm = (s0 + s1) / 2;
      const gx = ax + tx * sm, gz = az + tz * sm, g = ctx.groundY(gx, gz) - 0.05;
      const P = (s, v, y) => [ax + tx * s - tz * v, g + y, az + tz * s + tx * v];
      ctx.albedo(ctx.lod <= 2 ? "assets/textures/smooth-cast-concrete.png" : null);
      ctx.color((i + k) % 2 ? "oklch(0.95 0.01 90)" : "oklch(0.58 0.2 27)"); ctx.roughness(0.85);
      for (const band of BANDS) {
        const ys = band.map((q) => q[1]), ref = P(sm, 0, (ys[0] + ys[ys.length - 1]) / 2);
        for (let j = 0; j < band.length - 1; j++) for (const sd of [-1, 1]) face(ctx, ref, [P(s0, sd * band[j][0], band[j][1]), P(s1, sd * band[j][0], band[j][1]), P(s1, sd * band[j + 1][0], band[j + 1][1]), P(s0, sd * band[j + 1][0], band[j + 1][1])]);
        for (const s of [s0, s1]) { const ring = [...band.map(([v, y]) => P(s, v, y)), ...band.slice().reverse().map(([v, y]) => P(s, -v, y))]; for (let j = 1; j < ring.length - 1; j++) face(ctx, [ref[0] + (sm - s) * tx, ref[1], ref[2] + (sm - s) * tz], [ring[0], ring[j], ring[j + 1]]); }
      }
      face(ctx, P(sm, 0, 0.4), [P(s0, -0.1, 0.82), P(s1, -0.1, 0.82), P(s1, 0.1, 0.82), P(s0, 0.1, 0.82)]);
      ctx.albedo(null);
    }
  }
}
function hay(ctx, pts) {
  const S = resample(pts, 1.25);
  S.forEach((p, i) => {
    const g = ctx.groundY(p.x, p.z) - 0.04, yaw = Math.atan2(p.tx, p.tz) + Math.PI / 2;
    for (let k = 0; k < 2; k++) {
      const off = k ? 0.6 : 0;
      const q = S[Math.min(S.length - 1, i)];
      const x = q.x + q.tx * off * (k ? 1 : 0), z = q.z + q.tz * off * (k ? 1 : 0);
      if (k && i === S.length - 1) continue;
      ctx.albedo("assets/textures/straw-hay-bale-pressed-golden.png");
      ctx.color(`oklch(${0.93 + ((i * 7 + k) % 3) * 0.02} 0.03 90)`);
      ctx.roughness(0.95);
      box(ctx, x, g + k * 0.55, z, 1.2, 0.55, 0.62, yaw);
      ctx.albedo(null);
      if (ctx.lod <= 2) {
        ctx.color("oklch(0.45 0.08 60)");
        for (const t of [-0.3, 0.3]) strap(ctx, x + Math.cos(yaw) * t, g + k * 0.55, z - Math.sin(yaw) * t, yaw);
      }
    }
  });
}
// a twine strap over a bale: its top and two long faces only (the bale hides the rest): 6 tris
function strap(ctx, x, y, z, yaw) {
  const c = Math.cos(yaw), sn = Math.sin(yaw), P = (u, v, w) => [x + u * c + w * sn, y + v, z - u * sn + w * c];
  const hu = 0.02, hw = 0.32, top = 0.56, ref = P(0, 0.27, 0);
  face(ctx, ref, [P(-hu, top, -hw), P(hu, top, -hw), P(hu, top, hw), P(-hu, top, hw)]);
  for (const w of [-hw, hw]) face(ctx, ref, [P(-hu, 0, w), P(hu, 0, w), P(hu, top, w), P(-hu, top, w)]);
}
export function collider(ctx) {
  const { pts = [[0, 0], [10, 0]], style = "tyre" } = ctx.params;
  const h = style === "hay" ? 1.1 : style === "jersey" ? 0.85 : 0.9, t = style === "hay" ? 0.62 : style === "jersey" ? 0.6 : 0.8;
  const S = resample(pts, 3);
  for (let i = 0; i < S.length - 1; i++) {
    const a = S[i], b = S[i + 1];
    const side = (p, s) => [p.x - p.tz * s * t / 2, p.z + p.tx * s * t / 2];
    const ring = [side(a, -1), side(b, -1), side(b, 1), side(a, 1)];
    const ga = ctx.groundY(a.x, a.z) - 0.4, gb = ctx.groundY(b.x, b.z) - 0.4;
    const g = [ga, gb, gb, ga];
    hull8(ctx, [...ring.map(([x, z], k) => [x, g[k], z]), ...ring.map(([x, z], k) => [x, g[k] + 0.4 + h, z])]);
  }
}
