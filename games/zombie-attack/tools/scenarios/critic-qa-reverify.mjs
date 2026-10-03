/**
 * critic-qa-reverify — every candidate finding re-tested against the CURRENT
 * build. A builder landed a WaveDirector fix mid-review, so nothing here is
 * taken on trust from the earlier runs.
 */
export default async function criticQaReverify(ctx) {
  const { run, state, sleep, say, page, pickPlant, shot } = ctx;
  const out = {};

  const probe = `
    const g = window.ZOO.game;
    return { root: g.root.children.length, plants: g.plants.plants.size,
             zombies: g.zombies.zombies.length, proj: g.projectiles.projectiles.length,
             suns: g.sunField.suns.length, mowers: g.lawnmowers.mowers.length,
             dying: g.plants.dying.length,
             label: document.querySelector(".progress-label")?.textContent,
             flags: window.ZOO.hud._flags.length,
             progressTarget: window.ZOO.hud._progressTarget };`;

  /* ---- V1 real-click planting -------------------------------------- */
  await run("return window.ZOO.startLevel();");
  await run("window.ZOO.addSun(2000); return true;");
  const p1 = await pickPlant("sunflower", 0, 0);
  const p2 = await pickPlant("sunflower", 1, 0);   // same packet, still recharging
  await run("window.ZOO.advance(8); return true;");
  const p3 = await pickPlant("sunflower", 1, 0);
  out.V1_realClicks = { first: p1, samePacketNoRecharge: p2, afterRecharge: p3, plants: (await state()).plants.length };

  /* ---- V2/V3 victory, then restart --------------------------------- */
  await run(`
    window.ZOO.addSun(500000);
    for (let r=0;r<5;r++){
      for (const c of [0,1,2]){ window.ZOO.plant("peashooter",c,r); window.ZOO.advance(8); }
    }
    for (let r=0;r<5;r++){ window.ZOO.plant("repeater",3,r); window.ZOO.advance(8); }
    return true;`);
  let guard = 0, won = null;
  while (guard++ < 40) {
    await run("window.ZOO.collectAllSun(); return true;");
    await run("window.ZOO.advance(30); return true;");
    const s = await state();
    if (s.phase !== "playing") { won = s; break; }
  }
  await sleep(1200);
  out.V2_victory = won && { phase: won.phase, wave: won.wave, progress: won.progress,
                            screen: (await run("return window.ZOO.screenState();")),
                            label: (await run(`return document.querySelector(".progress-label").textContent;`)) };
  say("victory: " + JSON.stringify(out.V2_victory && { phase: won.phase, wave: won.wave, progress: won.progress }));
  await shot("critic-qa-victory.png");

  const beforeRestart = await run(probe);
  await run("return window.ZOO.restart(null);");
  await sleep(1200);
  const afterRestart = await run(probe);
  const afterState = await state();
  out.V3_restartAfterVictory = { before: beforeRestart, after: afterRestart, state: afterState,
                                 screen: await run("return window.ZOO.screenState();") };
  say("restart after victory: " + JSON.stringify({ label: afterRestart.label, wave: afterState.wave, root: afterRestart.root, screen: out.V3_restartAfterVictory.screen.overlayVisible }));

  /* ---- V4 pause + advance ------------------------------------------ */
  out.V4_pause = await run(`
    window.ZOO.restart(null);
    window.ZOO.advance(3);
    window.ZOO.pause();
    const t1 = window.ZOO.state().elapsed;
    const w1 = window.ZOO.state().wave;
    const steps = window.ZOO.advance(5);
    const t2 = window.ZOO.state().elapsed;
    const w2 = window.ZOO.state().wave;
    window.ZOO.resume();
    const t3 = window.ZOO.state().elapsed;
    return { t1, t2, t3, w1, w2, steps,
             advanceRunsWhilePaused: t2 > t1,
             waveAdvancedWhilePaused: w2 > w1,
             loopPausedFlag: window.ZOO.loop.paused };`);

  /* ---- V5 advance() silent cap ------------------------------------- */
  out.V5_advanceCap = await run(`
    window.ZOO.restart(null);
    const before = window.ZOO.state().elapsed;
    const steps = window.ZOO.advance(600);
    const after = window.ZOO.state().elapsed;
    return { asked: 600, stepsReturned: steps, secondsActuallyAdvanced: after - before,
             capSeconds: 60*60*4/60 };`);

  /* ---- V6 banner / toast pile-up after a long fast-forward ---------- */
  await run("window.ZOO.restart(null); return true;");
  await run("window.ZOO.startWave(); return true;");
  await run("window.ZOO.advance(0.2); return true;");
  await sleep(120);
  const b0 = await run(`return document.querySelectorAll(".banner").length;`);
  await run("window.ZOO.advance(300); return true;");
  const bImmediate = await run(`return { banners: document.querySelectorAll(".banner").length,
      transients: window.ZOO.hud._transients.length };`);
  await sleep(700);
  const bAfter = await run(`return { banners: document.querySelectorAll(".banner").length,
      transients: window.ZOO.hud._transients.length };`);
  // Now force a LOT of toasts and fast-forward past them all in one step.
  await run(`
    for (let i=0;i<12;i++) window.ZOO.game.bus.emit("MESSAGE", { text: "probe toast " + i });
    return true;`);
  const tImmediate = await run(`return { toasts: document.querySelectorAll(".toast").length,
      transients: window.ZOO.hud._transients.length };`);
  await run("window.ZOO.advance(30); return true;");
  const tAfterFF = await run(`return { toasts: document.querySelectorAll(".toast").length,
      transients: window.ZOO.hud._transients.length };`);
  await sleep(700);
  const tAfterFrames = await run(`return { toasts: document.querySelectorAll(".toast").length,
      transients: window.ZOO.hud._transients.length };`);
  out.V6_transients = { b0, bImmediate, bAfter, tImmediate, tAfterFF, tAfterFrames };
  say("transients: " + JSON.stringify(out.V6_transients));

  /* ---- V7 debug-API surface holes ----------------------------------- */
  out.V7_api = await run(`
    const before = window.ZOO.game.zombies.zombies.length;
    window.ZOO.spawn("definitely-not-a-zombie", 1);
    const spawned = window.ZOO.game.zombies.zombies.length - before;
    const spawnedType = window.ZOO.game.zombies.zombies[window.ZOO.game.zombies.zombies.length-1].type;
    return { zooFxKey: "fx" in window.ZOO, zooFxValue: String(window.ZOO.fx),
             gameFxExists: !!window.ZOO.game.fx,
             spawnUnknownSpawned: spawned, spawnUnknownBecame: spawnedType,
             helpMentionsFx: JSON.stringify(window.ZOO.help()).includes("fx") };`);

  /* ---- V8 soft lock: does the level ALWAYS terminate? ---------------- */
  await run("return window.ZOO.startLevel();");
  await run("window.ZOO.startWave(); return true;");
  let t8 = null;
  for (let i = 0; i < 8; i++) {
    await run("window.ZOO.advance(120); return true;");
    const s = await state();
    t8 = { t: s.elapsed, phase: s.phase, wave: s.wave, mowers: s.mowers.filter(m=>m.alive).length };
    if (s.phase !== "playing") break;
  }
  out.V8_noDefence = t8;
  say("no-defence: " + JSON.stringify(t8));
  await sleep(1400);
  out.V8_screen = await run("return window.ZOO.screenState();");

  // And: a zombie wedged on the house line with mowers already spent.
  out.V8_wedged = await run(`
    window.ZOO.restart(null);
    window.ZOO.game.lawnmowers.mowers.forEach(m => { m.armed = false; m.alive = false; });
    const z = window.ZOO.game.zombies.spawn("buckethead", 2);
    z.group.position.x = -2.4;         // past loseX, outside the lawn
    window.ZOO.advance(2);
    return { phase: window.ZOO.state().phase, escaped: z.escaped,
             root: window.ZOO.game.root.children.length };`);

  out.pageErrors = page.pageErrors;
  out.consoleErrors = page.consoleLog.filter((c) => c.type === "error").map((c) => c.text);
  console.log("\n=== CRITIC QA REVERIFY ===");
  console.log(JSON.stringify(out, null, 2));
  return out;
}