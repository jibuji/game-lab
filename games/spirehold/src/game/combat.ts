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
  CombatEnemy, CombatEvent, CombatState, CombatTower, DamageType, EnemyPhase, RunMods, StatusId,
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
/** One second of damage-over-time, in simulation seconds. */
const DOT_PERIOD = 1.0;
/**
 * How far from the lane a tower may be built, in cells.
 *
 * The number is a compromise with a measured reason on both sides. At 1.0 the
 * buildable set is the two rows flanking the path — tight, but it refuses
 * (8,5), which `src/main.ts` has been seeding a Pyromancer onto since M0, so
 * the default board loses a tower and every capture scene loses a silhouette.
 * At 2.0 the top-left corner (0,0) comes back in, 2.48 cells from the lane, and
 * the whole failure this fixes returns. 1.75 takes the corner out (21 buildable
 * cells at 1.0, 38 at 1.75) and keeps every placement the game already makes.
 *
 * It is in cells rather than world units so it survives a change to the grid.
 */
const MAX_BUILD_GAP = 1.75;

/** Which damage channel each damage-over-time status ticks on. */
const DOT_TYPE: Partial<Record<StatusId, DamageType>> = {
  burn: 'fire', shock: 'lightning', bleed: 'physical', poison: 'poison',
};

export interface CombatDeps {
  lane: PathLane;
  enemySpecs: Map<string, import('./types').EnemySpec>;
  /** Called when an enemy exits the path — the player loses a life. */
  onLeak?: (e: CombatEnemy) => void;
  rng?: Rng;
  /** Relic contributions. `RunController` points this at `run.mods`. */
  mods?: () => RunMods;
}

export class Combat {
  readonly bus = new Emitter<{
    e: import('./types').CombatEvent;
  }>();

  readonly state: CombatState;
  private deps: CombatDeps;
  private rng: Rng;
  private spawnQueue: { enemyId: string; at: number }[] = [];
  /**
   * Scheduling clock for the current wave, in seconds since `beginWave`.
   *
   * The queue's `at` values are wave-relative, and the run clock
   * (`state.elapsed`) is the wrong yardstick for them: it never resets, so
   * from the second wave on every `at` sat far in the past and the whole
   * queue drained in a single frame. This is a separate counter rather than a
   * reset of `elapsed` because the run clock means "seconds since run start"
   * to the harness turn policy and to the save file.
   */
  private waveClock = 0;
  private nextUid = 1;
  private killCount = 0;
  private leakCount = 0;

  /**
   * Live relic modifiers.
   *
   * A mutable property rather than a constructor argument because relics are
   * collected *during* a run: `RunController` installs `() => run.mods` once
   * and everything downstream sees later collections immediately.
   */
  mods: () => RunMods;

  constructor(state: CombatState, deps: CombatDeps) {
    this.state = state;
    this.deps = deps;
    this.rng = deps.rng ?? new Rng(state.seed);
    this.mods = deps.mods ?? ((): RunMods => ({}));
  }

  /* ---------------- lifecycle ---------------- */

  beginWave(index: number): void {
    const wave = this.state.waves[index];
    if (!wave) return;
    this.state.phase = 'wave';
    this.state.waveIndex = index;
    this.spawnQueue.length = 0;
    this.waveClock = 0;
    // A started wave supersedes any armed gap timer. rushWave reaches here
    // mid-countdown; without the reset the leftover timer eats the new wave's
    // waveEnd (the `<= 0` arming test fails) and silently starts the next one.
    this.state.interWaveTimer = 0;

    // `delay` counts from the wave's start, not from the end of the previous
    // entry: groups overlap by design ("overlapping lines" in `content.ts`)
    // and `waveTable`'s window math assumes the same. Scheduling each group
    // after the previous one finishes plays a different wave than the table
    // was authored and measured against.
    for (const group of wave.entries) {
      const base = group.delay ?? 0;
      for (let i = 0; i < group.count; i++) {
        this.spawnQueue.push({ enemyId: group.enemyId, at: base + i * wave.interval });
      }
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

  /**
   * Enemies killed since the encounter began.
   *
   * Counted here rather than derived from `state.enemies`, because a corpse is
   * reaped CORPSE_LIFE seconds after death: any tally taken from the map at an
   * arbitrary instant silently forgets every kill older than 1.2 seconds.
   */
  get kills(): number {
    return this.killCount;
  }

  /** Enemies that reached the far end of the lane since the encounter began. */
  get leaks(): number {
    return this.leakCount;
  }

  /* ---------------- main step ---------------- */

  update(dt: number): void {
    const s = this.state;
    if (s.phase === 'victory' || s.phase === 'defeat') return;
    s.elapsed += dt;
    this.waveClock += dt;
    // Relics that change how fast everything moves. Read once per step so a
    // relic collected mid-wave takes effect on the very next frame.
    const mods = this.mods();
    const speedMod = mods.enemySpeedMult ?? 1;

    // --- spawns ---
    while (this.spawnQueue.length && this.spawnQueue[0]!.at <= this.waveClock) {
      const item = this.spawnQueue.shift()!;
      this.spawn(item.enemyId);
    }

    // --- enemies ---
    for (const e of s.enemies.values()) {
      if (!e.alive) continue;
      this._updatePhases(e);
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
        const step = e.spec.base.speed * e.slowFactor * (e.speedMult ?? 1) * speedMod * dt;
        e.x += (dx / d) * step;
        e.z += (dz / d) * step;
        e.angle = Math.atan2(dz, dx);
      } else {
        const prev = e.distance;
        e.distance += e.spec.base.speed * e.slowFactor * (e.speedMult ?? 1) * speedMod * dt;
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
      this._updateTowerStatuses(t, dt);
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
    // `s.phase === 'wave'` — a leak can flip the phase to 'defeat' inside the
    // enemy loop above, and without this check a cleared board would overwrite
    // it with 'victory' on the last wave, or arm the inter-wave timer and
    // `beginWave` would resurrect a dead run seconds later.
    if (queueEmpty && allDead && s.phase === 'wave') {
      const last = s.waveIndex >= s.waves.length - 1;
      if (last) {
        s.phase = 'victory';
        this.emit({ t: 'waveEnd', index: s.waveIndex });
        this.emit({ t: 'combatEnd', result: 'victory' });
      } else {
        // Only arm the timer once, and only say the wave ended once. `waveEnd`
        // used to re-emit on every frame the board was clear, which is ~1800
        // events per wave and turns "wave finished" into noise.
        if (s.interWaveTimer <= 0) {
          s.interWaveTimer = INTER_WAVE_SECONDS;
          this.emit({ t: 'waveEnd', index: s.waveIndex });
        }
      }
    }
    if (queueEmpty && allDead && s.phase === 'wave' && s.interWaveTimer > 0) {
      s.interWaveTimer -= dt;
      if (s.interWaveTimer <= 0) this.beginWave(s.waveIndex + 1);
    }
  }

  /**
   * True when the board is settled enough for the next wave to be sent now.
   *
   * The HUD reads this every frame to decide whether the End Turn plate is a
   * live action or its WAITING state, so it has to be a property of the sim
   * rather than logic the UI re-derives — the UI copy would drift from what
   * `rushWave` actually accepts.
   *
   * Corpses are not a reason to refuse — they are already dead.
   */
  get canRush(): boolean {
    const s = this.state;
    if (s.phase !== 'wave' && s.phase !== 'idle') return false;
    if (this.spawnQueue.length > 0) return false;
    for (const e of s.enemies.values()) if (e.alive) return false;
    return true;
  }

  /** Send the next wave now, skipping the remaining inter-wave wait. */
  rushWave(): boolean {
    if (!this.canRush) return false;
    this.beginWave(this.state.waveIndex + 1);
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
      phaseIndex: 0, speedMult: 1,
    };
    this.state.enemies.set(id, enemy);
    this.emit({ t: 'spawn', enemyId: id, x: enemy.x, z: enemy.z });
  }

  private _leak(e: CombatEnemy): void {
    if (!e.alive) return;
    e.alive = false;
    e.hasLeaked = true;
    e.corpse = CORPSE_LIFE;
    this.leakCount++;
    this.emit({ t: 'leak', livesLost: e.spec.base.leaks, x: e.x, z: e.z });
    this.deps.onLeak?.(e);
  }

  private _updateStatus(e: CombatEnemy, dt: number): void {
    if (e.statuses.length === 0) return;
    let killed = false;
    for (let i = e.statuses.length - 1; i >= 0; i--) {
      const st = e.statuses[i]!;
      st.duration -= dt;

      // Damage over time is per *second*, and the accumulator is what makes that
      // true. The obvious implementation — `damage(stacks)` once per update —
      // silently makes the whole game frame-rate dependent: 4 stacks of burn is
      // 4 damage per frame, which is 240 dps at 60 fps and 960 dps at 240 fps.
      // `tick` carries the remainder across frames, so a 1/240 s step and a
      // 1/60 s step deal the same damage in the same second.
      const isDot = st.id === 'burn' || st.id === 'shock' || st.id === 'poison' || st.id === 'bleed';
      if (isDot) {
        st.tick = (st.tick ?? DOT_PERIOD) - dt;
        while (st.tick <= 0 && e.alive) {
          st.tick += DOT_PERIOD;
          if (st.id === 'poison') {
            // Poison ignores armour — it is the anti-armour answer.
            this._damage(e, st.stacks, 'poison', { source: 'dot' });
          } else {
            this._damage(e, st.stacks, DOT_TYPE[st.id]!, { source: 'dot' });
          }
        }
      }
      if (!e.alive) { killed = true; break; }

      if (st.duration <= 0) {
        // Freeze and bleed consume a stack and keep ticking. Everything else
        // expires whole: before this, every DoT refreshed its own timer for as
        // many seconds as it had stacks, so one Pyromancer hit left a permanent
        // 4-dps burn on the target and a permanent chill on the lane.
        if (st.id === 'freeze' || st.id === 'bleed') {
          st.stacks -= 1;
          if (st.stacks <= 0) { e.statuses.splice(i, 1); continue; }
          st.duration = DOT_PERIOD;
        } else {
          e.statuses.splice(i, 1);
        }
      }
    }
    if (killed) return;
  }

  /**
   * Cross any boss phase thresholds this enemy's HP has dropped through.
   *
   * Ordered by the fraction they trigger at, and `phaseIndex` only ever moves
   * forward, so a big hit that skips two thresholds in one frame still runs
   * both of them in order rather than dropping the one in between.
   */
  private _updatePhases(e: CombatEnemy): void {
    const phases = e.spec.phases;
    if (!phases || phases.length === 0) return;
    const frac = e.maxHp > 0 ? e.hp / e.maxHp : 1;
    let idx = e.phaseIndex ?? 0;
    while (idx < phases.length && frac <= phases[idx]!.at) {
      const phase: EnemyPhase = phases[idx]!;
      idx++;
      if (phase.speedMult !== undefined) e.speedMult = (e.speedMult ?? 1) * phase.speedMult;
      if (phase.armourDelta) e.armour = Math.max(0, e.armour + phase.armourDelta);
      if (phase.resist) {
        // Merged onto the instance, never onto the shared EnemySpec, so one boss
        // entering phase 3 does not rewrite the roster for every boss after it.
        e.resistBonus = { ...(e.resistBonus ?? {}), ...phase.resist };
      }
      if (phase.aura) {
        const { id, stacks, duration, radius } = phase.aura;
        for (const other of this.state.enemies.values()) {
          if (other.id === e.id || !other.alive) continue;
          if (dist2({ x: other.x, y: other.z }, { x: e.x, y: e.z }) > radius) continue;
          this._applyStatus(other, id, stacks, duration);
        }
      }
      this.emit({
        t: 'phase', enemyId: e.id, phase: phase.id, name: phase.name, hpFrac: frac,
        bounty: phase.bountyBonus ?? 0, x: e.x, z: e.z,
      });
    }
    e.phaseIndex = idx;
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
    // Towers have no HP, so an attack is debuffs and a tell, not damage. It is
    // still the Hexweaver's whole job: `weaken` on a tower is -25% of its output
    // until it wears off, which is a bigger swing than anything it could do to
    // the tower's health bar.
    if (best && e.spec.onHitApply) {
      for (const st of e.spec.onHitApply) {
        this._applyTowerStatus(best, st.id, st.stacks, st.duration);
      }
      best.damageDealt += 0;
    }
  }

  /** Statuses on a tower. Enemies apply them; `weaken` is the one that bites. */
  private _applyTowerStatus(t: CombatTower, id: StatusId, stacks: number, duration: number): void {
    t.statuses ??= [];
    const existing = t.statuses.find((s) => s.id === id);
    if (existing) {
      existing.stacks += stacks;
      existing.duration = Math.max(existing.duration, duration);
    } else {
      t.statuses.push({ id, stacks, duration });
    }
    this.emit({ t: 'status', enemyId: t.id, id, stacks, x: t.x, z: t.z });
  }

  private _updateTowerStatuses(t: CombatTower, dt: number): void {
    if (t.statuses && t.statuses.length) {
      for (let i = t.statuses.length - 1; i >= 0; i--) {
        const st = t.statuses[i]!;
        st.duration -= dt;
        if (st.duration <= 0) t.statuses.splice(i, 1);
      }
    }
    // Weaken and empower both scale the tower's output, so they are folded into
    // one multiplier here rather than being read at every damage site.
    let mult = 1;
    for (const st of t.statuses ?? []) {
      if (st.id === 'weaken') mult *= Math.max(0.2, 1 - 0.25 * st.stacks);
      else if (st.id === 'empower') mult *= 1 + 0.25 * st.stacks;
    }
    t.statusMult = mult;
  }

  /* ---------------- towers ---------------- */

  /**
   * Public so the UI can preview range before committing a purchase.
   *
   * "Not on the lane" is only half the rule. The other half is "close enough to
   * the lane that the tower can actually cover some of it": a cell the path
   * never comes near produces a tower that fires at nothing for the whole run,
   * which is a dead purchase the player pays for. `MIN_REACH` is measured in
   * cells from the lane, so it scales with the board rather than with any one
   * tower's range.
   */
  canPlace(col: number, row: number): boolean {
    if (col < 0 || row < 0 || col >= GRID_W || row >= GRID_H) return false;
    const w = cellToWorld(col, row);
    const gap = this.deps.lane.distanceTo(w.x, w.y);
    // Reject anything the path runs through.
    if (gap < CELL * 0.62) return false;
    // Reject anything the path never passes.
    if (gap > CELL * MAX_BUILD_GAP) return false;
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
    const m = this.mods();
    const power = (t.spec.damage + (m.towerDamageAdd ?? 0)) * (t.damageBonus ?? 1)
      * (t.statusMult ?? 1) * (m.towerDamageMult ?? 1);
    // `projectiles` is a real stat, not decoration: the Frostbinder fires two
    // shards and used to fire one. It is spent as extra hits on the same
    // target rather than as extra range, so it reads as "two chances to hit"
    // and still gives the frostbrick (and its freeze) double the uptime.
    for (let shot = 0; shot < Math.max(1, t.spec.projectiles); shot++) {
      this._damage(target, power, t.spec.damageType, {
        source: 'tower', critChance: shot === 0 ? CRIT_CHANCE : 0, byTowerId: t.id,
      });
      if (!target.alive) break;
    }

    // Splash hits everything inside the radius, including the target. It is the
    // Pyromancer's whole identity: a 1.15-unit burst against a swarm that one
    // shard cannot answer. It was declared on the spec and never applied.
    const radius = t.spec.splash;
    if (radius > 0) {
      for (const other of this.state.enemies.values()) {
        if (other.id === target.id || !other.alive) continue;
        if (dist2({ x: other.x, y: other.z }, { x: target.x, y: target.z }) > radius) continue;
        this._damage(other, power, t.spec.damageType, { source: 'tower', byTowerId: t.id });
      }
    }

    if (target.alive) {
      if (t.spec.onHit) {
        const extra = this.mods().dotDurationAdd ?? 0;
        this._applyStatus(target, t.spec.onHit.id, t.spec.onHit.stacks, t.spec.onHit.duration + extra);
      }
      if (t.spec.shred) {
        target.armour = Math.max(0, target.armour - t.spec.shred);
      }
    }

    t.damageDealt += power * Math.max(1, t.spec.projectiles);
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
    opts: { source?: string; critChance?: number; silentIfZero?: boolean; byTowerId?: string } = {},
  ): number {
    if (!e.alive || amount <= 0) return 0;
    const mods = this.mods();

    // --- resistance ---
    const rawResist = (e.resistBonus?.[type] ?? 0) + (e.spec.resistances[type] ?? 0);
    const resist = Math.max(-1, rawResist - (mods.resistPierce?.[type] ?? 0));
    let dmg = amount * (1 - resist);

    // --- armour (physical only, poison/void bypass) ---
    if (type !== 'poison' && type !== 'void') {
      const armour = e.armour * (mods.armourMult ?? 1);
      dmg = Math.max(dmg * 0.08, dmg - armour);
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
      dmg *= CRIT_MULT * (mods.critMult ?? 1);
    }

    dmg = Math.max(1, Math.round(dmg));
    e.hp -= dmg;

    if (!opts.silentIfZero || dmg > 0) {
      this.emit({
        t: 'damage', enemyId: e.id, amount: dmg, type, crit, x: e.x, z: e.z,
      });
    }

    if (e.hp <= 0) this._kill(e, opts.byTowerId);
    return dmg;
  }

  private _kill(e: CombatEnemy, byTowerId?: string): void {
    if (!e.alive) return;
    e.alive = false;
    e.hp = 0;
    // A body only exists for CORPSE_LIFE seconds *from the moment it dies*, and
    // the clock starts here. Anything else and a long-lived enemy reaches the
    // reap pass with the timer already spent.
    e.corpse = CORPSE_LIFE;
    this.killCount++;
    if (byTowerId) {
      const killer = this.state.towers.get(byTowerId);
      if (killer) killer.kills++;
    }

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
      phaseIndex: 0, speedMult: 1,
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