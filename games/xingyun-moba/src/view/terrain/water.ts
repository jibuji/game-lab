// Water mesh dU (44912) with shaders cU/fU (44782-44911) and the border
// waterfalls hF (41140) with shaders fF/dF (40962-40765 area).
import {
  BufferGeometry,
  Color,
  DoubleSide,
  Float32BufferAttribute,
  Mesh,
  ShaderMaterial,
  Vector3,
} from "three";
import { fs, Yt } from "../palette";
import { Ff, aa, Df, Pf, If, Nf } from "../shaderKit";
import { Mn, yt, Bf, type Vec2 } from "../util";
import { Fn, H1, type qz, type SplatPair } from "./terrainMap";
import { riverFlow } from "./textures";
import type { QualitySettings } from "../quality";

const cU = `
${Pf}
varying vec3 vWorldPos;
varying vec3 vViewPosition;
void main() {
  vec3 objectNormal = vec3(0.0, 1.0, 0.0);
  vec4 worldPosition = modelMatrix * vec4(position, 1.0);
  vWorldPos = worldPosition.xyz;
  ${Df}
}
`;

const fU = `
${If}
${Nf}
uniform sampler2D tNoise;
uniform sampler2D tSplatA;
uniform float uTime;
uniform float uSplatScale;
uniform vec2 uFlow;
uniform vec3 uShadeTintGround;
uniform vec3 cShallow;
uniform vec3 cDeep;
uniform vec3 cPit;
uniform vec3 cSky;
uniform vec3 cFoam;
uniform vec3 uPits[2];
varying vec3 vWorldPos;
varying vec3 vViewPosition;
const float TAU = 6.2831853;
void main() {
  vec2 wp = vWorldPos.xz;
  vec4 sa = texture2D(tSplatA, wp * uSplatScale + 0.5);
  float shore = -(sa.g - 0.5) * ${(H1.river * 2).toFixed(1)};
  float dLane = (sa.r - 0.5) * ${(H1.lane * 2).toFixed(1)};
  float t = uTime;
  vec4 n1 = texture2D(tNoise, wp * 0.061 - uFlow * t * 0.022);
  vec4 n2 = texture2D(tNoise, wp * 0.113 - uFlow * t * 0.041 + vec2(0.37, 0.71));
  vec3 Nw = normalize(vec3((n1.g - 0.5) * 0.4 + (n2.b - 0.5) * 0.3, 1.0, (n1.b - 0.5) * 0.4 + (n2.g - 0.5) * 0.3));
  vec3 N = normalize((viewMatrix * vec4(Nw, 0.0)).xyz);
  vec3 V = normalize(vViewPosition);
  float fres = pow(1.0 - max(dot(N, V), 0.0), 3.0);

  float ford = 1.0 - smoothstep(-1.2, 0.8, dLane);
  float depthF = smoothstep(0.1, 2.8, shore) * (1.0 - 0.32 * ford);
  vec3 tint = mix(cShallow, cDeep, depthF * 0.86);
  float alpha = mix(0.1, 0.4, depthF);

  float pit = 0.0;
  vec2 pq = vec2(0.0);
  for (int i = 0; i < 2; i++) {
    vec2 d = wp - uPits[i].xy;
    float k = 1.0 - smoothstep(uPits[i].z * 0.72, uPits[i].z * 1.22, length(d));
    if (k > pit) {
      pit = k;
      pq = d;
    }
  }
  tint = mix(tint, cPit, pit * 0.9);
  alpha = mix(alpha, 0.74, pit * 0.85);

  float shadow = kitShadow();
  vec3 sun = kitSunColor();
  vec3 L = kitSunDir();
  vec3 amb = kitTintAmbient(kitAmbient(N), kitLightTint(wp));
  vec3 irr = amb + sun * max(dot(N, L), 0.0) * shadow;
  vec3 col = tint * RECIPROCAL_PI * irr;
  float swirl = texture2D(tNoise, vec2(dot(wp, vec2(-uFlow.y, uFlow.x)) * 0.05, dot(wp, uFlow) * 0.018 - t * 0.012)).r;
  float swirl2 = texture2D(tNoise, vec2(dot(wp, vec2(-uFlow.y, uFlow.x)) * 0.11 + 0.4, dot(wp, uFlow) * 0.04 - t * 0.02)).g;
  float band = smoothstep(0.5, 0.68, swirl * 0.6 + swirl2 * 0.4);
  col = mix(col, col * 1.25 + vec3(0.015, 0.035, 0.035), band * 0.5 * depthF);
  alpha += band * 0.06 * depthF;
  #if WATER >= 2
  if (pit > 0.01) {
    float pr = length(pq);
    float pa = atan(pq.y, pq.x) / TAU;
    float sw = texture2D(tNoise, vec2(pa * 2.0 + pr * 0.11 - t * 0.02, pr * 0.085 + t * 0.012)).g;
    float streak = smoothstep(0.5, 0.62, sw) * (1.0 - smoothstep(0.62, 0.78, sw));
    col += tint * RECIPROCAL_PI * irr * streak * pit * 1.1;
    alpha += streak * pit * 0.1;
  }
  #endif
  col = mix(col, cSky * (0.55 + 0.45 * shadow), fres * 0.5);
  alpha = mix(alpha, 0.85, fres * 0.6);

  #if WATER >= 2
  vec3 H = normalize(L + V);
  float sp = pow(max(dot(N, H), 0.0), 220.0);
  float glint = smoothstep(0.3, 0.8, sp) * shadow * (0.25 + 0.75 * band);
  col += sun * glint * 0.9;
  alpha = max(alpha, glint);
  #endif

  float fn = n1.r * 0.6 + n2.r * 0.4;
  float lap = 0.125 + 0.125 * sin(t * (TAU / 3.5) + fn * 5.0 + dot(wp, vec2(0.23, 0.17)));
  float edgeW = 0.1 + 0.22 * fn + lap * 0.8;
  float edge = 1.0 - smoothstep(edgeW * 0.45, edgeW, shore - 0.3);
  float foam = edge * (0.5 + 0.5 * n2.b);
  foam += smoothstep(0.72, 0.93, sin((shore - t * 0.3) * 5.0 + fn * 8.0) * 0.5 + 0.5) * (1.0 - smoothstep(0.45, 1.5, shore)) * 0.34;
  #if WATER >= 1
  vec2 fuv = vec2(dot(wp, vec2(-uFlow.y, uFlow.x)) * 0.36, dot(wp, uFlow) * 0.06 - t * 0.021);
  vec4 fl = texture2D(tNoise, fuv);
  float clump = smoothstep(0.52, 0.7, n1.r * 0.7 + (1.0 - smoothstep(0.4, 2.2, shore)) * 0.3);
  float streak = (1.0 - smoothstep(0.015, 0.05, abs(fl.b - 0.5))) * smoothstep(0.5, 0.64, fl.g);
  foam += streak * clump * 0.42 * (1.0 - pit * 0.7);
  #endif
  foam = clamp(foam, 0.0, 1.0);
  vec3 foamCol = cFoam * RECIPROCAL_PI * (amb + sun * shadow * 0.9);
  col = mix(col, foamCol, foam);
  alpha = max(alpha, foam * 0.78);
  col *= mix(uShadeTintGround, vec3(1.0), shadow);
  alpha *= smoothstep(-0.9, -0.3, shore);

  gl_FragColor = vec4(col, alpha);
  ${aa}
}
`;

export interface WaterResult {
  mesh: Mesh;
  setQuality(q: QualitySettings): void;
}

// dU (44912): river ribbon mesh + shader.
export function dU(ctx: qz, splat: SplatPair, noise: unknown, settings: QualitySettings): WaterResult {
  const line = ctx.riverLine;
  const halfW = ctx.map.riverWidth / 2 + 0.6;
  const bound = ctx.map.bound;
  const positions: number[] = [];
  const indices: number[] = [];
  for (let i = 0; i < line.length - 1; i++) {
    const a = line[i];
    const b = line[i + 1];
    const len = Math.hypot(b.x - a.x, b.y - a.y);
    const dx = (b.x - a.x) / len;
    const dy = (b.y - a.y) / len;
    const segs = Math.ceil(len / 3);
    for (let s = 0; s < segs; s++) {
      const s0 = (s / segs) * len;
      const s1 = ((s + 1) / segs) * len;
      const mx = a.x + dx * ((s0 + s1) / 2);
      const my = a.y + dy * ((s0 + s1) / 2);
      if (Math.max(Math.abs(mx), Math.abs(my)) > bound + 3) continue;
      const base = positions.length / 3;
      for (const t of [s0, s1])
        for (const side of [-1, 1]) {
          const px = a.x + dx * t - dy * halfW * side;
          const py = a.y + dy * t + dx * halfW * side;
          positions.push(Math.max(-bound - 0.35, Math.min(bound, px)), Fn, Math.max(-bound - 0.35, Math.min(bound, py)));
        }
      indices.push(base, base + 2, base + 1, base + 1, base + 2, base + 3);
    }
  }
  const geo = new BufferGeometry();
  geo.setAttribute("position", new Float32BufferAttribute(positions, 3));
  geo.setIndex(indices);
  geo.computeBoundingSphere();
  const env = Yt.env;
  const pits = ctx.map.camps
    .filter((c) => c.monsterType === "abyss_drake" || c.monsterType === "star_colossus")
    .map((c) => new Vector3(c.pos.x, c.pos.y, Bf(c.monsterType)));
  while (pits.length < 2) pits.push(new Vector3(9999, 9999, 1));
  const mat = new ShaderMaterial({
    uniforms: Ff({
      tNoise: { value: noise },
      tSplatA: { value: splat.a },
      uTime: fs.uTime,
      uSplatScale: { value: 1 / (64 * 2) },
      uFlow: { value: riverFlow(ctx) },
      cShallow: { value: new Color(env.waterShallow) },
      cDeep: { value: new Color(env.water) },
      cPit: { value: new Color(1327214) },
      cSky: { value: new Color(14677247) },
      cFoam: { value: new Color(env.foam) },
      uPits: { value: pits.slice(0, 2) },
    }) as never,
    defines: { WATER: settings.waterDetail },
    vertexShader: cU,
    fragmentShader: fU,
    lights: true,
    fog: true,
    transparent: true,
    depthWrite: false,
    side: DoubleSide,
  });
  const mesh = new Mesh(geo, mat);
  mesh.name = "water";
  mesh.receiveShadow = true;
  mesh.renderOrder = 1;
  mesh.frustumCulled = false;
  return {
    mesh,
    setQuality(q: QualitySettings): void {
      if (mat.defines.WATER !== q.waterDetail) {
        mat.defines.WATER = q.waterDetail;
        mat.needsUpdate = true;
      }
    },
  };
}

// --- waterfalls (hF 41140) ---------------------------------------------------
const fF = `
#include <common>
#include <fog_pars_vertex>
attribute vec2 aFall;
varying vec2 vUv;
varying vec2 vFall;
void main() {
  vUv = uv;
  vFall = aFall;
  vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
  gl_Position = projectionMatrix * mvPosition;
  #include <fog_vertex>
}
`;
const dF = `
#include <common>
#include <fog_pars_fragment>
uniform sampler2D tNoise;
uniform float uTime;
varying vec2 vUv;
varying vec2 vFall;
void main() {
  float t = uTime;
  float n1 = texture2D(tNoise, vec2(vUv.x * 1.7, vUv.y * 0.034 - t * 0.36)).g;
  float n2 = texture2D(tNoise, vec2(vUv.x * 3.9 + 0.37, vUv.y * 0.058 - t * 0.62)).b;
  float strands = texture2D(tNoise, vec2(vUv.x * 2.6 + 0.11 + sin(t * 0.21) * 0.01, 0.37)).g;
  float streak = smoothstep(0.4, 0.74, n1 * 0.6 + n2 * 0.4);
  float body = smoothstep(0.26, 0.6, strands + streak * 0.3);
  float side = smoothstep(0.0, 0.26, vUv.x) * smoothstep(1.0, 0.74, vUv.x);
  float head = smoothstep(0.0, 0.16, vFall.x);
  float foam = smoothstep(0.7, 1.0, vFall.x) * vFall.y * (0.55 + 0.45 * n2);
  vec3 col = mix(vec3(0.19, 0.57, 0.83), vec3(0.93, 0.99, 1.0), max(streak * 0.85, foam));
  float a = side * head * max(mix(0.34, 0.9, body) * (0.55 + 0.45 * streak), foam * 0.9);
  gl_FragColor = vec4(col, a);
  ${aa}
}
`;

// Border height constants shared with border.ts (40748-40754).
export const wr = 2.7;
export const w8 = -1.95;
export const m3 = 0.9;
export const M8 = 0.5;

interface FallSheet {
  rows: [Vector3, Vector3][];
  bulge: Vector3;
  fall: number;
}

export function hF(
  ctx: qz,
  noise: unknown,
  props: { glows: unknown[]; ripples: { x: number; z: number; r: number }[] },
): Mesh {
  const bound = ctx.map.bound;
  const sheets: FallSheet[] = [];
  const v3 = (x: number, y: number, z: number): Vector3 => new Vector3(x, y, z);
  const top = wr - M8;
  const profile: [number, number][] = [
    [2.15, 0],
    [1.02, top + 0.05],
    [0.5, top - 0.06],
    [0.3, 1.72],
    [0.2, m3 + 0.36],
    [0.1, m3 - 0.08],
    [-0.06, Fn + 0.02],
  ];
  const widths = [0, 0, 0.05, 0.12, 0.2, 0.3, 0.42];
  const cornerA = { a: -bound + 1.5, c: -bound + 4.3 };
  const cornerB = { a: -bound + 4.2, c: -bound + 1.8 };
  sheets.push({
    rows: profile.map(([off, y], i) => {
      const z = -bound - off;
      const yv = i === 0 ? ctx.heightAt((cornerA.a + cornerA.c) / 2, z) + 0.06 : y;
      return [v3(cornerA.a - widths[i], yv, z), v3(cornerA.c + widths[i], yv, z)];
    }),
    bulge: v3(0, 0, 0.16),
    fall: 1,
  });
  sheets.push({
    rows: profile.map(([off, y], i) => {
      const x = -bound - off;
      const yv = i === 0 ? ctx.heightAt(x, (cornerB.a + cornerB.c) / 2) + 0.06 : y;
      return [v3(x, yv, cornerB.a + widths[i]), v3(x, yv, cornerB.c - widths[i])];
    }),
    bulge: v3(0.16, 0, 0),
    fall: 1,
  });
  props.glows.push({ x: -bound + 2.9, z: -bound + 0.8, y: Fn + 0.03, r: 2.6, color: [0.8, 0.95, 1] });
  props.glows.push({ x: -bound + 0.8, z: -bound + 3, y: Fn + 0.03, r: 2.2, color: [0.8, 0.95, 1] });
  for (const [x, z, r] of [
    [-bound + 2.2, -bound + 0.55, 1],
    [-bound + 3.6, -bound + 0.5, 0.8],
    [-bound + 0.55, -bound + 2.4, 0.9],
    [-bound + 0.5, -bound + 3.6, 0.75],
  ] as [number, number, number][])
    props.ripples.push({ x, z, r });
  const eastTopY = ctx.heightAt(bound - 3.5, bound + 2.2) + 0.12;
  sheets.push({
    rows: [
      [v3(bound - 6.4, Fn, bound - 0.5), v3(bound - 0.2, Fn, bound - 0.5)],
      [v3(bound - 6.6, Fn - 0.02, bound + 0.45), v3(bound - 0.2, Fn - 0.02, bound + 0.45)],
      [v3(bound - 6.8, Mn(Fn, eastTopY, 0.5), bound + 1), v3(bound + 0.1, Mn(Fn, eastTopY, 0.5), bound + 1)],
      [v3(bound - 7, eastTopY, bound + 1.5), v3(bound + 0.4, eastTopY, bound + 1.5)],
    ],
    bulge: v3(0, 0.1, 0.22),
    fall: 1,
  });
  sheets.push({
    rows: [
      [v3(bound - 7.2, eastTopY, bound + 1.2), v3(bound + 0.8, eastTopY, bound + 1.2)],
      [v3(bound - 4.4, eastTopY - 0.08, bound + 6.5), v3(bound + 4.4, eastTopY - 0.08, bound + 4.8)],
      [v3(bound - 0.2, eastTopY - 0.16, bound + 12), v3(bound + 8, eastTopY - 0.16, bound + 8.6)],
      [v3(bound + 4.5, eastTopY - 0.25, bound + 17), v3(bound + 11.5, eastTopY - 0.25, bound + 12)],
    ],
    bulge: v3(0, 0, 0),
    fall: 0,
  });
  props.glows.push({ x: bound - 3.2, z: bound + 1.9, y: eastTopY + 0.05, r: 3.4, color: [0.8, 0.95, 1] });
  const positions: number[] = [];
  const uvs: number[] = [];
  const fall: number[] = [];
  const indices: number[] = [];
  const cols = 4;
  const a = new Vector3();
  const b = new Vector3();
  const c = new Vector3();
  for (const sheet of sheets) {
    const base = positions.length / 3;
    const rowCount = sheet.rows.length;
    const arc = [0];
    for (let i = 1; i < rowCount; i++) {
      a.addVectors(sheet.rows[i][0], sheet.rows[i][1]).multiplyScalar(0.5);
      b.addVectors(sheet.rows[i - 1][0], sheet.rows[i - 1][1]).multiplyScalar(0.5);
      arc.push(arc[i - 1] + a.distanceTo(b));
    }
    const total = arc[rowCount - 1] || 1;
    for (let i = 0; i < rowCount; i++) {
      const t = arc[i] / total;
      const bulgeK = Math.sin(t * Math.PI) * 0.6 + t * 0.4;
      for (let s = 0; s <= cols; s++) {
        const f = s / cols;
        a.lerpVectors(sheet.rows[i][0], sheet.rows[i][1], f).addScaledVector(sheet.bulge, bulgeK * Math.sin(f * Math.PI) * 1.3);
        positions.push(a.x, a.y, a.z);
        uvs.push(f, arc[i]);
        fall.push(t, sheet.fall);
      }
    }
    for (let i = 0; i < rowCount - 1; i++)
      for (let s = 0; s < cols; s++) {
        const k = base + i * (cols + 1) + s;
        indices.push(k, k + cols + 1, k + 1, k + 1, k + cols + 1, k + cols + 2);
      }
  }
  c.set(0, 0, 0);
  const geo = new BufferGeometry();
  geo.setAttribute("position", new Float32BufferAttribute(positions, 3));
  geo.setAttribute("uv", new Float32BufferAttribute(uvs, 2));
  geo.setAttribute("aFall", new Float32BufferAttribute(fall, 2));
  geo.setIndex(indices);
  const mat = new ShaderMaterial({
    uniforms: {
      ...Ff({}) as Record<string, { value: unknown }>,
      tNoise: { value: noise },
      uTime: fs.uTime,
    } as never,
    vertexShader: fF,
    fragmentShader: dF,
    transparent: true,
    depthWrite: false,
    side: DoubleSide,
    fog: true,
  });
  const mesh = new Mesh(geo, mat);
  mesh.name = "waterfalls";
  mesh.renderOrder = 2;
  mesh.frustumCulled = false;
  return mesh;
}

export const _waterColors = yt(0);
export type { Vec2 };
