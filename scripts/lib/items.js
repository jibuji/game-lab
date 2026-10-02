// Item effects. The items lane owns this file; tank.js imports useItem and calls it when a driver
// (or the AI) presses `item` while tank.state.item is set. scripts/item-rows.js calls pickItem when a
// tank drives through a ? box. Numbers: scripts/lib/data/items.yml.
import I from "./data/items.yml";
import { rotate } from "builtin/vec3";

export const ITEMS = ["boost", "shell", "mine", "oil", "shield", "smoke"];
export const SFX = {
  pickup: "assets/audio/sfx-arcade-item-box-smash-sparkle-chime.mp3",
  boost: "assets/audio/sfx-rocket-booster-ignition-roar-whoosh.mp3",
  shell: "assets/audio/sfx-homing-missile-launch-hiss-and-lock-beep.mp3",
  shellLoop: "assets/audio/sfx-missile-flight-whistle-loop.mp3",
  mineDrop: "assets/audio/sfx-heavy-metal-landmine-drop-clank-and-arming-beep.mp3",
  mineBoom: "assets/audio/sfx-landmine-explosion-big-deep-boom-with-debris.mp3",
  oilDrop: "assets/audio/sfx-thick-oil-barrel-splash-glug.mp3",
  oilSkid: "assets/audio/sfx-tank-tracks-skidding-on-oil-screech-spin.mp3",
  shieldUp: "assets/audio/sfx-energy-shield-power-up-hum-rising.mp3",
  shieldPop: "assets/audio/sfx-energy-shield-shatter-glassy-pop.mp3",
  smoke: "assets/audio/sfx-smoke-grenade-thunk-pop-and-thick-hiss.mp3",
};
export const FX = {
  smokePop: `fx
pop puff burst=18..24 on=sphere(1) life=1.2..2 v=radial(5..9)+up(1..2) size=1.4..2.4 acc=drag(2.2)+buoy(.3) sz=$size*(.5>1.6) col=<.82,.82,.84>..<.6,.6,.63> a=0>.1:.8>.7:.5>0 rot=spin(.1) r=sprite(smoke-puff,alpha)
pop flash burst=1 life=.12 size=2.5 col=hdr(3,2.6,2) a=1>0 r=sprite(soft-disc,add)`,
  smokeCloud: `fx
pop cloud n=?mobile:18|32 on=sphere(%r|7).c(2.2) life=2.5..4 v=sdir()*.35 size=4..6 acc=curl(.2)*.4+drag(.6) sz=$size*(.7>1.15) col=<.78,.78,.8>..<.52,.53,.56> a=0>.2:.62>.8:.55>0 rot=spin(.04) r=sprite(smoke-puff,alpha)
pop wisps rate=?mobile:3|6 on=sphere(%r|7) life=2..3 v=up(.4..0.9) size=1.5..2.5 acc=curl(.4)+buoy(.2) sz=$size*(.6>1.8) col=<.85,.85,.87> a=0>.3:.4>0 r=sprite(smoke-puff,alpha)`,
  pickup: `fx
pop shards burst=14..20 life=.5..0.9 v=sdir()*(4..7)+up(3) size=.1..0.18 spin=-9..9 tint=<.3,.45,1>..<1,.8,.2> acc=grav()*.8+drag(.6) col=$tint sz=$size rot=$age*$spin a=1>.7:1>0 r=sprite(shard,alpha)
pop stars burst=10..14 life=.3..0.6 v=sdir()*(3..6) size=.12..0.2 acc=drag(2) col=hdr(4,3.4,1.4) a=1>0 sz=$size*(1>.2) r=sprite(mote,add)
pop pop burst=1 life=.18 size=2.6 sz=$size*(.5>1.4) col=hdr(2,2.4,4) a=.8>0 r=sprite(soft-disc,add)`,
  boost: `fx
pop flame burst=16..22 life=.2..0.4 v=<%dir|0,0,1>*(6..11)+sdir()*1.5 size=.4..0.7 sz=$size*(1>.3) col=hdr(5,2.8,.9)>hdr(1.8,.5,.1) a=1>0 rot=spin(.5) r=sprite(flame-wisp,add)
pop ring burst=1 life=.25 size=3 sz=$size*(.4>1.5) col=hdr(4,2.6,.8) a=.8>0 r=sprite(soft-disc,add)`,
  shellTrail: `fx
pop core n=1 local at=point().c(.25) size=.7 sz=$size*flick(12,.25) col=hdr(6,1.6,.6) a=1 r=sprite(soft-disc,add)
pop smoke rate=?mobile:22|40 on=point() life=.35..0.7 v=sdir()*.3 size=.18..0.3 acc=buoy(.3)+drag(2) sz=$size*(.8>2.6) col=<.85,.82,.78> a=.5>0 r=sprite(smoke-puff,alpha)`,
  mineBlink: `fx
pop blink n=1 local at=point().c(.42) size=.55 sz=$size*flick(2.5,.6) col=hdr(5,.5,.3) a=flick(2.5,.8) r=sprite(soft-disc,add)`,
  mineBoom: `fx
pop flash burst=1 life=.15 size=4 sz=$size*(1>1.6) col=hdr(6,3.4,1.1) a=1>0 r=sprite(soft-disc,add)
pop fire burst=14..18 life=.25..0.5 v=up(4..7)+sdir()*(2..4) size=.8..1.3 acc=buoy(1)+drag(2) sz=$size*(.6>1.5) col=hdr(4.5,2.2,.5)>hdr(1.2,.3,.05) a=1>0 rot=spin(.4) r=sprite(flame-wisp,add)
pop clods burst=16..22 life=.7..1.2 v=up(6..10)+sdir()*(2..4) size=.1..0.18 spin=-9..9 acc=grav() col=<.34,.28,.2> a=1 sz=$size rot=$age*$spin floor=stick r=sprite(chip,alpha)
pop smoke burst=10..14 life=1.4..2.4 v=up(2..3.5)+sdir()*1.5 size=.8..1.3 acc=buoy(.5)+curl(.3)+drag(1.2) sz=$size*(.6>2.6) col=<.14,.13,.12> a=0>.6:.1>.6:.3>0 rot=spin(.2) r=sprite(smoke-puff,alpha)
pop light burst=1 life=.3 r=light(<1,.55,.2>,70,16)`,
  oilSplash: `fx
pop drops burst=12..16 life=.4..0.7 v=up(2..3.5)+sdir()*(1.5..3) size=.08..0.14 acc=grav() col=<.05,.05,.07> a=1 sz=$size floor=die r=sprite(droplet,alpha,velocity,.02)`,
  shieldUp: `fx
pop ring burst=1 life=.35 size=6 sz=$size*(.3>1.2) col=hdr(.8,2.2,5) a=.9>0 r=sprite(soft-disc,add)
pop motes burst=16..22 life=.4..0.8 on=sphere(2.6) v=radial(-2) size=.08..0.14 col=hdr(1.2,2.6,5) a=1>0 r=sprite(mote,add)`,
  shieldPop: `fx
pop shards burst=18..24 on=sphere(2.4) life=.4..0.8 v=radial(5..8) size=.12..0.22 spin=-9..9 acc=drag(1.2) col=hdr(1,2.2,4.5) sz=$size rot=$age*$spin a=1>0 r=sprite(shard,add)`,
};

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const yawToward = (dx, dz) => (Math.atan2(-dx, -dz) * 180) / Math.PI;
function groundY(ctx, x, z) { let h = null; try { h = ctx.place.terrain?.heightAt?.(x, z); } catch {} return Number.isFinite(h) ? h : 0; }

// a weighted draw by race position: the leader's hand is weak, the back of the pack gets boosts and shells
export function bandOf(ctx, tankId) {
  const st = ctx.place.state.race?.standings ?? [], me = st.find((s) => s.id === tankId);
  if (!me || st.length < 2) return "mid";
  const f = (me.pos - 1) / (st.length - 1);
  return me.pos === 1 ? "leader" : f < I.bands.front ? "front" : f < I.bands.mid ? "mid" : "back";
}
export function pickItem(ctx, tankId) {
  const w = I.weights[bandOf(ctx, tankId)] ?? I.weights.mid;
  let sum = 0; for (const k of ITEMS) sum += w[k] ?? 0;
  let r = ctx.random() * sum;
  for (const k of ITEMS) { r -= w[k] ?? 0; if (r <= 0) return k; }
  return "boost";
}

function sound(ctx, clip, position, volume = 0.8, maxDistance = 90) { ctx.emit("playSound", { clip, position, volume, maxDistance, pitch: 0.94 + ctx.random() * 0.12 }); }
function driver(ctx, tank, name, payload) { if (tank.controller) ctx.emit(name, payload, { audience: { player: tank.controller } }); }

// hazards on the road are capped: the oldest goes first
function capHazards(ctx) {
  const hz = ctx.query({ tags: ["item-hazard"], radius: 3000 });
  if (hz.length < I.maxHazards) return;
  hz.sort((a, b) => (a.state?.at ?? 0) - (b.state?.at ?? 0));
  for (let i = 0; i <= hz.length - I.maxHazards; i++) ctx.destroy(hz[i].id);
}
function behind(ctx, tank, d) {
  const f = tank.feetPosition, b = rotate(tank.rotation, { x: 0, y: 0, z: 1 }), L = Math.hypot(b.x, b.z) || 1;
  const x = f.x + (b.x / L) * d, z = f.z + (b.z / L) * d;
  return { x, y: groundY(ctx, x, z), z };
}
// the homing shell's mark: mid/back shells (shell.huntLeader) hunt the leader through the pack, others the racer one
// place ahead; the leader's shell takes whoever sits in front
function shellTarget(ctx, tank) {
  const st = ctx.place.state.race?.standings ?? [], me = st.find((s) => s.id === tank.id);
  if (me && me.pos > 2 && (I.shell.huntLeader ?? []).includes(bandOf(ctx, tank.id))) {
    const lead = st.filter((s) => s.finishedAt == null && s.pos < me.pos).sort((a, b) => a.pos - b.pos)[0];
    if (lead && ctx.getObject(lead.id)) return lead.id;
  }
  if (me && me.pos > 1) { const a = st.find((s) => s.pos === me.pos - 1 && s.finishedAt == null); if (a && ctx.getObject(a.id)) return a.id; }
  const f = tank.feetPosition, fw = rotate(tank.rotation, { x: 0, y: 0, z: -1 });
  let best = null, bd = I.shell.aheadRange;
  for (const t of ctx.query({ tags: ["tank"], radius: I.shell.aheadRange })) {
    if (t.id === tank.id) continue;
    const dx = t.feetPosition.x - f.x, dz = t.feetPosition.z - f.z, d = Math.hypot(dx, dz) || 1;
    if ((dx * fw.x + dz * fw.z) / d > I.shell.aheadCone && d < bd) { bd = d; best = t.id; }
  }
  return best;
}

// wave 10: a chaser's mine/oil is lobbed onto the leader's road ahead (items.yml lob); null = drop behind as before
function lobSpot(ctx, tank) {
  const L = I.lob; if (!L || !(L.bands ?? []).includes(bandOf(ctx, tank.id))) return null;
  const st = ctx.place.state.race?.standings ?? [], me = st.find((s) => s.id === tank.id), lead = st.find((s) => s.pos === 1 && s.finishedAt == null);
  if (!me || !lead || lead.id === tank.id || me.finishedAt != null) return null;
  if (Number.isFinite(lead.prog) && Number.isFinite(me.prog) && lead.prog - me.prog > L.range) return null;
  const t = ctx.getObject(lead.id); if (!t || (t.state?.shieldUntil ?? 0) > ctx.now()) return null;
  const f = t.feetPosition, v = t.velocity ?? { x: 0, z: 0 }, sp = Math.hypot(v.x, v.z);
  let dx, dz; if (sp > 3) { dx = v.x / sp; dz = v.z / sp; } else { const fw = rotate(t.rotation, { x: 0, y: 0, z: -1 }), l = Math.hypot(fw.x, fw.z) || 1; dx = fw.x / l; dz = fw.z / l; }
  const d = Math.max(L.minAhead, sp * L.lead), j = (ctx.random() * 2 - 1) * L.lat, x = f.x + dx * d - dz * j, z = f.z + dz * d + dx * j;
  return { x, y: groundY(ctx, x, z), z };
}

export function useItem(ctx, tank, item) {
  const s = tank.state, now = ctx.now();
  if (!item) return;
  // The roll. A press inside the 900 ms the HUD's roulette is still turning is refused — and the refusal used
  // to be silent: no effect, no log line, nothing on the HUD, so a player who picked a box up and pressed E
  // straight away was told nothing at all. It cost a whole race to notice.
  //
  // It is still refused rather than queued. Queueing would spend the item on a later tick, at a different
  // place on the road, against a different rival — the whole reason an item is an item is that you chose
  // the moment. So the press says "not yet" instead: `itemWaitAt` is what scripts/ui.js turns into a banner
  // and a flash on the slot, and the roll itself is visible, so the 900 ms is now a rule the player can see.
  if (now < (s.itemAt ?? 0)) {
    s.itemWaitAt = now;
    ctx.log("item refused", { name: s.racerName, item, leftMs: Math.round((s.itemAt ?? 0) - now) });
    return;
  }
  s.item = null; s.itemWaitAt = 0;
  const f = tank.feetPosition, rot = tank.rotation;
  const fw = rotate(rot, { x: 0, y: 0, z: -1 }), fl = Math.hypot(fw.x, fw.z) || 1, fx = fw.x / fl, fz = fw.z / fl;
  const at = { x: f.x, y: f.y + 1.2, z: f.z };
  if (item === "boost") {
    const B = I.boost[bandOf(ctx, tank.id)] ?? I.boost.mid;
    s.boostUntil = now + B.seconds * 1000;
    const v = tank.velocity ?? { x: 0, y: 0, z: 0 };
    tank.velocity = { x: v.x + fx * B.kick, y: v.y, z: v.z + fz * B.kick };
    ctx.emit("fx", { position: { x: f.x - fx * 3, y: f.y + 1, z: f.z - fz * 3 }, script: FX.boost, params: { dir: { x: -fx, y: 0.1, z: -fz } } });
    sound(ctx, SFX.boost, at, 0.9);
    driver(ctx, tank, "cameraPunch", { direction: { x: 0, y: 0, z: -1 }, intensity: 0.3 });
    driver(ctx, tank, "haptic", { kind: "medium" });
  } else if (item === "shell") {
    const target = shellTarget(ctx, tank);
    // its life covers the track gap to its mark (any range), within shell.life..maxLife
    const st = ctx.place.state.race?.standings ?? [], me = st.find((r) => r.id === tank.id), tr = st.find((r) => r.id === target);
    const gap = me && tr && Number.isFinite(tr.prog) && Number.isFinite(me.prog) ? Math.max(0, tr.prog - me.prog) : 0;
    const life = clamp(gap / I.shell.closing + I.shell.lifePad, I.shell.life, I.shell.maxLife);
    const v = tank.velocity ?? { x: 0, y: 0, z: 0 }, along = Math.max(0, v.x * fx + v.z * fz), sp = I.shell.launchSpeed + along;
    const p = { x: f.x + fx * 3.6, y: f.y + 1.9, z: f.z + fz * 3.6 };
    const sid = ctx.spawn({
      tags: ["item-shell", "homing"], lifetime: life + 1, feetPosition: p, rotation: { yaw: yawToward(fx, fz) },
      primitive: { kind: "scripted", script: "scripts/item-geo.js", params: { part: "missile" } }, material: { pbr: true }, castShadow: false,
      fx: { script: FX.shellTrail },
      audio: { clip: SFX.shellLoop, loop: true, gain: 0.35, spatial: true, maxDistance: 45 },
      behavior: "scripts/item-homing.js",
      state: { ownerId: tank.id, targetId: target, vel: { x: fx * sp, y: 0, z: fz * sp }, born: now, life },
    });
    const mark = target ? ctx.getObject(target) : null; // the mark's HUD reads this: INCOMING until the shell bursts or its life ends
    if (mark) mark.state.homingIn = { id: sid, until: now + life * 1000 };
    sound(ctx, SFX.shell, p, 0.9, 110);
    ctx.emit("fx", { position: p, script: FX.boost, params: { dir: { x: -fx, y: 0.2, z: -fz } } });
  } else if (item === "smoke") {
    capHazards(ctx);
    const p = behind(ctx, tank, I.smoke.drop);
    ctx.spawn({
      tags: ["item-hazard", "item-smoke"], lifetime: I.smoke.life, feetPosition: p,
      fx: { script: FX.smokeCloud, params: { r: I.smoke.radius } },
      audio: { clip: "assets/audio/sfx-thick-smoke-hiss-loop.mp3", loop: true, gain: 0.25, spatial: true, maxDistance: 40 },
      behavior: "scripts/item-smoke.js",
      state: { ownerId: tank.id, at: now },
    });
    ctx.emit("fx", { position: { x: p.x, y: p.y + 1.5, z: p.z }, script: FX.smokePop });
    sound(ctx, SFX.smoke, p, 0.9);
    driver(ctx, tank, "haptic", { kind: "light" });
  } else if (item === "mine") {
    capHazards(ctx);
    const lob = lobSpot(ctx, tank), p = lob ?? behind(ctx, tank, I.mine.drop);
    ctx.spawn({
      tags: ["item-hazard", "item-mine"], lifetime: I.mine.life, feetPosition: p, rotation: { yaw: ctx.random() * 360 },
      primitive: { kind: "scripted", script: "scripts/item-geo.js", params: { part: "mine" } }, material: { pbr: true },
      fx: { script: FX.mineBlink }, behavior: "scripts/item-mine.js",
      state: { ownerId: tank.id, at: now, armAt: now + I.mine.arm * 1000 },
    });
    sound(ctx, SFX.mineDrop, p, 0.8);
  } else if (item === "oil") {
    capHazards(ctx);
    const lob = lobSpot(ctx, tank), p = lob ?? behind(ctx, tank, I.oil.drop);
    ctx.spawn({
      tags: ["item-hazard", "item-oil"], lifetime: I.oil.life, feetPosition: p, rotation: { yaw: ctx.random() * 360 },
      primitive: { kind: "scripted", script: "scripts/item-geo.js", params: { part: "oil", r: I.oil.radius }, seed: Math.floor(ctx.random() * 4) },
      material: { pbr: true }, receiveShadow: true, castShadow: false, behavior: "scripts/item-oil.js",
      state: { ownerId: tank.id, at: now },
    });
    ctx.emit("fx", { position: p, script: FX.oilSplash });
    sound(ctx, SFX.oilDrop, p, 0.8);
  } else if (item === "shield") {
    s.shieldUntil = now + I.shield.seconds * 1000;
    if (!ctx.getObject(`${tank.id}/shield`)) {
      ctx.spawn("shield", {
        parent: tank.id, feetPosition: { x: 0, y: -0.5, z: 0 }, scale: { x: 2.5, y: 1.55, z: 3.5 },
        primitive: { kind: "sphere", radius: 1, widthSegments: 20, heightSegments: 12 },
        material: { color: "#8fb8de", emissive: "#3f8cff", emissiveIntensity: 1.1, transparent: true, opacity: 0.22, depthWrite: false, roughness: 0.1 },
        castShadow: false, receiveShadow: false, tags: ["item-shield"], behavior: "scripts/item-shield.js",
      });
    }
    ctx.emit("fx", { position: at, script: FX.shieldUp });
    sound(ctx, SFX.shieldUp, at, 0.8);
    driver(ctx, tank, "haptic", { kind: "light" });
  }
  s.itemsUsed = (s.itemsUsed ?? 0) + 1;
}
