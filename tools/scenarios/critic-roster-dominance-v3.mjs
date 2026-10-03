/**
 * critic-roster-dominance-v3 — re-run of the parts v2 got wrong.
 *
 *   BUG 1: PlantSystem's director is a singleton. arena() sets enabled=false,
 *          and nothing sets it back, so every play()/opening() in v2 ran a
 *          700 s level with the wave director switched off: wave 0, no
 *          zombies, "no danger", and every shopping list "survived". That
 *          result was meaningless. Fixed: explicitly re-enable and re-arm.
 *   BUG 2: income() zeroed sun before planting the sunflowers, so it always
 *          planted zero. Fixed: fund first, then measure.
 *   BUG 3: chomper's chew timer was read at the instant of the bite, before
 *          the chew state begins. Fixed: keep stepping until state==='chewing'.
 */

const INSTALL = `
(() => {
  if (window.__R3) return "already";
  const Z = window.ZOO;
  const R = {};
  const across = (t, c) => [0,1,2,3,4].map((r) => [t, c, r]);

  R.put = (id, col, row) => {
    Z.game.sun = 99999;
    Z.game.plants.cooldowns.delete(id);
    return !!Z.game.plants.place(id, col, row);
  };

  R.income = (n, secs) => {
    Z.startLevel(); Z.restart(777);
    const g = Z.game;
    g.director.enabled = false; g.director.state = "idle"; g.director.timer = 1e9;
    g.sun = 99999;
    let planted = 0, t = 0;
    while (planted < n && t < 180) {
      if (Z.game.plants.place("sunflower", planted, 2)) planted++;
      else { Z.advance(0.5); t += 0.5; }
    }
    Z.advance(1);
    Z.collectAllSun();
    g.sun = 0;
    const sf = g.sunField;
    sf.skyCollected = 0; sf.flowerCollected = 0;
    let skyDrops = 0, flowerDrops = 0;
    for (let s = 0; s < secs; s += 0.5) {
      Z.advance(0.5);
      for (const tok of sf.suns) if (!tok.collected && tok.active && tok.fromSky) { tok.collect(); skyDrops++; }
      for (const tok of sf.suns) if (!tok.collected && tok.active && !tok.fromSky) { tok.collect(); flowerDrops++; }
    }
    return { sunflowersPlanted: planted, secs, skySunValue: skyDrops*25, flowerSunValue: flowerDrops*25,
             skyPerMin: +(skyDrops*25/secs*60).toFixed(0), flowerPerMin: +(flowerDrops*25/secs*60).toFixed(0) };
  };

  R.chomper = () => {
    Z.startLevel(); Z.restart(777);
    const g = Z.game;
    g.director.enabled = false; g.director.state = "idle"; g.director.timer = 1e9;
    g.sun = 99999;
    R.put("chomper", 4, 2);
    const p = g.plants.plantAt(4, 2);
    Z.spawn("football", 2);
    const z = g.zombies.zombies[g.zombies.zombies.length-1];
    let t = 0, killedAt = null, chewSeen = 0, whileChewing = null;
    while (t < 120 && whileChewing === null) {
      if (!z.dead) z.x = Math.min(z.x, 5.25);
      Z.advance(0.05); t += 0.05;
      if (z.dead && killedAt === null) killedAt = +t.toFixed(2);
      if (p.state === "chewing") { if (whileChewing === null) whileChewing = +(t-(killedAt||t)).toFixed(2); chewSeen = Math.max(chewSeen, Math.round(p.chewTimer)); }
    }
    return { killedAt, chewObservedSeconds: chewSeen, stillChewingAt120s: whileChewing !== null };
  };

  R.play = (order, label, opts) => {
    opts = opts || {};
    Z.startLevel(); Z.restart(opts.seed || 4242);
    const g = Z.game;
    // The director is a singleton; arm it explicitly.
    g.director.enabled = true;
    g.director.state = "idle";
    g.director.reset();
    g.director.buildPlan(opts.seed || 4242);
    g.director.enabled = true;
    g.sun = 50;
    let t = 0, planted = 0, spent = 0, peakAlive = 0, dangerSec = 0, firstZombie = null;
    const waves = [];
    let lastWave = -1;
    while (t < 760) {
      const st = Z.state();
      if (st.phase !== "playing") break;
      if (firstZombie === null && st.zombies.length > 0) firstZombie = +t.toFixed(1);
      if (st.wave !== lastWave) { lastWave = st.wave; waves.push({ wave: st.wave, t: Math.round(t), sun: st.sun, plants: st.plants.length }); }
      Z.collectAllSun();
      while (planted < order.length) {
        const [id, c, r] = order[planted];
        if (!g.plants.canPlant(c, r, id).ok) break;
        const before = g.sun;
        if (g.plants.place(id, c, r)) { planted++; spent += before - g.sun; }
      }
      Z.advance(0.25); t += 0.25;
      if (st.zombies.length > peakAlive) peakAlive = st.zombies.length;
      let lead = 99;
      for (const l of Z.threatByLane()) if (l.cellsToHouse !== null && l.cellsToHouse < lead) lead = l.cellsToHouse;
      if (lead < 2) dangerSec += 0.25;
    }
    const st = Z.state();
    return { label, outcome: st.phase, waveReached: st.wave, seconds: Math.round(st.elapsed),
             firstZombieAt: firstZombie, planted: planted + "/" + order.length, sunSpent: spent,
             mowersLost: st.mowers.filter(m=>!m.alive).length, peakAlive, dangerSec: Math.round(dangerSec), waves };
  };

  window.__R3 = R;
  window.__A = across;
  return "installed";
})()
`;

export default async function criticDominanceV3(ctx) {
  const { run, say, shot, sleep, state } = ctx;
  const out = {};
  await run(INSTALL);

  out.income = {};
  for (const n of [0, 1, 4, 8]) {
    const r = await run(`return window.__R3.income(${n}, 180);`);
    out.income[n] = r;
    say(`income ${n} sunflowers / 180s: ${JSON.stringify(r)}`);
  }
  out.chomper = await run("return window.__R3.chomper();");
  say("chomper: " + JSON.stringify(out.chomper));

  const S1 = `[...window.__A("sunflower",0), ...window.__A("sunflower",1), ...window.__A("peashooter",2), ...window.__A("peashooter",3), ...window.__A("wallnut",6)]`;
  const S2 = `[...window.__A("sunflower",0), ...window.__A("sunflower",1), ...window.__A("peashooter",2), ...window.__A("sunflower",2),
               ...window.__A("peashooter",3), ...window.__A("repeater",3), ...window.__A("torchwood",4), ...window.__A("snowpea",4),
               ...window.__A("threepeater",4), ...window.__A("wallnut",6), ...window.__A("repeater",5)]`;
  const S3 = `[...window.__A("peashooter",1), ...window.__A("potatomine",2), ...window.__A("peashooter",2), ...window.__A("potatomine",3),
               ...window.__A("peashooter",3), ...window.__A("sunflower",4), ...window.__A("sunflower",4), ...window.__A("peashooter",4),
               ...window.__A("peashooter",5), ...window.__A("wallnut",7), ...window.__A("peashooter",5), ...window.__A("peashooter",6)]`;
  const S4 = `[...window.__A("sunflower",0), ...window.__A("sunflower",1), ...window.__A("potatomine",3), ...window.__A("potatomine",4),
               ...window.__A("squash",5), ...window.__A("potatomine",5), ...window.__A("squash",6), ...window.__A("potatomine",6),
               ...window.__A("sunflower",2), ...window.__A("sunflower",3), ...window.__A("squash",3), ...window.__A("potatomine",2)]`;
  const S5 = `[...window.__A("sunflower",0), ...window.__A("sunflower",1), ...window.__A("sunflower",2), ...window.__A("peashooter",3),
               ...window.__A("peashooter",4), ...window.__A("snowpea",5), ...window.__A("repeater",5), ...window.__A("torchwood",6),
               ...window.__A("wallnut",7), ...window.__A("jalapeno",8,2)[0], ...window.__A("peashooter",6), ...window.__A("chomper",8,1)[0]]`;

  out.plays = [];
  const runs = [
    ["A — sunflower + peashooter + wall-nut ONLY (3 of 13)", S1],
    ["B — full toolkit: torchwood / threepeater / snow pea / repeater", S2],
    ["C — 1 sunflower, 8 peashooters, potato mines", S3],
    ["D — sunflowers + potato mines + squash, ZERO shooters", S4],
    ["E — text: sunflower x15 then snow pea / repeater / torchwood / jalapeno", S5],
  ];
  for (const [label, src] of runs) {
    const r = await run(`const o = ${src}; return window.__R3.play(o, ${JSON.stringify(label)}, {});`);
    out.plays.push(r);
    say(`${r.label} -> ${r.outcome} @ wave ${r.waveReached} (${r.seconds}s), plants ${r.planted}, sun ${r.sunSpent}, mowersLost ${r.mowersLost}, peakAlive ${r.peakAlive}, danger ${r.dangerSec}s`);
  }

  /* a real combat frame and a huge-wave banner */
  await run(`window.ZOO.startLevel(); window.ZOO.restart(4242);
    const Z = window.ZOO, g = Z.game; g.director.enabled = true; g.sun = 3000;
    const put = (id,c,r) => { g.plants.cooldowns.delete(id); return g.plants.place(id,c,r); };
    for (let r=0;r<5;r++){ put("sunflower",0,r); put("sunflower",1,r); put("peashooter",2,r); }
    put("repeater",3,0); put("snowpea",3,1); put("threepeater",3,2); put("repeater",3,3); put("peashooter",3,4);
    put("torchwood",4,2); put("chomper",4,3); put("wallnut",6,1); put("tallnut",6,3);
    put("potatomine",5,4); put("squash",5,1); put("cherrybomb",8,0); put("jalapeno",8,4);
    Z.advance(6);
    for (const [t,r] of [["basic",0],["conehead",1],["buckethead",2],["newspaper",3],["football",4],["basic",2],["conehead",2],["basic",3]]) Z.spawn(t,r);
    Z.advance(3.0); return true;`);
  await sleep(500);
  await shot("critic-roster-c-combat.png");
  await run("window.ZOO.advance(2.0);");
  await shot("critic-roster-d-combat2.png");

  console.log("\n=== V3 ===");
  console.log(JSON.stringify(out, null, 2));
  return out;
}
