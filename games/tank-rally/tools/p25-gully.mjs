// p25-gully.mjs — the measurement behind the gully piece, in the running game.
//
// Two questions, and the second is the one that decides the design:
//   1. what speed can a tank actually hold on the gravel lane, and on the tarmac beside it?
//   2. does the saving in metres survive the speed the lane costs?
//
// The player is parked at the gully's entry arc and at the main road's, held on the throttle, and sampled
// twice a second. Nothing here edits the game; it drives it.
//
//   node tools/p25-gully.mjs --dir .shots/p25g
import { writeFileSync } from "node:fs";
import { resolve, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const argv = process.argv.slice(2);
const flag = (n, d) => { const i = argv.indexOf(n); return i >= 0 ? argv[i + 1] : d; };

// Put the player's hull on a point, nose down a direction, and hold the throttle there. `drive` samples
// what it actually did, so "how fast is the gully" is measured and not inferred from a top-speed constant.
const RIG = `(() => {
  const g = window.__tankRally; if (!g) return "no game";
  const rt = g.runtime, IN = g.input;
  if (window.__g) return "already installed";
  const tanks = () => [...rt.objects.values()].filter((o) => (o.tags ?? []).includes("tank"));
  const me = () => { const id = rt.place.players[0]?.state?.tankId; return (id && rt.objects.get(id)) || tanks().find((o) => o.controller); };
  const orig = rt.frame.bind(rt);
  const W = { on: false, run: null };
  window.__g = W;
  W.drive = (x, z, yaw, label, secs) => {
    const m = me(); if (!m) return "no tank";
    W.on = true; W.run = { label, t0: rt.clock, until: rt.clock + secs * 1000, samples: [], p0: null, yaw };
    m.feetPosition = { x, y: rt.terrainHeightAt(x, z) + 0.6, z };
    m.rotation = { yaw, pitch: 0, roll: 0 };
    m.velocity = { x: 0, y: 0, z: 0 }; m.angularVelocity = { x: 0, y: 0, z: 0 };
    m.state.stunUntil = 0; m.state.frozen = false;
    W.run.p0 = { x, z };
    return { label, at: [x, z], ground: +rt.terrainHeightAt(x, z).toFixed(2) };
  };
  W.stop = () => { W.on = false; IN.keys.delete("w"); return W.read(); };
  W.read = () => {
    const r = W.run; if (!r) return null;
    const s = r.samples, m = me();
    const spd = s.map((q) => q.v);
    const steady = s.filter((q) => q.t >= (s.length ? s[0].t + 2.0 : 0));
    const avg = (a) => (a.length ? +(a.reduce((p, q) => p + q, 0) / a.length).toFixed(2) : null);
    const f = m ? { x: +m.feetPosition.x.toFixed(1), z: +m.feetPosition.z.toFixed(1) } : null;
    return { label: r.label, secs: +((rt.clock - r.t0) / 1000).toFixed(1), p0: r.p0, end: f,
             ran: f ? +Math.hypot(f.x - r.p0.x, f.z - r.p0.z).toFixed(1) : null,
             peak: spd.length ? Math.max(...spd) : null, avgAll: avg(spd), avgSteady: avg(steady.map((q) => q.v)),
             steadyN: steady.length };
  };
  function tick() {
    if (!W.on || !W.run) return;
    const m = me(), r = W.run; if (!m) return;
    IN.keys.add("w");
    m.state.stunUntil = 0;
    const t = (rt.clock - r.t0) / 1000;
    if (t % 0.2 < 0.02) r.samples.push({ t: +t.toFixed(1), v: +Math.hypot(m.velocity.x, m.velocity.z).toFixed(1),
      x: +m.feetPosition.x.toFixed(1), z: +m.feetPosition.z.toFixed(1) });
    if (rt.clock >= r.until) { W.on = false; IN.keys.delete("w"); W.done = W.read(); }
  }
  rt.frame = (dt) => { try { tick(); } catch (e) { rt.log("p25 gully rig error", String(e)); } orig(dt); };
  return "gully rig installed";
})()`;

// The gully runs [165,-10] -> [158,55] -> [130,120]. The main road between the same two points is
// points[6] -> 7 -> 8 -> 9. Both are timed over the same stretch, nose along, throttle held.
const GULLEY = [[165, -10], [158, 55], [130, 120]];
const MAIN = [[165, -10], [115, 20], [90, 70], [130, 120]];
const yawTo = (a, b) => (Math.atan2(-(b[0] - a[0]), -(b[1] - a[1])) * 180) / Math.PI;

const run = (pts, label, offset, secs) => {
  const p0 = pts[0], p1 = pts[1];
  const dx = p1[0] - p0[0], dz = p1[1] - p0[1], L = Math.hypot(dx, dz) || 1;
  const nx = -dz / L, nz = dx / L;
  return [
    { do: "eval", js: `(() => window.__g.drive(${(p0[0] + nx * offset).toFixed(1)}, ${(p0[1] + nz * offset).toFixed(1)}, ${yawTo(p0, p1).toFixed(1)}, ${JSON.stringify(label)}, ${secs}))()` },
    { do: "wait", ms: secs * 1000 + 700 },
    { do: "eval", js: `(() => window.__g.read())()` },
    { do: "wait", ms: 900 },
  ];
};

const SECS = Number(flag("--secs", "9"));
const plan = [
  { do: "wait", ms: 8000 },
  { do: "eval", js: RIG },
  ...run(GULLEY, "gully lane", 0, SECS),
  ...run(MAIN, "main road", 0, SECS),
  ...run(GULLEY, "gully lane again", 0, SECS),
  // and how far each surface lets you go in the same 9 s, which is the whole of the shortcut question
  { do: "eval", js: `(() => { const rt = window.__tankRally.runtime, g = window.__g;
      const len = (P) => { let s = 0; for (let i = 0; i < P.length - 1; i++) s += Math.hypot(P[i + 1][0] - P[i][0], P[i + 1][1] - P[i][1]); return s; };
      const L = { gully: len(${JSON.stringify(GULLEY)}), road: len(${JSON.stringify(MAIN)}) };
      return { gullyLen: +L.gully.toFixed(1), roadLen: +L.road.toFixed(1), saved: +(L.road - L.gully).toFixed(1) }; })()` },
];

const out = resolve(ROOT, flag("--out", "tools/sessions/p25-gully.json"));
writeFileSync(out, JSON.stringify(plan, null, 1), "utf8");
console.log(`wrote ${out}: ${plan.length} steps`);
