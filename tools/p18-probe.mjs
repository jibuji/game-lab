// p18-probe.mjs — why does the rig not always give way? Pin a rival on the eye->hull line and watch the
// actual eye position and the actual query result, frame by frame, with the blockers named.
const SETUP = `(() => {
  const g = window.__tankRally; if (!g) return "no game";
  const R = g.renderer;
  window.__p18 = { log: [] };
  const hull = () => [...R.runtime.objects.values()].find((o) => o.controller);
  const fwd = (o) => { const y = ((o.rotation && o.rotation.yaw) || 0) * Math.PI / 180; return { x: -Math.sin(y), z: -Math.cos(y) }; };
  const loop = () => {
    const P = window.__p18;
    if (P) {
      const t = hull();
      if (t) {
        const c = R.camera.position, f = t.feetPosition;
        const all = R.sightBlock(f.x, f.y + 2.3, f.z, c.x, c.y, c.z, 0.9, t.id) || [];
        P.log.push({
          d: +Math.hypot(c.x - f.x, c.z - f.z).toFixed(2),
          h: +(c.y - f.y).toFixed(2),
          n: all.length,
          who: all.slice(0, 4).map((b) => (b.static ? "scenery" : (b.obj ? b.obj.id : "?")) + "@" + b.t.toFixed(2)),
        });
        if (P.log.length > 400) P.log.shift();
      }
    }
    requestAnimationFrame(loop);
  };
  requestAnimationFrame(loop);
  return "probe on";
})()`;

// Park the player on the tarmac and pin a rival 4.5 m behind it, dead on the eye->hull line.
const SETUP_CASE = `(() => {
  const g = window.__tankRally, R = g.renderer;
  const t = [...R.runtime.objects.values()].find((o) => o.controller);
  const rv = [...R.runtime.objects.values()].filter((o) => (o.tags || []).includes("tank") && o !== t);
  if (!t || !rv.length) return "no tanks";
  t.feetPosition = { x: 0, y: 0, z: 0 };
  t.velocity = { x: 0, y: 0, z: 0 };
  t.rotation = Object.assign({}, t.rotation, { yaw: 0 });
  const hold = () => {
    if (!window.__p18pin) return;
    const h = [...R.runtime.objects.values()].find((o) => o.controller);
    if (h) {
      const u = fwdOf(h), f = h.feetPosition;
      for (const r of rv) { r.velocity = { x: 0, y: 0, z: 0 }; r.rotation = Object.assign({}, r.rotation, { yaw: (h.rotation && h.rotation.yaw) || 0 }); }
      const r = rv[0];
      r.feetPosition = { x: f.x - u.x * 4.5, y: f.y, z: f.z - u.z * 4.5 };
    }
    requestAnimationFrame(hold);
  };
  const fwdOf = (o) => { const y = ((o.rotation && o.rotation.yaw) || 0) * Math.PI / 180; return { x: -Math.sin(y), z: -Math.cos(y) }; };
  window.__p18pin = true; hold();
  return "pinned";
})()`;

const READ = (label) => `(() => {
  const P = window.__p18; if (!P) return "no probe";
  const l = P.log; P.log = [];
  const q = (a, p) => { const b = [...a].sort((x, y) => x - y); return b.length ? +b[Math.floor((b.length - 1) * p)].toFixed(2) : null; };
  const d = l.map((v) => v.d);
  return { case: "${label}", frames: l.length, dist: { min: q(d, 0), med: q(d, 0.5), max: q(d, 1) },
    first: l.slice(0, 3), last: l.slice(-3) };
})()`;

const CLEAN = `(() => { window.__p18pin = false; return "released"; })()`;

const out = [
  { do: "wait", ms: 2500 },
  { do: "eval", js: SETUP },
  { do: "wait", ms: 2000 },
  { do: "eval", js: READ("A-nothing-in-the-way") },
  { do: "eval", js: SETUP_CASE },
  { do: "wait", ms: 3000 },
  { do: "eval", js: READ("B-rival-pinned-4.5m-behind") },
  { do: "shot", name: "probe-pinned" },
  { do: "eval", js: CLEAN },
  { do: "wait", ms: 3000 },
  { do: "eval", js: READ("C-released") },
];
console.log(JSON.stringify(out, null, 2));
