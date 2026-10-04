/**
 * critic-qa-load — performance under genuinely heavy combat.
 *
 * fps comes from the requestAnimationFrame loop, so it only means something while
 * REAL time passes. ZOO.advance() steps the sim with no frames drawn, so this
 * scenario builds the pile-up first, then lets it run in real time and samples.
 */
export default async function criticQaLoad(ctx) {
  const { run, state, advance, sleep, say, page, shot } = ctx;
  const out = {};

  await run("return window.ZOO.startLevel();");

  // Idle baseline.
  await advance(3);
  await sleep(1200);
  out.idle = await state();

  // Heavy build: 3 shooters + repeater per lane, a torchwood line, and ~60 zombies.
  await run(`
    window.ZOO.addSun(200000);
    for (let r=0;r<5;r++){
      window.ZOO.plant("peashooter",0,r);
      window.ZOO.plant("peashooter",1,r);
      window.ZOO.plant("repeater",2,r);
      window.ZOO.plant("torchwood",3,r);
      window.ZOO.plant("snowpea",4,r);
    }
    return true;`);
  await advance(16);

  await run(`
    const types = ["basic","conehead","buckethead","football","newspaper","screendoor"];
    for (let i=0;i<60;i++) window.ZOO.spawn(types[i%6], i%5);
    return true;`);
  await advance(0.6);

  const loaded = await state();
  out.loaded = { zombies: loaded.zombies.length, projectiles: loaded.projectiles, fps: loaded.fps };

  // Let real time run so the renderer actually has frames to draw.
  const samples = [];
  for (let i = 0; i < 6; i++) {
    await sleep(1000);
    const s = await state();
    samples.push({
      t: i + 1,
      fps: s.fps,
      drawCalls: s.drawCalls,
      triangles: s.triangles,
      zombies: s.zombies.length,
      projectiles: s.projectiles,
    });
  }
  out.samples = samples;
  say("samples: " + JSON.stringify(samples));
  await shot("critic-qa-load.png");

  // Worst case: everything at once plus explosions.
  await run(`
    for (let r=0;r<5;r++){ window.ZOO.plant("cherrybomb",6,r); window.ZOO.plant("jalapeno",7,r); }
    return true;`);
  await advance(1.2);
  const boom = [];
  for (let i = 0; i < 3; i++) {
    await sleep(800);
    boom.push(await run(`const s = window.ZOO.state();
      const f = window.ZOO.game.fx.stats;
      return { fps: s.fps, drawCalls: s.drawCalls, triangles: s.triangles,
               particles: f.particles, decals: f.decals, shake: f.shake };`));
  }
  out.explosions = boom;
  out.glBackend = await run(`
    const c = document.createElement('canvas'); const g = c.getContext('webgl2');
    if (!g) return { mode: 'none' };
    const d = g.getExtension('WEBGL_debug_renderer_info');
    return { renderer: d ? g.getParameter(d.UNMASKED_RENDERER_WEBGL) : g.getParameter(g.RENDERER) };`);
  out.fxPool = await run(`const f = window.ZOO.game.fx;
    return { pool: f.sprites.items.length, free: f.sprites.free.length, stats: f.stats };`);
  out.rendererInfo = await run(`const i = window.ZOO.renderer.info;
    return { geometries: i.memory.geometries, textures: i.memory.textures,
             renderGeometries: i.render.geometries, renderTextures: i.render.textures };`);
  say("glBackend: " + JSON.stringify(out.glBackend));
  say("rendererInfo: " + JSON.stringify(out.rendererInfo));
  await shot("critic-qa-load-boom.png");

  out.pageErrors = page.pageErrors;

  /* ---- does the PAUSE MENU actually pause the game? ----------------- */
  await run("return window.ZOO.restart(null);");
  await run(`
    window.ZOO.addSun(5000);
    window.ZOO.plant("peashooter", 3, 2);
    window.ZOO.spawn("buckethead", 2);
    window.ZOO.startWave();
    window.ZOO.advance(4);
    return true;`);
  const menuBefore = await run(`
    window.ZOO.hud.showMenu();          // exactly what the MENU button does
    const s = window.ZOO.state();
    return { loopPaused: window.ZOO.loop.paused, menuOpen: window.ZOO.hud.root.classList.contains("menu-open"),
             elapsed: s.elapsed, wave: s.wave, zombieX: s.zombies[0] ? s.zombies[0].x : null };`);
  await advance(8);
  const menuAfter = await run(`
    const s = window.ZOO.state();
    return { elapsed: s.elapsed, wave: s.wave, zombieX: s.zombies[0] ? s.zombies[0].x : null,
             phase: s.phase, overlayVisible: window.ZOO.screenState().overlayVisible };`);
  out.pauseMenu = { before: menuBefore, afterAdvance8s: menuAfter,
                    simRanBehindPauseMenu: menuAfter.elapsed > menuBefore.elapsed };
  say("pauseMenu: " + JSON.stringify(out.pauseMenu));

  /* ---- does RESTART reset the progress bar / wave label? ------------ */
  await run("window.ZOO.hud.closeScreen(); return window.ZOO.restart(null);");
  await run("window.ZOO.advance(1); return true;");
  await sleep(400);
  const freshLevel = await run(`
    window.ZOO.hud._progressTarget = 1;        // the state a finished level leaves behind
    window.ZOO.hud._progressPct = -1;
    window.ZOO.hud._flags.push({ el: document.createElement("div"), at: 0.4 });
    window.ZOO.hud.update();
    const s = window.ZOO.state();
    return { wave: s.wave, progressReported: s.progress,
             fillWidth: document.querySelector("#progressFill").style.width,
             headLeft: document.querySelector("#progressHead").style.left,
             label: document.querySelector(".progress-label").textContent };`);
  out.progressAfterRestart = freshLevel;
  say("progress on a fresh level after a finished one: " + JSON.stringify(freshLevel));

  console.log("\n=== CRITIC QA LOAD ===");
  console.log(JSON.stringify(out, null, 2));
  return out;
}