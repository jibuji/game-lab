// The shield bubble (lib/items.js), a child of its tank: grows in, breathes, and pops when the tank's
// shieldUntil runs out or a hit spends it (tank.js zeroes shieldUntil when the shield absorbs one).
import { animate } from "builtin/tween";
import { FX, SFX } from "./lib/items.js";
export const updateSchedule = { every: 4 };
export function onSpawn(ctx) {
  const sc = ctx.self.scale;
  animate(ctx, ctx.self, { "scale.x": [sc.x * 0.3, sc.x], "scale.y": [sc.y * 0.3, sc.y], "scale.z": [sc.z * 0.3, sc.z] }, { duration: 0.35, easing: "easeOutCubic" });
  animate(ctx, ctx.self, { "material.opacity": [0.16, 0.3] }, { duration: 0.6, easing: "easeInOutSine", loop: true, direction: "alternate" });
}
export function update(ctx) {
  const pid = ctx.self.parent?.id ?? ctx.self.parent, tank = pid ? ctx.getObject(pid) : null;
  if (tank && (tank.state.shieldUntil ?? 0) > ctx.now()) return;
  const p = ctx.self.worldFeetPosition ?? ctx.self.feetPosition, at = { x: p.x, y: p.y + 1.4, z: p.z };
  ctx.emit("fx", { position: at, script: FX.shieldPop });
  ctx.emit("playSound", { clip: SFX.shieldPop, position: at, volume: 0.7, maxDistance: 70 });
  ctx.destroy(ctx.self.id);
}
