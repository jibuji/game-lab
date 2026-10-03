import * as THREE from "three";
import { COLORS } from "../config.js";

/**
 * Cel-shading toolkit.
 *
 * The house style is bright, saturated, hand-painted cartoon: flat bands of
 * light, a dark warm outline around every silhouette, and no specular hotspots.
 * MeshToonMaterial + a hard-stepped gradient map gives the bands; an inverted
 * hull gives the outline.
 */

const gradientCache = new Map();

/** Hard-stepped toon ramp. `steps` controls how many shading bands. */
export function toonGradient(steps = 3) {
  if (gradientCache.has(steps)) return gradientCache.get(steps);
  const data = new Uint8Array(steps * 4);
  for (let i = 0; i < steps; i++) {
    // Bias the ramp dark->bright so the shadow side stays readable, not black.
    const t = i / (steps - 1);
    const v = Math.round(255 * (0.42 + 0.58 * Math.pow(t, 0.72)));
    data[i * 4 + 0] = v;
    data[i * 4 + 1] = v;
    data[i * 4 + 2] = v;
    data[i * 4 + 3] = 255;
  }
  const tex = new THREE.DataTexture(data, steps, 1, THREE.RGBAFormat);
  tex.minFilter = THREE.NearestFilter;
  tex.magFilter = THREE.NearestFilter;
  tex.generateMipmaps = false;
  tex.needsUpdate = true;
  gradientCache.set(steps, tex);
  return tex;
}

export const OUTLINE_MATERIAL = new THREE.MeshBasicMaterial({
  color: COLORS.outline,
  side: THREE.BackSide,
  fog: false,
});

/**
 * Give a mesh a cartoon outline by adding an inverted-hull shell as a child.
 * `thickness` is in world units so it reads consistently across the scene.
 */
export function addOutline(mesh, thickness = 0.035, material = OUTLINE_MATERIAL) {
  const shell = new THREE.Mesh(mesh.geometry, material);
  shell.name = "outline";
  shell.userData.isOutline = true;
  // Scale the hull along normals so thickness is uniform regardless of scale.
  const posAttr = mesh.geometry.attributes.position;
  if (!mesh.geometry.userData._outlineNormals) {
    mesh.geometry.computeVertexNormals();
  }
  const normals = mesh.geometry.attributes.normal;
  const positions = mesh.geometry.attributes.position;
  const expanded = new Float32Array(positions.count * 3);
  for (let i = 0; i < positions.count; i++) {
    expanded[i * 3 + 0] = positions.getX(i) + normals.getX(i) * thickness;
    expanded[i * 3 + 1] = positions.getY(i) + normals.getY(i) * thickness;
    expanded[i * 3 + 2] = positions.getZ(i) + normals.getZ(i) * thickness;
  }
  const shellGeo = new THREE.BufferGeometry();
  shellGeo.setAttribute("position", new THREE.BufferAttribute(expanded, 3));
  shellGeo.computeVertexNormals();
  shell.geometry = shellGeo;
  mesh.add(shell);
  return mesh;
}

/** Recursively outline every mesh under `root`. */
export function outlineTree(root, thickness = 0.03) {
  const targets = [];
  root.traverse((o) => {
    if (o.isMesh && !o.userData.isOutline && !o.userData.noOutline) targets.push(o);
  });
  for (const m of targets) addOutline(m, thickness);
  return root;
}

/** Toon material preset. Extra THREE.MeshToonMaterial props (map, alphaTest…)
 *  are passed straight through, so this is the one material factory to use. */
export function toonMat(color, opts = {}) {
  const { steps = 3, ...rest } = opts;
  return new THREE.MeshToonMaterial({ color, gradientMap: toonGradient(steps), ...rest });
}

/** Unlit flat material for things that should not react to light (UI-ish marks). */
export function flatMat(color, opts = {}) {
  return new THREE.MeshBasicMaterial({ color, ...opts });
}

/** Standard surface with a procedural texture and matching toon response. */
export function surfaceMat({ color = 0xffffff, map = null, steps = 3, ...rest } = {}) {
  return new THREE.MeshToonMaterial({ color, map, gradientMap: toonGradient(steps), ...rest });
}
