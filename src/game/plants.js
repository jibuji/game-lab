import * as THREE from "three";
import { PLANTS } from "../config.js";
import { EV } from "../core/bus.js";
import { makePlantMesh } from "../art/plants.js";
import { clamp, clamp01, lerp, easeInOutCubic, easeOutBack } from "../core/mathx.js";

/* ==================================================================== *
 *  TUNING THAT BELONGS TO BEHAVIOUR, NOT TO THE ART
 * ==================================================================== */

/** Placement pop: how long a plant takes to spring to full size. */
const POP_TIME = 0.26;
/** How often an idle shooter re-scans its lane. PvZ plants react fast. */
const SCAN_INTERVAL = 0.12;
/** Repeater's two peas are one beat apart, not simultaneous. */
const MULTI_SHOT_GAP = 0.13;
/** Damage Chomper deals to swallow a zombie whole (armour included). */
const DEVOUR_DAMAGE = 99999;
/**
 * How far a planted-but-unarmed potato mine sits below its armed height.
 * The art layer already sinks the potato a little while it arms, so this is a
 * small extra sink on top of that — enough to read as "not ready" and to give
 * the arm pop something to heave, but not so much that the mine disappears
 * under the lawn. PvZ: you can always see the potato you paid 25 sun for.
 */
const BURIED_DROP = 0.1;
const BURIED_SCALE = 0.84;
/** How close a zombie must be for a potato mine to fire. See firstTouchingZombie. */
const MINE_CONTACT = 1.2;

/** Which behaviour routine drives each plant. */
const BEHAVIOUR = {
  sunflower: "sun",
  peashooter: "shooter",
  snowpea: "shooter",
  repeater: "shooter",
  threepeater: "shooter",
  wallnut: "wall",
  tallnut: "wall",
  torchwood: "torchwood",
  potatomine: "mine",
  cherrybomb: "cherrybomb",
  jalapeno: "jalapeno",
  squash: "squash",
  chomper: "chomper",
};

/* ==================================================================== *
 *  PlantSystem
 * ==================================================================== */

/**
 * PlantSystem — ownership of the grid's plants: what they do, when they do
 * it, and what kills them.
 *
 * ── Contract (stable; other systems call these) ─────────────────────────
 *   plants: Map<"col,row", Plant>
 *   cooldownLeft(typeId)          -> number   seconds until plantable again
 *   canPlant(col,row,typeId)      -> {ok, reason?}
 *   place(typeId,col,row)         -> Plant|null
 *   remove(col,row,{silent,cause})-> boolean  shovel; no sun refund (PvZ)
 *   plantAt(col,row)              -> Plant|null
 *   *all()                        -> IterableIterator<Plant>
 *   damageAt(col,row,amount)      -> boolean   PvZ eating model: 100 dps
 *   update(dt)
 *   reset()
 *
 *   kill(plant, cause)            -> boolean   internal-ish: death + death beat
 *
 * ── ADDED interface ────────────────────────────────────────────────────
 *   plantsInFrontOf(row, x) -> Plant[]
 *       Every living plant in lane `row` whose world x is >= `x` (i.e. the
 *       plants a zombie at `x` would meet on its way to the house, nearest
 *       the house first). Ordered by COLUMN ASCENDING, so index 0 is the
 *       plant closest to the house. Zombies use this to find what to eat and
 *       what to vault; the LawnmowerSystem uses it to decide what it is
 *       mowing through. Plants only — a dead/being-eaten plant is skipped.
 *
 *   forEachInArea(col, row, radius, fn, {kinds}) -> number
 *       Area query for splash effects. `radius` is either a number (circle in
 *       world units around the centre of cell (col,row)) or a spec object:
 *         { radius, shape: "circle" | "square3" | "lane" }
 *         "circle"   – euclidean, needs `radius`
 *         "square3"  – the 3x3 block of cells centred on (col,row)
 *         "lane"     – the whole lane, both directions, no radius needed
 *       `kinds` filters what is visited: ["plant"] | ["zombie"] |
 *       ["plant","zombie"] (default). fn(thing, info) is called with
 *       info = { kind: "plant"|"zombie", dx, dz } (offsets from the area
 *       centre in world units). Returns how many things were visited.
 *       Cherry Bomb uses "square3", Jalapeno uses "lane", both with
 *       kinds:["zombie"] to apply their 1800 damage.
 *
 * ── CONTRACT THIS FILE NEEDS FROM FILES IT DOES NOT OWN ─────────────────
 *   src/game/projectiles.js — a Projectile built by spawn() must honour:
 *     opts.pierceArmor    (bool)  -> forwarded to zombies.damageAt as
 *                            { pierceArmor }. PvZ peas NEVER pierce armour,
 *                            so the whole pea family passes false and only an
 *                            instant-kill effect would pass true — and in this
 *                            engine those are applied by the plant directly,
 *                            never through a projectile.
 *     opts.pierceTorchwood (bool)  -> true means "a Torchwood cell may
 *                            convert this into a firepea (20 -> 40 damage)".
 *                            Set true for the pea family (pea, snowpea) and
 *                            false for anything else. Torchwood itself is a
 *                            passive plant and never fires.
 *     opts.chill / chillFactor  -> Snow Pea, read from the PROJECTILES def.
 *   src/game/zombies.js — a Zombie must expose hp/armorHp/slowTimer/row/x/z
 *     and accept { pierceArmor } on damage(); instant kills use pierceArmor:true
 *     so they go through a cone, a bucket, a helmet and a screen door.
 *   src/art/plants.js — the view owns `view.scale` (its own plant-in pop,
 *     breathing and squash-and-stretch) and the emissive flash, and reads the
 *     logic object for: age, hp, maxHp, def, row, x, damageFlash (0..1 on a
 *     bite), timer (the arming countdown; art's armState() does 1 - t/arm),
 *     armProgress (0..1, preferred over timer), shootTimer, and chewTime off
 *     the def. It may also provide, all optional and called defensively:
 *       update(dt, plant), onDeath(plant, cause), onHit(frac),
 *       setDamageStage(stage, fraction)
 *     It must NOT write `plant.group.scale` or `plant.group.position`: the
 *     placement pop, the potato-mine burial, the squash leap and the chomper
 *     chew are driven on the group, one level above the view, so the two sets
 *     of animation compose instead of overwriting each other.
 */
export class PlantSystem {
  constructor(game) {
    this.game = game;
    this.plants = new Map();
    /** typeId -> seconds remaining before it can be planted again. */
    this.cooldowns = new Map();
    /** Plants that have died and are playing their death beat. */
    this.dying = [];
  }

  reset() {
    for (const p of this.plants.values()) {
      this.game.root.remove(p.group);
      p.dispose?.();
    }
    this.plants.clear();
    for (const p of this.dying) {
      this.game.root.remove(p.group);
      p.dispose?.();
    }
    this.dying.length = 0;
    this.cooldowns.clear();
  }

  cooldownLeft(typeId) {
    return this.cooldowns.get(typeId) ?? 0;
  }

  /**
   * Legality of one placement.
   *
   * Every refusal carries BOTH `reason` (the English phrase, which is what the
   * debug API and the scenario harness assert on) and `reasonKey` (what the HUD
   * translates). Adding a reason here without a key is a bug: the toast would
   * fall back to English forever, so tools/i18n-check.mjs compares these two
   * lists key-for-key.
   */
  canPlant(col, row, typeId) {
    const def = PLANTS[typeId];
    const no = (reason, reasonKey) => ({ ok: false, reason, reasonKey });
    if (!def) return no("unknown plant", "refuse.unknownPlant");
    if (!this.game.grid.inBounds(col, row)) return no("off the lawn", "refuse.offLawn");
    if (this.plants.has(this.game.grid.key(col, row))) return no("cell occupied", "refuse.cellOccupied");
    if (this.cooldownLeft(typeId) > 0) return no("still recharging", "refuse.recharging");
    if (this.game.sun < def.cost) return no("not enough sun", "refuse.notEnoughSun");
    return { ok: true };
  }

  place(typeId, col, row) {
    const check = this.canPlant(col, row, typeId);
    if (!check.ok) return null;
    const def = PLANTS[typeId];
    this.game.spendSun(def.cost);
    this.cooldowns.set(typeId, def.recharge);
    const plant = new Plant(this, def, col, row);
    this.plants.set(this.game.grid.key(col, row), plant);
    this.game.root.add(plant.group);
    this.game.bus.emit(EV.PLANT_PLANTED, { type: typeId, col, row });
    // The seed packet goes back in the bank. Whether the packet that paid for
    // this plant is still "in hand" is the input system's half of the rule, and
    // it clears the selection on a successful plant — see InputSystem.
    this.dirt(col, row, 0.45);
    return plant;
  }

  /**
   * Shovel. PvZ gives no sun back — the seed packet's sun is spent, period.
   * Plays the removal beat (dirt puff) and clears the cell immediately.
   */
  remove(col, row, { silent = false, cause = "shovel" } = {}) {
    const key = this.game.grid.key(col, row);
    const plant = this.plants.get(key);
    if (!plant) return false;
    // A removed plant is dead: zombies that were mid-bite must let go, and
    // area queries must not see it.
    plant.dead = true;
    this.plants.delete(key);
    if (cause === "shovel") this.dirt(col, row, 0.5);
    this.game.root.remove(plant.group);
    plant.dispose?.();
    if (!silent) {
      this.game.bus.emit(EV.PLANT_REMOVED, { type: plant.def.id, col, row, cause });
    }
    return true;
  }

  /**
   * A plant is destroyed: it leaves the grid immediately (so zombies stop
   * eating it and a replacement can be planted) but its mesh lives for a beat
   * so the death reads. Death hooks are called defensively — whatever the art
   * provides is what fires; if it provides nothing we shrink it ourselves.
   */
  kill(plant, cause = "eaten") {
    if (!plant || plant.dead) return false;
    const key = this.game.grid.key(plant.col, plant.row);
    if (this.plants.get(key) !== plant) return false;
    plant.dead = true;
    plant.hp = 0;
    plant.onDeath?.(cause);
    if (typeof plant.mesh?.onDeath !== "function") plant.fallbackDeath = true;
    this.plants.delete(key);
    this.game.bus.emit(EV.PLANT_DESTROYED, { plant, cause });
    this.game.bus.emit(EV.PLANT_REMOVED, { type: plant.type, col: plant.col, row: plant.row, cause });
    this.dying.push(plant);
    return true;
  }

  plantAt(col, row) {
    return this.plants.get(this.game.grid.key(col, row)) ?? null;
  }

  *all() {
    yield* this.plants.values();
  }

  /**
   * PvZ eating model. Zombies deal 100 dps, applied here so every damage
   * source funnels through one place that owns the death beat and the
   * bite reaction. Returns true when the cell actually had a plant.
   */
  damageAt(col, row, amount) {
    const plant = this.plantAt(col, row);
    if (!plant || plant.dead) return false;
    if (amount <= 0) return false;
    plant.hp -= amount;
    plant.hitTimer = 0.18;
    plant.damageFlash = 1; // src/art/plants.js reads this for the bite flash
    this.game.bus.emit(EV.PLANT_DAMAGED, { plant, amount });
    plant.onHit?.(clamp01(plant.hp / plant.maxHp));
    plant.mesh?.onHit?.(clamp01(plant.hp / plant.maxHp));
    return true;
  }

  /* ------------------------------------------------------------------ */
  /* Area queries                                                        */
  /* ------------------------------------------------------------------ */

  /** @see the class doc — living plants in `row` at or right of `x`, by column. */
  plantsInFrontOf(row, x) {
    const out = [];
    for (const p of this.plants.values()) {
      if (p.dead || p.row !== row) continue;
      if (p.x < x - 1e-6) continue;
      out.push(p);
    }
    out.sort((a, b) => a.col - b.col);
    return out;
  }

  /** @see the class doc — area query for splash effects. */
  forEachInArea(col, row, radius, fn, { kinds = ["plant", "zombie"] } = {}) {
    const grid = this.game.grid;
    const spec = typeof radius === "number" ? { radius } : { ...(radius || {}) };
    const shape = spec.shape ?? "circle";
    const r = spec.radius ?? 0;
    const cx = grid.cellCenterX(col);
    const cz = grid.cellCenterZ(row);

    const inside = (ex, ez) => {
      if (shape === "lane") return Math.abs(ez - cz) <= grid.cellH * 0.75;
      if (shape === "square3") {
        const c = grid.worldToCell(ex, ez);
        return !!c && Math.abs(c.col - col) <= 1 && Math.abs(c.row - row) <= 1;
      }
      return Math.hypot(ex - cx, ez - cz) <= r;
    };

    let n = 0;
    if (kinds.includes("plant")) {
      for (const p of this.plants.values()) {
        if (p.dead || !inside(p.x, p.z)) continue;
        n++;
        fn(p, { kind: "plant", dx: p.x - cx, dz: p.z - cz });
      }
    }
    if (kinds.includes("zombie")) {
      for (const z of this.game.zombies?.zombies ?? []) {
        if (z.dead || z.escaped || !inside(z.x, z.z)) continue;
        n++;
        fn(z, { kind: "zombie", dx: z.x - cx, dz: z.z - cz });
      }
    }
    return n;
  }

  /* ------------------------------------------------------------------ */
  /* tick                                                                */
  /* ------------------------------------------------------------------ */

  update(dt) {
    for (const [typeId, left] of this.cooldowns) {
      const next = left - dt;
      if (next <= 0) this.cooldowns.delete(typeId);
      else this.cooldowns.set(typeId, next);
    }

    // Snapshot: a detonating cherry bomb removes itself mid-tick.
    const list = [...this.plants.values()];
    const dead = [];
    for (const plant of list) {
      plant.update(dt);
      if (plant.hp <= 0 || plant.dead) dead.push(plant);
    }
    for (const plant of dead) this.kill(plant, "eaten");

    this.tickDying(dt);
    this.sweepProjectiles();
  }

  /** Death beat: hold the corpse for a moment, then bin the mesh. */
  tickDying(dt) {
    for (let i = this.dying.length - 1; i >= 0; i--) {
      const p = this.dying[i];
      p.dying -= dt;
      if (p.fallbackDeath && p.mesh?.scale) {
        const s = Math.max(0.0001, clamp01(p.dying / 0.45));
        p.mesh.scale.setScalar(s * s);
      }
      if (p.dying <= 0) {
        this.game.root.remove(p.group);
        p.dispose?.();
        this.dying.splice(i, 1);
      }
    }
  }

  /**
   * There is deliberately no projectile post-processing here.
   *
   * Everything a plant does to a pea after it leaves the barrel — the swept
   * collision, the Torchwood ignition, the Snow Pea chill, the burn — belongs
   * to src/game/projectiles.js, which honours the flags this system sets in
   * fireVolley(). Keep it that way: one implementation of "what a projectile
   * does", in the file that owns projectiles.
   */
  sweepProjectiles() {}

  /* ------------------------------------------------------------------ */
  /* small feedback helpers — every one optional, every one defensive    */
  /* ------------------------------------------------------------------ */

  dirt(col, row, strength = 0.4) {
    const c = this.game.grid.cellCenter(col, row);
    this.game.fx?.puff?.(new THREE.Vector3(c.x, 0.14, c.z), 0x8a6a46, 5, strength);
  }

  boom(x, z, { color = 0xffa04a, count = 14, size = 0.5, shake = 0.35, sound = "splat" } = {}) {
    this.game.fx?.puff?.(new THREE.Vector3(x, 0.5, z), color, count, size);
    if (shake) this.game.bus.emit(EV.SHAKE, shake);
    // Instant plants detonate. They used to fire the same small "splat" as a
    // pea landing, so the level's loudest events — Cherry Bomb, Jalapeno,
    // Potato Mine — had the quietest audio in the game.
    this.game.audio?.play?.(sound);
    if (sound === "splat") this.game.audio?.play?.("explode");
    this.game.bus.emit(EV.SFX, { name: sound });
  }
}

/* ==================================================================== *
 *  Plant — one plant, one behaviour
 * ==================================================================== */

export class Plant {
  constructor(system, def, col, row) {
    this.system = system;
    this.game = system.game;
    this.def = def;
    this.type = def.id;
    this.col = col;
    this.row = row;
    this.hp = def.hp;
    this.maxHp = def.hp;
    this.age = 0;
    this.dead = false;
    this.dying = 0.6;
    this.fallbackDeath = false;

    this.behaviour = BEHAVIOUR[def.id] ?? "idle";

    // PvZ state machine, readable by the art layer and by the harness.
    this.state = "idle";
    this.armed = !def.armTime;
    /**
     * `timer` is the countdown the art layer reads for arming
     * (src/art/plants.js armState(): v = 1 - timer / def.armTime), and the
     * sunflower's payout cadence. `phaseTimer` is this file's private timer for
     * the squash wind-up / leap and the chomper's bite.
     */
    this.timer = def.armTime ?? def.firstProduce ?? 0;
    this.phaseTimer = 0;
    this.armProgress = def.armTime ? 0 : 1;
    this.telegraph = 0;
    this.chewTimer = 0;
    this.damageStage = -1;
    this.hitTimer = 0;
    /** 0..1 white flash on being bitten; src/art/plants.js reads this. */
    this.damageFlash = 0;
    this.blocksVault = !!def.blocksVault;
    this.target = null;
    this.recoil = 0;

    // Placement pop. This file owns view.scale; the art owns everything else.
    this.popT = 0;
    this.popScale = 0.001;
    this.behaviourScale = 1;

    this.home = this.game.grid.cellCenter(col, row);
    this.group = new THREE.Group();
    this.group.position.copy(this.home);
    this.mesh = makePlantMesh(def.id);
    this.group.add(this.mesh);

    // A plant that is planted *unarmed and half-buried* must look it.
    if (this.behaviour === "mine") {
      this.group.position.y = this.home.y - BURIED_DROP;
      this.behaviourScale = BURIED_SCALE;
    }

    // Lanes this plant shoots into (Threepeater covers three).
    const rows = this.game.grid.rows;
    this.lanes =
      def.lanes === "three" ? [row - 1, row, row + 1].filter((r) => r >= 0 && r < rows) : [row];

    this.shootTimer = def.fireRate ? 0.22 : 0;

    // Start collapsed, so the placement pop is a real tween from frame zero.
    this.applyView();
  }

  get x() {
    return this.group.position.x;
  }

  get z() {
    return this.group.position.z;
  }

  get y() {
    return this.group.position.y;
  }

  /* ------------------------------------------------------------------ */
  /* frame                                                               */
  /* ------------------------------------------------------------------ */

  update(dt) {
    if (this.dead) return;
    this.age += dt;
    if (this.hitTimer > 0) this.hitTimer -= dt;
    if (this.damageFlash > 0) this.damageFlash = Math.max(0, this.damageFlash - dt * 3.2);
    if (this.recoil > 0) this.recoil = Math.max(0, this.recoil - dt * 4);

    this.tickPop(dt);
    switch (this.behaviour) {
      case "shooter": this.tickShooter(dt); break;
      case "sun": this.tickSun(dt); break;
      case "wall": this.tickWall(dt); break;
      case "torchwood": this.tickTorchwood(dt); break;
      case "mine": this.tickMine(dt); break;
      case "cherrybomb": this.tickBomb(dt, "square3"); break;
      case "jalapeno": this.tickBomb(dt, "lane"); break;
      case "squash": this.tickSquash(dt); break;
      case "chomper": this.tickChomper(dt); break;
      default: break;
    }

    this.mesh?.update?.(dt, this);
    this.applyView();
  }

  /** The placement pop: springs in with a small overshoot. */
  tickPop(dt) {
    if (this.popT >= 1) return;
    this.popT = clamp01(this.popT + dt / POP_TIME);
    this.popScale = this.popT >= 1 ? 1 : Math.max(0.001, easeOutBack(this.popT));
  }

  /**
   * This system owns the plant's OUTER scale: the placement pop, the potato
   * mine's burial, the squash leap and the chomper's chew. It is written to
   * `group.scale`, one level above the view, so it composes with — and never
   * clobbers — the art layer's own `view.scale` breathing and squash-and-
   * stretch. src/art/plants.js must not write `plant.group.scale`.
   */
  applyView() {
    const s = this.popScale * this.behaviourScale;
    this.group.scale.setScalar(Math.max(0.0001, s));
  }

  /* ------------------------------------------------------------------ */
  /* shooters: peashooter / snow pea / repeater / threepeater             */
  /* ------------------------------------------------------------------ */

  /**
   * PvZ targeting: a shooter only ever fires at a zombie in its own lane (or,
   * for the Threepeater, in one of its three lanes) that is in FRONT of it —
   * to the right, walking toward the house. It locks that target and keeps
   * firing at it until it dies or leaves. An empty lane is never fired into.
   */
  tickShooter(dt) {
    const def = this.def;
    this.shootTimer -= dt;
    if (!this.targetValid(this.target)) this.target = this.acquireTarget();
    if (!this.target) {
      if (this.shootTimer <= 0) this.shootTimer = SCAN_INTERVAL;
      return;
    }
    if (this.shootTimer > 0) return;
    this.shootTimer = def.fireRate;
    this.fireVolley();
  }

  targetValid(z) {
    if (!z || z.dead || z.escaped) return false;
    return this.lanes.includes(z.row);
  }

  /** The FIRST zombie in front — smallest x is closest to the house. */
  acquireTarget() {
    let best = null;
    for (const z of this.game.zombies?.zombies ?? []) {
      if (z.dead || z.escaped) continue;
      if (!this.lanes.includes(z.row)) continue;
      if (z.x <= this.x + 0.02) continue; // behind us — never shoot backwards
      if (!best || z.x < best.x) best = z;
    }
    return best;
  }

  fireVolley() {
    const def = this.def;
    // A Threepeater's `shots: 3` is three HEADS — one pea per lane, together.
    // A Repeater's `shots: 2` is two peas down the one lane it covers.
    const shots = def.lanes === "three" ? 1 : (def.shots ?? 1);
    for (const lane of this.lanes) {
      for (let s = 0; s < shots; s++) {
        const p = this.game.projectiles?.spawn?.(
          def.projectile,
          this.x + 0.26,
          0.62,
          this.game.grid.cellCenterZ(lane),
          lane,
          {
            delay: shots > 1 ? s * MULTI_SHOT_GAP : 0,
            damage: def.damage,
            // PvZ peas never pierce armour. Nothing this system fires needs
            // it: the 1800-damage plants kill through armour themselves.
            pierceArmor: false,
            // Only the pea family is something a Torchwood can set alight.
            pierceTorchwood: def.projectile === "pea" || def.projectile === "snowpea",
            source: this,
          },
        );
      }
    }
    this.recoil = 1;
    this.game.audio?.play?.(def.projectile === "snowpea" ? "frozen" : "shoot");
  }

  /* ------------------------------------------------------------------ */
  /* sunflower                                                           */
  /* ------------------------------------------------------------------ */

  tickSun(dt) {
    if (this.behaviourScale > 1) this.behaviourScale = Math.max(1, this.behaviourScale - dt * 2.5);
    this.timer -= dt;
    if (this.timer > 0) return;
    this.timer += this.def.produceInterval;
    this.game.sunField?.spawnAt?.(
      this.x + this.game.rng.float(-0.22, 0.22),
      this.z + 0.15,
      { fromSky: false },
    );
    this.game.audio?.play?.("sunflower");
    this.behaviourScale = 1.16;
  }

  /* ------------------------------------------------------------------ */
  /* wall-nut / tall-nut: pure HP, visible damage states                 */
  /* ------------------------------------------------------------------ */

  tickWall(dt) {
    const frac = clamp01(this.hp / this.maxHp);
    const stage = frac > 0.66 ? 0 : frac > 0.33 ? 1 : 2;
    if (stage !== this.damageStage) {
      this.damageStage = stage;
      this.mesh?.setDamageStage?.(stage, frac);
      if (stage > 0) this.system.dirt(this.col, this.row, 0.3);
    }
    if (this.behaviourScale > 1) this.behaviourScale = Math.max(1, this.behaviourScale - dt * 3);
    // Being eaten: a bite wobble so the damage is not silent.
    if (this.hitTimer > 0) {
      this.behaviourScale = 1 - 0.09 * Math.sin(this.hitTimer * 42);
    }
  }

  /* ------------------------------------------------------------------ */
  /* torchwood: not a shooter. A passive that upgrades peas in its cell. */
  /* ------------------------------------------------------------------ */

  tickTorchwood(dt) {
    // The conversion itself happens in PlantSystem.sweepProjectiles(), which
    // sees every projectile's world position as it crosses the cell.
    this.recoil = Math.max(0, this.recoil - dt * 3);
  }

  /* ------------------------------------------------------------------ */
  /* potato mine                                                         */
  /* ------------------------------------------------------------------ */

  tickMine(dt) {
    if (!this.armed) {
      this.timer -= dt;
      this.armProgress = clamp01(1 - this.timer / this.def.armTime);
      if (this.timer <= 0) {
        this.armed = true;
        this.state = "armed";
        this.armProgress = 1;
        this.armPop = 0;
        this.game.audio?.play?.("armorBreak");
        this.game.bus.emit(EV.MESSAGE, {
          text: "Potato Mine is ready",
          key: "hud.msg.potatoReady",
        });
      }
      return;
    }
    if (this.armPop < 1) {
      // It heaves itself out of the ground — a real, visible state change.
      this.armPop = clamp01(this.armPop + dt / 0.3);
      const e = this.armPop;
      this.group.position.y = this.home.y - BURIED_DROP * (1 - e) + Math.sin(e * Math.PI) * 0.12;
      this.behaviourScale = BURIED_SCALE + (1 - BURIED_SCALE) * (e < 1 ? 1 + 0.2 * Math.sin(e * Math.PI) : 0);
      if (this.armPop >= 1) this.behaviourScale = 1;
      return;
    }
    const z = this.firstTouchingZombie();
    if (z) this.detonate(z);
  }

  /**
   * The FIRST zombie that steps on the mine. Unarmed mines never trigger.
   *
   * "Steps on" has to mean the same thing here as it does to the zombie model:
   * ZombieSystem.findPlant() eats the plant in the cell a zombie is standing in
   * AND the one immediately in front of it, so a zombie standing anywhere in
   * the cell behind this mine is already chewing it. Triggering only on the
   * config's 0.55 body-overlap radius would let a mine be eaten to death from
   * a cell and a half away without ever firing. So: fire when the zombie is
   * inside the PvZ overlap radius, or when it is literally eating this mine.
   */
  firstTouchingZombie() {
    const range = Math.max(this.def.triggerRange ?? 0.55, MINE_CONTACT);
    let best = null;
    for (const z of this.game.zombies?.zombies ?? []) {
      if (z.dead || z.escaped || z.row !== this.row) continue;
      const d = z.x - this.x;
      const onTop = z.eating === this;
      if (!onTop && (d < -0.5 || d > range)) continue;
      if (!best || z.x < best.x) best = z;
    }
    return best;
  }

  detonate(z) {
    const def = this.def;
    this.system.boom(z.x, z.z, { color: 0xffc24d, count: 16, size: 0.55, shake: 0.3 });
    z.damage(def.damage, { pierceArmor: true });
    this.system.kill(this, "exploded");
  }

  /* ------------------------------------------------------------------ */
  /* cherry bomb / jalapeno: arm, telegraph, then the whole area burns    */
  /* ------------------------------------------------------------------ */

  tickBomb(dt, shape) {
    this.timer -= dt;
    const t = clamp01(1 - this.timer / this.def.armTime);
    this.armProgress = t;
    this.telegraph = t;
    this.state = t >= 1 ? "armed" : "arming";
    // Swelling + shake: the player must be able to read the fuse. The glow
    // itself belongs to the art layer (src/art/plants.js drives its fuse
    // emissive from plant.timer / plant.armProgress), so this only does the
    // silhouette: the bomb swells, shivers and lifts as the fuse runs down.
    this.behaviourScale = 1 + t * 0.4 + Math.sin(this.age * 26) * 0.06 * t;
    this.group.position.y = this.home.y + Math.abs(Math.sin(this.age * 13)) * 0.05 * t;
    if (this.timer > 0) return;
    this.detonateArea(shape);
  }

  detonateArea(shape) {
    const def = this.def;
    const cx = this.game.grid.cellCenterX(this.col);
    const cz = this.game.grid.cellCenterZ(this.row);
    this.system.boom(cx, cz, { color: 0xff6a2a, count: 22, size: 0.8, shake: 0.7, sound: "splat" });
    this.system.forEachInArea(
      this.col,
      this.row,
      { radius: def.radius ?? 1.5, shape },
      (thing) => {
        // 1800 damage, and it goes straight through a cone or a bucket.
        thing.damage(def.damage, { pierceArmor: true });
      },
      { kinds: ["zombie"] },
    );
    this.system.kill(this, "exploded");
  }

  /* ------------------------------------------------------------------ */
  /* squash: watch, wind up, leap, flatten                               */
  /* ------------------------------------------------------------------ */

  tickSquash(dt) {
    const def = this.def;
    if (this.state === "idle") {
      const z = this.findSquashTarget();
      if (!z) return;
      this.state = "winding";
      this.phaseTimer = 0.14;
      this.target = z;
      this.fromX = this.group.position.x;
      this.fromZ = this.group.position.z;
      this.toX = z.x;
      this.toZ = z.z;
      return;
    }
    if (this.state === "winding") {
      this.phaseTimer -= dt;
      const t = 1 - clamp01(this.phaseTimer / 0.14);
      this.behaviourScale = 1 - 0.34 * t; // coil down
      if (this.phaseTimer <= 0) {
        this.state = "leaping";
        this.leapT = 0;
      }
      return;
    }
    // leaping
    this.leapT += dt;
    const t = clamp01(this.leapT / def.leapTime);
    const e = easeInOutCubic(t);
    this.group.position.x = lerp(this.fromX, this.toX, e);
    this.group.position.z = lerp(this.fromZ, this.toZ, e);
    this.group.position.y = this.home.y + Math.sin(t * Math.PI) * 1.15;
    this.behaviourScale = 1 + Math.sin(t * Math.PI) * 0.2;
    if (t < 1) return;

    this.group.position.y = this.home.y;
    this.behaviourScale = 0.74; // impact squash
    const z = this.target;
    this.system.boom(this.toX, this.toZ, { color: 0xbfe36a, count: 14, size: 0.55, shake: 0.4 });
    if (z && !z.dead) z.damage(def.damage, { pierceArmor: true });
    this.system.kill(this, "squashed");
  }

  /** The nearest zombie in range — PvZ squash grabs the closest one. */
  findSquashTarget() {
    const range = this.def.triggerRange ?? 1.35;
    let best = null;
    for (const z of this.game.zombies?.zombies ?? []) {
      if (z.dead || z.escaped || z.row !== this.row) continue;
      const d = z.x - this.x;
      if (d < -0.8 || d > range) continue;
      if (!best || Math.abs(z.x - this.x) < Math.abs(best.x - this.x)) best = z;
    }
    return best;
  }

  /* ------------------------------------------------------------------ */
  /* chomper: lunge, swallow whole, then chew for 42s                   */
  /* ------------------------------------------------------------------ */

  tickChomper(dt) {
    const def = this.def;
    if (this.state === "chewing") {
      this.chewTimer -= dt;
      this.chewTime = Math.max(0, this.chewTimer);
      this.behaviourScale = 1.06 + Math.sin(this.age * 15) * 0.07;
      if (this.chewTimer <= 0) {
        this.state = "idle";
        this.behaviourScale = 1;
      }
      return;
    }
    if (this.state === "biting") {
      this.phaseTimer -= dt;
      const t = clamp01(1 - this.phaseTimer / this.biteDur);
      this.group.position.x = this.home.x - Math.sin(t * Math.PI) * this.biteReach;
      this.behaviourScale = 1 + Math.sin(t * Math.PI) * 0.24;
      if (!this.swallowed && t >= 0.25) this.devour();
      if (this.phaseTimer > 0) return;
      this.group.position.x = this.home.x;
      this.behaviourScale = 1.08;
      this.state = "chewing";
      this.chewTimer = def.chewTime;
      this.chewTime = def.chewTime;
      return;
    }
    const z = this.findBiteTarget();
    if (!z) return;
    this.state = "biting";
    this.target = z;
    this.swallowed = false;
    this.biteDur = 0.55;
    this.phaseTimer = this.biteDur;
    this.biteReach = clamp(z.x - this.x + 0.3, 0.2, def.biteRange);
  }

  findBiteTarget() {
    const range = this.def.biteRange ?? 1.1;
    let best = null;
    for (const z of this.game.zombies?.zombies ?? []) {
      if (z.dead || z.escaped || z.row !== this.row) continue;
      const d = z.x - this.x;
      if (d <= 0.1 || d > range) continue;
      if (!best || z.x < best.x) best = z;
    }
    return best;
  }

  /** PvZ: a chomper swallows any zombie whole, bucket and all. */
  devour() {
    const z = this.target;
    this.swallowed = true;
    if (!z || z.dead) return;
    this.system.boom(z.x, z.z, { color: 0xc07ae0, count: 12, size: 0.45, shake: 0.18 });
    z.damage(DEVOUR_DAMAGE, { pierceArmor: true });
  }

  /* ------------------------------------------------------------------ */

  dispose() {
    this.mesh?.dispose?.();
  }
}

/* ==================================================================== *
 *  (no module-level helpers; every plant animates through Plant)        *
 * ==================================================================== */
