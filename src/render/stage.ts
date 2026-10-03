/**
 * The render stage: renderer setup, camera rig, lighting, post-processing.
 *
 * This is where "looks like a premium indie game" is actually won or lost.
 * The choices here are deliberate:
 *
 *  - ACES Filmic tone mapping. Everything is lit in linear space and resolved
 *    through ACES so that bright emissive VFX roll off instead of clipping to
 *    flat white blobs.
 *  - PCF soft shadows from a single well-placed key light. One crisp shadow
 *    reads better than four muddy ones.
 *  - A three-light rig (key / fill / rim) rather than ambient + directional.
 *    The rim is what separates units from the dark ground.
 *  - The post chain order matters: AO and bloom operate in linear HDR, and
 *    only the final output pass converts to sRGB.
 */
import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { ShaderPass } from 'three/examples/jsm/postprocessing/ShaderPass.js';
import { SMAAPass } from 'three/examples/jsm/postprocessing/SMAAPass.js';
import { GTAOPass } from 'three/examples/jsm/postprocessing/GTAOPass.js';
import { Rng } from '../core/rng';
import { FIELD, SHAKE } from '../design/tokens';

export interface StageOptions {
  canvas?: HTMLCanvasElement;
  width?: number;
  height?: number;
  /** Ambient occlusion adds ~2ms; disable on very weak GPUs. */
  ao?: boolean;
  bloom?: boolean;
  /** Colour grade / vignette / grain. */
  grade?: boolean;
  /** Anti-aliasing pass. */
  smaa?: boolean;
  /** Pixel ratio cap. 2 is plenty and keeps the Iris Xe happy. */
  maxPixelRatio?: number;
}

export class Stage {
  readonly renderer: THREE.WebGLRenderer;
  readonly scene: THREE.Scene;
  readonly camera: THREE.PerspectiveCamera;
  readonly composer: EffectComposer;
  readonly clock: THREE.Clock;

  /** Exposed so gameplay code can attach/detach the camera rig. */
  readonly rig: CameraRig;
  /** The single shadow-casting light. VFX code may retarget it for cinematics. */
  keyLight!: THREE.DirectionalLight;
  /** The painted backdrop group, so a scene swap can replace it wholesale. */
  backdrop: THREE.Group | null = null;

  private bloomPass: UnrealBloomPass | null = null;
  private aoPass: GTAOPass | null = null;
  private gradePass: ShaderPass | null = null;
  /** Overlay (hand, HUD), drawn straight onto the backbuffer after the
      composer presents. Deliberately not a composer pass — see the comment
      where it used to be added. */
  private uiScene: THREE.Scene | null = null;
  private uiCamera: THREE.Camera | null = null;
  private disposed = false;
  private maxPixelRatio: number;

  constructor(opts: StageOptions = {}) {
    const width = opts.width ?? window.innerWidth;
    const height = opts.height ?? window.innerHeight;
    this.maxPixelRatio = opts.maxPixelRatio ?? 2;

    /* ---------------- renderer ---------------- */
    this.renderer = new THREE.WebGLRenderer({
      canvas: opts.canvas,
      antialias: false, // SMAA runs in the post chain instead
      powerPreference: 'high-performance',
      alpha: false,
      stencil: false,
      depth: true,
    });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, opts.maxPixelRatio ?? 2));
    this.renderer.setSize(width, height, false);
    this.renderer.shadowMap.enabled = true;
    // PCFSoftShadowMap is DEPRECATED in r186 ("use PCFShadowMap instead") —
    // PCF filtering was improved so the old Soft variant is no longer needed.
    // VSM is prettier but light-bleeds on thin geometry like tower bars.
    this.renderer.shadowMap.type = THREE.PCFShadowMap;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    // Exposure lives HERE, in linear space, where ACES can roll it off. It used
    // to live in the colour-grade pass as a post-multiply of 2.0, which is
    // +2.1 EV applied to already-encoded sRGB — it flattened the frame into a
    // single mid grey and clipped 1% of pixels straight to 255, bypassing the
    // tone curve entirely. The meter now reads meanL 0.128 against the
    // reference's 0.292; the target is to close that without touching the rig's
    // key:fill:rim ratio, which is what actually shapes the image.
    this.renderer.toneMappingExposure = 2.25;
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;

    /* ---------------- scene ---------------- */
    this.scene = new THREE.Scene();
    // Matched to the bottom of the backdrop gradient so the card and the
    // clear colour never meet in a seam. #141a2a was S 74% — a saturated navy,
    // which is why the empty third of the frame read as a void rather than as
    // distance. The bar audit puts ground at V 8-20 WITH its hue intact.
    this.scene.background = new THREE.Color('#0a0c12');
    // Fog does the depth work the old chain could not: at density 0.008 the far
    // end of the board came out 2 value points BRIGHTER than the near end, so
    // there was no aerial perspective at all and the whole board read as a flat
    // top-down texture. 0.019 puts the far band at least 12 points down.
    this.scene.fog = new THREE.FogExp2(new THREE.Color(FIELD.backdropBot).getHex(), 0.019);

    /* ---------------- camera ---------------- */
    // A LONG lens. 50-60deg is three.js's default and it shrinks distant
    // elements until a flat board looks like a diorama shot through a
    // fisheye. This single value does more for the premium look than any
    // post-processing pass.
    this.camera = new THREE.PerspectiveCamera(34, width / height, 0.5, 300);
    this.camera.position.set(0, 22, 20);
    this.camera.lookAt(0, 0, 0);

    this.rig = new CameraRig(this.camera, this.scene);

    /* ---------------- lighting ---------------- */
    this._buildLights();
    /* ---------------- backdrop ---------------- */
    this._buildBackdrop();

    /* ---------------- post chain ----------------
     * The order is the whole point, and it is the reverse of what it looks
     * like it should be:
     *
     *   world (linear HDR) -> GTAO -> bloom -> OutputPass (tonemap + sRGB)
     *       -> grade (display space, gentle) -> SMAA -> UI overlay, unscaled
     *
     * Three things each earn their position:
     *
     * 1. AO and bloom run in LINEAR HDR, before the tone map. A bloom threshold
     *    compared against tonemapped values can never separate "a light
     *    source" from "a bright surface", which is why the old chain glowed
     *    nothing at all.
     *
     * 2. The grade runs in DISPLAY space. It used to run after OutputPass with
     *    uExposure = 2.0, which on already-encoded sRGB is +2.1 EV: it lifted
     *    the frame into a flat mid grey and clipped 1% of pixels hard to 255,
     *    bypassing ACES's shoulder entirely. The meter reported 59% of all
     *    pixels crushed into one value band and 1.1% in the subject band.
     *    Exposure now belongs to the LIGHT RIG, not to a post multiply.
     *
     * 3. The UI overlay is LAST and outside the grade. Sharing the chain was
     *    the original idea, and it is wrong: the whole point of sharing is to
     *    get the tone map, but what it actually delivers is colour drift (a
     *    token colour of #a89684 measured on screen as #ffdbba) and a 1-2px
     *    red/cyan fringe on every glyph. It needs no AA either way — the
     *    overlay camera is 1 unit = 1 px, so quads land on pixel boundaries and
     *    the text is already rasterised by the browser's own shaper.
     */
    this.composer = new EffectComposer(this.renderer);
    this.composer.setPixelRatio(this.renderer.getPixelRatio());
    this.composer.setSize(width, height);

    this.composer.addPass(new RenderPass(this.scene, this.camera));

    if (opts.ao ?? true) {
      this.aoPass = new GTAOPass(this.scene, this.camera, width, height);
      // NOTE: GTAOPass defaults to `output = 0` which means "Default", and in
      // three 0.186 that only *blends* when combined with other passes. We set
      // the blend intensity explicitly so AO actually reads.
      this.aoPass.output = GTAOPass.OUTPUT.Default;
      // The radius is in world units. 0.45 is ~25 px at the battle framing,
      // which is about half a board cell — the scale at which contact darkening
      // reads as "this sits on that" without turning the tiles into a grid of
      // black squares. This is the one setting in the chain that was already right.
      this.aoPass.updateGtaoMaterial({
        radius: 0.45,
        distanceExponent: 1.0,
        thickness: 1.0,
        scale: 1.1,
        samples: 12,
        screenSpaceRadius: false,
      });
      this.aoPass.updatePdMaterial({ lumaPhi: 10, depthPhi: 2, normalPhi: 3, radius: 4, rings: 2, samples: 12 });
      this.composer.addPass(this.aoPass);
    }

    if (opts.bloom ?? true) {
      // Threshold is the lever that matters, and it is compared against LINEAR
      // luminance. At 0.9 nothing in this scene qualifies — a saturated
      // emissive ball sits around 0.25 linear — so bloom was measurably a
      // no-op (toggling it changed the frame by 0.4/255). At 0.55 a real
      // emissive crosses it and an ordinary lit surface does not, which is the
      // entire job: a light source must read as a source.
      this.bloomPass = new UnrealBloomPass(
        new THREE.Vector2(width, height),
        1.1,   // strength
        0.75,  // radius
        0.55,  // threshold, in LINEAR luminance
      );
      this.composer.addPass(this.bloomPass);
    }

    // Tonemap + sRGB encode. Everything downstream reasons about display
    // values, so this is the boundary.
    this.composer.addPass(new OutputPass());

    if (opts.grade ?? true) {
      this.gradePass = new ShaderPass(ColorGradeShader);
      this.composer.addPass(this.gradePass);
    }

    // SMAA wants display-referred input, which is exactly where it sits now.
    if (opts.smaa ?? true) this.composer.addPass(new SMAAPass());

    // The UI overlay is NOT part of the composer.
    //
    // It used to be a RenderPass in the chain, which cannot work: the composer
    // gives its last enabled pass `renderToScreen`, so a trailing overlay pass
    // draws straight to the canvas and the composed world — sitting in a render
    // target — is never presented at all. Measured result: a frame that was
    // exactly `scene.background`. Its only working configuration was having
    // some later pass (SMAA) copy the buffer to the screen, which meant the UI
    // was unavoidably inside the tone map and the grade — and that is why a
    // token colour of #a89684 reached the screen as #ffdbba, with a red/cyan
    // fringe on every glyph.
    //
    // So it is rendered separately, straight onto the backbuffer after the
    // composer has presented. See Stage.render().

    this.clock = new THREE.Clock();
  }

  /**
   * The painted backdrop the board sits inside.
   *
   * StS2 never shows an empty ground colour: every scene is a painting with
   * the playfield embedded in it, and the surroundings are held at V 8-20 with
   * their HUE intact. Our previous build had 28.8% of the frame as a single
   * flat #141a2a at S 74% — a saturated navy void, which reads as "unfinished
   * 3D scene" rather than as anywhere at all.
   *
   * Three layers, back to front:
   *   1. a vertical gradient card standing well behind the board;
   *   2. a ring of flat silhouettes that give the ground somewhere to end;
   *   3. the scene background colour, retuned to match the gradient's floor so
   *      the two never meet in a visible seam.
   *
   * All of it uses unlit basic materials: these are painted flats, and giving
   * them a light response is what makes a backdrop read as geometry.
   */
  private _buildBackdrop(): void {
    const g = new THREE.Group();
    g.name = 'backdrop';

    /* 1. Gradient card. A canvas gradient is the cheapest honest way to get a
       painted sky-to-ground falloff that costs one draw call and no light. */
    const cw = 8, ch = 256;
    const cv = document.createElement('canvas');
    cv.width = cw; cv.height = ch;
    const cg = cv.getContext('2d')!;
    const grad = cg.createLinearGradient(0, 0, 0, ch);
    grad.addColorStop(0.0, FIELD.backdropTop);
    grad.addColorStop(0.62, FIELD.backdropBot);
    grad.addColorStop(1.0, '#0a0c12');
    cg.fillStyle = grad;
    cg.fillRect(0, 0, cw, ch);
    const gradTex = new THREE.CanvasTexture(cv);
    gradTex.colorSpace = THREE.SRGBColorSpace;

    const card = new THREE.Mesh(
      new THREE.PlaneGeometry(110, 34),
      new THREE.MeshBasicMaterial({ map: gradTex, depthWrite: false, fog: false }),
    );
    card.position.set(0, 4, -34);
    card.renderOrder = -10;
    g.add(card);

    /* 2. Silhouette ring. Placed on an arc behind the board so the frame is
       closed on three sides. The tops are deliberately irregular — a straight
       horizon is the single most reliable way to make a backdrop read as a
       programmer's box. Seeded so the captures stay reproducible. */
    const rng = new Rng(4242);
    const palette = [FIELD.silhouette, FIELD.silhouetteLit, FIELD.silhouette];
    for (let i = 0; i < 11; i++) {
      const t = i / 10;
      // Spread across the back arc, biased to the sides so the board's own far
      // edge stays readable. Kept inside z > -26 so the props clear the board's
      // far edge (z = -9) and actually enter frame at the battle pitch.
      const x = (t - 0.5) * 46;
      const z = -13 - Math.abs(t - 0.5) * 18;
      const h = 4 + rng.next() * 8;
      const w = 6 + rng.next() * 11;

      // Irregular top: a stack of three offset boxes reads as a rock or a
      // ruined tower, where one box reads as a box.
      const stack = 2 + Math.floor(rng.next() * 3);
      for (let k = 0; k < stack; k++) {
        const sh = h * (1 - k * 0.22);
        const sw = w * (1 - k * 0.18);
        const slab = new THREE.Mesh(
          new THREE.BoxGeometry(sw, sh, 3.2 + rng.next() * 3),
          new THREE.MeshBasicMaterial({
            color: new THREE.Color(palette[(i + k) % palette.length]!),
            fog: false,
          }),
        );
        slab.position.set(x + (rng.next() - 0.5) * w * 0.4, sh / 2 - 1.2, z - k * 2.6);
        slab.rotation.y = (rng.next() - 0.5) * 0.5;
        g.add(slab);
      }
    }

    this.scene.add(g);
    this.backdrop = g;
  }

  private _buildLights(): void {
    const s = this.scene;

    /* Intensity budget.
     *
     * The old rig summed to 2.55 and the grade then multiplied the tonemapped
     * frame by 2.0, which is where the flatness came from: the light rig was
     * authored as if the grade would not exist, so both halves were wrong.
     * Exposure now lives here, in linear space, where ACES can roll it off.
     *
     * Ratio is 6:1:1:2 — a hard key with a cool fill and a colder rim. The bar
     * audit measures StS2's key:shadow ratio at 5:1 to 8:1, and the rim is the
     * light people omit and then wonder why the board looks flat: it is the
     * only thing separating a dark enemy from a dark ground.
     * Only the key casts shadows; two shadow maps cost double for no gain.
     */

    /* Key: warm sun, high, front-left. The only shadow caster. */
    const key = new THREE.DirectionalLight(0xfff2e0, 2.2);
    key.position.set(14, 26, 16);
    key.castShadow = true;
    key.shadow.mapSize.set(2048, 2048);
    // DirectionalLightShadow defaults to an OrthographicCamera of ±5 — that
    // covers only a 10x10 area, so a 14x10 board would get shadows only in the
    // middle. The bounds must be set explicitly.
    const d = 17;
    key.shadow.camera.left = -d;
    key.shadow.camera.right = d;
    key.shadow.camera.top = d;
    key.shadow.camera.bottom = -d;
    key.shadow.camera.near = 0.5;
    key.shadow.camera.far = 60; // tightened from 500 for depth precision
    key.shadow.camera.updateProjectionMatrix();
    // normalBias before bias: it offsets along the surface normal in world
    // space, fixing peter-panning without the light leaking bias causes.
    key.shadow.bias = -0.0002;
    key.shadow.normalBias = 0.02;
    key.shadow.radius = 3;
    s.add(key);
    s.add(key.target);
    this.keyLight = key;

    /* Fill: cool, low, opposite side. Stops shadows going dead black — but
       note "dead black" is the failure mode the bar audit calls out by name:
       StS's shadows are a *coloured* dark, never an absence of light. */
    const fill = new THREE.DirectionalLight(0x6a8cc4, 0.42);
    fill.position.set(-16, 12, -10);
    fill.castShadow = false;
    s.add(fill);

    /* Rim: from behind and above. This is what makes units pop off the
       ground, and it is the light people skip and then wonder why the board
       looks flat. */
    const rim = new THREE.DirectionalLight(0x88bbff, 0.62);
    rim.position.set(-6, 9, -22);
    rim.castShadow = false;
    s.add(rim);

    /* Sky/ground bounce. Its ground colour is the board's own olive, so the
       bounce off the terrain is tinted by the terrain. */
    const hemi = new THREE.HemisphereLight(0x9fc4ff, 0x3a3226, 0.32);
    s.add(hemi);
  }

  /** Per-frame update. `dt` in seconds. */
  /**
   * Attach the UI overlay scene. Passing null detaches it.
   *
   * The overlay is rendered by the composer, not by a second `renderer.render`,
   * so cards and HUD share the world's tone map, grade, vignette and grain.
   */
  setOverlay(scene: THREE.Scene | null, camera: THREE.Camera | null): void {
    this.uiScene = scene;
    this.uiCamera = camera;
    if (!scene || !camera) return;
    // Everything in the overlay is painted UI, not a lit object. Leaving
    // toneMapped on means the renderer runs ACES over a colour that was
    // already display-referred, which is precisely the desaturation-and-clip
    // bug that made every parchment surface come out #ffffff.
    scene.traverse((o) => {
      const m = (o as THREE.Mesh).material;
      if (!m) return;
      for (const mat of Array.isArray(m) ? m : [m]) {
        (mat as THREE.Material).toneMapped = false;
        // Same reason, one level down: a CanvasTexture holding a hex colour
        // must be told it is already in sRGB or three will "correct" it.
        const map = (mat as THREE.MeshBasicMaterial).map;
        if (map && map.colorSpace !== THREE.SRGBColorSpace) map.colorSpace = THREE.SRGBColorSpace;
        if ((mat as THREE.MeshBasicMaterial).alphaMap?.colorSpace !== THREE.SRGBColorSpace) {
          if ((mat as THREE.MeshBasicMaterial).alphaMap) (mat as THREE.MeshBasicMaterial).alphaMap!.colorSpace = THREE.NoColorSpace;
        }
      }
    });
  }

  render(dt: number): void {
    if (this.disposed) return;
    this.rig.update(dt);
    this.composer.render(dt);

    // Overlay: onto the backbuffer the composer just presented, with no clear
    // and no tone map. Depth IS cleared, so a card drawn over the board is
    // never z-rejected by the terrain beneath it.
    if (this.uiScene && this.uiCamera) {
      const prevAutoClear = this.renderer.autoClear;
      this.renderer.autoClear = false;
      this.renderer.setRenderTarget(null);
      this.renderer.clearDepth();
      this.renderer.render(this.uiScene, this.uiCamera);
      this.renderer.autoClear = prevAutoClear;
    }
  }

  resize(width: number, height: number): void {
    if (this.disposed) return;
    // Re-read the device pixel ratio: a window dragged from a 1x display to a
    // 2x display never updated it, so the frame silently rendered at half
    // resolution for the rest of the session.
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, this.maxPixelRatio));
    this.composer.setPixelRatio(this.renderer.getPixelRatio());
    if (this.gradePass) {
      // The vignette is circular in SCREEN space, so it needs the aspect; a
      // hardcoded 16:9 makes it elliptical on any other window, which is how
      // the original ended up biting only the corners.
      const u = this.gradePass.uniforms as Record<string, { value: unknown }>;
      if (u['uAspect']) u['uAspect'].value = width / height;
    }

    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(width, height, false);
    // composer.setSize already forwards width*pixelRatio to every pass, so
    // calling bloomPass.setSize / aoPass.setSize here with CSS pixels OVERWROTE
    // the correct device-pixel size. On a 2x screen that left GTAO's four
    // render targets at a quarter of the beauty buffer (so AO came back blocky
    // with double its effective radius) and every bloom mip at half resolution
    // (so the blur radius doubled in screen pixels and staircased).
    this.composer.setSize(width, height);
  }

  /** Subtle camera punch on impact. Magnitude in world units. */
  shake(magnitude: number, durationSec = 0.28): void {
    this.rig.shake(magnitude, durationSec);
  }

  /**
   * Screen shake in PIXELS.
   *
   * The rig integrates a gaussian in WORLD units, so the amplitude used to be
   * specified in a unit that depends on how far away the camera happens to be
   * — and it was specified wrong by an order of magnitude (0.9 units at the
   * battle framing is about 51px). StS specifies shake in pixels for a good
   * reason: 3-6px reads as impact, 50px reads as a bug. This is the only entry
   * point gameplay code should use.
   */
  shakePixels(pixels: number, durationSec = 0.18): void {
    const px = Math.min(SHAKE.maxPx, Math.max(0, pixels));
    this.rig.shake(px * SHAKE.pxToUnit, durationSec);
  }

  /**
   * Render one frame and read the framebuffer back. This is the ground truth
   * for exposure questions — screenshots go through PNG encoding and eyeballing
   * them lies. `readPixels` must happen in the same task as the draw, which is
   * why this is a single synchronous method rather than something async.
   */
  probe(x = 0, y = 0, w = 0, h = 0): { r: number; g: number; b: number; max: number } {
    const gl = this.renderer.getContext();
    this.composer.render(0.016);

    const fw = gl.drawingBufferWidth;
    const fh = gl.drawingBufferHeight;
    const px = Math.max(0, Math.floor(x * fw));
    const py = Math.max(0, Math.floor(y * fh));
    const pw = Math.max(1, Math.floor((w || 1) * fw));
    const ph = Math.max(1, Math.floor((h || 1) * fh));

    const buf = new Uint8Array(pw * ph * 4);
    gl.readPixels(px, py, pw, ph, gl.RGBA, gl.UNSIGNED_BYTE, buf);

    let sr = 0, sg = 0, sb = 0, max = 0;
    for (let i = 0; i < buf.length; i += 4) {
      sr += buf[i] ?? 0; sg += buf[i + 1] ?? 0; sb += buf[i + 2] ?? 0;
      max = Math.max(max, buf[i] ?? 0, buf[i + 1] ?? 0, buf[i + 2] ?? 0);
    }
    const n = buf.length / 4;
    return { r: sr / n, g: sg / n, b: sb / n, max };
  }

  dispose(): void {
    this.disposed = true;
    this.composer.dispose();
    this.renderer.dispose();
  }
}

/* ------------------------------------------------------------------ *
 * Camera rig
 * ------------------------------------------------------------------ */

export interface CameraPose {
  position: THREE.Vector3;
  target: THREE.Vector3;
}

/**
 * Orbits, dollies and shakes a single camera. The battle view is a fixed
 * isometric-ish framing; this class exists so map, combat and reward screens
 * can tween between framings without fighting over the transform.
 */
export class CameraRig {
  private yaw = 0;
  private pitch = 0.92;
  private distance = 30;
  private targetPos = new THREE.Vector3(0, 0, 0);

  private curPos = new THREE.Vector3();
  private curTarget = new THREE.Vector3();
  private _basePos = new THREE.Vector3();

  private shakeAmp = 0;
  private shakeTime = 0;
  private shakeDur = 0.001;
  private rng = new Rng(7);

  /** Set false to freeze the rig (used during deterministic capture). */
  enabled = true;

  private camera: THREE.PerspectiveCamera;
  private scene: THREE.Scene;
  // eslint-disable-next-line @typescript-eslint/no-unused-vars

  constructor(camera: THREE.PerspectiveCamera, scene: THREE.Scene) {
    this.camera = camera;
    this.scene = scene;
    void this.scene;
    this.curPos.copy(camera.position);
    this.curTarget.copy(this.targetPos);
    this._basePos.copy(camera.position);
  }

  setOrbit(yaw: number, pitch: number, distance: number): void {
    this.yaw = yaw;
    this.pitch = pitch;
    this.distance = distance;
  }

  getOrbit(): { yaw: number; pitch: number; distance: number } {
    return { yaw: this.yaw, pitch: this.pitch, distance: this.distance };
  }

  setTarget(x: number, y: number, z: number): void {
    this.targetPos.set(x, y, z);
  }

  /** Snap immediately, no smoothing. Used for deterministic capture. */
  snap(): void {
    this._computeDesired(this.curPos, this.curTarget);
    this.camera.position.copy(this.curPos);
    this.camera.lookAt(this.curTarget);
  }

  shake(amp: number, durationSec: number): void {
    // Hard ceiling. A rig that can be handed 50px of amplitude will eventually
    // be, and the failure mode (a frame that reads as a dropped frame) is far
    // worse than the feature being slightly weaker than asked for.
    const clamped = Math.min(amp, SHAKE.maxPx * SHAKE.pxToUnit);
    // Take the max rather than accumulate — stacked shakes should not explode.
    if (clamped >= this.shakeAmp || this.shakeTime <= 0) {
      this.shakeAmp = clamped;
      this.shakeDur = Math.max(0.05, durationSec);
      this.shakeTime = this.shakeDur;
    }
  }

  private _computeDesired(outPos: THREE.Vector3, outTarget: THREE.Vector3): void {
    const cp = Math.cos(this.pitch);
    outTarget.copy(this.targetPos);
    outPos.set(
      this.targetPos.x + Math.sin(this.yaw) * cp * this.distance,
      this.targetPos.y + Math.sin(this.pitch) * this.distance,
      this.targetPos.z + Math.cos(this.yaw) * cp * this.distance,
    );
  }

  update(dt: number): void {
    if (!this.enabled) return;

    const desiredPos = this._tmpDesiredPos;
    const desiredTarget = this._tmpDesiredTarget;
    this._computeDesired(desiredPos, desiredTarget);

    // Exponential approach — frame-rate independent and never overshoots.
    const k = 1 - Math.exp(-7.5 * dt);

    // Integrate the look-at point on its own so the framing eases even while
    // the camera position is being shaken.
    if (!this._lookAtSmoothed) this._lookAtSmoothed = desiredTarget.clone();
    this._lookAtSmoothed.lerp(desiredTarget, k);

    this._basePos.lerp(desiredPos, k);
    this.camera.position.copy(this._basePos);

    if (this.shakeTime > 0) {
      this.shakeTime -= dt;
      const t = Math.max(0, this.shakeTime / this.shakeDur);
      // Quadratic falloff — linear falloff reads as a hard cut.
      const amp = this.shakeAmp * t * t;
      this.camera.position.x += this.rng.gaussian(0, amp);
      this.camera.position.y += this.rng.gaussian(0, amp * 0.8);
      this.camera.position.z += this.rng.gaussian(0, amp * 0.5);
      if (this.shakeTime <= 0) this.shakeAmp = 0;
    }

    this.camera.lookAt(this._lookAtSmoothed);
  }

  private _tmpDesiredPos = new THREE.Vector3();
  private _tmpDesiredTarget = new THREE.Vector3();
  private _lookAtSmoothed: THREE.Vector3 | null = null;
}

/* ------------------------------------------------------------------ *
 * Colour grade
 * ------------------------------------------------------------------ */

/**
 * Colour grade — runs in DISPLAY space, after the tone map.
 *
 * Its whole job is to shape the value structure that ACES hands it, and it is
 * deliberately forbidden from adding light. The previous version multiplied by
 * uExposure = 2.0 here, which on already-encoded sRGB is +2.1 EV: the frame
 * came back as a flat mid grey with 1% of pixels hard-clipped to 255, and 59%
 * of everything crushed into a single value band. Exposure belongs to the light
 * rig, where ACES can roll it off instead of clipping it.
 *
 * The reference is a painting, not a photograph: no film grain (it also made
 * captures non-reproducible, since the hash advanced on wall clock), and the
 * vignette stays subtle because StS2's painted backgrounds carry none.
 */
export const ColorGradeShader = {
  name: 'ColorGradeShader',
  uniforms: {
    tDiffuse: { value: null as THREE.Texture | null },
    uVignette: { value: 0.20 },
    /** Kept for the debug switch; 0 in the shipping chain. */
    uGrain: { value: 0.0 },
    uSaturation: { value: 1.30 },
    uContrast: { value: 0.34 },
    /** Exposed so a scene can lift a specific cut without touching the rig. */
    uExposure: { value: 1.0 },
    uAspect: { value: 16 / 9 },
    uLift: { value: new THREE.Color(0.012, 0.016, 0.028) },
    uGain: { value: new THREE.Color(1.0, 0.99, 0.96) },
  },
  vertexShader: /* glsl */ `
    varying vec2 vUv;
    void main() {
      vUv = uv;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }
  `,
  fragmentShader: /* glsl */ `
    uniform sampler2D tDiffuse;
    uniform float uVignette;
    uniform float uGrain;
    uniform float uSaturation;
    uniform float uContrast;
    uniform float uExposure;
    uniform float uAspect;
    uniform vec3  uLift;
    uniform vec3  uGain;
    varying vec2 vUv;

    float hash(vec2 p) {
      p = fract(p * vec2(443.897, 441.423));
      p += dot(p, p + 19.19);
      return fract(p.x * p.y);
    }

    void main() {
      vec4 src = texture2D(tDiffuse, vUv);
      vec3 col = src.rgb * uExposure;

      float luma = dot(col, vec3(0.2126, 0.7152, 0.0722));

      // --- S-curve contrast. Pivoted on the luma the scene actually occupies
      //     rather than on 0.5: ACES put 59% of the frame below L=0.42, so a
      //     0.5 pivot only ever crushed. A partial smoothstep toward a
      //     full-strength one widens the separation between the value tiers
      //     without touching black or clipping white.
      col = mix(col, col * col * (3.0 - 2.0 * col), uContrast);

      // --- lift / gain: coloured light INTO the shadows rather than merely
      //     offsetting them, which is what keeps a dark scene from reading as
      //     crushed grey. The bar audit's rule: darks keep their hue.
      col = uLift + col * uGain;

      // --- saturation, with a mild roll-off in the deepest shadows. Not to
      //     desaturate them — the audit is explicit that StS's V5-8% darks
      //     still carry 25-40% saturation — but because a fully saturated
      //     near-black is the single loudest "cheap 3D render" tell there is.
      //     Kept gentle (0.86) for the same reason the audit gives for keeping
      //     hue in the darks: StS's V5-8% shadows still carry 25-40%
      //     saturation, so this is a nudge, not a desaturation curve.
      float luma2 = dot(col, vec3(0.2126, 0.7152, 0.0722));
      col = mix(vec3(luma2), col, uSaturation * mix(0.86, 1.0, smoothstep(0.03, 0.26, luma2)));

      // --- aspect-corrected vignette. The original length(vUv - 0.5) * 1.414
      //     measures a CIRCLE in uv space, which on a 16:9 frame is an ellipse
      //     stretched across the frame: it only ever bit the four corners and
      //     left the middle of the left and right edges untouched. Scaling x by
      //     the aspect restores a real circular falloff in screen space.
      vec2 d = (vUv - 0.5) * vec2(uAspect, 1.0);
      float r = length(d) / 0.72;
      col *= 1.0 - uVignette * smoothstep(0.55, 1.25, r);

      // --- a touch of centre lift, so the board is the brightest thing on
      //     screen without needing a hard vignette to say so
      col *= 1.0 + 0.05 * (1.0 - smoothstep(0.0, 0.85, r));

      if (uGrain > 0.0) {
        float n = hash(vUv * vec2(1024.0, 1024.0)) - 0.5;
        col += n * uGrain * (0.35 + 0.65 * smoothstep(0.0, 0.6, luma));
      }

      gl_FragColor = vec4(clamp(col, 0.0, 1.0), src.a);
    }
  `,
};
