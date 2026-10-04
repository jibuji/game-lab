/**
 * critic-qa-final — the decisive one.
 *
 * 1. Can the level EVER be won? Build a real defence (cooldowns respected) and
 *    force waves 1..30. If `director.totalWaves` is NaN, `clearWave()`'s win
 *    branch (`wave >= totalWaves`) can never fire and the wave counter climbs
 *    forever while phase stays "playing".
 * 2. State leaks, measured AFTER each restart so the numbers are comparable.
 * 3. Restart exactly mid-explosion, measured the same way.
 * 4. A screenshot of the HUD so the progress bar can be looked at, not assumed.
 */
export default async function criticQaChaosFinal(ctx) {
  const { run, state, sleep, say, page, shot } = ctx;
  const out = {};

  const probe = `
    const g = window.ZOO.game;
    return { root: g.root.children.length, plants: g.plants.plants.size,
             zombies: g.zombies.zombies.length, proj: g.projectiles.projectiles.length,
             suns: g.sunField.suns.length, mowers: g.lawnmowers.mowers.length,
             dying: g.plants.dying.length,
             fxActive: g.fx.sprites.items.filter(i=>i.active).length,
             hudTransients: window.ZOO.hud._transients.length,
             label: document.querySelector(".progress-label")?.textContent };
  `;
  const read = () => run(probe);

  /* ---- 2. leak cycles, apples to apples ----------------------------- */
  out.leaks = [];
  for (let i = 0; i < 3; i++) {
    await run(`
      window.ZOO.restart(${7000 + i});
      window.ZOO.addSun(50000);
      for (let r=0;r<5;r++){ window.ZOO.plant("sunflower",0,r); window.ZOO.plant("peashooter",2,r); window.ZOO.plant("repeater",3,r); }
      window.ZOO.startWave();
      window.ZOO.advance(18);
      window.ZOO.collectAllSun();
      window.ZOO.advance(12);
      return true;`);
    await run("window.ZOO.restart(null); return true;");
    out.leaks.push(await read());
  }
  say("leak cycles: " + JSON.stringify(out.leaks));

  /* ---- 3. restart mid-explosion ------------------------------------- */
  await run(`
    window.ZOO.restart(null);
    window.ZOO.addSun(5000);
    window.ZOO.plant("cherrybomb", 2, 2);
    window.ZOO.spawn("basic", 2); window.ZOO.spawn("conehead", 2); window.ZOO.spawn("football", 2);
    window.ZOO.advance(1.12);
    return true;`);
  out.midExplosionBefore = await read();
  await run("window.ZOO.restart(null); return true;");
  out.midExplosionAfter = await read();
  say(`mid-explosion: before=${JSON.stringify(out.midExplosionBefore)}`);
  say(`mid-explosion: after =${JSON.stringify(out.midExplosionAfter)}`);

  /* ---- 1. THE BIG ONE: can this level be won? ----------------------- */
  await run("return window.ZOO.startLevel();");
  await run(`
    window.ZOO.addSun(500000);
    // A real lawn: two peashooter columns + a repeater column + a snow pea, per
    // lane, with the 7.5 s recharge respected between placements.
    for (let r=0;r<5;r++){
      for (const c of [0,1,2]){ window.ZOO.plant("peashooter",c,r); window.ZOO.advance(8); }
    }
    for (let r=0;r<5;r++){ window.ZOO.plant("repeater",3,r); window.ZOO.advance(8); }
    for (let r=0;r<5;r++){ window.ZOO.plant("snowpea",4,r); window.ZOO.advance(8); }
    return true;`);
  const built = await state();
  say(`defence: ${built.plants.length} plants`);
  out.defencePlants = built.plants.length;

  const log = [];
  let won = null;
  for (let i = 0; i < 30; i++) {
    await run("window.ZOO.startWave(); return true;");
    // Give each wave plenty of time to clear, and keep collecting sun.
    for (let k = 0; k < 4; k++) { await run("window.ZOO.advance(30); return true;"); await run("window.ZOO.collectAllSun(); return true;"); }
    const s = await state();
    log.push({ wave: s.wave, phase: s.phase, zombies: s.zombies.length, mowersLeft: s.mowers.filter((m) => m.alive).length });
    if (s.phase !== "playing") { won = s; break; }
  }
  out.waveLog = log;
  const tail = log.slice(-6);
  out.tail = tail;
  say("wave tail: " + JSON.stringify(tail));
  out.everWon = log.some((w) => w.phase === "won");
  out.highestWave = Math.max(...log.map((w) => w.wave));

  const dir = await run(`
    const d = window.ZOO.game.director;
    return { state: d.state, wave: d.wave, totalWaves: String(d.totalWaves),
             cmp: (d.wave >= d.totalWaves), planTotal: d.wavePlanTotal,
             resolvedTotal: d.resolvedTotal, progressTarget: d.progressTarget,
             killedTotal: d.killedTotal, spawnedTotal: d.spawnedTotal };`);
  out.director = dir;
  say("director: " + JSON.stringify(dir));

  await shot("critic-qa-wave.png");

  /* ---- 4. screenshot the HUD progress bar close up ------------------ */
  const hud = await run(`
    const el = document.querySelector(".progress-wrap") || document.querySelector(".hud-top");
    const r = el.getBoundingClientRect();
    return { x: r.left + r.width/2, y: r.top + r.height/2,
             fill: document.querySelector("#progressFill")?.style.width,
             head: document.querySelector("#progressHead")?.style.left,
             label: document.querySelector(".progress-label")?.textContent };`);
  await shot("critic-qa-hud.png");
  out.hud = hud;
  say("hud: " + JSON.stringify(hud));

  /* ---- 5. what does the defeat screen say about total waves? -------- */
  await run(`
    window.ZOO.restart(null);
    window.ZOO.addSun(5000);
    window.ZOO.game.lawnmowers.mowers.forEach(m => { m.armed = false; m.alive = false; });
    window.ZOO.spawn("basic", 2);
    window.ZOO.advance(1); return true;`);
  // Walk it into the house.
  await run(`
    window.ZOO.game.zombies.zombies[0].group.position.x = -0.6;
    window.ZOO.advance(0.2); return true;`);
  await sleep(1600); // defeat screen mounts on a wall-clock setTimeout
  out.defeatScreen = await run("return window.ZOO.screenState();");
  say("defeat screen: " + JSON.stringify(out.defeatScreen));
  await shot("critic-qa-defeat.png");

  out.pageErrors = page.pageErrors;
  out.consoleErrors = page.consoleLog.filter((c) => c.type === "error").map((c) => c.text);
  console.log("\n=== CRITIC QA FINAL ===");
  console.log(JSON.stringify(out, null, 2));
  return out;
}