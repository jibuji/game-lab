// The racing tank's body: one scripted geometry, four parts. params.part "hull" (the dynamic hull row:
// fenders, stepped stern, sloped glacis), "treads" (the belts), "turret" (its own child, so the gun can
// traverse) or "barrel" (a child at the mantlet face, so it can recoil). params.color paints the tank.
// Origin at the feet, -Z forward; the belts' visual ground is y -0.3 (the springs hold the feet 0.3 m over
// the road). The barrel child stands at (0, 1.47, -1.35); its geometry rides BY (+0.33) so the bore axis is
// hull y 1.80. Muzzle tip: hull-local (0, 1.80, -4.85) (tank.yml muzzle).
//
// SILHOUETTE. This is the whole of the tank's read at 40-80 m, so the shape is authored to match the
// reference frame for frame rather than as a plausible hull: from directly behind, a *stepped toy*. The
// stern is a ziggurat — a recessed dark-olive radiator grille framed in body colour, a proud plate of three
// louvre slots, then a tail plate that steps out furthest and carries the warm cream lamps and the two
// exhausts — the low domed turret stands clear above the deck with a circular hatch. Every one of those
// steps is its own box, so each casts its own hard edge: a bevelled silhouette is the one thing a single
// mass never has, and at 60 m the edges are all the player gets.
//
// THE LOWER HALF IS ONE SOLID MASS, and the four numbers below are the whole of it. Read off ref-04 and
// ref-02 at 3x and checked against .shots/p29/side-by-side.png:
//   TUB   |x| <= 1.36      64% of the span (it was 46%): the body between the tracks IS the tank
//   TRACK 1.36 .. 1.98     0.62 m of band, inner face flush with the tub's own side
//   FENDER 1.36 .. 2.14    a 0.16 m lip over the band — it OVERHANGS, by 3.7% of the span
//   SPAN   4.28 m          (5.09 before) · screen height:width 0.76 (0.50 before, reference 0.79-0.81)
// It used to be a 1.37 m plate hung off the sides of a 2.32 m box with a 0.08 m slot of daylight between
// the plate and the band under it, and four lumps of bare machinery standing outboard of the band — the
// "slab on stilts" a critic measured frame against frame. The fender's underside now sits BELOW the
// band's top run, so the two interpenetrate and there is no slot anywhere; the band's top run runs up
// into it; and nothing is drawn outboard of the band except its own links.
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

// THE SIX VALUES. Every tank wears the same six whatever its paint, which is what makes one read at 40 m in
// a pack of six: body, body-shade, body-light, the dark olive of grille and stowage, black, and the warm
// cream of the lamps. Only the first three move with P.color. The olive and the cream are fixed ON PURPOSE —
// they are the reference's own non-paint values, and a tail lamp in a colour that occurs nowhere else in the
// palette is the loudest thing in a frame and the cheapest thing to get wrong.
// (ctx.emissive takes a COLOUR STRING. It was being handed three numbers, which parseColor cannot read and
// answers with its [1,0,1] fallback — so both the stern lamps and the headlights have been rendering pure
// magenta on every tank in the game.)
// The shade factor is 0.68 and not 0.55 because 0.55 was measurably too dark against the reference: the lit
// body sampled at luma 97 (the reference's: 98) but the shaded rear plate at 44 against the reference's 62.
// That is a contrast of 2.2 to 1 where the reference has 1.6 to 1 — the tank was reading as a hard little
// silhouette with no form on it. The olive is set by the same measurement: the reference's grille is luma 30
// and ours came out at 27, and the reference's track is luma 25 against our 15 — near-black, but COOL
// near-black, which is why the rubber below is #31353c and not the neutral #1c1e21 it was.
const OLIVE = "#4a5547";      // the radiator grille
const STOWAGE = "#72834a";   // olive stowage boxes on the guards
const STOWAGE_D = "#4a5730"; // their strap lines
const BLACK = "#1c1e21";
const LAMP = "#f7e3a6";      // the warm cream lamp glass
const LAMP_GLOW = "#ffcf80";

// The gun. The tube alone rides this child; the gun's root is the mantlet jacket, which turret() draws on
// the drum so it stays coaxial with the bore through the whole traverse and the tube can retract into it
// on recoil. The tube is deliberately PALE: it is the one long, light, straight shape on a dark hull, and
// the chase camera looks at the tank from directly behind, so the bore has to be the thing that separates
// the turret from the road beyond it. Grey steel, a fume-extractor bulge, a near-black muzzle brake.
const BY = 0.33; // barrel geometry lift over the child's feet (child y 1.47 -> bore axis 1.80)
function barrel(ctx, lod) {
  const seg = lod >= 4 ? 6 : lod >= 3 ? 8 : 14, y = BY;
  ctx.metalness(0.55); ctx.roughness(0.45);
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

// THE TRACKS: their own child (params.part "treads").
//
// ONE CONTINUOUS RUN. The band is a SINGLE prism per side whose profile is a stadium — a straight top run
// from the front idler to the rear sprocket, a straight bottom run on the visual ground, and a chamfered
// wrap at each end. There is no seam anywhere along it, which is the whole of the critic's third ask: the
// old track was a row of cleat plates hung off a band that stopped short at both ends, so from behind it
// broke into separate blocks and the tank read as a hull on detached pads. The links are a second pass over
// that same outline — a link every PITCH on both straight runs and all the way round each wrap — so the
// step that says "track" comes from the silhouette of one closed loop, not from a row of boxes.
//
// Drawn in their own colours rather than left white for a shader to tint. Renderer.buildScripted builds a
// scripted primitive's materials from the geometry's DRAW GROUPS and never looks at obj.material, so the
// cleat shader in scripts/material-tread.js was never in the picture and every tank in the game carried two
// large near-white slabs down its flanks. The links are what they look like: dark rubber, a steel link
// every PITCH, the same palette the shader uses.
const TX0 = 1.36;                 // the tub's half width == the track's INNER face: the bands touch the hull
const TX1 = 1.98;                 // the track's outer face
const FX = 2.14;                  // the FENDER's outer edge — 0.16 m clear of the track: it overhangs
const TTOP = 0.78, TBOT = -0.30;  // the band's top run and its bottom run (the visual ground)
const IZ = -2.28, IY = 0.24, IR = 0.54;   // the front idler: centre z, centre y, radius
const SZ = 2.00, SY = 0.24, SR = 0.54;    // the rear sprocket
const TP = [
  [IZ - IR, IY], [IZ, TTOP], [SZ, TTOP], [SZ + SR, SY], [SZ, TBOT], [IZ, TBOT],
];
const RUBBER = "#31353c", RUBBER2 = "#3a3f47", CLEAT = "#5c636c";
const TPITCH = 0.40;              // metres between links; scripts/material-tread.js carries the same number
function treads(ctx, lod) {
  ctx.roughness(0.9); ctx.metalness(0.1);
  for (const s of [1, -1]) {
    ctx.color(RUBBER); prismX(ctx, TP, s * TX0, s * TX1);
    // THE LINKS, one pass round the whole outline. On the straight runs they sit inside the band's height
    // and stand 0.06 proud of its outer face, so they read as grousers on a flat band; on the two wraps
    // they are centred ON the arc, which is what gives the rear of the tank its stepped outline. Nothing
    // here comes past the fender's outer edge, so the track can never break the silhouette.
    const q = lod <= 2 ? 7 : lod <= 4 ? 5 : 4, L = 0.105;
    const xa = Math.min(s * (TX1 - 0.17), s * (TX1 + 0.06));
    const xb = Math.max(s * (TX1 - 0.17), s * (TX1 + 0.06));
    const link = (y, z) => box(ctx, xa, y - L, z - L, xb, y + L, z + L);
    ctx.color(CLEAT); ctx.roughness(0.45); ctx.metalness(0.6);
    for (let z = IZ; z <= SZ + 1e-6; z += TPITCH) link(TTOP - L, z);        // top run
    for (let z = SZ; z >= IZ - 1e-6; z -= TPITCH) link(TBOT + L, z);        // bottom run
    ctx.color(RUBBER2); ctx.roughness(0.55); ctx.metalness(0.45);
    for (let i = 0; i <= q; i++) {                                          // round the drive sprocket
      const a = Math.PI / 2 - (i / q) * Math.PI;
      link(SY + Math.sin(a) * SR, SZ + Math.cos(a) * SR);
    }
    for (let i = 0; i <= q; i++) {                                          // round the front idler
      const a = -Math.PI / 2 + (i / q) * Math.PI;
      link(IY + Math.sin(a) * IR, IZ + Math.cos(a) * IR);
    }
    ctx.roughness(0.9); ctx.metalness(0.1);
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
  ctx.color(C); loftY(ctx, oct(1.62, -1.62, 1.86, 0.46), 1.05, oct(1.46, -1.42, 1.68, 0.42), 1.78);
  // The dome. Three rings, each a step in, so the turret reads as a low rounded cap rather than a drum with
  // a lid: the reference's turret is broad and squat, and it is the shoulder line at 1.78 that the eye picks
  // up against the deck at 40 m, not the height.
  ctx.color(C); loftY(ctx, oct(1.46, -1.42, 1.68, 0.42), 1.78, oct(1.30, -1.26, 1.52, 0.38), 1.90);
  ctx.color(L); loftY(ctx, oct(1.30, -1.26, 1.52, 0.38), 1.90, oct(1.02, -0.98, 1.22, 0.30), 1.98);
  ctx.color(D); box(ctx, -0.66, 1.34, -1.82, 0.66, 2.02, -1.3);
  // THE MANTLET JACKET: squared, proud of the drum's front face (hull z -2.10..-1.78, rear buried 0.04 so
  // no coplanar face z-fights the drum's front), as tall as the drum itself (1.36..2.04 vs 1.34..2.02) so
  // the roof line runs on into it — the old root collar rode its crown 0.22 m over the roof, and from the
  // chase camera (3.6 m up, 9 m back) the gun read as a cylinder lying on the drum, a floating stick under
  // traverse (issue #28). It is drawn on the drum, not on the barrel — both yaw about the hull origin as
  // one rigid body — so it stays coaxial with the bore through the whole traverse while the tube alone
  // pitches and recoils into it: the camera sees the gun enter a face, not lie on a roof.
  ctx.metalness(0.55); ctx.roughness(0.45);
  ctx.color("#3b3f45"); box(ctx, -0.44, 1.36, -2.10, 0.44, 2.04, -1.78);
  ctx.metalness(0); ctx.roughness(0.55);   // back to the geometry ctx's own baseline (metalness 0)
  // THE HATCH. A ring sixteen sides round with a domed disc inside it and a handle bar across: the one round
  // shape on the tank, and the reference puts it right on the turret's shoulder where the chase camera sees
  // it. Round matters — the old one was drawn at the facet count of the surrounding prisms and read as a
  // hexagon, which is what made the whole turret look like a box with a lid.
  ctx.color(L); cyl(ctx, "y", 0.52, 0, 0.52, 0.50, 1.955, 2.005, 16);
  ctx.color(D); cyl(ctx, "y", 0.52, 0, 0.52, 0.42, 1.99, 2.055, 16);
  ctx.color(L); box(ctx, 0.40, 2.05, 0.50, 0.64, 2.10, 0.54);
  // the bin across the turret's back: the body SHADE, not olive. The reference carries exactly two olive
  // marks on a tank — one box on each fender — and painting this one olive as well put a row of three boxes
  // across the back of every vehicle in the game, which is the single thing that most made the stern read as
  // a shelf rather than a stepped toy.
  ctx.color(D); box(ctx, -0.62, 1.36, 1.86, 0.62, 1.68, 2.08);
  ctx.color(BLACK); box(ctx, -0.64, 1.34, 1.94, 0.64, 1.70, 2.00);
  if (lod <= 4) { ctx.color(CREAM); box(ctx, -1.45, 1.64, -0.6, 1.45, 1.74, 0.9); } // turret band, reads at range
  if (lod <= 3) {
    ctx.color(L); box(ctx, 0.4, 1.98, 0.5, 0.6, 2.03, 0.6);
    ctx.color(BLACK); box(ctx, -0.92, 1.94, 1.2, -0.88, 3.5, 1.24);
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
  const C = P.color ?? "#d9442b", D = shade(C, 0.68) ?? "#6b7076", L = shade(C, 1.25) ?? C;
  // A louvre blade is the body in shadow, not a black slot: the reference's three slats sample at luma 37
  // against its tail plate's 46, and black-on-blue ones measured 19 and read as three painted stripes.
  const SLAT = shade(C, 0.60) ?? "#4a4f55";
  const STEEL = "#3a3d42", CREAM = "#f4efe2";
  const seg = lod >= 5 ? 5 : lod >= 4 ? 6 : lod >= 3 ? 8 : 14;
  if (P.part === "turret") return turret(ctx, lod, C, L, D);
  // THE ROAD WHEELS, THE FRONT IDLER AND THE DRIVE SPROCKET ARE NOT DRAWN HERE, and that is the change.
  // They used to be: four bare wheels per side standing 0.12 m OUTSIDE the belt's outer face, plus a
  // toothed sprocket disc with a painted hub cap standing 0.26 m outboard of it at the rear corner. Every
  // one of them broke the band's outline — from behind, the lower half of every tank in the game was a
  // clean dark band interrupted by four lumps of machinery sitting off its face, and the only thing
  // separating a lump from the band was a slot you could see the road through. The band is now a closed
  // loop with the links on it, the fender covers everything above TTOP, and the wheels live inside the
  // band where the game's only camera has never been able to see them. That is what pays for the links.
  //
  // lower hull and the upper hull between the tracks: sloped glacis, deck at 1.05, a flat stern face at 2.26
  // for the grille to sit in. The bevel that used to run down to the stern is gone — a sloped rear deck
  // turned the back of the tank into one large soft ramp, and the reference's is a vertical face with the
  // grille pressed into it. Both are now TX0 wide, not 1.15: the tub is 64% of the tank's span where it
  // was 46%, which is the whole of "widen the hull" — the body is a broad low box and the fender is a lip
  // ON it, not a wing hung off the sides of a narrow one.
  ctx.roughness(0.55); ctx.metalness(0.15);
  ctx.color(D); box(ctx, -TX0, -0.1, -2.35, TX0, 0.62, 2.2);
  ctx.color(C); prismX(ctx, [[-2.75, 0.55], [2.26, 0.55], [2.26, 1.05], [-1.3, 1.05], [-2.75, 0.8]], -TX0, TX0);

  // --- THE STERN, as a ziggurat. Four steps, four hard edges, and they are what the tank IS from behind.
  // Top down: a recessed dark-olive radiator grille inside a body-colour frame, the louvre plate standing
  // 0.16 proud of it, then the tail plate standing 0.14 proud of that and carrying the lamps and the stacks.
  // Their widths are measured, not guessed: read off ref-04 at 3x the grille is 0.42 of the tank's span, and
  // these are 0.45 of ours (the span came in 16% narrower, the stern did not have to). Widening them with the
  // tub instead — the first attempt — put the grille at 0.53 and turned the back of the tank into one broad
  // slab with the fenders reduced to small lips, which is the same error the old tank made in reverse.
  ctx.color(OLIVE); box(ctx, -0.96, 0.62, 2.24, 0.96, 0.96, 2.34);          // the grille, sunk between its lips
  ctx.color(L); box(ctx, -1.06, 0.98, 2.26, 1.06, 1.06, 2.40);             // the lip over it, lit from above
  ctx.color(C); box(ctx, -1.06, 0.52, 2.26, 1.06, 0.60, 2.40);             // and the one under it
  ctx.color(C); box(ctx, -1.12, 0.26, 2.26, 1.12, 0.52, 2.42);             // the louvre plate
  ctx.color(SLAT);                                                          // three blades, proud of the plate
  for (let i = 0; i < 3; i++) { const y = 0.31 + i * 0.07; box(ctx, -0.86, y, 2.42, 0.86, y + 0.045, 2.428); }
  ctx.color(C); box(ctx, -1.20, -0.12, 2.20, 1.20, 0.26, 2.54);            // the tail plate

  for (const s of [1, -1]) {
    const xi = s * TX0, xo = s * FX;
    // THE FENDER, as a solid wing over the band. Two pieces and both of them matter: the plate, whose
    // underside sits at 0.70 — BELOW the band's top run at TTOP 0.78, so the band runs up into it and there
    // is no daylight anywhere over the track; and the lip, which hangs 0.22 m down the band's outer face so
    // the overhang reads as an overhang instead of as a paper plate with the road under it. The fender's
    // outer edge clears the band's outer face by FX - TX1 = 0.16 m, which is 3.7% of the tank's span: the
    // margin the reference's own frame shows, where the wing's edge sits just outside the dark band below it.
    ctx.color(C); prismX(ctx, [[-2.74, 0.70], [-2.48, 0.74], [1.60, 0.74], [1.82, 0.98], [-2.48, 0.98], [-2.74, 0.92]], Math.min(xi, xo), Math.max(xi, xo));
    ctx.color(D); box(ctx, s > 0 ? FX - 0.10 : -FX, 0.52, -2.62, s > 0 ? FX : -FX + 0.10, 0.76, 1.66);
    ctx.color(CREAM); box(ctx, s > 0 ? FX : -FX - 0.025, 0.80, -2.3, s > 0 ? FX + 0.025 : -FX, 0.86, 1.3);
    ctx.color(D); box(ctx, s > 0 ? FX - 0.08 : -FX - 0.025, 0.70, -2.5, s > 0 ? FX + 0.025 : -FX + 0.08, 0.76, 1.25);
    // the tail lamp: warm cream, the reference's own colour, lit from inside. It used to be handed to
    // ctx.emissive as three numbers, which is not a colour, and every tank in the game has worn two magenta
    // rectangles on its tail ever since — the loudest thing in the frame and in no other part of the palette.
    ctx.color(LAMP); ctx.emissive(LAMP_GLOW);
    box(ctx, s > 0 ? 0.86 : -1.16, 0.00, 2.54, s > 0 ? 1.16 : -0.86, 0.15, 2.578);
    ctx.emissive(null);
    // headlights on the guard fronts
    const ha = s > 0 ? 1.62 : -2.02, hb = s > 0 ? 2.02 : -1.62;
    ctx.color(LAMP); box(ctx, ha, 0.86, -2.6, hb, 1.08, -2.38);
    ctx.emissive("#fff0cc"); box(ctx, ha + 0.04, 0.90, -2.63, hb - 0.04, 1.04, -2.6); ctx.emissive(null);
    // exhausts out of the tail plate, between the lamps: black tubes with a blacker bore
    ctx.metalness(0.6); ctx.color(BLACK); cyl(ctx, "z", s * 0.46, 0.06, 0, 0.11, 2.54, 2.86, seg);
    ctx.color("#0b0c0d"); cyl(ctx, "z", s * 0.46, 0.06, 0, 0.072, 2.855, 2.862, seg); ctx.metalness(0.15);
    if (lod <= 2) { // tow hooks, headlight guards, smoke dischargers on the turret cheeks
      ctx.color(STEEL); box(ctx, s * 0.6 - 0.08, 0.36, -2.95, s * 0.6 + 0.08, 0.5, -2.84);
      ctx.color(D); box(ctx, ha - 0.03, 1.08, -2.64, hb + 0.03, 1.11, -2.38);
      ctx.color("#2e3136"); for (let i = 0; i < 3; i++) cyl(ctx, "z", s * 1.25, 1.98 + i * 0.1, 0, 0.06, -1.1 - i * 0.02, -1.4, 8);
    }
  }
  // front bumper between the fenders
  ctx.color(D); box(ctx, -TX0, 0.42, -2.9, TX0, 0.6, -2.66);
  if (lod <= 2) {
    ctx.color(D); for (let i = 0; i < 4; i++) box(ctx, -1.02 + i * 0.52, 0.95, -2.5, -0.76 + i * 0.52, 1.07, -2.34);
    ctx.color("#1c1d20"); for (let i = 0; i < 4; i++) box(ctx, -1.08 + i * 0.52, 0.64, -2.72, -0.72 + i * 0.52, 0.86, -2.66);
  }
  // THE STOWAGE BOXES on the fenders. Olive boxes lying fore-and-aft with two strap lines round them, which
  // is the reference's mark. They sit well outboard so the fender's own top plate — the broad lit surface
  // either side of the hull, which is most of what the reference's wide fenders contribute to the
  // silhouette — is left showing.
  ctx.color(STOWAGE); ctx.roughness(0.6);
  for (const s of [1, -1]) {
    box(ctx, s > 0 ? 1.56 : -1.94, 0.98, -0.80, s > 0 ? 1.94 : -1.56, 1.30, 0.26);
    ctx.color(STOWAGE_D);
    for (const z of [-0.44, -0.06]) box(ctx, s > 0 ? 1.53 : -1.97, 0.95, z, s > 0 ? 1.97 : -1.53, 1.33, z + 0.07);
    ctx.color(STOWAGE);
  }
  // THE TURRET IS NOT DRAWN HERE. It used to be: the hull carried a second, slightly taller copy of the same
  // faceted drum that the "turret" child also draws, so two near-coincident surfaces z-fought along every
  // silhouette edge and chewed notches out of the one shape a player identifies the tank by. The drum is its
  // own part now (turret(), above) and the hull stops at the deck; all that is left up here is the ring the
  // drum turns on, which shows as a dark collar where the turret meets the deck.
  ctx.roughness(0.55);
  ctx.color(D); cyl(ctx, "y", 0, 0, 0.1, 1.38, 1.00, 1.10, seg + 4);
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
