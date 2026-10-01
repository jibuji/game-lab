// p18-driver.mjs — does the line-following bot actually keep the tank on the road at racing speed?
// Every other P18 measurement depends on it, and a bot that beaches itself proves nothing.
const BOT = `(() => {
  const g = window.__tankRally; if (!g) return "no game";
  const R = g.renderer;
  const held = new Set();
  const set = (k, on) => {
    if (on && !held.has(k)) { held.add(k); dispatchEvent(new KeyboardEvent("keydown", { key: k })); }
    else if (!on && held.has(k)) { held.delete(k); dispatchEvent(new KeyboardEvent("keyup", { key: k })); }
  };
  const hull = () => [...R.runtime.objects.values()].find((o) => o.controller);
  const spd = (o) => Math.hypot(o.velocity && o.velocity.x || 0, o.velocity && o.velocity.z || 0);
  window.__p18bot = { on: true, ready: false, path: null, L: null, hint: null, log: [] };
  import("/scripts/lib/racing-line.js").then((L) => {
    const B = window.__p18bot; if (!B) return;
    const pts = g.world.place.terrain.marks.circuit.points;
    const line = { step: 2, margin: 2.6, iterations: 400, relax: 0.5, curveSpan: 5, latAccel: 15, brake: 9 };
    B.L = L;
    B.path = L.buildPath(pts.map((a) => ({ x: a[0], z: a[1] })), true, 10, line, 30);
    B.ready = true;
  }).catch((e) => { if (window.__p18bot) window.__p18bot.ready = "line failed: " + e.message; });
  const loop = () => {
    const B = window.__p18bot; if (!B || !B.on) return;
    const t = hull();
    if (t && B.ready === true) {
      const f = t.feetPosition, v = spd(t);
      const pr = B.L.project(B.path, { x: f.x, z: f.z }, B.hint);
      B.hint = pr.i;
      const u = pr.i * B.path.DS;
      const look = B.L.sampleAt(B.path, u + 6 + Math.min(18, v * 0.55));
      const want = Math.atan2(-(look.x - f.x), -(look.z - f.z));
      let d = want - ((t.rotation && t.rotation.yaw) || 0) * Math.PI / 180;
      while (d > Math.PI) d -= 2 * Math.PI;
      while (d < -Math.PI) d += 2 * Math.PI;
      const cap = B.L.sampleAt(B.path, u + 4 + v * 0.55).cap;
      const off = Math.abs(pr.lat - B.path.off[pr.i]);
      const tooWide = off > 7.0;
      set("w", v < cap * 0.99 || tooWide);
      set("s", !tooWide && v > cap * 1.06);
      set("a", d > 0.03); set("d", d < -0.03);
      if (B.log.length < 4000) B.log.push({ sp: +v.toFixed(1), off: +off.toFixed(1), cap: +cap.toFixed(1) });
    }
    requestAnimationFrame(loop);
  };
  requestAnimationFrame(loop);
  return "bot on";
})()`;

const READ = (label) => `(() => {
  const B = window.__p18bot; if (!B) return "no bot";
  const l = B.log; B.log = [];
  const q = (a, p) => { const b = [...a].sort((x, y) => x - y); return b.length ? +b[Math.floor((b.length - 1) * p)].toFixed(1) : null; };
  const sp = l.map((v) => v.sp), off = l.map((v) => v.off);
  return { at: "${label}", ready: B.ready, frames: l.length,
    speed: { p05: q(sp, 0.05), med: q(sp, 0.5), p95: q(sp, 0.95), max: q(sp, 1) },
    kmh: { med: Math.round(q(sp, 0.5) * 3.6), p95: Math.round(q(sp, 0.95) * 3.6) },
    offLine: { p50: q(off, 0.5), p95: q(off, 0.95), max: q(off, 1) },
    over8m: l.filter((v) => v.off > 8).length, fast: l.filter((v) => v.sp > 18).length };
})()`;

const out = [
  { do: "eval", js: BOT },
  { do: "wait", ms: 12000 }, { do: "eval", js: READ("12s") },
  { do: "wait", ms: 18000 }, { do: "eval", js: READ("30s") }, { do: "shot", name: "d30" },
  { do: "wait", ms: 20000 }, { do: "eval", js: READ("50s") }, { do: "shot", name: "d50" },
  { do: "wait", ms: 20000 }, { do: "eval", js: READ("70s") }, { do: "shot", name: "d70" },
  { do: "probe" },
];
console.log(JSON.stringify(out, null, 2));
