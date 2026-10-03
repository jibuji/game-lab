// critB-gun.js — the cannon measurement, defined in the page once.
window.__GUN = async (rounds = 4) => {
  const C = window.__critB, R = window.__tankRally.runtime;
  const me = () => R.objects.get("o-3");
  const S = (id) => R.place.state.race.standings.find((s) => s.id === id);
  const spd = (o) => +Math.hypot(o.velocity.x, o.velocity.z).toFixed(2);
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const out = [];
  for (let k = 0; k < rounds; k++) {
    const rivals = R.place.state.race.standings
      .filter((s) => s.id !== "o-3")
      .map((s) => ({ id: s.id, name: s.name, gap: S("o-3").prog - s.prog }))
      .sort((a, b) => Math.abs(a.gap) - Math.abs(b.gap));
    const tgt = rivals[0];
    const o = R.objects.get(tgt.id);
    const sc = C.screenOfTank(tgt.id);
    const before = {
      tgtName: tgt.name, tgtSpd: spd(o), gapM: +tgt.gap.toFixed(1), tgtPos: S(tgt.id).pos,
      mySpd: spd(me()), myProg: S("o-3").prog, onScreen: !!(sc && !sc.behind), range: +(Math.hypot(o.feetPosition.x - me().feetPosition.x, o.feetPosition.z - me().feetPosition.z)).toFixed(1),
    };
    const s0 = C.shots.length, h0 = C.hits.length;
    let fired = 0;
    if (sc && !sc.behind) { for (let i = 0; i < 3; i++) { C.fireAt(tgt.id); fired++; await sleep(1400); } }
    const spawns = C.shots.length - s0;
    const seq = [];
    let acc = 0;
    for (const dt of [0, 1500, 3000]) {
      await sleep(Math.max(0, dt - acc)); acc = dt;
      const oo = R.objects.get(tgt.id);
      seq.push({
        tPlus: dt, tgtSpd: spd(oo), gapM: +(S("o-3").prog - S(tgt.id).prog).toFixed(1),
        stun: Math.max(0, Math.round((oo.state.stunUntil || 0) - R.clock)),
        tgtPos: S(tgt.id).pos, mySpd: spd(me()),
      });
    }
    out.push({ k, before, fired, shellsSpawned: spawns, hitsOnTarget: C.hits.length - h0, seq });
  }
  return out;
};
"gun ready";
