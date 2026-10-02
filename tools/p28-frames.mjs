// p28-frames.mjs — the frames for Red Rock Gully. Four viewpoints, the same four the last round used, so
// the before and after are like for like, plus the one a player gets first: the main road, looking in.
//
//   node tools/p28-frames.mjs            # writes tools/sessions/p28.json
import { writeFileSync } from "node:fs";
import { resolve, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const SUFFIX = process.argv.includes("--suffix") ? process.argv[process.argv.indexOf("--suffix") + 1] : "";

// The rig: it pins the tank's feet every frame so it neither wanders off the lane nor is shoved by the
// terrain, and can hold the throttle for a moving frame. (p26-frames.mjs's rig, unchanged.)
const RIG = `(() => {
  const g = window.__tankRally; if (!g) return "no game";
  const rt = g.runtime, IN = g.input;
  if (window.__f) return "already";
  const tanks = () => [...rt.objects.values()].filter((o) => (o.tags ?? []).includes("tank"));
  const me = () => { const id = rt.place.players[0]?.state?.tankId; return (id && rt.objects.get(id)) || tanks().find((o) => o.controller); };
  const orig = rt.frame.bind(rt);
  const W = { at: null, drive: false, on: true };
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
  W.speed = () => { const m = me(); return m ? +Math.hypot(m.velocity.x, m.velocity.z).toFixed(2) : null; };
  // where the tank actually is, and whether the game has rescued it off the spot it was parked on
  W.where = (name) => { const m = me(); if (!m) return { name, missing: true };
    return { name, want: [W.at?.x, W.at?.z], at: [+m.feetPosition.x.toFixed(1), +m.feetPosition.z.toFixed(1)],
      speed: +Math.hypot(m.velocity.x, m.velocity.z).toFixed(1),
      moved: W.at && !W.drive ? +Math.hypot(m.feetPosition.x - W.at.x, m.feetPosition.z - W.at.z).toFixed(1) : null }; };
  W.place = W.put;
  function tick() {
    if (!W.on) return;
    const m = me(); if (!m || !W.at) return;
    // driving means driving: pinning the feet while the throttle is held gives a tank with a speedometer
    // full of speed that never moves, and two identical frames named after two different stations
    if (W.drive) { IN.keys.add("w"); m.state.stunUntil = 0; return; }
    m.feetPosition = { x: W.at.x, y: rt.terrainHeightAt(W.at.x, W.at.z) + 0.6, z: W.at.z };
    m.rotation = { yaw: W.at.yaw, pitch: 0, roll: 0 };
  }
  rt.frame = (dt) => { try { tick(); } catch (e) { rt.log("p28 frame rig error", String(e)); } orig(dt); };
  return "frame rig installed";
})()`;

// yaw in degrees for a chase camera looking from `a` toward `b` (the tank's nose, so the camera sits behind)
const yawTo = (a, b) => (Math.atan2(-(b[0] - a[0]), -(b[1] - a[1])) * 180) / Math.PI;
// Every parked frame says where the tank ACTUALLY ended up. Parking it off the racing line makes the game
// rescue it back to the track, and a photograph of the start line is not a photograph of the gully.
const put = (p, q, name, wait = 1500) => [
  { do: "eval", js: `(() => window.__f.put(${p[0]}, ${p[1]}, ${yawTo(p, q).toFixed(1)}))()` },
  { do: "wait", ms: wait },
  { do: "eval", js: `(() => window.__f.where("${name}"))()` },
  { do: "shot", name: `${name}${SUFFIX}` },
];

// The gully's own lane, from track.yml: [[165, -10], [158, 55], [130, 120]] — 136 m of it, 65.4 m then
// 70.8 m. Every viewpoint is a station along that polyline, not a guess at a coordinate: a point guessed off
// the centreline is outside the lane, the game rescues the tank back to the track, and the photograph is of
// the start line instead of the gully. The arch stands at (158, 54.6), which is station 65.
const LANE = [[165, -10], [158, 55], [130, 120]];
const SEG = LANE.slice(1).map((b, i) => Math.hypot(b[0] - LANE[i][0], b[1] - LANE[i][1]));
const lane = (s) => {
  let d = s;
  for (let i = 0; i < SEG.length; i++) {
    if (d <= SEG[i] || i === SEG.length - 1) {
      const u = Math.min(1, Math.max(0, d / SEG[i]));
      return [+(LANE[i][0] + (LANE[i + 1][0] - LANE[i][0]) * u).toFixed(1),
        +(LANE[i][1] + (LANE[i + 1][1] - LANE[i][1]) * u).toFixed(1)];
    }
    d -= SEG[i];
  }
  return LANE[0];
};
const P = (s) => lane(s);

const plan = [
  { do: "wait", ms: 8000 },
  { do: "eval", js: RIG },

  // ---- STAMP. The dev server can serve a build from before an edit, and a measurement taken straight after
  // one then measures somebody else's edit. Three things are asserted and nothing else is claimed:
  //   1. the module the SERVER is serving carries this round's palette (RUST_DARK) and not the old one,
  //   2. the running cell object still carries the gully rows the build drew, and
  //   3. the track.yml the server is serving still says how wide the lane is — the number this piece must
  //      not move.
  { do: "eval", js: `fetch("/scripts/gen/countryside.js").then((r) => r.text()).then((t) => ({
      bytes: t.length, rustDark: (t.match(/RUST_DARK/g) || []).length,
      hasBedTable: t.includes("const BEDS = ["), oldPaletteStillThere: t.includes("oklch(0.98 0.1 68)"),
    }))` },
  { do: "eval", js: `(() => { const rt = window.__tankRally.runtime; const out = {};
      for (const id of ["cty-x1z0", "cty-x1z1"]) {
        const o = rt.objects.get(id); if (!o) { out[id] = "missing"; continue; }
        const it = o.primitive.params.items, rows = it.filter((r) => r[0] >= 6 && r[0] <= 10);
        out[id] = { ox: o.primitive.params.ox, oz: o.primitive.params.oz, total: it.length, gully: rows.length };
      }
      return out; })()` },
  { do: "eval", js: `fetch("/scripts/lib/data/track.yml").then((r) => r.text()).then((t) => ({
      laneWidth: /width:\\s*(\\d+)/.exec(t.slice(t.indexOf("shortcuts:")))?.[1] }))` },

  // ---- 1. THE MOUTH: in the lane where it leaves the road, looking up the cutting
  ...put(P(18), P(120), "01-mouth"),
  // ---- 2. UNDER THE ARCH: the approach, then the lane running out under the vault
  ...put(P(57), P(136), "02-arch-approach"),
  ...put(P(72), P(136), "03-arch-under"),
  // ---- 3. THE EXIT, looking back up the whole cut
  ...put(P(130), P(60), "04-exit-lookback"),
  // ---- 4. FROM THE MAIN ROAD, looking into the cutting: the first sight a player gets of it
  ...put([138, 6], [161, 34], "05-road-into"),
  // ---- the deep end, where the drum dump stands
  ...put(P(88), P(125), "06-deep-south"),
  // ---- the two props the cutting is dressed with besides its rock, so "still there and still read" is a
  // frame and not a claim: the rusted wreck at (150.8, 26.7) and the drum dump at (151.4, 93.5). The tank
  // is aimed a little to one side of each, because the chase camera looks over the tank and a prop dead
  // centre is a prop hidden behind a tank.
  ...put(P(30), [155, 30], "11-wreck"),
  ...put(P(95), [149, 96], "12-drums"),

  // ---- A MOVING FRAME: the same lane at speed, which is the only speed a player ever sees it at
  { do: "eval", js: `(() => { window.__f.put(${P(14)[0]}, ${P(14)[1]}, ${yawTo(P(14), P(60)).toFixed(1)}); window.__f.go(); return "go"; })()` },
  { do: "wait", ms: 1300 },
  { do: "eval", js: `(() => window.__f.where("rolling, ~station 30"))()` },
  { do: "shot", name: `07-driving-mouth${SUFFIX}` },
  { do: "wait", ms: 900 },
  { do: "eval", js: `(() => window.__f.where("rolling, ~station 50"))()` },
  { do: "shot", name: `08-driving-arch${SUFFIX}` },
  { do: "wait", ms: 1100 },
  { do: "eval", js: `(() => window.__f.where("rolling, past the arch"))()` },
  { do: "shot", name: `09-driving-deep${SUFFIX}` },
  { do: "eval", js: `(() => window.__f.halt())()` },

  // ---- THE COST, measured where the cutting is on screen and at its most detailed
  { do: "eval", js: `(() => { window.__f.put(${P(57)[0]}, ${P(57)[1]}, ${yawTo(P(57), P(136)).toFixed(1)}); return "at the arch"; })()` },
  { do: "wait", ms: 1200 },
  { do: "gpu" },
  { do: "probe" },
  { do: "shot", name: `10-arch-final${SUFFIX}` },
];

const out = resolve(ROOT, "tools/sessions/p28.json");
writeFileSync(out, JSON.stringify(plan, null, 1), "utf8");
console.log(`wrote ${out}: ${plan.length} steps`);
console.log("lane stations:", [14, 18, 57, 65, 72, 88, 120, 125, 130, 136].map((s) => `${s}m=${P(s)}`).join("  "));
