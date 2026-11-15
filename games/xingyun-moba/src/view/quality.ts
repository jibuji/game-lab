// Quality presets xb (28534), GPU probe wI (28612), auto-detect MI (28625),
// HDR capability check _I (28530). Verbatim values.
import type { WebGLRenderer } from "three";

export interface QualitySettings {
  name: "low" | "medium" | "high";
  dprCap: number;
  shadows: boolean;
  shadowMapSize: number;
  post: boolean;
  msaa: number;
  bloom: number;
  bloomLevels: number;
  grade: boolean;
  pointLights: number;
  foliage: number;
  groundDetail: number;
  motes: number;
  shadowType: "pcfsoft" | "pcf";
  shadowRadius: number;
  haze: number;
  bloomThreshold: number;
  atmos: number;
  waterDetail: number;
  unitPatterns: boolean;
  props: number;
  sceneryRank: number;
  shadowRank: number;
}

export const xb: Record<"low" | "medium" | "high", QualitySettings> = {
  low: {
    name: "low",
    dprCap: 1,
    shadows: false,
    shadowMapSize: 0,
    post: false,
    msaa: 0,
    bloom: 0,
    bloomLevels: 0,
    grade: false,
    pointLights: 0,
    foliage: 0.5,
    groundDetail: 0,
    motes: 0.4,
    shadowType: "pcfsoft",
    shadowRadius: 1,
    haze: 0,
    bloomThreshold: 1.35,
    atmos: 0,
    waterDetail: 0,
    unitPatterns: false,
    props: 0.5,
    sceneryRank: 1,
    shadowRank: 0,
  },
  medium: {
    name: "medium",
    dprCap: 1.5,
    shadows: true,
    shadowMapSize: 1024,
    post: true,
    msaa: 2,
    bloom: 0.4,
    bloomLevels: 4,
    grade: true,
    pointLights: 2,
    foliage: 0.75,
    groundDetail: 1,
    motes: 0.7,
    shadowType: "pcfsoft",
    shadowRadius: 1,
    haze: 0.05,
    bloomThreshold: 1.35,
    atmos: 1,
    waterDetail: 1,
    unitPatterns: true,
    props: 0.75,
    sceneryRank: 2,
    shadowRank: 0,
  },
  high: {
    name: "high",
    dprCap: 2,
    shadows: true,
    shadowMapSize: 2048,
    post: true,
    msaa: 4,
    bloom: 0.55,
    bloomLevels: 5,
    grade: true,
    pointLights: 4,
    foliage: 1,
    groundDetail: 2,
    motes: 1,
    shadowType: "pcf",
    shadowRadius: 2,
    haze: 0.06,
    bloomThreshold: 1.35,
    atmos: 2,
    waterDetail: 2,
    unitPatterns: true,
    props: 1,
    sceneryRank: 3,
    shadowRank: 3,
  },
};

export type QualityName = keyof typeof xb;

export function wI(): string | null {
  try {
    const canvas = document.createElement("canvas");
    const gl = canvas.getContext("webgl2") ?? canvas.getContext("webgl");
    if (!gl) return null;
    const dbg = gl.getExtension("WEBGL_debug_renderer_info");
    const s = String(
      dbg ? gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER),
    ).toLowerCase();
    (gl.getExtension("WEBGL_lose_context") as WEBGL_lose_context | null)?.loseContext();
    return s;
  } catch {
    return null;
  }
}

export function MI(): QualityName {
  if (typeof navigator === "undefined" || typeof document === "undefined") return "medium";
  const gpu = wI();
  if (gpu === null || /swiftshader|llvmpipe|software|basic render/.test(gpu)) return "low";
  const ua = navigator.userAgent;
  const coarse = typeof matchMedia === "function" && matchMedia("(pointer: coarse)").matches;
  const mobile =
    /Android|iPhone|iPad|iPod|Mobile|HarmonyOS/i.test(ua) ||
    (coarse && Math.min(screen.width, screen.height) < 900);
  const memory = (navigator as { deviceMemory?: number }).deviceMemory ?? 8;
  const cores = navigator.hardwareConcurrency ?? 8;
  if (mobile) {
    const weak = /adreno \(tm\) [3-5]\d\d|mali-4|mali-t|powervr/.test(gpu);
    return memory <= 3 || cores <= 4 || weak ? "low" : "medium";
  }
  const intelNonArc = /intel/.test(gpu) && !/arc/.test(gpu);
  return memory <= 2 || cores <= 2 || intelNonArc ? "medium" : "high";
}

// HDR check: post/bloom/grade need float render targets.
export function _I(renderer: WebGLRenderer): boolean {
  return (
    renderer.capabilities.isWebGL2 !== false &&
    (renderer.extensions.has("EXT_color_buffer_float") ||
      renderer.extensions.has("EXT_color_buffer_half_float"))
  );
}
