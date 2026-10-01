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
    const far = raycast(ctx, p, dir, { distance: 300, bodies: "all", ignoreEntities: [s.ownerId, ctx.self.id], excludeTags: ["shell"] });
    const tanks = ctx.query({ tags: ["tank"], select: "ids" }).map((id) => {
      const o = ctx.getObject(id); return id + "@" + Math.round(Math.hypot(o.feetPosition.x - p.x, o.feetPosition.z - p.z)) + "m/y" + o.feetPosition.y.toFixed(1);
    });
    ctx.log("shell spawn", ctx.self.id, "from", s.ownerId, "at", p.x.toFixed(1), p.y.toFixed(1), p.z.toFixed(1),
      "| long cast:", far ? far.id + "@" + far.distance.toFixed(0) + "m" : "nothing", "| tanks:", tanks.join(" "));
  }
  // The cast goes ahead by 1.3 ticks, so the shell cannot step over a hull between frames. It must NOT carry
  // `radius`: that option is a TERRAIN probe, not a body fatten (runtime/builtins/physics.js widenRay samples
  // the height field and calls anything within `radius` of it a hit), so a shell that leaves the muzzle two
  // metres up found "ground" on its second sample and died on its own blast — 0.7-1.8 m from the gun, which
  // is why six tanks could fire for thirty seconds and never once land a shot on anybody.
  const hit = raycast(ctx, p, dir, { distance: step * 1.3 + 0.3, ignoreEntities: [s.ownerId, ctx.self.id], excludeTags: ["shell"] });
  if (hit) {
    s.done = true;
    const t = tankOf(ctx, hit.id);
    if (DEBUG) ctx.log("shell end", ctx.self.id, "hit", hit.id, "tank:", t ? t.id : "no", "d=" + hit.distance.toFixed(1), "terrain:" + !!hit.terrain);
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
  if (s.left <= 0) { if (DEBUG) ctx.log("shell end", ctx.self.id, "fizzle, spent,", s.left.toFixed(0), "m of range left"); ctx.emit("fx", { position: p, script: FX.fizzle }); ctx.destroy(ctx.self.id); return; }
  v.y -= G * dt;
  s.vel = v;
  ctx.self.feetPosition = { x: p.x + v.x * dt, y: p.y + v.y * dt, z: p.z + v.z * dt };
}
