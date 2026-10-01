// The racing tank's body: one scripted geometry, two parts. params.part "hull" (the dynamic hull row:
// tracks, road wheels, skirts, sloped glacis, turret) or "barrel" (a child at the mantlet face, so it can
// recoil). params.color paints the tank. Origin at the feet, -Z forward; the belts' visual ground is y -0.3
// (the springs hold the feet 0.3 m over the road). The barrel child stands at (0, 1.47, -1.35); its
// geometry rides BY (+0.33) so the bore axis is hull y 1.80. Muzzle tip: hull-local (0, 1.80, -4.85) (tank.yml muzzle).
// Silhouette from behind (the chase view): two wide belt blocks standing 0.4 m past the hull sides with the
// rounded tread band and toothed drive sprockets bare on the rear corners, a low bevelled rear deck, and a
// tall turret standing proud over it with a fat barrel. Hull core |x| <= 1.15, belts 1.15..2.2, wheels to 2.32.
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
function shade(hex, k) {
  if (typeof hex !== "string" || !/^#[0-9a-f]{6}$/i.test(hex)) return null;
  const n = parseInt(hex.slice(1), 16), c = (v) => Math.round(clamp(v * k, 0, 255)).toString(16).padStart(2, "0");
  return "#" + c((n >> 16) & 255) + c((n >> 8) & 255) + c(n & 255);
}
// a convex polygon, wound outward from `center`
function face(ctx, pts, center) {
  const [a, b, c] = pts;
  const u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], v = [c[0] - a[0], c[1] - a[1], c[2] - a[2]];
  const n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
  const fc = [0, 0, 0];
  for (const p of pts) { fc[0] += p[0] / pts.length; fc[1] += p[1] / pts.length; fc[2] += p[2] / pts.length; }
  const out = n[0] * (fc[0] - center[0]) + n[1] * (fc[1] - center[1]) + n[2] * (fc[2] - center[2]);
  const P = out < 0 ? [...pts].reverse() : pts;
  for (let i = 1; i < P.length - 1; i++) ctx.tri(...P[0], ...P[i], ...P[i + 1]);
}
function box(ctx, x0, y0, z0, x1, y1, z1) {
  const c = [(x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2];
  face(ctx, [[x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1]], c);
  face(ctx, [[x0, y0, z0], [x1, y0, z0], [x1, y1, z0], [x0, y1, z0]], c);
  face(ctx, [[x1, y0, z0], [x1, y0, z1], [x1, y1, z1], [x1, y1, z0]], c);
  face(ctx, [[x0, y0, z0], [x0, y0, z1], [x0, y1, z1], [x0, y1, z0]], c);
  face(ctx, [[x0, y1, z0], [x1, y1, z0], [x1, y1, z1], [x0, y1, z1]], c);
  face(ctx, [[x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [x0, y0, z1]], c);
}
// a convex [z, y] profile extruded along X
function prismX(ctx, prof, x0, x1) {
  const A = prof.map(([z, y]) => [x0, y, z]), B = prof.map(([z, y]) => [x1, y, z]);
  const c = [(x0 + x1) / 2, prof.reduce((s, p) => s + p[1], 0) / prof.length, prof.reduce((s, p) => s + p[0], 0) / prof.length];
  face(ctx, A, c); face(ctx, B, c);
  for (let i = 0; i < prof.length; i++) { const j = (i + 1) % prof.length; face(ctx, [A[i], A[j], B[j], B[i]], c); }
}
// two convex [x, z] rings lofted between heights (a frustum)
function loftY(ctx, a, ya, b, yb) {
  const A = a.map(([x, z]) => [x, ya, z]), B = b.map(([x, z]) => [x, yb, z]);
  const c = [0, (ya + yb) / 2, a.reduce((s, p) => s + p[1], 0) / a.length];
  face(ctx, A, c); face(ctx, B, c);
  for (let i = 0; i < a.length; i++) { const j = (i + 1) % a.length; face(ctx, [A[i], A[j], B[j], B[i]], c); }
}
function cyl(ctx, axis, cx, cy, cz, r, h0, h1, seg) {
  const pt = (ang, h) => {
    const s = Math.sin(ang) * r, k = Math.cos(ang) * r;
    return axis === "x" ? [h, cy + s, cz + k] : axis === "y" ? [cx + s, h, cz + k] : [cx + s, cy + k, h];
  };
  const c = axis === "x" ? [(h0 + h1) / 2, cy, cz] : axis === "y" ? [cx, (h0 + h1) / 2, cz] : [cx, cy, (h0 + h1) / 2];
  const A = [], B = [];
  for (let i = 0; i < seg; i++) { const g = (i / seg) * Math.PI * 2; A.push(pt(g, h0)); B.push(pt(g, h1)); }
  face(ctx, A, c); face(ctx, B, c);
  for (let i = 0; i < seg; i++) { const j = (i + 1) % seg; face(ctx, [A[i], A[j], B[j], B[i]], c); }
}
const oct = (hw, zf, zb, ch) => [[-hw + ch, zf], [hw - ch, zf], [hw, zf + ch], [hw, zb - ch], [hw - ch, zb], [-hw + ch, zb], [-hw, zb - ch], [-hw, zf + ch]];

// The gun. The tube is deliberately PALE: it is the one long, light, straight shape on a dark hull, and the
// chase camera looks at the tank from directly behind, so the bore has to be the thing that separates the
// turret from the road beyond it. Grey steel, a darker collar, a near-black muzzle brake.
const BY = 0.33; // barrel geometry lift over the child's feet (child y 1.47 -> bore axis 1.80)
function barrel(ctx, lod) {
  const seg = lod >= 4 ? 6 : lod >= 3 ? 8 : 14, y = BY;
  ctx.metalness(0.55); ctx.roughness(0.45);
  ctx.color("#3b3f45"); cyl(ctx, "z", 0, y, 0, 0.44, 0.02, -0.75, seg);    // collar out of the mantlet
  ctx.color("#7d838c"); cyl(ctx, "z", 0, y, 0, 0.28, -0.75, -3.1, seg);     // tube: thick enough to read at pack distance
  ctx.color("#6a7078"); cyl(ctx, "z", 0, y, 0, 0.37, -1.7, -2.25, seg);     // fume extractor bulge
  if (lod <= 3) {
    ctx.color("#2e3136");
    cyl(ctx, "z", 0, y, 0, 0.42, -3.1, -3.24, seg);
    cyl(ctx, "z", 0, y, 0, 0.3, -3.24, -3.34, seg);
    cyl(ctx, "z", 0, y, 0, 0.42, -3.34, -3.5, seg);
    if (lod <= 2) { ctx.color("#15171a"); cyl(ctx, "z", 0, y, 0, 0.18, -3.49, -3.505, seg); }
  } else cyl(ctx, "z", 0, y, 0, 0.4, -3.1, -3.5, seg);
}

// The belts: their own child (params.part "treads"). Profile [z, y]; the lower run sits on the visual
// ground (-0.3), the top run at 0.74; the stern wraps round the drive sprocket (centre z 2.05, y 0.22,
// r 0.52) so the tread band shows from behind.
//
// They are drawn in their own colours rather than left white for a shader to tint. Renderer.buildScripted
// builds a scripted primitive's materials from the geometry's DRAW GROUPS and never looks at obj.material,
// so the cleat shader in scripts/material-tread.js was never in the picture and every tank in the game
// carried two large near-white slabs down its flanks — the loudest thing in every frame. So the cleats are
// what they look like: dark rubber, a steel link every PITCH metres, the same palette the shader used.
const BX0 = 1.15, BX1 = 2.2, SPZ = 2.05, SPY = 0.22;
const TP = [[-2.6, 0.16], [-2.15, -0.3], [2.05, -0.3], [2.418, -0.148], [2.57, 0.22], [2.418, 0.588], [2.05, 0.74], [-2.45, 0.74], [-2.65, 0.55]];
const RUBBER = "#191a1c", RUBBER2 = "#232528", CLEAT = "#4d5157";
function treads(ctx, lod) {
  ctx.roughness(0.9); ctx.metalness(0.1);
  for (const s of [1, -1]) {
    ctx.color(RUBBER); prismX(ctx, TP, s * BX0, s * BX1);
    // the cleat links: a steel plate standing proud of the band every PITCH, so the track reads as a track
    // from the chase camera instead of as a smooth slab. Only the outer face and the top run are drawn —
    // the inner face is against the road wheels and never sees the light.
    ctx.color(CLEAT); ctx.roughness(0.45); ctx.metalness(0.6);
    const n = lod <= 2 ? 26 : lod <= 4 ? 18 : 12, P = 0.34;
    for (let i = 0; i < n; i++) {
      const z = -2.5 + i * P;
      if (z > 2.05) break;
      box(ctx, s > 0 ? BX1 - 0.01 : -BX1 - 0.09, -0.24, z, s > 0 ? BX1 + 0.09 : -BX1 + 0.01, 0.68, z + P * 0.42);
      if (lod <= 3) box(ctx, s * 1.44, 0.72, z, s * 1.86, 0.8, z + P * 0.42);
    }
    if (lod <= 3) { // guide horns along the top run
      ctx.color(RUBBER2); const xc = (BX0 + BX1) / 2;
      for (let i = 0; i < 8; i++) { const z = -1.9 + i * 0.52; box(ctx, s * xc - 0.04, 0.74, z, s * xc + 0.04, 0.78, z + 0.12); }
    }
  }
}

// The turret, 1.5x: faceted body (bevelled top) 1.05..1.94, mantlet round the bore axis (1.80), hatch,
// basket, antenna with a pennant, smoke dischargers on the cheeks. It is its OWN part, and the template hangs
// it off the hull as a child, because the gun has to swing: the reference's barrel is the most readable
// shape on the screen at 80 km/h and a barrel that pivots inside a drum bolted to the nose cannot show that.
// Authored in the hull's own coordinates (the drum turns about the hull origin, 0.1 m behind the ring's
// centre, which is not a mistake you can see).
//
// The drum is deliberately LOW: its shoulder is at 1.94 and the bore runs at 1.80, so the top third of the
// barrel stands clear of it and reads from the chase camera straight down the tank's spine. At 2.2 — where it
// was — the drum was a box in front of the only camera the player has, and the gun was invisible in every
// frame until it had already swung.
function turret(ctx, lod, C, L, D) {
  const seg = lod >= 5 ? 5 : lod >= 4 ? 6 : lod >= 3 ? 8 : 14;
  const CREAM = "#f4efe2";
  ctx.roughness(0.55);
  ctx.color(C); loftY(ctx, oct(1.6, -1.6, 1.9, 0.46), 1.05, oct(1.42, -1.38, 1.7, 0.42), 1.82);
  ctx.color(L); loftY(ctx, oct(1.42, -1.38, 1.7, 0.42), 1.82, oct(1.22, -1.14, 1.48, 0.38), 1.94);
  ctx.color(D); box(ctx, -0.66, 1.34, -1.8, 0.66, 2.02, -1.3);
  ctx.color(D); cyl(ctx, "y", 0.5, 0, 0.55, 0.44, 1.94, 2.06, seg);
  ctx.color("#4a4d42"); box(ctx, -1.0, 1.3, 1.75, 1.0, 1.86, 2.25);
  if (lod <= 4) { ctx.color(CREAM); box(ctx, -1.45, 1.64, -0.6, 1.45, 1.74, 0.9); } // turret band, reads at range
  if (lod <= 3) {
    ctx.color(L); box(ctx, 0.4, 1.98, 0.5, 0.6, 2.03, 0.6);
    ctx.color("#1d1e21"); box(ctx, -0.92, 1.94, 1.2, -0.88, 3.5, 1.24);
    ctx.color("#6b8fb3"); ctx.metalness(0.5); box(ctx, -0.45, 1.94, -0.78, -0.15, 2.06, -0.64); ctx.metalness(0.15); // periscope
  }
  if (lod <= 2) {
    ctx.color(L); ctx.tri(-0.9, 3.5, 1.23, -0.9, 3.2, 1.23, -0.9, 3.35, 1.8);
    ctx.color("#2e3136"); for (let i = 0; i < 3; i++) for (const s of [1, -1]) cyl(ctx, "z", s * 1.25, 1.72 + i * 0.08, 0, 0.06, -1.1 - i * 0.02, -1.4, 8); // smoke dischargers
  }
}

export function geometry(ctx) {
  const P = ctx.params ?? {}, lod = ctx.lod ?? 1;
  if (P.part === "barrel") return barrel(ctx, lod);
  if (P.part === "treads") return treads(ctx, lod);
  const C = P.color ?? "#d9442b", D = shade(C, 0.55) ?? "#4d5156", L = shade(C, 1.25) ?? C;
  const STEEL = "#3a3d42", CREAM = "#f4efe2";
  const seg = lod >= 5 ? 5 : lod >= 4 ? 6 : lod >= 3 ? 8 : 14;
  if (P.part === "turret") return turret(ctx, lod, C, L, D);
  // road wheels outside the belts (bare, no skirt), painted hubs; front idler; the DRIVE SPROCKET on each rear
  // corner, toothed and standing outboard of the belt so it reads from the chase camera
  for (const s of [1, -1]) {
    const x0 = s > 0 ? 2.2 : -2.32, x1 = s > 0 ? 2.32 : -2.2, h0 = s > 0 ? 2.32 : -2.36, h1 = s > 0 ? 2.36 : -2.32;
    for (const z of [-1.55, -0.7, 0.15, 1.0]) {
      ctx.roughness(0.7); ctx.metalness(0.2); ctx.color("#34373c"); cyl(ctx, "x", 0, 0.02, z, 0.32, x0, x1, seg);
      if (lod <= 4) { ctx.color(L); ctx.roughness(0.5); cyl(ctx, "x", 0, 0.02, z, 0.15, h0, h1, seg); }
      if (lod <= 2) { ctx.color("#1d1e21"); cyl(ctx, "x", 0, 0.02, z, 0.05, s > 0 ? 2.36 : -2.375, s > 0 ? 2.375 : -2.36, 8); }
    }
    ctx.color(D); cyl(ctx, "x", 0, 0.3, -2.2, 0.3, x0, x1, seg);                         // front idler
    const sx0 = s > 0 ? 2.18 : -2.36, sx1 = s > 0 ? 2.36 : -2.18;
    ctx.color(STEEL); ctx.metalness(0.5); cyl(ctx, "x", 0, SPY, SPZ, 0.46, sx0, sx1, seg + 2); // sprocket disc
    ctx.color(C); cyl(ctx, "x", 0, SPY, SPZ, 0.22, s > 0 ? 2.36 : -2.42, s > 0 ? 2.42 : -2.36, seg); // painted hub cap
    ctx.color("#1d1e21"); cyl(ctx, "x", 0, SPY, SPZ, 0.09, s > 0 ? 2.42 : -2.46, s > 0 ? 2.46 : -2.42, 6);
    ctx.color(STEEL); // teeth past the belt's rear wrap: they catch the eye from behind
    const nT = lod <= 3 ? 10 : 6;
    for (let i = 0; i < nT; i++) { const a = (i / nT) * Math.PI * 2, y = SPY + Math.sin(a) * 0.56, z = SPZ + Math.cos(a) * 0.56; box(ctx, sx0, y - 0.07, z - 0.07, sx1, y + 0.07, z + 0.07); }
    ctx.metalness(0.15);
  }
  // lower hull and the upper hull between the belts: sloped glacis, deck at 1.05, rear deck bevelled down
  // to a low stern (0.82) so the turret stands proud over it
  ctx.roughness(0.55); ctx.metalness(0.15);
  ctx.color(D); box(ctx, -1.15, -0.1, -2.35, 1.15, 0.6, 2.3);
  ctx.color(C); prismX(ctx, [[-2.75, 0.55], [2.5, 0.55], [2.5, 0.82], [1.85, 1.05], [-1.3, 1.05], [-2.75, 0.8]], -1.15, 1.15);
  if (lod <= 3) { ctx.color(D); for (let i = 0; i < 3; i++) { const z = 2.0 + i * 0.16, y = 1.05 - (z - 1.85) * 0.354; box(ctx, -0.8, y - 0.04, z, 0.8, y + 0.02, z + 0.08); } } // louvres down the bevel
  for (const s of [1, -1]) {
    const xi = s * BX0, xo = s * 2.4;
    // track guard over each belt, raked up at the bow, ending short of the stern so the sprocket and the
    // tread's rear wrap stand bare; a cream racing stripe on its outer face
    ctx.color(C); prismX(ctx, [[-2.85, 0.64], [-2.6, 0.78], [1.45, 0.78], [1.6, 0.9], [-2.6, 0.9], [-2.85, 0.78]], Math.min(xi, xo), Math.max(xi, xo));
    ctx.color(CREAM); box(ctx, s > 0 ? 2.4 : -2.42, 0.8, -2.5, s > 0 ? 2.42 : -2.4, 0.87, 1.5);
    ctx.color(D); box(ctx, s > 0 ? 2.32 : -2.42, 0.72, -2.6, s > 0 ? 2.42 : -2.32, 0.78, 1.45);
    // amber convoy lamp on the stern plate
    ctx.color("#6a4a10"); ctx.emissive(2.2, 1.2, 0.2); box(ctx, s > 0 ? 0.82 : -1.02, 0.6, 2.5, s > 0 ? 1.02 : -0.82, 0.72, 2.53); ctx.emissive(null);
    // headlights on the guard fronts
    const ha = s > 0 ? 1.5 : -1.9, hb = s > 0 ? 1.9 : -1.5;
    ctx.color("#e8e4d8"); box(ctx, ha, 0.9, -2.6, hb, 1.12, -2.38);
    ctx.emissive(3.2, 2.8, 1.9); box(ctx, ha + 0.04, 0.94, -2.63, hb - 0.04, 1.08, -2.6); ctx.emissive(null);
    if (lod <= 3) { // exhausts out of the stern plate
      ctx.metalness(0.6); ctx.color(STEEL); cyl(ctx, "z", s * 0.45, 0.68, 0, 0.12, 2.45, 2.75, seg);
      ctx.color("#111"); cyl(ctx, "z", s * 0.45, 0.68, 0, 0.08, 2.75, 2.755, seg); ctx.metalness(0.15);
    }
    if (lod <= 2) { // tow hooks, headlight guards, guard toolbox, smoke dischargers on the turret cheeks
      ctx.color(STEEL); box(ctx, s * 0.6 - 0.08, 0.36, -2.95, s * 0.6 + 0.08, 0.5, -2.84);
      ctx.color(D); box(ctx, ha - 0.03, 1.12, -2.64, hb + 0.03, 1.15, -2.38);
      ctx.color(shade(C, 0.8) ?? D); box(ctx, s > 0 ? 1.45 : -2.05, 0.9, -1.2, s > 0 ? 2.05 : -1.45, 1.12, -0.2);
      ctx.color("#2e3136"); for (let i = 0; i < 3; i++) cyl(ctx, "z", s * 1.25, 1.98 + i * 0.1, 0, 0.06, -1.1 - i * 0.02, -1.4, 8);
    }
  }
  // front bumper between the guards
  ctx.color(D); box(ctx, -1.15, 0.42, -2.9, 1.15, 0.6, -2.66);
  if (lod <= 2) {
    ctx.color(D); for (let i = 0; i < 4; i++) box(ctx, -0.85 + i * 0.45, 0.95, -2.5, -0.63 + i * 0.45, 1.07, -2.34);
    ctx.color("#1c1d20"); for (let i = 0; i < 4; i++) box(ctx, -0.9 + i * 0.45, 0.64, -2.72, -0.58 + i * 0.45, 0.86, -2.66);
  }
  // fuel drums on the track guards ahead of the bare sprockets, every level
  ctx.color("#5d6b3e"); ctx.roughness(0.6);
  cyl(ctx, "x", 0, 1.12, 0.9, 0.22, 1.4, 2.1, seg); cyl(ctx, "x", 0, 1.12, 0.9, 0.22, -2.1, -1.4, seg);
  if (lod <= 3) { ctx.color("#3e4829"); for (const x of [1.62, 1.88, -1.62, -1.88]) cyl(ctx, "x", 0, 1.12, 0.9, 0.235, x - 0.02, x + 0.02, seg); }
  // turret, 1.5x: ring, faceted body (bevelled top) 1.32..2.2, mantlet round the bore axis (1.80), hatch,
  // basket, antenna with a pennant
  ctx.roughness(0.55);
  ctx.color(D); cyl(ctx, "y", 0, 0, 0.1, 1.36, 1.02, 1.1, seg + 4);
  ctx.color(C); loftY(ctx, oct(1.6, -1.6, 1.9, 0.46), 1.08, oct(1.42, -1.38, 1.7, 0.42), 2.0);
  ctx.color(L); loftY(ctx, oct(1.42, -1.38, 1.7, 0.42), 2.0, oct(1.22, -1.14, 1.48, 0.38), 2.2);
  ctx.color(D); box(ctx, -0.66, 1.34, -1.8, 0.66, 2.26, -1.3);
  ctx.color(D); cyl(ctx, "y", 0.5, 0, 0.55, 0.44, 2.2, 2.34, seg);
  ctx.color("#4a4d42"); box(ctx, -1.0, 1.3, 1.75, 1.0, 1.9, 2.25);
  if (lod <= 4) { ctx.color(CREAM); box(ctx, -1.45, 1.86, -0.6, 1.45, 1.98, 0.9); } // turret band, reads at range
  if (lod <= 3) {
    ctx.color(L); box(ctx, 0.4, 2.34, 0.5, 0.6, 2.39, 0.6);
    ctx.color("#1d1e21"); box(ctx, -0.92, 2.2, 1.2, -0.88, 3.7, 1.24);
    ctx.color("#6b8fb3"); ctx.metalness(0.5); box(ctx, -0.45, 2.2, -0.78, -0.15, 2.32, -0.64); ctx.metalness(0.15); // periscope
  }
  if (lod <= 2) { ctx.color(L); ctx.tri(-0.9, 3.7, 1.23, -0.9, 3.4, 1.23, -0.9, 3.55, 1.8); }
}

export function collider(ctx) {
  if ((ctx.params ?? {}).part === "barrel" || (ctx.params ?? {}).part === "treads") return null;
  // a convex hull with a sloped belly, bow and stern: kerbs, lips and verge edges slide it UP, never snag a
  // vertical face. Belly 0.0 (0.3 m over the road at rest), widest at the guards; the top ring is the
  // turret, so a shell from the raised bore (y 1.80) still meets a rival's body.
  const R = (y, hw, zf, zb) => [[-hw, y, zf], [hw, y, zf], [hw, y, zb], [-hw, y, zb]];
  const rings = [R(0.0, 1.4, -2.0, 1.9), R(0.55, 1.75, -2.8, 2.55), R(1.15, 1.75, -2.65, 2.45), R(2.1, 1.4, -1.5, 1.75)];
  const c = [0, 0.8, 0];
  face(ctx, rings[0], c); face(ctx, rings[rings.length - 1], c);
  for (let k = 0; k < rings.length - 1; k++) { const A = rings[k], B = rings[k + 1]; for (let i = 0; i < 4; i++) { const j = (i + 1) % 4; face(ctx, [A[i], A[j], B[j], B[i]], c); } }
}
