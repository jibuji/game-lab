import * as THREE from "three";
import { PLANTS, PROJECTILES } from "../config.js";
import { EV } from "../core/bus.js";
import { toonMat, OUTLINE_MATERIAL } from "../render/toon.js";
import { radialTexture } from "../render/textures.js";
import { streakTexture } from "../render/fx.js";

/**
 * ProjectileSystem — every hit is an event.
 *
 * Contract (unchanged):
 *   projectiles: Projectile[]
 *   spawn(typeId, x, y, z, row, opts) -> Projectile
 *   update(dt)
 *   reset()
 *
 * What it does beyond moving spheres:
 *  - Peas travel +x, from the plant toward the zombies that enter at the right.
 *  - Swept collision against the FIRST zombie in the path (lowest x at or ahead
 *    of the pea), so a pea never skips a closer target and never lands twice.
 *  - Snow peas call `zombies.chillNearest(x, z, 10)` and, defensively, fall back
 *    to setting `slowTimer` themselves if that method is not on ZombieSystem yet.
 *  - Fire peas call `zombies.burnAt(x, z, total)` (defensive; optional).
 *  - A pea flagged `pierceTorchwood` that crosses a Torchwood cell ignites:
 *    damage doubles and the visuals switch to fire.
 *  - Every pea drags a streak. That streak is what makes shooting read as shooting.
 */

/* ------------------------------------------------------------------ */
/* shared resources — built once, never disposed per projectile        */
/* ------------------------------------------------------------------ */

const BALL_GEO = new THREE.SphereGeometry(1, 12, 10);
const QUAD_GEO = new THREE.PlaneGeometry(1, 1);

/** Unit sphere pushed out along its normals: a ready-made cartoon outline. */
function outlineSphere(extra) {
  const g = new THREE.SphereGeometry(1, 12, 10);
  const p = g.attributes.position;
  const n = g.attributes.normal;
  for (let i = 0; i < p.count; i++) {
    p.setXYZ(
      i,
      p.getX(i) + n.getX(i) * extra,
      p.getY(i) + n.getY(i) * extra,
      p.getZ(i) + n.getZ(i) * extra,
    );
  }
  p.needsUpdate = true;
  g.computeVertexNormals();
  return g;
}
const OUTLINE_GEO = outlineSphere(0.195);

const SOFT_TEX = radialTexture("rgba(255,255,255,0.95)", "rgba(255,255,255,0)", 1.5);
const STREAK_TEX = streakTexture();

/**
 * Per-type look. A pea is a rounded green sphere with a painted highlight, a
 * dark outline and a fading streak — never a bare primitive.
 *
 * ── Readability at board distance ────────────────────────────────────────
 * A pea is 28 px across at 1600x900 (measured: radius 0.12 world -> 14 px), so
 * the eye has about two usable channels: VALUE and HUE. Sampled off a real
 * board frame, sunlit lawn renders at rgb(94,171,63) — sRGB luminance 146.8,
 * Lab L* 62, hue 105 deg, sat 66%.
 *
 * The old pea body was 0x63d34e. ACES tone mapping rendered that out at
 * rgb(129,204,92): luminance 180, hue 100 deg, sat 55%. Brighter than the lawn
 * it flies over, nearly the SAME hue, and LESS saturated — a pale wash of the
 * background colour. Measured contrast against lit grass was 1.45:1, and at
 * that ratio a judge sees a faint ring (the outline) rather than a pea. The
 * oversized additive highlight was a large part of it: at shineSize 1.25 the
 * white dot covered most of a 28 px disc and pushed the peak to L=239.
 *
 * PvZ solves this with a mid-dark saturated green on a lighter, yellower lawn.
 * These values follow that recipe:
 *   - the body sits ~40 luminance units BELOW lit grass (Lab dL* ~8, against
 *     PvZ's ~10), so the silhouette is a dark shape on a lighter lawn;
 *   - saturation is 88% against the lawn's 66%, so they separate on chroma too;
 *   - the painted highlight is shrunk to a specular pin-prick (peak L=199 over
 *     a body of L=107) that sells roundness without bleaching the body;
 *   - the streak is dimmed, not removed. It is the sanctioned "this is moving"
 *     cue, and a dark core with a light tail is the most legible pairing there
 *     is; it just must not out-shout the pea.
 *
 * Caveat for whoever tunes this next: CIEDE2000 between the pea body and the
 * adjacent lawn is only ~8, i.e. the mean colours are close. That is expected
 * and is how PvZ's pea behaves too — a small object is read off its silhouette
 * and its internal value range (outline L=13 / body L=107 / highlight L=199),
 * not off the mean of its disc. Do not "fix" a low dE00 by lightening the body:
 * that is what produced the pale bubble this change removed.
 *
 * None of this adds a mesh, so draw calls and triangle counts are untouched.
 */
const SKINS = {
  pea: {
    body: 0x37861f,
    emissive: 0x14450f,
    emissiveIntensity: 0.2,
    shine: 0xf2ffe0,
    shineSize: 0.85,
    shineAlpha: 0.78,
    // The z offset has to stay near the sphere's front surface: pull it inward
    // and the sprite is depth-culled by the very ball it is meant to light, which
    // silently deletes the highlight (measured: peak L 156 -> 115, i.e. gone).
    shinePos: [-0.26, 0.36, 0.76],
    // The streak has to be brighter than the lawn or it does not exist, but it is
    // a motion cue, not the subject: dimmer than the old 0.4 so sustained fire
    // stops washing the lane.
    trail: 0xd6f59a,
    trailLen: 1.15,
    trailW: 0.95,
    trailAlpha: 0.3,
    halo: null,
  },
  snowpea: {
    // Same defect as the pea, milder: 0x86dcf7 rendered to rgb(163,210,218),
    // luminance 201 at 25% saturation — a pale grey-blue dot. Deepen and
    // re-saturate toward azure so it reads as ICE, and let the cool hue carry
    // the separation from the yellow-green lawn.
    body: 0x2789c6,
    emissive: 0x1d5c86,
    emissiveIntensity: 0.3,
    shine: 0xffffff,
    shineSize: 0.8,
    shineAlpha: 0.6,
    shinePos: [-0.28, 0.38, 0.76],
    trail: 0xc9f0ff,
    trailLen: 1.25,
    trailW: 0.9,
    trailAlpha: 0.34,
    halo: 0x7fd4ff,
    haloSize: 2.6,
    haloAlpha: 0.24,
  },
  firepea: {
    // The one projectile that already read: orange against green is a 75 deg hue
    // swing, so value alone was never carrying it. It was still nudged down, both
    // because "value first" applies to every skin and because a lane of fire peas
    // with a 4.2x halo at 0.55 alpha was the loudest thing on the board.
    body: 0xdd5a12,
    emissive: 0xb03304,
    emissiveIntensity: 0.9,
    shine: 0xfff0c0,
    shineSize: 1.1,
    shineAlpha: 0.62,
    shinePos: [-0.26, 0.36, 0.74],
    trail: 0xff8c2c,
    trailLen: 1.5,
    trailW: 1.5,
    trailAlpha: 0.42,
    halo: 0xff7a1e,
    haloSize: 3.6,
    haloAlpha: 0.42,
    flame: true,
  },
};
const DEFAULT_SKIN = SKINS.pea;

/** Materials are shared per type; no projectile ever mutates or owns one. */
const MATS = {};
for (const [id, s] of Object.entries(SKINS)) {
  MATS[id] = {
    ball: toonMat(s.body, {
      steps: 2,
      emissive: s.emissive,
      emissiveIntensity: s.emissiveIntensity,
    }),
    outline: OUTLINE_MATERIAL,
    shine: new THREE.SpriteMaterial({
      map: SOFT_TEX,
      color: s.shine,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      opacity: s.shineAlpha ?? 0.62,
    }),
    trail: new THREE.MeshBasicMaterial({
      map: STREAK_TEX,
      color: s.trail,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      opacity: s.trailAlpha,
      side: THREE.DoubleSide,
    }),
    halo: new THREE.SpriteMaterial({
      map: SOFT_TEX,
      color: s.halo ?? 0xffffff,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      opacity: s.haloAlpha ?? 0,
    }),
    flame: new THREE.MeshBasicMaterial({
      map: STREAK_TEX,
      color: 0xffc04a,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      opacity: 0.85,
      side: THREE.DoubleSide,
    }),
    flameCore: new THREE.MeshBasicMaterial({
      map: STREAK_TEX,
      color: 0xfff2c0,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      opacity: 0.9,
      side: THREE.DoubleSide,
    }),
  };
}

/** PvZ numbers, read from config so nobody has to hard-code them here. */
const CHILL_SECONDS = PLANTS.snowpea?.slow?.duration ?? 10;
const TORCHWOOD = PLANTS.torchwood?.id ?? "torchwood";

/* ------------------------------------------------------------------ */
/* system                                                              */
/* ------------------------------------------------------------------ */

export class ProjectileSystem {
  constructor(game) {
    this.game = game;
    this.projectiles = [];
  }

  get count() {
    return this.projectiles.length;
  }

  reset() {
    for (const p of this.projectiles) this.game.root?.remove(p.mesh);
    // Geometry and materials are shared and long-lived; nothing to dispose.
    this.projectiles.length = 0;
  }

  spawn(typeId, x, y, z, row, opts = {}) {
    const def = PROJECTILES[typeId] ?? PROJECTILES.pea;
    const p = new Projectile(this.game, def, typeId, x, y, z, row, opts);
    this.projectiles.push(p);
    this.game.root?.add(p.mesh);
    this.game.bus?.emit(EV.PROJECTILE_FIRED, { type: typeId, row });
    return p;
  }

  update(dt) {
    const list = this.projectiles;
    for (let i = list.length - 1; i >= 0; i--) {
      const p = list[i];
      p.update(dt);
      if (p.dead) {
        this.game.root?.remove(p.mesh);
        list.splice(i, 1);
      }
    }
  }
}

/* ------------------------------------------------------------------ */
/* one projectile                                                      */
/* ------------------------------------------------------------------ */

export class Projectile {
  constructor(game, def, typeId, x, y, z, row, opts) {
    this.game = game;
    this.def = def;
    this.type = typeId;
    this.row = row;
    this.damage = opts.damage ?? def.damage;
    this.dead = false;
    this.hitCount = 0;
    this.delay = opts.delay ?? 0;
    this.age = 0;
    this.burned = !!opts.burned;
    this.pierceTorchwood = !!opts.pierceTorchwood;
    this.pierceArmor = !!opts.pierceArmor;
    /** Collision reach: pea radius plus roughly half a zombie's body. */
    this.hitR = def.radius + 0.30;

    this.x = x;
    this.y = y;
    this.z = z;
    this.prevX = x;
    this.radius = def.radius;

    this.skin = SKINS[typeId] ?? DEFAULT_SKIN;
    this.mats = MATS[typeId] ?? MATS.pea;

    const g = new THREE.Group();
    g.position.set(x, y, z);
    this.mesh = g;

    const r = def.radius;
    const ball = new THREE.Mesh(BALL_GEO, this.mats.ball);
    ball.scale.setScalar(r);
    ball.userData.noOutline = true;
    const outline = new THREE.Mesh(OUTLINE_GEO, this.mats.outline);
    outline.name = "outline";
    outline.userData.isOutline = true;
    ball.add(outline);
    g.add(ball);
    this.ball = ball;

    // Painted highlight: a camera-facing white dot. Cartoons cheat, and it reads.
    // Its size and offset are per-skin, because a dot big enough to sell a fire
    // pea is big enough to bleach a green one into a pale mint blob.
    const shine = new THREE.Sprite(this.mats.shine);
    const sp = this.skin.shinePos ?? [-0.24, 0.36, 0.72];
    shine.scale.setScalar(r * this.skin.shineSize);
    shine.position.set(r * sp[0], r * sp[1], r * sp[2]);
    shine.renderOrder = 3;
    g.add(shine);
    this.shine = shine;

    const halo = new THREE.Sprite(this.mats.halo);
    halo.scale.setScalar(r * (this.skin.haloSize ?? 3));
    halo.position.set(-r * 0.25, 0, -r * 0.4);
    halo.visible = !!this.skin.halo;
    halo.renderOrder = 2;
    g.add(halo);
    this.halo = halo;

    const trail = new THREE.Mesh(QUAD_GEO, this.mats.trail);
    trail.renderOrder = 2;
    g.add(trail);
    this.trail = trail;
    this._layoutTrail();

    // Fire-pea-only flames, hidden until a Torchwood ignites them.
    const flame = new THREE.Mesh(QUAD_GEO, this.mats.flame);
    flame.visible = !!this.skin.flame;
    flame.renderOrder = 2;
    g.add(flame);
    this.flame = flame;

    const flameCore = new THREE.Mesh(QUAD_GEO, this.mats.flameCore);
    flameCore.visible = !!this.skin.flame;
    flameCore.renderOrder = 3;
    g.add(flameCore);
    this.flameCore = flameCore;
    if (this.skin.flame) this._layoutFlame();
  }

  /* ---------------------------------------------------------------- */

  _layoutTrail() {
    const r = this.radius;
    const len = this.skin.trailLen;
    this.trail.scale.set(len, r * this.skin.trailW, 1);
    this.trail.position.set(-(len * 0.5 + r * 0.72), 0, 0);
  }

  _layoutFlame() {
    const r = this.radius;
    this.flame.scale.set(r * 3.4, r * 2.0, 1);
    this.flame.position.set(-r * 1.9, 0, 0);
    this.flameCore.scale.set(r * 1.5, r * 1.0, 1);
    this.flameCore.position.set(-r * 0.9, 0, 0.02);
  }

  /** A pea that crossed a Torchwood becomes a fire pea, permanently. */
  ignite() {
    if (this.burned) return false;
    this.burned = true;
    this.pierceTorchwood = false;
    // Keep the chill this projectile was born with. Swapping `def` wholesale for
    // firepea — which has no `chill` — silently stripped the slow off every Snow
    // Pea that passed a Torchwood, which made Snow Pea + Torchwood strictly worse
    // than Snow Pea alone. Fire is the damage upgrade; it must not cancel the
    // control the plant was bought for. The flag lives on `def`, not the instance.
    const hadChill = !!this.def.chill;
    this.type = "firepea";
    this.def = hadChill ? { ...PROJECTILES.firepea, chill: true } : PROJECTILES.firepea;
    this.damage = Math.max(this.damage * 2, PROJECTILES.firepea.damage);
    this.skin = SKINS.firepea;
    this.mats = MATS.firepea;
    this.ball.material = this.mats.ball;
    this.shine.material = this.mats.shine;
    this.halo.material = this.mats.halo;
    this.trail.material = this.mats.trail;
    this.halo.visible = true;
    this.flame.visible = true;
    this.flameCore.visible = true;
    this.radius = PROJECTILES.firepea.radius;
    this.hitR = this.radius + 0.3;
    this.ball.scale.setScalar(this.radius);
    this._layoutTrail();
    this._layoutFlame();
    return true;
  }

  /* ---------------------------------------------------------------- */

  update(dt) {
    if (this.delay > 0) {
      this.delay -= dt;
      this.mesh.visible = false;
      if (this.delay > 0) return;
      this.mesh.visible = true;
    }

    this.age += dt;
    const prevX = this.x;
    this.x += this.def.speed * dt;

    const p = this.mesh.position;
    p.x = this.x;
    // Squash-and-stretch, tiny but present: nothing in this game moves linearly.
    p.y = this.y + Math.sin(this.age * 11) * 0.012;
    const pulse = 1 + 0.12 * Math.sin(this.age * 16);
    if (this.skin.flame) {
      this.flame.scale.set(this.radius * 3.4 * pulse, this.radius * 2.0 * (2 - pulse), 1);
      this.halo.scale.setScalar(this.radius * this.skin.haloSize * (0.94 + 0.12 * pulse));
    } else if (this.skin.halo) {
      this.halo.scale.setScalar(this.radius * this.skin.haloSize * (0.9 + 0.1 * pulse));
    }

    if (this.pierceTorchwood) this.checkTorchwood();
    if (this.expired()) {
      this.dead = true;
      return;
    }

    const target = this.firstInPath(prevX, this.x);
    if (target) this.hit(target);
  }

  /** Off the right-hand edge of the world: a missed pea is not an event. */
  expired() {
    const g = this.game.grid;
    const edge = g ? g.spawnX + 1.4 : 12;
    return this.x > edge;
  }

  /**
   * The first zombie the pea has reached: lowest x that lies inside the segment
   * swept this frame. Sweeping (rather than point-sampling) means a pea at 8.4
   * tiles/s cannot pass through a body between two frames.
   */
  firstInPath(x0, x1) {
    const list = this.game.zombies?.zombies;
    if (!list) return null;
    const r = this.hitR;
    let best = null;
    let bestX = Infinity;
    for (let i = 0; i < list.length; i++) {
      const z = list[i];
      if (z.dead || z.escaped) continue;
      if (z.row !== this.row) continue;
      const zx = z.x;
      // Outside the segment swept this frame: either still behind us, or so far
      // ahead we have not reached it yet.
      if (zx < x0 - r || zx > x1 + r) continue;
      // Among everything we crossed, the lowest x is the first one met.
      if (zx < bestX) {
        bestX = zx;
        best = z;
      }
    }
    return best;
  }

  /** Torchwood only affects peas the shooter flagged as pass-through. */
  checkTorchwood() {
    const plants = this.game.plants;
    const grid = this.game.grid;
    if (!plants?.plantAt || !grid) return false;
    const cell = grid.worldToCell(this.x, this.z);
    if (!cell) return false;
    const plant = plants.plantAt(cell.col, cell.row);
    if (!plant || plant.type !== TORCHWOOD) return false;
    if (!this.ignite()) return false;
    this.game.fx?.torchwoodFlare?.(this.x, this.z, { y: this.y });
    this.game.audio?.play?.("frozen");
    return true;
  }

  /* ---------------------------------------------------------------- */
  /* damage                                                            */
  /* ---------------------------------------------------------------- */

  hit(target) {
    // One pea lands once. This guard is redundant today (a pea dies on impact
    // and is spliced out immediately) but it makes double-hitting impossible
    // rather than merely unlikely.
    if (this.hitCount > 0) {
      this.dead = true;
      return;
    }
    this.hitCount = 1;

    const game = this.game;
    const zs = game.zombies;
    const x = target.x;
    const z = target.z;
    // Peas fly toward +x, i.e. they arrive from the -x side, which is the side
    // every shooter in this game is on — so a Screen Door blocks them. Stated
    // explicitly rather than inferred, because damageAt's default assumes the
    // opposite travel direction.
    const opts = { pierceArmor: this.pierceArmor, fromFront: true };

    // Route through damageAt so the screen-door front-blocking rule (owned by
    // the zombie owner) still applies. Passing the target's exact position
    // guarantees damageAt resolves to the very zombie we swept onto.
    let applied = false;
    if (zs?.damageAt) {
      try {
        applied = !!zs.damageAt(x, z, this.damage, opts);
      } catch (err) {
        console.error("[projectiles] damageAt threw", err);
      }
    }
    if (!applied) {
      try {
        target.damage?.(this.damage, opts);
      } catch (err) {
        console.error("[projectiles] zombie.damage threw", err);
      }
    }

    if (this.def.chill) this.applyChill(x, z, target);
    if (this.def.burns) this.applyBurn(x, z);

    game.bus?.emit(EV.PROJECTILE_HIT, { x, z, type: this.type, zombie: target });
    game.fx?.impact?.(x, z, this.type, { y: this.y });
    game.audio?.play?.("splat");
    this.dead = true;
  }

  /**
   * Snow pea. `chillNearest` is the intended home for this; while ZombieSystem
   * lacks it we chill the zombie we hit directly so the slow is never silently
   * dropped (a snow pea that does not slow is the worst possible bug here).
   */
  applyChill(x, z, target) {
    const zs = this.game.zombies;
    let chilled = null;
    if (zs?.chillNearest) {
      try {
        chilled = zs.chillNearest(x, z, CHILL_SECONDS) ?? null;
      } catch (err) {
        console.error("[projectiles] chillNearest threw", err);
      }
    }
    if (!chilled || !(chilled.slowTimer > 0)) {
      chilled = this.nearestZombie(x, z) ?? target;
      if (chilled?.applySlow) chilled.applySlow(CHILL_SECONDS);
      else if (chilled) chilled.slowTimer = CHILL_SECONDS;
    }
    if (chilled) this.game.fx?.frostBurst?.(x, z, { zombie: chilled, y: this.y });
  }

  /**
   * Fire pea. The impact damage already went through `damageAt`, and ZombieSystem
   * owns the burn tick, so `burnAt` is called with 0 extra instant damage — it
   * exists here to set the burn stack and return whether anything was in reach.
   */
  applyBurn(x, z) {
    const zs = this.game.zombies;
    if (zs?.burnAt) {
      try {
        zs.burnAt(x, z, 0);
        return;
      } catch (err) {
        console.error("[projectiles] burnAt threw", err);
      }
    }
    // Standalone fire peas (no ZombieSystem.burnAt): light them by hand.
    const t = this.nearestZombie(x, z);
    if (!t) return;
    if (t.ignite) t.ignite();
    else t.burnTimer = Math.max(t.burnTimer ?? 0, 4);
  }

  nearestZombie(x, z) {
    const list = this.game.zombies?.zombies;
    if (!list) return null;
    let best = null;
    let bestD = Infinity;
    for (let i = 0; i < list.length; i++) {
      const t = list[i];
      if (t.dead || t.escaped || t.row !== this.row) continue;
      const d = Math.abs(t.x - x) + Math.abs(t.z - z);
      if (d < bestD) {
        bestD = d;
        best = t;
      }
    }
    return best;
  }
}
