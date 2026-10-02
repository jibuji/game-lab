// critB-gun2.js — the cannon, tested INSIDE its own range.
// The log shows the gun has a 90 m range at 70-85 m/s, so a shot from further out can never hit.
// This waits for a rival inside 80 m, fires, and reads the victim's speed and race gap before/after.
window.__GUN2 = async (rounds = 3) => {
  const C = window.__critB, R = window.__tankRally.runtime;
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const me = () => R.objects.get("o-3");
  const S = (id) => R.place.state.race.standings.find((s) => s.id === id);
  const spd = (o) => +Math.hypot(o.velocity.x, o.velocity.z).toFixed(2);
  const range = (a, b) => +Math.hypot(a.feetPosition.x - b.feetPosition.x, a.feetPosition.z - b.feetPosition.z).toFixed(1);
  const out = [];

  // 1. a CONTROL window: no firing at all, 6 s of a chosen victim's speed and progress rate.
  const control = async () => {
    const rc = R.place.state.race;
    const meS = S("o-3");
    const tgt = rc.standings.filter((s) => s.id !== "o-3").map((s) => ({ id: s.id, name: s.name }))
      .sort((a, b) => Math.abs(S(b.id).prog - meS.prog) - Math.abs(S(a.id).prog - meS.prog))[0];
    const t0 = R.clock, g0 = S(tgt.id).prog;
    const v = [];
    for (let i = 0; i < 30; i++) { await sleep(200); v.push(spd(R.objects.get(tgt.id))); }
    return { name: tgt.name, sec: +((R.clock - t0) / 1000).toFixed(1), metres: S(tgt.id).prog - g0, avgSpeed: +(v.reduce((a, b) => a + b, 0) / v.length).toFixed(2) };
  };
  out.push({ control: await control() });

  // 2. firing rounds, each only once the victim is inside 80 m.
  for (let k = 0; k < rounds; k++) {
    const rc = R.place.state.race;
    const meS = S("o-3");
    const cands = rc.standings.filter((s) => s.id !== "o-3").map((s) => ({ id: s.id, name: s.name, gap: S("o-3").prog - s.prog }))
      .sort((a, b) => Math.abs(a.gap) - Math.abs(b.gap));
    const tgt = cands[0];
    // wait until the tank is inside 80 m
    let waited = 0;
    while (range(me(), R.objects.get(tgt.id)) > 78 && waited < 40000) { await sleep(200); waited += 200; if (R.place.state.race.phase !== "racing") break; }
    const o = R.objects.get(tgt.id);
    if (!o) continue;
    const sc = C.screenOfTank(tgt.id);
    const h0 = C.hits.length, s0 = C.shots.length;
    const g0 = S(tgt.id).prog, t0 = R.clock;
    const seq = [{ dt: 0, v: spd(o), g: S(tgt.id).prog, stun: 0, pos: S(tgt.id).pos }];
    let fired = 0;
    for (let i = 0; i < 3; i++) {
      if (sc && !sc.behind) { C.fireAt(tgt.id); fired++; }
      await sleep(1250);
      seq.push({ dt: +((R.clock - t0) / 1000).toFixed(2), v: spd(o), g: S(tgt.id).prog, stun: Math.max(0, Math.round((o.state.stunUntil || 0) - R.clock)), pos: S(tgt.id).pos });
    }
    for (const dt of [2000, 3500]) {
      await sleep(1250);
      seq.push({ dt: +((R.clock - t0) / 1000).toFixed(2), v: spd(o), g: S(tgt.id).prog, stun: Math.max(0, Math.round((o.state.stunUntil || 0) - R.clock)), pos: S(tgt.id).pos });
    }
    out.push({ k, tgt: tgt.name, rangeAtFire: range(me(), o), onScreen: !!(sc && !sc.behind), fired,
      hitsOnTarget: C.hits.slice(h0).filter((x) => x.id === tgt.id).length,
      shells: C.shots.length - s0, seq,
      victimMetresInWindow: S(tgt.id).prog - g0, windowSec: +((R.clock - t0) / 1000).toFixed(1),
      myMetresInWindow: S("o-3").prog - (g0 - (S("o-3").prog - S(tgt.id).prog)) });
  }
  return out;
};
"gun2 ready";
