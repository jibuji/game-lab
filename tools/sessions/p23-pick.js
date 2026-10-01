// p23-pick.js — a screen-space picker for the running game: what object is under these pixels?
// Used to identify the blank grey slab and the monolith instead of guessing from the picture.
((points) => {
  const g = window.__tankRally, R = g.runtime, r = g.renderer;
  const cam = r.camera;
  cam.updateMatrixWorld(true);
  const vi = cam.matrixWorldInverse.elements, pr = cam.projectionMatrix.elements;
  const mul = (m, v) => [
    m[0] * v[0] + m[4] * v[1] + m[8] * v[2] + m[12] * v[3],
    m[1] * v[0] + m[5] * v[1] + m[9] * v[2] + m[13] * v[3],
    m[2] * v[0] + m[6] * v[1] + m[10] * v[2] + m[14] * v[3],
    m[3] * v[0] + m[7] * v[1] + m[11] * v[2] + m[15] * v[3]];
  const W = cam.matrixWorld.elements;
  const out = [];
  for (const p of points) {
    const nx = (p.x / window.innerWidth) * 2 - 1, ny = -(p.y / window.innerHeight) * 2 + 1;
    const a = mul(pr, [nx, ny, -1, 1]), b = mul(pr, [nx, ny, 1, 1]);
    const A = mul(W, [a[0] / a[3], a[1] / a[3], a[2] / a[3], 1]);
    const B = mul(W, [b[0] / b[3], b[1] / b[3], b[2] / b[3], 1]);
    const o = [W[12], W[13], W[14]];
    const d = [B[0] - A[0], B[1] - A[1], B[2] - A[2]];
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
        for (let t = 0; t + 2 < n; t += 3) {
          const ax = P[t * 3], ay = P[t * 3 + 1], az = P[t * 3 + 2];
          const e1 = [P[t * 3 + 3] - ax, P[t * 3 + 4] - ay, P[t * 3 + 5] - az];
          const e2 = [P[t * 3 + 6] - ax, P[t * 3 + 7] - ay, P[t * 3 + 8] - az];
          const h = [d[1] * e2[2] - d[2] * e2[1], d[2] * e2[0] - d[0] * e2[2], d[0] * e2[1] - d[1] * e2[0]];
          const det = e1[0] * h[0] + e1[1] * h[1] + e1[2] * h[2];
          if (Math.abs(det) < 1e-12) continue;
          const f = 1 / det, sv = [o[0] - ax, o[1] - ay, o[2] - az];
          const u = f * (sv[0] * h[0] + sv[1] * h[1] + sv[2] * h[2]);
          if (u < 0 || u > 1) continue;
          const q = [sv[1] * e1[2] - sv[2] * e1[1], sv[2] * e1[0] - sv[0] * e1[2], sv[0] * e1[1] - sv[1] * e1[0]];
          const v = f * (d[0] * q[0] + d[1] * q[1] + d[2] * q[2]);
          if (v < 0 || u + v > 1) continue;
          const w = 1 - u - v;
          const dist = w * (e1[0] * d[0] + e1[1] * d[1] + e1[2] * d[2]);
          const dd = -w * (e2[0] * d[0] + e2[1] * d[1] + e2[2] * d[2]);
          if (dist < 1e-4 || dd > -1e-4) continue;
          if (dist < best) { best = dist; hit = { id, obj, point: [o[0] + d[0] * dist, o[1] + d[1] * dist, o[2] + d[2] * dist] }; }
        }
      });
    }
    out.push({ px: p, hit: hit ? { id: hit.id, script: hit.obj.primitive?.script ?? hit.obj.primitive?.kind, kind: hit.obj.primitive?.params?.kind ?? null, dist: +best.toFixed(1), point: hit.point.map((v) => +v.toFixed(1)), tags: hit.obj.tags } : null });
  }
  return { cam: [W[12], W[13], W[14]].map((v) => +v.toFixed(1)), out };
})