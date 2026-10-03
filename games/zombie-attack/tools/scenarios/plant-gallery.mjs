/**
 * Plant gallery — every one of the 13 plants, on the lawn at once, plus
 * close-ups so each model can actually be judged at a glance.
 *
 * Recharges: the first two plantings go through the real UI path with
 * `advance()` between them, which is how a player clears a packet. After that
 * the gallery clears the cooldown map directly — 45 real recharges would mean
 * ~15 simulated minutes and the lawn would be overrun before the shot is taken.
 */

const COLUMNS = [
  "sunflower",
  "peashooter",
  "wallnut",
  "snowpea",
  "repeater",
  "potatomine",
  "squash",
];
const LAST_COL = ["chomper", "threepeater", "torchwood", "tallnut"]; // rows 0..3
/** The two instant plants cannot be in LAYOUT: they detonate during the 16s
 *  settle. They are planted just before the board frame instead, so that frame
 *  really does show all thirteen. */
const INSTANT = [
  ["cherrybomb", 7, 4],
  ["jalapeno", 8, 2],
];
const ALL_TYPES = [...COLUMNS, ...LAST_COL, ...INSTANT.map((i) => i[0])];

const LAYOUT = [];
for (let c = 0; c < COLUMNS.length; c++) for (let row = 0; row < 5; row++) LAYOUT.push([COLUMNS[c], c, row]);
for (let row = 0; row < LAST_COL.length; row++) LAYOUT.push([LAST_COL[row], 7, row]);

export default async function plantGallery(ctx) {
  await ensureZoo(ctx.page);
  // Other agents are editing files, so Vite can full-reload the page mid-run
  // and take the whole lawn with it. Retry the build from scratch if so.
  let last;
  for (let attempt = 1; attempt <= 10; attempt++) {
    try {
      await ctx.page.waitForFunction("window.__READY__ === true && !!window.ZOO", { timeoutMs: 25000 });
      await enterLevel(ctx.page);
      return await build(ctx);
    } catch (e) {
      last = e;
      ctx.say(`attempt ${attempt} failed (${String(e.message).slice(0, 70)}) — rebuilding`);
      // Other agents are mid-edit; give Vite a moment to settle so the retry
      // is not immediately killed by the next HMR full-reload.
      await ctx.sleep(2500);
      await ensureZoo(ctx.page);
    }
  }
  throw last;
}

/**
 * TEMPORARY shim, delete when src/debug.js is fixed: installDebugApi() there
 * references a bare `audio` it never destructured, so it throws, window.ZOO is
 * never created and __READY__ is never set. Seeding a global `audio` before the
 * module runs makes the bare identifier resolve and lets the critic API install.
 * Harmless once the bug is gone (the shim is only installed if ZOO is missing).
 */
/**
 * The game opens on a title screen with a seed chooser, and the sim is frozen
 * behind it. Get into the level the way a player does: click through the
 * chooser. Falls back to the HUD's own beginLevel() if the DOM moves.
 */
async function enterLevel(page) {
  const phase = () => page.evaluate("return window.ZOO.state().phase;").catch(() => null);
  if ((await phase()) !== "title") return;
  const click = (re) =>
    page.evaluate(`
      const b = [...document.querySelectorAll('button')]
        .find((el) => new RegExp(${JSON.stringify(re)}, 'i').test((el.textContent || '').trim()));
      if (b) b.click();
      return !!b;
    `, {}).catch(() => false);
  await click("choose your seeds|seed bank");
  await page.evaluate("return new Promise(r => setTimeout(r, 400));").catch(() => {});
  await click("start the level|^start|begin|play");
  await page.waitForFunction("window.ZOO.state().phase === 'playing'", { timeoutMs: 4000 }).catch(async () => {
    await page.evaluate("window.ZOO.game.hud?.beginLevel?.(); return true;").catch(() => {});
  });
  await page.waitForFunction("window.ZOO.state().phase === 'playing'", { timeoutMs: 8000 }).catch(() => {});
}

async function ensureZoo(page) {
  try {
    if (await page.evaluate("return !!(window.ZOO);")) return;
    await page.s("Page.addScriptToEvaluateOnNewDocument", {
      source: "if (typeof window.audio === 'undefined') window.audio = {};",
    });
    await page.goto("http://127.0.0.1:5180/", { waitLoad: false });
  } catch {
    /* the integrator's fix has landed, or the harness owns this — not fatal */
  }
}

async function build({ page, shot, state, advance, sleep, pickPlant, addSun, say }) {
  const failures = [];

  /* The board frame is the one that decides this scenario, and it has to be at
   * 1920x1080 at TRUE BOARD SCALE: plants are ~5% of a cell wide of outline and
   * ~90px tall there, and every readability question ("can I name that from
   * across the lawn?") is a question about that frame. The harness viewport is
   * whatever the caller passed, so the scenario sets the size it needs and
   * restores it — iterating at --w 1280 --h 720 still yields the 1080p board
   * frame, and the close-ups drop back to 720p because SwiftShader pays for
   * every pixel in software. */
  const BOARD_W = 1920;
  const BOARD_H = 1080;
  const CLOSE_W = 1280;
  const CLOSE_H = 720;
  const homeW = await page.evaluate("return [window.innerWidth, window.innerHeight];").catch(() => [1280, 720]);
  const setSize = async (w, h) => {
    await page.setViewport(w, h, 1);
    // The camera rig re-fits on resize; give it a frame to do it and a frame
    // for the renderer to present, or the capture is a half-fitted board.
    await sleep(320);
    await page.evaluate("return new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)));").catch(() => {});
  };

  /** Aim the camera rig at a patch of lawn. The rig owns the camera, so this
   *  narrows the rig's composition rectangle rather than moving the camera.
   *  `_cornerSpec` is the rig's cached corner list, built once in its
   *  constructor — editing `frame` alone changes nothing, so it is rebuilt
   *  here too. Without this the close-ups silently render the wide shot. */
  /**
   * Park the camera on a patch of lawn for a close-up.
   *
   * Deliberately does NOT use the rig's composition rectangle: that rig is being
   * rewritten while this runs and its fit-solve internals keep changing shape.
   * Instead the rig's per-frame update is muted once and the camera is driven
   * directly, which cannot silently no-op into another wide shot.
   */
  const look = (cx, cz, halfW) =>
    page.evaluate(`
      const r = window.ZOO.cameraRig;
      if (!r.__origUpdate) { r.__origUpdate = r.update; r.update = () => {}; }
      const cam = r.camera;
      const el = 36 * Math.PI / 180;
      const aspect = window.innerWidth / window.innerHeight;
      const vfov = 13 * Math.PI / 180;
      const hfov = 2 * Math.atan(Math.tan(vfov / 2) * aspect);
      // Frame on width; the 36-degree pitch then decides how many rows fit.
      const d = (${halfW} / Math.tan(hfov / 2)) * 1.06;
      cam.fov = 13;
      cam.aspect = aspect;
      cam.updateProjectionMatrix();
      cam.position.set(${cx}, 0.35 + Math.sin(el) * d, ${cz} + Math.cos(el) * d);
      cam.lookAt(${cx}, 0.28, ${cz});
      cam.updateMatrixWorld(true);
      return [d, cam.fov];
    `);
  const lookHome = () =>
    page.evaluate(`
      const r = window.ZOO.cameraRig;
      if (r.__origUpdate) { r.update = r.__origUpdate; r.__origUpdate = null; }
      r.setViewport(window.innerWidth, window.innerHeight);
      return true;
    `);

  const plant = (id, col, row) =>
    page.evaluate(`
      const z = window.ZOO;
      z.game.plants.cooldowns.delete(${JSON.stringify(id)});
      z.addSun(2000);
      return z.plant(${JSON.stringify(id)}, ${col}, ${row});
    `);

  await addSun(50000);
  await enterLevel(page);
  await addSun(50000);
  // Wipe first. Another agent saving a file reloads the page, the outer retry
  // loop re-enters, and without this the re-entry keeps the PREVIOUS attempt's
  // lawn — which by then has Cherry Bomb and Jalapeno sitting in the cells
  // Threepeater and Tall-nut belong in. The plant count still passes the guard
  // below, so the gallery silently ships the wrong thirteen.
  await page.evaluate(`
    const z = window.ZOO;
    for (const p of z.state().plants) z.remove(p.col, p.row);
    z.game.plants.cooldowns.clear();
    z.addSun(50000);
    return z.state().plants.length;
  `);
  await advance(0.5);

  // Two plantings through the real packet + cell click path, with real time.
  await pickPlant("sunflower", 0, 0);
  await advance(8);
  await pickPlant("peashooter", 1, 0);
  await advance(8);

  for (const [id, col, row] of LAYOUT) {
    const ok = await plant(id, col, row);
    if (!ok && !((id === "sunflower" || id === "peashooter") && row === 0)) failures.push(`${id}@${col},${row}`);
    await advance(0.08);
  }
  say(`placed ${LAYOUT.length - failures.length}/${LAYOUT.length}${failures.length ? " FAILED " + failures.join(",") : ""}`);

  // Let the plant-in pops finish and arm the potato mines.
  await advance(16);
  await page.evaluate("return window.ZOO.collectAllSun();");
  await sleep(400);

  const s1 = await state();
  // A Vite full-reload from another agent's save wipes the lawn without
  // throwing; notice it here so the outer loop rebuilds instead of shooting a
  // picture of an empty lawn.
  if (s1.plants.length < LAYOUT.length - 2) {
    throw new Error(`board lost ${LAYOUT.length - s1.plants.length} plants — page reloaded`);
  }
  const byType = {};
  for (const p of s1.plants) byType[p.type] = (byType[p.type] ?? 0) + 1;
  say(`gallery: plants=${s1.plants.length} types=${Object.keys(byType).length} phase=${s1.phase} draws=${s1.drawCalls} tris=${Math.round(s1.triangles)}`);
  say(`per type: ${JSON.stringify(byType)}`);
  const shots = [];
  /** Software rendering makes a capture take 30-150s of REAL time, and the loop
   *  keeps simulating straight through it. Freeze the sim for the capture, or
   *  an "armed" frame is really a frame of whatever happened a minute later. */
  const snap = async (name) => {
    await page.evaluate("window.ZOO.pause(); return true;").catch(() => {});
    await sleep(300);
    const p = await shot(name);
    await page.evaluate("window.ZOO.resume(); return true;").catch(() => {});
    return p;
  };

  /* ---- THE frame: all 13 plants, whole board, 1920x1080, home camera ----
   * The two instant plants go in last so the frame really does show all
   * thirteen. Order matters twice over: the sim must be RUNNING while they are
   * planted and advanced, or their art never gets its first update and they
   * render as flat brown slivers on the grass; and it must be PAUSED across the
   * resize and the capture, because the Cherry Bomb's fuse is 1.1s and
   * resizing plus settling the camera burns most of that — an unpaused run
   * detonates it mid-shot and its flash covers the four plants behind it. */
  for (const [id, col, row] of INSTANT) await plant(id, col, row);
  await advance(0.35);
  await page.evaluate("window.ZOO.pause(); return true;");
  const board = await state();
  const boardTypes = {};
  for (const p of board.plants) boardTypes[p.type] = (boardTypes[p.type] ?? 0) + 1;
  const missing = ALL_TYPES.filter((t) => !boardTypes[t]);
  if (missing.length) throw new Error(`board frame would ship without: ${missing.join(",")}`);
  say(`board frame types: ${Object.keys(boardTypes).length}/13 plants=${board.plants.length}`);

  await setSize(BOARD_W, BOARD_H);
  await lookHome();
  await sleep(400);
  const boardShot = await shot("plants-01-board-1920.png");
  shots.push(boardShot);
  /* Clear the fuse before resuming. The Cherry Bomb's detonation drives a
   * full-screen KABOOM banner and a yellow wash that stay up long enough to
   * cover every later close-up — including the Chomper, which is the one plant
   * on the board this scenario most needs to look at. */
  await page.evaluate(`
    const z = window.ZOO;
    for (const p of z.state().plants) if (p.type === 'cherrybomb' || p.type === 'jalapeno') z.remove(p.col, p.row);
    return z.state().plants.length;
  `);
  await page.evaluate("window.ZOO.resume(); return true;").catch(() => {});
  say(`plants-01-board-1920.png: ${BOARD_W}x${BOARD_H}, plants=${board.plants.length}, draws=${board.drawCalls}`);

  /* ---- a second, smaller read of the same board, for quick diffing ---- */
  await setSize(CLOSE_W, CLOSE_H);
  await lookHome();
  await sleep(300);
  shots.push(await snap("plants-01b-board-1280.png"));

  /* ---- close-ups: small patches only. SwiftShader fills pixels in software,
     so a close-up of fifteen outlined plants blows the capture budget. Two
     columns, three rows, and the shadow pass parked. ---- */
  await page.evaluate("window.ZOO.renderer.shadowMap.autoUpdate = false; return true;");
  const closeup = async (cx, cz, hw, name) => {
    const fit = await look(cx, cz, hw);
    shots.push(await snap(name));
    say(`${name}: dist=${Number(fit[0]).toFixed(1)} fov=${Number(fit[1]).toFixed(1)}`);
  };

  await closeup(1.0, 2.0, 1.55, "plants-02-closeup-A.png"); // sunflower / peashooter
  await closeup(3.0, 2.0, 1.55, "plants-03-closeup-B.png"); // wall-nut / snow pea
  await closeup(5.0, 2.0, 1.55, "plants-04-closeup-C.png"); // repeater / potato mine
  await closeup(7.0, 1.9, 1.75, "plants-05-closeup-D.png"); // squash / chomper / 3peater / torch / tall-nut

  /* The two A/B pairs the previous pass reported as its own weak spots.
   * Peashooter is column 1 and Repeater is column 4, so one frame holds both
   * and the only question left is "could a player tell them apart?". */
  await closeup(3.5, 2.0, 2.2, "plants-08-repeater-vs-peashooter.png");
  /* The Chomper sits in the top row of column 7, which the seed bank covers in
   * a wide patch — the earlier frame cropped it and the jaw was never actually
   * judged. Park on it alone. */
  await closeup(8.0, 0.35, 1.7, "plants-10-chomper.png");

  /* The two nuts never sit near each other on a real lawn, so a still frame
   * of the bank cannot answer "which nut is which". Plant a matched pair in
   * free cells (6,2)/(6,3) and shoot them side by side, then put the Squash
   * back so the board frame stays honest. */
  await page.evaluate(`
    const z = window.ZOO;
    z.game.plants.cooldowns.clear();
    z.remove(6, 2); z.remove(6, 3);
    z.addSun(2000);
    z.plant('wallnut', 6, 2);
    z.plant('tallnut', 6, 3);
    return true;
  `);
  await advance(1.2);
  await closeup(7.0, 2.5, 1.7, "plants-09-wallnut-vs-tallnut.png");
  await page.evaluate(`
    const z = window.ZOO;
    z.game.plants.cooldowns.clear();
    z.remove(6, 2); z.remove(6, 3);
    z.addSun(2000);
    z.plant('squash', 6, 2);
    z.plant('squash', 6, 3);
    return true;
  `);
  await advance(1.0);

  await page.evaluate("window.ZOO.renderer.shadowMap.autoUpdate = true; return true;");
  await lookHome();
  await sleep(250);

  /* ---- the two instant plants, caught while they are still swelling ---- */
  await page.evaluate(`
    const z = window.ZOO;
    z.game.plants.cooldowns.clear();
    z.remove(7, 1); z.remove(7, 3);
    z.addSun(2000);
    z.plant('cherrybomb', 7, 1);
    z.plant('jalapeno', 7, 3);
    return true;
  `);
  await advance(0.72);
  await look(7.4, 2.6, 2.2);
  shots.push(await snap("plants-06-armed.png")); // cherry bomb + jalapeno charging
  await lookHome();
  await sleep(200);

  /* ---- combat frame: zombies walk into the line ---- */
  await page.evaluate(`
    const z = window.ZOO;
    z.spawn('basic', 0); z.spawn('conehead', 1); z.spawn('buckethead', 2);
    z.spawn('football', 3); z.spawn('screendoor', 4); z.spawn('newspaper', 2);
    z.spawn('flag', 1); z.spawn('basic', 3); z.spawn('conehead', 4);
    return true;
  `);
  await advance(4.5);
  const s2 = await state();
  if (s2.zombies.length < 4) throw new Error("combat setup lost — page reloaded");
  say(`combat: phase=${s2.phase} zombies=${s2.zombies.length} plants=${s2.plants.length} draws=${s2.drawCalls}`);
  await look(6.8, 2.5, 2.7);
  shots.push(await snap("plants-07-combat.png"));

  const errs = page.pageErrors.concat(page.consoleLog.filter((c) => c.type === "error").map((c) => c.text));
  await setSize(homeW[0], homeW[1]);
  return { shots, errors: errs, gallery: s1, combat: s2, failures };
}
