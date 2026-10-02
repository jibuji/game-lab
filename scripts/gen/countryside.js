// The Ironbelt countryside for one 128 m cell, merged into ONE mesh so hundreds of trees, hedgerows,
// fences and boulders cost a draw call or two. params.items: [[type, x, y, z, yawDeg, scale, variant], ...]
// in metres local to the object's feet (y = ground height the placer measured). Types:
// 0 pine · 1 oak · 2 bush · 3 hedgerow (8 m along local X) · 4 white post-and-rail fence (8 m) · 5 boulder.
// Red Rock Gully (the shortcut's dressing; local -Z faces the lane, and every row is placed from the
// lane's own half-width out of track.yml — see GULLY_REACH below):
// 6 strata cliff (a wall of horizontal beds cut from the one formation below, ~8 m wide) · 7 scree fan ·
// 8 rusted tank wreck (half sunk) · 9 fuel-drum dump + hazard board · 10 sandstone arch spanning the lane
// (legs 4.8 m thick, clear opening the lane's half-width plus 4.1 m, so the arch is 21 m across the lane at
// today's 14 m). The beds are keyed to WORLD height, so the banding runs continuously from one wall of the
// cutting to the other and on over the arch.
// Lane walls (laid 1-2 m past the road edge so the circuit runs down a lane, 8 m along local X, 1.6 m deep):
// 11 tall clipped hedge, 2.6 m · 12 dry-stone wall with a hedge riding its top, 2.4 m.
import { box, cyl, blob, hull8, face } from "../lib/mesh.js";
import T from "../lib/data/track.yml";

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
  // `base` is the WORLD height this item's local 0 stands at. The gully's rock is cut at world heights — a
  // bed is a line at one height across the whole cutting — so a generator that draws beds has to know where
  // its own floor is in the world, and that is the number, not a property of the frame it draws into.
  return { tri: (...v) => ctx.tri(...t(v)), quad: (...v) => ctx.quad(...t(v)), noise3d: (a, b, d) => ctx.noise3d(a, b, d), base: y };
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
// ---- RED ROCK: ONE FORMATION, CUT IN HORIZONTAL BEDS -------------------------------------------------
// A cutting is not a stack of coloured boxes. It is one formation sawed through by horizontal beds, and the
// thing that makes sandstone read as sandstone is that a bed is a LINE you can follow right across the
// cutting — the same bed at the same height on the far wall as on the near one. So the beds below are a table
// keyed to WORLD height, not to each cliff's own frame, and every wall in the gully is cut from that one.
//
// The colours are solved, not picked. A parsed colour in this tree is handed to three.js as a LINEAR albedo
// (renderer.js builds a THREE.Color straight out of parseColor's sRGB, with no conversion), the frame is
// rendered into the grade composer's half-float target where three.js applies NEITHER tone mapping nor an
// sRGB encode, and scripts/look-default.js grades it in linear before anything is encoded. The number in the
// file therefore bears little relation to the number on screen, and the palette this replaces ran L 0.80-1.00
// — which is white — in five near-neutral steps: the sunlit face of its palest bed measured (246, 239, 221).
//
// These were fitted against what the cutting's walls actually receive, which is not "full sun": the sun comes
// over one side of the gully and the other wall never sees it, so a bed has to be right in two lights at once.
// Measured out of a frame of this lane, a bed of known albedo read (29, 10, 1) on the shadowed wall and
// (99, 49, 21) on that wall's lit runs — this pipeline at k = 0.12 and k = 0.38. Each entry below is quoted at
// both, and tools/p28-colour.mjs re-solves them from the pipeline rather than from a colour picker.
const STRATA = {
  RUST_DARK: "oklch(0.523 0.121 37)",   // shadowed (69, 23, 0) · lit (135, 90, 62)
  RUST: "oklch(0.602 0.133 39)",        // shadowed (78, 38, 0) · lit (148, 100, 72)
  CLAY: "oklch(0.677 0.130 43)",        // shadowed (83, 50, 23) · lit (155, 110, 81)
  OCHRE: "oklch(0.741 0.112 52)",       // shadowed (85, 61, 37) · lit (158, 124, 95)
  BUFF: "oklch(0.805 0.093 63)",        // shadowed (87, 70, 50) · lit (160, 134, 108)
};
// The grass lip on the cliff top was oklch(0.88 0.17 132), which measures (198, 236, 155) in the sun — a
// pale yellow-green plate lying on a pale wall, and the third of the colours a player named when they called
// this place cardboard. It is a hedge green now (HEDGE is the palette the rest of the cutting wears) and
// reads as one: shadowed (57, 68, 17) · lit (121, 134, 80).
const LIP = "oklch(0.692 0.121 124)";
// One cycle of the formation, 8.0 m of it, as [thickness, colour]. Sandstone is read by the SEAM between
// beds, so the cycle is built out of thick beds and the thin dark courses that separate them rather than out
// of five colours side by side: a neighbour two beds away is a small step, a neighbour one bed away is not.
// The old wall picked STRATA[Math.floor(band + k) % 5] from a random start and randomised every bed's height
// by ±30%, so neighbouring beds could be a whole hue step apart and no two beds shared a plane at all.
const BEDS = [
  [1.55, "RUST"], [0.45, "RUST_DARK"], [1.10, "OCHRE"], [0.40, "RUST_DARK"],
  [1.70, "BUFF"], [0.60, "CLAY"], [1.25, "RUST"], [0.95, "OCHRE"],
];
const CYCLE = BEDS.reduce((a, b) => a + b[0], 0);
// The bed that a world height falls in: where it starts, where it ends, its colour, and its number in the
// whole formation. The table repeats every CYCLE metres, which is what lets a wall at one end of the gully
// and a wall at the other show the same bed at the same height.
function bedAt(y) {
  const cyc = Math.floor(y / CYCLE);
  let h = y - cyc * CYCLE, i = 0;
  while (i < BEDS.length - 1 && h >= BEDS[i][0]) h -= BEDS[i][0], i++;
  return { n: cyc * BEDS.length + i, y0: y - h, y1: y - h + BEDS[i][0], c: BEDS[i][1] };
}
const bedOver = (b) => bedAt(b.y1 + 1e-4);
// One bed of rock. Its top and bottom are the same two heights right across the wall — that is the whole
// point of a bed — and only the FACE steps, in `runs` short runs at slightly different depths, so the wall
// has ledges and undercuts and no longer reads as a card. What it gives up is the thing that made it tiles:
// the wall this replaces jittered all eight corners of every slab independently, so a seven-metre cliff was
// built from boxes that shared no plane and every one of them carried its own colour step.
function bed(g, r, x0, x1, y0, y1, zf, zb, runs, step) {
  // where the face is cut in two, bed by bed: a split at the same place on every bed is a column of seams
  // marching up the wall, which reads as tiling all over again
  const cut = 0.25 + r() * 0.5, at = (u) => x0 + (x1 - x0) * u;
  for (let i = 0; i < runs; i++) {
    const a = i ? at(cut) : x0, b = i === runs - 1 ? x1 : at(cut);
    const d = zf - r() * step, ia = i ? 0 : 0.22, ib = i === runs - 1 ? 0.22 : 0;
    hull8(g, [[a, y0, d], [b, y0, d], [b, y0, zb], [a, y0, zb],
      [a + ia, y1, d + 0.2], [b - ib, y1, d + 0.2], [b - ib, y1, zb], [a + ia, y1, zb]], true);
  }
}
// a loose stone with jittered corners: scree and the odd block, where a broken shape IS the point
function slab(g, r, x0, x1, y0, y1, zf, zb, jit) {
  const j = () => (r() - 0.5) * jit;
  hull8(g, [[x0 + j(), y0, zf + j()], [x1 + j(), y0, zf + j()], [x1 + j(), y0, zb], [x0 + j(), y0, zb],
    [x0 + 0.3 + j(), y1, zf + 0.2 + j()], [x1 - 0.3 + j(), y1, zf + 0.2 + j()], [x1 - 0.3, y1, zb], [x0 + 0.3, y1, zb]], true);
}
function cliff(ctx, g, lod, r, sc) {
  const w = 3.6 + r() * 1.1, top = 7 + r() * 3.5, base = g.base ?? 0, k = sc || 1;
  // the beds are cut at world heights and drawn in this item's own (scaled) frame
  const L = (wy) => (wy - base) / k, W = (ly) => base + ly * k;
  const runs = lod <= 2 ? 2 : 1, maxBeds = lod <= 2 ? 14 : lod <= 3 ? 10 : lod <= 4 ? 5 : 2;
  // Footing: the wall starts 2.6 m below the ground it stands on and is cut at the first bed plane above
  // that, so its lowest course is the bottom of a whole bed and the wall meets the slope instead of hovering
  // over it or stopping short of it, whichever way the ground falls along its eight metres.
  const foot = bedAt(W(-2.6));
  ctx.color(STRATA[foot.c]);
  bed(g, r, -w, w, -2.6, L(foot.y1), -1.5, 2.4, runs, 0.35);
  let b = foot, n = 0, ty = L(foot.y1);
  while (b.y1 < W(top) && n < maxBeds) {
    const nx = bedOver(b);
    ctx.color(STRATA[nx.c]);
    ty = L(Math.min(nx.y1, W(top)));
    bed(g, r, -w, w, L(b.y1), ty, -1.5, 2.4, runs, 0.4);
    b = nx; n++;
  }
  if (lod <= 3) { ctx.color(LIP); bed(g, r, -w + 0.2, w - 0.2, ty, ty + 0.35, -1.1, 2.2, 1, 0.2); } // grass lip
}
function scree(ctx, g, lod, r) {
  const n = lod <= 2 ? 7 : lod <= 3 ? 4 : 2;
  for (let i = 0; i < n; i++) {
    const a = (r() - 0.5) * 2.4, d = r() * 2.6, x = Math.sin(a) * d, z = -Math.cos(a) * d + 0.6, s = 0.35 + r() * 0.8 * (1 - d / 3.5);
    // Scree is this wall's own beds, broken off and lying at the foot of them, so it is cut from the same
    // palette — two of the five, not a per-stone oklch. A jittered expression there was seven quantised
    // greys that read as pale grit, which is what put the fan in the cardboard.
    ctx.color(r() < 0.45 ? STRATA.CLAY : STRATA.BUFF);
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
function arch(ctx, g, lod, r, sc) {
  // The span is the lane's width plus a fixed thickness of rock: the legs are ARCH_LEG m of masonry from
  // the lane's edge outward and the vault is ARCH_RISE m of rock over that. At the lane's present 14 m
  // this is exactly the 21 m arch the gully was drawn with, and a wider lane carries the legs out with it
  // instead of leaving a leg standing where the tank now drives. The legs are where the cut is deepest,
  // so they are drawn from below the lane's floor and the wall buries their feet.
  const leg = GHW + ARCH_LEG, out = leg + ARCH_RISE, rise = 5.6, spring = 6.5;
  const base = g.base ?? 0, k = sc || 1;
  const L = (wy) => (wy - base) / k, W = (ly) => base + ly * k;
  const legBeds = lod <= 2 ? 14 : lod <= 3 ? 8 : 4;   // the legs are 8.5 m of stack; far away that is four beds
  for (const sx of [-1, 1]) { // legs: the same beds as the walls, so the banding runs up the leg unbroken
    let b = bedAt(W(-2));
    for (let n = 0; b.y1 < W(spring) && n < legBeds; n++) {
      const nx = bedOver(b);
      ctx.color(STRATA[b.c]);
      bed(g, r, sx * leg - 2.4, sx * leg + 2.4, L(b.y1), L(nx.y1), -2.3, 2.3, 1, 0.3);
      b = nx;
    }
  }
  const N = lod <= 2 ? 12 : lod <= 3 ? 8 : 5;
  for (let i = 0; i < N; i++) { // the span: an elliptical vault of chunky voussoirs
    const a0 = Math.PI * (i / N), a1 = Math.PI * ((i + 1) / N);
    const P = (a, rr, ry, z) => [Math.cos(a) * rr, spring + Math.sin(a) * ry, z];
    // each voussoir takes the bed its own mid-height falls in, so the bands the wall is cut by carry on
    // over the vault instead of stopping at the springing line
    ctx.color(STRATA[bedAt(W(spring + Math.sin((a0 + a1) / 2) * rise)).c]);
    const zf = -2.1 + (r() - 0.5) * 0.4;
    hull8(g, [P(a0, leg, rise, zf), P(a1, leg, rise, zf), P(a1, leg, rise, 2.1), P(a0, leg, rise, 2.1),
      P(a0, out, rise + 3, zf), P(a1, out, rise + 3, zf), P(a1, out, rise + 3, 2.1), P(a0, out, rise + 3, 2.1)]);
  }
  if (lod <= 3) { ctx.color(LIP); box(g, 0, spring + rise + 2.6, 0, 5, 0.3, 3.6); }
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

// ---- RED ROCK GULLY, PLACED FROM THE LANE'S OWN HALF-WIDTH -------------------------------------------
// The gully's dressing used to be laid as world metres, authored for an 8 m lane. Nothing in a row's
// coordinates referred to the lane's width, so when the lane was widened to 14 m the scree fans stayed
// where they were and four metres of them ended up standing in the gravel, with the cliffs grazing its
// edge — the lane was drivable and fast, with rock in it. A row now keeps only two things of its own: the
// station it holds along the lane, and which side it stands on. How far out it goes is the lane's width,
// read here from the one file every other reader of it uses (scripts/terrain.js, scripts/gen/road-lines.js
// and scripts/bot-drive.js all take the same number from the same place).
const SH = T.shortcuts?.[0];
const GHW = (SH?.width ?? 8) / 2;         // the lane's half-width
const GULLY = new Set([6, 7, 8, 9, 10]);
// REACH: how far each type reaches ACROSS the lane from its own feet, at scale 1, in its own local frame —
// a cliff's deepest bed face stands 1.9 m proud of its centre (the reach is budgeted at 2.1, so the wall keeps
// a tenth of a metre in hand), a scree stone's toe can be 3.2 m out, the wreck is 2.1 m across, the drum
// dump's nearest drum 0.95 m. CLEAR: bare gravel left between that reach and the lane's edge. A row's feet
// therefore go REACH + CLEAR past the edge, whatever scale it was authored at, and its worst-case toe lands
// CLEAR past the edge. GROUND: where under the row the ground is sampled — the scree is sampled at its TOE,
// so its far stones climb into the bank instead of hovering over the bench they are spilling onto.
const GULLY_REACH = { 6: 2.1, 7: 3.2, 8: 2.1, 9: 0.95 };
const GULLY_CLEAR = { 6: 2.1, 7: 0.6, 8: 1.1, 9: 1.2 };
const GULLY_GROUND = { 6: 2.2, 7: 0.8, 8: 3.2, 9: 2.0 };
// The arch spans the lane, so it has no side: its legs are 4.8 m of rock either side of a clear opening
// that is the lane's half-width plus 4.1 m. At 14 m that is exactly the 21 m span the gully was authored
// with, and a wider lane carries the arch out with it instead of pinching a tank that grew with the road.
const ARCH_LEG = 3.5, ARCH_RISE = 2.8;    // leg centre, and the thickness of rock over the vault

// The nearest point on the lane: s metres along it, off the signed distance from its centreline (positive
// is one fixed side), the point itself, and that side's unit vector.
function laneAt(x, z) {
  const P = SH?.points;
  if (!P || P.length < 2) return null;
  let best = null, acc = 0;
  for (let i = 0; i < P.length - 1; i++) {
    const [ax, az] = P[i], [bx, bz] = P[i + 1], vx = bx - ax, vz = bz - az, L = Math.hypot(vx, vz) || 1;
    let u = ((x - ax) * vx + (z - az) * vz) / (L * L);
    u = u < 0 ? 0 : u > 1 ? 1 : u;
    const px = ax + vx * u, pz = az + vz * u, d = Math.hypot(x - px, z - pz);
    if (!best || d < best.d) best = { d, s: acc + L * u, off: ((x - px) * -vz + (z - pz) * vx) / L, x: px, z: pz, nx: -vz / L, nz: vx / L };
    acc += L;
  }
  return best;
}

// Where a gully row actually stands, in metres local to the cell. The row's own y is only kept for the
// arch, whose two legs are a clear opening apart and cannot both sit on one sample of the ground (the one
// structural case left in this file); every other gully row is re-grounded where it now stands, because a
// row that moved sideways and kept its old height is a row hanging in the air or buried in the bank.
function gullyAt(ctx, t, x, y, z, s, ox, oz) {
  if (!GULLY.has(t) || t === 10) return null;
  const p = laneAt(ox + x, oz + z);
  if (!p) return null;
  const side = p.off < 0 ? -1 : 1;
  const at = (d) => [p.x + p.nx * d, p.z + p.nz * d];
  const [fx, fz] = at(side * (GHW + (GULLY_REACH[t] + GULLY_CLEAR[t]) * s));
  const [gx, gz] = at(side * (GHW + GULLY_GROUND[t] * s));
  return { x: fx - ox, y: ctx.groundY(gx, gz), z: fz - oz };
}

// A scenery item's y is the ground height the PLACER measured, baked into the scene cell. The terrain is
// tuned after a cell is written, and nothing ever told the cell: 921 of this circuit's 1,636 countryside
// items — 56% — ended up more than a metre from the ground they stand on, up to fifteen metres out. Most
// of that lands below the horizon and nobody sees it, but the ones that land above show as whole trees and
// rocks hanging in the sky with clear air under them, and that is what breaks the skyline against the
// reference. So the ground is sampled where the item actually is, exactly as tree.js and hedge.js do, and
// the baked number is only kept where it is doing structural work: the arch spanning the lane, whose two
// legs are a clear opening apart and cannot both sit on one sample. The gully's cliffs, scree, wreck and
// drum dump used to be in that set too; they are placed from the lane's width now (see GULLY_REACH above),
// so they move when the lane does and are re-grounded wherever they land.
const STRUCTURAL = new Set([10]);
function groundOf(ctx, ox, oz) {
  // The baseline is where THIS object's feet are, not the ground at the cell's origin. These cells are
  // written a literal `y: 0` while their items carry heights measured from the world, so subtracting the
  // ground at the origin buried every tree, hedge and boulder 5-12 m under its own hill — 18 of the 20
  // cells, and only x0z0, the start straight where the ground happens to be near zero, was right.
  return {
    feet: ctx.feetY,
    // A gully row is first moved to where the lane's width says it stands, and only then asked how high
    // the ground is under it: a row that moved sideways and kept its old height is a row in mid-air.
    at: (t, lx, lz, baked) => gullyAt(ctx, t, lx, lz, baked, 1, ox, oz)?.y
      ?? (STRUCTURAL.has(t) || !Number.isFinite(baked) ? baked : ctx.groundYLocal(ox + lx, oz + lz)),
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
    items.forEach(([t0, x0, y, z0, yaw, s, v], i) => {
      if (ROCK.has(t0) !== (pass === 1)) return;
      if (lod >= 5 && t0 === 2) return;
      // A gully row keeps its station along the lane and which side it is on, and takes how far out it
      // stands from the lane's own half-width. Everything else stands exactly where the cell says.
      const gp = gullyAt(ctx, t0, x0, y, z0, s, OX, OZ);
      const x = gp ? gp.x : x0, z = gp ? gp.z : z0;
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
  for (const [t, x0, y, z0, yaw, s] of ctx.params.items ?? []) {
    const gp = gullyAt(ctx, t, x0, y, z0, s, OX, OZ);
    const x = gp ? gp.x : x0, z = gp ? gp.z : z0;
    const g = xf(ctx, x, at(t, x, z, y), z, yaw, s);
    if (t === 0 || t === 1) box(g, 0, -0.5, 0, 0.8, 4.5, 0.8);
    else if (t === 3) box(g, 0, -0.7, 0, 8, 2.4, 1.5);
    else if (t === 4) box(g, 0, -0.5, 0, 8, 1.7, 0.3);
    else if (t === 5) box(g, 0, -0.3, 0, 1.7, 1.2, 1.6);
    else if (t === 6) box(g, 0, -2.2, 0.4, 7.4, 10.4, 4);
    else if (t === 8) box(g, 0, -0.9, 0, 4.2, 2.8, 6.2);
    else if (t === 9) box(g, 0, 0, 0.6, 3.6, 1.3, 2.6);
    else if (t === 11 || t === 12) box(g, 0, -0.6, 0, 8.1, 3, 1.6);
    else if (t === 10) for (const sx of [-1, 1]) box(g, sx * (GHW + ARCH_LEG), -2, 0, 4.8, 10, 4.6);
  }
}
