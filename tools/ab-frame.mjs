import { withGame } from "./harness.mjs";

/** Capture a representative mid-combat frame for blind A/B judging. */
await withGame(async (ctx) => {
  const { run, shot, advance } = ctx;
  await run(`window.ZOO.startLevel(); window.ZOO.addSun(6000); return true;`);
  const plan = [
    ["sunflower", 0, 0], ["sunflower", 0, 1], ["sunflower", 0, 2],
    ["sunflower", 0, 3], ["sunflower", 0, 4],
    ["peashooter", 2, 0], ["peashooter", 2, 1], ["peashooter", 2, 2],
    ["peashooter", 2, 3], ["peashooter", 2, 4],
    ["repeater", 3, 1], ["repeater", 3, 3], ["snowpea", 1, 2],
    ["wallnut", 4, 1], ["wallnut", 4, 3],
  ];
  for (const [t, c, r] of plan) {
    await run(`const g=window.ZOO.game; g.plants.cooldowns.delete(${JSON.stringify(t)}); g.plants.place(${JSON.stringify(t)}, ${c}, ${r}); return true;`);
    await advance(8);
  }
  await run(`window.ZOO.game.plants.cooldowns.delete("cherrybomb"); window.ZOO.game.plants.place("cherrybomb", 5, 2); return true;`);
  await run(`window.ZOO.spawn("conehead", 0); window.ZOO.spawn("conehead", 1); return true;`);
  await run(`window.ZOO.spawn("buckethead", 2); return true;`);
  await run(`window.ZOO.spawn("newspaper", 3); return true;`);
  await run(`window.ZOO.spawn("screendoor", 4); return true;`);
  await advance(5.2);
  await shot("ab-round4.png");
}, { width: 1920, height: 1080 });
process.exit(0);