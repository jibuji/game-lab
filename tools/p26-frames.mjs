// p26-frames.mjs — the frames for the gully's walls: the lane from its mouth, from inside the cut either
// side of the arch, and at the exit, plus the same lane with a tank running down it. The tank is parked on
// the lane's centreline and pointed along it, so the picture is the lane and not the camera's idea of
// somewhere else.
//
//   node tools/p26-frames.mjs          # writes tools/sessions/p26.json
import { writeFileSync } from "node:fs";
import { resolve, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const SUFFIX = process.argv.includes("--suffix") ? process.argv[process.argv.indexOf("--suffix") + 1] : "";

// The rig. It pins the tank's feet every frame so it neither wanders off the lane nor is shoved by the
// terrain, and can hold the throttle for a moving frame.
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
  // A PLAN VIEW of the lane. The chase camera frames the road; a top-down frame with the lane's own
  // lateral axis across the picture is the only way to see, in one image, whether a piece of rock is
  // standing in the gravel. The camera's up vector is the lane's direction of travel, so the lane runs UP
  // the frame and its 14 m width is the frame's width: at h = 14 the frame is 25.9 m across, 49 px a
  // metre, the lane is 690 px wide, and the tank is 2.7 m long for scale.
  W.planAt = (s, h = 14) => {
    const LANE = [[165, -10], [158, 55], [130, 120]];
    let a = 0, p = null;
    for (let i = 0; i < LANE.length - 1; i++) {
      const A = LANE[i], B = LANE[i + 1], L = Math.hypot(B[0] - A[0], B[1] - A[1]);
      if (s <= a + L || i === LANE.length - 2) {
        const u = Math.min(1, Math.max(0, (s - a) / L));
        const tx = (B[0] - A[0]) / L, tz = (B[1] - A[1]) / L;
        p = { x: A[0] + (B[0] - A[0]) * u, z: A[1] + (B[1] - A[1]) * u, ux: tx, uz: tz, nx: -tz, nz: tx };
        break;
      }
      a += L;
    }
    const R = g.renderer, orig = R.updateCamera.bind(R);
    R.updateCamera = () => {
      const c = R.camera;
      c.up.set(p.ux, 0, p.uz);
      c.position.set(p.x, h, p.z);
      c.lookAt(p.x, 0, p.z);
      c.fov = 55; c.updateProjectionMatrix();
    };
    W.restore = () => { R.updateCamera = orig; };
    W.at = { x: p.x, z: p.z, yaw: (Math.atan2(-p.ux, -p.uz) * 180) / Math.PI };
    W.drive = false; IN.keys.delete("w");
    W.planP = p;
    return { station: s, at: [+p.x.toFixed(1), +p.z.toFixed(1)], height: h };
  };
  // Measured AFTER a frame has been drawn with the plan camera, never before: the projection is only
  // the plan camera's once the renderer has run it. Projects the lane's own edges, so "is that rock inside
  // the lane" is read against the pixels the lane's edges actually land on.
  W.measure = () => {
    const p = W.planP; if (!p) return "no plan";
    const c = g.renderer.camera, V = c.position.constructor;
    const px = (d) => { const v = new V(p.x + p.nx * d, 0, p.z + p.nz * d).project(c); return Math.round((v.x * 0.5 + 0.5) * 1280); };
    return { pxPerMetre: +((px(7) - px(-7)) / 14).toFixed(1), laneEdgePx: [px(-7), px(7)],
      at8_1m: [px(-8.1), px(8.1)], at9_2m: [px(-9.2), px(9.2)], at11_5m: [px(-11.5), px(11.5)] };
  };
  W.chase = () => {
    if (W.restore) { W.restore(); W.restore = null; }
    // the plan camera rolls the live camera's up vector onto the lane's direction, and the chase camera
    // never sets it back: every frame after the first plan view would be photographed lying on its side
    g.renderer.camera.up.set(0, 1, 0);
    return "chase camera back";
  };
  // Isolate a layer, for the plan views. With the ground hidden the gully's dressing is the only thing in
  // the frame, so "is any of it inside the lane" is a question the picture answers instead of a coordinate
  // list: the lane is 14 m, and at 49 px a metre its edges are 346 px either side of the tank.
  // Isolate a layer, for the plan views. With the ground hidden the gully's dressing is the only thing in
  // the frame, so "is any of it inside the lane" is a question the picture answers instead of a coordinate
  // list: measure() reports the pixels the lane's own two edges land on, and anything between them is in
  // the gravel.
  W.layer = (which) => {
    const GULLY_CELLS = new Set(["cty-x1z0", "cty-x1z1"]);
    const want = which === "dressing" ? GULLY_CELLS : which === "others" ? null : "*";
    let shown = 0, hidden = 0;
    for (const o of rt.objects.values()) {
      if (!o.primitive) continue;
      const on = which === "all" ? true : which === "dressing" ? GULLY_CELLS.has(o.id) : !GULLY_CELLS.has(o.id);
      o.visible = on; on ? shown++ : hidden++;
    }
    const T = g.renderer.terrain; if (T) T.visible = which === "all";
    return { shown, hidden, terrain: which === "all", layer: which, want: String(want) };
  };
  W.cross = (x, z) => {
    const rt2 = g.runtime;
    const row = [];
    for (let d = -16; d <= 16; d += 1) {
      // walk perpendicular to the lane, measured from (x,z) toward the lane's own lateral direction
      row.push(+rt2.terrainHeightAt(x + d * 0.994, z + d * 0.107).toFixed(2));
    }
    return row;
  };
  W.place = W.put;
  function tick() {
    if (!W.on) return;
    const m = me(); if (!m || !W.at) return;
    if (W.drive) { IN.keys.add("w"); m.state.stunUntil = 0; }
    m.feetPosition = { x: W.at.x, y: rt.terrainHeightAt(W.at.x, W.at.z) + 0.6, z: W.at.z };
    m.rotation = { yaw: W.at.yaw, pitch: 0, roll: 0 };
  }
  rt.frame = (dt) => { try { tick(); } catch (e) { rt.log("p26 frame rig error", String(e)); } orig(dt); };
  return "frame rig installed";
})()`;

// The lane runs [165,-10] -> [158,55] -> [130,120]; a point's bearing is the direction to the next.
const G = [[165, -10], [158, 55], [130, 120]];
const yawTo = (a, b) => (Math.atan2(-(b[0] - a[0]), -(b[1] - a[1])) * 180) / Math.PI;
const A = (v) => +v.toFixed(1);

const put = (p, q, name, wait = 1500) => [
  { do: "eval", js: `(() => window.__f.put(${p[0]}, ${p[1]}, ${yawTo(p, q).toFixed(1)}))()` },
  { do: "wait", ms: wait },
  { do: "shot", name: `${name}${SUFFIX}` },
];
// Parked on the lane looking AT a piece of dressing, to show it still reads where it now stands.
const look = (from, at, name, wait = 1500) => [
  { do: "eval", js: `(() => window.__f.put(${from[0]}, ${from[1]}, ${yawTo(from, at).toFixed(1)}))()` },
  { do: "wait", ms: wait },
  { do: "shot", name: `${name}${SUFFIX}` },
];

const plan = [
  { do: "wait", ms: 8000 },
  { do: "eval", js: RIG },
  // ---- STAMP. The dev server can serve a build from before an edit, so a measurement taken right after
  // one can measure an edit somebody else made. Three things are asserted here and nothing else is claimed:
  //   1. the running cell object carries the rows the build actually drew (not the file on disk),
  //   2. the track.yml the server is serving says how wide the lane is,
  //   3. the terrain's own cross-section shows where its rock wall starts, which is what proves the
  //      running terrain module is reading the widened lane.
  { do: "eval", js: `(() => { const rt = window.__tankRally.runtime; const out = {};
      for (const id of ["cty-x1z0", "cty-x1z1"]) {
        const o = rt.objects.get(id); if (!o) { out[id] = "missing"; continue; }
        const it = o.primitive.params.items, rows = it.filter((r) => r[0] >= 6 && r[0] <= 10);
        out[id] = { ox: o.primitive.params.ox, oz: o.primitive.params.oz, total: it.length, gully: rows.length,
                    rows: rows.map((r) => [r[0], r[0] === 10 ? 0 : null, r[1], r[3], r[4], r[5], r[6]]) };
      }
      return out; })()` },
  { do: "eval", js: `fetch("/scripts/lib/data/track.yml").then((r) => r.text()).then((t) => ({ laneWidth: /width:\\s*(\\d+)/.exec(t.slice(t.indexOf("shortcuts:")))?.[1] }))` },

  // ---- the mouth, looking down the lane from the entry
  ...put([166, -16], G[1], "01-mouth"),
  // ---- inside the cut, first third: walls either side
  ...put([161, 22], G[1], "02-inside-north"),
  // ---- the arch
  ...put([158.5, 46], [150, 70], "03-arch-approach"),
  // ---- just past the arch, the cut at its deepest
  ...put([154, 70], G[2], "04-inside-south"),
  // ---- the rejoin, looking back up the lane
  ...put([133, 112], G[1], "05-exit-lookback"),
  // ---- a moving frame: the same lane with a tank running down it at speed
  { do: "eval", js: `(() => { window.__f.put(162, 12, ${yawTo(G[0], G[1]).toFixed(1)}); window.__f.go(); return "go"; })()` },
  { do: "wait", ms: 2600 },
  { do: "shot", name: `06-driving${SUFFIX}` },
  { do: "eval", js: `(() => { const t = window.__tankRally.runtime.place.players[0].state.tankId;
      const o = window.__tankRally.runtime.objects.get(t);
      return o ? { speed: +Math.hypot(o.velocity.x, o.velocity.z).toFixed(2) } : null; })()` },
  { do: "eval", js: `(() => window.__f.halt())()` },
  // ---- the road beside it, for the pair
  ...put([140, 30], [90, 70], "07-road-beside"),

  // ---- THE DRESSING ALONE, at the three stations where a prop stands: the wreck's bench (38 m), the
  // arch (65 m) and the drum dump's shelf (103 m). The lane's own edges are measured into the frame, so
  // anything between those two columns is in the gravel.
  ...[[38, "17-dressing-38m"], [65, "18-dressing-65m"], [103, "19-dressing-103m"]]
    .flatMap(([s, name]) => [
      { do: "eval", js: `(() => window.__f.planAt(${s}))()` },
      { do: "eval", js: `(() => window.__f.layer("dressing"))()` },
      { do: "wait", ms: 900 },
      { do: "eval", js: `(() => window.__f.measure())()` },
      { do: "shot", name: `${name}${SUFFIX}` },
      { do: "eval", js: `(() => { window.__f.chase(); return window.__f.layer("all"); })()` },
      { do: "wait", ms: 400 },
    ]),
  // ---- and the mouth, from inside the cut looking in
  ...put([163, 4], [158, 55], "20-the-mouth"),

  // ---- PLAN VIEWS, straight down on the lane at six stations. The lane runs up the frame; its 14 m of
  // width is 690 px, so rock standing in the gravel is unmissable and the tank is the scale bar.
  ...[[30, "08-plan-30m"], [50, "09-plan-50m"], [62, "10-plan-62m"], [70, "11-plan-70m"], [88, "12-plan-88m"], [104, "13-plan-104m"]]
    .flatMap(([s, name]) => [
      { do: "eval", js: `(() => window.__f.planAt(${s}))()` },
      { do: "wait", ms: 900 },
      { do: "eval", js: `(() => window.__f.measure())()` },
      { do: "shot", name: `${name}${SUFFIX}` },
      { do: "eval", js: `(() => window.__f.chase())()` },
    ]),

  // ---- THE SAME THREE STATIONS WITH THE GROUND HIDDEN, so the gully's dressing is the only thing in the
  // frame. Whatever is between the two laneEdgePx columns is inside the 14 m lane.
  ...[[50, "14-dressing-50m"], [62, "15-dressing-62m"], [88, "16-dressing-88m"]]
    .flatMap(([s, name]) => [
      { do: "eval", js: `(() => window.__f.planAt(${s}))()` },
      { do: "eval", js: `(() => window.__f.layer("dressing"))()` },
      { do: "wait", ms: 900 },
      { do: "eval", js: `(() => window.__f.measure())()` },
      { do: "shot", name: `${name}${SUFFIX}` },
      { do: "eval", js: `(() => window.__f.layer("others"))()` },
      { do: "wait", ms: 700 },
      { do: "shot", name: `${name.replace("dressing", "others")}${SUFFIX}` },
      { do: "eval", js: `(() => { window.__f.chase(); return window.__f.layer("all"); })()` },
      { do: "wait", ms: 400 },
    ]),

  // ---- the cross-sections: the cutting's own ground profile across the lane at three stations
  { do: "eval", js: `(() => ({ at: "mouth", h: window.__f.cross(163, 5) }))()` },
  { do: "eval", js: `(() => ({ at: "mid", h: window.__f.cross(160, 30) }))()` },
  { do: "eval", js: `(() => ({ at: "south", h: window.__f.cross(152, 80) }))()` },
];

const out = resolve(ROOT, "tools/sessions/p26.json");
writeFileSync(out, JSON.stringify(plan, null, 1), "utf8");
console.log(`wrote ${out}: ${plan.length} steps  (yaw mouth ${yawTo(G[0], G[1]).toFixed(1)}, arch ${yawTo([158.5, 46], [150, 70]).toFixed(1)})`);
void A;
