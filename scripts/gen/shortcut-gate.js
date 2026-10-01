// The gully's SHORTCUT gate: two hazard-striped pylons either side of the gravel lane, a banner beam
// across at params.clear m, amber beacons on top, and ground chevrons on the gravel leading in. The
// -Z face greets the racer; origin the lane centre on the ground. Words ride the object's ui.
import { box, beam, cyl, up } from "../lib/mesh.js";
export function geometry(ctx) {
  const { span = 6.2, clear = 5.4 } = ctx.params, lod = ctx.lod;
  for (const sx of [-1, 1]) {
    const x = sx * span, g = ctx.groundY(x, 0);
    ctx.color("oklch(0.6 0.01 260)"); ctx.roughness(0.9); ctx.metalness(0);
    box(ctx, x, g - 0.6, 0, 1.3, 0.9, 1.3);
    // hazard stripes: alternating amber / ink bands up the pylon
    const top = clear + 1.6, n = lod >= 4 ? 3 : 9, bh = (top - (g + 0.3)) / n;
    for (let i = 0; i < n; i++) {
      ctx.color(i % 2 ? "oklch(0.2 0.01 260)" : "oklch(0.8 0.17 70)");
      box(ctx, x, g + 0.3 + i * bh, 0, 0.8, bh, 0.8, 0, i > 0);
    }
    // beacon
    ctx.color("oklch(0.85 0.18 70)"); ctx.emissive(2.4, 1.2, 0.2);
    cyl(ctx, x, top, 0, 0.3, 0.26, 0.4, lod >= 4 ? 6 : 12, true);
    ctx.emissive(null);
  }
  // banner beam: ink frame with an amber face both sides (the ui prints on it)
  ctx.color("oklch(0.2 0.01 260)"); ctx.roughness(0.6);
  box(ctx, 0, clear, 0, span * 2 + 0.8, 1.5, 0.5, 0, false);
  ctx.color("oklch(0.82 0.17 75)"); ctx.emissive("oklch(0.3 0.08 75)");
  box(ctx, 0, clear + 0.12, 0, span * 2 - 0.2, 1.26, 0.56, 0, false);
  ctx.emissive(null);
  if (lod <= 3) {
    ctx.color("oklch(0.9 0.01 260)"); ctx.metalness(0.5);
    for (const sx of [-1, 1]) beam(ctx, [sx * span, clear + 1.5, 0], [sx * (span - 2.2), clear + 1.5, 0], 0.1);
    ctx.metalness(0);
  }
  // painted chevrons on the gravel before the gate, tips pointing +Z: into the gully
  if (lod <= 2) {
    ctx.color("oklch(0.95 0.02 90)"); ctx.roughness(0.7);
    for (let k = 0; k < 3; k++) {
      const z0 = -4 - k * 5, hw = 2.6, t = 0.7;
      const P = (x, z) => [x, ctx.groundY(x, z) + 0.05, z];
      up(ctx, [P(-hw, z0 - 1.6), P(-hw + t, z0 - 1.6), P(t * 0.5, z0), P(-t * 0.5, z0)]);
      up(ctx, [P(hw - t, z0 - 1.6), P(hw, z0 - 1.6), P(t * 0.5, z0), P(-t * 0.5, z0)]);
    }
  }
}
export function collider(ctx) {
  const { span = 6.2 } = ctx.params;
  for (const sx of [-1, 1]) box(ctx, sx * span, ctx.groundY(sx * span, 0) - 0.6, 0, 0.9, 9, 0.9, 0, false);
}
