// A terraced row of town houses and shops fronting High Street. params.b = [{ c:[x,z] facade centre,
// t:[tx,tz] along the street, n:[nx,nz] away from the road, w, d, f floors, shop, gable, wi, ri, ai }]
// in world metres (the row object stands at the origin). Collider: one closed block per house.
import { face, hull8 } from "../lib/mesh.js";
const WALL = ["#f4f1e8", "#e9dcc0", "#dfe6ea", "#f2e0b8", "#e6d3b3", "#f0d2c0", "#d6e2cc", "#e8c29a", "#c9d6e6"];
const ROOF = ["#9a3b2e", "#7a3226", "#4a4540", "#2a3a5a", "#5b4a3f", "#8a4a32"];
const TRIM = ["#d9483b", "#2a3a5a", "#3f7a4a", "#c8902e", "#4a6fa5", "#6a2e3a"];
const FH = 3.0, PL = 0.35;
function frame(ctx, b) {
  const [cx, cz] = b.c, [tx, tz] = b.t, [nx, nz] = b.n;
  const g = ctx.groundY(cx, cz);
  const P = (u, y, v) => [cx + tx * u + nx * v, g + y, cz + tz * u + nz * v];
  const lb = (u0, u1, y0, y1, v0, v1, skip = true) => hull8(ctx, [P(u0, y0, v0), P(u1, y0, v0), P(u1, y0, v1), P(u0, y0, v1), P(u0, y1, v0), P(u1, y1, v0), P(u1, y1, v1), P(u0, y1, v1)], skip);
  return { g, P, lb };
}
export function geometry(ctx) {
  for (const b of ctx.params.b ?? []) house(ctx, b);
}
function house(ctx, b) {
  const { P, lb } = frame(ctx, b);
  const w = b.w, d = b.d, hw = w / 2, H = PL + b.f * FH, lod = ctx.lod;
  const wall = WALL[b.wi % WALL.length], roof = ROOF[b.ri % ROOF.length], trim = TRIM[b.ai % TRIM.length];
  // footing + plinth
  ctx.albedo("assets/textures/rough-grey-granite-blocks.png"); ctx.color("oklch(0.9 0.01 80)"); ctx.roughness(0.9);
  lb(-hw - 0.05, hw + 0.05, -3, PL + 0.25, -0.08, d + 0.05);
  // walls
  ctx.albedo("assets/textures/limewash-plaster.png"); ctx.color(wall); ctx.roughness(0.92);
  lb(-hw, hw, PL, H, 0, d);
  // roof
  ctx.albedo("assets/textures/clay-roof-tiles-rows.png"); ctx.color(roof); ctx.roughness(0.8);
  const rh = b.gable ? w * 0.5 : d * 0.45, ov = 0.45;
  if (!b.gable) {
    const ridge = [P(-hw - 0.2, H + rh, d / 2), P(hw + 0.2, H + rh, d / 2)];
    const ref = P(0, H + rh * 0.3, d / 2);
    face(ctx, ref, [P(-hw - 0.2, H - ov * 0.9, -ov), P(hw + 0.2, H - ov * 0.9, -ov), ridge[1], ridge[0]]);
    face(ctx, ref, [P(-hw - 0.2, H - ov * 0.9, d + ov), P(hw + 0.2, H - ov * 0.9, d + ov), ridge[1], ridge[0]]);
    ctx.albedo("assets/textures/limewash-plaster.png"); ctx.color(wall);
    for (const s of [-1, 1]) face(ctx, P(0, H + 0.1, d / 2), [P(s * hw, H, 0), P(s * hw, H, d), P(s * hw, H + rh * (1 - 0.2 / (d / 2 + 0.2)), d / 2)]);
  } else {
    const ridge = [P(0, H + rh, -ov), P(0, H + rh, d + 0.2)];
    const ref = P(0, H + rh * 0.3, d / 2);
    face(ctx, ref, [P(-hw - ov, H - ov * 0.9, -ov), P(-hw - ov, H - ov * 0.9, d + 0.2), ridge[1], ridge[0]]);
    face(ctx, ref, [P(hw + ov, H - ov * 0.9, -ov), P(hw + ov, H - ov * 0.9, d + 0.2), ridge[1], ridge[0]]);
    ctx.albedo("assets/textures/limewash-plaster.png"); ctx.color(wall);
    face(ctx, P(0, H + 0.1, d / 2), [P(-hw, H, 0), P(hw, H, 0), P(0, H + rh * 0.92, 0)]);
    face(ctx, P(0, H + 0.1, d / 2), [P(-hw, H, d), P(hw, H, d), P(0, H + rh * 0.92, d)]);
    if (lod <= 3) { ctx.albedo(null); ctx.color("#2a3440"); lb(-0.35, 0.35, H + rh * 0.3, H + rh * 0.3 + 0.9, -0.03, 0.02); }
  }
  ctx.albedo(null);
  if (lod >= 4) return;
  // chimney
  ctx.albedo("assets/textures/red-brick-wall-weathered.png"); ctx.color("oklch(0.92 0.02 40)");
  const chu = (b.wi % 2 ? -1 : 1) * (hw - 0.9);
  lb(chu - 0.4, chu + 0.4, H, H + (b.gable ? rh * 0.6 : rh) + 1.1, d * 0.5 - 0.35, d * 0.5 + 0.35);
  ctx.albedo(null);
  // cornice + string course
  ctx.color("oklch(0.93 0.015 85)"); ctx.roughness(0.7);
  lb(-hw - 0.06, hw + 0.06, H - 0.28, H, -0.22, d * 0.2);
  if (lod <= 2) for (let k = 1; k < b.f; k++) lb(-hw, hw, PL + k * FH - 0.12, PL + k * FH + 0.06, -0.1, 0.1);
  // upper windows
  const nw = Math.max(2, Math.floor(w / 2.3));
  for (let k = 1; k < b.f; k++) {
    const y0 = PL + k * FH + 0.85;
    for (let i = 0; i < nw; i++) {
      const u = -hw + (w / nw) * (i + 0.5);
      win(ctx, lb, u, y0, 0.95, 1.45, trim, lod);
    }
  }
  // ground floor
  const gy = PL;
  if (b.shop) {
    ctx.color(trim); ctx.roughness(0.5);
    lb(-hw + 0.3, hw - 0.3, gy + 2.85, gy + 3.5, -0.16, 0.02); // fascia
    lb(-hw + 0.3, hw - 0.3, gy, gy + 0.55, -0.1, 0.02); // stallriser
    lb(-hw + 0.3, -hw + 0.5, gy, gy + 2.85, -0.1, 0.02); lb(hw - 0.5, hw - 0.3, gy, gy + 2.85, -0.1, 0.02);
    ctx.color("oklch(0.35 0.04 240)"); ctx.metalness(0.2); ctx.roughness(0.08); ctx.emissive("oklch(0.35 0.04 70)");
    lb(-hw + 0.5, hw - 1.6, gy + 0.55, gy + 2.85, -0.04, 0.01);
    ctx.emissive(null); ctx.metalness(0);
    ctx.color("oklch(0.3 0.06 40)"); lb(hw - 1.5, hw - 0.5, gy, gy + 2.5, -0.05, 0.01); // door
    // striped awning
    const aw = Math.max(1, Math.round((w - 0.6) / 0.6));
    for (let i = 0; i < aw; i++) {
      const u0 = -hw + 0.3 + ((w - 0.6) / aw) * i, u1 = u0 + (w - 0.6) / aw;
      ctx.color(i % 2 ? "oklch(0.96 0.01 90)" : trim); ctx.roughness(0.9);
      const ref = P((u0 + u1) / 2, gy + 3.4, 0.5);
      face(ctx, ref, [P(u0, gy + 2.8, 0), P(u1, gy + 2.8, 0), P(u1, gy + 2.25, -1.5), P(u0, gy + 2.25, -1.5)]);
      if (lod <= 2) face(ctx, P((u0 + u1) / 2, gy + 2, 0), [P(u0, gy + 2.25, -1.5), P(u1, gy + 2.25, -1.5), P(u1, gy + 1.95, -1.5), P(u0, gy + 1.95, -1.5)]);
    }
  } else {
    ctx.color(trim); ctx.roughness(0.6);
    lb(-0.6, 0.6, gy, gy + 2.3, -0.06, 0.01);
    ctx.color("oklch(0.9 0.02 85)"); lb(-0.8, 0.8, gy + 2.3, gy + 2.5, -0.1, 0.01);
    lb(-0.9, 0.9, 0, gy, -0.5, 0); // step
    for (const u of [-hw / 2 - 0.3, hw / 2 + 0.3]) if (Math.abs(u) + 0.5 < hw) win(ctx, lb, u, gy + 0.9, 0.95, 1.4, trim, lod);
  }
}
function win(ctx, lb, u, y0, ww, wh, trim, lod) {
  ctx.color("oklch(0.95 0.01 90)"); ctx.roughness(0.6);
  if (lod <= 2) { lb(u - ww / 2 - 0.1, u + ww / 2 + 0.1, y0 - 0.1, y0 + wh + 0.1, -0.06, 0.01); lb(u - ww / 2 - 0.15, u + ww / 2 + 0.15, y0 - 0.18, y0 - 0.08, -0.16, 0.01); }
  ctx.color("oklch(0.3 0.04 240)"); ctx.roughness(0.08); ctx.metalness(0.3);
  lb(u - ww / 2, u + ww / 2, y0, y0 + wh, -0.08, 0.01);
  ctx.metalness(0);
  if (lod <= 2) { ctx.color(trim); ctx.roughness(0.7); for (const s of [-1, 1]) lb(u + s * (ww / 2 + 0.12), u + s * (ww / 2 + 0.55), y0, y0 + wh, -0.07, 0.01); }
}
export function collider(ctx) {
  for (const b of ctx.params.b ?? []) {
    const { lb } = frame(ctx, b);
    lb(-b.w / 2, b.w / 2, -2, PL + b.f * FH + 1, 0, b.d, false);
  }
}
