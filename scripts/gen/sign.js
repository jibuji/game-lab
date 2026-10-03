// A trackside direction board on two posts: yellow face with a black arrow (params.arrow "up" | "left"
// | "right", as the oncoming driver reads it), the -Z face toward them. Words ride the object's ui.
import { box, face } from "../lib/mesh.js";
export function geometry(ctx) {
  const { arrow = "up", W = 4.4, H = 2.2, y0 = 1.0 } = ctx.params;
  ctx.color("oklch(0.35 0.01 260)"); ctx.roughness(0.6); ctx.metalness(0.4);
  for (const x of [-W / 2 + 0.4, W / 2 - 0.4]) box(ctx, x, -0.4, 0.1, 0.14, y0 + H + 0.5, 0.14);
  ctx.metalness(0);
  ctx.color("oklch(0.86 0.17 90)"); ctx.emissive("oklch(0.3 0.08 90)");
  box(ctx, 0, y0, 0, W, H, 0.1, 0, false);
  ctx.color("oklch(0.18 0.01 260)"); ctx.emissive(null);
  box(ctx, 0, y0 - 0.06, 0, W + 0.12, 0.12, 0.12, 0, false);
  box(ctx, 0, y0 + H - 0.06, 0, W + 0.12, 0.12, 0.12, 0, false);
  // arrow on the lower half, drawn in board-local (u right-as-read, v up); reader's right is local -X
  const z = -0.056, ref = [0, y0 + H / 2, 1], cy = y0 + 0.62;
  const rot = arrow === "left" ? [0, 1, -1, 0] : arrow === "right" ? [0, -1, 1, 0] : [1, 0, 0, 1];
  const P = (u, v) => { const ru = rot[0] * u + rot[1] * v, rv = rot[2] * u + rot[3] * v; return [-ru, cy + rv, z]; };
  face(ctx, ref, [P(-0.14, -0.45), P(0.14, -0.45), P(0.14, 0.1), P(-0.14, 0.1)]);
  face(ctx, ref, [P(-0.42, 0.08), P(0.42, 0.08), P(0, 0.5)]);
}
export function collider() { return null; }
