/**
 * critic-qa-endgame — can this level ever END in a win?
 *
 * Hypothesis under test (from a fresh read of src/main.js):
 *   game.register("director", new WaveDirector(game, { totalWaves: WAVE.counts ?? 12 }))
 * WAVE.counts is an ARRAY of 12 numbers, not 12. So director.totalWaves is an
 * array, and every `wave >= totalWaves` / `w <= totalWaves` comparison coerces
 * through String(array) -> Number("1,2,3,...") -> NaN, which is always false.
 *
 * If that is true then:
 *   · buildPlan()'s loop body never runs      -> levelPlan === [], _planTotal 0
 *   · progressTarget is permanently 0         -> the progress bar never moves
 *   · clearWave()'s win branch never fires    -> the level can never be won
 *   · isFinalWave never true                  -> no final-wave banner/timeout
 *
 * Steps:
 *   1. read the raw director fields (the mechanism)
 *   2. force 25 waves with a real defence and check the phase (the behaviour)
 *   3. with NO defence, fast-forward 600 s and check it ends LOST (the soft lock)
 *   4. restart from the end state
 */
export default async function criticQaEndgame(ctx) {
  const { run, state, advance, sleep, say, page } = ctx;
  const out = {};

  await run("return window.ZOO.startLevel();");

  /* ---- 1. the mechanism ------------------------------------------- */
  const mech = await run(`
    const d = window.ZOO.game.director;
    return {
      totalWavesType: Array.isArray(d.totalWaves) ? "ARRAY" : typeof d.totalWaves,
      totalWavesRaw: JSON.stringify(d.totalWaves),
      totalWavesAsNumber: Number(d.totalWaves),
      isNaN: Number.isNaN(Number(d.totalWaves)),
      levelPlanLength: (d.levelPlan || []).length,
      planTotal: d.wavePlanTotal,
      progressTarget: d.progressTarget,
      cmp_12_ge_totalWaves: 12 >= d.totalWaves,
      cmp_1_le_totalWaves: 1 <= d.totalWaves,
      cfgCountsLen: window.ZOO.game.rng ? undefined : undefined,
      totalWavesGt1: d.totalWaves > 1,
      hudWaveLabel: document.querySelector(".progress-label")?.textContent ?? null,
    };
  `);
  out.mechanism = mech;
  say(`totalWaves = ${mech.totalWavesRaw} (${mech.totalWavesType}), Number() = ${mech.totalWavesAsNumber}`);
  say(`levelPlan.length = ${mech.levelPlanLength}, planTotal = ${mech.planTotal}, progressTarget = ${mech.progressTarget}`);

  /* ---- 2. force 25 waves with a real defence ------------------------ */
  // Build like a player: 3 peashooters + a wall-nut in every lane, top up as we go.
  await run("window.ZOO.addSun(50000); return true;");
  const cols = [0, 1, 2];
  for (let row = 0; row < 5; row++) {
    for (const c of cols) await run(`window.ZOO.plant("peashooter", ${c}, ${row}); return true;`);
    await run("window.ZOO.advance(8); return true;");
  }
  await run('window.ZOO.advance(8); return true;');
  const build = await state();
  say(`defence built: ${build.plants.length} plants, phase=${build.phase}`);

  const waveLog = [];
  for (let i = 0; i < 25; i++) {
    await run("window.ZOO.startWave(); return true;");           // jump the metronome
    await run("window.ZOO.advance(40); return true;");          // let the wave land
    await run("window.ZOO.collectAllSun(); return true;");
    const s = await state();
    waveLog.push({ wave: s.wave, phase: s.phase, zombies: s.zombies.length, progress: s.progress });
    if (s.phase !== "playing") break;
  }
  out.forcedWaves = waveLog;
  const last = waveLog[waveLog.length - 1];
  say(`after ${waveLog.length} forced waves: wave=${last?.wave} phase=${last?.phase} progress=${last?.progress}`);

  const end = await run(`
    const s = window.ZOO.state();
    return { phase: s.phase, wave: s.wave, waveState: s.waveState, progress: s.progress,
             screen: window.ZOO.screenState(), label: document.querySelector(".progress-label")?.textContent };
  `);
  out.afterForcedWaves = end;

  /* ---- 3. soft lock probe: no defence, 600 s ----------------------- */
  await run("return window.ZOO.restart(4242);");
  const softStart = await state();
  await run("window.ZOO.startWave(); return true;");
  let softTicks = 0;
  let softEnd = null;
  while (softTicks++ < 6) {
    await run("window.ZOO.advance(120); return true;");   // stepSeconds caps at 240 s
    const s = await state();
    softEnd = { ticks: softTicks, t: s.elapsed, phase: s.phase, wave: s.wave, mowers: s.mowers.filter((m) => m.alive).length };
    if (s.phase !== "playing") break;
  }
  out.softLock = { startPhase: softStart.phase, end: softEnd };
  say(`no-defence 600s probe -> phase=${softEnd?.phase} at t=${softEnd?.t}s wave=${softEnd?.wave}`);

  /* ---- 4. restart from an end state -------------------------------- */
  const errsBefore = page.pageErrors.length;
  await run("return window.ZOO.restart(null);");
  await sleep(1400); // let any end-screen timer fire
  const after = await run(`
    const s = window.ZOO.state();
    return { phase: s.phase, wave: s.wave, elapsed: s.elapsed, zombies: s.zombies.length,
             plants: s.plants.length, root: window.ZOO.game.root.children.length,
             screen: window.ZOO.screenState(),
             label: document.querySelector(".progress-label")?.textContent };
  `);
  out.restartFromEnd = after;
  out.newErrors = page.pageErrors.slice(errsBefore);

  console.log("\n=== CRITIC QA ENDGAME ===");
  console.log(JSON.stringify(out, null, 2));
  return out;
}