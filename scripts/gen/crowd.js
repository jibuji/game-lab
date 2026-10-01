// A trackside crowd: params.lines = [{ pts:[[x,z]..], n:[nx,nz] away from the road }], rows deep, figures
// every `gap` m: toy spectators, many cheering, a few waving flags; the back row stands on a timber riser.
import { hull8, beam, face } from "../lib/mesh.js";
const SHIRT = ["#d9483b", "#4a6fa5", "#f2c14e", "#7fb069", "#f4f1e8", "#2a3a5a", "#e07a3a", "#8fb8de", "#b04a8a"];
const SKIN = ["#f1c9a5", "#d9a57e", "#a8714f", "#6e4a33", "#f5d6bc"];
const LEGS = ["#2a3a5a", "#3a3a3a", "#5b4a3f", "#4a6fa5"];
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
  for (const ln of lines) {
    const [nx, nz] = ln.n;
    walk(ln.pts, gap, (x, z, tx, tz) => {
      for (let r = 0; r < rows; r++) {
        const rnd = [R(), R(), R(), R(), R(), R(), R()];
        const ox = x + nx * (r * 0.85 + rnd[0] * 0.15) + tx * (rnd[1] - 0.5) * 0.25, oz = z + nz * (r * 0.85 + rnd[0] * 0.15) + tz * (rnd[1] - 0.5) * 0.25;
        const g = ctx.groundY(ox, oz) + r * 0.45;
        const P = (u, y, v) => [ox + tx * u + nx * v, g + y, oz + tz * u + nz * v];
        const lb = (u0, u1, y0, y1, v0, v1) => hull8(ctx, [P(u0, y0, v0), P(u1, y0, v0), P(u1, y0, v1), P(u0, y0, v1), P(u0, y1, v0), P(u1, y1, v0), P(u1, y1, v1), P(u0, y1, v1)], true);
        if (r > 0 && lod <= 3) { ctx.color("oklch(0.55 0.07 60)"); ctx.roughness(0.9); lb(-gap / 2 - 0.01, gap / 2 + 0.01, -0.45 - 0.3, 0, -0.35, 0.35); }
        if (rnd[2] > fill) continue;
        const sc = 0.9 + rnd[3] * 0.2, shirt = SHIRT[Math.floor(rnd[4] * SHIRT.length)];
        ctx.color(shirt); ctx.roughness(0.85);
        if (lod >= 3) { lb(-0.22, 0.22, 0, 1.7 * sc, -0.14, 0.14); continue; } // one block a figure past close range (laptop GPU budget)
        ctx.color(LEGS[Math.floor(rnd[5] * LEGS.length)]); lb(-0.19, 0.19, 0, 0.8 * sc, -0.12, 0.12);
        ctx.color(shirt); lb(-0.24, 0.24, 0.8 * sc, 1.42 * sc, -0.15, 0.15);
        ctx.color(SKIN[Math.floor(rnd[6] * SKIN.length)]); lb(-0.13, 0.13, 1.44 * sc, 1.72 * sc, -0.13, 0.13);
        if (lod >= 2) continue;
        if (rnd[5] > 0.6) { ctx.color(rnd[5] > 0.8 ? "#d9483b" : "#2a3a5a"); lb(-0.15, 0.15, 1.7 * sc, 1.8 * sc, -0.18, 0.15); }
        ctx.color(shirt);
        const cheer = rnd[3] > 0.45;
        for (const s of [-1, 1]) {
          if (cheer) beam(ctx, P(s * 0.28, 1.36 * sc, 0), P(s * 0.42, 1.95 * sc, -0.05), 0.12);
          else beam(ctx, P(s * 0.3, 1.38 * sc, 0), P(s * 0.32, 0.85 * sc, 0), 0.12);
        }
        if (rnd[4] > 0.9) {
          ctx.color("oklch(0.4 0.03 60)"); beam(ctx, P(0.42, 1.9 * sc, -0.05), P(0.45, 2.7 * sc, -0.05), 0.04);
          ctx.color(SHIRT[Math.floor(rnd[1] * 4)]);
          face(ctx, P(0.8, 2.4 * sc, 0), [P(0.45, 2.7 * sc, -0.05), P(1.1, 2.62 * sc, -0.05), P(1.1, 2.25 * sc, -0.05), P(0.45, 2.3 * sc, -0.05)]);
        }
      }
    });
  }
}
export function collider() { return null; }
