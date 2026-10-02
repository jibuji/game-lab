/**
 * critic-roster-dominance — v2. Two corrections over the first pass, both of
 * which had invalidated the numbers:
 *   1. PlantSystem.place() enforces the per-type recharge, so planting three
 *      Peashooters in a row silently placed ONE. put() now clears the cooldown.
 *   2. Damage-per-second was measured against a 181 hp zombie, which dies
 *      mid-window and caps the reading. Now measured against a 1281 hp
 *      Buckethead over 10 s: the armour soaks the window and nothing dies.
 *
 * Plus the question the first pass never asked: if you only ever buy four
 * plants, do the other nine change anything?
 */

const INSTALL = `
(() => {
  if (window.__R2) return "already";
  const Z = window.ZOO;
  const R = {};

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

  /** Place directly, ignoring recharge (setup, not judgement). */
  R.put = (id, col, row) => {
    Z.game.sun = 99999;
    Z.game.plants.cooldowns.delete(id);
    return !!Z.game.plants.place(id, col, row);
  };

  R.clearZombies = () => { for (const z of Z.game.zombies.zombies) z.dead = true; Z.game.zombies.zombies.length = 0; };
  R.clearPlants = () => { Z.game.plants.reset(); };

  /** Damage dealt to one zombie over a fixed window. Armour is the sponge. */
  R.dmg = (plants, ztype, secs) => {
    R.arena(); R.clearZombies(); R.clearPlants();
    const placed = [];
    for (const [id, c, r] of plants) placed.push([id, R.put(id, c, r)]);
    Z.spawn(ztype, 2);
    Z.advance(0.4);
    const z = Z.game.zombies.zombies[0];
    const before = z.hp + z.armorHp;
    Z.advance(secs);
    const after = z.hp + z.armorHp;
    return { placed, dps: +((before - after) / secs).toFixed(2), dealt: Math.round(before - after), dead: !!z.dead };
  };

  /** Seconds for one zombie to eat one wall, no pinning of the mouth. */
  R.eatTime = (id, ztype) => {
    R.arena(); R.clearZombies(); R.clearPlants();
    R.put(id, 4, 2);
    const plant = Z.game.plants.plantAt(4, 2);
    Z.spawn(ztype, 2);
    const z = Z.game.zombies.zombies[0];
    z.x = 4.55;                       // col 4, so findPlant() locks on
    let t = 0;
    while (t < 300 && plant && !plant.dead) { z.x = 4.55; Z.advance(0.05); t += 0.05; }
    return { id, vs: ztype, sec: +t.toFixed(2), maxHp: plant ? plant.maxHp : 0 };
  };

  /** Single-target instant delete, with the zombie standing on top of it. */
  R.instant = (id, ztype) => {
    R.arena(); R.clearZombies(); R.clearPlants();
    R.put(id, 4, 2);
    const plant = Z.game.plants.plantAt(4, 2);
    if (id === "potatomine") Z.advance(15);
    Z.spawn(ztype, 2);
    const z = Z.game.zombies.zombies[0];
    z.x = 5.3;
    let t = 0;
    while (t < 20 && !z.dead && !z.escaped) {
      const alive = Z.game.zombies.zombies[0];
      if (alive && alive.eating && alive.x < 4.2) { /* let it reach the plant */ }
      else if (alive && id !== "potatomine" && alive.x > 5.35) alive.x = 5.3;
      Z.advance(0.05); t += 0.05;
    }
    return { id, vs: ztype, killed: !!z.dead, sec: +t.toFixed(2), plantGone: !!(plant && plant.dead) };
  };

  R.chomper = (ztype) => {
    R.arena(); R.clearZombies(); R.clearPlants();
    R.put("chomper", 4, 2);
    const p = Z.game.plants.plantAt(4, 2);
    Z.spawn(ztype, 2);
    const z = Z.game.zombies.zombies[0];
    let t = 0, killedAt = null;
    while (t < 60 && killedAt === null) { z.x = 5.2; Z.advance(0.05); t += 0.05; if (z.dead) killedAt = t; }
    const chew = p.chewTimer;
    return { vs: ztype, killedAt: killedAt === null ? null : +killedAt.toFixed(2), chewSeconds: Math.round(chew), state: p.state };
  };

  /** Sun VALUE produced, with the recharge obeyed (the real player rule). */
  R.income = (n, secs) => {
    R.arena(); R.clearZombies(); R.clearPlants();
    Z.game.sun = 0;
    let planted = 0;
    let t = 0;
    while (planted < n && t < 120) {
      for (let i = planted; i < n; i++) if (Z.game.plants.place("sunflower", i, 2)) { planted++; break; }
      Z.advance(0.5); t += 0.5;
    }
    Z.game.sun = 0;
    Z.collectAllSun();
    const startSun = Z.game.sun;
    let sky = 0, flower = 0;
    for (let s = 0; s < secs; s += 0.5) {
      Z.advance(0.5);
      for (const s2 of Z.game.sunField.suns) if (!s2.collected && s2.active && s2.fromSky) { s2.collect(); sky++; }
      for (const s2 of Z.game.sunField.suns) if (!s2.collected && s2.active && !s2.fromSky) { s2.collect(); flower++; }
    }
    return { sunflowers: planted, secs, skySun: sky * 25, flowerSun: flower * 25, skyPerMin: +(sky * 25 / secs * 60).toFixed(0), flowerPerMin: +(flower * 25 / secs * 60).toFixed(0) };
  };

  /** Sun on the table at the moment the first zombie appears, per opening. */
  R.opening = (order, label) => {
    Z.startLevel();
    Z.restart(4242);
    Z.game.sun = 50;
    let t = 0, planted = 0, firstZombie = null, sunAt18 = null;
    while (t < 600) {
      const st = Z.state();
      if (st.phase !== "playing") break;
      Z.collectAllSun();
      if (sunAt18 === null && t >= 18) sunAt18 = Z.game.sun;
      if (firstZombie === null && st.zombies.length > 0) firstZombie = +t.toFixed(1);
      while (planted < order.length) {
        const [id, c, r] = order[planted];
        if (!Z.game.plants.canPlant(c, r, id).ok) break;
        if (Z.game.plants.place(id, c, r)) planted++;
      }
      Z.advance(0.25); t += 0.25;
    }
    const st = Z.state();
    return { label, firstZombieAt: firstZombie, sunAt18, planted: planted + "/" + order.length, outcome: st.phase, wave: st.wave, mowersLost: st.mowers.filter(m=>!m.alive).length, seconds: Math.round(st.elapsed) };
  };

  /**
   * The dominance test. Play the whole level with a fixed shopping list and
   * nothing else. If the four-plant list beats the thirteen-plant list, the
   * other nine are decoration.
   */
  R.play = (order, label, opts) => {
    opts = opts || {};
    Z.startLevel();
    Z.restart(opts.seed || 4242);
    Z.game.sun = 50;
    let t = 0, planted = 0, spent = 0;
    let peakAlive = 0, dangerSec = 0;
    const trace = [];
    while (t < 700) {
      const st = Z.state();
      if (st.phase !== "playing") break;
      Z.collectAllSun();
      let acted = false;
      while (planted < order.length) {
        const [id, c, r] = order[planted];
        if (!Z.game.plants.canPlant(c, r, id).ok) break;
        const before = Z.game.sun;
        if (Z.game.plants.place(id, c, r)) { planted++; spent += before - Z.game.sun; acted = true; }
      }
      // Emergency panic button: whatever the plan says, if a lane is about to
      // break and we can afford anything left, use it.
      if (opts.panic && t > 25) {
        const tb = Z.threatByLane();
        let lead = 99;
        for (const l of tb) if (l.cellsToHouse !== null && l.cellsToHouse < lead) lead = l.cellsToHouse;
        if (lead < 1.6) {
          for (const [id, c, r] of order) {
            if (Z.game.plants.canPlant(c, r, id).ok) { const b = Z.game.sun; if (Z.game.plants.place(id, r === undefined ? c : c, r)) { spent += b - Z.game.sun; acted = true; } break; }
          }
        }
      }
      Z.advance(0.25); t += 0.25;
      const a = st.zombies.length;
      if (a > peakAlive) peakAlive = a;
      let lead = 99;
      for (const l of Z.threatByLane()) if (l.cellsToHouse !== null && l.cellsToHouse < lead) lead = l.cellsToHouse;
      if (lead < 2) dangerSec += 0.25;
      if (st.wave !== trace[trace.length - 1]) trace.push(st.wave);
    }
    const st = Z.state();
    return {
      label, outcome: st.phase, wave: st.wave, seconds: Math.round(st.elapsed),
      planted: planted + "/" + order.length, sunSpent: spent,
      mowersLost: st.mowers.filter(m=>!m.alive).length, peakAlive, dangerSec: Math.round(dangerSec),
      wavesReached: trace,
    };
  };

  window.__R2 = R;
  return "installed";
})()
`;

const across = (type, col) => [0, 1, 2, 3, 4].map((r) => [type, col, r]);

export default async function criticRosterDominance(ctx) {
  const { run, say, shot, sleep, state } = ctx;
  const out = {};
  await run(INSTALL);

  /* --- 1. damage rates, armour as the sponge, recharge obeyed ---------- */
  out.dmg = {};
  const cases = [
    ["peashooter x1", [["peashooter", 1, 2]]],
    ["peashooter x2 (1 lane)", [["peashooter", 1, 2], ["peashooter", 2, 2]]],
    ["repeater x1", [["repeater", 1, 2]]],
    ["snowpea x1", [["snowpea", 1, 2]]],
    ["threepeater x1", [["threepeater", 1, 2]]],
    ["peashooter + torchwood", [["peashooter", 1, 2], ["torchwood", 3, 2]]],
    ["repeater + torchwood", [["repeater", 1, 2], ["torchwood", 3, 2]]],
    ["2x peashooter + torchwood", [["peashooter", 1, 2], ["peashooter", 2, 2], ["torchwood", 3, 2]]],
    ["3x peashooter (1 lane)", [["peashooter", 1, 2], ["peashooter", 2, 2], ["peashooter", 3, 2]]],
  ];
  for (const [label, plants] of cases) {
    const r = await run(`return window.__R2.dmg(${JSON.stringify(plants)}, "buckethead", 10);`);
    out.dmg[label] = r;
    say(`${label}: ${r.dps} dps (${r.placed.map((p) => p[1]).join(",")})`);
  }

  /* threepeater: damage split across the three lanes it covers */
  out.threeLanes = await run(`
    (() => { const R=window.__R2, Z=window.ZOO;
      R.arena(); R.clearZombies(); R.clearPlants(); R.put("threepeater", 1, 2);
      Z.spawn("buckethead",1); Z.spawn("buckethead",2); Z.spawn("buckethead",3);
      Z.advance(0.4);
      const zs = Z.game.zombies.zombies; const b = zs.map(z=>z.hp+z.armorHp);
      Z.advance(10);
      return zs.map((z,i)=>({row:z.row, dealtIn10s: Math.round(b[i]-(z.hp+z.armorHp))}));
    })()`);
  say("threepeater per-lane: " + JSON.stringify(out.threeLanes));

  /* --- 2. walls: how long does a zombie actually take ------------------ */
  out.eat = {
    wallnut: await run(`return window.__R2.eatTime("wallnut","basic");`),
    tallnut: await run(`return window.__R2.eatTime("tallnut","basic");`),
  };
  say(`wall ${JSON.stringify(out.eat)}`);

  /* --- 3. single-target deletes, head to head ------------------------- */
  out.instant = {};
  for (const [id, zt] of [["potatomine", "football"], ["squash", "football"], ["chomper", "football"], ["chomper", "buckethead"], ["cherrybomb", "football"], ["jalapeno", "football"]]) {
    const r = await run(`return window.__R2.instant(${JSON.stringify(id)}, ${JSON.stringify(zt)});`);
    out.instant[id + " vs " + zt] = r;
    say(`instant ${id} vs ${zt}: ${JSON.stringify(r)}`);
  }
  out.chomper = await run(`return window.__R2.chomper("football");`);
  say("chomper: " + JSON.stringify(out.chomper));

  /* --- 4. economy, in sun, with the recharge obeyed -------------------- */
  out.income = {};
  for (const n of [0, 1, 4, 8]) {
    const r = await run(`return window.__R2.income(${n}, 180);`);
    out.income[n] = r;
    say(`income with ${n} sunflowers over 180s: ${JSON.stringify(r)}`);
  }

  /* --- 5. the dominance test: four fixed shopping lists --------------- */
  const S1 = [...across("sunflower", 0), ...across("sunflower", 1), ...across("peashooter", 2), ...across("peashooter", 3), ...across("wallnut", 6)];
  const S2 = [...across("sunflower", 0), ...across("sunflower", 1), ...across("peashooter", 2), ...across("sunflower", 2),
             ...across("peashooter", 3), ...across("repeater", 3), ...across("torchwood", 4), ...across("snowpea", 4),
             ...across("threepeater", 4), ...across("wallnut", 6), ...across("repeater", 5)];
  const S3 = [...across("peashooter", 1), ...across("potatomine", 2), ...across("peashooter", 2), ...across("potatomine", 3),
             ...across("peashooter", 3), ...across("sunflower", 4), ...across("sunflower", 4), ...across("peashooter", 4),
             ...across("peashooter", 5), ...across("wallnut", 7), ...across("peashooter", 5), ...across("peashooter", 6)];
  const S4 = [...across("sunflower", 0), ...across("sunflower", 1), ...across("potatomine", 3), ...across("potatomine", 4),
             ...across("squash", 5), ...across("potatomine", 5), ...across("squash", 6), ...across("potatomine", 6),
             ...across("sunflower", 2), ...across("sunflower", 3), ...across("squash", 3), ...across("potatomine", 2)];

  out.plays = {};
  const runs = [
    ["A: sunflower + peashooter + wallnut ONLY", S1],
    ["B: full toolkit (torchwood, threepeater, snowpea, repeater)", S2],
    ["C: one sunflower, 8 peashooters, potato mines", S3],
    ["D: sunflowers + potato mines + squash, no shooters at all", S4],
  ];
  for (const [label, order] of runs) {
    const r = await run(`return window.__R2.play(${JSON.stringify(order)}, ${JSON.stringify(label)}, {});`);
    out.plays[label] = r;
    say(`${label} -> ${r.outcome} @ wave ${r.wave}, ${r.seconds}s, plants ${r.planted}, sun ${r.sunSpent}, mowers lost ${r.mowersLost}, danger ${r.dangerSec}s`);
  }

  /* --- 6. is the opening forced? -------------------------------------- */
  out.openings = [];
  const openings = [
    ["sunflower-first (10 SF)", [...across("sunflower", 0), ...across("sunflower", 1)]],
    ["peashooter-first, 1 SF", [...across("peashooter", 1), ["sunflower", 2, 2], ...across("peashooter", 2), ...across("sunflower", 0), ...across("peashooter", 3), ...across("sunflower", 1), ...across("peashooter", 4), ["sunflower", 4, 2], ...across("wallnut", 6)]],
    ["potato-mine-first, 1 SF", [...across("potatomine", 2), ...across("peashooter", 3), ["sunflower", 0, 0], ...across("potatomine", 3), ...across("peashooter", 4), ["sunflower", 0, 1], ...across("potatomine", 4), ...across("peashooter", 5), ...across("wallnut", 7)]],
  ];
  for (const [label, order] of openings) {
    const r = await run(`return window.__R2.opening(${JSON.stringify(order)}, ${JSON.stringify(label)});`);
    out.openings.push(r);
    say(`opening ${label}: ${JSON.stringify(r)}`);
  }

  /* --- 7. pictures of the moments that decide the roster -------------- */
  await run("window.ZOO.startLevel(); window.ZOO.restart(4242);");
  await run(`window.ZOO.addSun(4000);
    const Z = window.ZOO;
    const put = (id,c,r) => { Z.game.plants.cooldowns.delete(id); return Z.game.plants.place(id,c,r); };
    for (let r=0;r<5;r++){ put("sunflower",0,r); put("sunflower",1,r); }
    for (let r=0;r<5;r++){ put("peashooter",2,r); }
    put("repeater",3,1); put("snowpea",3,2); put("threepeater",3,3);
    put("torchwood",4,2); put("chomper",4,1);
    put("wallnut",6,0); put("tallnut",6,4);
    put("potatomine",5,3); put("squash",5,1);
    return true;`);
  await run(`for (const [t,r] of [["basic",0],["conehead",1],["buckethead",2],["newspaper",3],["football",4]]) window.ZOO.spawn(t,r);
             window.ZOO.spawn("basic",2); window.ZOO.spawn("conehead",2); window.ZOO.advance(3.5); return true;`);
  await sleep(500);
  await shot("critic-roster-a-gallery.png");
  say("gallery shot taken; plants on board: " + (await state()).plants.length);
  await run("window.ZOO.advance(2.5);");
  await shot("critic-roster-b-gallery2.png");

  console.log("\n=== CRITIC ROSTER DOMINANCE ===");
  console.log(JSON.stringify(out, null, 2));
  return out;
}
