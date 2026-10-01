// The main grandstand: seven stepped rows full of a chunky toy crowd, a back wall, a sloped roof on
// posts. Modelled facing -Z (the road), origin at the front-centre of its footing; params.len along X.
import { box, face } from "../lib/mesh.js";
const ROWS = 7, TREAD = 0.95, RISE = 0.5, FRONT = 1.3;
const SHIRTS = ["#2a3a5a", "#4a6fa5", "#f2c14e", "#d9483b", "#7fb069", "#f4f1e8", "#8fb8de", "#c46a2b"];
export function geometry(ctx) {
  const { len = 40 } = ctx.params, hl = len / 2;
  const back = ROWS * TREAD;
  // concrete terracing
  ctx.albedo("assets/textures/weathered-concrete-panel.png"); ctx.color("oklch(0.93 0.01 250)"); ctx.roughness(0.9);
  box(ctx, 0, -1.5, 0.4, len, FRONT + 1.5, 0.8);
  for (let r = 0; r < ROWS; r++) box(ctx, 0, -1.5, 0.8 + r * TREAD + TREAD / 2, len, FRONT + 1.5 + (r + 1) * RISE, TREAD);
  box(ctx, 0, -1.5, back + 1.0, len + 0.6, FRONT + 1.5 + ROWS * RISE + 3.2, 0.4);
  for (const s of [-1, 1]) box(ctx, s * (hl + 0.15), -1.5, back / 2 + 0.6, 0.3, FRONT + 1.5 + ROWS * RISE + 0.6, back + 1.2);
  ctx.albedo(null);
  // seats: blue and gold bands
  for (let r = 0; r < ROWS; r++) {
    ctx.color(r % 2 ? "#f2c14e" : "#4a6fa5"); ctx.roughness(0.5);
    const y = FRONT + (r + 1) * RISE, z = 0.8 + r * TREAD + TREAD * 0.62;
    box(ctx, 0, y, z, len - 0.4, 0.22, 0.34);
  }
  // front railing
  ctx.color("oklch(0.9 0.01 250)"); ctx.metalness(0.5); ctx.roughness(0.4);
  box(ctx, 0, FRONT + 0.95, 0.12, len, 0.07, 0.07);
  if (ctx.lod <= 3) for (let x = -hl; x <= hl; x += 2) box(ctx, x, FRONT, 0.12, 0.06, 1.0, 0.06);
  ctx.metalness(0);
  // the crowd: a body and a head per seat, gaps for the aisles
  if (ctx.lod <= 3) for (let r = 0; r < ROWS; r++) {
    const y = FRONT + (r + 1) * RISE + 0.2, z = 0.8 + r * TREAD + TREAD * 0.55;
    for (let x = -hl + 0.6; x < hl - 0.4; x += 0.72) {
      const aisle = Math.abs(((x + hl) % 10) - 5) < 0.6;
      if (aisle || ctx.random() < 0.16) continue;
      const jx = x + (ctx.random() - 0.5) * 0.15, cheer = ctx.random() < 0.18;
      ctx.color(SHIRTS[Math.floor(ctx.random() * SHIRTS.length)]); ctx.roughness(0.8);
      box(ctx, jx, y, z, 0.44, 0.58, 0.3);
      if (cheer && ctx.lod <= 2) { box(ctx, jx - 0.26, y + 0.45, z, 0.1, 0.5, 0.1); box(ctx, jx + 0.26, y + 0.45, z, 0.1, 0.5, 0.1); }
      ctx.color(["#f1c9a5", "#c98e63", "#8a5a3c", "#e8b48c"][Math.floor(ctx.random() * 4)]);
      box(ctx, jx, y + 0.6, z, 0.26, 0.28, 0.26);
      if (ctx.random() < 0.35) { ctx.color(SHIRTS[Math.floor(ctx.random() * SHIRTS.length)]); box(ctx, jx, y + 0.86, z, 0.3, 0.08, 0.3); }
    }
  }
  // roof on posts: high at the back, overhanging the front
  const yb = FRONT + ROWS * RISE + 4.4, yf = yb - 1.3, zf = -1.4, zb = back + 1.2;
  ctx.color("oklch(0.3 0.03 260)"); ctx.metalness(0.4); ctx.roughness(0.5);
  for (let x = -hl + 0.3; x <= hl; x += len / 4) {
    box(ctx, x, FRONT, zf + 0.9, 0.3, yf - FRONT + 0.4, 0.3);
    box(ctx, x, FRONT + ROWS * RISE, zb - 0.1, 0.3, yb - FRONT - ROWS * RISE, 0.3);
  }
  const t = 0.25;
  ctx.color("#2a3a5a"); ctx.metalness(0.3);
  const P = (x, y, z) => [x, y, z];
  const roof = [P(-hl - 1, yf, zf), P(hl + 1, yf, zf), P(hl + 1, yb, zb + 0.4), P(-hl - 1, yb, zb + 0.4)];
  const ref = [0, (yf + yb) / 2 - 3, (zf + zb) / 2];
  face(ctx, ref, roof);
  face(ctx, [0, 99, 0], roof.map(([x, y, z]) => [x, y - t, z]));
  // fascia stripe
  ctx.color("#f2c14e"); ctx.metalness(0);
  box(ctx, 0, yf - 0.75, zf - 0.05, len + 2, 0.75, 0.12, 0, false);
}
export function collider(ctx) {
  const { len = 40 } = ctx.params;
  box(ctx, 0, -1.5, 0.4, len, FRONT + 1.5, 0.8, 0, false);
  for (let r = 0; r < ROWS; r++) box(ctx, 0, -1.5, 0.8 + r * TREAD + TREAD / 2, len, FRONT + 1.5 + (r + 1) * RISE, TREAD, 0, false);
  box(ctx, 0, -1.5, ROWS * TREAD + 1.0, len + 0.6, FRONT + 1.5 + ROWS * RISE + 3.2, 0.4, 0, false);
}
