/**
 * critic-roster-mechanics — does each of the 13 plants solve a problem that NO
 * OTHER plant solves, and is any one of them strictly better than another?
 *
 * Every number here is measured in the running game. The point of each
 * experiment is to put two plants head-to-head under identical conditions and
 * read the difference off the simulation, not off DESIGN.md.
 */

const INSTALL = `
(() => {
  if (window.__R) return "already";
  const Z = window.ZOO;
  const R = {};
  const S = (sec) => { Z.advance(sec); };

  /** Clean board, director silenced, unlimited sun. */
  R.arena = (seed) => {
    Z.startLevel();
    Z.restart(seed === undefined ? 777 : seed);
    const g = Z.game;
    g.director.enabled = false;
    g.director.state = "idle";
    g.director.timer = 1e9;
    g.director.wave = 0;
    g.sun = 99999;
    return g.phase;
  };

  /** Real input path: seed packet click + cell click. */
  R.plantReal = (id, col, row) => {
    const el = document.querySelector('.seed-packet[data-id="' + id + '"]');
    if (!el) return "no-packet:" + id;
    el.click();
    const c = Z.cellToScreen(col, row);
    const opts = { bubbles: true, clientX: c.x, clientY: c.y, button: 0 };
    const target = document.elementFromPoint(c.x, c.y) || document.body;
    target.dispatchEvent(new PointerEvent("pointerdown", opts));
    target.dispatchEvent(new MouseEvent("mousedown", opts));
    target.dispatchEvent(new PointerEvent("pointerup", opts));
    target.dispatchEvent(new MouseEvent("mouseup", opts));
    target.dispatchEvent(new MouseEvent("click", opts));
    const p = Z.game.plants.plantAt(col, row);
    return p ? p.type : "failed";
  };

  /** Place directly (setup, not judgement). Returns false when illegal. */
  R.put = (id, col, row) => {
    Z.game.sun = 99999;
    return !!Z.game.plants.place(id, col, row);
  };

  R.clearZombies = () => {
    for (const z of Z.game.zombies.zombies) z.dead = true;
    Z.game.zombies.zombies.length = 0;
  };
  R.clearPlants = () => { Z.game.plants.reset(); };

  /** Measured DPS of whatever is shooting at the one zombie in row 2. */
  R.dps = (plants, ztype, secs) => {
    R.arena(); R.clearZombies(); R.clearPlants();
    for (const [id, c, r] of plants) R.put(id, c, r);
    Z.game.sun = 99999;
    Z.spawn(ztype, 2);
    S(0.4);
    const z = Z.game.zombies.zombies[0];
    const hp0 = z.hp + z.armorHp;
    S(secs);
    const hp1 = z.hp + z.armorHp;
    return { dps: +((hp0 - hp1) / secs).toFixed(3), left: Math.round(hp1), dead: !!z.dead };
  };

  /** Seconds for a set of plants to kill a lone zombie. */
  R.killTime = (plants, ztype, cap) => {
    R.arena(); R.clearZombies(); R.clearPlants();
    for (const [id, c, r] of plants) R.put(id, c, r);
    Z.spawn(ztype, 2);
    S(0.3);
    const z = Z.game.zombies.zombies[0];
    let t = 0;
    const dt = 0.05;
    while (t < cap && !z.dead) { Z.advance(dt); t += dt; }
    return { sec: +t.toFixed(2), dead: !!z.dead };
  };

  /** Zombie walking speed with/without a chill, measured. */
  R.walkSpeed = (withSnow) => {
    R.arena(); R.clearZombies(); R.clearPlants();
    if (withSnow) R.put("snowpea", 1, 2);
    Z.spawn("basic", 2);
    S(0.3);
    const z = Z.game.zombies.zombies[0];
    const x0 = z.x; S(4); const x1 = z.x;
    return { tilesPerSec: +((x1 - x0) / 4).toFixed(4), chilled: z.slowTimer > 0 };
  };

  /** Does a projectile from this shooter end up chilled after a Torchwood? */
  R.snowThroughTorch = () => {
    R.arena(); R.clearZombies(); R.clearPlants();
    R.put("snowpea", 1, 2);
    R.put("torchwood", 3, 2);
    Z.spawn("basic", 2);
    S(3);
    const z = Z.game.zombies.zombies[0];
    return { chilledAfterTorchwood: z.slowTimer > 0, slowTimer: +z.slowTimer.toFixed(2) };
  };

  /** How long one zombie takes to eat a wall of HP. */
  R.eatTime = (id) => {
    R.arena(); R.clearZombies(); R.clearPlants();
    R.put(id, 4, 2);
    const plant = Z.game.plants.plantAt(4, 2);
    Z.spawn("basic", 2);
    // Park the zombie right against it.
    const z = Z.game.zombies.zombies[0];
    let t = 0; const dt = 0.05;
    while (t < 300 && plant && !plant.dead) {
      z.x = 4.5 + 0.52;   // mouth reach, per DESIGN 0.49 tiles
      z.eating = plant;
      Z.advance(dt); t += dt;
    }
    return { sec: +t.toFixed(2), hp: plant ? Math.round(plant.hp) : 0, maxHp: plant ? plant.maxHp : 0 };
  };

  /** Does a single-target instant plant delete an armoured zombie? */
  R.instantKill = (id, ztype) => {
    R.arena(); R.clearZombies(); R.clearPlants();
    if (id === "potatomine") { R.put(id, 4, 2); S(15); }
    else R.put(id, 4, 2);
    const plant = Z.game.plants.plantAt(4, 2);
    Z.spawn(ztype, 2);
    let t = 0; const dt = 0.05;
    while (t < 25 && !Z.game.zombies.zombies[0]?.dead && !Z.game.zombies.zombies[0]?.escaped) {
      const z = Z.game.zombies.zombies[0];
      if (z && plant && !plant.dead && (id === "squash" || id === "chomper")) z.x = 4.5 + 0.9;
      Z.advance(dt); t += dt;
    }
    const z = Z.game.zombies.zombies[0];
    return { id, vs: ztype, killed: !!(z && z.dead), sec: +t.toFixed(2), plantGone: !!(plant && plant.dead) };
  };

  /** Chomper downtime after one bite. */
  R.chomperCycle = () => {
    R.arena(); R.clearZombies(); R.clearPlants();
    R.put("chomper", 4, 2);
    const p = Z.game.plants.plantAt(4, 2);
    Z.spawn("buckethead", 2);
    let t = 0; const dt = 0.05; let killed = false;
    while (t < 10) { const z = Z.game.zombies.zombies[0]; if (z && !killed) z.x = 4.5 + 0.8; Z.advance(dt); t += dt; if (Z.game.zombies.zombies[0]?.dead) killed = true; }
    return { killedAfter: +t.toFixed(2), state: p.state, chew: Math.round(p.chewTimer ?? 0) };
  };

  /** Sunflower income. */
  R.sunRate = (n, secs) => {
    R.arena(); R.clearZombies(); R.clearPlants();
    for (let i = 0; i < n; i++) R.put("sunflower", i, 2);
    Z.game.sun = 0;
    let collected = 0;
    for (let t = 0; t < secs; t += 1) { Z.advance(1); collected += Z.collectAllSun(); }
    return { sunflowers: n, secs, collected, perMinute: +(collected / secs * 60).toFixed(1) };
  };

  /** Which zombie types the director can actually produce, over many seeds. */
  R.census = (seeds) => {
    const tally = {};
    const perWave = {};
    const dir = Z.game.director;
    for (let s = 0; s < seeds; s++) {
      Z.game.rng.reset(1000 + s * 7919);
      dir.buildPlan(1000 + s * 7919);
      for (let w = 0; w < dir.levelPlan.length; w++) {
        const key = String(w + 1);
        perWave[key] = perWave[key] || {};
        for (const sp of dir.levelPlan[w]) {
          tally[sp.typeId] = (tally[sp.typeId] || 0) + 1;
          perWave[key][sp.typeId] = (perWave[key][sp.typeId] || 0) + 1;
        }
      }
    }
    return { seeds, totalWaves: dir.totalWaves, tally, perWave };
  };

  /** Replay the REAL wave-10 formation and count what one area plant kills. */
  R.areaTest = (wave, plantId, laneChooser) => {
    R.arena(4242);
    const dir = Z.game.director;
    const plan = dir.levelPlan[wave - 1].map((s) => ({ ...s }));
    for (const sp of plan) {
      let guard = 0;
      while (sp.at - guard > 0 && guard < sp.at) { Z.advance(Math.min(0.05, sp.at - guard)); guard += 0.05; }
      Z.spawn(sp.typeId, sp.row);
    }
    // Run out the rest of the wave so the lawn is fully populated.
    Z.advance(6);
    const live = Z.game.zombies.zombies.filter((z) => !z.dead && !z.escaped);
    const before = live.length;
    if (before === 0) return { wave, plant: plantId, before: 0, killed: 0 };
    const pick = laneChooser(live);
    R.put(plantId, pick.col, pick.row);
    const ids = new Set(live.map((z) => z));
    let t = 0;
    while (t < 3) { Z.advance(0.05); t += 0.05; }
    let killed = 0;
    for (const z of ids) if (z.dead) killed++;
    return { wave, plant: plantId, at: pick, before, killed };
  };

  /** Best-case cherry placement: the 3x3 that covers the most live zombies. */
  R.bestCherryCell = (wave) => {
    R.arena(4242);
    const dir = Z.game.director;
    const plan = dir.levelPlan[wave - 1].map((s) => ({ ...s }));
    for (const sp of plan) {
      let g2 = 0;
      while (sp.at - g2 > 0 && g2 < sp.at) { Z.advance(Math.min(0.05, sp.at - g2)); g2 += 0.05; }
      Z.spawn(sp.typeId, sp.row);
    }
    Z.advance(6);
    const live = Z.game.zombies.zombies.filter((z) => !z.dead && !z.escaped);
    const before = live.length;
    let best = { col: 4, row: 2, n: -1 };
    for (let c = 0; c < 9; c++) for (let r = 0; r < 5; r++) {
      let n = 0;
      for (const z of live) {
        const cc = Z.game.grid.worldToCell(z.x, z.z);
        if (cc && Math.abs(cc.col - c) <= 1 && Math.abs(cc.row - r) <= 1) n++;
      }
      if (n > best.n) best = { col: c, row: r, n };
    }
    R.put("cherrybomb", best.col, best.row);
    const ids = new Set(live.map((z) => z));
    for (let t = 0; t < 3; t += 0.05) Z.advance(0.05);
    let killed = 0; for (const z of ids) if (z.dead) killed++;
    return { wave, plant: "cherrybomb(best 3x3)", at: best, before, killed };
  };

  /** Best-case jalapeno: the lane with the most live zombies. */
  R.bestJalapeno = (wave) => {
    R.arena(4242);
    const dir = Z.game.director;
    const plan = dir.levelPlan[wave - 1].map((s) => ({ ...s }));
    for (const sp of plan) {
      let g2 = 0;
      while (sp.at - g2 > 0 && g2 < sp.at) { Z.advance(Math.min(0.05, sp.at - g2)); g2 += 0.05; }
      Z.spawn(sp.typeId, sp.row);
    }
    Z.advance(6);
    const live = Z.game.zombies.zombies.filter((z) => !z.dead && !z.escaped);
    const before = live.length;
    const per = [0, 0, 0, 0, 0];
    for (const z of live) per[z.row]++;
    let row = 0; for (let i = 1; i < 5; i++) if (per[i] > per[row]) row = i;
    R.put("jalapeno", 4, row);
    const ids = new Set(live.map((z) => z));
    for (let t = 0; t < 3; t += 0.05) Z.advance(0.05);
    let killed = 0; for (const z of ids) if (z.dead) killed++;
    return { wave, plant: "jalapeno(best lane)", row, laneCount: per[row], before, killed };
  };

  /** Sun on the table at first contact (t=18) for different openings. */
  R.opening = (order, label) => {
    R.arena(4242);
    // director back on, real wave schedule
    Z.game.director.enabled = true;
    Z.game.sun = 50;
    let planted = 0, t = 0, firstZombieAt = null, spendable = 0;
    const dt = 0.25;
    while (t < 300) {
      const s = Z.state();
      if (s.phase !== "playing") break;
      if (firstZombieAt === null && s.zombies.length > 0) firstZombieAt = +t.toFixed(2);
      // spend down: plant the next queued thing whenever affordable
      if (planted < order.length) {
        const [id, c, r] = order[planted];
        if (Z.game.plants.canPlant(c, r, id).ok) {
          if (Z.game.plants.place(id, c, r)) { planted++; spendable += Z.game.sun; }
        }
      }
      Z.collectAllSun();
      Z.advance(dt); t += dt;
    }
    return { label, firstZombieAt, planted, sunNow: Z.game.sun, phase: Z.state().phase, mowers: Z.state().mowers.filter(m=>!m.alive).length };
  };

  window.__R = R;
  return "installed";
})()
`;

export default async function criticRosterMechanics(ctx) {
  const { run, shot, say, state, pickPlant, page, sleep } = ctx;
  const out = {};
  await run(INSTALL);

  /* 1. what the game says it has --------------------------------------- */
  out.catalog = await run("return window.ZOO.catalog();");
  say("catalog: " + JSON.stringify(out.catalog.plants));

  /* 2. which zombies the director can actually produce ------------------ */
  out.census = await run("return window.__R.census(120);");
  say("census: " + JSON.stringify(out.census.tally));
  say("per wave: " + JSON.stringify(out.census.perWave));

  /* 3. measured DPS ---------------------------------------------------- */
  out.dps = {};
  const P = await run("return window.ZOO.catalog().plants;");
  const c = Object.fromEntries(P.map((p) => [p.id, p.cost]));
  const cases = [
    ["peashooter", [["peashooter", 1, 2]]],
    ["snowpea", [["snowpea", 1, 2]]],
    ["repeater", [["repeater", 1, 2]]],
    ["3x peashooter (3 lanes)", [["peashooter", 1, 0], ["peashooter", 1, 2], ["peashooter", 1, 4]]],
    ["3x peashooter (1 lane)", [["peashooter", 1, 2], ["peashooter", 2, 2], ["peashooter", 3, 2]]],
    ["threepeater row2", [["threepeater", 1, 2]]],
    ["peashooter+torchwood", [["peashooter", 1, 2], ["torchwood", 3, 2]]],
    ["repeater+torchwood", [["repeater", 1, 2], ["torchwood", 3, 2]]],
    ["2x peashooter + torchwood", [["peashooter", 1, 2], ["peashooter", 2, 2], ["torchwood", 3, 2]]],
  ];
  for (const [label, plants] of cases) {
    const r = await run(`return window.__R.dps(${JSON.stringify(plants)}, "basic", 12);`);
    out.dps[label] = r;
    say(`dps ${label}: ${r.dps} (left ${r.left})`);
  }
  // dps of a threepeater measured in the two NEIGHBOUR lanes
  out.threepeater_neighbour = await run(`
    (() => { const R = window.__R, Z = window.ZOO;
      R.arena(); R.clearZombies(); R.clearPlants();
      R.put("threepeater", 1, 2);
      Z.spawn("basic", 1); Z.spawn("basic", 2); Z.spawn("basic", 3);
      Z.advance(0.4);
      const zs = Z.game.zombies.zombies.filter(z=>!z.dead);
      const before = zs.map(z=>z.hp+z.armorHp);
      Z.advance(12);
      const after = zs.map(z=>z.hp+z.armorHp);
      return zs.map((z,i)=>({row:z.row, dmgPer12s: Math.round(before[i]-after[i]), dead: z.dead}));
    })()`);
  say("threepeater neighbour rows: " + JSON.stringify(out.threepeater_neighbour));

  /* 4. repeater vs two peashooters, same sun --------------------------- */
  out.repeaterVsTwo = {
    repeater: await run(`return window.__R.killTime([["repeater",1,2]], "buckethead", 90);`),
    twoPeas: await run(`return window.__R.killTime([["peashooter",1,2],["peashooter",2,2]], "buckethead", 90);`),
    onePea: await run(`return window.__R.killTime([["peashooter",1,2]], "buckethead", 120);`),
    threePeater: await run(`return window.__R.killTime([["threepeater",1,2]], "buckethead", 120);`),
  };
  say("kill times: " + JSON.stringify(out.repeaterVsTwo));

  /* 5. chill ----------------------------------------------------------- */
  out.walkPlain = await run("return window.__R.walkSpeed(false);");
  out.walkSnow = await run("return window.__R.walkSpeed(true);");
  out.snowThroughTorch = await run("return window.__R.snowThroughTorch();");
  say(`walk plain ${JSON.stringify(out.walkPlain)} snow ${JSON.stringify(out.walkSnow)} snow+torchwood ${JSON.stringify(out.snowThroughTorch)}`);

  /* 6. walls ----------------------------------------------------------- */
  out.wallnut = await run(`return window.__R.eatTime("wallnut");`);
  out.tallnut = await run(`return window.__R.eatTime("tallnut");`);
  say(`eat wallnut ${JSON.stringify(out.wallnut)} tallnut ${JSON.stringify(out.tallnut)}`);

  /* 7. instant kills --------------------------------------------------- */
  out.instant = {};
  for (const [id, zt] of [["potatomine", "buckethead"], ["squash", "football"], ["chomper", "football"], ["cherrybomb", "football"], ["jalapeno", "football"]]) {
    const r = await run(`return window.__R.instantKill(${JSON.stringify(id)}, ${JSON.stringify(zt)});`);
    out.instant[id + " vs " + zt] = r;
    say(`instant ${id} vs ${zt}: ${JSON.stringify(r)}`);
  }
  out.chomperCycle = await run("return window.__R.chomperCycle();");
  say("chomper cycle: " + JSON.stringify(out.chomperCycle));

  /* 8. economy --------------------------------------------------------- */
  out.sunRate = {};
  for (const n of [1, 2, 5]) {
    const r = await run(`return window.__R.sunRate(${n}, 120);`);
    out.sunRate[n] = r;
    say(`sun: ${JSON.stringify(r)}`);
  }

  /* 9. area coverage against the REAL wave plan ------------------------ */
  out.area = {};
  for (const w of [10, 12]) {
    const ch = await run(`return window.__R.bestCherryCell(${w});`);
    const ja = await run(`return window.__R.bestJalapeno(${w});`);
    out.area["wave" + w] = { cherry: ch, jalapeno: ja };
    say(`wave${w}: cherry ${JSON.stringify(ch)} | jalapeno ${JSON.stringify(ja)}`);
  }

  /* 10. real-input planting works? ------------------------------------- */
  await run("window.ZOO.startLevel(); window.ZOO.restart(4242);");
  await sleep(200);
  out.realInput = await run(`
    const out = [];
    for (const [id,col,row] of [["sunflower",1,2],["peashooter",2,2],["wallnut",3,2],["snowpea",4,2],["repeater",5,2]]) {
      window.ZOO.addSun(1000);
      out.push([id, window.__R.plantReal(id,col,row)]);
    }
    return out;`);
  say("real-click planting: " + JSON.stringify(out.realInput));
  out.boardAfterRealInput = (await state()).plants.length;
  await shot("critic-roster-01-board.png");

  console.log("\n=== CRITIC ROSTER MECHANICS ===");
  console.log(JSON.stringify(out, null, 2));
  return out;
}
