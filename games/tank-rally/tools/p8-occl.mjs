// p8-occl.mjs — why does the chase camera think it is occluded all the time?
//
// The camera was measured pinned at exactly occludeNear (3.2 m) and height+occludeClimb (6.6 m): the
// "last resort" branch, which fires when NO sampled pose is ever clear. This walks the OcclusionGrid
// along the actual eye->hull segment and reports which cells are marked used and what is inside them.
const DIAG = `(() => {
  const g = window.__tankRally, R = g.renderer;
  const t = [...R.runtime.objects.values()].find((o) => o.controller);
  const c = R.camera.position, f = t.feetPosition;
  const grid = R.ensureProxy();
  const CELL = 4;
  const ax = c.x, ay = c.y, az = c.z;
  const bx = f.x, by = f.y + 2.3, bz = f.z;
  const dx = bx - ax, dy = by - ay, dz = bz - az;
  const L = Math.hypot(dx, dy, dz);
  const steps = Math.ceil(L / (CELL * 0.5));
  const hits = [];
  for (let s = 0; s <= steps; s++) {
    const u = s / steps, px = ax + dx * u, py = ay + dy * u, pz = az + dz * u;
    const ix = Math.floor((px - grid.minX) / CELL), iy = Math.floor((py - grid.minY) / CELL), iz = Math.floor((pz - grid.minZ) / CELL);
    if (ix < 0 || iz < 0 || iy < 0 || ix >= grid.nx || iz >= grid.nz || iy >= grid.ny) continue;
    const ci = grid._i(ix, iy, iz);
    if (!grid.used[ci]) continue;
    const k = ci * 6;
    hits.push({
      u: +u.toFixed(2), at: [px, py, pz].map((n) => +n.toFixed(1)),
      box: [0, 1, 2, 3, 4, 5].map((i) => +grid.box[k + i].toFixed(1)),
      size: [+(grid.box[k+3]-grid.box[k]).toFixed(1), +(grid.box[k+4]-grid.box[k+1]).toFixed(1), +(grid.box[k+5]-grid.box[k+2]).toFixed(1)],
    });
  }
  // which scenery objects have geometry inside those boxes?
  const owners = {};
  for (const [id, gm] of R.meshes) {
    const o = R.runtime.objects.get(id);
    const tags = (o?.tags ?? []).join(",");
    const key = o?.primitive?.script?.replace("scripts/gen/", "") ?? ("prim:" + (o?.primitive?.kind ?? "?"));
    if (!owners[key]) owners[key] = { n: 0, tags };
    owners[key].n++;
  }
  let usedCells = 0;
  for (let i = 0; i < grid.used.length; i++) usedCells += grid.used[i];
  return {
    camToHull: +L.toFixed(2), steps, cellsAlong: hits.length,
    grid: { nx: grid.nx, ny: grid.ny, nz: grid.nz, cells: grid.used.length, usedCells,
            memoryMB: +((grid.box.length * 4 + grid.used.length) / 1048576).toFixed(1) },
    firstHits: hits.slice(0, 8),
    sceneryByScript: owners,
    skyDomeInScene: !!R.skyDome,
  };
})()`;

// what does sightBlock itself say, and what happens if the pad is removed?
const PROBE2 = `(() => {
  const g = window.__tankRally, R = g.renderer;
  const t = [...R.runtime.objects.values()].find((o) => o.controller);
  const c = R.camera.position, f = t.feetPosition;
  const out = {};
  for (const pad of [0.9, 0.3, 0]) {
    const r = R.sightBlock(f.x, f.y + 2.3, f.z, c.x, c.y, c.z, pad, t.id);
    out["pad" + pad] = r.map((v) => ({ id: v.id, t: +v.t.toFixed(2), r: +v.r.toFixed(1), static: v.static,
      name: v.obj?.id ?? null, script: v.obj?.primitive?.script?.replace("scripts/gen/", "") ?? null }));
  }
  return out;
})()`;

const out = [
  { do: "wait", ms: 600 },
  { do: "eval", js: DIAG },
  { do: "eval", js: PROBE2 },
];
console.log(JSON.stringify(out, null, 2));