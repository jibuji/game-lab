// Village buildings on the back straight and in the hamlets beside it. params.kind: "house" | "pub" |
// "church"; w, d, h; wall/roof colours. params.seed picks the paint when none is given, so a row of
// houses is a row of houses and not one house eleven times. Origin mid-floor at ground level, door on
// the -Z face (turn it to the road).
import { box, face, cyl } from "../lib/mesh.js";
const WALLC = ["#f4f1e8", "#e9dcc0", "#dfe6ea", "#f2e0b8", "#e6d3b3", "#f0d2c0", "#d6e2cc", "#e8c29a"];
const ROOFC = ["#9a3b2e", "#7a3226", "#4a4540", "#2a3a5a", "#5b4a3f", "#8a4a32", "#6b3f52"];
function rng(seed) { let a = ((seed | 0) + 5171) >>> 0; return () => { a = (a + 0x6d2b79f5) >>> 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
export function geometry(ctx) {
  const R = rng(ctx.params.seed ?? 1);
  const { kind = "house" } = ctx.params;
  const wall = ctx.params.wall ?? WALLC[Math.floor(R() * WALLC.length)];
  const roof = ctx.params.roof ?? ROOFC[Math.floor(R() * ROOFC.length)];
  const { w = 7, d = 5.5, h = 3.2 } = ctx.params;
  // stone footing reaching down the slope
  ctx.albedo("assets/textures/rough-fieldstone-wall.png"); ctx.color("oklch(0.9 0.01 80)"); ctx.roughness(0.9);
  box(ctx, 0, -2, 0, w + 0.3, 2.35, d + 0.3);
  ctx.albedo("assets/textures/limewash-plaster.png"); ctx.color(wall);
  box(ctx, 0, 0.35, 0, w, h, d);
  ctx.albedo(null);
  const top = 0.35 + h;
  // gable roof along X with eaves
  const rh = kind === "church" ? d * 0.75 : d * 0.55, ov = 0.45;
  ctx.albedo("assets/textures/clay-roof-tiles.png"); ctx.color(roof); ctx.roughness(0.7);
  const x0 = -w / 2 - ov, x1 = w / 2 + ov, zf = -d / 2 - ov, zb = d / 2 + ov, yr = top + rh, ye = top - ov * (rh / (d / 2));
  face(ctx, [0, top, 0], [[x0, ye, zf], [x1, ye, zf], [x1, yr, 0], [x0, yr, 0]]);
  face(ctx, [0, top, 0], [[x0, ye, zb], [x1, ye, zb], [x1, yr, 0], [x0, yr, 0]]);
  ctx.albedo("assets/textures/limewash-plaster.png"); ctx.color(wall);
  for (const sx of [-1, 1]) face(ctx, [0, top, 0], [[sx * w / 2, top, -d / 2], [sx * w / 2, top, d / 2], [sx * w / 2, yr, 0]]);
  ctx.albedo(null);
  // windows: frame, glass, sill
  const win = (x, y, zSide, ww, wh) => {
    const z = zSide * (d / 2 + 0.02);
    ctx.color("oklch(0.97 0.01 90)"); ctx.roughness(0.6);
    box(ctx, x, y - 0.08, z, ww + 0.2, wh + 0.16, 0.08);
    ctx.color("oklch(0.35 0.05 240)"); ctx.roughness(0.1); ctx.metalness(0.2); ctx.emissive("oklch(0.35 0.06 70)");
    box(ctx, x, y, z + zSide * 0.03, ww, wh, 0.06);
    ctx.emissive(null); ctx.metalness(0);
    ctx.color("oklch(0.85 0.01 80)"); box(ctx, x, y - 0.14, z + zSide * 0.08, ww + 0.3, 0.1, 0.2);
  };
  if (kind === "church") {
    for (const x of [-w / 3, 0, w / 3]) { win(x, 1.4, -1, 0.7, 1.9); win(x, 1.4, 1, 0.7, 1.9); }
    // tower at the -X end with a slate spire
    const tx = -w / 2 - 1.6;
    ctx.albedo("assets/textures/rough-fieldstone-wall.png"); ctx.color("oklch(0.93 0.01 80)");
    box(ctx, tx, -2, 0, 3.4, h + 7.5, 3.4);
    ctx.albedo(null);
    ctx.color("#2a3a5a"); ctx.roughness(0.5);
    cyl(ctx, tx, h + 5.5, 0, 2.4, 0, 6.5, 4, false, true);
    ctx.color("#f2c14e"); ctx.metalness(0.7); box(ctx, tx, h + 11.8, 0, 0.12, 1.2, 0.12); box(ctx, tx, h + 12.3, 0, 0.6, 0.12, 0.12); ctx.metalness(0);
    ctx.color("oklch(0.3 0.03 50)"); box(ctx, tx, h + 2.8, -1.72, 0.9, 1.4, 0.06);
  } else {
    const n = Math.max(2, Math.floor(w / 2.4));
    for (let i = 0; i < n; i++) {
      const x = -w / 2 + (i + 0.5) * (w / n);
      if (Math.abs(x) > 0.9) win(x, 1.1, -1, 0.9, 1.0);
      win(x, 1.1, 1, 0.9, 1.0);
      if (h > 4.5) { win(x, 3.4, -1, 0.9, 0.9); win(x, 3.4, 1, 0.9, 0.9); }
    }
    // chimney
    ctx.albedo("assets/textures/old-red-brick-wall.png"); ctx.color("oklch(0.9 0.02 40)");
    box(ctx, w / 2 - 1, top, d / 5, 0.7, rh + 1.1, 0.7);
    // a pair of pots on it, and a guttering strip under the eaves: the roof line stops being a bare edge
    ctx.albedo(null);
    if (ctx.lod <= 3) {
      ctx.color("oklch(0.62 0.06 40)");
      cyl(ctx, w / 2 - 1.18, top + rh + 1.05, d / 5, 0.13, 0.13, 0.34, 6);
      cyl(ctx, w / 2 - 0.82, top + rh + 1.05, d / 5, 0.13, 0.13, 0.34, 6);
      ctx.color("oklch(0.35 0.02 250)"); box(ctx, 0, top - 0.1, -d / 2 - ov + 0.06, w + ov * 2, 0.14, 0.12);
    }
  }
  // door with a little porch roof
  ctx.color(kind === "pub" ? "#2a3a5a" : "oklch(0.42 0.09 40)"); ctx.roughness(0.6);
  box(ctx, 0, 0.35, -d / 2 - 0.03, 1.1, 2.1, 0.08);
  ctx.color("oklch(0.85 0.01 80)"); box(ctx, 0, 0.3, -d / 2 - 0.35, 1.7, 0.08, 0.7);
  ctx.color(roof); box(ctx, 0, 2.6, -d / 2 - 0.45, 1.9, 0.12, 0.9);
  if (kind === "pub") {
    ctx.color("oklch(0.35 0.05 50)"); box(ctx, 1.6, 2.9, -d / 2 - 0.7, 0.08, 0.08, 1.4);
    ctx.color("#f2c14e"); box(ctx, 1.6, 2.0, -d / 2 - 1.2, 0.9, 0.8, 0.08);
  }
}
export function collider(ctx) {
  const { kind = "house", w = 7, d = 5.5, h = 3.2 } = ctx.params;
  box(ctx, 0, -2, 0, w + 0.3, h + 4, d + 0.3, 0, false);
  if (kind === "church") box(ctx, -w / 2 - 1.6, -2, 0, 3.4, h + 7.5, 3.4, 0, false);
}
