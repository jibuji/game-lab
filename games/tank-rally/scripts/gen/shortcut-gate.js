// The gully's SHORTCUT gate: two hazard-striped pylons either side of the gravel lane, a banner beam
// across at params.clear m, amber beacons on top, and ground chevrons on the gravel leading in. The
// -Z face greets the racer; origin the lane centre on the ground. Words ride the object's ui.
// Repeated boxes are collected colour by colour, so the gate is a handful of draw calls, not one per band.
import { box, beam, cyl, up } from "../lib/mesh.js";

export function geometry(ctx) {
  const { span = 6.2, clear = 5.4 } = ctx.params, lod = ctx.lod;
  const ink = [], amber = [], glow = [], beacons = [], rails = [], chev = [];
  for (const sx of [-1, 1]) {
    const x = sx * span, g = ctx.groundY(x, 0), top = clear + 1.6;
    ink.push([x, g - 0.6, 0, 1.3, 0.9, 1.3]);
    const n = lod >= 4 ? 3 : 9, y0 = g + 0.3, bh = (top - y0) / n;
    for (let i = 0; i < n; i++) {
      const h = i === n - 1 ? top - (y0 + i * bh) : bh;
      (i % 2 ? ink : amber).push([x, y0 + i * bh, 0, 0.8, h, 0.8, i > 0]);
    }
    beacons.push([x, top, 0, 0.3, 0.26, 0.4, lod >= 4 ? 6 : 12]);
  }
  ink.push([0, clear, 0, span * 2 + 0.8, 1.5, 0.5, false]);
  glow.push([0, clear + 0.12, 0, span * 2 - 0.2, 1.26, 0.56, false]);
  if (lod <= 3) for (const sx of [-1, 1]) rails.push([sx * span, clear + 1.5, 0, sx * (span - 2.2), clear + 1.5, 0]);
  // painted chevrons on the gravel before the gate, tips pointing +Z: into the gully
  if (lod <= 2) {
    for (let k = 0; k < 3; k++) {
      const z0 = -4 - k * 5, hw = 2.6, t = 0.7;
      const P = (x, z) => [x, ctx.groundY(x, z) + 0.075, z];
      chev.push([P(-hw, z0 - 1.6), P(-hw + t, z0 - 1.6), P(t * 0.5, z0), P(-t * 0.5, z0)]);
      chev.push([P(hw - t, z0 - 1.6), P(hw, z0 - 1.6), P(t * 0.5, z0), P(-t * 0.5, z0)]);
    }
  }
  ctx.metalness(0);
  ctx.color("oklch(0.20 0.012 260)"); ctx.roughness(0.62);
  for (const b of ink) box(ctx, b[0], b[1], b[2], b[3], b[4], b[5], 0, b[6]);
  ctx.color("oklch(0.80 0.17 70)"); ctx.roughness(0.62);
  for (const b of amber) box(ctx, b[0], b[1], b[2], b[3], b[4], b[5], 0, b[6]);
  ctx.color("oklch(0.84 0.18 72)"); ctx.emissive("oklch(0.34 0.10 75)");
  for (const b of glow) box(ctx, b[0], b[1], b[2], b[3], b[4], b[5], 0, b[6]);
  ctx.emissive(null);
  ctx.color("oklch(0.88 0.19 72)"); ctx.emissive("oklch(0.88 0.19 72)");
  for (const b of beacons) cyl(ctx, b[0], b[1], b[2], b[3], b[4], b[5], b[6], true);
  ctx.emissive(null);
  if (rails.length) { ctx.color("oklch(0.9 0.01 260)"); ctx.metalness(0.5); for (const r of rails) beam(ctx, [r[0], r[1], r[2]], [r[3], r[4], r[5]], 0.1); ctx.metalness(0); }
  if (chev.length) { ctx.color("oklch(0.95 0.02 90)"); ctx.roughness(0.7); for (const c of chev) up(ctx, c); }
}
export function collider(ctx) {
  const { span = 6.2, clear = 5.4 } = ctx.params;
  // the box tops out where geometry() tops the pylon stripes: top = clear + 1.6 above the ground
  const top = clear + 1.6;
  for (const sx of [-1, 1]) box(ctx, sx * span, ctx.groundY(sx * span, 0) - 0.6, 0, 0.9, top + 0.6, 0.9, 0, false);
}