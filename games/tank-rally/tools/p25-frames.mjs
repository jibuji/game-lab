// p25-frames.mjs — the two frames for the gully report: the lane from its gate, and the same lane with a
// tank running down it. The player is parked on the lane's centreline and pointed along it, so the picture
// is the lane and not the camera's idea of somewhere else.
//
//   node tools/p25-frames.mjs --dir .shots/p25g
import { writeFileSync } from "node:fs";
import { resolve, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const argv = process.argv.slice(2);
const flag = (n, d) => { const i = argv.indexOf(n); return i >= 0 ? argv[i + 1] : d; };
const SUFFIX = flag("--suffix", "");

const RIG = `(() => {
  const g = window.__tankRally; if (!g) return "no game";
  const rt = g.runtime, IN = g.input;
  if (window.__f) return "already";
  const tanks = () => [...rt.objects.values()].filter((o) => (o.tags ?? []).includes("tank"));
  const me = () => { const id = rt.place.players[0]?.state?.tankId; return (id && rt.objects.get(id)) || tanks().find((o) => o.controller); };
  const orig = rt.frame.bind(rt);
  const W = { at: null, drive: false };
  window.__f = W;
  W.put = (x, z, yaw) => {
    const m = me(); if (!m) return "no tank";
    W.at = { x, z, yaw }; W.drive = false; IN.keys.delete("w");
    m.feetPosition = { x, y: rt.terrainHeightAt(x, z) + 0.6, z };
    m.rotation = { yaw, pitch: 0, roll: 0 };
    m.velocity = { x: 0, y: 0, z: 0 }; m.angularVelocity = { x: 0, y: 0, z: 0 };
    m.state.stunUntil = 0; m.state.frozen = false;
    return { at: [x, z], ground: +rt.terrainHeightAt(x, z).toFixed(2) };
  };
  W.go = () => { W.drive = true; return "driving"; };
  W.halt = () => { W.drive = false; IN.keys.delete("w"); return "stopped"; };
  function tick() {
    const m = me(); if (!m || !W.at) return;
    if (W.drive) { IN.keys.add("w"); m.state.stunUntil = 0; }
    // hold the lane: the tank is placed each frame so it neither wanders off nor is shoved by the terrain
    m.feetPosition = { x: W.at.x, y: rt.terrainHeightAt(W.at.x, W.at.z) + 0.6, z: W.at.z };
    m.rotation = { yaw: W.at.yaw, pitch: 0, roll: 0 };
  }
  rt.frame = (dt) => { try { tick(); } catch (e) { rt.log("p25 frame rig error", String(e)); } orig(dt); };
  return "frame rig installed";
})()`;

// The lane runs [165,-10] -> [158,55] -> [130,120]; its bearing at each point is the direction to the next.
const yawTo = (a, b) => (Math.atan2(-(b[0] - a[0]), -(b[1] - a[1])) * 180) / Math.PI;
const G = [[165, -10], [158, 55], [130, 120]];

const put = (p, q, name) => [
  { do: "eval", js: `(() => window.__f.put(${p[0]}, ${p[1]}, ${yawTo(p, q).toFixed(1)}))()` },
  { do: "wait", ms: 1400 },
  { do: "shot", name: `${name}${SUFFIX}` },
];

const plan = [
  { do: "wait", ms: 8000 },
  { do: "eval", js: RIG },
  // from the gate, looking down the lane
  ...put([167, -18], G[1], "gully-gate"),
  // in the cut, mid-lane, the walls either side
  ...put([160, 30], G[1], "gully-lane"),
  // on the lane and moving: the same view with a tank running down it at speed
  { do: "eval", js: `(() => { window.__f.put(157, 44, ${yawTo(G[1], G[2]).toFixed(1)}); window.__f.go(); return "go"; })()` },
  { do: "wait", ms: 2500 },
  { do: "shot", name: `gully-running${SUFFIX}` },
  { do: "eval", js: `(() => { const m = window.__tankRally.runtime; const t = [...m.objects.values()].find(o => o.controller);
      return t ? { speed: +Math.hypot(t.velocity.x, t.velocity.z).toFixed(1) } : null; })()` },
  { do: "eval", js: `(() => window.__f.halt())()` },
  // the road beside it, for the pair
  ...put([140, 30], [90, 70], "road-beside"),
];

const out = resolve(ROOT, "tools/sessions/p25-frames.json");
writeFileSync(out, JSON.stringify(plan, null, 1), "utf8");
console.log(`wrote ${out}: ${plan.length} steps`);
