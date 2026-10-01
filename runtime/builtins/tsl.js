// builtin/tsl — the small shader-node vocabulary the material scripts import, mapped onto three.js TSL.
// These are the node-graph builders (positionLocal, time, select, color, mix, smoothstep, fract, sign)
// plus a few numeric helpers. They compose into a node graph handed to a material's colorNode/normalNode.

import {
  positionLocal, time, select, float, color, mix, smoothstep, fract, sign, clamp, pow, max, min, abs,
  dot, normalize, vec3, oneMinus, PI, sin, cos, floor, step, length, cross, sub, add, mul, div,
  positionWorld, normalLocal, uniform, varying, attribute, cameraPosition, modelWorldMatrix,
  mx_noise_float, mx_fractal_noise_float, mx_worley_noise_float,
} from "three/tsl";

export {
  positionLocal, time, select, float, color, mix, smoothstep, fract, sign, clamp, pow, max, min, abs,
  dot, normalize, vec3, oneMinus, PI, sin, cos, floor, step, length, cross, sub, add, mul, div,
  positionWorld, normalLocal, uniform, varying, attribute, cameraPosition, modelWorldMatrix,
  mx_noise_float, mx_fractal_noise_float, mx_worley_noise_float,
};

// Node helpers the scripts call with plain JS numbers, wrapped as constants.
export const n = (v) => float(v);
export const vec = (x, y, z) => vec3(float(x), float(y), float(z));
