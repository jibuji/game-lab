// Toon material kit (original dx / Qc at 26781 with shader chunks 26268-26425).
// Terrain cliffs, scenery, borders and base props all build on this material.
import {
  Color,
  FrontSide,
  ShaderMaterial,
  UniformsLib,
  UniformsUtils,
  Vector2,
  Vector3,
  Vector4,
} from "three";
import { aL, BM, fs, Yt } from "./palette";

// Pf: vertex prelude for lit materials.
export const Pf = `
#include <common>
#include <fog_pars_vertex>
#include <shadowmap_pars_vertex>
`;

// Df: position/normal transform tail.
export const Df = `
#include <defaultnormal_vertex>
vec4 mvPosition = viewMatrix * worldPosition;
gl_Position = projectionMatrix * mvPosition;
vViewPosition = -mvPosition.xyz;
#include <shadowmap_vertex>
#include <fog_vertex>
`;

// If: lighting kit functions (ambient w/ side fill, shadow mask, sun, points).
export const If = `
#define KIT_SIDE_FILL ${aL.toFixed(3)}
#include <common>
#include <packing>
#include <fog_pars_fragment>
#include <lights_pars_begin>
#include <shadowmap_pars_fragment>
#include <shadowmask_pars_fragment>
vec3 kitAmbient(vec3 N) {
  vec3 irr = ambientLightColor;
  #if NUM_HEMI_LIGHTS > 0
  for (int i = 0; i < NUM_HEMI_LIGHTS; i++) {
    irr += getHemisphereLightIrradiance(hemisphereLights[i], N);
  }
  // Side fill: near-horizontal normals pick up extra ground bounce.
  float ny = dot(N, hemisphereLights[0].direction);
  irr += hemisphereLights[0].groundColor * (KIT_SIDE_FILL * (1.0 - ny * ny));
  #endif
  return irr;
}
float kitShadow() {
  return getShadowMask();
}
vec3 kitSunDir() {
  #if NUM_DIR_LIGHTS > 0
  return directionalLights[0].direction;
  #else
  return normalize(vec3(-0.4, 0.8, 0.45));
  #endif
}
vec3 kitSunColor() {
  #if NUM_DIR_LIGHTS > 0
  return directionalLights[0].color;
  #else
  return vec3(0.0);
  #endif
}
vec3 kitPointLights(vec3 N, vec3 viewPos) {
  vec3 sum = vec3(0.0);
  #if NUM_POINT_LIGHTS > 0
  IncidentLight pl;
  for (int i = 0; i < NUM_POINT_LIGHTS; i++) {
    getPointLightInfo(pointLights[i], viewPos, pl);
    sum += pl.color * (dot(N, pl.direction) * 0.6 + 0.4);
  }
  #endif
  return sum;
}
`;

// Nf: light tint texture lookup.
export const Nf = `
#define KIT_LIGHT_TINT_GAIN ${BM.toFixed(2)}
uniform sampler2D tLightTint;
vec4 kitLightTint(vec2 worldXZ) {
  return texture2D(tLightTint, worldXZ * ${(0.5 / 64).toFixed(8)} + 0.5);
}
vec3 kitTintAmbient(vec3 ambient, vec4 lt) {
  return ambient * lt.a + lt.rgb * KIT_LIGHT_TINT_GAIN;
}
`;

// Vl: hash/noise/fbm helpers.
export const Vl = `
float hash12(vec2 p) {
  vec3 p3 = fract(vec3(p.xyx) * 0.1031);
  p3 += dot(p3, p3.yzx + 33.33);
  return fract((p3.x + p3.y) * p3.z);
}
vec2 hash22(vec2 p) {
  vec3 p3 = fract(vec3(p.xyx) * vec3(0.1031, 0.1030, 0.0973));
  p3 += dot(p3, p3.yzx + 33.33);
  return fract((p3.xx + p3.yz) * p3.zy);
}
float vnoise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  float a = hash12(i);
  float b = hash12(i + vec2(1.0, 0.0));
  float c = hash12(i + vec2(0.0, 1.0));
  float d = hash12(i + vec2(1.0, 1.0));
  return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
}
float fbm(vec2 p) {
  float s = 0.0;
  float a = 0.5;
  for (int i = 0; i < 4; i++) {
    s += a * vnoise(p);
    p = p * 2.03 + vec2(17.1, 9.7);
    a *= 0.5;
  }
  return s / 0.9375;
}
`;

// VM: wind sway offset.
export const VM = `
uniform float uTime;
uniform vec4 uWind;
vec3 windOffset(vec3 wp, float w) {
  float t = uTime * uWind.w;
  float phase = dot(wp.xz, uWind.xy) * 0.42;
  float gust = sin(t * 1.25 - phase) * 0.55 + sin(t * 2.9 - phase * 2.1 + wp.x * 0.61) * 0.3 + 0.35;
  float flutter = sin(t * 6.3 + wp.x * 3.3 + wp.z * 2.7) * 0.12;
  float cross = sin(t * 1.9 + wp.x * 0.9 - wp.z * 1.3) * 0.25;
  vec2 d = (uWind.xy * (gust + flutter) + vec2(-uWind.y, uWind.x) * cross) * uWind.z * w;
  return vec3(d.x, -dot(d, d) * 0.35, d.y);
}
`;

// vm: bayer dither threshold for fade.
export const vm = `
float ditherThreshold(vec2 fragCoord) {
  return fract(52.9829189 * fract(dot(fragCoord, vec2(0.06711056, 0.00583715))));
}
`;

// WM: back-light kicker edge.
export const WM = `
float kitKick(vec3 N, vec3 V, vec2 dir) {
  float edge = smoothstep(0.42, 0.64, 1.0 - saturate(dot(N, V)));
  return edge * smoothstep(0.05, 0.6, dot(N.xy, dir));
}
`;

// zf: additive glow saturation curve for the no-bloom path.
export const zf = `
vec3 kitAdditive(vec3 c) {
  #ifdef TONE_MAPPING
  vec3 d = 0.68 * (1.0 - exp(-0.9 * max(c, vec3(0.0))));
  return pow(d, vec3(2.2));
  #else
  return c;
  #endif
}
`;

// aa: output tail.
export const aa = `
#include <tonemapping_fragment>
#include <colorspace_fragment>
#include <fog_fragment>
`;

// Ff (26425): base uniforms for kit materials.
export function Ff(extra: Record<string, unknown> = {}): Record<string, { value: unknown }> {
  return {
    ...UniformsUtils.clone(UniformsLib.lights),
    ...UniformsUtils.clone(UniformsLib.fog),
    tLightTint: fs.tLightTint,
    uShadeTintGround: fs.uShadeTintGround,
    uKickDir: fs.uKickDir,
    uKickColor: fs.uKickColor,
    ...extra,
  } as Record<string, { value: unknown }>;
}

const uL = `
${Pf}
#include <color_pars_vertex>
${VM}
uniform float uSway;
uniform float uSwayHeight;
#ifdef TOON_FX
attribute vec4 aFx;
#endif
varying vec4 vFx;
varying vec3 vNormal;
varying vec3 vViewPosition;
#ifdef TOON_MAP
uniform float uMapScale;
varying vec2 vUv;
#endif
#ifdef TOON_WORLD_POS
varying vec3 vWorldPos;
#endif
void main() {
  #include <color_vertex>
  #ifdef TOON_FX
  vFx = aFx;
  #else
  vFx = vec4(0.0, 0.0, 0.0, 1.0);
  #endif
  #ifdef TOON_MAP
  vUv = uv * uMapScale;
  #endif
  vec3 objectNormal = normal;
  vec4 worldPosition = vec4(position, 1.0);
  #ifdef USE_INSTANCING
  worldPosition = instanceMatrix * worldPosition;
  #endif
  worldPosition = modelMatrix * worldPosition;
  #ifdef TOON_WIND
  worldPosition.xyz += windOffset(worldPosition.xyz, uSway * (vFx.x + max(position.y, 0.0) * uSwayHeight));
  #endif
  #ifdef TOON_WORLD_POS
  vWorldPos = worldPosition.xyz;
  #endif
  ${Df}
  vNormal = normalize(transformedNormal);
}
`;

const pL = `
${If}
#include <color_pars_fragment>
${vm}
${WM}
#ifdef TOON_LIGHT_TINT
${Nf}
#endif
uniform vec3 uColor;
uniform vec3 uTint;
uniform float uOpacity;
uniform vec3 uEmissive;
uniform float uGlowBoost;
uniform vec4 uRamp;
uniform vec3 uShadeTint;
uniform vec3 uRimColor;
uniform vec2 uRim;
uniform vec2 uSpec;
uniform vec3 uTeamColor;
uniform float uFlash;
uniform vec3 uFlashColor;
#ifdef TOON_KICKER
uniform float uKick;
uniform vec2 uKickDir;
uniform vec3 uKickColor;
#endif
#ifdef TOON_MAP
uniform sampler2D tMap;
varying vec2 vUv;
#endif
#ifdef TOON_TRIPLANAR
uniform sampler2D tMap;
uniform float uTriScale;
#endif
#ifdef TOON_MAP_TOP
uniform sampler2D tMapTop;
uniform vec3 uMapTop;
#ifdef TOON_MAP_TOP_NOISE
uniform sampler2D tMapTopNoise;
#endif
#endif
#ifdef TOON_WORLD_POS
varying vec3 vWorldPos;
#endif
uniform float uMapGain;
varying vec4 vFx;
varying vec3 vNormal;
varying vec3 vViewPosition;

float toonRamp(float ndl) {
  #if TOON_STEPS == 1
  float h = ndl * 0.5 + 0.5;
  return h * h;
  #elif TOON_STEPS == 2
  return smoothstep(uRamp.x - uRamp.w, uRamp.x + uRamp.w, ndl);
  #else
  float a = smoothstep(uRamp.x - uRamp.w, uRamp.x + uRamp.w, ndl);
  float b = smoothstep(uRamp.y - uRamp.w, uRamp.y + uRamp.w, ndl);
  return a * uRamp.z + b * (1.0 - uRamp.z);
  #endif
}

void main() {
  #ifdef TOON_FLAT
  vec3 N = normalize(cross(dFdx(vViewPosition), dFdy(vViewPosition)));
  #else
  vec3 N = normalize(vNormal);
  #if defined(DOUBLE_SIDED) && !defined(TOON_KEEP_BACK_NORMALS)
  N *= gl_FrontFacing ? 1.0 : -1.0;
  #endif
  #endif

  vec4 base = vec4(uColor, uOpacity);
  #ifdef USE_COLOR
  base.rgb *= vColor.rgb;
  #endif
  #ifdef TOON_MAP
  vec4 texel = texture2D(tMap, vUv);
  base *= vec4(texel.rgb * uMapGain, texel.a);
  #endif
  #if defined(TOON_TRIPLANAR) || defined(TOON_MAP_TOP)
  vec3 Nw = inverseTransformDirection(N, viewMatrix);
  #endif
  #ifdef TOON_TRIPLANAR
  vec3 tw = abs(Nw);
  tw = tw * tw * tw * tw;
  tw /= tw.x + tw.y + tw.z;
  vec3 tp = vWorldPos * uTriScale;
  vec3 triTex = (texture2D(tMap, tp.zy).rgb * tw.x + texture2D(tMap, tp.xz).rgb * tw.y + texture2D(tMap, tp.xy).rgb * tw.z) * uMapGain;
  #ifdef TOON_MAP_MASK
  base.rgb *= mix(vec3(1.0), triTex, vFx.z);
  #else
  base.rgb *= triTex;
  #endif
  #endif
  #ifdef TOON_MAP_TOP
  // Cliff tops get the same world-space grass texture as the ground.
  float topW = smoothstep(0.32, 0.6, Nw.y);
  #ifdef TOON_MAP_MASK
  topW *= 1.0 - vFx.z;
  #endif
  vec2 tuv = vWorldPos.xz * uMapTop.x;
  vec3 tg = texture2D(tMapTop, tuv).rgb * uMapTop.y;
  #ifdef TOON_MAP_TOP_DETAIL
  tg *= texture2D(tMapTop, vec2(tuv.y, -tuv.x) * 0.371 + 0.4).rgb * 0.8 + 0.62;
  #ifdef TOON_MAP_TOP_NOISE
  vec2 tn = texture2D(tMapTopNoise, vWorldPos.xz * 0.0213).rg;
  #else
  vec2 tn = 0.5 + 0.5 * vec2(sin(vWorldPos.x * 0.13 + sin(vWorldPos.z * 0.11) * 1.7), sin(vWorldPos.z * 0.17 - vWorldPos.x * 0.09 + 1.3));
  #endif
  vec3 topTint = mix(vec3(0.84, 0.97, 1.06), vec3(1.0), smoothstep(0.34, 0.62, tn.x));
  topTint = mix(topTint, vec3(1.08, 1.04, 0.84), smoothstep(0.5, 0.74, tn.y) * 0.5);
  tg *= mix(vec3(1.0), topTint, uMapTop.z);
  #endif
  base.rgb *= mix(vec3(1.0), tg, topW);
  base.rgb = mix(base.rgb, vec3(dot(base.rgb, vec3(0.2126, 0.7152, 0.0722))), topW * 0.16);
  #endif
  #ifdef TOON_MAP_MASK
  base.rgb *= uTint;
  #else
  base.rgb = mix(base.rgb, uTeamColor, vFx.z) * uTint;
  #endif
  #ifdef ALPHATEST
  if (base.a < ALPHATEST) discard;
  #endif
  #ifdef TOON_DITHER_FADE
  if (base.a < 0.995) {
    if (base.a <= ditherThreshold(gl_FragCoord.xy)) discard;
  }
  base.a = 1.0;
  #endif

  vec3 V = normalize(vViewPosition);
  vec3 L = kitSunDir();
  float ndl = dot(N, L);
  float lit = toonRamp(ndl) * kitShadow();
  vec3 sun = kitSunColor();

  vec3 amb = kitAmbient(N);
  #ifdef TOON_LIGHT_TINT
  amb = kitTintAmbient(amb, kitLightTint(vWorldPos.xz));
  #endif
  vec3 irradiance = amb * vFx.w + sun * lit + kitPointLights(N, -vViewPosition);
  vec3 col = base.rgb * RECIPROCAL_PI * irradiance;
  col *= mix(uShadeTint, vec3(1.0), lit);

  float fres = pow(1.0 - saturate(dot(N, V)), uRim.y);
  col += uRimColor * (fres * uRim.x * (0.3 + 0.7 * lit));
  #ifdef TOON_KICKER
  col += uKickColor * (kitKick(N, V, uKickDir) * (1.0 - 0.6 * lit) * uKick);
  #endif

  #ifdef TOON_SPECULAR
  vec3 H = normalize(L + V);
  float sp = pow(saturate(dot(N, H)), uSpec.y);
  col += sun * RECIPROCAL_PI * smoothstep(0.42, 0.58, sp) * uSpec.x * lit;
  #endif

  col += uEmissive + base.rgb * (vFx.y * uGlowBoost);
  col = mix(col, uFlashColor * 1.8, uFlash);

  gl_FragColor = vec4(col, base.a);
  ${aa}
}
`;

export interface ToonOpts {
  ramp?: [number, number, number] | null;
  steps?: number;
  softness?: number;
  emissive?: number;
  emissiveIntensity?: number;
  wind?: number;
  windByHeight?: number;
  color?: number;
  opacity?: number;
  glowBoost?: number;
  shadeTint?: number;
  rimColor?: number;
  rim?: number;
  rimPower?: number;
  kicker?: number;
  specular?: number;
  gloss?: number;
  teamColor?: number;
  map?: TextureLike | null;
  mapScale?: number;
  triplanar?: number;
  mapGain?: number;
  mapTop?: TextureLike | null;
  mapTopNoise?: TextureLike | null;
  mapTopScale?: number;
  mapTopGain?: number;
  mapTopPatch?: number;
  mapTopDetail?: boolean;
  mapMask?: boolean;
  lightTint?: boolean;
  flat?: boolean;
  flipBackNormals?: boolean;
  vertexColors?: boolean;
  side?: number;
  // side accepts three's Side constants at runtime.
  transparent?: boolean;
  fog?: boolean;
  depthWrite?: boolean;
  alphaTest?: number;
  polygonOffset?: number;
  fx?: boolean;
}

type TextureLike = { isTexture: true } & object;

// dx (26754): the toon material used by terrain cliffs/scenery/border/bases.
export class dx extends ShaderMaterial {
  isToonMaterial = true as const;
  opts: ToonOpts;
  baseFlash = 0;
  baseFade = 1;
  dirtyFromParams = false;
  constructor(opts: ToonOpts = {}) {
    super();
    this.opts = { ...opts };
    const steps = opts.ramp ? 3 : (opts.steps ?? 2);
    const softness = opts.softness ?? 0.08;
    const emissive = new Color(opts.emissive ?? 0).multiplyScalar(
      opts.emissive !== undefined ? (opts.emissiveIntensity ?? 1) : 0,
    );
    const ramp = opts.ramp
      ? new Vector4(opts.ramp[0], opts.ramp[1], opts.ramp[2], softness)
      : new Vector4(steps === 3 ? -0.08 : 0.06, 0.5, 0.58, softness);
    this.uniforms = Ff({
      uTime: fs.uTime,
      uWind: fs.uWind,
      uSway: { value: opts.wind ?? 0 },
      uSwayHeight: { value: opts.windByHeight ?? 0 },
      uColor: { value: new Color(opts.color ?? 16777215) },
      uTint: { value: new Color(1, 1, 1) },
      uOpacity: { value: opts.opacity ?? 1 },
      uEmissive: { value: emissive },
      uGlowBoost: { value: opts.glowBoost ?? 3 },
      uRamp: { value: ramp },
      uShadeTint:
        opts.shadeTint !== undefined
          ? { value: new Color(opts.shadeTint) }
          : fs.uShadeTint,
      uRimColor: { value: new Color(opts.rimColor ?? Yt.env.rimWarm) },
      uRim: { value: new Vector2(opts.rim ?? 0.25, opts.rimPower ?? 3) },
      uKick: { value: opts.kicker ?? 0 },
      uSpec: { value: new Vector2(opts.specular ?? 0, opts.gloss ?? 40) },
      uTeamColor: { value: new Color(opts.teamColor ?? 16777215) },
      uFlash: { value: 0 },
      uFlashColor: { value: new Color(1, 1, 1) },
      tMap: { value: opts.map ?? null },
      uMapScale: { value: opts.mapScale ?? 1 },
      uTriScale: { value: opts.triplanar ?? 0 },
      uMapGain: { value: opts.mapGain ?? 1 },
      tMapTop: { value: opts.mapTop ?? null },
      tMapTopNoise: { value: opts.mapTopNoise ?? null },
      uMapTop: {
        value: new Vector3(opts.mapTopScale ?? 0.1, opts.mapTopGain ?? 2.1, opts.mapTopPatch ?? 1),
      },
    }) as typeof this.uniforms;
    const defines: Record<string, string> = { TOON_STEPS: String(steps) };
    const isTri = !!opts.map && (opts.triplanar ?? 0) > 0;
    const lightTint = opts.lightTint ?? true;
    if ((opts.fx ?? true)) defines.TOON_FX = "";
    if (isTri) defines.TOON_TRIPLANAR = "";
    else if (opts.map) defines.TOON_MAP = "";
    if (opts.mapMask) defines.TOON_MAP_MASK = "";
    if (opts.mapTop) {
      defines.TOON_MAP_TOP = "";
      if (opts.mapTopDetail ?? true) defines.TOON_MAP_TOP_DETAIL = "";
      if (opts.mapTopNoise) defines.TOON_MAP_TOP_NOISE = "";
    }
    if (lightTint) defines.TOON_LIGHT_TINT = "";
    if (isTri || opts.mapTop || lightTint) defines.TOON_WORLD_POS = "";
    if (opts.flat) defines.TOON_FLAT = "";
    if (opts.flipBackNormals === false) defines.TOON_KEEP_BACK_NORMALS = "";
    if ((opts.wind ?? 0) > 0) defines.TOON_WIND = "";
    if ((opts.specular ?? 0) > 0) defines.TOON_SPECULAR = "";
    if ((opts.kicker ?? 0) > 0) defines.TOON_KICKER = "";
    if (!opts.transparent) defines.TOON_DITHER_FADE = "";
    this.defines = defines as typeof this.defines;
    this.vertexShader = uL;
    this.fragmentShader = pL;
    this.lights = true;
    this.fog = opts.fog ?? true;
    this.vertexColors = opts.vertexColors ?? false;
    this.side = (opts.side ?? FrontSide) as typeof this.side;
    this.transparent = opts.transparent ?? false;
    if (opts.depthWrite !== undefined) this.depthWrite = opts.depthWrite;
    if (opts.alphaTest) this.alphaTest = opts.alphaTest;
    if (opts.polygonOffset) {
      this.polygonOffset = true;
      this.polygonOffsetFactor = -opts.polygonOffset;
      this.polygonOffsetUnits = -opts.polygonOffset;
    }
  }
  get color(): Color {
    return this.uniforms.uColor.value as Color;
  }
  get emissive(): Color {
    return this.uniforms.uEmissive.value as Color;
  }
  get teamColor(): Color {
    return this.uniforms.uTeamColor.value as Color;
  }
  get tint(): Color {
    return this.uniforms.uTint.value as Color;
  }
  get rimColor(): Color {
    return this.uniforms.uRimColor.value as Color;
  }
  get flash(): number {
    return this.baseFlash;
  }
  set flash(v: number) {
    this.baseFlash = v;
    this.uniforms.uFlash.value = v;
  }
  get fade(): number {
    return this.baseFade;
  }
  set fade(v: number) {
    this.baseFade = v;
    this.uniforms.uOpacity.value = v;
  }
  setMapTopDetail(on: boolean): void {
    if (!this.opts.mapTop) return;
    if ((this.defines.TOON_MAP_TOP_DETAIL !== undefined) === on) return;
    this.opts.mapTopDetail = on;
    if (on) this.defines.TOON_MAP_TOP_DETAIL = "";
    else delete this.defines.TOON_MAP_TOP_DETAIL;
    this.needsUpdate = true;
  }
  clone(): this {
    const m = new dx(this.opts) as unknown as this;
    const src = this.uniforms;
    const dst = m.uniforms;
    for (const key of ["uColor", "uEmissive", "uRimColor", "uTeamColor", "uTint", "uFlashColor"])
      (dst[key].value as Color).copy(src[key].value as Color);
    if (dst.uShadeTint.value !== fs.uShadeTint.value)
      (dst.uShadeTint.value as Color).copy(src.uShadeTint.value as Color);
    (dst.uRamp.value as Vector4).copy(src.uRamp.value as Vector4);
    (dst.uRim.value as Vector2).copy(src.uRim.value as Vector2);
    (dst.uSpec.value as Vector2).copy(src.uSpec.value as Vector2);
    (dst.uMapTop.value as Vector3).copy(src.uMapTop.value as Vector3);
    dst.uKick.value = src.uKick.value;
    dst.uSway.value = src.uSway.value;
    dst.uSwayHeight.value = src.uSwayHeight.value;
    dst.uGlowBoost.value = src.uGlowBoost.value;
    dst.tMap.value = src.tMap.value;
    dst.tMapTop.value = src.tMapTop.value;
    dst.tMapTopNoise.value = src.tMapTopNoise.value;
    m.flash = this.baseFlash;
    m.fade = this.baseFade;
    return m;
  }
}

export function Qc(opts: ToonOpts = {}): dx {
  return new dx(opts);
}
