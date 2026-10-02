/**
 * critic-play — the canonical play session every critic runs first.
 *
 * It plays a real level the way a Plants vs. Zombies player would (real clicks on
 * real seed packets and cells, real sun collection, reacting to actual threats)
 * and captures the canonical moments a reviewer needs to judge:
 *
 *   01-opening      empty board, the read you get before you commit
 *   02-economy      sunflowers up, sun falling, mid-collection
 *   03-defence      a real wall built, first peas in flight
 *   04-wave         a wave arriving
 *   05-combat       several lanes active at once
 *   06-huge         the huge-wave banner
 *   07-late         late level under real pressure
 *   08-end          victory or defeat screen
 *
 * It also returns a numeric summary so two critics can be compared without
 * relying on adjectives.
 *
 * Every plant is planted through ctx.pickPlant, which clicks the actual DOM
 * seed packet and the actual grid cell. window.ZOO is used only to read state
 * and to jump time forward, never to cheat a placement.
 */
export default async function criticPlay(ctx) {
  const { run, shot, state, advance, sleep, pickPlant, collectSun, say, page } = ctx;

  const log = [];
  const notes = [];
  const note = (m) => {
    notes.push(m);
    say(m);
  };

  const marks = {};
  const mark = async (name) => {
    const s = await state();
    marks[name] = { simTime: s.elapsed, wave: s.wave, sun: s.sun, plants: s.plants.length, zombies: s.zombies.length };
    await shot(`critic-${name}.png`);
    return s;
  };

  /* ---- 0. past the title screen, as a player would ----------------- */
  const started = await run("return window.ZOO.startLevel();");
  const screen = await run("return window.ZOO.screenState();");
  say(`startLevel -> ${JSON.stringify(started)} | overlay: ${JSON.stringify(screen)}`);
  if (started.phase !== "playing") throw new Error("level did not start: " + JSON.stringify(started));

  /* ---- 1. the opening read ---------------------------------------- */
  await advance(2);
  await mark("01-opening");

  /* ---- 2. economy ------------------------------------------------- */
  // A PvZ opening is sunflowers first, in the left columns, in every lane.
  for (let row = 0; row < 5; row++) {
    await collectSun();
    await pickPlant("sunflower", 0, row);
    await advance(8);
    await collectSun();
  }
  await advance(6);
  await mark("02-economy");

  // Second sunflower column once the first is paying.
  for (let row = 0; row < 5; row++) {
    await pickPlant("sunflower", 1, row);
    await advance(8);
    await collectSun();
  }

  /* ---- 3. build the wall ------------------------------------------ */
  const shooters = ["peashooter", "peashooter", "repeater", "snowpea", "peashooter"];
  for (let row = 0; row < 5; row++) {
    await pickPlant("peashooter", 2, row);
    await advance(8);
    await collectSun();
  }
  for (let row = 0; row < 5; row++) {
    await pickPlant("repeater", 3, row);
    await advance(8);
    await collectSun();
  }
  await advance(4);
  await mark("03-defence");

  /* ---- 4-5. waves and combat -------------------------------------- */
  // Run to the second wave so there is something on the lawn to judge.
  await advance(30);
  await collectSun();
  await advance(6);
  await mark("04-wave");

  await advance(16);
  await mark("05-combat");

  /* ---- 6. the huge wave ------------------------------------------- */
  // Fast-forward to the flag wave and catch the banner while it is up.
  let guard = 0;
  while (guard++ < 80) {
    const s = await state();
    if (s.wave >= 10) break;
    // Keep the defence topped up while we wait, the way a player would.
    for (let row = 0; row < 5; row++) {
      await collectSun();
      await pickPlant("wallnut", 5, row);
    }
    await advance(20);
  }
  await collectSun();
  await advance(1);
  await mark("06-huge");

  /* ---- 7. late pressure ------------------------------------------- */
  await advance(14);
  await mark("07-late");

  /* ---- 8. the end --------------------------------------------------*/
  let guard2 = 0;
  let final = await state();
  while (final.phase === "playing" && guard2++ < 200) {
    for (let row = 0; row < 5; row++) {
      await collectSun();
      await pickPlant("wallnut", 6, row);
    }
    await advance(12);
    final = await state();
  }
  await sleep(1400); // let the end screen mount
  await mark("08-end");

  const errs = page.pageErrors.slice(0, 5);
  const summary = {
    finishedPhase: final.phase,
    wavesSurvived: final.wave,
    score: final.score,
    gameSeconds: Math.round(final.elapsed),
    wallClockSeconds: Math.round((Date.now() - started.t) / 1000),
    fps: final.fps,
    drawCalls: final.drawCalls,
    triangles: final.triangles,
    pageErrors: errs,
    marks,
    notes,
  };

  console.log("\n=== CRITIC PLAY SUMMARY ===");
  console.log(JSON.stringify(summary, null, 2));
  log.push(summary);
  return summary;
}
