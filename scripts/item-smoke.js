// A smoke cloud (lib/items.js "smoke"): any tank inside it (bar the thrower's first moments) is blinded:
// state.blindUntil = now + items.yml smoke.blindMs. tank.js: no auto-aim, top speed x smoke.slow; bot-drive.js:
// holds fire and slows; ui.js: a grey fog over the screen. The cloud itself is the fx rider.
import I from "./lib/data/items.yml";
export const updateSchedule = { every: 3 };
export function update(ctx) {
  const s = ctx.self.state, now = ctx.now(), S = I.smoke;
  for (const t of ctx.query({ tags: ["tank"], radius: S.radius })) {
    if (t.id === s.ownerId && now - (s.at ?? 0) < S.ownerGrace * 1000) continue;
    const until = now + S.blindMs, was = t.state?.blindUntil ?? 0;
    if (until - was < 300) continue; // written a few times a second, not every tick
    t.state.blindUntil = until;
    if (was < now) { const h = ctx.getObject(t.id); if (h?.controller) ctx.emit("screenFlash", { color: "oklch(0.8 0.005 260)", duration: 0.5, intensity: 0.5 }, { audience: { player: h.controller } }); }
  }
}
