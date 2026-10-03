// Item visuals, one scripted geometry by params.part: "box" (the floating ? crate), "missile" (the homing
// shell, nose toward -Z), "mine" (a squat spiked disc, red cap), "oil" (a glossy black puddle, seeded lobes).
import { box, beam, cyl, face, up } from "./lib/mesh.js";
// the ? glyph, 5x7 pixels, row 0 on top: a chunky arcade question mark
const Q = [".XXX.", "XX.XX", "...XX", "..XX.", "..X..", ".....", "..X.."];
function boxPart(ctx, S) {
  const h = S / 2, t = 0.17, px = S * 0.13, d = 0.12;
  ctx.color("oklch(0.5 0.17 258)"); ctx.emissive("oklch(0.34 0.16 258)"); ctx.roughness(0.3); ctx.metalness(0);
  box(ctx, 0, 0.06, 0, S - 0.12, S - 0.12, S - 0.12, 0, false);
  ctx.color("oklch(0.84 0.16 88)"); ctx.emissive("oklch(0.5 0.13 80)"); ctx.metalness(0.3); ctx.roughness(0.4);
  const c = [-h, h];
  for (const a of c) for (const b of c) {
    beam(ctx, [a, 0, b], [a, S, b], t);
    beam(ctx, [-h, a + h, b], [h, a + h, b], t);
    beam(ctx, [a, b + h, -h], [a, b + h, h], t);
  }
  // a big glowing ? standing proud of all four sides and the top, every LOD: it IS the pickup's read
  const cells = [];
  for (let r = 0; r < Q.length; r++) for (let col = 0; col < 5; col++) if (Q[r][col] === "X") cells.push([(col - 2) * px, (3 - r) * px]);
  const far = ctx.lod >= 4;
  const glyph = (dz) => {
    if (far) { // far: one lit quad per pixel on each side, no depth
      for (let k = 0; k < 4; k++) {
        const an = (k * Math.PI) / 2, cs = Math.cos(an), sn = Math.sin(an), z = h + 0.01;
        const P = (x, y) => [x * cs + z * sn, h + y, -x * sn + z * cs];
        for (const [x, y] of cells) face(ctx, [0, h, 0], [P(x - px / 2, y - px / 2), P(x + px / 2, y - px / 2), P(x + px / 2, y + px / 2), P(x - px / 2, y + px / 2)]);
      }
      const yt = S - 0.03, T = (x, z) => [x, yt, z];
      for (const [x, y] of cells) up(ctx, [T(x - px / 2, -y - px / 2), T(x + px / 2, -y - px / 2), T(x + px / 2, -y + px / 2), T(x - px / 2, -y + px / 2)]);
      return;
    }
    for (let k = 0; k < 4; k++) {
      const an = (k * Math.PI) / 2, cs = Math.cos(an), sn = Math.sin(an), z = h - 0.06 + dz;
      for (const [x, y] of cells) box(ctx, x * cs + z * sn, h + y - px / 2, -x * sn + z * cs, px, px, d, an, false);
    }
    for (const [x, y] of cells) box(ctx, x, S - 0.06 + dz, -y, px, d, px, 0, false);
  };
  ctx.color("oklch(0.28 0.08 262)"); ctx.emissive(null); ctx.metalness(0); ctx.roughness(0.6);
  if (ctx.lod <= 2) glyph(-0.02); // an ink shadow a hair behind, so the lit glyph reads with an edge on the blue
  ctx.color("oklch(0.97 0.12 95)"); ctx.emissive("oklch(0.93 0.17 92)"); ctx.roughness(0.3);
  glyph(0.035);
}
function tubeZ(ctx, z0, z1, r0, r1, n, y) {
  const ref = [0, y, (z0 + z1) / 2];
  for (let i = 0; i < n; i++) {
    const a0 = (i / n) * Math.PI * 2, a1 = ((i + 1) / n) * Math.PI * 2;
    const p = (a, r, z) => [Math.cos(a) * r, y + Math.sin(a) * r, z];
    if (r1 > 0) face(ctx, ref, [p(a0, r0, z0), p(a1, r0, z0), p(a1, r1, z1), p(a0, r1, z1)]);
    else face(ctx, ref, [p(a0, r0, z0), p(a1, r0, z0), [0, y, z1]]);
  }
}
function missile(ctx) {
  const y = 0.25;
  ctx.color("oklch(0.62 0.2 30)"); ctx.emissive("oklch(0.3 0.12 30)"); ctx.roughness(0.4); ctx.metalness(0.2);
  tubeZ(ctx, 0.55, -0.45, 0.2, 0.2, 10, y);
  ctx.color("oklch(0.9 0.03 90)"); ctx.emissive("oklch(0.5 0.05 90)");
  tubeZ(ctx, -0.45, -0.95, 0.2, 0, 10, y);
  ctx.color("oklch(0.84 0.16 88)"); ctx.emissive("oklch(0.4 0.1 85)");
  tubeZ(ctx, 0.05, -0.12, 0.215, 0.215, 10, y);
  ctx.color("oklch(0.25 0.02 260)"); ctx.emissive(null);
  for (let k = 0; k < 4; k++) {
    const a = (k * Math.PI) / 2 + Math.PI / 4, cs = Math.cos(a), sn = Math.sin(a);
    beam(ctx, [cs * 0.15, y + sn * 0.15, 0.55], [cs * 0.42, y + sn * 0.42, 0.62], 0.06);
  }
  ctx.color("oklch(0.2 0.01 260)");
  tubeZ(ctx, 0.55, 0.6, 0.2, 0.12, 10, y);
}
function mine(ctx) {
  ctx.color("oklch(0.3 0.05 255)"); ctx.roughness(0.5); ctx.metalness(0.5);
  cyl(ctx, 0, 0, 0, 0.62, 0.55, 0.16, 12, true, false);
  cyl(ctx, 0, 0.16, 0, 0.5, 0.26, 0.14, 12, true, false);
  ctx.color("oklch(0.75 0.13 85)"); ctx.metalness(0.6);
  for (let k = 0; k < 6; k++) { const a = (k * Math.PI) / 3, cs = Math.cos(a), sn = Math.sin(a); beam(ctx, [cs * 0.35, 0.2, sn * 0.35], [cs * 0.72, 0.26, sn * 0.72], 0.07); }
  ctx.color("oklch(0.62 0.24 28)"); ctx.emissive("oklch(0.55 0.22 28)"); ctx.metalness(0);
  cyl(ctx, 0, 0.3, 0, 0.12, 0.08, 0.08, 8, true, false);
}
function oil(ctx) {
  const R = ctx.params.r ?? 3.2, n = 18, y = 0.05;
  const rs = Array.from({ length: n }, (_, i) => R * (0.72 + 0.28 * Math.sin(i * 1.7 + ctx.random() * 3) * ctx.random() + 0.12 * ctx.random()));
  ctx.color("oklch(0.12 0.01 280)"); ctx.roughness(0.04); ctx.metalness(0.55);
  for (let i = 0; i < n; i++) {
    const a0 = (i / n) * Math.PI * 2, a1 = ((i + 1) / n) * Math.PI * 2, r0 = rs[i], r1 = rs[(i + 1) % n];
    up(ctx, [[0, y + 0.01, 0], [Math.cos(a0) * r0, y, Math.sin(a0) * r0], [Math.cos(a1) * r1, y, Math.sin(a1) * r1]]);
  }
  // an oily rainbow sheen, a few spots proud of the puddle
  for (const [hue, k] of [[300, 0.35], [200, 0.55], [140, 0.25]]) {
    const a = ctx.random() * 6.28, d = R * 0.3 * ctx.random(), cx = Math.cos(a) * d, cz = Math.sin(a) * d, r = R * k * 0.45;
    ctx.color(`oklch(0.3 0.08 ${hue})`);
    for (let i = 0; i < 8; i++) { const b0 = (i / 8) * 6.283, b1 = ((i + 1) / 8) * 6.283; up(ctx, [[cx, y + 0.02, cz], [cx + Math.cos(b0) * r, y + 0.015, cz + Math.sin(b0) * r], [cx + Math.cos(b1) * r, y + 0.015, cz + Math.sin(b1) * r]]); }
  }
}
export function geometry(ctx) {
  const part = ctx.params.part ?? "box";
  if (part === "missile") return missile(ctx);
  if (part === "mine") return mine(ctx);
  if (part === "oil") return oil(ctx);
  return boxPart(ctx, ctx.params.size ?? 1.5);
}
export function collider() { return null; }
