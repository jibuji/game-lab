// A stone-and-steel road bridge over the circuit: two rusticated stone piers outside the barriers, a
// riveted girder deck with railings and a sponsor board on each face. Origin: road centre at ground,
// the road runs along local Z, the span along X. params.span = pier centre to pier centre.
import { box, beam } from "../lib/mesh.js";
export function geometry(ctx) {
  const { span = 32, clear = 6.8, deckW = 4.2 } = ctx.params, hs = span / 2, D = clear, T = 1.1;
  // piers: stone courses, a capstone
  ctx.albedo("assets/textures/rough-cut-granite-blocks.png"); ctx.color("oklch(0.93 0.01 80)"); ctx.roughness(0.9);
  for (const s of [-1, 1]) {
    const x = s * hs;
    box(ctx, x, -3, 0, 2.6, D + 3, deckW + 1.4);
    if (ctx.lod <= 3) for (let y = 0.8; y < D; y += 1.2) box(ctx, x, y, 0, 2.75, 0.14, deckW + 1.55, 0, false);
    box(ctx, x, D - 0.1, 0, 3.0, 0.5, deckW + 1.8, 0, false);
  }
  ctx.albedo(null);
  // girder deck
  ctx.color("oklch(0.5 0.09 250)"); ctx.metalness(0.5); ctx.roughness(0.45);
  box(ctx, 0, D, 0, span + 3, T, deckW, 0, false);
  if (ctx.lod <= 3) {
    ctx.color("oklch(0.42 0.08 250)");
    for (const z of [-deckW / 2 - 0.05, deckW / 2 + 0.05]) {
      for (let x = -hs; x <= hs + 0.01; x += 2) beam(ctx, [x, D + 0.05, z], [x, D + T - 0.05, z], 0.07);
    }
  }
  // railings
  ctx.color("oklch(0.9 0.01 250)"); ctx.metalness(0.6); ctx.roughness(0.4);
  for (const z of [-deckW / 2 + 0.1, deckW / 2 - 0.1]) {
    beam(ctx, [-hs - 1.4, D + T + 1.0, z], [hs + 1.4, D + T + 1.0, z], 0.07);
    if (ctx.lod <= 3) {
      beam(ctx, [-hs - 1.4, D + T + 0.5, z], [hs + 1.4, D + T + 0.5, z], 0.05);
      for (let x = -hs - 1.4; x <= hs + 1.41; x += 1.6) beam(ctx, [x, D + T, z], [x, D + T + 1.05, z], 0.05);
    }
  }
  // sponsor boards hung under the deck, both faces
  ctx.metalness(0);
  for (const z of [-deckW / 2 - 0.12, deckW / 2 + 0.12]) {
    ctx.color("oklch(0.84 0.15 88)"); ctx.roughness(0.6);
    box(ctx, 0, D - 0.9, z, 14, 1.0, 0.08, 0, false);
    ctx.color("oklch(0.3 0.06 260)");
    for (const sx of [-1, 1]) box(ctx, sx * 7.3, D - 0.95, z, 0.5, 1.1, 0.12, 0, false);
  }
}
export function collider(ctx) {
  const { span = 32, clear = 6.8, deckW = 4.2 } = ctx.params, hs = span / 2;
  for (const s of [-1, 1]) box(ctx, s * hs, -3, 0, 2.6, clear + 3, deckW + 1.4, 0, false);
  box(ctx, 0, clear, 0, span + 3, 1.1, deckW, 0, false);
}
