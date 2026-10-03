// A red/white rumble kerb laid along params.pts ([[x,z]] local to its feet), params.w wide, hugging
// the ground. Drawn only: a body rolls over it on the terrain below. The crown stands clear of the tarmac
// ribbon (scripts/gen/road-lines.js) so the kerb reads as a kerb and not as paint under paint.
// Quads are collected colour by colour, so a 200 m kerb is two draw calls instead of fifty.
import { up, resample } from "../lib/mesh.js";
export function geometry(ctx) {
  const { pts = [[0, 0], [0, 10]], w = 1.8, stripe = 1.7 } = ctx.params;
  const S = resample(pts, ctx.lod >= 3 ? stripe * 2 : stripe / 2);
  const lanes = [-w / 2, 0, w / 2], lift = [0.075, 0.14, 0.075];
  const buckets = new Map();
  const quad = (col, a, b, c, d) => { let q = buckets.get(col); if (!q) buckets.set(col, q = []); q.push([a, b, c, d]); };
  const at = (p, k) => { const x = p.x - p.tz * lanes[k], z = p.z + p.tx * lanes[k]; return [x, ctx.groundY(x, z) + lift[k], z]; };
  for (let i = 0; i < S.length - 1; i++) {
    const a = S[i], b = S[i + 1];
    const col = Math.floor(a.d / stripe + 1e-3) % 2 ? "oklch(0.96 0.012 92)" : "oklch(0.53 0.21 27)";
    for (let k = 0; k < 2; k++) quad(col, at(a, k), at(b, k), at(b, k + 1), at(a, k + 1));
  }
  for (const [col, quads] of buckets) { ctx.color(col); ctx.roughness(0.6); ctx.metalness(0); for (const q of quads) up(ctx, q); }
}
export function collider() { return null; }