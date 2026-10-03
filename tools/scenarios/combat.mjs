/**
 * Combat scenario — the combat & effects owner's acceptance test.
 *
 * Order matters: the measurements run FIRST, while the director has not yet
 * reached its 18s first-wave delay, so nothing can wander into a lane or sweep
 * in with a lawnmower and spoil a number. The visual phases run afterwards.
 *
 *   1. DPS for peashooter / repeater / snow pea over exactly 20 fire intervals
 *   2. a basic zombie (181 hp) must die to exactly 10 peas
 *   3. a frame-by-frame sweep catching peas in flight and a pea impact
 *   4. a snow pea must set `slow: true`, and the frost shell must be visible
 *   5. a pea flagged `pierceTorchwood` must become a fire pea for 40 damage
 *   6. a real explosion, swept frame by frame
 *   7. the gold sparkle that flies to the sun counter
 *   8. a final beauty frame of the whole board
 *
 * The loop is paused, so every screenshot is a deterministic simulation step
 * rather than whatever the wall clock happened to be doing. Other agents are
 * editing files in this repo, so Vite keeps full-reloading the page mid-run:
 * every phase is wrapped in `phase()`, which re-detects a fresh page, re-pauses
 * it and re-runs the phase from a clean board.
 */

const PHASE_ATTEMPTS = 4;
const WINDOW = 28.5; // exactly 20 fire intervals of 1.425 s

export default async function combat(ctx) {
  const { page, shot, state, advance, sleep, addSun, say, collectSun } = ctx;
  const js = (src) => page.evaluate(src);
  /**
   * Deterministic stepper for a paused page.
   *
   * `advance` deliberately respects the pause flag — a test that pauses and then
   * fast-forwards is asserting the pause works — so a scenario that pauses to
   * freeze real time must step through this instead, or it measures a board
   * that never moves.
   */
  const adv = (dt) => js(`window.ZOO.advanceDeterministic(${Number(dt)}); return true;`);
  const results = {};
  const shotPaths = {};

  /* ---------------------------------------------------------------- */
  /* reload-tolerant plumbing                                          */
  /* ---------------------------------------------------------------- */

  const alive = async () => {
    for (let i = 0; i < 240; i++) {
      const ok = await js("return !!(window.ZOO && window.ZOO.game);").catch(() => false);
      if (ok) return true;
      await sleep(250);
    }
    return false;
  };

  const installCounters = () =>
    js(`(() => {
      const bus = window.ZOO.game.bus;
      window.__off1?.(); window.__off2?.();          // never stack taps
      window.__C = { fired: 0, hit: 0, byType: {} };
      window.__off1 = bus.on('projectile:fired', (p) => {
        window.__C.fired++;
        window.__C.byType[p.type] = (window.__C.byType[p.type] || 0) + 1;
      });
      window.__off2 = bus.on('projectile:hit', () => { window.__C.hit++; });
      return true;
    })()`);

  const resetCounters = () => js(`window.__C = { fired: 0, hit: 0, byType: {} }; return true;`);
  const counters = () => js(`return JSON.parse(JSON.stringify(window.__C));`);

  /** Run `body` on a live, paused page; retry it if the page reloads under us. */
  async function phase(name, body) {
    let last;
    for (let attempt = 1; attempt <= PHASE_ATTEMPTS; attempt++) {
      if (!(await alive())) throw new Error(`page never came back (phase ${name})`);
      // Leave the title screen before doing anything else. This scenario used to
      // skip it, and because `harness.mjs run` passes autoStart:false the game
      // sat on the title overlay where Game.update() is a no-op: every phase
      // reported 0 shots, 0 hits, becameFire=false, and every screenshot was
      // flagged as not a gameplay frame — while the console stayed clean, so
      // nothing in the harness complained. impact.mjs already called
      // startLevel(); this one had to as well. See CONTRACTS gotcha 10.
      const started = await js(`return window.ZOO.startLevel();`).catch(() => null);
      if (!started || started.phase !== "playing") {
        throw new Error(`startLevel did not start the level (phase ${name}, got ${JSON.stringify(started)})`);
      }
      // Pause to freeze real time. Stepping goes through `adv` below, not the plain
      // advance(): that one deliberately respects the pause flag, so pausing and
      // then calling it advances zero seconds — this scenario was silently
      // measuring an entirely static board.
      await js(`window.ZOO.pause(); return true;`).catch(() => {});
      await addSun(20000).catch(() => {});
      await installCounters().catch(() => {});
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

  /* ---------------------------------------------------------------- */
  /* board helpers                                                     */
  /* ---------------------------------------------------------------- */

  const clearField = () =>
    js(`(() => {
      const g = window.ZOO.game;
      g.zombies.reset(); g.projectiles.reset(); g.lawnmowers.reset();
      return true;
    })()`);

  const spawnAt = (type, row, x) =>
    js(`window.ZOO.game.zombies.spawn(${JSON.stringify(type)}, ${row}, { x: ${x} }); return true;`);

  /** Plant, ignoring the seed recharge — this is a systems test, not a playtest. */
  const plant = (id, col, row) =>
    js(`(() => {
      const g = window.ZOO.game;
      g.plants.cooldowns.delete(${JSON.stringify(id)});
      return !!g.plants.place(${JSON.stringify(id)}, ${col}, ${row});
    })()`);

  const removeAll = () =>
    js(`(() => {
      const g = window.ZOO.game;
      for (const [k, p] of g.plants.plants) { g.root.remove(p.group); p.dispose?.(); }
      g.plants.plants.clear();
      g.plants.cooldowns.clear();
      return true;
    })()`);

  /** Advance dt, render, capture. */
  async function stepShot(dt, name) {
    await adv(dt);
    await sleep(45);
    const p = await shot(name);
    if (p) shotPaths[name] = p;
    return p;
  }

  /* ================================================================== */
  /* 1. DPS                                                             */
  /* ================================================================== */

  const dps = {};

  async function measure(label, plantId, col, row) {
    await phase(`dps:${label}`, async () => {
      await removeAll();
      await clearField();
      await plant(plantId, col, row);
      await spawnAt("buckethead", row, 4.0);
      // Pin the target: `baseSpeed` is what currentSpeed reads, so a zombie that
      // walks off mid-window cannot silently shorten the measurement.
      await js(`(() => {
        const g = window.ZOO.game;
        window.__Z = g.zombies.zombies[g.zombies.zombies.length - 1];
        window.__Z.baseSpeed = 0;
        return true;
      })()`);
      await adv(0.4);
      await resetCounters();
      const hp0 = await js(`return window.__Z.hp + window.__Z.armorHp;`);
      // Isolate the window: after each slice, bin every zombie except the pinned
      // target, so nothing else can soak peas or reach the shooter.
      const SLICES = 10;
      for (let s = 0; s < SLICES; s++) {
        await adv(WINDOW / SLICES);
        await js(`(() => {
          const zs = window.ZOO.game.zombies.zombies;
          for (let i = zs.length - 1; i >= 0; i--) {
            if (zs[i] === window.__Z) { window.__Z.baseSpeed = 0; continue; }
            window.ZOO.game.root.remove(zs[i].group);
            zs.splice(i, 1);
          }
          return true;
        })()`);
      }
      const c = await counters();
      const hp1 = await js(`return [window.__Z.hp + window.__Z.armorHp, window.__Z.dead];`);
      const dealt = hp0 - hp1[0];
      dps[label] = {
        shots: c.fired,
        hits: c.hit,
        window: WINDOW,
        pool: hp0,
        dealt,
        dps: +(dealt / WINDOW).toFixed(2),
        perHit: c.hit ? +(dealt / c.hit).toFixed(2) : null,
        targetDied: hp1[1],
        shimBroken: await js(`return String(window.ZOO.game.plants.peaCollisionBroken);`),
      };
      say(`${label}: ${JSON.stringify(dps[label])}`);
    });
  }

  await measure("peashooter", "peashooter", 0, 1);
  await measure("repeater", "repeater", 0, 3);
  await measure("snowpea", "snowpea", 0, 2);
  results.dps = dps;

  /* ================================================================== */
  /* 2. 181 hp must die to exactly 10 peas                              */
  /* ================================================================== */

  await phase("tenpeas", async () => {
    await removeAll();
    await clearField();
    await plant("peashooter", 0, 0);
    await spawnAt("basic", 0, 4.2);
    // Pin the target and bin anything else that appears, so the shooter is never
    // eaten mid-test and the pea count is the only thing that can end it.
    await js(`(() => {
      const g = window.ZOO.game;
      window.__Z = g.zombies.zombies[g.zombies.zombies.length - 1];
      window.__Z.baseSpeed = 0;
      return true;
    })()`);
    await adv(0.3);
    await resetCounters();
    let killed = false;
    for (let i = 0; i < 120; i++) {
      await adv(0.2);
      await js(`(() => {
        const zs = window.ZOO.game.zombies.zombies;
        for (let k = zs.length - 1; k >= 0; k--) {
          if (zs[k] === window.__Z) continue;
          window.ZOO.game.root.remove(zs[k].group);
          zs.splice(k, 1);
        }
        return true;
      })()`);
      const c = await counters();
      const gone = await js(`return window.__Z.dead;`);
      if (c.hit >= 10 || gone) { killed = true; break; }
    }
    const kill = await counters();
    const z = await js(`return [window.__Z.hp, window.__Z.dead];`);
    results.tenPeas = { hits: kill.hit, fired: kill.fired, killed, hpLeft: z[0], dead: z[1] };
    say(`10-pea kill: ${JSON.stringify(results.tenPeas)} (expect hits=10, fired=10, dead=true)`);
  });

  /* ================================================================== */
  /* 3. volley in flight + impact sweep                                 */
  /* ================================================================== */

  await phase("volley", async () => {
    await removeAll();
    await clearField();
    await plant("peashooter", 0, 1);
    await plant("repeater", 0, 3);
    await adv(0.5);
    await spawnAt("basic", 1, 5.0);
    await spawnAt("basic", 3, 6.4);
    await spawnAt("conehead", 3, 7.8);
    await resetCounters();

    const sweep = [];
    for (let i = 0; i < 30; i++) {
      await stepShot(0.05, `combat-volley-${String(i).padStart(2, "0")}.png`);
      const s = await state();
      const hits = (await counters()).hit;
      sweep.push({ i, flying: s.projectiles, hits });
      if (hits >= 1 && s.projectiles >= 2) break;
    }
    results.volleySweep = sweep.map((x) => `${x.flying}/${x.hits}`).join(" ");
    say(`volley sweep (inFlight/hits): ${results.volleySweep}`);
  });

  /* ================================================================== */
  /* 4. snow pea must set slow:true, and the shell must be visible      */
  /* ================================================================== */

  await phase("frozen", async () => {
    await removeAll();
    await clearField();
    await plant("snowpea", 0, 2);
    await adv(0.5);
    await spawnAt("basic", 2, 5.2);
    await resetCounters();

    let frozenState = null;
    for (let i = 0; i < 40; i++) {
      await adv(0.05);
      const s = await state();
      if (s.zombies[0]?.slow) {
        await sleep(45);
        frozenState = s;
        shotPaths.frozen = await shot("combat-03-frozen.png");
        break;
      }
    }
    results.frozen = frozenState
      ? { slow: frozenState.zombies[0].slow, hp: frozenState.zombies[0].hp }
      : { slow: false };
    say(`frozen: ${JSON.stringify(results.frozen)}`);

    await adv(0.3);
    await sleep(45);
    shotPaths.frozenHold = await shot("combat-03b-frozen-hold.png");
  });

  /* ================================================================== */
  /* 5. torchwood: pierceTorchwood pea becomes a fire pea for 40        */
  /* ================================================================== */

  await phase("torchwood", async () => {
    await removeAll();
    await clearField();
    await plant("torchwood", 4, 2);
    await adv(0.2);
    await spawnAt("basic", 2, 5.6);
    const before = await state();
    await js(`(() => {
      const g = window.ZOO.game;
      g.projectiles.spawn('pea', g.grid.cellCenterX(0) + 0.28, 0.62, g.grid.cellCenterZ(2), 2,
        { damage: 20, pierceTorchwood: true });
      return true;
    })()`);
    let becameFire = false;
    for (let i = 0; i < 26; i++) {
      await adv(0.05);
      const s = await state();
      if (s.projectiles > 0) {
        const kinds = await js(`return window.ZOO.game.projectiles.projectiles.map(p => p.type);`);
        if (kinds.includes("firepea") && !becameFire) {
          await sleep(45);
          shotPaths.firepea = await shot("combat-04-torchwood-firepea.png");
          becameFire = true;
        }
      }
    }
    const after = await state();
    results.torchwood = {
      hpBefore: before.zombies[0]?.hp,
      hpAfter: after.zombies[0]?.hp,
      becameFire,
    };
    say(`torchwood: ${JSON.stringify(results.torchwood)} — expect 181 -> 141 from the 40-damage impact, then burn on top`);
  });

  /* ================================================================== */
  /* 6. explosion sweep                                                 */
  /* ================================================================== */

  await phase("explosion", async () => {
    await removeAll();
    await clearField();
    await spawnAt("basic", 2, 4.6);
    await spawnAt("conehead", 2, 5.7);
    await spawnAt("basic", 1, 6.3);
    await adv(0.2);
    await js(`window.ZOO.game.fx.explosion(4.6, 2.5, 1.55, { look: 'cherry' }); return true;`);

    for (let i = 0; i < 10; i++) {
      await stepShot(0.05, `combat-05-explosion-${String(i).padStart(2, "0")}.png`);
    }
    await stepShot(0.16, "combat-06-explosion-smoke.png");
  });

  /* ================================================================== */
  /* 7. sun collect sparkle                                             */
  /* ================================================================== */

  await phase("sun", async () => {
    await clearField();
    await js(`window.ZOO.game.sunField.spawnAt(4.0, 1.5, { fromSky: false }); return true;`);
    await adv(0.05);
    await collectSun();
    await adv(0.13);
    await sleep(45);
    shotPaths.sun = await shot("combat-07-suncollect.png");
  });

  /* ================================================================== */
  /* 8. final beauty frame                                              */
  /* ================================================================== */

  await phase("final", async () => {
    await removeAll();
    await clearField();
    await plant("sunflower", 0, 0);
    await plant("sunflower", 0, 4);
    await plant("peashooter", 1, 1);
    await plant("snowpea", 1, 2);
    await plant("repeater", 1, 3);
    await plant("torchwood", 4, 1);
    await spawnAt("basic", 1, 6.0);
    await spawnAt("basic", 2, 5.2);
    await spawnAt("conehead", 3, 6.6);
    await spawnAt("buckethead", 3, 8.2);
    await adv(1.3);
    await js(`window.ZOO.game.fx.explosion(7.6, 3.5, 1.55, { look: 'cherry' }); return true;`);
    await adv(0.09);
    await sleep(60);
    shotPaths.final = await shot("combat-08-final.png");
  });

  let final = {};
  let fxStats = {};
  try {
    final = await state();
    fxStats = await js(`return JSON.parse(JSON.stringify(window.ZOO.game.fx.stats));`);
  } catch {}
  say(`final: phase=${final.phase} zombies=${final.zombies?.length} projectiles=${final.projectiles} draws=${final.drawCalls} tris=${final.triangles} fps=${final.fps}`);
  say(`fx: ${JSON.stringify(fxStats)}`);

  const errors = ctx.errors();
  say(`page errors: ${errors.length ? errors.join(" | ") : "none"}`);

  return { results, fx: fxStats, shots: shotPaths, final, errors };
}
