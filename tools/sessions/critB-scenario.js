// critB-scenario.js — an autonomous experiment that survives a vite reload, because everything it
// learns is written to localStorage. It alternates the pilot between the main road and the gully
// every lap and records, per lap, the time taken from the gully entry arc to the rejoin arc.
(() => {
  const K = "critB-run";
  const IDS = ["o-3", "o-4", "o-5", "o-6", "o-7", "o-8"];
  const PTS = [[0, 40], [0, -60], [20, -130], [80, -165], [150, -145], [185, -80], [165, -10],
    [115, 20], [90, 70], [130, 120], [110, 185], [40, 205], [-30, 175], [-55, 110], [-25, 70]];
  const GULLY_PTS = [[165, -10], [158, 55], [130, 120]];

  const load = () => { try { return JSON.parse(localStorage.getItem(K)) || {}; } catch { return {}; } };
  const save = (s) => { try { localStorage.setItem(K, JSON.stringify(s)); } catch { /* full */ } };
  let S = load();
  S.track = S.track || []; S.laps = S.laps || []; S.botG = S.botG || {}; S.marks = S.marks || {}; S.done = S.done || [];
  if (!S.arm) S.arm = {};

  const R = () => window.__tankRally.runtime;
  const tan = (id) => R().objects.get(id);
  const race = () => R().place.state.race;
  const meId = () => R().place.players?.[0]?.state?.tankId || "o-3";

  function segs(pts) { const o = []; for (let i = 0; i < pts.length; i++) { const a = pts[i], b = pts[(i + 1) % pts.length]; o.push({ a, b, L: Math.hypot(b[0] - a[0], b[1] - a[1]) }); } return o; }
  const MAIN = segs(PTS), GUL = segs(GULLY_PTS);
  const project = (x, z, Sx) => {
    let best = { i: 0, t: 0, d: 1e9, s: 0, px: 0, pz: 0 }, acc = 0;
    for (let i = 0; i < Sx.length; i++) {
      const { a, b, L } = Sx[i], vx = b[0] - a[0], vz = b[1] - a[1];
      let t = L ? ((x - a[0]) * vx + (z - a[1]) * vz) / (L * L) : 0;
      t = Math.max(0, Math.min(1, t));
      const px = a[0] + vx * t, pz = a[1] + vz * t, d = Math.hypot(x - px, z - pz);
      if (d < best.d) best = { i, t, d, s: acc + L * t, px, pz };
      acc += L;
    }
    best.total = acc; return best;
  };

  window.__SC = {
    state: () => S,
    laps: () => S.laps,
    summary: () => {
      const byLap = {};
      for (const m of S.laps) {
        const key = `${m.race}:${m.lap}`;
        byLap[key] = byLap[key] || { race: m.race, lap: m.lap, gully: m.gully, t0: m.t };
      }
      for (const m of Object.values(S.marks)) {
        const key = `${m.race}:${m.lap}`;
        if (!byLap[key]) byLap[key] = { race: m.race, lap: m.lap, gully: m.gully };
        byLap[key][m.k] = m.t;
      }
      const rows = Object.values(byLap).map((r) => ({ ...r, section: r.in != null && r.out != null ? +(r.out - r.in).toFixed(2) : null })).sort((a, b) => a.t0 - b.t0);
      const main = rows.filter((r) => r.gully === false && r.section != null).map((r) => r.section);
      const gul = rows.filter((r) => r.gully === true && r.section != null).map((r) => r.section);
      const med = (a) => (a.length ? +a.slice().sort((x, y) => x - y)[Math.floor(a.length / 2)].toFixed(2) : null);
      return {
        rows, mainSections: main, gullySections: gul, mainMedian: med(main), gullyMedian: med(gul),
        botGully: S.botG, trackRows: S.track.length, myGullySeconds: +(S.myGully || 0).toFixed(1),
        track: S.track,
      };
    },
    reset: () => { localStorage.removeItem(K); S = load(); S = { track: [], laps: [], botG: {}, marks: {}, done: [], arm: {} }; },
  };

  let lastT = 0, lastLapKey = null, lastPhase = null;
  const tick = () => {
    if (!window.__tankRally?.runtime?.place?.state?.race) return;
    if (!window.__critB) return;
    const C = window.__critB;
    const rc = race(), now = R().clock;
    const me = tan(meId());
    if (!me) return;
    const meS = (rc.standings ?? []).find((s) => s.id === meId());
    const x = me.feetPosition.x, z = me.feetPosition.z;
    const spd = Math.hypot(me.velocity.x, me.velocity.z);

    if (now - lastT < 250) return;
    const dt = (now - lastT) / 1000; lastT = now;

    if (rc.phase === "racing") {
      // alternate the line every lap
      const key = `${rc.raceNo}:${meS?.lap}`;
      if (key !== lastLapKey) {
        lastLapKey = key;
        const n = S.laps.length;
        C.gully = n % 2 === 1;
        C._gl = undefined;
        S.laps.push({ race: rc.raceNo, lap: meS?.lap, gully: C.gully, t: +(now / 1000).toFixed(2), prog: Math.round(meS?.prog ?? 0) });
        save(S);
      }
      C.on = true;

      const pj = project(x, z, MAIN);
      const g = project(x, z, GUL);
      if (g.d < 7) S.myGully = (S.myGully || 0) + dt;
      for (const M of [{ k: "in", s: 452 }, { k: "out", s: 652 }]) {
        const mk = `${rc.raceNo}:${meS?.lap}:${M.k}`;
        if (S.marks[mk]) continue;
        if (!S.arm[mk]) { if (pj.s < M.s - 120) S.arm[mk] = true; else continue; }
        if (pj.s >= M.s) { S.marks[mk] = { race: rc.raceNo, lap: meS?.lap, k: M.k, t: +(now / 1000).toFixed(2), s: Math.round(pj.s), gully: C.gully, gullyDist: +g.d.toFixed(1), spd: +spd.toFixed(1) }; save(S); }
      }
      for (const id of IDS) {
        if (id === meId()) continue;
        const o = tan(id); if (!o) continue;
        const bg = project(o.feetPosition.x, o.feetPosition.z, GUL);
        const b = S.botG[id] || (S.botG[id] = { in: 0, runs: [], _in: false, _t0: 0 });
        if (bg.d < 7) { b.in += +dt.toFixed(2); if (!b._in) { b._in = true; b._t0 = +(now / 1000).toFixed(1); b.runs.push({ start: b._t0, at: [+o.feetPosition.x.toFixed(0), +o.feetPosition.z.toFixed(0)] }); } }
        else if (b._in) { b._in = false; const l = b.runs[b.runs.length - 1]; if (l) l.dur = +(now / 1000 - b._t0).toFixed(1); }
      }
      const row = { t: +(now / 1000).toFixed(2), r: rc.raceNo, l: meS?.lap ?? 0, g: C.gully ? 1 : 0, s: Math.round(pj.s), gd: Math.round(g.d), v: +spd.toFixed(1) };
      for (const id of IDS) {
        const o = tan(id), s = (rc.standings ?? []).find((q) => q.id === id);
        if (!o || !s) { row[id] = null; continue; }
        row[id] = [s.pos, Math.round(s.prog ?? 0), +Math.hypot(o.velocity.x, o.velocity.z).toFixed(1)];
      }
      S.track.push(row);
      if (S.track.length > 6000) S.track.shift();
      if (S.track.length % 20 === 0) save(S);
    } else {
      C.on = false;
      if (lastPhase !== rc.phase) { S.events = S.events || []; S.events.push({ t: +(now / 1000).toFixed(1), phase: rc.phase, race: rc.raceNo }); save(S); lastPhase = rc.phase; }
    }
  };
  if (!window.__SC_TIMER) window.__SC_TIMER = setInterval(tick, 200);
  "scenario armed";
})();
