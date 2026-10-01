// p18-spy.mjs — wrap renderer.sightBlock and record every question the chase camera actually asks, with
// the answer it got. This is the only way to see the rig's own view of the world rather than a second one
// reconstructed from outside.
const SPY = `(() => {
  const g = window.__tankRally; if (!g) return "no game";
  const R = g.renderer;
  if (window.__p18spy) return "already spying";
  const orig = R.sightBlock.bind(R);
  window.__p18spy = { calls: [], n: 0 };
  R.sightBlock = function (ax, ay, az, bx, by, bz, pad, skip, opts) {
    const out = orig(ax, ay, az, bx, by, bz, pad, skip, opts);
    const P = window.__p18spy;
    P.calls.push({
      len: +Math.hypot(bx - ax, bz - az).toFixed(2),
      ay: +ay.toFixed(2), by: +by.toFixed(2),
      skip, opts: opts ? JSON.stringify(opts) : null,
      n: out.length,
      who: out.slice(0, 3).map((b) => (b.static ? "scenery@" + b.t.toFixed(2) : (b.obj ? b.obj.id : "?") + "@" + b.t.toFixed(2))),
    });
    if (P.calls.length > 600) P.calls.splice(0, 300);
    return out;
  };
  return "spy installed";
})()`;

const PIN = `(() => {
  const g = window.__tankRally, R = g.renderer;
  const t = [...R.runtime.objects.values()].find((o) => o.controller);
  const rv = [...R.runtime.objects.values()].filter((o) => (o.tags || []).includes("tank") && o !== t);
  if (!t || !rv.length) return "no tanks";
  window.__p18pin = true;
  const fwdOf = (o) => { const y = ((o.rotation && o.rotation.yaw) || 0) * Math.PI / 180; return { x: -Math.sin(y), z: -Math.cos(y) }; };
  const hold = () => {
    if (!window.__p18pin) return;
    const h = [...R.runtime.objects.values()].find((o) => o.controller);
    if (h) {
      const u = fwdOf(h), f = h.feetPosition;
      for (const r of rv) { r.velocity = { x: 0, y: 0, z: 0 }; }
      rv[0].feetPosition = { x: f.x - u.x * 4.5, y: f.y, z: f.z - u.z * 4.5 };
      rv[0].rotation = Object.assign({}, rv[0].rotation, { yaw: (h.rotation && h.rotation.yaw) || 0 });
    }
    requestAnimationFrame(hold);
  };
  hold();
  return { pinned: rv[0].id };
})()`;

const READ = (label) => `(() => {
  const P = window.__p18spy; if (!P) return "no spy";
  const c = P.calls; P.calls = [];
  const g = window.__tankRally, R = g.renderer;
  const t = [...R.runtime.objects.values()].find((o) => o.controller);
  const f = t.feetPosition, p = R.camera.position;
  const counts = {};
  for (const v of c) for (const w of v.who) counts[w.split("@")[0]] = (counts[w.split("@")[0]] || 0) + 1;
  return { case: "${label}", calls: c.length, dist: +Math.hypot(p.x - f.x, p.z - f.z).toFixed(2),
    height: +(p.y - f.y).toFixed(2), asked: c.slice(0, 8), blockersSeen: counts };
})()`;

const out = [
  { do: "wait", ms: 2500 },
  { do: "eval", js: SPY },
  { do: "wait", ms: 1500 },
  { do: "eval", js: READ("A-nothing-in-the-way") },
  { do: "eval", js: PIN },
  { do: "wait", ms: 3000 },
  { do: "eval", js: READ("B-rival-pinned-4.5m-behind") },
  { do: "eval", js: "(() => { window.__p18pin = false; return 'released'; })()" },
  { do: "wait", ms: 2000 },
  { do: "eval", js: READ("C-released") },
];
console.log(JSON.stringify(out, null, 2));
