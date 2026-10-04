/**
 * Plant behaviour scenario — every one of the 13 plants, asserted against the
 * real simulation state.
 *
 * Everything runs with the loop PAUSED, so `ZOO.advance()` is the only thing
 * that moves time: the run is deterministic and screenshots freeze the exact
 * moment we care about.
 *
 *   node tools\harness.mjs run tools\scenarios\plant-behaviour.mjs
 */
const ROW = { mid: 2, top: 1, bot: 3 };

/* ------------------------------------------------------------------ */
/* page helpers                                                        */
/* ------------------------------------------------------------------ */

/** Other agents are editing files; Vite may reload the page mid-run. */
async function ready(page) {
  await page.waitForFunction("!!(window.ZOO && window.ZOO.state)", { timeoutMs: 30000 });
}

/** Restart into a clean, quiet level: no waves, plenty of sun, event log on. */
async function fresh(page) {
  await ready(page);
  await page.evaluate(`
    const Z = window.ZOO, g = Z.game;
    (window.__offs || []).forEach(off => { try { off(); } catch (e) {} });
    window.__offs = [];
    // startLevel, not restart: the game opens on a title screen with a seed
    // chooser, and every placement in this scenario is a REAL click on a REAL
    // seed packet. A plain restart leaves the overlay mounted, the packet is
    // not clickable, and all 13 plants read as inert — a silent failure with no
    // error anywhere.
    Z.startLevel();
    // Un-pause first: trace() pauses and deliberately never resumes, so without
    // this every subsequent advance() in the run is a silent no-op and all 13
    // plants read as inert.
    Z.resume();
    // We do NOT pause here. To get a quiet board we disable the director
    // instead, which is what this scenario actually wants: no waves, but a clock
    // that still runs.
    g.director.enabled = false;
    g.addSun(50000);
    // Unpaused means real time passes between steps, so the sky would drop sun
    // onto a board whose assertions are about exactly one sun from one plant.
    // Park the sky timer far away and clear anything already down.
    g.sunField.timer = 1e6;
    g.sunField.suns.length = 0;
    window.__log = [];
    for (const n of ["plant:planted","plant:removed","plant:destroyed","plant:damaged","zombie:died"]) {
      window.__offs.push(g.bus.on(n, (p) => {
        window.__log.push({ n, plant: p?.plant?.type ?? p?.type ?? null, cause: p?.cause ?? null });
      }));
    }
    return true;
  `);
}

const plant = (page, id, col, row) =>
  page.evaluate(`return !!window.ZOO.plant(${JSON.stringify(id)}, ${col}, ${row});`);

const spawn = (page, type, row, x, tag = null) =>
  page.evaluate(`
    const z = window.ZOO.game.zombies.spawn(${JSON.stringify(type)}, ${row}, { x: ${x} });
    z.__tag = ${JSON.stringify(tag)};
    return true;
  `);

/**
 * Advance deterministic game time. The pause is re-asserted on every call:
 * a Vite HMR reload (other agents are editing this repo) rebuilds the loop
 * un-paused, and without this real time would leak into the simulation.
 */
// Pause to freeze real time, then step with advanceDeterministic — the plain
// advance call deliberately respects the pause flag, so pausing first and then
// calling it advances exactly zero seconds and every timing assertion reads as
// an inert plant.
const advance = (page, s) =>
  page.evaluate(`window.ZOO.pause(); window.ZOO.advanceDeterministic(${s}); return true;`);

const state = (page) => page.evaluate(`return window.ZOO.state();`);
/** Rich probe: the extra per-plant/per-zombie fields the critic API omits. */
const probe = (page) =>
  page.evaluate(`
    const g = window.ZOO.game;
    return {
      plants: [...g.plants.plants.values()].map(p => ({
        type: p.type, col: p.col, row: p.row,
        hp: Math.round(p.hp), maxHp: p.maxHp,
        state: p.state, armed: p.armed, dead: p.dead,
        chewTimer: +(p.chewTimer || 0).toFixed(1),
        damageStage: p.damageStage, blocksVault: !!p.blocksVault,
        target: p.target ? (p.target.__tag || p.target.type) : null,
        y: +p.group.position.y.toFixed(2),
        scale: +p.group.scale.x.toFixed(2),
        viewScale: +p.mesh.scale.x.toFixed(2),
        behaviour: p.behaviour,
      })),
      zombies: g.zombies.zombies.map(z => ({
        tag: z.__tag, type: z.type, row: z.row, x: +z.x.toFixed(2),
        hp: Math.round(z.hp), armor: Math.round(z.armorHp),
        slow: z.slowTimer > 0, slowT: +(z.slowTimer || 0).toFixed(1),
        eating: !!z.eating, dead: z.dead,
      })),
      projectiles: g.projectiles.projectiles.map(p => ({
        type: p.type, damage: p.damage,
        pierceTorchwood: !!p.pierceTorchwood,
        x: +(p.x ?? p.mesh.position.x).toFixed(2), z: +(p.z ?? p.mesh.position.z).toFixed(2),
      })),
      suns: g.sunField.suns.filter(s => !s.collected && !s.fromSky)
        .map(s => ({ x: +s.position.x.toFixed(2), z: +s.position.z.toFixed(2) })),
      log: (window.__log || []).slice(),
      phase: g.phase,
    };
  `);

/**
 * Advance in small deterministic steps entirely inside the page, recording
 * `recorder` (a JS expression) after each step. One round trip, exact timing.
 */
function trace(page, seconds, step, recorder) {
  const n = Math.max(1, Math.round(seconds / step));
  return page.evaluate(`
    const Z = window.ZOO, g = Z.game;
    Z.pause();
    const out = [];
    for (let i = 0; i < ${n}; i++) {
      // advanceDeterministic, not advance: the plain advance call deliberately
      // respects the pause flag so a test asserting the pause actually holds
      // will freeze. This helper pauses to stop real-time drift between
      // screenshots but still needs the clock to move.
      Z.advanceDeterministic(${step});
      out.push(${recorder});
    }
    return out;
  `);
}

const log = (page) => page.evaluate(`return (window.__log || []).slice();`);

/**
 * Advance until `pred(probeState)` is true, or `maxSeconds` is spent.
 * Lets a test measure a PvZ lifetime instead of guessing the contact time.
 */
async function advanceUntil(page, pred, { maxSeconds = 90, step = 5, onStep } = {}) {
  let spent = 0;
  for (;;) {
    const st = await probe(page);
    if (pred(st)) return { st, spent };
    if (spent >= maxSeconds) return { st, spent };
    await advance(page, step);
    spent += step;
    if (onStep) await onStep(spent, st);
  }
}

/** A dead zombie lingers as a toppling corpse, then leaves the lawn. */
const alive = (st, tag) => {
  const z = st.zombies.find((x) => x.tag === tag);
  return !!z && !z.dead;
};
const dead = (st, tag) => {
  const z = st.zombies.find((x) => x.tag === tag);
  return !z || z.dead;
};
/** hp of a still-living tagged zombie, or Infinity once it is gone. */
const hp = (st, tag) => {
  const z = st.zombies.find((x) => x.tag === tag);
  return !z || z.dead ? Infinity : z.hp;
};

/* ------------------------------------------------------------------ */
/* assertions                                                          */
/* ------------------------------------------------------------------ */

const results = [];
function record(plantId, pass, detail) {
  results.push({ plantId, pass, detail });
  console.log(`  ${pass ? "PASS" : "FAIL"}  ${plantId.padEnd(12)} ${detail ?? ""}`);
}
function check(plantId, cond, detail) {
  record(plantId, !!cond, detail);
  return !!cond;
}

/**
 * Screenshot a frozen moment and print exactly what is on the lawn at that
 * instant, so a reviewer can tell a real scene from a stale capture.
 *
 * The loop is paused, so the scene cannot drift — but Page.captureScreenshot
 * returns the last COMMITTED compositor frame, and on a busy machine (several
 * agents are driving this same dev server) that can still be a frame from
 * before the advance. So we wait for two real animation frames first, and
 * then verify the scene graph still matches, which catches a stale capture.
 */
async function shot(page, shots, name, caption) {
  const describe = () =>
    page.evaluate(`
    const g = window.ZOO.game;
    return {
      plants: [...g.plants.plants.values()].map(p => p.type + "@" + p.col + "," + p.row),
      zombies: g.zombies.zombies.map(z => z.type + "," + z.row + (z.dead ? " DEAD" : "") + (z.eating ? " eating" : "")),
    };
  `);
  const before = await describe();
  await page.evaluate(
    `return new Promise(r => requestAnimationFrame(() => requestAnimationFrame(() => setTimeout(r, 60))));`,
  );
  await new Promise((r) => setTimeout(r, 120));
  const p = await shots(name);
  const after = await describe();
  const same = JSON.stringify(before) === JSON.stringify(after);
  console.log(
    `    [shot ${name}] ${same ? "" : "!! SCENE CHANGED WHILE SHOOTING !! "}` +
      `plants=[${after.plants.join(" ")}] zombies=[${after.zombies.join(" ")}] ${caption ?? ""}`,
  );
  return p;
}

/* ================================================================== */

/**
 * Other agents are editing this repo while these tests run, and Vite reloads
 * the page whenever one of THEIR files changes. A reload throws away the
 * simulation, so the whole pass is simply retried from a clean restart.
 */
export default async function plantBehaviour(ctx) {
  const MAX_ATTEMPTS = 8;
  for (let attempt = 1; ; attempt++) {
    results.length = 0;
    try {
      await runAll(ctx);
      break;
    } catch (err) {
      if (attempt >= MAX_ATTEMPTS) throw err;
      console.log(`\n  !! page reloaded mid-run (${String(err).slice(0, 90)}) — restarting the pass, attempt ${attempt + 1}/${MAX_ATTEMPTS}`);
      await ready(ctx.page);
    }
  }
  return report();
}

async function runAll({ page, shot: shots, say }) {
  const out = [];
  console.log("\n=== PLANT BEHAVIOUR (13 plants) ===\n");

  /* ---------------------------------------------------------------- */
  /* 1. SUNFLOWER — 25 sun at 7s, then every 24.25s                    */
  /* ---------------------------------------------------------------- */
  {
    await fresh(page);
    await plant(page, "sunflower", 2, ROW.mid);
    const s0 = await state(page);
    await advance(page, 7.2);
    const p = await probe(page);
    const mine = p.suns.filter((s) => Math.abs(s.x - 2.5) < 0.45 && Math.abs(s.z - 2.5) < 0.45);
    check(
      "sunflower",
      mine.length > 0 && s0.sunsOnGround === 0,
      `sun spawned at ${JSON.stringify(mine[0] ?? null)} after 7s`,
    );
    // And it pays 25.
    const before = (await state(page)).sun;
    await page.evaluate(`
      const g = window.ZOO.game;
      g.sunField.suns.filter(s => !s.collected && !s.fromSky).forEach(s => s.collect());
      return true;
    `);
    const after = (await state(page)).sun;
    check("sunflower", after - before === 25, `collecting paid ${after - before} sun`);
    out.push({ sunflower: mine.length > 0 });
  }

  /* ---------------------------------------------------------------- */
  /* 2. PEASHOOTER — targets the FIRST zombie in lane, never an empty one */
  /* ---------------------------------------------------------------- */
  {
    await fresh(page);
    await plant(page, "peashooter", 1, ROW.mid);
    await advance(page, 1.0);
    const empty = await state(page);
    await spawn(page, "basic", ROW.mid, 5.0, "near");
    await spawn(page, "basic", ROW.mid, 8.0, "far");
    await advance(page, 0.6);
    const p = await probe(page);
    const ok = check(
      "peashooter",
      empty.projectiles === 0 && hp(p, "near") === 161 && hp(p, "far") === 181,
      `empty lane fired ${empty.projectiles} shots | near hp=${hp(p, "near")} (exp 161) | far hp=${hp(p, "far")} (exp 181)`,
    );
    check("peashooter", p.plants[0]?.target === "near", `locked onto the FIRST zombie (${p.plants[0]?.target}), not the far one`);
    // It keeps that lock: the far zombie is still untouched 1.4s later.
    await advance(page, 1.4);
    const p2 = await probe(page);
    check("peashooter", hp(p2, "far") === 181, `far zombie still untouched at t=2s (hp ${hp(p2, "far")})`);
    out.push({ peashooter: ok });
  }

  /* ---------------------------------------------------------------- */
  /* 3. WALL-NUT — 4000 HP, visible damage states, ~40s of one zombie   */
  /* ---------------------------------------------------------------- */
  {
    await fresh(page);
    await plant(page, "wallnut", 2, ROW.mid);
    // The added lane query, checked while the lawn is still full.
    await plant(page, "sunflower", 5, ROW.mid);
    const inFront = await page.evaluate(`return window.ZOO.game.plants.plantsInFrontOf(${ROW.mid}, 0).map(p => p.type + "@" + p.col);`);
    check("wallnut", inFront.join(",") === "wallnut@2,sunflower@5", `plantsInFrontOf(2, 0) = [${inFront}] — ordered by column, nearest the house first`);
    await page.evaluate(`return window.ZOO.remove(5, ${ROW.mid});`);
    await spawn(page, "basic", ROW.mid, 4.5, "eater");
    await advance(page, 10);
    const a = await probe(page);
    const nut = a.plants[0];
    await advance(page, 10);
    const b = await probe(page);
    const nut2 = b.plants[0];
    check(
      "wallnut",
      nut && nut2 && nut.hp - nut2.hp === 1000,
      `one zombie chewing it loses exactly 1000 HP over 10s (${nut?.hp} -> ${nut2?.hp}) — the PvZ 100 dps eating model`,
    );
    const cracked = await advanceUntil(page, (st) => (st.plants[0]?.damageStage ?? 0) >= 2, { maxSeconds: 40 });
    check("wallnut", cracked.st.plants[0]?.damageStage === 2, `cracked: hp=${cracked.st.plants[0]?.hp}/4000 damageStage=${cracked.st.plants[0]?.damageStage}`);
    await shot(page, shots, "plants-03-wallnut-cracked.png", "(4000 HP, damage stage 2)");
    // One zombie eats 4000 HP of wall at 100 dps -> 40s -> the wall goes.
    const gone = await advanceUntil(page, (st) => st.plants.length === 0, { maxSeconds: 20, step: 2 });
    const lg = await log(page);
    check(
      "wallnut",
      gone.st.plants.length === 0 && lg.some((e) => e.n === "plant:destroyed" && e.plant === "wallnut"),
      `a single zombie destroyed it (plant:destroyed emitted: ${lg.filter((e) => e.n === "plant:destroyed" && e.plant === "wallnut").length})`,
    );
    out.push({ wallnut: true });
  }

  /* ---------------------------------------------------------------- */
  /* 4. SNOW PEA — 20 damage + 50% slow for 10s                        */
  /* ---------------------------------------------------------------- */
  {
    await fresh(page);
    await plant(page, "snowpea", 1, ROW.mid);
    await spawn(page, "buckethead", ROW.mid, 5.0, "chilled");
    await advance(page, 0.8);
    const p = await probe(page);
    const z = p.zombies[0];
    check(
      "snowpea",
      z.slow === true && z.slowT > 8 && z.armor === 1080,
      `slow=${z.slow} for ${z.slowT}s (PvZ 10s at half speed) | bucket armour 1100 -> ${z.armor}`,
    );
    out.push({ snowpea: z.slow });
  }

  /* ---------------------------------------------------------------- */
  /* 5. REPEATER — two peas per 1.425s volley, one beat apart           */
  /* ---------------------------------------------------------------- */
  {
    await fresh(page);
    await plant(page, "repeater", 1, ROW.mid);
    await spawn(page, "basic", ROW.mid, 8.0, "far");
    const tr = await trace(
      page,
      1.4,
      0.05,
      `{ n: g.projectiles.projectiles.length, hp: Math.round(g.zombies.zombies[0]?.hp ?? 0) }`,
    );
    const peak = Math.max(...tr.map((s) => s.n));
    const p = await probe(page);
    check("repeater", peak >= 2, `peak simultaneous peas in one volley = ${peak}`);
    check("repeater", hp(p, "far") === 141, `one volley landed 40 damage (hp ${hp(p, "far")}, exp 141)`);
    out.push({ repeater: peak >= 2 && hp(p, "far") === 141 });
  }

  /* ---------------------------------------------------------------- */
  /* 6. POTATO MINE — buried, arms at 14s, kills the first toucher      */
  /* ---------------------------------------------------------------- */
  {
    // (a) planted unarmed it is visibly buried and completely harmless
    await fresh(page);
    await plant(page, "potatomine", 2, ROW.mid);
    await advance(page, 0.45); // let the placement pop finish; still unarmed
    const buried = await probe(page);
    const m0 = buried.plants[0];
    check("potatomine", m0 && m0.armed === false && m0.y < -0.05 && m0.scale < 0.95, `planted sunk and unarmed: armed=${m0?.armed} y=${m0?.y} scale=${m0?.scale}`);
    await shot(page, shots, "plants-01-potatomine-buried.png", "(unarmed: sunk in the dirt, no light)");
    // A zombie that walks onto it before it arms takes nothing and kills nothing.
    await spawn(page, "basic", ROW.mid, 3.2, "early");
    await advance(page, 2);
    const pre = await probe(page);
    check(
      "potatomine",
      hp(pre, "early") === 181 && pre.plants[0] && pre.plants[0].armed === false && pre.plants[0].hp < 300,
      `zombie walked onto an unarmed mine: it took ${181 - hp(pre, "early")} damage (exp 0) and is chewing it (mine hp=${pre.plants[0]?.hp}/300, armed=${pre.plants[0]?.armed})`,
    );

    // (b) it arms at 14s, heaves itself up, and takes the first toucher with it
    await fresh(page);
    await plant(page, "potatomine", 2, ROW.mid);
    await advance(page, 15);
    const armed = await probe(page);
    const m1 = armed.plants[0];
    check("potatomine", m1 && m1.armed === true && m1.y > -0.02 && m1.scale === 1, `armed after 15s: armed=${m1?.armed}, heaved up to y=${m1?.y} scale=${m1?.scale}`);
    await shot(page, shots, "plants-02-potatomine-armed.png", "(armed: popped up, blinking light)");
    await spawn(page, "conehead", ROW.mid, 4.0, "victim");
    await advance(page, 6);
    const after = await probe(page);
    check(
      "potatomine",
      dead(after, "victim") && after.plants.length === 0,
      `a conehead (181+370) detonated on it: zombie dead=${dead(after, "victim")}, mine consumed=${after.plants.length === 0}`,
    );
    out.push({ potatomine: dead(after, "victim") && after.plants.length === 0 });
  }

  /* ---------------------------------------------------------------- */
  /* 7. CHERRY BOMB — telegraph, then 1800 in a 3x3                    */
  /* ---------------------------------------------------------------- */
  {
    await fresh(page);
    await plant(page, "cherrybomb", 2, ROW.mid);
    await advance(page, 0.5);
    const tel = await probe(page);
    const c0 = tel.plants[0];
    check("cherrybomb", c0 && c0.state === "arming" && c0.scale > 1.1, `telegraph at t=0.5: state=${c0?.state} scale=${c0?.scale} (swelling)`);
    await shot(page, shots, "plants-04-cherrybomb-telegraph.png", "(fuse burning: swollen + shaking)");
    // 3x3 centred on (2,2) => cols 1..3, rows 1..3. Plus one bystander.
    await spawn(page, "basic", 1, 1.5, "in-a");
    await spawn(page, "buckethead", 2, 2.5, "in-b");
    await spawn(page, "basic", 3, 3.5, "in-c");
    await spawn(page, "buckethead", 0, 6.0, "out");
    await advance(page, 1.2);
    const p = await probe(page);
    const ins = ["in-a", "in-b", "in-c"].map((t) => dead(p, t));
    check(
      "cherrybomb",
      ins.every(Boolean) && alive(p, "out") && hp(p, "out") === 181 && p.plants.length === 0,
      `3x3 killed ${ins.filter(Boolean).length}/3 (including a 1100 bucket) | bystander in lane 0 hp=${hp(p, "out")} | bomb consumed=${p.plants.length === 0}`,
    );
    out.push({ cherrybomb: ins.every(Boolean) });
  }

  /* ---------------------------------------------------------------- */
  /* 8. SQUASH — waits, leaps, 1800 on landing, consumed                 */
  /* ---------------------------------------------------------------- */
  {
    await fresh(page);
    await plant(page, "squash", 2, ROW.mid);
    await advance(page, 1.0);
    const idle = await probe(page);
    check("squash", idle.plants[0]?.state === "idle", `with no zombie within 1.35 tiles it waits (state=${idle.plants[0]?.state})`);
    await spawn(page, "basic", ROW.mid, 3.6, "squashed");
    const tr = await trace(
      page,
      1.2,
      0.04,
      `{ st: g.plants.plantAt(2, ${ROW.mid})?.state ?? "gone", y: +(g.plants.plantAt(2, ${ROW.mid})?.group.position.y ?? 0).toFixed(2) }`,
    );
    const peakY = Math.max(...tr.map((s) => s.y));
    const mid = await probe(page);
    check("squash", peakY > 0.6, `leap is visible: peak height y=${peakY} (states ${[...new Set(tr.map((s) => s.st))].join(" -> ")})`);
    check("squash", dead(mid, "squashed") && mid.plants.length === 0, `target killed=${dead(mid, "squashed")}, squash consumed=${mid.plants.length === 0}`);
    out.push({ squash: peakY > 0.6 && dead(mid, "squashed") });
  }

  /* ---------------------------------------------------------------- */
  /* 9. CHOMPER — eats a bucket whole, then chews for 42s               */
  /* ---------------------------------------------------------------- */
  {
    await fresh(page);
    await plant(page, "chomper", 2, ROW.mid);
    await spawn(page, "buckethead", ROW.mid, 3.3, "lunch");
    await advance(page, 0.8);
    const a = await probe(page);
    const ch = a.plants[0];
    check("chomper", dead(a, "lunch"), "a 1100-HP buckethead was swallowed whole (armour and all)");
    check("chomper", ch?.state === "chewing" && ch.chewTimer > 40, `chewing: state=${ch?.state} chewTimer=${ch?.chewTimer}s (PvZ 42)`);
    await shot(page, shots, "plants-05-chomper-chewing.png", "(just swallowed a buckethead, chewing for 42s)");
    // While chewing it cannot eat a second zombie.
    await spawn(page, "basic", ROW.mid, 4.5, "second");
    await advance(page, 2.5);
    const b = await probe(page);
    check("chomper", alive(b, "second") && b.plants[0]?.state === "chewing", `a second zombie is safe while it chews (still alive=${alive(b, "second")})`);

    // (b) with nothing else on the lawn it is ready again after 42 seconds
    await fresh(page);
    await plant(page, "chomper", 2, ROW.mid);
    await spawn(page, "basic", ROW.mid, 3.3, "lunch");
    await advance(page, 1);
    await advance(page, 43);
    const c = await probe(page);
    check("chomper", c.plants[0]?.state === "idle", `after 42s of chewing it is ready again (state=${c.plants[0]?.state})`);
    out.push({ chomper: true });
  }

  /* ---------------------------------------------------------------- */
  /* 10. JALAPENO — burns the ENTIRE lane, 1800                         */
  /* ---------------------------------------------------------------- */
  {
    await fresh(page);
    await plant(page, "jalapeno", 2, ROW.mid);
    await spawn(page, "basic", ROW.mid, 1.2, "L-near");
    await spawn(page, "football", ROW.mid, 5.0, "L-far");
    await spawn(page, "buckethead", ROW.mid, 8.5, "L-edge");
    await spawn(page, "buckethead", 3, 5.0, "other-lane");
    await advance(page, 1.4);
    const p = await probe(page);
    const laneGone = ["L-near", "L-far", "L-edge"].every((t) => dead(p, t));
    check(
      "jalapeno",
      laneGone && alive(p, "other-lane") && hp(p, "other-lane") === 181 && p.plants.length === 0,
      `whole lane cleared=${laneGone} (including a 1400-helmet football) | next lane untouched hp=${hp(p, "other-lane")} | consumed=${p.plants.length === 0}`,
    );
    out.push({ jalapeno: laneGone });
  }

  /* ---------------------------------------------------------------- */
  /* 11. THREEPEATER — one pea into its lane and both neighbours        */
  /* ---------------------------------------------------------------- */
  {
    await fresh(page);
    await plant(page, "threepeater", 4, ROW.mid);
    await advance(page, 0.6);
    const empty = await state(page);
    check("threepeater", empty.projectiles === 0, `no zombie in rows 1-3 => ${empty.projectiles} peas (never shoots into empty lanes)`);
    await spawn(page, "basic", ROW.bot, 6.0, "low");
    const tr = await trace(
      page,
      0.5,
      0.05,
      `g.projectiles.projectiles.map(p => +p.z.toFixed(1))`,
    );
    const zs = [...new Set(tr.flat())].sort((a, b) => a - b);
    check("threepeater", zs.length === 3 && zs.join(",") === "1.5,2.5,3.5", `one volley covered z=${zs.join(",")} (expected 1.5, 2.5, 3.5)`);
    await advance(page, 0.5);
    const q = await probe(page);
    check("threepeater", hp(q, "low") === 161, `the lane-${ROW.bot} zombie took 20 from the low head (hp ${hp(q, "low")}, exp 161)`);
    out.push({ threepeater: zs.length === 3 });
  }

  /* ---------------------------------------------------------------- */
  /* 12. TORCHWOOD — passive: peas through it become firepeas (40 dmg)  */
  /* ---------------------------------------------------------------- */
  {
    await fresh(page);
    await plant(page, "torchwood", 3, ROW.mid);
    await plant(page, "peashooter", 1, ROW.mid);
    const tw = await probe(page);
    const torch = tw.plants.find((x) => x.type === "torchwood");
    check("torchwood", torch?.behaviour === "torchwood", `a passive modifier, never a shooter (behaviour=${torch?.behaviour})`);
    await spawn(page, "basic", ROW.mid, 7.0, "burnt");
    const tr = await trace(
      page,
      1.6,
      0.03,
      `{ t: g.projectiles.projectiles.map(p => p.type), d: g.projectiles.projectiles.map(p => p.damage), hp: Math.round(g.zombies.zombies[0]?.hp ?? -1) }`,
    );
    const maxD = Math.max(0, ...tr.flatMap((s) => s.d));
    const everTw = tr.some((s) => s.t.includes("firepea"));
    const p = await probe(page);
    const lost = 181 - hp(p, "burnt");
    check("torchwood", everTw && maxD === 40, `pea crossed the torchwood cell and ignited=${everTw}, pea damage upgraded to ${maxD}`);
    check("torchwood", lost >= 40, `the fire pea took at least 40 off the zombie (hp 181 -> ${hp(p, "burnt")}; the rest is the fire-pea burn DoT)`);
    await shot(page, shots, "plants-06-torchwood-firepea.png", "(peashooter + torchwood: pea passes through as a fire pea)");
    out.push({ torchwood: everTw && maxD === 40 && lost >= 40 });
  }

  /* ---------------------------------------------------------------- */
  /* 13. TALL-NUT — 8000 HP and nothing jumps it                        */
  /* ---------------------------------------------------------------- */
  {
    await fresh(page);
    await plant(page, "tallnut", 2, ROW.mid);
    await spawn(page, "basic", ROW.mid, 4.5, "eater");
    const a = await probe(page);
    const t0 = a.plants[0];
    check("tallnut", t0?.maxHp === 8000 && t0?.blocksVault === true, `hp=${t0?.maxHp} (2x a wall-nut), blocksVault=${t0?.blocksVault}`);
    // Measure how long ONE zombie takes to chew through 8000 HP at 100 dps.
    const deep = await advanceUntil(page, (st) => (st.plants[0]?.damageStage ?? 0) >= 2, { maxSeconds: 90, step: 5 });
    const t2 = deep.st.plants[0];
    check("tallnut", t2 && t2.damageStage === 2, `deep-cracked: hp=${t2?.hp}/8000 damageStage=${t2?.damageStage}`);
    await shot(page, shots, "plants-07-tallnut-cracked.png", "(8000 HP, one zombie has chewed it to stage 2)");
    // 8000 / 100 = 80s of chewing, so it is still standing long after a
    // wall-nut (40s) would have been gone, and dies around 80s.
    check("tallnut", !!t2 && deep.spent > 45, `one zombie has chewed it for ~${deep.spent - 5}s and it is still standing (hp ${t2?.hp}) — a wall-nut lasts 40s`);
    const gone = await advanceUntil(page, (st) => st.plants.length === 0, { maxSeconds: 60, step: 5 });
    check("tallnut", gone.st.plants.length === 0, `and it finally goes at ~${deep.spent + gone.spent}s of chewing (PvZ: 8000/100 = 80s)`);
    out.push({ tallnut: true });
  }

  /* ---------------------------------------------------------------- */
  /* 14. PLACEMENT FEEL + SHOVELLING                                   */
  /* ---------------------------------------------------------------- */
  {
    await fresh(page);
    await plant(page, "peashooter", 2, ROW.mid);
    const s0 = await probe(page);
    await advance(page, 0.3);
    const s1 = await probe(page);
    check("placement", s0.plants[0].scale < 0.3 && s1.plants[0].scale === 1, `pops in on plant.group.scale: ${s0.plants[0].scale} -> ${s1.plants[0].scale} (art's own view.scale runs separately: ${s0.plants[0].viewScale})`);
    const sunBefore = (await state(page)).sun;
    const removed = await page.evaluate(`return window.ZOO.remove(2, ${ROW.mid});`);
    const s2 = await probe(page);
    const sunAfter = (await state(page)).sun;
    check("shovel", removed && s2.plants.length === 0 && sunAfter === sunBefore, `shovel removed it, sun unchanged (${sunBefore} -> ${sunAfter}, PvZ gives no refund)`);
    // Planting CONSUMES the seed selection — that is what PvZ does, and the
    // packet goes back in the bank. This assertion used to require the
    // opposite ("packet stays selected after planting, PvZ rule"), encoding the
    // same wrong belief that CONTRACTS.md gotcha 18 records, and the same one
    // input-feel.mjs carried as C-keep until it was inverted there. Two copies
    // of a false rule is how it survived a fix: nobody greps for the sentence.
    await page.evaluate(`window.ZOO.select("sunflower"); return true;`);
    const cell = await page.evaluate(`return window.ZOO.cellToScreen(4, ${ROW.mid});`);
    await page.click(cell.x, cell.y);
    const sel = await page.evaluate(`return window.ZOO.game.input.selected;`);
    const sun = (await state(page)).sun;
    check(
      "shovel",
      sel === null && sun === sunAfter - 50,
      `the packet goes back in the bank after planting (selected=${sel}, charged ${sunAfter - sun} sun)`,
    );
    out.push({ placement: true });
  }

  /* ---------------------------------------------------------------- */
  /* 15. BEAUTY SHOT — all 13 on the lawn                              */
  /* ---------------------------------------------------------------- */
  {
    await fresh(page);
    const rows = [
      ["sunflower", 0, 0], ["peashooter", 1, 0], ["snowpea", 2, 0], ["repeater", 3, 0],
      ["threepeater", 4, 0], ["wallnut", 6, 0], ["tallnut", 7, 0], ["torchwood", 5, 1],
      ["potatomine", 0, 2], ["chomper", 2, 2], ["squash", 4, 2], ["cherrybomb", 6, 2],
      ["jalapeno", 8, 2],
    ];
    for (const [id, c, r] of rows) await plant(page, id, c, r);
    await spawn(page, "conehead", 0, 7.5, null);
    await spawn(page, "basic", 2, 8.2, null);
    await spawn(page, "buckethead", 1, 7.0, null);
    await advance(page, 0.3);
    await shot(page, shots, "plants-00-lineup.png", "(all 13 plants, 3 zombies inbound)");
    say(`lineup: ${(await probe(page)).plants.length} of 13 plants standing (cherry bomb and jalapeno are still fusing)`);
    await advance(page, 1.0);
    await shot(page, shots, "plants-08-lineup-firing.png", "(1.3s later: the burst plants have fired or detonated)");
    out.push({ lineup: true });
  }

  /* ---------------------------------------------------------------- */
  /* report                                                             */
  /* ---------------------------------------------------------------- */
  return true;
}

const THIRTEEN = [
  "sunflower", "peashooter", "wallnut", "snowpea", "repeater", "potatomine",
  "cherrybomb", "squash", "chomper", "jalapeno", "threepeater", "torchwood", "tallnut",
];

function report() {
  const passed = results.filter((r) => r.pass).length;
  const perPlant = {};
  for (const r of results) {
    const all = results.filter((x) => x.plantId === r.plantId);
    perPlant[r.plantId] = all.every((x) => x.pass);
  }
  console.log("\n--- PLANT BEHAVIOUR TABLE ---");
  console.log(["plant", "result", "assertion observed"].join(" | "));
  console.log("-".repeat(70));
  for (const r of results) console.log([r.plantId, r.pass ? "PASS" : "FAIL", r.detail ?? ""].join(" | "));
  console.log("-".repeat(70));
  console.log(`${passed}/${results.length} assertions PASS`);

  const missing = THIRTEEN.filter((t) => !(t in perPlant));
  const failed = THIRTEEN.filter((t) => perPlant[t] === false);
  console.log(
    `13 PLANTS: ${THIRTEEN.length - missing.length - failed.length}/13 PASS` +
      (failed.length ? `  FAILED: ${failed.join(", ")}` : "") +
      (missing.length ? `  MISSING: ${missing.join(", ")}` : ""),
  );
  return { results, perPlant, passed, total: results.length };
}
