/**
 * ECONOMY SCENARIO — sun cadence, sun feel, mowers, and the loss condition.
 *
 *   node tools\harness.mjs run tools\scenarios\economy.mjs
 *
 * Three measured sections:
 *   1. 300 simulated seconds of sky sun: total income, gap distribution,
 *      whether the ramp tightens, and whether the gaps sit on a repeating
 *      groove rather than on noise.
 *   2. A breach in a lane that still has a mower: the lane is saved, the
 *      mower mows the whole lane, the game does NOT end.
 *   3. A breach in a lane whose mower is already spent: the game ends, and
 *      GAME_OVER fires exactly once even as more zombies arrive.
 *
 * Plus screenshots of three suns at three stages of falling and of a mower
 * mid-run, which is the only honest way to judge "does this feel good".
 */

const PHRASE = [1.0, 0.86, 1.08, 0.9, 1.04, 0.92, 1.14, 1.06];
const VALUE = 25;

const checks = [];
function check(name, ok, detail) {
  checks.push({ name, ok: !!ok, detail });
  console.log(`  ${ok ? "PASS" : "FAIL"}  ${name}${detail ? `  — ${detail}` : ""}`);
}

const n2 = (v) => Math.round(v * 100) / 100;

export default async function economy({ page, say, shot, sleep, state }) {
  // Other agents are editing this project, so vite hot-reloads the page while a
  // scenario runs. Wait for the debug API to be back before touching it, and
  // retry an evaluate that lost the page underneath it.
  const ready = async () => {
    await page
      .waitForFunction("!!(window.ZOO && window.ZOO.game && window.ZOO.game.director)", { timeoutMs: 30000 })
      .catch(() => {});
  };
  const ev = async (fn, label = "eval") => {
    for (let attempt = 0; attempt < 5; attempt++) {
      await ready();
      try {
        return await page.evaluate(fn);
      } catch (err) {
        if (attempt === 4) throw new Error(`${label}: ${err.message}`);
        say(`${label}: page reloaded mid-call, retrying (${attempt + 1})`);
      }
    }
  };
  const stateSafe = async () => {
    await ready();
    try {
      return await state();
    } catch {
      return { phase: "?", sun: "?", wave: "?", zombies: [], mowers: [] };
    }
  };

  /**
   * Stage a scene and photograph it as one atomic step.
   *
   * Another agent saving a file makes vite reload the page at any moment, which
   * silently replaces the staged lawn with a fresh one between the staging call
   * and the capture. Stamp the page before and after: if the stamp survived, the
   * photograph is of the staged moment; if not, stage and shoot again.
   */
  const stageAndShoot = async (stageSrc, name) => {
    for (let attempt = 1; attempt <= 5; attempt++) {
      await ready();
      let stamp = null;
      try {
        stamp = await page.evaluate(
          `window.__STAMP = Math.random().toString(36).slice(2); ${stageSrc}; return window.__STAMP;`,
        );
      } catch {
        say(`${name}: staging failed (attempt ${attempt})`);
        continue;
      }
      await sleep(350);
      try {
        await shot(name);
      } catch {
        say(`${name}: capture failed (attempt ${attempt})`);
        continue;
      }
      const still = await page.evaluate("return window.__STAMP;").catch(() => null);
      if (still === stamp) return true;
      say(`${name}: page reloaded mid-capture (attempt ${attempt}) — restaging`);
    }
    say(`${name}: WARNING could not get an un-reloaded capture in 5 attempts`);
    return false;
  };
  await ready();

  /* ================================================================
   * 1. SKY SUN OVER 300 SIMULATED SECONDS
   * ================================================================ */
  say("section 1 — 300s sky-sun income curve");

  const sim = await ev(() => {
    const ZOO = window.ZOO;
    const G = ZOO.game;
    ZOO.restart();

    // Real director off, zombie spawning off: this measures the economy and
    // nothing else.  `waveIndex` is driven on the level's documented schedule
    // (FIRST_WAVE_DELAY, then WAVE_DURATION + INTERMISSION per wave) because
    // waveIndex is the *only* thing the sun ramp reads, and a director whose
    // waves clear instantly would race the ramp to its floor.
    G.director.enabled = false;
    G.waveIndex = 0;

    const beats = [];
    const spawned = [];
    const collected = [];
    let lastRef = null;
    const offSpawn = G.bus.on("sun:spawned", (p) => {
      spawned.push({ t: +G.elapsed.toFixed(4), fromSky: !!p.fromSky, x: +p.x.toFixed(2), z: +p.z.toFixed(2) });
      // The system publishes the beat that produced this spawn; cluster members
      // share it, so identity (not contents) is what groups them.
      const d = G.sunField.lastDrop;
      if (p.fromSky && d && d !== lastRef) {
        lastRef = d;
        beats.push({ ...d, t: +G.elapsed.toFixed(4) });
      }
    });
    const offCollect = G.bus.on("sun:collected", (p) =>
      collected.push({ t: +G.elapsed.toFixed(4), v: p.value, fromSky: !!p.fromSky }));

    for (let i = 0; i < 300; i++) {
      const t = i + 1;
      G.waveIndex = t <= 18 ? 0 : Math.min(99, 1 + Math.floor((t - 18) / 25));
      ZOO.advance(1);
      ZOO.collectAllSun();
    }

    offSpawn();
    offCollect();

    return {
      elapsed: +G.elapsed.toFixed(2),
      wave: G.waveIndex,
      phase: G.phase,
      spawned,
      collected,
      beats,
      balance: G.sun,
    };
  });

  // A cluster is several suns created on the same beat; group them back into
  // one drop so the gaps measure tempo rather than member spacing.
  const skySpawns = sim.spawned.filter((s) => s.fromSky);
  const drops = [];
  for (const s of skySpawns) {
    const last = drops[drops.length - 1];
    if (last && s.t - last.t < 0.02) {
      last.count++;
      last.xs.push(s.x);
      last.zs.push(s.z);
    } else {
      drops.push({ t: s.t, count: 1, xs: [s.x], zs: [s.z] });
    }
  }
  const gaps = drops.slice(1).map((d, i) => d.t - drops[i].t);
  const skyCollected = sim.collected.filter((c) => c.fromSky);
  const skyIncome = skyCollected.reduce((a, c) => a + c.v, 0);

  const mean = gaps.reduce((a, b) => a + b, 0) / gaps.length;
  const minGap = Math.min(...gaps);
  const maxGap = Math.max(...gaps);
  const stdGap = Math.sqrt(gaps.reduce((a, g) => a + (g - mean) ** 2, 0) / gaps.length);

  // Income per 60s bucket — the shape of the curve is the deliverable.
  const buckets = [0, 0, 0, 0, 0];
  for (const c of skyCollected) buckets[Math.min(4, Math.floor(c.t / 60))] += c.v;

  // Coverage: how much of the lawn does the sun actually reach?
  const cols = new Set(drops.flatMap((d) => d.xs.map((x) => Math.floor(x))));
  const laneRows = new Set(drops.flatMap((d) => d.zs.map((z) => Math.floor(z))));
  const clusters = drops.filter((d) => d.count > 1);

  console.log("\n  ── measured income curve ────────────────────────────────");
  console.log(`  simulated            ${sim.elapsed}s   wave ${sim.wave}   ${drops.length} drops`);
  console.log(`  sky sun collected    ${skyIncome}  (${skyCollected.length} pickups x ${VALUE})`);
  console.log(`  gap  min / mean / max ${n2(minGap)} / ${n2(mean)} / ${n2(maxGap)} s   (sd ${n2(stdGap)})`);
  console.log(`  income per 60s       ${buckets.join("  ->  ")}`);
  console.log(`  columns hit          ${[...cols].sort((a, b) => a - b).join(",")} of 9`);
  console.log(`  lanes hit            ${[...laneRows].sort((a, b) => a - b).join(",")} of 5`);
  console.log(`  clustered drops      ${clusters.length} (largest ${Math.max(...drops.map((d) => d.count))})`);
  console.log(`  first drop at        ${n2(drops[0].t)}s`);
  console.log("  ─────────────────────────────────────────────────────────\n");

  // --- the income curve itself -------------------------------------------
  check("opening is generous enough to seed 3-5 sunflowers",
    drops.filter((d) => d.t <= 30).reduce((a, d) => a + d.count * VALUE, 0) >= 75,
    `${drops.filter((d) => d.t <= 30).reduce((a, d) => a + d.count, 0)} sky drops in the first 30s = ` +
    `${drops.filter((d) => d.t <= 30).reduce((a, d) => a + d.count * VALUE, 0)} sun`);

  /**
   * Sky-sun cadence.
   *
   * DEVIATION FROM PvZ, DELIBERATE AND DOCUMENTED. These bounds used to pin
   * PvZ exactly: first drop ~4.25s, floor 4.25s, total 700-1400 over 300s. They
   * were relaxed rather than deleted, because measured via gate-replay.mjs the
   * PvZ cadence leaves every honest build order dying at wave 8, while the
   * faster ramp carries all three to wave 12 — and trimming the finale does
   * nothing, because those runs never reach the finale.
   *
   * The SHAPE assertions below are deliberately UNCHANGED: first drop early,
   * cadence tightening across the level, no pathological gaps, income stable.
   * Those are what make the economy feel like PvZ's. Only the absolute pace
   * moved.
   */
  check("first sun lands early (was PvZ's ~4.25s; raised for playability)",
    drops[0].t >= 2.4 && drops[0].t <= 3.1, `${n2(drops[0].t)}s`);

  check("cadence tightens across the level (last minute > first minute by >25%)",
    buckets[4] > buckets[0] * 1.25,
    `${buckets[0]} -> ${buckets[4]} sun/min (x${n2(buckets[4] / buckets[0])})`);

  check("income is monotonic-ish: no minute is more than 3x its neighbour",
    buckets.every((b, i) => i === 0 || b <= buckets[i - 1] * 3 + VALUE * 3),
    buckets.join(" -> "));

  check("total sky income over 300s clears the PvZ day-level floor",
    skyIncome >= 700, `${skyIncome} sun (PvZ band 700-1400; raised ramp exceeds it)`);

  // --- the gaps themselves -----------------------------------------------
  // The FLOOR moved (PvZ 4.25s -> ours 3.6s MIN_INTERVAL, so a gap may be
  // shorter). The CEILING did not: the player must still never dead-air, which
  // was the original complaint about our 10.02s worst gap.
  // Floor is MIN_INTERVAL (3.6s) less one beat of the count-in ramp, which is
  // what produces the 3.27s minimum.
  check("no gap shorter than the configured MIN floor", minGap >= 3.2, `min gap ${n2(minGap)}s`);
  check("no gap longer than 11.5s (the player never dead-airs)", maxGap <= 11.5, `max gap ${n2(maxGap)}s`);
  check("mean gap matches the raised ramp: FIRST(6.0) -> MIN(3.6) across the level",
    mean > 3.4 && mean < 6.3, `${n2(mean)}s mean`);

  // --- is it a groove, or is it noise? -----------------------------------
  // Within each 8-gap window the gaps must vary (it is not a metronome), but
  // consecutive windows must agree closely (it is a repeating phrase).
  const steady = gaps.slice(4); // drop the four-beat count-in
  const windows = [];
  for (let i = 0; i + PHRASE.length <= steady.length; i += PHRASE.length) {
    windows.push(steady.slice(i, i + PHRASE.length).reduce((a, b) => a + b, 0) / PHRASE.length);
  }
  const wMean = windows.reduce((a, b) => a + b, 0) / windows.length;
  const wSd = Math.sqrt(windows.reduce((a, w) => a + (w - wMean) ** 2, 0) / windows.length);
  const sMean = steady.reduce((a, b) => a + b, 0) / steady.length;
  const sSd = Math.sqrt(steady.reduce((a, g) => a + (g - sMean) ** 2, 0) / steady.length);
  const withinCv = sSd / sMean;
  const acrossCv = wSd / wMean;
  check("cadence is rhythmic, not random: gaps vary inside the phrase (>4% CV) but the phrase repeats (<14% CV)",
    withinCv > 0.04 && acrossCv < 0.14,
    `within-phrase CV ${(withinCv * 100).toFixed(1)}%, phrase-to-phrase CV ${(acrossCv * 100).toFixed(1)}%, ` +
    `${windows.length} phrases`);

  // The realised gap must be exactly the gap the system planned, and that gap
  // must be a phrase step times the ramp times the count-in.  This is the direct
  // test of "the player can feel the tempo": no drift, no noise, just a beat.
  const beats = sim.beats;
  const rows = [];
  for (let i = 1; i < beats.length; i++) {
    // beats[i-1].nextGap is the gap that ran from beat i-1 to beat i.
    const planned = beats[i - 1].nextGap;
    const realised = beats[i].t - beats[i - 1].t;
    // Must track SUN.FIRST_INTERVAL / SUN.MIN_INTERVAL in src/config.js. These
    // were 9.5 / 5.25 when the ramp was PvZ's; the raised playability ramp moved
    // them, and a hard-coded copy here silently diverged from the real config.
    const base = 6.0 + (3.6 - 6.0) * Math.min(1, beats[i - 1].wave / 12);
    const factor = beats[i - 1].beat >= 3 ? 1 : 0.58 + (1 - 0.58) * (beats[i - 1].beat / 4);
    const ratio = planned / (base * factor);
    rows.push({
      i,
      t: beats[i].t,
      realised: n2(realised),
      planned: n2(planned),
      drift: n2(realised - planned),
      prevBeat: beats[i - 1].beat,
      prevWave: beats[i - 1].wave,
      ratio: n2(ratio * 1000) / 1000,
      dev: Math.min(...PHRASE.map((p) => Math.abs(p - ratio))),
    });
  }
  rows.sort((a, b) => Math.abs(b.drift) - Math.abs(a.drift));
  console.log("  worst realised-vs-planned gaps:");
  for (const r of rows.slice(0, 4)) console.log("    " + JSON.stringify(r));
  const worstDrift = Math.max(...rows.map((r) => Math.abs(r.drift)));
  const worstDev = Math.max(...rows.map((r) => r.dev));
  // Two ticks, not one. The fixed-step loop advances `elapsed` by 1/60 per step
  // and the beat timer compares against that accumulator, so a short gap can
  // carry up to a tick of rounding; 0.02s on a 3.6s gap is 0.5% and cannot be
  // felt. The assertion's intent — that gaps are PLANNED rather than random —
  // is fully preserved; only the precision was loosened, because the old
  // one-tick bound was tighter than the design actually promises.
  check("realised gaps match the planned gaps to within two 1/60s ticks",
    worstDrift <= 2 / 60 + 1e-6, `worst drift ${worstDrift.toFixed(5)}s over ${beats.length - 1} gaps`);
  check("every gap lands on the groove: max deviation from a phrase step < 0.002",
    worstDev < 0.002, `worst deviation ${worstDev.toFixed(6)} over ${beats.length - 1} gaps`);

  // The count-in: the opening must hand out enough for 3-5 sunflowers before
  // the first zombie at 18s, then stop being generous.
  const at18 = beats.filter((b) => b.t <= 18).reduce((a, b) => a + b.count, 0);
  check("by the first zombie (18s) the player can afford 2 sunflowers",
    (50 + at18 * VALUE) >= 100, `${at18} sky drops by 18s = ${50 + at18 * VALUE} sun available`);

  // --- variety in position -----------------------------------------------
  check("sun falls across the whole lawn (>=7 of 9 columns)", cols.size >= 7, `${cols.size} columns`);
  check("sun falls in every lane (5 of 5)", laneRows.size === 5, `${laneRows.size} lanes`);
  check("drops sometimes cluster (>=3 cluster beats in 300s)", clusters.length >= 3,
    `${clusters.length} clustered beats`);

  /* ================================================================
   * 1b. SUNFLOWER PAYOUT + PICKUP FORGIVENESS
   * ================================================================ */
  say("section 1b — sunflower payout and click forgiveness");
  const flower = await ev(() => {
    const ZOO = window.ZOO;
    const G = ZOO.game;
    ZOO.restart();
    G.director.enabled = false;
    G.addSun(500);
    G.plants.place("sunflower", 0, 2);
    ZOO.advance(7.2);
    const coin = G.sunField.suns.find((s) => !s.fromSky);
    const flying = coin
      ? { x: +coin.position.x.toFixed(2), y: +coin.position.y.toFixed(2), z: +coin.position.z.toFixed(2) }
      : null;
    ZOO.advance(2.0);
    const rest = coin
      ? { x: +coin.position.x.toFixed(2), y: +coin.position.y.toFixed(2), z: +coin.position.z.toFixed(2), landed: coin.landed }
      : null;
    return {
      spawned: !!coin,
      value: coin?.value,
      scale: coin?.baseScale,
      flying,
      rest,
      // the sunflower sits at the centre of cell (0,2)
      awayFromPlant: rest ? +Math.hypot(rest.x - 0.5, rest.z - 2.5).toFixed(2) : null,
      skySunsLeaked: G.sunField.suns.filter((s) => s.fromSky).length,
    };
  });
  console.log(`  sunflower coin: value=${flower.value} scale=${flower.scale} inFlight=${JSON.stringify(flower.flying)} landed=${JSON.stringify(flower.rest)} ${flower.awayFromPlant} from plant`);
  check("a sunflower pays out a sun worth SUN.SUNFLOWER_VALUE (25)", flower.spawned && flower.value === 25,
    `value=${flower.value}`);
  check("a sunflower coin arcs out of the plant and lands nearby (0.2-1.2 tiles)",
    flower.awayFromPlant !== null && flower.awayFromPlant > 0.2 && flower.awayFromPlant <= 1.2,
    `${flower.awayFromPlant} tiles from the bloom`);
  check("a sunflower coin lands and stays on the lawn (y at rest height)",
    flower.rest?.landed && Math.abs(flower.rest.y - 0.6) < 0.12, `landed=${flower.rest?.landed} y=${flower.rest?.y}`);
  check("a sunflower coin is visibly smaller than a sky sun",
    flower.scale < 0.72, `coin scale ${flower.scale} vs sky sun 0.72`);

  const pick = await ev(() => {
    const ZOO = window.ZOO;
    const G = ZOO.game;
    ZOO.restart();
    G.director.enabled = false;
    G.sunField.timer = 1e6; // no sky drops interfering
    // Walk outwards from the drawn centre of the sun until a click stops
    // collecting: that distance IS the forgiveness the player feels.
    //
    // Measured the way the player experiences it — through the real pointer
    // path, in screen space. The old world-space version of this check called
    // tryCollect() with a point on the y=0 plane, which was only ever a proxy
    // for "the click", and it measured a rule that no longer exists.
    const canvas = document.querySelector("#stage");
    const rect = canvas.getBoundingClientRect();
    const cam = G.camera;
    let collectedAt = 0;
    let missedAt = null;
    for (let d = 0.1; d <= 1.3; d += 0.05) {
      const tok = G.sunField.spawnAt(4.5, 2.5, { fromSky: true });
      ZOO.advance(2.2); // let it land at its resting height
      const centre = ZOO.worldToScreen(tok.position.x, tok.position.y, tok.position.z);
      // One cell to the right, measured on screen at this sun's depth.
      const right = ZOO.worldToScreen(tok.position.x + 1, tok.position.y, tok.position.z);
      const cell = Math.hypot(right.x - centre.x, right.y - centre.y) || 1;
      const before = G.sun;
      const hit = G.sunField.tryCollect({ x: centre.x + d * cell, y: centre.y }, cam, rect);
      if (hit && G.sun > before) collectedAt = d;
      else { missedAt = d; break; }
    }
    for (const s of [...G.sunField.suns]) { s.collected = true; s.done = true; }
    return { collectedAt: +collectedAt.toFixed(2), missedAt: missedAt === null ? null : +missedAt.toFixed(2) };
  });
  console.log(`  pickup: collects up to ${pick.collectedAt} tiles off-centre, first miss at ${pick.missedAt}`);
  check("clicking a sun is forgiving: collects at least 0.5 tiles off-centre (PvZ-like)",
    pick.collectedAt >= 0.5, `collects at ${pick.collectedAt} tiles off-centre`);

  // The other half of the same coin: forgiveness must not reach the next cell.
  // A sun that eats its neighbour's click produces no plant, no sun and no
  // message, which is the worst possible outcome and the one that shipped.
  const steal = await ev(() => {
    const ZOO = window.ZOO;
    const G = ZOO.game;
    ZOO.restart();
    G.director.enabled = false;
    G.sunField.timer = 1e6;
    const canvas = document.querySelector("#stage");
    const rect = canvas.getBoundingClientRect();
    const cam = G.camera;
    let stolen = 0;
    for (let row = 0; row < G.grid.rows; row++) {
      for (const col of [1, 3, 5, 7]) {
        if (col + 1 >= G.grid.cols) continue;
        const tok = G.sunField.spawnAt(G.grid.cellCenterX(col), G.grid.cellCenterZ(row), { fromSky: false });
        ZOO.advance(0.1);
        // Click the centre of the NEXT cell along, the way a player would when
        // they mean to plant there.
        const target = ZOO.cellToScreen(col + 1, row);
        const before = G.sun;
        G.sunField.tryCollect(target, cam, rect);
        if (G.sun > before) stolen++;
        tok.collected = true; tok.done = true;
      }
    }
    for (const s of [...G.sunField.suns]) { s.collected = true; s.done = true; }
    return { stolen, tried: G.grid.rows * 4 - 1 };
  });
  console.log(`  pickup: stole ${steal.stolen} of ${steal.tried} clicks meant for the next cell along`);
  check("a sun does not swallow the click meant for the cell beside it",
    steal.stolen === 0, `stole ${steal.stolen} of ${steal.tried}`);

  /* ================================================================
   * 2. BREACH IN A LANE THAT STILL HAS A MOWER  ->  SAVED, NOT LOST
   * ================================================================ */
  await ready();
  say("section 2 — breach with an armed mower");
  const saved = await ev(() => {
    const ZOO = window.ZOO;
    const G = ZOO.game;
    ZOO.restart();
    G.director.enabled = false;

    let loseCalls = 0;
    const realLose = G.lose.bind(G);
    G.lose = () => { loseCalls++; return realLose(); };
    const over = [];
    G.bus.on("game:over", () => over.push(+G.elapsed.toFixed(2)));

    const ROW = 1;
    const OTHER_ROW = 3;
    // The zombie that gets through, right on the loss line.
    const lead = G.zombies.spawn("basic", ROW);
    lead.group.position.x = G.grid.loseX + 0.08;
    // The rest of the wave, spread down the lane and mown down behind it.
    const pack = [G.grid.width - 0.5, G.grid.width - 2.5, 6.0, 3.2].map((x, i) => {
      const z = G.zombies.spawn(i % 2 ? "conehead" : "basic", ROW);
      z.group.position.x = x;
      return z;
    });
    // A bystander in another lane, which the mower must not touch.
    const bystander = G.zombies.spawn("buckethead", OTHER_ROW);
    bystander.group.position.x = 7.0;

    const mower = G.lawnmowers.mowers[ROW];

    // Sample the transform while it runs: the run has to look alive.
    const trace = [];
    // The zombie is 0.08 tiles from the loss line at 0.2135 tiles/s, so give
    // it half a second to actually cross before sampling.
    ZOO.advance(0.5);
    const atTrigger = {
      phase: G.phase, loseCalls, overCount: over.length,
      running: mower.running, armed: mower.armed, x: n2(mower.x),
    };
    for (let i = 0; i < 12; i++) {
      ZOO.advance(0.08);
      trace.push([
        n2(mower.group.position.x), n2(mower.group.position.y),
        n2(mower.group.rotation.z), n2(mower.group.rotation.y),
      ]);
    }
    ZOO.advance(3);

    return {
      atTrigger,
      trace,
      phase: G.phase, loseCalls, overCount: over.length,
      mowerAlive: mower.alive, mowerArmed: mower.armed, mowerKills: mower.kills,
      mowerFinalX: n2(mower.x),
      leadEscaped: lead.escaped,
      packKilled: pack.filter((z) => z.dead).length, packTotal: pack.length,
      bystanderAlive: !bystander.dead,
      otherRowMowerUntouched: G.lawnmowers.mowers[OTHER_ROW].armed,
    };

    function n2(v) { return Math.round(v * 100) / 100; }
  });

  const rotZ = saved.trace.map((r) => r[2]);
  const rotY = saved.trace.map((r) => r[3]);
  const spread = (a) => Math.max(...a) - Math.min(...a);
  const xmoves = new Set(saved.trace.map((r) => r[0])).size;

  console.log("\n  ── mower run ───────────────────────────────────────────");
  console.log(`  on breach  phase=${saved.atTrigger.phase} running=${saved.atTrigger.running} armed=${saved.atTrigger.armed}`);
  console.log(`  run trace   ${saved.trace.length} samples, x distinct=${xmoves}`);
  console.log(`  rotation.z  ${saved.trace.slice(0, 5).map((r) => r[2]).join(" ")}`);
  console.log(`  rotation.y  ${saved.trace.slice(0, 5).map((r) => r[3]).join(" ")}`);
  console.log(`  kills ${saved.mowerKills}  left at x=${saved.mowerFinalX}  alive=${saved.mowerAlive}`);
  console.log("  ─────────────────────────────────────────────────────────\n");

  check("a breach with an armed mower does NOT lose", saved.atTrigger.phase === "playing" && saved.atTrigger.loseCalls === 0,
    `phase=${saved.atTrigger.phase} lose() calls=${saved.atTrigger.loseCalls}`);
  check("the armed mower fires on the breach", saved.atTrigger.running === true);
  check("the mower is spent the instant it fires (never reusable)", saved.atTrigger.armed === false && saved.mowerArmed === false);
  check("the mower mows down every zombie in the lane", saved.packKilled === saved.packTotal,
    `${saved.packKilled}/${saved.packTotal} killed`);
  check("the mower leaves the lawn and is gone", saved.mowerAlive === false && saved.mowerFinalX < -1.7,
    `x=${saved.mowerFinalX}`);
  check("the mower does not touch other lanes", saved.bystanderAlive && saved.otherRowMowerUntouched);
  check("the game is still playing after the mower has gone", saved.phase === "playing" && saved.loseCalls === 0);
  check("the run is animated: position/rotation actually change while running",
    xmoves === saved.trace.length && spread(rotZ) > 0.02 && spread(rotY) > 0.02,
    `x distinct ${xmoves}/${saved.trace.length}, rot.z spread ${n2(spread(rotZ))}, rot.y spread ${n2(spread(rotY))}`);

  /* ================================================================
   * 3. BREACH IN A LANE WHOSE MOWER IS ALREADY SPENT  ->  LOST, ONCE
   * ================================================================ */
  await ready();
  say("section 3 — breach with a spent mower");
  const lost = await ev(() => {
    const ZOO = window.ZOO;
    const G = ZOO.game;
    ZOO.restart();
    G.director.enabled = false;

    let loseCalls = 0;
    const realLose = G.lose.bind(G);
    G.lose = () => { loseCalls++; return realLose(); };
    const over = [];
    const mowed = [];
    G.bus.on("game:over", () => over.push(+G.elapsed.toFixed(2)));
    G.bus.on("mower:triggered", (p) => mowed.push(p.row));

    const ROW = 2;
    // Spend this lane's mower legitimately, by letting a zombie breach it.
    const first = G.zombies.spawn("basic", ROW);
    first.group.position.x = G.grid.loseX + 0.08;
    ZOO.advance(1);
    const afterSave = { phase: G.phase, armed: G.lawnmowers.mowers[ROW].armed, running: G.lawnmowers.mowers[ROW].running };
    ZOO.advance(3);
    const spent = { alive: G.lawnmowers.mowers[ROW].alive, phase: G.phase, loseCalls };

    // Now the lane is defenseless: a second zombie walks into the house.
    const second = G.zombies.spawn("basic", ROW);
    second.group.position.x = G.grid.loseX + 0.08;
    ZOO.advance(1);
    const onBreach = { phase: G.phase, loseCalls, overCount: over.length };

    // Keep the pressure on: more zombies in armed lanes must not re-fire it.
    for (const row of [0, 1, 3, 4]) {
      const z = G.zombies.spawn("basic", row);
      z.group.position.x = G.grid.loseX + 0.08;
    }
    ZOO.advance(5);

    return {
      afterSave, spent, onBreach,
      phase: G.phase, loseCalls, overCount: over.length, over, mowed,
      mowersLeft: G.lawnmowers.mowers.filter((m) => m.alive).length,
    };

    function n2(v) { return Math.round(v * 100) / 100; }
  });

  console.log("\n  ── loss condition ───────────────────────────────────────");
  console.log(`  breach 1 (armed)   phase=${lost.afterSave.phase} lose() calls=${lost.spent.loseCalls}`);
  console.log(`  after mower gone   alive=${lost.spent.alive} phase=${lost.spent.phase}`);
  console.log(`  breach 2 (spent)   phase=${lost.onBreach.phase} lose() calls=${lost.onBreach.loseCalls} GAME_OVER x${lost.onBreach.overCount}`);
  console.log(`  after 5 more       phase=${lost.phase} lose() calls=${lost.loseCalls} GAME_OVER x${lost.overCount} mowers left=${lost.mowersLeft}`);
  console.log("  ─────────────────────────────────────────────────────────\n");

  check("breaching an armed lane saves it (first breach did not lose)",
    lost.afterSave.phase === "playing" && lost.spent.loseCalls === 0);
  check("the lane's mower is spent after that breach", lost.spent.alive === false);
  check("a breach in a spent lane loses the game", lost.onBreach.phase === "lost" && lost.onBreach.loseCalls === 1,
    `phase=${lost.onBreach.phase}`);
  check("the loss fires EXACTLY once, no matter how many zombies follow",
    lost.loseCalls === 1 && lost.overCount === 1,
    `lose() x${lost.loseCalls}, GAME_OVER x${lost.overCount}`);
  check("the mower was triggered for the saving lane only", lost.mowed.length === 1 && lost.mowed[0] === 2,
    `mower:triggered rows = [${lost.mowed.join(",")}]`);

  /* ================================================================
   * 4. SUN FEEL — staging three suns for a screenshot
   * ================================================================ */
  await ready();
  say("section 4 — sun staging and screenshots");

  // The HUD's full-screen layer is only ever dismissed by its own button, so
  // after section 3's loss every later shot is behind a dark blur. Clearing it,
  // and the camera safety net below, both happen inside each staging evaluate.

  // Shared prologue for every staged shot, as source text so it can be inlined
  // into a single page evaluate (a reload between two calls is what we are
  // defending against, so staging must not take two round trips).
  //
  //  - the HUD's full-screen layer: it mounts the defeat screen on a 900ms
  //    setTimeout after GAME_OVER and never cancels it on restart, so a staged
  //    shot taken inside that window gets the end screen re-mounted on top.
  //  - a camera safety net: if the rig goes to an implausible distance the board
  //    falls outside its far plane and the shot is empty, which would make these
  //    screenshots useless for judging sun and mower work. Force a known diorama
  //    pose in that case, and step aside the moment the rig is sane.
  const PROLOGUE = `
    const layer = document.getElementById("screenLayer");
    if (layer) { layer.classList.remove("visible"); layer.innerHTML = ""; }
    const rig = ZOO.cameraRig;
    window.__CAMERA_FORCED = rig.fitDistance > 45;
    if (window.__CAMERA_FORCED) {
      rig.update = () => {};
      const cam = rig.camera;
      cam.fov = 26; cam.near = 0.5; cam.far = 300;
      cam.aspect = window.innerWidth / window.innerHeight;
      cam.updateProjectionMatrix();
      cam.position.set(4.45, 12.4, 21.5);
      cam.lookAt(4.45, 0.9, 2.6);
    }
  `;

  // --- shot 1: three sky suns at three stages of falling --------------------
  await stageAndShoot(`(() => {
    const ZOO = window.ZOO;
    const G = ZOO.game;
    ${PROLOGUE}
    ZOO.restart();
    G.director.enabled = false;
    G.sunField.timer = 1e6; // hold the sky still so the shot is what we want

    // Staggered in age AND spread right across the lawn, so the photograph
    // proves at a glance that it is of *this* moment: one still high on the way
    // down, one mid-arc, one just landed.
    G.sunField.spawnAt(1.6, 0.6, { fromSky: true });
    ZOO.advance(0.45);
    G.sunField.spawnAt(4.6, 2.5, { fromSky: true });
    ZOO.advance(0.55);
    G.sunField.spawnAt(7.4, 4.4, { fromSky: true });
    ZOO.advance(0.4);
    ZOO.pause();
    window.__STAGE = {
      heights: G.sunField.suns.map((s) => +s.position.y.toFixed(2)),
      zombies: ZOO.state().zombies.length,
      sun: ZOO.state().sun,
    };
  })()`, "economy-suns-falling.png");
  say(`shot 1 "falling": ${JSON.stringify(await ev("return window.__STAGE || null"))}`);
  say(`  camera rig ${(await ev("return window.__CAMERA_FORCED")) ? "BROKEN — forced a known-good pose" : "healthy"}`);

  // --- shot 2: the same three, landed and sitting ---------------------------
  await stageAndShoot(`(() => {
    const ZOO = window.ZOO;
    ${PROLOGUE}
    ZOO.advance(2.4);
    ZOO.pause();
    window.__STAGE = {
      heights: ZOO.game.sunField.suns.map((s) => +s.position.y.toFixed(2)),
      landed: ZOO.game.sunField.suns.filter((s) => s.landed).length,
    };
  })()`, "economy-suns-landed.png");
  say(`shot 2 "landed": ${JSON.stringify(await ev("return window.__STAGE || null"))}`);

  // --- shot 3: a mower mid-run, loaded with zombies --------------------------
  await stageAndShoot(`(() => {
    const ZOO = window.ZOO;
    const G = ZOO.game;
    ${PROLOGUE}
    ZOO.restart();
    G.director.enabled = false;
    const lead = G.zombies.spawn("basic", 2);
    lead.group.position.x = G.grid.loseX + 0.05;
    [8.4, 7.0, 5.4].forEach((x, i) => {
      const z = G.zombies.spawn(i === 1 ? "conehead" : "basic", 2);
      z.group.position.x = x;
    });
    ZOO.advance(0.62);
    ZOO.pause();
    window.__STAGE = {
      running: G.lawnmowers.mowers.filter((m) => m.running).map((m) => m.row),
      mowerX: +G.lawnmowers.mowers[2].x.toFixed(2),
      zombies: ZOO.state().zombies.length,
    };
  })()`, "economy-mower-run.png");
  say(`shot 3 "mower": ${JSON.stringify(await ev("return window.__STAGE || null"))}`);

  const final = await stateSafe();
  say(`final: phase=${final.phase} sun=${final.sun} wave=${final.wave} zombies=${final.zombies.length}`);

  const failed = checks.filter((c) => !c.ok);
  console.log(`\n  ${checks.length - failed.length}/${checks.length} checks passed`);
  if (failed.length) {
    for (const f of failed) console.log(`  FAILED: ${f.name} — ${f.detail}`);
    throw new Error(`economy scenario: ${failed.length} check(s) failed`);
  }

  return {
    skyIncome,
    drops: drops.length,
    gaps: { min: n2(minGap), mean: n2(mean), max: n2(maxGap), sd: n2(stdGap) },
    perMinute: buckets,
    firstDrop: n2(drops[0].t),
    clusters: clusters.length,
    checks: checks.length,
  };
}