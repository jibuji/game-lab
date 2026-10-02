// p24 pilot — drives the player's tank through the real keyboard path, at the speed the tank can actually
// hold. Pure pursuit on the track polyline for the line; a proper forward/backward corner-speed profile for
// the throttle, using the SAME lateral grip the tank has (tank.yml humanTurn.latAccel = 15 m/s^2), so the lap
// it sets is a human lap and not a rail. No teleporting, no state pokes: keys only.

(() => {
  const G = window.__tankRally; if (!G) return { ok: false };
  const R = G.runtime;
  const PTS = [[0, 40], [0, -60], [20, -130], [80, -165], [150, -145], [185, -80], [165, -10],
    [115, 20], [90, 70], [130, 120], [110, 185], [40, 205], [-30, 175], [-55, 110], [-25, 70]];
  const LAT = 15, VMAX = 22, BRAKE = 8.5, LOOK_MIN = 9, LOOK_MAX = 26;

  const held = new Set();
  const key = (k, d) => { if (d === held.has(k)) return; d ? held.add(k) : held.delete(k);
    window.dispatchEvent(new KeyboardEvent(d ? "keydown" : "keyup", { key: k, code: k, bubbles: true })); };
  const set = (k, v) => key(k, !!v);
  const releaseAll = () => { for (const k of [...held]) key(k, false); };

  // The 15 raw points are corners the tank CANNOT take: the line the bots ride smooths them to 17-37 m radii,
  // the raw vertices are much tighter, and steering at a vertex walks the hull off the road. So the pilot
  // drives a rounded path: each vertex is replaced by a quadratic through (prev, vertex, next), trimmed by
  // TRIM of the adjacent segments. That is the same cornering the road actually allows, and the speed profile
  // below is read off the same path, so aim and grip agree.
  const n = PTS.length, TRIM = 0.22, PATH = [];
  for (let i = 0; i < n; i++) {
    const p = PTS[i], a = PTS[(i - 1 + n) % n], b = PTS[(i + 1) % n];
    const p0 = { x: p[0] + (a[0] - p[0]) * TRIM, z: p[1] + (a[1] - p[1]) * TRIM };
    const p2 = { x: p[0] + (b[0] - p[0]) * TRIM, z: p[1] + (b[1] - p[1]) * TRIM };
    for (let k = 0; k < 8; k++) { const t = k / 8, m = 1 - t;
      PATH.push({ x: m * m * p0.x + 2 * m * t * p[0] + t * t * p2.x, z: m * m * p0.z + 2 * m * t * p[1] + t * t * p2.z }); }
  }
  PATH.push({ ...PATH[0] });
  const m2 = PATH.length - 1;
  const SEG = [], CUM = [0];
  for (let i = 0; i < m2; i++) { const a = PATH[i], b = PATH[i + 1]; SEG.push({ a, b, L: Math.hypot(b.x - a.x, b.z - a.z) }); CUM.push(CUM[i] + SEG[i].L); }
  const TOTAL = CUM[m2];

  function project(x, z) {
    let best = { i: 0, t: 0, d: 1e9, s: 0 };
    for (let i = 0; i < m2; i++) {
      const a = PATH[i], b = PATH[i + 1], vx = b.x - a.x, vz = b.z - a.z;
      const t = Math.max(0, Math.min(1, ((x - a.x) * vx + (z - a.z) * vz) / (vx * vx + vz * vz)));
      const px = a.x + vx * t, pz = a.z + vz * t, d = Math.hypot(x - px, z - pz);
      if (d < best.d) best = { i, t, d, s: CUM[i] + SEG[i].L * t };
    }
    best.total = TOTAL; return best;
  }
  // a point d metres further along the loop
  function at(s) {
    s = ((s % TOTAL) + TOTAL) % TOTAL;
    let lo = 0, hi = m2;
    while (lo < hi - 1) { const mid = (lo + hi) >> 1; if (CUM[mid] <= s) lo = mid; else hi = mid; }
    const a = PATH[lo], b = PATH[lo + 1], t = (s - CUM[lo]) / (SEG[lo].L || 1);
    return { x: a.x + (b.x - a.x) * t, z: a.z + (b.z - a.z) * t };
  }
  // the speed this tank can hold at arc s, from the radius of the track through it
  const cache = new Map();
  function capAt(s) {
    const key = Math.round(s);
    if (cache.has(key)) return cache.get(key);
    const p0 = at(key - 16), p1 = at(key), p2 = at(key + 16);
    const A = Math.hypot(p1.x - p2.x, p1.z - p2.z), B = Math.hypot(p0.x - p2.x, p0.z - p2.z), C = Math.hypot(p0.x - p1.x, p0.z - p1.z);
    const area = Math.abs((p1.x - p0.x) * (p2.z - p0.z) - (p1.z - p0.z) * (p2.x - p0.x)) / 2;
    const R = area < 1e-6 ? 1e4 : (A * B * C) / (4 * area);
    const v = Math.min(VMAX, Math.sqrt(LAT * R));
    cache.set(key, v); return v;
  }
  // and the speed I may carry NOW and still be down to each cap ahead — the braking half of the profile
  function targetSpeed(s) {
    let best = VMAX;
    for (let d = 4; d <= 100; d += 4) { const v = capAt(s + d), ok = Math.sqrt(v * v + 2 * BRAKE * d); if (ok < best) best = ok; }
    return best;
  }

  const S = { on: false, laps: [], stuck: 0, off: 0, top: 0, n: 0, rescues: 0 };
  window.__P24P = S;
  const me = () => R.objects.get(R.place.players[0].state.tankId);
  const race = () => R.place.state.race;
  const wrap = (a) => { while (a > 180) a -= 360; while (a < -180) a += 360; };

  function frame() {
    if (!S.on) { frame.busy = false; return; }
    frame.busy = true; requestAnimationFrame(frame);
    const p = me(); if (!p) return;
    const x = p.feetPosition.x, z = p.feetPosition.z, yaw = p.rotation.yaw;
    const v = Math.hypot(p.velocity.x, p.velocity.z);
    const phase = race()?.phase;
    if (phase !== "racing") { releaseAll(); return; }

    const pj = project(x, z);
    S.n++; S.top = Math.max(S.top, v);
    if (pj.d > 11) S.off += 1 / 60;

    // steer: pure pursuit at a speed-scaled lookahead. Running wide, the aim point is pulled back toward the
    // point NEAREST the hull (arc pj.s) — pulling it toward a point further along the track instead is a
    // positive feedback loop that walks the tank off the road and off its own lap time.
    const look = Math.max(LOOK_MIN, Math.min(LOOK_MAX, 7 + v * 0.85));
    const t = at(pj.s + look);
    let tx = t.x, tz = t.z;
    if (pj.d > 4) { const q = at(pj.s), w = Math.min(0.55, (pj.d - 4) / 7); tx = tx * (1 - w) + q.x * w; tz = tz * (1 - w) + q.z * w; }
    const want = Math.atan2(-(tx - x), -(tz - z)) * 180 / Math.PI;
    const err = wrap(want - yaw);
    set("d", err > 3.2); set("a", err < -3.2);

    // throttle: the profile above, which is the same grip the tank has
    const tgt = targetSpeed(pj.s + Math.max(0, v * 0.45));
    set("s", v > tgt * 1.06 && v > 6);
    set("w", v < tgt);
    set("shift", tgt > 20.5 && v > 19 && (p.state.turbo ?? 0) > 0.25);

    if (v < 1.2) { S.stuck += 0.016; } else S.stuck = 0;
    if (S.stuck > 1.5) { S.press("r", 80); S.stuck = 0; S.rescues++; }
  }
  S.start = () => { S.on = true; if (!frame.busy) requestAnimationFrame(frame); };
  S.stop = () => { S.on = false; releaseAll(); };
  S.press = (k, ms = 100) => { key(k, true); setTimeout(() => key(k, false), ms); };
  S.report = () => ({ top: +S.top.toFixed(2), offRoad: +S.off.toFixed(1), rescues: S.rescues,
    st: (race()?.standings ?? []).map((s) => ({ pos: s.pos, name: s.name, bot: !!s.bot, fin: s.finishedAt != null,
      time: s.time == null ? null : +(s.time / 1000).toFixed(2), best: s.bestLap == null ? null : +(s.bestLap / 1000).toFixed(2) })) });
  return { ok: true, pilot: "p24" };
})();
