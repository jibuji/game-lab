// Paint on the start straight: the checkered start/finish line across the road and a white bracket at
// every grid slot. params.grid: [{x,z}] local to the feet; the road runs along Z, racers face -Z.
// The paint rides above the tarmac ribbon (scripts/gen/road-lines.js) so the line is never buried.
// Squares are collected colour by colour: two draw calls for the whole line, not one per square.
import { up } from "../lib/mesh.js";
export function geometry(ctx) {
  const { width = 18, grid = [] } = ctx.params;
  const at = (x, z) => [x, ctx.groundY(x, z) + 0.092, z];
  const buckets = new Map();
  const rect = (col, x0, z0, x1, z1) => {
    let q = buckets.get(col); if (!q) buckets.set(col, q = []);
    q.push([at(x0, z0), at(x1, z0), at(x1, z1), at(x0, z1)]);
  };
  const n = Math.round(width / 1.0), w = width / n;
  for (let i = 0; i < n; i++) for (let j = 0; j < 3; j++) {
    rect((i + j) % 2 ? "oklch(0.97 0 0)" : "oklch(0.15 0 0)",
      -width / 2 + i * w, -1.5 + j, -width / 2 + (i + 1) * w, -0.5 + j);
  }
  for (const s of grid) {
    const f = s.z - 3.1;
    rect("oklch(0.95 0.01 90)", s.x - 1.9, f - 0.3, s.x + 1.9, f);
    rect("oklch(0.95 0.01 90)", s.x - 1.9, f, s.x - 1.6, f + 1.6);
    rect("oklch(0.95 0.01 90)", s.x + 1.6, f, s.x + 1.9, f + 1.6);
  }
  for (const [col, quads] of buckets) { ctx.color(col); ctx.roughness(0.55); ctx.metalness(0); for (const q of quads) up(ctx, q); }
}
export function collider() { return null; }