// Post-and-rail paddock fence, white-painted, reading bright against the grass from the chase cam.
// Origin at the run's centre, length along local X; posts sunk so slopes keep them planted. params.len.
import { box, beam } from "../lib/mesh.js";
export function geometry(ctx) {
  const { len = 8, paint = "oklch(0.93 0.01 90)" } = ctx.params, lod = ctx.lod;
  const posts = Math.max(2, Math.round(len / 2) + 1);
  ctx.roughness(0.8);
  ctx.color(paint);
  for (let i = 0; i < posts; i++) {
    const x = -len / 2 + (i * len) / (posts - 1);
    box(ctx, x, -0.5, 0, 0.16, 1.75, 0.16);
    if (lod <= 2) { ctx.color("oklch(0.85 0.01 90)"); box(ctx, x, 1.25, 0, 0.2, 0.05, 0.2); ctx.color(paint); }
  }
  const rails = lod >= 4 ? [0.85] : [0.45, 0.85, 1.15];
  for (const y of rails) box(ctx, 0, y - 0.07, 0.1, len, 0.14, 0.06);
  if (lod <= 2) { // a diagonal brace in each bay's second panel
    ctx.color("oklch(0.88 0.01 90)");
    for (let i = 1; i < posts - 1; i += 2) {
      const x0 = -len / 2 + (i * len) / (posts - 1), x1 = -len / 2 + ((i + 1) * len) / (posts - 1);
      beam(ctx, [x0, 0.4, -0.08], [x1, 1.1, -0.08], 0.07);
    }
  }
}
export function collider(ctx) {
  const { len = 8 } = ctx.params;
  box(ctx, 0, -0.5, 0, len, 1.7, 0.3);
}
