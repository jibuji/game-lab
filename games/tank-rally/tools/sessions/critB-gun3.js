// critB-gun3.js — the cannon at the green, where all six tanks are inside 30 m of each other.
// That is the one moment a player can actually put a shell into a rival, so it is the moment worth
// measuring. The victim's speed and race progress are read before, during and after the burst, and
// the same window is run again with no firing as a control.
window.__GUN3 = async () => {
  const C = window.__critB, R = window.__tankRally.runtime;
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const IDS = ["o-3", "o-4", "o-5", "o-6", "o-7", "o-8"];
  const me = () => R.objects.get("o-3");
  const S = (id) => R.place.state.race.standings.find((s) => s.id === id);
  const spd = (o) => (o ? +Math.hypot(o.velocity.x, o.velocity.z).toFixed(2) : null);
  const dist = (a, b) => +Math.hypot(a.feetPosition.x - b.feetPosition.x, a.feetPosition.z - b.feetPosition.z).toFixed(1);
  const waitGreen = async (maxS = 90) => {
    const t0 = Date.now();
    while (Date.now() - t0 < maxS * 1000) {
      if (R.place.state.race.phase === "racing" && (S("o-3")?.prog ?? 999) < 60) return "green at prog " + Math.round(S("o-3").prog);
      await sleep(100);
    }
    return "timeout phase " + R.place.state.race.phase;
  };
  const pick = () => {
    let best = null;
    for (const id of IDS) {
      if (id === "o-3") continue;
      const o = R.objects.get(id); if (!o) continue;
      const d = dist(me(), o);
      if (d > 70) continue;
      if (!best || d < best.d) best = { id, name: o.state.racerName, d };
    }
    return best;
  };
  const run = async (fire) => {
    const g = await waitGreen(); if (g.startsWith("timeout")) return { err: g };
    await sleep(2500);                       // let the pack spread a little
    const t = pick();
    if (!t) return { err: "no rival within 70 m", g };
    const o = R.objects.get(t.id);
    const h0 = C.hits.length, s0 = C.shots.length;
    const g0 = S(t.id).prog, t0 = R.clock;
    const seq = [{ dt: 0, v: spd(o), g: S(t.id).prog, stun: 0, pos: S(t.id).pos, range: dist(me(), o) }];
    let fired = 0;
    for (let i = 0; i < 4; i++) {
      if (fire) { const sc = C.screenOfTank(t.id); if (sc && !sc.behind) { C.fireAt(t.id); fired++; } }
      await sleep(1200);
      seq.push({ dt: +((R.clock - t0) / 1000).toFixed(2), v: spd(o), g: S(t.id).prog, stun: Math.max(0, Math.round((o.state.stunUntil || 0) - R.clock)), pos: S(t.id).pos, range: dist(me(), o) });
    }
    for (let i = 0; i < 3; i++) {
      await sleep(1200);
      seq.push({ dt: +((R.clock - t0) / 1000).toFixed(2), v: spd(o), g: S(t.id).prog, stun: Math.max(0, Math.round((o.state.stunUntil || 0) - R.clock)), pos: S(t.id).pos, range: dist(me(), o) });
    }
    return { mode: fire ? "FIRED" : "CONTROL", tgt: t.name, rangeAtStart: t.d, fired,
      hitsOnTarget: C.hits.slice(h0).filter((x) => x.id === t.id).length,
      shellsSeen: C.shots.length - s0, sec: +((R.clock - t0) / 1000).toFixed(1),
      victimMetres: S(t.id).prog - g0, victimRate: +((S(t.id).prog - g0) / ((R.clock - t0) / 1000)).toFixed(2),
      myRate: +((S("o-3").prog - (g0 - (S("o-3").prog - S(t.id).prog))) / ((R.clock - t0) / 1000)).toFixed(2),
      seq };
  };
  const fired = await run(true);
  const ctrl = await run(false);
  return { fired, ctrl };
};
"gun3 ready";
