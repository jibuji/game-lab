// p24 observer — reads the race out of the running game. No game code is touched: it samples the referee's
// standings, counts lead changes, and pulls the driver's own telemetry rows (P24) when the tree has them.
(() => {
  const G = window.__tankRally; if (!G) return { ok: false, why: "no game" };
  const R = G.runtime, tan = (id) => R.objects.get(id);
  const race = () => R.place.state.race;
  const S = { on: true, races: [], cur: null, t0: performance.now() };
  // A vite reload wipes this object, so it cannot notice itself being wiped. localStorage survives the reload,
  // so the boot counter can: if it is not 1 at the end, a race was restarted under the measurement.
  const boot = (Number(localStorage.getItem("p24boot") || 0) || 0) + 1;
  try { localStorage.setItem("p24boot", String(boot)); } catch (e) { /* private mode */ }
  S.boot = boot;
  window.__P24 = S;
  globalThis.__P24_ON = true;
  const SEG = 20;                                   // m per corner-by-corner bucket

  function snapRow() {
    const rc = race(); if (!rc) return;
    const now = R.clock;
    // a new race starts when raceNo changes or the phase leaves racing/finished
    const key = rc.raceNo;
    if (S.cur?.no !== key) { S.cur = { no: key, boot, t0: + (now / 1000).toFixed(2), rows: [], leads: [], lastLead: null, hitCount: {} }; S.races.push(S.cur); }
    const c = S.cur;
    const live = (rc.standings ?? []).filter((e) => e.finishedAt == null && e.prog != null && (e.bot || !e.idle));
    const human = (rc.standings ?? []).filter((e) => !e.bot && !e.idle).reduce((a, e) => (a == null || e.prog > a ? e.prog : a), null);
    const progs = live.map((e) => e.prog).sort((a, b) => a - b);
    const med = progs.length ? progs[progs.length >> 1] : 0;
    const row = { t: +(now / 1000).toFixed(2), phase: rc.phase, allFin: false, g: {} };
    let allFin = true;
    for (const s of rc.standings ?? []) {
      const o = tan(s.id);
      const st = Math.max(0, (o?.state?.stunUntil ?? 0) - now);
      const prev = c.hitCount[s.id] ?? 0; if (st > prev + 400) c.hitCount[s.id] = (c.hitCount[s.id] ?? 0) + 1;
      if (s.finishedAt == null) allFin = false;
      row.g[s.id] = [s.pos, s.lap, Math.round(s.prog ?? 0), +Math.hypot(o?.velocity?.x ?? 0, o?.velocity?.z ?? 0).toFixed(2),
        s.finishedAt != null ? 1 : 0, Math.round(s.prog ?? 0) - Math.round(human ?? -1e9), Math.round(s.prog ?? 0) - Math.round(med), !!s.idle, s.bot ? 0 : 1];
    }
    row.allFin = allFin;
    c.lastTable = (rc.standings ?? []).map((s) => ({ pos: s.pos, id: s.id, name: s.name, bot: !!s.bot,
      fin: s.finishedAt != null, time: s.time == null ? null : +(s.time / 1000).toFixed(2),
      best: s.bestLap == null ? null : +(s.bestLap / 1000).toFixed(2), last: s.lastLap == null ? null : +(s.lastLap / 1000).toFixed(2),
      hits: c.hitCount[s.id] ?? 0 }));
    if (allFin && !c.final) c.final = c.lastTable.map((r) => ({ ...r, hits: c.hitCount[r.id] ?? 0 }));
    c.rows.push(row);
    const lead = (rc.standings ?? [])[0]?.id;
    if (lead && c.lastLead && lead !== c.lastLead) c.leads.push({ t: row.t, from: c.lastLead, to: lead });
    if (lead) c.lastLead = lead;
  }

  let on = true;
  const loop = () => { if (!on) return; requestAnimationFrame(loop); try { snapRow(); } catch (e) { S.err = String(e); } };
  requestAnimationFrame(loop);
  S.stop = () => { on = false; globalThis.__P24_ON = false; };
  S.driverRows = () => (globalThis.__P24_drv?.drv ?? []);

  // The build the page is actually running, read out of the live bots.yml the driver imported. A stale
  // dev-server transform cache will happily serve the previous build, and a measurement taken against it
  // is a confident wrong number — so the run reports the config it measured, not the one on disk.
  S.cfg = () => { const b = globalThis.__P24_drv?.B; return b ? { aheadSlow: b.band?.aheadSlow, packSlow: b.band?.packSlow, pace: b.pace, latAccel: b.line?.latAccel, accel: b.accel, brake: b.brake } : null; };
  S.summary = () => S.races.filter((c) => c.lastTable).map((c) => {
    const table = c.final ?? c.lastTable;
    const fin = table.filter((s) => s.fin).sort((a, b) => a.time - b.time);
    const bots = table.filter((s) => s.bot);
    return { no: c.no, boot: c.boot, span: +(c.rows[c.rows.length - 1].t - c.t0).toFixed(1), rows: c.rows.length,
      leads: c.leads.length, leadLog: c.leads.map((l) => `${l.t}s ${l.from}>${l.to}`),
      winner: fin[0] ? { name: fin[0].name, time: fin[0].time } : null,
      spread: fin.length > 1 ? +(fin[fin.length - 1].time - fin[0].time).toFixed(2) : null,
      nFinished: fin.length,
      botBest: bots.map((s) => s.best).filter((x) => x != null),
      table };
  });

  // wait for n races whose winner has been decided AND every racer has finished (or grace ran out)
  // A race is over when every racer has crossed, not when the winner does: the referee's `finished` phase
  // runs on until they all have (or the grace runs out), and the finishing spread is read at the end of it.
  S.doneCount = () => S.races.filter((c, i) => { const f = c.rows[c.rows.length - 1]; return f && f.phase === "finished" && (f.allFin || i < S.races.length - 1); }).length;
  S.wait = (n, timeoutMs) => new Promise((res) => {
    const t0 = performance.now();
    const chk = () => {
      const done = S.doneCount();
      if (done >= n) return res({ ok: true, done, waited: +((performance.now() - t0) / 1000).toFixed(0) });
      if (performance.now() - t0 > timeoutMs) return res({ ok: false, done, timeout: true });
      setTimeout(chk, 400);
    };
    chk();
  });

  // ---- the corner-by-corner breakdown, computed in the page so only a summary crosses the wire -----
  // Driver row: [t, id, u, v, cornerCap, top, target, lim, paceMul, cornerMul, gap, contactCap, onGully]
  // A lap is only counted when the hull stayed on the main loop the whole way round and covered it once:
  // the gully re-bases m.u onto a different path, so its samples are not metres along this lap.
  const LIMS = ["corner", "top/band", "traffic", "gully", "follow", "lock", "finished", "stunned"];
  const LEN = 1014;
  S.breakdown = (nSeg = 51) => {
    const rows = S.driverRows(); if (!rows.length) return { err: "no telemetry", bots: [] };
    const SEG = 20, blank = () => Array.from({ length: nSeg }, () => ({ t: 0, n: 0, lim: new Uint16Array(8), v: 0, gap: 0, pm: 0, top: 0 }));
    const byBot = {};
    for (const r of rows) {
      const id = r[1];
      if (!byBot[id]) byBot[id] = { laps: [], cur: { seg: blank(), d: 0, gul: 0 }, lastU: r[2], lastT: r[0], onGully: false };
      const b = byBot[id], dt = r[0] - b.lastT, du = r[2] - b.lastU, gullyNow = !!r[12];
      // a lap ends at the start/finish wrap, or the moment the hull leaves the main loop for the gully
      if (r[2] < b.lastU - 20 || (!b.onGully && gullyNow)) { b.laps.push(b.cur); b.cur = { seg: blank(), d: 0, gul: 0 }; }
      const c = b.cur;
      if (gullyNow) c.gul += Math.max(0, dt);
      else if (dt > 0 && dt < 0.5 && du >= 0 && du < 20) {
        const k = Math.min(nSeg - 1, Math.max(0, Math.floor(r[2] / SEG))), s = c.seg[k];
        s.t += dt; s.n++; s.lim[r[7] & 7]++; s.v += r[3]; s.gap += r[10]; s.pm += r[8]; s.top += r[5];
        c.d += du;
      }
      b.onGully = gullyNow; b.lastU = r[2]; b.lastT = r[0];
    }
    const out = [];
    for (const [id, b] of Object.entries(byBot)) {
      const laps = b.laps.map((c) => {
        const t = c.seg.reduce((a, s) => a + s.t, 0);
        const seg = c.seg.map((s) => ({
          t: +s.t.toFixed(2), v: s.n ? +(s.v / s.n).toFixed(1) : 0, gap: s.n ? Math.round(s.gap / s.n) : 0,
          pm: s.n ? +(s.pm / s.n).toFixed(3) : 0, top: s.n ? +(s.top / s.n).toFixed(1) : 0,
          lim: Array.from(s.lim, (x) => +((x / Math.max(1, s.n)) * 100).toFixed(0)),
        }));
        return { sec: +t.toFixed(2), m: Math.round(c.d), gul: +c.gul.toFixed(1), seg };
      }).filter((l) => l.sec > 25 && l.m > LEN * 0.96 && l.gul < 1.0);
      laps.sort((a, c) => a.sec - c.sec);
      out.push({ id, cleanLaps: laps.length, laps: laps.map((l) => l.sec), bestSec: laps[0]?.sec ?? null, bestSeg: laps[0]?.seg ?? null });
    }
    // the field's best clean lap, averaged bucket by bucket: the corner-by-corner picture
    const segAvg = blank(), w = out.filter((o) => o.bestSeg);
    for (const o of w) for (let k = 0; k < nSeg; k++) { const s = o.bestSeg[k], d = segAvg[k]; if (!s.n) continue; d.t += s.t; d.n += s.n; for (let i = 0; i < 8; i++) d.lim[i] += s.lim[i] * s.n; d.v += s.v; d.gap += s.gap; d.pm += s.pm; d.top += s.top; }
    const field = w.map((o) => ({ id: o.id, best: o.bestSec, laps: o.laps }));
    return { bots: field, nBots: w.length,
      field: { best: w.length ? +(w.reduce((a, o) => a + o.bestSec, 0) / w.length).toFixed(2) : null,
        spread: w.length ? +(Math.max(...w.map((o) => o.bestSec)) - Math.min(...w.map((o) => o.bestSec))).toFixed(2) : null },
      corner: Array.from(segAvg, (s, k) => ({ m: k * SEG, t: +s.t.toFixed(2), v: s.n ? +(s.v / s.n).toFixed(1) : 0,
        top: s.n ? +(s.top / s.n).toFixed(1) : 0, paceMul: s.n ? +(s.pm / s.n).toFixed(2) : 0, gap: s.n ? Math.round(s.gap / s.n) : 0,
        lim: Array.from(s.lim, (x) => +((x / Math.max(1, s.n)) * 100).toFixed(0)) })),
      limNames: LIMS,
      fieldLimiterShare: Object.fromEntries(LIMS.map((nm, i) => [nm, +(Array.from(segAvg).reduce((a, s) => a + (s.lim[i] / Math.max(1, s.n)) * s.t, 0) / Math.max(1, Array.from(segAvg).reduce((a, s) => a + s.t, 0)) * 100).toFixed(1)])) };
  };
  return { ok: true, observer: "p24" };
})();
