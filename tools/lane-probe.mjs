import { withGame } from "./harness.mjs";

/**
 * Single-lane diagnostic. Build one lane properly and leave the other four
 * empty, so we can see whether a defended lane is capable of holding at all.
 * If even this falls, the problem is the combat maths, not the player's build.
 */
await withGame(async (ctx) => {
  const { run, say, advance, page } = ctx;
  await run(`window.ZOO.startLevel(null, 20240101); return true;`);
  await advance(0.5);
  const log = [];
  for (let i = 0; i < 900; i++) {
    // Lane 2 only: five repeaters behind a wall-nut, topped up as they are eaten.
    await run(`const g=window.ZOO.game; const P=(id,c,r)=>{ g.plants.cooldowns.delete(id); g.plants.place(id,c,r); };
      for (const c of [1,2,3]) P("repeater", c, 2);
      P("wallnut", 5, 2);
      P("potatomine", 7, 2);
      return true;`);
    await advance(0.5);
    const t = await run(`return Math.floor(window.ZOO.game.elapsed);`);
    if (t % 30 === 0 && t > 0) {
      log.push(
        await run(`const st=window.ZOO.state(); const d=window.ZOO.game.director; return {t:${t}, wave:d.wave, spawned:d.spawnedTotal, killed:d.killedTotal, zombies:st.zombies.length, lane2plants:st.plants.filter(p=>p.row===2).length, totalPlants:st.plants.length, sun:st.sun};`),
      );
    }
    if ((await run(`return window.ZOO.game.phase;`)) !== "playing") break;
  }
  say("single defended lane, other four left empty:");
  for (const l of log) say("  " + JSON.stringify(l));
  say(
    "FINAL " +
      JSON.stringify(
        await run(
          `const st=window.ZOO.state(); const d=window.ZOO.game.director; return {phase:st.phase, wave:d.wave, t:+window.ZOO.game.elapsed.toFixed(0), spawned:d.spawnedTotal, killed:d.killedTotal};`,
        ),
      ),
  );
  say("errs=" + page.pageErrors.length);
}, {});
process.exit(0);