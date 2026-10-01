// The tank belts' cleats (templates/tank.js child "treads"): steel cleats on rubber, run along each belt at
// its own speed. params rateL/rateR = belt speed m/s (+ forward), offL/offR = phase kept continuous by
// scripts/tank.js when a rate changes (off += now*(old-new)). Local frame = the hull's (x < 0 left belt).
import { positionLocal, time, select, float, color, mix, smoothstep, fract, sign } from "builtin/tsl";
import { MeshStandardNodeMaterial } from "builtin/three";
const PITCH = 0.28;
export function material(ctx) {
  const m = new MeshStandardNodeMaterial();
  const p = positionLocal, left = p.x.lessThan(0);
  const rate = select(left, ctx.param("rateL", 0), ctx.param("rateR", 0));
  const off = select(left, ctx.param("offL", 0), ctx.param("offR", 0));
  const dir = select(p.y.lessThan(0.1), float(1), float(-1));
  const s = p.z.mul(dir).add(p.y.mul(sign(p.z)));
  const f = fract(s.sub(time.mul(rate)).sub(off).mul(1 / PITCH));
  const cleat = smoothstep(0.06, 0.12, f).mul(float(1).sub(smoothstep(0.5, 0.56, f)));
  m.colorNode = mix(color("#18191b"), color("#55585e"), cleat);
  m.roughnessNode = mix(float(0.92), float(0.45), cleat);
  m.metalnessNode = mix(float(0.05), float(0.6), cleat);
  return m;
}
