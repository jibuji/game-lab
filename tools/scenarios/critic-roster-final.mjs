/**
 * critic-roster-final — the fair version of the dominance test.
 *
 * v3's shopping lists were played in strict order, so an expensive item
 * (a 325-sun Threepeater) head-of-line-blocked everything behind it and the
 * "full toolkit" runs simply never got built. This bot always plants the
 * CHEAPEST legal+affordable item still on the list, so no list can be
 * starved by its own ordering. Whatever difference remains is the game's.
 *
 * Question: can Sunflower + Peashooter + Wall-nut — three of thirteen — win?
 * And does adding the expensive plants ever help?
 */

const INSTALL = `
(() => {
  if (window.__F) return "already";
  const Z = window.ZOO;
  const A = (t, c) => [0,1,2,3,4].map((r) => [t, c, r]);
  window.__A = A;
  const F = {};

  const COST = { sunflower:50, peashooter:100, wallnut:50, snowpea:175, repeater:200,
                 cherrybomb:150, potatomine:25, chomper:150, squash:50, jalapeno:125,
                 threepeater:325, torchwood:175, tallnut:125 };

  /**
   * order: shopping list of [type, col, row].
   * Plant cheapest-first among whatever is currently affordable.
   */
  F.play = (order, label, opts) => {
    opts = opts || {};
    const seed = opts.seed || 4242;
    Z.startLevel(); Z.restart(seed);
    const g = Z.game;
    g.director.enabled = true; g.director.reset(); g.director.buildPlan(seed); g.director.enabled = true;
    g.sun = 50;
    const remaining = order.map(([id, c, r]) => ({ id, c, r, cost: COST[id] ?? 999 }));
    let t = 0, spent = 0, peakAlive = 0, dangerSec = 0, firstZombie = null, lost = 0;
    const kinds = {};
    while (t < 780) {
      const st = Z.state();
      if (st.phase !== "playing") break;
      if (firstZombie === null && st.zombies.length > 0) firstZombie = +t.toFixed(1);
      Z.collectAllSun();
      // cheapest affordable-and-legal, repeatedly
      for (;;) {
        const cands = remaining.filter((it) => g.plants.canPlant(it.c, it.r, it.id).ok && g.sun >= it.cost);
        if (!cands.length) break;
        cands.sort((a, b) => a.cost - b.cost);
        const it = cands[0];
        const before = g.sun;
        g.plants.place(it.id, it.c, it.r);
        spent += before - g.sun;
        kinds[it.id] = (kinds[it.id] || 0) + 1;
        remaining.splice(remaining.indexOf(it), 1);
      }
      Z.advance(0.25); t += 0.25;
      if (st.zombies.length > peakAlive) peakAlive = st.zombies.length;
      let lead = 99;
      for (const l of Z.threatByLane()) if (l.cellsToHouse !== null && l.cellsToHouse < lead) lead = l.cellsToHouse;
      if (lead < 2) dangerSec += 0.25;
    }
    const st = Z.state();
    return { label, outcome: st.phase, waveReached: st.wave, seconds: Math.round(st.elapsed),
             firstZombieAt: firstZombie, unplanted: remaining.length, planted: order.length - remaining.length,
             sunSpent: spent, mowersLost: st.mowers.filter(m=>!m.alive).length,
             peakAlive, dangerSec: Math.round(dangerSec), breakdown: kinds, score: st.score };
  };

  window.__F = F;
  return "installed";
})()
`;

export default async function criticFinal(ctx) {
  const { run, say, shot, sleep, state } = ctx;
  const out = { plays: [] };
  await run(INSTALL);

  const lists = {
    // 3 of 13
    "L1 sunflower+peashooter+wallnut (3 of 13)":
      `[...window.__A("sunflower",0), ...window.__A("sunflower",1), ...window.__A("peashooter",2), ...window.__A("peashooter",3), ...window.__A("peashooter",4), ...window.__A("wallnut",6), ...window.__A("peashooter",5)]`,
    // 4 of 13: add repeater
    "L2 + repeater":
      `[...window.__A("sunflower",0), ...window.__A("sunflower",1), ...window.__A("peashooter",2), ...window.__A("peashooter",3), ...window.__A("peashooter",4), ...window.__A("repeater",3), ...window.__A("repeater",2), ...window.__A("wallnut",6), ...window.__A("peashooter",5)]`,
    // 5 of 13: repeaters behind a torchwood
    "L3 repeater+torchwood":
      `[...window.__A("sunflower",0), ...window.__A("sunflower",1), ...window.__A("peashooter",2), ...window.__A("peashooter",3), ...window.__A("repeater",3), ...window.__A("torchwood",4), ...window.__A("repeater",2), ...window.__A("torchwood",3), ...window.__A("repeater",4), ...window.__A("wallnut",6)]`,
    // 6 of 13: add snow pea + threepeater
    "L4 +snowpea+threepeater":
      `[...window.__A("sunflower",0), ...window.__A("sunflower",1), ...window.__A("peashooter",2), ...window.__A("peashooter",3), ...window.__A("threepeater",4), ...window.__A("repeater",3), ...window.__A("torchwood",4), ...window.__A("snowpea",2), ...window.__A("snowpea",4), ...window.__A("wallnut",6), ...window.__A("peashooter",5)]`,
    // everything the seed chooser offers, used deliberately
    "L5 all 13, deliberate":
      `[...window.__A("sunflower",0), ...window.__A("sunflower",1), ...window.__A("sunflower",2), ...window.__A("peashooter",3), ...window.__A("threepeater",4),
        ...window.__A("peashooter",5), ...window.__A("repeater",5), ...window.__A("torchwood",6), ...window.__A("snowpea",6), ...window.__A("snowpea",5),
        ...window.__A("repeater",6), ...window.__A("wallnut",7), ...window.__A("tallnut",7), ...window.__A("potatomine",8,0), ...window.__A("potatomine",8,1),
        ...window.__A("potatomine",8,2), ...window.__A("potatomine",8,3), ...window.__A("potatomine",8,4), ...window.__A("squash",8,0), ...window.__A("squash",8,1),
        ...window.__A("squash",8,2), ...window.__A("squash",8,3), ...window.__A("squash",8,4), ...window.__A("chomper",8,0), ...window.__A("chomper",8,2),
        ...window.__A("cherrybomb",8,1), ...window.__A("cherrybomb",8,3), ...window.__A("jalapeno",8,2), ...window.__A("jalapeno",8,4)]`,
  };

  for (const [label, src] of Object.entries(lists)) {
    for (const seed of [4242, 777]) {
      const r = await run(`const o = ${src}; return window.__F.play(o, ${JSON.stringify(label + " seed " + seed)}, {seed:${seed}});`);
      out.plays.push(r);
      say(`${label} [seed ${seed}] -> ${r.outcome} @ wave ${r.waveReached} (${r.seconds}s), planted ${r.planted}, sun ${r.sunSpent}, mowersLost ${r.mowersLost}, danger ${r.dangerSec}s, mix ${JSON.stringify(r.breakdown)}`);
    }
  }

  /* a real huge-wave frame, taken from a real wave-10 arrival */
  await run(`window.ZOO.startLevel(); window.ZOO.restart(4242);
    const Z=window.ZOO, g=Z.game; g.director.enabled=true; g.sun=6000;
    const put=(id,c,r)=>{ g.plants.cooldowns.delete(id); return g.plants.place(id,c,r); };
    for(let r=0;r<5;r++){ put("sunflower",0,r); put("sunflower",1,r); put("peashooter",2,r); }
    put("repeater",3,0); put("snowpea",3,1); put("threepeater",3,2); put("repeater",3,3); put("peashooter",3,4);
    put("torchwood",4,2); put("chomper",4,3); put("wallnut",6,1); put("tallnut",6,3); put("potatomine",5,4);
    put("potatomine",8,0); put("potatomine",8,2); put("squash",8,4);
    Z.advance(15); return true;`);
  await sleep(300);
  await run(`const Z=window.ZOO;
    for (let w=1; w<=9; w++) Z.startWave();
    Z.advance(2);
    for(let i=0;i<40;i++) Z.advance(0.5);
    return Z.state().zombies.length;`);
  await sleep(400);
  await shot("critic-roster-e-hugewave.png");
  say("huge-wave frame: alive=" + (await state()).zombies.length + " wave=" + (await state()).wave);
  await run("window.ZOO.advance(4);");
  await shot("critic-roster-f-hugewave2.png");

  console.log("\n=== FINAL ===");
  console.log(JSON.stringify(out, null, 2));
  return out;
}
