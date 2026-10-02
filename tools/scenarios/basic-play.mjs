/**
 * Basic playtest: build a real opening and fight the first waves.
 * Used as the smoke scenario by builders and as the opening move by critics.
 *
 * Note: seed packets have PvZ recharges, so openings must advance real game
 * time between plantings — that is a feature, not a workaround.
 */
export default async function basicPlay({ run, shot, state, advance, sleep, pickPlant, collectSun, addSun, say }) {
  const report = [];
  const snap = async (label) => {
    const s = await state();
    report.push({
      label,
      sun: s.sun,
      wave: s.wave,
      zombies: s.zombies.length,
      plants: s.plants.length,
      phase: s.phase,
      fps: s.fps,
      tris: s.triangles,
    });
    say(`${label}: sun=${s.sun} wave=${s.wave} zombies=${s.zombies.length} plants=${s.plants.length}`);
    return s;
  };

  // Leave the title screen before the first shot. `harness.mjs run` sets
  // autoStart:false, so without this every PNG this scenario produced was the
  // title overlay — a dimmed, blurred board behind a title card. It is the
  // reference scenario: builders and critics both read its pictures, and for a
  // long time they were reading a menu and calling it the game.
  const started = await run("return window.ZOO.startLevel();");
  say(`startLevel -> ${JSON.stringify(started)}`);
  if (started?.phase !== "playing") {
    say(`  ! still on phase "${started?.phase}" — the frames below will not be gameplay frames`);
  }
  await sleep(200);

  await shot("01-start.png");
  await snap("start");

  // Opening economy: sunflowers down column 0, honouring the 7.5s recharge.
  for (let row = 0; row < 5; row++) {
    await pickPlant("sunflower", 0, row);
    await advance(8);
    await collectSun();
  }
  await sleep(150);
  await shot("02-sunflowers.png");
  await snap("sunflowers");

  // Shooters in column 2, again respecting reloads.
  await addSun(1000);
  for (let row = 0; row < 5; row++) {
    await pickPlant("peashooter", 2, row);
    await advance(8);
  }
  await sleep(150);
  await shot("03-peashooters.png");
  await snap("peashooters");

  // Run to the first wave and look at it.
  await advance(30);
  await collectSun();
  await advance(4);
  await shot("04-first-wave.png");
  await snap("first-wave");

  await advance(14);
  await shot("05-combat.png");
  const s = await snap("combat");
  say(`zombies: ${JSON.stringify(s.zombies.slice(0, 4))}`);
  return { report };
}
