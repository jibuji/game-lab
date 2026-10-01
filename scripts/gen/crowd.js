// A trackside crowd: params.lines = [{ pts:[[x,z]..], n:[nx,nz] away from the road }], rows deep, a toy
// spectator every `gap` m — most standing, a third with their arms in the air, a few carrying flags.
// The back row stands on a timber riser so the crowd has a third dimension instead of being a stripe.
//
// The whole thing goes through a Batch: a hundred and forty spectators, each in one of a dozen colours,
// used to cost a draw group per body per colour per hat. Now the group count is the size of the palette.
import { hull8, beam, Batch, pick } from "../lib/mesh.js";
const SHIRT = [
  "#d9483b", "#3a5f9e", "#f2c14e", "#4f8f52", "#f4f1e8",
  "#26355c", "#e07a3a", "#7fb8de", "#b04a8a", "#d9d24a",
];
const SKIN = ["#f1c9a5", "#d9a57e", "#a8714f", "#6e4a33", "#f5d6bc"];
const TROUSER = ["#2a3a5a", "#3a3a3a", "#5b4a3f", "#26355c", "#4a6fa5"];
const HAIR = ["#3a2a20", "#6b4a2a", "#151515", "#c8902e"];
const FLAGCOL = ["#d9483b", "#f2c14e", "#3a5f9e", "#f4f1e8", "#4f8f52", "#e07a3a"];
function rng(seed) { let a = seed >>> 0; return () => { a = (a + 0x6d2b79f5) >>> 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
function walk(pts, gap, fn) {
  for (let i = 0; i < pts.length - 1; i++) {
    const [ax, az] = pts[i], [bx, bz] = pts[i + 1], L = Math.hypot(bx - ax, bz - az), tx = (bx - ax) / L, tz = (bz - az) / L;
    for (let s = gap / 2; s < L; s += gap) fn(ax + tx * s, az + tz * s, tx, tz);
  }
}
export function geometry(ctx) {
  const { lines = [], rows = 2, gap = 0.75, fill = 0.85, seed = 1 } = ctx.params;
  const R = rng(seed), lod = ctx.lod;
  const b = new Batch(ctx);
  const put = (key, draw) => b.add(key, { color: key.slice(key.indexOf(":") + 1), roughness: 0.85 }, draw);

  for (const ln of lines) {
    const [nx, nz] = ln.n;
    walk(ln.pts, gap, (x, z, tx, tz) => {
      for (let r = 0; r < rows; r++) {
        const ox = x + nx * (r * 0.82 + R() * 0.15) + tx * (R() - 0.5) * 0.25, oz = z + nz * (r * 0.82 + R() * 0.15) + tz * (R() - 0.5) * 0.25;
        const g = ctx.groundY(ox, oz) + r * 0.34;
        const P = (u, y, v) => [ox + tx * u + nx * v, g + y, oz + tz * u + nz * v];
        const lb = (c, u0, u1, y0, y1, v0, v1) =>
          hull8(c, [P(u0, y0, v0), P(u1, y0, v0), P(u1, y0, v1), P(u0, y0, v1), P(u0, y1, v0), P(u1, y1, v0), P(u1, y1, v1), P(u0, y1, v1)], true);
        // the timber riser the back row stands on: the row behind sits a step higher than the one in front
        if (r > 0) put("riser:#6b4a2a", (c) => lb(c, -gap / 2 - 0.02, gap / 2 + 0.02, -0.45 - 0.3, 0, -0.35, 0.35));
        if (R() > fill) continue;
        const sc = 0.92 + R() * 0.16;
        const shirt = pick(SHIRT, R()), skin = pick(SKIN, R());
        // a person is three blocks: dark legs, a coloured torso, a bare head. Drawn as one tall slab the
        // crowd reads as a picket fence, which is what it looked like before.
        put("legs:" + pick(TROUSER, R()), (c) => lb(c, -0.2, 0.2, 0, 0.78 * sc, -0.13, 0.13));
        put("shirt:" + shirt, (c) => lb(c, -0.25, 0.25, 0.66 * sc, 1.4 * sc, -0.16, 0.16));
        put("skin:" + skin, (c) => lb(c, -0.14, 0.14, 1.4 * sc, 1.68 * sc, -0.14, 0.14));
        if (lod >= 3) continue;
        // arms up for a third of them, a cap for a quarter of the rest, a flag for one in twenty
        if (R() < 0.34) for (const s of [-1, 1]) put("shirt:" + shirt, (c) => beam(c, P(s * 0.28, 1.3 * sc, 0), P(s * 0.4, 1.86 * sc, -0.05), 0.12));
        else if (R() < 0.34) put("hair:" + pick(HAIR, R()), (c) => lb(c, -0.17, 0.17, 1.64 * sc, 1.76 * sc, -0.17, 0.17));
        if (R() > 0.95) {
          put("hair:#3a2a20", (c) => beam(c, P(0.42, 1.9 * sc, -0.05), P(0.45, 2.7 * sc, -0.05), 0.04));
          const fc = pick(FLAGCOL, R());
          put("shirt:" + fc, (c) => c.quad(...P(0.45, 2.7 * sc, -0.05), ...P(1.1, 2.62 * sc, -0.05), ...P(1.1, 2.25 * sc, -0.05), ...P(0.45, 2.3 * sc, -0.05)));
        }
      }
    });
  }
  b.flush();
}
export function collider() { return null; }