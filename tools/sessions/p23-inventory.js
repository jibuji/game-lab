(() => {
  const g = window.__tankRally, R = g.runtime, r = g.renderer;
  const out = [];
  for (const [id, three] of r.meshes) {
    const obj = R.objects.get(id);
    if (!obj) continue;
    three.updateMatrixWorld(true);
    let lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9], n = 0;
    three.traverse((o) => {
      if (!o.isMesh || !o.geometry) return;
      if (!o.geometry.boundingBox) o.geometry.computeBoundingBox();
      const b = o.geometry.boundingBox;
      for (let i = 0; i < 8; i++) {
        const v = [i & 1 ? b.max.x : b.min.x, i & 2 ? b.max.y : b.min.y, i & 4 ? b.max.z : b.min.z];
        const e = o.matrixWorld.elements;
        const x = e[0]*v[0] + e[4]*v[1] + e[8]*v[2] + e[12];
        const y = e[1]*v[0] + e[5]*v[1] + e[9]*v[2] + e[13];
        const z = e[2]*v[0] + e[6]*v[1] + e[10]*v[2] + e[14];
        lo = [Math.min(lo[0],x), Math.min(lo[1],y), Math.min(lo[2],z)];
        hi = [Math.max(hi[0],x), Math.max(hi[1],y), Math.max(hi[2],z)];
      }
      n++;
    });
    if (!n) continue;
    out.push({
      id,
      script: obj.primitive?.script ?? obj.primitive?.kind ?? "?",
      kind: obj.primitive?.params?.kind ?? null,
      lo: lo.map((v) => +v.toFixed(1)), hi: hi.map((v) => +v.toFixed(1)),
      meshes: n,
      phys: obj.physics === undefined ? "none" : (obj.physics === "static" ? "static" : "dyn"),
    });
  }
  return out;
})()