// p8-occl2.mjs — does the sightline actually fire when something really is in the way?
//
// With the grid fixed the rig holds its authored 9.0 m / 3.6 m pose for 99.95% of a lap, which is correct
// on an open road but proves nothing on its own. This forces the two cases the piece is for:
//
//   A  a RIVAL between the eye and the hull   -> the moving-object path (per-object bounding spheres)
//   B  the hull driven OFF the road into the lane hedge -> the static path (the OcclusionGrid)
//
// and reports how far the rig actually pulled in, and whether the hull came back into view.
const SETUP = `(() => {
  const g = window.__tankRally, R = g.renderer;
  const t = [...R.runtime.objects.values()].find((o) => o.controller);
  window.__p8t = t;
  window.__p8log = [];
  window.__p8on = true;
  const loop = () => {
    if (!window.__p8on) return;
    const tt = window.__p8t;
    if (tt && !tt.dead) {
      const c = R.camera.position, f = tt.feetPosition;
      window.__p8log.push({
        d: +Math.hypot(c.x - f.x, c.z - f.z).toFixed(2),
        h: +(c.y - f.y).toFixed(2),
        r: R.sightBlock(f.x, f.y + 2.3, f.z, c.x, c.y, c.z, 0.9, tt.id)?.length ?? -1,
      });
    }
    requestAnimationFrame(loop);
  };
  requestAnimationFrame(loop);
  return "watching";
})()`;

const READ = (label) => `(() => {
  const l = window.__p8log ?? [];
  const q = (a, p) => { const b = [...a].sort((x, y) => x - y); return b[Math.floor((b.length - 1) * p)] ?? null; };
  const ds = l.map((v) => v.d), hs = l.map((v) => v.h);
  const blocked = l.filter((v) => v.r > 0).length;
  window.__p8log = [];
  return { case: "${label}", frames: l.length, blockedFrames: blocked,
    dist: { min: q(ds, 0), p05: q(ds, 0.05), med: q(ds, 0.5), max: q(ds, 1) },
    height: { min: q(hs, 0), med: q(hs, 0.5), max: q(hs, 1) } };
})()`;

// A: park a rival exactly on the eye->hull line, three metres in front of the eye.
const RIVAL = `(() => {
  const g = window.__tankRally, R = g.renderer;
  const t = window.__p8t;
  const rivals = [...R.runtime.objects.values()].filter((o) => o.tags?.includes("tank") && o !== t);
  if (!rivals.length) return "no rivals";
  const c = R.camera.position, f = t.feetPosition;
  const dx = f.x - c.x, dz = f.z - c.z, L = Math.hypot(dx, dz) || 1;
  const r = rivals[0];
  const nx = dx / L, nz = dz / L;
  r.feetPosition = { x: c.x + nx * 4.0, y: f.y, z: c.z + nz * 4.0 };
  r.velocity = { x: 0, y: 0, z: 0 };
  r.state = r.state ?? {};
  return { placed: r.id, at: [+r.feetPosition.x.toFixed(1), +r.feetPosition.z.toFixed(1)] };
})()`;

// B: put the hull off the road, hard against the lane hedge, on the straight.
const OFFROAD = `(() => {
  const g = window.__tankRally, R = g.renderer;
  // the referee hands out a new hull each race, so never trust a cached reference
  const t = [...R.runtime.objects.values()].find((o) => o.controller);
  if (!t) return "no controlled hull";
  window.__p8t = t;
  // the start/finish straight runs along x=0 from z=40 to z=-60; 20 m wide, so x=13.5 is off the tarmac
  t.feetPosition = { x: 13.5, y: 0, z: 0 };
  t.velocity = { x: 0, y: 0, z: 0 };
  t.rotation = { ...t.rotation, yaw: 180 };
  return { at: [t.feetPosition.x, t.feetPosition.z] };
})()`;

const NORMAL = `(() => {
  const g = window.__tankRally, R = g.renderer;
  const t = [...R.runtime.objects.values()].find((o) => o.controller);
  if (!t) return "no controlled hull";
  window.__p8t = t;
  t.feetPosition = { x: 0, y: 0, z: 0 };
  t.velocity = { x: 0, y: 0, z: 0 };
  return "back on the road";
})()`;

const out = [
  { do: "tap", key: "h" },
  { do: "wait", ms: 600 },
  { do: "eval", js: SETUP },
  { do: "wait", ms: 1500 },
  { do: "eval", js: READ("C-on-the-road") },
  { do: "eval", js: RIVAL },
  { do: "wait", ms: 1200 }, { do: "shot", name: "occl-rival" },
  { do: "wait", ms: 1200 },
  { do: "eval", js: READ("A-rival-in-the-sightline") },
  { do: "eval", js: NORMAL },
  { do: "wait", ms: 1200 },
  { do: "eval", js: OFFROAD },
  { do: "wait", ms: 1500 }, { do: "shot", name: "occl-offroad" },
  { do: "wait", ms: 1500 },
  { do: "eval", js: READ("B-off-the-road-in-the-hedge") },
  { do: "eval", js: NORMAL },
  { do: "wait", ms: 1500 },
  { do: "eval", js: READ("D-recovered") },
];
console.log(JSON.stringify(out, null, 2));