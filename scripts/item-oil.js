// An oil slick (lib/items.js): a tank rolling onto it spins out (tank:hit kind "oil"), once per
// items.yml oil.cooldown; the dropper rides clear for oil.ownerGrace. Fades away before its lifetime ends.
import I from "./lib/data/items.yml";
import { SFX, FX } from "./lib/items.js";
import { animate } from "builtin/tween";
export const updateSchedule = { every: 2 };
const mem = {};
export function update(ctx) {
  const s = ctx.self.state, now = ctx.now(), m = (mem[ctx.self.id] ??= { cool: {} });
  if (!s.fading && now - (s.at ?? now) > (I.oil.life - 1.2) * 1000) { s.fading = true; animate(ctx, ctx.self, { scale: 0.05 }, { duration: 1.1, easing: "easeInQuad" }); return; }
  if (s.fading) return;
  for (const t of ctx.query({ tags: ["tank"], radius: I.oil.radius })) {
    if (t.id === s.ownerId && now - (s.at ?? 0) < I.oil.ownerGrace * 1000) continue;
    if (now < (m.cool[t.id] ?? 0)) continue;
    m.cool[t.id] = now + I.oil.cooldown * 1000;
    const h = ctx.getObject(t.id), v = h?.velocity ?? { x: 0, z: 0 }, L = Math.hypot(v.x, v.z) || 1;
    ctx.emit("tank:hit", { kind: "oil", from: s.ownerId, dir: { x: v.x / L, z: v.z / L } }, { to: t.id });
    const at = { x: t.feetPosition.x, y: t.feetPosition.y + 0.3, z: t.feetPosition.z };
    ctx.emit("fx", { position: at, script: FX.oilSplash });
    ctx.emit("playSound", { clip: SFX.oilSkid, position: at, volume: 0.9, maxDistance: 80 });
  }
}
