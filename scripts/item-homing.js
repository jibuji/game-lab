// The homing shell (lib/items.js): hovers over the road, follows the loop until its mark is inside
// items.yml shell.lock (at any range: its life is sized to the track gap), then seeks it; a tank struck gets tank:hit kind "homing", a wall or the ground bursts it.
import { raycast } from "builtin/physics";
import TRACK from "./lib/data/track.yml";
import I from "./lib/data/items.yml";
import { FX as TFX, SFX as TSFX } from "./lib/tank-fx.js";
const S = I.shell;
const PTS = TRACK.points.map(([x, z]) => ({ x, z }));
function groundY(ctx, x, z) { let h = null; try { h = ctx.place.terrain?.heightAt?.(x, z); } catch {} return Number.isFinite(h) ? h : 0; }
function aheadOnLoop(p, d) {
  let best = null;
  for (let i = 0; i < PTS.length; i++) {
    const a = PTS[i], b = PTS[(i + 1) % PTS.length], dx = b.x - a.x, dz = b.z - a.z, L2 = dx * dx + dz * dz;
    const t = Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.z - a.z) * dz) / L2)), x = a.x + dx * t, z = a.z + dz * t, e = Math.hypot(p.x - x, p.z - z);
    if (!best || e < best.e) best = { e, i, x, z };
  }
  let i = best.i, x = best.x, z = best.z, left = d;
  for (let k = 0; k < PTS.length && left > 0; k++) {
    const b = PTS[(i + 1) % PTS.length], L = Math.hypot(b.x - x, b.z - z);
    if (L >= left) return { x: x + ((b.x - x) / L) * left, z: z + ((b.z - z) / L) * left };
    left -= L; x = b.x; z = b.z; i = (i + 1) % PTS.length;
  }
  return { x, z };
}
function tankOf(ctx, id) {
  let o = id ? ctx.getObject(id) : null;
  for (let i = 0; o && i < 3; i++) { if (o.tags?.includes("tank")) return o; o = o.parent ? ctx.getObject(o.parent.id ?? o.parent) : null; }
  return null;
}
function burst(ctx, hitTank, p, normal) {
  if (!hitTank) {
    ctx.emit("fx", { position: p, script: TFX.hitGround, params: { normal: normal ?? { x: 0, y: 1, z: 0 } } });
    ctx.emit("playSound", { clip: TSFX.hitGround, position: p, volume: 0.9, maxDistance: 100 });
  }
  ctx.self.state.done = true;
  const mk = ctx.self.state.targetId ? ctx.getObject(ctx.self.state.targetId) : null;
  if (mk?.state?.homingIn?.id === ctx.self.id) mk.state.homingIn = null; // the mark's INCOMING warning ends
  ctx.destroy(ctx.self.id);
}
function strike(ctx, t, dir) {
  const s = ctx.self.state;
  ctx.emit("tank:hit", { kind: "homing", from: s.ownerId, dir: { x: dir.x, z: dir.z } }, { to: t.id });
  const owner = ctx.getObject(s.ownerId);
  if (owner) owner.state.hitsLanded = (owner.state.hitsLanded ?? 0) + 1;
  if (owner?.controller) {
    const who = { audience: { player: owner.controller } };
    ctx.emit("playSound", { clip: "assets/audio/sfx-hitmarker-click.mp3", volume: 0.5 }, who);
    ctx.emit("playSound", { clip: "assets/audio/sfx-shell-hits-enemy-tank-far-metal-clang-confirm.mp3", volume: 0.8 }, who);
    ctx.emit("highlightSet", { target: t.id, color: "oklch(0.85 0.17 90)", style: "outline", duration: 0.7 }, who);
    ctx.emit("damageNumber", { position: { x: t.feetPosition.x, y: t.feetPosition.y + 3.2, z: t.feetPosition.z }, text: "HIT!", color: "oklch(0.88 0.17 90)", size: 1.6, lifetime: 0.9 }, who);
    owner.state.lastLanded = { at: ctx.now(), name: ctx.place.state.race?.standings?.find((x) => x.id === t.id)?.name ?? null, kind: "homing" };
  }
  burst(ctx, true, t.feetPosition);
}
export function update(ctx, dt) {
  const s = ctx.self.state; if (s.done) return;
  const now = ctx.now(), p = ctx.self.feetPosition;
  if (now - (s.born ?? now) > (s.life ?? S.life) * 1000) { ctx.emit("fx", { position: p, script: TFX.fizzle }); return burst(ctx, false, p); }
  const tgt = s.targetId ? ctx.getObject(s.targetId) : null;
  let aim;
  if (tgt) {
    const tf = tgt.feetPosition, d = Math.hypot(tf.x - p.x, tf.z - p.z);
    if (d < S.hitRadius && Math.abs(tf.y + 1 - p.y) < 3) { const v = s.vel, L = Math.hypot(v.x, v.z) || 1; return strike(ctx, tgt, { x: v.x / L, z: v.z / L }); }
    aim = d < S.lock ? tf : aheadOnLoop(p, S.follow);
  } else aim = aheadOnLoop(p, S.follow);
  // turn the flat heading toward the aim, capped at turn deg/s
  const v = s.vel, sp0 = Math.hypot(v.x, v.z) || 1;
  const h = Math.atan2(v.z, v.x), want = Math.atan2(aim.z - p.z, aim.x - p.x);
  let dh = want - h; while (dh > Math.PI) dh -= 2 * Math.PI; while (dh < -Math.PI) dh += 2 * Math.PI;
  const mx = (S.turn * Math.PI / 180) * dt, nh = h + Math.max(-mx, Math.min(mx, dh));
  const sp = Math.min(S.speed, sp0 + S.accel * dt), nx = Math.cos(nh), nz = Math.sin(nh);
  const step = sp * dt;
  const hit = raycast(ctx, { x: p.x, y: p.y + 0.25, z: p.z }, { x: nx, y: 0, z: nz }, { distance: step * 1.3 + 0.3, radius: 0.3, physicsOnly: true, ignoreEntities: [s.ownerId, ctx.self.id], excludeTags: ["shell", "item-shell"] });
  if (hit) {
    const t = tankOf(ctx, hit.id);
    if (t && t.id !== s.ownerId && !(S.passThrough && tgt && t.id !== tgt.id)) return strike(ctx, t, { x: nx, z: nz }); // a marked shell flies through the rest
    if (!t && (hit.normal?.y ?? 0) < 0.6) return burst(ctx, false, hit.position, hit.normal);
  }
  const x = p.x + nx * step, z = p.z + nz * step, gy = groundY(ctx, x, z) + S.hover;
  const y = p.y + (gy - p.y) * Math.min(1, dt * 10);
  s.vel = { x: nx * sp, y: 0, z: nz * sp };
  ctx.self.feetPosition = { x, y, z };
  ctx.self.rotation = { yaw: (Math.atan2(-nx, -nz) * 180) / Math.PI };
}
