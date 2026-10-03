// ARCADE BOT DRIVER. A bot tank is a kinematic hull (places/main/sim.js spawns it so) that rides the racing
// line: arc position u along the line, a lateral lane offset, a speed. No belts, no steering a physics body:
// it cannot beach, jam or stall, so it never needs a rescue. It still races: brakes for corners off the line's
// caps, passes and follows rivals, takes the gully, gets shoved aside when a human rubs it, spins and hops when
// a shell/mine/oil stuns it (tank.js's tank:hit sets stunUntil), shoots and uses items through tank.js
// (state.ai.fire / state.ai.item pulses). Moves by velocity writes toward its line point, so contacts push
// humans like a real body. Numbers: scripts/lib/data/bots.yml.
import B from "./lib/data/bots.yml";
import T from "./lib/data/tank.yml";
import TRACK from "./lib/data/track.yml";
import { buildPath, project, sampleAt } from "./lib/racing-line.js";
import { bandOf } from "./lib/items.js";
import IT from "./lib/data/items.yml";

const cl = (v, a, b) => Math.max(a, Math.min(b, v));
const S3 = (x) => { x = cl(x, 0, 1); return x * x * (3 - 2 * x); };
const P = (a) => ({ x: a[0], z: a[1] });
const VMAX = T.turboSpeed ?? 30;
const LOOP = buildPath(TRACK.points.map(P), true, TRACK.width / 2, B.line, VMAX);
const SC = (TRACK.shortcuts ?? [])[0];
let GULLY = null;
if (SC) {
  const n = TRACK.points.length, after = [1, 2].map((k) => TRACK.points[(SC.to + k) % n]);
  const m0 = SC.points[0], pb = TRACK.points[(SC.from - 1 + n) % n];
  const ld = Math.hypot(m0[0] - pb[0], m0[1] - pb[1]) || 1, li = Math.min(B.gully.leadIn, ld * 0.8);
  const lead = [m0[0] + ((pb[0] - m0[0]) * li) / ld, m0[1] + ((pb[1] - m0[1]) * li) / ld];
  GULLY = buildPath([lead, ...SC.points, ...after].map(P), false, (SC.width ?? 8) / 2, B.line, VMAX);
  GULLY.joinU = (project(GULLY, P(TRACK.points[SC.to]), null).i + 5) * GULLY.DS;
  GULLY.entryU = project(LOOP, P(lead), null).i * LOOP.DS;
}
// The numbers this driver is actually running with, exported so a measurement can read the LOADED module
// rather than the file on disk. This project has retracted two conclusions taken against a dev server that
// was still serving a pre-edit bots.yml; the only check that catches it is reading the config out of the
// module the game imported. tools/p31-race.mjs asserts this against the bytes the server serves.
export const botConfig = B;

const mem = new Map();
const groundY = (ctx, x, z) => { let h = null; try { h = ctx.place.terrain?.heightAt?.(x, z); } catch {} return Number.isFinite(h) ? h : TRACK.groundY ?? 0; };
const wrapDu = (path, du) => (path.closed ? ((((du + path.len / 2) % path.len) + path.len) % path.len) - path.len / 2 : du);

function anchor(m, f, v) {
  const pr = project(LOOP, f, null);
  m.path = LOOP; m.u = pr.i * LOOP.DS; m.lat = pr.lat - LOOP.off[pr.i]; m.latV = 0; m.v = v; m.hint = pr.i; m.cut = false;
  m.set = { x: f.x, z: f.z };
}

export function update(ctx, dt) {
  const self = ctx.self, s = self.state;
  if (!s.bot || !s.arcade || self.controller != null) return;
  const now = ctx.now(), f = self.feetPosition, R = ctx.place.state.race;
  let m = mem.get(self.id);
  if (!m) {
    m = { pace: B.pace[0] + (B.pace[1] - B.pace[0]) * ctx.random(), bias: (ctx.random() * 2 - 1) * B.laneBias, u: null, near: [], senseAt: 0, bandAt: 0,
      paceMul: 1, cornerMul: 1, topMul: 1, passUntil: 0, passLat: 0, fireAt: now + 2000, bumpAt: 0, stunSeen: 0, spin: null, hop: null, heldKind: null, cutLap: -1, ai: "" };
    mem.set(self.id, m);
    const IH = s.itemHold; if (IH && IH.r === R?.raceNo) { m.holdEnd = IH.end; m.rampMs = IH.ramp; m.probes = (IH.probes ?? []).map((q) => ({ ...q })); }
    m.debt = s.itemDebt?.r === R?.raceNo ? s.itemDebt.m ?? 0 : 0;
    m.locks = s.itemLock?.r === R?.raceNo ? (s.itemLock.l ?? []).map((q) => ({ ...q })) : []; m.lockPend = []; // wave 15: place locks outlive a hand-off // item-hit debt (m lost to homing/mine) outlives a hand-off too // the item-hit debt outlives a hand-off between machines
  }
  const racing = R && (R.phase === "racing" || R.phase === "finished") && !s.frozen;
  if (!racing) { // parked on the grid: sit on the ground, anchor fresh at GO
    m.u = null; m.spin = null; m.hop = null; m.holdEnd = 0; m.catchK = 1; m.probes = []; m.debt = 0; m.limp = null; m.locks = []; m.lockPend = [];
    { const gh = B.fire.gridHold ?? [2, 2]; m.fireAt = now + (gh[0] + (gh[1] - gh[0]) * (m.bias / (B.laneBias || 1) + 1) / 2) * 1000; } // no cannon volley off the grid: each bot's first shot waits its own few s after GO
    const v = self.velocity; if (v && (v.x || v.y || v.z)) self.velocity = { x: 0, y: 0, z: 0 };
    const gy = groundY(ctx, f.x, f.z) + B.ride; if (Math.abs(f.y - gy) > 0.05) self.feetPosition = { x: f.x, y: gy, z: f.z };
    pulse(s, m, false, false);
    return;
  }
  if (m.u == null || Math.hypot(f.x - m.set.x, f.z - m.set.z) > 8) anchor(m, f, m.u == null ? 0 : m.v); // GO, or someone moved me
  const me = (R.standings ?? []).find((e) => e.id === self.id), finished = !!me?.finishedAt;

  // ---- senses (5 Hz): who is near
  if (now >= m.senseAt) {
    m.senseAt = now + 200;
    m.near = ctx.query({ tags: ["tank"], radius: 95 }).map((q) => ({ id: q.id, human: !q.state?.bot }));
  }
  let path = m.path;
  const rivals = [];
  for (const r of m.near) {
    const h = ctx.getObject(r.id); if (!h) continue;
    const p = h.feetPosition, pr = project(path, p, r.hint ?? m.hint); r.hint = pr.i;
    const du = wrapDu(path, pr.i * path.DS - m.u);
    if (Math.abs(du) > 100) continue;
    // lat is measured from the RACING LINE, not the road's centreline, exactly as m.lat is: the line swings
    // up to line.margin*something metres off the centre through a corner, and every comparison below
    // (pass gap, block, draft, who to shoot at) is a difference of two of these. Measuring one from the
    // centreline and the other from the line skewed every one of them by the line's own offset — up to
    // 3.9 m — which is why bots so rarely lined a shot up.
    rivals.push({ id: r.id, human: r.human, du, lat: pr.lat - path.off[pr.i], v: Math.abs(h.state?.speed ?? 0), shield: (h.state?.shieldUntil ?? 0) > now, d: Math.hypot(p.x - f.x, p.z - f.z), ax: p.x, az: p.z, ryaw: h.rotation?.yaw ?? 0 });
  }

  // ---- rubber band (2 Hz) off the referee's standings
  if (now >= m.bandAt) {
    m.bandAt = now + 500;
    const st = R.standings ?? [], BD = B.band;
    const LK = BD.lock; // wave 15: an item hit's lost places stay lost: racers that passed me during it are locked ahead
    if (LK && me && !finished) {
      let dirty = false;
      m.lockPend = (m.lockPend ?? []).filter((q) => {
        if (now < q.settle) return true;
        for (const e of st) if (e.id !== self.id && e.finishedAt == null && e.pos < me.pos && !q.ahead0.includes(e.id)) {
          const ex = m.locks.find((l) => l.id === e.id); if (ex) ex.until = Math.max(ex.until, q.until); else m.locks.push({ id: e.id, at: now, until: q.until });
        }
        dirty = true; return false;
      });
      m.locks = (m.locks ?? []).filter((l) => { const h = ctx.getObject(l.id), hs = h?.state; const freed = !h || now >= l.until || (hs && hs.stunKind && (LK.freeBy ? LK.freeBy.includes(hs.stunKind) : hs.stunKind !== "shell") && (hs.stunUntil ?? 0) > l.at + 1000); if (freed) dirty = true; return !freed; });
      if (dirty) s.itemLock = { r: R.raceNo, l: m.locks.map(({ id, at, until }) => ({ id, at, until })) };
    }
    if (me && me.prog != null && !finished) {
      const live = st.filter((e) => e.finishedAt == null && e.prog != null && (e.bot || !e.idle));
      const DK = BD.debt, dcap = DK?.cap ?? 0; // the pack is judged as if item hits never happened: a victim's lost metres are not the band's to hand back
      const adj = (e) => { if (!DK || !e.bot) return e.prog; const d = e.id === self.id ? m.debt : ctx.getObject(e.id)?.state?.itemDebt; const v = typeof d === "number" ? d : d && d.r === R.raceNo ? d.m : 0; return e.prog + Math.min(dcap, v || 0); };
      const AP = new Map(); for (const e of live) AP.set(e.id, adj(e)); // local only: never written onto the referee's rows
      const speedOf = (e) => { const v = ctx.getObject(e.id)?.velocity; return v ? Math.hypot(v.x ?? 0, v.z ?? 0) : 0; };
      const F = live.filter((e) => e.bot || speedOf(e) > (BD.stand ?? 6));
      const VH = BD.victimHold; let vk = 1; // an item victim behind me is mid-hold: my catch-up lift waits, so its lost metres stand at the flag
      if (VH) for (const e of F) { if (e.id === self.id || !e.bot || e.prog >= me.prog) continue; const ih = ctx.getObject(e.id)?.state?.itemHold; if (ih && ih.r === R.raceNo && now < ih.end) { vk = VH.catchK ?? 0; break; } }
      m.victimK = vk;
      // ---- THE FIELD IS THE FIELD. It used to be the player.
      //
      // `gh` was every bot's gap to the HUMAN's track progress, and a human who parks, crashes or walks away
      // leaves every car ahead of that reference at the same instant. Both halves of the band die together
      // then: `slow` saturates at its flat ceiling for the whole field (a brake with no gradient) and the
      // catch-up term S3((-gh-dead)/range) goes to zero for everyone but the very last car (no accelerator
      // at all). Measured with the player parked, over 30 bot-laps: the band was active 88% of every lap,
      // paceMul was pinned at 0.900 — exactly `1 - aheadSlow` — and `lift` was 0.000 in 22 of 30 laps.
      // Best laps 53.4-65.7 s and the field stretched to 416 m. That band cannot hold five cars together;
      // it can only tax them equally, which is the opposite of a band.
      //
      // So the geometry is the race's own. `stretch` is how far the field runs from its front to its back,
      // `auth` is the authority that earns (zero while the field is together, so the pace roll is what makes
      // the racing rather than the band), and each car's share of the slow and of the lift is where it sits
      // between those two ends. A player who has stopped is not racing and is not in the field: a crashed
      // player leaves five bots racing each other rather than five bots racing a marker 200 m behind the
      // start line, which is what "a bad lap costs you places" has to mean before it can stop meaning "a bad
      // lap hands over the race".
      const since = now - (m.holdEnd ?? 0), catchK = since <= 0 ? 0 : (m.rampMs ?? 0) > 0 ? Math.min(1, since / m.rampMs) : 1; // an item hit: no catch-up until holdEnd, then it ramps back
      m.catchK = catchK;
      const myA = adj(me), span = Math.max(BD.span ?? 85, 1);
      let leadA = -Infinity, tailA = Infinity;
      for (const e of F) { const a = AP.get(e.id); if (a > leadA) leadA = a; if (a < tailA) tailA = a; }
      const stretch = F.length >= 2 ? Math.max(0, leadA - tailA) : 0;
      const auth = S3((stretch - BD.dead) / BD.range);   // one authority for the whole field, and it is zero while the field is together
      const up = S3((myA - tailA) / span);               // 0 at the back of the field, 1 at the front
      const dn = S3((leadA - myA) / span);               // 1 at the back, 0 at the front
      const behind = auth * catchK * vk * dn;
      let ahead = null; for (const e of F) { const ap = AP.get(e.id); if (e.id !== self.id && ap > myA && (ahead == null || ap < ahead)) ahead = ap; }
      const CH = B.rivals.chase, chase = CH && ahead != null && now >= (s.stunUntil ?? 0) ? CH.lift * catchK * vk * S3((ahead - myA - CH.from) / CH.range) : 0; // hunt the car directly ahead, not only the leader
      m.paceMul = (1 - auth * BD.aheadSlow * up) * (catchK < 1 ? BD.holdPace ?? 1 : 1); m.topMul = 1 + BD.behindTop * behind + chase; m.liftCap = BD.liftCap ?? Infinity; m.cornerMul = 1 + BD.behindCorner * behind; m.gap = myA - leadA; // liftCap: summed with the draft below
    } else { m.paceMul = 1; m.topMul = 1; m.cornerMul = 1; m.gap = 0; }
  }

  // ---- the gully: decide once a lap, switch at the lead-in
  // The shortcut is 8 m wide — two hulls do not fit abreast, let alone six. Taking it is a one-car-at-a-time
  // decision, so a bot only enters when the gully is clear. Before this, the whole field rolled into it and
  // queued nose to tail: measured, a 38 s finishing spread and pairs grinding 0.02 m apart down it.
  const lap = me?.lap ?? 1;
  if (GULLY && path === LOOP) {
    const toEntry = wrapDu(LOOP, GULLY.entryU - m.u);
    if (m.cutLap !== lap && toEntry > 10 && toEntry < B.gully.decideAt) {
      m.cutLap = lap; m.cut = ctx.random() < B.gully.chance;
      if (m.cut) for (const r of rivals) {                                  // is anyone already in there?
        const h = ctx.getObject(r.id); if (!h) continue;
        const gp = project(GULLY, h.feetPosition, 0);
        if (gp.i * GULLY.DS < GULLY.joinU + 12 && Math.abs(gp.lat) < GULLY.halfW + 3) { m.cut = false; break; }
      }
    }
    if (m.cut && toEntry <= 2 && toEntry > -6) {
      // re-check at the mouth: the decision was made 70 m back and someone may have taken it since
      let clear = true;
      for (const r of rivals) { const h = ctx.getObject(r.id); if (!h) continue; const gp = project(GULLY, h.feetPosition, 0); if (gp.i * GULLY.DS < GULLY.joinU + 12 && Math.abs(gp.lat) < GULLY.halfW + 3) { clear = false; break; } }
      if (clear) { const pr = project(GULLY, f, 0); m.path = path = GULLY; m.u = pr.i * GULLY.DS; m.lat = cl(pr.lat - GULLY.off[pr.i], -2, 2); m.hint = pr.i; m.slowT = 0; }
      m.cut = false;
    }
  } else if (path === GULLY && m.u >= GULLY.joinU) {
    const pr = project(LOOP, f, null);
    m.path = path = LOOP; m.u = pr.i * LOOP.DS; m.lat = pr.lat - LOOP.off[pr.i]; m.hint = pr.i;
  } else if (path === GULLY) {
    // Abandon the shortcut. It is a gamble worth about three seconds, not a place to sit: a bot grinding
    // along an eight-metre gully at walking pace loses a whole lap, which is what it did before this
    // (measured: a 60 s finishing spread, one tank a lap down). Slow in there for two seconds and you are
    // back on the circuit, which is the deal the shortcut always was.
    m.slowT = m.v < B.gully.abandonSpeed ? (m.slowT ?? 0) + dt : 0;
    if ((m.slowT ?? 0) > B.gully.abandonSec) {
      const pr = project(LOOP, f, null);
      m.path = path = LOOP; m.u = pr.i * LOOP.DS; m.lat = pr.lat - LOOP.off[pr.i]; m.hint = pr.i; m.slowT = 0;
    }
  }

  // ---- a hit: tank.js's tank:hit wrote stunUntil/stunKind; spin and hop it, bleed the speed
  const stunned = (s.stunUntil ?? 0) > now;
  if (stunned && s.stunUntil !== m.stunSeen) {
    m.stunSeen = s.stunUntil;
    const rc = B.band.recover?.[s.stunKind] ?? [B.band.hitNoCatchMs ?? 0, 0], holdEnd = s.stunUntil + rc[0]; // the longest debt stands: a later cannon hit never cuts a homing hit's hold short
    if (holdEnd > (m.holdEnd ?? 0)) { m.holdEnd = holdEnd; m.rampMs = rc[1]; }
    const LP = B.hit.limp?.[s.stunKind]; if (LP && !finished) { const LL = me?.pos === 1 ? B.hit.leader?.limpMul : null; m.limp = { k: LP[0] * (LL?.k ?? 1), until: s.stunUntil + LP[1] * (LL?.ms ?? 1) }; } // wave 15: an item hit limps on after the stun
    const LKh = B.band.lock, lkMs = LKh?.kinds?.[s.stunKind];
    if (lkMs && me && !finished) (m.lockPend ??= []).push({ settle: s.stunUntil + (LKh.settleMs ?? 5000), until: now + lkMs, ahead0: (R.standings ?? []).filter((e) => e.pos < me.pos).map((e) => e.id) });
    if (s.stunKind !== "shell" && me && !finished) (m.probes ??= []).push({ k: s.stunKind, at: now, p0: me.pos, r: R.raceNo }); // aiRace.stick: the place 40 s after an item hit
    if (s.stunKind !== "shell") s.itemHold = { r: R.raceNo, end: m.holdEnd, ramp: m.rampMs ?? 0, probes: (m.probes ?? []).filter((q) => q.r === R.raceNo).map(({ k, at, p0, r }) => ({ k, at, p0, r })) }; // written on an item hit only
    const H = T.hits[s.stunKind] ?? T.hits.shell, turns = Math.round(H.spin / 360), sign = ctx.random() < 0.5 ? -1 : 1;
    m.spin = { at: now, dur: H.stall, total: turns * 360, wob: turns ? 0 : H.spin * 0.5, sign };
    m.hop = { at: now, vy: H.hop };
    m.vHit = m.v; const HK = H.keep ?? B.hit.kindKeep?.[s.stunKind]; m.keepFloor = Math.min(B.hit.keepMin, HK ?? B.hit.keepMin); if (HK != null) m.v *= HK; // wave 15: kindKeep gives oil a real cost
    if (me?.pos === 1 && !finished && B.hit.leader) { m.keepFloor = Math.min(m.keepFloor, B.hit.leader.floor); m.v = Math.min(m.v, m.vHit * B.hit.leader.keep); } // the leader pays a real stop: the pack gets its chance
    m.latV += sign * H.push * 0.6; // floor stays keepMin of the pre-hit speed
  }

  // ---- lane: my bias, a pass, room from a rival alongside, a shove from a human
  const RV = B.rivals, sp = sampleAt(path, m.u), halfW = path.halfW, edge = halfW - B.edgeM;
  const myAbs = sp.off + m.lat;
  let want = m.bias * (path === GULLY ? 0.3 : 1), follow = null;

  // ---- contact (every frame, before the pass logic): a tank beside me or coming at me must feel like
  // a tank, not like fog. The old handling was a 5 Hz shove that fired *after* the hulls overlapped, so a
  // bot drove straight through a stopped human and the pair interpenetrated by 0.3 m. This is a lane
  // RESERVATION: for every hull near my line, how much sideways room do I owe it, weighted by how close we
  // are along the road. It reads 0 when there is already room and 1 when our centres are on the same spot,
  // so the bot drifts off a rival's line long before the noses reach it — which is the whole difference
  // between leaning on a tank and merging with one.
  const CT = B.contact, hullW = CT.hullM, minLat = hullW + CT.sideBand, repel = [];
  let contact = 0;
  for (const r of rivals) {
    const ahead = r.du > 0 ? r.du : 0;
    const latGap = r.lat - myAbs;                                 // >0 rival is right of me
    // how far I could still be going when I reach them
    const stopIn = (m.v * m.v) / (2 * B.brake);                    // m to a stop at B.brake
    // weight by how close we are along the road: full beside me, fading out at CT.look
    const lon = Math.max(0, 1 - Math.abs(r.du) / CT.look);
    // sideways: 0 with a hull width of room, 1 with our centres on the same spot
    const need = cl((minLat - Math.abs(latGap)) / (minLat - hullW * 0.5), 0, 1);
    const prox = need * lon;
    if (prox > 0.02) repel.push({ latGap, prox, need, lon, ahead, du: r.du, v: r.v });
    if (prox > contact) contact = Math.max(contact, prox);
  }
  // A hull stopped dead ahead of me is a speed problem as well as a lane one: a bot that is faster still
  // has to be able to stop behind it, so the brake reaches out to stopping distance plus a margin.
  for (const r of rivals) if (r.du > 0 && r.du < (m.v * m.v) / (2 * B.brake) + CT.muzzle && Math.abs(r.lat - myAbs) < minLat) {
    const room = Math.max(0, r.du - CT.gapM);
    const safe = r.v + room * CT.closeK;
    repel.push({ latGap: r.lat - myAbs, prox: 0, need: 0, lon: 0, ahead: r.du, du: r.du, v: r.v, cap: safe });
  }

  let block = null; for (const r of rivals) if (r.du > 2 && r.du < RV.look && Math.abs(r.lat - myAbs) < RV.passGap - 0.4 && (r.v < m.v + 0.5 || r.du < 7) && (!block || r.du < block.du)) block = r;
  const locked = (id) => (m.locks ?? []).some((l) => l.id === id);
  if (block && locked(block.id)) { follow = block; block = null; } // wave 15: a racer that passed me on an item hit is not re-passed
  if (block) {
    const opts = [block.lat - RV.passGap, block.lat + RV.passGap].filter((l) => Math.abs(l) <= edge);
    const clear = opts.filter((l) => !rivals.some((o) => o !== block && o.du > -5 && o.du < RV.look && Math.abs(o.lat - l) < RV.clearM));
    if (clear.length) { const pick = clear.sort((a, b) => Math.abs(a - myAbs) - Math.abs(b - myAbs))[0]; m.passLat = pick; m.passUntil = now + RV.passHold * 1000; }
    else follow = block;
  }
  if (now < m.passUntil) want = m.passLat - sp.off;
  else if (RV.defend && !block && !(RV.defend.limpOff && (stunned || (m.limp && now < m.limp.until)))) { // block a bot tucked in behind me: slide toward its line
    let chaser = null; for (const r of rivals) if (!r.human && r.du < -RV.defend.from && r.du > -RV.defend.to && Math.abs(r.lat - myAbs) < RV.passGap && (!chaser || r.du > chaser.du)) chaser = r;
    // Defending must not become holding. A chaser already a hull width away is not someone you cover off —
    // they are someone you have to leave road for. Before this, a leader and its chaser sat 0.2 m apart for
    // whole laps (measured 14 races: the same pair, the same 0.2 m, every race) because each pulled toward
    // the other's line and neither would give way.
    if (chaser) { const room = Math.abs(chaser.lat - myAbs); const give = cl((room - hullW * RV.defend.giveAt) / (hullW * 0.5), 0, 1); want += (chaser.lat - myAbs) * RV.defend.share * (1 - give); }
  }
  let push = 0;
  for (const r of rivals) if (r.du > -5 && r.du < 6 && Math.abs(r.lat - myAbs) < RV.clearM) push += (myAbs >= r.lat ? 1 : -1) * (RV.clearM - Math.abs(r.lat - myAbs));
  want += cl(push, -3, 3);
  // The contact field: slide away from every hull that is too close, hardest when the centres are nearly
  // on top of each other. This is what turns a 0.3 m interpenetration into a hull-width gap. A pure lateral
  // push is the physical reading of a shove, and because it is continuous it acts a frame or two BEFORE
  // the noses meet rather than on a 5 Hz cooldown afterwards.
  for (const rp of repel) {
    if (rp.cap != null) continue;                                  // a speed cap, not a lane demand
    const dir = rp.latGap >= 0 ? -1 : 1;                           // move away from the rival's side
    want += dir * rp.prox * CT.push;                               // metres of lane asked for
    if (rp.prox > 0.45) m.latV += dir * CT.impulse * (rp.prox - 0.45) * 6;  // a hard lean, not a nudge
  }
  // A rival in front and in my way is a brake, not a swerve: hold a nose-to-tail gap of `gapM` metres. The
  // rule is ordinary car following — match the speed of the hull in front, plus what the open road allows:
  //   safe = theirSpeed + (gap - gapM) × closeK
  // Using the CLOSING RATE here instead of their speed (an earlier version did) brakes several times harder
  // than the car ahead whenever you are the quicker one, and the whole field ends up crawling nose to tail.
  let contactCap = Infinity;
  for (const rp of repel) if (rp.cap != null && rp.cap < contactCap) contactCap = rp.cap;
  const BU = B.bump;                                              // still used for the human's ram (below)
  if (now >= m.bumpAt) for (const r of rivals) if (r.human && r.d < BU.radius) {
    m.latV += (myAbs >= r.lat ? 1 : -1) * BU.shove; m.v *= BU.keep; m.bumpAt = now + BU.cooldownSec * 1000; break;
  }
  const BB = BU.bots; // bot rubbing bot: a real knock-apart on top of the contact field
  if (BB && now >= m.bumpAt) for (const r of rivals) if (!r.human && r.d < BB.radius && Math.abs(r.du) < 4.5) {
    m.latV += (myAbs >= r.lat ? 1 : -1) * BB.shove; m.v *= r.du > 0 ? BB.keep : 1 - (1 - BB.keep) * 0.4; m.bumpAt = now + BB.cooldownSec * 1000; break;
  }
  const latStep = cl(want - m.lat, -B.latRate * dt, B.latRate * dt) + m.latV * dt;
  m.lat += latStep; m.latV *= Math.max(0, 1 - 4 * dt);
  m.lat = cl(sp.off + m.lat, -edge, edge) - sp.off;

  // ---- speed: the corner cap just ahead, pace, band, a rival I can't pass, a stun
  const cap = sampleAt(path, m.u + m.v * B.latency).cap;
  const boosting = (s.boostUntil ?? 0) > now;
  if (m.wobLap !== lap) { m.wobLap = lap; m.wob = 1 + (ctx.random() * 2 - 1) * (B.lapWobble ?? 0); } // each lap its own pace
  const DR = RV.draft, draft = DR && !finished && rivals.some((r) => r.du > DR.from && r.du < DR.to && Math.abs(r.lat - myAbs) < DR.lat) ? 1 + DR.lift * (B.band.draftHeld ? (m.catchK ?? 1) : 1) : 1; // a hit bot's slipstream waits out the hold too
  const lift = Math.min(m.liftCap ?? Infinity, (m.topMul - 1) + (draft - 1)); // behind + chase + draft together never beat liftCap: the back can't run 100 m/min down
  const limpK = (m.limp && now < m.limp.until && !finished ? m.limp.k : 1) * ((s.blindUntil ?? 0) > now ? (IT.smoke?.slow ?? 1) : 1); // smoke: blinded, slowed
  const top = (boosting ? VMAX : T.topSpeed * m.pace * m.wob * m.paceMul * (1 + lift)) * limpK;
  const followCap = follow ? Math.max(0, follow.v + (follow.du - RV.followGap) * 0.8) : Infinity;
  let lockCap = Infinity;
  const LKs = B.band.lock;
  if (LKs && !finished && m.locks?.length) for (const r of rivals) if (locked(r.id) && r.du > -8 && r.du < 40) lockCap = Math.min(lockCap, Math.max(0, r.v + (r.du - LKs.gap) * LKs.closeK)); // wave 15: hold behind a locked racer
  let target = Math.min(cap * m.cornerMul * (boosting ? 1.15 : 1), top, contactCap);
  if (path === GULLY) target = Math.min(target, B.gully.maxSpeed);
  if (follow) target = Math.min(target, followCap);
  if (lockCap < target) target = lockCap;
  if (finished) target = T.topSpeed * B.band.finishedPace;
  // Which limit actually bound this frame, and what the band was doing while it did. The measurement lives
  // here because nothing else can see it: a bot that is slow looks the same whether it is the circuit, the
  // pack in front of it, the shortcut it chose or the band, and four of those four have been blamed in turn.
  // Off unless the page sets the flag, so a normal race pays one min() it already had.
  const D = globalThis.__P31_DIAG;
  if (D) {
    const id = self.id;
    // Keyed on the referee's lapStartAt, not on `lap`: the lap a bot is on does not change when it crosses the
    // line for the last time (the referee sets lap = LAPS and the bot keeps crawling at finishedPace until the
    // next race), so a `lap`-keyed bucket swallowed the whole post-finish crawl into the last lap and made
    // every final lap read 30 s long.
    const key = finished ? "fin" : me?.lapStartAt ?? `L${lap}`;
    if (D.cur[id]?.key !== key) {
      if (D.cur[id]?.t > 1) D.laps.push(D.cur[id]);
      D.cur[id] = { id, name: s.racerName, key, lap, fin: !!finished, t: 0, corner: 0, top: 0, traffic: 0, lock: 0, cut: 0, stun: 0, hold: 0, band: 0, gullyT: 0, paceSum: 0, slowSum: 0, liftSum: 0, behindSum: 0, limpSum: 0, tgtSum: 0, arcSum: 0, n: 0, vSum: 0, race: R?.raceNo };
    }
    const d = D.cur[id];
    const cand = [[cap * m.cornerMul * (boosting ? 1.15 : 1), "corner"], [top, "top"], [contactCap, "traffic"], [followCap, "traffic"], [lockCap, "lock"]];
    if (path === GULLY) { cand.push([B.gully.maxSpeed, "cut"]); d.gullyT += dt; }
    let bestV = Infinity, w = "top";
    for (const [v, k] of cand) if (v < bestV) { bestV = v; w = k; }
    // A stunned hull's speed is not set by any of the targets above — the line below overwrites m.v outright —
    // so attributing those seconds to `top` put 14 m/s^2 of deceleration in the bucket of a limit that was
    // never binding, and the instrument's own mean speed came out below its own `top` share. It is its own row.
    if (stunned) w = "stun";
    else if (finished) w = "cut";
    d[w] += dt; d.t += dt; d.n++; d.vSum += m.v; d.paceSum += m.pace * m.wob; d.slowSum += (m.paceMul ?? 1); d.liftSum += lift; d.behindSum += (m.topMul ?? 1); d.limpSum += limpK; d.tgtSum += target * dt;
    d.arcSum += m.v * dt;
    if ((m.paceMul ?? 1) < 0.985) d.band += dt;
    D.last = { id, tgt: target, top, cap: Number.isFinite(cap) ? cap : -1, contactCap: Number.isFinite(contactCap) ? contactCap : -1, limpK, v: m.v, dt, w };
  }
  if (stunned) m.v = Math.max(Math.min(m.v, (m.vHit ?? m.v)) - B.hit.decel * dt, (m.vHit ?? 0) * (m.keepFloor ?? B.hit.keepMin));
  else m.v += cl(target - m.v, -B.brake * dt, B.accel * dt * (1 - 0.5 * cl(m.v / (top + 1), 0, 1)));
  m.v = Math.max(0, m.v);
  m.u += m.v * dt;
  if (path.closed) m.u = ((m.u % path.len) + path.len) % path.len;

  // ---- pose: the line point + my lane, on the ground; nose along the lane (+ the slide), pitch/roll off the ground
  const p = sampleAt(path, m.u), a = sampleAt(path, m.u - 1.5), b = sampleAt(path, m.u + 1.5);
  const ax = a.x + a.nx * (a.off + m.lat), az = a.z + a.nz * (a.off + m.lat), bx = b.x + b.nx * (b.off + m.lat), bz = b.z + b.nz * (b.off + m.lat);
  const tl = Math.hypot(bx - ax, bz - az) || 1, tx = (bx - ax) / tl, tz = (bz - az) / tl;
  let yaw = (Math.atan2(-tx, -tz) * 180) / Math.PI;
  yaw -= (Math.atan2(latStep / Math.max(dt, 1e-3), Math.max(m.v, 3)) * 180) / Math.PI * 0.6; // lean the nose into a lane change (+lat = right)
  let hopY = 0;
  if (m.hop) { const t = (now - m.hop.at) / 1000; hopY = m.hop.vy * t - 0.5 * B.hit.gravity * t * t; if (hopY <= 0 && t > 0.05) { hopY = 0; m.hop = null; } }
  if (m.spin) {
    const u = cl((now - m.spin.at) / m.spin.dur, 0, 1), e = 1 - (1 - u) * (1 - u);
    yaw += m.spin.sign * (m.spin.total * e + m.spin.wob * Math.sin(Math.PI * u));
    if (u >= 1) m.spin = null;
  }
  const px0 = p.x + p.nx * (p.off + m.lat), pz0 = p.z + p.nz * (p.off + m.lat);

  // ---- the last line of defence: never end a frame inside another hull.
  // The runtime's shove() only moves dynamic bodies (runtime/builtins/physics.js), so a kinematic bot is
  // never pushed by it — which is exactly why the old build measured 0.3 m centre to centre. A bot owns its
  // own lane, so it resolves the overlap itself, and the correction goes into m.lat: the pose below is
  // rebuilt from m.lat every frame, so a one-frame nudge written only to feetPosition would be erased and
  // the hulls would merge again. Applied along the axis the two hulls overlap least, which is the direction
  // a shove actually reads as.
  let rubbed = 0;
  for (const r of rivals) {
    if (r.d > CT.bodyM) continue;
    const ox = r.ax - px0, oz = r.az - pz0;                // rival centre relative to my hull this frame
    const ca = Math.cos((yaw * Math.PI) / 180), sa = Math.sin((yaw * Math.PI) / 180);
    const lx = ox * ca - oz * sa, lz = ox * sa + oz * ca; // in my hull's frame (x across, z along)
    const rx = (r.ryaw ?? 0) * Math.PI / 180, rc = Math.cos(rx), rs = Math.sin(rx);
    const ex = Math.abs(ca * rc + sa * rs) * (CT.hx * 2) + Math.abs(ca * rs - sa * rc) * (CT.hz * 2);
    const ez = Math.abs(sa * rc - ca * rs) * (CT.hx * 2) + Math.abs(sa * rs + ca * rc) * (CT.hz * 2);
    const penX = ex - Math.abs(lx), penZ = ez - Math.abs(lz);
    if (penX <= 0 || penZ <= 0) {
      if (globalThis.__P17_OBB && r.d < 6) globalThis.__P17_OBB = { hit: "clear", d: +r.d.toFixed(2), lx: +lx.toFixed(2), lz: +lz.toFixed(2), penX: +penX.toFixed(2), penZ: +penZ.toFixed(2), ex: +ex.toFixed(2), ez: +ez.toFixed(2) };
      continue;                                 // clear on one axis: not touching
    }
    if (globalThis.__P17_OBB) globalThis.__P17_OBB = { hit: "push", d: +r.d.toFixed(2), lx: +lx.toFixed(2), lz: +lz.toFixed(2), penX: +penX.toFixed(2), penZ: +penZ.toFixed(2), ex: +ex.toFixed(2), ez: +ez.toFixed(2) };
    // Separate by the FULL across-the-nose overlap plus a comfort margin. Two hulls that clear on either
    // axis do not touch, and m.lat is the only thing I can move sideways, so across is the axis that has to
    // clear — using the smaller of the two overlaps instead left nose-to-tail pairs welded together (a
    // measured 0.02 m, because separating them front-to-back needs the whole width sideways). The result
    // goes into m.lat, which is rebuilt into the pose below and so survives to the next frame: a nudge
    // written only to feetPosition is erased before the player ever sees it.
    const need = penX + CT.comfortM;
    rubbed = Math.max(rubbed, need);
    const away = -(Math.sign(lx) || 1);                   // the line's right is my +x
    m.lat += away * need;
    m.latV += away * CT.rubRate * Math.min(need, CT.rubMaxM);
  }
  m.lat = cl(m.lat, -edge, edge);
  m.latV = cl(m.latV, -B.latRate, B.latRate);
  if (rubbed > 0) m.v = Math.max(0, m.v - CT.rub * Math.min(1, rubbed / 0.5) * B.brake * dt * 6);

  // The invariant, applied last so nothing can argue with it: my lane is never inside a rival's lane.
  // Every force above is a REQUEST (pass, defend, draft, the contact field) and any two of them can pull
  // opposite ways and settle somewhere silly — measured, a leader defending against a chaser sat 0.8 m from
  // it for a whole lap because both asked for the same metre of road. A constraint cannot: for each hull
  // near mine, slide my lane out of its forbidden band, to the nearer edge. This is what "the closest
  // approach is the hull width" actually means in code.
  //
  // The band is capped at the lane range the road actually allows. On the 8 m gully that is ±1.9 m, less
  // than a hull width: two cars cannot pass there, so the demand is dropped and the give-ground rule below
  // makes the second one queue instead. Without the cap the clamp silently undid the rule and the field
  // piled into the shortcut nose to tail for whole laps (measured: 0.02 m apart, a 36 s spread).
  for (const r of rivals) {
    const lon = cl(1 - Math.abs(r.du) / CT.keepM, 0, 1);
    if (lon <= 0) continue;
    const fw = Math.min(hullW * 0.5 + CT.sideBand * lon, CT.maxKeep, edge);
    const d = m.lat - r.lat;                        // both line-relative
    if (Math.abs(d) >= fw) continue;
    const s = d >= 0 ? 1 : -1;                      // push out through the nearer edge
    m.lat = r.lat + s * fw;
  }
  m.lat = cl(m.lat, -edge, edge);

  // Give ground. Two hulls can still be inside one hull width of each other when the keep-apart could not
  // be honoured — the road is too narrow for the band (the 8 m gully), or we are both at the verge. The
  // answer is not to grind: back off the throttle and let the other car past. A rival AHEAD means queue
  // behind it (match its speed); a rival BESIDE or BEHIND cannot be outrun, so ease off instead.
  for (const r of rivals) {
    if (Math.abs(r.du) > CT.keepM) continue;
    const over = hullW - Math.abs(m.lat - r.lat);    // metres of hull still inside theirs
    if (over <= 0) continue;
    if (r.du > 0) m.v = Math.min(m.v, r.v + CT.yieldGap);   // they are ahead: sit behind, not inside
    else m.v = Math.max(0, m.v - CT.yield * Math.min(1, over / hullW) * B.brake * dt * 6);
  }
  // The rub and give-ground rules cut the speed AFTER the target was chosen, so an instrument that attributes by
  // target reads their cost as free. Hand it back to the lap it belongs to.
  if (D && D.last?.id === self.id) { const dd = D.cur[self.id]; if (dd) dd.hold += Math.max(0, (D.last.tgt ?? 0) - m.v) * dt; }

  // pose from the corrected lane
  const x = p.x + p.nx * (p.off + m.lat), z = p.z + p.nz * (p.off + m.lat);
  const g = groundY(ctx, x, z), gF = groundY(ctx, x + tx * 2, z + tz * 2), gB = groundY(ctx, x - tx * 2, z - tz * 2);
  const gR = groundY(ctx, x - tz * 1.4, z + tx * 1.4), gL = groundY(ctx, x + tz * 1.4, z - tx * 1.4);
  const pitchT = (Math.atan2(gF - gB, 4) * 180) / Math.PI, rollT = (Math.atan2(gR - gL, 2.8) * 180) / Math.PI;
  m.pitch = (m.pitch ?? pitchT) + (pitchT - (m.pitch ?? pitchT)) * Math.min(1, dt * 8);
  m.roll = (m.roll ?? rollT) + (rollT - (m.roll ?? rollT)) * Math.min(1, dt * 8);
  const y0 = Math.max(g, (gF + gB) / 2) + B.ride + hopY;

  // The guarantee, on the real pose. Everything above is arithmetic on a lane and a speed; this is the one
  // place that looks at where the hull actually ended up this frame and, if it is inside another hull, puts
  // it back outside. Two hulls 0.08 m apart is 6 m of overlap, and no amount of lane bookkeeping undoes that
  // reliably because the two cars are reading each other's positions from before either moved. Separating
  // along the axis of least penetration is the direction a shove actually reads as, and the same correction
  // goes into m.lat so next frame starts from outside the other hull rather than inside it again.
  let fx2 = x, fz2 = z, worstPen = 0;
  for (let pass = 0; pass < 2; pass++) {
    let moved = false;
    for (const r of rivals) {
      const ox = r.ax - fx2, oz = r.az - fz2;
      const ex = CT.bodyM * 2;
      if (ox * ox + oz * oz > ex * ex) continue;
      const ca2 = Math.cos((yaw * Math.PI) / 180), sa2 = Math.sin((yaw * Math.PI) / 180);
      const lx2 = ox * ca2 - oz * sa2, lz2 = ox * sa2 + oz * ca2;
      const rx2 = (r.ryaw ?? 0) * Math.PI / 180, rc2 = Math.cos(rx2), rs2 = Math.sin(rx2);
      const bx = Math.abs(ca2 * rc2 + sa2 * rs2) * (CT.hx * 2) + Math.abs(ca2 * rs2 - sa2 * rc2) * (CT.hz * 2);
      const bz = Math.abs(sa2 * rc2 - ca2 * rs2) * (CT.hx * 2) + Math.abs(sa2 * rs2 + ca2 * rc2) * (CT.hz * 2);
      const qx = bx - Math.abs(lx2), qz = bz - Math.abs(lz2);
      if (qx <= 0 || qz <= 0) continue;
      const pen = Math.min(qx, qz) + CT.comfortM;
      worstPen = Math.max(worstPen, pen);
      const onX = qx <= qz, sgn = (onX ? Math.sign(lx2) : Math.sign(lz2)) || 1;
      const ux = onX ? ca2 : sa2, uz = onX ? -sa2 : ca2;
      fx2 -= ux * pen * sgn; fz2 -= uz * pen * sgn;
      m.lat -= (onX ? 1 : 0) * (Math.sign(lx2) || 1) * pen;
      moved = true;
    }
    if (!moved) break;
  }
  m.lat = cl(m.lat, -edge, edge);
  if (worstPen > 0) {
    const pr3 = project(path, { x: fx2, z: fz2 }, m.hint);      // a shove can put me off the tarmac
    const o3 = sampleAt(path, pr3.i * path.DS);
    const l3 = cl(pr3.lat - o3.off, -edge, edge) - o3.off;
    if (Math.abs(pr3.lat - o3.off) > edge) { fx2 = o3.x + o3.nx * (o3.off + l3); fz2 = o3.z + o3.nz * (o3.off + l3); m.lat = l3; }
  }
  const gF2 = groundY(ctx, fx2 + tx * 2, fz2 + tz * 2), gB2 = groundY(ctx, fx2 - tx * 2, fz2 - tz * 2);
  const y = Math.max(groundY(ctx, fx2, fz2), (gF2 + gB2) / 2) + B.ride + hopY;
  const dx = fx2 - f.x, dz = fz2 - f.z;
  // The velocity this hull reports. It used to be the raw per-frame step divided by dt, which turns any
  // one-frame line jump — a gully hand-off, a rescue snap, the de-overlap nudge above — into a reported
  // The velocity this hull reports. It used to be the raw per-frame step divided by dt, which turns any
  // one-frame line jump — a gully hand-off, a rescue snap, the de-overlap nudge above — into a reported
  // 167 m/s (and, in the headless race, 316) on a body that never moved, and the HUD's gap readout showed
  // that nonsense. The honest value is the speed the driver is asking for — m.v — along the direction the
  // hull actually travelled, so a shove sideways shows up as a shove and never as a 300 m/s dash.
  const step = Math.hypot(dx, dz), spd = m.v;
  if (!Number.isFinite(step) || step > 6) { self.feetPosition = { x: fx2, y, z: fz2 }; self.velocity = { x: 0, y: 0, z: 0 }; }
  else { const ux = dx / (step || 1), uz = dz / (step || 1); self.velocity = { x: ux * spd, y: cl((y - f.y) / Math.max(dt, 1 / 60), -14, 14), z: uz * spd }; }
  self.rotation = { yaw, pitch: m.pitch, roll: m.roll };
  m.set = { x: fx2, z: fz2 };

  // ---- state rows (5 Hz): speed for the HUD, gaps and tank.js's engine note; the per-race tally
  if (now >= (m.pubAt ?? 0)) {
    m.pubAt = now + 200;
    const spd = Math.round(m.v * 10) / 10; if (Math.abs((s.speed ?? 0) - spd) >= 0.3) s.speed = spd;
    const Rn = R.raceNo ?? 0;
    if (m.tallyRace !== Rn) { m.tallyRace = Rn; m.t = 0; m.dist = 0; m.slow = 0; m.lost = 0; m.debt = 0;
      if (s.aiBase?.r === Rn) { m.h0 = s.aiBase.h0; m.hb0 = { ...(s.aiBase.hb0 ?? {}) }; const A = s.aiRace?.r === Rn ? s.aiRace : null; if (A) { m.t = A.t ?? 0; m.dist = (A.avg ?? 0) * m.t; m.lost = A.lostM ?? 0; } } // wave 15: a machine hand-off keeps the race's hit tally (race 102 read 0 hits at the flag)
      else { m.h0 = s.hitsTaken ?? 0; m.hb0 = { ...(s.hitsBy ?? {}) }; s.aiBase = { r: Rn, h0: m.h0, hb0: m.hb0 }; } }
    if (!finished && R.phase === "racing") { m.t += 0.2; m.dist += m.v * 0.2; if (m.v < 2) m.slow += 0.2; if (m.vHit && now < Math.max((s.stunUntil ?? 0) + 4000, (m.limp?.until ?? 0) + 3000)) { const dl = Math.max(0, m.vHit - m.v) * 0.2; m.lost = (m.lost || 0) + dl; if (B.band.debt?.kinds?.includes(s.stunKind)) m.debt = (m.debt || 0) + dl; } }
    if (Math.abs((s.itemDebt?.r === Rn ? s.itemDebt.m : -1) - Math.round(m.debt || 0)) >= 1) s.itemDebt = { r: Rn, m: Math.round(m.debt || 0) };
    if (now >= (m.tallyAt ?? 0)) { m.tallyAt = now + 3000; const t = Math.max(0.1, m.t); s.aiRace = { r: Rn, t: Math.round(t), avg: Math.round((m.dist / t) * 10) / 10, slowPct: Math.round((m.slow / t) * 100), lostM: Math.round(m.lost || 0), debtM: Math.round(m.debt || 0), lk: (m.locks ?? []).length, stick: (m.probes ?? []).filter((q) => q.r === Rn && now - q.at >= 40000).map((q) => (q.p1 ??= me?.pos ?? 0, q.k[0] + q.p0 + ">" + q.p1)), flag: finished ? (m.probes ?? []).filter((q) => q.r === Rn).map((q) => q.k[0] + q.p0 + ">" + (me?.pos ?? 0)) : undefined, hits: (s.hitsTaken ?? 0) - m.h0, by: Object.fromEntries(Object.entries(s.hitsBy ?? {}).map(([k, v]) => [k, v - (m.hb0?.[k] ?? 0)]).filter(([, v]) => v > 0)) }; }
  }

  // ---- cannon: a rival lined up in my lane ahead
  let fire = false, item = false;
  if (!stunned && !finished && now >= m.fireAt && !((s.blindUntil ?? 0) > now)) {
    const FI = B.fire, leaderId = (R.standings ?? []).find((e) => e.pos === 1 && e.finishedAt == null)?.id;
    for (const r of rivals) {
      if (r.human && (R.standings ?? []).find((e) => e.id === r.id)?.idle) continue; // a parked human is not a target: shots at it hit the bots around it
      const lead = !r.human && r.id === leaderId; if (lead && s.item === "shell") continue; // holding a homing shell: save the leader for it
     // the race leader draws fire: its cooldown is leaderMul, not the bot-vs-bot penalty
      const close = !r.human && r.du > (FI.closeMin ?? 4) && r.du < (FI.closeM ?? 0) && Math.abs(r.lat - myAbs) < (FI.closeLat ?? FI.halfLat);
      const hum = r.human && r.du > (FI.closeMin ?? 4) && r.du < (FI.humanRange ?? FI.range) && Math.abs(r.lat - myAbs) < (FI.humanLat ?? FI.halfLat); // a human in reach is always worth a shot
      if (r.shield || !(close || hum || (r.du > 10 && r.du < FI.range && Math.abs(r.lat - myAbs) < (lead ? FI.leaderLat ?? FI.halfLat : FI.halfLat)))) continue;
      fire = true; const [c0, c1] = FI.cooldown; m.fireAt = now + (c0 + (c1 - c0) * ctx.random()) * 1000 * (r.human ? 1 : lead ? (FI.leaderMul ?? 1) : close ? (FI.closeMul ?? 1) : FI.botMul); break;
    }
  }
  // ---- items by what they are
  const it = s.item, I = B.items;
  if (!it) m.heldKind = null;
  else if (!stunned) {
    if (m.heldKind !== it) { m.heldKind = it; m.heldAt = now; m.hold = I.minHold[0] + (I.minHold[1] - I.minHold[0]) * ctx.random(); }
    const held = (now - m.heldAt) / 1000;
    if (held > m.hold) {
      const behind = rivals.some((r) => r.du < -4 && r.du > -I.dropBehind), ahead = rivals.some((r) => r.du > (I.shootMin ?? 8) && r.du < I.shootAhead && !r.shield);
      let straight = Infinity; for (let k = 0; k < 50; k += 4) straight = Math.min(straight, sampleAt(path, m.u + k).cap);
      if (it === "boost") item = straight >= 20 || (m.gap ?? 0) < -30 || held > I.giveUp;
      else if (it === "shield") item = behind || held > I.giveUp + 3;
      else if (it === "mine" || it === "oil" || it === "smoke") item = behind || held > I.giveUp;
      else if (it === "shell") { // a homing shell: saved for its mark inside lock range
        const st = R.standings ?? [], lead = me && me.pos > 2 && (IT.shell.huntLeader ?? []).includes(bandOf(ctx, self.id));
        const mark = me && me.pos > 1 ? (lead ? st.filter((e) => e.finishedAt == null && e.pos < me.pos).sort((a, b) => a.pos - b.pos)[0] : st.find((e) => e.pos === me.pos - 1 && e.finishedAt == null)) : null;
        const mh = mark && ctx.getObject(mark.id), gapM = mark && Number.isFinite(mark.prog) && Number.isFinite(me.prog) ? mark.prog - me.prog : Infinity;
        item = mark ? (gapM > 2 && gapM <= (I.shellLock ?? 40) && !((mh?.state?.shieldUntil ?? 0) > now)) || held > (I.shellGiveUp ?? 22) : ahead || held > I.giveUp;
      }
      else if (it === "homing" || it === "missile") item = ahead || held > I.giveUp;
      else item = held > 3;
    }
  }
  // ---- the 900 ms the box's dice are still turning
  //
  // A press inside the roll is refused rather than queued, and that is the right rule: choosing the moment is
  // the whole of what an item is (scripts/lib/items.js). The bug was never the refusal — it was this driver's
  // reaction to it. The decision below is a LEVEL, and `pulse` turns a level into a rising edge, so a bot that
  // wanted to use its item while the dice were turning pressed once, was refused, and then held the item for
  // the rest of the race: `m.ai` never changed, so no second edge was ever written. Measured over two races:
  // 23 `item refused` lines from five bots, and every one of those bots carried the item to the flag.
  //
  // Two changes, both about the bot rather than the rule. It does not press while the roll is running, and it
  // re-decides the moment the roll ends — so it uses the item where it meant to, which is a third of a second
  // later than it first wanted to, at the place it wanted to be.
  if (item && now < (s.itemAt ?? 0)) { m.aiWant = "i"; item = false; }
  else if (item && m.aiWant === "i") m.aiWant = null;   // the roll is over and the condition still holds: press now
  pulse(s, m, fire, item);
}

// tank.js reads state.ai edges: a rising fire/item fires the cannon / uses the item
function pulse(s, m, fire, item) {
  const key = (fire ? "f" : "") + (item ? "i" : "");
  if (key === m.ai) return;
  m.ai = key; s.ai = { throttle: 1, steer: 0, hdg: null, fire, item, boost: false, reset: false };
}
