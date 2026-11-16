import { skillImplFor } from "../hooks";
import { segBlockedByCircles } from "../nav";
import type { RNG } from "../rng";
import type { Area, Cone, Projectile, Sim, Unit, Vec } from "../types";

const SAFE_PATH_WEIGHT = 1.6;
const PERCEIVE_RADIUS = 13;

const EMPTY_CONES: Cone[] = [];

/**
 * Per-hero fogged view (original `jV`, bundle 72475). Bots only ever touch the
 * sim through this object: enemies are filtered by team visibility, structures
 * and monsters are always perceivable, and position data beyond allied vision
 * is not exposed.
 */
export class HeroView {
  sim: Sim;
  self: Unit;
  hero: Unit;
  team: number;
  enemyTeam: number;
  difficulty: string;
  rng: RNG;
  map: Sim["map"];
  state: Sim["state"];
  private cacheTick = -1;
  private cAllies: Unit[] = [];
  private cAlliedHeroes: Unit[] = [];
  private cEnemies: Unit[] = [];
  private cEnemyHeroes: Unit[] = [];
  private cEnemyStructures: Unit[] = [];
  private cAlliedStructures: Unit[] = [];
  private cMonsters: Unit[] = [];
  private zones: { x: number; y: number; r: number }[] = [];

  constructor(sim: Sim, self: Unit, difficulty: string, rng: RNG) {
    this.sim = sim;
    this.self = self;
    this.hero = self;
    this.team = self.team;
    this.enemyTeam = self.team === 0 ? 1 : 0;
    this.difficulty = difficulty;
    this.rng = rng;
    this.map = sim.map;
    this.state = sim.state;
  }

  get time(): number {
    return this.sim.state.time;
  }

  private refresh(): void {
    const tick = this.sim.state.tick;
    if (tick === this.cacheTick) return;
    this.cacheTick = tick;
    const team = this.team;
    this.cAllies.length = 0;
    this.cAlliedHeroes.length = 0;
    this.cEnemies.length = 0;
    this.cEnemyHeroes.length = 0;
    this.cEnemyStructures.length = 0;
    this.cAlliedStructures.length = 0;
    this.cMonsters.length = 0;
    const units = this.sim.units;
    for (let i = 0; i < units.length; i++) {
      const u = units[i];
      if (!u.alive) continue;
      if (u.team === team) {
        this.cAllies.push(u);
        if (u.kind === "hero") this.cAlliedHeroes.push(u);
        else if (u.kind === "tower" || u.kind === "core") this.cAlliedStructures.push(u);
      } else if (u.kind === "monster") this.cMonsters.push(u);
      else if (u.kind === "tower" || u.kind === "core") this.cEnemyStructures.push(u);
      else if (u.visible[team] && !u.invulnerable && !u.rt.untargetable) {
        this.cEnemies.push(u);
        if (u.kind === "hero") this.cEnemyHeroes.push(u);
      }
    }
  }

  allies(): Unit[] {
    this.refresh();
    return this.cAllies;
  }
  alliedHeroes(): Unit[] {
    this.refresh();
    return this.cAlliedHeroes;
  }
  enemies(): Unit[] {
    this.refresh();
    return this.cEnemies;
  }
  enemyHeroes(): Unit[] {
    this.refresh();
    return this.cEnemyHeroes;
  }
  enemyStructures(): Unit[] {
    this.refresh();
    return this.cEnemyStructures;
  }
  alliedStructures(): Unit[] {
    this.refresh();
    return this.cAlliedStructures;
  }
  monsters(): Unit[] {
    this.refresh();
    return this.cMonsters;
  }

  perceivable(u: Unit): boolean {
    return u.team === this.team || u.kind === "monster" || u.kind === "tower" || u.kind === "core" || u.visible[this.team];
  }

  unit(id: number): Unit | undefined {
    const u = this.sim.byId.get(id);
    return u && this.perceivable(u) ? u : undefined;
  }

  canSee(u: Unit): boolean {
    return u.team === this.team || u.visible[this.team];
  }

  scoreboard(): Unit[] {
    return this.sim.heroes;
  }

  lastSeen(id: number): { x: number; y: number; time: number } | null {
    const u = this.sim.byId.get(id);
    if (!u || u.kind !== "hero" || u.team === this.team) return null;
    return this.sim.lastSeen[this.team][u.h!.index];
  }

  botControlled(u: Unit): boolean {
    const hero = this.sim.byId.get(u.id);
    return !!hero && hero.kind === "hero" && hero.team === this.team && hero.h!.controller !== null;
  }

  walkable(p: Vec, r?: number): boolean {
    return this.sim.nav.isFree(p.x, p.y, r ?? this.self.rt.navR);
  }

  lineClear(from: Vec, to: Vec, r?: number): boolean {
    return this.sim.nav.segmentFree(from.x, from.y, to.x, to.y, r ?? this.self.rt.navR);
  }

  nearestWalkable(p: Vec): Vec {
    const out = { x: p.x, y: p.y };
    this.sim.nav.nearestFree(p.x, p.y, this.self.rt.navR, out);
    return out;
  }

  /** Nav path that bends around enemy structure attack ranges and the enemy
   * fountain (original `safePath`, bundle 72587). */
  safePath(target: Vec, pad = 1): Vec[] | null {
    this.refresh();
    const from = this.self.pos;
    const nav = this.sim.nav;
    const r = this.self.rt.navR;
    const zones = this.zones;
    zones.length = 0;
    for (const s of this.cEnemyStructures) {
      let d = s.stats.attackRange + pad;
      d = Math.min(d, Math.hypot(from.x - s.pos.x, from.y - s.pos.y) - 0.4, Math.hypot(target.x - s.pos.x, target.y - s.pos.y) - 0.4);
      if (d > s.radius + 1) zones.push({ x: s.pos.x, y: s.pos.y, r: d });
    }
    const base = this.map.bases[this.enemyTeam];
    const fd = Math.min(
      base.fountainRadius + pad,
      Math.hypot(from.x - base.fountain.x, from.y - base.fountain.y) - 0.4,
      Math.hypot(target.x - base.fountain.x, target.y - base.fountain.y) - 0.4,
    );
    if (fd > 1) zones.push({ x: base.fountain.x, y: base.fountain.y, r: fd });
    if (nav.segmentFree(from.x, from.y, target.x, target.y, r) && !segBlockedByCircles(zones, from.x, from.y, target.x, target.y)) {
      return [{ x: target.x, y: target.y }];
    }
    const path = nav.findPath(from.x, from.y, target.x, target.y, r, zones, SAFE_PATH_WEIGHT);
    return path && path.length > 0 ? path : null;
  }

  enemyStructureCovering(p: Vec, pad = 0): Unit | null {
    this.refresh();
    for (const s of this.cEnemyStructures) {
      const reach = s.stats.attackRange + pad;
      const dx = s.pos.x - p.x;
      const dy = s.pos.y - p.y;
      if (dx * dx + dy * dy <= reach * reach) return s;
    }
    return null;
  }

  perceivesPoint(x: number, y: number, pad: number): boolean {
    this.refresh();
    const reach = PERCEIVE_RADIUS + pad;
    for (const hero of this.cAlliedHeroes) {
      const dx = hero.pos.x - x;
      const dy = hero.pos.y - y;
      if (dx * dx + dy * dy <= reach * reach) return true;
    }
    return false;
  }

  hostileAreas(): Area[] {
    const out: Area[] = [];
    for (const a of this.sim.areas) {
      if (a.team === this.team || a.dead) continue;
      if (this.perceivesPoint(a.pos.x, a.pos.y, a.radius)) out.push(a);
    }
    return out;
  }

  hostileCones(): Cone[] {
    const cones = this.sim.cones;
    if (cones.length === 0) return EMPTY_CONES;
    const out: Cone[] = [];
    for (const c of cones) {
      if (this.perceivesPoint(c.pos.x, c.pos.y, c.radius)) out.push(c);
    }
    return out;
  }

  hostileProjectiles(): Projectile[] {
    const out: Projectile[] = [];
    for (const p of this.sim.projectiles) {
      if (p.team === this.team || p.dead) continue;
      if (this.perceivesPoint(p.pos.x, p.pos.y, 0)) out.push(p);
    }
    return out;
  }

  /** Mirrors the sim's cast validation (original `jV.skillReady`, bundle 72658). */
  skillReady(slot: string): boolean {
    const unit = this.self;
    const skill = unit.skills![slot as "s1"];
    if (!unit.alive || skill.level <= 0 || skill.cd > 0 || unit.mana < skill.cost || unit.rt.stunned) return false;
    const summoner = slot === "recall" || slot === "heal" || slot === "flash";
    if (!summoner && unit.rt.silenced) return false;
    const impl = skillImplFor(unit.heroId, slot);
    if (impl.movement && unit.rt.rooted) return false;
    if (impl.canCast && impl.canCast(this.sim, unit) !== null) return false;
    return true;
  }

  /** Order state: 3 attack, 2 path, 1 free dir, 0 stopped (bundle 72665). */
  orderState(): number {
    const unit = this.self;
    return unit.h!.atkOrder ? 3 : unit.rt.moveMode === 2 ? 2 : unit.rt.moveMode === 1 ? 1 : 0;
  }

  orderTargetId(): number {
    return this.self.h!.atkOrder ? this.self.h!.atkTargetId : -1;
  }

  attackWindup(): boolean {
    return this.self.rt.windupLeft > 0;
  }

  attackCooldown(): number {
    const rt = this.self.rt;
    const disarm = rt.disarmUntil - this.sim.state.time;
    return Math.max(0, rt.atkCd, disarm);
  }

  busy(): boolean {
    const rt = this.self.rt;
    return rt.stunned || rt.dash !== null || this.sim.state.time < rt.lockUntil;
  }

  command(cmd: { type: string; [key: string]: unknown }): void {
    this.sim.command(this.self.id, cmd as never);
  }
}
