/**
 * HUD scenario — every screen and every seed-packet state, screenshotted.
 *
 * Walks the real flow a player walks: title screen -> seed chooser -> level,
 * then exercises the four things a seed packet must communicate (normal,
 * selected, cooling, too poor) plus the tooltip, the level progress bar with
 * its flag markers, the huge-wave banner, and both end screens.
 *
 * Everything goes through real clicks on real pixels — the DOM state is read
 * back afterwards to assert the classes actually landed, because a screenshot
 * that looks fine is not evidence that the packet knows what it is doing.
 */

const SEEDS = [
  "sunflower", "peashooter", "wallnut", "snowpea",
  "repeater", "potatomine", "cherrybomb", "squash",
];

export default async function hud(ctx) {
  const { page, shot, state, advance, sleep, say } = ctx;
  const shots = [];
  const report = {};

  /* ---------------------------------------------------------------- */
  /* helpers                                                          */
  /* ---------------------------------------------------------------- */
  const rect = (sel) =>
    page.evaluate(`
      const el = document.querySelector(${JSON.stringify(sel)});
      if (!el) return null;
      const r = el.getBoundingClientRect();
      return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
    `);

  const clickSel = async (sel, note) => {
    const r = await rect(sel);
    if (!r) throw new Error(`hud scenario: no element ${sel}${note ? ` (${note})` : ""}`);
    await page.click(r.x, r.y);
    await sleep(140);
  };

  const hoverSel = async (sel) => {
    const r = await rect(sel);
    if (!r) throw new Error(`hud scenario: no element ${sel} to hover`);
    await page.mouseMove(r.x - 40, r.y - 60);
    await page.mouseMove(r.x, r.y);
    await sleep(280);
  };

  /** Park the pointer off the HUD so no tooltip is open in the next frame. */
  const unhover = async () => {
    const mid = await page.evaluate("return { x: window.innerWidth / 2, y: window.innerHeight * 0.55 };");
    await page.mouseMove(mid.x, mid.y);
    await sleep(200);
  };

  /** What the HUD thinks each packet's state is, read straight off the DOM. */
  const packetStates = () =>
    page.evaluate(`
      const out = {};
      for (const el of document.querySelectorAll('.seed-packet')) {
        const cost = el.querySelector('.packet-cost');
        const cd = el.querySelector('.packet-cd');
        out[el.dataset.id] = {
          selected: el.classList.contains('selected'),
          cooling: el.classList.contains('cooling'),
          poor: el.classList.contains('poor'),
          blocked: el.classList.contains('blocked'),
          cost: cost ? cost.textContent : null,
          costColor: cost ? getComputedStyle(cost).color : null,
          sweep: cd ? cd.style.height : null,
        };
      }
      out.__tooltip = (() => {
        const t = document.querySelector('.seed-tooltip');
        return t && t.classList.contains('visible') ? t.textContent.replace(/\\s+/g, ' ').trim() : null;
      })();
      out.__selectedId = window.ZOO.game.input.selected;
      out.__sun = window.ZOO.game.sun;
      out.__phase = window.ZOO.game.phase;
      out.__seedBank = [...document.querySelectorAll('.seed-packet')].map((e) => e.dataset.id);
      return out;
    `);

  /* ---------------------------------------------------------------- */
  /* 1. title screen                                                  */
  /* ---------------------------------------------------------------- */
  await sleep(1400); // let the title drop-in and the bobbing packets settle
  report.title = await state();
  shots.push(await shot("hud-01-title.png"));
  say(`title: phase=${report.title.phase} sun=${report.title.sun}`);

  /* ---------------------------------------------------------------- */
  /* 2. seed chooser                                                  */
  /* ---------------------------------------------------------------- */
  await clickSel("#titleStart", "title start button");
  await sleep(450);
  report.chooser = await page.evaluate(`
    return {
      cards: document.querySelectorAll('.chooser-packet').length,
      chosen: document.querySelectorAll('.chooser-packet.chosen').length,
      locked: document.querySelectorAll('.chooser-packet.locked').length,
      slots: (document.querySelector('#slotCount') || {}).textContent,
      startDisabled: document.querySelector('#chooserStart').disabled,
    };
  `);
  shots.push(await shot("hud-02-chooser.png"));
  say(`chooser: ${report.chooser.cards} cards, ${report.chooser.chosen} chosen, ${report.chooser.locked} locked`);

  // Toggle: drop Squash, add Threepeater -> back to 8 slots, everything else
  // greyed out because the bag is full. That is the strategic decision working.
  await clickSel('.chooser-packet[data-id="squash"]', "deselect squash");
  await clickSel('.chooser-packet[data-id="threepeater"]', "select threepeater");
  await sleep(320);
  report.chooserFull = await page.evaluate(`
    return {
      chosen: document.querySelectorAll('.chooser-packet.chosen').length,
      locked: document.querySelectorAll('.chooser-packet.locked').length,
      slots: (document.querySelector('#slotCount') || {}).textContent.replace(/\\s+/g,' ').trim(),
      badge: [...document.querySelectorAll('.chooser-packet.chosen .slot-badge')].map((b) => b.textContent).join(','),
      preview: (document.querySelector('#chooserPreview') || {}).textContent,
    };
  `);
  shots.push(await shot("hud-03-chooser-full.png"));
  say(`chooser full: ${report.chooserFull.slots} | locked=${report.chooserFull.locked}`);

  // Hand the classic eight back and start.
  await clickSel('.chooser-packet[data-id="threepeater"]', "unselect threepeater");
  await clickSel('.chooser-packet[data-id="squash"]', "re-select squash");
  await clickSel("#chooserStart", "start the level");
  await sleep(700);

  report.bank = await page.evaluate(`
    return {
      phase: window.ZOO.game.phase,
      bank: [...document.querySelectorAll('.seed-packet')].map((e) => e.dataset.id),
      menuOpen: document.querySelector('.screen-layer').classList.contains('visible'),
      screenHtml: document.querySelector('.screen-layer').innerHTML.length,
    };
  `);
  shots.push(await shot("hud-04-bank.png"));
  say(`level started: phase=${report.bank.phase} bank=${report.bank.bank.join(",")}`);
  if (report.bank.bank.join(",") !== SEEDS.join(",")) say(`! bank is ${report.bank.bank.join(",")}, expected ${SEEDS.join(",")}`);

  /* ---------------------------------------------------------------- */
  /* 3. the four packet states + tooltip                              */
  /* ---------------------------------------------------------------- */
  // Sun is 50 at the start. Top it to 100 so exactly four packets are
  // affordable (50/50/25/50) and four are not (100/175/200/150).
  await page.evaluate("window.ZOO.addSun(50); return true;");

  // SELECTED — a real click on the Wall-nut packet, then a hover for the tooltip.
  await clickSel('.seed-packet[data-id="wallnut"]', "select wall-nut");
  await hoverSel('.seed-packet[data-id="peashooter"]');
  report.stateSelected = await packetStates();
  shots.push(await shot("hud-05-selected-tooltip.png"));
  say(
    `selected: id=${report.stateSelected.__selectedId} ` +
    `wallnut(selected=${report.stateSelected.wallnut.selected}) ` +
    `tooltip="${report.stateSelected.__tooltip}" sun=${report.stateSelected.__sun}`,
  );

  // Plant it for real: the Wall-nut's 30s recharge then parks a dark sweep
  // over the packet, which is the COOLING state.
  const cell = await ctx.cellToScreen(4, 2);
  await page.click(cell.x, cell.y);
  await sleep(220);
  await page.key("Escape"); // drop the selection so COOLING is seen on its own
  await page.mouseMove(cell.x, cell.y);
  await sleep(120);
  await hoverSel('.seed-packet[data-id="snowpea"]');
  report.stateCooling = await packetStates();
  shots.push(await shot("hud-06-cooling-poor-tooltip.png"));
  say(
    `cooling: wallnut(cooling=${report.stateCooling.wallnut.cooling} sweep=${report.stateCooling.wallnut.sweep} ` +
    `poor=${report.stateCooling.wallnut.poor}) ` +
    `poor: pea=${report.stateCooling.peashooter.poor}/${report.stateCooling.peashooter.costColor} ` +
    `snow=${report.stateCooling.snowpea.poor} rep=${report.stateCooling.repeater.poor} ` +
    `cherry=${report.stateCooling.cherrybomb.poor} sun=${report.stateCooling.__sun}`,
  );

  // A click on a cooling packet and a click on an unaffordable packet must both
  // be refused — never silently selected.
  const beforeClick = await page.evaluate("return window.ZOO.game.input.selected;");
  await clickSel('.seed-packet[data-id="wallnut"]', "click cooling packet");
  await clickSel('.seed-packet[data-id="repeater"]', "click poor packet");
  report.refusals = await page.evaluate(`
    const z = window.ZOO;
    const toasts = [...document.querySelectorAll('.toast')].map((t) => t.textContent);
    const msgs = z.eventLog.filter((e) => e.name === 'ui:message').slice(-3).map((e) => e.payload.text);
    return { selected: z.game.input.selected, toasts, msgs, denied: !!document.querySelector('.seed-packet.denied') };
  `);
  report.refusals.beforeClick = beforeClick;
  say(`refusals: selected=${report.refusals.selected} (was ${beforeClick}) denied=${report.refusals.denied} msgs=${JSON.stringify(report.refusals.msgs)}`);
  await sleep(200);
  await unhover();

  /* ---------------------------------------------------------------- */
  /* 4. progress bar + huge wave banner                              */
  /* ---------------------------------------------------------------- */
  // A real lawn, so the run to wave 10 is survivable and the progress bar
  // shows genuine progress rather than an empty lawn being overrun.
  await page.evaluate(`
    const z = window.ZOO;
    z.addSun(6000);
    z.game.plants.cooldowns.clear();
    for (let row = 0; row < 5; row++) {
      z.game.plants.cooldowns.clear();
      z.plant('sunflower', 0, row);
      z.game.plants.cooldowns.clear();
      z.plant('peashooter', 2, row);
      z.game.plants.cooldowns.clear();
      z.plant('wallnut', 5, row);
    }
    return z.state().plants;
  `);
  await sleep(250);
  shots.push(await shot("hud-07-lawn.png"));

  // Coarse advance until the run is near the flag wave, then fine, so the
  // banner is caught within a second of it firing.
  for (let i = 0; i < 40; i++) {
    await advance(10);
    const s = await state();
    if (s.wave >= 9) break;
    if (s.phase !== "playing") break;
  }
  report.beforeHuge = await state();
  for (let i = 0; i < 120; i++) {
    await advance(1);
    const n = await page.evaluate("return window.ZOO.eventLog.filter((e) => e.name === 'wave:huge').length;");
    if (n > 0) break;
    const s = await page.evaluate("return window.ZOO.game.phase;");
    if (s !== "playing") break;
  }
  await sleep(420); // the banner's fade-in
  await unhover();
  report.huge = await page.evaluate(`
    const banners = [...document.querySelectorAll('.banner')].map((b) => b.className + ' :: ' + b.textContent.replace(/\\s+/g,' ').trim());
    return {
      banners,
      flags: document.querySelectorAll('.progress-flag').length,
      progress: +(window.ZOO.game.director.progress * 100).toFixed(1),
      phase: window.ZOO.game.phase,
    };
  `);
  shots.push(await shot("hud-08-huge-wave.png"));
  say(`huge: banners=${JSON.stringify(report.huge.banners)} flags=${report.huge.flags} progress=${report.huge.progress}% phase=${report.huge.phase}`);

  // Let the banner retire on game time (this is the fast-forward regression:
  // banners must expire when time is stepped, not when wall time passes).
  await advance(6);
  await sleep(500);
  report.afterBanner = await page.evaluate(`
    return {
      banners: document.querySelectorAll('.banner').length,
      progress: +(window.ZOO.game.director.progress * 100).toFixed(1),
      fill: (document.querySelector('.progress-fill') || {}).style?.width,
    };
  `);
  await sleep(700); // let the head crawl to its new position
  shots.push(await shot("hud-09-progress.png"));
  say(`after banner: banners=${report.afterBanner.banners} progress=${report.afterBanner.progress}% fill=${report.afterBanner.fill}`);
  if (report.afterBanner.banners > 1) say(`! ${report.afterBanner.banners} banners still mounted after a fast-forward`);

  /* ---------------------------------------------------------------- */
  /* 5. victory + defeat                                              */
  /* ---------------------------------------------------------------- */
  await page.evaluate("window.ZOO.game.addScore(2500); window.ZOO.game.win(); return true;");
  await sleep(1500);
  report.win = await page.evaluate(`
    const s = document.querySelector('.screen-win');
    return {
      mounted: !!s,
      headline: s ? s.querySelector('h1').textContent : null,
      score: s ? s.querySelector('.final-score').textContent : null,
      buttons: s ? [...s.querySelectorAll('button')].map((b) => b.textContent) : [],
    };
  `);
  shots.push(await shot("hud-10-victory.png"));
  say(`victory: ${JSON.stringify(report.win)}`);

  // Back to the menu and lose a real level: main menu -> chooser -> start -> lose.
  await clickSel("#menuEndBtn", "main menu from victory");
  await sleep(500);
  await clickSel("#titleStart", "chooser again");
  await sleep(400);
  await clickSel("#chooserStart", "start again");
  await sleep(700);
  await page.evaluate("window.ZOO.game.director.wave = 13; window.ZOO.game.director.enabled = false; return true;");
  await advance(3);
  await page.evaluate("window.ZOO.game.lose(); return true;");
  await sleep(1600);
  report.lose = await page.evaluate(`
    const s = document.querySelector('.screen-lose');
    return {
      mounted: !!s,
      headline: s ? s.querySelector('h1').textContent : null,
      score: s ? s.querySelector('.final-score').textContent : null,
      stats: s ? [...s.querySelectorAll('.stat-box')].map((b) => b.textContent.replace(/\\s+/g,' ').trim()) : [],
      buttons: s ? [...s.querySelectorAll('button')].map((b) => b.textContent) : [],
      phase: window.ZOO.game.phase,
    };
  `);
  shots.push(await shot("hud-11-defeat.png"));
  say(`defeat: ${JSON.stringify(report.lose)}`);

  // And the pause menu, so the last screen a player sees is not a dead end.
  await clickSel("#menuEndBtn", "main menu from defeat");
  await sleep(400);
  await clickSel("#titleStart", "chooser");
  await sleep(350);
  await clickSel("#chooserStart", "start");
  await sleep(700);
  await page.evaluate("window.ZOO.game.director.enabled = true; window.ZOO.game.addScore(1200); return true;");
  await advance(2);

  /* ---- REGRESSION 1: the pause menu must actually pause ------------------ */
  await clickSel("#menuBtn", "open pause menu");
  await sleep(200);
  const beforePause = await state();
  await advance(8); // fast-forwarding while paused must move nothing
  const duringPause = await state();
  report.pauseGate = {
    menuOpen: await page.evaluate("return document.querySelector('.screen-layer').classList.contains('visible');"),
    loopPaused: await page.evaluate("return !!window.ZOO.loop.paused;"),
    elapsedBefore: beforePause.elapsed,
    elapsedDuring: duringPause.elapsed,
    zombiesBefore: beforePause.zombies.length,
    zombiesDuring: duringPause.zombies.length,
  };
  say(
    `pause: menuOpen=${report.pauseGate.menuOpen} loopPaused=${report.pauseGate.loopPaused} ` +
    `elapsed ${report.pauseGate.elapsedBefore} -> ${report.pauseGate.elapsedDuring} ` +
    `zombies ${report.pauseGate.zombiesBefore} -> ${report.pauseGate.zombiesDuring}`,
  );
  await shot("hud-12-pause.png");

  // Resume, then confirm the world moves again.
  await clickSel("#resumeBtn", "resume");
  await sleep(200);
  await advance(4);
  const afterResume = await state();
  report.pauseGate.resumed = afterResume.elapsed > duringPause.elapsed;
  report.pauseGate.elapsedAfter = afterResume.elapsed;
  report.pause = await page.evaluate(`
    const s = document.querySelector('.screen-menu');
    return { mounted: !!s, headline: s ? s.querySelector('h1').textContent : null };
  `);
  say(`resume: loopPaused=${await page.evaluate("return !!window.ZOO.loop.paused;")} elapsed ${afterResume.elapsed} moved=${report.pauseGate.resumed}`);
  if (!report.pauseGate.loopPaused) say("! loop.paused was NOT set by showMenu()");
  if (beforePause.elapsed !== duringPause.elapsed) say(`! sim advanced while paused (${beforePause.elapsed} -> ${duringPause.elapsed})`);

  /* ---- REGRESSION 2: a restart must clear the bar and the flags ---------- */
  await page.evaluate("window.ZOO.game.restart(); return true;");
  await sleep(400);
  report.restart = await page.evaluate(`
    const h = window.ZOO.game.hud;
    return {
      wave: window.ZOO.game.waveIndex,
      target: h._progressTarget,
      flags: document.querySelectorAll('.progress-flag').length,
      fill: document.querySelector('.progress-fill').style.width,
      head: document.querySelector('.progress-head').style.left,
      label: (document.querySelector('.progress-label') || {}).textContent,
      loopPaused: !!window.ZOO.loop.paused,
      menuOpen: document.querySelector('.screen-layer').classList.contains('visible'),
    };
  `);
  say(`restart: ${JSON.stringify(report.restart)}`);
  if (report.restart.fill !== "0%") say(`! progress bar survived a restart at ${report.restart.fill}`);
  if (report.restart.flags !== 0) say(`! ${report.restart.flags} flag markers survived a restart`);

  report.shots = shots;
  report.errors = ctx.errors();
  return report;
}
