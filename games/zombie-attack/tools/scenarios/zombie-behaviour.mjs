/**
 * Zombie behaviour scenario — proves the PvZ zombie model, not just "it moves".
 *
 * For each of the 7 zombie types: spawn it against a Wall-nut, advance time and
 * assert the exact numbers — armour absorption, body damage after the armour
 * falls off, and how long it takes to chew through 4000 HP.
 *
 *   node tools\harness.mjs run tools\scenarios\zombie-behaviour.mjs
 *
 * Nothing here trusts the game: every number is read back through
 * `window.ZOO.state()` / the live entities, and the assertions are the ones the
 * spec cares about — 40s +/- 3s to eat a Wall-nut, a pea that never passes a
 * Screen Door, and a corpse that stays on the lawn long enough to topple.
 */

const TYPES = [
  { id: "basic", name: "Zombie", armor: 0 },
  { id: "flag", name: "Flag Zombie", armor: 0 },
  { id: "conehead", name: "Conehead", armor: 370 },
  { id: "buckethead", name: "Buckethead", armor: 1100 },
  { id: "newspaper", name: "Newspaper", armor: 150 },
  { id: "screendoor", name: "Screen Door", armor: 1100 },
  { id: "football", name: "Football", armor: 1400 },
];

const NUT_COL = 4;
const NUT_ROW = 2;
const PEA = 20;

const fails = [];
function check(cond, msg, detail) {
  if (!cond) fails.push(`${msg}${detail !== undefined ? `  (${detail})` : ""}`);
  return cond;
}
const near = (a, b, tol) => Math.abs(a - b) <= tol;
function pad(s, n) {
  s = String(s);
  return s.length >= n ? s : s + " ".repeat(n - s.length);
}

/* ------------------------------------------------------------------ */
/* page-side probe (installed once; survives game.restart)              */
/* ------------------------------------------------------------------ */
const PROBE = `
  window.__EV__ = [];
  window.__NOW__ = () => +window.ZOO.loop.elapsed.toFixed(4);
  window.__Z__ = () => window.ZOO.game.zombies.zombies.map((z) => ({
    type: z.type, row: z.row, x: +z.x.toFixed(4), z: +z.z.toFixed(3),
    hp: +z.hp.toFixed(3), armor: +z.armorHp.toFixed(3),
    bodyMax: z.maxHp, armorMax: z.maxArmorHp, armorName: z.armorName,
    blocksFront: !!z.blocksFrontShots,
    base: z.baseSpeed, speed: +z.currentSpeed.toFixed(5),
    enraged: !!z.enraged, slow: +z.slowTimer.toFixed(3), burning: z.burnTimer > 0,
    eating: z.eating ? z.eating.type : null, moving: !!z.moving,
    dead: !!z.dead, dying: !!z.dying, deathT: +z.deathTimer.toFixed(3),
    deathDur: z.deathDuration, escaped: !!z.escaped, blocked: z.blockedShots,
    meshEating: !!z.mesh.eating, meshEnraged: !!z.mesh.enraged,
    walkPhase: +(z.mesh.walkPhase || 0).toFixed(3),
  }));
  window.__NUT__ = (col, row) => {
    const p = window.ZOO.game.plants.plants.get(col + "," + row);
    return p ? { type: p.type, hp: +p.hp.toFixed(3), maxHp: p.maxHp } : null;
  };
  const bus = window.ZOO.game.bus;
  for (const name of ["zombie:eating", "plant:removed", "plant:planted",
                      "zombie:armorBroken", "zombie:died", "zombie:escaped",
                      "mower:triggered"]) {
    bus.on(name, (p) => window.__EV__.push({
      name, t: +window.ZOO.loop.elapsed.toFixed(4),
      type: p && ((p.zombie && p.zombie.type) || (p.plant && p.plant.type) || p.type || null),
      row: p ? p.row : null, col: p ? p.col : null,
      amount: p ? p.amount : null, blocked: p ? p.blocked : null,
      enraged: p ? p.enraged : null, started: p ? p.started : null,
    }));
  }
  return true;
`;

/**
 * Other agents are editing this repo while these tests run, so Vite hot-reloads
 * the page underneath us. Every page call goes through `withPage`, which heals
 * a reload by re-installing the probe before retrying once.
 */
let PAGE = null;
let ADVANCE = null;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/** Thrown when a hot reload wipes the lawn in the middle of a measurement. */
class Reloaded extends Error {}

/** Anything that smells like "the page navigated under us", not a real bug. */
const isTransient = (err) =>
  err instanceof Reloaded ||
  /eval failed|Cannot read properties of undefined \(reading '(game|advance|state|plantAt|shootTimer)'|ZOO is not defined|Inspected target closed/i.test(String(err));

async function withPage(fn) {
  let last;
  for (let attempt = 0; attempt < 4; attempt++) {
    try {
      return await fn();
    } catch (err) {
      last = err;
      await ensurePage();
      await sleep(300);
    }
  }
  throw last;
}

/** Make sure the page booted and the probe is installed (re-installs after a reload). */
async function ensurePage() {
  for (let attempt = 0; attempt < 40; attempt++) {
    const booted = await PAGE.evaluate("return typeof window.ZOO === 'object' && !!window.ZOO.state;").catch(() => false);
    if (booted) {
      const probed = await PAGE.evaluate("return typeof window.__Z__ === 'function';").catch(() => false);
      if (probed) return;
      await PAGE.evaluate(PROBE).catch(() => {}); // a reload may land mid-install; just loop
    } else {
      await PAGE.waitForFunction("window.__READY__ === true", { timeoutMs: 15000 }).catch(() => {});
    }
    await sleep(200);
  }
  throw new Error("the dev-server page never settled");
}

/**
 * advance() that survives a hot reload landing between calls.
 *
 * Uses advanceDeterministic, not advance: freshRun() pauses to freeze real time
 * between screenshots, and `advance` deliberately respects the pause flag — a
 * test that pauses and then fast-forwards is asserting the pause works. So the
 * plain call here advanced exactly zero seconds and every zombie read as frozen
 * at 0 tiles/s, which looked like a movement regression and was not one.
 */
async function adv(seconds) {
  for (let attempt = 0; attempt < 25; attempt++) {
    try {
      return await withPage(() =>
        PAGE.evaluate(`window.ZOO.advanceDeterministic(${Number(seconds)}); return true;`),
      );
    } catch (err) {
      await ensurePage();
      await new Promise((r) => setTimeout(r, 400));
    }
  }
  throw new Error("advance() never recovered — the dev-server page is not coming back");
}

/** A point hit from the front (-x, where every shooter in this game stands). */
function volleyFront(page, hits, amount = PEA) {
  return withPage(() =>
    page.evaluate(`
    const s = window.ZOO.game.zombies;
    const z = s.zombies[0];
    const out = [];
    for (let i = 0; i < ${hits}; i++) {
      s.damageAt(z.x - 0.2, z.z, ${amount});
      out.push({ armor: +z.armorHp.toFixed(3), hp: +z.hp.toFixed(3), blocked: z.lastDamageBlocked });
    }
    return { out, armorHp: +z.armorHp.toFixed(3), hp: +z.hp.toFixed(3), dead: z.dead,
             enraged: !!z.enraged, speed: +z.currentSpeed.toFixed(5), blockedShots: z.blockedShots };
  `),
  );
}

/** Fresh, isolated lawn: no waves, no sun pressure, sim clock under our control. */
function freshRun(page, seed) {
  return withPage(() =>
    page.evaluate(`
    window.ZOO.restart(${seed});
    window.ZOO.pause();
    window.ZOO.game.director.enabled = false;
    window.ZOO.game.director.timer = 1e9;
    window.ZOO.addSun(5000);
    window.__EV__.length = 0;
    return true;
  `),
  );
}

const zAll = (page) => withPage(() => page.evaluate("return window.__Z__();"));
const zOne = async (page) => (await zAll(page))[0];
const nut = (page, col, row) => withPage(() => page.evaluate(`return window.__NUT__(${col}, ${row});`));
const now = (page) => withPage(() => page.evaluate("return window.__NOW__();"));
const events = (page) => withPage(() => page.evaluate("return window.__EV__.slice();"));

/**
 * Put the lawn into a known state and verify it took. If a hot reload lands
 * between the restart and the setup, the world is silently empty — so check,
 * and redo the whole thing.
 */
async function setupLawn(seed, body, expectZombies, expectPlants) {
  for (let attempt = 0; attempt < 12; attempt++) {
    try {
      await freshRun(PAGE, seed);
      await withPage(() => PAGE.evaluate(body));
      const zs = await zAll(PAGE);
      const plants = await withPage(() => PAGE.evaluate("return window.ZOO.game.plants.plants.size;"));
      if (zs.length === expectZombies && plants === expectPlants) return zs;
    } catch (err) {
      if (!isTransient(err)) throw err;
    }
    await sleep(500);
  }
  throw new Error("setupLawn never settled — the page is reloading too often");
}

/** Set up a lawn, run a block of assertions against it, and redo the block if a
 *  hot reload wipes it half way through. */
async function lawnBlock(seed, body, expectZombies, expectPlants, fn) {
  for (let attempt = 0; attempt < 8; attempt++) {
    try {
      await setupLawn(seed, body, expectZombies, expectPlants);
      return await fn();
    } catch (err) {
      if (!isTransient(err)) throw err;
      await ensurePage();
      await sleep(600);
    }
  }
  throw new Error("a lawn block never completed — the page keeps reloading");
}

/* ------------------------------------------------------------------ */

export default async function zombieBehaviour({ page, shot, state, advance, say, errors }) {
  PAGE = page;
  ADVANCE = advance;
  // Other agents are shipping files while this runs; the page may be booting or
  // mid hot-reload. Wait for a booted page with the probe installed.
  await page.waitForFunction("window.__READY__ === true", { timeoutMs: 60000 }).catch(() => {});
  await ensurePage();
  const rows = [];
  const log = (t) => say(t);

  /* ================================================================
   * 1. Per type: walk, stop at the nut, chew it for ~40s, armour math
   * ================================================================ */
  /** A hot reload wiped the lawn mid-measurement: throw the run away and redo it. */
  const reloaded = () => new Reloaded("page reloaded mid-measurement");

  /** One zombie chewing one Wall-nut, measured end to end. Throws `Reloaded`
   *  if a hot reload wipes the lawn mid-measurement, so the caller can redo it. */
  const typeRun = async (type, seed) => {
    const z0 = (await setupLawn(
      seed,
      `
      window.ZOO.plant("wallnut", ${NUT_COL}, ${NUT_ROW});
      window.ZOO.spawn(${JSON.stringify(type.id)}, ${NUT_ROW});
      return true;
    `,
      1,
      1,
    ))[0];
    const spawnX = z0.x;
    const armorName = z0.armorName ?? "";

    // --- crosses an empty stretch of lane without stopping --------------
    const WALK_WINDOW = 4;
    await adv(WALK_WINDOW);
    const zWalk = await zOne(page);
    if (!zWalk) throw reloaded();
    const emptyLaneStop = zWalk.eating;
    const dx10 = spawnX - zWalk.x;
    check(emptyLaneStop === null && zWalk.moving === true,
      `[${type.id}] stopped in an empty lane`, `eating=${emptyLaneStop} moving=${zWalk.moving}`);
    check(near(dx10 / WALK_WINDOW, z0.base, 0.002), `[${type.id}] walked at the wrong speed`,
      `${(dx10 / WALK_WINDOW).toFixed(4)} vs ${z0.base}`);

    // --- keeps walking until it reaches the Wall-nut --------------------
    let z = zWalk;
    let guard = 0;
    while (!z.eating && guard++ < 40) {
      await adv(1);
      z = await zOne(page);
      if (!z) throw reloaded();
    }
    check(!!z.eating, `[${type.id}] never reached the Wall-nut`);
    const tEatStart = (await events(page)).find((e) => e.name === "zombie:eating" && e.started)?.t;
    const xAtEat = z.x;
    check(tEatStart != null, `[${type.id}] no ZOMBIE_EATING event`);
    // It must stop *at* the nut, in the nut's own cell — never reach into the
    // cell beyond, or a 0.55-trigger plant (Potato Mine) would be chewed from a
    // cell and a half away without ever firing.
    const nutCentre = NUT_COL + 0.5;
    check(xAtEat >= NUT_COL && xAtEat < NUT_COL + 1,
      `[${type.id}] stopped outside the Wall-nut's cell`,
      `x=${xAtEat}, cell=[${NUT_COL},${NUT_COL + 1}]`);
    check(Math.abs(xAtEat - nutCentre) <= 0.55,
      `[${type.id}] stopped further from the nut than a Potato Mine's trigger range`,
      `${Math.abs(xAtEat - nutCentre).toFixed(3)} tiles`);

    // --- 10s in: continuous 100 dps, checked against exact sim time -----
    await adv(10);
    const t10 = await now(page);
    const z10 = await zOne(page);
    const n10 = await nut(page, NUT_COL, NUT_ROW);
    if (!z10 || !n10) throw reloaded();
    const expected = 4000 - 100 * (t10 - tEatStart);
    const dpsErr = Math.abs(n10.hp - expected);
    check(dpsErr <= 2.5, `[${type.id}] eating is not a flat, continuous 100 dps`,
      `hp=${n10.hp} expected=${expected.toFixed(1)}`);
    check(near(z10.x, xAtEat, 0.02), `[${type.id}] moved while chewing`,
      `drift=${(z10.x - xAtEat).toFixed(3)} tiles`);
    check(z10.moving === false, `[${type.id}] still flagged as moving while chewing`);
    check(z10.meshEating === true, `[${type.id}] mesh.eating was never set for the view`);

    // --- chews the nut out ----------------------------------------------
    let tDeath = null;
    guard = 0;
    while (guard++ < 120) {
      await adv(0.5);
      if (!(await nut(page, NUT_COL, NUT_ROW))) {
        const evs = await events(page);
        tDeath = evs.filter((e) => e.name === "plant:removed" && e.col === NUT_COL && e.row === NUT_ROW).pop()?.t;
        if (tDeath == null) throw reloaded(); // the nut vanished because the page reloaded
        break;
      }
    }
    check(tDeath != null, `[${type.id}] the Wall-nut was never eaten`);
    const eatS = tDeath != null && tEatStart != null ? +(tDeath - tEatStart).toFixed(2) : null;
    check(eatS != null && eatS >= 37 && eatS <= 43,
      `[${type.id}] seconds to eat a Wall-nut, out of 40 +/- 3`, `${eatS}s`);

    // --- and walks again the moment it is gone ---------------------------
    const zGone = await zOne(page);
    if (!zGone) throw reloaded();
    check(zGone.eating === null, `[${type.id}] still eating a plant that is gone`);
    const before = zGone.x;
    await adv(2);
    const zAgain = await zOne(page);
    if (!zAgain) throw reloaded();
    check(zAgain.x < before - 0.2, `[${type.id}] did not resume walking after the nut died`,
      `${before} -> ${zAgain.x}`);
    check(zAgain.moving === true && zAgain.meshEating === false,
      `[${type.id}] the view was not told to stop chewing`);

    // --- armour absorption, pea by pea ------------------------------------
    let note = "no armour";
    if (type.armor > 0) {
      let baseline = 181;
      if (type.id === "screendoor") {
        // A pea from behind the door goes straight to the body.
        const back = await withPage(() =>
          PAGE.evaluate(`
          const s = window.ZOO.game.zombies; const z = s.zombies[0];
          s.damageAt(z.x + 0.2, z.z, 20);
          return { armor: +z.armorHp.toFixed(3), hp: +z.hp.toFixed(3), blocked: z.lastDamageBlocked };
        `),
        );
        baseline = back.hp;
        note = "rear shot misses the door";
        check(back.hp === 161 && back.armor === 1100 && back.blocked === false,
          `[screendoor] a shot from behind should miss the door`, JSON.stringify(back));
      }
      const hits = Math.ceil(type.armor / PEA);
      const evBefore = (await events(page)).length;
      const v = await volleyFront(page, hits);
      const rem = type.armor % PEA;
      const expectedBody = baseline - (rem === 0 ? 0 : PEA - rem);

      // Every pea that lands on armour leaves the body alone...
      for (let h = 0; h < v.out.length - 1; h++) {
        check(near(v.out[h].armor, type.armor - (h + 1) * PEA, 0.001),
          `[${type.id}] pea ${h + 1} did not take exactly 20 off the armour`,
          `armour=${v.out[h].armor} expected=${type.armor - (h + 1) * PEA}`);
        check(near(v.out[h].hp, baseline, 0.001),
          `[${type.id}] the body took damage while the armour was up`,
          `pea ${h + 1}: hp=${v.out[h].hp}`);
      }
      // ...and exactly the overflow of the breaking pea reaches the body.
      check(v.out[v.out.length - 1].armor === 0, `[${type.id}] armour survived ${hits} peas`, `${v.armorHp}`);
      check(near(v.out[v.out.length - 1].hp, expectedBody, 0.001),
        `[${type.id}] wrong overflow onto the body on the breaking pea`,
        `hp=${v.out[v.out.length - 1].hp} expected=${expectedBody}`);
      const broke = (await events(page)).slice(evBefore).filter((e) => e.name === "zombie:armorBroken");
      check(broke.length === 1, `[${type.id}] ZOMBIE_ARMOR_BROKEN fired ${broke.length}x, expected 1`);
      note += `; ${hits} peas, ${rem === 0 ? "no" : PEA - rem} overflow`;

      if (type.id === "newspaper") {
        check(v.enraged === true, `[newspaper] losing the paper did not enrage it`);
        check(near(v.speed, 0.46, 1e-6), `[newspaper] enraged speed is not 0.46`, `${v.speed}`);
        const view = await zOne(page);
        check(view.meshEnraged === true, `[newspaper] the view was never told about the enrage`);
        note += `; speed ${z0.base} -> ${v.speed}`;
      }
      if (type.id === "screendoor") {
        check(v.blockedShots === hits, `[screendoor] ${hits} peas should all be blocked`,
          `${v.blockedShots}`);
        note += `, ${v.blockedShots} blocked`;
      }
      // One more pea now that the armour is gone lands on the body.
      const post = await volleyFront(page, 1);
      check(post.hp < expectedBody || post.dead,
        `[${type.id}] a pea after the armour fell did not reach the body`, `hp=${post.hp}`);
    } else {
      const v = await volleyFront(page, 1);
      check(v.hp === 161 && v.armorHp === 0, `[${type.id}] a plain zombie took the wrong damage`,
        JSON.stringify(v));
    }

    return {
      type: type.name,
      armor: type.armor > 0 ? `${type.armor} ${armorName}` : "—",
      speed: +(dx10 / WALK_WINDOW).toFixed(4),
      cellS: +(1 / (dx10 / WALK_WINDOW)).toFixed(2),
      dpsErr: +dpsErr.toFixed(2),
      eatS,
      stopX: +xAtEat.toFixed(3),
      stopReach: +Math.abs(xAtEat - nutCentre).toFixed(3),
      note,
    };
  };

  for (let i = 0; i < TYPES.length; i++) {
    const type = TYPES[i];
    let row = null;
    for (let attempt = 0; attempt < 8 && !row; attempt++) {
      try {
        row = await typeRun(type, 20240607 + i);
      } catch (err) {
        if (!(err instanceof Reloaded)) throw err;
        log(`${type.name}: the page reloaded mid-test, redoing it (${attempt + 1})`);
        await ensurePage();
        await new Promise((r) => setTimeout(r, 800));
      }
    }
    if (!row) throw new Error(`${type.name} could not be measured — the page keeps reloading`);
    rows.push(row);
    log(`${row.type}: ${row.speed} tiles/s (${row.cellS}s/tile), stopped at x=${row.stopX} — ${row.stopReach} tiles from the nut's centre, ate it in ${row.eatS}s, dps error ${row.dpsErr} hp`);
  }

  /* ================================================================
   * 2. Screen Door: a pea must never pass it
   * ================================================================ */
  await lawnBlock(777, `window.ZOO.spawn("screendoor", ${NUT_ROW}); return true;`, 1, 0, async () => {
    // Exactly 55 peas is exactly the door's 1100 HP: the 55th breaks the door.
    const door = await volleyFront(page, 55);
    log(`screen door vs 55 front peas: body=${door.hp} door=${door.armorHp} blocked=${door.blockedShots}`);
    check(door.armorHp === 0, `[screendoor] 1100 HP of door did not soak up 55 peas`, `${door.armorHp}`);
    check(door.blockedShots === 55, `[screendoor] only ${door.blockedShots} peas were blocked by the door`);
    check(door.hp === 181, `[screendoor] peas reached the body through the door`, `body hp=${door.hp}`);
    // Only once the door is gone does the next pea land.
    const afterDoor = await volleyFront(page, 1);
    check(afterDoor.hp === 161, `[screendoor] with the door gone a pea should hit the body`, `hp=${afterDoor.hp}`);
    // And a volley longer than the door must cost exactly the overflow, no more.
    await setupLawn(779, `window.ZOO.spawn("screendoor", ${NUT_ROW}); return true;`, 1, 0);
    const overrun = await volleyFront(page, 60);
    check(overrun.hp === 181 - 5 * PEA, `[screendoor] 60 front peas should cost exactly 5 body hits`,
      `body hp=${overrun.hp}`);
  });

  /* ================================================================
   * 3. Lane queries, chillNearest (Snow Pea), burnAt (fire pea)
   * ================================================================ */
  await lawnBlock(778, `
    const s = window.ZOO.game.zombies;
    s.spawn("basic", 0, { x: 9.5 }); s.spawn("basic", 0, { x: 7.5 }); s.spawn("basic", 0, { x: 5.5 });
    return true;
  `, 3, 0, async () => {
    await adv(4);
    const lane = await withPage(() =>
      PAGE.evaluate(`
      const s = window.ZOO.game.zombies;
      const f = s.frontMostZombie(0);
      return { count: s.countInLane(0), frontX: +s.frontMostX(0).toFixed(4),
               frontObjX: +f.x.toFixed(4), isRealZombie: typeof f.damage === "function",
               frontIdx: s.zombies.indexOf(f), other: s.countInLane(1) };
    `),
    );
    check(lane.count === 3, `countInLane(0) should be 3`, `${lane.count}`);
    check(lane.other === 0, `countInLane(1) should be 0`, `${lane.other}`);
    check(lane.isRealZombie === true, `frontMostZombie must return the Zombie object, not a copy`);
    check(near(lane.frontX, lane.frontObjX, 1e-4), `frontMostX and frontMostZombie disagree`,
      JSON.stringify(lane));

    // Snow Pea -> chillNearest, the exact name the projectile system calls.
    const chill = await withPage(() =>
      PAGE.evaluate(`
      const s = window.ZOO.game.zombies;
      const z = s.frontMostZombie(0);
      window.__IDX__ = s.zombies.indexOf(z);
      window.__X0__ = z.x;
      const t = s.chillNearest(z.x - 0.2, z.z, 10);
      return { same: t === z, speed: +z.currentSpeed.toFixed(5), slow: +z.slowTimer.toFixed(2) };
    `),
    );
    check(chill.same === true, `chillNearest did not return the zombie it chilled`);
    check(near(chill.speed, 0.2135 / 2, 1e-6), `a chilled zombie should move at half speed`, `${chill.speed}`);
    check(chill.slow > 0, `chillNearest did not set a slow timer`, `${chill.slow}`);
    await adv(5);
    const chilled = await withPage(() =>
      PAGE.evaluate(`
      const z = window.ZOO.game.zombies.zombies[window.__IDX__];
      return { dx: +(window.__X0__ - z.x).toFixed(4), speed: +z.currentSpeed.toFixed(5), slow: +z.slowTimer.toFixed(2) };
    `),
    );
    check(near(chilled.dx, 5 * 0.2135 / 2, 0.02), `a chilled zombie should travel at half speed`,
      `dx=${chilled.dx} in 5s`);
    check(chilled.slow < chill.slow, `the chill never counted down`, `${chilled.slow}`);

    // Fire pea -> burnAt (amount 0: the pea already dealt its damage).
    const burn = await withPage(() =>
      PAGE.evaluate(`
      const s = window.ZOO.game.zombies;
      const z = s.zombies[1];
      const ok = s.burnAt(z.x, z.z, 0);
      return { ok, burning: z.burnTimer > 0 };
    `),
    );
    check(burn.ok === true && burn.burning === true, `burnAt did not set the burn`, JSON.stringify(burn));
    await adv(1);
    const burned = (await zAll(page))[1];
    if (!burned) throw reloaded();
    check(burned.hp < 181, `a burning zombie took no burn damage`, `hp=${burned.hp}`);
    check(burned.burning === true, `the burn expired within 1s`);
  });

  /* ================================================================
   * 3b. The pea budget, pinned. DESIGN.md quotes these numbers, so this
   *     test is what stops them drifting: plain 20, torchwood'd 60, snow 20.
   * ================================================================ */
  let peaBudget = null;
  await lawnBlock(780, `
    const s = window.ZOO.game.zombies;
    s.spawn("basic", 0, { x: 9.0 });   // 0: plain pea
    s.spawn("basic", 1, { x: 9.0 });   // 1: torchwood'd pea (impact + burn)
    s.spawn("basic", 2, { x: 9.0 });   // 2: snow pea (impact + chill, no burn)
    return true;
  `, 3, 0, async () => {
    const hit = await withPage(() =>
      PAGE.evaluate(`
      const s = window.ZOO.game.zombies;
      const [plain, torch, snow] = s.zombies;
      const at = (z) => z.x - 0.2;
      // Plain pea: impact only.
      s.damageAt(at(plain), plain.z, 20);
      // Torchwood'd pea: 40 on impact plus the burn stack.
      s.damageAt(at(torch), torch.z, 40);
      s.burnAt(torch.x, torch.z, 0);
      // Snow pea: 20 and a chill, no burn.
      s.damageAt(at(snow), snow.z, 20);
      s.chillNearest(at(snow), snow.z, 10);
      return s.zombies.map((z) => ({ hp: +z.hp.toFixed(2), burning: z.burnTimer > 0, slow: z.slowTimer > 0 }));
    `),
    );
    await adv(6); // let the burn finish (4s)
    const after = await withPage(() =>
      PAGE.evaluate(`return window.ZOO.game.zombies.zombies.map((z) => ({ hp: +z.hp.toFixed(2), burning: z.burnTimer > 0, slow: z.slowTimer > 0 }));`),
    );
    const total = (i) => 181 - after[i].hp;
    const plainTotal = total(0);
    const torchTotal = total(1);
    const snowTotal = total(2);
    check(hit[0].hp === 161, `a plain pea should land 20`, `${hit[0].hp}`);
    check(near(plainTotal, 20, 0.01), `plain pea total should be 20`, `${plainTotal}`);
    check(near(torchTotal, 60, 0.01), `torchwood'd pea total should be 60 (40 impact + 20 burn)`, `${torchTotal}`);
    check(near(snowTotal, 20, 0.01), `snow pea total damage should be 20`, `${snowTotal}`);
    check(after[1].burning === false, `the burn should be over after 6s`, `${after[1].burning}`);
    check(after[2].slow > 0, `the snow pea should have chilled the zombie`, `${after[2].slow}`);
    peaBudget = {
      plain: +plainTotal.toFixed(1),
      torchwood: +torchTotal.toFixed(1),
      snow: +snowTotal.toFixed(1),
    };
    log(`pea budget: plain ${peaBudget.plain}, torchwood'd ${peaBudget.torchwood} (${(peaBudget.torchwood / peaBudget.plain).toFixed(1)}x), snow ${peaBudget.snow}`);
  });

  /* ================================================================
   * 4. Football really is 2.4x and one tile really is ~4.7s
   * ================================================================ */
  const speeds = {};
  for (const id of ["basic", "football"]) {
    const z0 = (await setupLawn(900 + id.length, `window.ZOO.spawn(${JSON.stringify(id)}, 1); return true;`, 1, 0))[0];
    const x0 = z0.x;
    await adv(12);
    speeds[id] = +((x0 - (await zOne(page)).x) / 12).toFixed(5);
  }
  check(near(speeds.basic, 0.2135, 0.002), `a Zombie should walk 0.2135 tiles/s`, `${speeds.basic}`);
  check(near(1 / speeds.basic, 4.7, 0.15), `a Zombie should cross a tile in ~4.7s`,
    `${(1 / speeds.basic).toFixed(2)}s`);
  check(near(speeds.football / speeds.basic, 2.39, 0.06), `Football should be ~2.4x a Zombie`,
    `${(speeds.football / speeds.basic).toFixed(2)}x`);

  /* ================================================================
   * 5. Escape: one event, one mower
   * ================================================================ */
  await lawnBlock(555, `
    window.ZOO.game.zombies.spawn("basic", 4, { x: window.ZOO.game.grid.loseX + 0.05 });
    return true;
  `, 1, 0, async () => {
    await adv(2);
    await adv(2);
    const esc = await events(page);
    const escapes = esc.filter((e) => e.name === "zombie:escaped");
    const mowers = esc.filter((e) => e.name === "mower:triggered" && e.row === 4);
    check(escapes.length === 1, `ZOMBIE_ESCAPED fired ${escapes.length} times, expected exactly 1`);
    check(mowers.length === 1, `the row-4 mower fired ${mowers.length} times, expected exactly 1`);
    const afterBreach = await withPage(() => PAGE.evaluate("return window.ZOO.game.zombies.zombies.length;"));
    check(afterBreach === 0, `an escaped zombie was not removed`, `${afterBreach} left on the lawn`);
    log(`breach: ${escapes.length} ZOMBIE_ESCAPED, ${mowers.length} MOWER_TRIGGERED for row 4`);
  });

  /* ================================================================
   * 6. Death: a corpse that topples instead of blinking out
   * ================================================================ */
  await lawnBlock(556, `window.ZOO.spawn("basic", 2, { x: 6.0 }); return true;`, 1, 0, async () => {
    const kill0 = await withPage(() =>
      PAGE.evaluate(`
      const s = window.ZOO.game.zombies; const z = s.zombies[0];
      const aliveBefore = s.aliveCount;
      z.kill();
      return { aliveBefore, aliveAfter: s.aliveCount, dead: z.dead, dying: z.dying };
    `),
    );
    check(kill0.aliveBefore === 1 && kill0.aliveAfter === 0,
      `a dying zombie still counts as alive`, JSON.stringify(kill0));
    await adv(0.5);
    const midDeath = await withPage(() =>
      PAGE.evaluate(`
      const s = window.ZOO.game.zombies; const z = s.zombies[0];
      return { onLawn: !!z, t: z ? z.deathTimer : null, progress: z ? z.mesh.deathProgress : null };
    `),
    );
    if (!midDeath.onLawn) throw reloaded();
    check(midDeath.t > 0.45 && midDeath.t < 0.55, `deathTimer did not run during the topple`,
      `${midDeath.t}s`);
    await adv(1.0);
    const gone = await withPage(() => PAGE.evaluate("return window.ZOO.game.zombies.zombies.length;"));
    check(gone === 0, `the corpse outlived its 1.2s death animation`, `${gone} left after 1.5s`);
    log(`death: corpse still on the lawn at ${midDeath.t.toFixed(2)}s (progress ${midDeath.progress?.toFixed(2)}), removed after 1.2s`);
  });

  /* ================================================================
   * 7. Screenshots of the three moments that matter
   * ================================================================ */
  // (a) mid-eat, with (b) the armour break on the same zombie.
  await lawnBlock(901, `
    window.ZOO.plant("wallnut", 3, 2);
    window.ZOO.spawn("buckethead", 2);
    const s = window.ZOO.game.zombies; const z = s.zombies[0];
    for (let i = 0; i < 54; i++) s.damageAt(z.x - 0.2, z.z, 20); // bucket down to 20 HP
    return true;
  `, 1, 1, async () => {
    let zz = await zOne(page);
    if (!zz) throw reloaded();
    let guard = 0;
    while (!zz.eating && guard++ < 40) {
      await adv(1);
      zz = await zOne(page);
      if (!zz) throw reloaded();
    }
    await adv(12);
    await shot("zb-01-mid-eat.png");
    say(`mid-eat: wall-nut at ${(await nut(page, 3, 2))?.hp} hp, bucket at ${(await zOne(page)).armor} hp`);

    const broke = await withPage(() =>
      PAGE.evaluate(`
      const s = window.ZOO.game.zombies; const z = s.zombies[0];
      const before = { armor: +z.armorHp.toFixed(2), hp: +z.hp.toFixed(2) };
      s.damageAt(z.x - 0.2, z.z, 20);
      return { before, after: { armor: +z.armorHp.toFixed(2), hp: +z.hp.toFixed(2) } };
    `),
    );
    // The shed bucket is animated on *sim* time (the logic ticks it), so a
    // small advance puts it visibly in the air.
    await adv(0.34);
    await shot("zb-02-armour-break.png");
    say(`armour break: bucket ${broke.before.armor} -> ${broke.after.armor}, body ${broke.before.hp} -> ${broke.after.hp}`);
  });

  // (c) toppling death, caught in the middle of the fall.
  await lawnBlock(902, `
    window.ZOO.plant("wallnut", 3, 2);
    window.ZOO.spawn("conehead", 2);
    return true;
  `, 1, 1, async () => {
    let zz = await zOne(page);
    if (!zz) throw reloaded();
    let guard = 0;
    while (!zz.eating && guard++ < 40) {
      await adv(1);
      zz = await zOne(page);
      if (!zz) throw reloaded();
    }
    await adv(4);
    // The view owns the corpse once onDeath fires and drives the topple from its
    // own requestAnimationFrame ticker (real time), so the picture needs the loop
    // running and a few hundred real milliseconds — not a paused fast-forward.
    await withPage(() =>
      PAGE.evaluate(`
      window.ZOO.resume();
      const s = window.ZOO.game.zombies; const z = s.zombies[0];
      s.damageAt(z.x - 0.2, z.z, 2000, { pierceArmor: true });
      return true;
    `),
    );
    await sleep(420);
    // Freeze the simulation *before* the capture: a 1600x900 screenshot in
    // headless takes a few hundred ms, and while the loop runs fast-forward it
    // would push the corpse past the 1.2s removal.
    await withPage(() => PAGE.evaluate("window.ZOO.pause(); return true;"));
    await shot("zb-03-toppling-death.png");
    const toppling = await withPage(() =>
      PAGE.evaluate(`
      const s = window.ZOO.game.zombies; const z = s.zombies[0];
      return { onLawn: !!z, dying: z && z.dying, t: z && +z.deathTimer.toFixed(2), progress: z && z.mesh.deathProgress };
    `),
    );
    if (!toppling.onLawn) throw reloaded();
    say(`topple: corpse on the lawn=${toppling.onLawn} deathTimer=${toppling.t}s progress=${toppling.progress?.toFixed(2)}`);
    check(toppling.dying === true,
      `the corpse was not still toppling when the screenshot was taken`);
    check(toppling.t > 0.15 && toppling.t <= 1.2,
      `the corpse should still be on the lawn mid-topple`, `deathTimer=${toppling.t}`);
  });

  // (d) the whole cast, for a readable glance at seven silhouettes.
  await lawnBlock(903, `
    window.ZOO.plant("wallnut", 3, 2);
    window.ZOO.spawn("basic", 0); window.ZOO.spawn("flag", 0);
    window.ZOO.spawn("conehead", 1); window.ZOO.spawn("buckethead", 2);
    window.ZOO.spawn("newspaper", 3); window.ZOO.spawn("screendoor", 3);
    window.ZOO.spawn("football", 4);
    const s = window.ZOO.game.zombies;
    const byName = (n) => s.zombies.find((z) => z.armorName === n);
    for (let i = 0; i < 10; i++) s.damageAt(byName("bucket").x - 0.2, byName("bucket").z, 20);
    for (let i = 0; i < 4; i++) s.damageAt(byName("newspaper").x - 0.2, byName("newspaper").z, 20);
    for (let i = 0; i < 6; i++) s.damageAt(byName("screen door").x - 0.2, byName("screen door").z, 20);
    return true;
  `, 7, 1, async () => {
    await adv(6);
    await shot("zb-04-lineup.png");
  });

  /* ================================================================
   * 8. Table + report
   * ================================================================ */
  console.log("");
  console.log("ZOMBIE BEHAVIOUR - PvZ model check");
  console.log("=".repeat(112));
  console.log(
    pad("Zombie", 14) + pad("armour hp", 20) + pad("tiles/s", 10) + pad("s/tile", 9) +
    pad("eat dps err", 13) + pad("eat wallnut", 13) + "notes",
  );
  console.log("-".repeat(112));
  for (const r of rows) {
    console.log(
      pad(r.type, 14) + pad(r.armor, 20) + pad(r.speed, 10) + pad(r.cellS, 9) +
      pad(`${r.dpsErr} hp`, 13) + pad(`${r.eatS}s`, 13) + r.note,
    );
  }
  console.log("=".repeat(112));
  console.log(`speed: basic ${speeds.basic} tiles/s = ${(1 / speeds.basic).toFixed(2)}s per tile; football ${speeds.football} = ${(1 / speeds.football).toFixed(2)}s per tile = ${(speeds.football / speeds.basic).toFixed(2)}x`);
  if (peaBudget) {
    console.log(`pea budget: plain ${peaBudget.plain} | torchwood'd ${peaBudget.torchwood} (${(peaBudget.torchwood / peaBudget.plain).toFixed(2)}x) | snow ${peaBudget.snow} (chill only)`);
  }
  console.log("");

  const errs = errors();
  if (fails.length) {
    console.log(`FAILED (${fails.length}):`);
    for (const f of fails) console.log("  x " + f);
  } else {
    console.log("ALL ASSERTIONS PASSED");
  }
  console.log(`page errors: ${errs.length}${errs.length ? "\n  " + errs.slice(0, 8).join("\n  ") : ""}`);

  return { rows, fails, errors: errs };
}
