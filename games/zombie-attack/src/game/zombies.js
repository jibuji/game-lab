import * as THREE from "three";
import { ZOMBIES, ZOMBIE_DPS, PLANTS } from "../config.js";
import { EV } from "../core/bus.js";
import { makeZombieMesh } from "../art/zombies.js";

/**
 * PvZ zombie model: armour first, 100 dps of chewing, a topple on death.
 *
 * The numbers all come from `src/config.js`; the constants below are the ones
 * the config does not (yet) carry — flagged for the integrator in my report.
 */

/** PvZ eat model: one zombie chews a plant at a flat 100 damage per second. */
const EAT_DPS = ZOMBIE_DPS; // 100
/**
 * Fire-pea burn stack, sized so the pea budget matches PvZ. A plain pea is 20;
 * a torchwood'd pea lands 40 on impact and burns for a further 20 — roughly 3x
 * a plain pea. At 20 dps the same pea was worth ~140 in total (7x a plain
 * pea), which made Torchwood the only correct purchase in the game.
 */
const BURN_DPS = 5; // x 4s = 20, so 40 + 20 = 60 for a torchwood'd pea
const BURN_DURATION = 4.0;
/** Burn damage is flushed ~4x/s so a burning zombie does not spam ZOMBIE_DAMAGED. */
const BURN_TICK = 0.25;
/** Snow Pea slow. */
const SLOW_FACTOR = PLANTS.snowpea?.slow?.factor ?? 0.5;
const SLOW_DURATION = PLANTS.snowpea?.slow?.duration ?? 10;
/** Seconds a corpse keeps toppling before the entity leaves the lawn. */
const DEATH_DURATION = 1.2;
/** Walk-cycle radians advanced per world unit travelled (the view reads it). */
const WALK_STRIDE = 4.2;
/** Point-hit radii, in world units, for damageAt / chillNearest / burnAt. */
const HIT_RADIUS = 0.42;
const HIT_RADIUS_WIDE = 0.6;
/** How far off a lane's z a hit may land and still count. */
const LANE_TOLERANCE = 0.42;

/**
 * ZombieSystem — who is on the lawn and what they are doing.
 *
 * Contract (other systems code against exactly this surface):
 *   zombies: Zombie[]                    spawn order, oldest first
 *   spawn(typeId, row, opts) -> Zombie
 *   inFrontOfLane(row, x) -> Zombie[]    x > given, alive, same row
 *   frontMostX(row) -> number            smallest x in the lane (Infinity if none)
 *   damageAt(x, z, amount, opts) -> boolean
 *   chillNearest(x, z, duration) -> Zombie|null     (Snow Pea)
 *   burnAt(x, z, amount) -> boolean                 (fire pea)
 *   countInLane(row) -> number
 *   frontMostZombie(row) -> Zombie|null
 *   inLane(row) -> Zombie[]
 *   update(dt) / reset()
 *   get aliveCount()                     zombies that are not dead
 *   lastHit: {zombie, x, z, amount, blocked} | null   what the last hit did
 *
 * A `Zombie` exposes: hp/maxHp, armorHp/maxArmorHp, armorName, blocksFrontShots,
 * baseSpeed, currentSpeed, enraged, slowTimer, burning, eating (the Plant it is
 * chewing or null), moving, facing (-1, zombies only ever walk toward -x), dead,
 * dying, deathTimer/deathDuration, escaped, age, blockedShots, damageTaken.
 */
export class ZombieSystem {
  constructor(game) {
    this.game = game;
    this.zombies = [];
    /** Diagnostics for the last projectile hit (tests read this). */
    this.lastHit = null;
  }

  reset() {
    for (const z of this.zombies) {
      this.game.root.remove(z.group);
      z.dispose?.();
    }
    this.zombies.length = 0;
    this.lastHit = null;
  }

  get aliveCount() {
    return this.zombies.filter((z) => !z.dead).length;
  }

  spawn(typeId, row, opts = {}) {
    const def = ZOMBIES[typeId];
    if (!def) {
      // Falling back to a basic zombie in silence is worse than useless: a test
      // asking for a buckethead gets a 181 hp zombie, measures the wrong thing,
      // and reports it as a passing result. Say so loudly, and say what was
      // actually spawned.
      console.warn(
        `[ZombieSystem] unknown zombie type "${typeId}" — ` +
          `spawning a "${ZOMBIES.basic.id}" (${ZOMBIES.basic.hp}hp) instead. ` +
          `Valid types: ${Object.keys(ZOMBIES).join(", ")}`,
      );
    }
    const resolved = def ?? ZOMBIES.basic;
    const z = new Zombie(this.game, resolved, row, opts);
    this.zombies.push(z);
    this.game.root.add(z.group);
    this.game.bus.emit(EV.ZOMBIE_SPAWNED, { type: resolved.id, row, requested: typeId });
    return z;
  }

  inFrontOfLane(row, x) {
    return this.zombies.filter((z) => !z.dead && z.row === row && z.x > x - 0.05);
  }

  frontMostX(row) {
    let min = Infinity;
    for (const z of this.zombies) {
      if (!z.dead && z.row === row && z.x < min) min = z.x;
    }
    return min;
  }

  /** Every zombie still fighting in a lane, spawn order. */
  inLane(row) {
    return this.zombies.filter((z) => !z.dead && z.row === row);
  }

  /** How many live zombies are in a lane. Dying corpses do not count. */
  countInLane(row) {
    return this.inLane(row).length;
  }

  /** The live zombie furthest along toward the house in a lane, or null. */
  frontMostZombie(row) {
    let best = null;
    for (const z of this.zombies) {
      if (z.dead || z.row !== row) continue;
      if (!best || z.x < best.x) best = z;
    }
    return best;
  }

  /**
   * Hit the closest zombie whose lane matches and whose body is within reach.
   *
   * @param {object}  opts
   * @param {boolean} opts.pierceArmor  skip the armour layer entirely (instant
   *   kills: cherry bomb, squash, potato mine, jalapeno).
   * @param {boolean} [opts.fromFront]  the shot arrived from the -x side, which
   *   is where every shooter in this game is. A Screen Door only blocks shots
   *   from the front; one from behind goes straight to the body. Defaults to
   *   "the impact point is left of the zombie" (true for every pea, since peas
   *   travel toward -x), or `dir > 0` flips it.
   * @param {number}  [opts.dir]        projectile direction; -1 = toward -x.
   * @returns {boolean} true when a zombie was hit. A pea stopped by a screen
   *   door still counts as a hit, so the projectile is still consumed.
   */
  damageAt(x, z, amount, { pierceArmor = false, fromFront = null, dir = -1 } = {}) {
    let best = null;
    let bestDist = Infinity;
    for (const zi of this.zombies) {
      if (zi.dead) continue; // a corpse, or one still toppling, cannot be shot
      if (Math.abs(zi.z - z) > LANE_TOLERANCE) continue;
      const d = Math.abs(zi.x - x);
      if (d < HIT_RADIUS && d < bestDist) {
        best = zi;
        bestDist = d;
      }
    }
    if (!best) return false;
    const front = fromFront ?? (dir < 0 ? x < best.x - 1e-4 : x > best.x + 1e-4);
    best.damage(amount, { pierceArmor, fromFront: front });
    this.lastHit = {
      zombie: best,
      x,
      z,
      amount,
      blocked: best.lastDamageBlocked,
    };
    return true;
  }

  /** Nearest live zombie to a point, or null. */
  nearestAt(x, z, reach = HIT_RADIUS_WIDE) {
    let best = null;
    let bestDist = Infinity;
    for (const zi of this.zombies) {
      if (zi.dead) continue;
      if (Math.abs(zi.z - z) > LANE_TOLERANCE) continue;
      const d = Math.abs(zi.x - x);
      if (d <= reach && d < bestDist) {
        best = zi;
        bestDist = d;
      }
    }
    return best;
  }

  /**
   * Snow Pea. Chills the nearest zombie to an impact point.
   * @returns {Zombie|null} the chilled zombie, or null when nothing was in reach.
   */
  chillNearest(x, z, duration = SLOW_DURATION, factor = SLOW_FACTOR) {
    const target = this.nearestAt(x, z);
    if (!target) return null;
    target.applySlow(duration, factor);
    return target;
  }

  /**
   * Fire pea. Sets the burn stack on the nearest zombie.
   * @param {number} amount extra instant damage; pass 0 when the caller already
   *   dealt the pea's damage through `damageAt` (which is what this game does).
   * @returns {boolean} whether a zombie was found.
   */
  burnAt(x, z, amount = 0) {
    const target = this.nearestAt(x, z);
    if (!target) return false;
    if (amount > 0) target.damage(amount);
    target.ignite(BURN_DURATION);
    return true;
  }

  update(dt) {
    for (let i = this.zombies.length - 1; i >= 0; i--) {
      const z = this.zombies[i];
      z.update(dt);
      if (z.removable) {
        this.game.root.remove(z.group);
        z.dispose?.();
        this.zombies.splice(i, 1);
      }
    }
  }
}

export class Zombie {
  constructor(game, def, row, opts = {}) {
    this.game = game;
    this.def = def;
    this.type = def.id;
    this.name = def.name;
    this.row = row;

    this.hp = def.hp;
    this.maxHp = def.hp;

    // --- armour layer -------------------------------------------------
    // Damage is absorbed here first; the body only takes what is left over
    // once the piece has fallen off (mesh.onArmorBroken()).
    this.armorHp = def.armor?.hp ?? 0;
    this.maxArmorHp = this.armorHp;
    this.armorName = def.armor?.name ?? null;
    /** Screen Door: the door is carried in front and stops front shots. */
    this.blocksFrontShots = !!def.armor?.blocksFrontShots;
    /** Newspaper: losing the paper makes it fast. */
    this.enragedSpeed = def.armor?.enragedSpeed ?? null;
    this.enraged = false;

    // --- movement -----------------------------------------------------
    /** Never mutated; the enrage is applied by `currentSpeed`. */
    this.baseSpeed = def.speed;
    this.dps = def.damage ?? EAT_DPS;
    this.slowTimer = 0;
    this.slowFactor = SLOW_FACTOR;
    this.burnTimer = 0;
    this.burnAccum = 0;
    /** Zombies always face the house: -x. */
    this.facing = -1;
    this.moving = true;

    // --- state --------------------------------------------------------
    this.eating = null; // the Plant being chewed, or null
    this.eatPhase = 0;
    this.dead = false;
    this.dying = false;
    this.deathTimer = 0;
    this.deathDuration = DEATH_DURATION;
    this.escaped = false;
    this.age = 0;
    this.blockedShots = 0;
    this.damageTaken = 0;
    this.lastDamageBlocked = false;

    this.group = new THREE.Group();
    this.group.position.set(
      opts.x ?? game.grid.spawnX + game.rng.float(0, 0.6),
      0,
      game.grid.cellCenterZ(row),
    );
    this.mesh = makeZombieMesh(def.id);
    this.group.add(this.mesh);
  }

  get x() {
    return this.group.position.x;
  }

  get z() {
    return this.group.position.z;
  }

  /** Body HP plus any armour still on it. */
  get effectiveHp() {
    return this.hp + this.armorHp;
  }

  /**
   * Tiles per second, right now: base speed, or the Newspaper enrage, halved
   * while chilled. Burning does not change a zombie's speed in PvZ — fire is
   * damage over time, not a stagger — so `burnTimer` is deliberately absent.
   */
  get currentSpeed() {
    let s = this.enraged && this.enragedSpeed ? this.enragedSpeed : this.baseSpeed;
    if (this.slowTimer > 0) s *= this.slowFactor;
    return Math.max(0, s);
  }

  get chilled() {
    return this.slowTimer > 0;
  }

  get burning() {
    return this.burnTimer > 0;
  }

  /**
   * True once the corpse has finished toppling and can leave the lawn.
   * An escaped zombie is not instantly removable while its lane's mower can
   * still cover the breach: the blade is coming and scores it like any other
   * kill. With no mower left it is already inside the house and can go.
   */
  get removable() {
    if (this.escaped) {
      const mower = this.game.lawnmowers?.mowers?.[this.row];
      return !(mower && (mower.armed || mower.running));
    }
    return this.dead && this.deathTimer >= this.deathDuration;
  }

  /**
   * Apply damage. Armour absorbs first; overflow lands on the body.
   *
   * A Screen Door is the one directional piece: it is carried in front, so a
   * shot from the -x side (where every shooter in this game stands) is eaten
   * whole by the door and never reaches the body, while a shot from behind
   * goes straight past it to the body.
   */
  damage(amount, { pierceArmor = false, fromFront = true } = {}) {
    if (this.dead || !(amount > 0)) return false;
    this.lastDamageBlocked = false;
    let remaining = amount;
    let absorbed = 0;

    if (this.armorHp > 0 && !pierceArmor) {
      if (this.blocksFrontShots && !fromFront) {
        // The door is not between the shot and the body: it is not hit at all.
        remaining = amount;
      } else {
        const blocked = this.blocksFrontShots && fromFront;
        absorbed = Math.min(this.armorHp, remaining);
        this.armorHp -= absorbed;
        if (blocked) {
          // The door eats the whole shot: nothing overflows onto the body.
          remaining = 0;
          this.lastDamageBlocked = true;
          this.blockedShots++;
        } else {
          remaining -= absorbed;
        }
        if (this.armorHp <= 0) this.breakArmor();
      }
    }

    if (remaining > 0) {
      this.hp -= remaining;
      this.damageTaken += remaining;
    }
    this.game.bus.emit(EV.ZOMBIE_DAMAGED, {
      zombie: this,
      amount,
      toArmor: absorbed,
      toBody: remaining,
      blocked: this.lastDamageBlocked,
    });
    this.mesh.onHit?.(this);
    if (this.hp <= 0) this.kill();
    return true;
  }

  /** The armour piece has fallen off: tell the view, and enrage if we can. */
  breakArmor() {
    this.armorHp = 0;
    const enraged = !this.enraged && this.enragedSpeed != null;
    if (enraged) {
      this.enraged = true;
      this.mesh.enraged = true;
      this.mesh.enrage?.(this);
    }
    this.game.bus.emit(EV.ZOMBIE_ARMOR_BROKEN, {
      zombie: this,
      armor: this.armorName,
      enraged,
    });
    this.game.audio?.play?.("armorBreak");
    if (enraged) this.game.audio?.play?.("enrage");
    this.mesh.onArmorBroken?.(this);
  }

  /** Snow Pea. Refreshes (never shortens) the chill. */
  applySlow(duration = SLOW_DURATION, factor = SLOW_FACTOR) {
    if (this.dead) return;
    this.slowTimer = Math.max(this.slowTimer, duration);
    this.slowFactor = factor;
  }

  /** Fire pea. Sets (never shortens) the burn. */
  ignite(duration = BURN_DURATION) {
    if (this.dead) return;
    this.burnTimer = Math.max(this.burnTimer, duration);
    this.burnAccum = 0;
  }

  /**
   * Begin dying. `dead` flips straight away — the director, the lawnmowers and
   * `aliveCount` all read it and none of them should ever see a corpse as a
   * threat — but the entity itself stays on the lawn for `deathDuration` so
   * the topple can actually play before it is removed.
   */
  kill() {
    if (this.dead) return;
    this.dead = true;
    this.dying = true;
    this.deathTimer = 0;
    this.hp = 0;
    this.eating = null;
    this.moving = false;
    this.game.addScore(this.def.points);
    this.game.bus.emit(EV.ZOMBIE_DIED, { zombie: this });
    this.mesh.onDeath?.();
  }

  /**
   * PvZ stop rule: a zombie eats the plant occupying the cell it is standing
   * on, and nothing else. It never reaches into a neighbouring cell, so it
   * stops with its body against the plant — centre ~0.5 tiles from the plant's
   * centre, mouth (MOUTH ~0.45 in front of the centre) right on it. That is
   * the distance a plant with a ~0.55 trigger radius (Potato Mine) needs to
   * fire *before* it starts being chewed; reaching a whole cell further left
   * would eat the mine from a cell and a half away.
   *
   * A zombie crossing an empty lane finds nothing here and keeps walking.
   */
  findPlant() {
    const plants = this.game.plants;
    if (!plants?.plantAt) return null;
    const col = Math.floor(this.x / this.game.grid.cellW);
    if (col < 0) return null;
    const p = plants.plantAt(col, this.row);
    return p && p.hp > 0 && !p.dead ? p : null;
  }

  update(dt) {
    this.age += dt;
    if (this.slowTimer > 0) this.slowTimer = Math.max(0, this.slowTimer - dt);

    if (this.dead) {
      // Toppling: no walking, no chewing, no shooting. Only the animation.
      this.deathTimer += dt;
      this.moving = false;
      this.syncView();
      this.mesh.deathProgress = Math.min(1, this.deathTimer / this.deathDuration);
      this.mesh.update?.(dt, this);
      return;
    }

    if (this.burnTimer > 0) {
      this.burnTimer = Math.max(0, this.burnTimer - dt);
      this.burnAccum += BURN_DPS * dt;
      if (this.burnAccum >= BURN_TICK * BURN_DPS) {
        const amount = this.burnAccum;
        this.burnAccum = 0;
        this.damage(amount, { fromFront: false });
      }
    } else {
      this.burnAccum = 0;
    }
    if (this.dead) return; // the burn finished it this tick

    // --- what is in front of me --------------------------------------
    const target = this.findPlant();
    if (target !== this.eating) {
      if (this.eating) {
        this.game.bus.emit(EV.ZOMBIE_EATING, { zombie: this, plant: this.eating, stopped: true });
      }
      this.eating = target;
      if (target) {
        this.game.bus.emit(EV.ZOMBIE_EATING, { zombie: this, plant: target, started: true });
      }
    }

    if (this.eating) {
      // Stand still, face it, and chew: a flat 100 damage per second, applied
      // continuously rather than in lumps. A 4000 HP Wall-nut therefore lasts
      // exactly 40 seconds, which is the number that makes it feel right.
      this.moving = false;
      this.eatPhase += (dt / Math.max(0.05, this.def.eatInterval ?? 1)) * Math.PI * 2;
      const amount = this.dps * dt;
      this.eating.hp -= amount;
      this.game.bus.emit(EV.PLANT_DAMAGED, { plant: this.eating, amount, zombie: this });
    } else {
      this.moving = true;
      const speed = this.currentSpeed;
      this.group.position.x -= speed * this.game.grid.cellW * dt;
      this.mesh.walkPhase = (this.mesh.walkPhase ?? 0) + dt * speed * WALK_STRIDE;
    }

    // --- breach ---------------------------------------------------------
    if (!this.escaped && this.x <= this.game.grid.loseX) {
      this.escaped = true;
      this.eating = null;
      this.moving = false;
      this.game.bus.emit(EV.ZOMBIE_ESCAPED, { zombie: this, row: this.row });
      // main.js subscribes to ZOMBIE_ESCAPED and fires the lane's mower. Only
      // call it directly when nothing is listening, so it can never fire twice.
      const listeners = this.game.bus.handlers?.get(EV.ZOMBIE_ESCAPED);
      if (!listeners || listeners.size === 0) this.game.lawnmowers?.trigger?.(this.row);
    }

    this.syncView();
    this.mesh.update?.(dt, this);
  }

  /** Push the state flags the view reads. Cheap, idempotent, every tick. */
  syncView() {
    this.mesh.eating = !!this.eating;
    this.mesh.chilled = this.chilled;
    this.mesh.burning = this.burning;
    this.mesh.enraged = this.enraged;
    this.mesh.moving = this.moving;
    this.mesh.facing = this.facing;
    this.mesh.dead = this.dead;
    this.mesh.dying = this.dying;
  }

  dispose() {
    this.mesh.dispose?.();
  }
}
