// Bush reveal system PF (42823): per-bush blade meshes with unit pushers and
// the player reveal, plus blade builders LF (42914) / IF (42965).
import {
  BufferGeometry,
  DoubleSide,
  Group,
  Mesh,
  ShaderMaterial,
  Vector4,
  Float32BufferAttribute,
} from "three";
import { fs, Yt } from "../palette";
import { aa, Df, Ff, If, Nf, Pf, VM } from "../shaderKit";
import { Ht, Ke, Pt, yt, Er, yo, xf, type Vec2 } from "../util";
import { Dn as _Dn } from "./builder";
import type { qz } from "./terrainMap";
import type { QualitySettings } from "../quality";

void _Dn;

const EF = `
${Pf}
${VM}
attribute vec3 color;
attribute vec4 aFx;
uniform vec4 uPushers[${8}];
uniform vec4 uReveal;
varying vec3 vColor;
varying vec3 vViewPosition;
varying vec3 vWorldPos;
varying float vTip;
void main() {
  vColor = color;
  vTip = aFx.x;
  vec3 objectNormal = normal;
  vec4 worldPosition = modelMatrix * vec4(position, 1.0);
  float w = aFx.x;
  vec2 push = vec2(0.0);
  float press = 0.0;
  for (int i = 0; i < ${8}; i++) {
    vec4 p = uPushers[i];
    vec2 d = worldPosition.xz - p.xy;
    float dist = length(d);
    float f = 1.0 - smoothstep(p.z * 0.35, p.z, dist);
    push += (d / max(dist, 0.05)) * f * p.w;
    press += f * p.w;
  }
  worldPosition.xz += push * w * 0.55;
  worldPosition.y -= min(press, 1.0) * w * 0.38;
  float rv = (1.0 - smoothstep(uReveal.z * 0.45, uReveal.z, length(worldPosition.xz - uReveal.xy))) * uReveal.w;
  float lay = smoothstep(aFx.y * 0.7, aFx.y * 0.7 + 0.3, rv);
  worldPosition.y = mix(worldPosition.y, -0.03 + (worldPosition.y + 0.03) * (0.14 + 0.2 * aFx.y), lay);
  worldPosition.xyz += windOffset(worldPosition.xyz, w * 0.34);
  vWorldPos = worldPosition.xyz;
  ${Df}
}
`;

const AF = `
${If}
${Nf}
varying vec3 vColor;
varying vec3 vViewPosition;
varying vec3 vWorldPos;
varying float vTip;
void main() {
  vec3 N = normalize((viewMatrix * vec4(0.0, 1.0, 0.0, 1.0)).xyz);
  float shadow = kitShadow();
  vec3 sun = kitSunColor();
  float ndl = max(dot(N, kitSunDir()), 0.0);
  vec3 irr = kitTintAmbient(kitAmbient(N) * (0.62 + 0.38 * vTip), kitLightTint(vWorldPos.xz)) + sun * ndl * (0.3 + 0.7 * shadow) * (0.7 + 0.3 * vTip) + kitPointLights(N, -vViewPosition);
  vec3 col = vColor * RECIPROCAL_PI * irr;
  col += vColor * sun * RECIPROCAL_PI * vTip * vTip * 0.14 * shadow;
  gl_FragColor = vec4(col, 1.0);
  ${aa}
}
`;

const RF = yt(Yt.env.reedDark);
const lp = yt(Yt.env.reed);
const CF = yt(Yt.env.reedTip);
const cp = yt(15129774);

// LF (42914): one reed/blade ribbon — vertical extent = len, lean = lateral.
function LF(
  b: BladeBuilder,
  x: number,
  z: number,
  groundY: number,
  len: number,
  widthBase: number,
  dirX: number,
  dirZ: number,
  lean: number,
  seedK: number,
  flower: boolean,
  tipSeed: number,
): void {
  const hx = -dirZ * widthBase;
  const hz = dirX * widthBase;
  const rows = 4;
  const dark = Ht(Pt(RF, lp, seedK * 0.25), 0.82);
  const mid = Pt(lp, Ht(lp, 1.1), seedK);
  const tipCol = Pt(CF, Ht(lp, 1.2), 0.25 + seedK * 0.4);
  const verts: number[] = [];
  for (let i = 0; i < rows; i++) {
    const t = i / (rows - 1);
    const leanK = t * t * (0.6 + 0.4 * t) * lean;
    const bx = x + dirX * leanK;
    const bz = z + dirZ * leanK;
    const y = groundY + len * t * (1 - 0.2 * t * t * Math.abs(len) * 2.2);
    const w = (1 - t * 0.8) * (i === rows - 1 ? 0.22 : 1);
    const color = t < 0.34 ? Pt(dark, mid, t / 0.34) : Pt(mid, tipCol, (t - 0.34) / 0.66);
    verts.push(b.vertex(bx - hx * w, y, bz - hz * w, color, 0, 1, 0, t * t, tipSeed));
    verts.push(b.vertex(bx + hx * w, y, bz + hz * w, color, 0, 1, 0, t * t, tipSeed));
  }
  for (let i = 0; i < rows - 1; i++) b.quad(verts[i * 2], verts[i * 2 + 1], verts[i * 2 + 3], verts[i * 2 + 2]);
  if (flower) {
    const tx = x + dirX * lean;
    const tz = z + dirZ * lean;
    const ty = groundY + len * 0.88;
    const f0 = b.vertex(tx, ty, tz, cp, 0, 1, 0, 0.9, tipSeed);
    const f1 = b.vertex(tx - hx * 1.3, ty + 0.18, tz - hz * 1.3, cp, 0, 1, 0, 1, tipSeed);
    const f2 = b.vertex(tx + hx * 1.3, ty + 0.18, tz + hz * 1.3, cp, 0, 1, 0, 1, tipSeed);
    const f3 = b.vertex(tx + dirX * 0.08, ty + 0.46, tz + dirZ * 0.08, Ht(cp, 1.06), 0, 1, 0, 1, tipSeed);
    b.quad(f0, f2, f3, f1);
  }
}

// IF (42965): fill one bush polygon with blades.
function IF(poly: Vec2[], ctx: qz, seed: number): BufferGeometry {
  const rng = new Ke(seed);
  const b = new BladeBuilder();
  let minX = Infinity;
  let maxX = -Infinity;
  let minY = Infinity;
  let maxY = -Infinity;
  for (const p of poly) {
    minX = Math.min(minX, p.x);
    maxX = Math.max(maxX, p.x);
    minY = Math.min(minY, p.y);
    maxY = Math.max(maxY, p.y);
  }
  const step = 0.2;
  const spots: [number, number][] = [];
  const probe = { x: 0, y: 0 };
  for (let y = minY; y <= maxY; y += step)
    for (let x = minX; x <= maxX; x += step) {
      probe.x = x + rng.range(-0.5, 0.5) * step;
      probe.y = y + rng.range(-0.5, 0.5) * step;
      if (yo(probe, poly) && (Er(probe, poly) > -0.1 || ctx.solidDist(probe.x, probe.y) < 0.1))
        spots.push([probe.x, probe.y]);
    }
  for (let i = spots.length - 1; i > 0; i--) {
    const j = rng.int(i + 1);
    const t = spots[i];
    spots[i] = spots[j];
    spots[j] = t;
  }
  for (const [x, y] of spots) {
    probe.x = x;
    probe.y = y;
    const inside = -Er(probe, poly);
    const edgeK = Math.min(1, inside / 0.9);
    const len = (0.95 + rng.range(0, 0.45)) * (0.72 + 0.28 * edgeK);
    const a = rng.range(0, Math.PI * 2);
    const lean = rng.range(0.1, 0.4);
    const flower = edgeK > 0.6 && rng.chance(0.009);
    LF(
      b,
      x,
      y,
      ctx.heightAt(x, y) - 0.03,
      flower ? len * 1.2 : len,
      0.07 * rng.range(0.6, 1.4),
      Math.cos(a),
      Math.sin(a),
      lean,
      rng.next(),
      flower,
      rng.next(),
    );
  }
  return b.build();
}

class BladeBuilder {
  positions: number[] = [];
  normals: number[] = [];
  colors: number[] = [];
  fx: number[] = [];
  indices: number[] = [];
  vertex(x: number, y: number, z: number, c: number[], nx: number, ny: number, nz: number, tipK: number, glowSeed: number): number {
    const i = this.positions.length / 3;
    this.positions.push(x, y, z);
    this.normals.push(nx, ny, nz);
    this.colors.push(c[0], c[1], c[2]);
    this.fx.push(tipK, glowSeed, 0, 1);
    return i;
  }
  quad(a: number, b: number, c: number, d: number): void {
    this.indices.push(a, b, c, a, c, d);
  }
  build(): BufferGeometry {
    const geo = new BufferGeometry();
    geo.setAttribute("position", new Float32BufferAttribute(this.positions, 3));
    geo.setAttribute("normal", new Float32BufferAttribute(this.normals, 3));
    geo.setAttribute("color", new Float32BufferAttribute(this.colors, 3));
    geo.setAttribute("aFx", new Float32BufferAttribute(this.fx, 4));
    geo.setIndex(this.indices);
    geo.computeBoundingSphere();
    return geo;
  }
}

const vf = 8;

export interface BushSystemResult {
  group: Group;
  material: ShaderMaterial;
  setPushers(data: Float32Array | number[], count: number): void;
  setReveal(x: number, y: number, radius: number, strength: number): void;
  setQuality(q: QualitySettings): void;
}

// PF (42823): bush group + pusher/reveal uniforms.
export function PF(ctx: qz, settings: QualitySettings): BushSystemResult {
  const mat = new ShaderMaterial({
    uniforms: Ff({
      uTime: fs.uTime,
      uWind: fs.uWind,
      uPushers: { value: Array.from({ length: vf }, () => new Vector4(0, 0, 1, 0)) },
      uReveal: { value: new Vector4(0, 0, 1, 0) },
    }) as never,
    vertexShader: EF,
    fragmentShader: AF,
    lights: true,
    fog: true,
    side: DoubleSide,
  });
  const group = new Group();
  group.name = "bushes";
  const entries: { mesh: Mesh; fullCount: number }[] = [];
  ctx.map.bushes.forEach((poly, i) => {
    const geo = IF(poly, ctx, 9000 + i * 17);
    const mesh = new Mesh(geo, mat);
    mesh.name = `bush:${i}`;
    mesh.receiveShadow = true;
    mesh.castShadow = false;
    mesh.matrixAutoUpdate = false;
    if (geo.boundingSphere) geo.boundingSphere.radius += 0.6;
    group.add(mesh);
    entries.push({ mesh, fullCount: geo.index ? geo.index.count : 0 });
  });
  const applyFoliage = (q: QualitySettings): void => {
    for (const e of entries) {
      const count = Math.floor((e.fullCount * Math.min(1, q.foliage)) / 3) * 3;
      e.mesh.geometry.setDrawRange(0, count);
    }
  };
  applyFoliage(settings);
  const pushers = mat.uniforms.uPushers.value as Vector4[];
  return {
    group,
    material: mat,
    setPushers(data, count) {
      for (let i = 0; i < vf; i++)
        if (i < count) pushers[i].set(data[i * 4], data[i * 4 + 1], data[i * 4 + 2], data[i * 4 + 3]);
        else pushers[i].w = 0;
    },
    setReveal(x, y, radius, strength) {
      (mat.uniforms.uReveal.value as Vector4).set(x, y, radius, strength);
    },
    setQuality: applyFoliage,
  };
}

export const _bushColors = { xf };
