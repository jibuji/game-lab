// A red/white rumble kerb laid along params.pts ([[x,z]] local to its feet), params.w wide, hugging
// the ground. Drawn only: a body rolls over it on the terrain below (8 cm crown).
import { up, resample } from "../lib/mesh.js";
export function geometry(ctx) {
  const { pts = [[0, 0], [0, 10]], w = 1.3, stripe = 1.8 } = ctx.params;
  const S = resample(pts, ctx.lod >= 3 ? stripe * 2 : stripe / 2);
  const lanes = [-w / 2, 0, w / 2], lift = [0.03, 0.09, 0.03];
  for (let i = 0; i < S.length - 1; i++) {
    const a = S[i], b = S[i + 1];
    ctx.color(Math.floor(a.d / stripe + 1e-3) % 2 ? "oklch(0.96 0.01 90)" : "oklch(0.55 0.21 27)");
    ctx.roughness(0.6);
    const at = (p, k) => { const x = p.x - p.tz * lanes[k], z = p.z + p.tx * lanes[k]; return [x, ctx.groundY(x, z) + lift[k], z]; };
    for (let k = 0; k < 2; k++) up(ctx, [at(a, k), at(b, k), at(b, k + 1), at(a, k + 1)]);
  }
}
export function collider() { return null; }
