/**
 * vfx.ts — the impact layer.
 *
 * The audit's finding was not "the effects are weak", it was "there is no
 * effect". A tower resolved its damage on the frame it fired, so nothing ever
 * travelled down the lane; a hit was a 133ms full-silhouette white flash, which
 * reads as a broken shader rather than as a strike; `combat.ts` emits a `shake`
 * event specifically when an enemy lands a hit and nothing subscribed to it, so
 * being attacked was completely silent on screen. Spirehold's target is StS2's
 * line, and that line is not "pretty" — it is "every action has a visible
 * consequence within 60ms".
 *
 * This module is the layer that owns those consequences. It is deliberately
 * decoupled from the board: it is handed a scene, a ticker and a stream of
 * events, and it knows nothing about enemies, towers or cells. It never polls
 * the simulation for target positions unless the caller hands it a getter, and
 * it never allocates per spawn.
 *
 * Three rules it exists to enforce, all of them from the audit:
 *
 * 1. Nothing in the transient layer news a canvas, a CanvasTexture or a
 *    material at spawn time. Every object comes from a `Pool`, and each pooled
 *    object owns exactly one canvas and one CanvasTexture for its whole life;
 *    re-using it means redrawing the canvas and setting `needsUpdate`. (One
 *    canvas shared by a whole pool would make 16 live numerals all show the
 *    last number drawn.)
 * 2. Light has to be light. A bolt only reads as a source if it clears the
 *    bloom threshold, and the threshold is compared against LINEAR luminance —
 *    so the intensity is derived per colour instead of being a fixed number
 *    that happens to work for the ivory types and not for the orange one.
 * 3. Impact is small and short. StS's screen shake is 3-6px for under 180ms;
 *    the old call point passed 0.9 WORLD units (about 51px), which reads as a
 *    dropped frame.
 */
import * as THREE from 'three';
import { Pool } from '../core/pool';
import { clamp, clamp01, ease, hexToRgb, lerp, mixHex, shadeHex } from '../core/math';
import type { Rng } from '../core/rng';
import type { Ticker } from '../core/tween';
import { BAR, C, M, SHAKE, T } from '../design/tokens';
import type { DamageType } from '../game/types';

/* ================================================================== *
 * Local constants.
 *
 * These are the values this module needs that tokens.ts does not carry yet.
 * They are here rather than in tokens.ts only because this file is not allowed
 * to edit it; the names in `whatToWireUp` are the ones that should move.
 * ================================================================== */

/** Projectile geometry and flight. */
const BOLT = {
  /** Source-art spec: a bolt is a 0.24-unit ball. */
  radius: 0.12,
  /** World units per second. Duration is therefore distance/12, which makes a
      long shot visibly slower than a short one — the reason a trajectory
      channel reads as a channel instead of a blink. */
  speed: 12,
  /** Per-bolt lateral offset when a shot splits. The separation is 2x this
      (0.12), because two bolts 0.06 apart inside a 0.24-diameter ball do not
      read as two bolts at all. */
  splitOffset: 0.06,
  /** Floor for a point-blank shot, so the bolt is not a single-frame event. */
  minFlight: 0.08,
  segments: 8,
} as const;

/** Bloom. stage.ts runs UnrealBloomPass at threshold 0.55 in LINEAR luminance. */
const BLOOM = {
  /** The threshold the bolt must cross to bloom at all. */
  threshold: 0.55,
  /** Where the bolt's emissive core is aimed: the threshold plus margin, so
      the bolt blooms through the ACES roll-off that follows. */
  target: 0.85,
  minIntensity: 1.2,
  maxIntensity: 3.0,
} as const;

/** Impact flash: 0.5-unit additive billboard, 60ms, scale 0.6 -> 1.4. */
const IMPACT = {
  /** Base diameter in world units; the animated scale multiplies this. */
  size: 0.5,
  scaleFrom: 0.6,
  scaleTo: 1.4,
  /** 60ms. Long enough to register at 60fps (four frames), short enough that
      it cannot be confused with the death collapse 90ms later. */
  sec: 0.06,
} as const;

/** Damage numerals. */
const NUMBER = {
  /**
   * Ink height of a normal numeral, in world units.
   *
   * Measured, not chosen: 1 world unit is 56.6 screen px at the battle framing
   * (SHAKE.pxToUnit), so T.damage's 34px is 0.60 units of em box and 0.55 of
   * ink. The crit tier is derived from the token RATIO (54/34) rather than
   * given its own number, because damage/damageCrit are two rungs of one
   * ladder and a hand-picked second number is how ladders drift.
   */
  worldH: 0.55,
  /** Pop window from M.damagePop: overshoot to 1.25x, then settle to 1x. */
  popSec: 0.18,
  settleSec: 0.10,
  /** Scale ladder inside the pop window. */
  overshoot: 1.25,
  /** Rasterisation only — see `_drawNumber`. Cannot affect on-screen size. */
  canvasW: 384,
  canvasH: 192,
  /** Scale a floater starts at before its first update. Not 0: a zero-scaled
      quad is a degenerate matrix, and not 1: a billboard that is briefly full
      size before its pop reads as a one-frame flicker at the wrong size. */
  birthScale: 1e-3,
  rasterFontPx: 122,
  /** Contour weight as a fraction of the font size. The audit's contour rule is
      a darkened own-hue at V 15-25, which on a 123px numeral is ~8px. */
  outlineEm: 0.06,
} as const;

/** Status tell above an enemy's head. */
const STATUS = {
  /** Ink height, world units. Same order as a damage numeral so the eye reads
      "something happened to this unit" without being asked to. */
  worldH: 0.35,
  /** 200ms pop, then hold, then a linear fade. A 200ms-only glyph is below the
      readable threshold for a status tell, and the tell has to survive the
      unit's own attack animation. */
  popSec: 0.2,
  holdSec: 0.15,
  fadeSec: 0.15,
  glyphInkPx: 115,
  outlineEm: 0.05,
} as const;

/** Ground shock ring: 0.4s, scale 0.4 -> 1.6, alpha 1 -> 0. */
const RING = {
  sec: 0.4,
  scaleFrom: 0.4,
  scaleTo: 1.6,
  /** Lifted off the board plane to stay out of z-fighting with the tiles. */
  lift: 0.02,
  canvas: 128,
} as const;

/** Particle bursts (spawn and death). */
const BURST = {
  spawnCount: 10,
  deathCount: 12,
  /** Deliberately additive: on a ground sitting at V 5-25 there is nothing a
      dark particle could darken, and an ember that emits is the only kind of
      death particle that reads at this board scale. */
  minLife: 0.35,
  maxLife: 0.62,
} as const;

/** Hit stop. Only the two cases the audit named. */
const HITSTOP = {
  /** Player-sim scale during the freeze. 0.15 is a stop you feel, not a pause. */
  scale: 0.15,
  crit: 0.06,
  kill: 0.04,
} as const;

/** Pool prewarm counts. Sized for the heaviest wave the board can run: a
    mortar volley on a 12-enemy wave is 12 bolts in the air at once. */
const PREWARM = { projectile: 24, spark: 32, floater: 16, ring: 8 } as const;

/** Per damage type, the colour a bolt / impact / numeral carries. */
const DMG_COLOR: Record<DamageType, string> = {
  physical: C.phys,
  fire: C.fire,
  frost: C.frost,
  lightning: C.lightning,
  poison: C.poison,
  arcane: C.arcane,
  holy: C.holy,
  void: C.voidEffect,
};

/* ------------------------------------------------------------------ *
 * Helpers
 * ------------------------------------------------------------------ */

const srgbToLinear = (c: number): number =>
  c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;

/** Rec.709 luminance in LINEAR space — the space the bloom threshold is in. */
const linearLum = (hex: string): number => {
  const c = hexToRgb(hex);
  return 0.2126 * srgbToLinear(c.x) + 0.7152 * srgbToLinear(c.y) + 0.0722 * srgbToLinear(c.z);
};

/**
 * Emissive intensity that puts a colour's core just above the bloom threshold.
 *
 * A fixed 1.2 does not work and the failure is silent: #ff6b1a (fire) has a
 * linear luminance of 0.32, so 1.2 x 0.32 = 0.38 and the bolt stays under 0.55
 * and is the one bolt in the game that never glows, while #e8e2d6 (physical)
 * clears it at 1.0 and glows twice as hard as it should. Deriving the number
 * per colour makes every damage type read as the same class of object.
 */
const emissiveFor = (hex: string): number =>
  clamp(BLOOM.target / Math.max(1e-4, linearLum(hex)), BLOOM.minIntensity, BLOOM.maxIntensity);

/**
 * The contour colour for a transient: the damage hue darkened into the audit's
 * V 15-25 band, mixed back toward BAR.textOutline.
 *
 * Pure black is what the audit flagged. BAR.textOutline is a warm near-black
 * (V~10) and carries a trace of hue already, so mixing the own-hue shadow into
 * it keeps the outline in the object's hue family — "every object is a contour
 * drawn in its OWN hue darkened", never a hole punched through the numeral.
 */
const OUTLINE_MIX = 0.35;
const outlineFor = (fill: string): string =>
  mixHex(BAR.textOutline, shadeHex(fill, 0.22), OUTLINE_MIX);

function makeCanvas(w: number, h: number): {
  canvas: HTMLCanvasElement;
  ctx: CanvasRenderingContext2D;
  tex: THREE.CanvasTexture;
} {
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('vfx: 2d canvas context unavailable');
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.minFilter = THREE.LinearFilter;
  tex.generateMipmaps = false;
  return { canvas, ctx, tex };
}

/** Radial falloff used by every round particle in this module. */
function paintBlob(ctx: CanvasRenderingContext2D, size: number): void {
  ctx.clearRect(0, 0, size, size);
  const r = size / 2;
  const g = ctx.createRadialGradient(r, r, 0, r, r, r);
  g.addColorStop(0, 'rgba(255,255,255,1)');
  g.addColorStop(0.32, 'rgba(255,255,255,0.62)');
  g.addColorStop(0.7, 'rgba(255,255,255,0.16)');
  g.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, size, size);
}

/** Soft annulus, so a ground ring is a shockwave and not a drawn circle. */
function paintRing(ctx: CanvasRenderingContext2D, size: number): void {
  ctx.clearRect(0, 0, size, size);
  const r = size / 2;
  const g = ctx.createRadialGradient(r, r, 0, r, r, r);
  g.addColorStop(0, 'rgba(255,255,255,0)');
  g.addColorStop(0.7, 'rgba(255,255,255,0)');
  g.addColorStop(0.85, 'rgba(255,255,255,0.95)');
  g.addColorStop(0.95, 'rgba(255,255,255,0.30)');
  g.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, size, size);
}

interface Ink {
  /** Total advance width including per-character tracking. */
  w: number;
  /** Ink height of the tallest glyph. */
  h: number;
  /** Distance from the alphabetic baseline to the top of the ink. */
  ascent: number;
}

const fontOf = (px: number, token: { weight: number; family: string }): string =>
  `${token.weight} ${px}px ${token.family}`;

/**
 * Measure a numeral's INK, not its em box.
 *
 * This is what makes the world-space size independent of the raster size and of
 * which of the four families in FONT.impact actually resolved: Fraunces, Kreon
 * and the Georgia fallback have different cap heights, so a fixed font-size to
 * sprite-scale ratio would render a different-sized numeral depending on
 * whether the webfont had landed yet.
 */
function measureInk(
  ctx: CanvasRenderingContext2D,
  text: string,
  tracking: number,
): Ink {
  let w = 0;
  let ascent = 0;
  let descent = 0;
  let n = 0;
  for (const ch of text) {
    const m = ctx.measureText(ch);
    w += m.width;
    ascent = Math.max(ascent, m.actualBoundingBoxAscent || 0);
    descent = Math.max(descent, m.actualBoundingBoxDescent || 0);
    n++;
  }
  w += tracking * Math.max(0, n - 1);
  return { w, h: ascent + descent, ascent };
}

/** Draw a string with the token's tracking, contour behind fill. */
function drawTracked(
  ctx: CanvasRenderingContext2D,
  text: string,
  cx: number,
  baseline: number,
  tracking: number,
  ink: Ink,
  fill: string,
  outline: string,
  lineWidth: number,
): void {
  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';
  ctx.lineJoin = 'round';
  ctx.miterLimit = 2;
  // Two passes: every contour first, then every fill. Char-by-char drawing with
  // negative tracking would otherwise let the next glyph's 8px contour eat into
  // the previous glyph's fill, which is the muddy outline the audit flagged.
  const xs: number[] = [];
  let x = cx - ink.w / 2;
  for (const ch of text) {
    xs.push(x);
    x += ctx.measureText(ch).width + tracking;
  }
  ctx.strokeStyle = outline;
  ctx.lineWidth = lineWidth;
  for (let i = 0; i < text.length; i++) ctx.strokeText(text[i]!, xs[i]!, baseline);
  ctx.fillStyle = fill;
  for (let i = 0; i < text.length; i++) ctx.fillText(text[i]!, xs[i]!, baseline);
}

export interface VfxPoint { x: number; y: number; z: number }
/** A fixed world point, or a getter re-read every frame for a moving target. */
export type VfxTarget = VfxPoint | (() => VfxPoint);

export interface ProjectileSpec {
  /** Muzzle, world units. */
  x: number;
  y: number;
  z: number;
  /** Where the bolt is heading. */
  target: VfxTarget;
  /** Damage type — sets the bolt's colour and its emissive intensity. */
  kind: DamageType;
  /** 1 (default) or 2 bolts, offset laterally by BOLT.splitOffset. */
  split?: 1 | 2;
  /** Fired when the bolt arrives. Not fired for the second bolt of a split,
      so a split shot produces one impact, not two. */
  onHit?: (x: number, y: number, z: number) => void;
}

export interface VfxLayerOptions {
  scene: THREE.Scene;
  ticker: Ticker;
  /** Cosmetic stream. Forked internally — see the constructor. */
  rng: Rng;
  /**
   * Node that shakePixels translates. Defaults to `scene`.
   *
   * Screen shake belongs on the world root, NOT on the camera, and that is a
   * constraint of this codebase rather than a preference: `Stage.render()` calls
   * `rig.update()` which does `camera.position.copy(_basePos)` at the top of
   * every frame, so an offset added to the camera between frames is erased
   * before anything is drawn. Translating the world root by the same offset is
   * the same picture (the camera is not a child of the scene), it composes with
   * the rig instead of fighting it, and it leaves the HUD overlay still — which
   * is what StS does: the board shakes, the chrome does not.
   */
  shakeTarget?: THREE.Object3D;
}

/* ------------------------------------------------------------------ *
 * Pooled item records
 * ------------------------------------------------------------------ */

interface Bolt {
  mesh: THREE.Mesh;
  mat: THREE.MeshStandardMaterial;
  target: VfxTarget;
  ox: number; oy: number; oz: number;
  /** Constant lateral offset from the straight origin->target line. */
  dx: number; dy: number; dz: number;
  t: number;
  dur: number;
  onHit: ((x: number, y: number, z: number) => void) | null;
}

interface Spark {
  mesh: THREE.Mesh;
  mat: THREE.MeshBasicMaterial;
  tex: THREE.CanvasTexture;
  t: number;
  dur: number;
  x: number; y: number; z: number;
  vx: number; vy: number; vz: number;
  gravity: number;
  drag: number;
  size0: number; size1: number;
}

interface Floater {
  mesh: THREE.Mesh;
  mat: THREE.MeshBasicMaterial;
  tex: THREE.CanvasTexture;
  ctx: CanvasRenderingContext2D;
  t: number;
  dur: number;
  x: number; y0: number; z: number;
  /** Plane size that makes the last-drawn ink measure `worldH` units tall. */
  planeW: number;
  planeH: number;
  /** Scale multiplier envelope, 1 = as measured. */
  popSec: number;
  overshoot: number;
  /** 0 disables the rise (status glyphs sit still). */
  rise: number;
  fadeAt: number;
}

interface RingItem {
  mesh: THREE.Mesh;
  mat: THREE.MeshBasicMaterial;
  t: number;
}

/**
 * Billboard a quad by copying the render camera's orientation at draw time.
 *
 * These were `THREE.Sprite`s and had to stop being them. Measured on this
 * pipeline (three 0.186, headless ANGLE, the project's post chain): a Sprite
 * carrying a CanvasTexture renders the *transparent* texels of its quad as a
 * dark wash — one 3.3x1.7-unit damage numeral darkened 23,593 pixels and
 * dropped the frame's meanL by 0.0046, while the same canvas on a Mesh darkens
 * 31 pixels and brightens 123,230. The Sprite shader path is fine for the
 * additive particles (a zero-alpha texel adds nothing) but it cannot be trusted
 * for anything drawn with normal alpha, and a numeral is exactly that.
 *
 * `onBeforeRender` is given the active camera, so the layer still needs no
 * camera reference of its own.
 */
function billboard(mesh: THREE.Mesh): void {
  mesh.onBeforeRender = (_renderer, _scene, camera) => {
    mesh.quaternion.copy(camera.quaternion);
  };
}

export class VfxLayer {
  private readonly scene: THREE.Scene;
  private readonly ticker: Ticker;
  private readonly rng: Rng;
  private readonly shakeTarget: THREE.Object3D;
  readonly group: THREE.Group;

  private readonly disposables: Array<() => void> = [];

  private readonly bolts: Pool<Bolt>;
  private readonly sparks: Pool<Spark>;
  private readonly floaters: Pool<Floater>;
  private readonly rings: Pool<RingItem>;

  private readonly boltGeo: THREE.SphereGeometry;
  private readonly ringGeo: THREE.PlaneGeometry;

  /** Current shake offset in world units, after the pixel clamp. */
  private readonly shakeUnit = { x: 0, y: 0, z: 0 };
  /** What `update` last added to the shake target, subtracted before the next
      add so the offset can never accumulate into a world that has drifted. */
  private readonly appliedShake = new THREE.Vector3();
  private shakeAmpU = 0;
  private shakeTime = 0;
  private shakeDur = 0.001;

  private hitStopTime = 0;
  private hitStopPrev = 1;

  /** Scratch queues so finishing items are released outside the pool's own
      iteration (releasing during it would mutate the live set under us). */
  private readonly doneBolts: Bolt[] = [];
  private readonly doneSparks: Spark[] = [];
  private readonly doneFloaters: Floater[] = [];
  private readonly doneRings: RingItem[] = [];

  /** Emissive intensity per colour — the derivation is not per-frame cheap. */
  private readonly emissiveCache = new Map<string, number>();

  constructor(opts: VfxLayerOptions) {
    this.scene = opts.scene;
    this.ticker = opts.ticker;
    this.shakeTarget = opts.shakeTarget ?? opts.scene;
    // Forked, not borrowed. The shake consumes one gaussian per frame while it
    // is live, so drawing from the caller's stream would make a cosmetic effect
    // shift gameplay rolls — the one thing Rng.fork exists to prevent, and the
    // one thing the capture harness would notice as a non-reproducible frame.
    this.rng = opts.rng.fork('vfx');

    this.group = new THREE.Group();
    this.group.name = 'vfx';
    this.group.renderOrder = 5;
    this.scene.add(this.group);

    this.boltGeo = new THREE.SphereGeometry(BOLT.radius, BOLT.segments, BOLT.segments);
    this.ringGeo = new THREE.PlaneGeometry(1, 1);
    this.disposables.push(() => this.boltGeo.dispose());
    this.disposables.push(() => this.ringGeo.dispose());

    this.bolts = new Pool<Bolt>(() => this._makeBolt(), (b) => { b.mesh.visible = false; },
      PREWARM.projectile);
    this.sparks = new Pool<Spark>(() => this._makeSpark(), (s) => { s.mesh.visible = false; },
      PREWARM.spark);
    this.floaters = new Pool<Floater>(() => this._makeFloater(), (f) => { f.mesh.visible = false; },
      PREWARM.floater);
    this.rings = new Pool<RingItem>(() => this._makeRing(), (r) => { r.mesh.visible = false; },
      PREWARM.ring);
  }

  /* ---------------- pool factories ---------------- */

  private _makeBolt(): Bolt {
    const mat = new THREE.MeshStandardMaterial({
      color: 0x000000,
      emissive: new THREE.Color(0xffffff),
      emissiveIntensity: BLOOM.minIntensity,
      roughness: 0.35,
      metalness: 0.0,
      toneMapped: true,
    });
    const mesh = new THREE.Mesh(this.boltGeo, mat);
    mesh.visible = false;
    mesh.renderOrder = 6;
    this.group.add(mesh);
    this.disposables.push(() => mat.dispose());
    return {
      mesh, mat, target: { x: 0, y: 0, z: 0 },
      ox: 0, oy: 0, oz: 0, dx: 0, dy: 0, dz: 0,
      t: 0, dur: 1, onHit: null,
    };
  }

  private _makeSpark(): Spark {
    const size = 64;
    const { ctx, tex } = makeCanvas(size, size);
    paintBlob(ctx, size);
    tex.needsUpdate = true;
    const mat = new THREE.MeshBasicMaterial({
      map: tex,
      transparent: true,
      depthWrite: false,
      depthTest: false,
      blending: THREE.AdditiveBlending,
    });
    const mesh = new THREE.Mesh(this.ringGeo, mat);
    billboard(mesh);
    mesh.visible = false;
    mesh.renderOrder = 880;
    this.group.add(mesh);
    this.disposables.push(() => { tex.dispose(); mat.dispose(); });
    return {
      mesh, mat, tex, t: 0, dur: 1, x: 0, y: 0, z: 0,
      vx: 0, vy: 0, vz: 0, gravity: 0, drag: 0, size0: 1, size1: 1,
    };
  }

  private _makeFloater(): Floater {
    const { ctx, tex } = makeCanvas(NUMBER.canvasW, NUMBER.canvasH);
    const mat = new THREE.MeshBasicMaterial({
      map: tex,
      transparent: true,
      depthWrite: false,
      // Damage numerals are read, not simulated: an enemy body standing between
      // the camera and the number must not hide the number.
      depthTest: false,
    });
    const mesh = new THREE.Mesh(this.ringGeo, mat);
    billboard(mesh);
    mesh.visible = false;
    mesh.renderOrder = 900;
    this.group.add(mesh);
    this.disposables.push(() => { tex.dispose(); mat.dispose(); });
    return {
      mesh, mat, tex, ctx, t: 0, dur: M.damagePop,
      x: 0, y0: 0, z: 0, planeW: 1, planeH: 1,
      popSec: NUMBER.popSec, overshoot: NUMBER.overshoot,
      rise: M.damageRise, fadeAt: M.damagePop * M.damageFadeAt,
    };
  }

  private _makeRing(): RingItem {
    const { ctx, tex } = makeCanvas(RING.canvas, RING.canvas);
    paintRing(ctx, RING.canvas);
    tex.needsUpdate = true;
    const mat = new THREE.MeshBasicMaterial({
      map: tex,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
    });
    const mesh = new THREE.Mesh(this.ringGeo, mat);
    mesh.rotation.x = -Math.PI / 2;
    mesh.visible = false;
    mesh.renderOrder = 3;
    this.group.add(mesh);
    this.disposables.push(() => { tex.dispose(); mat.dispose(); });
    return { mesh, mat, t: 0 };
  }

  /* ---------------- public API ---------------- */

  /**
   * Launch a bolt from the muzzle toward the target's CURRENT position.
   *
   * `dur` is distance/12, so flight time is a property of the board rather than
   * a constant: a bolt crossing the lane takes ~0.15s longer than one fired
   * point-blank, and that difference is the whole reason the trajectory channel
   * between the towers and the lane reads as a channel.
   */
  projectile(spec: ProjectileSpec): void {
    const t = this._resolve(spec.target);
    const dx = t.x - spec.x;
    const dy = t.y - spec.y;
    const dz = t.z - spec.z;
    const dist = Math.hypot(dx, dy, dz);
    const dur = Math.max(BOLT.minFlight, dist / BOLT.speed);

    // Lateral axis of the flight, in the XZ plane. Derived from the shot rather
    // than randomised, so a split looks the same way every time it is fired.
    const flat = Math.hypot(dx, dz);
    const px = flat > 1e-4 ? -dz / flat : 1;
    const pz = flat > 1e-4 ? dx / flat : 0;

    const split = spec.split ?? 1;
    const colour = DMG_COLOR[spec.kind];
    for (let i = 0; i < split; i++) {
      const side = split > 1 ? (i === 0 ? -1 : 1) : 0;
      const b = this.bolts.acquire();
      b.target = spec.target;
      b.ox = spec.x; b.oy = spec.y; b.oz = spec.z;
      b.dx = px * BOLT.splitOffset * side;
      b.dy = 0;
      b.dz = pz * BOLT.splitOffset * side;
      b.t = 0;
      b.dur = dur;
      b.onHit = i === 0 ? spec.onHit ?? null : null;
      b.mat.color.set(0x000000);
      b.mat.emissive.set(colour);
      b.mat.emissiveIntensity = this._emissive(colour);
      b.mesh.visible = true;
      b.mesh.position.set(b.ox + b.dx, b.oy + b.dy, b.oz + b.dz);
    }
  }

  /**
   * The "it connected" frame: one 0.5-unit additive billboard, 60ms, 0.6->1.4.
   * Colour comes from the damage type, so fire hits orange and lightning hits
   * yellow — the same colour the numeral that accompanies it will be.
   */
  impact(x: number, y: number, z: number, kind: DamageType): void {
    const colour = DMG_COLOR[kind];
    this._spark({
      x, y, z, vx: 0, vy: 0, vz: 0, gravity: 0, drag: 0,
      dur: IMPACT.sec,
      size0: IMPACT.size * IMPACT.scaleFrom,
      size1: IMPACT.size * IMPACT.scaleTo,
      colour,
    });
  }

  /**
   * A damage numeral.
   *
   * Sizes come from T.damage / T.damageCrit, colours from the damage type with
   * crits forced to C.crit. The contour is the numeral's own hue darkened into
   * the audit's V 15-25 band — the audit named pure-black outlines as one of
   * the things that made our numbers read as UI pasted over a render.
   */
  damageNumber(
    x: number, y: number, z: number,
    amount: number, type: DamageType, crit: boolean,
  ): void {
    const f = this.floaters.acquire();
    const fill = crit ? C.crit : DMG_COLOR[type];
    const fontPx = crit
      ? NUMBER.rasterFontPx * (parseFloat(T.damageCrit.size) / parseFloat(T.damage.size))
      : NUMBER.rasterFontPx;
    const text = String(Math.round(amount));
    const worldH = crit
      ? NUMBER.worldH * (parseFloat(T.damageCrit.size) / parseFloat(T.damage.size))
      : NUMBER.worldH;

    const ink = this._drawNumber(f, text, fontPx, crit ? T.damageCrit : T.damage, fill);

    f.t = 0;
    f.dur = M.damagePop;
    f.x = x;
    f.y0 = y;
    f.z = z;
    f.planeH = worldH * (NUMBER.canvasH / Math.max(1, ink.h));
    f.planeW = worldH * (NUMBER.canvasW / Math.max(1, ink.h));
    f.popSec = NUMBER.popSec;
    f.overshoot = NUMBER.overshoot;
    f.rise = M.damageRise;
    // M.damageFadeAt is a FRACTION of M.damagePop, so it is read against the
    // numeral's own duration rather than against a hardcoded millisecond.
    f.fadeAt = M.damagePop * M.damageFadeAt;
    f.mat.opacity = 1;
    f.mesh.visible = true;
    f.mesh.position.set(x, y, z);
    f.mesh.scale.set(
      f.planeW * NUMBER.birthScale, f.planeH * NUMBER.birthScale, 1,
    );
  }

  /** A status tell: a 0.35-unit glyph in the status's own colour, 200ms pop. */
  statusPop(x: number, y: number, z: number, color: string): void {
    const f = this.floaters.acquire();
    this._drawGlyph(f, color);
    f.t = 0;
    f.dur = STATUS.popSec + STATUS.holdSec + STATUS.fadeSec;
    f.x = x;
    f.y0 = y;
    f.z = z;
    const k = STATUS.worldH * (NUMBER.canvasH / STATUS.glyphInkPx);
    f.planeH = k;
    f.planeW = k * (NUMBER.canvasW / NUMBER.canvasH);
    f.popSec = STATUS.popSec;
    f.overshoot = NUMBER.overshoot;
    f.rise = 0;
    f.fadeAt = STATUS.popSec + STATUS.holdSec;
    f.mat.opacity = 1;
    f.mesh.visible = true;
    f.mesh.position.set(x, y, z);
    f.mesh.scale.set(
      f.planeW * NUMBER.birthScale, f.planeH * NUMBER.birthScale, 1,
    );
  }

  /** Arrival pop: a gold upward spray at the spawn point. */
  spawnBurst(x: number, z: number): void {
    for (let i = 0; i < BURST.spawnCount; i++) {
      const d = this.rng.inDisc();
      const speed = this.rng.range(0.5, 1.5);
      this._spark({
        x: x + d.x * 0.28, y: this.rng.range(0.05, 0.3), z: z + d.y * 0.28,
        vx: d.x * speed, vy: this.rng.range(1.5, 2.7), vz: d.y * speed,
        gravity: -3.4, drag: 1.6,
        dur: this.rng.range(BURST.minLife, BURST.maxLife),
        size0: this.rng.range(0.10, 0.19),
        size1: this.rng.range(0.02, 0.06),
        colour: C.playerGold,
      });
    }
  }

  /**
   * Death: 12 embers in the enemy's own faction hue, thrown outward and pulled
   * down by gravity. The hue is the caller's, because "which thing died" has to
   * survive the effect.
   */
  deathPuff(x: number, z: number, hue: string): void {
    for (let i = 0; i < BURST.deathCount; i++) {
      const d = this.rng.inDisc();
      const speed = this.rng.range(0.7, 2.0);
      const cooled = mixHex(hue, C.panelDeep, this.rng.range(0, 0.45));
      this._spark({
        x: x + d.x * 0.3, y: this.rng.range(0.2, 0.75), z: z + d.y * 0.3,
        vx: d.x * speed, vy: this.rng.range(1.0, 2.3), vz: d.y * speed,
        gravity: -2.6, drag: 1.1,
        dur: this.rng.range(BURST.minLife, BURST.maxLife),
        size0: this.rng.range(0.14, 0.26),
        size1: this.rng.range(0.02, 0.07),
        colour: cooled,
      });
    }
  }

  /** Ground shock ring — a leak, a landing, or a tower being placed. */
  ring(x: number, z: number, color: string): void {
    const r = this.rings.acquire();
    r.t = 0;
    r.mesh.visible = true;
    r.mesh.position.set(x, RING.lift, z);
    r.mesh.scale.setScalar(RING.scaleFrom);
    r.mat.color.set(color);
    r.mat.opacity = 1;
  }

  /**
   * Screen shake, specified in PIXELS.
   *
   * SHAKE.pxToUnit is the conversion and SHAKE.maxPx is a hard ceiling applied
   * here, in the only place gameplay is allowed to hand shake an amplitude. The
   * old call site passed 0.9 world units (~51px) — 9x over StS's 6px budget —
   * and a frame that shakes 51px reads as a dropped frame, not as impact.
   *
   * Stacked shakes take the MAX, not the sum: a leak that kills a unit emits
   * both shakes, and adding them is how a 6px budget becomes 12px.
   */
  shakePixels(px: number, dur: number): void {
    const amp = clamp(px, 0, SHAKE.maxPx) * SHAKE.pxToUnit;
    if (amp >= this.shakeAmpU || this.shakeTime <= 0) {
      this.shakeAmpU = amp;
      this.shakeDur = Math.max(0.05, dur);
      this.shakeTime = this.shakeDur;
    }
  }

  /**
   * Freeze frame on a hit. Crit 60ms, kill 40ms — the token constants are
   * exported as HITSTOP so the wiring does not have to invent numbers.
   *
   * This throttles the Ticker (dt -> 0.15), which is where the sim's animations
   * live; `timeScale` is exposed so the combat step can be throttled by the same
   * factor. The VFX layer's own timers deliberately keep running on real dt —
   * stretching a designed 60ms flash to 400ms turns a tell into a smear, and the
   * freeze is supposed to hold the SIM, not the flash.
   */
  hitStop(sec: number): void {
    if (sec <= 0) return;
    if (this.hitStopTime <= 0) this.hitStopPrev = this.ticker.timeScale;
    this.hitStopTime = Math.max(this.hitStopTime, sec);
    this.ticker.timeScale = HITSTOP.scale;
  }

  /** World-time scale in force right now: 1, or HITSTOP.scale while frozen. */
  get timeScale(): number {
    return this.hitStopTime > 0 ? HITSTOP.scale : 1;
  }

  /** Current shake offset in world units. Read-only: `update` owns it. */
  shakeOffsetUnits(): VfxPoint {
    return this.shakeUnit;
  }

  /** Drop every live transient. Used when a capture jumps the sim to a scene. */
  clear(): void {
    this.bolts.releaseAll();
    this.sparks.releaseAll();
    this.floaters.releaseAll();
    this.rings.releaseAll();
    this.shakeAmpU = 0;
    this.shakeTime = 0;
    this.shakeUnit.x = 0;
    this.shakeUnit.y = 0;
    this.shakeUnit.z = 0;
    this.hitStopTime = 0;
    this.ticker.timeScale = this.hitStopPrev;
    this.shakeTarget.position.sub(this.appliedShake);
    this.appliedShake.set(0, 0, 0);
  }

  /**
   * Advance by real seconds.
   *
   * Call this after the combat/board step and before `stage.render(dt)`. Pass it
   * the UNSCALED frame dt: see hitStop.
   */
  update(dt: number): void {
    this._updateBoltStop(dt);
    this._updateBolts(dt);
    this._updateSparks(dt);
    this._updateFloaters(dt);
    this._updateRings(dt);
    this._updateShake(dt);
  }

  dispose(): void {
    this.clear();
    this.scene.remove(this.group);
    for (const d of this.disposables) d();
    this.disposables.length = 0;
    this.emissiveCache.clear();
  }

  /* ---------------- internals ---------------- */

  private _emissive(hex: string): number {
    let v = this.emissiveCache.get(hex);
    if (v === undefined) {
      v = emissiveFor(hex);
      this.emissiveCache.set(hex, v);
    }
    return v;
  }

  private _resolve(target: VfxTarget): VfxPoint {
    return typeof target === 'function' ? target() : target;
  }

  private _updateBoltStop(dt: number): void {
    if (this.hitStopTime <= 0) return;
    this.hitStopTime -= dt;
    if (this.hitStopTime <= 0) {
      this.hitStopTime = 0;
      this.ticker.timeScale = this.hitStopPrev;
    }
  }

  private _updateBolts(dt: number): void {
    const done = this.doneBolts;
    done.length = 0;
    for (const b of this.bolts.active) {
      b.t += dt;
      const k = clamp01(b.t / b.dur);
      const u = ease.outCubic(k);
      const t = this._resolve(b.target);
      b.mesh.position.set(
        lerp(b.ox, t.x, u) + b.dx,
        lerp(b.oy, t.y, u) + b.dy,
        lerp(b.oz, t.z, u) + b.dz,
      );
      if (k >= 1) done.push(b);
    }
    for (const b of done) {
      const x = b.mesh.position.x;
      const y = b.mesh.position.y;
      const z = b.mesh.position.z;
      const onHit = b.onHit;
      this.bolts.release(b);
      if (onHit) onHit(x, y, z);
    }
  }

  private _updateSparks(dt: number): void {
    const done = this.doneSparks;
    done.length = 0;
    for (const s of this.sparks.active) {
      s.t += dt;
      const k = clamp01(s.t / s.dur);
      if (s.drag > 0) {
        const f = Math.exp(-s.drag * dt);
        s.vx *= f; s.vz *= f;
      }
      if (s.gravity !== 0) s.vy += s.gravity * dt;
      s.x += s.vx * dt;
      s.y += s.vy * dt;
      s.z += s.vz * dt;
      const grow = ease.outQuad(k);
      s.mesh.position.set(s.x, s.y, s.z);
      const size = lerp(s.size0, s.size1, grow);
      s.mesh.scale.set(size, size, 1);
      // Linear fade: this is a flash, and the only linear ease the project
      // allows is a hit flash (M.hitFlash's note). An eased fade would leave
      // the billboard visible at 20% alpha for most of its life.
      s.mat.opacity = 1 - k;
      if (k >= 1) done.push(s);
    }
    for (const s of done) this.sparks.release(s);
  }

  private _updateFloaters(dt: number): void {
    const done = this.doneFloaters;
    done.length = 0;
    for (const f of this.floaters.active) {
      f.t += dt;
      const k = clamp01(f.t / f.dur);
      // Pop: outBack overshoots to ~1.375 on the way to 1.25x, i.e. the numeral
      // arrives bigger than it settles. 1.25x is the ladder's own number, not a
      // free parameter: it is what makes the crit tier (54px) clear the floor
      // tier (34px) during the 180ms both of them are on screen.
      let s = f.overshoot * ease.outBack(clamp01(f.t / f.popSec));
      if (f.t > f.popSec) {
        const q = clamp01((f.t - f.popSec) / NUMBER.settleSec);
        s = lerp(f.overshoot, 1, ease.outCubic(q));
      }
      if (f.rise > 0) {
        f.mesh.position.set(f.x, f.y0 + f.rise * ease.outCubic(k), f.z);
      }
      f.mesh.scale.set(f.planeW * s, f.planeH * s, 1);
      f.mat.opacity = f.t <= f.fadeAt ? 1 : 1 - (f.t - f.fadeAt) / (f.dur - f.fadeAt);
      if (k >= 1) done.push(f);
    }
    for (const f of done) this.floaters.release(f);
  }

  private _updateRings(dt: number): void {
    const done = this.doneRings;
    done.length = 0;
    for (const r of this.rings.active) {
      r.t += dt;
      const k = clamp01(r.t / RING.sec);
      // outQuad: the ring snaps outward and decelerates, which is what a
      // pressure wave does. Linear growth reads as a growing circle decal.
      const s = lerp(RING.scaleFrom, RING.scaleTo, ease.outQuad(k));
      r.mesh.scale.set(s, s, 1);
      r.mat.opacity = 1 - k;
      if (k >= 1) done.push(r);
    }
    for (const r of done) this.rings.release(r);
  }

  private _updateShake(dt: number): void {
    // Undo last frame's offset first. Nothing else writes the shake target's
    // position, so this is exact, and it means a shake can never accumulate
    // into a world that has slowly walked off the board.
    this.shakeTarget.position.sub(this.appliedShake);
    this.appliedShake.set(0, 0, 0);
    if (this.shakeTime <= 0) {
      this.shakeUnit.x = 0;
      this.shakeUnit.y = 0;
      this.shakeUnit.z = 0;
      return;
    }
    this.shakeTime -= dt;
    const t = Math.max(0, this.shakeTime / this.shakeDur);
    // Quadratic falloff — a linear one reads as a hard cut at the end of the
    // shake, which is exactly the "dropped frame" tell the budget guards.
    const amp = this.shakeAmpU * t * t;
    this.shakeUnit.x = this.rng.gaussian(0, amp);
    // Y is damped and Z more so: at the battle framing a pixel of world-space
    // X moves the frame further than a pixel of Y, so an undamped Y reads as a
    // vertical jitter rather than as a shake.
    this.shakeUnit.y = this.rng.gaussian(0, amp * 0.8);
    this.shakeUnit.z = this.rng.gaussian(0, amp * 0.5);
    if (this.shakeTime <= 0) this.shakeAmpU = 0;
    this.shakeTarget.position.x += this.shakeUnit.x;
    this.shakeTarget.position.y += this.shakeUnit.y;
    this.shakeTarget.position.z += this.shakeUnit.z;
    this.appliedShake.set(this.shakeUnit.x, this.shakeUnit.y, this.shakeUnit.z);
  }

  /** Redraw a pooled floater canvas as a numeral and return its ink metrics. */
  private _drawNumber(
    f: Floater,
    text: string,
    fontPx: number,
    token: { weight: number; family: string; tracking: string },
    fill: string,
  ): Ink {
    const ctx = f.ctx;
    const tracking = parseFloat(token.tracking) * fontPx;
    ctx.font = fontOf(fontPx, token);
    let ink = measureInk(ctx, text, tracking);
    const stroke = fontPx * NUMBER.outlineEm;
    // A 6-digit hit ("1240") is wider than the canvas. Shrink the raster font
    // until the ink plus its contour fits, rather than letting the numeral run
    // off the edge of its own quad; the world size is unaffected because it
    // is derived from the measured ink afterwards.
    const room = NUMBER.canvasW - stroke * 2 - 8;
    if (ink.w > room) {
      const scaled = fontPx * (room / ink.w);
      ctx.font = fontOf(scaled, token);
      ink = measureInk(ctx, text, parseFloat(token.tracking) * scaled);
    }
    ctx.clearRect(0, 0, NUMBER.canvasW, NUMBER.canvasH);
    const baseline = NUMBER.canvasH / 2 + ink.ascent - ink.h / 2;
    drawTracked(
      ctx, text, NUMBER.canvasW / 2, baseline, tracking, ink,
      fill, outlineFor(fill), stroke,
    );
    f.tex.needsUpdate = true;
    return ink;
  }

  /** Redraw a pooled floater canvas as a status glyph. */
  private _drawGlyph(f: Floater, color: string): void {
    const ctx = f.ctx;
    const w = NUMBER.canvasW;
    const h = NUMBER.canvasH;
    ctx.clearRect(0, 0, w, h);
    const cx = w / 2;
    const cy = h / 2;
    const r = STATUS.glyphInkPx / 2;
    const outline = outlineFor(color);
    ctx.lineJoin = 'round';
    ctx.lineWidth = STATUS.glyphInkPx * STATUS.outlineEm;
    ctx.beginPath();
    // A four-point diamond: it is a shape no numeral, no unit and no UI element
    // on this board uses, so a status reads as status at a glance.
    ctx.moveTo(cx, cy - r);
    ctx.lineTo(cx + r * 0.78, cy);
    ctx.lineTo(cx, cy + r);
    ctx.lineTo(cx - r * 0.78, cy);
    ctx.closePath();
    ctx.strokeStyle = outline;
    ctx.stroke();
    ctx.fillStyle = color;
    ctx.fill();
    f.tex.needsUpdate = true;
  }

  private _spark(spec: {
    x: number; y: number; z: number;
    vx: number; vy: number; vz: number;
    gravity: number; drag: number;
    dur: number; size0: number; size1: number;
    colour: string;
  }): void {
    const s = this.sparks.acquire();
    s.t = 0;
    s.dur = spec.dur;
    s.x = spec.x; s.y = spec.y; s.z = spec.z;
    s.vx = spec.vx; s.vy = spec.vy; s.vz = spec.vz;
    s.gravity = spec.gravity;
    s.drag = spec.drag;
    s.size0 = spec.size0;
    s.size1 = spec.size1;
    s.mat.color.set(spec.colour);
    s.mat.opacity = 1;
    s.mesh.position.set(spec.x, spec.y, spec.z);
    s.mesh.scale.set(spec.size0, spec.size0, 1);
    s.mesh.visible = true;
  }
}

/** Hit-stop lengths, exported so the event bridge does not invent numbers. */
export const VFX_HITSTOP = HITSTOP;

/** Pool prewarm counts, exported for the wiring's own sanity checks. */
export const VFX_PREWARM = PREWARM;