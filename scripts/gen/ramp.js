// A steel jump ramp across the road: params { at:[x,z] foot of the lip, dir:[ux,uz] driving direction,
// w width, len run-up, h lip height, top flat deck length }. World coords (object at origin).
// The deck starts one road-lift above the ground so its foot sits ON the tarmac ribbon laid over the same
// polyline (scripts/gen/road-lines.js) instead of vanishing into it.
import { face } from "../lib/mesh.js";
const RIBBON = 0.055;
function build(ctx, col) {
  const { at, dir, w = 16, len = 8, h = 1.3, top = 1.8 } = ctx.params;
  const [ux, uz] = dir, nx = -uz, nz = ux, S = len + top;
  const prof = (s) => (s < len ? h * Math.pow(s / len, 1.4) : h);
  const P = (s, u, dy) => { const x = at[0] + ux * s + nx * u, z = at[1] + uz * s + nz * u; return [x, ctx.groundY(x, z) + dy, z]; };
  const top3 = (s, u) => P(s, u, prof(s) + RIBBON);
  const ss = []; const ns = col ? 6 : 10; for (let i = 0; i <= ns; i++) ss.push((len * i) / ns); ss.push(S);
  const us = []; const nu = Math.max(2, Math.round(w / 2)); for (let j = 0; j <= nu; j++) us.push(-w / 2 + (w * j) / nu);
  const below = (s, u) => P(s, u, -0.6);
  for (let i = 0; i < ss.length - 1; i++) for (let j = 0; j < us.length - 1; j++) {
    if (!col) {
      const flat = i === ss.length - 2;
      if (flat) { ctx.albedo(null); ctx.color(j % 2 ? "oklch(0.2 0.01 260)" : "oklch(0.85 0.17 90)"); ctx.roughness(0.6); }
      // no albedo: assets/textures/ holds nothing and never will, so the plate is honest flat steel
      else { ctx.albedo(null); ctx.color("oklch(0.93 0.005 250)"); ctx.metalness(0.6); ctx.roughness(0.45); }
    }
    const a = top3(ss[i], us[j]), b = top3(ss[i + 1], us[j]), c = top3(ss[i + 1], us[j + 1]), d = top3(ss[i], us[j + 1]);
    face(ctx, below((ss[i] + ss[i + 1]) / 2, (us[j] + us[j + 1]) / 2), [a, b, c, d]);
  }
  if (!col) { ctx.albedo(null); ctx.metalness(0); }
  // back face (hazard stripes) and sides
  for (let j = 0; j < us.length - 1; j++) {
    if (!col) ctx.color(j % 2 ? "oklch(0.85 0.17 90)" : "oklch(0.2 0.01 260)");
    face(ctx, P(S - 1, (us[j] + us[j + 1]) / 2, h / 2), [P(S, us[j], -0.6), P(S, us[j + 1], -0.6), top3(S, us[j + 1]), top3(S, us[j])]);
  }
  if (!col) ctx.color("oklch(0.45 0.02 250)");
  for (const side of [-1, 1]) {
    const u = (side * w) / 2;
    for (let i = 0; i < ss.length - 1; i++) {
      if (ss[i + 1] <= 0) continue;
      face(ctx, P((ss[i] + ss[i + 1]) / 2, 0, h * 0.2), [P(ss[i], u, -0.6), P(ss[i + 1], u, -0.6), top3(ss[i + 1], u), top3(ss[i], u)]);
    }
  }
  if (col) return;
  // yellow chevrons painted up the ramp face
  ctx.color("oklch(0.88 0.17 92)"); ctx.emissive("oklch(0.35 0.1 90)");
  for (const c of [-w / 3, 0, w / 3]) for (const s0 of [len * 0.25, len * 0.6]) {
    const Q = (s, u) => P(s, u, prof(s) + 0.03);
    const L = 0.9, W = 1.4, t = 0.45;
    face(ctx, P(s0, c, -2), [Q(s0, c - W), Q(s0 + L, c), Q(s0 + L + t, c), Q(s0 + t, c - W)]);
    face(ctx, P(s0, c, -2), [Q(s0, c + W), Q(s0 + t, c + W), Q(s0 + L + t, c), Q(s0 + L, c)]);
  }
  ctx.emissive(null);
}
export function geometry(ctx) { build(ctx, false); }
export function collider(ctx) { build(ctx, true); }
