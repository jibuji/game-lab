// A cannon shell (scripts/tank.js fire()): flies straight at state.vel, casts ahead each tick so it never
// tunnels, and on a tank emits tank:hit to it. Falls a little (0.15 g) so a long shot kisses the road.
import { raycast } from "builtin/physics";
import { FX, SFX } from "./lib/tank-fx.js";
const G = 3.6;
// Trace for the cannon: set true and the game logs one line per shell — where it left the gun, what its first
// long cast could see, and what killed it. This is how the shot's whole chain is checked, stage by stage,
// without a debugger; it is off by default because a six-tank race fires four shells a second.
const DEBUG = false;
function tankOf(ctx, id) {
  let o = id ? ctx.getObject(id) : null;
  for (let i = 0; o && i < 3; i++) { if (o.tags?.includes("tank")) return o; o = o.parent ? ctx.getObject(o.parent.id ?? o.parent) : null; }
  return null;
}
export function update(ctx, dt) {
  const s = ctx.self.state; if (s.done) return;
  const v = s.vel, sp = Math.hypot(v.x, v.y, v.z), step = sp * dt, p = ctx.self.feetPosition;
  const dir = { x: v.x / sp, y: v.y / sp, z: v.z / sp };
  if (DEBUG && !s.probed) {
    s.probed = true;
    s.t0 = ctx.now();
    const gy = ctx.__runtime?.terrainHeightAt?.(p.x, p.z);
    const far = raycast(ctx, p, dir, { distance: 300, bodies: "all", ignoreEntities: [s.ownerId, ctx.self.id], excludeTags: ["shell", "player"] });
    const near = raycast(ctx, p, dir, { distance: step * 1.3 + 0.3, ignoreEntities: [s.ownerId, ctx.self.id], excludeTags: ["shell"] });
    ctx.log("shell spawn", ctx.self.id, "from", s.ownerId, "at", p.x.toFixed(1), p.y.toFixed(1), p.z.toFixed(1),
      "ground", typeof gy === "number" ? gy.toFixed(2) : "?", "dir", dir.x.toFixed(3), dir.y.toFixed(4), dir.z.toFixed(3),
      "spd", sp.toFixed(1), "left", (s.left ?? 0).toFixed(0), "dt", dt.toFixed(4), "maxDist", (step * 1.3 + 0.3).toFixed(1),
      "| near:", near ? (near.id ?? "terrain") + "@" + near.distance.toFixed(1) : "nothing",
      "| 300 m:", far ? (far.id ?? "terrain") + "@" + far.distance.toFixed(0) : "nothing");
  }
  // The cast goes ahead by 1.3 ticks, so the shell cannot step over a hull between frames, and `radius` is
  // the bore's own width: a shot that passes within a shell's width of a hull connects. It is deliberately
  // small. A shell is 3.6 m/s² heavier than nothing, and a generous bore turns every near miss into a
  // 1.3-second stall, which is not interference, it is a blockade.
  // `player` is excluded because the session's player record is a character body standing at the world
  // origin: without this every shell in the race stopped dead on the invisible hull 2.5 m from the muzzle.
  const hit = raycast(ctx, p, dir, { distance: step * 1.3 + 0.3, radius: 0.16, ignoreEntities: [s.ownerId, ctx.self.id], excludeTags: ["shell", "player"] });
  if (hit) {
    s.done = true;
    const t = tankOf(ctx, hit.id);
    if (DEBUG) ctx.log("shell end", ctx.self.id, "at", hit.position.x.toFixed(1), hit.position.y.toFixed(2), hit.position.z.toFixed(1),
      "t+", (((ctx.now() - (s.t0 ?? ctx.now())) / 1000)).toFixed(2) + "s",
      "hit", hit.id, "tank:", t ? t.id : "no", "d=" + hit.distance.toFixed(1), "terrain:" + !!hit.terrain);
    if (t && t.id !== s.ownerId) {
      ctx.emit("tank:hit", { kind: "shell", from: s.ownerId, dir: { x: dir.x, z: dir.z } }, { to: t.id });
      const owner = ctx.getObject(s.ownerId);
      if (owner) owner.state.hitsLanded = (owner.state.hitsLanded ?? 0) + 1;
      if (owner?.controller) {
    const who = { audience: { player: owner.controller } };
    ctx.emit("playSound", { clip: "assets/audio/sfx-hitmarker-click.mp3", volume: 0.5 }, who);
    ctx.emit("playSound", { clip: "assets/audio/sfx-shell-hits-enemy-tank-far-metal-clang-confirm.mp3", volume: 0.8 }, who);
    ctx.emit("highlightSet", { target: t.id, color: "oklch(0.85 0.17 90)", style: "outline", duration: 0.7 }, who);
    ctx.emit("damageNumber", { position: { x: t.feetPosition.x, y: t.feetPosition.y + 3.2, z: t.feetPosition.z }, text: "HIT!", color: "oklch(0.88 0.17 90)", size: 1.6, lifetime: 0.9 }, who);
    owner.state.lastLanded = { at: ctx.now(), name: ctx.place.state.race?.standings?.find((x) => x.id === t.id)?.name ?? null, kind: "shell" };
  }
    } else {
      ctx.emit("fx", { position: hit.position, script: FX.hitGround, params: { normal: hit.normal ?? { x: 0, y: 1, z: 0 } } });
      ctx.emit("playSound", { clip: SFX.hitGround, position: hit.position, volume: 0.8, maxDistance: 90 });
      if (hit.normal) ctx.emit("decal", { position: hit.position, normal: hit.normal, texture: "assets/textures/decal-scorch-mark-blast.png", size: 1.6, lifetime: 20 });
    }
    ctx.destroy(ctx.self.id);
    return;
  }
  s.left -= step;
  if (s.left <= 0) { if (DEBUG) ctx.log("shell end", ctx.self.id, "fizzle, spent,", s.left.toFixed(0), "m of range left | at", p.x.toFixed(1), p.y.toFixed(2), p.z.toFixed(1), "t+" + (((ctx.now() - (s.t0 ?? ctx.now())) / 1000)).toFixed(2) + "s"); ctx.emit("fx", { position: p, script: FX.fizzle }); ctx.destroy(ctx.self.id); return; }
  v.y -= G * dt;
  s.vel = v;
  ctx.self.feetPosition = { x: p.x + v.x * dt, y: p.y + v.y * dt, z: p.z + v.z * dt };
}
