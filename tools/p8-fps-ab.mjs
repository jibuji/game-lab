// p8-fps-ab.mjs — a real before/after for the frame rate, in one page, on one machine.
//
// The merge in BuildCtx.toGeometry() happens at BUILD time, so a page that loaded the new renderer cannot
// show the old frame rate. This patches the old toGeometry() back onto the prototype, rebuilds every mesh
// in the running world with it, and measures — then restores the new one and measures again. Same page,
// same second, same machines, no rebuild of the bundle between the two numbers.
//
//   old toGeometry = HEAD's: one draw group per material CHANGE, in drawing order.
//   new toGeometry = the merge: the index buffer is rewritten in material order, one run per recipe.
const FPS = (ms) => `(async () => {
  let n = 0; const t0 = performance.now();
  await new Promise((res) => { const f = () => { n++; if (performance.now() - t0 < ${ms}) requestAnimationFrame(f); else res(); }; requestAnimationFrame(f); });
  return +(n / ((performance.now() - t0) / 1000)).toFixed(1);
})()`;

const REBUILD = `(async () => {
  const R = window.__tankRally.renderer;
  for (const obj of [...R.runtime.objects.values()]) { R.removeObject(obj); }
  for (const obj of [...R.runtime.objects.values()]) { await R.ensureMesh(obj); }
  let groups = 0;
  for (const [, g] of R.meshes) g.traverse((o) => { if (o.isMesh) groups += (o.geometry?.groups?.length || (o.material ? 1 : 0)); });
  return { meshes: R.meshes.size, groups };
})()`;

// three.js is not importable by bare name from the page (Vite rewrites the specifier), so the two classes
// the old builder needs are lifted off a geometry the renderer has already made.
const PATCH_OLD = `(async () => {
  const M = await import('/runtime/engine/renderer.js');
  const sample = window.__tankRally.renderer.terrain.children[0].geometry;
  const BufferGeometry = sample.constructor;
  const Float32BufferAttribute = sample.attributes.position.constructor;
  const B = M.BuildCtx.prototype;
  window.__p8NewToGeo = window.__p8NewToGeo ?? B.toGeometry;
  B.toGeometry = function () {
    this._flushGroup();
    const g = new BufferGeometry();
    g.setAttribute("position", new Float32BufferAttribute(this.positions, 3));
    g.setAttribute("normal", new Float32BufferAttribute(this.normals, 3));
    g.setAttribute("uv", new Float32BufferAttribute(this.uvs, 2));
    g.setIndex(this.indices);
    g.clearGroups();
    this.groups.forEach((gr, i) => g.addGroup(gr.start, gr.count, i));
    g.computeBoundingSphere();
    return g;
  };
  return "old toGeometry installed";
})()`;

const PATCH_NEW = `(async () => {
  const M = await import('/runtime/engine/renderer.js');
  if (window.__p8NewToGeo) M.BuildCtx.prototype.toGeometry = window.__p8NewToGeo;
  return "merged toGeometry restored";
})()`;

const out = [
  { do: "wait", ms: 1500 },
  { do: "eval", js: `(async()=>{const R=window.__tankRally.renderer;let g=0;for(const [,x] of R.meshes)x.traverse(o=>{if(o.isMesh)g+=(o.geometry?.groups?.length||(o.material?1:0));});return{when:"merged",groups:g,meshes:R.meshes.size};})()` },
  { do: "eval", js: FPS(2500) },
  { do: "eval", js: PATCH_OLD },
  { do: "eval", js: REBUILD },
  { do: "eval", js: FPS(2500) },
  { do: "eval", js: PATCH_NEW },
  { do: "eval", js: REBUILD },
  { do: "eval", js: FPS(2500) },
];
console.log(JSON.stringify(out, null, 2));