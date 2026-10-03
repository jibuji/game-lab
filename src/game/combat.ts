/**
 * Combat simulation. Pure logic — no Three.js, no DOM.
 *
 * It reads the world state, advances it by `dt`, and emits typed events that
 * the renderer, the audio layer and the UI turn into pixels and sound. This
 * separation is what lets the visual review harness drive the game
 * deterministically.
 */
import { clamp, dist2 } from '../core/math';
import { Rng } from '../core/rng';
import { Emitter } from '../core/events';
import type {
  CombatEnemy, CombatEvent, CombatState, CombatTower, DamageType, StatusId,
} from './types';
import { CELL, GRID_W, GRID_H, cellToWorld, type PathLane } from './board';

export interface CombatEvents {
  // The only bus channel is the unified `e` event; kept for documentation.
  e: import('./types').CombatEvent;
}

/** Crit chance and multiplier, tuned so crits feel like an event, not a coin flip. */
const CORPSE_LIFE = 1.2;
/** Seconds of quiet between waves before the next one is sent in. */
const INTER_WAVE_SECONDS = 4.0;
const CRIT_CHANCE = 0.12;
const CRIT_MULT = 2.0;

export interface CombatDeps {
  lane: PathLane;
  enemySpecs: Map<string, import('./types').EnemySpec>;
  /** Called when an enemy exits the path — the player loses a life. */
  onLeak?: (e: CombatEnemy) => void;
  rng?: Rng;
}

export class Combat {
  readonly bus = new Emitter<{
    e: import('./types').CombatEvent;
  }>();

  readonly state: CombatState;
  private deps: CombatDeps;
  private rng: Rng;
  private spawnQueue: { enemyId: string; at: number }[] = [];
  private nextUid = 1;

  constructor(state: CombatState, deps: CombatDeps) {
    this.state = state;
    this.deps = deps;
    this.rng = deps.rng ?? new Rng(state.seed);
  }

  /* ---------------- lifecycle ---------------- */

  beginWave(index: number): void {
    const wave = this.state.waves[index];
    if (!wave) return;
    this.state.phase = 'wave';
    this.state.waveIndex = index;
    this.spawnQueue.length = 0;

    let t = 0;
    for (const group of wave.entries) {
      const base = t + (group.delay ?? 0);
      for (let i = 0; i < group.count; i++) {
        this.spawnQueue.push({ enemyId: group.enemyId, at: base + i * wave.interval });
      }
      t = base + group.count * wave.interval;
    }
    this.spawnQueue.sort((a, b) => a.at - b.at);
    this.emit({ t: 'waveStart', index, total: this.state.waves.length });
  }

  /**
   * Publish an event on the run bus.
   *
   * Public because the presentation layer needs to raise its own events on the
   * same channel — a tower being placed is a run-level fact that the renderer
   * and the audio layer both react to, and routing it through the sim's bus
   * means one subscription sees the whole story in order.
   */
  emit(e: CombatEvent): void {
    this.bus.emit('e', e);
  }

  /** True once the run has ended, either way. */
  get finished(): boolean {
    return this.state.phase === 'victory' || this.state.phase === 'defeat';
  }

  /** Enemies still waiting to enter the board in the current wave. */
  get queueLength(): number {
    return this.spawnQueue.length;
  }

  /* ---------------- main step ---------------- */

  update(dt: number): void {
    const s = this.state;
    if (s.phase === 'victory' || s.phase === 'defeat') return;
    s.elapsed += dt;

    // --- spawns ---
    while (this.spawnQueue.length && this.spawnQueue[0]!.at <= s.elapsed) {
      const item = this.spawnQueue.shift()!;
      this.spawn(item.enemyId);
    }

    // --- enemies ---
    for (const e of s.enemies.values()) {
      if (!e.alive) continue;
      this._updateStatus(e, dt);
      if (!e.alive) continue;

      if (!e.flying) e.slowFactor = this._computeSlow(e);

      if (e.flying) {
        // Flyers cut straight across the board rather than following the lane.
        const gate = this.deps.lane.points[this.deps.lane.points.length - 1]!;
        const dx = gate.x - e.x, dz = gate.y - e.z;
        const d = Math.hypot(dx, dz);
        if (d < 0.4) { this._leak(e); continue; }
        const step = e.spec.base.speed * e.slowFactor * dt;
        e.x += (dx / d) * step;
        e.z += (dz / d) * step;
        e.angle = Math.atan2(dz, dx);
      } else {
        const prev = e.distance;
        e.distance += e.spec.base.speed * e.slowFactor * dt;
        if (e.distance >= this.deps.lane.length) { this._leak(e); continue; }

        // Position from the lane, with a lateral offset for formation variety.
        const p = this.deps.lane.at(e.distance);
        const lateral = (this._formationOffset(e.id) || 0);
        const hdg = this.deps.lane.headingAt(e.distance);
        e.x = p.x + Math.sin(hdg) * lateral;
        e.z = p.y - Math.cos(hdg) * lateral;
        e.angle = hdg;

        // --- attacks on the castle / towers ---
        e.cd -= dt;
        if (e.spec.base.attack > 0 && e.cd <= 0) {
          e.cd = e.spec.base.attackInterval;
          this._enemyAttack(e);
        }
        void prev;
      }
    }

    // Reap dead — but not immediately.
    //
    // Deleting on the same frame the enemy dies means the renderer never sees a
    // corpse: the `death` event fires into a map that no longer has the entry,
    // so there is nothing to attach a death effect to and nothing left to fade.
    // Hold the body for CORPSE_LIFE seconds. It is not targetable (the loops
    // above all skip `!alive`), it cannot block anything, and it bounds memory.
    for (const [id, e] of [...s.enemies]) {
      if (e.alive) continue;
      e.corpse -= dt;
      if (e.corpse <= 0) s.enemies.delete(id);
    }

    // --- towers ---
    for (const t of s.towers.values()) {
      t.cd -= dt;
      const target = this._acquire(t);
      t.targetId = target?.id;
      if (target && t.cd <= 0) {
        t.cd = t.spec.cooldown;
        this._fire(t, target);
      }
    }

    // --- wave completion ---
    //
    // "Clear" means nothing alive — not nothing in the map. Corpses linger for
    // CORPSE_LIFE so the renderer can draw a death, and counting them here
    // would deadlock the wave: the map would never empty, so `interWaveTimer`
    // would never start counting down, and the wave would never end.
    const queueEmpty = this.spawnQueue.length === 0;
    let allDead = true;
    for (const e of s.enemies.values()) {
      if (e.alive) { allDead = false; break; }
    }
    if (queueEmpty && allDead) {
      const last = s.waveIndex >= s.waves.length - 1;
      if (last) {
        s.phase = 'victory';
        this.emit({ t: 'waveEnd', index: s.waveIndex });
        this.emit({ t: 'combatEnd', result: 'victory' });
      } else {
        // Only arm the timer once. Arming it on every frame the board is clear
        // restarts the countdown forever, so the run never advances past the
        // first wave.
        if (s.interWaveTimer <= 0) s.interWaveTimer = INTER_WAVE_SECONDS;
        this.emit({ t: 'waveEnd', index: s.waveIndex });
      }
    }
    if (queueEmpty && allDead && s.interWaveTimer > 0) {
      s.interWaveTimer -= dt;
      if (s.interWaveTimer <= 0) this.beginWave(s.waveIndex + 1);
    }
  }

  /** Between waves the player may pay gold to skip the remaining wait. */
  rushWave(): boolean {
    const s = this.state;
    if (s.phase !== 'wave' && s.phase !== 'idle') return false;
    if (this.spawnQueue.length > 0) return false;
    // Corpses are not a reason to refuse — they are already dead.
    for (const e of s.enemies.values()) if (e.alive) return false;
    this.beginWave(s.waveIndex + 1);
    return true;
  }

  /* ---------------- enemies ---------------- */

  private formation = new Map<string, number>();

  private _formationOffset(id: string): number {
    let v = this.formation.get(id);
    if (v === undefined) {
      // ±0.42 rather than ±0.28: the cell is one world unit wide, so a third of
      // a unit of spread is invisible at gameplay camera distance and the wave
      // reads as one clump instead of a column.
      v = this.rng.range(-0.42, 0.42);
      this.formation.set(id, v);
    }
    return v;
  }

  private spawn(enemyId: string): void {
    const spec = this.deps.enemySpecs.get(enemyId);
    if (!spec) return;
    const id = `e${this.nextUid++}`;
    const start = this.deps.lane.points[0]!;
    const enemy: CombatEnemy = {
      id, spec,
      hp: spec.base.hp, maxHp: spec.base.hp,
      armour: spec.base.armour,
      distance: 0, x: start.x, z: start.y,
      angle: this.deps.lane.headingAt(0),
      statuses: [], alive: true,
      flying: spec.archetype === 'flyer',
      slowFactor: 1, cd: 0, hasLeaked: false, corpse: CORPSE_LIFE,
    };
    this.state.enemies.set(id, enemy);
    this.emit({ t: 'spawn', enemyId: id, x: enemy.x, z: enemy.z });
  }

  private _leak(e: CombatEnemy): void {
    if (!e.alive) return;
    e.alive = false;
    e.hasLeaked = true;
    this.emit({ t: 'leak', livesLost: 1, x: e.x, z: e.z });
    this.deps.onLeak?.(e);
  }

  private _updateStatus(e: CombatEnemy, dt: number): void {
    if (e.statuses.length === 0) return;
    let killed = false;
    for (let i = e.statuses.length - 1; i >= 0; i--) {
      const st = e.statuses[i]!;
      // Tick damage: burn / shock / poison / bleed.
      if (st.id === 'burn') {
        this._damage(e, st.stacks, 'fire', { source: 'dot', silentIfZero: true });
      } else if (st.id === 'shock') {
        this._damage(e, st.stacks, 'lightning', { source: 'dot', silentIfZero: true });
      } else if (st.id === 'poison') {
        // Poison ignores armour — it is the anti-armour answer.
        const before = e.hp;
        e.hp -= st.stacks;
        if (before !== e.hp) {
          this.emit({ t: 'damage', enemyId: e.id, amount: st.stacks, type: 'poison', crit: false, x: e.x, z: e.z });
        }
      } else if (st.id === 'bleed') {
        this._damage(e, st.stacks, 'physical', { source: 'dot', silentIfZero: true });
      }
      if (!e.alive) { killed = true; break; }

      st.duration -= dt;
      if (st.duration <= 0) {
        // Freeze/bleed consume a stack rather than the whole timer.
        if (st.id === 'freeze' || st.id === 'bleed') st.stacks -= 1;
        if (st.stacks <= 0) e.statuses.splice(i, 1);
        else st.duration = 1.0;
      }
    }
    if (killed) return;
  }

  private _computeSlow(e: CombatEnemy): number {
    let f = 1;
    for (const st of e.statuses) {
      if (st.id === 'chill') f = Math.min(f, Math.max(0.15, 1 - st.stacks * 0.12));
      else if (st.id === 'freeze') f = 0;
    }
    return f;
  }

  private _enemyAttack(e: CombatEnemy): void {
    // Enemies damage the nearest tower in range; otherwise they chip the castle.
    let best: CombatTower | null = null;
    let bestD = Infinity;
    const reach = CELL * 1.6;
    for (const t of this.state.towers.values()) {
      const d = dist2({ x: e.x, y: e.z }, { x: t.x, y: t.z });
      if (d < reach && d < bestD) { bestD = d; best = t; }
    }
    this.emit({ t: 'shake', magnitude: 0.05 });
    if (best) {
      // Towers don't have HP in this build; the hit is purely a tell.
      best.damageDealt += 0;
    }
  }

  /* ---------------- towers ---------------- */

  /** Public so the UI can preview range before committing a purchase. */
  canPlace(col: number, row: number): boolean {
    if (col < 0 || row < 0 || col >= GRID_W || row >= GRID_H) return false;
    const w = cellToWorld(col, row);
    // Reject anything the path runs through.
    if (this.deps.lane.distanceTo(w.x, w.y) < CELL * 0.62) return false;
    for (const t of this.state.towers.values()) {
      if (t.cellX === col && t.cellZ === row) return false;
    }
    return true;
  }

  private _acquire(t: CombatTower): CombatEnemy | null {
    let best: CombatEnemy | null = null;
    let bestScore = -Infinity;
    for (const e of this.state.enemies.values()) {
      if (!e.alive) continue;
      // Only the arcanist can hit air — checked via the tower's damage type
      // rather than an id substring so renamed towers keep working.
      if (e.flying && t.spec.class !== 'arcanist') continue;
      const d = dist2({ x: t.x, y: t.z }, { x: e.x, y: e.z });
      if (d > t.spec.range) continue;

      const score =
        t.spec.targeting === 'first' ? e.distance :
        t.spec.targeting === 'last' ? -e.distance :
        t.spec.targeting === 'closest' ? -d :
        t.spec.targeting === 'strongest' ? e.hp :
        -e.hp;
      if (score > bestScore) { bestScore = score; best = e; }
    }
    return best;
  }

  private _fire(t: CombatTower, target: CombatEnemy): void {
    const dmg = this._damage(target, t.spec.damage * (t.damageBonus ?? 1), t.spec.damageType, {
      source: 'tower', critChance: CRIT_CHANCE,
    });
    void dmg;

    if (t.spec.onHit) {
      this._applyStatus(target, t.spec.onHit.id, t.spec.onHit.stacks, t.spec.onHit.duration);
    }
    if (t.spec.shred) {
      target.armour = Math.max(0, target.armour - t.spec.shred);
    }

    t.damageDealt += t.spec.damage * (t.damageBonus ?? 1);
    this.emit({
      t: 'towerFire', towerId: t.id, targetId: target.id,
      x: t.x, y: 1.4, z: t.z,
    });
  }

  /* ---------------- damage ---------------- */

  /**
   * The single entry point for all damage so armour, resistances and status
   * modifiers can never drift apart between call sites.
   */
  damage(targetId: string, amount: number, type: DamageType): number {
    const e = this.state.enemies.get(targetId);
    if (!e || !e.alive) return 0;
    return this._damage(e, amount, type, { source: 'spell' });
  }

  private _damage(
    e: CombatEnemy, amount: number, type: DamageType,
    opts: { source?: string; critChance?: number; silentIfZero?: boolean } = {},
  ): number {
    if (!e.alive || amount <= 0) return 0;

    // --- resistance ---
    const resist = e.spec.resistances[type] ?? 0;
    let dmg = amount * (1 - resist);

    // --- armour (physical only, poison/void bypass) ---
    if (type !== 'poison' && type !== 'void') {
      dmg = Math.max(dmg * 0.08, dmg - e.armour);
    }

    // --- amplify / debuff modifiers ---
    for (const st of e.statuses) {
      if (st.id === 'vulnerable') dmg *= 1 + 0.5 * st.stacks;
      if (st.id === 'weaken') dmg *= Math.max(0.2, 1 - 0.25 * st.stacks);
      if (st.id === 'corrode') { /* armour already reduced on apply */ }
    }

    // --- crit ---
    let crit = false;
    if (opts.critChance && this.rng.chance(opts.critChance)) {
      crit = true;
      dmg *= CRIT_MULT;
    }

    dmg = Math.max(1, Math.round(dmg));
    e.hp -= dmg;

    if (!opts.silentIfZero || dmg > 0) {
      this.emit({
        t: 'damage', enemyId: e.id, amount: dmg, type, crit, x: e.x, z: e.z,
      });
    }

    if (e.hp <= 0) this._kill(e);
    return dmg;
  }

  private _kill(e: CombatEnemy): void {
    if (!e.alive) return;
    e.alive = false;
    e.hp = 0;

    // On-kill triggers: shock chains, poison spreads, explosions.
    const shock = e.statuses.find((s) => s.id === 'shock');
    if (shock) {
      let chained = 0;
      for (const other of this.state.enemies.values()) {
        if (other.id === e.id || !other.alive) continue;
        if (dist2({ x: e.x, y: e.z }, { x: other.x, y: other.z }) < 2.4 && chained < 3) {
          this._damage(other, shock.stacks * 3, 'lightning', { source: 'spell' });
          chained++;
        }
      }
    }

    this.emit({ t: 'death', enemyId: e.id, x: e.x, z: e.z, bounty: e.spec.bounty });
  }

  /* ---------------- statuses ---------------- */

  private _applyStatus(e: CombatEnemy, id: StatusId, stacks: number, duration: number): void {
    if (!e.alive) return;
    const existing = e.statuses.find((s) => s.id === id);
    if (existing) {
      existing.stacks += stacks;
      existing.duration = Math.max(existing.duration, duration);
    } else {
      e.statuses.push({ id, stacks, duration });
    }
    if (id === 'freeze') e.slowFactor = 0;
    if (id === 'corrode') e.armour = Math.max(0, e.armour - 2 * stacks);
    this.emit({ t: 'status', enemyId: e.id, id, stacks, x: e.x, z: e.z });
  }

  /** Public for card effects. */
  applyStatus(enemyId: string, id: StatusId, stacks: number, duration: number): void {
    const e = this.state.enemies.get(enemyId);
    if (e) this._applyStatus(e, id, stacks, duration);
  }

  /** Public for card effects. */
  kill(enemyId: string): void {
    const e = this.state.enemies.get(enemyId);
    if (e) this._kill(e);
  }

  /**
   * Shove an enemy backwards along the lane, in world units.
   *
   * Clamped at zero rather than allowed to go negative: an enemy pushed off the
   * start of the path has nowhere to be, and letting `distance` go negative
   * would let a hand grenade loop a wave forever without ever resolving it.
   */
  knockback(enemyId: string, amount: number): void {
    const e = this.state.enemies.get(enemyId);
    if (!e || !e.alive || e.flying) return;
    e.distance = Math.max(0, e.distance - amount);
    this.emit({ t: 'knockback', enemyId, amount });
  }

  /** Debug/capture helper: spawn immediately, outside the wave queue. */
  debugSpawn(enemyId: string, distance = 0): string | null {
    const spec = this.deps.enemySpecs.get(enemyId);
    if (!spec) return null;
    const id = `e${this.nextUid++}`;
    const p = this.deps.lane.at(distance);
    const e: CombatEnemy = {
      id, spec, hp: spec.base.hp, maxHp: spec.base.hp,
      armour: spec.base.armour,
      distance, x: p.x, z: p.y,
      angle: this.deps.lane.headingAt(distance),
      statuses: [], alive: true,
      flying: spec.archetype === 'flyer',
      slowFactor: 1, cd: 0, hasLeaked: false, corpse: CORPSE_LIFE,
    };
    this.state.enemies.set(id, e);
    this.emit({ t: 'spawn', enemyId: id, x: e.x, z: e.z });
    return id;
  }

  get lane(): PathLane { return this.deps.lane; }

  /** For the HUD: how far through the current wave we are. */
  get waveProgress(): number {
    const s = this.state;
    const remaining = this.spawnQueue.length + s.enemies.size;
    let total = 0;
    for (let i = s.waveIndex; i < s.waves.length; i++) {
      for (const g of s.waves[i]!.entries) total += g.count;
    }
    for (let i = 0; i < s.waveIndex; i++) {
      for (const g of s.waves[i]!.entries) total -= g.count;
    }
    return clamp(1 - remaining / Math.max(1, total), 0, 1);
  }
}