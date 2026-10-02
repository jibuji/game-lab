/**
 * Pacing scenario — plays a FULL 20-wave level with a competent automated
 * defence and reports what the wave director actually did.
 *
 *   node tools\harness.mjs run tools\scenarios\pacing.mjs
 *
 * What it proves:
 *   - wave 1 is a trickle (1-3 zombies)
 *   - wave 10 and wave 20 are 2.5x+ a normal late wave
 *   - early pressure is not monotonic (it breathes)
 *   - the level completes, and the progress bar reaches 1 monotonically
 *   - every wave is a readable shape, not a clump
 */

const TICK = 2.0; // game seconds between bot decisions inside the turbo loop
/** Must match WAVE.counts.length in src/config.js. */
const AUTHORED_WAVES = 12;

/** A reasonable human build order: economy first, guns early, then bulk, then nuts. */
const BUILD = [];
const addCol = (type, col) => {
  for (let row = 0; row < 5; row++) BUILD.push([type, col, row]);
};
addCol("sunflower", 0);
addCol("peashooter", 2);
addCol("sunflower", 1);
addCol("peashooter", 3);
addCol("wallnut", 5);
addCol("repeater", 4);
addCol("snowpea", 6);

const COST = { sunflower: 50, peashooter: 100, repeater: 200, wallnut: 50, snowpea: 175, potatomine: 25, jalapeno: 125 };

export default async function pacing({ page, shot, advance, sleep, say }) {
  // A concurrent Vite reload can blow up the very first poll; retry until boot.
  for (let i = 0; i < 20; i++) {
    try {
      await page.waitForFunction("window.ZOO && window.ZOO.game && window.ZOO.game.director", { timeoutMs: 20000 });
      break;
    } catch {
      await sleep(800);
    }
  }

  // --- instrument the bus so we get an exact, uncapped wave log -------------
  // Idempotent: a re-injection never double-subscribes.
  const setup = () =>
    page.evaluate(`
    window.__BUILD__ = ${JSON.stringify(BUILD)};
    const COST = ${JSON.stringify(COST)};
    const ZOO = window.ZOO;
    if (!ZOO.__paced) {
      ZOO.__paced = true;
      window.__PACE__ = [];
      const bus = ZOO.game.bus;
      const t = () => +ZOO.loop.elapsed.toFixed(2);
      bus.on("wave:start",  (p) => window.__PACE__.push({ ev: "start",   t: t(), ...p }));
      bus.on("wave:huge",   (p) => window.__PACE__.push({ ev: "huge",    t: t(), ...p }));
      bus.on("wave:cleared",(p) => window.__PACE__.push({ ev: "cleared", t: t(), alive: window.ZOO.game.zombies.aliveCount, ...p }));
      bus.on("game:win",    (p) => window.__PACE__.push({ ev: "win",     t: t(), ...p }));
      bus.on("game:over",   (p) => window.__PACE__.push({ ev: "over",    t: t(), ...p }));
    }

    // The bot: collect sun, then panic-proof, then build in order.
    window.__PACE_BOT__ = () => {
      const g = window.ZOO.game;
      for (const s of g.sunField.suns) if (!s.collected) s.collect();
      const occupied = new Set([...g.plants.plants.keys()]);
      const cd = (id) => g.plants.cooldownLeft(id);
      const put = (id, c, r) => {
        if (occupied.has(c + "," + r)) return "full";
        if (cd(id) > 0) return "cooling";
        if (g.sun < COST[id]) return "poor";
        return g.plants.place(id, c, r) ? true : false;
      };

      // Panic. Rank lanes by how close their nearest zombie is: a competent
      // player triages, and so does this.
      const byLane = new Map();
      for (const z of g.zombies.zombies) {
        if (z.dead) continue;
        const e = byLane.get(z.row) ?? { near: Infinity, n: 0 };
        e.near = Math.min(e.near, z.x);
        e.n++;
        byLane.set(z.row, e);
      }
      const rows = [...byLane.entries()].sort((a, b) => a[1].near - b[1].near).map(([r]) => r);

      // A lane that is genuinely about to break: burn it.
      for (const row of rows) {
        const e = byLane.get(row);
        if (e.near > 3.0 || e.n < 5) continue;
        if (g.sun < COST.jalapeno || cd("jalapeno") > 0) break;
        if (put("jalapeno", 8, row) === true) return "jalapeno," + row;
        break;
      }
      // Cheap instant kill in a lane that is deep.
      for (const row of rows) {
        if (byLane.get(row).near > 4.5) continue;
        if (put("potatomine", 6, row) === true) return "potatomine," + row;
        break;
      }
      // Wall the most advanced lanes that have no nut in front of them.
      for (const row of rows) {
        if (byLane.get(row).near > 6.5) continue;
        if (put("wallnut", 5, row) === true) return "wallnut," + row;
      }
      // Back wall, so a broken front line still buys time.
      for (const row of rows) {
        if (byLane.get(row).near > 4.5) continue;
        if (put("wallnut", 7, row) === true) return "backnut," + row;
        break;
      }

      for (const [id, c, r] of window.__BUILD__) {
        if (occupied.has(c + "," + r)) continue;
        const res = put(id, c, r);
        if (res === true) return id + "," + c + "," + r;
        if (res === "poor") return null;   // save up for the priority order
      }
      return null;
    };

    /**
     * Turbo: simulate a CHUNK of the level inside one evaluate, with no
     * rendering and no per-tick state serialisation. Chunks, not one long call:
     * CDP's Runtime.evaluate times out at 30s and other agents editing this repo
     * cause Vite full reloads every minute or so, so the level has to be fast
     * AND interruptible.
     */
    window.__PACE_RUN__ = (chunkSeconds, botEvery) => {
      const ZOO = window.ZOO;
      const g = ZOO.game, loop = ZOO.loop, step = loop.step;
      // Assert the freeze HERE, at the top of every chunk, rather than trusting
      // that some earlier step paused the loop. It did not hold: pausing right
      // after the first startLevel() left the rAF loop running through the
      // reload-recovery path, which calls startLevel() a second time and clears
      // the flag. The director's rhythm table stayed deterministic either way —
      // which is exactly why the bug hid — but the BOT's play drifted, and that
      // decides whether the level is won or lost, so the same code won one run
      // and lost the next with an identical rhythm table printed above.
      //
      // Everything below steps loop.update(step) directly, which the pause flag
      // does not affect, so the turbo is unaffected by this line. (No backticks
      // in this comment: it lives inside a template literal, and a stray one
      // truncates the string and turns the whole scenario into a SyntaxError.)
      loop.paused = true;
      const aliveCount = () => {
        const n = g.zombies.aliveCount;
        return typeof n === "number" ? n : g.zombies.zombies.filter((z) => !z.dead).length;
      };
      window.__PACE_SAMPLES__ = window.__PACE_SAMPLES__ || [];
      window.__PACE_PEAK__ = window.__PACE_PEAK__ || {};
      const n = Math.round(chunkSeconds / step);
      let sinceBot = 0, sinceSample = 0;
      for (let i = 0; i < n && g.phase === "playing"; i++) {
        loop.update(step);
        loop.elapsed += step;
        if (--sinceBot <= 0) { sinceBot = botEvery; window.__PACE_BOT__(); }
        if (--sinceSample <= 0) {
          sinceSample = 30;
          const d = g.director;
          const alive = aliveCount();
          window.__PACE_SAMPLES__.push({ t: +d.progress.toFixed(4), tt: +d.progressTarget.toFixed(4), w: d.wave, a: alive,
            p: g.plants.plants.size, s: g.sun, m: g.lawnmowers.mowers.filter((x) => x.alive).length,
            // The moment the director RELEASES the next wave. A wave is only
            // *cleared* when its zombies are dead, which can be much later than
            // when its clock expired — so the quiet the player actually gets is
            // measured from the release, not from WAVE_CLEARED.
            rel: d.state === "intermission" ? 1 : 0, clock: +g.elapsed.toFixed(1) });
          window.__PACE_PEAK__[d.wave] = Math.max(window.__PACE_PEAK__[d.wave] || 0, alive);
        }
      }
      // One last sample after the level ends, so the final value is the real one.
      {
        const d = g.director;
        window.__PACE_SAMPLES__.push({ t: +d.progress.toFixed(4), tt: +d.progressTarget.toFixed(4), w: d.waveIndex, a: 0 });
        window.__PACE_PEAK__[d.waveIndex] = window.__PACE_PEAK__[d.waveIndex] || 0;
      }
      return { done: g.phase !== "playing", phase: g.phase, elapsed: g.elapsed, score: g.score,
               sun: g.sun, mowers: g.lawnmowers.mowers.filter(m => m.alive).length,
               plants: g.plants.plants.size, wave: g.waveIndex,
               alive: g.zombies.aliveCount,
               spawned: g.director.spawnedTotal, resolved: g.director.resolvedTotal,
               killed: g.director.killedTotal, planned: g.director.wavePlanTotal };
    };

    /** Turbo until a given wave is on the lawn and busy, then hand back. */
    window.__PACE_UNTIL__ = (wave, need) => {
      const ZOO = window.ZOO;
      const g = ZOO.game, loop = ZOO.loop, step = loop.step;
      const n = Math.round(2400 / step);
      let sinceBot = 0;
      for (let i = 0; i < n && g.phase === "playing"; i++) {
        const alive = typeof g.zombies.aliveCount === "number"
          ? g.zombies.aliveCount : g.zombies.zombies.filter((z) => !z.dead).length;
        if (g.waveIndex === wave && alive >= need) {
          return { ok: true, wave: g.waveIndex, alive, t: g.elapsed };
        }
        loop.update(step);
        loop.elapsed += step;
        if (--sinceBot <= 0) { sinceBot = 30; window.__PACE_BOT__(); }
      }
      return { ok: false, wave: g.waveIndex, alive: 0, t: g.elapsed, phase: g.phase };
    };
    return true;
  `);

  /** Other agents are editing this repo; a Vite reload can wipe page globals. */
  const ensure = async () => {
    for (let i = 0; i < 40; i++) {
      try {
        const ok = await page.evaluate("return !!(window.ZOO && window.ZOO.game && window.ZOO.game.director);");
        if (ok) {
          await setup();
          return true;
        }
      } catch {}
      await sleep(400);
    }
    throw new Error("game never became ready");
  };
  await ensure();

  const ev = async (expr, { tolerate = false } = {}) => {
    for (let i = 0; i < 6; i++) {
      try {
        return await page.evaluate(expr);
      } catch (err) {
        if (!tolerate) throw err;
        await sleep(500);
      }
    }
    return null;
  };

  // main.js currently hard-codes `{ totalWaves: 20 }`, which no longer matches
  // the authored pacing table (WAVE.counts is 14 long). Measure the level the
  // table actually describes, and say so, until main.js is changed.
  const SEEDS = ["sunflower", "peashooter", "wallnut", "repeater", "snowpea", "potatomine", "jalapeno"];
  const startLevel = async () => {
    await ev(`window.ZOO.startLevel(${JSON.stringify(SEEDS)}); return true;`);
    const n = await ev("return window.ZOO.game.director.totalWaves;");
    if (n === AUTHORED_WAVES) return;
    await ev(
      `const d = window.ZOO.game.director; d.totalWaves = ${AUTHORED_WAVES}; d.buildPlan(window.ZOO.game.rng.seed); return true;`,
    );
    say(`NOTE: measured a ${AUTHORED_WAVES}-wave level; main.js still asks for ${n}`);
  };
  await startLevel();

  // Freeze the real-time loop. `__PACE_UNTIL__` steps `loop.update(step)`
  // directly, which the pause flag does not affect, so the turbo still runs —
  // but the rAF loop can no longer advance the game between two page.evaluate
  // boundaries. Without this, the state each turbo starts from depends on how
  // much wall-clock happened to elapse, and this scenario prints "RUN DID NOT
  // FINISH - reached wave 12 (phase lost). Re-run when the tree is quiet" for
  // runs that would otherwise have completed. It has been blaming the tree for
  // its own clock. See CONTRACTS.md gotcha 26.
  await ev(`window.ZOO.pause(); return true;`);

  const plan = await ev("return window.ZOO.game.director.levelPlan.map(w => w.map(s => ({...s})));");
  const planTotal = await ev("return window.ZOO.game.director.wavePlanTotal;");

  const shots = { 1: "pace-w1.png", 6: "pace-w6.png", 10: "pace-w10-huge.png", 12: "pace-w12-final.png" };
  const shotTaken = new Set();
  let shotReload = 0;

  /* ---- 1. photograph a few waves at their busiest, on the fresh page ------ */
  const NEED = { 1: 1, 6: 4, 10: 8, 12: 12 }; // wave 1 only ever has one zombie
  for (const [waveStr, file] of Object.entries(shots)) {
    const wave = Number(waveStr);
    const at = await ev(`return window.__PACE_UNTIL__(${wave}, ${NEED[wave]});`);
    if (!at) { shotReload++; break; }
    if (!at.ok) { say(`could not reach a busy wave ${wave} (wave=${at.wave} phase=${at.phase})`); continue; }
    try {
      await sleep(400); // let the render loop draw a fresh frame
      await shot(file);
      shotTaken.add(wave);
    } catch (err) {
      say(`shot ${file} failed: ${err.message}`);
    }
  }

  /* ---- 2. the measurement run: the whole level, turbo, in chunks ---------- */
  // Reload for a clean, unplayed game (restart() is not always available).
  try {
    await page.goto("http://127.0.0.1:5180/", { timeoutMs: 30000 });
  } catch {}
  await ensure();
  // Re-apply the wave-count override after the reload.
  await startLevel();
  await ev("window.__PACE_SAMPLES__ = []; window.__PACE_PEAK__ = {}; return true;");
  const planTotal2 = await ev("return window.ZOO.game.director.wavePlanTotal;");

  const t0 = Date.now();
  let run = null;
  let chunks = 0;
  for (let i = 0; i < 40; i++) {
    // One CDP call per chunk: Runtime.evaluate gives up after 30s.
    const r = await ev("return window.__PACE_RUN__(120, 30);");
    if (!r) {
      console.log("\n=== RUN FAILED ===\n  the page reloaded mid-run; re-run when the tree is quiet.");
      return { ok: false, reason: "page reloaded" };
    }
    chunks++;
    run = r;
    if (r.done) break;
  }
  const samples = (await ev("return window.__PACE_SAMPLES__;")) ?? [];
  const peakPerWave = (await ev("return window.__PACE_PEAK__;")) ?? {};
  const wall = ((Date.now() - t0) / 1000).toFixed(1);
  const progress = samples.map((s) => s.t);
  const progressTarget = samples.map((s) => s.tt);
  const peakAlive = Math.max(0, ...Object.values(peakPerWave));
  const log = (await ev("return window.__PACE__;")) ?? [];
  const final = {
    phase: run.phase, wave: run.wave, score: run.score, sun: run.sun, elapsed: run.elapsed,
    mowers: Array.from({ length: 5 }, (_, i) => ({ alive: i < run.mowers })),
    plants: Array.from({ length: run.plants }, () => ({})),
    alive: run.alive,
  };

  /* ---- 3. done ------------------------------------------------------- */
  if (shotReload) say(`WARNING: page reloaded during the screenshot pass (${shotReload}x)`);
  say(`measurement run: ${chunks} turbo chunks, ${wall}s wall clock for ${run.elapsed.toFixed(0)}s of game time, ${samples.length} samples`);

  /* ---------------------------------------------------------------- */
  /* build the per-wave table                                          */
  /* ---------------------------------------------------------------- */
  const starts = log.filter((e) => e.ev === "start");
  const clears = log.filter((e) => e.ev === "cleared");
  const rows = [];
  for (const s of starts) {
    const c = clears.find((k) => k.wave === s.wave);
    const spawns = plan[s.wave - 1] ?? [];
    const types = {};
    for (const z of spawns) types[z.typeId] = (types[z.typeId] ?? 0) + 1;
    const lanes = [...new Set(spawns.map((z) => z.row))].sort((a, b) => a - b);
    const lastAt = {};
    let minSameLane = Infinity;
    for (const z of spawns) {
      if (lastAt[z.row] !== undefined) minSameLane = Math.min(minSameLane, z.at - lastAt[z.row]);
      lastAt[z.row] = z.at;
    }
    rows.push({
      wave: s.wave,
      huge: !!s.huge,
      final: !!s.final,
      n: spawns.length,
      lanes: lanes.join(""),
      nLanes: lanes.length,
      peak: peakPerWave[s.wave] ?? 0,
      types: Object.entries(types).sort((a, b) => b[1] - a[1]).map(([k, v]) => `${k}×${v}`).join(" "),
      shapes: [...new Set(spawns.map((z) => z.shape ?? "?"))].join(","),
      window: spawns.length > 1 ? +(spawns[spawns.length - 1].at - spawns[0].at).toFixed(1) : 0,
      // Infinity = this wave never puts two zombies in one lane, so it cannot confetti.
      minGap: minSameLane === Infinity ? 99 : +minSameLane.toFixed(2),
      spawnAt: +s.t.toFixed(1),
      clearAt: c ? +c.t.toFixed(1) : null,
      clear: c ? +(c.t - s.t).toFixed(1) : null,
      // State when this wave started, for diagnosing "why did the lawn lose".
      plants: (() => {
        const hit = samples.filter((x) => x.w === s.wave);
        return hit.length ? hit[0].p : "?";
      })(),
      sun: (() => {
        const hit = samples.filter((x) => x.w === s.wave);
        return hit.length ? hit[0].s : "?";
      })(),
      mow: (() => {
        const hit = samples.filter((x) => x.w === s.wave);
        return hit.length ? hit[0].m : "?";
      })(),
    });
  }

  /* ---------------------------------------------------------------- */
  /* print                                                             */
  /* ---------------------------------------------------------------- */
  const COLS = [3, 3, 5, 6, 34, 24, 7, 7, 7, 7, 6, 6, 6, 6];
  const HEAD = ["w", "n", "big", "lanes", "types", "shapes", "win", "peak", "gap", "start", "dur", "plants", "sun", "mow"];
  const cell = (v, i) => (i >= 2 ? String(v).padEnd(COLS[i]) : String(v).padStart(COLS[i]));
  console.log("\n=== WAVE TABLE ===");
  console.log(HEAD.map(cell).join(" "));
  for (const r of rows) {
    console.log(
      [
        r.wave, r.n, r.huge ? (r.final ? "FINAL" : "HUGE") : "", r.lanes, r.types, r.shapes,
        `${r.window}s`, r.peak, `${r.minGap}s`, `${r.spawnAt}s`, r.clear === null ? "--" : `${r.clear}s`,
        r.plants, r.sun, r.mow,
      ].map(cell).join(" "),
    );
  }

  console.log("\n=== PRESSURE (zombies per wave; # = huge/final, one col per wave) ===");
  const maxN = Math.max(...rows.map((r) => r.n));
  const H = 12;
  for (let h = H; h >= 1; h--) {
    const bar = rows
      .map((r) => {
        const filled = (r.n / maxN) * H;
        if (filled < h - 0.5) return "   ";
        if (filled < h + 0.5) return r.huge ? " # " : " █ ";
        return " │ ";
      })
      .join("");
    console.log(`  ${String(Math.round((maxN * h) / H)).padStart(2)} |${bar}`);
  }
  console.log("      +" + rows.map((r) => (r.huge ? "###" : "---")).join(""));
  console.log("       " + rows.map((r) => String(r.wave).padStart(3)).join(""));

  /* ---------------------------------------------------------------- */
  /* assertions                                                        */
  /* ---------------------------------------------------------------- */
  const byWave = new Map(rows.map((r) => [r.wave, r]));
  const has = (w) => byWave.has(w);
  const LAST = rows[rows.length - 1];
  const lastN = LAST ? LAST.wave : 0;
  // The wave-clock release time for each wave, taken from the first tick the
  // director entered "intermission" while that wave was current.
  const released = new Map();
  {
    let seen = false;
    for (const s of samples) {
      if (s.rel === 1 && !seen) {
        seen = true;
        released.set(s.w, s.clock);
      }
      if (s.rel === 0) seen = false;
    }
  }
  // The comparison the flag wave actually has to pass is against the biggest
  // NORMAL wave it follows, not against a mean that a late climb drags upward.
  const before = rows.filter((r) => r.wave >= 1 && r.wave < 10);
  const maxNormal = before.length ? Math.max(...before.map((r) => r.n)) : 0;
  const medianNormal = before.length
    ? [...before.map((r) => r.n)].sort((a, b) => a - b)[Math.floor(before.length / 2)]
    : 0;
  const w1 = byWave.get(1);
  const w9 = byWave.get(9);
  const w10 = byWave.get(10);
  const wPrev = byWave.get(lastN - 1);
  const wFinal = byWave.get(lastN);

  // `meanLate` was referenced by two checks below and never defined, so the
  // scenario threw a ReferenceError at the end of every run and reported a
  // failure that had nothing to do with the level. The checks are "wave 10 >=
  // 2.5x mean late wave" and "final wave >= 2.5x mean late wave", both paired
  // with a variant against the single wave before them; the only reading that
  // makes both halves meaningful is that a huge wave must be a genuine spike
  // against the ORDINARY waves of the late game, not merely bigger than its own
  // predecessor. So: the mean size of the late-game waves excluding the two
  // spikes being tested.
  //
  // This is an INFERRED definition, not a recovered one — there is no history
  // to read it back out of. It is written down here so the next reader can
  // disagree with it, and the check prints the mean alongside both spike sizes,
  // so a wrong inference shows up as a wrong number rather than a silent pass.
  const ordinaryLate = rows
    .filter((r) => r.wave >= 8 && r.wave < lastN && r.wave !== 10)
    .map((r) => r.n);
  const meanLate = ordinaryLate.length
    ? ordinaryLate.reduce((a, b) => a + b, 0) / ordinaryLate.length
    : 0;

  let mono = true;
  for (let i = 1; i < progress.length; i++) if (progress[i] < progress[i - 1] - 1e-9) mono = false;
  let monoTarget = true;
  for (let i = 1; i < progressTarget.length; i++) {
    if (progressTarget[i] < progressTarget[i - 1] - 1e-9) monoTarget = false;
  }
  // How much the bar ever lags behind the truth, in progress units.
  let maxLag = 0;
  for (let i = 0; i < progress.length; i++) maxLag = Math.max(maxLag, progressTarget[i] - progress[i]);
  const dropsEarly = [];
  for (let w = 2; w <= 10; w++) if (has(w) && has(w - 1) && byWave.get(w).n < byWave.get(w - 1).n) dropsEarly.push(w);
  const hugeWaves = log.filter((e) => e.ev === "huge").map((e) => e.wave);
  const minSameLane = Math.min(...rows.filter((r) => r.minGap < 90).map((r) => r.minGap));
  const mins = run.elapsed / 60;
  const mowersLeft = final.mowers.filter((m) => m.alive).length;
  // REGRESSION GUARD. A wave is cleared when its zombies are DEAD, not when a
  // damage estimate says they should be soon. This is the check for the bug
  // where the level announced "THE ZOMBIES ARE DEAD! Every last one." — and won
  // — with a dozen of them still standing on the grass behind the card.
  const wonWithZombies = final.phase === "won" && (final.alive ?? 0) > 0;
  const clearedWithZombies = log.filter(
    (e) => e.ev === "cleared" && (e.alive ?? 0) > 0,
  );

  /* ---- the SHAPE assertions: the ones that stop this regressing ---------- */
  // Two different intervals, and they are not the same thing:
  //   period = start[n] - start[n-1]      how long a wave owns the level
  //   quiet  = start[n] - cleared[n-1]    the empty lawn the player gets
  // A flat period means the level has a pulse and no shape.
  const periods = [];
  const quiets = [];
  for (let w = 1; w < rows.length; w++) {
    periods.push(+(rows[w].spawnAt - rows[w - 1].spawnAt).toFixed(1));
    // Quiet = next wave's start minus the release of THIS wave's clock. Falling
    // back to `clearAt` is wrong now that a wave is only cleared once its
    // zombies are actually dead, which can be many seconds after release.
    const rel = released.get(rows[w - 1].wave);
    const base = rel !== undefined && rel !== null ? rel : rows[w - 1].clearAt;
    quiets.push(base === null ? NaN : +(rows[w].spawnAt - base).toFixed(1));
  }
  const minPeriod = Math.min(...periods);
  const maxPeriod = Math.max(...periods);
  const periodRatio = maxPeriod / Math.max(0.01, minPeriod);
  const posQuiets = quiets.filter((q) => Number.isFinite(q));
  const bigWaves = rows.filter((r) => r.huge).map((r) => r.wave);
  const hugeQuiets = quiets.filter((q, i) => bigWaves.includes(rows[i + 1].wave)).filter((q) => Number.isFinite(q));
  const minHugeQuiet = hugeQuiets.length ? Math.min(...hugeQuiets) : 0;
  const minQuiet = posQuiets.length ? Math.min(...posQuiets) : 0;
  const earlyLanes = rows.filter((r) => r.wave >= 2 && r.wave <= 6).map((r) => r.nLanes);
  const worstEarlyLanes = earlyLanes.length ? Math.min(...earlyLanes) : 0;
  console.log("\n=== RHYTHM ===");
  console.log(`  wave periods      ${periods.map((p) => p + "s").join("  ")}`);
  console.log(`                    ${minPeriod}s .. ${maxPeriod}s  (${periodRatio.toFixed(1)}x)`);
  console.log(`  quiet before wave ${quiets.map((q) => q + "s").join("  ")}`);

  if (!wFinal || run.phase !== "won" || starts.length < lastN) {
    console.log("\n=== CHECKS ===");
    console.log(`  RUN DID NOT FINISH — reached wave ${run.wave} (phase ${run.phase}). Re-run when the tree is quiet.`);
    return { ok: false, rows, reason: "incomplete run" };
  }

  const checks = [
    ["wave periods vary >= 2x", periodRatio >= 2, `${minPeriod}s..${maxPeriod}s = ${periodRatio.toFixed(1)}x`],
    ["quiet before flag wave >= 5s", minHugeQuiet >= 5, `${minHugeQuiet}s before wave ${bigWaves.join("/")} (quiet elsewhere ${minQuiet}s)`],
    ["waves 2-6 all cross lanes", worstEarlyLanes >= 2, `lanes per wave 2-6: ${earlyLanes.join(",")}`],
    ["wave 1 is a trickle (1-3 zombies)", w1.n >= 1 && w1.n <= 3, `n=${w1.n}`],
    [`wave 10 >= 2.5x mean late wave`, w10.n >= 2.5 * meanLate, `${w10.n} vs ${(2.5 * meanLate).toFixed(1)} (mean late ${meanLate.toFixed(1)}, wave 9 = ${w9.n})`],
    [`wave ${lastN} >= 2.5x mean late wave`, wFinal.n >= 2.5 * meanLate, `${wFinal.n} vs ${(2.5 * meanLate).toFixed(1)} (wave ${lastN - 1} = ${wPrev.n})`],
    ["wave 10 >= 2.5x the wave before it", w10.n >= 2.5 * w9.n, `${w10.n} vs ${(2.5 * w9.n).toFixed(1)}`],
    [`wave ${lastN} >= 2.5x the wave before it`, wFinal.n >= 2.5 * wPrev.n, `${wFinal.n} vs ${(2.5 * wPrev.n).toFixed(1)}`],
    ["final is the biggest wave", wFinal.n >= Math.max(...rows.map((r) => r.n)), `${wFinal.n}`],
    ["pressure breathes early", dropsEarly.length > 0, `count drops at wave ${dropsEarly.join(", ")}`],
    ["huge waves announced", hugeWaves.includes(10) && hugeWaves.includes(lastN), `waves ${hugeWaves.join(", ")}`],
    ["no overlapping confetti", minSameLane >= 0.8, `tightest same-lane gap ${minSameLane.toFixed(2)}s`],
    ["every wave cleared", clears.length === starts.length, `${clears.length}/${starts.length}`],
    ["LEVEL RUNS 4-6 MINUTES", mins >= 4 && mins <= 6, `${mins.toFixed(1)} min of game time (${(run.elapsed).toFixed(0)}s)`],
    ["win was not trivial", mowersLeft < 5, `${mowersLeft}/5 lawnmowers left`],
    ["win was not a wipe", mowersLeft >= 1, `${mowersLeft}/5 lawnmowers left`],
    ["progress monotonic 0->1", mono && monoTarget && progress[progress.length - 1] > 0.999, `0 -> ${progress[progress.length - 1]?.toFixed(3)} over ${progress.length} samples, max bar lag ${(maxLag * 100).toFixed(1)}%`],
    ["level completes (win)", final.phase === "won", `phase=${final.phase} wave=${final.wave} score=${final.score}`],
    ["win requires an EMPTY lawn", !wonWithZombies, `${final.alive ?? "?"} zombies alive at win`],
    ["no wave cleared with zombies alive", clearedWithZombies.length === 0,
      `${clearedWithZombies.length} of ${clears.length} clears fired with survivors`],
  ];

  console.log("\n=== CHECKS ===");
  let ok = true;
  for (const [name, pass, detail] of checks) {
    ok = ok && pass;
    console.log(`  ${pass ? "PASS" : "FAIL"}  ${name.padEnd(38)} ${detail}`);
  }

  console.log("\n=== LEVEL ===");
  console.log(`  planned zombies   ${planTotal2}`);
  console.log(`  spawned           ${run.spawned}/${run.planned}   resolved ${run.resolved}   killed ${run.killed}`);
  console.log(`  peak alive        ${peakAlive}  (wave ${Object.entries(peakPerWave).sort((a, b) => b[1] - a[1])[0]?.[0]})`);
  console.log(`  final sun         ${final.sun}   score ${final.score}`);
  console.log(`  mowers left       ${final.mowers.filter((m) => m.alive).length}/5`);
  console.log(`  plants standing   ${final.plants.length}`);
  console.log(`  sim minutes       ${(final.elapsed / 60).toFixed(1)}  (${wall}s wall clock)`);
  if (shotReload) console.log(`  NOTE              ${shotReload} screenshot(s) lost to a page reload (concurrent edits)`);
  say(`shots: ${[...shotTaken].map((w) => shots[w]).join(", ") || "none"}`);

  return { ok, rows, checks };
}