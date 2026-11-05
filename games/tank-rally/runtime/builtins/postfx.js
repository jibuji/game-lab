// builtin/postfx — the colour grade a "look" script installs on the scene.
//
// grade(scene, opts) is idempotent: calling it again with new numbers retunes the uniforms already
// there rather than stacking anything. The renderer picks the chain up from the scene it is given
// (see Renderer.render), so a look script never has to know about the render loop.
//
// The chain is the WebGPU build's PostProcessing: one pass() node renders the scene into a HalfFloat
// target, and the node graph below reproduces the grade shader the classic post chain ran, op for op.

import * as THREE from "three";
import {
  pass, uniform, uv, vec2, vec3, vec4, float, mix, clamp, smoothstep, fract, sin, dot, distance, time,
} from "three/tsl";

// The grade itself, as a node graph over the scene pass's colour. Every knob is 0..1 unless stated;
// 0 means "leave it alone" (1 for exposure/contrast/saturation). Perceptual-ish luminance first —
// green-weighted, so a blue sky reads brighter than it looks numerically — then the same order the
// GLSL ran: temperature, lift, contrast, saturation, vignette, grain.
const lum = (c) => dot(c, vec3(0.2126, 0.7152, 0.0722));

function gradeNode(sceneColor, u) {
  const coord = uv();
  let c = sceneColor.rgb.mul(u.exposure);

  // Temperature: push warm (+, amber/red up, blue down) or cool (-), keeping the mid grey fixed.
  const r = c.r.mul(u.temperature.mul(0.10).add(1.0));
  const b = c.b.mul(u.temperature.mul(0.10).oneMinus());
  c = vec3(r, c.g, b);

  // Lift: raise the shadows toward a washed-out, after-the-storm floor instead of crushing to black.
  c = c.mul(u.lift.oneMinus()).add(vec3(lum(c).add(0.12)).mul(u.lift));

  // Contrast about mid grey, then saturation about luminance.
  c = c.sub(0.5).mul(u.contrast).add(0.5);
  c = mix(vec3(lum(c)), c, u.saturation);

  // Vignette: a soft darkening at the corners, never a hard ring.
  const d = distance(coord, vec2(0.5, 0.5));
  c = c.mul(u.vignette.mul(smoothstep(0.35, 0.85, d)).oneMinus());

  // Grain: cheap hash noise, scaled by darkness so highlights stay clean. The classic shader took a
  // `time` uniform nothing ever advanced; the TSL time node is that term alive. With grain at its
  // default 0 the whole term is zero, exactly as before.
  const n = fract(sin(dot(coord.mul(vec2(1.0, 1.3)).add(time), vec2(12.9898, 78.233))).mul(43758.5453));
  c = c.add(n.sub(0.5).mul(u.grain).mul(0.12).mul(smoothstep(0.2, 0.9, lum(c)).oneMinus()));

  return vec4(clamp(c, 0.0, 1.0), float(1));
}

// scene -> { post, u }. A WeakMap so nothing is retained after the scene goes away.
const installed = new WeakMap();

// The scene carries the engine's Renderer; the chain needs the underlying three.js renderer.
// Accept either, so this module does not care which object was published. The WebGPURenderer has
// getPixelRatio like the classic renderer did, so the same probe still tells them from a plain object.
function glOf(scene) {
  const host = scene?.userData?.renderer;
  if (!host) return null;
  if (typeof host.getPixelRatio === "function") return host;          // already a three.js renderer
  if (typeof host.renderer?.getPixelRatio === "function") return host.renderer; // the engine's Renderer
  return null;
}

// grade(scene, opts, camera) — idempotent: calling it again with new numbers retunes the uniforms
// already there rather than stacking anything. The camera is required: the pass node renders the
// scene with it, and one built without a camera throws inside the first draw. The renderer picks the
// chain up from the scene it is given (see Renderer.render), so a look script never has to know about
// the loop.
export function grade(scene, opts = {}, camera = null) {
  if (!scene) return null;
  const cam = camera ?? glOf(scene)?.camera ?? null;
  if (!cam) {
    console.warn("[postfx] no camera given; the grade was skipped.");
    return null;
  }
  let rig = installed.get(scene);
  if (!rig) {
    const renderer = glOf(scene);
    if (!renderer) {
      console.warn("[postfx] no three.js renderer on this scene; the grade was skipped.");
      return null;
    }
    const scenePass = pass(scene, cam);
    const u = {
      exposure: uniform(1), contrast: uniform(1), saturation: uniform(1), temperature: uniform(0),
      lift: uniform(0), vignette: uniform(0), grain: uniform(0),
    };
    const post = new THREE.PostProcessing(renderer, gradeNode(scenePass.getTextureNode("output"), u));
    // The old composer chain never tone-mapped or sRGB-encoded the graded buffer: three.js applies
    // neither when a scene renders into a target, and the grade shader wrote straight to the canvas.
    // outputColorTransform=false keeps that picture identical; the renderer's own tone mapping
    // settings only reach a frame when no look is installed at all.
    post.outputColorTransform = false;
    rig = { post, u };
    installed.set(scene, rig);
  }
  for (const k of ["exposure", "contrast", "saturation", "temperature", "lift", "vignette", "grain"]) {
    if (typeof opts[k] === "number") rig.u[k].value = opts[k];
  }
  // No resize call: the pass node re-reads the renderer's size and pixel ratio every frame.
  return rig.post;
}

// The chain already installed on this scene, or null.
export function composerOf(scene) { return installed.get(scene)?.post ?? null; }

export default { grade, composerOf };
