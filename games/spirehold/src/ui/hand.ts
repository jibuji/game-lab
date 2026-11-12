/**
 * hand.ts — the hand of cards as 3D quads: layout, hover, drag, play.
 *
 * Split out of card.ts so the *placement* of the hand and the *painting* of
 * one face are two files with two reasons to change. Layout moves when the
 * fan geometry changes; the face moves when a token changes. Neither moves
 * because of the other.
 *
 * Cards live in a dedicated orthographic overlay scene rather than in the
 * world scene: they must never be occluded by a tower and never fogged, and
 * they must stay crisp while the board moves under them. The overlay is one
 * unity = one pixel, which is why every number in this file can be a screen px.
 *
 * The fan geometry is taken from `L` and not from local constants:
 *
 *   L.cardW/cardH     the 300x422 body measured off StS2's card.tscn
 *   L.cardOverlap     0.23 hidden per neighbour — how loose the fan reads
 *   L.cardMaxRot      9.5 deg — how far the outer cards turn
 *   L.cardFanRadius   1400 — the arc's radius, which sets `arc` as a
 *                    *consequence* of the other numbers rather than as a
 *                    hand-tuned pixel count
 *   L.cardHoverLift   how far a hovered card rises out of the fan
 *   L.cardHoverScale  how far it grows
 *
 * The previous build carried its own `HAND.arc = 72` px, which meant the arc
 * was tuned at one viewport and wrong at every other: at 1600x900 it lifted
 * the outer cards 72px while `L.cardMaxRot` rotated them 9.5 deg, and the two
 * disagreed about how round the fan was supposed to be. Deriving both from
 * the fan radius keeps them in lockstep at any size.
 */
import * as THREE from 'three';
import { ease } from '../core/math';
import { Ticker } from '../core/tween';
import { BAR, ELEV, L, M } from '../design/tokens';
import { paintCard, cardCanvasSize } from './card';
import { CARD_VALUE as CV, FACE } from './card-face';
import type { CardInstance } from '../game/types';

const TAU = Math.PI * 2;

/**
 * Hand-band geometry, all of it derived from `L`.
 *
 * `band` is a fraction of the frame HEIGHT, not a fixed px size: a 422px card
 * is 47% of a 900px frame and 39% of a 1080p one, so a pixel band makes the
 * hand a different object on every display. The reference (sts2-1.jpg) measures
 * the hand at 22% of its frame height with the card's foot cut by the screen
 * edge; 0.21 keeps the bottom chamfer on screen instead.
 *
 * `arc` is *sagitta*, not a tuned constant. For a chord of the fan's width
 * across a circle of `L.cardFanRadius`, the sagitta is
 *
 *   s = R - sqrt(R^2 - (c/2)^2)
 *
 * which is what makes the ends of the fan rise by exactly as much as the arc
 * radius and the fan width demand, at every viewport. At the 900px reference
 * with a six-card fan this lands on ~52px, close to the 72px the old build
 * hard-coded and well short of a flat row.
 */
const HAND = {
  band: 0.21,
  /** Reference height the band fraction was read at. */
  refHeight: 900,
} as const;

/**
 * The fan's sagitta in overlay px at the current viewport.
 *
 * Derived, never tuned: `fanArcPx(widthPx)` is the rise of the outer card
 * relative to the centre one for a fan `widthPx` wide on a circle of
 * `L.cardFanRadius`.
 */
function fanArcPx(widthPx: number): number {
  const r = L.cardFanRadius;
  const half = Math.min(widthPx, 2 * r) / 2;
  return r - Math.sqrt(Math.max(0, r * r - half * half));
}

/**
 * renderOrder bookkeeping.
 *
 * Cards draw back-to-front so the fan has depth, but a hovered card has to
 * draw over BOTH neighbours even if it is not near the front of the queue,
 * and the centre card is the hand's focus and is explicitly the most forward.
 */
const ORDER_STRIDE = 3;
const CARD_ORDER = 100;
/** Bump applied to a hovered or dragged card so it parts the fan. */
const HOVER_ORDER_BUMP = 1000;
/** Extra bump applied to the centre card: it is the hand's focus by design. */
const FOCUS_ORDER_BUMP = 4;

/** Radius of the rejected-play shake, in overlay px. */
const NUDGE_PX = 8;
/** The card rolls flat as it is played: ~10 deg, the same order as
    L.cardMaxRot, so the fan's tilt resolves instead of reversing. */
const CARD_PLAY_ROT = -0.18;
/** Committed size on the way out. */
const CARD_PLAY_SCALE = 1.12;

/** Clearance kept between a blocking DOM panel and the nearest card body. */
const PANEL_GAP = 10;

/**
 * One 1x1 quad, shared by every card, its rim and its scrim. Never disposed:
 * it is four vertices, and the alternative is a geometry per card.
 */
const UNIT_QUAD = new THREE.PlaneGeometry(1, 1);

/**
 * Mesh size of one card, in CARD-space px (the canvas is supersampled, so its
 * device size is FACE.ss times this). Sizing the quad from the canvas instead
 * of from these two numbers drew every card at 2x.
 */
const CARD_MESH_W = L.cardW + FACE.padX * 2;
const CARD_MESH_H = L.cardH + FACE.padTop + FACE.padBottom;

/**
 * Wiring seam
 *
 * main.ts builds the Hand before the RunController exists and hands its scene
 * to Stage, so there is no other place for a caller to get a reference from.
 * Registering here is what lets `ensureHand` be called from the render loop
 * with nothing but the run state — which is exactly what main.ts does NOT do
 * today, and is the reason no card is ever created. See TRACK-REPORT.md.
 */
let activeHand: Hand | null = null;

/** One card on screen. */
export interface CardView {
  card: CardInstance;
  mesh: THREE.Mesh;
  /** Neon rim, drawn behind the card. Visible while `legalTarget`. */
  rim: THREE.Mesh;
  /** Unaffordable scrim, drawn over the card. Visible while `veil`. */
  scrim: THREE.Mesh;
  /** Resting transform in the fan — the card *body's* centre, in overlay px. */
  restX: number;
  restY: number;
  restRot: number;
  /** Where the card animates in from when dealt. */
  fromX: number;
  fromY: number;
  fromRot: number;
  /** Animated values, recomputed every frame. */
  lift: number;
  scale: number;
  glow: number;
  /** Pointer hover ONLY. Affordability is `veil`. */
  hovered: boolean;
  /** 0..1 hover animation factor, driven through the Ticker. */
  hoverT: number;
  /** Target of the hover tween, so `hovered` can be written by any caller. */
  hoverWant: number;
  hoverTween: ReturnType<Ticker['to']> | null;
  /** Not enough energy (or unplayable): draw the scrim. */
  veil: boolean;
  /** A legal target exists for this card right now: light the neon rim. */
  legalTarget: boolean;
  dragging: boolean;
  /** Pointer-to-body offset at grab time, so a dragged card doesn't jump. */
  grabX: number;
  grabY: number;
  /** Rejected-play shake, seconds remaining. Decays to an explicit zero. */
  nudge: number;
  /** Seconds remaining of the return-to-slot animation, 1 -> 0 over
      M.cardReturn. Non-zero means fromX/fromY are the pointer position the
      card was dropped at rather than the pile it was dealt from. */
  returnT: number;
  /** Fan slot, so renderOrder can be rebuilt when hover bumps a card up. */
  slot: number;
  /** 0 = in hand, 1 = just played (fading out). */
  playT: number;
  born: number;
  /** Every GPU resource this view owns, so disposal is one loop. */
  disposables: { dispose(): void }[];
}

/**
 * The hand as 3D quads.
 */
export class Hand {
  readonly group = new THREE.Group();
  private readonly cards: CardView[] = [];
  private readonly overlay: THREE.Scene;
  private readonly camera: THREE.OrthographicCamera;
  private width: number;
  private height: number;

  /** Card-space px -> overlay px for the current viewport. */
  private cardScale = 1;
  private hand: readonly CardInstance[] = [];
  private uidInHand = new Set<number>();
  private signature = '';

  /** Stepped by update() unless the game hands over its own ticker. */
  private readonly ticker = new Ticker();
  private gameTicker: Ticker | null = null;

  /** Pointer in overlay px, written by update() and by moveDrag(). */
  private pointerX = 0;
  private pointerY = 0;
  private dragged: CardView | null = null;
  /** Overlay-space x a DOM panel owns; the fan keeps card bodies right of it. */
  private leftObstacle = -Infinity;

  constructor(width: number, height: number) {
    this.width = width;
    this.height = height;
    this.overlay = new THREE.Scene();
    this.camera = new THREE.OrthographicCamera(
      -width / 2, width / 2, height / 2, -height / 2, 0.1, 2000,
    );
    this.camera.position.set(0, 0, 100);
    activeHand = this;
  }

  get scene(): THREE.Scene { return this.overlay; }
  get cam(): THREE.OrthographicCamera { return this.camera; }
  get views(): readonly CardView[] { return this.cards; }
  /** True while a card is mid-play and the simulation is waiting on it. */
  get animating(): boolean { return this.cards.some((c) => c.playT > 0); }
  /** The card being dragged, or null. */
  get dragging(): CardView | null { return this.dragged; }
  /** Card height in overlay px at the current viewport. */
  get cardHeightPx(): number { return L.cardH * this.cardScale; }

  /**
   * Hand the hand the game's ticker instead of its own.
   *
   * Without this the Hand steps a private Ticker, which is correct but means a
   * paused game still animates its cards; with it, pausing the game freezes the
   * hand too. Either way the caller must NOT let both be stepped in one frame.
   */
  attachTicker(t: Ticker): void { this.gameTicker = t; }

  resize(w: number, h: number): void {
    this.width = w;
    this.height = h;
    this.camera.left = -w / 2;
    this.camera.right = w / 2;
    this.camera.top = h / 2;
    this.camera.bottom = -h / 2;
    this.camera.updateProjectionMatrix();
    this.layout();
  }

  /**
   * Keep the fan clear of a DOM panel that shares the band (the build bar).
   * `x` is the panel's right edge in overlay px; null releases the space.
   */
  setLeftObstacle(x: number | null): void {
    const v = x ?? -Infinity;
    if (v === this.leftObstacle) return;
    this.leftObstacle = v;
    this.layout();
  }

  /**
   * Repaint every card face in place.
   *
   * The faces are baked canvas textures, so they cannot follow a locale
   * switch on their own. This swaps each view's texture for a fresh paint
   * while keeping the mesh, its geometry, hover and animation state intact —
   * rebuilding the views instead would snap a mid-hover fan back to rest.
   */
  repaintFaces(): void {
    for (const v of this.cards) {
      const tex = cardTexture(v.card);
      const mat = v.mesh.material as THREE.MeshBasicMaterial;
      const old = mat.map;
      mat.map = tex;
      mat.needsUpdate = true;
      // The texture is disposables[0] by construction (createView); keeping
      // the slot in sync is what lets destroyView() free the new one.
      v.disposables[0] = tex;
      old?.dispose();
    }
  }

  /** Rebuild the fan from a hand. Anything already on screen animates in. */
  setHand(
    hand: readonly CardInstance[], energy: number,
    canPlay: (card: CardInstance) => boolean, now: number,
  ): void {
    this.hand = hand.slice();
    this.uidInHand = new Set(hand.map((c) => c.uid));
    this.signature = Hand.signature(hand, energy, canPlay);

    // Drop views for cards that have left the hand and are no longer in
    // flight. A played card leaves `run.hand` on the frame it is played, so
    // dropping on uid alone would free the mesh before its travel had drawn a
    // single frame — the play animation would exist but never be visible.
    for (let i = this.cards.length - 1; i >= 0; i--) {
      const v = this.cards[i]!;
      if (this.uidInHand.has(v.card.uid) || v.playT > 0) continue;
      this.destroyView(i);
    }

    for (let i = 0; i < hand.length; i++) {
      const card = hand[i]!;
      let view = this.cards.find((v) => v.card.uid === card.uid);
      if (!view) {
        view = this.createView(card, i, now);
        this.cards.push(view);
      }
      view.veil = !canPlay(card);
    }
    this.layout();
  }

  /**
   * Idempotent setHand.
   *
   * Called every frame, this rebuilds nothing: the fan is only recomputed when
   * the set of uids or the energy actually changed. That is what makes it safe
   * to call from the render loop instead of from every place that mutates
   * `run.hand` — and there are five of those.
   */
  ensure(
    hand: readonly CardInstance[], energy: number,
    canPlay: (card: CardInstance) => boolean, now: number,
  ): void {
    const sig = Hand.signature(hand, energy, canPlay);
    if (sig === this.signature) return;
    this.setHand(hand, energy, canPlay, now);
  }

  // Playability rides in the signature: the board, not the hand, decides
  // whether Strike is legal, so an empty battlefield has to re-veil a hand
  // whose uids and energy did not change.
  private static signature(
    hand: readonly CardInstance[], energy: number,
    canPlay: (card: CardInstance) => boolean,
  ): string {
    let s = `${energy}`;
    for (const c of hand) s += `,${c.uid}${canPlay(c) ? '' : '!'}`;
    return s;
  }

  /** Body centre offset from the canvas centre, in card-space px (y down). */
  private bodyOffsetY(): number {
    return (FACE.padTop - FACE.padBottom) / 2;
  }

  private createView(card: CardInstance, index: number, now: number): CardView {
    const tex = cardTexture(card);
    const overlays = sharedOverlays();
    const material = new THREE.MeshBasicMaterial({
      map: tex,
      transparent: true,
      depthTest: false,
      depthWrite: false,
      // Stage.setOverlay() walks the overlay scene once, when it is attached,
      // and the cards do not exist yet at that point — so a card material keeps
      // toneMapped and the face comes back #ffffff and desaturated. Marking it
      // here is the only place this file can fix it; the durable fix belongs in
      // Stage.render(), see the hand-off.
      toneMapped: false,
    });
    const mesh = new THREE.Mesh(UNIT_QUAD, material);
    mesh.renderOrder = CARD_ORDER + index * ORDER_STRIDE;

    const rimMat = new THREE.MeshBasicMaterial({
      map: overlays.rim, transparent: true, depthTest: false, depthWrite: false, toneMapped: false,
    });
    const rim = new THREE.Mesh(UNIT_QUAD, rimMat);
    rim.renderOrder = mesh.renderOrder - 1;
    rim.visible = false;

    const scrimMat = new THREE.MeshBasicMaterial({
      map: overlays.veil, transparent: true, depthTest: false, depthWrite: false, toneMapped: false,
    });
    const scrim = new THREE.Mesh(UNIT_QUAD, scrimMat);
    scrim.renderOrder = mesh.renderOrder + 1;
    scrim.visible = false;

    // Children, not siblings: the rim and the scrim are the same silhouette at
    // the same size, so inheriting the parent's transform is exactly right and
    // costs no per-frame bookkeeping.
    mesh.add(rim, scrim);
    this.group.add(mesh);

    // Dealt from the draw pile at the bottom-left of the frame.
    const ui = this.height / L.refH;
    return {
      card, mesh, rim, scrim,
      restX: 0, restY: 0, restRot: 0,
      fromX: -this.width / 2 + L.pileX * ui,
      fromY: -this.height / 2 - L.pileY * ui,
      fromRot: 0,
      lift: 0, scale: 1, glow: 0,
      hovered: false, hoverT: 0, hoverWant: 0, hoverTween: null,
      veil: false, legalTarget: false,
      dragging: false, grabX: 0, grabY: 0, nudge: 0, returnT: 0, slot: index,
      playT: 0, born: now + index * M.cardStagger,
      disposables: [tex, material, rimMat, scrimMat],
    };
  }

  private destroyView(i: number): void {
    const v = this.cards[i]!;
    v.hoverTween?.cancel();
    v.hoverTween = null;
    this.group.remove(v.mesh);
    for (const d of v.disposables) d.dispose();
    if (this.dragged === v) this.dragged = null;
    this.cards.splice(i, 1);
  }

  private view(uid: number): CardView | undefined {
    return this.cards.find((v) => v.card.uid === uid);
  }

  /**
   * Place the fan.
   *
   * Every number here comes from `L`. The band is a fraction of the frame
   * height; the step is the *visible* width of a card (its width minus what the
   * neighbour hides, minus the transparent canvas margin, which is not card);
   * and the arc is the sagitta of a circle of `L.cardFanRadius` spanning the
   * fan's own width. Nothing is tuned in pixels, so the fan is the same
   * object at 1280x720 and at 2560x1440.
   *
   * The arc is additionally clamped: a ten-card hand is wider than the circle's
   * chord allows without the ends dropping off the bottom of the frame, so the
   * sagitta is capped at `band * 0.34` of the viewport height. Without the cap
   * the widest hand reads as a shallow bowl instead of a hand.
   */
  private layout(): void {
    const n = this.hand.length;
    this.cardScale = (HAND.band * this.height) / L.cardH;
    if (n === 0) return;

    // Step for a (1 - L.cardOverlap) visible body, minus the transparent margin
    // the wider canvas carries on the covering side — without that subtraction
    // the pad widens the fan and only 70% of each card stays visible.
    const step = (L.cardW * (1 - L.cardOverlap) - FACE.padX) * this.cardScale;
    const totalW = step * (n - 1);
    const bodyH = L.cardH * this.cardScale;
    // A DOM panel can own the left of the band: the fan recentres inside the
    // span it leaves rather than letting cards slide under it and go dead
    // (issue #95). When the free span is narrower than the fan the fan centres
    // on what is left, so the overflow falls on both sides instead of stacking
    // under the panel.
    const bodyHalf = (L.cardW * this.cardScale) / 2;
    const cxLo = this.leftObstacle + PANEL_GAP + bodyHalf + totalW / 2;
    const cxHi = this.width / 2 - bodyHalf - totalW / 2;
    const cx = cxLo > cxHi
      ? (this.leftObstacle + PANEL_GAP + this.width / 2) / 2
      : Math.min(Math.max(0, cxLo), cxHi);
    // A third of the shadow padding, so the card's own shadow lands inside the
    // frame instead of being cut by the bottom edge.
    const baseY = -this.height / 2 + (FACE.padBottom / 3) * this.cardScale + bodyH / 2;
    const arc = Math.min(fanArcPx(totalW), this.height * HAND.band * 0.34);
    const maxRot = (L.cardMaxRot * Math.PI) / 180;

    for (let i = 0; i < n; i++) {
      const v = this.view(this.hand[i]!.uid);
      if (!v) continue;
      // t: -1 at the left end, 0 dead centre, +1 at the right end.
      const t = n > 1 ? (i - (n - 1) / 2) / ((n - 1) / 2) : 0;
      v.restX = cx - totalW / 2 + step * i;
      // The ends of the fan rise: a hand is an arc around a point below the
      // frame, and a flat row of cards is the single clearest tell of a
      // programmer-drawn hand.
      v.restY = baseY - arc * t * t;
      // Left cards lean their top to the left, right cards to the right, which
      // is the same sign the arc curves in.
      v.restRot = -t * maxRot;
      v.slot = i;
    }
  }

  /**
   * How far a card is pushed sideways by its neighbours' hover.
   *
   * A real hand parts around the card you are looking at: the hovered card
   * comes up AND the two next to it slide apart to make room. The old build
   * lifted the hovered card only, so at 23% overlap the card rose *through* its
   * neighbours and the fan never appeared to open. `gap` is how far each
   * neighbour moves away, as a fraction of the fan step, eased by distance so
   * the second neighbour moves less than the first.
   */
  private neighbourGap(): number {
    return L.cardW * this.cardScale * 0.085;
  }

  /**
   * The most-forward card in the fan right now.
   *
   * The centre card is the hand's focus: it is the one the player is about to
   * play, it is the highest point of the arc, and StS2 draws it over both of its
   * neighbours. A pure slot-ordered render puts the right-hand card in front of
   * it for every fan with an even number of cards, which is half of all hands.
   */
  private focusSlot(): number {
    return (this.cards.length - 1) / 2;
  }

  /** Per-frame: hover, drag, play animation. */
  update(dt: number, now: number, pointerX: number, pointerY: number): void {
    if (!this.gameTicker) this.ticker.update(dt);
    const ticker = this.gameTicker ?? this.ticker;
    this.pointerX = pointerX;
    this.pointerY = pointerY;

    /** The body's offset from the canvas centre, in card-space px. */
    const bodyOffset = this.bodyOffsetY();

    /** Which card is hovered, and how hard, for the neighbour separation. */
    const focus = this.cards.find((c) => (c.hovered || c.dragging) && c.playT <= 0) ?? null;
    const gap = this.neighbourGap();

    for (let i = this.cards.length - 1; i >= 0; i--) {
      const v = this.cards[i]!;

      // --- hover: M.cardHoverIn with an overshoot, M.cardHoverOut on the way
      // back. outBack peaks at 1.0999, so the card overshoots its hover scale
      // by ~10% mid-tween and settles back — that pop is the StS feel, and it
      // is the reason this cannot be a plain lerp.
      const want = v.hovered || v.dragging ? 1 : 0;
      if (want !== v.hoverWant) {
        v.hoverWant = want;
        const from = v.hoverT;
        v.hoverTween?.cancel();
        v.hoverTween = ticker.to(
          want ? M.cardHoverIn : M.cardHoverOut,
          (k) => { v.hoverT = from + (want - from) * k; },
          { ease: want ? ease.outBack : ease.outCubic },
        );
      }

      // --- rejected-play shake: a decaying ±NUDGE_PX ending at an explicit zero
      if (v.nudge > 0) {
        v.nudge = Math.max(0, v.nudge - dt);
        // Reset explicitly instead of letting the offset decay asymptotically:
        // an offset that outlives its signal is exactly how the old
        // `lift = -18` left unaffordable cards sunk for the rest of the turn.
        if (v.nudge === 0) {
          v.hoverTween?.cancel();
          v.hoverTween = null;
          v.hoverWant = 0;
          v.hoverT = 0;
          v.lift = 0;
        }
      }
      // M.cardReturn is the phase a failed play already uses to come back to
      // hand, so the shake shares it rather than inventing a duration.
      const decay = v.nudge / M.cardReturn;
      const shake = decay > 0 ? Math.sin(TAU * 1.5 * (1 - decay)) * NUDGE_PX * decay : 0;

      // --- neighbours part around the card being looked at. `away` is signed
      // by which side of the focus this card sits and falls off with distance,
      // so a six-card hand opens by one gap at the focus and half a gap at the
      // next card out. Zero when nothing is hovered, which is why a resting fan
      // is unaffected by this code path.
      let away = 0;
      if (focus && focus !== v && v.playT <= 0) {
        const slots = focus.slot - v.slot;
        const distance = Math.abs(slots);
        if (distance <= 2) {
          const falloff = 1 / distance;
          const eased = falloff * Math.min(1, v.hoverT + 0.35);
          away = Math.sign(slots) * gap * eased;
        }
      }

      v.hoverT = Math.max(0, v.hoverT);
      v.scale = 1 + (L.cardHoverScale - 1) * v.hoverT;
      v.lift = L.cardHoverLift * v.hoverT;
      v.glow = Math.max(v.hoverT, v.legalTarget ? 1 : 0);
      v.rim.visible = v.legalTarget && v.playT <= 0;
      v.scrim.visible = v.veil && v.playT <= 0;

      // Hovered and dragged cards draw over their neighbours, the way a real
      // hand parts around the card being looked at, and the centre card is
      // explicitly the most forward so an even fan does not put the right-hand
      // card in front of it.
      const isFocusSlot = Math.abs(v.slot - this.focusSlot()) < 0.5;
      const order = CARD_ORDER + v.slot * ORDER_STRIDE
        + (v.hovered || v.dragging ? HOVER_ORDER_BUMP : 0)
        + (isFocusSlot ? FOCUS_ORDER_BUMP : 0);
      v.mesh.renderOrder = order;
      v.rim.renderOrder = order - 1;
      v.scrim.renderOrder = order + 1;

      const material = v.mesh.material as THREE.MeshBasicMaterial;
      const rimMaterial = v.rim.material as THREE.MeshBasicMaterial;
      const scrimMaterial = v.scrim.material as THREE.MeshBasicMaterial;

      if (v.playT > 0) {
        // --- played: travel, spin flat, converge, then a separate fade ---
        v.playT = Math.max(0, v.playT - dt / M.cardPlay);
        const p = 1 - v.playT;
        const travel = ease.outCubic(p);
        // The fade is its own short phase at the END of the travel: dissolving
        // across the whole 280ms reads as the card leaking away rather than as
        // being played.
        const elapsed = p * M.cardPlay;
        const fadeStart = M.cardPlay - M.cardPlayFade;
        const fade = elapsed <= fadeStart ? 1 : 1 - (elapsed - fadeStart) / M.cardPlayFade;
        // Commits up and forward from wherever it was released.
        const s = (1 + (CARD_PLAY_SCALE - 1) * travel) * this.cardScale;
        v.mesh.position.x = v.restX + (v.fromX - v.restX) * (1 - travel);
        v.mesh.position.y = v.restY + (v.fromY - v.restY) * (1 - travel)
          + ELEV.cardPlaying * travel + bodyOffset * s;
        v.mesh.rotation.z = v.restRot + (CARD_PLAY_ROT - v.restRot) * travel;
        v.mesh.scale.set(CARD_MESH_W * s, CARD_MESH_H * s, 1);
        material.opacity = fade;
        rimMaterial.opacity = fade;
        scrimMaterial.opacity = fade;
      } else {
        // --- dealt, resting, returning, or dragged ---
        // `k` is how far the card is from its rest pose: 0 at the pile it was
        // dealt from (or at the point it was dropped), 1 at rest.
        let k = 1;
        let fade = 1;
        let grow = 1;
        if (v.returnT > 0) {
          // Dropped somewhere illegal: come back over M.cardReturn instead of
          // teleporting back into the fan.
          v.returnT = Math.max(0, v.returnT - dt / M.cardReturn);
          k = ease.outCubic(1 - v.returnT);
        } else {
          const age = now - v.born;
          if (age < M.cardDraw) {
            // Dealt in on its own stagger slot, so a five-card draw reads as
            // five cards rather than as the hand popping into existence.
            k = ease.outCubic(Math.max(0, age / M.cardDraw));
            fade = age < 0 ? 0 : k;
            grow = 0.6 + 0.4 * k;
          }
        }
        const px = v.dragging ? this.pointerX + v.grabX : v.restX + away + shake;
        const py = v.dragging ? this.pointerY + v.grabY : v.restY + v.lift;
        // A dragged card is a held object: drilled up to hover scale, flat.
        const held = v.dragging ? L.cardHoverScale : 1;
        const s = v.scale * held * grow * this.cardScale;
        v.mesh.position.x = px + (v.fromX - px) * (1 - k);
        v.mesh.position.y = py + (v.fromY - py) * (1 - k) + bodyOffset * s;
        v.mesh.rotation.z = v.dragging ? 0 : v.restRot * k;
        // The body hangs below the canvas centre by the top padding, so the
        // offset is scaled WITH the card: otherwise a hover pops the body
        // up-screen instead of growing it about its own centre.
        v.mesh.scale.set(CARD_MESH_W * s, CARD_MESH_H * s, 1);
        material.opacity = fade;
        rimMaterial.opacity = fade;
        scrimMaterial.opacity = fade;
      }

      if (v.playT === 0 && !this.uidInHand.has(v.card.uid)) this.destroyView(i);
    }
  }

  /** Start a card leaving the hand. */
  play(card: CardInstance): void {
    const v = this.view(card.uid);
    if (!v) return;
    v.playT = 1;
    v.returnT = 0;
    // Commit from wherever the card actually is — a dragged card is played
    // from the point it was released, not from its slot in the fan.
    const s = v.scale * this.cardScale;
    v.fromX = v.mesh.position.x;
    v.fromY = v.mesh.position.y - this.bodyOffsetY() * s;
  }

  /**
   * The rejected-play feedback: a decaying ±8px shake, then an explicit reset.
   *
   * The old wiring set `lift = -18` and left it there, so a card the player
   * could not afford sat permanently sunk below its neighbours for the rest of
   * the turn — a state, not a signal.
   */
  reject(card: CardInstance | CardView): void {
    const v = 'mesh' in card ? card : this.view(card.uid);
    if (v) v.nudge = M.cardReturn;
  }

  /** Light the neon rim on a card that has somewhere legal to go. */
  setLegalTarget(card: CardInstance | CardView, legal: boolean): void {
    const v = 'mesh' in card ? card : this.view(card.uid);
    if (v) v.legalTarget = legal;
  }

  /** Clear every rim — call when the drag ends or the target set changes. */
  clearLegalTargets(): void {
    for (const v of this.cards) v.legalTarget = false;
  }

  /**
   * Begin dragging the topmost card under the pointer.
   *
   * Returns the view so the caller can ask the controller whether the card can
   * play; grab offsets are recorded so the card does not snap to the cursor.
   */
  beginDrag(px: number, py: number): CardView | null {
    const v = this.hitTest(px, py);
    this.pointerX = px;
    this.pointerY = py;
    if (!v) return null;
    v.dragging = true;
    v.returnT = 0;
    v.grabX = v.mesh.position.x - px;
    v.grabY = v.mesh.position.y - py;
    this.dragged = v;
    return v;
  }

  /** Feed the pointer while dragging. update()'s own pointer works too. */
  moveDrag(px: number, py: number): void {
    this.pointerX = px;
    this.pointerY = py;
  }

  /** Release the drag. `commit` false animates the card back to its slot. */
  endDrag(commit: boolean): CardView | null {
    const v = this.dragged;
    if (!v) return null;
    v.dragging = false;
    v.grabX = 0;
    v.grabY = 0;
    this.dragged = null;
    if (!commit) {
      // Dropped on nothing legal. Return to the fan over M.cardReturn from the
      // point of release, so the hand answers "no" instead of silently
      // snapping the card back and looking like it was never picked up.
      const s = v.scale * this.cardScale;
      v.fromX = v.mesh.position.x;
      v.fromY = v.mesh.position.y - this.bodyOffsetY() * s;
      v.returnT = 1;
    }
    return v;
  }

  /**
   * Index under the pointer, topmost first.
   *
   * Tests the card *body*, not the canvas: the canvas carries a transparent
   * margin for the orb overhang and the drop shadow, and a hit box that
   * includes it would steal hovers from the card behind.
   */
  hitTest(px: number, py: number): CardView | null {
    let best: CardView | null = null;
    const scale = this.cardScale;
    const hw = (L.cardW / 2) * scale;
    const hh = (L.cardH / 2) * scale;
    for (const v of this.cards) {
      if (v.playT > 0) continue;
      const cy = v.mesh.position.y - this.bodyOffsetY() * scale * v.scale;
      if (Math.abs(px - v.mesh.position.x) > hw) continue;
      if (Math.abs(py - cy) > hh) continue;
      if (!best || v.mesh.renderOrder > best.mesh.renderOrder) best = v;
    }
    return best;
  }

  dispose(): void {
    for (let i = this.cards.length - 1; i >= 0; i--) this.destroyView(i);
    if (activeHand === this) activeHand = null;
  }
}

/* ------------------------------------------------------------------ *
 * Wiring seam
 * ------------------------------------------------------------------ */

/**
 * Idempotent hand sync — call it every frame, it rebuilds nothing when nothing
 * changed.
 *
 *   ensureHand(run.hand, run.energy, elapsed)      // main.ts frame()
 *
 * `elapsed` must be the same seconds-based clock that Hand.update() receives,
 * because the draw-in stagger is scheduled on it. Passing a hand overrides the
 * registered one, for callers that kept their own reference.
 *
 * This is the call main.ts is missing: without it Hand.cards stays empty,
 * layout() returns at `n === 0`, and not one CardView is ever created. The
 * hand is not invisible and it is not behind the board — it does not exist.
 */
export function ensureHand(
  hand: readonly CardInstance[], energy: number,
  canPlay: (card: CardInstance) => boolean,
  now: number, owner: Hand | null = activeHand,
): void {
  owner?.ensure(hand, energy, canPlay, now);
}

/** The hand the app constructed, or null before it exists. Lets a caller reach
    the view of one card (drag, legal-target rim) without threading a reference
    through the whole boot. */
export function currentHand(): Hand | null { return activeHand; }


/* ------------------------------------------------------------------ *
 * Card textures
 *
 * The face itself is painted by card.ts. Hand owns only the *sharing*: one
 * texture per distinct card, so ten views of a card that changes (upgrade,
 * cost) still share, but a card that never changes is painted once.
 * ------------------------------------------------------------------ */

function toTexture(cv: HTMLCanvasElement): THREE.CanvasTexture {
  const t = new THREE.CanvasTexture(cv);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  t.needsUpdate = true;
  return t;
}

/** Paint one card and wrap it as a texture. */
function cardTexture(card: CardInstance): THREE.CanvasTexture {
  return toTexture(paintCard(card));
}

let overlayCache: { rim: THREE.CanvasTexture; veil: THREE.CanvasTexture } | null = null;

/**
 * The neon rim and the unaffordable scrim, built once for the whole game.
 *
 * Both are pure silhouette geometry of the card — no per-card content — so
 * sharing them costs two textures where per-card copies would cost twenty
 * (ten cards would be 20MB of identical GPU memory), and neither has to be
 * re-uploaded when energy changes.
 */
function sharedOverlays(): { rim: THREE.CanvasTexture; veil: THREE.CanvasTexture } {
  if (overlayCache) return overlayCache;
  const ss = FACE.ss;
  const { cw, ch } = cardCanvasSize(ss);
  const x = FACE.padX * ss;
  const y = FACE.padTop * ss;
  const w = L.cardW * ss;
  const h = L.cardH * ss;
  const c = BAR.uiCorner * ss;

  const rc = document.createElement('canvas');
  rc.width = cw;
  rc.height = ch;
  const rg = rc.getContext('2d')!;
  const rw = FACE.rimPx * ss;
  rg.lineJoin = 'miter';
  rg.strokeStyle = BAR.neon;
  rg.shadowColor = BAR.neon;
  rg.shadowBlur = 5 * ss;
  rg.lineWidth = rw;
  // Two passes over the same path: the shadow pass is translucent on its own,
  // and a neon line that is not at full value reads as a grey outline.
  for (let i = 0; i < 2; i++) {
    chamferPath(rg, x - rw / 2, y - rw / 2, w + rw, h + rw, c + rw / 2);
    rg.stroke();
  }

  const vc = document.createElement('canvas');
  vc.width = cw;
  vc.height = ch;
  const vg = vc.getContext('2d')!;
  // Same slate as the baked scrim in card.ts, so an unaffordable card looks
  // identical whether it was scrimmed offline or live.
  vg.globalAlpha = FACE.veilAlpha;
  vg.fillStyle = CV.faceGround;
  chamferPath(vg, x, y, w, h, c);
  vg.fill();
  vg.globalAlpha = 1;
  vg.strokeStyle = CV.faceGround;
  vg.lineWidth = 2 * ss;
  chamferPath(vg, x + ss, y + ss, w - 2 * ss, h - 2 * ss, Math.max(2, c - ss));
  vg.stroke();

  overlayCache = { rim: toTexture(rc), veil: toTexture(vc) };
  return overlayCache;
}

/** The project's only corner geometry, re-exported by card.ts. Kept local so
    this module has no import cycle back into the painter. */
function chamferPath(
  g: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, c: number,
): void {
  const k = Math.max(0, Math.min(c, Math.min(w, h) / 2));
  g.beginPath();
  g.moveTo(x + k, y);
  g.lineTo(x + w - k, y);
  g.lineTo(x + w, y + k);
  g.lineTo(x + w, y + h - k);
  g.lineTo(x + w - k, y + h);
  g.lineTo(x + k, y + h);
  g.lineTo(x, y + h - k);
  g.lineTo(x, y + k);
  g.closePath();
}
