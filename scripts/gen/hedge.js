// A countryside hedgerow run: a clipped leafy body with lumpy crowns and a few taller hawthorns.
// Origin at the run's centre on the ground, length along local X. params.len (m), seed shapes it.
import { box, blob, cyl } from "../lib/mesh.js";
export function geometry(ctx) {
  const { len = 8, h = 1.7, w = 1.5 } = ctx.params, r = ctx.random, lod = ctx.lod;
  ctx.roughness(0.95);
  // the clipped body, sunk so a slope never shows daylight under it
  ctx.color("oklch(0.47 0.11 140)");
  box(ctx, 0, -0.6, 0, len, h * 0.75 + 0.6, w);
  if (lod >= 5) return;
  const n = lod >= 3 ? Math.ceil(len / 4) : Math.ceil(len / 1.8);
  for (let i = 0; i < n; i++) {
    const x = -len / 2 + (i + 0.5) * (len / n) + (r() - 0.5) * 0.6;
    const s = 0.8 + r() * 0.35;
    ctx.color(`oklch(${0.5 + r() * 0.08} ${0.12 + r() * 0.03} ${132 + r() * 14})`);
    blob(ctx, x, h * 0.72, (r() - 0.5) * 0.25, (len / n) * 0.72, s * 0.62, w * 0.62, lod >= 3 ? 0 : 1, 0.3, r() * 40, -0.5);
  }
  // a hawthorn standing out of the row, now and then, with white blossom flecks
  if (lod <= 3 && r() < 0.6) {
    const x = (r() - 0.5) * len * 0.7;
    ctx.color("oklch(0.4 0.05 55)");
    cyl(ctx, x, 0.8, 0, 0.14, 0.1, 1.6, 5);
    ctx.color("oklch(0.52 0.13 134)");
    blob(ctx, x, h + 1.1, 0, 1.3, 1.1, 1.2, lod >= 2 ? 0 : 1, 0.3, r() * 40);
    if (lod <= 2) {
      ctx.color("oklch(0.95 0.03 350)");
      for (let k = 0; k < 6; k++) { const a = r() * 6.28; box(ctx, x + Math.cos(a) * 1.1, h + 0.8 + r() * 0.9, Math.sin(a) * 1.0, 0.18, 0.18, 0.18); }
    }
  }
}
export function collider(ctx) {
  const { len = 8, h = 1.7, w = 1.5 } = ctx.params;
  box(ctx, 0, -0.6, 0, len, h + 0.6, w);
}
