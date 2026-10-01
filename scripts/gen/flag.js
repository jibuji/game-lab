// A flag on a pole, the cloth caught mid-flap. params: color, color2 (a second band), pole height h,
// checker: true for the chequered flag.
import { cyl, face, box } from "../lib/mesh.js";
export function geometry(ctx) {
  const { color = "#d9483b", color2 = null, h = 6, checker = false } = ctx.params;
  ctx.color("oklch(0.9 0.01 250)"); ctx.metalness(0.6); ctx.roughness(0.35);
  cyl(ctx, 0, -0.3, 0, 0.06, 0.045, h + 0.3, 8);
  ctx.color("#f2c14e"); cyl(ctx, 0, h, 0, 0.1, 0.1, 0.12, 8);
  ctx.metalness(0); ctx.roughness(0.8);
  const W = 2.0, Hh = 1.25, nu = ctx.lod >= 3 ? 3 : 8, nv = checker ? 5 : 3;
  const P = (u, v) => [u * W, h - 0.1 - v * Hh, Math.sin(u * 5.2 + v * 0.8) * 0.22 * u];
  for (let i = 0; i < nu; i++) for (let j = 0; j < nv; j++) {
    const u0 = i / nu, u1 = (i + 1) / nu, v0 = j / nv, v1 = (j + 1) / nv;
    ctx.color(checker ? ((Math.floor(u0 * 8) + j) % 2 ? "#f4f1e8" : "#151515") : color2 && j === 1 ? color2 : color);
    const q = [P(u0, v0), P(u1, v0), P(u1, v1), P(u0, v1)];
    face(ctx, [q[0][0], q[0][1], q[0][2] - 5], q);
  }
}
export function collider() { return null; }
