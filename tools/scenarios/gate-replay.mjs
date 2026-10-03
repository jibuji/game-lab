/**
 * gate-replay — a DIAGNOSTIC, not the balance gate.
 *
 *   >>> The balance gate is tools/scenarios/spend-bot.mjs. This file cannot
 *   >>> decide whether the level is winnable, and for a long time it was read
 *   >>> as if it could. Its three "honest build orders" are FIXED PLANT LISTS:
 *   >>> they have a finite number of plants, and once a list is spent the bot
 *   >>> buys nothing more for the rest of the run. Measured at the point of
 *   >>> defeat it was sitting on 175-975 sun with 19-26 plants on a 45-cell
 *   >>> board — hoarding, not playing. It reported "lost@w12, therefore the
 *   >>> endgame is overtuned" for many rounds, and that conclusion was wrong:
 *   >>> a need-driven bot that actually spends its bank wins 2 seeds of 3.
 *   >>>
 *   >>> Read this file for what a fixed build order produces. Read spend-bot
 *   >>> for whether the level is balanced.
 *
 * Two questions this still answers that the integration loop kept going back
 * and forth on:
 *
 *   1. Is the level too hard, or is the reference bot broken? `asIs` vs
 *      `replant` run autoplay.mjs's exact strategy twice, differing ONLY in
 *      whether a destroyed plant can be replaced. (autoplay tracks occupancy in
 *      a Map it never prunes, so a cell it has ever planted in is refused for
 *      the rest of the run.)
 *
 *   2. What do the three honest build orders actually do? `ecoFirst`,
 *      `balanced` and `defFirst` reproduce the integrator's three failing
 *      orders. No sun is ever cheated: every plant is bought out of the
 *      economy, on a normal 7.5s/30s recharge, re-decided every tick.
 *
 *   node tools\harness.mjs run tools\scenarios\gate-replay.mjs
 */
const SEEDS = ["sunflower", "peashooter", "wallnut", "repeater", "snowpea", "potatomine", "cherrybomb"];

/** The integrator's three build orders, as (type, column) column-fillers. */
const ORDERS = {
  ecoFirst: [
    ["sunflower", 0], ["sunflower", 1], ["peashooter", 2], ["wallnut", 3], ["repeater", 4],
  ],
  balanced: [
    ["sunflower", 0], ["wallnut", 4], ["repeater", 2], ["repeater", 3],
  ],
  defFirst: [
    ["wallnut", 4], ["peashooter", 2], ["sunflower", 0], ["repeater", 3],
  ],
};

const RUNNER = `
  const ZOO = window.ZOO;
  const COST = { sunflower: 50, peashooter: 100, repeater: 200, wallnut: 50, snowpea: 175, potatomine: 25 };
  const PLANTS_REF = {};

  function collect(g) { for (const s of g.sunField.suns) if (!s.collected) s.collect(); }

  /** autoplay.mjs's strategy, with the replant defect switchable. */
  function makeBot(replant) {
    const planted = new Map();
    return function bot() {
      const g = ZOO.game;
      collect(g);
      if (replant) {
        const live = new Set([...g.plants.plants.keys()]);
        for (const k of [...planted.keys()]) if (!live.has(k)) planted.delete(k);
      }
      const busy = new Set([...g.plants.plants.keys(), ...planted.keys()]);
      const put = (id, c, r) => {
        if (busy.has(c + "," + r)) return false;
        if (g.plants.cooldownLeft(id) > 0) return false;
        if (g.sun < COST[id]) return false;
        if (!g.plants.place(id, c, r)) return false;
        planted.set(c + "," + r, id);
        return true;
      };
      const haveSun = [...planted.values()].filter((t) => t === "sunflower").length;
      if (haveSun < 10) for (let c = 0; c < 2; c++) for (let r = 0; r < 5; r++) put("sunflower", c, r);
      for (let r = 0; r < 5; r++) put("peashooter", 2, r);
      for (let r = 0; r < 5; r++) put("repeater", 3, r);
      const laneHasNut = new Set();
      for (const p of g.plants.all()) if (p.type === "wallnut" || p.type === "tallnut") laneHasNut.add(p.row);
      for (let r = 0; r < 5; r++) if (!laneHasNut.has(r)) put("wallnut", 4, r);
      const lanes = [];
      for (let r = 0; r < 5; r++) {
        let lead = null;
        for (const z of g.zombies.zombies) if (!z.dead && z.row === r && (!lead || z.x < lead.x)) lead = z;
        lanes.push({ row: r, lead, cellsToHouse: lead ? lead.x + 0.55 : Infinity });
      }
      if (g.sun >= 200) for (const l of lanes) if (l.lead && l.cellsToHouse > 5.5) put("potatomine", 8, l.row);
      for (const l of lanes) {
        if (l.lead && (l.lead.type === "football" || l.lead.type === "newspaper")) put("snowpea", 1, l.row);
      }
    };
  }

  /** An honest build order: spend only what the economy produces. */
  function makeOrderBot(order, replant, snow) {
    const planted = new Map();
    return function bot() {
      const g = ZOO.game;
      collect(g);
      if (replant) {
        const live = new Set([...g.plants.plants.keys()]);
        for (const k of [...planted.keys()]) if (!live.has(k)) planted.delete(k);
      }
      const busy = new Set([...g.plants.plants.keys(), ...planted.keys()]);
      const put = (id, c, r) => {
        if (busy.has(c + "," + r)) return false;
        if (g.plants.cooldownLeft(id) > 0) return false;
        if (g.sun < COST[id]) return false;
        if (!g.plants.place(id, c, r)) return false;
        planted.set(c + "," + r, id);
        return true;
      };
      for (const pair of order) for (let r = 0; r < 5; r++) put(pair[0], pair[1], r);
      // The answer a human reaches for and a scripted build order never does:
      // a Snow Pea into any lane holding something fast. A Football is 1581 hp
      // crossing the lawn in 20s, which two peashooters cannot kill in time; a
      // 50% slow is the difference between "reaches the house" and "does not".
      if (snow) {
        for (let r = 0; r < 5; r++) {
          let lead = null;
          for (const z of g.zombies.zombies) {
            if (z.dead || z.row !== r) continue;
            if (!lead || z.x < lead.x) lead = z;
          }
          if (lead && (lead.type === "football" || lead.type === "newspaper")) put("snowpea", 6, r);
        }
      }
    };
  }

  function diagnose(g) {
    // At the moment of defeat: what is actually standing on the lawn, and what
    // did the player have to shoot with? This is the number that says whether a
    // loss is the level being hard or the lawn being mis-built.
    const lanes = [];
    for (let r = 0; r < 5; r++) {
      let lead = null;
      let n = 0;
      let hp = 0;
      for (const z of g.zombies.zombies) {
        if (z.dead || z.row !== r) continue;
        n++;
        hp += Math.max(0, z.hp) + Math.max(0, z.armorHp);
        if (!lead || z.x < lead.x) lead = z;
      }
      const shooters = [];
      const nuts = [];
      let plants = 0;
      let dps = 0;
      for (const p of g.plants.all()) {
        if (p.row !== r) continue;
        plants++;
        if (p.def && p.def.fireRate) {
          shooters.push(p.type);
          dps += (p.def.damage * (p.def.shots || 1)) / p.def.fireRate;
        }
        if (p.type === "wallnut" || p.type === "tallnut") nuts.push(p.type);
      }
      lanes.push(
        "r" + r + ":z" + n + "/hp" + Math.round(hp) + "/lead" + (lead ? lead.type + "@" + lead.x.toFixed(1) : "-") +
        "/p" + plants + "/shoot" + shooters.length + "@" + dps.toFixed(0) + "dps/nut" + nuts.length,
      );
    }
    return lanes.join(" ");
  }

  function run(factory) {
    ZOO.startLevel(SEEDS);
    const g = ZOO.game, loop = ZOO.loop, step = loop.step;
    const bot = factory();
    const n = Math.round(1500 / step);
    let since = 0;
    const marks = [];
    for (let i = 0; i < n && g.phase === "playing"; i++) {
      loop.update(step);
      loop.elapsed += step;
      if (--since <= 0) { since = 30; bot(); }
      if (i % 180 === 0) marks.push(g.waveIndex + ":" + g.plants.plants.size + "p/" + g.sun + "s/" + g.lawnmowers.mowers.filter((m) => m.alive).length + "m");
    }
    return {
      phase: g.phase, wave: g.waveIndex, elapsed: Math.round(g.elapsed), score: g.score,
      mowers: g.lawnmowers.mowers.filter((m) => m.alive).length,
      plants: g.plants.plants.size, trace: marks.join(" "),
      sun: g.sun,
      defeat: g.phase === "playing" ? "" : diagnose(g),
    };
  }

  /**
   * CORRECTNESS, NOT BALANCE. This one cheats sun on purpose, for a single
   * reason: to get a lawn strong enough to reach the end of the level, so the
   * clear semantics can be observed. A wave must be announced cleared only when
   * its zombies are DEAD, and the win must never fire with any standing.
   */
  function runClearedSemantics() {
    ZOO.startLevel(SEEDS);
    const g = ZOO.game, loop = ZOO.loop, step = loop.step;
    const bus = g.bus ?? window.EV;
    const clears = [];
    const onClear = (p) => clears.push({ wave: p.wave, alive: g.zombies.aliveCount });
    const handler = bus.on ? bus.on.bind(bus) : null;
    if (handler) handler("wave:cleared", onClear);
    const n = Math.round(1500 / step);
    const cols = [["sunflower", 0], ["sunflower", 1], ["peashooter", 2], ["repeater", 3], ["wallnut", 4], ["repeater", 5]];
    let since = 0;
    for (let i = 0; i < n && g.phase === "playing"; i++) {
      loop.update(step);
      loop.elapsed += step;
      if (--since <= 0) {
        since = 30;
        g.addSun(5000); // INSTRUMENT ONLY: see above.
        for (const pair of cols) for (let r = 0; r < 5; r++) {
          if (g.plants.plants.has(pair[1] + "," + r)) continue;
          if (g.plants.cooldownLeft(pair[0]) > 0) continue;
          if (g.sun < (COST[pair[0]] || 0)) continue;
          g.plants.place(pair[0], pair[1], r);
        }      }
    }
    return {
      phase: g.phase, wave: g.waveIndex, elapsed: Math.round(g.elapsed), score: g.score,
      mowers: g.lawnmowers.mowers.filter((m) => m.alive).length,
      plants: g.plants.plants.size, trace: "", sun: g.sun,
      aliveAtEnd: g.zombies.aliveCount,
      clears,
      defeat: "",
    };
  }

  const out = { asIs: run(() => makeBot(false)), replant: run(() => makeBot(true)) };
  for (const name of Object.keys(ORDERS)) {
    const order = ORDERS[name];
    out[name] = run(() => makeOrderBot(order, true, false));
  }
  // The same three orders, with the one move a human makes and a scripted
  // column-order does not: a Snow Pea into lanes holding something fast. This is
  // the controlled test for "is the level too hard, or is the bot missing a
  // tool it owns?" Same seed, same economy, same nothing else.
  for (const name of Object.keys(ORDERS)) {
    const order = ORDERS[name];
    out[name + "+snow"] = run(() => makeOrderBot(order, true, true));
  }
  // The number that settles every argument about the opening: how long can a
  // player go with NO defence at all? A sunflower-only lawn is what the first
  // ~90 seconds of this economy actually buys, so the wave that kills it is the
  // wave the opening has to be safe against.
  out.sunOnly = run(() => makeOrderBot([["sunflower", 0], ["sunflower", 1]], true));
  out.doNothing = run(() => () => { collect(ZOO.game); });
  out.semantics = runClearedSemantics();
  return out;
`;

export default async function gateReplay({ page, sleep, say }) {
  for (let i = 0; i < 40; i++) {
    try {
      if (await page.evaluate("return !!(window.ZOO && window.ZOO.game && window.ZOO.game.director);")) break;
    } catch {}
    await sleep(400);
  }

  const out = await page.evaluate(`
    const SEEDS = ${JSON.stringify(SEEDS)};
    const ORDERS = ${JSON.stringify(ORDERS)};
    ${RUNNER}
  `);
  // Shooter stats come from the live plant objects, so no PLANTS table needed.

  const line = (k, v) =>
    `  ${k.padEnd(10)} phase=${String(v.phase).padEnd(6)} wave=${String(v.wave).padStart(2)} ` +
    `time=${String(v.elapsed).padStart(4)}s mowers=${v.mowers}/5 plants=${String(v.plants).padStart(2)} score=${v.score}`;

  console.log("\n=== GATE REPLAY (no sun cheat anywhere) ===");
  for (const [k, v] of Object.entries(out)) {
    console.log(line(k, v) + ` sun=${v.sun}`);
    if (v.defeat) console.log(`             defeat: ${v.defeat}`);
  }
  console.log(`\n  replant A/B : asIs ${out.asIs.phase}@w${out.asIs.wave} ${out.asIs.elapsed}s / ${out.asIs.mowers} mowers` +
    `  ->  replant ${out.replant.phase}@w${out.replant.wave} ${out.replant.elapsed}s / ${out.replant.mowers} mowers`);
  console.log(`  trace(replant): ${out.replant.trace}`);
  say(`orders: ${["ecoFirst", "balanced", "defFirst"].map((k) => `${k}=${out[k].phase}@w${out[k].wave}`).join(" ")}`);
  say(`+snow  : ${["ecoFirst", "balanced", "defFirst"].map((k) => `${k}=${out[k + "+snow"].phase}@w${out[k + "+snow"].wave}`).join(" ")}`);
  const sem = out.semantics;
  console.log(`\n  CLEAR SEMANTICS (sun cheated on purpose, ${sem.phase}@w${sem.wave} ${sem.elapsed}s)`);
  console.log(`    zombies alive at the end      : ${sem.aliveAtEnd}`);
  console.log(`    WAVE_CLEARED events           : ${sem.clears.length}, of those fired with survivors: ${sem.clears.filter((c) => c.alive > 0).length}`);
  console.log(`    win fired with zombies alive  : ${sem.phase === "won" && sem.aliveAtEnd > 0 ? "YES - BUG" : "no"}`);
  return out;
}
