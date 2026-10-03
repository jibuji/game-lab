/**
 * Impact-language scenario — src/render/fx.js acceptance test.
 *
 * Triggers every comic word and every squash/reaction beat in turn, and
 * screenshots each one at the moment the word is on screen. Then measures the
 * two numbers that decide whether this is free:
 *
 *   1. ZOO.state().drawCalls at rest vs during a burst of simultaneous impacts
 *   2. renderer.info.memory.geometries after 200 impacts (must not grow)
 *
 * Everything runs on a paused loop with ZOO.advance(), so each shot is a
 * deterministic simulation step rather than whatever the wall clock was doing.
 * Every phase is wrapped in phase(), which re-detects a fresh page and retries,
 * because Vite full-reloads on every edit and other agents are working here.
 */

const PHASE_ATTEMPTS = 4;

export default async function impact(ctx) {
  const { page, shot, state, advance, sleep, addSun, say } = ctx;
  const js = (src) => page.evaluate(src);
  const results = {};
  const shotPaths = {};

  /* ---------------------------------------------------------------- */
  /* plumbing                                                          */
  /* ---------------------------------------------------------------- */

  const alive = async () => {
    for (let i = 0; i < 240; i++) {
      const ok = await js("return !!(window.ZOO && window.ZOO.game);").catch(() => false);
      if (ok) return true;
      await sleep(250);
    }
    return false;
  };

  async function phase(name, body) {
    let last;
    for (let attempt = 1; attempt <= PHASE_ATTEMPTS; attempt++) {
      if (!(await alive())) throw new Error(`page never came back (phase ${name})`);
      // A Vite reload drops us back on the TITLE screen, where Game.update() is
      // a no-op: no zombies walk, no events fire, and every measurement below
      // silently reads zero. Re-entering the level is what makes this reload-
      // tolerant, not just re-pausing.
      //
      // setSpeed(0), NOT pause(): Loop.stepSeconds() returns 0 while paused, so
      // `ZOO.pause()` + `ZOO.advance()` silently advances nothing at all.
      await js(`window.ZOO.startLevel(); window.ZOO.setSpeed(0); return true;`).catch(() => {});
      await addSun(20000).catch(() => {});
      const ph = await js(`return window.ZOO.state().phase;`).catch(() => "?");
      if (ph !== "playing") {
        say(`phase ${name}: not playing (phase=${ph}) — retrying`);
        await sleep(400);
        continue;
      }
      try {
        return await body(attempt);
      } catch (err) {
        last = err;
        say(`phase ${name} attempt ${attempt} interrupted: ${String(err.message).split("\n")[0]}`);
        await sleep(400);
      }
    }
    throw last;
  }

  const clearField = () =>
    js(`(() => {
      const g = window.ZOO.game;
      g.zombies.reset(); g.projectiles.reset(); g.lawnmowers.reset();
      g.fx.clearAll();
      return true;
    })()`);

  const removeAll = () =>
    js(`(() => {
      const g = window.ZOO.game;
      for (const [k, p] of g.plants.plants) { g.root.remove(p.group); p.dispose?.(); }
      g.plants.plants.clear();
      g.plants.dying.length = 0;
      g.plants.cooldowns.clear();
      return true;
    })()`);

  const plant = (id, col, row) =>
    js(`(() => {
      const g = window.ZOO.game;
      g.plants.cooldowns.delete(${JSON.stringify(id)});
      return !!g.plants.place(${JSON.stringify(id)}, ${col}, ${row});
    })()`);

  const spawnAt = (type, row, x) =>
    js(`window.ZOO.game.zombies.spawn(${JSON.stringify(type)}, ${row}, { x: ${x} }); return true;`);

  const pin = (idx = -1) =>
    js(`(() => {
      const zs = window.ZOO.game.zombies.zombies;
      window.__Z = zs[zs.length + (${idx})];
      return !!window.__Z;
    })()`);

  /** Hold the last N zombies still so nothing walks out of the shot. */
  const freezeZombies = (n) =>
    js(`(() => {
      const zs = window.ZOO.game.zombies.zombies;
      for (let i = 0; i < zs.length; i++) zs[i].baseSpeed = i >= zs.length - ${n} ? 0 : zs[i].baseSpeed;
      return true;
    })()`);

  /**
   * Live impact words. Returns null — not [] — when the page is not simulating
   * (a Vite reload parks us on the title screen), so a caller polling this in a
   * loop gets a TypeError and the whole phase is retried, instead of quietly
   * reporting "no word fired" on a dead page.
   */
  const wordLive = () =>
    js(`(() => {
      if (!window.ZOO || window.ZOO.state().phase !== 'playing') return null;
      const w = window.ZOO.game.fx.words.items.filter(i => i.active);
      return w.map(i => ({ id: i.id, x: +i.o.position.x.toFixed(2),
        y: +i.o.position.y.toFixed(2), w: +i.o.scale.x.toFixed(2), op: +i.m.opacity.toFixed(2) }));
    })()`);

  /**
   * Poll forward until `id` (e.g. "KABOOM") is on screen, then stop.
   *
   * Matches on the word KEY, and accepts the old "KABOOM!" spelling for
   * convenience. `words.items[i].id` is the key rather than the rendered text
   * precisely so this comparison survives the player switching the game into
   * Chinese — an assertion that only passes in one language is not an assertion.
   */
  const waitFor = async (id, steps = 140, dt = 0.05) => {
    const want = id.replace(/!$/, "");
    for (let i = 0; i < steps; i++) {
      await advance(dt);
      const n = await wordLive();
      if (n && n.some((x) => x.id === want)) return n;
    }
    return await wordLive();
  };

  const fxStats = () => js(`return JSON.parse(JSON.stringify(window.ZOO.game.fx.stats));`);

  /* ================================================================== */
  /* 0. baseline: draw calls + geometries at rest                       */
  /* ================================================================== */

  await phase("baseline", async () => {
    await removeAll();
    await clearField();
    await plant("sunflower", 0, 0);
    await plant("peashooter", 1, 1);
    await plant("wallnut", 2, 2);
    await plant("snowpea", 1, 3);
    await plant("repeater", 1, 4);
    await advance(0.6);
    await sleep(60);
    const s = await state();
    const mem = await js(
      `return { geoms: window.ZOO.renderer.info.memory.geometries, tex: window.ZOO.renderer.info.memory.textures };`,
    );
    results.baseline = { drawCalls: s.drawCalls, triangles: s.triangles, memory: mem, fx: await fxStats() };
    say(`baseline: ${JSON.stringify(results.baseline)}`);
  });

  /* ================================================================== */
  /* 1. SPUDOW! — a plant is eaten                                      */
  /* ================================================================== */

  await phase("spudow", async () => {
    await removeAll();
    await clearField();
    await plant("peashooter", 2, 2);
    await advance(0.5);
    await spawnAt("basic", 2, 4.0);
    await pin();
    await js(`window.__Z.baseSpeed = 0; return true;`);
    // Walk it into the plant and let the eat do its work.
    for (let i = 0; i < 40; i++) {
      await advance(0.05);
      const eating = await js(`return !!window.__Z.eating;`);
      if (eating) break;
      await js(`window.__Z.group.position.x -= 0.06; return true;`);
    }
    // Eat it down: 300 hp at 100 dps = 3 s.
    results.spudow = { words: await waitFor("SPUDOW!", 90) };
    await advance(0.04);
    await sleep(50);
    shotPaths.spudow = await shot("impact-01-spudow.png");
    say(`SPUDOW: ${JSON.stringify(results.spudow)}`);
  });

  /* ================================================================== */
  /* 2. KABOOM! — cherry bomb (it kills itself)                         */
  /* ================================================================== */

  await phase("kaboom", async () => {
    await removeAll();
    await clearField();
    await plant("cherrybomb", 4, 2);
    await advance(0.4);
    // Rows 1 and 3 are inside the 3x3 blast but hold no plant, so no zombie
    // starts eating and GULP cannot steal the shot.
    await spawnAt("basic", 1, 4.4);
    await spawnAt("conehead", 3, 5.2);
    await spawnAt("basic", 3, 5.6);
    await freezeZombies(3);
    // Let the fuse run down on its own; the word fires off PLANT_DESTROYED.
    results.kaboom = { words: await waitFor("KABOOM!") };
    await advance(0.04);
    await sleep(50);
    shotPaths.kaboom = await shot("impact-02-kaboom.png");
    results.kaboom.fx = await fxStats();
    say(`KABOOM: ${JSON.stringify(results.kaboom)}`);
  });

  /* ================================================================== */
  /* 3. BOOM! — potato mine                                             */
  /* ================================================================== */

  await phase("mine", async () => {
    await removeAll();
    await clearField();
    await plant("potatomine", 3, 3);
    await advance(0.4);
    await js(`(() => { const p = window.ZOO.game.plants.plantAt(3,3); p.timer = 0.05; return true; })()`);
    await advance(0.2);
    await spawnAt("basic", 3, 4.2);
    await pin();
    // x = 4.15: inside the mine's 1.2-tile trigger, but in cell 4 where there is
    // no plant, so the zombie never starts eating and GULP cannot take the lane
    // before BOOM fires.
    await js(`window.__Z.baseSpeed = 0; window.__Z.group.position.x = 4.15; return true;`);
    results.mine = { words: await waitFor("BOOM!", 80) };
    await advance(0.04);
    await sleep(50);
    shotPaths.mine = await shot("impact-03-mine-boom.png");
    results.mine.mineGone = await js(`return !window.ZOO.game.plants.plantAt(3, 3);`);
    say(`MINE BOOM: ${JSON.stringify(results.mine)}`);
  });

  /* ================================================================== */
  /* 4. BOOM! — squash plant leaping onto a zombie                       */
  /* ================================================================== */

  await phase("squash", async () => {
    await removeAll();
    await clearField();
    await plant("squash", 2, 1);
    await advance(0.3);
    await spawnAt("basic", 1, 3.4);
    await pin();
    await js(`window.__Z.baseSpeed = 0; return true;`);
    results.squash = { words: await waitFor("BOOM!", 100) };
    await advance(0.04);
    await sleep(50);
    shotPaths.squash = await shot("impact-04-squash-boom.png");
    say(`SQUASH BOOM: ${JSON.stringify(results.squash)}`);
  });

  /* ================================================================== */
  /* 5. CRUNCH! — armour breaks off                                      */
  /* ================================================================== */

  await phase("crunch", async () => {
    await removeAll();
    await clearField();
    await spawnAt("conehead", 2, 5.0);
    await spawnAt("buckethead", 0, 4.6);
    await pin(-2);
    await js(`window.__Z.baseSpeed = 0; return true;`);
    // 370 hp of cone: bite through it and watch the event.
    await js(`window.__Z.damage(370, { pierceArmor: false }); return true;`);
    await advance(0.12);
    await sleep(50);
    shotPaths.crunch = await shot("impact-05-crunch.png");
    results.crunch = { words: await wordLive(), armor: await js(`return window.__Z.armorHp;`) };
    say(`CRUNCH: ${JSON.stringify(results.crunch)}`);
  });

  /* ================================================================== */
  /* 6. SPLAT! — the pea that finished the zombie                       */
  /* ================================================================== */

  await phase("splat", async () => {
    await removeAll();
    await clearField();
    await plant("peashooter", 0, 2);
    await advance(0.4);
    await spawnAt("basic", 2, 4.6);
    await pin();
    await js(`window.__Z.baseSpeed = 0; return true;`);
    // Pea lands, the word is the payoff: kill it with one projectile.
    await js(`(() => {
      const g = window.ZOO.game;
      g.projectiles.spawn('pea', window.__Z.x - 0.45, 0.62, window.__Z.z, 2, { damage: 400 });
      return true;
    })()`);
    for (let i = 0; i < 30; i++) {
      await advance(0.03);
      if ((await wordLive())?.some((x) => x.id === "SPLAT")) break;
    }
    await advance(0.04);
    await sleep(50);
    shotPaths.splat = await shot("impact-06-splat.png");
    results.splat = { words: await wordLive(), dead: await js(`return window.__Z.dead;`) };
    say(`SPLAT: ${JSON.stringify(results.splat)}`);
  });

  /* ================================================================== */
  /* 7. FROST! — snow pea chill                                         */
  /* ================================================================== */

  await phase("frost", async () => {
    await removeAll();
    await clearField();
    await plant("snowpea", 0, 3);
    await advance(0.4);
    await spawnAt("basic", 3, 5.0);
    await pin();
    await js(`window.__Z.baseSpeed = 0; return true;`);
    await js(`(() => {
      const g = window.ZOO.game;
      g.projectiles.spawn('snowpea', window.__Z.x - 0.45, 0.62, window.__Z.z, 3, {});
      return true;
    })()`);
    for (let i = 0; i < 30; i++) {
      await advance(0.03);
      if ((await wordLive())?.some((x) => x.id === "FROST")) break;
    }
    await advance(0.04);
    await sleep(50);
    shotPaths.frost = await shot("impact-07-frost.png");
    results.frost = { words: await wordLive(), slow: await js(`return window.__Z.slowTimer > 0;`) };
    say(`FROST: ${JSON.stringify(results.frost)}`);
  });

  /* ================================================================== */
  /* 8. GULP! — a zombie starts eating                                  */
  /* ================================================================== */

  await phase("gulp", async () => {
    await removeAll();
    await clearField();
    await plant("wallnut", 3, 0);
    await advance(0.4);
    await spawnAt("basic", 0, 4.2);
    await pin();
    await js(`window.__Z.baseSpeed = 0; return true;`);
    for (let i = 0; i < 60; i++) {
      await advance(0.05);
      await js(`window.__Z.group.position.x -= 0.05; return true;`);
      if ((await wordLive())?.some((x) => x.id === "GULP")) break;
    }
    await advance(0.04);
    await sleep(50);
    shotPaths.gulp = await shot("impact-08-gulp.png");
    results.gulp = { words: await wordLive(), eating: await js(`return !!window.__Z.eating;`) };
    say(`GULP: ${JSON.stringify(results.gulp)}`);
  });

  /* ================================================================== */
  /* 9. CHOMP! — a chomper swallows a zombie                            */
  /* ================================================================== */

  await phase("chomp", async () => {
    await removeAll();
    await clearField();
    await plant("chomper", 2, 4);
    await advance(0.4);
    await spawnAt("basic", 4, 3.2);
    await pin();
    await js(`window.__Z.baseSpeed = 0; return true;`);
    results.chomp = { words: await waitFor("CHOMP!", 100) };
    await advance(0.04);
    await sleep(50);
    shotPaths.chomp = await shot("impact-09-chomp.png");
    say(`CHOMP: ${JSON.stringify(results.chomp)}`);
  });

  /* ================================================================== */
  /* 10. YUM! — a sunflower pays out                                     */
  /* ================================================================== */

  await phase("yum", async () => {
    await removeAll();
    await clearField();
    await plant("sunflower", 2, 0);
    await advance(0.4);
    await js(`(() => {
      const g = window.ZOO.game;
      const p = g.plants.plantAt(2, 0);
      p.timer = 0.02;
      return true;
    })()`);
    for (let i = 0; i < 30; i++) {
      await advance(0.03);
      if ((await wordLive())?.some((x) => x.id === "YUM")) break;
    }
    await advance(0.04);
    await sleep(50);
    shotPaths.yum = await shot("impact-10-yum.png");
    results.yum = { words: await wordLive() };
    say(`YUM: ${JSON.stringify(results.yum)}`);
  });

  /* ================================================================== */
  /* 11. BONK! — a lawnmower fires                                      */
  /* ================================================================== */

  await phase("bonk", async () => {
    await removeAll();
    await clearField();
    await spawnAt("basic", 2, 0.35);
    await advance(0.4);
    await js(`window.ZOO.game.lawnmowers.trigger(2); return true;`);
    results.bonk = { words: await waitFor("BONK!", 30, 0.03) };
    await advance(0.04);
    await sleep(50);
    shotPaths.bonk = await shot("impact-11-bonk.png");
    say(`BONK: ${JSON.stringify(results.bonk)}`);
  });

  /* ================================================================== */
  /* 12. Squash-and-stretch: pea on impact, zombie flinch, death arc   */
  /* ================================================================== */

  await phase("squashstretch", async () => {
    await removeAll();
    await clearField();
    await plant("wallnut", 2, 1);
    await spawnAt("buckethead", 1, 5.0);
    await pin();
    await js(`window.__Z.baseSpeed = 0; return true;`);
    await advance(0.3);

    // A. pea impact: squash stamp live at the moment of the hit.
    await js(`(() => {
      const g = window.ZOO.game;
      g.fx.squashStamp(window.__Z.x - 0.2, 0.62, window.__Z.z, 0x63d34e, 1);
      window.ZOO.advance(0.02);
      return true;
    })()`);
    const squashStamp = await js(`(() => {
      const s = window.ZOO.game.fx.squash.items.find(i => i.active);
      return s ? { x: +s.o.scale.x.toFixed(3), y: +s.o.scale.y.toFixed(3), op: +s.m.opacity.toFixed(2) } : null;
    })()`);
    await sleep(50);
    shotPaths.peaSquash = await shot("impact-12-pea-squash.png");

    // B. flinch: hit the body and read the node we inserted.
    await js(`window.__Z.damage(20, { pierceArmor: false }); return true;`);
    await advance(0.03);
    const flinch = await js(`(() => {
      const n = window.__Z.__fxNode;
      if (!n) return { node: false };
      return { node: true, rotZ: +n.rotation.z.toFixed(3), posX: +n.position.x.toFixed(3),
        posY: +n.position.y.toFixed(3), sx: +n.scale.x.toFixed(3), sy: +n.scale.y.toFixed(3) };
    })()`);
    await sleep(50);
    shotPaths.flinch = await shot("impact-13-flinch.png");

    // C. it must settle back to exactly rest, or zombies drift forever.
    await advance(0.5);
    const rest = await js(`(() => {
      const n = window.__Z.__fxNode;
      return { rotZ: +n.rotation.z.toFixed(4), posX: +n.position.x.toFixed(4), sx: +n.scale.x.toFixed(4) };
    })()`);

    // D. death arc: lift, drift back, tumble, land.
    await js(`window.__Z.damage(9999, { pierceArmor: true }); return true;`);
    await advance(0.16);
    const arcA = await js(`(() => { const n = window.__Z.__fxNode;
      return { y: +n.position.y.toFixed(3), x: +n.position.x.toFixed(3), rx: +n.rotation.x.toFixed(3) }; })()`);
    await sleep(50);
    shotPaths.arc = await shot("impact-14-death-arc.png");
    await advance(0.45);
    const arcB = await js(`(() => { const n = window.__Z.__fxNode;
      return { y: +n.position.y.toFixed(3), x: +n.position.x.toFixed(3), sx: +n.scale.x.toFixed(3) }; })()`);
    await sleep(50);
    shotPaths.land = await shot("impact-15-death-land.png");

    results.squashStretch = { squashStamp, flinch, rest, arcA, arcB };
    say(`squash/stretch: ${JSON.stringify(results.squashStretch)}`);
  });

  /* ================================================================== */
  /* 13. MEASUREMENTS: draw calls during a burst, geometry growth      */
  /* ================================================================== */

  await phase("measure", async () => {
    await removeAll();
    await clearField();
    // A realistic board: nine columns of plants, a full lane of zombies.
    for (let c = 0; c < 9; c++) {
      await plant("peashooter", c, 1);
      await plant("sunflower", c, 3);
    }
    for (let c = 0; c < 9; c += 2) await plant("repeater", c, 0);
    await advance(1.0);
    for (let r = 0; r < 5; r++) {
      await spawnAt("basic", r, 6.0 + r * 0.3);
      await spawnAt("conehead", r, 7.4 + r * 0.3);
      await spawnAt("buckethead", r, 8.6 + r * 0.2);
    }
    await freezeZombies(15);
    await advance(0.4);
    await sleep(80);

    const rest = await state();
    const mem0 = await js(`return window.ZOO.renderer.info.memory.geometries;`);
    const base = { drawCalls: rest.drawCalls, triangles: rest.triangles, geometries: mem0 };
    say(`measure baseline: ${JSON.stringify(base)}`);

    // Burst: fire everything at once. 200 impacts, several lanes, three
    // words, ~30 simultaneous live reactions and a full particle pool.
    await js(`(() => {
      const g = window.ZOO.game, fx = g.fx;
      const zs = g.zombies.zombies;
      for (let i = 0; i < 200; i++) {
        const z = zs[i % zs.length];
        const x = z.x, zz = z.z, row = z.row;
        fx.squashStamp(x, 0.62, zz, 0x63d34e, 1);
        fx.hitReaction(z, 1, { strength: 1.2 });
        if (i % 11 === 0) fx.word(i % 33 === 0 ? "KABOOM" : "SPLAT", x, zz, { row });
        if (i % 37 === 0) fx.word("CRUNCH", x, zz, { row: (row + 2) % 5 });
        if (i % 53 === 0) fx.impact(x, zz, i % 3 === 0 ? "snowpea" : "pea", { y: 0.62 });
      }
      window.ZOO.advance(0.05);
      return true;
    })()`);
    await sleep(80);
    const burst = await state();
    const fxBurst = await fxStats();
    const memDuring = await js(`return window.ZOO.renderer.info.memory.geometries;`);

    // Now run 200 more impacts across several seconds and watch the geometry
    // count: it must be flat, because every word sprite and squash stamp comes
    // out of a fixed pool and a Group is not a geometry.
    await js(`(() => {
      const g = window.ZOO.game, fx = g.fx;
      const zs = g.zombies.zombies;
      for (let k = 0; k < 200; k++) {
        const z = zs[k % zs.length];
        fx.squashStamp(z.x, 0.62, z.z, 0x63d34e, 1);
        fx.hitReaction(z, k % 2 ? 1 : -1, { strength: 1 });
        if (k % 17 === 0) fx.word("SPLAT", z.x, z.z, { row: z.row });
        if (k % 91 === 0) fx.word("SPUDOW", z.x, z.z, { row: (z.row + 1) % 5 });
        fx.impact(z.x, z.z, "pea", { y: 0.62 });
      }
      return true;
    })()`);
    for (let i = 0; i < 20; i++) {
      await advance(0.12);
      await js(`(() => {
        const g = window.ZOO.game, fx = g.fx;
        const zs = g.zombies.zombies;
        for (let k = 0; k < 10; k++) {
          const z = zs[(k * 7) % zs.length];
          fx.squashStamp(z.x, 0.62, z.z, 0x63d34e, 1);
          fx.hitReaction(z, 1, { strength: 1 });
        }
        return true;
      })()`);
    }
    await sleep(80);
    const after = await state();
    const mem1 = await js(`return window.ZOO.renderer.info.memory.geometries;`);
    await sleep(50);
    shotPaths.burst = await shot("impact-16-burst.png");

    /* ---------------------------------------------------------------- */
    /* attributed: does ANY of the three new pools leak a geometry?      */
    /* ---------------------------------------------------------------- */
    // Measured one pool at a time inside a single page load, so the number is
    // attributable rather than "the board changed while we were looking".
    const memA = await js(`return window.ZOO.renderer.info.memory.geometries;`);
    await js(`(() => {
      const fx = window.ZOO.game.fx;
      for (let i = 0; i < 200; i++) fx.squashStamp(4.5, 0.62, 2.5, 0x63d34e, 1);
      window.ZOO.advance(0.05);
      return true;
    })()`);
    const memSquash = await js(`return window.ZOO.renderer.info.memory.geometries;`);
    await js(`(() => {
      const fx = window.ZOO.game.fx;
      const zs = window.ZOO.game.zombies.zombies;
      for (let i = 0; i < 200; i++) fx.hitReaction(zs[i % zs.length], 1, { strength: 1 });
      window.ZOO.advance(0.05);
      return true;
    })()`);
    const memReact = await js(`return window.ZOO.renderer.info.memory.geometries;`);
    await js(`(() => {
      const fx = window.ZOO.game.fx;
      for (let i = 0; i < 200; i++) fx.word("SPLAT", 4.5, 2.5, { row: i % 5 });
      window.ZOO.advance(0.05);
      return true;
    })()`);
    const memWords = await js(`return window.ZOO.renderer.info.memory.geometries;`);
    // Control: the same render path with nothing spawned at all.
    await js(`window.ZOO.advance(0.5); return true;`);
    const memIdle = await js(`return window.ZOO.renderer.info.memory.geometries;`);

    results.pools = {
      start: memA,
      after200SquashStamps: memSquash,
      after200HitReactions: memReact,
      after200Words: memWords,
      afterSettling: memIdle,
      squashDelta: memSquash - memA,
      reactDelta: memReact - memSquash,
      wordsDelta: memWords - memReact,
    };
    say(`pool attribution: ${JSON.stringify(results.pools)}`);

    results.measure = {
      baseline: base,
      burst: { drawCalls: burst.drawCalls, triangles: burst.triangles, geometries: memDuring, fx: fxBurst },
      after200plus: { drawCalls: after.drawCalls, triangles: after.triangles, geometries: mem1 },
      geometryDelta: mem1 - mem0,
      fx: await fxStats(),
    };
    say(`measure: ${JSON.stringify(results.measure)}`);
  });

  /* ================================================================== */
  /* 14. a busy board, as a player would see it                        */
  /* ================================================================== */

  await phase("beauty", async () => {
    await removeAll();
    await clearField();
    await plant("sunflower", 0, 0);
    await plant("sunflower", 1, 0);
    await plant("peashooter", 2, 0);
    await plant("repeater", 2, 1);
    await plant("snowpea", 2, 2);
    await plant("wallnut", 4, 2);
    await plant("chomper", 5, 3);
    await plant("sunflower", 1, 4);
    await plant("peashooter", 2, 4);
    await spawnAt("basic", 0, 6.2);
    await spawnAt("conehead", 1, 7.0);
    await spawnAt("buckethead", 2, 8.0);
    await spawnAt("football", 2, 7.4);
    await spawnAt("basic", 3, 6.6);
    await freezeZombies(5);
    await advance(0.8);
    // Three words in three lanes at once: the readability stress case.
    await js(`(() => {
      const g = window.ZOO.game, fx = g.fx;
      const zs = g.zombies.zombies;
      fx.word("CRUNCH", zs[2].x, zs[2].z, { row: 2 });
      fx.word("YUM", g.grid.cellCenterX(0), g.grid.cellCenterZ(0), { row: 0 });
      fx.word("GULP", g.grid.cellCenterX(4), g.grid.cellCenterZ(3), { row: 3 });
      zs.forEach(z => { fx.hitReaction(z, 1, { strength: 1.1 }); fx.squashStamp(z.x - 0.2, 0.62, z.z, 0x63d34e, 1); });
      return true;
    })()`);
    await advance(0.12);
    await sleep(60);
    shotPaths.beauty = await shot("impact-17-beauty.png");
  });

  let final = {};
  try {
    final = await state();
    results.finalFx = await fxStats();
  } catch {}
  say(`final: phase=${final.phase} zombies=${final.zombies?.length} draws=${final.drawCalls} tris=${final.triangles}`);

  const errors = ctx.errors();
  say(`page errors: ${errors.length ? errors.join(" | ") : "none"}`);
  results.errors = errors;

  return { results, shots: shotPaths };
}
