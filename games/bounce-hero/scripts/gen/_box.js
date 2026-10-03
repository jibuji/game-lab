// shared helpers for the board's scripted meshes: faces are wound outward automatically
export function face(ctx, a, b, c, d, out) {
  const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2];
  const vx = c[0] - a[0], vy = c[1] - a[1], vz = c[2] - a[2];
  const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
  if (nx * out[0] + ny * out[1] + nz * out[2] < 0) ctx.quad(...a, ...d, ...c, ...b);
  else ctx.quad(...a, ...b, ...c, ...d);
}
export function box(ctx, x0, y0, z0, x1, y1, z1, skipBottom = true) {
  face(ctx, [x0, y1, z0], [x0, y1, z1], [x1, y1, z1], [x1, y1, z0], [0, 1, 0]);
  if (!skipBottom) face(ctx, [x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [x0, y0, z1], [0, -1, 0]);
  face(ctx, [x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1], [0, 0, 1]);
  face(ctx, [x0, y0, z0], [x0, y1, z0], [x1, y1, z0], [x1, y0, z0], [0, 0, -1]);
  face(ctx, [x1, y0, z0], [x1, y1, z0], [x1, y1, z1], [x1, y0, z1], [1, 0, 0]);
  face(ctx, [x0, y0, z0], [x0, y0, z1], [x0, y1, z1], [x0, y1, z0], [-1, 0, 0]);
}
// a box with a chamfered top rim: reads soft and chunky from above
export function softBox(ctx, cx, y0, cz, w, h, d, bev) {
  const x0 = cx - w / 2, x1 = cx + w / 2, z0 = cz - d / 2, z1 = cz + d / 2, yb = y0 + h - bev, yt = y0 + h;
  box(ctx, x0, y0, z0, x1, yb, z1);
  const i = bev;
  face(ctx, [x0 + i, yt, z0 + i], [x0 + i, yt, z1 - i], [x1 - i, yt, z1 - i], [x1 - i, yt, z0 + i], [0, 1, 0]);
  face(ctx, [x0, yb, z1], [x1, yb, z1], [x1 - i, yt, z1 - i], [x0 + i, yt, z1 - i], [0, 1, 1]);
  face(ctx, [x0, yb, z0], [x0 + i, yt, z0 + i], [x1 - i, yt, z0 + i], [x1, yb, z0], [0, 1, -1]);
  face(ctx, [x1, yb, z0], [x1 - i, yt, z0 + i], [x1 - i, yt, z1 - i], [x1, yb, z1], [1, 1, 0]);
  face(ctx, [x0, yb, z0], [x0, yb, z1], [x0 + i, yt, z1 - i], [x0 + i, yt, z0 + i], [-1, 1, 0]);
}
// an upright capped cylinder (n sides), optional rounded top chamfer
export function cyl(ctx, cx, y0, cz, r, h, n = 12, bev = 0) {
  const yb = y0 + h - bev, yt = y0 + h, ri = r - bev;
  for (let i = 0; i < n; i++) {
    const a0 = (i / n) * Math.PI * 2, a1 = ((i + 1) / n) * Math.PI * 2, am = (a0 + a1) / 2;
    const c0 = Math.cos(a0), s0 = Math.sin(a0), c1 = Math.cos(a1), s1 = Math.sin(a1);
    const out = [Math.cos(am), 0, Math.sin(am)];
    face(ctx, [cx + c0 * r, y0, cz + s0 * r], [cx + c1 * r, y0, cz + s1 * r], [cx + c1 * r, yb, cz + s1 * r], [cx + c0 * r, yb, cz + s0 * r], out);
    if (bev > 0) face(ctx, [cx + c0 * r, yb, cz + s0 * r], [cx + c1 * r, yb, cz + s1 * r], [cx + c1 * ri, yt, cz + s1 * ri], [cx + c0 * ri, yt, cz + s0 * ri], [out[0], 1, out[2]]);
    ctx.tri(cx, yt, cz, cx + c1 * ri, yt, cz + s1 * ri, cx + c0 * ri, yt, cz + s0 * ri);
  }
}
// a cylinder lying along X (a dial / wheel seen from the side)
export function disc(ctx, cx, cy, cz, r, x0, x1, n = 12) {
  for (let i = 0; i < n; i++) {
    const a0 = (i / n) * Math.PI * 2, a1 = ((i + 1) / n) * Math.PI * 2, am = (a0 + a1) / 2;
    const p = (a, x) => [x, cy + Math.sin(a) * r, cz + Math.cos(a) * r];
    face(ctx, p(a0, x0), p(a1, x0), p(a1, x1), p(a0, x1), [0, Math.sin(am), Math.cos(am)]);
    face(ctx, [x1, cy, cz], p(a0, x1), p(a1, x1), [x1, cy, cz], [1, 0, 0]);
    face(ctx, [x0, cy, cz], p(a0, x0), p(a1, x0), [x0, cy, cz], [-1, 0, 0]);
  }
}
// hazard stripes on a face that looks toward +Z at plane z: slanted dark bars across [x0,x1] x [y0,y1]
export function stripesZ(ctx, x0, x1, y0, y1, z, bar = 0.14, gap = 0.16) {
  const lean = (y1 - y0) * 0.6;
  for (let x = x0; x + bar + lean <= x1 + 1e-6; x += bar + gap)
    face(ctx, [x, y0, z], [x + bar, y0, z], [x + bar + lean, y1, z], [x + lean, y1, z], [0, 0, 1]);
}
// a street barricade block: purple foot, teal striped body, white cap; faces +Z
export function barricade(ctx, cx, cz, w, d = 0.7, h = 0.62) {
  const x0 = cx - w / 2, x1 = cx + w / 2;
  ctx.color("oklch(0.45 0.17 300)"); softBox(ctx, cx, 0, cz, w + 0.1, 0.14, d + 0.1, 0.03);
  ctx.color("oklch(0.66 0.13 195)"); box(ctx, x0, 0.14, cz - d / 2, x1, h, cz + d / 2);
  ctx.color("oklch(0.24 0.05 240)"); stripesZ(ctx, x0 + 0.06, x1 - 0.06, 0.2, h - 0.06, cz + d / 2 + 0.005, 0.12, 0.14);
  ctx.color("oklch(0.97 0.01 220)"); softBox(ctx, cx, h, cz, w + 0.06, 0.12, d + 0.06, 0.04);
}
// a context that shears every vertex: z' = z - y*k (leans the top back so a +Z face tilts up toward a high camera)
export function sheared(ctx, k) {
  const xf = (v) => { const o = v.slice(); for (let i = 0; i < o.length; i += 3) o[i + 2] = v[i + 2] - v[i + 1] * k; return o; };
  return {
    quad: (...v) => ctx.quad(...xf(v)), tri: (...v) => ctx.tri(...xf(v)),
    color: (...a) => ctx.color(...a), emissive: (...a) => ctx.emissive(...a), roughness: (a) => ctx.roughness(a),
    metalness: (a) => ctx.metalness(a), flat: () => ctx.flat(), smooth: () => ctx.smooth(),
  };
}
