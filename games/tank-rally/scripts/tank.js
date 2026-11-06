// The racing tank (templates/tank.js#tank). A dynamic box hull the engine integrates; this script holds
// six belt-contact rays (spring + damper), two belts (vL, vR) that drive at the contacts clamped by grip x load,
// a side-grip tyre law, turbo, the cannon, the hit spin-out, R reset. Human: controller = player.id (onInput).
// Bot: state.bot + state.ai written by scripts/bot-drive.js. Every number lives in scripts/lib/data/tank.yml.
import { rotate, cross, add, sub, dot, normalize } from "builtin/vec3";
import { TREAD } from "./material-tread.js";
import T from "./lib/data/tank.yml";
import TRACK from "./lib/data/track.yml";
import { FX, SFX } from "./lib/tank-fx.js";
import { useItem } from "./lib/items.js";
import IT from "./lib/data/items.yml";

const PTS = TRACK.points.map(([x, z]) => ({ x, z }));
const CHASE = { kind: "custom", behavior: ["scripts/chase-camera.js"], orientation: { source: "look" }, pointerLock: true, fov: 64, clip: { near: 0.2, far: 400 }, state: { yaw: 0 } }; // far = the haze edge (config fog far 380), phone budget
const SEAT = { x: 0, y: 1.95, z: 0.45 };
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const yawToward = (dx, dz) => (Math.atan2(-dx, -dz) * 180) / Math.PI;
const OWN = new Set(["drag", "spin", ...T.contacts.map((_, i) => "c" + i)]);
const mem = {}; // per-hull script memory (never state): input, steer, timers
// Per-hull script memory (never state): input, steer, timers. Takes anything carrying the hull's id — a
// hook's ctx, or the tank handle itself when a weapon routes a hit here from outside.
const M = (o) => (mem[o?.self?.id ?? o?.id] ??= { thr: 0, steer: 0, steerS: 0, boost: false, fire: false, item: false, reset: false, lastAi: {}, nextShot: 0, fxMode: "", dust: false, pitch: 0, sentAt: 0, flipT: 0, spinSign: 1, turretYaw: 0, gunPitch: 0, recoil: 0, turbo: 1, aimWant: 0, aimSeen: 0, aimAt0: 0 });

function groundY(ctx, x, z) { let h = null; try { h = ctx.place.terrain?.heightAt?.(x, z); } catch {} return Number.isFinite(h) ? h : TRACK.groundY ?? 0; }
function child(ctx, name) { return ctx.getObject(`${ctx.self.id}/${name}`); }
const FRAME = { fg: null, sg: null };
// Belt drive acts along forward on the contact plane, side grip along its perpendicular. Nose-first into a
// wall, forward has no ground component and zero drive there is right — but the side vector must not collapse
// with it, or that contact keeps the normal push and loses every gram of grip. When forward lies along the
// normal the hull's own right is already in the plane, so it is the honest side vector.
function contactFrame(fwd, right, n) {
  const df = dot(fwd, n);
  const ax = fwd.x - n.x * df, ay = fwd.y - n.y * df, az = fwd.z - n.z * df;
  if (Math.hypot(ax, ay, az) > 1e-4) {
    const fg = normalize({ x: ax, y: ay, z: az });
    FRAME.fg = fg; FRAME.sg = normalize(cross(fg, n)); return FRAME;
  }
  const dr = dot(right, n);
  const bx = right.x - n.x * dr, by = right.y - n.y * dr, bz = right.z - n.z * dr;
  FRAME.fg = { x: 0, y: 0, z: 0 };
  FRAME.sg = Math.hypot(bx, by, bz) > 1e-4 ? normalize({ x: bx, y: by, z: bz }) : { x: 0, y: 0, z: 0 };
  return FRAME;
}

export function onSpawn(ctx) {
  const s = ctx.self.state, m = M(ctx);
  const n = s.number ?? (Number.isFinite(s.slot) ? s.slot + 1 : 1);
  for (const k of ["numR", "numL"]) { const c = child(ctx, k); if (c && c.state.number !== n) c.state.number = n; }
  if (s.turbo == null) s.turbo = 1;
  m.turbo = 1; m.wasFrozen = !!s.frozen;
  m.fxMode = ""; m.dust = false;
  if (!child(ctx, "treads")) ctx.spawn("treads", { parent: ctx.self.id, feetPosition: { x: 0, y: 0, z: 0 }, primitive: { kind: "scripted", script: "scripts/gen/tank.js", params: { part: "treads" } }, material: { kind: "scripted", script: "scripts/material-tread.js", params: { rateL: 0, rateR: 0, offL: 0, offR: 0 } } });
}
// The hull's paint is the racer's colour (race.yml humanColors / bots), and it is baked into the mesh by
// scripts/gen/tank.js when it runs. onSpawn is too early to fix it: the object model has not applied the
// template yet, so ctx.self.primitive is still null and the mesh gets built from the template's default red —
// six tanks in one colour, the player's indistinguishable. So the paint is corrected on the first update,
// where the primitive exists, and the mesh is rebuilt from the corrected params. Once per tank. The drum is
// a child with a mesh of its own, so it is corrected in the same pass or the turret stays red on a blue tank.
function paint(ctx) {
  const col = ctx.self.state.color, r = ctx.__runtime?.renderer;
  if (!col) return;
  for (const id of [ctx.self.id, `${ctx.self.id}/turret`]) {
    const o = ctx.getObject(id), P = o?.primitive?.params;
    if (!P || P.color === col) continue;
    P.color = col;
    if (r) { r.removeObject(o); r.ensureMesh(o); }
  }
}
// the belts' cleats run at each side's ground speed; the phase stays continuous across a rate change
// (the shader's clock is (now/1000) % 3600, so off += t*(old - new)), written only on a 0.25 m/s step
function treadRates(ctx, m, vf, wy) {
  const q = (v) => Math.round(v * 4) / 4, rL = q(vf - wy * T.beltHalf), rR = q(vf + wy * T.beltHalf);
  if (rL === m.rL && rR === m.rR) return;
  const tr = child(ctx, "treads"), p = tr?.material?.params; if (!p) return;
  // wrap at the cleat pitch (TREAD.pitch), not at an arbitrary period: continuity across a rate
  // change holds only modulo the pattern the shader repeats — any other wrap snaps the belt pattern.
  const t = (ctx.now() / 1000) % 3600, P = TREAD.pitch, wrapP = (x) => ((x % P) + P) % P;
  m.oL = wrapP((m.oL ?? 0) + t * ((m.rL ?? 0) - rL)); m.oR = wrapP((m.oR ?? 0) + t * ((m.rR ?? 0) - rR));
  m.rL = rL; m.rR = rR;
  p.rateL = rL; p.rateR = rR; p.offL = m.oL; p.offR = m.oR;
}

export function onControlBegin(ctx, player) {
  player.camera = { ...CHASE, state: { yaw: 0 } };
  const body = ctx.getObject(player.id);
  if (body) { body.parent = ctx.self.id; body.feetPosition = SEAT; body.visible = false; }
  return true;
}
export function onControlEnd(ctx, player) {
  player.camera = null;
  const body = ctx.getObject(player.id);
  if (body) {
    body.parent = null; body.visible = true;
    const f = ctx.self.feetPosition, r = rotate(ctx.self.rotation, { x: 1, y: 0, z: 0 });
    body.feetPosition = { x: f.x + r.x * 3, y: f.y + 0.5, z: f.z + r.z * 3 };
  }
  const m = M(ctx); m.thr = 0; m.steer = 0; m.boost = false;
}

export function onInput(ctx, input) {
  const m = M(ctx), a = input.axes ?? {};
  m.thr = clamp(a.moveZ ?? 0, -1, 1);
  m.steer = clamp(-(a.moveX ?? 0), -1, 1);
  if (a.touchActive) { // phone stick = where the thumb points: 40% throw is full throttle, sideways turns while rolling (no pivot-in-place stall)
    const x = a.moveX ?? 0, z = a.moveZ ?? 0, mag = Math.hypot(x, z);
    if (mag < 0.12) { m.thr = 0; m.steer = 0; }
    else {
      const ang = Math.atan2(x, z) * 180 / Math.PI, go = clamp((mag - 0.12) / 0.3, 0, 1);
      if (Math.abs(ang) <= 120) { // 2026-09-30 buji: steer by how FAR the thumb slides sideways, on a soft curve (small nudge = fine trim,
        // full slide = full lock), and a hard turn eases the throttle so a hairpin bites instead of running wide
        const TS = T.touchSteer, ax = Math.abs(x), r = clamp((ax - TS.dead) / (TS.full - TS.dead), 0, 1), st = Math.pow(r, TS.curve);
        m.steer = -Math.sign(x) * st;
        m.thr = go * (st > TS.easeFrom ? 1 - TS.ease * (st - TS.easeFrom) / (1 - TS.easeFrom) : 1);
      }
      else { const back = ang > 0 ? 180 - ang : -180 - ang; m.thr = -go; m.steer = clamp(-back / 45, -1, 1); }
    }
  }
  m.boost = !!input.held?.boost;
  m.pointer = input.pointer ?? null;          // the gun follows this; the shot is only where the gun points
  if (input.pressed?.fire) fire(ctx);         // 2026-09-30 buji: the shot goes where the mouse clicked
  if (input.pressed?.item) item(ctx);
  if (input.pressed?.reset) reset(ctx);
  if (input.pressed?.help) { // H / the HUD's ? button: the how-to-play card, open until first closed
    const p = ctx.place.players.find((q) => q.id === ctx.self.controller);
    if (p) p.state.helpOpen = !(p.state.helpOpen ?? true);
  }
}

function readAi(ctx, m) {
  const ai = ctx.self.state.ai; if (!ai) { m.thr = 0; m.steer = 0; m.boost = false; return; }
  m.hdg = Number.isFinite(ai.hdg) ? ai.hdg : null; m.thr = clamp(ai.throttle ?? 0, -1, 1); m.steer = clamp(ai.steer ?? 0, -1, 1); m.boost = !!ai.boost;
  const L = m.lastAi;
  if (ai.fire && !L.fire) fire(ctx);
  if (ai.item && !L.item) item(ctx);
  if (ai.reset && !L.reset) reset(ctx);
  m.lastAi = { fire: !!ai.fire, item: !!ai.item, reset: !!ai.reset };
}

function item(ctx) {
  const s = ctx.self.state;
  if (!s.item || s.frozen) return;
  try { useItem(ctx, ctx.self, s.item); } catch (e) { ctx.log("useItem failed", String(e)); s.item = null; }
}

// --- the gun -------------------------------------------------------------------------------------
// The gun is a thing you can see working, and it works the same way for a player and for a bot:
//
//   where am I pointing?  a rival in the cone (or, for a player, the point under the cursor) becomes m.aimAt
//   where is the drum?     m.turretYaw slews toward that bearing at aim.traverse deg/s, and the barrel
//                         rides on the drum, so the traverse is the biggest movement in the frame
//   where does it go?      down the barrel's own bore axis, from the muzzle tip you can see
//
// The renderer gives a child its POSITION from the parent chain but takes its ORIENTATION from its own
// rotation alone, so both children are siblings of the hull and carry the hull's own pitch and roll with
// their traverse added. That is why the barrel is not a child of the drum.
const TRUNNION = { x: 0, y: 1.47, z: -1.35 };   // the mantlet, in the hull's frame (tank.yml muzzle)
const BARREL_LEN = -1.35 - T.muzzle.z;          // 3.5 m from the mantlet to the muzzle tip

// The hull a ray struck, if it struck one. A hit can land on a child (a number plate, the barrel), so walk up.
function hullOf(ctx, id) {
  let o = id ? ctx.getObject(id) : null;
  for (let i = 0; o && i < 3; i++) {
    if ((o.tags ?? []).includes("tank")) return o;
    o = o.parent ? ctx.getObject(o.parent.id ?? o.parent) : null;
  }
  return null;
}

// How long the shell is in the air before it reaches a hull. This is the gunner's sight, and it is the
// whole of a lead: the target is moving, the shell is not, and the two meet where |D + V t| = S t — the
// positive root of (S^2 - |V|^2) t^2 - 2 (D.V) t - |D|^2 = 0.
//
// It used to be `range / muzzleSpeed`, which quietly assumes the target is standing still and running
// sideways. Against a rival that is merely RACING AWAY from you that is badly short, and against a rival
// crossing your line of fire it is short in a different way again, because the two cases want different
// lead and the old formula gave both the same one. Measured over ten shots at rivals doing 20-22 m/s
// across the line of fire, the old lead connected once: two shells sailed 46-88 m past their target and
// three more ran on to the range limit without ever arriving. The root is exact for a hull holding its
// course, which is the best any sight can do — a target that turns mid-flight is the game, not the gun.
function flightTime(dx, dz, vx, vz, s) {
  const dv = dx * vx + dz * vz, a = s * s - (vx * vx + vz * vz);
  if (a <= 1) return Math.hypot(dx, dz) / s;             // degenerate: a target as quick as the shell
  return (dv + Math.sqrt(dv * dv + a * (dx * dx + dz * dz))) / a;
}

// The point the gun is actually laid on. A cursor over a tank resolves to THAT TANK'S PREDICTED POSITION,
// not the pixel under the cursor: the shell needs most of a second to cross the gun's range and the target
// covers twenty metres in that time, so a shot laid on where the tank is now misses it by a hull's width.
// Measured before this: a click dead on a tank 56 m away put the shell 1.8 m off its side at the moment it
// arrived. A cursor over anything else resolves to the point it actually hit, so you can still shoot the road.
function leadOn(ctx, hull, mul = 1) {
  const A = T.aim ?? {}, fwd = rotate(ctx.self.rotation, { x: 0, y: 0, z: -1 });
  const pivot = add(ctx.self.feetPosition, rotate(ctx.self.rotation, TRUNNION));
  const dx = hull.feetPosition.x - pivot.x, dz = hull.feetPosition.z - pivot.z;
  const v = ctx.self.velocity ?? { x: 0, y: 0, z: 0 };
  const s = T.shellSpeed + Math.max(0, dot(v, fwd));      // the shell leaves at the muzzle's own speed
  const k = (A.lead ?? 1) * (mul ?? 1) * clamp(flightTime(dx, dz, hull.velocity?.x ?? 0, hull.velocity?.z ?? 0, s), 0, A.range / s + 0.6);
  return {
    x: hull.feetPosition.x + (hull.velocity?.x ?? 0) * k,
    y: hull.feetPosition.y + (A.targetY ?? 1.2),
    z: hull.feetPosition.z + (hull.velocity?.z ?? 0) * k,
    id: hull.id, d: Math.hypot(dx, dz), t: k,
  };
}

// A rival worth shooting at: up the road, not abeam, and far enough that the shot is a shot. A bot that
// picks the tank 5 m off its shoulder fires across the road at nothing; the gun's whole job here is to
// punish the leader, so the leader is what it looks for.
function autoTarget(ctx, m) {
  const A = T.aim ?? {}, self = ctx.self, now = ctx.now();
  if ((self.state.blindUntil ?? 0) > now) return null;
  const rot = self.rotation, fwd = rotate(rot, { x: 0, y: 0, z: -1 });
  const pivot = add(self.feetPosition, rotate(rot, TRUNNION));
  const fl = Math.hypot(fwd.x, fwd.z) || 1;
  let best = null, bestD = A.range ?? 90;
  const lim = Math.cos(((A.botCone ?? 60) * Math.PI) / 180);
  for (const id of ctx.query({ tags: ["tank"], radius: bestD, select: "ids" })) {
    if (id === self.id) continue;
    const o = ctx.getObject(id); if (!o) continue;
    const dx = o.feetPosition.x - pivot.x, dz = o.feetPosition.z - pivot.z, d = Math.hypot(dx, dz);
    if (d < (A.botMin ?? 12) || d >= bestD) continue;
    if ((dx * fwd.x + dz * fwd.z) / (d * fl) < lim) continue;
    best = o; bestD = d;
  }
  return best ? leadOn(ctx, best, T.aim?.botLead ?? 1) : null;
}

// The point under the cursor, or (no pointer: a bot, a phone, before the first mouse move) the best rival
// up the road. World space; null means "nothing to point at", and the drum eases back to the nose.
function aimPoint(ctx, m) {
  const A = T.aim ?? {}, self = ctx.self, s = self.state;
  if (m.pointer && !s.bot && self.controller && (s.blindUntil ?? 0) <= ctx.now()) {
    const ray = getInputRay(ctx, { pointer: m.pointer });
    if (ray && ray.source === "pointer") {
      const hit = raycast(ctx, ray.origin, ray.direction, { distance: 400, ignoreEntities: [self.id], excludeTags: ["shell", "item-hazard"] });
      if (hit) {
        const hull = hullOf(ctx, hit.id);
        if (hull && hull.id !== self.id) return leadOn(ctx, hull);
        return hit.position;
      }
      const R = A.range ?? 90;
      return { x: ray.origin.x + ray.direction.x * R, y: ray.origin.y + ray.direction.y * R, z: ray.origin.z + ray.direction.z * R };
    }
  }
  return autoTarget(ctx, m);
}

// The bearing of a world point from the hull's nose, in degrees, right positive, clamped to the cone.
function aimBearing(ctx, at) {
  const A = T.aim ?? {}, rot = ctx.self.rotation, f = ctx.self.feetPosition;
  const fwd = rotate(rot, { x: 0, y: 0, z: -1 });
  const pivot = add(f, rotate(rot, TRUNNION));
  const dx = at.x - pivot.x, dz = at.z - pivot.z, d = Math.hypot(dx, dz);
  if (d < 1.5) return null;
  const fl = Math.hypot(fwd.x, fwd.z) || 1;
  const fx = fwd.x / fl, fz = fwd.z / fl;
  let ang = Math.atan2(dx * -fz + dz * fx, dx * fx + dz * fz) * 180 / Math.PI;   // right of the nose is +
  const lim = A.cone ?? 90;
  return { deg: clamp(ang, -lim, lim), dist: d, dy: at.y - pivot.y };
}

// The gun, every frame: swing the drum toward what we are aiming at, elevate the barrel onto it, and put
// both where the player can see them. This is the part that was missing — the barrel used to move for one
// frame at the moment of the shot, so a player could not check their aim before committing to it.
function gun(ctx, m, dt) {
  const A = T.aim ?? {}, self = ctx.self, rot = self.rotation, s = self.state, now = ctx.now();
  // the cursor is re-read at 20 Hz: a raycast per tank per frame is not worth it, and the drum's own slew
  // rate is slower than the sample anyway
  if (now >= (m.aimAt0 ?? 0)) {
    m.aimAt0 = now + 50;
    const a = aimPoint(ctx, m);
    m.aimAt = a;
  }
  const b = m.aimAt ? aimBearing(ctx, m.aimAt) : null;
  // The bearing is measured with "right of the nose" positive, but a three.js yaw of -90 points the barrel
  // at +X, so the euler angle is its negative. Getting this backwards swings the gun AWAY from the target:
  // measured, a target 8 m to the left at 60 m put 13 m of shell down the wrong side of the road.
  if (b) { m.aimWant = -b.deg; m.aimDist = b.dist; m.aimDy = b.dy; m.aimSeen = now; m.aimId = m.aimAt.id ?? null; }
  // nothing non-finite ever reaches a rotation: one NaN here propagates into the drum, the shell, the
  // target's own position and from there into the mesh buffers, and the frame never comes back
  if (!Number.isFinite(m.aimWant)) m.aimWant = 0;
  if (!Number.isFinite(m.turretYaw)) m.turretYaw = 0;
  if (!Number.isFinite(m.gunPitch)) m.gunPitch = 0;
  // hold the last bearing briefly (a cursor that has not moved), then the drum is walked back to the nose —
  // slower than the slew, so letting go of a target reads as the gunner relaxing the turret, not a snap back
  const idle = now - (m.aimSeen ?? 0) > (A.holdMs ?? 900);
  const want = idle ? 0 : (m.aimWant ?? 0);
  const step = (idle ? (A.returnDeg ?? 45) : (A.traverse ?? 85)) * dt;
  m.turretYaw += clamp(want - m.turretYaw, -step, step);
  if (Math.abs(m.turretYaw) < 0.2 && want === 0) m.turretYaw = 0;
  // the bore's elevation: enough to carry the shell's own drop over the distance, capped like the old shot
  const d = m.aimDist ?? 40, spd = T.shellSpeed + Math.max(0, dot(self.velocity ?? { x: 0, y: 0, z: 0 }, rotate(rot, { x: 0, y: 0, z: -1 })));
  const t = clamp(d / spd, 0, 2.2);
  const wantPitch = b ? clamp((((m.aimDy ?? 0) + 0.5 * 3.6 * t * t) || 0) / Math.max(4, d), -0.18, 0.22) * 57.3 : 0;
  m.gunPitch += clamp(wantPitch - m.gunPitch, -60 * dt, 60 * dt);
  // recoil: the barrel slams back along its own bore and eases home (m.recoil 1 -> 0)
  m.recoil = Math.max(0, m.recoil - dt * 3.2);
  const back = 0.55 * m.recoil * m.recoil;
  const y = (m.turretYaw * Math.PI) / 180, c = Math.cos(y), sn = Math.sin(y);
  const tr = child(ctx, "turret"), br = child(ctx, "barrel");
  if (tr) tr.rotation = { pitch: rot.pitch ?? 0, yaw: (rot.yaw ?? 0) + m.turretYaw, roll: rot.roll ?? 0 };
  if (br) {
    // the mantlet carried round by the drum, then the recoil back down the bore
    const lz = TRUNNION.z - back;
    br.feetPosition = { x: TRUNNION.x * c + lz * sn, y: TRUNNION.y, z: -TRUNNION.x * sn + lz * c };
    br.rotation = { pitch: (rot.pitch ?? 0) + m.gunPitch, yaw: (rot.yaw ?? 0) + m.turretYaw, roll: rot.roll ?? 0 };
  }
  return m.aimAt && !idle ? m.aimAt : null;
}

// Where the bore is pointing right now, in world space, and where its tip is. The shot leaves HERE, so the
// thing the player sees at the end of the barrel is the thing that fires.
function bore(ctx) {
  const rot = ctx.self.rotation, br = child(ctx, "barrel");
  const r = br?.rotation ?? { ...rot, yaw: (rot.yaw ?? 0) + (M(ctx).turretYaw ?? 0) };
  const dir = rotate(r, { x: 0, y: 0, z: -1 });
  // child() is ctx.getObject, and a handle's feetPosition is already worldFeet: the hull's yaw is
  // folded in. gun() writes the hull-local mantlet onto the raw object; this read is the world point,
  // so it is not composed a second time. Doing that (add the hull, then rotate the handle point by the
  // hull's yaw) adds the hull's own position again and parks the muzzle about as far from the gun as
  // the gun is from the origin.
  const at = br?.feetPosition ?? add(ctx.self.feetPosition, rotate(rot, TRUNNION));
  return { dir, tip: add(at, { x: dir.x * BARREL_LEN, y: dir.y * BARREL_LEN, z: dir.z * BARREL_LEN }) };
}

function fire(ctx) {
  const s = ctx.self.state, m = M(ctx), now = ctx.now();
  if (s.frozen || now < m.nextShot || now < (s.stunUntil ?? 0)) return;
  m.nextShot = now + T.reloadMs;
  s.reloadAt = m.nextShot;
  s.shotsFired = (s.shotsFired ?? 0) + 1;
  const rot = ctx.self.rotation, f = ctx.self.feetPosition;
  const v = ctx.self.velocity ?? { x: 0, y: 0, z: 0 };
  const B = bore(ctx);  // the shell leaves the muzzle tip along the bore, with just enough lift to carry its own drop
  const flat = normalize({ x: B.dir.x, y: clamp(B.dir.y, -0.2, 0.25), z: B.dir.z });
  const along = Math.max(0, dot(v, flat));
  const vel = { x: flat.x * (T.shellSpeed + along), y: flat.y * (T.shellSpeed + along), z: flat.z * (T.shellSpeed + along) };
  ctx.spawn({
    tags: ["shell"], lifetime: 3, feetPosition: B.tip, rotation: { yaw: yawToward(flat.x, flat.z) },
    primitive: { kind: "sphere", radius: 0.16 }, material: { color: "#fff2c0", emissive: "#ffb040", emissiveIntensity: 3 },
    fx: { script: FX.shellTrail }, castShadow: false,
    behavior: "scripts/tank-shell.js",
    state: { vel, ownerId: ctx.self.id, left: T.shellRange },
  });
  ctx.emit("fx", { position: B.tip, script: FX.muzzle, params: { dir: flat } });
  // the ground under the muzzle takes the blast too: dust and grit thrown forward and out, so the shot has a
  // picture at the moment it leaves and not only a flash
  const gy = groundY(ctx, B.tip.x, B.tip.z);
  ctx.emit("fx", { position: { x: B.tip.x, y: gy + 0.15, z: B.tip.z }, script: FX.muzzleBlast, params: { dir: flat } });
  ctx.emit("playSound", { clip: SFX.cannon, position: B.tip, volume: 0.9, pitch: 0.92 + ctx.random() * 0.14, maxDistance: 140 });
  // recoil: the barrel slams back and eases home, the hull rocks back
  m.recoil = 1;
  if (!s.arcade) ctx.self.velocity = sub(v, { x: flat.x * T.recoil, y: -0.6, z: flat.z * T.recoil });
  if (ctx.self.controller) ctx.emit("cameraPunch", { direction: { x: 0, y: 0.3, z: 1 }, intensity: 0.35 }, { audience: { player: ctx.self.controller } });
}

function nearestCenter(p) {
  let best = null;
  for (let i = 0; i < PTS.length; i++) {
    const a = PTS[i], b = PTS[(i + 1) % PTS.length], dx = b.x - a.x, dz = b.z - a.z, L2 = dx * dx + dz * dz;
    const t = clamp(((p.x - a.x) * dx + (p.z - a.z) * dz) / L2, 0, 1), x = a.x + dx * t, z = a.z + dz * t, d = Math.hypot(p.x - x, p.z - z);
    if (!best || d < best.d) best = { d, x, z, dx, dz };
  }
  return best;
}
const GPTS = ((TRACK.shortcuts ?? [])[0]?.points ?? []).map(([x, z]) => ({ x, z })), GHW = ((TRACK.shortcuts ?? [])[0]?.width ?? 8) / 2;
function nearestGully(p) {
  let best = null;
  for (let i = 0; i < GPTS.length - 1; i++) {
    const a = GPTS[i], b = GPTS[i + 1], dx = b.x - a.x, dz = b.z - a.z, L2 = dx * dx + dz * dz;
    const t = clamp(((p.x - a.x) * dx + (p.z - a.z) * dz) / L2, 0, 1), x = a.x + dx * t, z = a.z + dz * t, d = Math.hypot(p.x - x, p.z - z);
    if (!best || d < best.d) best = { d, x, z, dx, dz, hw: GHW };
  }
  return best;
}
function unstick(ctx, m, fwd) {
  // stalled (verge lip, kerb, hedge, a rival): shove DOWN THE ROAD and back toward the centreline, never along the
  // nose (a bot pinned with full steer has its nose in the hedge); a human reversing on purpose is shoved backward
  const f = ctx.self.feetPosition, c = nearestCenter(f), s = ctx.self.state, U = T.unstick;
  const back = m.thr < -0.05 && !(s.bot && !ctx.self.controller), tl = Math.hypot(c.dx, c.dz) || 1, sg = back ? -1 : 1;
  let dx = (c.dx / tl) * sg, dz = (c.dz / tl) * sg;
  if (c.d > 0.5) { const k = clamp((c.d - (U.centreFrom ?? 2)) / 4, 0, 1) * (U.centre ?? 0.8); dx += ((c.x - f.x) / c.d) * k; dz += ((c.z - f.z) / c.d) * k; }
  const v = ctx.self.velocity ?? { x: 0, y: 0, z: 0 };
  // A SHOVE THE THROTTLE CAN USE. The belts drive along the hull's own forward on the contact plane and
  // nothing else drives it at all, so a shove that lands behind the nose is not a shove: it is a brake. Every
  // belt saturates on the way and the hull is decelerated by its own engine. Measured on the east verge at
  // 11.2 m off the centreline, the nose 105 deg off the road's driving direction: the shove asked for 9 m/s
  // down the road, the five grounded belts returned it at -4.6 m/s/s, the tank crawled back to 0.3 m/s and was
  // shoved again — nine times in twelve seconds, never reaching the road.
  // So the shove is rotated onto the nose's side of the world: at most `unstick.behindDeg` behind the way the
  // belts are driving (reversed when the driver is deliberately reversing). It still goes down the road and
  // toward the centreline, only not through the back of the hull.
  const fl = Math.hypot(fwd.x, fwd.z) || 1, nx = (fwd.x / fl) * (back ? -1 : 1), nz = (fwd.z / fl) * (back ? -1 : 1);
  const L = Math.hypot(dx, dz) || 1, ux = dx / L, uz = dz / L;
  const ang = Math.atan2(ux * nz - uz * nx, ux * nx + uz * nz);      // signed: the shove -> the way the belts drive
  const lim = ((U.behindDeg ?? 60) * Math.PI) / 180;
  let px = ux, pz = uz;
  if (Math.abs(ang) > lim) { const b = Math.sign(ang) * (Math.abs(ang) - lim), cb = Math.cos(b), sb = Math.sin(b); px = ux * cb - uz * sb; pz = ux * sb + uz * cb; }
  ctx.self.velocity = { x: v.x * 0.3 + px * U.push, y: Math.max(v.y, 0) + U.hop, z: v.z * 0.3 + pz * U.push };
  // and the nose swings ONTO the shove, so the belts are driving the tank the next shove is asking for.
  // The sign was inverted: err is already "what yaw rate turns the nose toward px,pz" (the engine adds
  // w.y straight onto rotation.yaw), and negating it turned the nose AWAY from the road — measured, one shove
  // walked the nose a further 9.5 deg off the road, which is how a hull that arrived 105 deg round ended up
  // 190 deg round and could never recover.
  const w = ctx.self.angularVelocity; if (w && !back) { const err = Math.atan2((fwd.z / fl) * px - (fwd.x / fl) * pz, (fwd.x / fl) * px + (fwd.z / fl) * pz); ctx.self.angularVelocity = { x: w.x, y: clamp(err * 2.5, -2.5, 2.5), z: w.z }; }
  m.glanceUntil = ctx.now() + (T.glance?.skidMs ?? 250);
  s.unsticks = (s.unsticks ?? 0) + 1;
  ctx.emit("fx", { position: f, script: FX.land });
}
// verge glance (Tank Racer: bounce off the hedge, drive on). Horizontal probes at hull height find a hedge,
// wall or bank face (normal near level) ahead or beside; the into-face speed turns into speed ALONG the face,
// toward the road's driving direction, at least keep x the speed it came in with (minSpeed when throttle is held,
// so a pinned tank never sits under unstick.speed); the belts skid a moment and the nose swings off the face.
// Depenetration from a REAL wall face (never the verge's virtual one): the embed shove grows with how far
// the hull is inside, and the one-frame lift is capped — a deep clip recovers over a few frames, not one teleport.
const DEPEN = { minM: 0.04, clearM: 0.06, shoveK: 2.5, liftMaxM: 1.0 };
function glance(ctx, m, vel, w, fwd, stunned, parked, frozen, dt, now) {
  const GL = T.glance, self = ctx.self, f = self.feetPosition;
  if (!GL || frozen) return;
  const spH = Math.hypot(vel.x, vel.z), trying = Math.abs(m.thr) > 0.3 && !stunned && !parked;
  if (spH < 0.5 && !trying) return;
  const fl = Math.hypot(fwd.x, fwd.z) || 1, fh = { x: fwd.x / fl, y: 0, z: fwd.z / fl }, rh = { x: -fh.z, y: 0, z: fh.x };
  const o = { x: f.x, y: f.y + GL.probeH, z: f.z };
  let wall = null;
  for (const [ax, az, len] of GL.probes) { // hull-frame direction (x right, z forward) and the hull's extent that way
    const dl = Math.hypot(ax, az) || 1, d = { x: (rh.x * ax + fh.x * az) / dl, y: 0, z: (rh.z * ax + fh.z * az) / dl };
    const reach = len + GL.reach + (az > 0 ? spH * GL.perSpeed : 0);
    const h = raycast(ctx, o, d, { distance: reach, physicsOnly: true, bodies: "all", ignoreEntities: [self.id], excludeTags: ["item-box", "shell"] });
    if (!h || !h.normal || Math.abs(h.normal.y) > GL.wallNy) continue;
    let ov = null; // a rival tank's side is a face that moves: judged by closing speed, bumped off, never a wall to steer along
    if (h.id && h.id !== self.id && !String(h.id).startsWith(self.id + "/")) {
      const o2 = ctx.getObject(h.id);
      if (o2?.tags?.includes?.("tank")) ov = o2.velocity ?? { x: 0, y: 0, z: 0 };
      else if (o2) {
        const stat = o2.physics === "static" || o2.physics?.body === "static";
        if (!stat && o2.physics?.body && o2.physics.body !== "static") continue;
      }
    } else if (h.id) continue;
    const nl = Math.hypot(h.normal.x, h.normal.z) || 1, gap = h.distance - len;
    if (!wall || gap < wall.gap) wall = { n: { x: h.normal.x / nl, z: h.normal.z / nl }, gap, ov };
  }
  // the verge line (Tank Racer's hedge): past road half-width + vergeM from the loop (or the gully lane), a virtual
  // face on the road's edge turns the tank back along the road, so an overrun corner costs speed, never the race
  if (GL.vergeM != null) {
    const c0 = nearestCenter(f), g0 = nearestGully(f), hw = TRACK.width / 2;
    const useG = g0 && g0.d - g0.hw < c0.d - hw, cc = useG ? g0 : c0, lim = (useG ? g0.hw : hw) + GL.vergeM;
    if (cc.d > lim) {
      const gap = -(cc.d - lim) * GL.vergeK; // deeper past the line = a harder shove back
      if (!wall || gap < wall.gap) wall = { n: { x: (cc.x - f.x) / cc.d, z: (cc.z - f.z) / cc.d }, gap, verge: true };
    }
  }
  if (!wall) return;
  const n = wall.n, ov = wall.ov, vin = (vel.x - (ov?.x ?? 0)) * n.x + (vel.z - (ov?.z ?? 0)) * n.z, touching = wall.gap < GL.touch;
  if (vin >= -0.05 && !touching) return;
  let vx = vel.x - n.x * Math.min(0, vin) * (1 + GL.bounce), vz = vel.z - n.z * Math.min(0, vin) * (1 + GL.bounce);
  if (touching) { const embed = Math.max(0, -wall.gap); const out = Math.max(0, GL.push + (wall.verge ? -wall.gap : embed * DEPEN.shoveK) - (vx * n.x + vz * n.z)); vx += n.x * out; vz += n.z * out; }
  if (!wall.verge && wall.gap < -DEPEN.minM) { const lift = Math.min(-wall.gap + DEPEN.clearM, DEPEN.liftMaxM); self.feetPosition = { x: f.x + n.x * lift, y: f.y, z: f.z + n.z * lift }; }
  let tx = -n.z, tz = n.x;
  const sAl = vel.x * tx + vel.z * tz, c = nearestCenter(f);
  const sign = spH > 1.5 && Math.abs(sAl) > 0.3 * spH ? Math.sign(sAl) : Math.sign(c.dx * tx + c.dz * tz || 1) * (m.thr < -0.05 ? -1 : 1);
  tx *= sign; tz *= sign;
  const want = ov ? 0 : Math.max(spH * GL.keep, trying ? GL.minSpeed : 0), cur = vx * tx + vz * tz;
  if (cur < want) { vx += tx * (want - cur); vz += tz * (want - cur); }
  self.velocity = { x: vx, y: vel.y, z: vz };
  m.glanceUntil = now + GL.skidMs;
  if (!ov && trying && fh.x * n.x + fh.z * n.z < 0) { // nose into the face: swing it along
    const ts = m.thr >= 0 ? 1 : -1, gx = tx * ts, gz = tz * ts;
    const err = Math.atan2(fh.z * gx - fh.x * gz, fh.x * gx + fh.z * gz);
    const tgt = clamp(err * GL.align, -GL.alignMax, GL.alignMax);
    self.angularVelocity = { x: w.x, y: w.y + (tgt - w.y) * Math.min(1, dt * 10), z: w.z };
  }
  const SP = GL.slowPin; // pinned slow on a face: shove toward the centreline (never waits for a rescue)
  if (SP && trying && spH < SP.speed) { m.pinT = (m.pinT ?? 0) + dt; if (m.pinT > SP.sec) { const v2 = self.velocity, cl = Math.hypot(c.dx, c.dz) || 1, rs = m.thr < -0.05 ? -1 : 1;
    // tangled with a rival: shove down the road and off its side; on a wall: toward the centreline
    const px = ov ? (c.dx / cl) * rs * SP.centre + n.x * SP.centre * 0.6 : c.d > 0.5 ? (c.x - f.x) / c.d * SP.centre : 0;
    const pz = ov ? (c.dz / cl) * rs * SP.centre + n.z * SP.centre * 0.6 : c.d > 0.5 ? (c.z - f.z) / c.d * SP.centre : 0;
    self.velocity = { x: v2.x + px, y: v2.y, z: v2.z + pz }; m.pinT = 0; self.state.pins = (self.state.pins ?? 0) + 1; } } else m.pinT = 0;
  if (now > (m.inGlance ?? 0)) self.state.glances = (self.state.glances ?? 0) + 1; // one per contact, not per tick
  m.inGlance = now + 400;
}
function land(ctx, m) {
  const f = ctx.self.feetPosition, k = clamp((m.air - T.land.minAir) / 0.8 + Math.min(1, -(m.vyMin ?? 0) / 14), 0.3, 1);
  ctx.emit("playSound", { clip: SFX.land, position: f, volume: 0.5 + 0.5 * k, pitch: 0.9 + ctx.random() * 0.15, maxDistance: 80 });
  ctx.emit("fx", { position: f, script: FX.land });
  if (ctx.self.controller) ctx.emit("screenShake", { intensity: T.land.shake * k, duration: 0.25 }, { audience: { player: ctx.self.controller } });
}
function reset(ctx) {
  const s = ctx.self.state; if (s.frozen) return;
  const c = nearestCenter(ctx.self.feetPosition);
  ctx.self.feetPosition = { x: c.x, y: groundY(ctx, c.x, c.z) + 1.2, z: c.z };
  ctx.self.rotation = { yaw: yawToward(c.dx, c.dz), pitch: 0, roll: 0 };
  const tl = Math.hypot(c.dx, c.dz) || 1, rv = (T.recover?.resetSpeed ?? 0) * (s.bot && !ctx.self.controller ? 1 : 0.5); // set down rolling on, not parked
  ctx.self.velocity = { x: (c.dx / tl) * rv, y: 0, z: (c.dz / tl) * rv };
  ctx.self.angularVelocity = { x: 0, y: 0, z: 0 };
  s.stunUntil = 0; s.resets = (s.resets ?? 0) + 1;
  M(ctx).flipT = 0; M(ctx).stuckT = 0;
}

export const ears = {
  "tank:hit": (ctx, p = {}) => takeHit(ctx, p, ctx.self),
};

// The hit itself, as a function of the tank that took it: `self` is the victim (ctx.self unless a weapon
// routed it here). Everything else comes from the firing tank's ctx, which is the handle we have on the
// clock, the emitter and the place's race table.
function takeHit(ctx, p = {}, self = ctx.self) {
  const s = self.state, now = ctx.now(), pos = self.feetPosition, at = { x: pos.x, y: pos.y + 1.2, z: pos.z };
  if ((s.shieldUntil ?? 0) > now) {
    s.shieldUntil = 0; // a shield absorbs one hit (scripts/item-shield.js pops the bubble)
    ctx.emit("fx", { position: at, script: FX.shieldPing });
    ctx.emit("playSound", { clip: SFX.shield, position: at, volume: 0.8 });
    return;
  }
  const H0 = T.hits[p.kind] ?? T.hits.shell, m = M(self), HH = !s.arcade && !s.bot ? T.humanHit : null;
  const H = HH ? { ...H0, stall: H0.stall * HH.stallMul, spin: H0.spin * HH.spinMul, push: H0.push * HH.pushMul, hop: H0.hop * HH.hopMul, keep: Math.max(HH.keepMin, H0.keep ?? T.hitKeep) } : H0;
  m.hitAt = now;
  const d = p.dir && Number.isFinite(p.dir.x) ? normalize({ x: p.dir.x, y: 0, z: p.dir.z }) : rotate(self.rotation, { x: 0, y: 0, z: 1 });
  const v = self.velocity ?? { x: 0, y: 0, z: 0 };
  const immune = now < (m.immuneUntil ?? 0);
  if (!immune) {
    s.stunUntil = now + H.stall; s.stunKind = p.kind ?? "shell";
    m.stunMs = H.stall; m.spinDeg = H.spin; m.immuneUntil = now + H.stall + T.hitImmuneMs;
    const right = rotate(self.rotation, { x: 1, y: 0, z: 0 });
    m.spinSign = dot(d, right) >= 0 ? -1 : 1;
    // the spin-out lands facing down the road: the turn is the nominal spin rounded to whatever ends on the track's heading
    const fw = rotate(self.rotation, { x: 0, y: 0, z: -1 }), c = nearestCenter(pos), y0 = yawToward(fw.x, fw.z);
    const base = (((m.spinSign * (yawToward(c.dx, c.dz) - y0)) % 360) + 360) % 360;
    m.spinY0 = y0; m.spinAt = now; m.spinTotal = base + 360 * Math.max(0, Math.round((H.spin - base) / 360));
    const keep = H.keep ?? T.hitKeep; if (!s.arcade) self.velocity = { x: v.x * keep + d.x * H.push, y: Math.max(v.y, 0) + H.hop, z: v.z * keep + d.z * H.push };
  } else if (!s.arcade) self.velocity = { x: v.x + d.x * H.push * 0.4, y: v.y, z: v.z + d.z * H.push * 0.4 }; // a jolt only: no stall chains
  if (p.kind !== "oil") {
    ctx.emit("fx", { position: at, script: FX.hitTank });
    ctx.emit("playSound", { clip: SFX.hitTank, position: at, volume: 1, maxDistance: 120 });
  }
  if (!immune) ctx.emit("fx", { position: at, script: FX.stunSmoke, attachTo: self.id });
  // a fireball over the turret, where the chase camera and every rival can see it (the hull hides the one at its core)
  if (p.kind !== "oil") ctx.emit("fx", { position: { x: pos.x, y: pos.y + 2.4, z: pos.z }, script: FX.hitBlast });
  // the HUD's hit banner reads this (scripts/ui.js): who hit you, with what
  const byName = ctx.place.state.race?.standings?.find((x) => x.id === p.from)?.name ?? null;
  s.lastHit = { kind: p.kind ?? "shell", by: byName, at: now };
  if (self.controller) {
    const who = { audience: { player: self.controller } }, big = p.kind === "homing" || p.kind === "mine", sk = T.humanHit?.shake ?? 1;
    ctx.emit("screenShake", { intensity: (big ? 1 : 0.75) * sk, duration: big ? 0.45 : 0.3 }, who);
    ctx.emit("screenFlash", { color: p.kind === "oil" ? "oklch(0.35 0.02 260)" : "oklch(0.72 0.19 45)", duration: 0.28, intensity: big ? 0.6 : 0.42 }, who);
    ctx.emit("cameraPunch", { direction: { x: d.x, y: 0.25, z: d.z }, intensity: (big ? 1.1 : 0.8) * sk }, who);
    ctx.emit("hitstop", { duration: 0.06 }, who);
    ctx.emit("haptic", { kind: "heavy" }, who);
    if (p.kind !== "oil") ctx.emit("playSound", { clip: SFX.hitMe, volume: 0.85 }, who);
  }
  s.hitsTaken = (s.hitsTaken ?? 0) + 1;
  const k = p.kind ?? "shell", fromBot = !!(p.from && ctx.getObject(p.from)?.state?.bot);
  const hb = { ...(s.hitsBy ?? {}) }, key = k + (fromBot ? ":bot" : ":human"); hb[key] = (hb[key] ?? 0) + 1; s.hitsBy = hb; // per-kind, per-source tally for review
}

// an arcade bot (kinematic, moved by scripts/bot-drive.js): the gun, engine note, belts, exhaust and dust off its speed
function arcade(ctx, m, now, dt) {
  const s = ctx.self.state, sp = Math.abs(s.speed ?? 0), boost = (s.boostUntil ?? 0) > now, stunned = (s.stunUntil ?? 0) > now;
  gun(ctx, m, dt);   // a bot's barrel points where it is aiming, and its shot comes off that barrel
  if (boost && !m.wasTurbo) ctx.emit("playSound", { clip: SFX.turbo, position: ctx.self.feetPosition, volume: 0.7, follow: true, maxDistance: 60 });
  m.wasTurbo = boost;
  if (now - m.sentAt < 200) return;
  m.sentAt = now;
  if (!!s.turboOn !== boost) s.turboOn = boost;
  const A = T.audio, active = !s.frozen && !stunned;
  const pitch = Math.round((A.idle + (A.top - A.idle) * clamp(sp / T.topSpeed, 0, 1.3) + (boost ? A.turbo : 0) + (active ? 0.05 : 0)) * 50) / 50;
  if (ctx.self.audio && Math.abs(m.pitch - pitch) >= 0.02) { m.pitch = pitch; ctx.self.audio.pitch = pitch; ctx.self.audio.gain = A.gain * (active ? 1.15 : 0.85); }
  treadRates(ctx, m, s.frozen ? 0 : sp, 0);
  const mode = boost ? "turbo" : active && sp > 1 ? "drive" : "idle";
  if (mode !== m.fxMode) { m.fxMode = mode; const e = child(ctx, "exhaust"); if (e) e.fx = { script: mode === "turbo" ? FX.exhaustTurbo : mode === "drive" ? FX.exhaustDrive : FX.exhaustIdle }; }
  const dusty = sp > 4;
  if (dusty !== m.dust) { m.dust = dusty; const d = child(ctx, "dust"); if (d) d.fx = dusty ? { script: FX.dust } : null; }
}

export function update(ctx, dt) {
  const self = ctx.self, s = self.state, m = M(ctx), now = ctx.now();
  paint(ctx);
  const driven = self.controller != null;
  if (!driven && s.bot) readAi(ctx, m);
  else if (!driven) { m.thr = 0; m.steer = 0; m.boost = false; }
  if (s.arcade && !driven) return arcade(ctx, m, now, dt); // scripts/bot-drive.js moves this hull; here only its dressing

  // a force entry this script does not own (an older build's) would drive the hull forever: drop it
  for (const key of Object.keys(self.forces ?? {})) if (!OWN.has(key) && self.forces[key]) self.forces[key] = null;
  const rot = self.rotation, f = self.feetPosition;
  const up = rotate(rot, { x: 0, y: 1, z: 0 }), fwd = rotate(rot, { x: 0, y: 0, z: -1 }), right = rotate(rot, { x: 1, y: 0, z: 0 });
  let vel = self.velocity ?? { x: 0, y: 0, z: 0 }, w = self.angularVelocity ?? { x: 0, y: 0, z: 0 };
  // contact soften (tank.yml contactSoften): a kinematic bot hull shoves a human like a wall on wheels; cut that jolt
  const CS = T.contactSoften;
  if (CS && driven && !s.bot) {
    if (now >= (m.nearAt ?? 0)) { m.nearAt = now + 200; m.nearTank = ctx.query({ tags: ["tank"], radius: CS.radius, select: "ids" }).length > 0; }
    const pv = m.prevV, pw = m.prevW;
    if (m.nearTank && pv && now - (m.hitAt ?? -1e9) > 200 && now > (s.stunUntil ?? 0) + 400 && now - (m.kickAt ?? -1e9) > 1000 + (T.unstick.cooldown * 1000)) {
      const dx = vel.x - pv.x, dz = vel.z - pv.z, dl = Math.hypot(dx, dz);
      if (dl > CS.jump) { const k = (CS.jump + (dl - CS.jump) * CS.keep) / dl; vel = { x: pv.x + dx * k, y: vel.y, z: pv.z + dz * k }; self.velocity = vel; }
      if (pw && Math.abs(w.y - pw.y) > CS.spin) { w = { x: w.x, y: pw.y + Math.sign(w.y - pw.y) * CS.spin, z: w.z }; self.angularVelocity = w; }
    }
    m.prevV = { x: vel.x, z: vel.z }; m.prevW = { y: w.y };
  }
  const com = add(f, { x: up.x * T.comY, y: up.y * T.comY, z: up.z * T.comY });
  const vf = dot(vel, fwd);
  const stunned = now < (s.stunUntil ?? 0), frozen = !!s.frozen;
  const parked = !driven && !s.bot;

  // turbo: SHIFT drains the meter over turboSeconds, refills over turboRefill; an item boost rides free.
  // The meter lives HERE, not in state. It used to be re-derived every frame from state.turbo, which is the
  // coarse 1/50 value the HUD reads: the drain is dt/2 (0.0086 a frame) and the quantum is 0.02, so the
  // rounded value snapped back to a full tank sixty times a second and `state.turbo` read exactly 1.0 at
  // every sample of a four-second boost. Turbo was a free speed button. state.turbo is now only the report.
  // the meter fills at a grid park (state.gridPark, set by the referee and cleared here at GO) and nowhere else
  if (frozen && !m.wasFrozen && s.gridPark) { m.turbo = 1; s.turbo = 1; }
  if (!frozen && m.wasFrozen && s.gridPark) { m.turbo = 1; s.turbo = 1; s.gridPark = false; }
  m.wasFrozen = frozen;
  const wantTurbo = m.boost && !frozen && !stunned && m.thr > 0.1 && m.turbo > 0.01;
  const itemBoost = (s.boostUntil ?? 0) > now;
  const turbo = wantTurbo || itemBoost;
  const tb = frozen ? m.turbo : wantTurbo && !itemBoost ? Math.max(0, m.turbo - dt / T.turboSeconds) : Math.min(1, m.turbo + dt / T.turboRefill);
  m.turbo = tb;
  const tq = Math.round(tb * 50) / 50;
  if (s.turbo !== tq) s.turbo = tq;
  if (!!s.turboOn !== turbo) s.turboOn = turbo;
  if (turbo && !m.wasTurbo) ctx.emit("playSound", { clip: SFX.turbo, position: f, volume: 0.7, follow: true, maxDistance: 60 });
  m.wasTurbo = turbo;

  // The surface under the belts (tank.yml surface): on the tarmac everything is as tuned, off it the track
  // digs in — less grip, a lower belt speed and a ride that wanders — so leaving the road costs you the lap
  // time without stopping you dead.
  //
  // The gully lane is a THIRD surface, not the grass. It is a graded gravel haul road, cut and levelled on
  // purpose, and it is off the loop by construction (nearestCenter only knows the loop's own points), so it
  // used to inherit the grass row wholesale — including its 0.6 speed cap, which pinned the lane at 13.2 m/s
  // and measured 13.4. A shortcut 42 m shorter is worth nothing at 13.4: it needs 15.65 m/s sustained to be
  // worth the reference's three seconds, and that is 0.71 of tarmac. `surface.lane` is the lane's own row.
  // The grass is left exactly as rough as it was, which is the point: the shortcut is a gamble you take at a
  // cost, not a field that happens to be short.
  const SU = T.surface;
  const inGully = !!GPTS.length && nearestGully(f).d <= GHW + (SU.lane?.shoulderM ?? 0);
  const surf = inGully ? (SU.lane ?? SU) : SU;
  const road = !SU || (!inGully && nearestCenter(f).d <= SU.roadM);
  const gripK = road ? 1 : surf.grip;
  const rough = road ? 0 : surf.bump;

  // belts: throttle x top, split by steer (pivot turn standing, gentler at speed), shifted under the cap
  m.steerS += (m.steer - m.steerS) * Math.min(1, T.steerRate * dt);
  const top = (turbo ? T.turboSpeed : T.topSpeed) * ((s.blindUntil ?? 0) > now ? (IT.smoke?.slow ?? 1) : 1) * (road ? 1 : surf.speed);
  const base = m.thr >= 0 ? m.thr * top : m.thr * T.reverse;
  const k = clamp(Math.abs(vf) / T.topSpeed, 0, 1);
  const split = m.steerS * (T.pivotTurn + (T.speedTurn - T.pivotTurn) * k);
  let vL = base - split, vR = base + split;
  const over = Math.max(vL, vR) - top; if (over > 0) { vL -= over; vR -= over; }
  const underR = -T.reverse - Math.min(vL, vR); if (underR > 0 && base < 0) { vL += underR; vR += underR; }
  const active = !frozen && !stunned && !parked && (Math.abs(m.thr) > 0.05 || Math.abs(m.steerS) > 0.05);
  const capD = T.driveCap * (turbo ? T.turboDriveMul : 1);

  // six contacts
  let grounded = 0;
  for (let i = 0; i < T.contacts.length; i++) {
    const [cx, cz] = T.contacts[i], key = "c" + i;
    const origin = add(f, rotate(rot, { x: cx, y: T.rayH, z: cz }));
    // The belt presses on the ROAD, so this ray asks for the terrain and nothing else: physicsOnly alone would
    // mean "bodies but no ground" (the wall probes' sense of it) and the hull would find no contacts at all,
    // fall through its own suspension and slide across the map sideways at walking pace.
    const hit = raycast(ctx, origin, { x: -up.x, y: -up.y, z: -up.z }, { distance: T.rest + 0.25, terrain: true, bodies: "none" });
    if (!hit || hit.distance >= T.rest) { if (self.forces[key]) self.forces[key] = null; continue; }
    grounded++;
    const n = hit.normal ?? { x: 0, y: 1, z: 0 }, p = hit.position;
    const r = sub(p, com), pv = add(vel, cross(w, r));
    // off the road each belt rides over ground that is not flat: a slow wander in the ride height, so the
    // hull rocks and the camera shakes without the contact ever dropping out
    const comp = T.rest - hit.distance + (rough ? rough * Math.sin(now * 0.006 * i + now * 0.001 * SU.bumpHz * 6.283) : 0);
    const load = Math.max(0, T.spring * comp - T.damper * dot(pv, n));
    // belt drive / brake along the hull forward projected on the ground
    const { fg, sg } = contactFrame(fwd, right, n); // sg = right on the ground
    const vfc = dot(pv, fg);
    let Fx;
    if (active) { const tgt = cx < 0 ? vL : vR; const cap = Math.min(capD, T.grip * load); Fx = clamp(T.kx * (tgt - vfc), -cap, cap) * gripK; }
    else { const cap = Math.min(frozen || parked ? T.brakeCap : stunned ? T.coastCap * 0.5 : T.coastCap, T.grip * load * (parked ? 0.35 : 1)); Fx = clamp(-T.kx * vfc * (frozen || parked ? 3 : 1), -cap, cap) * gripK; }
    // side grip: slip read mostly at the hull, so the tank pivots; stunned tanks slide
    const vs = dot(vel, sg) + T.sideLever * dot(cross(w, r), sg);
    const gs = T.sideGrip * gripK * (stunned ? 0.2 : now < (m.glanceUntil ?? 0) ? T.glance.skidGrip : 1); // glancing off a face: the belts skid along it
    const Fy = clamp(-T.ky * vs, -gs * load, gs * load);
    const force = { x: n.x * load + fg.x * Fx + sg.x * Fy, y: n.y * load + fg.y * Fx + sg.y * Fy, z: n.z * load + fg.z * Fx + sg.z * Fy };
    const lift = T.sideLift;
    const at = { x: p.x + (com.x - p.x) * 0 + up.x * lift * dot(sub(com, p), up), y: p.y + up.y * lift * dot(sub(com, p), up), z: p.z + up.z * lift * dot(sub(com, p), up) };
    self.forces[key] = { force, position: at };
  }
  // airborne -> landing thump
  if (!grounded) { m.air = (m.air ?? 0) + dt; m.vyMin = Math.min(m.vyMin ?? 0, vel.y); }
  else { if ((m.air ?? 0) > T.land.minAir) land(ctx, m); m.air = 0; m.vyMin = 0; }
  glance(ctx, m, vel, w, fwd, stunned, parked, frozen, dt, now);
  // bot assist (tank.yml botAssist): the bot's belts hold its asked heading like a racing line on rails: a yaw-rate
  // servo toward ai.hdg (capped by lateral grip at speed) and side slip bled into forward speed, so corners never slide wide
  const BA = T.botAssist;
  if (BA && s.bot && !driven && m.hdg != null && grounded >= 3 && !stunned && !frozen && m.thr > 0.05 && now >= (m.glanceUntil ?? 0)) {
    const spA = Math.hypot(vel.x, vel.z), e = clamp(((((m.hdg - yawToward(fwd.x, fwd.z)) % 360) + 540) % 360 - 180) * Math.PI / 180, -1.5, 1.5);
    const wmax = Math.min(BA.maxRate, BA.latAccel / Math.max(1, spA)), tgt = clamp(e * BA.kp, -wmax, wmax), w2 = self.angularVelocity ?? w;
    self.angularVelocity = { x: w2.x, y: w2.y + (tgt - w2.y) * Math.min(1, dt * BA.rate), z: w2.z };
    const fl = Math.hypot(fwd.x, fwd.z) || 1, hx = fwd.x / fl, hz = fwd.z / fl, v2 = self.velocity ?? vel;
    const vs = v2.x * -hz + v2.z * hx, vfw = v2.x * hx + v2.z * hz, k = Math.min(1, dt * BA.side), gain = Math.abs(vs) * k * BA.keep * (vfw >= 0 ? 1 : 0);
    self.velocity = { x: v2.x - (-hz) * vs * k + hx * gain, y: v2.y, z: v2.z - hx * vs * k + hz * gain };
  }
  // human turn servo (tank.yml humanTurn): the yaw rate follows the stick directly instead of waiting on belt torque.
  // It is NOT gated on glanceUntil, the way the bot's line servo is. A glancing tank refreshes glanceUntil every
  // frame it is alongside a face, so gating on it took the driver's steering away for as long as the tank was
  // scraping the verge — measured: a tank pushed out to 11.5 m from the centreline asked for full lock and the
  // nose never moved, sliding down the outside of every corner until R. Bounce off the hedge and drive on means
  // the driver steers off it again; the slide itself is sold by glance.skidGrip easing the side grip, not by
  // taking the stick away. glance() runs above, so this servo has the last word on the yaw rate.
  const HT = T.humanTurn;
  if (HT && driven && grounded >= 3 && !stunned && !frozen) {
    const spH = Math.hypot(vel.x, vel.z), kk = clamp(spH / T.topSpeed, 0, 1);
    const full = Math.min(HT.pivot + (HT.moving - HT.pivot) * kk, HT.latAccel / Math.max(1, spH));
    const tgt = m.steerS * full, w2 = self.angularVelocity ?? w;
    self.angularVelocity = { x: w2.x, y: w2.y + (tgt - w2.y) * Math.min(1, dt * HT.rate), z: w2.z };
    if (spH > 1 && vf > 0 && now >= (m.glanceUntil ?? 0)) {
      const fl = Math.hypot(fwd.x, fwd.z) || 1, hx = fwd.x / fl, hz = fwd.z / fl, v2 = self.velocity ?? vel;
      const vs = v2.x * -hz + v2.z * hx, kS = Math.min(1, dt * HT.side), gain = Math.abs(vs) * kS * HT.keep;
      self.velocity = { x: v2.x - (-hz) * vs * kS + hx * gain, y: v2.y, z: v2.z - hx * vs * kS + hz * gain };
    }
  }
  // climb assist: throttle held and going nowhere (a verge, kerb lip, dip, a wall's foot) -> shove up and on
  const U = T.unstick, sp0 = Math.hypot(vel.x, vel.z);
  const trying = !frozen && !stunned && !parked && Math.abs(m.thr) > 0.3;
  if (trying && sp0 < U.speed) m.stuckT = (m.stuckT ?? 0) + dt; else m.stuckT = Math.max(0, (m.stuckT ?? 0) - dt * 2);
  if (m.stuckT > U.sec && now > (m.kickAt ?? 0)) { unstick(ctx, m, fwd); m.kickAt = now + U.cooldown * 1000; }
  if (s.bot && !driven && m.stuckT > U.botResetSec) { reset(ctx); m.stuckT = 0; }
  if (s.bot && !driven && !frozen) { // grinding along a barrier reads as speed but goes nowhere: judge by ground covered
    m.winT = (m.winT ?? 0) + dt; m.winP ??= { x: f.x, z: f.z };
    if (stunned || m.thr < 0.3) { m.winT = 0; m.winP = { x: f.x, z: f.z }; }
    else if (m.winT > U.botWindowSec) { if (Math.hypot(f.x - m.winP.x, f.z - m.winP.z) < U.botWindowMin) reset(ctx); m.winT = 0; m.winP = { x: ctx.self.feetPosition.x, z: ctx.self.feetPosition.z }; }
  }
  // air drag; stun spin servo about up
  const sp = Math.hypot(vel.x, vel.z);
  self.forces.drag = sp > 0.5 ? { force: { x: -vel.x * sp * T.drag, y: 0, z: -vel.z * sp * T.drag } } : null;
  // stun spin: a PD servo on an eased yaw path from the hit heading to the road's heading (+ whole turns), so a
  // struck tank spins, slows its spin and comes out pointing down the track at its kept speed
  const R = T.recover ?? {}, spinEnd = (s.stunUntil ?? 0) + (R.settleMs ?? 0);
  if ((stunned || now < spinEnd) && grounded && m.spinTotal != null) {
    const Ts = (m.stunMs ?? 1000) / 1000, u = clamp((now - (m.spinAt ?? now)) / 1000 / Ts, 0, 1);
    const yd = m.spinY0 + m.spinSign * m.spinTotal * (1 - (1 - u) * (1 - u));
    const wd = (m.spinSign * m.spinTotal * 2 * (1 - u) / Ts) * Math.PI / 180;
    const yNow = yawToward(fwd.x, fwd.z), e = clamp(((((yd - yNow) % 360) + 540) % 360 - 180) * Math.PI / 180, -1, 1);
    self.forces.spin = { torque: { x: 0, y: T.inertia * ((R.spinKp ?? 40) * e + T.spinGain * (wd - w.y)), z: 0 } };
  } else if (self.forces.spin) self.forces.spin = null;

  // a human tank left parked on the road (AFK on the grid) is rolled onto the verge after parkSec, so the field never piles onto it
  if (!s.bot && !frozen && Math.abs(m.thr) < 0.05 && sp < 0.5 && ctx.place.state.race?.phase === "racing") {
    m.parkT = (m.parkT ?? 0) + dt;
    if (m.parkT > (T.parkSec ?? 8)) { const c = nearestCenter(f), hw = TRACK.width / 2; if (c.d < hw + 2) { const tl = Math.hypot(c.dx, c.dz) || 1, nx = -c.dz / tl, nz = c.dx / tl, sd = ((f.x - c.x) * nx + (f.z - c.z) * nz) >= 0 ? 1 : -1, o = hw + (T.parkOff ?? 4); const x = c.x + nx * sd * o, z = c.z + nz * sd * o; self.feetPosition = { x, y: groundY(ctx, x, z) + 0.8, z }; self.velocity = { x: 0, y: 0, z: 0 }; } m.parkT = 0; }
  } else m.parkT = 0;
  // flipped or buried: auto reset
  if (up.y < 0.35 && !frozen) { m.flipT += dt; if (m.flipT > T.flipResetSec) reset(ctx); } else m.flipT = 0;
  if (f.y < -30 && !frozen) reset(ctx);

  // the gun: the drum swings to whatever this tank is aiming at, for the player and for a bot alike
  gun(ctx, m, dt);

  // ~5 Hz: state rows, engine pitch, exhaust/dust riders (written on change)
  if (now - m.sentAt >= 200) {
    m.sentAt = now;
    const spd = Math.round(Math.abs(vf) * 10) / 10;
    if (Math.abs((s.speed ?? 0) - spd) >= 0.3) s.speed = spd;
    const A = T.audio, pitch = Math.round((A.idle + (A.top - A.idle) * clamp(Math.abs(vf) / T.topSpeed, 0, 1.3) + (turbo ? A.turbo : 0) + (active ? 0.05 : 0)) * 50) / 50;
    if (self.audio && Math.abs(m.pitch - pitch) >= 0.02) { m.pitch = pitch; self.audio.pitch = pitch; self.audio.gain = A.gain * (active ? 1.15 : 0.85); }
    treadRates(ctx, m, grounded ? vf : (vL + vR) / 2 * (active ? 1 : 0), grounded ? w.y : 0);
    const mode = turbo ? "turbo" : active ? "drive" : "idle";
    if (mode !== m.fxMode) { m.fxMode = mode; const e = child(ctx, "exhaust"); if (e) e.fx = { script: mode === "turbo" ? FX.exhaustTurbo : mode === "drive" ? FX.exhaustDrive : FX.exhaustIdle }; }
    const dusty = grounded >= 3 && (sp > 4 || (active && Math.abs(m.steerS) > 0.5));
    if (dusty !== m.dust) { m.dust = dusty; const d = child(ctx, "dust"); if (d) d.fx = dusty ? { script: FX.dust } : null; }
  }
}
import { raycast, getInputRay } from "builtin/physics";
