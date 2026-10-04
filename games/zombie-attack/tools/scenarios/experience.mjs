/**
 * Regression gate for the three experience bugs reported by hand:
 *
 *   1. sun that cannot be collected, and does not seem to expire
 *   2. the seed staying selected after a plant, so a sun click plants instead
 *   3. cherry bomb "next to a zombie": nothing happens, or the plant refuses
 *
 * Every number in here was measured first and the threshold set from the
 * measurement, not chosen to make the test green. The old pickup rule was
 * `PICKUP_RADIUS + PAD + |y| * 1.9`; tools/scenarios/measure-sun-click.mjs
 * measured 2.03 cells of reach at rest, which swallowed clicks meant for 13 of
 * the 45 cells on the board.
 */
export default async function regression(ctx) {
  const { page, run, sleep, say } = ctx;
  let checks = 0;
  let failed = 0;
  const ok = (name, cond, detail = "") => {
    checks++;
    if (!cond) failed++;
    say(`${cond ? "  ok  " : "  FAIL"} ${name}${detail ? " — " + detail : ""}`);
  };

  /**
   * The clock is frozen for the whole run.
   *
   * A sun is a moving object, and every check here measures where it is drawn
   * and then clicks that point. With the real-time loop running, the gap between
   * the two calls is enough for a falling sun to move: measured 295 px of drift
   * at y=3.6, which is a miss no amount of correctness in tryCollect() can fix.
   * Time only moves when a check asks for it, via advanceDeterministic().
   */
  const advance = (s) => run(`window.ZOO.advanceDeterministic(${s}); return true;`);

  const click = async (x, y) => {
    await page.click(x, y);
    await sleep(35);
  };

  await run("window.ZOO.startLevel(null, 20240101); return true;");
  await advance(0.4);
  await run("window.ZOO.pause(); return true;");

  /* ==================================================================
   * 1a. Clicking a sun exactly where it is drawn collects it — in EVERY
   *     row, including the back row where the click's ray leaves the lawn.
   * ================================================================== */
  say("");
  say("--- 1a: every sun on the board is collectable by clicking it ---");
  const spots = [];
  for (let row = 0; row < 5; row++) for (const col of [0, 4, 8]) spots.push({ col, row });
  await run(`
    const g = window.ZOO.game;
    g.sunField.suns.length = 0;
    for (const s of ${JSON.stringify(spots)}) {
      g.sunField.spawnAt(g.grid.cellCenterX(s.col), g.grid.cellCenterZ(s.row), { fromSky: false });
    }
    return g.sunField.suns.length;
  `);
  let hit = 0;
  const misses = [];
  for (let i = 0; i < spots.length; i++) {
    const info = await run(`
      const s = window.ZOO.game.sunField.suns.find(q => !q.collected);
      if (!s) return null;
      return { x: s.position.x, y: s.position.y, z: s.position.z };
    `);
    if (!info) continue;
    const before = await run("return window.ZOO.game.sun;");
    const pt = await run(`return window.ZOO.worldToScreen(${info.x}, ${info.y}, ${info.z});`);
    await click(pt.x, pt.y);
    const after = await run("return window.ZOO.game.sun;");
    if (after > before) hit++;
    else misses.push(`row${spots[i].row}col${spots[i].col}`);
  }
  ok(`clicking the drawn sun collects it (${hit}/${spots.length})`, hit === spots.length, misses.join(","));

  /* ==================================================================
   * 1b. A falling sky sun, clicked where it is drawn, is collectable.
   *     This is the case the old height-scaled radius was invented for; the
   *     new screen-space rule has to keep it working without the lawn cost.
   * ================================================================== */
  say("");
  say("--- 1b: a sky sun mid-fall is collectable ---");
  const heights = [1.2, 2.4, 3.6];
  let skyHit = 0;
  const skyDetail = [];
  for (const y of heights) {
    await run(`
      const g = window.ZOO.game;
      g.sunField.suns.length = 0;
      const s = g.sunField.spawnAt(g.grid.cellCenterX(4), g.grid.cellCenterZ(2), { fromSky: true });
      s.landed = true; s.position.y = ${y}; s.group.visible = true;
      return true;
    `);
    const before = await run("return window.ZOO.game.sun;");
    const pt = await run(`
      const s = window.ZOO.game.sunField.suns[0];
      return window.ZOO.worldToScreen(s.position.x, s.position.y, s.position.z);
    `);
    // Measure the same numbers tryCollect sees, so a miss says WHY.
    const probe = await run(`
      const g = window.ZOO.game;
      const s = g.sunField.suns[0];
      const rect = g.input._rect;
      const px = ${pt.x}, py = ${pt.y};
      const pick = s.screenPick({ x: px, y: py }, g.input.camera, rect);
      return {
        click: { x: Math.round(px), y: Math.round(py) },
        inViewport: px >= 0 && py >= 0 && px <= rect.width && py <= rect.height,
        rect: { w: Math.round(rect.width), h: Math.round(rect.height) },
        ballScore: pick ? +pick.ball.toFixed(2) : null,
        shadowScore: pick ? +pick.shadow.toFixed(2) : null,
        elementAtPoint: (() => {
          const e = document.elementFromPoint(px, py);
          return e ? (e.tagName + (e.id ? '#' + e.id : '') + (e.className ? '.' + String(e.className).split(' ')[0] : '')) : null;
        })(),
      };
    `);
    await click(pt.x, pt.y);
    const after = await run("return window.ZOO.game.sun;");
    if (after > before) skyHit++;
    else skyDetail.push(`y=${y}: ${JSON.stringify(probe)}`);
  }
  ok(`sky sun collected at every height (${skyHit}/${heights.length})`, skyHit === heights.length, skyDetail.join(" | "));

  /* ==================================================================
   * 1c. Sun does expire, and the fade is visible before it goes.
   * ================================================================== */
  say("");
  say("--- 1c: an uncollected sun fades and is removed ---");
  await run(`
    const g = window.ZOO.game;
    g.sunField.suns.length = 0;
    const s = g.sunField.spawnAt(g.grid.cellCenterX(4), g.grid.cellCenterZ(2), { fromSky: false });
    s.__probe = 1; return true;
  `);
  let fadedBelow = 1;
  let vanished = false;
  for (let i = 0; i < 10; i++) {
    await advance(1.5);
    const s = await run(`
      const s = window.ZOO.game.sunField.suns.find(q => q.__probe === 1);
      return s ? { life: +s.life.toFixed(2), fade: +s.fade.toFixed(2) } : null;
    `);
    if (!s) {
      vanished = true;
      break;
    }
    if (s.fade < fadedBelow) fadedBelow = s.fade;
  }
  ok("uncollected sun is removed within its lifetime", vanished);
  ok("uncollected sun visibly fades before it goes", fadedBelow < 0.5, `min fade seen ${fadedBelow}`);

  /* ==================================================================
   * 2a. Planting consumes the selection, like PvZ.
   * ================================================================== */
  say("");
  say("--- 2a: the seed goes back in the bank after planting ---");
  // Sky sun keeps falling during every advance() in this file, and a coin
  // parked on the cell under test would be collected — correctly — instead of
  // planted, which makes this block flaky for a reason that has nothing to do
  // with what it is testing. The lawn is cleared; block 3 covers the sun.
  await run("const g = window.ZOO.game; g.sunField.suns.length = 0; g.addSun(3000); return true;");
  const pkt = await run(`
    window.ZOO.game.sunField.suns.length = 0;
    const el = document.querySelector('.seed-packet[data-id="peashooter"]');
    const b = el.getBoundingClientRect();
    return { x: b.left + b.width/2, y: b.top + b.height/2 };
  `);
  await click(pkt.x, pkt.y);
  const picked = await run("return window.ZOO.game.input.selected;");
  const cellA = await run("return window.ZOO.cellToScreen(2, 2);");
  await click(cellA.x, cellA.y);
  const afterPlant = await run(`
    const g = window.ZOO.game;
    return { selected: g.input.selected, planted: !!g.plants.plantAt(2,2), ghost: g.input.ghostRoot.visible };
  `);
  ok("clicking a packet selects it", picked === "peashooter", String(picked));
  ok("clicking a cell plants it", afterPlant.planted);
  ok("planting clears the selection (PvZ parity)", afterPlant.selected === null, `selected=${afterPlant.selected}`);
  ok("the held preview is dropped too", afterPlant.ghost === false);

  /* ==================================================================
   * 2b. A second click on empty lawn does NOT plant again.
   *     This is the damage the persisting selection did.
   * ================================================================== */
  const countBefore = await run("return window.ZOO.state().plants.length;");
  await run("window.ZOO.game.sunField.suns.length = 0; return true;");
  const cellB = await run("return window.ZOO.cellToScreen(2, 3);");
  await click(cellB.x, cellB.y);
  const countAfter = await run("return window.ZOO.state().plants.length;");
  ok("a later click on empty lawn plants nothing", countBefore === countAfter, `${countBefore} -> ${countAfter}`);

  /* ==================================================================
   * 2c. A click on a sun gathers it, and never plants.
   * ================================================================== */
  say("");
  say("--- 2c: a sun click gathers, it does not plant ---");
  await run(`
    const g = window.ZOO.game;
    g.input.select("peashooter");
    g.sunField.suns.length = 0;
    g.sunField.spawnAt(g.grid.cellCenterX(5), g.grid.cellCenterZ(3), { fromSky: false });
    return true;
  `);
  const sunPt = await run(`
    const s = window.ZOO.game.sunField.suns[0];
    return window.ZOO.worldToScreen(s.position.x, s.position.y, s.position.z);
  `);
  const pre = await run("const g = window.ZOO.game; return { sun: g.sun, plants: window.ZOO.state().plants.length, sel: g.input.selected };");
  await click(sunPt.x, sunPt.y);
  const post = await run("const g = window.ZOO.game; return { sun: g.sun, plants: window.ZOO.state().plants.length, sel: g.input.selected };");
  ok("clicking a sun with a seed held collects the sun", post.sun > pre.sun, `${pre.sun} -> ${post.sun}`);
  ok("…and plants nothing", post.plants === pre.plants, `${pre.plants} -> ${post.plants}`);
  ok("…and keeps the seed in hand", post.sel === "peashooter", String(post.sel));

  /* ==================================================================
   * 3. A sun must NOT hijack a click meant for the cell beside it.
   *     This is the defect that produced "I clicked to plant and nothing
   *     happened": the old 2.03-cell reach swallowed the click silently.
   * ================================================================== */
  say("");
  say("--- 3: a sun beside a cell does not steal that cell's click ---");
  let hijacks = 0;
  const tried = [];
  // The three directions where the clickable area must NOT reach the next cell.
  // Measured with tools/scenarios/_measure-sun-margin.mjs, a resting sun scores
  // 1.52 / 1.54 to the left and right and 1.15 to the row nearer the camera,
  // against 1.0 for "last pixel that still collects".
  for (const [sc, sr, dc, dr] of [
    [5, 3, 1, 0],
    [5, 2, 1, 0],
    [4, 3, -1, 0],
    [5, 3, 0, 1],
    [4, 1, 0, 1],
  ]) {
    await run(`
      const g = window.ZOO.game;
      g.plants.plants.clear();
      g.plants.dying.length = 0;
      g.plants.cooldowns.clear();
      g.input.clearSelection();
      g.input.select("sunflower");
      g.sunField.suns.length = 0;
      g.sunField.spawnAt(g.grid.cellCenterX(${sc}), g.grid.cellCenterZ(${sr}), { fromSky: false });
      g.addSun(2000);
      return true;
    `);
    const target = await run(`return window.ZOO.cellToScreen(${sc + dc}, ${sr + dr});`);
    const before = await run("const g = window.ZOO.game; return { plants: window.ZOO.state().plants.length, sun: g.sun };");
    await click(target.x, target.y);
    const after = await run("const g = window.ZOO.game; return { plants: window.ZOO.state().plants.length, sun: g.sun };");
    const label = `sun@${sc},${sr} -> cell ${sc + dc},${sr + dr}`;
    tried.push(`${label}: ${after.plants > before.plants ? "planted" : "HIJACKED"}`);
    if (after.plants <= before.plants) hijacks++;
  }
  ok(`the cells either side of a sun are still plantable (${tried.length - hijacks}/${tried.length})`, hijacks === 0, tried.join("; "));

  // The row BEHIND the sun is the opposite case, and the assertion is inverted
  // on purpose. The ball is drawn 0.6 above the grass and the far rows are
  // compressed by perspective, so it lands almost exactly over the cell behind:
  // measured 0.18, well inside 1.0. Clicking there is clicking the ball, which
  // is what PvZ does and what the player sees. The defect this whole change
  // exists to fix was never this — it was a reach of 2.03 cells that ate 13 of
  // the 45 cells on the board.
  await run(`
    const g = window.ZOO.game;
    g.plants.plants.clear();
    g.plants.dying.length = 0;
    g.plants.cooldowns.clear();
    g.input.clearSelection();
    g.input.select("sunflower");
    g.sunField.suns.length = 0;
    g.sunField.spawnAt(g.grid.cellCenterX(4), g.grid.cellCenterZ(3), { fromSky: false });
    g.addSun(2000);
    return true;
  `);
  const behind = await run("return window.ZOO.cellToScreen(4, 2);");
  const bPre = await run("const g = window.ZOO.game; return { sun: g.sun, plants: window.ZOO.state().plants.length };");
  await click(behind.x, behind.y);
  const bPost = await run("const g = window.ZOO.game; return { sun: g.sun, plants: window.ZOO.state().plants.length };");
  ok(
    "the row behind a sun is covered by the ball, so a click there gathers (as in PvZ)",
    bPost.sun > bPre.sun && bPost.plants === bPre.plants,
    `sun ${bPre.sun}->${bPost.sun}, plants ${bPre.plants}->${bPost.plants}`,
  );

  /* ==================================================================
   * 4. Cherry bomb: plants beside a zombie, and takes it with it.
   * ================================================================== */
  say("");
  say("--- 4: cherry bomb beside a zombie ---");
  const cherry = await run(`
    const g = window.ZOO.game;
    g.plants.plants.clear();
    g.plants.dying.length = 0;
    g.plants.cooldowns.clear();
    g.zombies.zombies.length = 0;
    g.sunField.suns.length = 0;
    g.input.clearSelection();
    g.addSun(3000);
    g.zombies.spawn("basic", 2);
    const z = g.zombies.zombies[0];
    z.group.position.x = g.grid.cellCenterX(6);   // x is a GETTER; set the group
    return { x: z.x, col: g.grid.worldToCell(z.x, z.z) };
  `);
  const cherryPkt = await run(`
    const el = document.querySelector('.seed-packet[data-id="cherrybomb"]');
    if (!el) return null;
    const b = el.getBoundingClientRect();
    return { x: b.left + b.width/2, y: b.top + b.height/2 };
  `);
  ok("the cherry bomb is in the seed bank", !!cherryPkt);
  if (cherryPkt) {
    await click(cherryPkt.x, cherryPkt.y);
    const sel = await run("return window.ZOO.game.input.selected;");
    ok("the cherry bomb can be selected", sel === "cherrybomb", String(sel));
    const target = await run("return window.ZOO.cellToScreen(5, 2);");
    await click(target.x, target.y);
    const planted = await run("return !!window.ZOO.game.plants.plantAt(5, 2);");
    ok("it plants in the cell next to a zombie", planted);
    await advance(1.5);
    const after = await run(`
      const g = window.ZOO.game;
      const z = g.zombies.zombies.find(q => q.type === 'basic');
      return { gone: !z || z.dead, bombGone: !g.plants.plantAt(5,2), alive: g.phase };
    `);
    ok("it detonates", after.bombGone);
    ok("and it takes the zombie in its 3x3 with it", after.gone);
    ok("and the game is still running afterwards", after.alive === "playing", after.alive);
  }

  /* ==================================================================
   * 5. The keyboard must not be hijacked by a sun near the cursor.
   * ================================================================== */
  say("");
  say("--- 5: arrow keys + Enter plants, sun or no sun ---");
  await run(`
    const g = window.ZOO.game;
    g.plants.plants.clear(); g.plants.dying.length = 0; g.plants.cooldowns.clear();
    g.sunField.suns.length = 0; g.input.clearSelection(); g.addSun(3000);
    g.sunField.spawnAt(g.grid.cellCenterX(1), g.grid.cellCenterZ(1), { fromSky: false });
    g.input.select("sunflower");
    g.input.keyboardMode = true;
    g.input.keyCursor = { col: 1, row: 1 };
    g.input.setHovered(1, 1);
    g.input._sawPointer = false;   // as if the mouse had never moved
    return true;
  `);
  await run(`
    const g = window.ZOO.game;
    g.input.commitCell(g.input.hovered, g.grid.cellCenter(1, 1));
    return { planted: !!g.plants.plantAt(1,1), sun: g.sun };
  `).then((r) => ok("Enter at the cursor plants even with a sun on that cell", r.planted, JSON.stringify(r)));

  say("");
  say(failed === 0 ? `ALL ${checks} CHECKS PASSED` : `FAILED: ${failed} of ${checks} checks`);
  if (failed) throw new Error(`${failed} regression check(s) failed`);
}
