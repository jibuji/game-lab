// Atmosphere: sN (38338) beam/fog instanced quads, glow motes jF (43964) with
// shaders VF/WF (43774-43963), and the sky group oU (44726) — dome, cloud sea,
// distant mountains.
import {
  AdditiveBlending,
  Vector2,
  BufferGeometry,
  CircleGeometry,
  Color,
  CustomBlending,
  DoubleSide,
  Float32BufferAttribute,
  InstancedBufferAttribute,
  InstancedMesh,
  Matrix4,
  Mesh,
  OneFactor,
  OneMinusSrcAlphaFactor,
  PlaneGeometry,
  Points,
  ShaderMaterial,
  SphereGeometry,
  Vector3,
  BackSide,
} from "three";
import { fs, Yt } from "../palette";
import { Group } from "three";
import { Ke, Pt, yt, nn, un, xf } from "../util";
import { Be } from "./builder";
import { Qc, aa, Ff } from "../shaderKit";
import { as } from "../palette";
import { Fn, type qz } from "./terrainMap";
import type { CliffResult } from "./terrainMap";
import type { QualitySettings } from "../quality";

// VF (43774): mote vertex animation.
const VF = `
uniform float uTime;
uniform float uScale;
attribute vec4 aSeed;
attribute vec3 aColor;
attribute vec3 aMotion;
varying vec3 vColor;
varying float vAlpha;
void main() {
  float ph = aSeed.x * 6.2831853;
  float t = uTime * aSeed.y;
  vec3 p = position;
  float fade = 1.0;
  if (aSeed.w > 0.5) {
    float k = fract(t * 0.12 + aSeed.x);
    p.y += k * aMotion.y;
    p.x += sin(t * 0.7 + ph) * aMotion.x * (0.3 + k);
    p.z += cos(t * 0.6 + ph * 1.7) * aMotion.x * (0.3 + k);
    fade = smoothstep(0.0, 0.15, k) * (1.0 - smoothstep(0.6, 1.0, k));
  } else {
    p.x += sin(t * 0.31 + ph) * aMotion.x + sin(t * 0.83 + ph * 2.3) * aMotion.x * 0.4;
    p.z += cos(t * 0.27 + ph * 1.3) * aMotion.x + cos(t * 0.71 + ph * 0.7) * aMotion.x * 0.4;
    p.y += sin(t * 0.43 + ph * 2.1) * aMotion.y;
  }
  float tw = 0.55 + 0.45 * sin(uTime * aMotion.z + ph * 3.0);
  vAlpha = fade * tw;
  vColor = aColor;
  vec4 mv = modelViewMatrix * vec4(p, 1.0);
  gl_Position = projectionMatrix * mv;
  gl_PointSize = aSeed.z * uScale / max(1.0, -mv.z);
}
`;

const WF = `
#include <common>
#include <fog_pars_fragment>
${`
vec3 kitAdditive(vec3 c) {
  #ifdef TONE_MAPPING
  vec3 d = 0.68 * (1.0 - exp(-0.9 * max(c, vec3(0.0))));
  return pow(d, vec3(2.2));
  #else
  return c;
  #endif
}
`}
varying vec3 vColor;
varying float vAlpha;
void main() {
  vec2 d = gl_PointCoord - 0.5;
  float r = length(d) * 2.0;
  if (r > 1.0) discard;
  float a = (1.0 - r);
  a = a * a * 0.6 + smoothstep(0.35, 0.0, r) * 0.9;
  gl_FragColor = vec4(kitAdditive(vColor * a * vAlpha * 1.6), 1.0);
  ${aa}
}
`;

export interface MoteSource {
  x: number;
  y: number;
  z: number;
  radius: number;
  color: [number, number, number];
  count: number;
  mode: number;
  range: number;
  size: number;
}

export interface MotesResult {
  points: Points;
  setQuality(q: QualitySettings): void;
  resize(viewHeight: number, fovDeg: number): void;
}

// jF (43964): glow motes Points.
export function jF(sources: MoteSource[], settings: QualitySettings): MotesResult {
  const rng = new Ke(2718);
  const list: {
    p: [number, number, number];
    seed: [number, number, number, number];
    color: [number, number, number];
    motion: [number, number, number];
  }[] = [];
  for (const src of sources)
    for (let i = 0; i < src.count; i++) {
      const a = rng.range(0, Math.PI * 2);
      const r = Math.sqrt(rng.next()) * src.radius;
      const size = (src.size ?? 1) * rng.range(0.7, 1.3);
      list.push({
        p: [src.x + Math.cos(a) * r, src.y + (src.mode === 0 ? rng.range(0, src.range) : 0), src.z + Math.sin(a) * r],
        seed: [rng.next(), rng.range(0.7, 1.3), size, src.mode],
        color: [src.color[0] * rng.range(0.8, 1.2), src.color[1] * rng.range(0.8, 1.2), src.color[2] * rng.range(0.8, 1.2)],
        motion: src.mode === 1
          ? [rng.range(0.1, 0.35), src.range * rng.range(0.7, 1.2), rng.range(1.5, 4)]
          : [rng.range(0.25, 0.7), rng.range(0.12, 0.35), rng.range(1.2, 3.5)],
      });
    }
  for (let i = list.length - 1; i > 0; i--) {
    const j = rng.int(i + 1);
    const t = list[i];
    list[i] = list[j];
    list[j] = t;
  }
  const n = list.length;
  const positions = new Float32Array(n * 3);
  const seeds = new Float32Array(n * 4);
  const colors = new Float32Array(n * 3);
  const motions = new Float32Array(n * 3);
  list.forEach((m, i) => {
    positions.set(m.p, i * 3);
    seeds.set(m.seed, i * 4);
    colors.set(m.color, i * 3);
    motions.set(m.motion, i * 3);
  });
  const geo = new BufferGeometry();
  geo.setAttribute("position", new Float32BufferAttribute(positions, 3));
  geo.setAttribute("aSeed", new Float32BufferAttribute(seeds, 4));
  geo.setAttribute("aColor", new Float32BufferAttribute(colors, 3));
  geo.setAttribute("aMotion", new Float32BufferAttribute(motions, 3));
  const mat = new ShaderMaterial({
    uniforms: { uTime: fs.uTime, uScale: { value: 300 } },
    vertexShader: VF,
    fragmentShader: WF,
    transparent: true,
    depthWrite: false,
    blending: AdditiveBlending,
  });
  const points = new Points(geo, mat);
  points.name = "motes";
  points.frustumCulled = false;
  points.renderOrder = 6;
  const apply = (q: QualitySettings): void => geo.setDrawRange(0, Math.floor(n * Math.min(1, q.motes)));
  apply(settings);
  return {
    points,
    setQuality: apply,
    resize(viewHeight, fovDeg) {
      mat.uniforms.uScale.value = ((viewHeight * 0.5) / Math.tan(fovDeg * Math.PI / 360)) * 0.16;
    },
  };
}

// --- atmos quads (sN 38338) --------------------------------------------------
const tN = `
attribute vec4 aTint;
attribute vec2 aKind;
varying vec2 vUv;
varying vec4 vTint;
varying vec2 vKind;
varying vec3 vWorld;
void main() {
  vUv = uv;
  vTint = aTint;
  vKind = aKind;
  vec4 wp = modelMatrix * instanceMatrix * vec4(position, 1.0);
  vWorld = wp.xyz;
  gl_Position = projectionMatrix * viewMatrix * wp;
}
`;
const eN = `
uniform sampler2D tNoise;
uniform float uTime;
varying vec2 vUv;
varying vec4 vTint;
varying vec2 vKind;
varying vec3 vWorld;
void main() {
  float kind = vKind.x;
  float seed = vKind.y;
  float t = uTime;
  vec3 rgbOut;
  float aOut;
  if (kind < 0.5) {
    float across = smoothstep(0.0, 0.3, vUv.x) * smoothstep(1.0, 0.7, vUv.x);
    float shafts = texture2D(tNoise, vec2(vUv.x * 0.37 + seed, vUv.y * 0.05 + t * 0.006 + seed * 3.0)).g;
    float drift = texture2D(tNoise, vec2(vUv.x * 0.9 + seed * 2.0 - t * 0.004, vUv.y * 0.3 - t * 0.012)).r;
    float along = smoothstep(0.0, 0.12, vUv.y) * (1.0 - smoothstep(0.45, 1.0, vUv.y));
    float a = across * along * smoothstep(0.32, 0.7, shafts) * (0.55 + 0.9 * drift) * vTint.a;
    rgbOut = vTint.rgb * a;
    aOut = 0.0;
  } else if (kind < 1.5) {
    vec2 c = vUv - 0.5;
    float edge = 1.0 - smoothstep(0.18, 0.5, length(c));
    float n1 = texture2D(tNoise, vWorld.xz * 0.031 + vec2(t * 0.006, -t * 0.004) + seed).r;
    float n2 = texture2D(tNoise, vWorld.xz * 0.074 - vec2(t * 0.009, t * 0.005) + seed * 2.0).g;
    float a = edge * smoothstep(0.3, 0.78, n1 * 0.6 + n2 * 0.4) * vTint.a;
    rgbOut = vTint.rgb * a;
    aOut = a;
  } else {
    float across = 1.0 - abs(vUv.x - 0.5) * 2.0;
    float a = across * across * (1.0 - smoothstep(0.1, 1.0, vUv.y)) * (0.8 + 0.2 * sin(t * 1.4 + seed * 6.0)) * vTint.a;
    rgbOut = vTint.rgb * a;
    aOut = 0.0;
  }
  gl_FragColor = vec4(rgbOut, aOut);
  ${aa}
}
`;
const nN = new Vector3(0, -0.72, -0.69).normalize();

export interface AtmosSpec {
  kind: "beam" | "fog" | "pillar";
  x: number;
  y: number;
  z: number;
  width: number;
  length?: number;
  color: [number, number, number];
  alpha: number;
}

export interface AtmosResult {
  mesh: InstancedMesh;
  count: number;
  setQuality(q: QualitySettings): void;
}

// sN (38338): sun beams inside big cliffs + river fog sheets.
export function sN(
  ctx: qz,
  cliffs: CliffResult[],
  extra: AtmosSpec[],
  noise: unknown,
  settings: QualitySettings,
): AtmosResult {
  const map = ctx.map;
  const rng = new Ke(60606);
  const list: AtmosSpec[] = [...extra];
  const warm = yt(16771519);
  const cold = yt(13954293);
  for (const cliff of cliffs) {
    if (cliff.kind === "ridge" || cliff.inradius < 3) continue;
    const center = xf(cliff.poly);
    if (ctx.laneDist(center.x, center.y) < 2 || ctx.baseDist(center.x, center.y, 12) < 4) continue;
    const beams = cliff.inradius > 4.5 ? 2 : 1;
    for (let i = 0; i < beams; i++)
      list.push({
        kind: "beam",
        x: center.x + rng.range(-2.2, 2.2),
        y: cliff.height + 0.3,
        z: center.y + rng.range(-2.2, 2.2),
        width: rng.range(2.6, 4),
        length: rng.range(9, 12),
        color: warm,
        alpha: rng.range(0.05, 0.085),
      });
  }
  const river = map.river;
  for (const end of [river[0], river[river.length - 1]]) {
    const side = Math.sign(end.x) * (map.bound - 6);
    list.push({ kind: "fog", x: side, y: Fn + 0.4, z: Math.sign(end.y) * (map.bound - 6), width: 13, color: cold, alpha: 0.11 });
  }
  for (let x = -map.bound + 10; x < map.bound - 8; x += 19)
    list.push({ kind: "fog", x: x + rng.range(-3, 3), y: -1.3, z: map.bound + 5.5, width: rng.range(11, 14), color: cold, alpha: 0.1 });
  for (let i = list.length - 1; i > 0; i--) {
    const j = rng.int(i + 1);
    const t = list[i];
    list[i] = list[j];
    list[j] = t;
  }
  const count = list.length;
  const geo = new PlaneGeometry(1, 1);
  geo.translate(0, 0.5, 0);
  const tints = new Float32Array(count * 4);
  const kinds = new Float32Array(count * 2);
  const mat = new ShaderMaterial({
    uniforms: { tNoise: { value: noise }, uTime: fs.uTime },
    vertexShader: tN,
    fragmentShader: eN,
    transparent: true,
    depthWrite: false,
    side: DoubleSide,
    premultipliedAlpha: true,
    blending: CustomBlending,
    blendSrc: OneFactor,
    blendDst: OneMinusSrcAlphaFactor,
    blendSrcAlpha: OneFactor,
    blendDstAlpha: OneMinusSrcAlphaFactor,
    fog: false,
  });
  const mesh = new InstancedMesh(geo, mat, Math.max(1, count));
  const m = new Matrix4();
  const axis = new Vector3();
  const right = new Vector3();
  const up = new Vector3();
  const pos = new Vector3();
  list.forEach((spec, i) => {
    const len = spec.length ?? 1;
    if (spec.kind === "beam") {
      up.copy(as);
      right.crossVectors(up, nN).normalize();
      axis.crossVectors(right, up).normalize();
      pos.set(spec.x, spec.y, spec.z).addScaledVector(up, -len * 0.12);
      m.makeBasis(right.multiplyScalar(spec.width), up.clone().multiplyScalar(len), axis).setPosition(pos);
    } else if (spec.kind === "fog") {
      right.set(spec.width, 0, 0);
      axis.set(0, 0, spec.width);
      up.set(0, 1, 0);
      m.makeBasis(right, axis, up).setPosition(spec.x, spec.y, spec.z - spec.width / 2);
    } else {
      right.set(spec.width, 0, 0);
      axis.set(0, len, 0);
      up.set(0, 0, 1);
      m.makeBasis(right, axis, up).setPosition(spec.x, spec.y, spec.z);
    }
    mesh.setMatrixAt(i, m);
    tints.set([spec.color[0], spec.color[1], spec.color[2], spec.alpha], i * 4);
    kinds.set([spec.kind === "beam" ? 0 : spec.kind === "fog" ? 1 : 2, rng.next()], i * 2);
  });
  geo.setAttribute("aTint", new InstancedBufferAttribute(tints, 4));
  geo.setAttribute("aKind", new InstancedBufferAttribute(kinds, 2));
  mesh.instanceMatrix.needsUpdate = true;
  mesh.name = "atmos";
  mesh.renderOrder = 6;
  mesh.frustumCulled = false;
  mesh.matrixAutoUpdate = false;
  const apply = (q: QualitySettings): void => {
    mesh.visible = q.atmos > 0 && count > 0;
    mesh.count = q.atmos >= 2 ? count : Math.ceil(count / 2);
  };
  apply(settings);
  return { mesh, count, setQuality: apply };
}

// --- sky group (oU 44726) ----------------------------------------------------
const Nx = -46;

function skyDome(): Mesh {
  const geo = new SphereGeometry(820, 24, 12);
  const mat = new ShaderMaterial({
    uniforms: {
      cHorizon: { value: new Color(Yt.env.horizon) },
      cZenith: { value: new Color(Yt.env.zenith) },
      cFog: { value: new Color(Yt.env.fog) },
    },
    vertexShader: `
      varying vec3 vDir;
      void main() {
        vDir = normalize(position);
        vec4 p = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        gl_Position = p.xyww;
      }
    `,
    fragmentShader: `
      uniform vec3 cHorizon;
      uniform vec3 cZenith;
      uniform vec3 cFog;
      varying vec3 vDir;
      void main() {
        float h = normalize(vDir).y;
        vec3 col = mix(cHorizon, cZenith, smoothstep(0.0, 0.55, h));
        col = mix(col, cFog, smoothstep(0.06, -0.12, h));
        gl_FragColor = vec4(col, 1.0);
        ${aa}
      }
    `,
    side: BackSide,
    depthWrite: false,
    fog: false,
  });
  const mesh = new Mesh(geo, mat);
  mesh.name = "sky-dome";
  mesh.renderOrder = -10;
  mesh.frustumCulled = false;
  return mesh;
}

function cloudSea(): Mesh {
  const geo = new CircleGeometry(900, 48);
  geo.rotateX(-Math.PI / 2);
  const mat = new ShaderMaterial({
    uniforms: {
      ...Ff({}) as Record<string, { value: unknown }>,
      uTime: fs.uTime,
      uSunXZ: { value: new Vector2(sunVec2().x, sunVec2().y) },
      cLight: { value: new Color(Yt.env.cloud) },
      cShade: { value: new Color(Yt.env.cloudShade) },
      cDeep: { value: new Color(8365784) },
    },
    vertexShader: `
      #include <common>
      #include <fog_pars_vertex>
      varying vec3 vWorldPos;
      void main() {
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWorldPos = wp.xyz;
        vec4 mvPosition = viewMatrix * wp;
        gl_Position = projectionMatrix * mvPosition;
        #include <fog_vertex>
      }
    `,
    fragmentShader: `
      #include <common>
      #include <fog_pars_fragment>
      ${noiseChunk()}
      uniform float uTime;
      uniform vec2 uSunXZ;
      uniform vec3 cLight;
      uniform vec3 cShade;
      uniform vec3 cDeep;
      varying vec3 vWorldPos;
      void main() {
        vec2 p = vWorldPos.xz * 0.012;
        vec2 drift = vec2(uTime * 0.006, uTime * 0.0035);
        float n = fbm(p + drift);
        float n2 = fbm(p * 2.7 - drift * 1.6 + 7.3);
        float c = n * 0.65 + n2 * 0.35;
        float lit = n - fbm(p + drift + uSunXZ * 0.045);
        vec3 col = mix(cDeep, cShade, smoothstep(0.25, 0.5, c));
        col = mix(col, cLight, smoothstep(0.45, 0.72, c));
        col += vec3(1.0, 0.93, 0.8) * clamp(lit * 3.4, -0.1, 0.24);
        float sh = fbm(p * 0.35 - drift * 0.6 + 3.1);
        col *= 1.0 - 0.16 * smoothstep(0.5, 0.72, sh);
        gl_FragColor = vec4(col * 1.05, 1.0);
        ${aa}
      }
    `,
    fog: true,
  });
  const mesh = new Mesh(geo, mat);
  mesh.position.y = Nx;
  mesh.name = "cloud-sea";
  mesh.frustumCulled = false;
  mesh.updateMatrix();
  mesh.matrixAutoUpdate = false;
  return mesh;
}

function sunVec2(): { x: number; y: number } {
  return { x: as.x, y: as.z };
}

function noiseChunk(): string {
  return `
float hash12n(vec2 p) {
  vec3 p3 = fract(vec3(p.xyx) * 0.1031);
  p3 += dot(p3, p3.yzx + 33.33);
  return fract((p3.x + p3.y) * p3.z);
}
float vnoisen(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  float a = hash12n(i);
  float b = hash12n(i + vec2(1.0, 0.0));
  float c = hash12n(i + vec2(0.0, 1.0));
  float d = hash12n(i + vec2(1.0, 1.0));
  return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
}
float fbm(vec2 p) {
  float s = 0.0;
  float a = 0.5;
  for (int i = 0; i < 4; i++) {
    s += a * vnoisen(p);
    p = p * 2.03 + vec2(17.1, 9.7);
    a *= 0.5;
  }
  return s / 0.9375;
}
`;
}

function mountainIsland(
  b: Be,
  cx: number,
  cz: number,
  radius: number,
  height: number,
  phase: number,
  c0: [number, number, number],
  c1: [number, number, number],
): void {
  const rings: number[][] = [];
  for (let l = 0; l <= 4; l++) {
    const t = l / 4;
    const ring: number[] = [];
    const y = Nx - 12 + (height + 12) * t;
    const r = radius * Math.pow(1 - t, 0.85) + (l === 4 ? 0 : radius * 0.03);
    for (let i = 0; i < 9; i++) {
      const a = (i / 9) * Math.PI * 2 + phase;
      const rr = r * (0.78 + nn(i + l * 13, phase * 100, 7) * 0.5);
      const yy = y + (l > 0 && l < 4 ? (nn(i, l + phase * 50, 9) - 0.5) * height * 0.16 : 0);
      const k = Math.min(1, Math.max(0, (t - 0.52) * 3.5 + (nn(i, l, 11) - 0.5) * 0.4));
      const color = Pt([c0[0] * (0.8 + t * 0.35), c0[1] * (0.8 + t * 0.35), c0[2] * (0.8 + t * 0.35)], c1, k);
      ring.push(b.vertex(cx + Math.cos(a) * rr, yy, cz + Math.sin(a) * rr, color));
    }
    rings.push(ring);
  }
  for (let l = 0; l < 4; l++)
    for (let i = 0; i < 9; i++) {
      const next = (i + 1) % 9;
      b.quad(rings[l][i], rings[l + 1][i], rings[l + 1][next], rings[l][next]);
    }
}

function mountains(): Mesh {
  const mat = Qc({
    vertexColors: true,
    flat: true,
    steps: 2,
    softness: 0.14,
    rim: 0,
    lightTint: false,
    glowBoost: 1.1,
  });
  const b = new Be();
  const rng = new Ke(8086);
  const dark = yt(7308984);
  const light = yt(15923199);
  const count = 34;
  for (let i = 0; i < count; i++) {
    const a = (i / count) * Math.PI * 2 + rng.range(-0.06, 0.06);
    const dist = rng.range(240, 430);
    const height = rng.range(70, 190) * (0.7 + 0.5 * un(Math.cos(a) * 2, Math.sin(a) * 2, 2, 5));
    mountainIsland(b, Math.cos(a) * dist, Math.sin(a) * dist, height * rng.range(0.55, 0.85), height, rng.next() * 6.28, dark, light);
  }
  const trunkCol = yt(8160407);
  const spikeCol = yt(5068398);
  const baseCol = yt(6991182);
  for (let i = 0; i < 9; i++) {
    const a = rng.range(0, Math.PI * 2);
    const dist = rng.range(112, 190);
    const x = Math.cos(a) * dist;
    const z = Math.sin(a) * dist;
    const width = rng.range(5, 13);
    const yTop = rng.range(-16, 6);
    const depth = width * rng.range(1.2, 2);
    const sides = 8;
    const verts: number[] = [];
    const bottoms: number[] = [];
    const root = b.vertex(x, yTop + 0.6, z, baseCol);
    const spike = b.vertex(x + rng.range(-1, 1), yTop - depth, z + rng.range(-1, 1), spikeCol);
    for (let s = 0; s < sides; s++) {
      const sa = (s / sides) * Math.PI * 2;
      const r = width * rng.range(0.8, 1.15);
      verts.push(b.vertex(x + Math.cos(sa) * r, yTop + rng.range(-0.3, 0.3), z + Math.sin(sa) * r, Pt(baseCol, trunkCol, 0.35)));
      bottoms.push(b.vertex(x + Math.cos(sa) * r * 0.72, yTop - depth * 0.4, z + Math.sin(sa) * r * 0.72, trunkCol));
    }
    for (let s = 0; s < sides; s++) {
      const next = (s + 1) % sides;
      b.tri(root, verts[next], verts[s]);
      b.quad(verts[s], verts[next], bottoms[next], bottoms[s]);
      b.tri(bottoms[s], bottoms[next], spike);
    }
  }
  {
    const dir = new Vector3(-0.32, 1, 0.22).normalize();
    const right = new Vector3(1, 0, 0).cross(dir).normalize();
    const up = dir.clone().cross(right).normalize();
    const col0 = yt(4877000);
    const col1 = yt(11066623);
    const origin = new Vector3(150, Nx - 20, -205);
    const near: number[] = [];
    const far: number[] = [];
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      const radial = right.clone().multiplyScalar(Math.cos(a)).addScaledVector(up, Math.sin(a));
      const p0 = origin.clone().addScaledVector(radial, 24 * 0.8);
      const p1 = origin.clone().addScaledVector(dir, 150 * 0.72).addScaledVector(radial, 24);
      near.push(b.vertex(p0.x, p0.y, p0.z, col0, 0, 1, 0, 0, 0.25));
      far.push(b.vertex(p1.x, p1.y, p1.z, Pt(col0, col1, 0.6), 0, 1, 0, 0, 0.5));
    }
    const tip = origin.clone().addScaledVector(dir, 150);
    const tipV = b.vertex(tip.x, tip.y, tip.z, col1, 0, 1, 0, 0, 0.8);
    for (let i = 0; i < 6; i++) {
      const next = (i + 1) % 6;
      b.quad(near[i], far[i], far[next], near[next]);
      b.tri(far[i], tipV, far[next]);
    }
  }
  b.computeNormals();
  const mesh = new Mesh(b.build(), mat);
  mesh.name = "mountains";
  mesh.matrixAutoUpdate = false;
  mesh.frustumCulled = false;
  return mesh;
}

export function oU(): Group {
  const group = new Group();
  group.name = "sky";
  group.add(skyDome(), cloudSea(), mountains());
  return group;
}

export { un as unSample };
void BufferGeometry;
