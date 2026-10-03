// critB driver v3 — drives with REAL key events through the game's own input path.
// Installed through a named function so it can be re-installed if vite reloads the page mid-session.
window.__CRITB_INSTALL = function () {
  const G = window.__tankRally;
  const R = G.runtime;
  const IDS = ["o-3", "o-4", "o-5", "o-6", "o-7", "o-8"];

  const PTS = [[0, 40], [0, -60], [20, -130], [80, -165], [150, -145], [185, -80], [165, -10],
    [115, 20], [90, 70], [130, 120], [110, 185], [40, 205], [-30, 175], [-55, 110], [-25, 70]];
  const GULLY_PTS = [[165, -10], [158, 55], [130, 120]];

  const held = new Set();
  const key = (k, down) => {
    if (down === held.has(k)) return;
    down ? held.add(k) : held.delete(k);
    window.dispatchEvent(new KeyboardEvent(down ? "keydown" : "keyup", { key: k, code: k, bubbles: true }));
  };
  const set = (k, v) => key(k, !!v);
  const releaseAll = () => { for (const k of [...held]) key(k, false); };

  const canvas = G.input.canvas;
  const fire = (x, y) => {
    const r = canvas.getBoundingClientRect();
    const o = { bubbles: true, clientX: r.left + x, clientY: r.top + y, pointerType: "mouse", button: 0, buttons: 1, pointerId: 1, isPrimary: true };
    canvas.dispatchEvent(new PointerEvent("pointermove", o));
    canvas.dispatchEvent(new PointerEvent("pointerdown", o));
    canvas.dispatchEvent(new PointerEvent("pointerup", { ...o, buttons: 0 }));
  };

  const tan = (o) => R.objects.get(o);
  const race = () => R.place.state.race;
  const me = () => tan(R.place.players[0].state.tankId);
  const clock = () => R.clock;
  const wrap = (a) => { while (a > 180) a -= 360; while (a < -180) a += 360; };

  function segs(pts) { const o = []; for (let i = 0; i < pts.length; i++) { const a = pts[i], b = pts[(i + 1) % pts.length]; o.push({ a, b, L: Math.hypot(b[0] - a[0], b[1] - a[1]) }); } return o; }
  const MAIN = segs(PTS), GUL = segs(GULLY_PTS);
  function project(x, z, S) {
    let best = { i: 0, t: 0, d: 1e9, s: 0 }, acc = 0;
    for (let i = 0; i < S.length; i++) {
      const { a, b, L } = S[i];
      const vx = b[0] - a[0], vz = b[1] - a[1];
      let t = L ? ((x - a[0]) * vx + (z - a[1]) * vz) / (L * L) : 0;
      t = Math.max(0, Math.min(1, t));
      const px = a[0] + vx * t, pz = a[1] + vz * t;
      const d = Math.hypot(x - px, z - pz);
      if (d < best.d) best = { i, t, d, s: acc + L * t, px, pz };
      acc += L;
    }
    best.total = acc; return best;
  }
  const MAINLEN = MAIN.reduce((a, s) => a + s.L, 0);

  const st = {
    on: false, gully: false, skill: 1, log: [], samples: [], hits: [],
    lastStun: {}, lapMarks: [], laps: [], events: [], topSpeed: 0, offRoad: 0, n: 0,
    turbo: [], wrongWay: 0, _ww: false, stuck: 0, fireLog: [], itemLog: [], shots: [],
    raceSnaps: [], leadChanges: [], lastLeader: null, leadBy: {},
  };
  window.__critB = st;

  const st_ = { on: false };
  let lastSample = -1e9, lapSeen = null, raceKeySeen = null, nLapCross = 0;

  function frame() {
    if (!st.on) { frame.busy = false; return; }
    frame.busy = true;
    requestAnimationFrame(frame);
    const p = me(); if (!p) return;
    const x = p.feetPosition.x, z = p.feetPosition.z, yaw = p.rotation.yaw;
    const spd = Math.hypot(p.velocity.x, p.velocity.z);
    const rc = race(), phase = rc?.phase, now = clock();

    const key2 = `${rc?.raceNo}:${phase}:${rc?.standings?.filter(s=>s.finishedAt!=null).length}`;
    if (raceKeySeen !== key2) {
      st.events.push({ t: +(now / 1000).toFixed(1), phase, raceNo: rc?.raceNo, fin: rc?.standings?.filter((s) => s.finishedAt != null).length });
      if (phase !== "racing" && st.events.length > 1) st.raceSnaps.push({ ...st.events[st.events.length - 1], table: (rc?.standings ?? []).map((s) => ({ pos: s.pos, id: s.id, name: s.name, fin: s.finishedAt != null, t: s.time, best: s.bestLap })) });
      raceKeySeen = key2;
    }

    // hit detector: stunUntil rising for any tank
    for (const id of IDS) {
      const o = tan(id); if (!o) continue;
      const su = o.state?.stunUntil ?? 0;
      const prev = st.lastStun[id] ?? 0;
      if (su > prev + 1) st.hits.push({ id, at: +now.toFixed(0), dur: +((su - now) / 1000).toFixed(2) });
      st.lastStun[id] = Math.max(prev, su);
    }

    const meSt = rc?.standings?.find((s) => s.id === p.id);
    if (meSt?.wrongWay && !st._ww) { st.wrongWay++; } st._ww = !!meSt?.wrongWay;
    const lead = (rc?.standings ?? [])[0]?.id;
    if (lead && st.lastLeader && lead !== st.lastLeader) st.leadChanges.push({ t: +(now / 1000).toFixed(1), from: st.lastLeader, to: lead, lap: meSt?.lap });
    if (lead) st.lastLeader = lead;

    // count shells in flight: a weapon that fires but never spawns a shell is not a weapon
    if (now - (st._ls ?? -1e9) > 80) {
      st._ls = now;
      for (const o of R.objects.values()) {
        const tg = o.tags ?? [];
        if (!tg.some((t) => /shell|homing|projectile|rocket|missile/.test(t))) continue;
        if (!st._live) st._live = new Set();
        if (!st._live.has(o.id)) { st._live.add(o.id); st.shots.push({ t: +now.toFixed(2), id: o.id, by: o.state?.owner ?? o.parent?.id ?? "?", tags: tg.join("/") }); }
      }
      if (st._live) for (const id of st._live) if (!R.objects.has(id)) st._live.delete(id);
    }

    // per-tank 250 ms track: the only way to test whether a bot that was hit gets its metres back
    if (now - (st._lt ?? -1e9) > 250) {
      st._lt = now;
      const row = { t: +now.toFixed(2), d: {} };
      for (const id of IDS) {
        const o = tan(id), s = rc?.standings?.find((q) => q.id === id);
        if (!o || !s) continue;
        row.d[id] = { p: s.pos, g: Math.round(s.prog ?? 0), v: +Math.hypot(o.velocity.x, o.velocity.z).toFixed(1),
          st: +Math.max(0, (o.state?.stunUntil ?? 0) - now).toFixed(0), it: o.state?.item ?? null,
          bo: (o.state?.boostUntil ?? 0) > now ? 1 : 0, sh: (o.state?.shieldUntil ?? 0) > now ? 1 : 0 };
      }
      st.track.push(row);
    }

    // sampling
    if (now - lastSample > 100) {
      lastSample = now;
      const pj = project(x, z, MAIN);
      st.samples.push({
        t: +(now / 1000).toFixed(2), phase, x: +x.toFixed(1), z: +z.toFixed(1), spd: +spd.toFixed(2),
        seg: pj.i, off: +pj.d.toFixed(1), s: Math.round(pj.s), lap: meSt?.lap ?? null, pos: meSt?.pos ?? null,
        turbo: +(p.state.turbo ?? 0).toFixed(3), item: p.state.item ?? null, keys: [...held].join(""),
        boost: (p.state.boostUntil ?? 0) > now,
      });
      // gully passage markers: entry just before point 6, exit just after point 9
      const g = project(x, z, GUL);
      const onGully = g.d < 7;
      if (onGully) { st.gullyTime = (st.gullyTime || 0) + 0.1; st._glap = (meSt?.lap ?? 0); st._gt = (st._gt || {}); st._gt[meSt?.lap ?? 0] = +((st._gt[meSt?.lap ?? 0] || 0) + 0.1).toFixed(1); }
      if (g.d < 20) st.gullyNear = (st.gullyNear || 0) + 0.1;
      if (!st._mk) st._mk = {};
      for (const M of [{ k: "in", s: 452 }, { k: "out", s: 652 }]) {
        const key2 = `${meSt?.lap}:${M.k}`;
        if (st._mk[key2] != null) continue;
        // arm only after the marker has been seen far below, so a reset mid-lap cannot fake a crossing
        if (!st._arm) st._arm = {};
        if (!st._arm[key2]) { if (pj.s < M.s - 120) st._arm[key2] = true; else continue; }
        if (pj.s >= M.s) {
          st._mk[key2] = { lap: meSt?.lap, t: +(now / 1000).toFixed(2), s: Math.round(pj.s), onGully, gullyDist: +g.d.toFixed(1), spd: +spd.toFixed(1) };
          st.markers.push(st._mk[key2]);
        }
      }
      // do the RIVALS ever take the gully? time each bot spends inside the gully corridor
      st.botGully = st.botGully || {};
      for (const id of IDS) {
        if (id === "o-3") continue;
        const o = tan(id); if (!o) continue;
        const bg = project(o.feetPosition.x, o.feetPosition.z, GUL);
        const b = st.botGully[id] || (st.botGully[id] = { in: 0, near: 0, runs: [], _in: false, _t0: 0 });
        if (bg.d < 7) { b.in += 0.25; if (!b._in) { b._in = true; b._t0 = +(now / 1000).toFixed(1); b.runs.push({ start: +(now / 1000).toFixed(1), x: +o.feetPosition.x.toFixed(0), z: +o.feetPosition.z.toFixed(0) }); } }
        else { if (b._in) { b._in = false; const last = b.runs[b.runs.length - 1]; if (last) last.dur = +(now / 1000 - b._t0).toFixed(1); } }
        if (bg.d < 20) b.near += 0.25;
      }
      st.n++; st.topSpeed = Math.max(st.topSpeed, spd);
      if (pj.d > 10.5) st.offRoad += 0.1;
    }

    if (phase !== "racing") { releaseAll(); return; }

    // ---- line choice --------------------------------------------------------
    let S = MAIN, pj = project(x, z, MAIN);
    if (st.gully) {
      // commit to the gully when the main-line arc reaches the entry, leave it past the rejoin
      if (st._gl === undefined) st._gl = false;
      if (!st._gl && pj.s > 400 && pj.s < 560) st._gl = true;
      if (st._gl && pj.s > 690) st._gl = false;
      if (st._gl) S = GUL;
      pj = project(x, z, S);
    }

    // pure pursuit target at a speed-scaled lookahead, biased back toward the line when wide
    const look = Math.max(11, Math.min(30, 8 + spd * 0.85));
    let acc = S[pj.i].L * (1 - pj.t), ti = pj.i, tt = pj.t;
    let found = false;
    for (let k = 0; k < S.length; k++) {
      const seg = S[(pj.i + k) % S.length];
      if (k === 0) { if (look <= seg.L * (1 - pj.t)) { ti = pj.i; tt = pj.t + look / seg.L; found = true; break; } acc = seg.L * (1 - pj.t); }
      else { if (acc + seg.L > look) { ti = (pj.i + k) % S.length; tt = (look - acc) / seg.L; found = true; break; } acc += seg.L; }
    }
    if (!found) { ti = (pj.i + 1) % S.length; tt = 1; }
    const a = S[ti].a, b = S[ti].b;
    let tx = a[0] + (b[0] - a[0]) * tt, tz = a[1] + (b[1] - a[1]) * tt;
    if (pj.d > 6) { tx = tx * 0.6 + pj.px * 0.4; tz = tz * 0.6 + pj.pz * 0.4; }

    const want = Math.atan2(-(tx - x), -(tz - z)) * 180 / Math.PI;
    const err = wrap(want - yaw);

    // ---- pilot --------------------------------------------------------------
    const dead = 2.2;
    set("d", err > dead); set("a", err < -dead);
    set("s", (Math.abs(err) > 32 && spd > 11) || (pj.d > 15 && spd > 7) || (Math.abs(err) > 90));
    set("w", !(Math.abs(err) > 100 && spd > 12));
    const straightAhead = pj.d < 4.5;
    set("shift", straightAhead && Math.abs(err) < 9 && spd > 13 && (p.state.turbo ?? 0) > 0.12 && st.useTurbo !== false);

    // stuck / spun: back on the road
    if (spd < 1.2) st.stuck += 0.016; else st.stuck = 0;
    if (st.stuck > 1.6) { st.press("r", 90); st.stuck = 0; st.rescues = (st.rescues || 0) + 1; }
  }

  st.start = (o = {}) => {
    st.on = true; st.skill = o.skill ?? 1; st.gully = !!o.gully; st.useTurbo = o.turbo !== false; st._gl = undefined;
    if (!frame.busy) requestAnimationFrame(frame);
  };
  st.stop = () => { st.on = false; releaseAll(); };
  st.press = (k, ms = 110) => { key(k, true); setTimeout(() => key(k, false), ms); };
  st.tap = (k) => st.press(k, 80);
  st.reset = () => {
    st.samples = []; st.hits = []; st.events = []; st.raceSnaps = []; st.leadChanges = [];
    st.lastStun = {}; st.lastLeader = null; st.topSpeed = 0; st.offRoad = 0; st.n = 0;
    st.wrongWay = 0; st.rescues = 0; st.turbo = []; st.fireLog = []; st.itemLog = []; st.laps = [];
    st.track = []; st._lt = -1e9; st.shots = []; st._live = new Set(); st._ls = -1e9;
    st.markers = []; st._mk = {}; st._arm = {}; st.gullyTime = 0; st.gullyNear = 0; st._gt = {}; st.botGully = {};
  };
  st.brief = () => ({
    t: +(clock() / 1000).toFixed(1), phase: race()?.phase, raceNo: race()?.raceNo,
    me: (() => { const s = (race()?.standings ?? []).find((q) => q.id === me().id); return s ? { pos: s.pos, lap: s.lap, prog: Math.round(s.prog), t: s.time } : null; })(),
    st: st.standings().map((s) => `${s.pos}${s.id.slice(2)}:${s.lap}/${s.prog}${s.fin ? "F" : ""}`).join(" "),
    hits: st.hits.length, by: st.hits.reduce((m, h) => (m[h.id] = (m[h.id] || 0) + 1, m), {}),
    shots: st.shots.length, leadChanges: st.leadChanges.length, top: +st.topSpeed.toFixed(1),
  });
  st.csv = () => st.track.map((r) => `${r.t},` + IDS.map((i) => {
    const d = r.d[i]; return d ? `${d.p},${d.g},${d.v},${d.st},${d.it ?? "-"},${d.bo}${d.sh}` : ",,,,,-,";
  }).join(",")).join("\n");
  st.csvHeader = () => "t," + IDS.map((i) => `${i}.pos,${i}.prog,${i}.spd,${i}.stun,${i}.item,${i}.bo.sh`).join(",");

  // --- the catch-up test, computed in the page from the 250 ms track -----------------------
  st.analyse = (raceNo = null) => {
    const T = st.track.filter((r) => Object.keys(r.d).length === 6);
    if (T.length < 20) return { err: "too short", n: T.length };
    const at = (t) => T.reduce((b, r) => (Math.abs(r.t - t) < Math.abs(b.t - t) ? r : b), T[0]);
    const rate = (id, t0, t1) => {
      const a = at(t0).d[id], b = at(t1).d[id];
      if (!a || !b) return null;
      return +(((b.g - a.g) / (t1 - t0)) || 0).toFixed(2);
    };
    // only look inside a single race window
    const rows = T.filter((r) => raceNo == null || (rcRaceAt(r.t) === raceNo));
    const leadAt = (t) => { const r = at(t); let best = null; for (const id of IDS) { const d = r.d[id]; if (d && (!best || d.g > r.d[best].g)) best = id; } return best; };
    const out = { n: T.length, hits: [], paceVsField: [], packSlow: [], spread: [], leaderRun: [] };
    // 1. a hit bot's pace before and after, against the field's pace in the same windows
    for (const h of st.hits) {
      if (h.at < T[0].t + 20000 || h.at > T[T.length - 1].t - 30000) continue;
      const t0 = h.at - 12000, t1 = h.at - 2000, t2 = h.at + 3000, t3 = h.at + 13000;
      const before = rate(h.id, t0, t1), after = rate(h.id, t2, t3);
      const others = IDS.filter((i) => i !== h.id);
      const fieldB = others.reduce((s, i) => s + (rate(i, t0, t1) ?? 0), 0) / others.length;
      const fieldA = others.reduce((s, i) => s + (rate(i, t2, t3) ?? 0), 0) / others.length;
      out.hits.push({ id: h.id, t: +(h.at / 1000).toFixed(1), dur: h.dur, before, after,
        vsBefore: before != null ? +(before - fieldB).toFixed(2) : null,
        vsAfter: after != null ? +(after - fieldA).toFixed(2) : null,
        wonBack: (before != null && after != null) ? +(after - before).toFixed(2) : null });
    }
    // 2. is a bot's pace a function of where it is? leader vs tail
    for (const id of IDS) {
      let leadSum = 0, leadN = 0, tailSum = 0, tailN = 0;
      for (let i = 12; i < T.length; i++) {
        const a = T[i - 12].d[id], b = T[i].d[id], r = T[i];
        if (!a || !b) continue;
        const lg = Math.max(...IDS.map((k) => r.d[k]?.g ?? 0));
        const v = (b.g - a.g) / 3;
        if (b.g >= lg - 20) { leadSum += v; leadN++; } else if (b.g <= lg - 150) { tailSum += v; tailN++; }
      }
      out.paceVsField.push({ id, leadRate: +(leadSum / Math.max(1, leadN)).toFixed(2), leadN,
        tailRate: +(tailSum / Math.max(1, tailN)).toFixed(2), tailN,
        gain: +((tailSum / Math.max(1, tailN)) - (leadSum / Math.max(1, leadN))).toFixed(2) });
    }
    // 3. does a bot slow down when it is in a pack?  speed vs distance to nearest rival
    for (const id of IDS) {
      let closeS = 0, closeN = 0, farS = 0, farN = 0;
      for (const r of T) {
        const me = r.d[id]; if (!me) continue;
        let nd = 1e9;
        for (const k of IDS) { if (k === id) continue; const o = r.d[k]; if (!o) continue; nd = Math.min(nd, Math.abs(o.g - me.g)); }
        if (nd < 25) { closeS += me.v; closeN++; } else if (nd > 120) { farS += me.v; farN++; }
      }
      out.packSlow.push({ id, nearSpeed: +(closeS / Math.max(1, closeN)).toFixed(2), nearN: closeN,
        farSpeed: +(farS / Math.max(1, farN)).toFixed(2), farN,
        delta: +((farS / Math.max(1, farN)) - (closeS / Math.max(1, closeN))).toFixed(2) });
    }
    // 4. field spread and leader over time
    for (let i = 0; i < T.length; i += 8) {
      const r = T[i]; const gs = IDS.map((k) => r.d[k]?.g ?? 0);
      out.spread.push({ t: r.t, spread: Math.max(...gs) - Math.min(...gs) });
    }
    out.spreadMax = Math.max(...out.spread.map((s) => s.spread));
    out.spreadMed = out.spread.map((s) => s.spread).sort((a, b) => a - b)[Math.floor(out.spread.length / 2)];

    // 5. BOTS ONLY: 20 s pace windows, gap to the leader, and the field's own spread
    const BOTS = IDS.filter((i) => i !== "o-3");
    out.windows = [];
    const t0 = T[0].t, t1 = T[T.length - 1].t;
    for (let a = t0 + 20000; a < t1; a += 20000) {
      const ra = T.reduce((b, r) => (Math.abs(r.t - a) < Math.abs(b.t - a) ? r : b), T[0]);
      const rb = T.reduce((b, r) => (Math.abs(r.t - (a + 20000)) < Math.abs(b.t - (a + 20000)) ? r : b), T[0]);
      if (!ra.d["o-4"] || !rb.d["o-4"]) continue;
      const leadG = Math.max(...BOTS.map((k) => rb.d[k]?.g ?? 0));
      const row = { t: +a.toFixed(0), bots: {} };
      for (const k of BOTS) {
        const d0 = ra.d[k], d1 = rb.d[k];
        if (!d0 || !d1) continue;
        row.bots[k] = { rate: +(((d1.g - d0.g) / 20)).toFixed(2), gap: Math.round(leadG - d1.g), spd: d1.v, pos: d1.p };
      }
      const gs = BOTS.map((k) => rb.d[k]?.g ?? 0);
      row.botSpread = Math.max(...gs) - Math.min(...gs);
      row.playerGap = Math.round(leadG - (rb.d["o-3"]?.g ?? 0));
      out.windows.push(row);
    }
    return out;
  };
  const rcRaceAt = (t) => { const e = st.events.filter((q) => q.t <= t); return e.length ? e[e.length - 1].raceNo : 1; };
  st.standings = () => (race()?.standings ?? []).map((s) => ({ pos: s.pos, id: s.id, name: s.name, lap: s.lap, prog: Math.round(s.prog ?? 0), fin: s.finishedAt != null, t: s.time, best: s.bestLap, wrong: !!s.wrongWay }));
  st.report = () => ({
    t: +(clock() / 1000).toFixed(1), phase: race()?.phase, raceNo: race()?.raceNo,
    me: (() => { const s = (race()?.standings ?? []).find((q) => q.id === me().id); return s ? { pos: s.pos, lap: s.lap, prog: Math.round(s.prog), fin: s.finishedAt != null, time: s.time, best: s.bestLap, last: s.lastLap } : null; })(),
    st: st.standings(),
    hits: st.hits.length, hitsBy: st.hits.reduce((m, h) => (m[h.id] = (m[h.id] || 0) + 1, m), {}),
    leadChanges: st.leadChanges.length, top: +st.topSpeed.toFixed(2),
    offRoad: +st.offRoad.toFixed(1), wrongWay: st.wrongWay, rescues: st.rescues || 0,
    events: st.events, raceSnaps: st.raceSnaps,
  });

  // --- aiming ----------------------------------------------------------------
  st.screenOf = (x, y, z) => {
    const cam = G.renderer.camera; cam.updateMatrixWorld();
    const m = cam.projectionMatrix.clone().multiply(cam.matrixWorldInverse), e = m.elements;
    const w = e[3] * x + e[7] * y + e[11] * z + e[15];
    const cx = (e[0] * x + e[4] * y + e[8] * z + e[12]) / w;
    const cy = (e[1] * x + e[5] * y + e[9] * z + e[13]) / w;
    const r = G.input.canvas.getBoundingClientRect();
    return { x: r.left + (cx * 0.5 + 0.5) * r.width, y: r.top + (-cy * 0.5 + 0.5) * r.height, behind: w < 0 };
  };
  st.screenOfTank = (id, dy = 1.0) => { const o = tan(id); if (!o) return null; const p = o.feetPosition; return st.screenOf(p.x, p.y + dy, p.z); };
  st.fireAt = (id) => { const s = st.screenOfTank(id); if (!s || s.behind) return null; fire(s.x, s.y); return s; };
  st.fireXY = (x, y) => fire(x, y);

  st.snap = () => {
    const rc = race(), now = clock();
    return {
      t: +now.toFixed(0), phase: rc?.phase,
      tanks: IDS.map((id) => {
        const o = tan(id); if (!o) return null; const s = rc?.standings?.find((q) => q.id === id);
        return { id, name: o.state?.racerName, bot: o.state?.bot, x: +o.feetPosition.x.toFixed(1), z: +o.feetPosition.z.toFixed(1),
          spd: +Math.hypot(o.velocity.x, o.velocity.z).toFixed(2), stun: +Math.max(0, (o.state?.stunUntil ?? 0) - now).toFixed(0),
          item: o.state?.item ?? null, boost: (o.state?.boostUntil ?? 0) > now, shield: (o.state?.shieldUntil ?? 0) > now,
          turbo: +(o.state?.turbo ?? 0).toFixed(2), pos: s?.pos, lap: s?.lap, prog: s ? Math.round(s.prog) : null };
      }).filter(Boolean),
    };
  };
  st.gap = (aId, bId) => {
    const a = tan(aId), b = tan(bId), rc = race(); if (!a || !b) return null;
    const sa = rc?.standings?.find((q) => q.id === aId), sb = rc?.standings?.find((q) => q.id === bId);
    return { world: +Math.hypot(a.feetPosition.x - b.feetPosition.x, a.feetPosition.z - b.feetPosition.z).toFixed(1),
      prog: (sa && sb) ? Math.round(sa.prog - sb.prog) : null, posA: sa?.pos, posB: sb?.pos,
      spdA: +Math.hypot(a.velocity.x, a.velocity.z).toFixed(2), spdB: +Math.hypot(b.velocity.x, b.velocity.z).toFixed(2) };
  };
  st.give = (item) => { const p = me(); if (p) p.state.item = item; return p?.state?.item; };
  st.turboNow = () => +(me()?.state?.turbo ?? 0).toFixed(3);
  st.len = () => ({ main: +MAINLEN.toFixed(1), gully: +GUL.reduce((a, s) => a + s.L, 0).toFixed(1) });
  st.holdFor = (k, ms) => new Promise((res) => { key(k, true); setTimeout(() => { key(k, false); res(); }, ms); });
  st.stopTurbo = () => { st.useTurbo = false; };
  st.lapOf = () => (race()?.standings ?? []).find((s) => s.id === me()?.id)?.lap ?? 0;
  st.raceOf = () => race()?.raceNo ?? 0;
  st.phaseOf = () => race()?.phase ?? "?";
  st.waitLap = (n, maxS = 400) => new Promise((res) => {
    const t0 = Date.now();
    const tick = () => {
      if (!window.__critB) return res("driver lost");
      if (st.lapOf() >= n) return res(`lap ${st.lapOf()} race ${st.raceOf()} at ${((Date.now() - t0) / 1000).toFixed(0)}s`);
      if (Date.now() - t0 > maxS * 1000) return res(`timeout waiting for lap ${n}, at lap ${st.lapOf()}`);
      setTimeout(tick, 200);
    };
    tick();
  });
  st.waitFresh = (maxS = 400) => new Promise((res) => {
    const t0 = Date.now();
    const tick = () => {
      if (!window.__critB) return res("driver lost");
      if (race()?.phase === "racing" && st.lapOf() === 1 && (race()?.standings ?? []).find((s) => s.id === me()?.id)?.prog < 400) return res(`fresh race ${st.raceOf()}`);
      if (Date.now() - t0 > maxS * 1000) return res(`timeout, phase ${st.phaseOf()} lap ${st.lapOf()}`);
      setTimeout(tick, 200);
    };
    tick();
  });
  st.waitS = (s) => new Promise((res) => setTimeout(() => res(`waited ${s}s, phase ${st.phaseOf()} lap ${st.lapOf()}`), s * 1000));
  // every word the interface is showing, so a screen that flashes past can still be read
  st.text = () => {
    const bits = [];
    for (const el of document.querySelectorAll("body *")) {
      if (el.children.length) continue;
      const t = (el.textContent || "").trim();
      if (t && t.length < 60) bits.push(t);
    }
    return [...new Set(bits)].join(" | ");
  };
  st.dom = () => [...document.querySelectorAll("body > *, #hud, #hud *")].slice(0, 40).map((e) => e.id || e.className || e.tagName).join(",");
  return { ok: true, driver: "v3" };
};
window.__CRITB_INSTALL();
// another agent editing the tree makes vite reload the page under a running session; put it back.
if (!window.__CRITB_WATCH) {
  window.__CRITB_WATCH = setInterval(() => {
    if (!window.__critB && window.__tankRally) { try { window.__CRITB_INSTALL(); } catch (e) { /* booting */ } }
  }, 400);
}
({ ok: true, driver: "v3" });
