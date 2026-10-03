/**
 * How close does a sun's clickable area come to the CENTRE of the cell next to
 * it, in cells' worth of screen distance?
 *
 * The forgiveness radius cannot be set from first principles: the lawn is drawn
 * in perspective, so "one cell away" is not one constant number of pixels — the
 * row in front of the camera is drawn larger than the row behind it. Whatever
 * FORGIVE_CELLS is, it has to stay under the smallest of these distances or a
 * sun eats the click meant for the cell beside it.
 *
 * Prints, per direction, the distance measured as a fraction of a cell.
 */
export default async function measure(ctx) {
  const { run, advance, say } = ctx;
  await run("window.ZOO.startLevel(null, 5150); return true;");
  await advance(0.3);
  await run("window.ZOO.pause(); return true;");

  const r = await run(`
    const g = window.ZOO.game;
    g.sunField.suns.length = 0;
    const cam = g.camera;
    const rect = g.input._rect;
    const toScreen = (x, y, z) => {
      const v = new (g.input.pointerWorld.constructor)(x, y, z).project(cam);
      return { x: rect.left + ((v.x + 1) / 2) * rect.width, y: rect.top + ((-v.y + 1) / 2) * rect.height };
    };

    // A sun's own two discs, as fractions of the FORGIVE_CELLS that is in force
    // now, so the same units come out the other side.
    const worst = { right: 9, left: 9, front: 9, back: 9, own: 9 };
    const detail = [];
    for (let row = 0; row < g.grid.rows; row++) {
      for (let col = 0; col < g.grid.cols; col++) {
        g.sunField.suns.length = 0;
        const s = g.sunField.spawnAt(g.grid.cellCenterX(col), g.grid.cellCenterZ(row), { fromSky: false });
        s.landed = true; s.position.y = 0.6; s.group.visible = true;
        const cellPx = (() => {
          const a = toScreen(g.grid.cellCenterX(col), 0.6, g.grid.cellCenterZ(row));
          const b = toScreen(g.grid.cellCenterX(col) + 1, 0.6, g.grid.cellCenterZ(row));
          return Math.hypot(b.x - a.x, b.y - a.y);
        })();
        const test = (dc, dr) => {
          if (col + dc < 0 || col + dc >= g.grid.cols) return 9;
          if (row + dr < 0 || row + dr >= g.grid.rows) return 9;
          const t = toScreen(g.grid.cellCenterX(col + dc), 0, g.grid.cellCenterZ(row + dr));
          const p = s.screenPick(t, cam, rect);
          return p ? p.score : 9;    // 1.0 == exactly on the edge of clickable
        };
        const own = test(0, 0);
        const right = test(1, 0), left = test(-1, 0);
        // Which row direction is "toward the camera"? Measure both and name the
        // one that is closer, rather than assuming the sign.
        const rMinus = test(0, -1), rPlus = test(0, 1);
        if (own < worst.own) worst.own = own;
        if (right < worst.right) worst.right = right;
        if (left < worst.left) worst.left = left;
        if (rMinus < worst.front) { worst.front = rMinus; detail.push('front is row-1 at col ' + col + ',row ' + row); }
        if (rPlus < worst.back) worst.back = rPlus;
      }
    }
    for (const s of [...g.sunField.suns]) { s.collected = true; s.done = true; }
    return { worst, detail: detail.slice(0, 2) };
  `);

  say("score of a click on each cell's CENTRE, as a fraction of the clickable edge (1.0 = last pixel that still collects)");
  say("");
  say(`  its own cell : ${r.worst.own.toFixed(2)}   (must be <= 1: clicking the sun works)`);
  say(`  right        : ${r.worst.right.toFixed(2)}   (must be > 1: the cell beside is safe)`);
  say(`  left         : ${r.worst.left.toFixed(2)}`);
  say(`  row -1       : ${r.worst.front.toFixed(2)}   <- ${r.detail[0] ?? ""}`);
  say(`  row +1       : ${r.worst.back.toFixed(2)}`);
  say("");
  const worstNeighbour = Math.min(r.worst.right, r.worst.left, r.worst.front, r.worst.back);
  say(`smallest margin to a neighbouring cell centre: ${worstNeighbour.toFixed(2)} (> 1 means safe)`);
}
