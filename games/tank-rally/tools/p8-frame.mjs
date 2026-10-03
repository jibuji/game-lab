// p8-frame.mjs — the framing numbers, measured rather than eyeballed.
//
// The parent's ask: what fraction of the viewport height does the hull occupy, and where does the aim
// point sit? camera.yml asks for dist 9.0, height 3.6, aheadM 12, aimY 1.8, fov0 64.
//
// The hull is projected the honest way: every vertex of the player's own geometry, through the live
// camera, into viewport fractions. The aim point is the rig's own lookAt target. Both are reported at
// rest and at full throttle, because the lens widens with speed and that moves everything.
const FRAMING = `(() => {
  const g = window.__tankRally, R = g.renderer;
  const t = [...R.runtime.objects.values()].find((o) => o.controller);
  const cam = R.camera;
  cam.updateMatrixWorld();
  const scr = (x, y, z) => { const s = R.worldToScreen({ x, y, z }); return s && s.onScreen ? s : null; };
  // every vertex of the player's own geometry, through the camera the frame was drawn with
  const pts = [];
  let bad = 0;
  const three = R.meshes.get(t.id);
  three.updateMatrixWorld(true);
  three.traverse((o) => {
    if (!o.isMesh || !o.geometry?.attributes?.position) return;
    const p = o.geometry.attributes.position.array;
    const wm = o.matrixWorld.elements;
    for (let i = 0; i < p.length; i += 3) {
      const x = p[i], y = p[i+1], z = p[i+2];
      const wx = wm[0]*x + wm[4]*y + wm[8]*z + wm[12];
      const wy = wm[1]*x + wm[5]*y + wm[9]*z + wm[13];
      const wz = wm[2]*x + wm[6]*y + wm[10]*z + wm[14];
      if (!Number.isFinite(wx + wy + wz)) { bad++; continue; }
      const s = scr(wx, wy, wz);
      if (!s) continue;
      pts.push({ x: s.x, y: s.y, wy });
    }
  });
  const bbox = (arr) => {
    if (!arr.length) return null;
    let a = 1e9, b = -1e9, l = 1e9, r = -1e9;
    for (const v of arr) { if (v.y < a) a = v.y; if (v.y > b) b = v.y; if (v.x < l) l = v.x; if (v.x > r) r = v.x; }
    return { topPct: +(a * 100).toFixed(1), bottomPct: +(b * 100).toFixed(1),
             heightPct: +((b - a) * 100).toFixed(1), widthPct: +((r - l) * 100).toFixed(1),
             leftPct: +(l * 100).toFixed(1), rightPct: +(r * 100).toFixed(1) };
  };
  // The antenna is a 2 m mast and would otherwise be reported as "the tank". Drop the top eighth of the
  // hull's own vertical extent and measure what is left: the body a player actually reads the shape of.
  const ys = pts.map((p) => p.wy).sort((a, b) => a - b);
  const cut = ys.length ? ys[Math.floor(ys.length * 0.875)] : 0;
  const body = pts.filter((p) => p.wy <= cut);
  // the horizon: a point at the eye's own height, out along the view but inside the far plane
  const dir = new (cam.position.constructor)(0, 0, -1).applyQuaternion(cam.quaternion);
  const horizon = scr(cam.position.x + dir.x * 300, cam.position.y, cam.position.z + dir.z * 300);
  const camObj = g.camId ? g.runtime.objects.get(g.camId) : null;
  const la = camObj?.rotation?.lookAt ?? null;
  const aim = la ? R.worldToScreen(la) : null;
  const f = t.feetPosition;
  return {
    speed: +Math.hypot(t.velocity?.x ?? 0, t.velocity?.z ?? 0).toFixed(1),
    fov: +cam.fov.toFixed(1),
    eyeToHull: +Math.hypot(cam.position.x - f.x, cam.position.y - f.y, cam.position.z - f.z).toFixed(2),
    visibleVerts: pts.length, offScreenOrBad: bad,
    fullHull: bbox(pts),
    bodyNoAntenna: bbox(body),
    horizonY: horizon ? +(horizon.y * 100).toFixed(1) : null,
    aimPoint: aim ? { yPct: +(aim.y * 100).toFixed(1), xPct: +(aim.x * 100).toFixed(1) } : null,
  };
})()`;

const out = [
  { do: "tap", key: "h" },
  { do: "wait", ms: 4000 },
  { do: "eval", js: FRAMING },
  { do: "hold", key: "w", ms: 5000 },
  { do: "eval", js: FRAMING },
  { do: "shot", name: "frame-at-speed" },
];
console.log(JSON.stringify(out, null, 2));