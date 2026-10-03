// p8-final.mjs — the frame's real cost, measured with the composer out of the way.
//
// info.render.calls is useless with a post chain installed: the composer's final fullscreen quad resets
// the counter every frame, so whatever it reads is 1 or 2 and tells you nothing. This draws the scene
// straight to the canvas and reads the counter off that.
const DRAW = `(async () => {
  const g = window.__tankRally; if (!g) return { booted: false };
  const r = g.renderer;
  r.renderer.info.autoReset = false;
  r.renderer.info.reset();
  r.renderer.render(r.scene, r.camera);
  const info = r.renderer.info.render;
  let groups = 0, meshes = 0;
  for (const [id, m] of r.meshes) {
    m.traverse((o) => { if (o.isMesh) { groups += (o.geometry?.groups?.length || (o.material ? 1 : 0)); meshes++; } });
  }
  let terrainChunks = 0, terrainTris = 0;
  if (r.terrain) for (const c of r.terrain.children) { terrainChunks++; terrainTris += (c.geometry?.index?.count ?? 0) / 3; }
  r.renderer.info.autoReset = true;
  return {
    drawCalls: info.calls, triangles: info.triangles,
    drawGroups: groups, meshes, terrainChunks, terrainTris: Math.round(terrainTris),
    programs: r.renderer.info.programs?.length ?? null,
    skyDome: !!r.skyDome,
  };
})()`;

const FPS = `(async () => {
  let n = 0; const t0 = performance.now();
  await new Promise((res) => { const f = () => { n++; if (performance.now() - t0 < 3000) requestAnimationFrame(f); else res(); }; requestAnimationFrame(f); });
  return +(n / ((performance.now() - t0) / 1000)).toFixed(1);
})()`;

const out = [
  { do: "tap", key: "h" },
  { do: "wait", ms: 2500 },
  { do: "eval", js: DRAW },
  { do: "eval", js: FPS },
  { do: "hold", key: "w", ms: 4000 },
  { do: "eval", js: FPS },
];
console.log(JSON.stringify(out, null, 2));