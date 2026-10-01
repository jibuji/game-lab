// p23-look.js — scouting helper: stand the player's tank somewhere and face it, then hold still.
//   ({x, z, yaw, gully}) => string
// Used only to look at a corner of the world from close range while hunting for the blank slabs.
((q) => {
  const g = window.__tankRally;
  if (!g) return "no game";
  const down = new Set();
  for (const k of [...down]) dispatchEvent(new KeyboardEvent("keyup", { key: k, bubbles: true }));
  const me = [...g.runtime.objects.values()].find((o) => o.controller);
  if (!me) return "no controlled object";
  if (q.x !== undefined) {
    me.feetPosition.x = q.x;
    me.feetPosition.z = q.z;
    me.feetPosition.y = g.runtime.terrainHeightAt(q.x, q.z);
    me.velocity.x = 0; me.velocity.z = 0; me.velocity.y = 0;
  }
  if (q.yaw !== undefined) me.rotation.yaw = (q.yaw * Math.PI) / 180;
  return `placed at ${me.feetPosition.x.toFixed(1)},${me.feetPosition.z.toFixed(1)} yaw ${q.yaw}`;
})