import * as THREE from "three";
import { parseColor } from "./color.js";
import { geometry as monsterGeo } from "../../scripts/gen/monster.js";
import { geometry as boardGeo } from "../../scripts/gen/board.js";
import { geometry as barrierGeo } from "../../scripts/gen/barrier.js";
import { geometry as pillarGeo } from "../../scripts/gen/pillar.js";

const SCRIPTS = {
  "scripts/gen/monster.js": monsterGeo,
  "scripts/gen/board.js": boardGeo,
  "scripts/gen/barrier.js": barrierGeo,
  "scripts/gen/pillar.js": pillarGeo,
};

const bucketCache = new Map();

function builder(params) {
  const buckets = [];
  let color = "#ffffff", emissive = null, roughness = 0.7;
  const ensure = () => {
    const last = buckets[buckets.length - 1];
    if (last && last.color === color && last.emissive === emissive && last.roughness === roughness) return last;
    const b = { color, emissive, roughness, pos: [], norm: [] };
    buckets.push(b);
    return b;
  };
  const tri = (ax, ay, az, bx, by, bz, cx, cy, cz) => {
    const b = ensure();
    const ux = bx - ax, uy = by - ay, uz = bz - az;
    const vx = cx - ax, vy = cy - ay, vz = cz - az;
    let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
    const l = Math.hypot(nx, ny, nz) || 1;
    nx /= l; ny /= l; nz /= l;
    b.pos.push(ax, ay, az, bx, by, bz, cx, cy, cz);
    b.norm.push(nx, ny, nz, nx, ny, nz, nx, ny, nz);
  };
  return {
    api: {
      params,
      flat() {},
      smooth() {},
      roughness(v) { roughness = v; },
      metalness() {},
      color(c) { color = c; },
      emissive(c) { emissive = c || null; },
      quad(...v) {
        tri(v[0], v[1], v[2], v[3], v[4], v[5], v[6], v[7], v[8]);
        tri(v[0], v[1], v[2], v[6], v[7], v[8], v[9], v[10], v[11]);
      },
      tri,
    },
    buckets,
  };
}

function groupFromBuckets(buckets) {
  const g = new THREE.Group();
  for (const b of buckets) {
    if (!b.pos.length) continue;
    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.Float32BufferAttribute(b.pos, 3));
    geo.setAttribute("normal", new THREE.Float32BufferAttribute(b.norm, 3));
    const c = parseColor(b.color);
    const e = b.emissive ? parseColor(b.emissive) : { color: new THREE.Color(0, 0, 0), a: 1 };
    const mat = new THREE.MeshStandardMaterial({
      color: c.color,
      emissive: e.color,
      emissiveIntensity: b.emissive ? 1.1 : 0,
      roughness: b.roughness,
      metalness: 0.02,
      flatShading: true,
      side: THREE.DoubleSide,
    });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    g.add(mesh);
  }
  return g;
}

export function scriptedGroup(script, params) {
  const key = script + JSON.stringify(params || {});
  let buckets = bucketCache.get(key);
  if (!buckets) {
    const fn = SCRIPTS[script];
    const built = builder(params || {});
    if (fn) fn(built.api);
    buckets = built.buckets;
    bucketCache.set(key, buckets);
  }
  return groupFromBuckets(buckets);
}

export function primitiveMesh(prim, material) {
  if (!prim) return new THREE.Group();
  let geo;
  if (prim.kind === "box") geo = new THREE.BoxGeometry(prim.width ?? 1, prim.height ?? 1, prim.depth ?? 1);
  else if (prim.kind === "sphere") geo = new THREE.SphereGeometry(prim.radius ?? 0.2, prim.widthSegments ?? 12, prim.heightSegments ?? 8);
  else if (prim.kind === "torus") geo = new THREE.TorusGeometry(prim.radius ?? 0.2, prim.tube ?? 0.05, prim.radialSegments ?? 8, prim.tubularSegments ?? 20);
  else if (prim.kind === "capsule") geo = new THREE.CapsuleGeometry(prim.radius ?? 0.1, (prim.halfHeight ?? 0.1) * 2, 4, prim.radialSegments ?? 8);
  else if (prim.kind === "cone") geo = new THREE.ConeGeometry(prim.radius ?? 0.1, prim.height ?? 0.3, prim.radialSegments ?? 10);
  else if (prim.kind === "scripted") return scriptedGroup(prim.script, prim.params);
  else return new THREE.Group();
  const m = material || {};
  const c = parseColor(m.color || "#ffffff");
  const e = m.emissive ? parseColor(m.emissive) : { color: new THREE.Color(0, 0, 0), a: 1 };
  const opacity = m.opacity ?? c.a;
  const mat = new THREE.MeshStandardMaterial({
    color: c.color,
    emissive: e.color,
    emissiveIntensity: m.emissiveIntensity ?? (m.emissive ? 1 : 0),
    roughness: m.roughness ?? 0.4,
    metalness: 0.03,
    transparent: !!m.transparent || opacity < 0.999,
    opacity,
    depthWrite: m.depthWrite !== false,
    flatShading: prim.kind !== "sphere",
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  if (prim.kind === "box" || prim.kind === "capsule" || prim.kind === "cone") mesh.userData.feetLift = (prim.height ?? prim.halfHeight * 2 ?? 1) / 2;
  if (prim.kind === "box") mesh.userData.feetLift = (prim.height ?? 1) / 2;
  return mesh;
}
