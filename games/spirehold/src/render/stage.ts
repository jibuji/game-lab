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

/**
 * Dispose every geometry and material under `root` — never their textures,
 * and never a Sprite's geometry (every Sprite shares one global quad; freeing
 * it forces all of them to re-upload). Textures are the same kind of shared
 * resource: the unit maps live in a module-level cache and the next boot
 * reads them straight back out of it.
 */
export function disposeTree(root: THREE.Object3D): void {
  root.traverse((o) => {
    const m = o as THREE.Mesh;
    if (!(o as THREE.Sprite).isSprite) m.geometry?.dispose?.();
    const mat = m.material as THREE.Material | THREE.Material[] | undefined;
    if (Array.isArray(mat)) for (const mm of mat) mm.dispose();
    else mat?.dispose();
  });
}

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
  /** Resolution multiplier from the settings screen; 1 = native. */
  private renderScale = 1;
  /** CSS-pixel surface size, kept so a ratio change can resize on its own. */
  private cssWidth = 0;
  private cssHeight = 0;

  constructor(opts: StageOptions = {}) {
    const width = opts.width ?? window.innerWidth;
    const height = opts.height ?? window.innerHeight;
    this.maxPixelRatio = opts.maxPixelRatio ?? 2;
    this.cssWidth = width;
    this.cssHeight = height;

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
    // tone curve entirely.
    //
    // MEASURED, not guessed. Eight exposures were captured off one live stage
    // in a single headless session and read with tools/lib/frame.mjs
    // (battle dialect, 1600x900):
    //
    //   exposure  meanL  crushed  tier.ground  tier.mid  tier.subj
    //     2.25     79.5     3.5%        6.9%      62.6%      30.0%
    //     1.70     64.5     6.1%       18.0%      69.0%      12.5%
    //     1.30     53.0    11.1%       37.3%      55.6%       6.7%
    //     1.00     43.6    28.7%       60.6%      34.5%       4.6%
    //     0.80     36.9    47.6%       76.5%      21.1%       2.1%
    //     0.60     30.1    73.0%       84.7%      13.2%       1.8%
    //
    // That table is the whole argument for why exposure alone cannot fix this
    // frame. `crushed` wants a LOW exposure and `midtone` wants a HIGH one: no
    // single multiply can put 38-82% of the frame under L32 AND keep 3-16% of
    // it in L80..191. Both are satisfiable at once only by a frame that is
    // BIMODAL — a large dark mass, a thin lit band, little in between — and a
    // multiply can never make a unimodal histogram bimodal. Exposure sets the
    // level; the curve in ColorGradeShader supplies the shape.
    //
    // 1.42 sits inside the 40-48 aim rather than at the bottom of the 25-52
    // band: at 1.15 the frame had the level but no lit band, and at 1.55 the
    // lawn fell out of the ground tier. Every number above was swept against
    // the live stage; see the table on the grade for what each knob bought.
    //
    // OVERRIDABLE, and that is not a convenience. The table above was swept
    // against one albedo; the `ground` track then moved that albedo, and the two
    // changes compound into a frame that is now too dark to pass. Exposure is
    // the one global that must be re-fitted whenever the albedo under it moves,
    // so `?exposure=1.8` has to be reachable without a rebuild:
    //   node tools/expose-sweep.mjs          # re-fits it against the law
    //
    // RE-FITTED at 2.17 after ground changed the albedo, from tools/expose-sweep.mjs
    // across 1.67..2.50. The sweep says something more useful than a number,
    // though: NO exposure fixes `terrain.png`, which stays at ground 88-94% and
    // subject 1-7% from end to end. Exposure cannot add a subject tier, because
    // a multiply cannot put mass into a band that has no lit objects in it. The
    // frame had swung from "no dark tier" to "all dark tier", and what it needs
    // is units and cards occupying V40-70 — which is what track/units and
    // track/cards are for. Until those land, this value is the best available,
    // not the right one.
    this.renderer.toneMappingExposure =
      readExposureOverride() ?? 2.17;
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;

    /* ---------------- scene ---------------- */
    this.scene = new THREE.Scene();
    // Matched to the bottom of the backdrop gradient so the card and the
    // clear colour never meet in a seam. #141a2a was S 74% — a saturated navy,
    // which is why the empty third of the frame read as a void rather than as
    // distance. The bar audit puts ground at V 8-20 WITH its hue intact.
    this.scene.background = new THREE.Color(FIELD.backdropTop);
    /* ---- Fog is this track's dark tier, and it is the only one available.
     *
     * The frame has no horizon in it. Measured against the live camera at the
     * battle framing (position 1.9 / 12.6 / 12.3, fov 34, looking at the
     * origin) the ground plane is 26 x 22 with its far edge at z = -11, and
     * the top-centre ray of the frustum hits the ground at z = -10.8. The
     * terrain's far edge therefore lands ON THE TOP EDGE of the picture, and
     * the two top corner rays miss the plane altogether and show
     * `scene.background` — that is the black wedge in the corner and it is
     * the voidPct failure, not a compositing accident.
     *
     * So there is nowhere to put scenery: anything tall enough to rise above
     * the far edge is also above the top of the frame, and the terrain itself
     * is the ground track's file. What is left is to make the far band of
     * TERRAIN read as the backdrop, which is precisely what aerial perspective
     * is for, and which has the advantage of being anchored to a colour this
     * project owns rather than to an albedo that track is actively changing.
     *
     * FogExp2 gives f = 1 - exp(-(d*rho)^2). At the old density of 0.019 the
     * board centre was 11% fogged and the far edge only 22% — eleven value
     * points of falloff, not enough to separate any tier. 0.050 reads 36% at
     * the board centre and 88% at the far edge: the board keeps its own value
     * and the horizon dissolves into the backdrop. It was swept at 0.000 /
     * 0.022 / 0.032 / 0.040 / 0.055 / 0.075 with the grade held fixed.
     *
     * The colour is FIELD.backdropTop, not FIELD.backdropBot. #0a0d10 is
     * L 12.6 as an albedo and lands near L 9 after ACES, which is under the
     * L12 neighbour gate.mjs probes for when it decides a pixel is a bare
     * void: a large smooth band sitting at L 9 reads as a void even though it
     * is not one. #101a16 is L 23.6, keeps 38% saturation and lands near L 17
     * on screen — dark enough for the ground tier, bright enough to have
     * structure around it.
     */
    this.scene.fog = new THREE.FogExp2(new THREE.Color(FIELD.backdropTop).getHex(), 0.050);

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
      //
      // 0.55 was tuned back when the frame was two stops brighter, so "bright"
      // meant something else: lit SURFACES crossed the threshold as well as
      // light sources, and the `vfx` scene spent 8.6% of the frame in the V>85
      // focus tier against a 5% ceiling with four hot spots competing. 0.72
      // leaves the emissive cores — the only thing above 0.7 linear in this
      // scene — still blooming, and stops the lit lawn from doing it too.
      this.bloomPass = new UnrealBloomPass(
        new THREE.Vector2(width, height),
        0.85,  // strength
        0.70,  // radius
        0.72,  // threshold, in LINEAR luminance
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
       painted sky-to-ground falloff that costs one draw call and no light.

       SIZE, measured. The card used to be 110 x 34 standing at z = -34, which
       was sized for a camera that framed the horizon. This one does not: with
       the ground plane at 26 x 22 and its far edge at z = -11, the frustum's
       top-CENTRE ray lands at z = -10.8 (inside the plane) and the two top
       CORNER rays miss the plane altogether. At z = -34 they arrive at
       x = -36, y = -15 — 2 units below the old card's bottom edge — so both
       top corners were showing `scene.background` as a bare black wedge. At
       z = -44 the same corner ray arrives at x = -46, y = -22, and the
       isolation cameras (`chrome` sits 9 units out, `terrain` 21) arrive no
       higher, so 300 x 170 covers every ray this rig can produce. It is
       behind the terrain on every ray the terrain covers, so the only cost is
       the fill.

       The gradient floor is FIELD.backdropTop, the same colour the fog
       resolves to, so the terrain dissolves INTO the card instead of stopping
       at an edge against a different dark. The old floor was #0a0c12 — three
       value points darker than the fog — which is precisely what made the far
       edge read as a seam. */
    const cw = 8, ch = 256;
    const cv = document.createElement('canvas');
    cv.width = cw; cv.height = ch;
    const cg = cv.getContext('2d')!;
    const grad = cg.createLinearGradient(0, 0, 0, ch);
    grad.addColorStop(0.0, FIELD.backdropTop);
    grad.addColorStop(0.52, FIELD.backdropTop);
    grad.addColorStop(1.0, FIELD.backdropBot);
    cg.fillStyle = grad;
    cg.fillRect(0, 0, cw, ch);
    const gradTex = new THREE.CanvasTexture(cv);
    gradTex.colorSpace = THREE.SRGBColorSpace;

    const card = new THREE.Mesh(
      new THREE.PlaneGeometry(300, 170),
      new THREE.MeshBasicMaterial({ map: gradTex, depthWrite: false, fog: false }),
    );
    card.position.set(0, 0, -44);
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
     *
     * MEASURED, and this is the rig's real defect. The intensities used to be
     * 2.2 of key against 0.42 + 0.62 + 0.32 = 1.36 of fill, rim and
     * hemisphere. A surface facing up receives roughly the sum, so the
     * effective key:shadow ratio on the lawn was about 1.6:1 — nowhere near
     * the 5:1..8:1 the contract asks for, and the reason 62% of the frame sat
     * in one value band: there was no light anywhere in the scene that could
     * put a lit plane next to a shadowed one.
     *
     * Swept live, with the grade held fixed (battle dialect):
     *
     *   key/fill/rim/hemi   meanL  crushed  ground   mid  topHue
     *     2.2/0.42/0.62/0.32   34.4    54.3%   78.4%  19.4%   0.32
     *     3.0/0.28/0.45/0.16   39.3    42.1%   69.5%  28.1%   0.42
     *     3.6/0.22/0.38/0.12   43.6    30.4%   60.3%  37.3%   0.53
     *     4.5/0.18/0.32/0.10   50.3    17.7%   46.1%  50.8%   0.62
     *
     * That is the whole structural argument in one table: the RATIO is what
     * splits the histogram, and no tone curve can substitute for it. 3.0 /
     * 0.28 / 0.45 / 0.16 puts the key at 6.3:1 against fill+hemisphere, the
     * middle of the contract's range, and keeps the lawn inside the value
     * band the ground track's albedos were authored for.
     */

    /* Key: warm sun, high, front-left. The only shadow caster. */
    const key = new THREE.DirectionalLight(0xfff2e0, 3.0);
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
    const fill = new THREE.DirectionalLight(0x6a8cc4, 0.28);
    fill.position.set(-16, 12, -10);
    fill.castShadow = false;
    s.add(fill);

    /* Rim: from behind and above. This is what makes units pop off the
       ground, and it is the light people skip and then wonder why the board
       looks flat. */
    const rim = new THREE.DirectionalLight(0x88bbff, 0.45);
    rim.position.set(-6, 9, -22);
    rim.castShadow = false;
    s.add(rim);

    /* Sky/ground bounce. Its ground colour is the board's own olive, so the
       bounce off the terrain is tinted by the terrain. */
    const hemi = new THREE.HemisphereLight(0x9fc4ff, 0x3a3226, 0.16);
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

  /**
   * Resolution multiplier for the 3D pipeline — the settings screen's Render
   * Scale row. The UI overlay is unaffected: it is already 1 unit = 1 px.
   */
  setRenderScale(scale: number): void {
    if (scale === this.renderScale) return;
    this.renderScale = scale;
    this.applyPixelRatio();
  }

  /** One formula for every place the pixel ratio changes: boot, resize, scale. */
  private applyPixelRatio(): void {
    const pr = Math.min(window.devicePixelRatio * this.renderScale, this.maxPixelRatio);
    this.renderer.setPixelRatio(pr);
    this.composer.setPixelRatio(pr);
    // Buffer size follows the ratio only through setSize.
    this.renderer.setSize(this.cssWidth, this.cssHeight, false);
    // composer.setSize already forwards width*pixelRatio to every pass, so
    // calling bloomPass.setSize / aoPass.setSize with CSS pixels OVERWRITES the
    // correct device-pixel size: on a 2x screen GTAO's four render targets came
    // back at a quarter of the beauty buffer (blocky AO, double-radius bloom).
    this.composer.setSize(this.cssWidth, this.cssHeight);
  }

  resize(width: number, height: number): void {
    if (this.disposed) return;
    this.cssWidth = width;
    this.cssHeight = height;
    // Re-read the device pixel ratio: a window dragged from a 1x display to a
    // 2x display never updated it, so the frame silently rendered at half
    // resolution for the rest of the session.
    this.applyPixelRatio();
    if (this.gradePass) {
      // The vignette is circular in SCREEN space, so it needs the aspect; a
      // hardcoded 16:9 makes it elliptical on any other window, which is how
      // the original ended up biting only the corners.
      const u = this.gradePass.uniforms as Record<string, { value: unknown }>;
      if (u['uAspect']) u['uAspect'].value = width / height;
    }

    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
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
    // Backdrop and friends; anything still parented under the scene that the
    // run's own dispose did not already reap.
    disposeTree(this.scene);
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
 * Its job is to shape the value structure ACES hands it, and it is forbidden
 * from adding light. The previous version multiplied by uExposure = 2.0 here,
 * which on already-encoded sRGB is +2.1 EV: the frame came back as a flat mid
 * grey with 1% of pixels hard-clipped to 255, bypassing ACES's shoulder. That
 * is fixed — exposure is `renderer.toneMappingExposure` now, in linear space.
 *
 * What is here instead is a VALUE CURVE, and the reason it has to exist is
 * arithmetic rather than taste. Measured across eight exposures off one live
 * stage (see the table on toneMappingExposure), no multiply can satisfy the
 * law: `crushed` needs a low exposure and `midtone` needs a high one, and the
 * frame's histogram has exactly one lump in it. A multiply slides a lump along
 * an axis; it cannot split one. Only a curve that bends one end down and
 * leaves the other end alone turns a midtone mush into the bimodal thing the
 * law describes — a large dark mass under a thin lit band.
 *
 * Three properties this curve has and a naive one does not:
 *
 *  1. It runs on LUMA and rescales RGB by the ratio, so a pixel's hue and
 *     saturation are untouched by the curve itself. Applying a curve per
 *     channel (which is what `col*col*(3-2col)` did) moves each channel by a
 *     different amount and therefore *rotates* hue as a function of value:
 *     the same dark green lands in a different place on the wheel at L20 and
 *     at L60. That is why the old shadows measured as neutral AO black.
 *
 *  2. uBlack is SUBTRACTED. This is the line the whole project is fighting:
 *     you do not make a bright frame legible by raising its floor. A
 *     subtraction can only ever move the bottom of the histogram down, which
 *     is the direction that creates a dark tier instead of erasing one.
 *
 *  3. The shadow tint is a same-luminance MIX, not an add. The old uLift
 *     added (0.012, 0.016, 0.028) to every pixel, which is a raise of the
 *     black point wearing a colour: it bought hue by spending value, and on a
 *     frame that is 60% shadow it spends it on 60% of the pixels. Scaling a
 *     saturated dark colour to the pixel's own luma gives the hue for free.
 *
 * The reference is a painting, not a photograph: no film grain (it also made
 * captures non-reproducible, since the hash advanced on wall clock), and the
 * vignette stays subtle because StS2's painted backgrounds carry none.
 */
export const ColorGradeShader = {
  name: 'ColorGradeShader',
  uniforms: {
    tDiffuse: { value: null as THREE.Texture | null },
    /* --- value curve ------------------------------------------------ */
    /** Black point, SUBTRACTED from luma before the curve. Display units.
        Swept 0.00 / 0.03 / 0.055 / 0.09 / 0.11: it is the single biggest
        mover of tier.ground (57% -> 84% across that range) and of crushed
        (22% -> 69%). */
    uBlack: { value: 0.105 },
    /** Body curve exponent. 1.0 = linear; below 1 the midtones rise relative
        to the toe, which is what opens a lit band over a dark mass. Swept
        0.68 / 0.78 / 0.85 / 0.90 / 1.0. */
    uGamma: { value: 0.85 },
    /** Post-curve level. Pairs with uBlack: a deeper toe with more scale
        trades ground for crushed without moving meanL. uBlack 0.090 with
        uScale 1.20 sat at mid 34.3% against a 36% ceiling and crushed 38.8%
        against a 38% floor — both bands one step from failing. 0.105 / 1.26
        moves both inward (mid 30.6%, crushed 45.0%) for 2.7 points of meanL. */
    uScale: { value: 1.26 },
    /** Highlight rationing. `t/(1+t)` above uKneeAt, exactly the identity
        below it. This is what keeps tier.focus rationed. */
    uKnee: { value: 0.55 },
    uKneeAt: { value: 0.62 },

    /* --- darks keep their hue ---------------------------------------- */
    /** Dark, saturated; mixed in at the pixel's OWN luminance, so the shadow
        gains hue and saturation without gaining a single value point.

        UNITS, and this is not a detail. The grade runs in DISPLAY space, after
        OutputPass. A THREE.Color built from '#101a16' holds LINEAR components
        (0.0056, 0.0103, 0.0087) because ColorManagement converts on
        construction, and mixing that into a display-referred signal made the
        tint 10x too dark, so the shadow mix was scaling a near-black colour
        UP by luma/0.0092 — roughly a ten-fold over-bright. convertLinearToSRGB
        puts it back in the space the maths is in, which is the only reason the
        luma-preserving mix actually preserves luma. */
    uShadowTint: { value: new THREE.Color(FIELD.backdropTop).convertLinearToSRGB() },
    /** How hard the mix is. Swept 0.60 / 0.85 / 0.95 / 1.0. */
    uShadowMix: { value: 0.95 },
    /** Luma at which the tint has fully handed back to the pixel. Swept
        0.16 / 0.26 / 0.34. At 0.16 the tint stops above the dark tier and
        the shadow hue never lands; at 0.34 it drags the whole lower midtone
        band green (topHueShare 0.47). 0.26 is where the darks read as
        COLOURED night — shadowHue 140, shadowSat 0.36 — and nothing else. */
    uShadowEnd: { value: 0.26 },
    /** Luma FLOOR for the tint, so the deepest shadow converges on a dark
        COLOURED value instead of on zero.

        uBlack subtracts 0.09, which is L23: every surface under that lands on
        pure #000000, and gate.mjs calls a pixel with L<5 and no neighbour
        above L12 a bare void. That is exactly the failure the contract names —
        "never expose a bare void" — and the reference never has one either,
        because its darkest paint is still coloured. This floor does not raise
        the black point in any meaningful sense: it affects the ~3% of the
        frame that was already at zero, lifting it to L~10, and moves meanL by
        less than 0.2. */
    uShadowFloor: { value: 0.040 },

    /* --- shaped falloff ---------------------------------------------- */
    /** Corner term only. StS2's painted backgrounds carry no lens vignette. */
    uVignette: { value: 0.09 },
    /** The shaped part: three separate edges, not one radial sweep.
        Swept 0.00 / 0.14 / 0.18 / 0.20 / 0.26 / 0.30 / 0.42. It is the second
        biggest mover of tier.ground after the black point, which is why it
        is deliberately small: at 0.30 the corners fall out of structure. */
    uFallTop: { value: 0.14 },
    uFallBot: { value: 0.12 },
    uFallSide: { value: 0.13 },
    /** Where the shaped falloff begins, per axis, in 0..1 edge distance. */
    uFallStart: { value: 0.58 },

    /** Kept for the debug switch; 0 in the shipping chain. */
    uGrain: { value: 0.0 },
    /* Deliberately near 1.0. The old grade ran at 1.30 and the frame measured
       meanSat 0.47 with a single hue bucket owning 35-40% of it: pushing
       saturation on a frame that is 60% lawn does not make it richer, it just
       makes the lawn's own hue louder. 1.16 is the floor that keeps meanSat
       inside 0.40..0.62 after the shadow tint stopped over-brightening (see
       uShadowTint); above that the neon-lawn failure starts coming back. */
    uSaturation: { value: 1.16 },
    uSatShadow: { value: 0.88 },
    /** Exposed so a scene can lift a specific cut without touching the rig. */
    uExposure: { value: 1.0 },
    uAspect: { value: 16 / 9 },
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
    uniform float uSatShadow;
    uniform float uExposure;
    uniform float uAspect;
    uniform float uBlack;
    uniform float uGamma;
    uniform float uScale;
    uniform float uKnee;
    uniform float uKneeAt;
    uniform vec3  uShadowTint;
    uniform float uShadowMix;
    uniform float uShadowEnd;
    uniform float uShadowFloor;
    uniform float uFallTop;
    uniform float uFallBot;
    uniform float uFallSide;
    uniform float uFallStart;
    varying vec2 vUv;

    const vec3 LW = vec3(0.2126, 0.7152, 0.0722);

    float hash(vec2 p) {
      p = fract(p * vec2(443.897, 441.423));
      p += dot(p, p + 19.19);
      return fract(p.x * p.y);
    }

    /**
     * The value curve. Monotone, C1, defined on [0,1], and it does three
     * separable jobs so each can be measured on its own:
     *
     *   subtract  a black point  (darkens only the bottom of the histogram)
     *   gamma     bend the body   (opens the lit band over the dark mass)
     *   shoulder  ration the top  (keeps focus from spreading)
     *
     * The shoulder is built on the EXCESS over the knee, and it must PASS THE
     * KNEE THROUGH. Two ways to write it look right and are not:
     *
     *   knee + over/(1+over)          wrong: constant below the knee
     *   knee + (1-knee)*t/(1+t)       wrong: constant below the knee
     *
     * Both collapse to uKneeAt for every input under it. Since the curve is
     * applied as col *= curve(luma)/luma, a constant curve output is a constant
     * LUMA output — the frame measures p25/p50/p75/p95 all within one point of
     * 158, and every band in the law collapses at the same time. The t < 0
     * branch is what keeps the identity below the knee, and it is one line.
     *
     * Above it, t/(1+t) has d/dt = 1 at t = 0 so the join is C1, and it
     * asymptotes to 1.0, so nothing can reach the focus tier by accident.
     */
    float valueCurve(float L) {
      float x = max(0.0, L - uBlack) / max(1.0 - uBlack, 1e-3);
      x = pow(x, uGamma) * uScale;
      float t = (x - uKneeAt) / max(1.0 - uKneeAt, 1e-3);
      return uKneeAt + (1.0 - uKneeAt) * (t < 0.0 ? t : mix(t, t / (1.0 + t), uKnee));
    }

    void main() {
      vec4 src = texture2D(tDiffuse, vUv);
      vec3 col = src.rgb * uExposure;

      /* ---- 1. the value curve, in luma, hue- and saturation-preserving.
         The ratio is clamped so a single hot channel cannot be dragged past
         1.0 by a bright neighbour's luma; the final clamp still runs. */
      float luma = dot(col, LW);
      float curved = valueCurve(luma);
      col *= min(curved / max(luma, 1e-4), 8.0);

      /* ---- 2. darks keep their hue. Mix toward a saturated dark AT THE
         PIXEL'S OWN LUMINANCE, so this adds colour and saturation and adds
         exactly zero value — except below uShadowFloor, where the tint has a
         floor of its own so the deepest shadow converges on a dark COLOURED
         value rather than on #000000. A black-point subtraction with no floor
         guarantees a bare void; the reference has none. */
      float luma2 = dot(col, LW);
      float tintLuma = max(dot(uShadowTint, LW), 1e-4);
      float sw = uShadowMix * (1.0 - smoothstep(0.0, uShadowEnd, luma2));
      col = mix(col, uShadowTint * (max(luma2, uShadowFloor) / tintLuma), sw);

      /* ---- 3. saturation, with a mild roll-off in the deepest shadows.
         Not to desaturate them — the audit is explicit that StS's V5-8%
         darks still carry 25-40% saturation — but because a fully saturated
         near-black is the loudest "cheap 3D render" tell there is. */
      float luma3 = dot(col, LW);
      col = mix(vec3(luma3), col, uSaturation * mix(uSatShadow, 1.0, smoothstep(0.03, 0.26, luma3)));

      /* ---- 4. shaped falloff. StS does not put a lens on its paintings; it
         frames them. Three separable edges — distance at the top, foreground
         lip at the bottom, and the two sides — rather than one radial sweep,
         which on a 16:9 frame can only ever bite the four corners. The corner
         term below keeps the diagonals from going dead flat. */
      vec2 d = vUv - 0.5;
      float up   = smoothstep(uFallStart, 1.0, vUv.y);
      float down = smoothstep(uFallStart * 0.72, 0.0, vUv.y);
      float side = smoothstep(uFallStart, 1.0, abs(d.x) * 2.0 * (uAspect / (16.0 / 9.0)));
      float fall = uFallTop * up + uFallBot * down + uFallSide * side;
      float r = length(d * vec2(uAspect, 1.0)) / 0.72;
      col *= 1.0 - clamp(fall + uVignette * smoothstep(0.62, 1.30, r), 0.0, 0.92);

      if (uGrain > 0.0) {
        float n = hash(vUv * vec2(1024.0, 1024.0)) - 0.5;
        col += n * uGrain * (0.35 + 0.65 * smoothstep(0.0, 0.6, luma));
      }

      gl_FragColor = vec4(clamp(col, 0.0, 1.0), src.a);
    }
  `,
};

/**
 * `?exposure=N` on the page URL overrides `toneMappingExposure`.
 *
 * Exposure is the one global that every albedo change invalidates, and it has
 * to be re-fitted by measurement rather than by feel (see the sweep table on
 * `toneMappingExposure` for why a single multiply cannot satisfy the law). A
 * knob that needs a rebuild to turn is a knob that never gets re-fitted.
 */
function readExposureOverride(): number | null {
  if (typeof location === 'undefined') return null;
  const raw = new URLSearchParams(location.search).get('exposure');
  if (!raw) return null;
  const n = Number(raw);
  return Number.isFinite(n) && n > 0.05 && n < 12 ? n : null;
}
