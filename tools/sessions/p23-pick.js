// p23-pick.js — a screen-space picker for the running game: what object is under these pixels?
// Used to identify the blank grey slab and the monolith instead of guessing from the picture.
((points) => {
  const g = window.__tankRally, R = g.runtime, r = g.renderer;
  const cam = r.camera;
  cam.updateMatrixWorld(true);
  const W = cam.matrixWorld.elements;
  const out = [];
  // The ray is built from the camera's own basis and its fov rather than from the projection matrix:
  // that is the same ray, and it does not depend on how this build happens to fill projectionMatrix.
  const tanV = Math.tan((cam.fov * Math.PI) / 360), tanH = tanV * cam.aspect;
  const fwd = [-W[8], -W[9], -W[10]], right = [W[0], W[1], W[2]], up = [W[4], W[5], W[6]];
  const org = [W[12], W[13], W[14]];
  for (const p of points) {
    const nx = (p.x / window.innerWidth) * 2 - 1, ny = -(p.y / window.innerHeight) * 2 + 1;
    const o = org;
    const d = [fwd[0] + right[0] * nx * tanH + up[0] * ny * tanV,
               fwd[1] + right[1] * nx * tanH + up[1] * ny * tanV,
               fwd[2] + right[2] * nx * tanH + up[2] * ny * tanV];
    const L = Math.hypot(...d); d[0] /= L; d[1] /= L; d[2] /= L;
    let best = 1e9, hit = null;
    for (const [id, three] of r.meshes) {
      const obj = R.objects.get(id);
      if (!obj || (obj.tags ?? []).includes("tank")) continue;
      if (!three.visible) continue;
      three.updateMatrixWorld(true);
      three.traverse((m) => {
        if (!m.isMesh || !m.geometry || m.visible === false) return;
        const pos = m.geometry.attributes?.position; if (!pos) return;
        const idx = m.geometry.index;
        const n = idx ? idx.count : pos.count;
        const E = m.matrixWorld.elements;
        const P = new Float64Array((n) * 3);
        for (let i = 0; i < n; i++) {
          const k = idx ? idx.getX(i) : i;
          const x = pos.getX(k), y = pos.getY(k), z = pos.getZ(k);
          P[i * 3] = E[0] * x + E[4] * y + E[8] * z + E[12];
          P[i * 3 + 1] = E[1] * x + E[5] * y + E[9] * z + E[13];
          P[i * 3 + 2] = E[2] * x + E[6] * y + E[10] * z + E[14];
        }
        for (let ti = 0; ti + 2 < n; ti += 3) {
          const ax = P[ti * 3], ay = P[ti * 3 + 1], az = P[ti * 3 + 2];
          const e1 = [P[ti * 3 + 3] - ax, P[ti * 3 + 4] - ay, P[ti * 3 + 5] - az];
          const e2 = [P[ti * 3 + 6] - ax, P[ti * 3 + 7] - ay, P[ti * 3 + 8] - az];
          const h = [d[1] * e2[2] - d[2] * e2[1], d[2] * e2[0] - d[0] * e2[2], d[0] * e2[1] - d[1] * e2[0]];
          const det = e1[0] * h[0] + e1[1] * h[1] + e1[2] * h[2];
          if (Math.abs(det) < 1e-12) continue;
          const f = 1 / det, sv = [o[0] - ax, o[1] - ay, o[2] - az];
          const u = f * (sv[0] * h[0] + sv[1] * h[1] + sv[2] * h[2]);
          if (u < 0 || u > 1) continue;
          const q = [sv[1] * e1[2] - sv[2] * e1[1], sv[2] * e1[0] - sv[0] * e1[2], sv[0] * e1[1] - sv[1] * e1[0]];
          const v = f * (d[0] * q[0] + d[1] * q[1] + d[2] * q[2]);
          if (v < 0 || u + v > 1) continue;
          const t = f * (e2[0] * q[0] + e2[1] * q[1] + e2[2] * q[2]);
          if (t < 1.5 || t > 900) continue;
          if (t < best) { best = t; hit = { id, obj, point: [o[0] + d[0] * t, o[1] + d[1] * t, o[2] + d[2] * t] }; }
        }
      });
    }
    out.push({ px: p, hit: hit ? { id: hit.id, script: hit.obj.primitive?.script ?? hit.obj.primitive?.kind, kind: hit.obj.primitive?.params?.kind ?? null, dist: +best.toFixed(1), point: hit.point.map((v) => +v.toFixed(1)), tags: hit.obj.tags } : null });
  }
  return { cam: [W[12], W[13], W[14]].map((v) => +v.toFixed(1)), out };
})