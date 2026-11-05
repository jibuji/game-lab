// builtin/lighting — the sun as a plain value, and as shader nodes when a material script asks.
//
// The renderer owns the single source of truth for "where is the sun and how bright is it"; it writes
// that here once per frame (setSun). Material scripts then read the same two numbers instead of
// guessing their own, so a blade of grass and the ground it stands in agree about where the light
// comes from.
//
// The TSL half (uniform nodes a node-material script composes into its own graph) is built on first
// ask, not at import: `three/tsl` resolves to the whole WebGPU build of three, and nothing on a live
// boot renders node materials through it — so a page that never asks never downloads the second
// build, and the "Multiple instances of Three.js" warning never fires. A material script that wants
// the nodes awaits sunNodes() and gets them seeded with everything setSun has written so far.

const dir = { x: 0.35, y: 0.85, z: 0.4 }; // unit, from the surface toward the sun
const rad = { r: 1, g: 1, b: 1 };         // the sun's colour × intensity, zero at night

let nodes = null; // the built half, once a material script has asked for it

// direction: a THREE.Vector3-like, normalized here. radiance: { r, g, b } or { x, y, z }, 0..n.
export function setSun(direction, radiance) {
  if (direction) {
    const { x = 0, y = 1, z = 0 } = direction;
    const l = Math.hypot(x, y, z) || 1;
    dir.x = x / l; dir.y = y / l; dir.z = z / l;
    nodes?.dirNode.value.set(dir.x, dir.y, dir.z);
  }
  if (radiance) {
    const { r, g, b, x, y, z } = radiance;
    rad.r = r ?? x ?? 0; rad.g = g ?? y ?? 0; rad.b = b ?? z ?? 0;
    nodes?.radNode.value.set(rad.r, rad.g, rad.b);
  }
}

// The node half: { direction, radiance } (TSL nodes, direction unit length) plus the raw uniform
// nodes setSun keeps writing. Built once; later calls return the same nodes.
export async function sunNodes() {
  nodes ??= await (async () => {
    const { uniform, normalize, vec3 } = await import("three/tsl");
    const dirNode = uniform(vec3(dir.x, dir.y, dir.z));
    const radNode = uniform(vec3(rad.r, rad.g, rad.b));
    return { dirNode, radNode, direction: normalize(dirNode), radiance: radNode };
  })();
  return nodes;
}

export default { setSun, sunNodes };
