// A rain-dark boulder, sunk into the ground. params.size (m across), seeded shape.
import { blob } from "../lib/mesh.js";
export function geometry(ctx) {
  const { size = 1.6 } = ctx.params, s = size / 2, k = ctx.random() * 40;
  ctx.albedo("assets/textures/terrain-rock-realistic-albedo.png");
  ctx.color(`oklch(${0.72 + ctx.random() * 0.1} 0.015 ${240 + ctx.random() * 40})`); ctx.roughness(0.8);
  blob(ctx, 0, s * 0.45, 0, s * (1 + ctx.random() * 0.3), s * (0.7 + ctx.random() * 0.25), s, ctx.lod >= 3 ? 1 : 2, 0.35, k);
}
export function collider(ctx) {
  const { size = 1.6 } = ctx.params, s = size / 2;
  blob(ctx, 0, s * 0.45, 0, s * 0.95, s * 0.7, s * 0.9, 0, 0, 0);
}
