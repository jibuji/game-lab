/**
 * THE BALANCE EXPERIMENT.
 *
 * `gate-replay.mjs` answers "can a fixed build order reach wave 12?" and the
 * answer has been lost@w12 for every order, with 175-975 sun still in the bank
 * at the moment of defeat. The trace showed the bot sitting on 1875 sun at
 * wave 12 with 3 of 5 mowers left. Either:
 *
 *   A. the bot has a fixed list, runs out of list, and never spends the rest —
 *      in which case the level may well be fine and the GATE is what's wrong;
 *   B. the economy is real, the money is real, and the endgame still beats you —
 *      in which case the level is overtuned and no amount of better play saves
 *      it.
 *
 * This scenario separates them. It is a need-driven bot: every tick it looks at
 * the threat in each lane and buys the highest-priority thing it can afford,
 * forever, in a fixed rank order. It has no build list to exhaust. It is not
 * cheating — it uses no sun the game would not have given a player, breaks no
 * rule, and does not know the wave table.
 *
 * The rank order is the one a competent PvZ player actually uses, and every
 * rank is commented with why it sits where it sits. It lives in
 * _spend-policy.mjs, shared with ab-capture.mjs, because a balance gate and a
 * screenshot script that disagreed would be measuring two different games.
 *
 * The answer, for the record: it is A. A need-driven bot wins 2 seeds of 3.
 */
import { SPEND_POLICY } from "./_spend-policy.mjs";

/**
 * Install the policy into the page.
 *
 * This must happen AFTER every startLevel, not once at the top: spendOnce
 * closes over `G`, and startLevel replaces the whole game object. Installed
 * once up front, the policy spends the first level and then drives a detached
 * graph for the other two seeds, and every result after the first is fiction.
 */
const install = (run) =>
  run(`
    ${SPEND_POLICY}
    window.__spend = spendOnce;
    return true;
  `);

export default async function spendBot(ctx) {
  const { run, sleep, say } = ctx;

  // The clock is FROZEN for the whole run, and every step goes through
  // advanceDeterministic.
  //
  // This scenario used to call plain advance() with the real-time loop running,
  // which meant each of its 2400 iterations advanced 0.25 game-seconds PLUS
  // however much wall-clock happened to elapse in between. Machine load changed
  // that, so the bot's decision cadence drifted relative to the waves, and the
  // same seed played 40 plants in one run and 30 in the next: 2/3 wins once,
  // 1/3 the next time, same code, same seeds. A gate that cannot reproduce its
  // own result is not a gate, and this one had been flapping for a whole round
  // before anyone noticed the cause was the harness and not the balance.
  //
  // Pausing stops the rAF loop from advancing time; advanceDeterministic steps
  // the fixed timestep regardless of the pause flag. Together they make the run
  // a pure function of the seed. See CONTRACTS.md gotchas 5 and 6.
  const advance = (s) => run(`window.ZOO.advanceDeterministic(${s}); return true;`);
  await run("window.ZOO.pause(); return true;");

  const results = [];
  for (const seed of [20240101, 4242, 777]) {
    await run(`window.ZOO.startLevel(null, ${seed}); return true;`);
    await advance(0.3);
    await install(run);

    let steps = 0;
    const trace = [];
    for (let i = 0; i < 2400; i++) {
      await advance(0.25);
      steps++;
      // Spend down, in priority order, until the purse cannot afford anything
      // the policy wants. The whole loop runs inside ONE evaluate: ten
      // round-trips per tick is minutes of harness overhead for a measurement
      // that is about the game, not about the socket.
      const snap = await run(`
        let n = 0;
        while (n < 10) { if (!window.__spend()) break; n++; }
        const s = window.ZOO.state();
        return { n, w: s.wave, t: s.elapsed, sun: s.sun, plants: s.plants.length, mowers: s.mowers.filter(m=>m.alive).length, phase: s.phase };
      `);
      if (snap.n) {
        trace.push(`w${snap.w} t${snap.t.toFixed(0)}s ${snap.n}x sun=${snap.sun} p=${snap.plants} m=${snap.mowers}`);
      }
      if (snap.phase !== "playing") break;
    }

    const final = await run(`
      const G = window.ZOO.game;
      const t = window.ZOO.threatByLane();
      return {
        phase: G.phase, wave: G.waveIndex, t: +G.elapsed.toFixed(0),
        sun: G.sun,
        plants: [...G.plants.all()].map(p => p.type + "@" + p.col + "," + p.row).sort(),
        mowers: G.lawnmowers.mowers.filter(m => m.alive).length,
        hpStanding: t.map(x => x.lead ? x.lead.hp : 0).filter(h => h > 0),
      };
    `);
    results.push({ seed, ...final });
    say("");
    say(`── seed ${seed} ──  ${final.phase}  wave ${final.wave}/12  ${final.t}s  mowers ${final.mowers}/5  banked ${final.sun}`);
    say(`   plants (${final.plants.length}): ${final.plants.join(" ")}`);
    say(`   last buys: ${trace.slice(-4).join(" | ")}`);
    if (final.hpStanding.length) say(`   HP still standing per lane at the end: ${final.hpStanding.join(", ")}`);
  }

  const won = results.filter((r) => r.phase === "won");
  const planted = results.map((r) => r.plants.length);
  const reached = results.map((r) => r.wave);
  say("");
  say("═".repeat(64));
  say(`spending bot: ${won.length}/${results.length} won`);
  for (const r of results) {
    say(`  seed ${r.seed}: ${r.phase} @ wave ${r.wave}/12, ${r.t}s, ${r.plants.length} plants, ${r.sun} banked, mowers ${r.mowers}/5`);
  }
  say("═".repeat(64));

  /* ---- the gate ------------------------------------------------------ *
   * Two-sided on purpose. A level that a competent bot can win is only half
   * of "balanced": it must also still be losable, or nothing you build means
   * anything. Both sides are measured, neither is asserted by vibes.        */
  let checks = 0;
  let failed = 0;
  const ok = (name, cond, detail = "") => {
    checks++;
    if (!cond) failed++;
    say(`${cond ? "  ok  " : "  FAIL"} ${name}${detail ? " — " + detail : ""}`);
  };
  // A run with almost nothing planted is a broken bot, not a balance result,
  // and asserting on it would launder a bug into a verdict.
  const gotGoing = planted.every((n) => n >= 20);
  ok("the bot actually played (>=20 plants in every run)", gotGoing, planted.join(", "));
  ok("a need-driven bot reaches the final wave", reached.every((w) => w >= 12), reached.join(", "));
  ok("a need-driven bot wins at least 2 of 3 seeds", won.length >= 2, `${won.length}/3 won`);

  // The other side: doing nothing, and doing only economy, must still lose.
  for (const [label, setup] of [
    ["nothing at all", ""],
    ["economy only, no defence", `for (let r=0;r<5;r++) for (const c of [0,1]) { G.plants.cooldowns.delete("sunflower"); G.plants.place("sunflower", c, r); }`],
  ]) {
    await run(`window.ZOO.startLevel(null, 20240101); return true;`);
    await advance(0.3);
    await run(`const G = window.ZOO.game; G.addSun(20000); ${setup} return true;`);
    for (let i = 0; i < 900; i++) {
      await advance(0.4);
      if ((await run("return window.ZOO.game.phase;")) !== "playing") break;
    }
    const r = await run(`
      const G = window.ZOO.game;
      return { phase: G.phase, wave: G.waveIndex, t: +G.elapsed.toFixed(0) };
    `);
    ok(`playing ${label} still loses`, r.phase === "lost", `reached wave ${r.wave}/12 at ${r.t}s`);
  }

  say("");
  say(failed === 0 ? `ALL ${checks} CHECKS PASSED` : `FAILED: ${failed} of ${checks} checks`);
  if (failed) throw new Error(`balance gate: ${failed} of ${checks} checks failed`);
}
