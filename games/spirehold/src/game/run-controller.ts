/**
 * RunController — the seam between the pure simulation and everything that
 * draws or plays.
 *
 * `Combat` deliberately knows nothing about gold, lives, or the renderer: it
 * emits typed events and stays testable. That leaves one job — turning those
 * events into run state — and this is where it lives. Before this existed the
 * bus had zero subscribers, so a leaked enemy emitted `leak` into the void and
 * `run.lives` stayed at 20 forever, and a killed enemy emitted a bounty that
 * nobody collected, so gold only ever went down.
 *
 * It also owns the towers. Placement, selling and upgrading belong to the run,
 * not the sim, because each changes `run.gold` and emits its own event.
 */
import type { Combat } from './combat';
import type {
  CardEventKind, CardInstance, CombatEvent, CombatTower, PlayContext, RelicSpec, RunState, TowerSpec,
} from './types';
import { cellToWorld } from './board';
import { Rng } from '../core/rng';
import { L } from '../design/tokens';

export interface RunControllerOptions {
  run: RunState;
  combat: Combat;
  /** Called when lives hit zero, so the presentation layer can play the loss. */
  onDefeat?: () => void;
  /** Called when the final wave is cleared. */
  onVictory?: () => void;
  /**
   * Called for card-system events the presentation layer animates against —
   * a card leaving the hand, the draw pile reshuffling. Deliberately separate
   * from the combat bus: those are UI beats, not simulation facts, and mixing
   * them means the soak harness has to know about animation.
   */
  onCardEvent?: (kind: CardEventKind, data?: { id?: string; cost?: number }) => void;
  /**
   * Place a tower without paying for it — capture scenes and the starting loadout
   * need towers on the board before the player has earned any gold.
   */
  placeFree?(spec: TowerSpec, col: number, row: number): CombatTower | null;
  /**
   * Turn every cleared wave into a turn. The live game runs waves on a
   * continuous timer and has no end-of-turn gesture, so without this the turn
   * cycle fires exactly once per run (issue #44: the opening 3 energy got
   * spent and every card after that was unplayable). The harness bot opts out —
   * it drives its own turn cadence on a 2s timer, and letting waveEnd also
   * start turns would change the behaviour the 40-60% balance gate measures.
   */
  turnsOnWaveEnd?: boolean;
}

export class RunController {
  private readonly run: RunState;
  private readonly combat: Combat;
  private readonly onDefeat?: () => void;
  private readonly onVictory?: () => void;
  private readonly onCardEvent?: RunControllerOptions['onCardEvent'];
  private readonly turnsOnWaveEnd: boolean;

  /** Seeded off the run so a seed reproduces the exact same shuffles. */
  private readonly rng: Rng;

  /** Monotonic counter for tower ids; `Math.random` would break replays. */
  private nextTowerUid = 0;

  private disposed = false;

  constructor(opts: RunControllerOptions) {
    this.run = opts.run;
    this.combat = opts.combat;
    this.onDefeat = opts.onDefeat;
    this.onVictory = opts.onVictory;
    this.onCardEvent = opts.onCardEvent;
    this.turnsOnWaveEnd = opts.turnsOnWaveEnd ?? false;
    this.rng = new Rng(opts.run.seed ^ 0x5f3a91);

    // Relics change numbers the simulation reads every step, so the sim is
    // pointed at the run's mods bag rather than being handed a copy that would
    // go stale the moment a second relic is collected.
    this.run.mods ??= {};
    this.combat.mods = () => this.run.mods ?? {};

    // The bus is one channel carrying every event type, not a typed topic per
    // kind — so there is exactly one subscription to reason about.
    this.combat.bus.on('e', this._onCombatEvent);
  }

  /** Fire every relic's run-start hook. Called once, after the relics are in. */
  beginRun(): void {
    this.run.mods = {};
    for (const relic of this.run.relics) {
      this._relicHook(() => relic.onRunStart?.(this.run));
      this._relicHook(() => relic.onTurnStart?.(this.run));
    }
  }

  /** Add a relic mid-run and run its hook, so it is not inert on arrival. */
  addRelic(relic: RelicSpec): void {
    if (this.run.relics.some((r) => r.id === relic.id)) return;
    this.run.relics.push(relic);
    this._relicHook(() => relic.onRunStart?.(this.run));
  }

  /**
   * Run one relic hook and bank any gold it paid out. Relics mutate `run.gold`
   * directly, so the delta is the only honest measure of what they earned —
   * and it keeps `goldEarned` correct for hooks added later without touching
   * every relic.
   */
  private _relicHook(fn: () => void): void {
    const before = this.run.gold;
    fn();
    const gained = this.run.gold - before;
    if (gained > 0) this.run.goldEarned += gained;
  }

  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    this.combat.bus.off('e', this._onCombatEvent);
  }

  /* ------------------------------------------------------------------ *
   * Sim events -> run state
   * ------------------------------------------------------------------ */

  private _onCombatEvent = (ev: CombatEvent): void => {
    switch (ev.t) {
      case 'leak':
        this._damagePlayer(ev.livesLost);
        break;
      case 'phase': {
        // A boss phase can pay out. Gold has exactly one authority and it is
        // here, so a phase bonus does not become a second source of money.
        if (ev.bounty > 0) {
          const mult = this.run.relics.reduce((m, r) => m * (r.goldMultiplier ?? 1), 1);
          const gained = Math.round(ev.bounty * mult);
          this.run.gold += gained;
          this.run.goldEarned += gained;
          this.combat.emit({ t: 'gold', amount: gained, total: this.run.gold });
        }
        break;
      }
      case 'death': {
        // Bounty, scaled by relics. Killing things is how you afford more killing things.
        const mult = this.run.relics.reduce((m, r) => m * (r.goldMultiplier ?? 1), 1);
        const gained = Math.round(ev.bounty * mult);
        this.run.gold += gained;
        this.run.goldEarned += gained;
        this.combat.emit({ t: 'gold', amount: gained, total: this.run.gold });
        break;
      }
      case 'waveEnd': {
        for (const relic of this.run.relics) this._relicHook(() => relic.onWaveEnd?.(this.run));
        // Issue #44: a cleared wave IS the turn here. The guard matters because
        // the final wave's waveEnd arrives after combat has already set phase
        // to 'victory' — starting a turn on it would refill energy in a run
        // that is over. startTurn deliberately does not bump the turn counter
        // (the bot bumps its own before calling), so this branch bumps here.
        if (this.turnsOnWaveEnd && !this.combatOver) {
          // The real turn boundary: end-of-turn card damage resolves first —
          // block banked during the wave absorbs it through the one damage
          // pipeline — and a defeat here ends the run before a next turn can
          // start.
          this.endTurn();
          if (!this.combatOver) {
            this.run.turn++;
            this.startTurn();
          }
        }
        break;
      }
      case 'combatEnd': {
        if (ev.result === 'victory') this.onVictory?.();
        else this.onDefeat?.();
        break;
      }
      default:
        break;
    }
  };

  /* ------------------------------------------------------------------ *
   * Towers
   * ------------------------------------------------------------------ */

  /**
   * Place a tower, spending gold. Returns null if the cell is taken, on the
   * lane, or unaffordable — the caller does not need to distinguish.
   */
  placeTower(spec: TowerSpec, col: number, row: number): CombatTower | null {
    return this._place(spec, col, row, true);
  }

  /** Place without cost. Capture scenes and the starting loadout use this. */
  placeFree(spec: TowerSpec, col: number, row: number): CombatTower | null {
    return this._place(spec, col, row, false);
  }

  private _place(spec: TowerSpec, col: number, row: number, pay: boolean): CombatTower | null {
    if (!this.combat.canPlace(col, row)) return null;
    if (pay && this.run.gold < spec.cost) return null;
    if (pay) this.run.gold -= spec.cost;

    const id = `t${this.nextTowerUid++}`;
    const w = cellToWorld(col, row);
    const tower: CombatTower = {
      id, spec,
      cellX: col, cellZ: row,
      x: w.x, z: w.y,
      angle: 0, cd: 0,
      damageDealt: 0, kills: 0, damageBonus: 1, statuses: [], statusMult: 1,
      level: 1, invested: pay ? spec.cost : 0,
    };
    this.run.combat.towers.set(id, tower);
    this.combat.emit({ t: 'towerPlaced', towerId: id, x: tower.x, z: tower.z, class: spec.class });
    return tower;
  }

  /**
   * Sell for 70% of everything sunk into it. Selling is the only real cost
   * decision a tower defense offers, so it has to be cheap and it has to be
   * *correct* — refunding `invested` rather than the tracked spend is the
   * difference between a decision and a trap.
   */
  sellTower(towerId: string): boolean {
    const tower = this.run.combat.towers.get(towerId);
    if (!tower) return false;
    const refund = Math.floor(tower.invested * 0.7);
    this.run.gold += refund;
    this.run.goldEarned += refund;
    this.run.combat.towers.delete(towerId);
    this.combat.emit({ t: 'towerSold', towerId, x: tower.x, z: tower.z, refund });
    return true;
  }

  /**
   * Upgrade to the next tier if the run can pay for it. Damage, range and rate
   * of fire all move, and `invested` grows so a later sell still refunds fairly.
   *
   * `TowerSpec.upgrades` is optional; a spec without one simply has no tiers.
   */
  upgradeTower(towerId: string): boolean {
    const tower = this.run.combat.towers.get(towerId);
    if (!tower) return false;
    const next = tower.spec.upgrades?.[tower.level - 1];
    if (!next) return false;
    if (this.run.gold < next.cost) return false;

    this.run.gold -= next.cost;
    tower.level += 1;
    tower.invested += next.cost;
    tower.spec = { ...tower.spec, ...next.modifiers, upgrades: tower.spec.upgrades };
    this.combat.emit({ t: 'towerPlaced', towerId, x: tower.x, z: tower.z, class: tower.spec.class });
    return true;
  }

  /* ------------------------------------------------------------------ *
   * Cards
   * ------------------------------------------------------------------ */

  /**
   * Start a turn: refill energy, clear block, draw up to the hand limit.
   *
   * This is the whole turn cycle and it is deliberately one method, because
   * every part of it is a rule that has to be right together. Splitting them is
   * how you end up with energy refilling before the draw, or block surviving a
   * turn it shouldn't. `endTurn` is the other half of that cycle and answers to
   * the same rule.
   */
  startTurn(drawCount = 5): void {
    this.run.energy = this.run.maxEnergy;
    this.run.block = 0;
    for (const t of this.run.combat.towers.values()) t.damageBonus = 1;
    for (const relic of this.run.relics) this._relicHook(() => relic.onTurnStart?.(this.run));
    this.draw(drawCount);
  }

  /**
   * End the current turn: resolve end-of-turn damage from cards still in hand.
   *
   * The caller owns the turn counter and the start-of-turn half, exactly as
   * with `startTurn`. The sum is applied as one packet so banked block absorbs
   * the whole turn's curse damage, not the first copy's share of it.
   */
  endTurn(): void {
    let damage = 0;
    for (const c of this.run.hand) damage += c.spec.onTurnEnd?.(this.run) ?? 0;
    if (damage > 0) this._damagePlayer(damage);
  }

  /**
   * The one damage pipeline into the player: block is spent first, then lives.
   * Before this, `run.block` was written by four cards and read by nothing, so
   * every skill in the deck was a no-op and a leak cost a life no matter what
   * the player had banked. Leaks and end-of-turn card damage both route through
   * here — a second pipeline would be a second rule to keep true.
   */
  private _damagePlayer(amount: number): void {
    let remaining = amount;
    const block = this.run.block ?? 0;
    if (block > 0) {
      const spent = Math.min(block, remaining);
      this.run.block = block - spent;
      remaining -= spent;
    }
    this.run.lives = Math.max(0, this.run.lives - remaining);
    if (this.run.lives <= 0) {
      this.combat.state.phase = 'defeat';
      // Defeat has to reach the bus, not only the optional callback —
      // the end screen listens for `combatEnd` and lives were the only
      // end state the bus never announced.
      this.combat.emit({ t: 'combatEnd', result: 'defeat' });
    }
  }

  draw(n: number): CardInstance[] {
    const drawn: CardInstance[] = [];
    for (let i = 0; i < n; i++) {
      const c = this.drawOne();
      if (!c) break;
      // A full hand is not a dead end: the card is discarded immediately and
      // redrawn from the reshuffled pile, which is StS's behaviour and the
      // reason a fat deck still plays.
      if (this.run.hand.length >= L.cardHandLimit) {
        this.run.discardPile.push(c);
        continue;
      }
      this.run.hand.push(c);
      drawn.push(c);
    }
    this.run.drawCount += drawn.length;
    return drawn;
  }

  private drawOne(): CardInstance | null {
    if (this.run.drawPile.length === 0) {
      if (this.run.discardPile.length === 0) return null;
      this.run.drawPile = this.rng.shuffle([...this.run.discardPile]);
      this.run.discardPile = [];
      this.run.reshuffles++;
      this.emitCard('reshuffle');
    }
    const c = this.run.drawPile.pop();
    return c ?? null;
  }

  /** Can this card be played right now? */
  canPlay(card: CardInstance): boolean {
    if (card.cost > this.run.energy) return false;
    if (card.spec.playable) {
      return card.spec.playable(this.playContext());
    }
    return true;
  }

  /**
   * Play a card. Returns false if it wasn't legal, in which case nothing was
   * spent — a rejected card must never cost energy.
   */
  playCard(card: CardInstance, targetEnemyId?: string): boolean {
    const i = this.run.hand.indexOf(card);
    if (i < 0) return false;
    if (!this.canPlay(card)) return false;

    const ctx = this.playContext(targetEnemyId);
    card.spec.resolve(ctx);

    this.run.hand.splice(i, 1);
    this.run.energy -= card.cost;
    this.run.cardsPlayed.push({ uid: card.uid, id: card.spec.id, turn: this.run.turn });
    for (const relic of this.run.relics) this._relicHook(() => relic.onCardPlayed?.(this.run, card.spec));
    if (card.spec.type === 'curse') this.run.exhausted.push(card);
    else this.run.discardPile.push(card);
    this.emitCard('cardPlayed', { id: card.spec.id, cost: card.cost });
    return true;
  }

  private playContext(targetEnemyId?: string): PlayContext {
    return {
      state: this.run,
      targetEnemyId,
      dealDamage: (id, amount, type) => { this.combat.damage(id, amount, type); },
      applyStatus: (id, statusId, stacks, duration) => {
        this.combat.applyStatus(id, statusId, stacks, duration);
      },
      emit: (e) => {
        // `knockback` is the one card-only event; it routes to a real method
        // rather than the bus, which has no notion of lane distance.
        if (e.t === 'knockback') this.combat.knockback(e.enemyId, e.amount);
        else this.combat.emit(e);
      },
    };
  }

  /** Discard the hand at end of turn — StS throws it away, it doesn't recycle. */
  discardHand(): number {
    const n = this.run.hand.length;
    for (const c of this.run.hand) {
      if (c.spec.type === 'curse') this.run.exhausted.push(c);
      else this.run.discardPile.push(c);
    }
    this.run.discardPile.sort(() => 0);
    this.run.hand = [];
    this.run.discardCount += n;
    return n;
  }

  /** True once the combat simulation says the board is decided. */
  get combatOver(): boolean {
    return this.combat.finished;
  }

  /* ------------------------------------------------------------------ *
   * Turn
   * ------------------------------------------------------------------ */

  /** Start the next wave immediately, skipping the inter-wave timer. */
  requestNextWave(): boolean {
    return this.combat.rushWave();
  }

  private emitCard(kind: CardEventKind, data?: { id?: string; cost?: number }): void {
    this.onCardEvent?.(kind, data);
  }

  /** Total HP dealt across every tower — the scoreboard number. */
  get damageDealt(): number {
    let n = 0;
    for (const t of this.run.combat.towers.values()) n += t.damageDealt;
    return n;
  }

  get kills(): number {
    // Counted by the sim, not by walking the map: a corpse is reaped after
    // CORPSE_LIFE, so anything that reads `enemies` at an arbitrary moment
    // undercounts by every kill older than 1.2 seconds. That is the bug that
    // made `a tower kills things` report zero against a run that killed plenty.
    return this.combat.kills;
  }
}