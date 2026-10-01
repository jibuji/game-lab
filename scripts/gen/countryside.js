// The Ironbelt countryside for one 128 m cell, merged into ONE mesh so hundreds of trees, hedgerows,
// fences and boulders cost a draw call or two. params.items: [[type, x, y, z, yawDeg, scale, variant], ...]
// in metres local to the object's feet (y = ground height the placer measured). Types:
// 0 pine · 1 oak · 2 bush · 3 hedgerow (8 m along local X) · 4 white post-and-rail fence (8 m) · 5 boulder.
// Red Rock Gully (the shortcut's dressing, rows laid from track.yml shortcuts[0]; local -Z faces the lane):
// 6 strata cliff (~7 m wide rust/ochre sandstone bands) · 7 scree fan · 8 rusted tank wreck (half sunk)
// 9 fuel-drum dump + hazard board · 10 sandstone arch spanning the lane (legs at x ±10.5, 12 m clear).
// Lane walls (laid 1-2 m past the road edge so the circuit runs down a lane, 8 m along local X, 1.6 m deep):
// 11 tall clipped hedge, 2.6 m · 12 dry-stone wall with a hedge riding its top, 2.4 m.
import { box, cyl, blob, hull8, face } from "../lib/mesh.js";

// Laptop-GPU budget (Iris Xe): only the faces a camera can meet. A trunk hides its cap inside the crown,
// a lane piece abuts its neighbours so its end faces are buried; an open box draws top + long sides (6 tris).
function stick(g, x, y0, z, r0, r1, h) { // a 4-sided tapered trunk / post, no caps: 8 tris
  const p = (i, r, y) => { const a = (i * Math.PI) / 2 + Math.PI / 4; return [x + Math.cos(a) * r, y, z + Math.sin(a) * r]; };
  for (let i = 0; i < 4; i++) face(g, [x, y0 + h / 2, z], [p(i, r0, y0), p(i + 1, r0, y0), p(i + 1, r1, y0 + h), p(i, r1, y0 + h)]);
}
function open(g, cx, y0, cz, sx, sy, sz, ends) { // box without bottom (and without ends unless asked)
  const hx = sx / 2, hz = sz / 2, y1 = y0 + sy, ref = [cx, y0 + sy / 2, cz];
  face(g, ref, [[cx - hx, y1, cz - hz], [cx + hx, y1, cz - hz], [cx + hx, y1, cz + hz], [cx - hx, y1, cz + hz]]);
  for (const s of [-1, 1]) face(g, ref, [[cx - hx, y0, cz + s * hz], [cx + hx, y0, cz + s * hz], [cx + hx, y1, cz + s * hz], [cx - hx, y1, cz + s * hz]]);
  if (ends) for (const s of [-1, 1]) face(g, ref, [[cx + s * hx, y0, cz - hz], [cx + s * hx, y0, cz + hz], [cx + s * hx, y1, cz + hz], [cx + s * hx, y1, cz - hz]]);
}

function xf(ctx, x, y, z, yawDeg, s) {
  const a = (yawDeg * Math.PI) / 180, c = Math.cos(a), sn = Math.sin(a);
  const t = (v) => { const out = []; for (let i = 0; i < v.length; i += 3) { const lx = v[i] * s, ly = v[i + 1] * s, lz = v[i + 2] * s; out.push(x + lx * c + lz * sn, y + ly, z - lx * sn + lz * c); } return out; };
  return { tri: (...v) => ctx.tri(...t(v)), quad: (...v) => ctx.quad(...t(v)), noise3d: (a, b, d) => ctx.noise3d(a, b, d) };
}
function rng(seed) { let s = seed | 0; return () => { s = (s + 0x6d2b79f5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

function pine(ctx, g, lod, r) {
  const h = 7 + r() * 4;
  ctx.color("oklch(0.44 0.06 55)");
  if (lod <= 4) stick(g, 0, -0.4, 0, 0.32, 0.18, h * 0.35);
  const tiers = lod <= 3 ? 3 : 2, n = lod <= 2 ? 5 : 4; // load budget: 5-sided tiers read the same from a tank
  for (let i = 0; i < tiers; i++) {
    const f = tiers === 1 ? 0 : i / tiers, y = h * (0.2 + f * 0.6), rad = (2.6 - f * 1.7) * (0.9 + r() * 0.2);
    ctx.color(`oklch(${0.44 + f * 0.07 + r() * 0.03} 0.1 ${148 + r() * 10})`);
    cyl(g, 0, y, 0, rad, 0, tiers === 1 ? h * 0.8 : h * 0.42, n, false, true);
  }
}
function oak(ctx, g, lod, r) {
  const h = 4.5 + r() * 2;
  ctx.color("oklch(0.44 0.06 55)");
  if (lod <= 4) stick(g, 0, -0.4, 0, 0.42, 0.28, h * 0.65);
  const n = lod <= 1 && r() < 0.4 ? 2 : 1; // one big crown; a side lobe on a few, up close only (load budget)
  for (let i = 0; i < n; i++) {
    const a = r() * 6.28, d = i ? 1.4 + r() * 0.5 : 0, s = i ? 2.0 + r() * 0.5 : 2.9;
    ctx.color(`oklch(${0.52 + r() * 0.08} 0.13 ${126 + r() * 16})`);
    blob(g, Math.cos(a) * d, h + (i ? r() * 0.8 - 0.2 : 0.5), Math.sin(a) * d, s, s * 0.82, s, 0, 0.25, r() * 50);
  }
}
function bush(ctx, g, lod, r) {
  const n = 1;
  for (let i = 0; i < n; i++) {
    const a = r() * 6.28, d = i ? 0.8 : 0, s = i ? 0.9 : 1.2;
    ctx.color(`oklch(${0.52 + r() * 0.08} 0.13 ${124 + r() * 18})`);
    blob(g, Math.cos(a) * d, s * 0.5, Math.sin(a) * d, s * 1.1, s * 0.8, s, 0, 0.3, r() * 50, -0.6);
  }
}
function hedge(ctx, g, lod, r) {
  ctx.color("oklch(0.5 0.12 138)");
  open(g, 0, -0.7, 0, 8, 1.9, 1.5, true);
  if (lod >= 4) return;
  const n = 1;
  for (let i = 0; i < n; i++) {
    ctx.color(`oklch(${0.53 + r() * 0.07} 0.13 ${130 + r() * 14})`);
    blob(g, -4 + (i + 0.5) * (8 / n), 1.25, 0, (8 / n) * 0.62, 0.55, 0.9, 0, 0.3, r() * 40, -0.5);
  }
  if (lod <= 1 && r() < 0.25) { // a hawthorn standing out of the row
    const x = (r() - 0.5) * 5;
    ctx.color("oklch(0.56 0.13 132)"); blob(g, x, 2.6, 0, 1.3, 1.1, 1.2, 0, 0.3, r() * 40);
  }
}
function fence(ctx, g, lod) {
  if (lod >= 5) return;
  ctx.color("oklch(0.94 0.01 90)");
  if (lod <= 3) for (let i = 0; i < 4; i++) stick(g, -4 + i * 2.667, -0.5, 0, 0.11, 0.11, 1.75); // the next panel's first post closes this one
  for (const y of lod <= 3 ? [0.5, 1.05] : [0.9]) open(g, 0, y - 0.07, 0.1, 8, 0.14, 0.06);
}
function boulder(ctx, g, lod, r) {
  ctx.color(`oklch(${0.62 + r() * 0.08} 0.015 ${240 + r() * 40})`);
  blob(g, 0, 0.35, 0, 0.9 + r() * 0.3, 0.6 + r() * 0.2, 0.85, lod <= 2 ? 1 : 0, 0.35, r() * 40);
}
// a pitch/roll about a local pivot, fed into the item's yaw transform
function tilt(g, px, py, pz, pitchDeg, rollDeg) {
  const p = (pitchDeg * Math.PI) / 180, r = (rollDeg * Math.PI) / 180, cp = Math.cos(p), sp = Math.sin(p), cr = Math.cos(r), sr = Math.sin(r);
  const t = (v) => { const o = []; for (let i = 0; i < v.length; i += 3) { let x = v[i] - px, y = v[i + 1] - py, z = v[i + 2] - pz; const y1 = y * cp - z * sp, z1 = y * sp + z * cp; o.push(px + x * cr - y1 * sr, py + x * sr + y1 * cr, pz + z1); } return o; };
  return { tri: (...v) => g.tri(...t(v)), quad: (...v) => g.quad(...t(v)), noise3d: g.noise3d };
}
const STRATA = ["oklch(0.98 0.1 68)", "oklch(0.88 0.15 44)", "oklch(1 0.05 88)", "oklch(0.8 0.16 34)", "oklch(0.94 0.12 56)"];
// a rock slab with jittered corners: a flat-sided, cut-looking stone
function slab(g, r, x0, x1, y0, y1, zf, zb, jit) {
  const j = () => (r() - 0.5) * jit;
  hull8(g, [[x0 + j(), y0, zf + j()], [x1 + j(), y0, zf + j()], [x1 + j(), y0, zb], [x0 + j(), y0, zb],
    [x0 + 0.3 + j(), y1, zf + 0.2 + j()], [x1 - 0.3 + j(), y1, zf + 0.2 + j()], [x1 - 0.3, y1, zb], [x0 + 0.3, y1, zb]], true);
}
function cliff(ctx, g, lod, r) {
  const w = 3.4 + r() * 1.2, top = 7 + r() * 3.5, L = lod <= 2 ? 6 : lod <= 3 ? 4 : 2, band = r() * 5;
  let y = 0;
  for (let k = 0; k < L; k++) {
    const h = k === L - 1 ? top - y : (top / L) * (0.7 + r() * 0.6), jut = (r() - 0.5) * 1.3 - k * 0.12;
    ctx.color(STRATA[Math.floor(band + k) % STRATA.length]);
    slab(g, r, -w - r() * 0.6, w + r() * 0.6, y, y + h, -1.6 + jut, 2.4, lod <= 2 ? 0.7 : 0);
    y += h;
  }
  if (lod <= 3) { ctx.color("oklch(0.88 0.17 132)"); slab(g, r, -w + 0.2, w - 0.2, top, top + 0.35, -1.1, 2.2, 0.4); } // grass lip
  if (lod <= 2) { ctx.color(STRATA[1]); const x = (r() - 0.5) * w; slab(g, r, x - 0.9, x + 0.9, top * 0.35, top * 0.9, -2.1, -0.6, 0.5); } // a buttress
}
function scree(ctx, g, lod, r) {
  const n = lod <= 2 ? 7 : lod <= 3 ? 4 : 2;
  for (let i = 0; i < n; i++) {
    const a = (r() - 0.5) * 2.4, d = r() * 2.6, x = Math.sin(a) * d, z = -Math.cos(a) * d + 0.6, s = 0.35 + r() * 0.8 * (1 - d / 3.5);
    ctx.color(r() < 0.5 ? STRATA[1] : `oklch(${0.72 + r() * 0.1} 0.05 60)`);
    slab(g, r, x - s, x + s, -0.25, -0.25 + s * (0.7 + r() * 0.5), z - s, z + s * (0.6 + r() * 0.5), s * 0.6);
  }
}
function wreck(ctx, g, lod, r) {
  const t = tilt(g, 0, 0, 0, 7, 14), rust = "oklch(0.47 0.1 42)", rust2 = "oklch(0.4 0.08 35)";
  ctx.color(rust); box(t, 0, -0.9, 0, 3.1, 1.7, 6);
  ctx.color(rust2); box(t, 0, 0.8, 0.5, 2.6, 0.5, 4.6);
  ctx.color("oklch(0.28 0.02 50)"); for (const sx of [-1, 1]) box(t, sx * 1.75, -0.9, 0, 0.55, 1.45, 5.8);
  ctx.color(rust); cyl(t, 0, 1.3, 0.2, 1.25, 1.05, 0.9, lod <= 3 ? 10 : 6, true);
  if (lod <= 3) {
    const b = tilt(t, 0, 1.7, -1, -16, 0); ctx.color(rust2); box(b, 0, 1.55, -3.3, 0.28, 0.28, 4.4);
    ctx.color("oklch(0.92 0.02 90)"); box(t, 1.56, 0.1, -1.2, 0.04, 0.9, 0.9); // a faded white panel on the flank
    ctx.color("oklch(0.8 0.17 70)"); box(t, -1.6, 0.35, 1.6, 0.05, 0.25, 2.2); // a scrap of hazard paint
  }
}
function drums(ctx, g, lod, r) {
  const n = lod <= 2 ? 5 : 3, seg = lod <= 3 ? 10 : 6;
  for (let i = 0; i < n; i++) {
    const x = (i % 3) * 0.95 - 0.95 + (r() - 0.5) * 0.2, z = Math.floor(i / 3) * 0.95 + (r() - 0.5) * 0.2;
    ctx.color(i % 2 ? "oklch(0.55 0.19 28)" : "oklch(0.8 0.17 75)");
    cyl(g, x, 0, z, 0.42, 0.42, 1.25, seg, true);
    if (lod <= 2) { ctx.color("oklch(0.25 0.01 260)"); cyl(g, x, 0.4, z, 0.44, 0.44, 0.1, seg, false); }
  }
  ctx.color("oklch(0.55 0.19 28)"); cyl(tilt(g, 1.8, 0.42, 0.6, 0, 90), 1.8, 0, 0.6, 0.42, 0.42, 1.25, seg, true); // one rolled over
  // hazard board on two posts: amber / ink stripes, the gate's colours
  ctx.color("oklch(0.44 0.06 55)"); for (const sx of [-1, 1]) box(g, sx * 1.3 - 0.4, -0.4, 2.1, 0.16, 2.9, 0.16);
  const k = lod <= 3 ? 8 : 2, bw = 3 / k;
  for (let i = 0; i < k; i++) { ctx.color(i % 2 ? "oklch(0.2 0.01 260)" : "oklch(0.82 0.17 72)"); box(g, -1.9 + bw * (i + 0.5), 1.4, 2.0, bw, 0.9, 0.08); }
}
function arch(ctx, g, lod, r) {
  for (const sx of [-1, 1]) { // legs: stacked strata, buried in the walls
    let y = -2;
    for (let k = 0; k < 5; k++) { const h = 1.8 + r() * 0.4; ctx.color(STRATA[k % 5]); slab(g, r, sx * 10.5 - 2.4, sx * 10.5 + 2.4, y, y + h, -2.3 + (r() - 0.5) * 0.6, 2.3, 0.5); y += h; }
  }
  const N = lod <= 2 ? 12 : lod <= 3 ? 8 : 5;
  for (let i = 0; i < N; i++) { // the span: an elliptical vault of chunky voussoirs
    const a0 = Math.PI * (i / N), a1 = Math.PI * ((i + 1) / N);
    const P = (a, rr, ry, z) => [Math.cos(a) * rr, 6.5 + Math.sin(a) * ry, z];
    ctx.color(STRATA[(i + 2) % 5]);
    const zf = -2.1 + (r() - 0.5) * 0.4;
    hull8(g, [P(a0, 10.5, 5.6, zf), P(a1, 10.5, 5.6, zf), P(a1, 10.5, 5.6, 2.1), P(a0, 10.5, 5.6, 2.1),
      P(a0, 13.3, 8.6, zf), P(a1, 13.3, 8.6, zf), P(a1, 13.3, 8.6, 2.1), P(a0, 13.3, 8.6, 2.1)]);
  }
  if (lod <= 3) { ctx.color("oklch(0.88 0.17 132)"); box(g, 0, 15.1, 0, 5, 0.3, 3.6); }
}
function crowns(ctx, g, lod, r, y, rz) {
  if (lod >= 3) return; // mid-distance the flat top reads the same: crowns only up close
  const n = 1;
  for (let i = 0; i < n; i++) {
    ctx.color(`oklch(${0.47 + r() * 0.07} 0.12 ${132 + r() * 14})`);
    blob(g, -4 + (i + 0.5) * (8 / n), y, (r() - 0.5) * 0.2, (8 / n) * 0.58, 0.42, rz, 0, 0.3, r() * 40, -0.4);
  }
}
function laneHedge(ctx, g, lod, r) {
  ctx.color(`oklch(${0.4 + r() * 0.05} 0.11 ${136 + r() * 8})`);
  open(g, 0, -0.6, 0, 8.1, 2.8, 1.6);
  crowns(ctx, g, lod, r, 2.2, 0.85);
}
function laneWall(ctx, g, lod, r) {
  ctx.color(`oklch(${0.64 + r() * 0.05} 0.02 ${65 + r() * 20})`);
  open(g, 0, -0.6, 0, 8.1, 1.75, 1.7);
  if (lod <= 2) { ctx.color("oklch(0.56 0.02 60)"); open(g, 0, 1.15, 0, 8.1, 0.2, 1.8); } // one coping course over the stones
  ctx.color(`oklch(${0.43 + r() * 0.05} 0.11 ${134 + r() * 8})`);
  open(g, 0, 1.35, 0, 8.1, 0.75, 1.3);
  crowns(ctx, g, lod, r, 2.05, 0.7);
}
const DRAW = [pine, oak, bush, hedge, fence, boulder, cliff, scree, wreck, drums, arch, laneHedge, laneWall];
const ROCK = new Set([5, 6, 7, 10]); // wear the rock picture

export function geometry(ctx) {
  const items = ctx.params.items ?? [], lod = ctx.lod <= 1 ? 1 : Math.min(5, ctx.lod + 2); // a merged cell spans 128 m: step down two levels early (laptop GPU budget)
  ctx.roughness(0.92);
  // boulders last: they alone wear the rock picture (a second material, still one draw)
  for (const pass of [0, 1]) {
    if (pass === 1) { ctx.albedo("assets/textures/terrain-rock-realistic-albedo.png"); }
    items.forEach(([t, x, y, z, yaw, s, v], i) => {
      if (ROCK.has(t) !== (pass === 1)) return;
      if (lod >= 5 && t === 2) return;
      const r = rng((v ?? 1) * 7919 + i * 104729 + Math.round(x * 13 + z * 7));
      DRAW[t](ctx, xf(ctx, x, y, z, yaw, s), lod, r);
    });
  }
  ctx.albedo(null);
}
export function collider(ctx) {
  for (const [t, x, y, z, yaw, s] of ctx.params.items ?? []) {
    const g = xf(ctx, x, y, z, yaw, s);
    if (t === 0 || t === 1) box(g, 0, -0.5, 0, 0.8, 4.5, 0.8);
    else if (t === 3) box(g, 0, -0.7, 0, 8, 2.4, 1.5);
    else if (t === 4) box(g, 0, -0.5, 0, 8, 1.7, 0.3);
    else if (t === 5) box(g, 0, -0.3, 0, 1.7, 1.2, 1.6);
    else if (t === 6) box(g, 0, 0, 0.4, 7.4, 8, 4);
    else if (t === 8) box(g, 0, -0.9, 0, 4.2, 2.8, 6.2);
    else if (t === 9) box(g, 0, 0, 0.6, 3.6, 1.3, 2.6);
    else if (t === 11 || t === 12) box(g, 0, -0.6, 0, 8.1, 3, 1.6);
    else if (t === 10) for (const sx of [-1, 1]) box(g, sx * 10.5, -2, 0, 4.8, 10, 4.6);
  }
}
