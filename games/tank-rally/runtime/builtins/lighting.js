// builtin/lighting — the sun as a shader value.
//
// The renderer owns the single source of truth for "where is the sun and how bright is it"; it writes
// that into the two uniform nodes below once per frame (setSun). Every material script then reads the
// same two numbers instead of guessing its own, so a blade of grass and the ground it stands in agree
// about where the light is coming from.

import { uniform, normalize, vec3 } from "three/tsl";

const dirNode = uniform(vec3(0.35, 0.85, 0.4));
const radNode = uniform(vec3(1, 1, 1));

// A node pointing from the surface toward the sun. Unit length.
export const sunDirection = normalize(dirNode);
// A node: the sun's colour × intensity, zero at night.
export const sunRadiance = radNode;

// direction: a THREE.Vector3-like, normalized here. radiance: { r, g, b } or { x, y, z }, 0..n.
export function setSun(direction, radiance) {
  if (direction) {
    const { x = 0, y = 1, z = 0 } = direction;
    const l = Math.hypot(x, y, z) || 1;
    dirNode.value.set(x / l, y / l, z / l);
  }
  if (radiance) {
    const { r, g, b, x, y, z } = radiance;
    radNode.value.set(r ?? x ?? 0, g ?? y ?? 0, b ?? z ?? 0);
  }
}

export default { sunDirection, sunRadiance, setSun };