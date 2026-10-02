import { withGame } from "./harness.mjs";

/**
 * Honest balance probe: no sun cheat, no debug spawns, spend only what the
 * economy produces. Three build orders x two pinned seeds.
 */
const ORDERS = {
  ecoFirst: `for(let r=0;r<5;r++) for(const c of [0,1]) P("sunflower",c,r); for(let r=0;r<5;r++) P("peashooter",2,r); for(let r=0;r<5;r++) P("wallnut",6,r); for(let r=0;r<5;r++) P("repeater",3,r);`,
  defFirst: `for(let r=0;r<5;r++) P("wallnut",6,r); for(let r=0;r<5;r++) P("peashooter",2,r); for(let r=0;r<5;r++) for(const c of [0,1]) P("sunflower",c,r); for(let r=0;r<5;r++) P("repeater",3,r);`,
  mineHeavy: `for(let r=0;r<5;r++) for(const c of [0,1]) P("sunflower",c,r); for(let r=0;r<5;r++) P("peashooter",2,r); for(let r=0;r<5;r++) P("potatomine",8,r); for(let r=0;r<5;r++) P("wallnut",6,r); for(let r=0;r<5;r++) P("repeater",3,r);`,
};

await withGame(async (ctx) => {
  const { run, say, advance, page } = ctx;
  for (const [name, body] of Object.entries(ORDERS)) {
    const out = [];
    for (const seed of [20240101, 4242]) {
      await run(`window.ZOO.startLevel(null, ${seed}); return true;`);
      await advance(0.5);
      for (let i = 0; i < 800; i++) {
        await run(
          `const g=window.ZOO.game; const P=(id,c,r)=>{ g.plants.cooldowns.delete(id); g.plants.place(id,c,r); }; ${body} return true;`,
        );
        await advance(0.5);
        if ((await run(`return window.ZOO.game.phase;`)) !== "playing") break;
      }
      out.push(
        await run(
          `const st=window.ZOO.state(); return {phase:st.phase, wave:st.wave, t:+window.ZOO.game.elapsed.toFixed(0), plants:st.plants.length, sun:st.sun};`,
        ),
      );
    }
    say(`${name}: ` + JSON.stringify(out));
  }
  say("errs=" + page.pageErrors.length);
}, {});
process.exit(0);