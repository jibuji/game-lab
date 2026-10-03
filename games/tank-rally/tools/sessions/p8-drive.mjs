// p8-drive.mjs — build tools/sessions/p8.json: a whole lap of the circuit, driven by a bot that holds W
// and steers to the centreline, photographed every few seconds. The harness can only press keys, so the bot
// is injected into the page and dispatches the same keyboard events a player would.
import { writeFileSync } from "node:fs";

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
      set("w", true);
      set("a", d < -0.04);
      set("d", d > 0.04);
    }
    requestAnimationFrame(loop);
  };
  requestAnimationFrame(loop);
  return "bot on";
})()`;

const WHERE = `(() => {
  const g = window.__tankRally; const r = g.renderer;
  const t = [...g.runtime.objects.values()].find((o) => o.controller);
  const t2 = t ? { x: +t.feetPosition.x.toFixed(0), z: +t.feetPosition.z.toFixed(0), lap: t.state?.lap ?? null } : null;
  return JSON.stringify({ at: t2, cam: { x: +r.camera.position.x.toFixed(1), y: +r.camera.position.y.toFixed(1), z: +r.camera.position.z.toFixed(1) } });
})()`;

const MEASURE = `(async () => {
  const g = window.__tankRally; const r = g.renderer;
  r.renderer.render(r.scene, r.camera);
  let n = 0; const t0 = performance.now();
  await new Promise((res) => { const f = () => { n++; if (performance.now() - t0 < 2500) requestAnimationFrame(f); else res(); }; requestAnimationFrame(f); });
  return { fps: +(n / ((performance.now() - t0) / 1000)).toFixed(1), calls: r.renderer.info.render.calls,
           triangles: r.renderer.info.render.triangles, drawGroups: r.drawGroups, materials: r.materialCache.size };
})()`;

const steps = [
  { do: "wait", ms: 1000 },
  { do: "tap", key: "h" },
  { do: "wait", ms: 700 },
  { do: "eval", js: BOT },
];
// lap of photographs: the grandstand is on the start straight, the gully cuts the east side, the town is
// on the way back down to the line.
const marks = process.argv[2] ? Number(process.argv[2]) : 18;
const gap = process.argv[3] ? Number(process.argv[3]) : 5000;
for (let k = 1; k <= marks; k++) {
  steps.push({ do: "wait", ms: gap });
  steps.push({ do: "eval", js: WHERE });
  steps.push({ do: "shot", name: `lap-${String(k).padStart(2, "0")}` });
}
steps.push({ do: "eval", js: MEASURE });
writeFileSync("tools/sessions/p8.json", JSON.stringify(steps, null, 1));
console.log(`tools/sessions/p8.json — ${marks} shots every ${gap} ms`);