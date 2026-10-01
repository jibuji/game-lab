// A chunky toy-like tree: params.kind "pine" (stacked cones) or "oak" (lumpy canopy). Seeded per object.
import { cyl, blob } from "../lib/mesh.js";
export function geometry(ctx) {
  const { kind = "pine" } = ctx.params;
  const r = ctx.random, lo = ctx.lod >= 4;
  ctx.color("oklch(0.42 0.06 55)"); ctx.roughness(0.95);
  if (kind === "bush") { // a low roadside shrub: two or three lumps, no trunk
    const n = lo ? 1 : 3;
    for (let i = 0; i < n; i++) {
      const a = r() * 6.28, d = i ? 0.7 + r() * 0.4 : 0, s = i ? 0.8 + r() * 0.3 : 1.2;
      ctx.color(`oklch(${0.48 + r() * 0.08} 0.12 ${126 + r() * 18})`);
      blob(ctx, Math.cos(a) * d, s * 0.55, Math.sin(a) * d, s * 1.1, s * 0.8, s, lo ? 0 : 1, 0.3, r() * 50, -0.6);
    }
  } else if (kind === "pine") {
    const h = 7 + r() * 4;
    cyl(ctx, 0, -0.3, 0, 0.32, 0.18, h * 0.35, lo ? 5 : 7);
    const tiers = lo ? 2 : 4;
    for (let i = 0; i < tiers; i++) {
      const f = i / tiers, y = h * (0.22 + f * 0.62), rad = (2.6 - f * 1.9) * (0.9 + r() * 0.2);
      ctx.color(`oklch(${0.36 + f * 0.06 + r() * 0.03} 0.09 ${150 + r() * 10})`);
      cyl(ctx, 0, y, 0, rad, 0, h * 0.42, lo ? 6 : 9, false, true);
    }
  } else {
    const h = 4.5 + r() * 2;
    cyl(ctx, 0, -0.3, 0, 0.42, 0.28, h * 0.62, lo ? 5 : 7);
    const n = lo ? 1 : 4;
    for (let i = 0; i < n; i++) {
      const a = r() * 6.28, d = i ? 1.2 + r() * 0.6 : 0, s = i ? 1.7 + r() * 0.6 : 2.6;
      ctx.color(`oklch(${0.46 + r() * 0.08} 0.12 ${128 + r() * 16})`);
      blob(ctx, Math.cos(a) * d, h + (i ? r() * 0.8 - 0.3 : 0.5), Math.sin(a) * d, s, s * 0.82, s, lo ? 0 : 1, 0.28, r() * 50);
    }
  }
}
export function collider(ctx) { if (ctx.params.kind === "bush") return null; cyl(ctx, 0, -0.5, 0, 0.45, 0.45, 4, 6, true, true); }
