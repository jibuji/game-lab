// builtin/postfx — the colour grade a "look" script installs on the scene.
//
// grade(scene, opts) is idempotent: calling it again with new numbers retunes the pass already there
// rather than stacking passes. The renderer picks the composer up from the scene it is given
// (see Renderer.render), so a look script never has to know about the render loop.

import * as THREE from "three";
import { EffectComposer } from "three/examples/jsm/postprocessing/EffectComposer.js";
import { RenderPass } from "three/examples/jsm/postprocessing/RenderPass.js";
import { ShaderPass } from "three/examples/jsm/postprocessing/ShaderPass.js";

// The grade itself. Every knob is 0..1 unless stated; 0 means "leave it alone".
const GradeShader = {
  uniforms: {
    tDiffuse: { value: null },
    exposure: { value: 1 },
    contrast: { value: 1 },
    saturation: { value: 1 },
    temperature: { value: 0 },
    lift: { value: 0 },
    vignette: { value: 0 },
    grain: { value: 0 },
    time: { value: 0 },
  },
  vertexShader: /* glsl */ `
    varying vec2 vUv;
    void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }
  `,
  fragmentShader: /* glsl */ `
    uniform sampler2D tDiffuse;
    uniform float exposure, contrast, saturation, temperature, lift, vignette, grain, time;
    varying vec2 vUv;

    // Perceptual-ish luminance: green-weighted, so a blue sky reads brighter than it looks numerically.
    float lum(vec3 c) { return dot(c, vec3(0.2126, 0.7152, 0.0722)); }

    void main() {
      vec3 c = texture2D(tDiffuse, vUv).rgb * exposure;

      // Temperature: push warm (+, amber/red up, blue down) or cool (-), keeping the mid grey fixed.
      c.r *= 1.0 + temperature * 0.10;
      c.b *= 1.0 - temperature * 0.10;

      // Lift: raise the shadows toward a washed-out, after-the-storm floor instead of crushing to black.
      c = c * (1.0 - lift) + lift * vec3(lum(c) + 0.12);

      // Contrast about mid grey, then saturation about luminance.
      c = (c - 0.5) * contrast + 0.5;
      c = mix(vec3(lum(c)), c, saturation);

      // Vignette: a soft darkening at the corners, never a hard ring.
      float d = distance(vUv, vec2(0.5)) ;
      c *= 1.0 - vignette * smoothstep(0.35, 0.85, d);

      // Grain: cheap hash noise, scaled by darkness so highlights stay clean.
      if (grain > 0.0) {
        float n = fract(sin(dot(vUv * vec2(1.0, 1.3) + time, vec2(12.9898, 78.233))) * 43758.5453);
        c += (n - 0.5) * grain * 0.12 * (1.0 - smoothstep(0.2, 0.9, lum(c)));
      }

      gl_FragColor = vec4(clamp(c, 0.0, 1.0), 1.0);
    }
  `,
};

// scene -> { composer, pass }. A WeakMap so nothing is retained after the scene goes away.
const installed = new WeakMap();

// The scene carries the engine's Renderer; the composer needs the underlying three.js renderer.
// Accept either, so this module does not care which object was published.
function glOf(scene) {
  const host = scene?.userData?.renderer;
  if (!host) return null;
  if (typeof host.getPixelRatio === "function") return host;          // already a WebGLRenderer
  if (typeof host.renderer?.getPixelRatio === "function") return host.renderer; // the engine's Renderer
  return null;
}

// grade(scene, opts, camera) — idempotent: calling it again with new numbers retunes the pass already
// there rather than stacking passes. The camera is required: a WebGLRenderer has no camera of its own,
// and a RenderPass built without one throws inside the first draw. The renderer picks the composer up
// from the scene it is given (see Renderer.render), so a look script never has to know about the loop.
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
    const composer = new EffectComposer(renderer);
    composer.addPass(new RenderPass(scene, cam));
    const pass = new ShaderPass(GradeShader);
    composer.addPass(pass);
    rig = { composer, pass };
    installed.set(scene, rig);
  }
  const u = rig.pass.uniforms;
  for (const k of ["exposure", "contrast", "saturation", "temperature", "lift", "vignette", "grain"]) {
    if (typeof opts[k] === "number") u[k].value = opts[k];
  }
  rig.composer.setSize(rendererWidth(scene), rendererHeight(scene));
  return rig.composer;
}

// The composer already installed on this scene, or null.
export function composerOf(scene) { return installed.get(scene)?.composer ?? null; }

function rendererWidth(scene) { return glOf(scene)?.domElement?.clientWidth ?? 1280; }
function rendererHeight(scene) { return glOf(scene)?.domElement?.clientHeight ?? 720; }

export default { grade, composerOf };