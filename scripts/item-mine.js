// A dropped mine (lib/items.js): arms after items.yml mine.arm, then the first tank inside mine.radius
// sets it off: tank:hit kind "mine" (tank.js throws it up and spins it), a big dirt blast and boom.
import I from "./lib/data/items.yml";
import { FX, SFX } from "./lib/items.js";
const last = {}; // each tank's last seen spot: a fast tank is caught on the line it drove, not only where it stands
function segDist(p, a, b) { const dx = b.x - a.x, dz = b.z - a.z, L2 = dx * dx + dz * dz, t = L2 > 0 ? Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.z - a.z) * dz) / L2)) : 0; return Math.hypot(p.x - (a.x + dx * t), p.z - (a.z + dz * t)); }
export function update(ctx) {
  const s = ctx.self.state; if (s.done) return;
  const p0 = ctx.self.feetPosition, near = ctx.query({ tags: ["tank"], radius: 25 }), armed = ctx.now() >= (s.armAt ?? 0);
  let t = null;
  for (const q of near) { const l = last[q.id] ?? q.feetPosition; if (armed && !t && segDist(p0, l, q.feetPosition) < I.mine.radius) t = q; last[q.id] = { x: q.feetPosition.x, z: q.feetPosition.z }; }
  if (!t) return;
  s.done = true;
  const p = ctx.self.feetPosition, dx = t.feetPosition.x - p.x, dz = t.feetPosition.z - p.z, L = Math.hypot(dx, dz) || 1;
  ctx.emit("tank:hit", { kind: "mine", from: s.ownerId, dir: { x: dx / L, z: dz / L } }, { to: t.id });
  const at = { x: p.x, y: p.y + 0.5, z: p.z };
  ctx.emit("fx", { position: at, script: FX.mineBoom });
  ctx.emit("playSound", { clip: SFX.mineBoom, position: at, volume: 1, maxDistance: 150 });
  ctx.emit("screenShake", { intensity: 0.4, duration: 0.4 }, { audience: { nearby: at, radius: 30 } });
  ctx.emit("decal", { position: p, normal: { x: 0, y: 1, z: 0 }, texture: "assets/textures/decal-scorch-mark-blast.png", size: 3.2, lifetime: 25 });
  const o = ctx.getObject(s.ownerId);
  if (o && o.id !== t.id) o.state.hitsLanded = (o.state.hitsLanded ?? 0) + 1;
  ctx.destroy(ctx.self.id);
}
