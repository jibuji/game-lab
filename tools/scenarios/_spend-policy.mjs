/**
 * The need-driven build policy, as ONE string, shared by every consumer.
 *
 * It lives here rather than in `spend-bot.mjs` because two things need it and
 * must not be allowed to drift apart:
 *
 *   - `spend-bot.mjs`, the balance gate, which asks "is the level winnable?"
 *   - `ab-capture.mjs`, which builds a board to photograph and asks "does our
 *     frame look like the game a competent player produces?"
 *
 * If those two ever disagreed, the balance gate would be measuring a bot and
 * the A/B would be photographing a different game. A gate that measures
 * something other than what it claims is worse than no gate, because it is
 * believed.
 *
 * It is a string, not a function, because the harness evaluates game code in
 * the page and there is no module loader in there. Everything it touches is the
 * window.ZOO API or game state — no test-only back door, no cheats. The bot
 * does not know the wave table, does not get free sun, and obeys the ordinary
 * recharge on every seed.
 */
export const SPEND_POLICY = `
    const COSTS = Object.fromEntries(window.ZOO.catalog().plants.map(p => [p.id, p.cost]));
    const G = window.ZOO.game;
    const GRID = G.grid;
    const at = (c, r) => G.plants.plantAt(c, r);

    // "I can afford it" is not "I can place it" — canPlant() also refuses a
    // seed that is still recharging. Checking only the purse makes a bot report
    // purchases that silently placed nothing, burn its whole per-tick budget on
    // no-ops, and sit on a full purse all level. See CONTRACTS.md gotcha 21.
    const placeable = (id, c, r) =>
      !at(c, r) && G.sun >= COSTS[id] && G.plants.cooldownLeft(id) <= 0;

    function spendOnce() {
      // Gather first. A player clicks every coin; without this the bot spends
      // its opening 50 sun and then sits at zero while the sky pours sun onto
      // the lawn and lets it expire.
      window.ZOO.collectAllSun();

      const threat = window.ZOO.threatByLane();
      const zombiesIn = (r) => threat[r].zombies;
      const near = (r) => threat[r].lead && threat[r].lead.x < GRID.cellW * 5.5;
      const tryPlace = (id, c, r) => (placeable(id, c, r) && G.plants.place(id, c, r) ? id : null);

      // 0. One cheap mine per threatened lane, as far forward as possible.
      //    25 sun for a one-shot 1800 is the best damage per sun in the game.
      for (const r of [0,1,2,3,4]) {
        if (!near(r)) continue;
        for (const c of [8, 7]) { const id = tryPlace("potatomine", c, r); if (id) return id; }
      }

      // 1. The economy. Ten sunflowers is the breakpoint the rest of the build
      //    is financed from; below it, sun beats damage.
      const flowers = [...G.plants.all()].filter(p => p.type === "sunflower").length;
      if (flowers < 10) {
        for (const c of [0, 1]) for (const r of [2,1,3,0,4]) {
          const id = tryPlace("sunflower", c, r); if (id) return id;
        }
      }

      // 2. A wall in the lane that is actually being pushed, placed at the back
      //    of the formation so the shooters keep firing.
      for (const r of [0,1,2,3,4]) {
        if (!near(r)) continue;
        const id = tryPlace("wallnut", 6, r); if (id) return id;
      }

      // 3. One shooter per lane first — a lane with no damage is a lost lane.
      for (const r of [0,1,2,3,4]) {
        if (zombiesIn(r) === 0) continue;
        for (const c of [2, 1, 3]) { const id = tryPlace("peashooter", c, r); if (id) return id; }
      }

      // 4. A second and third shooter in the lanes under the most pressure.
      for (const r of [4,3,2,1,0]) {
        const shooters = [...G.plants.all()].filter(p => p.row === r &&
          (p.type === "peashooter" || p.type === "repeater" || p.type === "snowpea")).length;
        if (shooters < 2 && zombiesIn(r) > 0) {
          for (const c of [3, 2, 1, 4]) { const id = tryPlace("peashooter", c, r); if (id) return id; }
        }
      }

      // 5. Upgrade: a Repeater in front of a plain Peashooter doubles the lane's
      //    damage for 100 more. Only once the board is defended.
      //    remove()+place() is NOT atomic, so the legality check comes first —
      //    otherwise a repeater on cooldown gifts a free deletion.
      if (G.sun > 400) {
        for (const p of [...G.plants.all()]) {
          if (p.type !== "peashooter" || p.col > 4) continue;
          if (G.sun < COSTS.repeater || G.plants.cooldownLeft("repeater") > 0) continue;
          G.plants.remove(p.col, p.row, { cause: "upgrade" });
          if (G.plants.place("repeater", p.col, p.row)) return "repeater";
          G.plants.place("peashooter", p.col, p.row);
        }
      }

      // 6. Torchwood behind the shooting block, where a lane has enough
      //    throughput for 20 -> 40 to matter.
      if (G.sun > 300) {
        for (const r of [2,1,3,0,4]) {
          const tw = [...G.plants.all()].filter(p => p.row === r && p.type === "torchwood").length;
          if (tw === 0 && zombiesIn(r) > 1) {
            for (const c of [4, 5]) { const id = tryPlace("torchwood", c, r); if (id) return id; }
          }
        }
      }

      // 7. Snow Pea in the deepest lane pressure — slow is a damage multiplier
      //    here because it stretches every bite the wall has to absorb.
      if (G.sun > 500) {
        for (const r of [4,3,2,1,0]) {
          if (zombiesIn(r) < 2) continue;
          for (const c of [3, 2, 1, 4, 5]) { const id = tryPlace("snowpea", c, r); if (id) return id; }
        }
      }

      // 8. Fill anything left with the cheapest thing that is still a plant.
      for (const c of [5,6,7,0,1,2,3,4]) for (const r of [2,1,3,0,4]) {
        for (const id of ["potatomine","sunflower","wallnut","peashooter"]) {
          const got = tryPlace(id, c, r); if (got) return got;
        }
      }
      return null;
    }
`;

/** Install the policy into a running page. Call inside `run()`. */
export const INSTALL_POLICY = `${SPEND_POLICY}
  window.__spend = spendOnce;
  return true;`;
