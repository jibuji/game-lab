// Render engine RI (28705) + renderer factory SI/TI/EI (28654-28699) + GPU
// timer XL (27682). Verbatim port; powerPreference is stripped when headless
// so the software-GL capture rig can create a context (test env only).
import {
  Color,
  Fog,
  Plane,
  Raycaster,
  Scene,
  SRGBColorSpace,
  PCFShadowMap,
  PCFSoftShadowMap,
  HalfFloatType,
  Vector3,
  WebGLRenderTarget,
  WebGLRenderer,
} from "three";
import { kL } from "./unitgl";
import { $M, oL, Yt } from "./palette";
import { _I, xb, type QualitySettings, type QualityName } from "./quality";
import { WL } from "./camera";
import { sI } from "./lights";
import { iI } from "./lightTint";
import { bI, type GradeParams } from "./post";
import { rL, k0 } from "./palette";

$M();

// --- renderer cache for context-loss reuse (kh 28655) -----------------------
let cachedRenderer: WebGLRenderer | null = null;

function isContextLost(r: WebGLRenderer): boolean {
  try {
    return r.getContext().isContextLost();
  } catch {
    return true;
  }
}

export function SI(headless: boolean): WebGLRenderer {
  const cached = cachedRenderer;
  cachedRenderer = null;
  if (cached && !isContextLost(cached)) return cached;
  if (cached) cached.dispose();
  const renderer = new WebGLRenderer({
    antialias: true,
    alpha: false,
    stencil: false,
    depth: true,
    ...(headless ? {} : { powerPreference: "high-performance" }),
  });
  renderer.info.autoReset = false;
  return renderer;
}

// TI (28670): keep the renderer alive until the GPU queue drains, then shrink
// it so the cached context costs nothing between matches.
function TI(renderer: WebGLRenderer): void {
  const gl = renderer.getContext() as WebGL2RenderingContext;
  let fence: WebGLSync | null = null;
  try {
    fence =
      typeof gl.fenceSync === "function" ? gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0) : null;
    gl.flush();
  } catch {
    fence = null;
  }
  if (!fence) return;
  let tries = 0;
  const poll = (): void => {
    if (cachedRenderer !== renderer || isContextLost(renderer)) return;
    const status = gl.clientWaitSync(fence, 0, 0);
    if (status === gl.TIMEOUT_EXPIRED && ++tries < 150) {
      window.setTimeout(poll, 200);
      return;
    }
    gl.deleteSync(fence);
    if (status === gl.ALREADY_SIGNALED || status === gl.CONDITION_SATISFIED) {
      renderer.setPixelRatio(1);
      renderer.setSize(1, 1, false);
      cachedRenderer = renderer;
    }
  };
  window.setTimeout(poll, 200);
}

function EI(renderer: WebGLRenderer): void {
  renderer.setRenderTarget(null);
  renderer.renderLists.dispose();
  const lost = isContextLost(renderer);
  if (!lost && !cachedRenderer) {
    cachedRenderer = renderer;
    TI(renderer);
    return;
  }
  renderer.dispose();
  if (!lost) renderer.forceContextLoss();
}

// --- GPU timer XL (27682) ----------------------------------------------------
const GPU_QUERY = 35007;
const GPU_RESULT = 36795;
const GPU_WINDOW = 60;
const gpuHolder: { timer: XL | null } = { timer: null };
const gpuPatched = new WeakSet<object>();

interface GpuQueryEntry {
  query: WebGLQuery;
  seg: "shadow" | "scene" | "post";
}

export class XL {
  timings = { supported: false, shadow: 0, scene: 0, post: 0, total: 0, windows: 0 };
  private gl: WebGL2RenderingContext;
  private active: GpuQueryEntry | null = null;
  private pending: GpuQueryEntry[] = [];
  private sums = { shadow: 0, scene: 0, post: 0 };
  private frames = 0;
  private dirty = false;

  constructor(renderer: WebGLRenderer) {
    this.gl = renderer.getContext() as WebGL2RenderingContext;
    let supported = false;
    try {
      supported =
        typeof this.gl.createQuery === "function" &&
        this.gl.getExtension("EXT_disjoint_timer_query_webgl2") !== null;
    } catch {
      supported = false;
    }
    this.timings.supported = supported;
    if (!supported) {
      console.info("[moba] GPU 计时不可用：这台设备/浏览器没有 EXT_disjoint_timer_query_webgl2");
      return;
    }
    if (!gpuPatched.has(renderer)) {
      gpuPatched.add(renderer);
      const shadowMap = renderer.shadowMap as unknown as { render: (...a: unknown[]) => void };
      const origRender = shadowMap.render.bind(shadowMap);
      shadowMap.render = (...args: unknown[]) => {
        const timer = gpuHolder.timer;
        if (!timer) {
          origRender(...args);
          return;
        }
        timer.begin("shadow");
        origRender(...args);
        timer.begin("scene");
      };
    }
  }

  attach(on: boolean): void {
    if (on) gpuHolder.timer = this;
    else if (gpuHolder.timer === this) gpuHolder.timer = null;
  }

  begin(seg: "shadow" | "scene" | "post"): void {
    if (!this.timings.supported) return;
    if (this.active) {
      if (this.active.seg === seg) return;
      this.end();
    }
    const q = this.gl.createQuery();
    if (q) {
      this.gl.beginQuery(GPU_QUERY, q);
      this.active = { query: q, seg };
    }
  }

  private end(): void {
    if (this.active) {
      this.gl.endQuery(GPU_QUERY);
      this.pending.push(this.active);
      this.active = null;
    }
  }

  frameEnd(): void {
    if (!this.timings.supported) return;
    this.end();
    const gl = this.gl;
    const disjoint = gl.getParameter(GPU_RESULT);
    if (disjoint) this.dirty = true;
    while (this.pending.length > 0) {
      const entry = this.pending[0];
      if (!gl.getQueryParameter(entry.query, gl.QUERY_RESULT_AVAILABLE)) break;
      const result = gl.getQueryParameter(entry.query, gl.QUERY_RESULT);
      gl.deleteQuery(entry.query);
      this.pending.shift();
      if (!disjoint) this.sums[entry.seg] += result;
    }
    while (this.pending.length > 600) {
      const entry = this.pending.shift();
      if (entry) gl.deleteQuery(entry.query);
    }
    if (++this.frames < GPU_WINDOW) return;
    const t = this.timings;
    if (!this.dirty) {
      const inv = 1e-6 / this.frames;
      t.shadow = this.sums.shadow * inv;
      t.scene = this.sums.scene * inv;
      t.post = this.sums.post * inv;
      t.total = t.shadow + t.scene + t.post;
      t.windows++;
      console.info(
        `[moba] GPU ms/帧 阴影 ${t.shadow.toFixed(2)} · 场景 ${t.scene.toFixed(2)} · 后期 ${t.post.toFixed(2)} · 合计 ${t.total.toFixed(2)}`,
      );
    }
    this.sums.shadow = this.sums.scene = this.sums.post = 0;
    this.frames = 0;
    this.dirty = false;
  }

  dispose(): void {
    this.attach(false);
    if (!this.timings.supported) return;
    if (this.active) {
      this.gl.endQuery(GPU_QUERY);
      this.gl.deleteQuery(this.active.query);
      this.active = null;
    }
    for (const e of this.pending) this.gl.deleteQuery(e.query);
    this.pending.length = 0;
  }
}

function YL(): boolean {
  try {
    return new URLSearchParams(location.search).get("gpuTimings") === "1";
  } catch {
    return false;
  }
}

// AI (28700): CSS filter fallback for the death tint when post is off.
function deathCssFilter(v: number): string {
  return v > 0.004
    ? `grayscale(${(v * 0.9).toFixed(3)}) brightness(${(1 - v * 0.16).toFixed(3)})`
    : "";
}

export interface EngineOpts {
  headless?: boolean;
}

interface Viewport {
  width: number;
  height: number;
  dpr: number;
}

export class RI {
  renderer: WebGLRenderer;
  canvas: HTMLCanvasElement;
  scene: Scene;
  rig: WL;
  lights: sI;
  lightTint = new iI();
  grade: GradeParams;
  viewport: Viewport = { width: 1, height: 1, dpr: 1 };
  quality: QualityName;
  settings: QualitySettings;
  time = 0;
  frame = 0;
  onQualityChanged: ((s: QualitySettings) => void) | null = null;
  onResized: (() => void) | null = null;
  onContextRestored: (() => void) | null = null;
  private handleRestored = (): void => this.onContextRestored?.();
  container: HTMLElement;
  gpuTimer: XL | null = null;
  post: bI | null = null;
  hdrOk: boolean;
  stats: { fps: number; drawCalls: number; triangles: number; gpu?: XL["timings"] } = {
    fps: 60,
    drawCalls: 0,
    triangles: 0,
  };
  private fpsAccum = 0;
  private fpsFrames = 0;
  disposed = false;
  rect = { left: 0, top: 0, width: 1, height: 1 };
  private rectFrame = 0;
  deathTint = 0;
  tintUsed = false;
  cssFilter = "";
  adaptiveResolution: boolean;
  resScale = 1;
  private slowTime = 0;
  private slowFrames = 0;
  private slowWindows = 0;

  constructor(container: HTMLElement, quality: QualityName, opts: EngineOpts = {}) {
    this.container = container;
    const renderer = SI(opts.headless === true);
    this.renderer = renderer;
    renderer.outputColorSpace = SRGBColorSpace;
    renderer.toneMapping = rL;
    renderer.toneMappingExposure = 1;
    // Original P1 (28756): the init type is PCFSoft (2), never VSM — VSM
    // defines blow up the compile time of every shadow-receiving shader
    // (3.4s of getProgramInfoLog on the first frame, measured 2026-11-15).
    renderer.shadowMap.type = PCFSoftShadowMap;
    renderer.shadowMap.needsUpdate = true;
    renderer.info.reset();
    renderer.setClearColor(Yt.env.fog, 1);
    this.canvas = renderer.domElement;
    const style = this.canvas.style;
    style.filter = "";
    style.position = "absolute";
    style.left = "0";
    style.top = "0";
    style.width = "100%";
    style.height = "100%";
    style.display = "block";
    style.touchAction = "none";
    container.appendChild(this.canvas);
    this.canvas.addEventListener("webglcontextrestored", this.handleRestored);
    this.scene = new Scene();
    this.scene.fog = new Fog(Yt.env.fog, 42, 520);
    this.rig = new WL();
    this.lights = new sI(this.scene);
    this.grade = {
      exposure: 0.98,
      bloomStrength: 0.55,
      saturation: k0.saturation,
      vibrance: k0.vibrance,
      contrast: k0.contrast,
      pivot: k0.pivot,
      vignette: 0.2,
      shadowTint: new Color(-0.01, -0.002, 0.022),
      highlightTint: new Color(0.018, 0.008, -0.014),
      haze: 0.06,
      hazeColor: new Color(Yt.env.haze),
      desaturate: 0,
      dim: 0,
    };
    this.hdrOk = _I(renderer);
    if (YL()) this.gpuTimer = new XL(renderer);
    this.quality = quality;
    this.settings = this.effective(quality);
    this.adaptiveResolution =
      (opts.headless !== true && typeof navigator !== "undefined" && !navigator.webdriver) === true;
    this.applyQuality();
    this.resize();
  }

  effective(name: QualityName): QualitySettings {
    const q = xb[name];
    return q.post && !this.hdrOk ? { ...q, post: false, bloom: 0, grade: false, msaa: 0 } : q;
  }

  applyQuality(): void {
    const q = (this.settings = this.effective(this.quality));
    const renderer = this.renderer;
    renderer.shadowMap.enabled = q.shadows;
    // Original 28788: "pcf" -> V3 = 1 (PCFShadowMap), anything else -> P1 = 2
    // (PCFSoftShadowMap). The quality tables only carry "pcfsoft" and "pcf".
    const shadowType = q.shadowType === "pcf" ? PCFShadowMap : PCFSoftShadowMap;
    if (renderer.shadowMap.type !== shadowType) {
      renderer.shadowMap.type = shadowType;
      renderer.shadowMap.needsUpdate = true;
    }
    this.lights.applyQuality(q);
    kL(q.unitPatterns);
    this.grade.bloomStrength = q.bloom;
    this.grade.haze = q.haze;
    if (q.post) {
      if (this.post) this.post.applyQuality(q);
      else {
        this.post = new bI(renderer, this.scene, this.rig.camera, this.grade, q);
        const timer = this.gpuTimer;
        if (timer) this.post.onPostBegin = () => timer.begin("post");
      }
    } else if (this.post) {
      this.post.dispose();
      this.post = null;
    }
    if (this.tintUsed) this.applyDeathTint();
    renderer.toneMappingExposure = this.grade.exposure;
    this.scene.traverse((obj) => {
      const mat = (obj as { material?: unknown }).material;
      if (Array.isArray(mat)) for (const m of mat) m.needsUpdate = true;
      else if (mat) (mat as { needsUpdate: boolean }).needsUpdate = true;
    });
  }

  setQuality(name: QualityName): void {
    if (name === this.quality) return;
    this.quality = name;
    this.resScale = 1;
    this.slowWindows = 0;
    this.applyQuality();
    this.resize();
    this.onQualityChanged?.(this.settings);
  }

  get postEnabled(): boolean {
    return this.post !== null;
  }

  get postPipeline(): bI | null {
    return this.post;
  }

  resize(): void {
    const w = Math.max(1, this.container.clientWidth || window.innerWidth);
    const h = Math.max(1, this.container.clientHeight || window.innerHeight);
    const dpr = Math.max(
      0.5,
      Math.min(window.devicePixelRatio || 1, this.settings.dprCap) * this.resScale,
    );
    this.viewport.width = w;
    this.viewport.height = h;
    this.viewport.dpr = dpr;
    this.renderer.setPixelRatio(dpr);
    this.renderer.setSize(w, h, false);
    this.post?.setSize(w, h, dpr);
    this.rig.setAspect(w / h);
    this.readRect();
    this.onResized?.();
  }

  readRect(): void {
    const r = this.canvas.getBoundingClientRect();
    this.rect.left = r.left;
    this.rect.top = r.top;
    this.rect.width = r.width;
    this.rect.height = r.height;
    this.rectFrame = this.frame;
  }

  setDeathTint(v: number): void {
    const t = Math.min(1, Math.max(0, v));
    if (t === this.deathTint && this.tintUsed) return;
    this.deathTint = t;
    this.tintUsed = true;
    this.applyDeathTint();
  }

  applyDeathTint(): void {
    const t = this.deathTint;
    this.grade.desaturate = this.post ? t * 0.9 : 0;
    this.grade.dim = this.post ? t * 0.16 : 0;
    const css = this.post ? "" : deathCssFilter(t);
    if (css !== this.cssFilter) {
      this.cssFilter = css;
      this.canvas.style.filter = css;
    }
  }

  prewarm(): void {
    if (this.disposed) return;
    const hidden: { visible: boolean }[] = [];
    const culled: { frustumCulled: boolean }[] = [];
    this.scene.traverse((obj) => {
      if ((obj as { isLight?: boolean }).isLight) return;
      if (!obj.visible) {
        obj.visible = true;
        hidden.push(obj);
      }
      if (obj.frustumCulled) {
        obj.frustumCulled = false;
        culled.push(obj);
      }
    });
    this.lightTint.bind(true);
    try {
      this.lights.fitShadow(this.rig.camera);
      const renderer = this.renderer;
      for (let i = 0; i < 2; i++)
        if (this.post) this.post.render(0);
        else {
          renderer.setRenderTarget(null);
          renderer.render(this.scene, this.rig.camera);
        }
    } finally {
      this.lightTint.bind(false);
      for (const o of hidden) o.visible = false;
      for (const o of culled) o.frustumCulled = true;
    }
  }

  *prewarmStages(): Generator<number, void, void> {
    if (this.disposed) return;
    const renderer = this.renderer;
    const camera = this.rig.camera;
    const hidden: { visible: boolean }[] = [];
    const culled: { frustumCulled: boolean }[] = [];
    const renderables: { visible: boolean }[] = [];
    this.scene.traverse((obj) => {
      if ((obj as { isLight?: boolean }).isLight) return;
      if (!obj.visible) {
        obj.visible = true;
        hidden.push(obj);
      }
      if (obj.frustumCulled) {
        obj.frustumCulled = false;
        culled.push(obj);
      }
      const o = obj as {
        isMesh?: boolean;
        isPoints?: boolean;
        isLine?: boolean;
        isSprite?: boolean;
        material?: unknown;
      };
      if ((o.isMesh || o.isPoints || o.isLine || o.isSprite) && o.material) renderables.push(obj);
    });
    const tempTarget = this.post
      ? new WebGLRenderTarget(16, 16, { type: HalfFloatType, depthBuffer: true, stencilBuffer: false })
      : null;
    let showedSomething = false;
    this.lightTint.bind(true);
    try {
      this.lights.fitShadow(camera);
      const list: object[] = [];
      for (const child of this.scene.children) {
        if ((child as { isLight?: boolean }).isLight) continue;
        if (
          (child as { isMesh?: boolean }).isMesh ||
          (child as { children: object[] }).children.length === 0
        )
          list.push(child);
        else for (const sub of (child as { children: object[] }).children) list.push(sub);
      }
      let nestedLights = false;
      this.scene.traverse((o) => {
        if (
          (o as { isLight?: boolean }).isLight &&
          (o as { parent: object }).parent !== this.scene
        )
          nestedLights = true;
      });
      if (nestedLights) {
        list.length = 0;
        list.push(this.scene);
      }
      let mark = performance.now();
      for (let i = 0; i < list.length; i++) {
        renderer.setRenderTarget(tempTarget);
        renderer.compile(list[i] as never, camera, this.scene as never);
        if (performance.now() - mark > 10 && i < list.length - 1) {
          renderer.setRenderTarget(null);
          yield (0.035 * (i + 1)) / list.length;
          mark = performance.now();
        }
      }
      renderer.setRenderTarget(null);
      this.post?.precompile(renderer, camera, this.scene);
      yield 0.04;
      const programs = (renderer.info.programs ?? []).slice() as unknown as {
        isReady?: () => boolean;
        getUniforms: () => void;
      }[];
      const totalPrograms = Math.max(1, programs.length);
      let idle = 0;
      while (programs.length > 0 && idle < 4000) {
        const start = performance.now();
        let progressed = false;
        for (let i = 0; i < programs.length; ) {
          const p = programs[i];
          if (p.isReady && !p.isReady()) {
            i++;
            continue;
          }
          p.getUniforms();
          programs.splice(i, 1);
          progressed = true;
          if (performance.now() - start > 8) break;
        }
        idle = progressed ? 0 : idle + 1;
        yield 0.04 + 0.66 * (1 - programs.length / totalPrograms);
      }
      // Per-material-variant renders: collect one representative per variant key.
      const props = renderer.properties as unknown as {
        get: (m: unknown) => { currentProgram?: { id: number } } | undefined;
      };
      const variants = new Map<string, object>();
      for (const obj of renderables) {
        const o = obj as {
          isSkinnedMesh?: boolean;
          isInstancedMesh?: boolean;
          castShadow?: boolean;
          receiveShadow?: boolean;
          material?: unknown;
          customDepthMaterial?: { type: string; defines?: Record<string, unknown> } | null;
          geometry?: { attributes: Record<string, unknown> };
        };
        const mats = Array.isArray(o.material) ? (o.material as unknown[]) : [o.material];
        let key = `${o.isSkinnedMesh ? "s" : ""}${o.isInstancedMesh ? ((o.material as unknown as { instanceColor?: unknown }).instanceColor ? "I" : "i") : ""}${o.castShadow ? "c" : ""}${o.receiveShadow ? "r" : ""}`;
        for (const m of mats) {
          const mat = m as {
            uuid: string;
            side: number;
            map?: unknown;
            alphaTest?: number;
          };
          const prog = props.get(mat)?.currentProgram;
          key += `|${prog ? prog.id : mat.uuid}:${mat.side}${mat.map ? "m" : ""}${(mat.alphaTest ?? 0) > 0 ? "a" : ""}`;
        }
        if (o.customDepthMaterial)
          key += `|d:${o.customDepthMaterial.type}:${o.customDepthMaterial.defines ? Object.keys(o.customDepthMaterial.defines).join(",") : ""}`;
        key += `|${o.geometry ? Object.keys(o.geometry.attributes).sort().join(",") : ""}`;
        if (!variants.has(key)) variants.set(key, obj);
      }
      for (const obj of renderables) obj.visible = false;
      showedSomething = true;
      const reps = [...variants.values()];
      mark = performance.now();
      for (let i = 0; i < reps.length; i++) {
        (reps[i] as { visible: boolean }).visible = true;
        renderer.setRenderTarget(tempTarget);
        renderer.render(this.scene, camera);
        (reps[i] as { visible: boolean }).visible = false;
        if (performance.now() - mark > 10) {
          renderer.setRenderTarget(null);
          yield 0.7 + 0.1 * ((i + 1) / reps.length);
          mark = performance.now();
        }
      }
      renderer.setRenderTarget(null);
      yield 0.8;
      const prevAutoUpdate = renderer.shadowMap.autoUpdate;
      renderer.shadowMap.autoUpdate = false;
      try {
        let batch = 1;
        mark = performance.now();
        for (let i = 0; i < renderables.length; ) {
          const end = Math.min(renderables.length, i + batch);
          for (let j = i; j < end; j++) renderables[j].visible = true;
          const start = performance.now();
          renderer.setRenderTarget(tempTarget);
          renderer.render(this.scene, camera);
          const elapsed = performance.now() - start;
          for (let j = i; j < end; j++) renderables[j].visible = false;
          i = end;
          batch = elapsed < 3 ? Math.min(64, batch * 2) : elapsed > 12 ? Math.max(1, batch >> 1) : batch;
          if (performance.now() - mark > 12) {
            renderer.setRenderTarget(null);
            yield 0.8 + 0.12 * (i / renderables.length);
            mark = performance.now();
          }
        }
      } finally {
        renderer.shadowMap.autoUpdate = prevAutoUpdate;
      }
      for (const o of renderables) o.visible = true;
      showedSomething = false;
      renderer.setRenderTarget(null);
      yield 0.92;
      for (let i = 0; i < 2; i++) {
        if (this.post) this.post.render(0);
        else {
          renderer.setRenderTarget(null);
          renderer.render(this.scene, camera);
        }
        if (i === 0) yield 0.96;
      }
    } finally {
      if (showedSomething) for (const o of renderables) o.visible = true;
      for (const o of hidden) o.visible = false;
      for (const o of culled) o.frustumCulled = true;
      this.lightTint.bind(false);
      if (!this.disposed) renderer.setRenderTarget(null);
      tempTarget?.dispose();
    }
  }

  updateCamera(dt: number): void {
    this.rig.update(dt);
  }

  render(dt: number, doRender = true): void {
    if (this.disposed) return;
    this.time += dt;
    this.frame++;
    oL(dt);
    this.lights.update(dt);
    if (!doRender) return;
    this.lights.fitShadow(this.rig.camera);
    const fog = this.scene.fog as Fog;
    const debug = this.rig.isDebugView;
    fog.near = debug ? 600 : 42;
    fog.far = debug ? 3000 : 520;
    if (this.frame - this.rectFrame >= 60) this.readRect();
    const renderer = this.renderer;
    renderer.info.reset();
    this.lightTint.bind(true);
    const timer = this.gpuTimer;
    if (timer) {
      timer.attach(true);
      timer.begin("scene");
    }
    if (this.post) this.post.render(dt);
    else {
      renderer.setRenderTarget(null);
      renderer.render(this.scene, this.rig.camera);
    }
    if (timer) {
      timer.frameEnd();
      timer.attach(false);
      this.stats.gpu = timer.timings;
    }
    this.lightTint.bind(false);
    this.stats.drawCalls = renderer.info.render.calls;
    this.stats.triangles = renderer.info.render.triangles;
    this.fpsAccum += dt;
    this.fpsFrames++;
    if (this.adaptiveResolution) this.trackPerformance(dt);
    if (this.fpsAccum >= 0.5) {
      this.stats.fps = Math.round(this.fpsFrames / this.fpsAccum);
      this.fpsAccum = 0;
      this.fpsFrames = 0;
    }
  }

  trackPerformance(dt: number): void {
    this.slowTime += dt;
    this.slowFrames++;
    if (this.slowTime < 1.5) return;
    const avg = this.slowTime / this.slowFrames;
    this.slowTime = 0;
    this.slowFrames = 0;
    if (avg > 1 / 26 && this.resScale > 0.61) {
      if (++this.slowWindows >= 3) {
        this.slowWindows = 0;
        this.resScale = Math.max(0.6, this.resScale * 0.85);
        this.resize();
      }
    } else this.slowWindows = 0;
  }

  getStats(): { fps: number; drawCalls: number; triangles: number; gpu?: XL["timings"] } {
    return this.stats;
  }

  get gpuTimings(): XL["timings"] | null {
    return this.gpuTimer ? this.gpuTimer.timings : null;
  }

  private ray = new Raycaster();
  private hit = new Vector3();
  private groundPlane = new Plane(new Vector3(0, 1, 0), 0);

  screenToGround(clientX: number, clientY: number): { x: number; y: number } | null {
    const r = this.rect;
    if (r.width <= 0 || r.height <= 0) return null;
    const nx = ((clientX - r.left) / r.width) * 2 - 1;
    const ny = -(((clientY - r.top) / r.height) * 2 - 1);
    const cam = this.rig.camera;
    const ray = this.ray;
    ray.ray.origin.setFromMatrixPosition(cam.matrixWorld);
    ray.ray.direction.set(nx, ny, 0.5).unproject(cam).sub(ray.ray.origin).normalize();
    const point = this.hit;
    const found = ray.ray.intersectPlane(this.groundPlane, point);
    return found ? { x: point.x, y: point.z } : null;
  }

  worldToScreen(
    x: number,
    y: number,
    z: number,
    out: { x: number; y: number; visible: boolean },
  ): { x: number; y: number; visible: boolean } {
    const cam = this.rig.camera;
    const v = this.hit.set(x, y, z).applyMatrix4(cam.matrixWorldInverse);
    const inFront = v.z < 0;
    v.applyMatrix4(cam.projectionMatrix);
    const r = this.rect;
    out.x = r.left + (v.x * 0.5 + 0.5) * r.width;
    out.y = r.top + (-v.y * 0.5 + 0.5) * r.height;
    out.visible = inFront && Math.abs(v.x) <= 1.05 && Math.abs(v.y) <= 1.05;
    return out;
  }

  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    disposeScene(this.scene);
    this.post?.dispose();
    this.post = null;
    this.lights.dispose();
    this.lightTint.dispose();
    this.gpuTimer?.dispose();
    this.gpuTimer = null;
    this.scene.clear();
    this.canvas.removeEventListener("webglcontextrestored", this.handleRestored);
    this.canvas.style.filter = "";
    this.canvas.remove();
    EI(this.renderer);
  }
}

// jM (29002): dispose every geometry/material/texture in a scene tree.
export function disposeScene(scene: Scene): void {
  const textures = new Set<{ dispose(): void }>();
  const materials = new Set<{ dispose(): void }>();
  scene.traverse((obj) => {
    const o = obj as {
      geometry?: { dispose(): void };
      material?: unknown;
      dispose?: () => void;
    };
    o.geometry?.dispose();
    const mats = Array.isArray(o.material) ? o.material : o.material ? [o.material] : [];
    for (const m of mats as Record<string, unknown>[]) {
      const u = (m as { uniforms?: Record<string, { value: unknown }> }).uniforms;
      if (u)
        for (const v of Object.values(u))
          if (v.value && typeof v.value === "object" && "isTexture" in (v.value as object))
            textures.add(v.value as unknown as { dispose(): void });
      materials.add(m as unknown as { dispose(): void });
    }
    o.dispose?.();
  });
  for (const m of materials) m.dispose();
  for (const t of textures) t.dispose();
}
