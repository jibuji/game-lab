// Shared mesh helpers for the circuit's scripted geometry. Every face is wound away from a reference
// point inside the (convex) part it belongs to, so lighting and colliders face outward by construction.
export function face(ctx, ref, pts) {
  const [a, b, c] = pts;
  const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2];
  const vx = c[0] - a[0], vy = c[1] - a[1], vz = c[2] - a[2];
  const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
  let cx = 0, cy = 0, cz = 0;
  for (const p of pts) { cx += p[0]; cy += p[1]; cz += p[2]; }
  cx /= pts.length; cy /= pts.length; cz /= pts.length;
  const q = nx * (cx - ref[0]) + ny * (cy - ref[1]) + nz * (cz - ref[2]) < 0 ? pts.slice().reverse() : pts;
  if (q.length === 3) ctx.tri(...q[0], ...q[1], ...q[2]);
  else ctx.quad(...q[0], ...q[1], ...q[2], ...q[3]);
}
// a flat face that points up (a painted mark on the ground)
export function up(ctx, pts) {
  let cx = 0, cy = 0, cz = 0;
  for (const p of pts) { cx += p[0]; cy += p[1]; cz += p[2]; }
  face(ctx, [cx / pts.length, cy / pts.length - 1, cz / pts.length], pts);
}
// 8 corners: bottom loop 0..3, top loop 4..7 (same order): a closed convex prism
export function hull8(ctx, p, skipBottom) {
  const ref = [0, 0, 0];
  for (const v of p) { ref[0] += v[0] / 8; ref[1] += v[1] / 8; ref[2] += v[2] / 8; }
  if (!skipBottom) face(ctx, ref, [p[0], p[1], p[2], p[3]]);
  face(ctx, ref, [p[4], p[5], p[6], p[7]]);
  for (let i = 0; i < 4; i++) { const j = (i + 1) % 4; face(ctx, ref, [p[i], p[j], p[j + 4], p[i + 4]]); }
}
// a box standing on (cx, y0, cz), sizes sx sy sz, turned yaw radians about Y
export function box(ctx, cx, y0, cz, sx, sy, sz, yaw = 0, skipBottom = true) {
  const c = Math.cos(yaw), s = Math.sin(yaw), hx = sx / 2, hz = sz / 2;
  const corner = (x, z, y) => [cx + x * c + z * s, y, cz - x * s + z * c];
  const b = [[-hx, -hz], [hx, -hz], [hx, hz], [-hx, hz]];
  hull8(ctx, [...b.map(([x, z]) => corner(x, z, y0)), ...b.map(([x, z]) => corner(x, z, y0 + sy))], skipBottom);
}
// a square beam between two points
export function beam(ctx, a, b, t) {
  const d = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], L = Math.hypot(...d);
  const f = d.map((v) => v / L);
  let r = Math.abs(f[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0];
  let u = [f[1] * r[2] - f[2] * r[1], f[2] * r[0] - f[0] * r[2], f[0] * r[1] - f[1] * r[0]];
  const ul = Math.hypot(...u); u = u.map((v) => (v / ul) * t / 2);
  const w = [f[1] * u[2] - f[2] * u[1], f[2] * u[0] - f[0] * u[2], f[0] * u[1] - f[1] * u[0]];
  const ring = (o) => [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([i, j]) => [o[0] + u[0] * i + w[0] * j, o[1] + u[1] * i + w[1] * j, o[2] + u[2] * i + w[2] * j]);
  hull8(ctx, [...ring(a), ...ring(b)]);
}
// a vertical cylinder / cone frustum; r1 = 0 is a cone
export function cyl(ctx, cx, y0, cz, r0, r1, h, n, capTop = true, capBottom = false) {
  const ref = [cx, y0 + h / 2, cz];
  for (let i = 0; i < n; i++) {
    const a0 = (i / n) * Math.PI * 2, a1 = ((i + 1) / n) * Math.PI * 2;
    const p = (a, r, y) => [cx + Math.cos(a) * r, y, cz + Math.sin(a) * r];
    if (r1 > 0) face(ctx, ref, [p(a0, r0, y0), p(a1, r0, y0), p(a1, r1, y0 + h), p(a0, r1, y0 + h)]);
    else face(ctx, ref, [p(a0, r0, y0), p(a1, r0, y0), [cx, y0 + h, cz]]);
    if (capTop && r1 > 0) face(ctx, ref, [[cx, y0 + h, cz], p(a0, r1, y0 + h), p(a1, r1, y0 + h)]);
    if (capBottom) face(ctx, ref, [[cx, y0, cz], p(a0, r0, y0), p(a1, r0, y0)]);
  }
}
// a lumpy sphere: icosahedron, subdivided, pushed by noise that is a function of direction (no cracks)
const T = (1 + Math.sqrt(5)) / 2;
const IV = [[-1, T, 0], [1, T, 0], [-1, -T, 0], [1, -T, 0], [0, -1, T], [0, 1, T], [0, -1, -T], [0, 1, -T], [T, 0, -1], [T, 0, 1], [-T, 0, -1], [-T, 0, 1]];
const IF = [[0, 11, 5], [0, 5, 1], [0, 1, 7], [0, 7, 10], [0, 10, 11], [1, 5, 9], [5, 11, 4], [11, 10, 2], [10, 7, 6], [7, 1, 8], [3, 9, 4], [3, 4, 2], [3, 2, 6], [3, 6, 8], [3, 8, 9], [4, 9, 5], [2, 4, 11], [6, 2, 10], [8, 6, 7], [9, 8, 1]];
export function blob(ctx, cx, cy, cz, rx, ry, rz, detail, amp, seed = 0, flatBottom = -9) {
  const norm = (v) => { const l = Math.hypot(...v); return v.map((x) => x / l); };
  let tris = IF.map((f) => f.map((i) => norm(IV[i])));
  for (let d = 0; d < detail; d++) {
    const next = [];
    for (const [a, b, c] of tris) {
      const ab = norm(a.map((v, i) => v + b[i])), bc = norm(b.map((v, i) => v + c[i])), ca = norm(c.map((v, i) => v + a[i]));
      next.push([a, ab, ca], [ab, b, bc], [ca, bc, c], [ab, bc, ca]);
    }
    tris = next;
  }
  const push = (v) => {
    const k = 1 + amp * ctx.noise3d(v[0] * 1.7 + seed, v[1] * 1.7 + seed * 0.37, v[2] * 1.7 - seed);
    return [cx + v[0] * rx * k, Math.max(cy + flatBottom * ry, cy + v[1] * ry * k), cz + v[2] * rz * k];
  };
  for (const t of tris) face(ctx, [cx, cy, cz], t.map(push));
}
// Deferred drawing: collect the geometry under one material and emit it as a single contiguous run.
//
// A scripted object is drawn as ONE mesh whose draw groups are cut wherever the material changes, so a
// generator that paints many pieces in many colours — a thousand spectators, a whole 128 m cell of trees —
// used to spend one draw group per piece. 13,900 of them was the frame-rate ceiling for the whole game and
// nearly all of it was scenery repeating the same eight greens. Collect first, emit per material: the
// picture is identical and the group count becomes the size of the palette.
export class Batch {
  constructor(ctx) { this.ctx = ctx; this.layers = new Map(); this.order = []; }
  // `key` names the material: any two pieces under one key land in the same draw group.
  add(key, mat, draw) {
    let l = this.layers.get(key);
    if (!l) { l = { mat, draws: [] }; this.layers.set(key, l); this.order.push(l); }
    l.draws.push(draw);
    return this;
  }
  flush() {
    for (const l of this.order) {
      const m = l.mat, c = this.ctx;
      // Roughness/metalness/opacity first: opening a group snapshots whatever they hold.
      c.roughness(m.roughness ?? 0.85);
      c.metalness(m.metalness ?? 0);
      c.opacity(m.opacity ?? 1);
      c.color(m.color ?? "#cccccc");
      c.albedo(m.albedo ?? null);
      c.emissive(m.emissive ?? null);
      for (const d of l.draws) d(c);
    }
    this.layers.clear();
    this.order.length = 0;
    return this;
  }
}
// A colour out of a small fixed palette. A quantised palette is what makes the batch above pay off: eight
// greens read as a varied wood and still cost eight draw groups.
export function pick(pal, r) { return pal[Math.min(pal.length - 1, Math.floor((r < 0 ? r + 1 : r) * pal.length))]; }

// resample a polyline [[x,z]...] every `step` metres: [{x, z, tx, tz, d}]
export function resample(pts, step) {
  const out = [];
  let acc = 0;
  for (let i = 0; i < pts.length - 1; i++) {
    const [ax, az] = pts[i], [bx, bz] = pts[i + 1];
    const L = Math.hypot(bx - ax, bz - az), tx = (bx - ax) / L, tz = (bz - az) / L;
    for (let s = i === 0 ? 0 : step - acc; s < L; s += step) out.push({ x: ax + tx * s, z: az + tz * s, tx, tz, d: out.length * step });
    acc = (acc + L) % step;
    if (i === pts.length - 2) out.push({ x: bx, z: bz, tx, tz, d: out.length * step });
  }
  return out;
}
