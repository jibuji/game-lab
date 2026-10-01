// Farmstead pieces for the Ironbelt countryside. params.kind: "barn" | "silo" | "bales" | "shed" |
// "stall" | "tractor" | "stead". params.seed picks the paint and the roof, so five farmsteads in one
// valley are five different farms rather than the same one stamped five times.
// Origin mid-footprint at ground level, front (door) on the -Z face. Footings run below ground for slopes.
import { box, face, cyl, beam } from "../lib/mesh.js";
const TRIM = "oklch(0.95 0.01 90)";
// what a farm is painted, as a small set: galvanised, cream, oxide red, barn green, slate
const WALLC = ["oklch(0.62 0.02 70)", "oklch(0.86 0.02 80)", "oklch(0.50 0.17 28)", "oklch(0.45 0.07 150)", "oklch(0.72 0.02 60)"];
const ROOFC = ["oklch(0.5 0.04 245)", "oklch(0.28 0.03 250)", "oklch(0.42 0.09 45)", "oklch(0.34 0.05 30)", "oklch(0.58 0.03 240)"];
const SILOC = ["oklch(0.78 0.02 240)", "oklch(0.88 0.015 95)", "oklch(0.6 0.05 200)", "oklch(0.72 0.03 230)"];
function rng(seed) { let s = (seed | 0) + 977; return () => { s = (s + 0x6d2b79f5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
function gable(ctx, w, d, top, rh, ov, color) {
  // ridge along Z; two slopes crossing the wall plane and hanging below it as eaves
  ctx.color(color);
  const z0 = -d / 2 - ov, z1 = d / 2 + ov, xe = w / 2 + ov, ye = top - ov * (rh / (w / 2)), yr = top + rh;
  for (const s of [-1, 1]) {
    face(ctx, [0, top, 0], [[s * xe, ye, z0], [s * xe, ye, z1], [0, yr, z1], [0, yr, z0]]);
    face(ctx, [0, top - 0.3, 0], [[s * xe, ye - 0.15, z0], [s * xe, ye - 0.15, z1], [0, yr - 0.15, z1], [0, yr - 0.15, z0]]);
  }
  return { yr, ye };
}
function barn(ctx, lod, P) {
  const w = 11, d = 15, h = 5;
  ctx.roughness(0.85);
  ctx.color("oklch(0.62 0.02 70)"); box(ctx, 0, -2, 0, w + 0.4, 2.4, d + 0.4);
  ctx.color(P.wall); box(ctx, 0, 0.4, 0, w, h - 0.4, d);
  const rh = 3.6;
  // gable ends
  for (const s of [-1, 1]) face(ctx, [0, h, 0], [[-w / 2, h, s * d / 2], [w / 2, h, s * d / 2], [0, h + rh, s * d / 2]]);
  ctx.roughness(0.5); ctx.metalness(0.3);
  gable(ctx, w, d, h, rh, 0.6, P.roof);
  ctx.metalness(0); ctx.roughness(0.8);
  // a brick chimney and a roof vent: two pieces of punctuation that make a roof read as a roof from 80 m
  ctx.albedo("assets/textures/red-brick-wall-weathered.png"); ctx.color("oklch(0.9 0.02 40)");
  box(ctx, -w / 2 + 1.4, h + 0.6, d / 6, 0.9, rh + 1.6, 0.9);
  ctx.albedo(null);
  ctx.color("oklch(0.3 0.02 250)"); ctx.metalness(0.4); ctx.roughness(0.5);
  box(ctx, w / 2 - 1.6, h + rh - 0.2, -d / 4, 0.7, 0.7, 0.7);
  ctx.metalness(0); ctx.roughness(0.85);
  if (lod >= 4) return;
  // white corner boards, eave trim and the big cross-braced doors on both gable ends
  ctx.color(TRIM);
  for (const [x, z] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) box(ctx, x * (w / 2 + 0.02), 0.4, z * (d / 2 + 0.02), 0.3, h - 0.4, 0.3);
  for (const s of [-1, 1]) {
    const z = s * (d / 2 + 0.06);
    ctx.color("oklch(0.44 0.15 28)"); box(ctx, 0, 0.4, z, 4.4, 3.9, 0.1);
    ctx.color(TRIM);
    box(ctx, 0, 4.2, z, 4.8, 0.2, 0.16); box(ctx, -2.3, 0.4, z, 0.2, 3.9, 0.16); box(ctx, 2.3, 0.4, z, 0.2, 3.9, 0.16); box(ctx, 0, 0.4, z, 0.14, 3.9, 0.16);
    if (lod <= 2) {
      beam(ctx, [-2.2, 0.5, z + s * 0.05], [-0.1, 4.1, z + s * 0.05], 0.14); beam(ctx, [2.2, 0.5, z + s * 0.05], [0.1, 4.1, z + s * 0.05], 0.14);
      beam(ctx, [-2.2, 4.1, z + s * 0.05], [-0.1, 0.5, z + s * 0.05], 0.14); beam(ctx, [2.2, 4.1, z + s * 0.05], [0.1, 0.5, z + s * 0.05], 0.14);
      // hay loft door
      ctx.color("oklch(0.44 0.15 28)"); box(ctx, 0, 5.3, z, 1.6, 1.4, 0.1);
      ctx.color(TRIM); box(ctx, 0, 5.2, z + s * 0.03, 1.9, 0.14, 0.14); box(ctx, 0, 6.7, z + s * 0.03, 1.9, 0.14, 0.14);
    }
  }
  if (lod <= 2) { // side windows
    for (const sx of [-1, 1]) for (const z of [-4.5, 0, 4.5]) {
      ctx.color(TRIM); box(ctx, sx * (w / 2 + 0.04), 2.3, z, 0.08, 1.3, 1.5);
      ctx.color("oklch(0.3 0.04 240)"); box(ctx, sx * (w / 2 + 0.07), 2.45, z, 0.06, 1.0, 1.2);
    }
  }
}
function silo(ctx, lod, P) {
  const n = lod >= 4 ? 8 : lod >= 3 ? 10 : 12, r = 2.6, h = 13;
  ctx.roughness(0.45); ctx.metalness(0.5);
  ctx.color(P.silo); cyl(ctx, 0, -1.5, 0, r, r, h + 1.5, n);
  ctx.color("oklch(0.7 0.02 240)"); cyl(ctx, 0, h, 0, r * 1.02, 0.4, 2.4, n, true);
  if (lod <= 3) {
    ctx.color("oklch(0.62 0.03 240)");
    if (lod <= 2) for (let y = 1.5; y < h; y += 2.4) cyl(ctx, 0, y, 0, r + 0.05, r + 0.05, 0.18, n, false); // bands: sides only, the top hides against the wall
    ctx.metalness(0); ctx.color("oklch(0.5 0.17 28)"); cyl(ctx, 0, h + 2.3, 0, 0.5, 0.2, 0.6, 6);
    ctx.color("oklch(0.35 0.02 240)"); // the ladder cage
    box(ctx, -0.3, 0, -r - 0.15, 0.08, h, 0.08); box(ctx, 0.3, 0, -r - 0.15, 0.08, h, 0.08);
    if (lod <= 1) for (let y = 0.4; y < h; y += 1.2) box(ctx, 0, y, -r - 0.15, 0.6, 0.05, 0.05);
  }
  ctx.metalness(0);
}
function bale(ctx, x, z, yaw, lod) {
  // a round bale lying on its side, axis along local X turned by yaw
  const n = lod >= 4 ? 6 : 8, R = 0.75, L = 1.3, c = Math.cos(yaw), s = Math.sin(yaw);
  const P = (u, a, rr) => { const ly = R + Math.sin(a) * rr, lz = Math.cos(a) * rr; return [x + u * c + lz * s, ly, z - u * s + lz * c]; };
  const ref = [x, R, z];
  for (let i = 0; i < n; i++) {
    const a0 = (i / n) * 6.283, a1 = ((i + 1) / n) * 6.283;
    ctx.color(`oklch(${0.78 + (i % 2) * 0.03} 0.12 85)`);
    face(ctx, ref, [P(-L / 2, a0, R), P(L / 2, a0, R), P(L / 2, a1, R), P(-L / 2, a1, R)]);
    ctx.color("oklch(0.72 0.1 80)");
    face(ctx, ref, [P(-L / 2, a0, R), P(-L / 2, a1, R), P(-L / 2, 0, 0)]);
    face(ctx, ref, [P(L / 2, a0, R), P(L / 2, a1, R), P(L / 2, 0, 0)]);
  }
}
function bales(ctx, lod) {
  const r = ctx.random;
  const spots = [[0, 0], [1.6, 0.3], [-1.5, 0.6], [0.4, 2.2], [3.5, -1.2], [-3.2, -1.8]];
  for (const [x, z] of spots) bale(ctx, x, z, r() * 3.14, lod);
  // a square-bale stack
  if (lod <= 3) for (let i = 0; i < 3; i++) for (let j = 0; j < 3 - i; j++) { ctx.color(`oklch(${0.8 + r() * 0.05} 0.11 88)`); box(ctx, -1 + j * 1.25 + i * 0.6, i * 0.5, -3.4, 1.2, 0.5, 0.6); }
}
function shed(ctx, lod) {
  const w = 6, d = 4.5, h = 2.8;
  ctx.roughness(0.9);
  ctx.color("oklch(0.55 0.05 60)"); box(ctx, 0, -1.5, 0, w, h + 1.5, d);
  ctx.color("oklch(0.35 0.03 60)"); box(ctx, -0.8, 0, -d / 2 - 0.03, 2.2, 2.2, 0.06);
  gable(ctx, w, d, h, 1.2, 0.35, "oklch(0.45 0.02 240)");
  for (const s of [-1, 1]) { ctx.color("oklch(0.55 0.05 60)"); face(ctx, [0, h, 0], [[-w / 2, h, s * d / 2], [w / 2, h, s * d / 2], [0, h + 1.2, s * d / 2]]); }
}
// A market stall: four posts, a striped awning and a counter of crates. Race days have a paddock full
// of these, and the reference straight has a row of them behind the fence.
const STALL_STRIPE = ["#d9483b", "#f4f1e8", "#3a5f9e", "#f2c14e", "#4f8f52"];
function stall(ctx, lod) {
  const { w = 3.2, d = 2.4, h = 2.3, stripe = 0 } = ctx.params;
  ctx.roughness(0.85);
  // the frame: four posts and a counter board
  ctx.color("#6b4a2a");
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) box(ctx, sx * (w / 2 - 0.12), -0.4, sz * (d / 2 - 0.12), 0.14, h + 0.5, 0.14);
  ctx.color("#8a5a3f"); box(ctx, 0, h - 0.95, -d / 2 + 0.1, w, 0.12, 0.7);
  ctx.color("#f4f1e8"); box(ctx, 0, 0.4, 0, w - 0.1, 0.9, d - 0.3);
  // the awning: alternating stripes, sloping to the front, the thing that reads at 80 m
  const n = Math.max(4, Math.round(w / 0.5));
  for (let i = 0; i < n; i++) {
    const u0 = -w / 2 + (i * w) / n, u1 = -w / 2 + ((i + 1) * w) / n;
    ctx.color(STALL_STRIPE[(i + stripe) % STALL_STRIPE.length]);
    face(ctx, [0, h - 0.2, 0], [[u0, h, d / 2], [u1, h, d / 2], [u1, h + 0.55, -d / 2], [u0, h + 0.55, -d / 2]]);
    if (lod <= 2) face(ctx, [0, h - 0.2, 0], [[u0, h + 0.55, -d / 2], [u1, h + 0.55, -d / 2], [u1, h, d / 2], [u0, h, d / 2]]);
  }
  ctx.color(STALL_STRIPE[(stripe + 2) % STALL_STRIPE.length]); box(ctx, 0, h + 0.5, -d / 2 - 0.02, w + 0.1, 0.2, 0.08, 0, false);
  if (lod <= 3) { // crates and a barrel on the counter, so it is a stall and not a tent
    ctx.color("#8a5a3f");
    box(ctx, -w / 4, h - 0.88, -d / 2 + 0.35, 0.5, 0.3, 0.4);
    box(ctx, w / 5, h - 0.88, -d / 2 + 0.3, 0.45, 0.3, 0.45);
    ctx.color("#4f8f52"); box(ctx, w / 5 - 0.02, h - 0.68, -d / 2 + 0.3, 0.4, 0.1, 0.4);
  }
}
function tractor(ctx, lod) {
  // a chunky toy tractor, bonnet to -Z
  const n = lod >= 4 ? 6 : 8;
  ctx.roughness(0.6);
  ctx.color("oklch(0.55 0.16 145)"); box(ctx, 0, 0.9, -0.6, 1.2, 0.9, 2.2);
  box(ctx, 0, 0.9, 0.9, 1.4, 0.6, 1.2);
  ctx.color("oklch(0.92 0.12 95)"); box(ctx, 0, 1.5, 0.9, 1.3, 1.5, 1.1);
  ctx.color("oklch(0.3 0.05 240)"); box(ctx, 0, 2.0, 0.33, 1.1, 0.8, 0.04);
  ctx.color("oklch(0.25 0.01 0)"); cyl(ctx, 0.3, 1.8, -1.2, 0.07, 0.07, 1.0, 5);
  const wheel = (x, z, R, W) => {
    const P = (a, rr, dx) => [x + dx, R + Math.sin(a) * rr, z + Math.cos(a) * rr], ref = [x, R, z];
    for (let i = 0; i < n; i++) {
      const a0 = (i / n) * 6.283, a1 = ((i + 1) / n) * 6.283;
      ctx.color("oklch(0.22 0.01 0)");
      face(ctx, ref, [P(a0, R, -W / 2), P(a0, R, W / 2), P(a1, R, W / 2), P(a1, R, -W / 2)]);
      for (const s of [-1, 1]) { ctx.color("oklch(0.9 0.14 95)"); face(ctx, ref, [P(a0, R * 0.6, s * W / 2), P(a1, R * 0.6, s * W / 2), P(0, 0, s * W / 2)]); ctx.color("oklch(0.22 0.01 0)"); face(ctx, ref, [P(a0, R, s * W / 2), P(a1, R, s * W / 2), P(a1, R * 0.6, s * W / 2), P(a0, R * 0.6, s * W / 2)]); }
    }
  };
  for (const s of [-1, 1]) { wheel(s * 1.0, 0.9, 0.85, 0.55); wheel(s * 0.8, -1.2, 0.5, 0.35); }
}
// a whole farmstead in one mesh: each piece drawn through a moved frame
function at(ctx, x, z, yawDeg) {
  const a = (yawDeg * Math.PI) / 180, c = Math.cos(a), sn = Math.sin(a);
  const t = (v) => { const o = []; for (let i = 0; i < v.length; i += 3) o.push(x + v[i] * c + v[i + 2] * sn, v[i + 1], z - v[i] * sn + v[i + 2] * c); return o; };
  return new Proxy(ctx, { get: (o, k) => k === "tri" ? (...v) => o.tri(...t(v)) : k === "quad" ? (...v) => o.quad(...t(v)) : typeof o[k] === "function" ? o[k].bind(o) : o[k] });
}
const STEAD = [[barn, 0, 0, 0], [silo, 10, -5, 0], [silo, 10, 1.5, 0], [shed, -11, -3, 90], [shed, -12, 9, 180], [bales, -6, -17, 20], [tractor, 5, -12, 35]];
export function geometry(ctx) {
  const { kind = "barn" } = ctx.params, lod = ctx.lod;
  // the seed the placer gave the farmstead picks its paint: five farms in one valley are five farms
  const R = rng(ctx.params.seed ?? 1);
  const P = { wall: WALLC[Math.floor(R() * WALLC.length)], roof: ROOFC[Math.floor(R() * ROOFC.length)], silo: SILOC[Math.floor(R() * SILOC.length)] };
  if (kind === "stead") { for (const [fn, x, z, y] of STEAD) if (lod <= 3 || fn === barn || fn === silo) fn(at(ctx, x, z, y), lod, P); ctx.metalness(0); return; }
  if (kind === "barn") barn(ctx, lod, P);
  else if (kind === "silo") silo(ctx, lod, P);
  else if (kind === "bales") bales(ctx, lod);
  else if (kind === "shed") shed(ctx, lod);
  else if (kind === "stall") stall(ctx, lod);
  else tractor(ctx, lod);
}
export function collider(ctx) {
  const { kind = "barn" } = ctx.params;
  if (kind === "stead") { box(ctx, 0, -1, 0, 11, 9.6, 15); cyl(ctx, 10, -1, -5, 2.6, 2.6, 16, 8, true, true); cyl(ctx, 10, -1, 1.5, 2.6, 2.6, 16, 8, true, true); box(ctx, -11, -1, -3, 4.5, 5, 6); box(ctx, -12, -1, 9, 6, 5, 4.5); return; }
  if (kind === "barn") box(ctx, 0, -1, 0, 11, 9.6, 15);
  else if (kind === "silo") cyl(ctx, 0, -1, 0, 2.6, 2.6, 16, 8, true, true);
  else if (kind === "bales") box(ctx, 0, 0, -0.5, 5, 1.5, 5);
  else if (kind === "shed") box(ctx, 0, -1, 0, 6, 5, 4.5);
  else if (kind === "stall") box(ctx, 0, -0.2, 0, 3.4, 2.6, 2.6);
  else box(ctx, 0, 0, 0, 2.2, 2.8, 3.8);
}
