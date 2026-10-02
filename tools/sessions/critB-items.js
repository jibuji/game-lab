// critB-items.js — fire each of the six items and read what the running game actually did.
window.__ITEMS = async () => {
  const C = window.__critB, R = window.__tankRally.runtime;
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const me = () => R.objects.get("o-3");
  const S = (id) => R.place.state.race.standings.find((s) => s.id === id);
  const spd = (o) => +Math.hypot(o.velocity.x, o.velocity.z).toFixed(2);
  const allObjs = () => [...R.objects.values()];
  const named = (re) => allObjs().filter((o) => re.test((o.tags ?? []).join(" ") + " " + (o.spec?.kind ?? "")) ).map((o) => o.id + "~" + (o.tags ?? []).join("/"));
  const out = [];
  const rivals = () => R.place.state.race.standings.filter((s) => s.id !== "o-3");

  for (const item of ["boost", "homing", "mine", "oil", "shield", "smoke"]) {
    const before = {
      item: me().state.item, speed: spd(me()),
      boost: +(me().state.boostUntil || 0), shield: +(me().state.shieldUntil || 0),
      objs: allObjs().length, rivalProg: rivals().map((s) => `${s.name.slice(0, 4)}:${s.pos}/${Math.round(s.prog)}`).join(" "),
    };
    C.give(item);
    const shots0 = C.shots.length, hits0 = C.hits.length;
    C.tap("e");
    const seq = [];
    let peak = 0;
    for (let i = 0; i < 10; i++) {
      await sleep(400);
      const m = me();
      peak = Math.max(peak, spd(m));
      seq.push({
        t: (i + 1) * 0.4, spd: spd(m), boost: Math.max(0, Math.round((m.state.boostUntil || 0) - R.clock)),
        shield: Math.max(0, Math.round((m.state.shieldUntil || 0) - R.clock)),
        item: m.state.item, stun: Math.max(0, Math.round((m.state.stunUntil || 0) - R.clock)),
      });
    }
    // 2 s later: did the world change, and did a rival feel it?
    await sleep(2000);
    const mid = {
      speed: spd(me()), peak, boostLeft: Math.max(0, Math.round((me().state.boostUntil || 0) - R.clock)),
      shieldLeft: Math.max(0, Math.round((me().state.shieldUntil || 0) - R.clock)), item: me().state.item,
      shellsSpawned: C.shots.length - shots0, hitsAny: C.hits.length - hits0,
      newObjects: allObjs().length - before.objs,
      newKinds: named(/(mine|oil|smoke|shell|homing|fire)/).slice(0, 14),
      rivalProg: rivals().map((s) => `${s.name.slice(0, 4)}:${s.pos}/${Math.round(s.prog)}`).join(" "),
      rivalStunned: rivals().filter((s) => (R.objects.get(s.id).state.stunUntil || 0) > R.clock).map((s) => s.name),
    };
    out.push({ item, before, seq, mid });
    await sleep(1500);
  }
  return out;
};
"items ready";
