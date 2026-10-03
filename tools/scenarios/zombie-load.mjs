/**
 * Zombie performance probe — the number the QA critic read.
 *
 * Spawns a heavy wave (61 zombies spread over all 7 types + plants and peas)
 * and reports ZOO.state().drawCalls, triangles and renderer memory, then again
 * with the board empty, so the per-zombie call cost is measurable.
 *
 * Run: node tools\harness.mjs run tools\scenarios\zombie-load.mjs
 */
const TYPES = ["basic", "flag", "conehead", "buckethead", "newspaper", "screendoor", "football"];

export default async function zombieLoad({ page, state, sleep, say, errors }) {
  let warnings = 0;
  let lastErr = "";
  async function ev(code, tries = 60) {
    for (let i = 0; i < tries; i++) {
      try {
        return await page.evaluate(code);
      } catch (e) {
        lastErr = e.message;
        if (!/Cannot read properties of undefined|Cannot read properties of null|CDP timeout/.test(e.message)) throw e;
        warnings++;
        await sleep(400);
      }
    }
    throw new Error("page never stabilised: " + lastErr);
  }
  const prelude = `
    const Z = window.ZOO;
    Z.game.hud?.closeScreen?.();
    for (const el of document.querySelectorAll(".screen, .screen-layer > *")) el.remove();
    Z.game.phase = "playing";
    Z.game.director.enabled = false;
    Z.pause();
  `;
  /** Spawn one batch; building 35 zombies at once can outrun the CDP timeout. */
  const spawnBatch = (rep) => `
    const T = ${JSON.stringify(TYPES)};
    for (let lane = 0; lane < 5; lane++) {
      for (let i = 0; i < T.length; i++) {
        const z = Z.game.zombies.spawn(T[i], lane);
        z.group.position.x = 1.5 + i * 1.25 + ${rep} * 9;
      }
    }
  `;

  async function measure(label, setup) {
    const raw = await ev(`${prelude}\n${setup}\nZ.advanceDeterministic(0.2);\nreturn Z.state();`);
    await sleep(200);
    const s = await state().catch(() => null);
    const mem = await ev("return window.ZOO.renderer.info.memory.geometries;");
    const row = {
      label,
      zombies: s ? s.zombies.length : 0,
      plants: s ? s.plants.length : 0,
      projectiles: s ? s.projectiles : 0,
      drawCalls: s ? s.drawCalls : 0,
      triangles: s ? Math.round(s.triangles) : 0,
      geometries: mem,
      fps: s ? s.fps : 0,
    };
    say(
      `${row.label}: ${row.zombies}z ${row.plants}p -> ${row.drawCalls} calls, ${row.triangles} tris, ${row.geometries} geometries`,
    );
    return row;
  }

  const empty = await measure("empty board", `
    Z.game.zombies.reset();
    Z.game.plants.reset();
  `);

  // 7 types x 5 lanes x 2 rows = 70 zombies, plus plants. Built in two batches
  // so no single eval outruns the CDP timeout on a busy box.
  await ev(`${prelude}\nZ.game.zombies.reset();\nZ.game.plants.reset();\nZ.game.addSun(999999);\n${spawnBatch(0)}\nreturn true;`);
  await ev(`${prelude}\n${spawnBatch(1)}\nreturn true;`);
  const heavy = await measure("70 zombies + 25 plants", `
    for (let lane = 0; lane < 5; lane++) {
      for (let col = 0; col < 5; col++) {
        Z.game.plants.cooldowns.clear();
        Z.game.plants.place(col % 2 ? "peashooter" : "wallnut", col, lane);
      }
    }
  `);

  // Same again: geometry is cached per TYPE, so the renderer geometry count
  // must not grow with the number of instances.
  await ev(`${prelude}\nZ.game.zombies.reset();\nZ.game.plants.reset();\n${spawnBatch(0)}\nreturn true;`);
  await ev(`${prelude}\n${spawnBatch(1)}\nreturn true;`);
  const again = await measure("70 zombies (2nd pass)", ``);

  await ev(`${prelude}\nZ.game.zombies.reset();\nZ.game.plants.reset();\nZ.resume(); return true;`);

  return {
    empty: empty.drawCalls,
    heavy: heavy.drawCalls,
    perZombie: +((heavy.drawCalls - empty.drawCalls) / Math.max(1, heavy.zombies)).toFixed(1),
    geometriesFirst: heavy.geometries,
    geometriesSecond: again.geometries,
    warnings,
    errors: errors(),
  };
}