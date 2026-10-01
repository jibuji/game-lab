// Paint on the start straight: the checkered start/finish line across the road and a white bracket at
// every grid slot. params.grid: [{x,z}] local to the feet; the road runs along Z, racers face -Z.
import { up } from "../lib/mesh.js";
export function geometry(ctx) {
  const { width = 18, grid = [] } = ctx.params;
  const at = (x, z) => [x, ctx.groundY(x, z) + 0.035, z];
  const rect = (x0, z0, x1, z1) => up(ctx, [at(x0, z0), at(x1, z0), at(x1, z1), at(x0, z1)]);
  ctx.roughness(0.55);
  const n = Math.round(width / 1.0), w = width / n;
  for (let i = 0; i < n; i++) for (let j = 0; j < 3; j++) {
    ctx.color((i + j) % 2 ? "oklch(0.97 0 0)" : "oklch(0.15 0 0)");
    rect(-width / 2 + i * w, -1.5 + j, -width / 2 + (i + 1) * w, -0.5 + j);
  }
  ctx.color("oklch(0.95 0.01 90)");
  for (const s of grid) {
    const f = s.z - 3.1;
    rect(s.x - 1.9, f - 0.3, s.x + 1.9, f);
    rect(s.x - 1.9, f, s.x - 1.6, f + 1.6);
    rect(s.x + 1.6, f, s.x + 1.9, f + 1.6);
  }
}
export function collider() { return null; }
