/**
 * autoplay — a competent PvZ player, as a bot.
 *
 * Purpose: prove a full 20-wave level is winnable, and act as the balance
 * regression test. If a builder change makes the game unwinnable or trivial,
 * this scenario's result moves and the regression is visible.
 *
 * Strategy it plays (the standard PvZ opening and mid-game):
 *   1. Sunflowers across columns 0-1 as fast as sun and recharges allow.
 *   2. Peashooters behind them in columns 2-3.
 *   3. Repeaters once the economy is running, in the lanes under most pressure.
 *   4. Wall-nuts in column 5 on any lane that is actively being eaten.
 *   5. Cherry bomb / Jalapeno only if a lane is about to break badly.
 *   6. Always collect sun.
 */
export default async function autoplay(ctx) {
  const { page, state, advance, sleep, collectSun, pickPlant, say, shot } = ctx;
  const LOG = [];
  const note = (m) => {
    LOG.push(m);
    say(m);
  };

  // Reload-safe page call: a builder landing a change mid-run must not kill the
  // balance measurement half way through.
  const ev = (code) => ctx.run(code);

  const GRIDCOLS = 9;

  // How many of each plant this run has access to, mirroring the PvZ seed bar.
  const BUDGET = {
    sunflower: Infinity,
    peashooter: Infinity,
    wallnut: 6,
    repeater: 6,
    snowpea: 3,
    cherrybomb: 2,
  };

  const planted = new Map(); // "col,row" -> type

  /** Plant through real UI: click the seed packet, then click the cell. */
  async function tryPlant(type, col, row) {
    if (planted.has(`${col},${row}`)) return false;
    await collectSun();
    const s2 = await state();
    const cost = CATALOG[type]?.cost ?? 0;
    if (s2.sun < cost) return false;
    await pickPlant(type, col, row);
    const after = await state();
    if (after.plants.some((p) => p.type === type && p.col === col && p.row === row)) {
      planted.set(`${col},${row}`, type);
      return true;
    }
    return false;
  }

  const CATALOG = await ctx.run("return window.ZOO.catalog();").then((c) =>
    Object.fromEntries(c.plants.map((p) => [p.id, p])),
  );
  note(`catalog: ${Object.keys(CATALOG).join(", ")}`);

  // The game opens on a title screen, as PvZ does. Get past it the way a player
  // would, then confirm we are actually playing before measuring anything.
  const started = await ctx.run("return window.ZOO.startLevel();");
  note(`startLevel -> ${JSON.stringify(started)}`);
  if (started.phase !== "playing") throw new Error("could not start the level: " + JSON.stringify(started));

  const counts = {};
  const bump = (t) => (counts[t] = (counts[t] || 0) + 1);

  let lastWave = 0;
  let guard = 0;
  let lastElapsed = 0;
  let reloads = 0;
  const timeline = [];

  // Run the whole level. Each loop step is a short slice of real play.
  while (guard++ < 400) {
    await collectSun();
    const s = await state();
    const live = s;

    // A builder landing a file change reloads the page, which throws away the
    // lawn and drops us back on the title screen. Detect it by the clock going
    // backwards, then re-enter the level and carry on, so a balance measurement
    // survives an active development session.
    if (s.elapsed < lastElapsed - 0.5 || s.phase === "title") {
      reloads++;
      await ctx.run("return window.ZOO.startLevel();");
      lastElapsed = 0;
      lastWave = 0;
      planted.clear();
      note(`!! page reloaded mid-run (${reloads}); re-entering the level`);
      continue;
    }
    lastElapsed = s.elapsed;

    if (s.phase !== "playing") {
      note(`level ended: phase=${s.phase} score=${s.score} wave=${s.wave} at ${s.elapsed.toFixed(0)}s (reloads ${reloads})`);
      break;
    }
    if (s.wave !== lastWave) {
      lastWave = s.wave;
      timeline.push({ wave: s.wave, t: s.elapsed, zombies: s.zombies.length, plants: s.plants.length, sun: s.sun });
      note(`--- wave ${s.wave} @ ${s.elapsed.toFixed(0)}s : ${s.zombies.length} zombies, ${s.plants.length} plants, ${s.sun} sun`);
      await shot(`auto-wave${String(s.wave).padStart(2, "0")}.png`);
    }

    const lanesRaw = await ev("return window.ZOO.threatByLane();");
    // Tolerant of a reload landing mid-run: treat an unreadable lane map as an
    // empty lawn rather than aborting a balance measurement.
    const lanes = Array.isArray(lanesRaw)
      ? lanesRaw
      : Array.from({ length: 5 }, (_, row) => ({ row, zombies: 0, lead: null, blockers: [] }));

    // 1. Economy first: fill columns 0 and 1 with sunflowers. This is the PvZ
    //    opening and the reason the level is winnable at all.
    const wantSun = Object.values(planted).filter((t) => t === "sunflower").length < 10;
    if (wantSun) {
      for (let col = 0; col < 2; col++) {
        for (let row = 0; row < 5; row++) {
          if (await tryPlant("sunflower", col, row)) bump("sunflower");
          await advance(0.3);
        }
      }
    }

    // 2. Defence: REPEATERS in column 2 (not Peashooters), repeaters again in
    //    column 3. Repeaters are 200 for 28 dps against Peashooters' 100 for
    //    14 — the same 100 sun of income buys twice the damage per cell, and
    //    this bot lost every previous run at wave 12 holding shooters that
    //    simply could not delete the finale in time.
    for (let row = 0; row < 5; row++) {
      if (await tryPlant("repeater", 2, row)) bump("repeater");
      await advance(0.3);
    }
    for (let row = 0; row < 5; row++) {
      if (await tryPlant("repeater", 3, row)) bump("repeater");
      await advance(0.3);
    }
    // Two ranks only. A third and fourth rank of Repeaters was tried and cost the
    // run its entire early game: 20 repeaters is 4000 sun, which the opening
    // economy cannot fund, so defence starved and the bot died at wave 7 instead
    // of 12. Cheap ranks first (25-sun mines, 50-sun walls), expensive ranks
    // only once the economy is already paying for itself.

    // 3. Walls. Build them PROACTIVELY in every lane as soon as the economy
    //    allows, at column 4 — immediately in front of the shooters. Reacting
    //    only to a lane that is already being eaten was losing plants faster
    //    than they could be replaced; a breach you prevent is cheaper than one
    //    you repair. Skip a lane that already has a wall.
    const wallsUp = lanes.filter((l) => l.blockers.some((b) => b.type === "wallnut" || b.type === "tallnut")).length;
    for (const lane of lanes) {
      if (lane.blockers.some((b) => b.type === "wallnut" || b.type === "tallnut")) continue;
      const urgent = lane.lead && lane.cellsToHouse < 3.5;
      // Proactive once the economy is up, or immediately if the lane is in trouble.
      if (!urgent && wallsUp >= 3 && lane.lead === null) continue;
      // Column 7 — out in front of the new repeater ranks, so the wall is the
      // last thing between the shooters and the lawn rather than the first.
      if (await tryPlant("wallnut", 7, lane.row)) bump("wallnut");
    }

    // 4. Snow Pea FIRST, with a reserve. A Snow Pea is the only thing in the
    //    roster that answers a Football Zombie, and every defeat dump from the
    //    previous gate ended `leadfootball@` already past the lose line. The
    //    bots held 0-75 sun at exactly the moment they needed one, so this
    //    holds a RESERVE until every lane has its answer rather than spending
    //    the last sun on a mine.
    const RESERVE = 200;
    const needsSnow = (lane) =>
      lane.lead && (lane.lead.type === "football" || lane.lead.type === "newspaper");
    const snowLess = lanes.filter((l) => needsSnow(l) && !l.blockers.some((b) => b.type === "snowpea"));
    if (snowLess.length && live.sun > RESERVE + 175) {
      for (const lane of snowLess) {
        if (live.sun < RESERVE + 175) break;
        if (await tryPlant("snowpea", 1, lane.row)) bump("snowpea");
      }
    }

    // 5. Potato Mines. 25 sun for a guaranteed kill against anything, armoured
    //    included, with no warm-up, in a cell no peashooter covers. They are the
    //    best damage-per-sun in the roster by a wide margin, so they stack: two
    //    per lane at the far columns, not one. Spent only from the surplus ABOVE
    //    the reserve.
    for (const lane of lanes) {
      if (!lane.lead || lane.cellsToHouse < 4.5) continue;
      for (const col of [8, 7]) {
        if (live.sun < RESERVE + 25) break;
        if (await tryPlant("potatomine", col, lane.row)) bump("potatomine");
      }
    }

    await advance(2.0);
  }

  const final = await state();
  await shot("auto-final.png");

  const result = {
    phase: final.phase,
    wave: final.wave,
    score: final.score,
    elapsed: final.elapsed,
    reloads,
    counts,
    timeline,
  };
  console.log("\n=== AUTOPLAY RESULT ===");
  console.log(JSON.stringify(result, null, 2));
  return result;
}
