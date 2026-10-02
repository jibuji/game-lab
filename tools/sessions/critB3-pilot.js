// critB3-pilot.js — a critic's closed-loop pilot. NOT a game file: it lives in tools/sessions/ and is
// loaded into the running page by tools/play.mjs --eval. It presses the SAME keys a player presses
// (w / a / d / s / shift / e) by dispatching real KeyboardEvents, so every number it produces comes
// out of the game's own input layer. It writes nothing to the tree except its telemetry in memory.
//
// Load with:  --eval "(await import('/tools/sessions/critB3-pilot.js')).start({})"
//
// opts:
//   lane      "main" (default) | "gully"  — which line to follow
//   turbo     true → hold shift on the straights only when a gap is worth it
//   look      lookahead gain (default 1.0)
//   alatt     cornering budget in m/s^2 (default 9.5)
//   vmax      hard speed cap (default 24)
//   off       extra lateral offset in m from the lane centre (positive = right)
//   t0        do nothing for t0 ms after start (lets the countdown pass)
//   fire      true → click the cannon whenever a rival is within 90 m in front
//   log       true (default) → record telemetry for the summariser

const PTS = [[0, 40], [0, -60], [20, -130], [80, -165], [150, -145], [185, -80], [165, -10],
  [115, 20], [90, 70], [130, 120], [110, 185], [40, 205], [-30, 175], [-55, 110], [-25, 70]];
const GULLY = [[165, -10], [158, 55], [130, 120]];

function build(pts) {
  const segs = []; let total = 0;
  for (let i = 0; i < pts.length; i++) {
    const a = pts[i], b = pts[(i + 1) % pts.length];
    const L = Math.hypot(b[0] - a[0], b[1] - a[1]);
    segs.push({ a, b, L, s: total, i }); total += L;
  }
  return { segs, total };
}
function gullyLane() {
  // points 0..6, then the gully, then points 9..14
  const out = PTS.slice(0, 7).concat(GULLY, PTS.slice(10));
  return build(out);
}
function mainLane() { return build(PTS); }

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const wrap = (d) => ((d % 360) + 540) % 360 - 180;

function project(lane, x, z) {
  let best = null;
  for (const g of lane.segs) {
    const dx = g.b[0] - g.a[0], dz = g.b[1] - g.a[1];
    const t = clamp(((x - g.a[0]) * dx + (z - g.a[1]) * dz) / (g.L * g.L), 0, 1);
    const px = g.a[0] + dx * t, pz = g.a[1] + dz * t;
    const d = Math.hypot(x - px, z - pz);
    if (!best || d < best.d) best = { d, s: g.s + t * g.L, i: g.i, px, pz };
  }
  return best;
}
function at(lane, s) {
  s = ((s % lane.total) + lane.total) % lane.total;
  for (const g of lane.segs) if (s <= g.s + g.L) {
    const t = (s - g.s) / g.L;
    return [g.a[0] + (g.b[0] - g.a[0]) * t, g.a[1] + (g.b[1] - g.a[1]) * t];
  }
  const g = lane.segs[lane.segs.length - 1]; return g.b.slice();
}
function headAt(lane, s) {
  const p = at(lane, s), q = at(lane, s + 3);
  return (Math.atan2(-(q[0] - p[0]), -(q[1] - p[1])) * 180) / Math.PI;
}

// --- keyboard: real events, real keys -----------------------------------------------------------
const down = new Set();
function key(k, want) {
  if (want && !down.has(k)) { down.add(k); dispatchEvent(new KeyboardEvent("keydown", { key: k, bubbles: true })); }
  if (!want && down.has(k)) { down.delete(k); dispatchEvent(new KeyboardEvent("keyup", { key: k, bubbles: true })); }
}
function releaseAll() { for (const k of [...down]) key(k, false); }

export function start(opts = {}) {
  const O = {
    lane: "main", turbo: false, look: 1.0, alatt: 9.5, vmax: 24, off: 0, t0: 0,
    fire: false, log: true, stopAtPhase: null, maxMs: 600000, ...opts,
  };
  const lane = O.lane === "gully" ? gullyLane() : mainLane();
  const G = () => window.__tankRally.runtime;
  const rec = []; window.__rec = rec;
  const ev = []; window.__ev = ev;          // rescues, hits, items, off-track moments
  let steerSign = null, prev = null, stop = false, n0 = performance.now();

  function me() {
    const r = G();
    const id = r.place.players?.[0]?.state?.tankId;
    return id ? r.objects.get(id) : null;
  }
  function race() { return G().place.state?.race ?? null; }

  // Which way does 'd' turn? Measured, not assumed: hold w, then w+d, and watch the yaw.
  function calibrate() {
    const m0 = me(); if (!m0) return;
    key("w", true);
    return new Promise((res) => setTimeout(() => {
      const m1 = me();
      key("d", true);
      setTimeout(() => {
        const m2 = me();
        const a = m1.rotation?.yaw ?? 0, b = m2.rotation?.yaw ?? 0;
        steerSign = wrap(b - a) >= 0 ? 1 : -1;   // +1 => 'd' increases yaw
        releaseAll();
        res(steerSign);
      }, 1600);
    }, 1400));
  }

  function tick() {
    if (stop) return;
    const r = G(), rc = race(), m = me();
    if (!m) { setTimeout(tick, 40); return; }
    const now = performance.now();
    if (now - n0 < O.t0) { setTimeout(tick, 40); return; }
    if (now - n0 > O.maxMs) { releaseAll(); return; }
    if (O.stopAtPhase && rc?.phase === O.stopAtPhase) { releaseAll(); stop = true; return; }

    const x = m.feetPosition.x, z = m.feetPosition.z;
    const sp = Math.hypot(m.velocity?.x ?? 0, m.velocity?.z ?? 0);
    const yaw = m.rotation?.yaw ?? 0;
    const pr = project(lane, x, z);

    // pure pursuit
    const L = clamp(7 + sp * O.look * 0.9, 8, 34);
    const tgt = at(lane, pr.s + L);
    const ox = tgt[0] + (O.off * Math.cos((headAt(lane, pr.s + L) * Math.PI) / 180));
    const oz = tgt[1] - (O.off * Math.sin((headAt(lane, pr.s + L) * Math.PI) / 180));
    const want = (Math.atan2(-(ox - x), -(oz - z)) * 180) / Math.PI;
    const err = wrap(want - yaw);

    // cornering budget over the next 50 m
    let maxK = 0;
    for (let d = 6; d <= 50; d += 4) {
      const k = Math.abs(wrap(headAt(lane, pr.s + d) - headAt(lane, pr.s + d - 4))) * Math.PI / 180 / 4;
      if (k > maxK) maxK = k;
    }
    const vT = clamp(Math.sqrt(O.alatt / Math.max(maxK, 1e-4)), 7, O.vmax);

    const dead = 1.2;
    key("d", steerSign * err > dead);
    key("a", steerSign * err < -dead);
    key("w", sp < vT);
    key("s", sp > vT + 1.6);
    key("shift", !!O.turbo && sp < vT - 2);

    if (O.log) {
      rec.push({
        t: +r.clock.toFixed(0), ph: rc?.phase ?? null, rn: rc?.raceNo ?? null, lap: rc?.laps,
        x: +x.toFixed(1), z: +z.toFixed(1), yaw: +yaw.toFixed(0), sp: +sp.toFixed(1),
        s: +pr.s.toFixed(1), d: +pr.d.toFixed(1), tu: +(m.state?.turbo ?? 0).toFixed(2),
        it: m.state?.item ?? null, hp: m.state?.hp ?? null,
        st: (rc?.standings ?? []).map((q) => ({ p: q.pos, l: q.lap, g: Math.round(q.prog ?? 0), f: q.finishedAt ?? null })),
        pk: r.objects.get(r.place.players?.[0]?.state?.tankId)?.id ?? null,
      });
    }
    // events: rescue (big jump backwards), off-line (far from lane), item picked up
    if (prev && rc?.phase === "racing") {
      const dT = (r.clock - prev.t) / 1000;
      const moved = Math.hypot(x - prev.x, z - prev.z);
      if (dT > 0 && dT < 0.5 && moved > 14 && sp > 4) ev.push({ k: "jump", t: r.clock, from: [+prev.x.toFixed(1), +prev.z.toFixed(1)], to: [+x.toFixed(1), +z.toFixed(1)] });
      if (prev.it == null && m.state?.item) ev.push({ k: "item", t: r.clock, it: m.state.item, at: [+x.toFixed(1), +z.toFixed(1)], sp: +sp.toFixed(1) });
      if (pr.d > 14 && sp < 14 && prev.d < 14) ev.push({ k: "off", t: r.clock, d: +pr.d.toFixed(1) });
    }
    prev = { t: r.clock, x, z, it: m.state?.item ?? null, d: pr.d };
    setTimeout(tick, 25);
  }

  return calibrate().then((s) => { n0 = performance.now(); tick(); return { started: true, steerSign: s, lane: O.lane, laneLen: Math.round(lane.total) }; });
}

export function stop() { releaseAll(); }
export function keys() { return { held: [...down] }; }
