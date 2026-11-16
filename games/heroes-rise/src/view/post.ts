// Post pipeline (original bI 28484 with composer dI 28097, renderPass hI
// 28167, bloom xI 28242, final grade vI 28397). Ported on npm three;
// Pass/FullScreenQuad are local copies of three's example helpers.
import {
  Clock,
  Color,
  DataTexture,
  Float32BufferAttribute,
  HalfFloatType,
  LinearFilter,
  Mesh,
  BufferGeometry,
  NoBlending,
  OrthographicCamera,
  RawShaderMaterial,
  ShaderMaterial,
  UniformsUtils,
  Vector2,
  WebGLRenderTarget,
} from "three";
import type { Camera, Material, Scene, WebGLRenderer } from "three";
import { k0 } from "./palette";
import type { QualitySettings } from "./quality";

export interface GradeParams {
  exposure: number;
  bloomStrength: number;
  saturation: number;
  vibrance: number;
  contrast: number;
  pivot: number;
  vignette: number;
  shadowTint: Color;
  highlightTint: Color;
  haze: number;
  hazeColor: Color;
  desaturate: number;
  dim: number;
}

class Pass {
  isPass = true as const;
  enabled = true;
  needsSwap = true;
  clear = false;
  renderToScreen = false;
  setSize(_w: number, _h: number): void {}
  render(
    _renderer: WebGLRenderer,
    _writeBuffer: WebGLRenderTarget,
    _readBuffer: WebGLRenderTarget,
    _delta?: number,
    _maskActive?: boolean,
  ): void {
    console.error("Pass: .render() must be implemented in derived pass.");
  }
  dispose(): void {}
}

const ortho = new OrthographicCamera(-1, 1, 1, -1, 0, 1);

let triGeometry: BufferGeometry | null = null;
function screenTriGeometry(): BufferGeometry {
  if (!triGeometry) {
    triGeometry = new BufferGeometry();
    triGeometry.setAttribute("position", new Float32BufferAttribute([-1, 3, 0, -1, -1, 0, 3, -1, 0], 3));
    triGeometry.setAttribute("uv", new Float32BufferAttribute([0, 2, 0, 0, 2, 0], 2));
  }
  return triGeometry;
}

class FullScreenQuad {
  private mesh: Mesh;
  private mat: Material;
  constructor(material: Material) {
    this.mat = material;
    this.mesh = new Mesh(screenTriGeometry(), material);
    this.mesh.frustumCulled = false;
  }

  render(renderer: WebGLRenderer): void {
    renderer.render(this.mesh, ortho);
  }
  get material(): Material {
    return this.mat;
  }
  set material(m: Material) {
    (this.mesh as unknown as { material: Material }).material = m;
  }
  dispose(): void {
    // geometry is shared across quads; only drop the mesh reference
    this.mesh.removeFromParent();
  }
}

interface CopyShaderLike {
  name: string;
  uniforms: Record<string, { value: unknown }>;
  vertexShader: string;
  fragmentShader: string;
}

const aI: CopyShaderLike = {
  name: "CopyShader",
  uniforms: { tDiffuse: { value: null }, opacity: { value: 1 } },
  vertexShader: `varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4( position, 1.0 ); }`,
  fragmentShader: `uniform float opacity; uniform sampler2D tDiffuse; varying vec2 vUv;
void main() { vec4 texel = texture2D( tDiffuse, vUv ); gl_FragColor = opacity * texel; }`,
};

class ShaderPassCopy extends Pass {
  textureID: string;
  uniforms: Record<string, { value: unknown }>;
  material: ShaderMaterial;
  private fsQuad: FullScreenQuad;
  constructor(shader: CopyShaderLike, textureID = "tDiffuse") {
    super();
    this.textureID = textureID;
    this.uniforms = UniformsUtils.clone(shader.uniforms as never) as Record<
      string,
      { value: unknown }
    >;
    this.material = new ShaderMaterial({
      name: shader.name,
      uniforms: this.uniforms as never,
      vertexShader: shader.vertexShader,
      fragmentShader: shader.fragmentShader,
    });
    this.fsQuad = new FullScreenQuad(this.material);
  }
  render(
    renderer: WebGLRenderer,
    writeBuffer: WebGLRenderTarget,
    readBuffer: WebGLRenderTarget,
  ): void {
    if (this.uniforms[this.textureID]) {
      this.uniforms[this.textureID].value = readBuffer.texture;
    }
    this.fsQuad.material = this.material;
    if (this.renderToScreen) {
      renderer.setRenderTarget(null);
      this.fsQuad.render(renderer);
    } else {
      renderer.setRenderTarget(writeBuffer);
      if (this.clear)
        renderer.clear(renderer.autoClearColor, renderer.autoClearDepth, renderer.autoClearStencil);
      this.fsQuad.render(renderer);
    }
  }
  dispose(): void {
    this.material.dispose();
    this.fsQuad.dispose();
  }
}

// Composer dI (28097) — two-buffer pass chain.
class Composer {
  renderer: WebGLRenderer;
  private pixelRatio: number;
  private width: number;
  private height: number;
  renderTarget1: WebGLRenderTarget;
  renderTarget2: WebGLRenderTarget;
  private writeBuffer: WebGLRenderTarget;
  private readBuffer: WebGLRenderTarget;
  renderToScreen = true;
  passes: Pass[] = [];
  private copyPass: ShaderPassCopy;
  private clock = new Clock();

  constructor(renderer: WebGLRenderer, target: WebGLRenderTarget) {
    this.renderer = renderer;
    this.pixelRatio = renderer.getPixelRatio();
    this.width = target.width;
    this.height = target.height;
    this.renderTarget1 = target;
    this.renderTarget2 = target.clone();
    this.renderTarget2.texture.name = "EffectComposer.rt2";
    this.writeBuffer = this.renderTarget1;
    this.readBuffer = this.renderTarget2;
    this.copyPass = new ShaderPassCopy(aI);
    this.copyPass.material.blending = NoBlending;
  }
  swapBuffers(): void {
    const t = this.readBuffer;
    this.readBuffer = this.writeBuffer;
    this.writeBuffer = t;
  }
  addPass(pass: Pass): void {
    this.passes.push(pass);
    pass.setSize(this.width * this.pixelRatio, this.height * this.pixelRatio);
  }
  private isLastEnabledPass(index: number): boolean {
    for (let i = index + 1; i < this.passes.length; i++)
      if (this.passes[i].enabled) return false;
    return true;
  }
  render(dt?: number): void {
    const delta = dt ?? this.clock.getDelta();
    const prevTarget = this.renderer.getRenderTarget();
    for (let i = 0; i < this.passes.length; i++) {
      const pass = this.passes[i];
      if (!pass.enabled) continue;
      pass.renderToScreen = this.renderToScreen && this.isLastEnabledPass(i);
      pass.render(this.renderer, this.writeBuffer, this.readBuffer, delta, false);
      if (pass.needsSwap) this.swapBuffers();
    }
    this.renderer.setRenderTarget(prevTarget);
  }
  setSize(w: number, h: number): void {
    this.width = w;
    this.height = h;
    const pw = this.width * this.pixelRatio;
    const ph = this.height * this.pixelRatio;
    this.renderTarget1.setSize(pw, ph);
    this.renderTarget2.setSize(pw, ph);
    for (const p of this.passes) p.setSize(pw, ph);
  }
  setPixelRatio(r: number): void {
    this.pixelRatio = r;
    this.setSize(this.width, this.height);
  }
  dispose(): void {
    this.renderTarget1.dispose();
    this.renderTarget2.dispose();
    this.copyPass.dispose();
  }
}

// RenderPass hI (28167).
class RenderPass extends Pass {
  scene: Scene;
  camera: Camera;
  needsSwap = false;
  private oldClearColor = new Color();
  constructor(scene: Scene, camera: Camera) {
    super();
    this.scene = scene;
    this.camera = camera;
  }
  render(renderer: WebGLRenderer, _write: WebGLRenderTarget, read: WebGLRenderTarget): void {
    const prevAutoClear = renderer.autoClear;
    renderer.autoClear = false;
    renderer.setRenderTarget(this.renderToScreen ? null : read);
    renderer.clear(renderer.autoClearColor, renderer.autoClearDepth, renderer.autoClearStencil);
    renderer.render(this.scene, this.camera);
    void this.oldClearColor;
    renderer.autoClear = prevAutoClear;
  }
}

const uI = `
varying vec2 vUv;
void main() {
  vUv = uv;
  gl_Position = vec4(position.xy, 0.0, 1.0);
}
`;
const pI = `
uniform sampler2D tDiffuse;
uniform vec2 uTexel;
uniform vec2 uThreshold;
varying vec2 vUv;
void main() {
  vec3 c = texture2D(tDiffuse, vUv + uTexel * vec2(-1.0, -1.0)).rgb
         + texture2D(tDiffuse, vUv + uTexel * vec2(1.0, -1.0)).rgb
         + texture2D(tDiffuse, vUv + uTexel * vec2(-1.0, 1.0)).rgb
         + texture2D(tDiffuse, vUv + uTexel * vec2(1.0, 1.0)).rgb;
  c *= 0.25;
  c = min(c, vec3(12.0));
  float br = max(c.r, max(c.g, c.b));
  float knee = uThreshold.y;
  float soft = clamp(br - uThreshold.x + knee, 0.0, 2.0 * knee);
  soft = soft * soft / (4.0 * knee + 1e-4);
  float w = max(soft, br - uThreshold.x) / max(br, 1e-4);
  gl_FragColor = vec4(c * w, 1.0);
}
`;
const mI = `
uniform sampler2D tDiffuse;
uniform vec2 uTexel;
varying vec2 vUv;
void main() {
  vec3 c = texture2D(tDiffuse, vUv).rgb * 4.0;
  c += texture2D(tDiffuse, vUv + uTexel * vec2(-1.0, -1.0)).rgb;
  c += texture2D(tDiffuse, vUv + uTexel * vec2(1.0, -1.0)).rgb;
  c += texture2D(tDiffuse, vUv + uTexel * vec2(-1.0, 1.0)).rgb;
  c += texture2D(tDiffuse, vUv + uTexel * vec2(1.0, 1.0)).rgb;
  gl_FragColor = vec4(c * 0.125, 1.0);
}
`;
const gI = `
uniform sampler2D tDiffuse;
uniform sampler2D tBase;
uniform vec2 uTexel;
uniform float uSpread;
uniform vec2 uWeight;
varying vec2 vUv;
void main() {
  vec2 d = uTexel * uSpread;
  vec3 c = texture2D(tDiffuse, vUv + vec2(-d.x * 2.0, 0.0)).rgb;
  c += texture2D(tDiffuse, vUv + vec2(d.x * 2.0, 0.0)).rgb;
  c += texture2D(tDiffuse, vUv + vec2(0.0, -d.y * 2.0)).rgb;
  c += texture2D(tDiffuse, vUv + vec2(0.0, d.y * 2.0)).rgb;
  c += texture2D(tDiffuse, vUv + vec2(-d.x, d.y)).rgb * 2.0;
  c += texture2D(tDiffuse, vUv + vec2(d.x, d.y)).rgb * 2.0;
  c += texture2D(tDiffuse, vUv + vec2(-d.x, -d.y)).rgb * 2.0;
  c += texture2D(tDiffuse, vUv + vec2(d.x, -d.y)).rgb * 2.0;
  gl_FragColor = vec4(c * (uWeight.x / 12.0) + texture2D(tBase, vUv).rgb * uWeight.y, 1.0);
}
`;

const Hg = 6;
const gb = [1, 0.85, 0.6, 0.4, 0.25, 0.15];

// Multi-level bloom (xI 28242).
class BloomPass extends Pass {
  threshold = new Vector2(1.35, 0.25);
  levels = 5;
  onBegin: (() => void) | null = null;
  private down: WebGLRenderTarget[] = [];
  private up: WebGLRenderTarget[] = [];
  private quad: FullScreenQuad;
  private prefilter: ShaderMaterial;
  private downMat: ShaderMaterial;
  private upMat: ShaderMaterial;
  private black: DataTexture;
  precompileSet: { materials: ShaderMaterial[]; target: WebGLRenderTarget };

  constructor() {
    super();
    this.needsSwap = false;
    const make = (frag: string, uniforms: Record<string, { value: unknown }>) =>
      new ShaderMaterial({
        vertexShader: uI,
        fragmentShader: frag,
        uniforms: uniforms as never,
        depthTest: false,
        depthWrite: false,
        toneMapped: false,
      });
    this.prefilter = make(pI, {
      tDiffuse: { value: null },
      uTexel: { value: new Vector2() },
      uThreshold: { value: this.threshold },
    });
    this.downMat = make(mI, { tDiffuse: { value: null }, uTexel: { value: new Vector2() } });
    this.upMat = make(gI, {
      tDiffuse: { value: null },
      tBase: { value: null },
      uTexel: { value: new Vector2() },
      uSpread: { value: 1 },
      uWeight: { value: new Vector2(1, 1) },
    });
    this.black = new DataTexture(new Uint8Array([0, 0, 0, 255]), 1, 1);
    this.black.needsUpdate = true;
    for (let i = 0; i < Hg; i++) {
      this.down.push(this.makeTarget());
      this.up.push(this.makeTarget());
    }
    this.quad = new FullScreenQuad(this.prefilter);
    this.precompileSet = {
      materials: [this.prefilter, this.downMat, this.upMat],
      target: this.down[0],
    };
  }

  private makeTarget(): WebGLRenderTarget {
    const t = new WebGLRenderTarget(4, 4, {
      type: HalfFloatType,
      depthBuffer: false,
      magFilter: LinearFilter,
      minFilter: LinearFilter,
    });
    t.texture.generateMipmaps = false;
    return t;
  }

  get texture(): unknown {
    return this.enabled ? this.up[0].texture : this.black;
  }

  setSize(w: number, h: number): void {
    let sw = Math.max(2, Math.round(w / 2));
    let sh = Math.max(2, Math.round(h / 2));
    for (let i = 0; i < Hg; i++) {
      this.down[i].setSize(sw, sh);
      this.up[i].setSize(sw, sh);
      sw = Math.max(2, Math.round(sw / 2));
      sh = Math.max(2, Math.round(sh / 2));
    }
  }

  render(renderer: WebGLRenderer, _w: WebGLRenderTarget, sceneTarget: WebGLRenderTarget): void {
    this.onBegin?.();
    const levels = Math.min(Hg, Math.max(2, this.levels));
    const quad = this.quad;
    quad.material = this.prefilter;
    this.prefilter.uniforms.tDiffuse.value = sceneTarget.texture;
    (this.prefilter.uniforms.uTexel.value as Vector2).set(
      0.5 / sceneTarget.width,
      0.5 / sceneTarget.height,
    );
    renderer.setRenderTarget(this.down[0]);
    quad.render(renderer);
    quad.material = this.downMat;
    for (let i = 1; i < levels; i++) {
      const prev = this.down[i - 1];
      this.downMat.uniforms.tDiffuse.value = prev.texture;
      (this.downMat.uniforms.uTexel.value as Vector2).set(1 / prev.width, 1 / prev.height);
      renderer.setRenderTarget(this.down[i]);
      quad.render(renderer);
    }
    quad.material = this.upMat;
    let src = this.down[levels - 1];
    for (let i = levels - 2; i >= 0; i--) {
      this.upMat.uniforms.tDiffuse.value = src.texture;
      this.upMat.uniforms.tBase.value = this.down[i].texture;
      (this.upMat.uniforms.uTexel.value as Vector2).set(0.5 / src.width, 0.5 / src.height);
      (this.upMat.uniforms.uWeight.value as Vector2).set(i === levels - 2 ? gb[levels - 1] : 1, gb[i]);
      renderer.setRenderTarget(this.up[i]);
      quad.render(renderer);
      src = this.up[i];
    }
    renderer.setRenderTarget(null);
  }

  dispose(): void {
    for (const t of this.down) t.dispose();
    for (const t of this.up) t.dispose();
    this.prefilter.dispose();
    this.downMat.dispose();
    this.upMat.dispose();
    this.black.dispose();
    this.quad.dispose();
  }
}

const yI = `
precision highp float;
uniform sampler2D tDiffuse;
uniform sampler2D tBloom;
uniform float uBloom;
uniform float uSaturation;
uniform float uVibrance;
uniform vec2 uContrast;
uniform float uVignette;
uniform float uAspect;
uniform vec3 uShadowTint;
uniform vec3 uHighlightTint;
uniform float uHaze;
uniform vec3 uHazeColor;
uniform float uDesaturate;
uniform float uDim;
#include <tonemapping_pars_fragment>
#include <colorspace_pars_fragment>
varying vec2 vUv;
float hash(vec2 p) {
  vec3 p3 = fract(vec3(p.xyx) * 0.1031);
  p3 += dot(p3, p3.yzx + 33.33);
  return fract((p3.x + p3.y) * p3.z);
}
void main() {
  vec3 c = texture2D(tDiffuse, vUv).rgb;
  c += texture2D(tBloom, vUv).rgb * uBloom;
  c = CustomToneMapping(c);
  #ifdef GRADE
  c = uContrast.y * pow(max(c, 0.0) / uContrast.y, vec3(uContrast.x));
  float l = dot(c, vec3(0.2126, 0.7152, 0.0722));
  float mx = max(c.r, max(c.g, c.b));
  float mn = min(c.r, min(c.g, c.b));
  float sat = (mx - mn) / max(mx, 1e-4);
  c = max(mix(vec3(l), c, uSaturation + uVibrance * (1.0 - sat)), 0.0);
  float lc = clamp(l, 0.0, 1.0);
  c += uShadowTint * (1.0 - lc) * (1.0 - lc) + uHighlightTint * lc * lc;
  float hz = smoothstep(0.55, 1.0, vUv.y);
  c = mix(c, uHazeColor, uHaze * hz * sqrt(hz));
  vec2 q = (vUv - 0.5) * vec2(min(uAspect, 1.8) / 1.8, 1.0);
  float v = smoothstep(0.38, 0.95, length(q));
  c *= 1.0 - uVignette * v * v;
  #endif
  float g = dot(max(c, 0.0), vec3(0.2126, 0.7152, 0.0722));
  c = mix(c, vec3(g) * vec3(0.92, 0.97, 1.08), uDesaturate);
  c *= 1.0 - uDim;
  gl_FragColor = sRGBTransferOETF(vec4(clamp(c, 0.0, 1.0), 1.0));
  gl_FragColor.rgb += (hash(gl_FragCoord.xy) - 0.5) / 255.0;
}
`;

// Final grade pass (vI 28397).
class GradePass extends Pass {
  material: ShaderMaterial;
  private quad: FullScreenQuad;
  private bloom: BloomPass;
  private grade: GradeParams;
  gradeOn = true;
  onBegin: (() => void) | null = null;

  constructor(bloom: BloomPass, grade: GradeParams) {
    super();
    this.bloom = bloom;
    this.grade = grade;
    // RawShaderMaterial (original gE): no prefix injection, so the shader's own
    // tonemapping/colorspace includes are the only copies.
    this.material = new RawShaderMaterial({
      vertexShader: `
        precision highp float;
        attribute vec3 position;
        attribute vec2 uv;
        varying vec2 vUv;
        void main() {
          vUv = uv;
          gl_Position = vec4(position.xy, 0.0, 1.0);
        }
      `,
      fragmentShader: yI,
      uniforms: {
        tDiffuse: { value: null },
        tBloom: { value: null },
        toneMappingExposure: { value: 1 },
        uBloom: { value: 0 },
        uSaturation: { value: 1 },
        uVibrance: { value: 0 },
        uContrast: { value: new Vector2(1, 0.148) },
        uVignette: { value: 0 },
        uAspect: { value: 1 },
        uShadowTint: { value: grade.shadowTint },
        uHighlightTint: { value: grade.highlightTint },
        uHaze: { value: 0 },
        uHazeColor: { value: grade.hazeColor },
        uDesaturate: { value: 0 },
        uDim: { value: 0 },
      },
      defines: { GRADE: "" },
      depthTest: false,
      depthWrite: false,
    });
    this.quad = new FullScreenQuad(this.material);
  }

  setGradeEnabled(on: boolean): void {
    if (on === this.gradeOn) return;
    this.gradeOn = on;
    const defines = this.material.defines as Record<string, string>;
    if (on) defines.GRADE = "";
    else delete defines.GRADE;
    this.material.needsUpdate = true;
  }

  render(renderer: WebGLRenderer, write: WebGLRenderTarget, read: WebGLRenderTarget): void {
    this.onBegin?.();
    const u = this.material.uniforms;
    const g = this.grade;
    u.tDiffuse.value = read.texture;
    u.tBloom.value = this.bloom.texture;
    u.toneMappingExposure.value = g.exposure;
    u.uBloom.value = this.bloom.enabled ? g.bloomStrength : 0;
    u.uSaturation.value = g.saturation;
    u.uVibrance.value = g.vibrance;
    (u.uContrast.value as Vector2).set(g.contrast, Math.pow(Math.max(0.02, g.pivot), 2.2));
    u.uVignette.value = g.vignette;
    u.uAspect.value = read.width / Math.max(1, read.height);
    u.uHaze.value = g.haze;
    u.uDesaturate.value = g.desaturate;
    u.uDim.value = g.dim;
    renderer.setRenderTarget(this.renderToScreen ? null : write);
    this.quad.render(renderer);
  }

  dispose(): void {
    this.material.dispose();
    this.quad.dispose();
  }
}

// Post pipeline wrapper bI (28484).
export class bI {
  composer: Composer;
  renderPass: RenderPass;
  bloomPass: BloomPass;
  finalPass: GradePass;
  grade: GradeParams;
  target: WebGLRenderTarget;

  set onPostBegin(fn: () => void) {
    this.bloomPass.onBegin = fn;
    this.finalPass.onBegin = fn;
  }

  constructor(
    renderer: WebGLRenderer,
    scene: Scene,
    camera: Camera,
    grade: GradeParams,
    settings: QualitySettings,
  ) {
    this.grade = grade;
    this.target = new WebGLRenderTarget(4, 4, {
      type: HalfFloatType,
      samples: settings.msaa,
      depthBuffer: true,
      stencilBuffer: false,
    });
    this.target.texture.name = "moba.scene";
    this.composer = new Composer(renderer, this.target);
    this.renderPass = new RenderPass(scene, camera);
    this.bloomPass = new BloomPass();
    this.finalPass = new GradePass(this.bloomPass, grade);
    this.composer.addPass(this.renderPass);
    this.composer.addPass(this.bloomPass);
    this.composer.addPass(this.finalPass);
    this.applyQuality(settings);
  }

  applyQuality(q: QualitySettings): void {
    this.bloomPass.enabled = q.bloom > 0;
    this.bloomPass.levels = q.bloomLevels;
    this.bloomPass.threshold.x = q.bloomThreshold;
    this.finalPass.setGradeEnabled(q.grade);
    for (const target of [this.composer.renderTarget1, this.composer.renderTarget2])
      if (target.samples !== q.msaa) {
        (target as unknown as { samples: number }).samples = q.msaa;
        target.dispose();
      }
  }

  setSize(w: number, h: number, dpr: number): void {
    this.composer.setPixelRatio(dpr);
    this.composer.setSize(w, h);
  }

  render(dt: number): void {
    this.composer.render(dt);
  }

  get sceneTarget(): WebGLRenderTarget {
    return this.composer.renderTarget1;
  }

  precompile(renderer: WebGLRenderer, camera: Camera, scene: Scene): void {
    const prev = renderer.getRenderTarget();
    const geo = new BufferGeometry();
    geo.setAttribute("position", new Float32BufferAttribute([-1, 3, 0, -1, -1, 0, 3, -1, 0], 3));
    geo.setAttribute("uv", new Float32BufferAttribute([0, 2, 0, 0, 2, 0], 2));
    const mesh = new Mesh(geo, this.finalPass.material);
    mesh.frustumCulled = false;
    const set = this.bloomPass.precompileSet;
    renderer.setRenderTarget(set.target);
    for (const m of set.materials) {
      mesh.material = m;
      renderer.compile(mesh, camera, scene);
    }
    renderer.setRenderTarget(null);
    mesh.material = this.finalPass.material;
    renderer.compile(mesh, camera, scene);
    renderer.setRenderTarget(prev);
    geo.dispose();
  }

  dispose(): void {
    this.bloomPass.dispose();
    this.finalPass.dispose();
    this.composer.dispose();
    this.target.dispose();
  }
}

export const GradeDefaults = k0;
