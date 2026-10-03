// critB-turbo.js — what does the turbo meter actually do, and what does holding it cost?
window.__TURBO = async (label) => {
  const C = window.__critB, R = window.__tankRally.runtime;
  const me = () => R.objects.get("o-3");
  const spd = (o) => +Math.hypot(o.velocity.x, o.velocity.z).toFixed(2);
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const press = (k, d) => window.dispatchEvent(new KeyboardEvent(d ? "keydown" : "keyup", { key: k, code: k, bubbles: true }));
  const out = { label, phases: {} };
  // A: the pilot drives, turbo switch OFF, and we only watch the meter refill.
  C.useTurbo = false;
  const a = [];
  for (let i = 0; i < 50; i++) { await sleep(100); a.push({ t: +(i * 0.1).toFixed(1), turbo: +me().state.turbo.toFixed(3), spd: spd(me()), sh: (me().state.boostUntil || 0) > R.clock ? 1 : 0 }); }
  out.phases.regen = { from: a[0].turbo, to: a[a.length - 1].turbo, sec: 5, peakSpd: Math.max(...a.map((r) => r.spd)), avgSpd: +(a.reduce((s, r) => s + r.spd, 0) / a.length).toFixed(2) };
  // B: hold SHIFT for 5 s by hand and watch the meter drain and the speed rise.
  press("shift", true);
  const b = [];
  for (let i = 0; i < 50; i++) { await sleep(100); b.push({ t: +(i * 0.1).toFixed(1), turbo: +me().state.turbo.toFixed(3), spd: spd(me()), sh: (me().state.boostUntil || 0) > R.clock ? 1 : 0 }); }
  press("shift", false);
  out.phases.boost = { from: b[0].turbo, to: b[b.length - 1].turbo, sec: 5, peakSpd: Math.max(...b.map((r) => r.spd)), avgSpd: +(b.reduce((s, r) => s + r.spd, 0) / b.length).toFixed(2), trace: b.filter((_, i) => i % 5 === 0) };
  // C: hands off the throttle entirely and let it refill.
  C.stop();
  press("w", false);
  const c = [];
  for (let i = 0; i < 100; i++) { await sleep(100); c.push({ t: +(i * 0.1).toFixed(1), turbo: +me().state.turbo.toFixed(3), spd: spd(me()) }); }
  out.phases.idle = { from: c[0].turbo, to: c[c.length - 1].turbo, sec: 10, trace: c.filter((_, i) => i % 10 === 0) };
  C.start({ skill: 1 });
  return out;
};
"turbo ready";
