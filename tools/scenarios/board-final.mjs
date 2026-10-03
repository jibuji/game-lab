/**
 * Board final check — the shot the whole art direction is judged on.
 *
 * One of every plant type laid across all nine columns and five lanes, one of
 * every zombie type in every lane, then a full-resolution look plus a tight
 * crop of the left edge (the cottage) and a real-mouse click into column 0 to
 * prove the leftmost column is neither hidden nor unclickable.
 */
import fs from "node:fs";
import path from "node:path";

const ZOMBIE_TYPES = ["basic", "conehead", "buckethead", "flag", "football", "newspaper", "screendoor"];

/**
 * Every plant type, packed so the lawn reads full the way PvZ's does.
 * (0, 0) is deliberately left empty — it is the cell the real-mouse column-0
 * click test plants into, and a test that clicks an occupied cell proves
 * nothing.
 */
const PLANTS = [
  ["peashooter", 1, 0], ["wallnut", 2, 0], ["snowpea", 3, 0], ["repeater", 4, 0],
  ["peashooter", 5, 0], ["wallnut", 6, 0], ["peashooter", 7, 0], ["repeater", 8, 0],

  ["sunflower", 0, 1], ["peashooter", 1, 1], ["torchwood", 2, 1], ["repeater", 3, 1], ["peashooter", 4, 1],
  ["wallnut", 5, 1], ["peashooter", 6, 1], ["snowpea", 7, 1], ["repeater", 8, 1],

  ["sunflower", 0, 2], ["peashooter", 1, 2], ["threepeater", 2, 2], ["peashooter", 3, 2], ["torchwood", 4, 2],
  ["wallnut", 5, 2], ["peashooter", 6, 2], ["chomper", 7, 2], ["wallnut", 8, 2],

  ["sunflower", 0, 3], ["peashooter", 1, 3], ["repeater", 2, 3], ["potatomine", 3, 3], ["peashooter", 4, 3],
  ["tallnut", 5, 3], ["peashooter", 6, 3], ["snowpea", 7, 3], ["wallnut", 8, 3],

  ["sunflower", 0, 4], ["peashooter", 1, 4], ["repeater", 2, 4], ["peashooter", 3, 4], ["wallnut", 4, 4],
  ["peashooter", 5, 4], ["torchwood", 6, 4], ["chomper", 7, 4], ["peashooter", 8, 4],
];

/** One-shot plants go in last, while paused, so they are still in the picture. */
const ONESHOT = [
  ["squash", 0, 2],
  ["cherrybomb", 8, 0],
  ["jalapeno", 8, 2],
];

/** Slot x positions the zombies are posed into, left to right. */
const SLOTS = [1.4, 2.6, 3.7, 4.8, 6.0, 7.1, 8.2];

export default async function boardFinal({ shot, state, advance, sleep, page, say, errors, addSun }) {
  // The game opens on a title screen. Without this the board is never really
  // playing and a real-mouse click into column 0 is rejected for the wrong
  // reason, which would make the test meaningless.
  await page.evaluate("window.ZOO.startLevel(); return true;");
  await sleep(300);

  // Framing facts, straight off the rig — the numbers the composition claims.
  const rig = await page.evaluate(`
    const r = window.ZOO.cameraRig;
    const c = r.camera;
    const P = (x, y, z) => { const s = window.ZOO.worldToScreen(x, y, z); return [Math.round(s.x), Math.round(s.y)]; };
    return {
      d: +r.fitDistance.toFixed(2), fov: +(r.fov * 180 / Math.PI).toFixed(2), aspect: +r.aspect.toFixed(3),
      viewport: [r.viewportW, r.viewportH], inner: [innerWidth, innerHeight], dpr: devicePixelRatio,
      zoom: r.zoom,
      lawnL: P(0, 0, 5), lawnR: P(9, 0, 5), lawnFarL: P(0, 0, 0), lawnFarR: P(9, 0, 0),
      houseL: P(-2.2, 2.45, 0.62), houseR: P(-0.78, 0, 1.1), houseBase: P(-1.5, 0, 0.62), houseRidge: P(-1.5, 2.18, 0.62),
      mower: P(9.62, 0.2, 0), plantTopFar: P(0, 1.45, 0),
    };
  `);
  say(`rig: ${JSON.stringify(rig)}`);

  const planted = await page.evaluate(`
    const g = window.ZOO.game;
    g.addSun(100000);
    let n = 0;
    for (const [id, col, row] of ${JSON.stringify(PLANTS)}) {
      g.plants.cooldowns.delete(id);
      if (g.plants.place(id, col, row)) n++;
    }
    return n;
  `);
  say(`planted ${planted}/${PLANTS.length} (13 plant types, 5 lanes x 9 columns)`);

  const spawned = await page.evaluate(`
    const g = window.ZOO.game;
    for (let row = 0; row < g.grid.rows; row++) {
      for (const t of ${JSON.stringify(ZOMBIE_TYPES)}) g.zombies.spawn(t, row);
    }
    return g.zombies.zombies.length;
  `);
  say(`spawned ${spawned} zombies (${ZOMBIE_TYPES.length} types x 5 lanes)`);

  // Let the plants finish their stand-up and the board start shooting.
  await advance(2.2);
  await sleep(300);

  // Freeze, then pose the cast so the picture is composed rather than caught.
  await page.evaluate("window.ZOO.pause(); return true;");
  await page.evaluate(`
    const g = window.ZOO.game;
    const slots = ${JSON.stringify(SLOTS)};
    g.zombies.zombies.forEach((z, i) => {
      z.group.position.x = slots[i % slots.length] + g.grid.cellCenterX(0);
      z.group.position.z = g.grid.cellCenterZ(z.row);
      z.moving = false;
    });
    g.projectiles.projectiles.length = 0;
    return true;
  `);
  await page.evaluate(`
    const g = window.ZOO.game;
    for (const [id, col, row] of ${JSON.stringify(ONESHOT)}) {
      g.plants.cooldowns.delete(id);
      g.plants.place(id, col, row);
    }
    return true;
  `);
  await sleep(250);

  const full = await shot("board-final.png");

  // Tight crop of the left edge: the cottage and column 0, side by side.
  const vp = await page.evaluate("return { w: innerWidth, h: innerHeight };");
  const clipW = Math.round(vp.w * 0.3);
  const clipH = Math.round(vp.h * 0.78);
  const { data } = await page.s("Page.captureScreenshot", {
    format: "png",
    captureBeyondViewport: false,
    clip: { x: 0, y: 0, width: clipW, height: clipH, scale: 2 },
  });
  const left = path.join(path.dirname(full), "board-final-left.png");
  fs.writeFileSync(left, Buffer.from(data, "base64"));
  say(`crops: ${full} + ${left}`);

  /* ---- column 0 must be visible AND clickable through the real path ---- */
  await page.evaluate("window.ZOO.resume(); return true;");
  await addSun(5000);
  const before = await state();
  const packet = await page.evaluate(`
    const el = document.querySelector('.seed-packet[data-id="squash"]');
    if (!el) return null;
    const r = el.getBoundingClientRect();
    return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
  `);
  let col0 = { ok: false, reason: "no squash packet" };
  if (packet) {
    await page.click(packet.x, packet.y);
    // (0, 0) is the empty top-left cell: the one the house must never cover.
    const cell = await page.evaluate("return window.ZOO.cellToScreen(0, 0);");
    const onScreen = cell.x > 0 && cell.x < vp.w && cell.y > 0 && cell.y < vp.h;
    say(`column 0 lane 0 centre is at client ${Math.round(cell.x)},${Math.round(cell.y)} of ${vp.w}x${vp.h} (on screen: ${onScreen})`);
    await page.click(cell.x, cell.y);
    await sleep(250);
    const after = await state();
    const hit = after.plants.some((p) => p.col === 0 && p.row === 0 && p.type === "squash");
    col0 = { ok: hit && onScreen, added: after.plants.length - before.plants.length };
    say(
      `column 0 click -> ${hit ? "PLANTED" : "FAILED"} ` +
        `(+${after.plants.length - before.plants.length} plant, on screen: ${onScreen})`,
    );
  }
  await sleep(150);
  await shot("board-final-col0.png");

  const s = await state();
  say(`state: phase=${s.phase} plants=${s.plants.length} zombies=${s.zombies.length} drawCalls=${s.drawCalls} tris=${s.triangles} fps=${s.fps}`);
  const errs = errors();
  if (errs.length) say(`errors: ${errs.join(" | ")}`);
  return {
    report: [
      { plants: s.plants.length, zombies: s.zombies.length, drawCalls: s.drawCalls, column0Click: col0.ok },
    ],
    errors: errs,
  };
}
