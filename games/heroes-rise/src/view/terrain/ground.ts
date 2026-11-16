// Ground mesh GF (43745) + geometry HF (43656) + the dedicated ground shader
// OF/BF (43150-43655). Verbatim values; splat decode ranges from H1.
import {
  BufferGeometry,
  DataTexture,
  Float32BufferAttribute,
  Color,
  Mesh,
  ShaderMaterial,
  Vector2,
  Vector3,
} from "three";
import { fs, Yt, nb } from "../palette";
import { mn, H1, Fn, Sm, f3, Cx, qz, type SplatPair } from "./terrainMap";
import { Ff, Df, If, Nf, Vl, Pf, aa } from "../shaderKit";
import { Ht, Pt, yt, yo, type Vec2 } from "../util";
import { riverFlow, groundTextures, type GroundTextures } from "./textures";
import type { QualitySettings } from "../quality";

const n0 = (v: number): string => v.toFixed(1);
const il = H1;

// OF (43150): ground vertex shader.
const OF = `
${Pf}
varying vec3 vWorldPos;
varying vec3 vNormalW;
varying vec3 vViewPosition;
void main() {
  vec3 objectNormal = normal;
  vec4 worldPosition = modelMatrix * vec4(position, 1.0);
  vWorldPos = worldPosition.xyz;
  vNormalW = normal;
  ${Df}
}
`;

// BF (43165): ground fragment shader — splat-driven albedo, water absorption,
// lane paving, base plaza, camp themes, riverbed, puddles.
const BF = `
${If}
${Nf}
${Vl}
uniform sampler2D tSplatA;
uniform sampler2D tSplatB;
uniform sampler2D tNoise;
uniform sampler2D tGrass;
uniform sampler2D tStone;
uniform sampler2D tStoneN;
uniform sampler2D tDirt;
uniform sampler2D tCaust;
uniform float uTime;
uniform float uSplatScale;
uniform float uWaterLevel;
uniform vec2 uFlow;
uniform vec3 uShadeTintGround;
uniform float uLaneGain;
uniform float uLaneHalf;
uniform vec3 cGrass;
uniform vec3 cGrassWarm;
uniform vec3 cGrassCool;
uniform vec3 cGrassDark;
uniform vec3 cLane;
uniform vec3 cLaneAlt;
uniform vec3 cLaneEarth;
uniform vec3 cGrout;
uniform vec3 cMoss;
uniform vec3 cDirt;
uniform vec3 cHumus;
uniform vec3 cSand;
uniform vec3 cGravel;
uniform vec3 cScatter;
uniform vec3 cCaustic;
uniform vec3 cSkyRefl;
uniform vec3 cStar;
uniform vec3 cLeaf[3];
uniform vec3 cPetal[2];
uniform vec3 cBaseStone[2];
uniform vec3 cBaseTrim[2];
uniform vec3 cBaseGlow[2];
uniform vec2 uBaseCore[2];
uniform vec2 uBaseAxis[8];
uniform vec3 uCamps[${f3}];
varying vec3 vWorldPos;
varying vec3 vNormalW;
varying vec3 vViewPosition;

const float TAU = 6.2831853;

vec4 leafLayer(vec2 p, float cell, float density, float seed) {
  vec2 g = p / cell;
  vec2 id = floor(g);
  vec2 f = fract(g) - 0.5;
  vec2 h = hash22(id + seed);
  float h3 = hash12(id * 1.37 + seed + 7.1);
  if (h3 > density) return vec4(0.0);
  float a = h.x * TAU;
  vec2 d = f - (h - 0.5) * 0.46;
  float ca = cos(a);
  float sa = sin(a);
  vec2 r = vec2(d.x * ca + d.y * sa, -d.x * sa + d.y * ca);
  float len = (0.1 + 0.05 * h.y) / cell * 1.1;
  r /= len;
  float lens = 0.42 * (1.0 - r.x * r.x) - abs(r.y);
  float aa = fwidth(lens) + 0.02;
  float cover = smoothstep(0.0, aa, lens) * step(abs(r.x), 1.0);
  float rib = 1.0 - 0.3 * (1.0 - smoothstep(0.03, 0.09, abs(r.y)));
  float k = fract(h3 * 37.0 / max(density, 0.01));
  vec3 w = k < 0.4 ? vec3(1.0, 0.0, 0.0) : (k < 0.75 ? vec3(0.0, 1.0, 0.0) : vec3(0.0, 0.0, 1.0));
  return vec4(w * rib * (0.82 + 0.36 * h.y), cover);
}

void main() {
  vec2 wp0 = vWorldPos.xz;
  float t = uTime;
  float under = smoothstep(uWaterLevel + 0.02, uWaterLevel - 0.1, vWorldPos.y);
  float wdepth = max(0.0, uWaterLevel - vWorldPos.y);
  vec2 wp = wp0;
  #if WATER >= 1
  if (under > 0.001) {
    vec4 rn = texture2D(tNoise, wp0 * 0.061 - uFlow * t * 0.022);
    #if WATER >= 2
    vec4 rn2 = texture2D(tNoise, wp0 * 0.113 - uFlow * t * 0.041 + vec2(0.37, 0.71));
    wp += vec2((rn.g - 0.5) * 0.4 + (rn2.b - 0.5) * 0.3, (rn.b - 0.5) * 0.4 + (rn2.g - 0.5) * 0.3) * (wdepth * 2.4);
    #else
    wp += (rn.gb - 0.5) * (wdepth * 1.5);
    #endif
  }
  #endif

  vec2 suv = wp * uSplatScale + 0.5;
  vec4 sa = texture2D(tSplatA, suv);
  vec4 sb = texture2D(tSplatB, suv);
  float dLane = (sa.r - 0.5) * ${n0(il.lane * 2)};
  float dRiver = (sa.g - 0.5) * ${n0(il.river * 2)};
  float dSolid = (sa.b - 0.5) * ${n0(il.solid * 2)};
  float dBase = (sa.a - 0.5) * ${n0(il.base * 2)};
  float dBush = (sb.r - 0.5) * ${n0(il.bush * 2)};
  float dCamp = (sb.g - 0.5) * ${n0(il.camp * 2)};
  float dPad = (sb.a - 0.5) * ${n0(il.pad * 2)};

  vec4 nA = texture2D(tNoise, wp * 0.0213);
  vec4 nB = texture2D(tNoise, wp * 0.0871 + vec2(0.31, 0.17));

  vec3 gt = texture2D(tGrass, wp * 0.1).rgb;
  #if DETAIL >= 1
  vec3 gt2 = texture2D(tGrass, vec2(wp.y, -wp.x) * 0.0371 + 0.4).rgb;
  #else
  vec3 gt2 = vec3(0.182);
  #endif
  vec3 grass = mix(cGrassCool, cGrass, smoothstep(0.3, 0.6, nA.r));
  grass = mix(grass, cGrassWarm, smoothstep(0.5, 0.76, nA.g) * 0.55);
  grass = mix(grass, cGrassCool, (1.0 - smoothstep(0.4, 5.0, dRiver)) * 0.55);
  grass = mix(grass, cGrassDark, smoothstep(0.54, 0.8, nB.r) * 0.45);
  grass = mix(vec3(dot(grass, vec3(0.2126, 0.7152, 0.0722))), grass, 0.84);
  vec3 gdet = min(mix(vec3(1.0), gt * 5.5 * (gt2 * 2.75 + 0.5), 0.6), vec3(1.55));
  grass *= mix(vec3(0.9, 0.97, 1.02), vec3(1.08, 1.05, 0.9), smoothstep(0.8, 1.35, gdet.g)) * gdet;
  vec3 albedo = grass;
  vec3 emissive = vec3(0.0);

  vec3 dt = mix(vec3(1.0), texture2D(tDirt, wp * 0.238).rgb * 4.9, 0.75);
  float corridor = smoothstep(0.9, 3.0, dSolid);
  float dirtN = nB.r * 0.55 + nA.g * 0.45;
  float dirtMask = smoothstep(0.47, 0.6, dirtN + corridor * 0.12 - 0.06) * corridor;
  float clearing = 1.0 - smoothstep(-0.8, 1.6, dCamp + (nB.g - 0.5) * 2.2);
  float bushSoil = 1.0 - smoothstep(-0.1, 0.55, dBush + (nB.b - 0.5) * 0.5);
  dirtMask = max(dirtMask * 0.85, clearing * 0.92);
  vec3 dirt = mix(cHumus, cDirt, nA.b) * dt;
  #if DETAIL >= 2
  float rootZone = (1.0 - smoothstep(0.5, 2.2, dSolid)) * step(0.05, dSolid);
  float rootN = texture2D(tNoise, wp * 0.047 + 0.19).g;
  float root = (1.0 - smoothstep(0.012, 0.03, abs(rootN - 0.5))) * rootZone;
  dirt = mix(dirt, cHumus * 0.5, root * 0.8);
  albedo = mix(albedo, cHumus * 0.55, root * 0.5);
  #endif
  albedo = mix(albedo, dirt, dirtMask);
  albedo = mix(albedo, cGrassDark * (gt * 3.2 + 0.4) * 0.62, bushSoil * 0.85);

  float laneN = (nB.g - 0.5) * 0.45 + (nB.b - 0.5) * 0.25;
  float dl = dLane + laneN;
  vec4 sd = vec4(0.5, 1.0, 0.5, 0.5);
  vec4 sn = vec4(0.5, 0.5, 0.8, 0.3);
  if (dLane < 1.4 || dPad < 1.0 || dBase < 0.8) {
    sd = texture2D(tStone, wp * 0.125);
    #if DETAIL >= 1
    sn = texture2D(tStoneN, wp * 0.125);
    #endif
  }
  float keepT = smoothstep(-0.55, 0.3, dl);
  float paved = step(keepT * keepT * 0.85, sd.b);
  float earth = 1.0 - smoothstep(0.3, 0.8, dl);
  vec3 laneEarth = cLaneEarth * dt * (0.94 + 0.2 * nA.b);
  float wear = smoothstep(-1.2, -3.2, dLane);
  float tone = mix(sd.r * 2.0, 1.0, 0.4 * wear) * (1.0 + 0.03 * wear);
  vec3 laneStone = mix(cLane, cLaneAlt, smoothstep(0.5, 0.9, sd.b) * 0.7);
  laneStone = mix(laneStone, vec3(dot(laneStone, vec3(0.3, 0.5, 0.2))) * vec3(0.95, 1.0, 1.1), 0.42) * tone * (0.95 + 0.12 * nA.r) * uLaneGain;
  float nearWall = 1.0 - smoothstep(0.3, 2.0, dSolid);
  float nearRiver = 1.0 - smoothstep(0.4, 3.0, dRiver);
  float mossAmt = (1.0 - wear) * smoothstep(0.5, 0.82, sn.a + nA.b * 0.3 - 0.12 + (nearWall + nearRiver) * 0.26);
  float face = smoothstep(0.3, 0.7, sd.g);
  vec3 pave = mix(mix(mix(cGrout, laneStone, 0.22), cMoss * 0.8, mossAmt * 0.5), mix(laneStone, cMoss * tone, mossAmt * 0.22), face);
  #if DETAIL >= 1
  pave *= mix(0.78, 1.0, smoothstep(0.0, 0.35, sn.b));
  #else
  pave *= mix(0.62, 1.0, face) * (0.4 + 1.2 * sd.a);
  #endif
  albedo = mix(albedo, laneEarth, earth);
  float laneMask = 1.0 - smoothstep(-0.12, 0.1, dl);
  float stoneMask = laneMask * paved;

  float team = step(0.0, wp.x - wp.y);
  float plazaMask = 1.0 - smoothstep(-0.12, 0.06, dBase);
  float padMask = (1.0 - smoothstep(-0.25, 0.25, dPad + (nB.g - 0.5) * 0.5)) * (1.0 - plazaMask);
  vec3 bStone = team > 0.5 ? cBaseStone[1] : cBaseStone[0];
  vec3 bTrim = team > 0.5 ? cBaseTrim[1] : cBaseTrim[0];
  vec3 bGlow = team > 0.5 ? cBaseGlow[1] : cBaseGlow[0];
  vec3 plaza = bStone;
  vec2 plazaTilt = vec2(0.0);
  if (dBase < 0.6) {
    int ti = team > 0.5 ? 1 : 0;
    vec2 q = wp - uBaseCore[ti];
    float r = length(q) + 1e-4;
    float ang = atan(q.y, q.x);
    float rr = r / 5.2;
    float ri = floor(rr);
    float rf = fract(rr) * 5.2;
    float band = rf < 2.15 ? 0.0 : (rf < 4.3 ? 1.0 : 2.0);
    float b0 = band < 0.5 ? 0.0 : (band < 1.5 ? 2.15 : 4.3);
    float bw = band > 1.5 ? 0.9 : 2.15;
    float rin = rf - b0;
    float ringId = ri * 3.0 + band;
    float rMid = ri * 5.2 + b0 + bw * 0.5;
    float nSeg = max(6.0, floor(TAU * rMid / (band > 1.5 ? 1.15 : 2.4)));
    float af = ang / TAU * nSeg + ringId * 0.37;
    float segId = mod(floor(af), nSeg);
    float sf = fract(af);
    float dA = min(sf, 1.0 - sf) * (TAU * r / nSeg);
    float dR = min(rin, bw - rin);
    float e = min(dA, dR);
    float hs = hash12(vec2(segId, ringId) + team * 17.0);
    float joint = smoothstep(0.018, 0.04, e);
    plaza = bStone * (0.78 + 0.22 * hs) * (0.88 + 0.24 * nA.g) * (0.72 + 0.56 * sd.r) * (0.9 + 0.2 * dt.g);
    plaza *= band > 1.5 ? 0.74 : 1.0;
    plaza = mix(plaza, bTrim, (1.0 - smoothstep(0.02, 0.045, abs(rin - 0.45))) * step(1.5, band) * 0.85);
    plaza *= mix(0.5, 1.0, joint);
    vec2 rad = q / r;
    vec2 toJoint = dR < dA ? rad * (rin < bw * 0.5 ? -1.0 : 1.0) : vec2(-rad.y, rad.x) * (sf < 0.5 ? -1.0 : 1.0);
    plazaTilt = toJoint * (1.0 - smoothstep(0.02, 0.1, e)) * 0.42 + (hash22(vec2(segId, ringId)) - 0.5) * 0.09 * joint;
    float axis = 0.0;
    float axisBand = 0.0;
    float axisEdge = 0.0;
    float flowK = 0.0;
    for (int i = 0; i < 4; i++) {
      vec2 d = uBaseAxis[ti * 4 + i];
      float along = dot(q, d);
      float perp = abs(q.x * d.y - q.y * d.x);
      float on = step(${n0(Sm * 0.94)}, along);
      float ln = (1.0 - smoothstep(0.045, 0.085, perp)) * on;
      axis = max(axis, ln);
      axisBand = max(axisBand, (1.0 - smoothstep(0.52, 0.56, perp)) * on);
      axisEdge = max(axisEdge, (1.0 - smoothstep(0.015, 0.035, abs(perp - 0.54))) * on);
      flowK = max(flowK, ln * (0.5 + 0.5 * sin(along * 0.9 - t * 1.8)));
    }
    plaza = mix(plaza, bStone * 1.16 * (0.8 + 0.4 * sd.r), axisBand * 0.9);
    plaza *= 1.0 - 0.45 * axisEdge;
    plaza = mix(plaza, bGlow * 0.5, axis * 0.85);
    #if DETAIL >= 2
    emissive += bGlow * axis * (0.35 + 0.5 * flowK) * plazaMask;
    #else
    emissive += bGlow * axis * 0.55 * plazaMask;
    #endif
  }
  float rimB = smoothstep(-1.0, -0.85, dBase) * (1.0 - smoothstep(-0.12, 0.0, dBase));
  float rimLine = smoothstep(-0.62, -0.55, dBase) * (1.0 - smoothstep(-0.47, -0.4, dBase));
  plaza = mix(plaza, bStone * 0.7 * (0.55 + 0.9 * sd.r) * mix(0.6, 1.0, face), rimB);
  plaza = mix(plaza, bTrim, rimLine);
  float inLane = 1.0 - smoothstep(-0.9, -0.4, dLane);
  float sill = (1.0 - smoothstep(0.05, 0.09, abs(dBase + 0.28))) * inLane;
  float chevP = dBase + 0.45 * max(0.0, uLaneHalf - abs(dLane + uLaneHalf));
  float chev = (1.0 - smoothstep(0.05, 0.1, abs(fract(chevP / 0.85) - 0.5))) * smoothstep(0.25, 0.5, dBase) * (1.0 - smoothstep(2.2, 2.8, chevP)) * inLane;
  emissive += bGlow * sill * 0.75;

  albedo = mix(albedo, pave, stoneMask * (1.0 - plazaMask));
  albedo = mix(albedo, albedo * 0.72 + bTrim * 0.05, chev * (1.0 - plazaMask) * 0.8);
  albedo = mix(albedo, mix(pave, bStone * tone * mix(0.6, 1.0, face), 0.65), padMask * face);
  plaza = mix(plaza, bGlow * 0.5, sill);
  albedo = mix(albedo, plaza, plazaMask);

  float open = (1.0 - plazaMask) * (1.0 - under) * (1.0 - padMask);
  #if DETAIL >= 1
  float leafZone = max(smoothstep(-1.9, -0.7, dLane) * (1.0 - smoothstep(0.3, 1.1, dLane)), (1.0 - smoothstep(1.0, 3.6, dSolid)) * step(0.05, dSolid) * 0.9);
  leafZone = max(leafZone, clearing * 0.6) * open;
  float leafDen = leafZone * smoothstep(0.3, 0.62, nB.r + nearWall * 0.15) * 0.75;
  vec4 lf = leafLayer(wp, 0.9, leafDen, 0.0);
  #if DETAIL >= 2
  vec4 lf2 = leafLayer(wp + 3.7, 0.63, leafDen * 0.8, 23.0);
  lf = mix(lf, lf2, lf2.a);
  #endif
  vec3 leafCol = cLeaf[0] * lf.x + cLeaf[1] * lf.y + cLeaf[2] * lf.z;
  #else
  vec4 lf = vec4(0.0);
  vec3 leafCol = vec3(0.0);
  #endif

  float pitGlow = 0.0;
  if (dCamp < 2.2) {
    float best = 1e9;
    vec3 camp = vec3(0.0);
    for (int i = 0; i < ${f3}; i++) {
      vec2 d = wp - uCamps[i].xy;
      float dd = dot(d, d);
      if (dd < best) {
        best = dd;
        camp = uCamps[i];
      }
    }
    vec2 cq = wp - camp.xy;
    float cr = sqrt(best);
    float m = 1.0 - smoothstep(-0.6, 1.8, dCamp + (nB.g - 0.5) * 1.6);
    float pulse = 0.72 + 0.28 * sin(t * 1.3 + camp.x);
    if (camp.z < 1.5) {
      float fm = m * open;
      float frost = smoothstep(0.34, 0.62, nB.r * 0.55 + nA.g * 0.45 + (1.0 - cr / 5.5) * 0.28);
      vec3 ice = vec3(0.42, 0.56, 0.68) * (0.8 + 1.1 * gt.g);
      albedo = mix(albedo * vec3(0.78, 0.9, 1.04), ice, frost * 0.82 * fm);
      albedo += vec3(0.3, 0.38, 0.42) * smoothstep(0.85, 1.3, gdet.g) * fm * (1.0 - frost) * 0.6;
      #if DETAIL >= 1
      float fc = texture2D(tNoise, wp * 0.21 + 0.71).g;
      albedo += vec3(0.4, 0.46, 0.5) * (1.0 - smoothstep(0.006, 0.022, abs(fc - 0.5))) * frost * fm * 0.5;
      #endif
    } else if (camp.z < 2.5) {
      vec3 scorch = vec3(0.05, 0.043, 0.045) * (0.55 + 0.9 * dt.g);
      float sm = m * open;
      albedo = mix(albedo, scorch, sm * 0.88);
      #if DETAIL >= 1
      float cn = texture2D(tNoise, wp * 0.115 + 0.43).g;
      float crack = (1.0 - smoothstep(0.004, 0.022, abs(cn - 0.5))) * smoothstep(0.25, 0.9, sm);
      emissive += vec3(1.0, 0.36, 0.08) * crack * (0.28 + 0.42 * pulse) * (0.5 + 0.7 * nB.b);
      albedo = mix(albedo, vec3(0.5, 0.16, 0.04), crack * 0.6);
      #endif
    } else if (camp.z < 3.5) {
      albedo = mix(albedo, cHumus * dt * 0.9, m * 0.7 * open);
      #if DETAIL >= 1
      vec4 l3 = leafLayer(wp + 11.3, 0.5, m * 0.6 * open, 51.0);
      leafCol = mix(leafCol, cLeaf[0] * l3.x + cLeaf[1] * l3.y + cLeaf[2] * l3.z, l3.a);
      lf.a = max(lf.a, l3.a);
      #endif
    } else if (camp.z < 4.5) {
      #if DETAIL >= 1
      vec4 l3 = leafLayer(wp + 5.9, 0.42, m * 0.55 * open, 77.0);
      leafCol = mix(leafCol, mix(cPetal[0], cPetal[1], l3.x + l3.z) * (l3.x + l3.y + l3.z), l3.a);
      lf.a = max(lf.a, l3.a);
      #endif
    } else if (camp.z < 5.5) {
      float pm = (1.0 - smoothstep(4.2, 6.4, cr)) * under;
      albedo *= mix(vec3(1.0), vec3(0.42, 0.4, 0.62), pm);
      #if DETAIL >= 1
      float an = texture2D(tNoise, wp * 0.083 + vec2(t * 0.004, 0.61)).g;
      float algae = (1.0 - smoothstep(0.008, 0.035, abs(an - 0.5))) * pm;
      emissive += vec3(0.56, 0.3, 1.0) * algae * (0.35 + 0.4 * pulse);
      #endif
      pitGlow = pm;
    } else {
      float pm = (1.0 - smoothstep(4.2, 6.4, cr)) * under;
      float ca = atan(cq.y, cq.x);
      float ray = abs(fract(ca / TAU * 16.0 + 0.5 * step(0.5, fract(cr * 0.31))) - 0.5);
      float melt = smoothstep(0.5, 0.2, ray + (nB.r - 0.5) * 0.5);
      albedo *= mix(vec3(1.0), mix(vec3(0.5, 0.44, 0.4), vec3(0.78, 0.66, 0.5), melt), pm);
      #if DETAIL >= 1
      float ray2 = abs(fract(ca / TAU * 8.0) - 0.5);
      float line = (1.0 - smoothstep(0.012, 0.03, ray2 * cr * 0.785)) * smoothstep(1.2, 1.8, cr) * (1.0 - smoothstep(4.4, 5.0, cr));
      emissive += vec3(1.0, 0.72, 0.26) * line * pm * (0.3 + 0.5 * (0.5 + 0.5 * sin(cr * 1.6 + t * 1.5)));
      #endif
      pitGlow = pm;
    }
  }
  albedo = mix(albedo, leafCol, lf.a * 0.92);

  float dr = dRiver + (nB.g - 0.5) * 0.7;
  float bedMask = 1.0 - smoothstep(-0.2, 0.45, dr);
  vec3 bed = mix(cSand, cGravel, smoothstep(0.08, 0.42, wdepth)) * (0.8 + 0.4 * nB.g) * (0.5 + 0.5 * dt);
  #if DETAIL >= 2
  float pebble = smoothstep(0.3, 0.2, texture2D(tNoise, wp * 0.21).a);
  bed = mix(bed, bed * vec3(0.62, 0.66, 0.72), pebble * 0.6);
  #endif
  float ford = stoneMask * 0.85 + plazaMask;
  albedo = mix(albedo, mix(bed, albedo, ford), bedMask * (1.0 - plazaMask));
  vec3 absorb = exp(-wdepth * vec3(6.2, 2.1, 1.25));
  albedo *= 1.0 - 0.18 * under * (1.0 - smoothstep(0.12, 0.45, wdepth));
  albedo = albedo * absorb + cScatter * (0.54 * (1.0 - absorb.r)) * under;
  float wet = (1.0 - smoothstep(0.1, 1.1, dr)) * (1.0 - under);
  albedo *= 1.0 - 0.34 * wet;
  albedo *= 1.0 - 0.3 * (1.0 - smoothstep(0.0, 0.07, abs(vWorldPos.y - uWaterLevel - 0.03)));

  float puddle = 0.0;
  #if DETAIL >= 1
  float pn = nA.r * 0.6 + nB.g * 0.4;
  float pzone = smoothstep(1.2, 2.2, dRiver) * (1.0 - smoothstep(4.4, 5.4, dRiver)) * (1.0 - stoneMask) * open * (1.0 - bushSoil) * smoothstep(0.3, 0.8, dSolid);
  puddle = smoothstep(0.6, 0.64, pn) * pzone;
  float puddleRim = smoothstep(0.56, 0.6, pn) * pzone;
  albedo *= 1.0 - 0.32 * puddleRim;
  albedo = mix(albedo, albedo * 0.5 + cScatter * 0.06, puddle);
  #endif

  vec3 Nw = normalize(vNormalW);
  #if DETAIL >= 1
  vec2 nxy = sn.rg * 2.0 - 1.0;
  float nMask = max(stoneMask * (1.0 - plazaMask), padMask) * (1.0 - puddle);
  Nw = normalize(mix(Nw, vec3(nxy.x, sqrt(max(0.05, 1.0 - dot(nxy, nxy))), nxy.y), nMask));
  Nw = normalize(Nw + vec3(plazaTilt.x, 0.0, plazaTilt.y) * plazaMask);
  #endif
  vec3 N = normalize((viewMatrix * vec4(Nw, 0.0)).xyz);
  vec3 L = kitSunDir();
  float ndl = max(dot(N, L), 0.0);

  #ifdef USE_SHADOWMAP
  float shadow = kitShadow();
  #else
  float shadow = mix(1.0, sb.b, 0.92);
  #endif
  float sunK = 1.0;
  #if DETAIL >= 1
  shadow *= 1.0 - 0.14 * smoothstep(0.48, 0.7, texture2D(tNoise, wp * 0.0061 + vec2(t * 0.004, -t * 0.0025)).r);
  float canopy = (1.0 - smoothstep(1.2, 4.5, dSolid)) * (1.0 - plazaMask);
  float dap = smoothstep(0.36, 0.62, texture2D(tNoise, wp * 0.163 + vec2(t * 0.007, t * 0.004)).b);
  sunK *= mix(1.0, 0.7 + 0.3 * dap, canopy * 0.8);
  #endif
  #if WATER >= 1
  vec3 caustic = vec3(0.0);
  if (under > 0.001) {
    vec2 cuv = wp * 0.155;
    float c1 = texture2D(tCaust, cuv + uFlow * t * 0.018 + vec2(t * 0.011, -t * 0.007)).r;
    #if WATER >= 2
    float c2 = texture2D(tCaust, cuv * 0.71 - vec2(t * 0.013, t * 0.009) + 0.31).g;
    float caust = (c1 + c2) * 0.42 + min(c1, c2) * 1.5;
    #else
    float caust = c1 * 0.8;
    #endif
    float cdep = smoothstep(0.03, 0.14, wdepth) * (1.0 - 0.45 * smoothstep(0.26, 0.4, wdepth)) * (1.0 - 0.6 * pitGlow) * (1.0 - 0.5 * stoneMask);
    caustic = cCaustic * caust * cdep * under;
  }
  #else
  vec3 caustic = vec3(0.0);
  #endif

  float ao = mix(0.5, 1.0, smoothstep(-0.1, 1.5, dSolid)) * mix(0.8, 1.0, smoothstep(-0.4, 0.5, dBush));
  float contact = mix(0.7, 1.0, smoothstep(0.0, 0.7, dSolid));
  float lit = shadow * contact;
  vec3 amb = kitTintAmbient(kitAmbient(N) * ao, kitLightTint(wp0));
  vec3 sun = kitSunColor();
  vec3 irradiance = amb + sun * (ndl * lit * sunK) * (1.0 + caustic * 1.15) + kitPointLights(N, -vViewPosition);
  vec3 col = albedo * RECIPROCAL_PI * irradiance;
  col *= mix(uShadeTintGround * 0.9, vec3(1.0), lit);
  #if DETAIL >= 1
  col = mix(col, cSkyRefl * (0.45 + 0.55 * lit), puddle * 0.34);
  #if DETAIL >= 2
  float gl = smoothstep(0.86, 0.95, texture2D(tNoise, wp * 0.9 + vec2(t * 0.02, -t * 0.013)).b);
  col += sun * RECIPROCAL_PI * gl * puddle * lit * 0.5;
  #endif
  #endif
  #if WATER >= 2
  if (under > 0.001) {
    vec4 sp4 = texture2D(tNoise, wp * 0.094 + 0.63);
    float cluster = smoothstep(0.62, 0.76, nA.b * 0.6 + nB.r * 0.5);
    float spark = smoothstep(0.07, 0.02, sp4.a) * cluster;
    emissive += cStar * spark * (0.55 + 0.45 * sin(t * 1.7 + sp4.g * 40.0 + wp.x)) * 0.9 * under;
  }
  #endif
  col += emissive;
  gl_FragColor = vec4(col, 1.0);
  ${aa}
}
`;

// $F (43672): lane entry points of a base area → ground-axis inlays.
function baseAxes(ctx: qz, base: { area: Vec2[]; core: Vec2; fountain: Vec2 }): Vector2[] {
  const entries: Vec2[] = [];
  for (const lane of Object.values(ctx.map.lanes)) {
    let hit: Vec2 | null = null;
    for (let i = 1; i < lane.length && !hit; i++) {
      const a = lane[i - 1];
      const b = lane[i];
      const len = Math.hypot(b.x - a.x, b.y - a.y);
      let inside = yo(a, base.area);
      for (let s = 0.25; s <= len; s += 0.25) {
        const p = { x: a.x + ((b.x - a.x) * s) / len, y: a.y + ((b.y - a.y) * s) / len };
        const now = yo(p, base.area);
        if (now !== inside) {
          hit = p;
          break;
        }
        inside = now;
      }
    }
    if (hit) entries.push(hit);
  }
  const pts = [...entries, base.fountain];
  const out: Vector2[] = [];
  for (let i = 0; i < 4; i++) {
    const p = pts[i] ?? base.fountain;
    out.push(new Vector2(p.x - base.core.x, p.y - base.core.y).normalize());
  }
  return out;
}

// HF (43656): ground geometry — 4 m grid over the map, 1 m subgrid inside river.
function groundGeometry(ctx: qz): BufferGeometry {
  const bound = ctx.map.bound;
  const cell = 4;
  const lo = -Math.ceil((bound + 1.2) / cell) * cell;
  const hi = -lo;
  const sub = 4;
  const positions: number[] = [];
  const indices: number[] = [];
  const cache = new Map<number, number>();
  const lim = bound + 0.3;
  const key = (x: number, y: number): number => Math.round((x - lo) * 8) * 8192 + Math.round((y - lo) * 8);
  const vert = (x: number, y: number): number => {
    const px = Math.max(-lim, Math.min(lim, x));
    const py = Math.max(-lim, Math.min(lim, y));
    const k = key(px, py);
    let i = cache.get(k);
    if (i === undefined) {
      i = positions.length / 3;
      positions.push(px, ctx.heightAt(px, py), py);
      cache.set(k, i);
    }
    return i;
  };
  const quadAt = (x: number, y: number, s: number): void => {
    const a = vert(x, y);
    const b = vert(x + s, y);
    const c = vert(x + s, y + s);
    const d = vert(x, y + s);
    indices.push(a, d, c, a, c, b);
  };
  for (let x = lo; x < hi; x += cell)
    for (let y = lo; y < hi; y += cell)
      if (!(ctx.riverDist(y + cell / 2, x + cell / 2) < cell * 0.75 + 0.6))
        quadAt(x, y, cell);
      else
        for (let gy = 0; gy < sub; gy++)
          for (let gx = 0; gx < sub; gx++)
            quadAt(x + (gx * cell) / sub, y + (gy * cell) / sub, cell / sub);
  const geo = new BufferGeometry();
  geo.setAttribute("position", new Float32BufferAttribute(positions, 3));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  geo.computeBoundingSphere();
  geo.computeBoundingBox();
  return geo;
}

const W_ = (q: QualitySettings): number => q.waterDetail;

export interface GroundResult {
  mesh: Mesh;
  material: ShaderMaterial;
  grassTexture: unknown;
  setQuality(q: QualitySettings): void;
}

// GF (43745): ground mesh + material.
export function GF(
  ctx: qz,
  splat: SplatPair,
  noise: DataTexture,
  settings: QualitySettings,
  aniso: number,
  prebuilt: GroundTextures | null,
): GroundResult {
  let textures = prebuilt;
  if (!textures) {
    // Synchronous fallback (nw always passes prebuilt; kept for tests).
    const it = groundTextures(aniso);
    for (;;) {
      const r = it.next();
      if (r.done) {
        textures = r.value;
        break;
      }
    }
  }
  const { grass, stone, caust, dirt } = textures;
  const env = Yt.env;
  const map = ctx.map;
  const col = (hex: number, mul = 1): Color => new Color(hex).multiplyScalar(mul);
  const cores = map.bases.map((b) => new Vector2(b.core.x, b.core.y));
  const axes: Vector2[] = [];
  for (const base of map.bases) axes.push(...baseAxes(ctx, base));
  const camps: Vector3[] = [];
  for (let i = 0; i < f3; i++) {
    const camp = map.camps[i];
    camps.push(camp ? new Vector3(camp.pos.x, camp.pos.y, Cx[camp.monsterType]) : new Vector3(9999, 9999, 0));
  }
  const mat = new ShaderMaterial({
    uniforms: Ff({
      tSplatA: { value: splat.a },
      tSplatB: { value: splat.b },
      tNoise: { value: noise },
      tGrass: { value: grass },
      tStone: { value: stone.data },
      tStoneN: { value: stone.normal },
      tDirt: { value: dirt },
      tCaust: { value: caust },
      uTime: fs.uTime,
      uSplatScale: { value: 1 / (mn * 2) },
      uWaterLevel: { value: Fn },
      uFlow: { value: riverFlow(ctx) },
      uLaneGain: { value: 1.04 },
      uLaneHalf: { value: map.laneWidth / 2 },
      cGrass: { value: col(env.grass) },
      cGrassWarm: { value: col(env.grassWarm) },
      cGrassCool: { value: col(env.grassCool) },
      cGrassDark: { value: col(env.grassDark) },
      cLane: { value: col(env.lane) },
      cLaneAlt: { value: col(env.laneAlt) },
      cLaneEarth: { value: col(env.laneDark) },
      cGrout: { value: col(env.laneGrout) },
      cMoss: { value: col(env.moss) },
      cDirt: { value: col(env.dirt) },
      cHumus: { value: col(env.dirtDark) },
      cSand: { value: col(env.sand) },
      cGravel: { value: col(9274994) },
      cScatter: { value: col(env.water).lerp(col(6265512), 0.35) },
      cCaustic: { value: col(env.caustic) },
      cSkyRefl: { value: col(12375794) },
      cStar: { value: col(10481919) },
      cLeaf: { value: [col(13208116), col(9145918), col(10704174)] },
      cPetal: { value: [col(env.petalPink), col(env.petalWhite)] },
      cBaseStone: { value: [col(Yt.blue.plaza), col(Yt.red.plaza)] },
      cBaseTrim: { value: [col(Yt.blue.trim), col(Yt.red.trim)] },
      cBaseGlow: { value: [col(Yt.blue.glow), col(Yt.red.glow)] },
      uBaseCore: { value: cores },
      uBaseAxis: { value: axes },
      uCamps: { value: camps },
    }) as never,
    defines: {
      DETAIL: settings.groundDetail,
      WATER: W_(settings),
    },
    vertexShader: OF,
    fragmentShader: BF,
    lights: true,
    fog: true,
  });
  const mesh = new Mesh(groundGeometry(ctx), mat);
  mesh.name = "ground";
  mesh.receiveShadow = true;
  mesh.castShadow = false;
  mesh.frustumCulled = false;
  return {
    mesh,
    material: mat,
    grassTexture: grass,
    setQuality(q: QualitySettings): void {
      const water = W_(q);
      if (mat.defines.DETAIL !== q.groundDetail || mat.defines.WATER !== water) {
        mat.defines.DETAIL = q.groundDetail;
        mat.defines.WATER = water;
        mat.needsUpdate = true;
      }
    },
  };
}

export { Ht, Pt, yt, nb };
