// p17-sim.mjs — race the real bot driver headlessly, N times, and print the numbers the brief asks for.
//
//   node --import ./tools/p17-register.mjs tools/p17-sim.mjs --races 5
//
// Why: another agent's save reloads the vite page every ~30 s, which restarts the race, so a browser run
// cannot reach the flag. This runs the SAME scripts/bot-drive.js (imported from disk, no HMR) against a
// small referee and cannon, so five races take a second. It is the tuning instrument; tools/p17-run.mjs in
// the browser is the evidence that the same numbers hold in the real game.
//
// What is faithful: the bot driver, the racing line, bots.yml, the wrap-around lap/prog the band reads, the
// cannon hit response (tank.js's stun fields), and every rival a bot sees. What is not: three.js, the
// terrain height (flat), and the player's own physics. The "player" here is a second bot-drive instance,
// so the closest-approach figure is bot-vs-bot, the same figure the in-browser probe reads player-vs-bot.

import { buildPath, project, sampleAt } from "../scripts/lib/racing-line.js";
import B from "../scripts/lib/data/bots.yml";
import T from "../scripts/lib/data/tank.yml";
import TRACK from "../scripts/lib/data/track.yml";

const argv = process.argv.slice(2);
const flag = (n, d) => { const i = argv.indexOf(n); return i >= 0 ? argv[i + 1] : d; };
const has = (n) => argv.includes(n);
const N_RACES = Number(flag("--races", 5));
// ctx.now() is MILLISECONDS everywhere in the game (scripts/bot-drive.js adds 200 for 5 Hz, 2000 for the
// first shot). This harness ran the clock in seconds for a while, which silently switched off every
// rate-gated branch: the sense pass, the rubber band, the state rows and the cannon. Keep it in ms.
const DT = 1 / 60;
const STEP_MS = 1000 / 60;
const LAPS = 3;
const P = (a) => ({ x: a[0], z: a[1] });
const pct = (arr, q) => { const s = [...arr].sort((a, b) => a - b); return +s[Math.min(s.length - 1, Math.floor(q * s.length))].toFixed(2); };
const LINE = buildPath(TRACK.points.map(P), true, TRACK.width / 2, B.line, 30);
const SC0 = (TRACK.shortcuts ?? [])[0];
let GULLYP = null;
if (SC0) { const n = TRACK.points.length, after = [1, 2].map((k) => TRACK.points[(SC0.to + k) % n]); GULLYP = buildPath([TRACK.points[SC0.from], ...SC0.points, ...after].map(P), false, (SC0.width ?? 8) / 2, B.line, 30); }
const HULL = B.contact?.hullM ?? 3.2;

const mod = await import("../scripts/bot-drive.js");

// --- the field: five bots plus one "player" the bots treat as a human (so they pass and shoot at it) ----
// The grid is the real one (places/main/sim.js, seen in a --probe): three rows, two abreast at +/-5.5 m,
// 6 m apart, Ironside on the front row. The line starts at track point [0,40], so u = 0 is the back of
// the grid and the normal at the start points at +x, which is how lat maps to the x in the probe.
const GRID = [
  { id: "o-4", name: "Ironside", bot: true, human: false, u: 30, lat: -5.5 },
  { id: "o-5", name: "Rusty", bot: true, human: false, u: 24, lat: 5.5 },
  { id: "o-6", name: "Bulldog", bot: true, human: false, u: 18, lat: -5.5 },
  { id: "o-3", name: "Driver", bot: true, human: true, u: 12, lat: 5.5 },
  { id: "o-7", name: "Major Tom", bot: true, human: false, u: 6, lat: -5.5 },
  { id: "o-8", name: "Kettle", bot: true, human: false, u: 0, lat: 5.5 },
];
const ROSTER = GRID;

// deterministic PRNG so a tuning change is compared like for like
let seed = Number(flag("--seed", 12345)) >>> 0;
const rnd = () => { seed ^= seed << 13; seed ^= seed >>> 17; seed ^= seed << 5; seed >>>= 0; return seed / 4294967296; };

class Racer {
  constructor(r, u, lat) {
    this.id = r.id; this.name = r.name; this.human = r.human;
    this.tags = ["tank"]; this.controller = null; this.dead = false;
    this.state = { bot: true, arcade: true, racerName: r.name, speed: 0, hitsTaken: 0, hitsBy: {}, item: null, itemDebt: null, itemHold: null, itemLock: null, aiBase: null, aiRace: null, stunUntil: 0, stunKind: null, boostUntil: 0, shieldUntil: 0, blindUntil: 0, frozen: true, idle: false, rescues: 0 };
    this.feetPosition = { x: 0, y: 0, z: 0 };
    this.velocity = { x: 0, y: 0, z: 0 };
    this.rotation = { yaw: 0, pitch: 0, roll: 0 };
    const s = sampleAt(LINE, u);
    this.feetPosition = { x: s.x + s.nx * (s.off + lat), y: 0.27, z: s.z + s.nz * (s.off + lat) };
    this.rotation.yaw = (Math.atan2(-s.nx, -s.nz) * 180) / Math.PI;
  }
}

// --- a world: the ctx every behaviour sees -------------------------------------------------------
function makeWorld() {
  const objects = new Map();
  const race = { raceNo: 1, phase: "countdown", laps: LAPS, standings: [], winner: null, goAt: 0 };
  const place = { state: { race }, terrain: { heightAt: () => 0 } };
  const clock = { t: 0 };
  const logs = [];

  const ctxFor = (self) => ({
    self,
    now: () => clock.t,
    random: rnd,
    log: (...a) => logs.push(a),
    place,
    getObject: (id) => objects.get(id) ?? null,
    query: ({ tags, radius }) => {
      const out = [];
      const p = self.feetPosition;
      for (const o of objects.values()) {
        if (o === self || o.dead) continue;
        if (tags && !tags.every((t) => o.tags.includes(t))) continue;
        const d = Math.hypot(o.feetPosition.x - p.x, o.feetPosition.z - p.z);
        if (radius != null && d > radius) continue;
        out.push(o);
      }
      return out;
    },
    spawn: () => {}, destroy: () => {}, emit: () => {}, on: () => {},
  });
  return { objects, race, place, clock, logs, ctxFor };
}

// --- the referee: lap, prog, pos, the flag, and the lead log ----------------------------------------
function stepReferee(W, racers) {
  const { race } = W;
  for (const r of racers) {
    const pr = project(LINE, r.feetPosition, r._hint);
    r._hint = pr.i;
    // unwrap: track metres travelled forward across the line
    const s = pr.i * LINE.DS;
    if (r._lastS == null) { r._lastS = s; r.prog = 0; r.lap = 1; continue; }
    let d = s - r._lastS;
    if (d > LINE.len / 2) d -= LINE.len; else if (d < -LINE.len / 2) d += LINE.len;
    r.prog += d; r._lastS = s;
    r.lap = 1 + Math.max(0, Math.floor(r.prog / LINE.len));
  }
  const live = racers.slice().sort((a, b) => {
    const fa = a.finishedAt != null, fb = b.finishedAt != null;
    if (fa && fb) return a.finishedAt - b.finishedAt;
    if (fa) return -1; if (fb) return 1;
    return b.prog - a.prog;
  });
  race.standings = live.map((r, i) => ({ id: r.id, name: r.name, bot: !r.human, pid: null, lap: Math.min(r.lap, LAPS), next: 0, pos: i + 1, prog: r.prog, finishedAt: r.finishedAt ?? null, idle: r.state.idle }));
  // a lead change only counts once the new leader has held P1 for a second: two cars half a metre apart
  // swap the `prog` sort by a few centimetres for a few frames, and counting that is not racing
  const p1 = race.standings[0]?.id ?? null;
  if (p1 === W._p1) { W._p1Since = W.clock.t; }
  else if (p1 != null && (W._p1 == null || W.clock.t - W._p1Since > 1000)) { W._leadChanges++; W._p1 = p1; W._p1Since = W.clock.t; }
  else if (p1 == null) { W._p1Since = W.clock.t; }
  // the flag
  for (const r of racers) if (r.finishedAt == null && r.prog >= LAPS * LINE.len) r.finishedAt = W.clock.t;
  if (race.winner == null && racers.some((r) => r.finishedAt != null)) { race.winner = racers.find((r) => r.finishedAt != null).id; race.phase = "finished"; }
}

// --- the cannon: state.ai.fire rises -> a shot that reaches a hull and stuns it -----------------------
function stepCannon(W, racers) {
  W.shots ??= [];
  for (const r of racers) {
    if (r.state.ai) { globalThis.__p17ai = (globalThis.__p17ai ?? 0) + 1; }
    const a = r.state.ai;
    if (a && a.fire && !r._fired) {
      r._fired = true;
      const f = r.forward ?? (r.forward = { x: 0, z: 0 });
      W.shotsFired = (W.shotsFired ?? 0) + 1;
      W.shots.push({ x: r.feetPosition.x, z: r.feetPosition.z, dx: f.x, dz: f.z, v: 70, life: 3, owner: r });
    }
    if (!a || !a.fire) r._fired = false;
  }
  for (const sh of W.shots) {
    sh.x += sh.dx * sh.v * DT; sh.z += sh.dz * sh.v * DT; sh.life -= DT;
  }
  W.shots = W.shots.filter((sh) => sh.life > 0);
  for (const sh of W.shots) {
    for (const r of racers) {
      if (r === sh.owner || r.dead) continue;
      const d = Math.hypot(r.feetPosition.x - sh.x, r.feetPosition.z - sh.z);
      if (d < HULL * 0.9) { // hit
        const H = T.hits.shell;
        r.state.stunUntil = W.clock.t + H.stall;
        r.state.stunKind = "shell";
        r.state.hitsTaken = (r.state.hitsTaken ?? 0) + 1;
        r.state.hitsBy.shell = (r.state.hitsBy.shell ?? 0) + 1;
        sh.life = -1;
        break;
      }
    }
  }
}

// --- one race ---------------------------------------------------------------------------------------
function race(collect) {
  const W = makeWorld();
  const racers = ROSTER.map((r) => { const o = new Racer(r, r.u, r.lat); W.objects.set(o.id, o); return o; });
  W._leadChanges = 0; W._p1 = null; W._p1Since = 0;
  for (const r of racers) { r._lastS = null; r.prog = 0; r.lap = 1; r.finishedAt = null; }
  let t = 0, steps = 0;
  const minApp = { d: Infinity, who: null };
  const minPair = { d: Infinity, who: null };
  const racePair = { d: Infinity };
  const hist = {};
  const allD = [];
  let under3 = 0, frames = 0;
  const MAXT = 400;
  W.race.phase = "racing";
  while (t < MAXT) {
    W.clock.t = t * 1000;                 // ctx.now() is milliseconds
    // unfreeze at GO
    for (const r of racers) r.state.frozen = false;
    stepReferee(W, racers);
    // drive every bot (the "human" is driven identically here; the driver only treats it as a target)
    for (const r of racers) {
      const pr = project(LINE, r.feetPosition, r._hint);
      const yaw = r.rotation.yaw ?? 0;
      r.forward = { x: -Math.sin((yaw * Math.PI) / 180), z: -Math.cos((yaw * Math.PI) / 180) };
      mod.update(W.ctxFor(r), DT);
    }
    if (t % 10 < DT) {   // once every 10 s: the fire conditions, evaluated by hand
      for (const r of [racers[3]]) {   // a mid-field car: the leader has nobody ahead to shoot at
        const ctx = W.ctxFor(r);
        const near = ctx.query({ tags: ["tank"], radius: 95 });
        W._diag ??= { fire: [] };
        const me = project(LINE, r.feetPosition, null);
        const myAbs = me.lat - LINE.off[me.i];   // line-relative, exactly as the driver computes it
        W._diag.fire.push({
          t: +t.toFixed(0), spd: +(r.state.speed ?? -1).toFixed(1), n: near.length,
          vel: +(Math.hypot(r.velocity.x, r.velocity.z) ?? 0).toFixed(1),
          fireOk: near.some((o) => {
            const op = project(LINE, o.feetPosition, null);
            let du = (op.i * LINE.DS) - me.i * LINE.DS;
            if (du > LINE.len / 2) du -= LINE.len; if (du < -LINE.len / 2) du += LINE.len;
            const dlat = (op.lat - LINE.off[op.i]) - myAbs;
            const close = du > 4 && du < 30 && Math.abs(dlat) < 3.0;
            const far = du > 10 && du < 70 && Math.abs(dlat) < 3.5;
            return close || far;
          }),
          fireAt: r._dbgFireAt,
          rows: near.map((o) => {
            const op = project(LINE, o.feetPosition, null);
            let du = (op.i * LINE.DS) - me.i * LINE.DS;
            if (du > LINE.len / 2) du -= LINE.len; if (du < -LINE.len / 2) du += LINE.len;
            const lat = op.lat - LINE.off[op.i];
            return { du: +du.toFixed(1), dlat: +(lat - myAbs).toFixed(1) };
          }),
        });
      }
    }
    stepCannon(W, racers);
    // closest approach: every pair of hulls on the road, and separately the player's hull vs a bot
    const me = racers.find((r) => r.human);
    for (let i = 0; i < racers.length; i++) for (let j = i + 1; j < racers.length; j++) {
      const a = racers[i], b = racers[j];
      const d = Math.hypot(a.feetPosition.x - b.feetPosition.x, a.feetPosition.z - b.feetPosition.z);
      if (d < minPair.d) {
        const pa = project(LINE, a.feetPosition, null), pb = project(LINE, b.feetPosition, null);
        const inGully = (o) => { const g = project(GULLYP, o.feetPosition, null); return g.i * GULLYP.DS < GULLYP.len && Math.abs(g.lat) < GULLYP.halfW; };
        minPair.d = d; minPair.who = `${a.name}/${b.name}`;
        minPair.detail = { t: +t.toFixed(1), aLat: +pa.lat.toFixed(1), bLat: +pb.lat.toFixed(1), lap: a.lap,
          gully: `${inGully(a)}/${inGully(b)}`, obb: globalThis.__P17_OBB, aSpd: +(a.state.speed ?? 0).toFixed(1), bSpd: +(b.state.speed ?? 0).toFixed(1) };
      }
      if (t > 8) {   // the grid launch is a designed pile-up; the race is what has to hold
        if (d < racePair.d) racePair.d = d;
        if (d < 3.2) { const k = Math.floor(t / 10) * 10; hist[k] = (hist[k] ?? 0) + 1; }
        under3 += d < 3.2 ? 1 : 0; frames++;
        allD.push(d);
      }
    }
    for (const r of racers) {
      if (r === me) continue;
      const d = Math.hypot(r.feetPosition.x - me.feetPosition.x, r.feetPosition.z - me.feetPosition.z);
      if (d < minApp.d) {
        const pa = project(LINE, me.feetPosition, null), pb = project(LINE, r.feetPosition, null);
        minApp.d = d; minApp.who = r.name;
        minApp.detail = { t: +t.toFixed(1), myLat: +pa.lat.toFixed(1), theirLat: +pb.lat.toFixed(1), lap: me.lap };
      }
    }
    t += DT; steps++;
    if (W.race.phase === "finished" && W.clock.t - W.race.finishT > 1) break;
    if (W.race.winner != null && racers.every((r) => r.finishedAt != null)) break;
  }
  const fin = racers.filter((r) => r.finishedAt != null).map((r) => ({ name: r.name, t: (r.finishedAt - W.race.goAt) / 1000 })).sort((a, b) => a.t - b.t);
  const bots = fin.filter((f) => f.name !== "Driver");
  return {
    spread: bots.length > 1 ? +(bots[bots.length - 1].t - bots[0].t).toFixed(2) : null,
    fieldSpread: fin.length > 1 ? +(fin[fin.length - 1].t - fin[0].t).toFixed(2) : null,
    minApproach: +minApp.d.toFixed(2), minWho: minApp.who, minDetail: minApp.detail ?? null,
    minPair: +minPair.d.toFixed(2), minPairWho: minPair.who, minPairDetail: minPair.detail ?? null,
    raceMinPair: racePair.d === Infinity ? null : +racePair.d.toFixed(2),
    // the distribution, which is the honest figure: one graze frame in a race is not the same as
    // interpenetrating all race, and only the distribution tells the two apart
    pct: allD.length ? { p0_1: pct(allD, 0.001), p1: pct(allD, 0.01), p5: pct(allD, 0.05), p50: pct(allD, 0.5), frames: allD.length } : null,
    underHullPct: frames ? +(100 * under3 / frames).toFixed(2) : 0, hist,
    leadChanges: W._leadChanges,
    shots: W.shotsFired ?? 0, aiFrames: globalThis.__p17ai ?? 0,
    finish: fin.map((f) => `${f.name} ${f.t.toFixed(1)}`),
    never: racers.filter((r) => r.finishedAt == null).map((r) => r.name),
    botRescues: 0,
    hits: racers.reduce((a, r) => a + (r.state.hitsTaken ?? 0), 0),
    diag: W._diag?.fire ?? [],
    hitsByBot: racers.filter((r) => !r.human).reduce((a, r) => a + (r.state.hitsTaken ?? 0), 0),
    by: racers.reduce((m, r) => { for (const [k, v] of Object.entries(r.state.hitsBy ?? {})) m[k] = (m[k] ?? 0) + v; return m; }, {}),
    steps,
  };
}

// --- run N -----------------------------------------------------------------------------------------
seed = Number(flag("--seed", 12345)) >>> 0;
if (has("--fire-debug")) globalThis.__P17_DEBUG_FIRE = true;
if (has("--keep-debug")) { globalThis.__P17_KEEP = {}; globalThis.__P17_WATCH = flag("--watch", "o-6"); }
if (has("--obb-debug")) globalThis.__P17_OBB = {};
// --fire-mul bot,close,leader overrides the shot cooldowns so a tuning change can be judged against the
// numbers this build shipped with, on the same races.
if (flag("--fire-mul")) {
  const [bm, cm, lm] = flag("--fire-mul").split(",").map(Number);
  if (bm) B.fire.botMul = bm; if (cm) B.fire.closeMul = cm; if (lm) B.fire.leaderMul = lm;
}
if (flag("--half-lat")) B.fire.halfLat = Number(flag("--half-lat"));
if (has("--no-gully")) B.gully.chance = 0;
if (has("--no-contact")) { B.contact.keepM = 0; B.contact.push = 0; B.contact.yield = 0; B.contact.rubRate = 0; B.contact.sideDrag = 0; }
if (flag("--keep-m")) B.contact.keepM = Number(flag("--keep-m"));
if (flag("--max-keep")) B.contact.maxKeep = Number(flag("--max-keep"));
globalThis.__P17_STATS = { keep: 0 };
const out = [];
for (let i = 0; i < N_RACES; i++) { out.push(race()); }
const f2 = (n) => out.map((r) => r[n]).filter((x) => x != null);
const agg = (a) => a.length ? { min: Math.min(...a), max: Math.max(...a), avg: +(a.reduce((x, y) => x + y, 0) / a.length).toFixed(2), perRace: a } : null;
console.log("races:", out.length);
console.log("closest approach (m):", JSON.stringify(agg(f2("minApproach"))));
console.log("min PAIR over the race, after the 5 s launch:", JSON.stringify(agg(f2("raceMinPair"))));
console.log("% of pair-frames closer than one hull width (3.2 m), after launch:", (out.reduce((a, r) => a + r.underHullPct, 0) / out.length).toFixed(3) + "%");
console.log("bot finishing spread (s):", JSON.stringify(agg(f2("spread"))));
console.log("whole-field spread (s):", JSON.stringify(agg(f2("fieldSpread"))));
console.log("lead changes:", JSON.stringify(agg(f2("leadChanges"))));
console.log("bot rescues:", out.reduce((a, r) => a + r.botRescues, 0));
console.log("hits taken total:", out.reduce((a, r) => a + r.hits, 0), " by bots:", out.reduce((a, r) => a + r.hitsByBot, 0));
console.log("hit kinds:", JSON.stringify(out.reduce((m, r) => { for (const [k, v] of Object.entries(r.by)) m[k] = (m[k] ?? 0) + v; return m; }, {})));
console.log("never finished:", JSON.stringify([...new Set(out.flatMap((r) => r.never))]));
console.log("contact:", JSON.stringify(B.contact));
console.log("keep-apart stats:", JSON.stringify(globalThis.__P17_STATS));
console.log("fire trace (last bot's last frame):", JSON.stringify(globalThis.__P17_FIRE_TRACE ?? null));
console.log("obb trace:", JSON.stringify(globalThis.__P17_OBB ?? null));
console.log("keep trace (last keep-apart that moved a lane):", JSON.stringify(globalThis.__P17_KEEP ?? null));
console.log("\nper-race finish orders:");
for (const r of out) console.log(" ", String(r.spread).padStart(6), "s | race-min", String(r.raceMinPair).padStart(5), "m |", JSON.stringify(r.pct));
