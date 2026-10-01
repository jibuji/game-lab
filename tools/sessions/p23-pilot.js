(() => {
  const PTS = [[0,40],[0,-60],[20,-130],[80,-165],[150,-145],[185,-80],[165,-10],[115,20],[90,70],[130,120],[110,185],[40,205],[-30,175],[-55,110],[-25,70]];
  const down = new Set();
  const key = (k, on) => {
    if (on && !down.has(k)) { down.add(k); dispatchEvent(new KeyboardEvent("keydown", { key: k, bubbles: true })); }
    if (!on && down.has(k)) { down.delete(k); dispatchEvent(new KeyboardEvent("keyup", { key: k, bubbles: true })); }
  };
  const wrap = (a) => { while (a > 180) a -= 360; while (a < -180) a += 360; return a; };
  const N = 14, LINE = [];
  for (let i = 0; i < PTS.length; i++) {
    const a = PTS[i], b = PTS[(i + 1) % PTS.length];
    for (let s = 0; s < N; s++) LINE.push([a[0] + (b[0] - a[0]) * s / N, a[1] + (b[1] - a[1]) * s / N]);
  }
  let stuck = 0, lastT = performance.now();
  let off = false;
  window.__pilot = { off: () => { for (const k of [...down]) key(k, false); off = true; } };
  const loop = () => {
    const g = window.__tankRally;
    if (!g || off) { requestAnimationFrame(loop); return; }
    const me = [...g.runtime.objects.values()].find((o) => o.controller);
    if (me) {
      const p = me.feetPosition, yaw = ((me.rotation?.yaw ?? 0) * 180) / Math.PI;
      const sp = Math.hypot(me.velocity?.x ?? 0, me.velocity?.z ?? 0);
      let best = 0, bd = 1e9;
      for (let i = 0; i < LINE.length; i++) {
        const d = Math.hypot(LINE[i][0] - p.x, LINE[i][1] - p.z);
        if (d < bd) { bd = d; best = i; }
      }
      const look = Math.min(LINE.length - 1, best + 8 + Math.round(sp * 0.8));
      const t = LINE[look];
      const want = Math.atan2(-(t[0] - p.x), -(t[1] - p.z)) * 180 / Math.PI;
      const err = wrap(want - yaw);
      const now = performance.now(), dt = (now - lastT) / 1000; lastT = now;
      if (sp < 2.5) stuck += dt; else stuck = 0;
      if (stuck > 2.2) { dispatchEvent(new KeyboardEvent("keydown", { key: "r" })); dispatchEvent(new KeyboardEvent("keyup", { key: "r" })); stuck = 0; }
      key("w", Math.abs(err) < 26);
      key("a", err > 3);
      key("d", err < -3);
    }
    requestAnimationFrame(loop);
  };
  requestAnimationFrame(loop);
  return "pilot installed";
})()