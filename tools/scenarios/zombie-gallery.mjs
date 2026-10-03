/**
 * Zombie gallery — the read-at-board-distance test.
 *
 * Run:  node tools\harness.mjs run tools\scenarios\zombie-gallery.mjs --w 1920 --h 1080
 *
 * The blind A/B critic kept returning the same note four rounds running —
 * "no bold consistent black outlines, units bleed into the grass" — so this
 * scenario is built to answer exactly that, at the resolution a player sits at:
 *
 *   g1 board-1920  every type x every lane, default camera, true board scale.
 *                  THIS is the frame that decides the grade. Run it 1920x1080.
 *   g2 crowd-60    60 mixed zombies across the board — wave chaos plus the
 *                  draw-call budget in one shot.
 *   g3 lineup       the seven types shoulder to shoulder in one lane: the
 *                  squint test — can you name each one from its black shape?
 *   g4 close        face/armour read, head-height.
 *
 * The game loop is PAUSED for the whole run so ZOO.advance() is the only thing
 * that moves time: every screenshot is a reproducible frame rather than
 * whatever the wall clock happened to be doing.
 *
 * A HARD GUARD throws if any of the seven types is missing from the board frame.
 * A gallery that silently renders six types still produces a pretty screenshot.
 */
const TYPES = ["basic", "flag", "conehead", "buckethead", "newspaper", "screendoor", "football"];
const LANE2 = 2;
const BOARD_X0 = 9.9;
const BOARD_GAP = 1.32;
const LINE_X0 = 1.35;
const LINE_GAP = 1.25;
const CROWD = 60;

export default async function zombieGallery({ page, shot, state, sleep, say, errors }) {
  let warnings = 0;
  let last = null;

  /** Evaluate, tolerating a Vite full-reload wiping window.ZOO mid-flight. */
  async function ev(code, tries = 220) {
    for (let i = 0; i < tries; i++) {
      try {
        return await page.evaluate(code);
      } catch (e) {
        if (!/Cannot read properties of undefined|Cannot read properties of null|CDP timeout/.test(e.message)) throw e;
        warnings++;
        await sleep(400);
      }
    }
    throw new Error("page never stabilised (window.ZOO missing)");
  }

  /* ------------------------------------------------------------- camera */
  function setCam(cx, dist, ty) {
    return `
      const rig = window.ZOO.cameraRig;
      if (!window.__cam) {
        window.__cam = { hx: rig.home.x, hy: rig.home.y, hz: rig.home.z,
                         tx: rig.target.x, ty: rig.target.y, tz: rig.target.z };
      }
      if (${cx === null}) {
        rig.home.set(window.__cam.hx, window.__cam.hy, window.__cam.hz);
        rig.target.set(window.__cam.tx, window.__cam.ty, window.__cam.tz);
      } else {
        const d = ${dist};
        rig.target.set(${cx}, ${ty}, ${LANE2} + 0.5);
        rig.home.set(${cx}, ${ty} + d * 0.454, ${LANE2} + 0.5 + d * 0.891);
      }
    `;
  }

  /* ------------------------------------------------------ scene builders */
  /** Boilerplate every scene starts with: no waves, no real time, no menu. */
  const PRELUDE = `
    const Z = window.ZOO;
    // The HUD opens on a title screen: Game.update() ticks nothing unless
    // phase === "playing", so without this ZOO.advance() is a no-op and no
    // zombie ever walks or finds a plant to eat.
    Z.game.hud?.closeScreen?.();
    for (const el of document.querySelectorAll(".screen, .screen-layer > *")) el.remove();
    Z.game.phase = "playing";
    Z.pause();
    Z.game.director.enabled = false;
    Z.game.zombies.reset();
    Z.game.plants.reset();
  `;

  /** Every type in every lane, spread down the lawn. */
  function board() {
    return `
      ${PRELUDE}
      const T = ${JSON.stringify(TYPES)};
      window.__types = {};
      for (let lane = 0; lane < 5; lane++) {
        for (let i = 0; i < T.length; i++) {
          const z = Z.game.zombies.spawn(T[i], lane);
          z.group.position.x = ${BOARD_X0} - i * ${BOARD_GAP};
          window.__types[T[i]] = (window.__types[T[i]] || 0) + 1;
        }
      }
      window.__count = Z.game.zombies.zombies.length;
    `;
  }

  /** 60 mixed zombies: the wave-chaos frame, and the draw-call budget. */
  function crowd() {
    return `
      ${PRELUDE}
      const T = ${JSON.stringify(TYPES)};
      window.__types = {};
      for (let i = 0; i < ${CROWD}; i++) {
        const lane = i % 5;
        const t = T[i % T.length];
        const z = Z.game.zombies.spawn(t, lane);
        // stagger in x so nothing overlaps; every 5th zombie lines up on the
        // wall-nut column so the board is not a diagonal ladder.
        z.group.position.x = ${BOARD_X0} - Math.floor(i / 5) * 0.62 + (i % 3) * 0.1;
        window.__types[t] = (window.__types[t] || 0) + 1;
      }
      window.__count = Z.game.zombies.zombies.length;
    `;
  }

  /** The seven types in one lane: the identification lineup. */
  function lineup() {
    return `
      ${PRELUDE}
      const T = ${JSON.stringify(TYPES)};
      for (let i = 0; i < T.length; i++) {
        const z = Z.game.zombies.spawn(T[i], ${LANE2});
        z.group.position.x = ${LINE_X0} + i * ${LINE_GAP};
      }
      window.__count = Z.game.zombies.zombies.length;
    `;
  }

  /** A working pair or three, head height, biting. Faces and armour. */
  function closeup() {
    return `
      ${PRELUDE}
      Z.game.addSun(999999);
      const T = ${JSON.stringify(TYPES)};
      for (let i = 0; i < T.length; i++) {
        const z = Z.game.zombies.spawn(T[i], ${LANE2});
        z.group.position.x = 3.0 + i * 0.86;
        Z.game.plants.cooldowns.clear();
        Z.game.plants.place("wallnut", 3 + i, ${LANE2});
      }
      window.__count = Z.game.zombies.zombies.length;
    `;
  }

  /* ------------------------------------------------------------- runner */
  /**
   * Build the scene, aim the camera, advance, screenshot. The scene build is
   * replayed before every capture attempt, so a page reload costs a retry
   * rather than an empty lawn.
   */
  async function capture(name, { scene, cx, dist, ty, secs = 0 }) {
    for (let i = 0; i < 20; i++) {
      const count = await ev(
        `${scene}\n${setCam(cx, dist, ty)}\nwindow.ZOO.advanceDeterministic(${secs}); return window.__count;`,
      );
      if (count === false) {
        await sleep(400);
        continue;
      }
      try {
        await shot(name);
        return count;
      } catch {
        warnings++;
        await sleep(1200);
      }
    }
    throw new Error(`could not capture ${name}`);
  }

  const report = {};
  const mid = LINE_X0 + 3 * LINE_GAP;

  /* ------------------------------------------- 1. THE BOARD FRAME (1080p) */
  report.board = await capture("z30-board-1920.png", { scene: board(), cx: null, secs: 1.4 });
  say(`board: ${report.board} zombies (7 types x 5 lanes)`);

  /* -------------------------------------------------- 2. wave chaos + cost */
  report.crowd = await capture("z31-crowd-60.png", { scene: crowd(), cx: null, secs: 1.1 });
  {
    const s = await state().catch(() => null);
    report.crowdDrawCalls = s ? s.drawCalls : "?";
    report.crowdTriangles = s ? Math.round(s.triangles) : "?";
    // The lawn, house, fence and HUD cost a fixed number of calls. Measure it
    // with the board empty so "per zombie" is honest instead of a ratio that
    // quietly includes the scenery.
    await ev(`${PRELUDE}`);
    // renderer.info.render.calls is per-frame, so one read can still catch the
    // frame before the reset landed. The empty board is a floor, so the minimum
    // over a few presented frames is the honest number.
    let bare = Infinity;
    for (let i = 0; i < 5; i++) {
      await page.evaluate(`new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)))`).catch(() => {});
      const s = await state().catch(() => null);
      if (s && typeof s.drawCalls === "number") bare = Math.min(bare, s.drawCalls);
    }
    report.lawnDrawCalls = Number.isFinite(bare) ? bare : "?";
    report.perZombie =
      typeof report.crowdDrawCalls === "number" && typeof report.lawnDrawCalls === "number" && report.crowd
        ? +((report.crowdDrawCalls - report.lawnDrawCalls) / report.crowd).toFixed(2)
        : "?";
    say(`crowd: ${report.crowd} zombies, ${report.crowdDrawCalls} draw calls (lawn ${report.lawnDrawCalls}), ${report.perZombie}/zombie`);
  }

  /* ------------------------------------------------------ 3. the squint test */
  await capture("z32-lineup-squint.png", { scene: lineup(), cx: mid, dist: 17.6, ty: 0.66, secs: 0.22 });

  /* ------------------------------------------------------------ 4. close-up */
  await capture("z33-close-lineup.png", { scene: closeup(), cx: 5.4, dist: 9.6, ty: 0.78, secs: 0.14 });
  report.eating = await state()
    .then((s) => s.zombies.filter((z) => z.eating).length)
    .catch(() => "?");

  /* ------------------------------------------------------------- 5. the guard */
  const seen = await ev(`
    ${PRELUDE}
    const T = ${JSON.stringify(TYPES)};
    const got = {};
    for (const t of T) {
      const z = Z.game.zombies.spawn(t, ${LANE2});
      got[t] = !!z;
    }
    return got;
  `);
  const missing = TYPES.filter((t) => !seen?.[t]);
  if (missing.length) {
    throw new Error(`GALLERY GUARD FAILED — zombie types missing from the board frame: ${missing.join(", ")}`);
  }
  const boardTypes = await ev(`${board()}\nreturn window.__types;`);
  const missing2 = TYPES.filter((t) => !boardTypes?.[t]);
  if (missing2.length) {
    throw new Error(`GALLERY GUARD FAILED — zombie types missing from the board scene: ${missing2.join(", ")}`);
  }
  report.types = TYPES.length;
  say(`guard: all ${TYPES.length} types present on the board frame`);

  await ev(`${setCam(null, 0, 0)}\nwindow.ZOO.resume(); return true;`);
  await sleep(500);

  const s = await state().catch(() => null);
  report.drawCalls = s ? s.drawCalls : "?";
  report.warnings = warnings;
  report.errors = errors();
  say(`done ${JSON.stringify(report)}`);
  return report;
}