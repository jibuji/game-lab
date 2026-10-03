import * as THREE from "three";
import { SUN } from "../config.js";
import { EV } from "../core/bus.js";
import { sunTexture, blobShadowTexture, radialTexture } from "../render/textures.js";
import { clamp, clamp01, lerp, smoothstep } from "../core/mathx.js";

/**
 * SunSystem — the economy's heartbeat.
 *
 * Three ideas carry this file:
 *
 *  1. CADENCE IS A GROOVE, NOT NOISE.  PvZ picks the next sun delay at random,
 *     which makes the economy feel like an ambush.  We ramp deterministically
 *     (FIRST_INTERVAL -> MIN_INTERVAL across RAMP_WAVES) and then modulate that
 *     base with a short repeating *phrase* of multipliers whose mean is exactly
 *     1.  So the average income matches the config to the second, but the gaps
 *     land on a recognisable rhythm the player can feel and play to.
 *
 *  2. POSITION IS CHAOS, TEMPO IS ORDER.  Where a sun lands is drawn freely
 *     across the lawn, and drops sometimes arrive as a small cluster with
 *     staggered arrival — variety where it does not matter, consistency where
 *     it does.
 *
 *  3. SUN IS THE MOST-CLICKED OBJECT IN THE GAME.  It arcs down, bounces, bobs,
 *     spins, glows, and the click is forgiving.  `tryCollect()` is consulted by
 *     input.js *before* placement, so clicking a sun can never also plant — and
 *     it answers in screen space, so "forgiving" costs the lawn nothing.
 *
 * Contract:
 *   suns: SunToken[]
 *   spawnAt(x, z, {fromSky, delay, value, vx, vz}) -> SunToken
 *   tryCollect(client, camera, rect) -> boolean  (CSS-pixel pointer position)
 *   total
 *   update(dt)
 */

/* ------------------------------------------------------------------ *
 * Feel constants.  Derived from config where config speaks; local
 * where the config has no opinion and the *feel* is the design.
 * ------------------------------------------------------------------ */

/** Resting centre height of a sun sitting on the grass. */
const REST_Y = 0.6;
/** Where a sky sun is born — just off the top of the frame. */
const SKY_START_Y = 4.35;
/** Gravity.  Scales off SUN.FALL_SPEED so the config knob still means something. */
const GRAVITY = SUN.FALL_SPEED * 2.2;
/** Bounce restitution: each impact keeps this much of the impact speed. */
const BOUNCE_KEEP = 0.3;
/** Below this vertical speed a bounce counts as finished. */
const BOUNCE_EPS = 0.035;
/** Seconds of bob/spin phase, and how fast the rays turn. */
const BOB_SPEED = 2.15;
const SPIN_SPEED = 0.34;
/**
 * How far off a sun a click may land and still gather it, in CELLS.
 *
 * The number is a trade between two things that are one cell apart:
 *   - too small and a click that was clearly meant for the sun misses, which
 *     taxes the economy the whole level is balanced around;
 *   - too large and the sun eats the click meant for the cell next door, which
 *     is worse, because that click produces no plant AND no sun and no message.
 * 0.62 clears the first (PvZ-level forgiveness, 0.5 cells) with room to spare
 * and stays well clear of the second (a neighbouring cell centre is 1.0 away).
 * The old rule sat at 2.03 and was quietly breaking the second one on 13 cells
 * of 45.
 */
const FORGIVE_CELLS = 0.62;
/** Flat pixel padding, so forgiveness survives a sprite that projects small. */
const PICK_PAD_PX = 8;
/** Sky suns are big and loud; sunflower coins are small and quick. */
const SKY_SCALE = 0.72;
const FLOWER_SCALE = 0.46;
/** Ground life.  Sky sun is the urgent one; a flower coin may linger. */
const SKY_GROUND_LIFE = SUN.LIFETIME;
const FLOWER_GROUND_LIFE = SUN.GROUND_LIFETIME;
/** Fade-out window.  Nothing in this game ever just pops. */
const FADE_TIME = 1.6;

/**
 * The groove.  Eight multipliers, mean exactly 1.0, so the *average* cadence is
 * precisely the ramp in config while the individual gaps sit on a beat:
 * a plain beat, an answer, a push, a rest.  It repeats, which is what makes it
 * a groove rather than a shuffle.
 *
 * Exported so the economy scenario can assert the rhythm rather than guess at it.
 */
export const SUN_PHRASE = [1.0, 0.86, 1.08, 0.9, 1.04, 0.92, 1.14, 1.06];

/**
 * The count-in.
 *
 * SUN.FIRST_INTERVAL (9.5s) is PvZ's *slow* end of the natural range, and taken
 * cold it starves the opening: the first zombie lands at 18s and DESIGN.md
 * demands 3–5 sunflowers be down by then.  PvZ solves this by handing the
 * opening a burst of quick sun and then settling.  So the first
 * OPENING_BEATS beats run compressed, ramping smoothly into the groove's real
 * tempo — the free money visibly stops, which is the point.
 */
export const SUN_OPENING_BEATS = 4;
export const SUN_OPENING_FACTOR = 0.58;

/* ------------------------------------------------------------------ */
/* Scratch for screen-space picking. Reused; picking runs on every press. */

const _projA = new THREE.Vector3();
const _projB = new THREE.Vector3();
/** Screen-space scratch. Plain objects, not Vectors: no projection on these. */
const _pxA = { x: 0, y: 0 };
const _pxB = { x: 0, y: 0 };

/* ------------------------------------------------------------------ */

export class SunSystem {
  constructor(game) {
    this.game = game;
    this.suns = [];
    this.phraseStep = 0;
    this.dropCount = 0;
    this.skyCollected = 0;
    this.flowerCollected = 0;

    /** Shared materials — cloned per token so opacity/rotation are per-sun. */
    this.sunMat = new THREE.SpriteMaterial({
      map: sunTexture(),
      transparent: true,
      depthWrite: false,
      toneMapped: false,
    });
    this.flowerMat = new THREE.SpriteMaterial({
      map: sunTexture(),
      color: 0xfff0b4,
      transparent: true,
      depthWrite: false,
      toneMapped: false,
    });
    /** Additive glow behind every sun so it is unmistakable against grass. */
    this.haloMat = new THREE.SpriteMaterial({
      map: radialTexture("rgba(255,236,150,0.95)", "rgba(255,186,54,0)", 1.7),
      blending: THREE.AdditiveBlending,
      transparent: true,
      depthWrite: false,
      toneMapped: false,
    });
    this.shadowMat = new THREE.MeshBasicMaterial({
      map: blobShadowTexture(),
      transparent: true,
      depthWrite: false,
      opacity: 0.5,
      toneMapped: false,
    });

    this.timer = 0;
    this.reset();
  }

  reset() {
    for (const s of this.suns) this.disposeToken(s);
    this.suns.length = 0;
    this.phraseStep = 0;
    this.beat = -1;
    this.lastGap = 0;
    this.lastDrop = null;
    this.dropCount = 0;
    this.skyCollected = 0;
    this.flowerCollected = 0;
    this.timer = 0;
    // PvZ's first sun lands early enough to seed the opening.
    this.timer = Math.min(SUN.FIRST_INTERVAL * 0.45, 4.25);
  }

  get total() {
    return this.game.sun;
  }

  /** 0 at level start, 1 once the cadence has fully tightened. */
  get rampProgress() {
    return clamp01(this.game.waveIndex / Math.max(1, SUN.RAMP_WAVES));
  }

  /** The tempo the ramp is currently pointing at, before the groove. */
  get baseInterval() {
    return lerp(SUN.FIRST_INTERVAL, SUN.MIN_INTERVAL, this.rampProgress);
  }

  /** How compressed the next beat still is: 1 once the count-in is over. */
  get openingFactor() {
    if (this.beat >= SUN_OPENING_BEATS - 1) return 1;
    return lerp(SUN_OPENING_FACTOR, 1, this.beat / SUN_OPENING_BEATS);
  }

  /** The next gap, in seconds: the groove phrase applied to the ramp. */
  nextInterval() {
    const mult = SUN_PHRASE[this.phraseStep % SUN_PHRASE.length];
    this.phraseStep++;
    this.beat++;
    this.lastGap = this.baseInterval * this.openingFactor * mult;
    return this.lastGap;
  }

  /**
   * Create a sun.
   *
   * `fromSky: true`  — born off the top of the frame, arcs down onto the lawn.
   * `fromSky: false` — a sunflower coin: hops out of the plant and lands beside
   *                    it, smaller, paler and quicker to expire.
   *
   * Extra options are only used internally for staggered clusters.
   */
  spawnAt(x, z, { fromSky = false, delay = 0, value, vx = 0, vz = 0 } = {}) {
    const token = new SunToken(this, x, z, { fromSky, delay, value, vx, vz });
    this.suns.push(token);
    this.game.root.add(token.group);
    this.game.bus.emit(EV.SUN_SPAWNED, { x, z, fromSky });
    return token;
  }

  /**
   * Collect the best sun near a pointer, in SCREEN space.
   *
   * This used to be a world-space radius, and that was wrong in a way no amount
   * of tuning could fix. The player aims at the SPRITE, which floats above the
   * grass; the ray through the sprite centre meets the ground well BEYOND it.
   * Measured (tools/scenarios/measure-sun-click.mjs), that offset is 0.76 cells
   * for a sun resting on the lawn and grows to 6.8 cells by the top of its fall
   * — so the test had to grow with height, and adding a forgiving constant on
   * top of it is what produced the defect:
   *
   *     reach = PICKUP_RADIUS + PICKUP_PAD + |y| * 1.9
   *
   * At rest that is 2.03 cells of horizontal reach around ONE sun sitting on
   * the grass, and cell centres sit 1.0 apart — so a resting sun silently
   * swallowed clicks meant for 13 of the 45 cells on the board. Because
   * `commitCell` consults the sun before it plants, that was a planting click
   * that did nothing at all, with no message. Tighter is not the answer either:
   * clicking the sprite's own edge needs every last one of those 0.76 cells, and
   * the neighbouring cell centre is only 1.0 away, so the two requirements
   * overlap in world space no matter what number is chosen.
   *
   * The fix is to ask the question the player is actually asking — "did I click
   * on that thing?" — which is a screen-space question, and one that needs no
   * correction term at all: the height offset, the perspective and the sprite's
   * apparent size are all already in the projection. The forgiveness is then a
   * flat 0.62 cells around the ball and around its contact shadow, which is
   * about a third of what the old rule reached — so a sun takes nothing but
   * itself and the grass beside it, instead of a 4x4 block of the lawn.
   *
   * Pointer only, deliberately: a keyboard Enter plants at the cursor and must
   * not be hijacked by a sun the cursor happens to be near.
   *
   * The camera and the canvas box come from the caller. SunSystem has no canvas
   * of its own, and the input system already holds both — and the box it holds
   * is the same one it raycasts against, so a resize cannot leave the two
   * disagreeing about where anything is.
   *
   * @param {{x:number,y:number}|null} client  pointer position, in CSS pixels
   * @param {THREE.Camera} camera
   * @param {DOMRect} rect  the canvas' bounding box
   * @returns {boolean} whether a sun was collected
   */
  tryCollect(client, camera, rect) {
    if (!client || !camera || !rect || !rect.width) return false;
    let best = null;
    let bestScore = Infinity;
    for (const s of this.suns) {
      if (s.collected || !s.active) continue;
      const pick = s.screenPick(client, camera, rect);
      if (!pick) continue;
      if (pick.score <= 1 && pick.score < bestScore) {
        best = s;
        bestScore = pick.score;
      }
    }
    if (!best) return false;
    best.collect();
    return true;
  }

  disposeToken(token) {
    this.game.root.remove(token.group);
    token.sun.material.dispose();
    token.halo.material.dispose();
    token.shadow.material.dispose();
    token.shadow.geometry.dispose();
  }

  update(dt) {
    this.dropSkySun(dt);

    for (let i = this.suns.length - 1; i >= 0; i--) {
      const s = this.suns[i];
      s.update(dt);
      if (s.done) {
        this.disposeToken(s);
        this.suns.splice(i, 1);
      }
    }
  }

  /** The rhythm: one timer, one beat, every beat a drop (sometimes a cluster). */
  dropSkySun(dt) {
    this.timer -= dt;
    if (this.timer > 0) return;

    const p = this.rampProgress;
    this.timer += this.nextInterval();
    const beat = this.beat;
    const gap = this.lastGap;

    // Position: free across the lawn, with a little edge bias so coins do not
    // hide under the house wall or off the far apron.
    const grid = this.game.grid;
    const x = this.game.rng.float(0.35, grid.width - 0.35);
    const z = this.game.rng.float(0.25, grid.height - 0.25);

    // Cluster: a rarity that reads as a treat, never as income.  Roughly one
    // beat in eight early and one in four late carries a second coin, which
    // keeps the average beat value near 1.1 suns so the curve stays honest.
    const r = this.game.rng.next();
    let count = 1;
    if (r < 0.015 + 0.035 * p) count = 3;
    else if (r < 0.06 + 0.1 * p) count = 2;

    // Published before spawning so a listener on SUN_SPAWNED can see the beat
    // that produced it.  `nextGap` is the gap this beat just started, i.e. the
    // gap that will run until the FOLLOWING beat.  The economy scenario uses
    // this instead of guessing at the rhythm.
    this.lastDrop = { beat, nextGap: gap, count, x, z, wave: this.game.waveIndex };

    for (let i = 0; i < count; i++) {
      const a = this.game.rng.float(0, Math.PI * 2);
      const d = count === 1 ? 0 : this.game.rng.float(0.28, 0.68);
      this.spawnAt(
        clamp(x + Math.cos(a) * d, 0.3, grid.width - 0.3),
        clamp(z + Math.sin(a) * d, 0.22, grid.height - 0.22),
        { fromSky: true, delay: i * 0.26 },
      );
    }
    this.dropCount++;
  }
}

/* ------------------------------------------------------------------ */

class SunToken {
  constructor(system, x, z, { fromSky, delay, value, vx, vz }) {
    this.system = system;
    this.game = system.game;
    this.fromSky = fromSky;
    this.value = value ?? (fromSky ? SUN.VALUE : SUN.SUNFLOWER_VALUE);
    this.baseScale = fromSky ? SKY_SCALE : FLOWER_SCALE;
    this.haloScale = fromSky ? 1.85 : 1.55;

    this.collected = false;
    this.collecting = 0;
    this.done = false;
    this.active = delay <= 0;

    this.delay = delay;
    this.age = 0;
    this.bobPhase = this.game.rng.float(0, Math.PI * 2);
    this.spin = this.game.rng.float(0, Math.PI * 2);
    this.spinRate = fromSky ? SPIN_SPEED : -SPIN_SPEED * 1.6; // coins turn the other way
    this.squash = 0; // 1 at the instant of impact, springs back to 0
    this.landed = !fromSky;
    this.vy = 0;
    this.vx = vx;
    this.vz = vz;
    this.groundLife = fromSky ? SKY_GROUND_LIFE : FLOWER_GROUND_LIFE;
    this.life = this.groundLife;
    this.fade = 1;

    /** Where the click ray hits the ground — what tryCollect measures against. */
    this.position = new THREE.Vector3(x, fromSky ? SKY_START_Y : REST_Y, z);

    // Sky suns also drift slightly on the way down: the "arc" reads better than
    // a plumb line, and it guarantees no two drops ever look identical.  The
    // entry point is offset so the sun arcs *into* its target cell.
    this.drift = { x: 0, z: 0 };
    if (fromSky) {
      const a = this.game.rng.float(0, Math.PI * 2);
      const mag = this.game.rng.float(0.12, 0.42);
      this.drift.x = Math.cos(a) * mag;
      this.drift.z = Math.sin(a) * mag;
      this.position.x -= this.drift.x;
      this.position.z -= this.drift.z;
    } else {
      // Sunflower coins hop: an upward kick, then gravity, landing nearby.
      const a = this.game.rng.float(0.25, 2.9); // biased forward, out of the bloom
      const mag = this.game.rng.float(0.34, 0.62);
      this.vx = vx || Math.cos(a) * mag;
      this.vz = vz || Math.sin(a) * mag;
      this.vy = 1.15;
      this.position.y = REST_Y + 0.42;
    }

    this.build();
  }

  build() {
    const sys = this.system;
    this.group = new THREE.Group();

    // Contact shadow on the grass: sells the height while falling.
    this.shadow = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), sys.shadowMat.clone());
    this.shadow.rotation.x = -Math.PI / 2;
    this.shadow.position.set(this.position.x, 0.045, this.position.z);
    this.shadow.renderOrder = 1;
    this.group.add(this.shadow);

    // Additive halo — the reason a sun is never lost against green.
    this.halo = new THREE.Sprite(sys.haloMat.clone());
    this.halo.scale.setScalar(this.baseScale * this.haloScale);
    this.halo.position.copy(this.position);
    this.halo.renderOrder = 2;
    this.group.add(this.halo);

    this.sun = new THREE.Sprite((this.fromSky ? sys.sunMat : sys.flowerMat).clone());
    this.sun.scale.setScalar(this.baseScale);
    this.sun.position.copy(this.position);
    this.sun.renderOrder = 3;
    this.group.add(this.sun);

    // Cluster arrivals stagger into view rather than materialising on the lawn.
    this.group.visible = this.active;
  }

  /**
   * How far the pointer is from this sun, normalised so that 1.0 is "just
   * inside the edge of what you are allowed to click". Below 1 collects.
   *
   * TWO discs, because a sun is two things a player aims at: the glowing ball,
   * and the patch of grass it is sitting on. Clicking the ball is obvious;
   * clicking the ground at the base of it is what most people actually do, and
   * it is the click the old world-space rule was accidentally serving. Scoring
   * both and taking the better one accepts either without widening either.
   *
   * Everything comes from projecting the world position, so camera angle,
   * distance and the sprite's own scale are all accounted for with no
   * hand-tuned correction. Two scratch vectors are reused: this runs on every
   * pointer press and must not allocate.
   *
   * @returns {{score:number, ball:number, shadow:number}|null}
   */
  screenPick(client, camera, rect) {
    const toScreen = (v, out) => {
      v.project(camera);
      // Behind the camera or past the far plane: the projection is meaningless.
      if (v.z < -1 || v.z > 1) return false;
      out.x = rect.left + ((v.x + 1) / 2) * rect.width;
      out.y = rect.top + ((-v.y + 1) / 2) * rect.height;
      return true;
    };

    if (!toScreen(_projA.copy(this.position), _pxA)) return null;

    // The sprite is a billboard, so one world unit along the camera's own right
    // axis tells us how many pixels a cell is worth at this sun's depth.
    const e = camera.matrixWorld.elements;
    _projB.set(e[0], e[1], e[2]);
    if (!toScreen(_projB.multiplyScalar(0.5).add(this.position), _pxB)) return null;
    const pxPerUnit = Math.hypot(_pxB.x - _pxA.x, _pxB.y - _pxA.y) / 0.5;
    if (!(pxPerUnit > 0)) return null;

    // A big sky sun is at least as clickable as it looks; forgiveness is the
    // floor, never the ceiling. FORGIVE_CELLS is a RADIUS, measured out from
    // the centre of the ball in the plane of the grass.
    const ballR = Math.max(pxPerUnit * this.baseScale * 0.5, pxPerUnit * FORGIVE_CELLS) + PICK_PAD_PX;
    const ball = Math.hypot(client.x - _pxA.x, client.y - _pxA.y) / ballR;

    // The contact shadow, at the foot of the ball. It is drawn smaller than the
    // ball is wide, and it should be clicked a little more tightly.
    _projA.set(this.position.x, 0.03, this.position.z);
    if (!toScreen(_projA, _pxA)) return { score: ball, ball, shadow: Infinity };
    const shadow = Math.hypot(client.x - _pxA.x, client.y - _pxA.y) / (ballR * 0.8);

    return { score: Math.min(ball, shadow), ball, shadow };
  }

  /** World point handed to fx so the sparkle can launch from the right place. */
  collect() {
    if (this.collected) return;
    this.collected = true;
    this.collecting = 0.13;
    this.game.addSun(this.value);
    this.game.bus.emit(EV.SUN_COLLECTED, {
      value: this.value,
      fromSky: this.fromSky,
      x: this.position.x,
      y: this.position.y,
      z: this.position.z,
    });
    this.game.fx?.sunCollect?.(this.position.clone(), this.value);
    if (this.fromSky) this.system.skyCollected += this.value;
    else this.system.flowerCollected += this.value;
  }

  update(dt) {
    if (this.delay > 0) {
      this.delay -= dt;
      if (this.delay > 0) return;
      this.active = true;
      this.age = 0;
      this.group.visible = true;
    }

    this.age += dt;

    if (this.collected) {
      // Snappy shrink-out: the sparkle has already taken over, so the coin
      // must not linger, but it should not pop either.
      this.collecting -= dt;
      const t = clamp01(1 - this.collecting / 0.13);
      const k = 1 - t * t;
      this.applyScale(k, 1 + t * 0.3);
      this.sun.material.opacity = k;
      this.halo.material.opacity = k * 0.7;
      this.halo.scale.setScalar(this.baseScale * this.haloScale * (1 + t * 0.7));
      this.sun.position.copy(this.position);
      this.halo.position.copy(this.position);
      if (this.collecting <= 0) this.done = true;
      return;
    }

    if (!this.landed) this.fallStep(dt);
    else this.groundStep(dt);

    // Spin: slow, constant, and it never stops for either kind of sun.
    this.spin += this.spinRate * dt;
    this.sun.material.rotation = this.spin;
    this.halo.material.rotation = -this.spin * 0.45;

    this.sun.position.copy(this.position);
    this.halo.position.copy(this.position);

    // Halo breathes so the sun feels alive rather than pasted on.
    const pulse = 0.86 + 0.14 * Math.sin(this.age * 3.1 + this.bobPhase);
    this.halo.scale.setScalar(this.baseScale * this.haloScale * pulse);

    // Contact shadow shrinks and fades as the sun climbs.
    const h = clamp01((this.position.y - REST_Y) / (SKY_START_Y - REST_Y));
    const w = lerp(0.78, 0.34, h);
    this.shadow.scale.set(w, w, 1);
    this.shadow.material.opacity = lerp(0.5, 0.08, h) * this.fade;
    this.shadow.position.x = this.position.x;
    this.shadow.position.z = this.position.z;

    // Impact squash: wide and flat on the bounce, springing back over ~0.2s.
    this.squash = Math.max(0, this.squash - dt * 5.5);
    this.applyScale(this.fade, 1 + this.squash * 0.3);
    this.sun.material.opacity = this.fade;
    this.halo.material.opacity = this.fade * 0.55 * pulse;
  }

  /** Non-uniform scale: `stretch` > 1 squashes vertically and widens. */
  applyScale(mul, stretch = 1) {
    const s = this.baseScale * mul;
    this.sun.scale.set(s * stretch, s / stretch, 1);
  }

  /** Ballistic: a real parabola down, then a couple of small bounces. */
  fallStep(dt) {
    this.vy -= GRAVITY * dt;
    this.position.y += this.vy * dt;
    this.position.x += (this.drift.x * 0.35 + this.vx) * dt;
    this.position.z += (this.drift.z * 0.35 + this.vz) * dt;

    if (this.position.y > REST_Y) return;

    // Impact.
    this.position.y = REST_Y;
    this.squash = 1;
    if (Math.abs(this.vy) < BOUNCE_EPS * 2) {
      this.vy = 0;
      this.landed = true;
    } else {
      this.vy = Math.abs(this.vy) * BOUNCE_KEEP;
    }
    this.drift.x *= 0.5;
    this.drift.z *= 0.5;
    this.vx *= 0.55;
    this.vz *= 0.55;
  }

  /** Resting: gentle bob, plus the graceful fade-out near end of life. */
  groundStep(dt) {
    if (this.vy !== 0) {
      // Still finishing a bounce.
      this.vy -= GRAVITY * dt;
      this.position.y += this.vy * dt;
      this.position.x += this.vx * dt;
      this.position.z += this.vz * dt;
      if (this.position.y <= REST_Y) {
        this.position.y = REST_Y;
        this.squash = 1;
        if (Math.abs(this.vy) < BOUNCE_EPS) this.vy = 0;
        else this.vy = Math.abs(this.vy) * BOUNCE_KEEP;
        this.vx *= 0.5;
        this.vz *= 0.5;
      }
    } else {
      this.position.x += this.vx * dt;
      this.position.z += this.vz * dt;
      this.vx *= Math.exp(-6 * dt);
      this.vz *= Math.exp(-6 * dt);
    }
    this.position.y = REST_Y + Math.sin(this.age * BOB_SPEED + this.bobPhase) * 0.045;

    this.life -= dt;
    if (this.life <= FADE_TIME) {
      const t = clamp01(this.life / FADE_TIME);
      this.fade = smoothstep(t);
    }
    if (this.life <= 0) {
      this.fade = 0;
      this.done = true;
    }
  }
}