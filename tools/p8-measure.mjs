// p8-measure.mjs — my own draw-call + frame-time probe, run through tools/play.mjs's page.
// Not a session file: a single --eval payload handed to the page and printed as JSON.
const DRAW = `(async () => {
  const g = window.__tankRally; if (!g) return { booted: false };
  const r = g.renderer;
  // Draw the scene straight to the canvas, composer out of the way: the composer's final
  // fullscreen quad resets info every frame, so the probe's own figure is meaningless.
  r.renderer.render(r.scene, r.camera);
  const info = r.renderer.info.render;
  // per-script breakdown of draw groups
  const byScript = {}; let groups = 0; let meshes = 0;
  for (const obj of r.runtime.objects.values()) {
    const three = r.meshes.get(obj.id); if (!three) continue;
    const key = obj.primitive?.script ?? ("primitive:" + (obj.primitive?.kind ?? "?"));
    let n = 0;
    three.traverse((o) => { if (o.isMesh) { n += (o.geometry?.groups?.length || (o.material ? 1 : 0)); } });
    byScript[key] = (byScript[key] || 0) + n; groups += n; meshes++;
  }
  return { calls: info.calls, triangles: info.triangles, drawGroups: groups, meshes,
    render: (r.renderer.info.render.frame) | 0, memory: r.renderer.info.memory,
    top: Object.entries(byScript).sort((a,b)=>b[1]-a[1]).slice(0, 16) };
})()`;

const FPS = `(async () => {
  let n = 0; const t0 = performance.now();
  await new Promise((res) => { const f = () => { n++; if (performance.now() - t0 < 3000) requestAnimationFrame(f); else res(); }; requestAnimationFrame(f); });
  return { fps: +(n / ((performance.now() - t0) / 1000)).toFixed(1) };
})()`;

const args = process.argv.slice(2);
const out = [];
out.push({ do: "wait", ms: 1500 });
out.push({ do: "eval", js: DRAW });
out.push({ do: "eval", js: FPS });
console.log(JSON.stringify(out, null, 2));