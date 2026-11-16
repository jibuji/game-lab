// Decal atlas TF (42637) with shaders wF/MF (42255-42583) and the seed list
// SF (42584). AO blobs, tower/core pads, fountains, camp circles, glows,
// ripples, burrows.
import {
  BufferGeometry,
  Float32BufferAttribute,
  Mesh,
  ShaderMaterial,
  Vector2,
  Color,
} from "three";
import { fs, Yt } from "../palette";
import { Ff, Df, If, Nf, Pf, Vl } from "../shaderKit";
import { yt, Bf, type Vec2 } from "../util";
import { Fn, Rx, Sm, type qz, type PropsSinkLite } from "./terrainMap";

const wF = `
${Pf}
attribute vec4 aParam;
attribute vec3 aColorA;
attribute vec3 aColorB;
varying vec2 vUv;
varying vec4 vParam;
varying vec3 vColorA;
varying vec3 vColorB;
varying vec3 vWorldPos;
varying vec3 vViewPosition;
void main() {
  vUv = uv;
  vParam = aParam;
  vColorA = aColorA;
  vColorB = aColorB;
  vec3 objectNormal = vec3(0.0, 1.0, 0.0);
  vec4 worldPosition = modelMatrix * vec4(position, 1.0);
  vWorldPos = worldPosition.xyz;
  ${Df}
}
`;

const MF = `
${If}
${Nf}
${Vl}
uniform float uTime;
uniform float uBound;
uniform vec2 uAlert;
uniform vec3 uShadeTintGround;
varying vec2 vUv;
varying vec4 vParam;
varying vec3 vColorA;
varying vec3 vColorB;
varying vec3 vWorldPos;
varying vec3 vViewPosition;

const float TAU = 6.2831853;

float band(float x, float c, float w, float aa) {
  return 1.0 - smoothstep(w - aa, w + aa, abs(x - c));
}
float sdStar(vec2 p, float r, float n, float m) {
  float an = 3.141593 / n;
  float en = 3.141593 / m;
  vec2 acs = vec2(cos(an), sin(an));
  vec2 ecs = vec2(cos(en), sin(en));
  float bn = mod(atan(p.x, p.y), 2.0 * an) - an;
  p = length(p) * vec2(cos(bn), abs(sin(bn)));
  p -= r * acs;
  p += ecs * clamp(-dot(p, ecs), 0.0, r * acs.y / ecs.y);
  return length(p) * sign(p.x);
}
float runes(float r, float a, float r0, float w, float n, float seed, float aa) {
  float cell = floor(a / TAU * n);
  float fa = fract(a / TAU * n) - 0.5;
  float fr = (r - r0) / w;
  if (abs(fr) > 1.0) return 0.0;
  float h = hash12(vec2(cell, seed));
  float h2 = hash12(vec2(cell + 31.0, seed));
  float g = 0.0;
  g = max(g, (1.0 - smoothstep(0.08, 0.14, abs(fa - (h - 0.5) * 0.4))) * step(abs(fr), 0.8));
  g = max(g, (1.0 - smoothstep(0.1, 0.2, abs(fr - (h2 - 0.5) * 1.2))) * step(abs(fa), 0.3) * step(0.35, h));
  g = max(g, (1.0 - smoothstep(0.1, 0.2, abs(fr + (h - 0.5) * 1.0))) * step(abs(fa + 0.1), 0.22) * step(0.5, h2));
  return g * step(abs(fa), 0.4);
}
vec2 stoneRings(float r, float a, float seed) {
  float ringI = r < 0.42 ? 0.0 : (r < 0.7 ? 1.0 : 2.0);
  float n = ringI < 0.5 ? 6.0 : (ringI < 1.5 ? 10.0 : 16.0);
  float aa = a + ringI * 0.37 + seed;
  float cell = floor(aa / TAU * n);
  float fa = abs(fract(aa / TAU * n) - 0.5);
  float tone = 0.86 + 0.26 * hash12(vec2(cell, ringI + seed * 7.0));
  float jointA = smoothstep(0.5, 0.5 - 0.035 / max(r, 0.08) / n * 6.0, fa);
  float jr = min(min(abs(r - 0.42), abs(r - 0.7)), abs(r - 0.965));
  float jointR = smoothstep(0.0, 0.014, jr);
  return vec2(tone, jointA * jointR);
}

void main() {
  float type = vParam.x;
  float seed = vParam.y;
  float t = uTime;
  vec2 p = vUv;
  float r = length(p);
  if (r > 1.0) discard;
  if (type > 6.5 && type < 7.5) {
    float k = 1.0 - r;
    gl_FragColor = vec4(0.0, 0.0, 0.0, vParam.w * k * k);
    return;
  }
  if (type < 2.5 && (abs(vWorldPos.x) > uBound || abs(vWorldPos.z) > uBound)) discard;
  float a = atan(p.y, p.x) + 3.141593;
  float aa = fwidth(r) * 1.3 + 1e-4;
  vec3 paint = vec3(0.0);
  float alpha = 0.0;
  vec3 glow = vec3(0.0);
  float ln = 0.0;
  float nz = 0.5;
  float nz2 = 0.5;
  if (type < 5.5 || type > 8.5) {
    nz = vnoise(vWorldPos.xz * 2.3 + seed);
    nz2 = vnoise(vWorldPos.xz * 7.1 + seed * 3.0);
  }

  if (type < 0.5) {
    vec2 sr = stoneRings(r, a, seed);
    paint = vColorB * sr.x * mix(0.62, 1.0, sr.y) * (0.92 + 0.16 * nz2);
    float st = sdStar(p, 0.4, 8.0, 3.2);
    float starLine = 1.0 - smoothstep(0.012, 0.012 + aa * 1.5, abs(st));
    paint = mix(paint, vec3(0.9, 0.68, 0.26), starLine * 0.85);
    paint = mix(paint, vColorB * 0.6, (1.0 - smoothstep(-0.02, 0.0, st)) * 0.35);
    alpha = 1.0 - smoothstep(0.965, 1.0, r + (nz - 0.5) * 0.03);
    float pulse = 0.7 + 0.3 * sin(t * 1.7 + seed * 5.0);
    ln += band(r, 0.83, 0.012, aa) * 1.5 * pulse;
    float ca = (fract(a / TAU * 8.0) - 0.5) * TAU / 8.0 * 0.56;
    float dia = abs(ca) * 5.0 + abs(r - 0.56) * 6.0;
    ln += (1.0 - smoothstep(0.16, 0.22, dia)) * 1.2 * pulse;
  } else if (type < 1.5) {
    vec2 sr = stoneRings(r * 1.02, a, seed);
    paint = vColorB * sr.x * mix(0.6, 1.0, sr.y) * (0.92 + 0.16 * nz2);
    float st = sdStar(p, 0.66, 8.0, 2.6);
    float st2 = sdStar(vec2(p.x * 0.7071 - p.y * 0.7071, p.x * 0.7071 + p.y * 0.7071), 0.5, 8.0, 3.4);
    float line = max(1.0 - smoothstep(0.008, 0.008 + aa * 1.5, abs(st)), 1.0 - smoothstep(0.006, 0.006 + aa * 1.5, abs(st2)));
    paint = mix(paint, vec3(0.9, 0.68, 0.26), line * 0.88);
    paint = mix(paint, vColorB * 1.12, (1.0 - smoothstep(-0.01, 0.0, st)) * 0.5);
    alpha = 1.0 - smoothstep(0.975, 1.0, r + (nz - 0.5) * 0.02);
    float pulse = 0.75 + 0.25 * sin(t * 1.3);
    ln += band(r, 0.9, 0.008, aa) * 2.4;
    ln += band(r, 0.45, 0.006, aa) * 2.0 * pulse;
    ln += runes(r, a + t * 0.06, 0.805, 0.045, 28.0, seed, aa) * 1.9 * pulse;
    float rays = pow(abs(sin(a * 4.0)), 24.0) * smoothstep(0.42, 0.5, r) * (1.0 - smoothstep(0.6, 0.74, r));
    ln += rays * (0.6 + 0.6 * sin(r * 30.0 - t * 3.0)) * 1.4;
  } else if (type < 2.5) {
    float alert = seed < 0.75 ? uAlert.x : uAlert.y;
    float rimM = smoothstep(0.86, 0.875, r);
    vec2 sr = stoneRings(0.99, a * 1.0, seed);
    vec3 rimCol = vColorB * sr.x * mix(0.6, 1.0, smoothstep(0.0, 0.02, abs(fract(a / TAU * 24.0) - 0.5) - 0.03)) * (0.9 + 0.2 * nz2);
    rimCol = mix(rimCol, vec3(0.9, 0.68, 0.26), band(r, 0.93, 0.008, aa));
    vec2 fr = stoneRings(r * 1.14, a + 0.3, seed + 2.0);
    vec3 floorCol = vColorB * 0.8 * fr.x * mix(0.62, 1.0, fr.y);
    float st = sdStar(p, 0.52, 8.0, 2.8);
    float st2 = sdStar(vec2(p.x * 0.7071 - p.y * 0.7071, p.x * 0.7071 + p.y * 0.7071), 0.3, 4.0, 2.4);
    floorCol = mix(floorCol, vColorB * 1.1, (1.0 - smoothstep(-0.01, 0.0, st)) * 0.4);
    floorCol = mix(floorCol, vec3(0.9, 0.68, 0.26), (1.0 - smoothstep(0.006, 0.006 + aa * 1.5, abs(st))) * 0.8);
    float depth = smoothstep(0.86, 0.2, r);
    vec3 waterTint = mix(vColorA, vec3(1.0, 0.25, 0.12), alert);
    vec3 pool = floorCol * mix(vec3(0.9, 0.97, 1.0), vec3(0.5, 0.78, 0.9), depth) + waterTint * 0.07 * depth;
    vec2 cq = vWorldPos.xz * 1.5;
    float c1 = vnoise(cq + vec2(t * 0.22, t * 0.13));
    float c2 = vnoise(cq * 1.3 - vec2(t * 0.17, -t * 0.19) + 3.7);
    float caust = pow(clamp(1.0 - abs(c1 - c2) * 3.2, 0.0, 1.0), 5.0);
    pool += vec3(0.75, 1.0, 0.95) * caust * (0.1 + 0.16 * depth);
    float rip = sin(r * mix(46.0, 30.0, alert) - t * mix(2.2, 7.0, alert) + nz * 3.0);
    pool += vec3(0.9, 1.0, 1.0) * smoothstep(0.86, 1.0, rip) * (1.0 - r) * mix(0.1, 0.3, alert);
    pool = mix(pool, pool * vec3(1.25, 0.5, 0.45) + vec3(0.12, 0.0, 0.0), alert * 0.7);
    paint = mix(pool, rimCol, rimM);
    alpha = (1.0 - smoothstep(0.985, 1.0, r)) * mix(0.96, 1.0, rimM);
    float inside = 1.0 - rimM;
    float pulse = 0.75 + 0.25 * sin(t * 1.5);
    ln += (1.0 - smoothstep(0.005, 0.005 + aa * 1.5, abs(st2))) * 1.5 * pulse * inside;
    ln += band(r, 0.66, 0.005, aa) * 1.1 * inside;
    ln += runes(r, a - t * 0.06, 0.76, 0.045, 18.0, seed, aa) * 0.9 * pulse * inside;
    glow += waterTint * (1.0 - smoothstep(0.0, 0.34, r)) * 0.2 * pulse;
    ln += band(r, 0.84, 0.012, aa) * 2.0 * alert * (0.6 + 0.4 * sin(t * 9.0));
  } else if (type < 3.5) {
    float broken = smoothstep(0.42, 0.6, vnoise(vec2(a * 2.2, seed * 9.0)) * 0.7 + nz * 0.3);
    float ringM = band(r, 0.86, 0.075, aa * 2.0) * broken;
    float joint = smoothstep(0.02, 0.05, abs(fract(a / TAU * 18.0 + seed) - 0.5) - 0.02);
    paint = vColorB * (0.8 + 0.3 * hash12(vec2(floor(a / TAU * 18.0 + seed), seed))) * mix(0.6, 1.0, joint);
    alpha = ringM * 0.95;
    ln += runes(r, a, 0.66, 0.05, 16.0, seed, aa) * broken * 0.3 * (0.6 + 0.4 * sin(t * 1.1 + seed));
  } else if (type < 4.5) {
    float ember = step(0.5, vParam.w);
    float pulse = 0.7 + 0.3 * sin(t * 1.6 + seed * 3.0);
    float crack = vnoise(vWorldPos.xz * 1.9 + seed) - vnoise(vWorldPos.xz * 1.9 + seed + 4.7);
    float crackLine = 1.0 - smoothstep(0.0, 0.07, abs(crack));
    float patchM = (1.0 - smoothstep(0.55, 0.95, r + (nz - 0.5) * 0.3));
    vec3 scorched = vec3(0.09, 0.07, 0.07);
    vec3 frost = vec3(0.78, 0.9, 1.0) * (0.75 + 0.3 * nz2);
    paint = mix(frost, scorched, ember);
    alpha = patchM * mix(0.18 * smoothstep(0.35, 0.65, nz + (1.0 - r) * 0.3), 0.3, ember);
    ln += crackLine * patchM * mix(0.12, 0.0, ember) * pulse;
    ln += band(r, 0.9, 0.01, aa) * 1.2 * pulse;
    ln += band(r, 0.74, 0.006, aa) * 0.9;
    ln += runes(r, a + t * 0.08, 0.82, 0.05, 22.0, seed, aa) * 1.0 * pulse;
    float st = sdStar(p, 0.5, 6.0, 2.2);
    ln += (1.0 - smoothstep(0.006, 0.006 + aa * 1.5, abs(st))) * 0.8;
  } else if (type < 5.5) {
    float colossus = step(0.5, vParam.w);
    float pulse = 0.65 + 0.35 * sin(t * 1.2 + seed);
    float ca = cos(t * 0.07);
    float sa = sin(t * 0.07);
    vec2 pr = vec2(p.x * ca - p.y * sa, p.x * sa + p.y * ca);
    float st = sdStar(pr, 0.62, mix(6.0, 8.0, colossus), mix(2.0, 2.8, colossus));
    float st2 = sdStar(vec2(pr.x * ca + pr.y * sa, -pr.x * sa + pr.y * ca), 0.34, mix(3.0, 4.0, colossus), 2.0);
    ln += (1.0 - smoothstep(0.006, 0.006 + aa * 1.5, abs(st))) * 1.1;
    ln += (1.0 - smoothstep(0.005, 0.005 + aa * 1.5, abs(st2))) * 0.9 * pulse;
    ln += band(r, 0.93, 0.009, aa) * 1.2;
    ln += band(r, 0.86, 0.004, aa) * 0.8;
    ln += band(r, 0.7, 0.005, aa) * 0.8 * pulse;
    ln += runes(r, a - t * 0.05, 0.78, 0.045, 30.0, seed, aa) * 1.0 * pulse;
    ln += runes(r, a + t * 0.09, 0.2, 0.05, 9.0, seed + 3.0, aa) * 0.8;
    glow += vColorA * (1.0 - smoothstep(0.2, 1.0, r)) * 0.07 * pulse;
    paint = vColorB;
    alpha = (1.0 - smoothstep(0.3, 1.0, r)) * 0.16;
  } else if (type < 6.5) {
    float f = 1.0 - r;
    glow += vColorA * f * f * (0.8 + 0.2 * sin(t * 1.3 + seed * 6.0)) * vParam.w;
  } else if (type < 8.5) {
    float period = 4.0 + 3.0 * fract(seed * 7.31);
    for (int i = 0; i < 2; i++) {
      float ph = fract(t / period + seed + float(i) * 0.5);
      float ring = band(r, 0.12 + ph * 0.82, 0.018 + 0.012 * ph, aa * 1.5) * (1.0 - ph) * smoothstep(0.0, 0.12, ph);
      glow += vColorA * ring * 0.34;
      alpha = max(alpha, ring * 0.12);
    }
    paint = vColorA;
  } else {
    vec2 hq = vec2(p.x, p.y * 1.25);
    float hr = length(hq) + (nz - 0.5) * 0.12;
    float hole = 1.0 - smoothstep(0.42, 0.56, hr);
    float mound = (1.0 - smoothstep(0.62, 0.98, hr)) * (0.55 + 0.45 * nz2);
    paint = mix(vColorB * (0.75 + 0.5 * nz2), vec3(0.012, 0.01, 0.012), hole);
    paint *= mix(1.0, 0.55, smoothstep(0.75, 0.5, hr) * (1.0 - hole));
    alpha = max(hole, mound * 0.9);
  }

  float lm = clamp(ln, 0.0, 1.0);
  paint = mix(paint, vColorA * 0.42, lm * 0.9);
  alpha = max(alpha, lm * 0.92);
  glow += vColorA * ln * 0.55;

  vec3 N = normalize((viewMatrix * vec4(0.0, 1.0, 0.0, 1.0)).xyz);
  float shadow = kitShadow();
  vec3 irr = kitTintAmbient(kitAmbient(N), kitLightTint(vWorldPos.xz)) + kitSunColor() * max(dot(N, kitSunDir()), 0.0) * shadow + kitPointLights(N, -vViewPosition);
  paint *= mix(uShadeTintGround, vec3(1.0), shadow);
  gl_FragColor = vec4(paint * RECIPROCAL_PI * irr, 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
  #ifdef TONE_MAPPING
  gl_FragColor.rgb = gl_FragColor.rgb * alpha + glow * 0.9;
  #else
  gl_FragColor.rgb = gl_FragColor.rgb * alpha + glow;
  #endif
  gl_FragColor.a = alpha;
}
`;

export interface DecalSpec {
  type: number;
  x: number;
  y: number;
  z: number;
  radius: number;
  colorA: [number, number, number];
  colorB: [number, number, number];
  seed?: number;
  w?: number;
}

const kF: Record<string, { glow: number; stone: number }> = {
  mossback: { glow: 12116090, stone: 11120804 },
  glimwing: { glow: 8382688, stone: 10793140 },
  frost_golem: { glow: 8377599, stone: 12178408 },
  ember_golem: { glow: 16742956, stone: 5916224 },
  abyss_drake: { glow: 11041023, stone: 2365512 },
  star_colossus: { glow: 16765040, stone: 4864536 },
};

// SF (42584): decal seed list for structures/camps.
export function SF(ctx: qz): DecalSpec[] {
  const map = ctx.map;
  const out: DecalSpec[] = [];
  const teams = [
    { glow: yt(Yt.blue.glow), stone: yt(11122386) },
    { glow: yt(Yt.red.glow), stone: yt(6969440) },
  ];
  map.towers.forEach((t, i) => {
    const c = teams[t.team];
    out.push({ type: 0, x: t.pos.x, y: 0.02, z: t.pos.y, radius: Rx, colorA: c.glow, colorB: c.stone, seed: i * 0.37 });
  });
  for (const base of map.bases) {
    const c = teams[base.team];
    out.push({ type: 1, x: base.core.x, y: 0.02, z: base.core.y, radius: Sm, colorA: c.glow, colorB: c.stone, seed: base.team });
    out.push({ type: 2, x: base.fountain.x, y: 0.03, z: base.fountain.y, radius: base.fountainRadius, colorA: c.glow, colorB: c.stone, seed: base.team + 0.5 });
  }
  for (const camp of map.camps) {
    const c = kF[camp.monsterType];
    const r = Bf(camp.monsterType);
    const epic = camp.monsterType === "abyss_drake" || camp.monsterType === "star_colossus";
    const buff = camp.monsterType === "frost_golem" || camp.monsterType === "ember_golem";
    if (camp.monsterType === "mossback") {
      const sx = ctx.wallDist(camp.pos.x + 1.2, camp.pos.y, 8) < ctx.wallDist(camp.pos.x - 1.2, camp.pos.y, 8) ? 1 : -1;
      const sz = ctx.wallDist(camp.pos.x, camp.pos.y + 1.2, 8) < ctx.wallDist(camp.pos.x, camp.pos.y - 1.2, 8) ? 1 : -1;
      out.push({ type: 9, x: camp.pos.x + sx * 1.35, y: 0.02, z: camp.pos.y + sz * 1.35, radius: 1.15, colorA: yt(0), colorB: yt(9073488), seed: camp.id * 0.37 });
    }
    out.push({
      type: epic ? 5 : buff ? 4 : 3,
      x: camp.pos.x,
      y: epic ? Fn + 0.035 : 0.02,
      z: camp.pos.y,
      radius: r,
      colorA: yt(c.glow),
      colorB: yt(c.stone),
      seed: camp.id * 0.61,
      w: camp.monsterType === "ember_golem" || camp.monsterType === "star_colossus" ? 1 : 0,
    });
  }
  return out;
}

export interface DecalAtlasResult {
  mesh: Mesh;
  setFountainAlert(team: number, k: number): void;
}

// TF (42637): one quad per decal with per-corner params.
export function TF(list: DecalSpec[], bound: number): DecalAtlasResult {
  const n = list.length;
  const positions = new Float32Array(n * 12);
  const uvs = new Float32Array(n * 8);
  const params = new Float32Array(n * 16);
  const colorsA = new Float32Array(n * 12);
  const colorsB = new Float32Array(n * 12);
  const indices: number[] = [];
  const corners = [
    [-1, -1],
    [1, -1],
    [1, 1],
    [-1, 1],
  ];
  list.forEach((d, i) => {
    for (let c = 0; c < 4; c++) {
      const [sx, sy] = corners[c];
      const k = i * 4 + c;
      positions[k * 3] = d.x + sx * d.radius;
      positions[k * 3 + 1] = d.y;
      positions[k * 3 + 2] = d.z + sy * d.radius;
      uvs[k * 2] = sx;
      uvs[k * 2 + 1] = sy;
      params[k * 4] = d.type;
      params[k * 4 + 1] = d.seed ?? 0;
      params[k * 4 + 2] = d.radius;
      params[k * 4 + 3] = d.w ?? 0;
      colorsA.set(d.colorA, k * 3);
      colorsB.set(d.colorB, k * 3);
    }
    const base = i * 4;
    indices.push(base, base + 3, base + 2, base, base + 2, base + 1);
  });
  const geo = new BufferGeometry();
  geo.setAttribute("position", new Float32BufferAttribute(positions, 3));
  geo.setAttribute("uv", new Float32BufferAttribute(uvs, 2));
  geo.setAttribute("aParam", new Float32BufferAttribute(params, 4));
  geo.setAttribute("aColorA", new Float32BufferAttribute(colorsA, 3));
  geo.setAttribute("aColorB", new Float32BufferAttribute(colorsB, 3));
  geo.setIndex(indices);
  const mat = new ShaderMaterial({
    uniforms: Ff({
      uTime: fs.uTime,
      uBound: { value: bound },
      uAlert: { value: new Vector2(0, 0) },
    }) as never,
    vertexShader: wF,
    fragmentShader: MF,
    lights: true,
    fog: false,
    transparent: true,
    premultipliedAlpha: true,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -2,
  });
  const mesh = new Mesh(geo, mat);
  mesh.name = "decals";
  mesh.receiveShadow = true;
  mesh.renderOrder = 3;
  mesh.frustumCulled = false;
  const alert = mat.uniforms.uAlert.value as Vector2;
  return {
    mesh,
    setFountainAlert(team, k) {
      if (team === 0) alert.x = k;
      else alert.y = k;
    },
  };
}

export const _decalColor = new Color(0);
export type { Vec2, PropsSinkLite };
