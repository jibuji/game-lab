// A trackside crowd: params.lines = [{ pts:[[x,z]..], n:[nx,nz] away from the road }], rows deep, a toy
// spectator every `gap` m — most standing, a third with their arms in the air, a few carrying flags.
// The back row stands on a timber riser so the crowd has a third dimension instead of being a stripe.
//
// The whole thing goes through a Batch: a hundred and forty spectators, each in one of a dozen colours,
// used to cost a draw group per body per colour per hat. Now the group count is the size of the palette.
//
// Three params decide whether a crowd reads as a crowd or as a hedge, and all three are placement-side:
//   scale   figure size. The reference's spectators are 4-5 px tall at the far stand; ours were half a
//           metre across, which at 40 m is a row of lozenges. Narrower and shorter, they are confetti.
//   pitch   metres between rows. A crowd packed to 0.6 m has no sky showing through it.
//   go      groundOrigin [x,z]. `lines` stay in WORLD metres; the object itself is placed in whichever
//           128 m cell owns its feet, and the ground under every figure is sampled at (x+z) minus the
//           height under the feet, so the run can be bucketed with everything else on that stretch.
import { hull8, beam, Batch, pick } from "../lib/mesh.js";
// Fifteen, not thirty: the crowd reads as confetti at 40 m, and every colour in here is a draw group the
// whole circuit pays for on every frame. What a spectator is at that distance is its hue, not its shirt.
const SHIRT = ["#d9483b", "#3a5f9e", "#f2c14e", "#4f8f52", "#f4f1e8", "#7fb8de"];
const SKIN = ["#f1c9a5", "#a8714f", "#6e4a33"];
const TROUSER = ["#2a3a5a", "#3a3a3a", "#26355c"];
const HAIR = ["#3a2a20", "#151515", "#8fb8de"];
const FLAGCOL = ["#d9483b", "#f2c14e", "#3a5f9e", "#4f8f52"];
function rng(seed) { let a = seed >>> 0; return () => { a = (a + 0x6d2b79f5) >>> 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
function walk(pts, gap, fn) {
  for (let i = 0; i < pts.length - 1; i++) {
    const [ax, az] = pts[i], [bx, bz] = pts[i + 1], L = Math.hypot(bx - ax, bz - az), tx = (bx - ax) / L, tz = (bz - az) / L;
    for (let s = gap / 2; s < L; s += gap) fn(ax + tx * s, az + tz * s, tx, tz);
  }
}
export function geometry(ctx) {
  const { lines = [], rows = 2, gap = 0.75, fill = 0.85, seed = 1, scale = 1, pitch = 0.8, go = null } = ctx.params;
  const R = rng(seed), lod = ctx.lod;
  const b = new Batch(ctx);
  const put = (key, draw) => b.add(key, { color: key.slice(key.indexOf(":") + 1), roughness: 0.85 }, draw);
  // Where the ground is sampled from, and how far below the feet it was when the mesh was built.
  const [gx, gz] = go ?? [0, 0];
  const gy0 = ctx.groundY(gx, gz);

  for (const ln of lines) {
    const [nx, nz] = ln.n;
    walk(ln.pts, gap, (x, z, tx, tz) => {
      for (let r = 0; r < rows; r++) {
        const ox = x + nx * (r * pitch + R() * 0.15) + tx * (R() - 0.5) * 0.25, oz = z + nz * (r * pitch + R() * 0.15) + tz * (R() - 0.5) * 0.25;
        const g = ctx.groundY(ox + gx, oz + gz) - gy0 + r * 0.34;
        const P = (u, y, v) => [ox + tx * u + nx * v, g + y, oz + tz * u + nz * v];
        const lb = (c, u0, u1, y0, y1, v0, v1) =>
          hull8(c, [P(u0, y0, v0), P(u1, y0, v0), P(u1, y0, v1), P(u0, y0, v1), P(u0, y1, v0), P(u1, y1, v0), P(u1, y1, v1), P(u0, y1, v1)], true);
        // The timber riser the back row stands on. Only the LAST row carries one: the row in front of it
        // hides every riser but its own, and a riser per figure per row was the single biggest thing in
        // the frame budget on a circuit with a crowd down both sides of it.
        if (r > 0 && r === rows - 1) put("riser:#6b4a2a", (c) => lb(c, -gap / 2 - 0.02, gap / 2 + 0.02, -0.45 - 0.3, 0, -pitch * 0.45, pitch * 0.45));
        if (R() > fill) continue;
        // A toy spectator, 1.5 m tall and 0.38 m across the shoulders — the proportions of a person seen
        // from 40 m, not the half-metre lozenge this used to be.
        const s = scale * (0.92 + R() * 0.16);
        const shirt = pick(SHIRT, R()), skin = pick(SKIN, R());
        put("legs:" + pick(TROUSER, R()), (c) => lb(c, -0.15 * s, 0.15 * s, 0, 0.66 * s, -0.1 * s, 0.1 * s));
        put("shirt:" + shirt, (c) => lb(c, -0.19 * s, 0.19 * s, 0.56 * s, 1.24 * s, -0.12 * s, 0.12 * s));
        put("skin:" + skin, (c) => lb(c, -0.11 * s, 0.11 * s, 1.24 * s, 1.5 * s, -0.11 * s, 0.11 * s));
        // Arms, caps and flags are the front row's business. A back row two ranks deep reads as a band of
        // colour at any distance that shows it, and every arm here is two more beams per body.
        if (r > 0 || lod >= 3) continue;
        // arms up for a third of them, a cap for a quarter of the rest, a flag for one in twenty
        if (R() < 0.34) for (const s2 of [-1, 1]) put("shirt:" + shirt, (c) => beam(c, P(s2 * 0.22 * s, 1.16 * s, 0), P(s2 * 0.32 * s, 1.66 * s, -0.05), 0.1 * s));
        else if (R() < 0.34) put("hair:" + pick(HAIR, R()), (c) => lb(c, -0.14 * s, 0.14 * s, 1.46 * s, 1.57 * s, -0.14 * s, 0.14 * s));
        if (R() > 0.95) {
          put("hair:#3a2a20", (c) => beam(c, P(0.36 * s, 1.7 * s, -0.05), P(0.39 * s, 2.4 * s, -0.05), 0.035));
          const fc = pick(FLAGCOL, R());
          put("shirt:" + fc, (c) => c.quad(...P(0.39 * s, 2.4 * s, -0.05), ...P(0.95 * s, 2.33 * s, -0.05), ...P(0.95 * s, 2.0 * s, -0.05), ...P(0.39 * s, 2.05 * s, -0.05)));
        }
      }
    });
  }
  b.flush();
}
export function collider() { return null; }