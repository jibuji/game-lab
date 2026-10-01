// The start/finish gantry: two lattice towers either side of the road and a checkered truss across it
// with the start-light pod (the lamps are children, lit by scripts/gantry-lights.js). Origin: road
// centre at the line; the road runs along Z.
import { box, beam } from "../lib/mesh.js";
const SPAN = 13.2, H = 8.2; // towers just off the 20 m road
export function geometry(ctx) {
  const steel = () => { ctx.color("oklch(0.9 0.01 250)"); ctx.metalness(0.6); ctx.roughness(0.4); };
  for (const sx of [-1, 1]) {
    const x = sx * SPAN, g = ctx.groundY(x, 0);
    ctx.color("oklch(0.62 0.02 260)"); ctx.metalness(0); ctx.roughness(0.9);
    box(ctx, x, g - 0.8, 0, 1.8, 1.1, 1.8);
    steel();
    const c = [[-0.5, -0.5], [0.5, -0.5], [0.5, 0.5], [-0.5, 0.5]];
    for (const [a, b] of c) beam(ctx, [x + a, g + 0.3, b], [x + a, H + 0.9, b], 0.14);
    if (ctx.lod <= 3) for (let y = g + 0.3; y < H; y += 1.2) for (let k = 0; k < 4; k++) {
      const [a0, b0] = c[k], [a1, b1] = c[(k + 1) % 4];
      beam(ctx, [x + a0, y, b0], [x + a1, y + 1.2, b1], 0.06);
      beam(ctx, [x + a0, y, b0], [x + a1, y, b1], 0.07);
    }
  }
  // the truss box across the road
  steel();
  for (const [y, z] of [[H, -0.6], [H, 0.6], [H + 1.3, -0.6], [H + 1.3, 0.6]]) beam(ctx, [-SPAN, y, z], [SPAN, y, z], 0.18);
  if (ctx.lod <= 3) for (let x = -SPAN; x < SPAN - 0.1; x += 1.4) for (const z of [-0.6, 0.6]) beam(ctx, [x, H, z], [x + 1.4, H + 1.3, z], 0.07);
  // checkered boards on both faces
  const n = ctx.lod >= 4 ? 6 : 36;
  for (let i = 0; i < n; i++) for (let j = 0; j < 2; j++) {
    const w = (2 * SPAN - 2) / n, x = -SPAN + 1 + i * w + w / 2;
    ctx.color((i + j) % 2 ? "oklch(0.97 0 0)" : "oklch(0.16 0 0)"); ctx.metalness(0); ctx.roughness(0.6);
    box(ctx, x, H + 1.35 + j * 0.45, 0, w, 0.45, 1.25, 0, false);
  }
  // light pod under the truss, facing the grid (+Z)
  ctx.color("oklch(0.18 0.01 260)"); ctx.roughness(0.7);
  box(ctx, 0, H - 1.1, 0.25, 4.6, 1.05, 0.7, 0, false);
  beam(ctx, [-1.8, H - 0.1, 0.25], [-1.8, H + 0.1, 0.25], 0.12);
  beam(ctx, [1.8, H - 0.1, 0.25], [1.8, H + 0.1, 0.25], 0.12);
}
export function collider(ctx) {
  for (const sx of [-1, 1]) box(ctx, sx * SPAN, ctx.groundY(sx * SPAN, 0) - 0.8, 0, 1.8, H + 2, 1.8, 0, false);
}
