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

// THE WOOD, as a palette rather than a formula. A jittered oklch per crown is what made this cell cost
// 180-odd draw groups: every crown was its own material, and the renderer had to quantise colour to
// 1/64 a channel to cope. Four named greens per species cost four groups and still read as a wood,
// because the variety a player reads at 60 m is WHICH green, not how many shades of it there are.
const PINE = ["oklch(0.34 0.09 154)", "oklch(0.40 0.10 150)", "oklch(0.46 0.11 146)", "oklch(0.29 0.08 156)"];
const OAK = ["oklch(0.50 0.13 128)", "oklch(0.57 0.14 122)", "oklch(0.44 0.11 136)", "oklch(0.62 0.13 118)"];
const POPLAR = ["oklch(0.47 0.12 138)", "oklch(0.54 0.13 132)"];
const BUSH = ["oklch(0.44 0.12 134)", "oklch(0.51 0.13 128)", "oklch(0.38 0.10 140)"];
const HEDGE = ["oklch(0.46 0.13 140)", "oklch(0.53 0.14 134)", "oklch(0.40 0.11 146)"];
const TRUNK = "oklch(0.42 0.06 55)";
const STONE = ["oklch(0.64 0.015 245)", "oklch(0.71 0.015 255)"];
const g = (pal, r) => pal[Math.min(pal.length - 1, Math.floor((r < 0 ? r + 1 : r) * pal.length))];

// A conifer: a tapered trunk and three or four skirts of needles, the height varying tree to tree.
function pine(ctx, c, lod, r, s) {
  const h = (7 + r() * 4) * s;
  ctx.color(TRUNK);
  if (lod <= 4) stick(c, 0, -0.4, 0, 0.32, 0.18, h * 0.35);
  const tiers = lod <= 3 ? 3 : 2, n = lod <= 2 ? 5 : 4; // load budget: 5-sided tiers read the same from a tank
  for (let i = 0; i < tiers; i++) {
    const f = i / tiers, y = h * (0.2 + f * 0.6), rad = (2.6 - f * 1.7) * (0.9 + r() * 0.2);
    ctx.color(g(PINE, r() * 0.5 + f * 0.5));   // the top of a conifer is always the lighter green
    cyl(c, 0, y, 0, rad, 0, h * 0.42, n, false, true);
  }
}
// A broadleaf: a short trunk and two or three overlapping crowns, wide and lumpy — the round-canopy
// tree the reference lines its verges with, and the half of a wood that is not conifer.
function oak(ctx, c, lod, r, s) {
  const h = (4.5 + r() * 2.4) * s;
  ctx.color(TRUNK);
  if (lod <= 4) stick(c, 0, -0.4, 0, 0.44, 0.3, h * 0.62);
  const n = lod <= 1 && r() < 0.5 ? 3 : lod <= 2 ? 2 : 1; // more lobes up close: a crown, not a ball
  for (let i = 0; i < n; i++) {
    const a = r() * 6.28, d = i ? 1.3 + r() * 0.7 : 0, sz = (i ? 1.9 + r() * 0.6 : 3.1) * s;
    ctx.color(g(OAK, r()));
    blob(c, Math.cos(a) * d, h + (i ? r() * 0.9 - 0.2 : 0.5) * s, Math.sin(a) * d, sz, sz * 0.84, sz, 0, 0.26, r() * 50);
  }
}
// A poplar: tall, narrow and dark — the tree that breaks a line of round canopies.
function poplar(ctx, c, lod, r, s) {
  const h = (10 + r() * 3) * s;
  ctx.color(TRUNK);
  if (lod <= 4) stick(c, 0, -0.4, 0, 0.28, 0.16, h * 0.3);
  for (let i = 0; i < (lod <= 2 ? 3 : 2); i++) {
    const f = i / (lod <= 2 ? 3 : 2);
    ctx.color(g(POPLAR, r()));
    blob(c, 0, h * (0.42 + f * 0.5), 0, 1.5 * (1 - f * 0.45) * s, h * 0.22, 1.5 * (1 - f * 0.45) * s, 0, 0.2, r() * 50);
  }
}
function bushItem(ctx, c, lod, r, s) {
  const n = lod <= 2 && r() < 0.5 ? 2 : 1;
  for (let i = 0; i < n; i++) {
    const a = r() * 6.28, d = i ? 0.9 : 0, sz = (i ? 1.0 : 1.35) * s;
    ctx.color(g(BUSH, r()));
    blob(c, Math.cos(a) * d, sz * 0.5, Math.sin(a) * d, sz * 1.1, sz * 0.8, sz, 0, 0.3, r() * 50, -0.6);
  }
}
function hedge(ctx, c, lod, r) {
  // a clipped hedge is a wall with a lumpy top and a shadowed face: draw the wall, then four crowns
  // along it, and the band stops being a band
  ctx.color(g(HEDGE, 0.2));
  open(c, 0, -0.7, 0, 8, 1.9, 1.5, true);
  if (lod >= 4) return;
  const n = lod <= 1 ? 5 : 3;
  for (let i = 0; i < n; i++) {
    ctx.color(g(HEDGE, 0.45 + r() * 0.5));
    blob(c, -4 + (i + 0.5) * (8 / n), 1.35, (r() - 0.5) * 0.2, (8 / n) * 0.68, 0.62, 0.92, 0, 0.34, r() * 40, -0.5);
  }
  if (lod <= 2 && r() < 0.5) { // a hawthorn standing out of the row
    const x = (r() - 0.5) * 5;
    ctx.color(g(HEDGE, 0.05)); blob(c, x, 2.7, 0, 1.35, 1.15, 1.25, 0, 0.32, r() * 40);
  }
}
function fence(ctx, g, lod) {
  if (lod >= 5) return;
  ctx.color("oklch(0.94 0.01 90)");
  if (lod <= 3) for (let i = 0; i < 4; i++) stick(g, -4 + i * 2.667, -0.5, 0, 0.11, 0.11, 1.75); // the next panel's first post closes this one
  for (const y of lod <= 3 ? [0.5, 1.05] : [0.9]) open(g, 0, y - 0.07, 0.1, 8, 0.14, 0.06);
}
function boulder(ctx, c, lod, r) {
  ctx.color(g(STONE, r()));
  blob(c, 0, 0.35, 0, 0.9 + r() * 0.3, 0.6 + r() * 0.2, 0.85, lod <= 2 ? 1 : 0, 0.35, r() * 40);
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
function crowns(ctx, c, lod, r, y, rz) {
  if (lod >= 3) return; // mid-distance the flat top reads the same: crowns only up close
  const n = lod <= 1 ? 5 : 3;
  for (let i = 0; i < n; i++) {
    ctx.color(g(HEDGE, 0.4 + r() * 0.55));
    blob(c, -4 + (i + 0.5) * (8 / n), y, (r() - 0.5) * 0.25, (8 / n) * 0.62, 0.5, rz, 0, 0.32, r() * 40, -0.4);
  }
}
function laneHedge(ctx, c, lod, r) {
  ctx.color(g(HEDGE, 0.3 + r() * 0.2));
  open(c, 0, -0.6, 0, 8.1, 2.4, 1.6);
  crowns(ctx, c, lod, r, 1.9, 0.9);
}
function laneWall(ctx, c, lod, r) {
  ctx.color(g(STONE, r() * 0.5 + 0.35));
  open(c, 0, -0.6, 0, 8.1, 1.75, 1.7);
  if (lod <= 2) { ctx.color("oklch(0.56 0.02 60)"); open(c, 0, 1.15, 0, 8.1, 0.2, 1.8); } // one coping course over the stones
  ctx.color(g(HEDGE, 0.2 + r() * 0.25));
  open(c, 0, 1.35, 0, 8.1, 0.75, 1.3);
  crowns(ctx, c, lod, r, 2.05, 0.7);
}
const DRAW = [pine, oak, bushItem, hedge, fence, boulder, cliff, scree, wreck, drums, arch, laneHedge, laneWall, poplar];
const ROCK = new Set([5, 6, 7, 10]); // wear the rock picture
const TREE = new Set([0, 1, 2, 13]);

// A scenery item's y is the ground height the PLACER measured, baked into the scene cell. The terrain is
// tuned after a cell is written, and nothing ever told the cell: 921 of this circuit's 1,636 countryside
// items — 56% — ended up more than a metre from the ground they stand on, up to fifteen metres out. Most
// of that lands below the horizon and nobody sees it, but the ones that land above show as whole trees and
// rocks hanging in the sky with clear air under them, and that is what breaks the skyline against the
// reference. So the ground is sampled where the item actually is, exactly as tree.js and hedge.js do, and
// the baked number is only kept where it is doing structural work: the gully's cliffs, scree, wreck, drum
// dump and the arch spanning the lane, whose two legs are 21 m apart and cannot both sit on one sample.
const STRUCTURAL = new Set([6, 7, 8, 9, 10]);
function groundOf(ctx, ox, oz) {
  const gy0 = ctx.groundY(ox, oz);
  return {
    feet: gy0,
    at: (t, lx, lz, baked) => (STRUCTURAL.has(t) || !Number.isFinite(baked) ? baked : ctx.groundY(ox + lx, oz + lz) - gy0),
  };
}

export function geometry(ctx) {
  const items = ctx.params.items ?? [], lod = ctx.lod <= 1 ? 1 : Math.min(5, ctx.lod + 2); // a merged cell spans 128 m: step down two levels early (laptop GPU budget)
  // items are local to the cell; ox/oz is where the cell stands in the world, so one noise field can
  // decide a stand that runs across a cell boundary instead of restarting at every one of them
  const OX = ctx.params.ox ?? 0, OZ = ctx.params.oz ?? 0;
  const { feet, at } = groundOf(ctx, OX, OZ);
  ctx.roughness(0.92);
  // boulders last: they alone wear the rock picture (a second material, still one draw)
  for (const pass of [0, 1]) {
    if (pass === 1) { ctx.albedo("assets/textures/terrain-rock-realistic-albedo.png"); }
    items.forEach(([t0, x, y, z, yaw, s, v], i) => {
      if (ROCK.has(t0) !== (pass === 1)) return;
      if (lod >= 5 && t0 === 2) return;
      const r = rng((v ?? 1) * 7919 + i * 104729 + Math.round(x * 13 + z * 7));
      let t = t0, h = 1;
      // WHICH species grows here is not the placer's per-tree choice: it is a stand. A field of
      // identical cones is what this used to look like, and the reference lines its verges with tall
      // conifers AND round canopies side by side. One coarse noise field decides the stand, the
      // authored type only decides the mixed ground between two stands, and poplars and low bushes
      // come up where a stand thins out — which is where a clearing reads as a clearing.
      if (TREE.has(t0)) {
        const clump = ctx.noise3d((OX + x) / 52 + 11.3, 0.5, (OZ + z) / 52 - 4.1);
        if (t0 !== 2) {
          if (clump > 0.2) t = r() < 0.76 ? 0 : 13;
          else if (clump < -0.18) t = 1;
          else if (r() < 0.16) t = 13;
          else if (r() < 0.32) t = 2;
        } else if (clump > 0.4) t = r() < 0.5 ? 2 : 1;
        h = 0.72 + r() * 0.62;                                        // and no two trees the same height
      }
      DRAW[t](ctx, xf(ctx, x, at(t0, x, z, y), z, yaw, s * h), lod, r, s * h);
    });
  }
  ctx.albedo(null);
}
export function collider(ctx) {
  const OX = ctx.params.ox ?? 0, OZ = ctx.params.oz ?? 0;
  const { at } = groundOf(ctx, OX, OZ);
  for (const [t, x, y, z, yaw, s] of ctx.params.items ?? []) {
    const g = xf(ctx, x, at(t, x, z, y), z, yaw, s);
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
