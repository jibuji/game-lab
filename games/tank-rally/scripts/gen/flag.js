// A flag on a pole. params:
//   pole    false draws the CLOTH alone, hung from the object's own origin — which is what lets a
//           behaviour swing it about the hoist without the pole bending with it
//   h       pole height (m) · w, hh  cloth size · color, color2 (a second band) · checker
//   amp     how far the cloth swings, degrees · rate  swings a second · phase  where in the gust
//
// update() is the wind. The renderer bakes a mesh once, so motion has to come from the transform: the
// cloth is its own object, hung from the top of a pole that never moves, and a few degrees of yaw on
// the hoist reads at 60 m exactly as a flag does. Two harmonics, so it never sounds like a metronome.
import { cyl, box, Batch } from "../lib/mesh.js";

function cloth(ctx, { w, hh, color, color2, checker, phase, band }) {
  const nu = ctx.lod >= 3 ? 3 : 7, nv = 3;
  const P = (u, v) => [u * w, -v * hh - Math.sin(u * 1.4 + v * 0.6 + phase) * 0.06 * u,
    Math.sin(u * 4.1 + v * 0.9 + phase) * 0.34 * Math.pow(u, 1.35)];
  const b = new Batch(ctx);
  const key = (c) => (checker ? `ck:${c}` : `fl:${c}`);
  for (let i = 0; i < nu; i++) for (let j = 0; j < nv; j++) {
    const u0 = i / nu, u1 = (i + 1) / nu, v0 = j / nv, v1 = (j + 1) / nv;
    const col = checker
      ? ((Math.floor(u0 * 8) + j) % 2 ? "#f4f1e8" : "#151515")
      : (color2 && j === band ? color2 : color);
    const q = [P(u0, v0), P(u1, v0), P(u1, v1), P(u0, v1)];
    b.add(key(col), { color: col, roughness: checker ? 0.6 : 0.85 }, (c) => {
      // both windings: a flag is seen from behind as often as from in front, and the pieces either side
      // of the grandstand face opposite ways
      c.quad(...q[0], ...q[1], ...q[2], ...q[3]);
      c.quad(...q[3], ...q[2], ...q[1], ...q[0]);
    });
  }
  b.flush();
}

export function geometry(ctx) {
  const p = ctx.params;
  const { color = "#d9483b", color2 = null, h = 6, checker = false, w = 2.4, hh = 1.45, phase = 0, band = 1 } = p;
  if (p.pole === false) return cloth(ctx, { w, hh, color, color2, checker, phase, band });

  ctx.color("oklch(0.92 0.01 250)"); ctx.metalness(0.6); ctx.roughness(0.35);
  cyl(ctx, 0, -0.6, 0, 0.075, 0.055, h + 0.6, 6);
  // a cast base and a gold finial: without them a flagpole is a white line in the sky
  ctx.color("oklch(0.7 0.01 250)"); ctx.metalness(0.2); ctx.roughness(0.6);
  cyl(ctx, 0, -0.5, 0, 0.42, 0.3, 0.5, 6);
  ctx.color("#f2c14e"); ctx.metalness(0.7); cyl(ctx, 0, h, 0, 0.11, 0.09, 0.22, 6);
  ctx.metalness(0); ctx.roughness(0.8);
  // the halyard, so the cloth has something to hang from
  box(ctx, 0.02, h - 0.12, 0, 0.06, 0.24, 0.06);
  cloth(ctx, { w, hh, color, color2, checker, phase, band });
}
export function collider() { return null; }

// The wind. Only a cloth object carries a behaviour, and only a cloth object answers here.
export function update(ctx) {
  const p = ctx.self.primitive?.params;
  if (!p || p.pole !== false) return;
  const s = ctx.self.state;
  if (s.y0 == null) s.y0 = ctx.self.rotation?.yaw ?? 0;
  const t = ctx.now() / 1000;
  const a = (p.amp ?? 9) * (Math.sin(t * (p.rate ?? 0.6) * 6.2832 + (p.phase ?? 0)) * 0.72
    + Math.sin(t * (p.rate ?? 0.6) * 2.7 + 1.9) * 0.28);
  ctx.self.yaw = s.y0 + a;
  // a little lift and dip on top, so the flag is not a rotating board
  ctx.self.rotation = { yaw: s.y0 + a, pitch: 2.5 * Math.sin(t * (p.rate ?? 0.6) * 4.1 + 0.6) };
}