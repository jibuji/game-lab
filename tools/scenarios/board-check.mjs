/**
 * Board stress test: fill every lane with one of every zombie type, plus a
 * representative plant wall, then freeze and look at the picture.
 *
 * This is the shot that tells you whether the board is *readable* — can you
 * tell which lane is in trouble, does the house stay clear of column 0, does
 * the placement highlight snap where you think it does.
 */
const ZOMBIE_TYPES = ["basic", "conehead", "buckethead", "flag", "football", "newspaper", "screendoor"];

const PLANTS = [
  ["sunflower", 0, 0],
  ["sunflower", 0, 1],
  ["sunflower", 0, 2],
  ["sunflower", 0, 3],
  ["sunflower", 0, 4],
  ["peashooter", 1, 0],
  ["peashooter", 1, 1],
  ["snowpea", 1, 2],
  ["peashooter", 1, 3],
  ["repeater", 1, 4],
  ["threepeater", 2, 2],
  ["torchwood", 3, 1],
  ["torchwood", 3, 3],
  ["wallnut", 4, 0],
  ["wallnut", 4, 2],
  ["tallnut", 4, 4],
  ["chomper", 5, 1],
  ["potatomine", 5, 3],
  ["squash", 6, 0],
  ["cherrybomb", 6, 4],
  ["peashooter", 7, 1],
  ["repeater", 7, 3],
];

export default async function boardCheck({ shot, state, sleep, page, say, errors }) {
  // Leave the title screen first. `harness.mjs run` sets autoStart:false, so
  // without this every shot in this scenario is a dimmed, blurred board behind
  // the title card — and this is the scenario whose whole job is to answer
  // "is the board readable", which a title screen cannot answer.
  const started = await page.evaluate("return window.ZOO.startLevel();");
  say(`startLevel -> ${JSON.stringify(started)}`);
  if (started?.phase !== "playing") {
    say(`  ! still on phase "${started?.phase}" — these frames will not be gameplay frames`);
  }
  await page.evaluate("window.ZOO.pause(); return true;");

  const planted = await page.evaluate(`
    const list = ${JSON.stringify(PLANTS)};
    const g = window.ZOO.game;
    g.addSun(100000);
    let n = 0;
    for (const [id, col, row] of list) {
      g.plants.cooldowns.delete(id);   // recharge is not what this shot is about
      if (g.plants.place(id, col, row)) n++;
    }
    return n;
  `);

  // One of every zombie type, in every lane, spread right across the board.
  const zombies = await page.evaluate(`
    const g = window.ZOO.game;
    const types = ${JSON.stringify(ZOMBIE_TYPES)};
    const slots = [0.5, 1.8, 3.0, 4.6, 6.0, 7.2, 8.4];
    for (let row = 0; row < g.grid.rows; row++) {
      for (const t of types) g.zombies.spawn(t, row);
    }
    const zs = g.zombies.zombies;
    zs.forEach((z, i) => {
      z.group.position.x = slots[i % slots.length];
      z.group.position.z = g.grid.cellCenterZ(z.row);
      z.moving = false;
    });
    return zs.length;
  `);
  say(`board: ${zombies} zombies (${ZOMBIE_TYPES.length} types x 5 lanes), ${planted} plants`);

  // Let the loop run a few frames BEFORE freezing, so the HUD settles. This
  // scenario used to pause first and build afterwards, which left the seed bank
  // frozen at whatever affordability and recharge state it had when the level
  // began — every packet rendered dark, as if mid-cooldown, in a frame whose
  // entire job is to be an honest picture of the board AND the interface.
  await page.evaluate("window.ZOO.resume(); return true;");
  await sleep(350);
  await page.evaluate("window.ZOO.pause(); return true;");
  const packets = await page.evaluate(`
    return [...document.querySelectorAll('.seed-packet')].map((el) => ({
      id: el.dataset.id,
      cooling: el.classList.contains('cooling'),
      poor: el.classList.contains('poor'),
      blocked: el.classList.contains('blocked'),
    }));
  `);
  const stale = packets.filter((p) => p.cooling || p.poor);
  say(`seed bank: ${packets.length} packets, ${stale.length} showing cooling/poor${stale.length ? " (" + stale.map((p) => p.id).join(",") + ")" : ""}`);

  await sleep(400);
  await shot("board-full.png");

  // Hover a legal cell, then an occupied one, to prove the highlight reads.
  await page.evaluate("window.ZOO.select('peashooter'); return true;");
  let c = await page.evaluate("return window.ZOO.cellToScreen(6, 2);");
  await page.mouseMove(c.x, c.y);
  await sleep(250);
  await shot("board-highlight-ok.png");

  c = await page.evaluate("return window.ZOO.cellToScreen(1, 2);");
  await page.mouseMove(c.x, c.y);
  await sleep(250);
  await shot("board-highlight-bad.png");

  const s = await state();
  say(
    `state: zombies=${s.zombies.length} plants=${s.plants.length} ` +
      `drawCalls=${s.drawCalls} tris=${s.triangles} fps=${s.fps}`,
  );
  const errs = errors();
  if (errs.length) say(`errors: ${errs.join(" | ")}`);
  return {
    report: [{ zombies: s.zombies.length, plants: s.plants.length, drawCalls: s.drawCalls }],
    errors: errs,
  };
}
