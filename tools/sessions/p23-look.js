// p23-look.js — scouting helper: stand the player's tank somewhere, face it at a target, roll it.
//   ({x, z, yaw}) | ({x, z, look:[tx,tz]}) | (+ sp: m/s to roll at, along the heading)
// Used to look at a corner of the world from close range, and to set a tank up on the racing line
// before it is DRIVEN with real held keys.
((q) => {
  const g = window.__tankRally;
  if (!g) return "no game";
  const me = [...g.runtime.objects.values()].find((o) => o.controller);
  if (!me) return "no controlled object";
  if (q.x !== undefined) {
    me.feetPosition.x = q.x;
    me.feetPosition.z = q.z;
    me.feetPosition.y = g.runtime.terrainHeightAt(q.x, q.z);
    me.velocity.x = 0; me.velocity.z = 0; me.velocity.y = 0;
  }
  const want = q.look
    ? (Math.atan2(-(q.look[0] - me.feetPosition.x), -(q.look[1] - me.feetPosition.z)) * 180) / Math.PI
    : q.yaw;
  if (want !== undefined) me.rotation.yaw = (want * Math.PI) / 180;
  if (q.sp) {   // roll along the heading, so a driven run starts at racing speed instead of from rest
    const f = { x: -Math.sin(me.rotation.yaw), z: -Math.cos(me.rotation.yaw) };
    me.velocity.x = f.x * q.sp; me.velocity.z = f.z * q.sp; me.velocity.y = 0;
  }
  const cam = g.renderer.camera.position;
  const fx = me.feetPosition.x - cam.x, fz = me.feetPosition.z - cam.z;
  const L = Math.hypot(fx, fz) || 1;
  return { at: [+me.feetPosition.x.toFixed(1), +me.feetPosition.z.toFixed(1)],
    yaw: want === undefined ? null : +want.toFixed(1),
    cam: [+cam.x.toFixed(1), +cam.y.toFixed(1), +cam.z.toFixed(1)],
    viewDir: [+(fx / L).toFixed(2), +(fz / L).toFixed(2)] };
})