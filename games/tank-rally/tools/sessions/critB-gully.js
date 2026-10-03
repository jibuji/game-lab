// critB-gully.js — decisive gully measurement, persisted to localStorage so a vite reload cannot lose it.
// Two separate questions, answered separately:
//   1. is the gully faster?  time from the entry arc to the rejoin arc, gully OFF vs gully ON.
//   2. do the rivals ever take it?  the gully's midpoint (158,55) is 55 m from the nearest point of
//      the main road, so "within 25 m of the midpoint" can only be the gully.
(() => {
  const K = "critB-gully";
  const MID = [158, 55];
  const PTS = [[0, 40], [0, -60], [20, -130], [80, -165], [150, -145], [185, -80], [165, -10],
    [115, 20], [90, 70], [130, 120], [110, 185], [40, 205], [-30, 175], [-55, 110], [-25, 70]];
  const IDS = ["o-3", "o-4", "o-5", "o-6", "o-7", "o-8"];
  const load = () => { try { return JSON.parse(localStorage.getItem(K)) || {}; } catch { return {}; } };
  const save = (s) => { try { localStorage.setItem(K, JSON.stringify(s)); } catch { } };
  let S = load();
  S.rows = S.rows || []; S.marks = S.marks || {}; S.arm = S.arm || {}; S.botMin = S.botMin || {}; S.mine = S.mine || {};
  window.__GU = {
    reset: () => { localStorage.removeItem(K); S = { rows: [], marks: {}, arm: {}, botMin: {}, mine: {} }; },
    state: () => S,
    setGully: (v) => { window.__critB.gully = !!v; window.__critB._gl = undefined; return "gully " + (v ? "ON" : "OFF"); },
    report: () => {
      const byLap = {};
      for (const m of Object.values(S.marks)) {
        const key = `${m.race}:${m.lap}`;
        byLap[key] = byLap[key] || { race: m.race, lap: m.lap, gully: m.gully };
        byLap[key][m.k] = m.t;
      }
      const rows = Object.values(byLap).map((r) => ({ ...r, section: r.in != null && r.out != null ? +(r.out - r.in).toFixed(2) : null }))
        .filter((r) => r.section != null).sort((a, b) => (a.race - b.race) || (a.lap - b.lap));
      const main = rows.filter((r) => !r.gully).map((r) => r.section);
      const gul = rows.filter((r) => r.gully).map((r) => r.section);
      const st = (a) => a.length ? { n: a.length, med: +a.slice().sort((x, y) => x - y)[Math.floor(a.length / 2)].toFixed(2), min: Math.min(...a), max: Math.max(...a) } : { n: 0 };
      return { rows, mainRoad: st(main), gully: st(gul),
        gullySecondsMine: S.mine.gt || 0, gullySecondsPerLap: S.mine.perLap || {},
        botMinDistToGullyMid: S.botMin, rowsN: S.rows.length };
    },
  };
  function segs(pts) { const o = []; for (let i = 0; i < pts.length; i++) { const a = pts[i], b = pts[(i + 1) % pts.length]; o.push({ a, b, L: Math.hypot(b[0] - a[0], b[1] - a[1]) }); } return o; }
  const MAIN = segs(PTS);
  const project = (x, z, Sx) => {
    let best = { i: 0, t: 0, d: 1e9, s: 0 }, acc = 0;
    for (let i = 0; i < Sx.length; i++) {
      const { a, b, L } = Sx[i], vx = b[0] - a[0], vz = b[1] - a[1];
      let t = L ? ((x - a[0]) * vx + (z - a[1]) * vz) / (L * L) : 0;
      t = Math.max(0, Math.min(1, t));
      const d = Math.hypot(x - (a[0] + vx * t), z - (a[1] + vz * t));
      if (d < best.d) best = { i, t, d, s: acc + L * t };
      acc += L;
    }
    return best;
  };
  let last = 0;
  const tick = () => {
    try {
      if (!window.__tankRally?.runtime?.place?.state?.race) return;
      const R = window.__tankRally.runtime, rc = R.place.state.race, now = R.clock;
      if (now - last < 400) return;
      const dt = (now - last) / 1000; last = now;
      if (rc.phase !== "racing") return;
      const id = R.place.players?.[0]?.state?.tankId || "o-3";
      const me = R.objects.get(id); if (!me) return;
      const s = (rc.standings ?? []).find((q) => q.id === id); if (!s) return;
      const gully = !!window.__critB?.gully;
      const x = me.feetPosition.x, z = me.feetPosition.z;
      const pj = project(x, z, MAIN);
      const dMid = +Math.hypot(x - MID[0], z - MID[1]).toFixed(1);
      if (dMid < 25) { S.mine.gt = +((S.mine.gt || 0) + dt).toFixed(1); S.mine.perLap = S.mine.perLap || {}; S.mine.perLap[`${rc.raceNo}:${s.lap}`] = +((S.mine.perLap[`${rc.raceNo}:${s.lap}`] || 0) + dt).toFixed(1); }
      for (const M of [{ k: "in", s: 452 }, { k: "out", s: 652 }]) {
        const mk = `${rc.raceNo}:${s.lap}:${M.k}`;
        if (S.marks[mk]) continue;
        if (!S.arm[mk]) { if (pj.s < M.s - 120) S.arm[mk] = true; else continue; }
        if (pj.s >= M.s) S.marks[mk] = { race: rc.raceNo, lap: s.lap, k: M.k, t: +(now / 1000).toFixed(2), gully, dMid, spd: +Math.hypot(me.velocity.x, me.velocity.z).toFixed(1) };
      }
      const bots = {};
      for (const b of IDS) {
        if (b === id) continue;
        const o = R.objects.get(b); if (!o) continue;
        const dm = +Math.hypot(o.feetPosition.x - MID[0], o.feetPosition.z - MID[1]).toFixed(1);
        bots[b] = dm;
        if (S.botMin[b] == null || dm < S.botMin[b]) S.botMin[b] = dm;
      }
      S.rows.push({ t: +(now / 1000).toFixed(1), r: rc.raceNo, l: s.lap, g: gully ? 1 : 0, s: Math.round(pj.s), dMid, bots });
      if (S.rows.length > 4000) S.rows.shift();
      if (S.rows.length % 12 === 0) save(S);
    } catch (e) { /* a reload mid-tick is expected here */ }
  };
  if (!window.__GU_TIMER) window.__GU_TIMER = setInterval(tick, 150);
  "gully recorder armed";
})();
