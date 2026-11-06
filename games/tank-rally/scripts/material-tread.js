// The tank belts' cleats, live since issue #10: the treads child carries
// `material: { kind: "scripted", script: <this file> }` (scripts/tank.js wires it) and
// Renderer.buildScripted applies that material to the whole belt mesh, so the cleats run at each
// belt's own speed. params rateL/rateR = belt speed m/s (+ forward), offL/offR = phase kept
// continuous by scripts/tank.js on a rate change (off += now*(old-new), wrapped at TREAD.pitch).
// Local frame = the hull's (x < 0 left belt). scripts/gen/tank.js draws the belts in these same
// colours and lays its links at this same pitch (its TPITCH); keep the two in step or the shader
// and the geometry disagree.
import { positionLocal, time, select, float, color, mix, smoothstep, fract, sign } from "builtin/tsl";
import { MeshStandardNodeMaterial } from "builtin/three";

// Rubber, steel cleat. The reference's track samples at luma 25 and is a COOL near-black, so neither
// value is a neutral #1a1a1a. If the belts are repainted, repaint this with them.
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
