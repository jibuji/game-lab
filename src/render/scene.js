import * as THREE from "three";
import { COLORS } from "../config.js";
import { skyTexture } from "./textures.js";

/**
 * Scene, lighting and atmosphere.
 *
 * Lighting is deliberately three-point and warm: a strong key from the upper
 * left (the "sun" of the lawn), a cool sky bounce, and a soft fill from the
 * camera side so shadowed zombie faces stay readable rather than muddy.
 */
export function createScene() {
  const scene = new THREE.Scene();
  scene.background = skyTexture();
  scene.fog = new THREE.Fog(0xbfe4f5, 26, 62);

  const hemi = new THREE.HemisphereLight(0xcdf0ff, 0x5c7f3a, 0.95);
  hemi.position.set(0, 12, 0);
  scene.add(hemi);

  const key = new THREE.DirectionalLight(0xfff3d6, 1.55);
  key.position.set(-7, 15, 9);
  key.castShadow = true;
  key.shadow.mapSize.set(2048, 2048);
  key.shadow.camera.left = -14;
  key.shadow.camera.right = 14;
  key.shadow.camera.top = 12;
  key.shadow.camera.bottom = -10;
  key.shadow.camera.near = 1;
  key.shadow.camera.far = 48;
  key.shadow.bias = -0.0012;
  key.shadow.normalBias = 0.03;
  scene.add(key);
  scene.add(key.target);
  key.target.position.set(4, 0, 2);

  const fill = new THREE.DirectionalLight(0xbfe0ff, 0.42);
  fill.position.set(9, 6, 12);
  scene.add(fill);

  const rim = new THREE.DirectionalLight(0xffd9a0, 0.3);
  rim.position.set(12, 4, -8);
  scene.add(rim);

  return { scene, lights: { hemi, key, fill, rim } };
}

/** A large flat ground disc that catches shadows outside the lawn bounds. */
export function createBackdropGround(radius = 90) {
  const geo = new THREE.CircleGeometry(radius, 48);
  geo.rotateX(-Math.PI / 2);
  const mat = new THREE.MeshBasicMaterial({ color: 0x6aa845 });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.position.y = -0.02;
  mesh.name = "backdrop";
  mesh.receiveShadow = false;
  return mesh;
}

export const PALETTE = COLORS;
