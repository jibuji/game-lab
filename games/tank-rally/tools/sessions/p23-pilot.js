// p23-pilot.js — an autopilot for the running game, for scouting and for the drive-past proof.
// It steers with pure pursuit against the game's OWN track module (scripts/lib/race-track.js), so it
// follows the real centreline and the real direction rather than a hand-copied list of points, and it
// holds the throttle on unless the heading error is genuinely large. Dispatches the same window
// keydown/keyup the harness's `hold` would, so the tank is driven through the ordinary input path.
(async () => {
  const { trackProgress } = await import("/scripts/lib/race-track.js");
  const down = new Set();
  const key = (k, on) => {
    if (on && !down.has(k)) { down.add(k); dispatchEvent(new KeyboardEvent("keydown", { key: k, bubbles: true })); }
    if (!on && down.has(k)) { down.delete(k); dispatchEvent(new KeyboardEvent("keyup", { key: k, bubbles: true })); }
  };
  const wrap = (a) => { while (a > 180) a -= 360; while (a < -180) a += 360; return a; };
  let stuck = 0, lastT = performance.now(), steer = 0, off = false, offX = null;
  window.__pilot = {
    off: () => { for (const k of [...down]) key(k, false); off = true; },
    to: (x, z) => { offX = { x, z }; },
    clear: () => { offX = null; },
  };
  const loop = () => {
    const g = window.__tankRally;
    if (!g || off) { requestAnimationFrame(loop); return; }
    const me = [...g.runtime.objects.values()].find((o) => o.controller);
    if (me) {
      const p = me.feetPosition, yaw = ((me.rotation?.yaw ?? 0) * 180) / Math.PI;
      const sp = Math.hypot(me.velocity?.x ?? 0, me.velocity?.z ?? 0);
      let aim = null;
      if (offX) aim = { x: offX.x, z: offX.z };
      if (!aim) {
        const n = trackProgress(p);
        const L = 11 + sp * 0.95;
        aim = { x: p.x + n.tx * L, z: p.z + n.tz * L };
        const n2 = trackProgress(aim);                 // follow the curve, not the chord
        aim = { x: p.x + n2.tx * L * 0.7 + n.tx * L * 0.3, z: p.z + n2.tz * L * 0.7 + n.tz * L * 0.3 };
      }
      const want = (Math.atan2(-(aim.x - p.x), -(aim.z - p.z)) * 180) / Math.PI;
      const err = wrap(want - yaw);
      // A wide hysteresis band: a tank that is turning hard bleeds all its speed, and a narrow band makes
      // it saw. Let go once the heading is nearly right, and only take the wheel back when it drifts.
      if (steer > 0 && err < 6) steer = 0;
      if (steer < 0 && err > -6) steer = 0;
      if (steer === 0 && err > 14) steer = 1;
      if (steer === 0 && err < -14) steer = -1;
      const now = performance.now(), dt = Math.min(0.2, (now - lastT) / 1000); lastT = now;
      if (sp < 1) stuck += dt; else stuck = 0;
      if (stuck > 3.5) { dispatchEvent(new KeyboardEvent("keydown", { key: "r" })); dispatchEvent(new KeyboardEvent("keyup", { key: "r" })); stuck = 0; }
      key("w", Math.abs(err) < 70 && sp < 19);
      key("a", steer > 0);
      key("d", steer < 0);
    }
    requestAnimationFrame(loop);
  };
  requestAnimationFrame(loop);
  return "pilot installed (race-track pure pursuit)";
})()