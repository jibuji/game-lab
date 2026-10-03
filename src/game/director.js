import { GRID, PLANTS, WAVE, TIME, ZOMBIES, SCORING } from "../config.js";
import { EV } from "../core/bus.js";
import { Rng } from "../core/rng.js";

/**
 * WaveDirector — decides *when* and *what* pressure the player meets.
 *
 * PvZ day levels do not ramp linearly. They open quiet, build in a two/three-wave
 * rhythm, spike at a flag wave every tenth, recover, and end on a wall. A clone
 * that simply walks a shuffled lane list once per wave produces a flat smear;
 * this file exists to make every wave a *shape* the player can read and solve.
 *
 * Three things make that happen:
 *
 *   1. The whole level is planned at reset, deterministically, from a private
 *      RNG seeded off the run seed. That gives an exact zombie total up front —
 *      the progress bar can therefore run smoothly from 0 to 1 — and makes runs
 *      reproducible.
 *   2. A wave is a programme of *beats*, not a bag of zombies. A beat is a
 *      readable gesture: a train down one lane, a stagger across three, a
 *      pincer from mirrored lanes, the whole lawn at once. The programme is
 *      shuffled per wave from a pool that widens as the level does.
 *   3. Spacing is a curve, not a coin flip. Waves 1-5 trickle 1.4-3.4s apart
 *      (PvZ's own numbers); by wave 20 they are 0.9-2.1s apart; a huge wave
 *      compresses on top of that and arrives as a wall.
 */

const ROWS = GRID.ROWS;
const clamp01 = (v) => (v < 0 ? 0 : v > 1 ? 1 : v);

/** How many 20-damage peas it takes to kill this zombie, armour included. */
function threatOf(typeId) {
  const z = ZOMBIES[typeId] ?? ZOMBIES.basic;
  return (z.hp + (z.armor?.hp ?? 0)) / 20;
}
const THREAT = Object.fromEntries(Object.keys(ZOMBIES).map((id) => [id, threatOf(id)]));

/**
 * One gesture inside a wave. `size` is how many zombies it spends, `kind` is how
 * they are laid out on the lawn:
 *   train    — N in ONE lane, back to back: "something is coming down lane 2"
 *   line     — N in N lanes a beat apart: "a line is walking in"
 *   mirror   — N in mirrored lanes, simultaneously: "pincer"
 *   adjacent — N in two neighbouring lanes, offset: "flanking pressure"
 */
const SHAPES = {
  lone: { size: [1, 1], kind: "train" },
  pair: { size: [2, 2], kind: "train" },
  rush: { size: [3, 4], kind: "train" },
  stagger: { size: [2, 3], kind: "line" },
  pincer: { size: [2, 4], kind: "mirror" },
  flank: { size: [3, 4], kind: "adjacent" },
  swarm: { size: [3, 5], kind: "line" },
};

export class WaveDirector {
  constructor(game, { totalWaves } = {}) {
    this.game = game;
    // The wave table lives in config as an array; the director wants a count.
    // Coerce defensively and LOUDLY, because an array here coerces to NaN and
    // that fails silently in four separate places: the plan loop never runs (so
    // the progress target stays 0), `wave >= totalWaves` is never true (so the
    // level cannot be won), `wave === totalWaves` is never true (so the final
    // wave never fires), and the spacing divide produces NaN spawn times. None
    // of those throw, so a smoke test shows a happily running game that can
    // never be completed.
    const table = Array.isArray(WAVE.counts) ? WAVE.counts.length : 0;
    const n = Number(totalWaves);
    if (!Number.isFinite(n)) {
      this.totalWaves = table || 12;
      console.warn(
        `[WaveDirector] totalWaves was ${String(totalWaves)} (${typeof totalWaves}); ` +
          `falling back to ${this.totalWaves}. Pass a NUMBER, not WAVE.counts.`,
      );
    } else {
      this.totalWaves = Math.max(1, Math.floor(n));
    }
    this.enabled = true;
    this.reset();
  }

  reset() {
    for (const off of this._unsub ?? []) off();
    this.wave = 0;
    this.state = "idle"; // idle | intermission | spawning | clearing | done
    this.timer = TIME.FIRST_WAVE_DELAY;
    this.queue = [];
    this.waveClock = 0;
    this.clearTimer = 0;
    /** Waves whose clock expired before their zombies died. Not yet cleared. */
    this.overdue = [];
    this.totalPlanned = 0;
    this.spawnedThisWave = 0;
    this.killedThisWave = 0;
    this.resolvedThisWave = 0;
    this.spawnedTotal = 0;
    this.killedTotal = 0;
    /** Zombies that left the lawn or died — what the progress bar counts. */
    this.resolvedTotal = 0;
    this.isFinalWave = false;
    this._progressDisplay = 0;
    this._progressTimer = 0;
    /** Zombies that already counted as resolved by walking off the lawn. */
    this._escaped = new Set();

    this.buildPlan(this.game.rng?.seed ?? 20240101);

    this._unsub = [
      this.game.bus.on(EV.GAME_START, ({ seed }) => {
        if (seed !== undefined && seed !== this._planSeed) this.buildPlan(seed);
      }),
      this.game.bus.on(EV.ZOMBIE_DIED, ({ zombie }) => {
        // A zombie that already walked off the lawn counted itself there.
        if (zombie && this._escaped.delete(zombie)) return;
        this.killedThisWave++;
        this.killedTotal++;
        this.resolvedThisWave++;
        this.resolvedTotal++;
      }),
      // Mower kills arrive as ZOMBIE_DIED too, so they need no handler here —
      // counting them again would let the progress bar run ahead of reality.
      this.game.bus.on(EV.ZOMBIE_ESCAPED, ({ zombie }) => {
        // It crossed the line and leaves the lawn: resolved, whatever happens next.
        if (zombie) this._escaped.add(zombie);
        this.resolvedThisWave++;
        this.resolvedTotal++;
        if (this._escaped.size > 64) this._escaped.clear();
      }),
    ];
  }

  /* ---------------------------------------------------------------- */
  /* level plan                                                        */
  /* ---------------------------------------------------------------- */

  /**
   * Plan every wave up front from a private RNG derived from the run seed, so
   * the zombie total for the whole level is known before the first zombie walks
   * on. Independent of `game.rng`, so combat randomness cannot perturb pacing.
   */
  buildPlan(seed) {
    this._planSeed = seed >>> 0;
    this.planRng = new Rng((this._planSeed ^ 0x5bf03635) >>> 0);
    this._laneOrder = this.planRng.shuffle([0, 1, 2, 3, 4]);
    this._laneCursor = 0;
    this.levelPlan = [];
    let total = 0;
    for (let w = 1; w <= this.totalWaves; w++) {
      const spawns = this.planWave(w);
      total += spawns.length;
      this.levelPlan.push(spawns);
    }
    this._planTotal = total;
    return this.levelPlan;
  }

  /** Zombie count for a wave: the hand-authored pacing curve. */
  countFor(wave) {
    const table = WAVE.counts;
    if (wave <= table.length) return table[wave - 1];
    // Past the authored table, keep creeping rather than falling off a cliff.
    const last = table[table.length - 1];
    return Math.round(last * Math.pow(1.06, wave - table.length));
  }

  /** Average threat budget per zombie this wave. Arms up as the level runs. */
  avgThreatFor(wave) {
    const huge = wave % WAVE.flagEvery === 0;
    const base = WAVE.baseBudget * Math.pow(WAVE.budgetGrowth, Math.max(0, wave - 1));
    return base * (huge ? WAVE.hugeMultiplier : 1);
  }

  /** Total threat this wave is worth. Reported so the curve can be measured. */
  budgetFor(wave) {
    return this.avgThreatFor(wave) * this.countFor(wave);
  }

  /** How much heavier than the wave average a single zombie is allowed to be. */
  typeLimitFor(wave) {
    const p = this.totalWaves > 1 ? clamp01((wave - 1) / (this.totalWaves - 1)) : 0;
    return this.avgThreatFor(wave) * (1 + WAVE.armourRamp * p) * WAVE.typeLimitSlack;
  }

  weightsFor(wave) {
    if (wave >= this.totalWaves) return WAVE.weights.final;
    if (wave % WAVE.flagEvery === 0) return WAVE.weights.huge;
    const p = WAVE.phases;
    if (wave >= p.late2[0]) return WAVE.weights.late2;
    if (wave >= p.late[0]) return WAVE.weights.late;
    if (wave >= p.mid[0]) return WAVE.weights.mid;
    return WAVE.weights.early;
  }

  /* ---------------------------------------------------------------- */
  /* shape programme                                                   */
  /* ---------------------------------------------------------------- */

  /** The gesture vocabulary available at this point in the level. */
  shapePool(wave, huge) {
    if (huge) return ["swarm", "flank", "rush", "stagger", "pincer", "pair"];
    // Wave 1 is one zombie in one lane, and that is correct: it is the tutorial.
    // From wave 2 on every beat must cross lanes. An early wave that names one
    // lane and waits for you to cover it is not a decision, it is a cutscene —
    // and it is why a do-nothing player once survived almost as long as a full
    // shooter board.
    if (wave <= 1) return ["lone"];
    const [lo, hi] = WAVE.pokeWaves ?? [0, -1];
    if (wave >= lo && wave <= hi) return WAVE.pokeShapes;
    // Waves 2-6 cross lanes, but only TWO of them. Three- and five-lane waves
    // before wave 7 demand a covered board the economy cannot have built yet:
    // a full five-lane board costs ~1000 sun and a do-nothing run holds 550 by
    // 150s, which is the measured reason three honest build orders all died
    // with lanes 3 and 4 at literally 0 dps. The five-lane lesson is taught
    // deliberately, by the poke, once there is something to teach it with.
    if (wave <= 6) return ["stagger", "pincer", "flank"];
    return ["rush", "stagger", "flank", "swarm", "pincer", "pair"];
  }

  _takeLane(rng, used = null) {
    if (!this._laneOrder || this._laneCursor >= this._laneOrder.length) {
      this._laneOrder = rng.shuffle([0, 1, 2, 3, 4]);
      this._laneCursor = 0;
    }
    let row = this._laneOrder[this._laneCursor++];
    if (used && used.has(row)) {
      // A cross-lane beat must not double up: a lane twice inside 0.5s would
      // put two zombies inside each other.
      const free = [];
      for (let r = 0; r < ROWS; r++) if (!used.has(r)) free.push(r);
      if (free.length) row = rng.pick(free);
    }
    return row;
  }

  /** Draw a zombie type the wave's armour budget can actually afford. */
  _pickType(rng, wave) {
    const table = this.weightsFor(wave);
    const limit = this.typeLimitFor(wave);
    const pool = {};
    for (const id of Object.keys(table)) if (THREAT[id] <= limit) pool[id] = table[id];
    if (!Object.keys(pool).length) {
      const cheapest = Object.keys(table).sort((a, b) => THREAT[a] - THREAT[b])[0];
      pool[cheapest] = 1;
    }
    return rng.weighted(pool);
  }

  /**
   * Build one beat: a handful of `{typeId,row,rel}` where `rel` is the offset
   * from the beat's own start. Same-lane beats keep the PvZ minimum apart so a
   * wave never degenerates into overlapping confetti; cross-lane beats may be
   * near-simultaneous, which is what makes a swarm read as "the whole lawn".
   */
  _makeBeat(name, n, rng, wave) {
    const kind = SHAPES[name].kind;
    const out = [];

    if (kind === "train") {
      // "Three zombies down lane 2 in quick succession." One type, so the
      // player reads a train of a single threat, not confetti.
      //
      // Drawing the type per ZOMBIE rather than per beat was tried and
      // measured, and it is much worse. It lets a Screen Door become the FRONT
      // zombie of a lane, where it eats whole peas and shuts the lane behind
      // it, and all three honest build orders fell from wave 12 to wave 8. A
      // train of one type is concentrated: the lawn can see it coming and
      // answer it as a group, which is the whole point of the shape.
      const row = this._takeLane(rng);
      const typeId = this._pickType(rng, wave);
      const step = rng.float(WAVE.trainGap.min, WAVE.trainGap.max);
      for (let i = 0; i < n; i++) out.push({ typeId, row, rel: i * step });
      return { name, spawns: out };
    }

    if (kind === "line") {
      // "The whole left side of the lawn at once."
      const step = rng.float(WAVE.laneGap.min, WAVE.laneGap.max);
      const used = new Set();
      for (let i = 0; i < n; i++) {
        const row = this._takeLane(rng, used);
        used.add(row);
        out.push({ typeId: this._pickType(rng, wave), row, rel: i * step });
      }
      return { name, spawns: out };
    }

    if (kind === "mirror") {
      let a = this._takeLane(rng);
      // On an odd number of lanes the middle row mirrors onto itself; nudge it
      // so a pincer is always two different lanes.
      if (ROWS - 1 - a === a) a = (a + ROWS - 1) % ROWS;
      const b = ROWS - 1 - a;
      const typeId = this._pickType(rng, wave);
      const pair = rng.float(WAVE.trainGap.min, WAVE.trainGap.max);
      const skew = rng.float(WAVE.laneGap.min, WAVE.laneGap.max);
      for (let i = 0; i < Math.ceil(n / 2); i++) {
        const at = i * pair;
        out.push({ typeId, row: a, rel: at });
        out.push({ typeId, row: b, rel: at + skew });
      }
      return { name, spawns: out };
    }

    // adjacent: a train in one lane while a neighbouring lane fills just behind
    const a = this._takeLane(rng);
    let b = a + (rng.chance(0.5) ? 1 : -1);
    if (b < 0) b = a + 1;
    if (b >= ROWS) b = a - 1;
    const front = Math.ceil(n / 2);
    const step = rng.float(WAVE.trainGap.min, WAVE.trainGap.max);
    const typeA = this._pickType(rng, wave);
    for (let i = 0; i < front; i++) out.push({ typeId: typeA, row: a, rel: i * step });
    const typeB = this._pickType(rng, wave);
    for (let i = 0; i < n - front; i++) out.push({ typeId: typeB, row: b, rel: 0.65 + i * step });
    return { name, spawns: out };
  }

  /**
   * Inter-beat gap: PvZ's own 1.4-3.4s at the start of the level, tightening
   * toward `spacingLate` by the last wave, and compressed again on a huge wave
   * so the wall arrives as a wall.
   */
  spacingFor(wave, huge) {
    if (huge) return { min: WAVE.hugeSpacing.min, max: WAVE.hugeSpacing.max };
    const [lo, hi] = WAVE.pokeWaves ?? [0, -1];
    if (wave >= lo && wave <= hi) return { min: WAVE.pokeSpacing.min, max: WAVE.pokeSpacing.max };
    const t = this.totalWaves > 1 ? clamp01((wave - 1) / (this.totalWaves - 1)) : 0;
    return {
      min: WAVE.spacing.min + (WAVE.spacingLate.min - WAVE.spacing.min) * t,
      max: WAVE.spacing.max + (WAVE.spacingLate.max - WAVE.spacing.max) * t,
    };
  }

  /** Build the spawn schedule for a wave: a list of {typeId,row,at,shape}. */
  planWave(wave) {
    const rng = this.planRng ?? this.game.rng;
    const count = Math.max(1, this.countFor(wave));
    const huge = wave % WAVE.flagEvery === 0;
    const final = wave === this.totalWaves;
    const spacing = this.spacingFor(wave, huge);
    const spawns = [];

    if (huge || final) {
      // The flag zombie always leads a huge wave, alone, out front.
      spawns.push({ typeId: "flag", row: rng.int(0, ROWS - 1), at: 0, shape: "flag" });
    }
    const lead = huge || final ? WAVE.flagLead : 0;

    /* ---- 1. choose the beats: the shape of the wave --------------------- */
    const beats = [];
    let used = huge || final ? 1 : 0;
    const programme = rng.shuffle(this.shapePool(wave, huge));
    let pi = 0;
    let guard = 0;
    while (used < count && guard++ < 80) {
      let name = programme[pi % programme.length];
      pi++;
      const shape = SHAPES[name];
      let n = rng.int(shape.size[0], shape.size[1]);
      const room = count - used;
      if (n > room) {
        // Shrink the beat rather than clipping it, so the wave still reads.
        if (room >= shape.size[0]) n = room;
        // A two-zombie remainder is a pincer, not a pair: from wave 2 on, no
        // beat is allowed to name a single lane. Falling back to `pair` here is
        // how an early wave quietly became a cutscene again.
        else if (room === 2) { name = wave <= 1 ? "pair" : "pincer"; n = 2; }
        else { name = "lone"; n = 1; }
      }
      if (SHAPES[name].kind === "mirror") {
        n -= n % 2; // a pincer is always two lanes, so it costs an even count
        if (n < 2) { name = "pair"; n = 2; }
      }
      const beat = this._makeBeat(name, n, rng, wave);
      beats.push(beat);
      used += beat.spawns.length;
    }
    if (!beats.length) beats.push(this._makeBeat("lone", count, rng, wave));

    /* ---- 2. lay the beats out in time ------------------------------------ */
    for (const b of beats) {
      // The offset a beat finishes at is its LAST one in time, not its last in
      // the list: a flank beat queues its front lane first.
      b.span = b.spawns.length ? Math.max(...b.spawns.map((s) => s.rel)) : 0;
    }
    const spanSum = beats.reduce((a, b) => a + b.span, 0);
    const raw = beats.map(() => rng.float(spacing.min, spacing.max));
    const gapSum = raw.reduce((a, g) => a + g, 0);
    const target = huge ? WAVE.hugeWindow : WAVE.spawnWindow;

    let gaps = raw;
    const total = lead + spanSum + gapSum;
    if (total > target) {
      // Close the gaps, but never below the wave's minimum spacing — a wave that
      // overruns its window should run long, not turn into overlapping confetti.
      const need = total - target;
      const slack = raw.reduce((a, g) => a + Math.max(0, g - spacing.min), 0);
      const take = Math.min(need, slack);
      const k = slack > 0 ? 1 - take / slack : 1;
      gaps = raw.map((g) => Math.max(spacing.min, g * k));
    } else if (total < target * 0.4 && beats.length > 1) {
      // Small waves trickle instead of popping: open the gaps up, gently.
      const k = (target * 0.4) / Math.max(0.1, total);
      gaps = raw.map((g) => Math.min(spacing.max * 2.2, g * k));
    }

    let t = lead;
    for (let i = 0; i < beats.length; i++) {
      if (i > 0) t += gaps[i];
      for (const s of beats[i].spawns) spawns.push({ ...s, at: t + s.rel, shape: beats[i].name });
      t += beats[i].span;
    }
    spawns.sort((a, b) => a.at - b.at);
    return spawns;
  }

  /* ---------------------------------------------------------------- */
  /* progress                                                          */
  /* ---------------------------------------------------------------- */

  /** Zombies in the whole level, known from the first frame. */
  get wavePlanTotal() {
    return this._planTotal ?? 0;
  }

  /** Zombies planned so far (spawned or not). Kept for old callers. */
  get plannedCount() {
    return this.totalPlanned || 0;
  }

  /** True progress: monotonic, because zombies are only ever resolved once. */
  get progressTarget() {
    if (!this.wavePlanTotal) return 0;
    return clamp01(this.resolvedTotal / this.wavePlanTotal);
  }

  /** Smoothed 0..1 — the value the progress bar should show. */
  get progress() {
    return this._progressDisplay;
  }

  get currentWaveIsHuge() {
    return this.wave > 0 && this.wave % WAVE.flagEvery === 0;
  }

  /* ---------------------------------------------------------------- */
  /* run                                                               */
  /* ---------------------------------------------------------------- */

  startWave() {
    if (this.state === "spawning" || this.state === "clearing") {
      // A debug jump mid-wave. Retire it so the accounting stays honest.
      this.resolvedTotal += this.resolvedThisWave + this.queue.length;
      this.resolvedThisWave = 0;
      this.queue = [];
    }
    this.wave += 1;
    this.game.waveIndex = this.wave;
    const planned = this.levelPlan?.[this.wave - 1] ?? this.planWave(this.wave);
    this.queue = planned.map((s) => ({ ...s }));
    this.queue.sort((a, b) => a.at - b.at);
    this.totalPlanned += this.queue.length;
    this.waveClock = 0;
    this.clearTimer = 0;
    this.state = "spawning";
    this.spawnedThisWave = 0;
    this.killedThisWave = 0;
    this.resolvedThisWave = 0;
    this.isFinalWave = this.wave === this.totalWaves;
    // The final wave is announced exactly like a flag wave: it leads with the
    // flag zombie and gets the huge banner.
    const huge = this.wave % WAVE.flagEvery === 0 || this.isFinalWave;
    this.game.bus.emit(EV.WAVE_START, {
      wave: this.wave,
      huge,
      final: this.isFinalWave,
      count: this.queue.length,
      lanes: [...new Set(this.queue.map((s) => s.row))].sort((a, b) => a - b),
      total: this.wavePlanTotal,
    });
    if (huge) {
      this.game.bus.emit(EV.WAVE_HUGE, {
        wave: this.wave,
        count: this.queue.length,
        final: this.isFinalWave,
        text: this.isFinalWave ? "THE FINAL WAVE!" : "A HUGE WAVE OF ZOMBIES IS APPROACHING!",
      });
    }
  }

  update(dt) {
    if (this.state === "done" || !this.enabled) return;

    this._tickProgress(dt);
    // A wave that ran out of clock but still had zombies on it is announced the
    // moment the grass is actually empty, not one tick later.
    if (this.state !== "done") this.flushOverdue();

    if (this.state === "idle" || this.state === "intermission") {
      this.timer -= dt;
      if (this.timer <= 0) this.startWave();
      return;
    }

    if (this.state === "spawning") {
      this.waveClock += dt;
      while (this.queue.length && this.queue[0].at <= this.waveClock) {
        const s = this.queue.shift();
        this.game.zombies.spawn(s.typeId, s.row);
        this.spawnedThisWave++;
        this.spawnedTotal++;
      }
      if (!this.queue.length) {
        this.state = "clearing";
        this.clearTimer = 0;
      }
      return;
    }

    if (this.state === "clearing") {
      const left = this.game.zombies.aliveCount ?? 0;
      if (left === 0) {
        this.clearWave();
        return;
      }
      this.clearTimer += dt;
      // The wave's CLOCK is over when its survivors' remaining HP is gone at the
      // damage actually aimed at each lane. When that happens the next wave is
      // released — but THIS wave is not cleared, because a zombie of it is
      // still standing on the grass. A wave is cleared when its zombies are dead.
      // Conflating the two is how a level announces "THE ZOMBIES ARE DEAD" over
      // a lawn with a dozen things still walking on it, and how a final wave can
      // be won with bodies left standing.
      if (this.clearTimer > this.resolveEstimate()) {
        this.overdue.push(this.wave);
        this.releaseNext();
        return;
      }
      if (this.clearTimer > WAVE.clearTimeout) this.forceClear();
      return;
    }

    if (this.state === "settling") {
      // The last wave's clock ran out with survivors left. Nothing more will be
      // released; hold the level until the grass is actually empty (the wave is
      // then genuinely cleared and the win fires) or the backstop ends it.
      if ((this.game.zombies.aliveCount ?? 0) === 0) {
        this.clearWave();
        return;
      }
      this.clearTimer += dt;
      if (this.clearTimer > WAVE.hardTimeout) this.forceClear();
    }
  }

  /**
   * The wave's clock has expired. Release the next one if there is a next one.
   * This is deliberately NOT a clear: the wave stays owed until the lawn is
   * empty, and `flushOverdue` is what eventually announces it.
   */
  releaseNext() {
    if (this.wave >= this.totalWaves) {
      this.state = "settling";
      return;
    }
    this.state = "intermission";
    const nextIsHuge = (this.wave + 1) % WAVE.flagEvery === 0 && this.wave + 1 < this.totalWaves;
    this.timer = WAVE.breather + (nextIsHuge ? WAVE.hugeLeadIn : 0);
  }

  /**
   * Announce any wave whose clock expired before its zombies died, now that the
   * grass is empty. Without this the score and the banner silently disagree
   * with the lawn.
   */
  flushOverdue() {
    if (!this.overdue.length) return;
    if ((this.game.zombies.aliveCount ?? 0) > 0) return;
    for (const wave of this.overdue) {
      this.game.addScore(SCORING.waveClear);
      this.game.bus.emit(EV.WAVE_CLEARED, { wave, late: true });
    }
    this.overdue.length = 0;
  }

  /**
   * Seconds this wave's survivors still need: each lane's remaining HP over the
   * damage actually pointed at that lane, worst lane wins. A Screen Door is
   * charged in full, because it blocks its lane until it is stripped.
   *
   * This is what gives the level a rhythm instead of a sawtooth. A trivial wave
   * on a strong lawn resolves in `resolveMin` and the next wave is nearly on top
   * of it; a heavy wave on a weak lawn runs to `resolveMax`. Clamped at both
   * ends so one undefended zombie cannot add a minute of dead air, and so a
   * well-defended wave does not end in a blink.
   */
  resolveEstimate() {
    const laneDps = new Array(ROWS).fill(0);
    for (const p of this.game.plants?.all?.() ?? []) {
      const def = PLANTS[p.type];
      if (!def?.fireRate || !(def.damage > 0)) continue;
      laneDps[p.row] += (def.damage * (def.shots ?? 1)) / def.fireRate;
    }
    const laneHp = new Array(ROWS).fill(0);
    let totalHp = 0;
    for (const z of this.game.zombies?.zombies ?? []) {
      if (z.dead) continue;
      const hp = Math.max(0, z.hp) + Math.max(0, z.armorHp);
      laneHp[z.row] += hp;
      totalHp += hp;
    }

    // The ceiling grows with how much is actually standing on the lawn. A flat
    // ceiling is what produced a sawtooth: every wave cost exactly
    // `resolveMax` no matter whether it held one zombie or twenty, so the wave
    // SIZE had no influence on the rhythm at all — the level had a period
    // instead of a shape. One lone zombie never deserves 20 seconds of empty
    // grass; a twenty-zombie wave with nothing shooting it does.
    const load = clamp01(totalHp / WAVE.resolveLoadHp);
    const scale = 0.45 + 0.55 * load;
    const max = (this.isFinalWave ? WAVE.finalResolveMax : WAVE.resolveMin + (WAVE.resolveMax - WAVE.resolveMin) * scale);

    let worst = WAVE.resolveMin;
    for (let row = 0; row < ROWS; row++) {
      if (laneHp[row] <= 0) continue;
      const dps = laneDps[row];
      if (dps <= 0) return max; // nothing is shooting this lane; do not wait for it
      worst = Math.max(worst, laneHp[row] / dps);
    }
    return Math.min(max, worst);
  }

  clearWave() {
    // Hard guarantee, not a hope: nothing is announced as cleared and nothing is
    // won while a zombie is still standing on the lawn.
    if ((this.game.zombies.aliveCount ?? 0) > 0) return;
    this.flushOverdue();
    this.game.addScore(SCORING.waveClear);
    this.game.bus.emit(EV.WAVE_CLEARED, { wave: this.wave, late: false });
    this._progressDisplay = Math.max(this._progressDisplay, this.progressTarget);
    this.game.bus.emit(EV.WAVE_PROGRESS, { progress: this._progressDisplay, wave: this.wave });

    if (this.wave >= this.totalWaves) {
      this.state = "done";
      // The bar should be full the moment the level is won, not still gliding.
      this._progressDisplay = 1;
      this.game.bus.emit(EV.WAVE_PROGRESS, { progress: 1, wave: this.wave });
      this.game.win();
      return;
    }
    this.state = "intermission";
    // A flag wave gets a slightly longer, louder lead-in — PvZ lets you brace.
    // The FINAL wave does not: it is the thing you have been bracing for, and a
    // long silence immediately before it is the dead stretch that reads worst.
    const nextIsHuge = (this.wave + 1) % WAVE.flagEvery === 0 && this.wave + 1 < this.totalWaves;
    this.timer = WAVE.breather + (nextIsHuge ? WAVE.hugeLeadIn : 0);
  }

  /** Safety valve. Never reached in a healthy run; guarantees termination. */
  forceClear() {
    const zombies = this.game.zombies?.zombies ?? [];
    for (const z of zombies) {
      if (z.dead) continue;
      if (this._escaped.delete(z)) continue; // already counted as resolved
      if (typeof z.kill === "function") {
        z.kill(); // ZOMBIE_DIED does the counting
        continue;
      }
      z.dead = true;
      this.killedTotal++;
      this.resolvedThisWave++;
      this.resolvedTotal++;
    }
    this.game.bus.emit(EV.MESSAGE, { text: "The last stragglers drop.", key: "hud.msg.lastStragglers" });
    this.clearWave();
  }

  _tickProgress(dt) {
    const target = this.progressTarget;
    if (target === this._progressDisplay) return;
    const k = Math.min(1, dt * WAVE.progressEase);
    this._progressDisplay += (target - this._progressDisplay) * k;
    if (target - this._progressDisplay < 1e-4) this._progressDisplay = target;
    this._progressTimer -= dt;
    if (this._progressTimer <= 0) {
      this._progressTimer = WAVE.progressInterval;
      this.game.bus.emit(EV.WAVE_PROGRESS, { progress: this._progressDisplay, wave: this.wave });
    }
  }
}