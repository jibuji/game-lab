// Bunting strung between poles: the triangular flags the start line and the village street are hung
// with. params.spans = [[ax, az, bx, bz, ya, yb], ...] in metres LOCAL to the object's feet — the two
// ends of the line, and how high above the feet each end is tied. A five-number span gives both ends
// the same height. params.posts draws the timber poles (default true), params.sag how deep it hangs.
//
// Motion, like the flags: one object per span with its feet at ONE pole, so a few degrees of yaw reads
// as a line being buffeted rather than a string being torn off its anchors.
import { beam, box, Batch, pick } from "../lib/mesh.js";
// Bright, never dark: a pennant seen from underneath is backlit, and a navy triangle reads as a hole
// in the sky rather than as bunting.
const COL = ["#d9483b", "#f2c14e", "#7fb8de", "#f4f1e8", "#4f8f52", "#e07a3a", "#b04a8a"];
const CORD = "#2a3a5a";
const TIMBER = "#6b4a2a";

export function geometry(ctx) {
  const p = ctx.params;
  const spans = p.spans ?? [];
  if (!spans.length) return;
  const sag = p.sag ?? 1.15;
  const b = new Batch(ctx);
  const put = (key, colour, draw) => b.add(key, { color: colour, roughness: 0.85 }, draw);

  for (const s of spans) {
    const [ax, az, bx, bz, ya0, yb0] = s;
    const ya = ya0, yb = yb0 ?? ya0;
    const L = Math.hypot(bx - ax, bz - az);
    if (L < 0.2) continue;
    const tx = (bx - ax) / L, tz = (bz - az) / L;
    const pt = (t) => [ax + (bx - ax) * t, ya + (yb - ya) * t - sag * 4 * t * (1 - t), az + (bz - az) * t];
    put("cord", CORD, (c) => { for (let k = 0; k < 10; k++) beam(c, pt(k / 10), pt((k + 1) / 10), 0.05); });
    if (ctx.lod >= 4) continue;
    // triangular pennants, each on its own side of the cord, so the line has a twist in it
    const n = Math.max(3, Math.floor(L / 0.75));
    for (let i = 1; i < n; i++) {
      const m = pt(i / n), a = pt((i - 0.34) / n), e = pt((i + 0.34) / n);
      const side = i % 2 ? 1 : -1;
      const d = [m[0] - tz * 0.03 * side, m[1] - 0.55, m[2] + tx * 0.03 * side];
      const col = pick(COL, (i + Math.round(ax)) / n);
      put("pen:" + col, col, (c) => {
        c.tri(a[0], a[1], a[2], e[0], e[1], e[2], d[0], d[1], d[2]);
        c.tri(e[0], e[1], e[2], a[0], a[1], a[2], d[0], d[1], d[2]);
      });
    }
  }
  // the poles the line is tied to: timber, capped, sunk below the feet so a slope never shows daylight
  if (p.posts !== false) {
    for (const s of spans) {
      const [ax, az, bx, bz, ya0, yb0] = s, ya = ya0, yb = yb0 ?? ya0;
      put("post", TIMBER, (c) => { box(c, ax, -1.2, az, 0.2, ya + 0.7, 0.2); });
      put("post", TIMBER, (c) => { box(c, bx, -1.2, bz, 0.2, (yb ?? ya) + 0.7, 0.2); });
      // a lashing at each end, so the cord is tied to something
      put("lash", "#f2c14e", (c) => { box(c, ax, ya - 0.22, az, 0.26, 0.18, 0.26); box(c, bx, (yb ?? ya) - 0.22, bz, 0.26, 0.18, 0.26); });
    }
  }
  b.flush();
}
export function collider() { return null; }

// The wind. Only a bunting object that asks for it (params.swing) answers, and it swings about the
// foot of the first pole — the anchor that does not move.
export function update(ctx) {
  const p = ctx.self.primitive?.params;
  if (!p || !p.swing) return;
  const s = ctx.self.state;
  if (s.y0 == null) s.y0 = ctx.self.rotation?.yaw ?? 0;
  const t = ctx.now() / 1000;
  const w = Math.sin(t * 0.42 * 6.2832 + (p.phase ?? 0)) * 0.7 + Math.sin(t * 1.15 + 0.8) * 0.3;
  ctx.self.rotation = { yaw: s.y0 + w * (p.swing ?? 3), pitch: w * (p.swing ?? 3) * 0.5 };
}