// Bunting strung across the street: params.spans = [[ax, az, bx, bz, y]] (y above ground at the ends).
import { beam, face } from "../lib/mesh.js";
const COL = ["#d9483b", "#f2c14e", "#4a6fa5", "#f4f1e8", "#7fb069"];
export function geometry(ctx) {
  for (const [ax, az, bx, bz, y] of ctx.params.spans ?? []) {
    const ya = ctx.groundY(ax, az) + y, yb = ctx.groundY(bx, bz) + y, L = Math.hypot(bx - ax, bz - az), n = Math.floor(L / 0.6);
    const pt = (t) => [ax + (bx - ax) * t, ya + (yb - ya) * t - 1.1 * 4 * t * (1 - t), az + (bz - az) * t];
    ctx.color("oklch(0.3 0.01 260)");
    for (let k = 0; k < 8; k++) beam(ctx, pt(k / 8), pt((k + 1) / 8), 0.035);
    if (ctx.lod >= 4) continue;
    for (let i = 1; i < n; i++) {
      const a = pt((i - 0.3) / n), b = pt((i + 0.3) / n), m = pt(i / n);
      ctx.color(COL[i % COL.length]); ctx.roughness(0.9);
      face(ctx, [m[0] + (bz - az) / L, m[1] - 0.2, m[2] - (bx - ax) / L], [a, b, [m[0], m[1] - 0.5, m[2]]]);
    }
  }
}
export function collider() { return null; }
