// p8-shots.mjs — drive the circuit and photograph it, while sampling the chase camera every frame.
//
// The sampler is the point: the occlusion rig keeps its distance in a module-private bag, so the only
// honest way to see whether it is firing is to watch the actual eye-to-hull distance. camera.yml asks for
// dist: 9.0; anything materially under that is the rig giving way to something in the sightline.
const BOT = `(() => {
  const g = window.__tankRally;
  if (!g) return "no game";
  if (window.__p8bot) return "already on";
  window.__p8bot = true;
  const pts = g.world.place.terrain.marks.circuit.points;
  const held = new Set();
  const set = (k, on) => {
    if (on && !held.has(k)) { held.add(k); dispatchEvent(new KeyboardEvent("keydown", { key: k })); }
    else if (!on && held.has(k)) { held.delete(k); dispatchEvent(new KeyboardEvent("keyup", { key: k })); }
  };
  let i = 0;
  const loop = () => {
    const t = [...g.runtime.objects.values()].find((o) => o.controller);
    if (t) {
      const f = t.feetPosition;
      while (i < pts.length && Math.hypot(f.x - pts[i][0], f.z - pts[i][1]) < 13) i++;
      const tgt = pts[i % pts.length];
      const want = Math.atan2(-(tgt[0] - f.x), -(tgt[1] - f.z));
      let d = want - (t.rotation.yaw * Math.PI) / 180;
      while (d > Math.PI) d -= 2 * Math.PI;
      while (d < -Math.PI) d += 2 * Math.PI;
      set("w", true); set("a", d < -0.04); set("d", d > 0.04);
    }
    requestAnimationFrame(loop);
  };
  requestAnimationFrame(loop);
  return "bot on";
})()`;

// every frame: how far the eye actually is from the hull, and how high above it.
// It re-arms itself: a concurrent agent's edit reloads the page mid-run and takes window.__p8s with it.
const SAMPLER = `(() => {
  const g = window.__tankRally;
  if (!g) return "no game";
  if (!window.__p8s) window.__p8s = [];
  window.__p8armed = true;
  const loop = () => {
    if (!window.__p8armed) return;
    const gg = window.__tankRally;
    const t = gg && [...gg.runtime.objects.values()].find((o) => o.controller);
    if (t) {
      const c = gg.renderer.camera.position, f = t.feetPosition;
      const s = window.__p8s;
      s.push({
        d: +Math.hypot(c.x - f.x, c.z - f.z).toFixed(2),
        h: +(c.y - f.y).toFixed(2),
        x: +f.x.toFixed(0), z: +f.z.toFixed(0),
        sp: +Math.hypot(t.velocity?.x ?? 0, t.velocity?.z ?? 0).toFixed(1),
      });
      if (s.length > 4000) s.shift();
    }
    requestAnimationFrame(loop);
  };
  if (!window.__p8loop) { window.__p8loop = true; requestAnimationFrame(loop); }
  return "sampler on";
})()`;

const REPORT = `(() => {
  const s = window.__p8s ?? [];
  if (!s.length) return "no samples";
  const moving = s.filter((v) => v.sp > 4);
  const ds = moving.map((v) => v.d), hs = moving.map((v) => v.h);
  const q = (a, p) => { const b = [...a].sort((x, y) => x - y); return b[Math.floor((b.length - 1) * p)]; };
  const inRange = ds.filter((d) => d > 0 && d < 8.9).length;
  return {
    frames: s.length, moving: moving.length,
    dist: { min: q(ds, 0), p05: q(ds, 0.05), med: q(ds, 0.5), max: q(ds, 1) },
    height: { min: q(hs, 0), med: q(hs, 0.5), max: q(hs, 1) },
    framesGivingWay: inRange, pctGivingWay: +(100 * inRange / Math.max(1, ds.length)).toFixed(1),
    tightest: moving.filter((v) => v.d < 8.4).slice(0, 12),
  };
})()`;

const out = [
  { do: "wait", ms: 500 },
  { do: "tap", key: "h" },          // the card is open on first load and dims the whole frame
  { do: "wait", ms: 400 },
  { do: "eval", js: BOT },
  { do: "eval", js: SAMPLER },
  { do: "wait", ms: 6000 }, { do: "shot", name: "a-start" },
  { do: "wait", ms: 9000 }, { do: "eval", js: SAMPLER }, { do: "shot", name: "b-down-the-straight" },
  { do: "wait", ms: 9000 }, { do: "eval", js: SAMPLER }, { do: "shot", name: "c-first-corner" },
  { do: "wait", ms: 9000 }, { do: "eval", js: SAMPLER }, { do: "shot", name: "d-far-side" },
  { do: "wait", ms: 9000 }, { do: "eval", js: SAMPLER }, { do: "shot", name: "e-east" },
  { do: "wait", ms: 9000 }, { do: "eval", js: SAMPLER }, { do: "shot", name: "f-gully-approach" },
  { do: "wait", ms: 9000 }, { do: "eval", js: SAMPLER }, { do: "shot", name: "g-north" },
  { do: "wait", ms: 9000 }, { do: "eval", js: SAMPLER }, { do: "shot", name: "h-town" },
  { do: "wait", ms: 9000 }, { do: "eval", js: SAMPLER }, { do: "shot", name: "i-west" },
  { do: "wait", ms: 9000 }, { do: "eval", js: SAMPLER }, { do: "shot", name: "j-back-straight" },
  { do: "eval", js: REPORT },
];
console.log(JSON.stringify(out, null, 2));