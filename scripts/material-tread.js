// The tank belts' cleats. The palette lives here and is imported by scripts/gen/tank.js, which draws the
// tracks in these colours: Renderer.buildScripted builds a scripted primitive's materials from the
// geometry's draw groups and never reads obj.material, so a `kind: "scripted"` material is not applied to a
// scripted primitive and this shader has never run in the running game. The tracks used to be drawn
// #ffffff on the assumption that something would tint them, and every tank wore two white slabs down its
// flanks in every frame of the game.
//
// The shader is kept because it is the right way to animate the links, and the runtime grows a node
// material path: if that happens, give the treads child `material: { kind: "scripted", script: <this> }`
// again and the cleats will run at each belt's own speed instead of standing still. params rateL/rateR =
// belt speed m/s (+ forward), offL/offR = phase kept continuous by scripts/tank.js on a rate change
// (off += now*(old-new)). Local frame = the hull's (x < 0 left belt).
import { positionLocal, time, select, float, color, mix, smoothstep, fract, sign } from "builtin/tsl";
import { MeshStandardNodeMaterial } from "builtin/three";

// Rubber, steel cleat — the two colours scripts/gen/tank.js draws the belts in, and the link pitch it lays
// them at. Kept in step with it: the reference's track samples at luma 25 and is a COOL near-black, so
// neither value here is a neutral #1a1a1a any more. If the belts are repainted, repaint this with them or
// the shader and the geometry disagree; the same goes for `pitch`, which is now the TPITCH the geometry
// walks round its closed band with. (Still not wired up — see the note above.)
export const TREAD = { rubber: "#31353c", cleat: "#5c636c", pitch: 0.40 };

export function material(ctx) {
  const m = new MeshStandardNodeMaterial();
  const p = positionLocal, left = p.x.lessThan(0);
  const rate = select(left, ctx.param("rateL", 0), ctx.param("rateR", 0));
  const off = select(left, ctx.param("offL", 0), ctx.param("offR", 0));
  const dir = select(p.y.lessThan(0.1), float(1), float(-1));
  const s = p.z.mul(dir).add(p.y.mul(sign(p.z)));
  const f = fract(s.sub(time.mul(rate)).sub(off).mul(1 / TREAD.pitch));
  const cleat = smoothstep(0.06, 0.12, f).mul(float(1).sub(smoothstep(0.5, 0.56, f)));
  m.colorNode = mix(color(TREAD.rubber), color(TREAD.cleat), cleat);
  m.roughnessNode = mix(float(0.92), float(0.45), cleat);
  m.metalnessNode = mix(float(0.05), float(0.6), cleat);
  return m;
}
