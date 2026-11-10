// THE RACE REFEREE (race lane). Owns ctx.place.state.race (the contract every lane and the HUD read) and
// ctx.place.state.roster (who drives which tank on which grid slot). Tanks write their own state; this
// reads where they stand, judges checkpoints/laps/positions, and writes the rows on change only.
//   race = { phase: waiting|countdown|racing|finished, goAt, startAt, laps, raceNo, winner, finishAt,
//            resultsAt, nextAt, standings: [{ id, name, color, bot, pid, lap, next, pos, finishedAt, time,
//            lapStartAt, lastLap, bestLap, finalLapAt, wrongWay, crossing }] }
//   next = index into track.yml checkpoints; next === checkpoints.length means "heading for the line".
//   crossing = set for the tick a racer takes its last line, cleared when it is given its place: the
//              crossings inside one tick are ordered by the line, so first across the line really is first.
import TRACK from "../../scripts/lib/data/track.yml";
import RACE from "../../scripts/lib/data/race.yml";
import { POINTS, dist, nearestOnTrack, lineFrame, trackProgress, arcOfPoint, lapArc, LOOP_LEN } from "../../scripts/lib/race-track.js";

export const cadence = "100ms";
const TEMPLATE = "templates/tank.js";
const CPS = TRACK.checkpoints;
export const LAPS = TRACK.laps ?? 3; // exported for tests/race.test.js: the race is this many laps
const START = { x: TRACK.startLine.x, z: TRACK.startLine.z };
const RESCUE = RACE.rescue ?? {};
const CP_ARC = CPS.map((i) => lapArc(arcOfPoint(i)));
// How far behind the snap spot a rescue may credit checkpoints. The credit window is (spot - credit, spot],
// so a window wider than the SHORTEST gap between consecutive checkpoints would swallow two of them and
// hand the racer a free stretch of track for standing still off-road. Bound it by that shortest gap, which
// is computed here rather than guessed, so reshaping the circuit cannot reopen the hole. Strict `<` below
// keeps the equal-gap case at a single checkpoint.
export const CP_GAP_MIN = Math.min(...CP_ARC.slice(1).map((v, i) => v - CP_ARC[i]), LOOP_LEN - CP_ARC.at(-1) + CP_ARC[0]);
export const CREDIT_M = Math.min(RESCUE.creditM ?? 160, CP_GAP_MIN); // exported for tests/race.test.js
const GAIN_M = RESCUE.gainM ?? 10;
const NUDGE_M = RESCUE.nudgeM ?? 12;
// How far a snap's exit speed carries the hull before anything it does is its own. Measured on this circuit
// (a hull set rolling at race.yml exitSpeed with nobody steering runs 30-47 m before the coast brake stops it;
// rollM, the 20 m of road the referee guarantees is there to roll onto, is half of that). It belongs in
// race.yml beside exitSpeed and rollM; this piece does not own that file, so it defaults here and is read
// from there the moment the key exists.
const GIFT_M = 40;
const mem = { tanks: {}, last: "", lastRoster: "", beep: null, sweepAt: 0 };

// The centreline point and driving tangent at a loop arc. scripts/lib/race-track.js projects a POINT onto
// the line; the snap needs the other direction, because the nudge asks for a place nudgeM metres further along
// the line than the one that was recorded and there is no hull standing there to project. The cumulative loop
// lengths are rebuilt here from the same POINTS and the same `dist`, so the two directions cannot disagree.
const CUM = [0];
for (let i = 0; i < POINTS.length; i++) CUM.push(CUM[i] + dist(POINTS[i], POINTS[(i + 1) % POINTS.length]));
export function arcFrame(s) {
  const t = ((s % LOOP_LEN) + LOOP_LEN) % LOOP_LEN;
  let i = CUM.length - 1;
  while (i > 0 && CUM[i] > t) i--;
  const a = POINTS[i], b = POINTS[(i + 1) % POINTS.length], len = CUM[i + 1] - CUM[i] || 1;
  const u = Math.max(0, Math.min(1, (t - CUM[i]) / len));
  return { s: t, x: a.x + (b.x - a.x) * u, z: a.z + (b.z - a.z) * u, tx: (b.x - a.x) / len, tz: (b.z - a.z) / len };
}

// How many metres of loop a metre of ground on a shortcut is worth. On the loop it is 1. A shortcut is
// scored as the stretch of road it cuts rather than as the lane it is, so the lane — which is shorter — is
// worth more per metre, and that factor is why taking it is worth taking at all. It is measured here from the
// same POINTS and the same cumulative lengths arcFrame() builds and the same `dist`, so the credit can never
// disagree with the projection that produced it.
export const SHORTCUT_K = new Map((TRACK.shortcuts ?? []).map((sc) => {
  let len = 0;
  for (let i = 0; i < sc.points.length - 1; i++) len += dist({ x: sc.points[i][0], z: sc.points[i][1] }, { x: sc.points[i + 1][0], z: sc.points[i + 1][1] });
  const to = CUM[sc.to] ?? 0, from = CUM[sc.from] ?? 0;
  const span = (to < from ? to + LOOP_LEN : to) - from;
  return [sc.name, len > 0 ? span / len : 1];
}));

// Where a rescue puts a racer, in metres of track progress. Pure, and exported so the cost of the rule can be
// measured over the whole circuit without a browser (tools/p27-cost.mjs).
//
// The snap used to be the projection recorded at the last *noticed* gain, which is a fixed point: a hull that
// slid along a bank kept counting metres while the spot stood still, so every rescue dragged it back to the same
// metre. Measured on the live game at (188,-76) on the east loop: five rescues in 50 s, two of them onto the
// identical point 0.2 m apart, the racer's track progress 200 m -> 200 m, and one of them moving the hull 4.3 m
// BACKWARDS along the road it had already driven.
//
// Three bounds replace it, and together they are the whole rule:
//   never behind — a snap may not set the hull back more than `gainM` of the ground it is standing on
//   never ahead  — the nudge may never carry the hull more than `nudgeM` beyond the ground it has driven
//   never the same — a snap that bought nothing is followed by another `nudgeM` along the line
// The forward ceiling is `earned + nudgeM`, and `earned` is the high-water mark of ground actually driven, not
// the counter: an earlier version let the snap raise the mark, which made the nudge compound — 12 m a rescue,
// 144 m over twelve rescues, which is a free track. The ceiling therefore moves only when a racer really
// drives, so the nudge is worth 12 m once and not a metre more, ever. "Never behind" is applied after it: a
// hull that has slid 25 m forward while stranded is put back `gainM` of where it stands, not all 25 m, because
// the first rule is the one the trap was made of.
// The checkpoint credit below never reads this value — it still reads the on-road spot — so `creditM` is intact.
export function snapTarget({ spotProg, prog, best, lastSnapProg, gainM = GAIN_M, nudgeM = NUDGE_M }) {
  const earned = Math.max(spotProg ?? 0, best ?? 0);
  let t = Math.max(spotProg ?? earned, prog - gainM);
  if (lastSnapProg != null) {
    let owed = 0;
    while (owed < 3 && prog - (lastSnapProg + owed * nudgeM) < nudgeM) owed++;
    t = Math.max(t, Math.min(lastSnapProg + owed * nudgeM, earned + nudgeM));
  }
  return t;
}

function sfx(ctx, clip, pid, volume = 0.8) {
  if (!clip) return;
  ctx.emit("playSound", { clip, volume }, { audience: pid ? { player: pid } : "all" });
}
function toPlayer(ctx, pid, name, payload) { if (pid) ctx.emit(name, payload, { audience: { player: pid } }); }
function freeSlot(roster, order) {
  const used = new Set(roster.map((r) => r.slot));
  for (const s of order) if (!used.has(s) && TRACK.grid[s]) return s;
  return null;
}
function groundY(ctx, x, z) {
  let h = null;
  try { h = ctx.place.terrain?.heightAt?.(x, z); } catch {}
  return Number.isFinite(h) ? h : TRACK.groundY ?? 0;
}
function spawnTank(ctx, slot, info) {
  const g = TRACK.grid[slot];
  const spec = {
    template: `${TEMPLATE}#tank`, tags: ["tank", "racer"],
    feetPosition: { x: g.x, y: groundY(ctx, g.x, g.z) + 0.4, z: g.z },
    rotation: { yaw: TRACK.startLine.yaw ?? 0 },
    // The hull's paint is named here rather than left to scripts/tank.js's onSpawn: that hook runs before the
    // template definition lands, so ctx.self.primitive is still null and the colour is never written. The result
    // was six tanks in the template's default red, while the HUD listed six different colours — you could not
    // tell your tank from a rival. Restating the primitive keeps the spec's colour the one the hull is built with.
    primitive: { kind: "scripted", script: "scripts/gen/tank.js", params: { part: "hull", color: info.color } },
    // scripts/tank.js is named here, not left to the template: the runtime stamps a template's `behavior`
    // onto obj.behavior, which the object model never reads (it builds `behaviors` from the spec), so a tank
    // that relied on the template would be a hull with no script at all — it would sit on the grid and never
    // move under its driver.
    behavior: ["scripts/tank.js"],
    state: { racerName: info.name, color: info.color, bot: info.bot, frozen: true, slot, raceOwned: true },
  };
  // bots are arcade drivers: a kinematic hull scripts/bot-drive.js moves along the racing line (never stalls)
  if (info.bot) { spec.behavior.push("scripts/bot-drive.js"); spec.physics = { body: "kinematic", friction: 0.3, restitution: 0.1 }; spec.state.arcade = true; }
  return ctx.spawn(spec);
}
function parkOnGrid(ctx, r) {
  const t = ctx.getObject(r.id), g = TRACK.grid[r.slot];
  if (!t || !g) return;
  t.feetPosition = { x: g.x, y: groundY(ctx, g.x, g.z) + 0.4, z: g.z };
  t.rotation = { yaw: TRACK.startLine.yaw ?? 0 };
  t.velocity = { x: 0, y: 0, z: 0 };
  const s = t.state;
  s.frozen = true; s.stunUntil = 0; s.boostUntil = 0; s.shieldUntil = 0; s.item = null; s.turbo = 1; s.gridPark = true;
  delete mem.tanks[r.id];
}
function setFrozen(ctx, roster, v) {
  for (const r of roster) {
    const t = ctx.getObject(r.id);
    if (t && !!t.state.frozen !== v) { t.state.frozen = v; if (v) { t.velocity = { x: 0, y: 0, z: 0 }; t.state.gridPark = false; } }
  }
}
function entry(r) {
  return { id: r.id, name: r.name, color: r.color, bot: !!r.bot, pid: r.pid ?? null, lap: 1, next: 0, pos: 0,
    finishedAt: null, time: null, lapStartAt: null, lastLap: null, bestLap: null, finalLapAt: null, wrongWay: false,
    crossing: null };
}

// --- the roster, the sweep and the controller ------------------------------------------------------
// ctx.place.objects is the runtime's object table: indexable by id, and NOT iterable (its `length` reads
// undefined, so spreading it throws "ctx.place.objects is not iterable"). The sweep therefore asks ctx.query,
// which walks the live object table itself. Never spread ctx.place.objects here.
// ctx.query always skips the object the ctx is bound to, and that object can be a tank, so self is added.
export function tankIds(ctx) {
  const ids = ctx.query({ tags: ["tank"], select: "ids" });
  const self = ctx.self;
  if (self?.tags?.includes?.("tank")) ids.push(self.id);
  return ids;
}

// Orphaned race tanks — a tank that carries raceOwned but no roster row, which is what a lost roster or a
// second spawn leaves behind. Returns the ids it destroyed, so a test can see the sweep's whole effect.
export function sweepOrphans(ctx, rosterIds) {
  const on = new Set(rosterIds);
  const gone = [];
  for (const id of tankIds(ctx)) {
    if (on.has(id)) continue;
    const t = ctx.getObject(id);
    if (t?.state?.raceOwned) { gone.push(id); ctx.destroy(id); }
  }
  return gone;
}

// The racers a present player is driving. Everything else — a bot, a racer whose player has left — is a grid
// filler and must never hold a controller: with two controlled objects the camera and the input latch onto
// whichever the object table hands back first, which is how a second "Driver" tank could steal your tank.
export function playerRacerIds(roster, pids) {
  return roster.filter((r) => !r.bot && r.pid && pids.has(r.pid)).map((r) => r.id);
}

// Strips the controller from every racer that no present player is driving. Returns the ids it took control away from.
export function soleController(ctx, roster, pids) {
  const mine = new Set(playerRacerIds(roster, pids));
  const cleared = [];
  for (const r of roster) {
    if (mine.has(r.id)) continue;
    const t = ctx.getObject(r.id);
    if (t && t.controller != null) { cleared.push(r.id); t.controller = null; }
  }
  return cleared;
}

// How many grid slots are over the field size once every human is counted, and which bots give them up.
// The humans are never trimmed: the grid is `racers` tanks however many of them are people.
export function spareBots(roster, racers) {
  const humans = roster.filter((r) => !r.bot).length;
  let spare = roster.length - Math.max(racers, humans);
  const out = [];
  for (let i = roster.length - 1; i >= 0 && spare > 0; i--) if (roster[i].bot) { out.push(roster[i].id); spare--; }
  return out;
}

// Publish the roster, but only when it moved. This runs BEFORE anything fallible in the tick: a throw further
// down used to lose the write, and the next tick read an empty roster and spawned the whole field a second
// time — twelve tanks on a six-tank grid, two of them named Driver and two of them controlled.
function publishRoster(ctx, roster) {
  const rj = JSON.stringify(roster.map(({ goneAt, ...r }) => r));
  if (rj === mem.lastRoster && (ctx.place.state.roster ?? []).length === roster.length) return;
  ctx.place.state.roster = roster;
  mem.lastRoster = rj;
}

// The how-to-play card is a modal drawn over the race it describes, and the grid now waits for it.
//
// It did not, and the join showed: the card is open from the first frame until the player closes it, the
// countdown runs underneath it, and a first-time player who took twenty seconds to read the rules joined a
// race that had been going for nine — measured: at clock 6.9 s with the card still up the phase was already
// `racing`, and at 13.6 s the leader was 158 m up and the player had been "reset" once for sitting still.
// The card's own button says GOT IT, which promises a start; there was no start to get to.
//
// The flag is read exactly where the HUD reads it (scripts/ui.js: `player.state?.helpOpen ?? true`), so the
// referee waits on precisely the thing the player is looking at, and never on a card that is not there.
export function cardOpen(players) {
  return (players ?? []).some((p) => (p.state?.helpOpen ?? true) === true);
}

export function syncHelpPause(race, players, now) {
  const open = cardOpen(players);
  const active = race.phase === "racing" || race.phase === "finished";
  if (active && open && !race.helpPaused) {
    race.helpPaused = true;
    race.pauseOpenAt = now;
  } else if (race.helpPaused && !open) {
    race.pauseAccum = (race.pauseAccum ?? 0) + Math.max(0, now - (race.pauseOpenAt ?? now));
    race.helpPaused = false;
    race.pauseOpenAt = null;
  }
  return active && !!race.helpPaused;
}

export function raceNow(race, now) {
  if (!race) return now;
  let t = now - (race.pauseAccum ?? 0);
  if (race.helpPaused && race.pauseOpenAt != null) t -= now - race.pauseOpenAt;
  return t;
}

// park everyone, trim spare bots, build fresh standings and start 3-2-1
function startCountdown(ctx, race, roster, now) {
  for (const id of spareBots(roster, RACE.racers)) { const i = roster.findIndex((r) => r.id === id); if (i >= 0) { ctx.destroy(id); roster.splice(i, 1); } }
  for (const r of roster) { r.joinNext = false; parkOnGrid(ctx, r); }
  race.phase = "countdown";
  race.raceNo = (race.raceNo ?? 0) + 1;
  race.goAt = now + RACE.countdownMs;
  race.startAt = null; race.winner = null; race.finishAt = null; race.resultsAt = null; race.nextAt = null;
  race.laps = LAPS;
  race.standings = roster.slice().sort((a, b) => a.slot - b.slot).map((r, i) => ({ ...entry(r), pos: i + 1 }));
  race.pauseAccum = 0; race.helpPaused = false; race.pauseOpenAt = null;
  mem.last = ""; mem.beep = null;
}

// Two tanks can cross inside one 100 ms tick, and the winner must be the one that actually got there first —
// not the one the race table happened to walk first. `crossing` carries the moment each hull first sat past
// the line this lap (at) and how far past it stood (along): earlier `at` wins, and a tie is the tank further
// down the road. Exported for tests/referee.test.js.
export function firstAcross(rows) {
  return rows.slice().sort((a, b) => (a.crossing?.at ?? 0) - (b.crossing?.at ?? 0) || (b.crossing?.along ?? 0) - (a.crossing?.along ?? 0));
}

// place is passed in, never recounted here: the judge walks race.standings itself, and a racer that finishes
// part-way through that walk has not been written back to the array yet, so a count taken from it is behind.
function finishRacer(ctx, race, s, now, place) {
  s.finishedAt = now; s.time = now - race.startAt; s.lap = LAPS; s.wrongWay = false;
  if (!race.winner) {
    race.winner = s.id; race.phase = "finished"; race.finishAt = now; race.resultsAt = now + RACE.graceMs;
  }
  if (s.pid) {
    sfx(ctx, place === 1 ? RACE.sounds.win : RACE.sounds.finish, s.pid, 0.9);
    toPlayer(ctx, s.pid, "milestone", { step: 1, name: "finished a race" });
    if (place === 1) toPlayer(ctx, s.pid, "milestone", { step: 2, name: "won a race" });
    toPlayer(ctx, s.pid, "stat", { name: place === 1 ? "races won" : "races finished" });
  }
}

// progress along the track: m.prog = metres past the start line since GO (laps included). A bot that has not
// gained GAIN_M of it in RESCUE.stuckMs (wall-grinding, beached, turned round) or sits far off the road
// for RESCUE.offMs is snapped back onto the centreline where it last made progress, facing the race, rolling.
// m.spot is that place and m.spotProg is the progress it was earned at; the two travel together, because the
// snap has to be able to say "you may go back to where you were" and "you may not go further than you earned"
// in the same units.
function progress(ctx, s, t, m, now, dt) {
  const pr = trackProgress(t.feetPosition), p = t.feetPosition;
  if (m.s == null) { let r = lapArc(pr.s); if (r > LOOP_LEN / 2) r -= LOOP_LEN; m.s = pr.s; m.prog = m.best = r; m.bestAt = now; m.off = 0; m.spot = pr; m.spotProg = r; m.px = p.x; m.pz = p.z; return; }
  // a snap (the referee's rescue or the tank's own reset) re-anchors progress to where the hull now stands
  const rs = (t.state.resets ?? 0) + (t.state.rescues ?? 0);
  if (m.rs != null && rs !== m.rs) m.settleUntil = now + (RESCUE.settleMs ?? 700);
  m.rs = rs;
  if (now < (m.settleUntil ?? 0)) { m.s = pr.s; m.bestAt = now; m.off = 0; m.px = p.x; m.pz = p.z; return; }
  let d = pr.s - m.s;
  if (d > LOOP_LEN / 2) d -= LOOP_LEN; else if (d < -LOOP_LEN / 2) d += LOOP_LEN;
  // FORWARD GROUND, NOT ARC. The arc is where the hull's PROJECTION sits, and a projection moves when the
  // hull does not: shoved sideways by a rival, spun across the vertex of a corner, or standing still while
  // the nearest segment changes hands under it. That is not a metre of road covered, and `best` — the
  // high-water mark every rescue ceiling is measured against — followed it up, so the nudge compounded on
  // ground nobody drove. Measured over a race with the player parked on the grid and never touching the
  // controls: the hull's progress ran -28 m to +7.7 m, 35.7 m of it credited without the throttle ever
  // being pressed, and a rescue logged "back": 24.7 — twenty-four metres handed to a tank standing still.
  // So the arc a tick may claim is capped by the ground the hull actually covered along the road's driving
  // direction, valued on the surface it is standing on: 1 m per metre on the loop, and SHORTCUT_K on a
  // shortcut, which is scored as the road it cuts. A racer who is driving is never capped — on the loop
  // the two are the same number — and one who is not driving is credited nothing at all.
  if (m.px != null) {
    const lim = ((p.x - m.px) * pr.tx + (p.z - m.pz) * pr.tz) * (SHORTCUT_K.get(pr.on) ?? 1);
    if (d > lim) d = lim; else if (d < -lim) d = -lim;
  }
  m.px = p.x; m.pz = p.z;
  if (Math.abs(d) < 60) { m.prog += d; m.drove = (m.drove ?? 0) + Math.max(0, d); }
  m.s = pr.s;
  // The stuck clock reads metres the hull actually drove (d is already capped to ground covered
  // along the road), not the prog counter crossing a floor that a snap froze. The old test left a
  // dead zone: a rescue's exit coast could stop with prog parked above floor + gainM but short of
  // the gift, refreshing bestAt on every tick for the rest of the race — one rescue and the stuck
  // rule never fired again.
  if ((m.drove ?? 0) >= GAIN_M) { m.drove = 0; m.bestAt = now; }
  // A snap may put the counter up to nudgeM past the driven high-water mark. It may not raise that mark, or the
  // nudge would compound — one rescue after another, each buying 12 m for nothing. So the gain test reads the
  // higher of the two, and `best` only moves once a racer has driven gainM past wherever it was last put down.
  const floor = Math.max(m.best, m.snapProg ?? -Infinity);
  if (m.prog > floor + GAIN_M) {
    // The ground a snap HANDS OVER is not driven ground. A rescue sets the hull rolling down the road at
    // exitSpeed with nobody steering it; measured over this circuit a hull runs 30-47 m before the coast
    // brake stops it, and rollM — the stretch of road the referee guarantees is there to roll onto — is 20.
    // Crediting that stretch let the rescue pay for itself: with the player parked on the grid and the
    // throttle never touched, the mark followed the referee's own exit speed up the road — thirteen
    // rescues in 190 s, and one of them handed "back": 24.7 to a tank standing still. So the mark every
    // rescue ceiling is measured against waits out the gift; the counter itself still follows the hull,
    // which really is standing there, and a racer driving away from a snap spends the gift in ~2 s.
    const gift = (m.giftProg ?? -Infinity) - GAIN_M;
    if (m.prog > gift) { m.best = m.prog; if (pr.d < (TRACK.width ?? 18) / 2) { m.spot = pr; m.spotProg = m.prog; } }
  }
  if (!RESCUE.stuckMs || t.state.arcade) return; // an arcade bot rides the line: nothing to rescue
  const ts = t.state, H = s.bot ? null : RESCUE.humans;
  if (!s.bot && (!H || t.controller == null)) return;
  const stuckMs = H ? H.stuckMs : RESCUE.stuckMs, offMs = H ? H.offMs : RESCUE.offMs;
  if ((ts.stunUntil ?? 0) > now || ts.frozen) { m.bestAt = Math.max(m.bestAt, now - stuckMs / 2); return; }
  m.off = pr.d > RESCUE.offTrackM ? m.off + dt * 1000 : 0;
  // a human idling on the road is left alone (AFK, lining up a shot); stuck counts only off the tarmac's edge
  const stuck = now - m.bestAt > stuckMs && (!H || pr.d > H.edgeM);
  if (stuck || m.off > offMs) rescue(ctx, s, t, m, now);
}

function rescue(ctx, s, t, m, now) {
  const sp = m.spot; if (!sp) return;
  const prog = m.prog ?? 0;
  // the arc the snap is made at, and the frame of the racing line there
  const target = snapTarget({ spotProg: m.spotProg, prog, best: m.best, lastSnapProg: m.snapProg });
  const f = arcFrame(sp.s + (target - (m.spotProg ?? target)));
  // the lane: on the road under the hull AND rollM further on, clear of other tanks, and — after a snap that
  // bought nothing — not the lane the last one used, so two rescues in a row never set the hull down twice in
  // the same place even when the arc bound has already stopped moving.
  const others = race_positions(ctx, s.id), rise = RESCUE.laneRiseM ?? 3, roll = RESCUE.rollM ?? 20;
  const ahead = { x: f.x + f.tx * roll, z: f.z + f.tz * roll };
  const roadY = groundY(ctx, f.x, f.z), aheadY = groundY(ctx, ahead.x, ahead.z);
  const lanes = (RESCUE.lanes ?? [0]).filter((o) => {
    const cx = f.x - f.tz * o, cz = f.z + f.tx * o;
    if (Math.abs(groundY(ctx, cx, cz) - roadY) > rise) return false;
    if (Math.abs(groundY(ctx, cx + f.tx * roll, cz + f.tz * roll) - aheadY) > rise) return false;
    return !others.some((p) => Math.hypot(p.x - cx, p.z - cz) < (RESCUE.clearM ?? 4.5));
  });
  const off = (m.lane != null && lanes.length > 1 && lanes.includes(m.lane) ? lanes.find((o) => o !== m.lane) : lanes[0]) ?? 0;
  const x = f.x - f.tz * off, z = f.z + f.tx * off;
  const v = RESCUE.exitSpeed ?? 8;
  t.feetPosition = { x, y: groundY(ctx, x, z) + (RESCUE.dropM ?? 1), z };
  t.rotation = { yaw: (Math.atan2(-f.tx, -f.tz) * 180) / Math.PI, pitch: 0, roll: 0 };
  t.velocity = { x: f.tx * v, y: 0, z: f.tz * v };
  try { t.angularVelocity = { x: 0, y: 0, z: 0 }; } catch {}
  t.state.stunUntil = 0; t.state.rescues = (t.state.rescues ?? 0) + 1;
  // checkpoints the spot is already past (within one stretch), so a snap never strands a racer behind one.
  // This reads the on-road spot's arc, never the nudged one: the credit window is exactly what it was.
  if (sp.on === "loop") {
    const r = lapArc(sp.s);
    while (s.next < CPS.length && r >= CP_ARC[s.next] && r - CP_ARC[s.next] < CREDIT_M) s.next++;
  } else m.sc = sp.on;
  m.prog = Math.max(m.best, target);
  m.snapProg = target; m.lane = off;
  // the stretch of road the exit speed carries the hull over before anything it does is its own; not driven
  m.giftProg = target + (RESCUE.giftM ?? GIFT_M);
  // the hull has been put down somewhere else, so the last ground it covered is the ground it is standing on:
  // the arc cap above reads the gap between the two, and a stale one would read the whole snap as driven
  m.s = f.s; m.px = x; m.pz = z;
  m.drove = 0; m.bestAt = now; m.settleUntil = now + (RESCUE.settleMs ?? 700); m.off = 0; m.last = null; m.wrong = 0;
  m.atLine = null; // the snap re-anchors the hull, so its crossing time starts again from here
  m.side = lineFrame({ x, z }).along;
  ctx.emit("flash", { target: s.id, color: "#8fb8de", duration: 0.6 });
  s.rescuedAt = now;
  if (s.pid) sfx(ctx, RACE.sounds.rescue, s.pid, 0.7);
  ctx.log("rescue", { name: s.name, at: { x: Math.round(x), z: Math.round(z) }, next: s.next, lap: s.lap,
    lane: off, back: +(target - prog).toFixed(1) });
}
// Walk the race table against the roster: drop rows whose racer has gone, and hand each racer a running count
// of who is already across the line, so a finisher is told the place it actually took rather than one tick late.
// Returns the surviving rows. Exported for tests/referee.test.js.
export function judgeGrid(standings, roster, judgeOne) {
  const onGrid = new Map(roster.map((r) => [r.id, r]));
  const live = [];
  let finishers = 0;
  for (const s of standings) {
    const r = onGrid.get(s.id);
    if (!r) continue; // the racer left: drop the row
    live.push(s);
    if (s.finishedAt != null) { finishers++; continue; }
    if (judgeOne(s, r, finishers)) finishers++;
  }
  return live;
}

// The order the race table is published in: racers across the line sort by the moment they crossed, everyone
// else by lap, then checkpoint, then metres gained, then metres still to run. Exported for tests.
export function orderStandings(a, b, tanks) {
  if (a.finishedAt != null || b.finishedAt != null) return (a.finishedAt ?? Infinity) - (b.finishedAt ?? Infinity);
  return b.lap - a.lap || b.next - a.next || (b.prog ?? 0) - (a.prog ?? 0) || (tanks[a.id]?.d ?? 1e9) - (tanks[b.id]?.d ?? 1e9);
}

function race_positions(ctx, self) {
  const out = [];
  for (const id of mem.ids ?? []) { if (id === self) continue; const f = ctx.getObject(id)?.feetPosition; if (f) out.push(f); }
  return out;
}

// Wrong way: driving against the nearest segment's driving direction. A racer has to be moving (a racer at a
// crawl is lining up a shot, not going backwards) and genuinely against the track, for RACE.wrongWayFrames
// ticks in a row; driving with the race, or stopping, winds it back down. Exported for tests/referee.test.js.
export function wrongWayStep(wrong, dx, dz, d, dt, tx, tz, frames) {
  if (!(d / dt > 4)) return Math.max(0, wrong - 0.25);
  if ((dx * tx + dz * tz) / d >= -0.3) return Math.max(0, wrong - 2);
  return Math.min(frames * 2, wrong + 1);
}

// checkpoints, shortcut credit, the line, wrong way: one racer, one tick
function judge(ctx, race, s, t, now, dt) {
  const p = t.feetPosition, m = (mem.tanks[s.id] ??= { wrong: 0 });
  if (s.next < CPS.length) {
    if (dist(p, POINTS[CPS[s.next]]) < RACE.checkpointRadius) s.next++;
    for (const sc of TRACK.shortcuts ?? []) {
      const inner = sc.points.slice(1, -1).map(([x, z]) => ({ x, z }));
      if (inner.some((q) => dist(p, q) < RACE.shortcutRadius)) m.sc = sc.name;
      if (m.sc === sc.name && dist(p, POINTS[sc.to]) < RACE.checkpointRadius) {
        while (s.next < CPS.length && CPS[s.next] > sc.from && CPS[s.next] <= sc.to) s.next++;
        m.sc = null;
      }
    }
  }
  const f = lineFrame(p);
  // the moment this hull first sat past the line since the last lap count: two tanks crossing inside one
  // 100 ms tick are told their places by it, so the tank that actually got there first is the winner. It is
  // armed here, before the crossing test reads it, and disarmed by the crossing itself — otherwise a racer
  // that never drops back behind the line would still be carrying the time it crossed an hour ago.
  if (f.along >= 0) m.atLine ??= now; else m.atLine = null;
  if (m.side != null && m.side < 0 && f.along >= 0 && Math.abs(f.lateral) < RACE.lineHalfWidth && s.next >= CPS.length) {
    const crossedAt = m.atLine ?? now;
    const lapTime = now - (s.lapStartAt ?? race.startAt);
    s.lastLap = lapTime; s.bestLap = s.bestLap == null ? lapTime : Math.min(s.bestLap, lapTime);
    s.next = 0; s.lapStartAt = now; m.atLine = null;
    // the last lap does not finish the racer here: the crossings this tick are settled together, so two
    // tanks a half-tank-length apart are told 1 and 2 by the line, not by the order of the race table
    if (s.lap >= LAPS) s.crossing = { at: crossedAt, along: f.along };
    else {
      s.lap++;
      if (s.lap === LAPS) { s.finalLapAt = now; sfx(ctx, RACE.sounds.finalLap, s.pid); }
      else sfx(ctx, RACE.sounds.lap, s.pid);
    }
  }
  m.side = f.along;
  // wrong way: moving against the nearest segment's driving direction
  if (m.last && s.finishedAt == null) {
    const dx = p.x - m.last.x, dz = p.z - m.last.z, d = Math.hypot(dx, dz);
    if (d / dt > 4) {
      const n = nearestOnTrack(p);
      m.wrong = wrongWayStep(m.wrong, dx, dz, d, dt, n.tx, n.tz, RACE.wrongWayFrames);
    } else m.wrong = wrongWayStep(m.wrong, dx, dz, d, dt, 0, 0, RACE.wrongWayFrames);
  }
  m.last = { x: p.x, z: p.z };
  s.wrongWay = s.finishedAt == null && m.wrong >= RACE.wrongWayFrames;
  const target = s.next < CPS.length ? POINTS[CPS[s.next]] : START;
  m.d = dist(p, target);
  if (s.finishedAt == null) progress(ctx, s, t, m, now, dt);
  s.prog = Math.round(m.prog ?? 0);
  // IDLE means "nobody is driving this tank", and nothing else.
  //
  // It used to also mean "a human with no track gain for idleMs", and the bots read that flag three ways:
  // they drop an idle tank out of the pack they pace to, out of the leader they close on, and out of the set
  // they shoot at. So a player who ran wide, sat on the bank for six seconds and was rescued came back to a
  // field that had quietly stopped racing them — and the rescue, which exists to put you back in the race, is
  // what tipped you out of it. The referee's own stuck rule reads the same number with the opposite meaning:
  // no progress is a fault to fix, not a state to exploit. One number, two meanings, nothing on the HUD. The
  // no-controller half is the one that means something, and it only ever holds for a tank nobody is sitting in.
  const idle = !s.bot && t.controller == null;
  if (!!s.idle !== idle) s.idle = idle;
}

export function tick(ctx) {
  const now = ctx.now();
  const dt = mem.at ? Math.max(0.05, (now - mem.at) / 1000) : 0.1; mem.at = now;
  const race = (ctx.place.state.race ??= { phase: "waiting", laps: LAPS, raceNo: 0, standings: [], winner: null });
  let roster = (ctx.place.state.roster ?? []).map((r) => ({ ...r })).filter((r) => ctx.getObject(r.id));
  const players = ctx.place.players;
  const pids = new Set(players.map((p) => p.id));
  const hasTemplate = ctx.world.files.includes(TEMPLATE) && ctx.world.files.includes("scripts/tank.js");
  const live = race.phase === "racing" || race.phase === "finished";
  const helpPaused = syncHelpPause(race, players, now);
  const rNow = raceNow(race, now);

  // who left: a tank waits for a reconnect, then goes
  for (const r of roster) {
    if (!r.pid) continue;
    if (pids.has(r.pid)) { delete r.goneAt; continue; }
    r.goneAt ??= now;
    if (now - r.goneAt > RACE.leaveGraceMs) { ctx.destroy(r.id); r.dead = true; }
  }
  roster = roster.filter((r) => !r.dead);

  // who arrived: a tank on a free slot, driven by them; mid-race they warm up and join the next race
  if (hasTemplate) for (const p of players) {
    const mine = roster.find((r) => r.pid === p.id);
    if (mine) {
      if (p.state.tankId !== mine.id) p.state.tankId = mine.id;
      const t = ctx.getObject(mine.id);
      if (t && t.controller == null) t.controller = p.id;
      continue;
    }
    if (!live && roster.length >= Math.max(RACE.racers, 1)) {
      const bi = roster.map((r) => !!r.bot).lastIndexOf(true);
      if (bi >= 0) { ctx.destroy(roster[bi].id); roster.splice(bi, 1); }
    }
    const slot = freeSlot(roster, RACE.humanSlots);
    if (slot == null) continue; // grid full: they spectate until a slot frees
    const used = new Set(roster.map((r) => r.color));
    const color = RACE.humanColors.find((c) => !used.has(c)) ?? RACE.humanColors[0];
    const name = p.displayName || "Driver";
    const id = spawnTank(ctx, slot, { name, color, bot: false });
    const t = ctx.getObject(id);
    if (t) { t.controller = p.id; if (live) t.state.frozen = false; }
    p.state.tankId = id;
    roster.push({ id, slot, pid: p.id, name, color, bot: false, joinNext: live });
    if (race.phase === "countdown") race.standings = [...race.standings, { ...entry(roster.at(-1)), pos: race.standings.length + 1 }];
  }

  // bots fill the grid; mid-race a lost bot is replaced on the grid, released at once, a lap-1 racer at the back
  if (hasTemplate && (!live || (race.phase === "racing" && now - (mem.refillAt ?? 0) > 3000))) {
    if (live) mem.refillAt = now;
    while (roster.length < RACE.racers) {
      const slot = freeSlot(roster, [0, 1, 2, 3, 4, 5, 6, 7]);
      if (slot == null) break;
      const used = new Set(roster.map((r) => r.name));
      const b = RACE.bots.find((x) => !used.has(x.name)) ?? RACE.bots[0];
      const id = spawnTank(ctx, slot, { ...b, bot: true });
      roster.push({ id, slot, pid: null, name: b.name, color: b.color, bot: true });
      if (live) { const t = ctx.getObject(id); if (t) t.state.frozen = false; race.standings = [...race.standings, { ...entry(roster.at(-1)), lapStartAt: rNow, pos: race.standings.length + 1 }]; break; }
      if (race.phase === "countdown") race.standings = [...race.standings, { ...entry(roster.at(-1)), pos: race.standings.length + 1 }];
    }
  }

  // The roster is written down here, before the sweep and the phase machine: those can throw, and a tick that
  // throws before the write leaves the place with an empty roster, which is a whole second grid next tick.
  publishRoster(ctx, roster);

  // orphaned race tanks (a lost roster): swept every 2 s
  if (now > mem.sweepAt) { mem.sweepAt = now + 2000; sweepOrphans(ctx, roster.map((r) => r.id)); }

  // one controller, and it is the player's
  soleController(ctx, roster, pids);

  const humansIn = roster.some((r) => !r.bot && r.pid && pids.has(r.pid));

  // the phase machine
  if (race.phase === "waiting") {
    setFrozen(ctx, roster, true);
    if (humansIn && roster.length && !cardOpen(players)) startCountdown(ctx, race, roster, now);
  } else if (!humansIn) {
    for (const r of roster) parkOnGrid(ctx, r);
    race.phase = "waiting"; race.standings = []; race.goAt = null;
  } else if (race.phase === "countdown") {
    setFrozen(ctx, roster, true);
    const sec = Math.ceil((race.goAt - now) / 1000);
    if (sec >= 1 && sec <= 3 && mem.beep !== sec) { mem.beep = sec; sfx(ctx, RACE.sounds.beep, null, 0.7); }
    if (now >= race.goAt) {
      race.phase = "racing"; race.startAt = race.goAt;
      race.standings = race.standings.filter((s) => roster.some((r) => r.id === s.id)).map((s) => ({ ...s, lapStartAt: race.goAt }));
      setFrozen(ctx, roster, false);
      sfx(ctx, RACE.sounds.go, null, 0.9);
    }
  } else {
    if (helpPaused) setFrozen(ctx, roster, true);
    // racing / finished: judge every racer still out there. The rows are judged in place, so a reader that
    // compares them by reference (bot-drive, the HUD) sees nothing move unless a row really moved, and the
    // array itself is republished only when the order or the membership changes — not ten times a second.
    mem.ids = roster.map((r) => r.id);
    const live = helpPaused ? race.standings.filter((s) => roster.some((r) => r.id === s.id)) : judgeGrid(race.standings, roster, (s, r) => {
      const t = ctx.getObject(s.id);
      if (!t) return false;
      if ((race.phase === "racing" || race.phase === "finished") && t.state.frozen && !r.joinNext && !helpPaused) t.state.frozen = false;
      judge(ctx, race, s, t, rNow, helpPaused ? 0 : dt);
      return s.finishedAt != null;
    });
    // the crossings of this tick, settled together and ordered by the line: the first of them is the winner
    const crossing = helpPaused ? [] : firstAcross(live.filter((s) => s.crossing != null && s.finishedAt == null));
    if (crossing.length) {
      const before = live.filter((s) => s.finishedAt != null && s.finishedAt !== rNow).length;
      for (let i = 0; i < crossing.length; i++) { const s = crossing[i]; s.crossing = null; finishRacer(ctx, race, s, rNow, before + i + 1); }
    }
    live.sort((a, b) => orderStandings(a, b, mem.tanks));
    let reordered = live.length !== race.standings.length;
    for (let i = 0; !reordered && i < live.length; i++) if (live[i] !== race.standings[i]) reordered = true;
    for (let i = 0; i < live.length; i++) live[i].pos = i + 1;
    if (reordered) race.standings = live;
    if (race.phase === "finished") {
      if (live.every((s) => s.finishedAt != null) && race.resultsAt > rNow) race.resultsAt = rNow;
      if (!race.nextAt && rNow >= race.resultsAt) race.nextAt = rNow + RACE.resultsMs;
      if (race.nextAt && rNow >= race.nextAt) startCountdown(ctx, race, roster, now);
    }
  }

  // music: the race track under countdown and racing, the victory loop over the results
  try {
    if (race.phase === "countdown" || race.phase === "racing") ctx.music.play(RACE.music.race, { fade: 1.5, volume: 0.5 });
    else if (race.phase === "finished") ctx.music.play(RACE.music.results, { fade: 2, volume: 0.55 });
    else if (ctx.music.now()) ctx.music.stop({ fade: 2 });
  } catch {}

  // the roster is published again at the end, because the phase machine (a join, a trim, a lost racer) moves it
  publishRoster(ctx, roster);
}
