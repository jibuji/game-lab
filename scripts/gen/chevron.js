// A hairpin warning board: red with white chevrons, on two posts, the face (-Z) turned to oncoming
// racers. params.dir = +1 arrows point to the viewer's right, -1 to the left.
import { box, face } from "../lib/mesh.js";
export function geometry(ctx) {
  const { dir = 1 } = ctx.params, W = 3.6, y0 = 0.9, H = 1.2;
  ctx.color("oklch(0.35 0.01 260)"); ctx.roughness(0.6); ctx.metalness(0.4);
  for (const x of [-1.2, 1.2]) box(ctx, x, -0.4, 0.08, 0.12, y0 + H + 0.45, 0.12);
  ctx.metalness(0);
  ctx.color("oklch(0.56 0.21 27)"); ctx.emissive("oklch(0.25 0.12 27)");
  box(ctx, 0, y0, 0, W, H, 0.08, 0, false);
  ctx.emissive(null);
  ctx.color("oklch(0.97 0.01 90)"); ctx.emissive("oklch(0.45 0 0)");
  // viewer faces +Z looking at the -Z face: their right is local -X
  const s = -dir, z = -0.045, ref = [0, y0 + H / 2, 1];
  for (const cx of [-1.1, 0, 1.1]) {
    const tip = cx + s * 0.35, back = cx - s * 0.35, t = 0.22;
    const m = y0 + H / 2, hh = 0.42;
    face(ctx, ref, [[back, m + hh, z], [back + s * t, m + hh, z], [tip + s * t, m, z], [tip, m, z]]);
    face(ctx, ref, [[tip, m, z], [tip + s * t, m, z], [back + s * t, m - hh, z], [back, m - hh, z]]);
  }
  ctx.emissive(null);
}
export function collider() { return null; }
