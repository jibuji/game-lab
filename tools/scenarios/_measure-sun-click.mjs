/**
 * Measure how far the ground intersection of a click lands from a sun's own
 * ground position, as a function of the sun's height.
 *
 * The player aims at the SPRITE. The ray through the sprite centre continues to
 * the ground BEYOND it, so `tryCollect` has to allow for that offset or clicking
 * a sun exactly where it is drawn misses. The current code guesses it with
 * `radius + |y| * 1.9`, which measures out at ~2.0 cells at rest — nearly two
 * whole cells of lawn where a click is silently stolen by a nearby sun.
 *
 * This produces the number the fix should be built from.
 */
export default async function measure(ctx) {
  const { run, advance, say } = ctx;
  await run("window.ZOO.startLevel(null, 31337); return true;");
  await advance(0.3);

  const heights = [0.55, 0.6, 0.8, 1.2, 1.8, 2.5, 3.2, 3.8, 4.3];
  const rows = [];
  for (const y of heights) {
    const r = await run(`
      const g = window.ZOO.game;
      g.sunField.suns.length = 0;
      // A flower coin parked at the CENTRE of the board so nothing else is in
      // range, then lifted to the height under test.
      const s = g.sunField.spawnAt(g.grid.cellCenterX(4), g.grid.cellCenterZ(2), { fromSky: false });
      s.landed = true;
      s.position.y = ${y};
      s.group.visible = true;
      const before = g.sun;
      const pt = window.ZOO.worldToScreen(s.position.x, s.position.y, s.position.z);
      const hit = window.ZOO.pick(pt.x, pt.y);
      return {
        y: s.position.y,
        scale: +s.baseScale.toFixed(2),
        click: { x: Math.round(pt.x), y: Math.round(pt.y) },
        ray: hit ? { x: +hit.world.x.toFixed(3), z: +hit.world.z.toFixed(3) } : null,
        offset: hit ? +Math.hypot(hit.world.x - s.position.x, hit.world.z - s.position.z).toFixed(3) : null,
        inBounds: hit ? !!g.grid.worldToCell(hit.world.x, hit.world.z) : false,
      };
    `);
    rows.push(r);
  }

  say("sun height -> horizontal offset between the drawn sprite and where the click's ray meets the ground");
  say("");
  say("  height  scale  ray-offset  ray-in-grid  current-reach(0.89+y*1.9)");
  for (const r of rows) {
    const reach = 0.89 + Math.abs(r.y) * 1.9;
    say(
      `  ${String(r.y).padEnd(7)} ${String(r.scale).padEnd(6)} ${String(r.offset).padEnd(11)} ${String(r.inBounds).padEnd(12)} ${reach.toFixed(2)}`,
    );
  }

  const worst = Math.max(...rows.map((r) => r.offset ?? 99));
  say("");
  say(`largest offset a player must be forgiven for: ${worst.toFixed(2)} cells`);
  say(`current reach at rest (y=0.6): ${(0.89 + 0.6 * 1.9).toFixed(2)} cells`);
  say(`suggested reach = offset + sprite radius + 0.12 pad`);

  /* How much lawn does a sun steal clicks from, before and after? */
  say("");
  say("========== how much lawn does one resting sun hijack? ==========");
  for (const [name, fn] of [
    ["current", (y) => 0.89 + Math.abs(y) * 1.9],
    ["proposed", (y) => 0.12 + 0.6 + Math.abs(y - 0.6) * 1.35],
  ]) {
    const hits = await run(`
      const g = window.ZOO.game;
      g.sunField.suns.length = 0;
      g.sunField.spawnAt(g.grid.cellCenterX(4), g.grid.cellCenterZ(2), { fromSky: false });
      const s = g.sunField.suns[0];
      const reach = ${"(y) => 0"}[0];
      let n = 0, total = 0;
      const R = (${fn.toString()})(0.6);
      for (let col = 0; col < g.grid.cols; col++) {
        for (let row = 0; row < g.grid.rows; row++) {
          total++;
          const cx = g.grid.cellCenterX(col), cz = g.grid.cellCenterZ(row);
          // A click on this cell's centre is really a click at the point the
          // ray meets the ground, which is the cell centre itself.
          if (Math.hypot(cx - s.position.x, cz - s.position.z) < R) n++;
        }
      }
      return { R: +R.toFixed(2), hijacked: n, total };
    `);
    say(`  ${name.padEnd(9)} reach=${hits.R} cells -> steals clicks from ${hits.hijacked} of ${hits.total} cells`);
  }
}
