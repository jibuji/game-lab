/**
 * critic-qa-chaos — edge cases on every system, state-leak probes, seeded-replay
 * determinism, and the HUD-transient pile-up trap that `ZOO.advance()` sets.
 *
 * Every step is a reproduction with its own recorded observation. Anything that
 * throws lands in page.pageErrors and is reported verbatim.
 */
export default async function criticQaChaos(ctx) {
  const { run, state, advance, sleep, say, page } = ctx;
  const out = { steps: [] };
  const step = async (name, code) => {
    const errsBefore = page.pageErrors.length;
    let r;
    try {
      r = await run(code);
    } catch (err) {
      r = { THREW: String(err) };
    }
    const newErrs = page.pageErrors.slice(errsBefore);
    out.steps.push({ name, result: r, newErrors: newErrs });
    say(`${name} -> ${JSON.stringify(r)}${newErrs.length ? " !! ERRORS " + JSON.stringify(newErrs) : ""}`);
    return r;
  };

  await run("return window.ZOO.startLevel();");

  /* ---- A. placement edge cases ------------------------------------- */
  await step("A1 two plants in one cell", `
    window.ZOO.addSun(5000);
    const a = window.ZOO.plant("peashooter", 0, 0);
    const b = window.ZOO.plant("peashooter", 0, 0);
    const c = window.ZOO.plant("sunflower", 0, 0);
    const n = [...window.ZOO.game.plants.all()].filter(p => p.col===0 && p.row===0).length;
    return { first: !!a, second: !!b, third: !!c, plantsInCell: n };
  `);
  await step("A2 plant with 0 sun", `
    window.ZOO.game.addSun(-100000);
    const before = window.ZOO.state().sun;
    const ok = window.ZOO.plant("sunflower", 8, 4);
    return { sun: before, planted: !!ok, sunAfter: window.ZOO.state().sun,
             plants: window.ZOO.state().plants.length };
  `);
  await step("A3 off-lawn / bogus ids", `
    window.ZOO.addSun(5000);
    return {
      offLawn: !!window.ZOO.plant("peashooter", -1, 0),
      offLawn2: !!window.ZOO.plant("peashooter", 99, 0),
      badType: !!window.ZOO.plant("notaplant", 1, 1),
      removeEmpty: window.ZOO.remove(8, 4),
      removeOut: window.ZOO.remove(99, 99),
      badZombie: (()=>{ const n=window.ZOO.state().zombies.length; window.ZOO.spawn("notazombie",2); return window.ZOO.state().zombies.length - n; })(),
      damageBadIdx: window.ZOO.damageZombie(9999, 10),
      audioBad: window.ZOO.audioPlay("no-such-sound"),
      audioTrack: window.ZOO.audioTrack("no-such-track"),
      selectBad: window.ZOO.select("notaplant"),
    };
  `);

  /* ---- B. shovel a plant that is being eaten ------------------------ */
  await step("B1 shovel mid-bite", `
    window.ZOO.restart(null);
    window.ZOO.addSun(5000);
    window.ZOO.plant("wallnut", 0, 2);
    window.ZOO.spawn("basic", 2);
    window.ZOO.advance(60);
    const z = window.ZOO.game.zombies.zombies[0];
    const wasEating = !!(z && z.eating);
    const hp = z && z.eating ? Math.round(z.eating.hp) : null;
    const dug = window.ZOO.remove(0, 2);
    window.ZOO.advance(0.5);
    const z2 = window.ZOO.game.zombies.zombies[0];
    return { wasEating, plantHpWhenDug: hp, dug, stillEating: !!(z2 && z2.eating),
             zombieMovedOn: z2 ? +z2.x.toFixed(2) : null,
             plantInCell: !!window.ZOO.game.plants.plantAt(0,2),
             dying: window.ZOO.game.plants.dying.length };
  `);
  await step("B2 shovel mid-death-beat", `
    window.ZOO.restart(null);
    window.ZOO.addSun(5000);
    window.ZOO.plant("wallnut", 0, 2);
    window.ZOO.spawn("basic", 2);
    window.ZOO.advance(90);            // walk-in ~45 s + 4000 hp / 100 dps = 40 s
    const midDying = window.ZOO.game.plants.dying.length;
    window.ZOO.advance(1.2);
    return { dyingDuring: midDying, dyingAfter: window.ZOO.game.plants.dying.length,
             plants: window.ZOO.game.plants.plants.size,
             rootChildren: window.ZOO.game.root.children.length };
  `);

  /* ---- C. restart in every awkward state --------------------------- */
  // NOTE: window.ZOO.fx is UNDEFINED — main.js never passes fx into
  // installDebugApi(), even though the API object declares an `fx` key.
  const leakProbe = `
    const g = window.ZOO.game;
    return { root: g.root.children.length,
             plants: g.plants.plants.size,
             zombies: g.zombies.zombies.length,
             proj: g.projectiles.projectiles.length,
             suns: g.sunField.suns.length,
             mowers: g.lawnmowers.mowers.length,
             dying: g.plants.dying.length,
             fxActive: g.fx.sprites.items.filter(i=>i.active).length,
             zooFxIsUndefined: window.ZOO.fx === undefined,
             hudTransients: window.ZOO.hud._transients.length,
             hudFlags: window.ZOO.hud._flags.length,
             label: document.querySelector(".progress-label")?.textContent };
  `;
  await step("C1 baseline (no restart yet)", leakProbe);
  // The probe is re-used twice inside one evaluate, which used to be done with
  // `eval(probe)` — and a direct eval inherits this scope's strictness, where
  // the probe's top-level `return` is a SyntaxError. Both of these steps have
  // been reporting THREW and nothing else since they were written. Wrapping it
  // as a function is the same code with a legal return.
  await step("C2 restart mid-wave", `
    window.ZOO.restart(null);
    window.ZOO.startWave();
    window.ZOO.advance(6);
    window.ZOO.spawn("conehead", 1); window.ZOO.spawn("buckethead", 3);
    window.ZOO.addSun(5000); window.ZOO.plant("peashooter",1,1); window.ZOO.plant("sunflower",0,2);
    window.ZOO.advance(3);
    const probe = () => { ${leakProbe} };
    const before = probe();
    window.ZOO.restart(null);
    return { before, after: probe() };
  `);
  await step("C3 restart mid-explosion", `
    window.ZOO.restart(null);
    window.ZOO.addSun(5000);
    window.ZOO.plant("cherrybomb", 2, 2);
    window.ZOO.spawn("basic", 2);
    window.ZOO.advance(1.15);
    const probe = () => { ${leakProbe} };
    return probe();
  `);
  await step("C4 restart while paused", `
    window.ZOO.restart(null);
    window.ZOO.addSun(5000); window.ZOO.plant("peashooter",1,1); window.ZOO.spawn("basic",1);
    window.ZOO.advance(4);
    window.ZOO.pause();
    window.ZOO.restart(null);
    const afterPauseRestart = window.ZOO.state().phase;
    const t1 = window.ZOO.state().elapsed;
    window.ZOO.advance(5);
    const t2 = window.ZOO.state().elapsed;
    window.ZOO.resume();
    return { phase: afterPauseRestart, elapsedBefore: t1, elapsedAfterAdvance: t2,
             advanceHonoursPause: t2 > t1 };
  `);
  await step("C5 restart with wave banner up", `
    window.ZOO.restart(null);
    window.ZOO.startWave();
    window.ZOO.advance(0.5);
    const banners = document.querySelectorAll(".banner").length;
    window.ZOO.restart(null);
    return { bannersBefore: banners, bannersAfter: document.querySelectorAll(".banner").length };
  `);
  await step("C6 zombie in every lane at once", `
    window.ZOO.restart(null);
    window.ZOO.addSun(5000);
    for (let r=0;r<5;r++) window.ZOO.spawn("football", r);
    window.ZOO.advance(0.5);
    return { zombies: window.ZOO.state().zombies.length, phase: window.ZOO.state().phase };
  `);

  /* ---- D. state-leak probe: three play/restart cycles ---------------- */
  const leaks = [];
  for (let i = 0; i < 3; i++) {
    await run(`
      window.ZOO.restart(${1000 + i});
      window.ZOO.addSun(5000);
      for (let r=0;r<5;r++){ window.ZOO.plant("sunflower",0,r); window.ZOO.plant("peashooter",2,r); }
      window.ZOO.startWave();
      window.ZOO.advance(18);
      window.ZOO.collectAllSun();
      window.ZOO.advance(10);
      return true;`);
    leaks.push(await run(leakProbe));
    await run("window.ZOO.restart(null); return true;");
  }
  out.leakCycles = leaks;

  /* ---- D2. restart does NOT reset the HUD ---------------------------- */
  await run(`
    window.ZOO.restart(null);
    window.ZOO.startWave(); window.ZOO.advance(2);
    window.ZOO.startWave(); window.ZOO.advance(2);
    window.ZOO.startWave(); window.ZOO.advance(2);
    return true;`);
  const hudBeforeRestart = await run(`return { label: document.querySelector(".progress-label")?.textContent,
      flags: window.ZOO.hud._flags.length, progressTarget: window.ZOO.hud._progressTarget,
      progressWidth: document.querySelector("#progressFill")?.style.width };`);
  await run("window.ZOO.restart(null); return true;");
  const hudAfterRestart = await run(`return { label: document.querySelector(".progress-label")?.textContent,
      flags: window.ZOO.hud._flags.length, progressTarget: window.ZOO.hud._progressTarget,
      progressWidth: document.querySelector("#progressFill")?.style.width,
      wave: window.ZOO.game.waveIndex };`);
  out.hudAfterRestart = { before: hudBeforeRestart, after: hudAfterRestart };
  say(`HUD after restart: ${JSON.stringify(hudAfterRestart)}`);

  /* ---- E. seeded-replay determinism --------------------------------- */
  const replay = `
    window.ZOO.restart(987654);
    window.ZOO.addSun(5000);
    for (let r=0;r<5;r++){ window.ZOO.plant("sunflower",0,r); window.ZOO.advance(8); }
    for (let r=0;r<5;r++){ window.ZOO.plant("peashooter",2,r); window.ZOO.advance(8); }
    const income = [];
    for (let i=0;i<12;i++){ window.ZOO.collectAllSun(); window.ZOO.advance(10); income.push(window.ZOO.state().sun); }
    const s = window.ZOO.state();
    return { sun: s.sun, wave: s.wave, score: s.score, elapsed: s.elapsed,
             zombies: s.zombies.map(z=>z.type+z.row+z.x).join("|"),
             income: income.join(",") };
  `;
  out.replayA = await run(replay);
  out.replayB = await run(replay);
  out.replayC = await run(replay);
  out.replayDeterministic = JSON.stringify(out.replayA) === JSON.stringify(out.replayB)
                         && JSON.stringify(out.replayB) === JSON.stringify(out.replayC);
  say(`seeded replay identical: ${out.replayDeterministic}`);
  if (!out.replayDeterministic) {
    say(`A: ${JSON.stringify(out.replayA)}`);
    say(`B: ${JSON.stringify(out.replayB)}`);
  }

  /* ---- F. HUD transients after a long fast-forward ------------------ */
  await run("window.ZOO.restart(null); return true;");
  const beforeFF = await run(`return { banners: document.querySelectorAll(".banner").length,
                                         toasts: document.querySelectorAll(".toast").length };`);
  await run("window.ZOO.advance(300); return true;");
  const immediately = await run(`return { banners: document.querySelectorAll(".banner").length,
                                           toasts: document.querySelectorAll(".toast").length,
                                           transients: window.ZOO.hud._transients.length };`);
  await sleep(800);
  const afterFrames = await run(`return { banners: document.querySelectorAll(".banner").length,
                                           toasts: document.querySelectorAll(".toast").length,
                                           transients: window.ZOO.hud._transients.length };`);
  out.hudTransients = { beforeFF, immediately, afterFrames };

  /* ---- G. UI label sanity ------------------------------------------ */
  out.uiLabels = await run(`
    window.ZOO.restart(null);
    window.ZOO.startWave();
    window.ZOO.advance(0.2);
    return { progressLabel: document.querySelector(".progress-label")?.textContent,
             progressWidth: document.querySelector("#progressFill")?.style.width,
             progressTarget: window.ZOO.hud._progressTarget,
             directorTotalWaves: String(window.ZOO.game.director.totalWaves) };
  `);

  out.pageErrors = page.pageErrors;
  out.consoleErrors = page.consoleLog.filter((c) => c.type === "error").map((c) => c.text).slice(0, 20);

  console.log("\n=== CRITIC QA CHAOS ===");
  console.log(JSON.stringify(out, null, 2));
  return out;
}