// The gantry's five start lamps follow the race referee's row (place.state.race): red lamps fill one by
// one through the countdown, all green at GO for three seconds, a slow amber blink while waiting.
export const updateSchedule = { every: { seconds: 0.1 } };
const OFF = "#000000", RED = "#ff2a10", GREEN = "#29ff5a", AMBER = "#ffb020";
export function update(ctx) {
  const r = ctx.place.state.race, now = ctx.now();
  let cols;
  if (r?.phase === "countdown" && r.goAt) {
    const left = (r.goAt - now) / 1000, lit = Math.max(0, Math.min(5, Math.ceil(5 - left * 5 / 3)));
    cols = [0, 1, 2, 3, 4].map((i) => (i < lit ? RED : OFF));
  } else if (r?.phase === "racing" && now - (r.goAt ?? 0) < 3000) cols = Array(5).fill(GREEN);
  else if (!r || r.phase === "waiting") cols = Array(5).fill(Math.floor(now / 700) % 2 ? AMBER : OFF);
  else cols = Array(5).fill(OFF);
  const key = cols.join();
  if (key === ctx.self.state.lamps) return;
  ctx.self.state.lamps = key;
  cols.forEach((c, i) => {
    const l = ctx.getObject(`${ctx.self.id}/lamp${i}`);
    if (l) l.material = { color: c === OFF ? "#2a1210" : c, emissive: c, emissiveIntensity: c === OFF ? 0 : 4, roughness: 0.3 };
  });
}
