// p17 measurement harness — the opponents' race probe. Not game code: it runs alongside the game in the
// page, drives the human tank so a measurement race is a race, and samples what the brief asks for.
//
//   await import('/tools/p17-probe.js')  ->  window.__p17  (install/report/trace)
//
// It answers, per race:
//   closest approach  centre-to-centre, every bot against the player's hull, every frame
//   finishing spread  first to last across the flag, in seconds
//   lead changes      how often P1 changed hands
//   rescues           counted per racer, so a bot needing one is visible
//   fighting          hits taken by kind, metres lost to hits, and the place a hit costs 40 s later
// A reload (another agent's edit) throws window away, so tools/p17-run.mjs re-imports this on every load.

import { buildPath, project, sampleAt } from "../scripts/lib/racing-line.js";
import TRACK from "../scripts/lib/data/track.yml";
import BOTS from "../scripts/lib/data/bots.yml";

const P = (a) => ({ x: a[0], z: a[1] });
const LINE = buildPath(TRACK.points.map(P), true, TRACK.width / 2, BOTS.line, 30);
const HALF = (TRACK.width ?? 18) / 2;
export const HULL_W = 3.2;   // templates/tank.js, as runtime/builtins/physics.js bodyHalf() reads it
const BRAKE = 8;              // m/s^2 the racing line's caps are baked with (bots.yml line.brake)

const g = window.__tankRally;
const rt = g.runtime;
const tanks = () => [...rt.objects.values()].filter((o) => (o.tags ?? []).includes("tank"));
const player = () => tanks().find((o) => o.controller != null);
const nameOf = (o) => rt.place.state?.race?.standings?.find((s) => s.id === o.id)?.name ?? o.id;

let C = blank();
let raceNo = 0;
let spikes = {};          // a kinematic hull reporting an impossible speed: the step/dt bookkeeping
let shots = 0;
const TRACE = [];
const MARKS = [];         // {t, name} the runner photographs
const fired = new Set();  // marks already queued, kept across reloads so a reload does not re-shoot one
let lastTrace = 0, lastMark = -1;

// Another agent's save reloads the page and throws window away, so everything the brief asks for is
// written through to sessionStorage as it happens: the measurement resumes mid-race after a reload and
// the runner only has to read it back.
const KEY = "p17-measure-v1";
const persist = () => {
  try { sessionStorage.setItem(KEY, JSON.stringify({ arch: ARCHIVE, no: raceNo, c: C, sp: spikes, mark: lastMark, tr: TRACE.slice(-400), fired: [...fired] })); } catch {}
};
const restore = () => {
  try {
    const raw = JSON.parse(sessionStorage.getItem(KEY) || "null");
    if (!raw) return false;
    if (Array.isArray(raw.arch)) ARCHIVE.push(...raw.arch);
    raceNo = raw.no ?? 0;
    if (raw.c) C = raw.c;
    if (raw.sp) spikes = raw.sp;
    if (raw.mark != null) lastMark = raw.mark;
    if (Array.isArray(raw.tr)) TRACE.push(...raw.tr);
    if (Array.isArray(raw.fired)) for (const f of raw.fired) fired.add(f);
    return true;
  } catch {}
  return false;
};
const liveKey = "p17-live-v1";
const persistLive = () => { try { sessionStorage.setItem(liveKey, JSON.stringify(summarise())); } catch {} };
export function live() { try { return JSON.parse(sessionStorage.getItem(liveKey) || "null"); } catch { return null; } }

function blank() {
  // 1e9 rather than Infinity: this object goes through JSON on every persist, and Infinity becomes null
  return { minD: 1e9, minPair: null, pairs: {}, leads: [], finishes: {}, samples: 0, t0: null, offRoad: 0, resc: {} };
}
const ARCHIVE = [];

function summarise() {
  const race = rt.place.state?.race;
  const st = race?.standings ?? [];
  const row = (s) => {
    const o = rt.objects.get(s.id), A = o?.state?.aiRace;
    return { name: s.name, bot: !!o?.state?.bot, t: s.finishedAt != null && C.t0 != null ? +((s.finishedAt - C.t0) / 1000).toFixed(2) : null, hits: A?.hits ?? 0, by: A?.by ?? null, lostM: A?.lostM ?? 0, stick: A?.stick ?? null, flag: A?.flag ?? null, rescues: C.resc[s.id] ?? 0 };
  };
  const all = st.map(row);
  const fin = all.filter((a) => a.t != null).sort((a, b) => a.t - b.t);
  return {
    race: raceNo,
    minApproach: C.samples && C.minD < 1e9 ? +C.minD.toFixed(2) : null,
    minPairName: C.minPair ? nameOf(rt.objects.get(C.minPair)) : null,
    hullWidth: HULL_W,
    pairMin: Object.fromEntries(Object.entries(C.pairs).map(([k, v]) => [nameOf(rt.objects.get(k)) ?? k, +v.d.toFixed(2)])),
    leadChanges: Math.max(0, C.leads.length - 1),
    leadLog: C.leads.map((id) => (id ? nameOf(rt.objects.get(id)) : "-")),
    finishOrder: fin.map((a) => `${a.name} ${a.t}`),
    spread: fin.length > 1 ? +(fin[fin.length - 1].t - fin[0].t).toFixed(2) : null,
    fieldSpread: fin.length > 1 ? +(fin.filter((a) => a.bot).slice(-1)[0].t - fin.filter((a) => a.bot)[0].t).toFixed(2) : null,
    neverFinished: all.filter((a) => a.t == null).map((a) => a.name),
    offRoadFrames: C.offRoad, samples: C.samples,
    botRescues: all.filter((a) => a.bot).reduce((n, a) => n + a.rescues, 0),
    humanRescues: all.filter((a) => !a.bot).reduce((n, a) => n + a.rescues, 0),
    hitsTaken: all.reduce((n, a) => n + a.hits, 0),
    hitByKind: all.reduce((m, a) => { for (const [k, v] of Object.entries(a.by ?? {})) m[k] = (m[k] ?? 0) + v; return m; }, {}),
    metresLost: all.reduce((n, a) => n + (a.lostM ?? 0), 0),
    stick: all.flatMap((a) => (a.stick ?? []).map((x) => `${a.name} ${x}`)),
    velSpikes: spikes,
  };
}

// ---- sample ------------------------------------------------------------------------------
function sample() {
  const race = rt.place.state?.race;
  if (!race) return;
  if (race.raceNo !== raceNo) {
    if (raceNo) ARCHIVE.push(summarise());
    raceNo = race.raceNo; C = blank(); spikes = {}; window.__p17Done = null; window.__p17Shots = []; lastMark = -1;
    persist();
  }
  const now = rt.clock;
  if (C.t0 == null && (race.phase === "racing" || race.phase === "finished")) C.t0 = now;
  const me = player();
  if (!me || C.t0 == null) return;
  C.samples++;
  const p = me.feetPosition;
  for (const o of tanks()) {
    if (o === me) continue;
    const d = Math.hypot(p.x - o.feetPosition.x, p.z - o.feetPosition.z);
    if (!(o.id in C.pairs) || d < C.pairs[o.id].d) C.pairs[o.id] = { d, at: now };
    if (d < C.minD) { C.minD = d; C.minPair = o.id; }
  }
  const st = race.standings ?? [];
  for (const s of st) { const o = rt.objects.get(s.id); if (o) C.resc[s.id] = o.state.rescues ?? 0; }
  if (project(LINE, p, null).lat > HALF || project(LINE, p, null).lat < -HALF) C.offRoad++;
  const p1 = st.find((s) => s.pos === 1 && !s.finishedAt)?.id ?? null;
  if (C.leads[C.leads.length - 1] !== p1) C.leads.push(p1);
  for (const s of st) if (s.finishedAt != null && !(s.id in C.finishes)) C.finishes[s.id] = (s.finishedAt - C.t0) / 1000;

  // a kinematic bot that reports tens of m/s is one frame's line jump divided by dt, not a real speed
  for (const o of tanks()) {
    if (o.controller != null) continue;
    const v = Math.hypot(o.velocity?.x ?? 0, o.velocity?.z ?? 0);
    if (v > 40) spikes[nameOf(o)] = (spikes[nameOf(o)] ?? 0) + 1;
  }

  const t = (now - C.t0) / 1000;
  if (now - lastTrace > 500) {
    lastTrace = now;
    const pr = project(LINE, p, null);
    TRACE.push({ t: +t.toFixed(1), lat: +pr.lat.toFixed(1), v: +Math.hypot(me.velocity?.x ?? 0, me.velocity?.z ?? 0).toFixed(1), resc: me.state.rescues ?? 0 });
    if (TRACE.length > 1200) TRACE.shift();
  }
  // A mark is a WINDOW, not an instant: the runner polls once a second and a reload can swallow the exact
  // frame, so a mark stays due for a few seconds and the runner's own `taken` set is what de-duplicates.
  while (lastMark + 1 < MARKS.length && t >= MARKS[lastMark].t) lastMark++;
  for (let i = 0; i <= lastMark; i++) {
    const mk = MARKS[i];
    if (t >= mk.t && t <= mk.t + 8) {
      const id = `r${raceNo}-${mk.name}`;
      if (!fired.has(id)) { fired.add(id); window.__p17Shots?.push({ t: +t.toFixed(1), name: mk.name, id }); }
    }
  }
  if (race.phase === "finished" && t > 3) { window.__p17Done = { race: raceNo }; persist(); }
  // keep both snapshots fresh so a reload between two runner polls still leaves a readable, resumable race
  if (C.samples % 30 === 0) { persistLive(); persist(); }
}

// ---- the human autopilot: pure pursuit on the line the bots ride, braking on the line's own caps -----
// The human hull is a physics body with real grip, so this has to drive like a person: look a car and a
// half ahead, unwind the wheel as speed rises, and brake on the profile the caps were baked with. Hot gains
// put the tank in the hedge and earn a rescue, which costs more than a conservative corner.
let hint = 0, holdUntil = 0, steerF = 0, stuckMs = 0;
const keys = g.input.keys;
const set = (k, on) => (on ? keys.add(k) : keys.delete(k));

function drive() {
  const me = player();
  if (!me) return;
  const race = rt.place.state?.race;
  const live = race && (race.phase === "racing" || race.phase === "finished");
  set("w", false); set("s", false); set("a", false); set("d", false); set("shift", false);
  if (!live) { hint = 0; steerF = 0; return; }
  const f = me.feetPosition, v = Math.hypot(me.velocity?.x ?? 0, me.velocity?.z ?? 0);
  const pr = project(LINE, f, hint); hint = pr.i;
  const look = Math.max(5, Math.min(18, 4 + v * 0.62));
  const t = sampleAt(LINE, pr.i * LINE.DS + look);
  const lat = Math.max(-HALF + 3, Math.min(HALF - 3, pr.lat));
  const dx = (t.x + t.nx * lat) - f.x, dz = (t.z + t.nz * lat) - f.z;
  const yaw = ((me.rotation?.yaw ?? 0) * Math.PI) / 180;
  const fx = -Math.sin(yaw), fz = -Math.cos(yaw), rx = -fz, rz = fx;
  const err = Math.atan2(dx * rx + dz * rz, Math.max(dx * fx + dz * fz, 0.5));
  steerF += (Math.max(-1, Math.min(1, err * 2.2)) - steerF) * 0.25;
  const k = Math.max(0.3, 1 - v / 34);
  if (steerF * k > 0.05) set("d", true); else if (steerF * k < -0.05) set("a", true);

  const need = 14 + (v * v) / (2 * 7), worst = Infinity;
  for (let d = 2; d < need; d += 2) { const c = sampleAt(LINE, pr.i * LINE.DS + d).cap; const vv = Math.sqrt(c * c + 2 * BRAKE * d); if (vv < worst) worst = vv; }
  if (v > worst) set("s", true); else set("w", true);
  if (rt.clock > holdUntil && v > 19.5 && worst > 21.5) { set("shift", true); holdUntil = rt.clock + 1100; }

  // stuck: a physics hull wedged against a barrier or a rival will not recover on its own, and the referee
  // only rescues it some seconds later — by which point the pack is 200 m away and the shot is worthless
  if (v < 2.5) stuckMs += dt * 1000; else stuckMs = 0;
  if (stuckMs > 1500) { set("r", true); setTimeout(() => set("r", false), 60); stuckMs = 0; }
}

// ---- the loop ----------------------------------------------------------------------------
let raf = 0;
function loop() {
  raf = requestAnimationFrame(loop);
  try { drive(); } catch {}
  try { sample(); } catch {}
}

export function install(marks) {
  if (marks) for (const m of marks) MARKS.push({ t: m.t, name: m.name });
  window.__p17Shots = window.__p17Shots ?? [];
  // Another agent's save reloads the page, which re-opens the how-to-play card; it dims every frame behind
  // it, so a photograph taken then misrepresents the game. Close it with a real key event once we are up.
  const closeHelp = () => {
    try {
      const p = g.runtime?.place?.players?.[0];
      if (p?.state?.helpOpen) dispatchEvent(new KeyboardEvent("keydown", { key: "h" }));
      dispatchEvent(new KeyboardEvent("keyup", { key: "h" }));
    } catch {}
  };
  setTimeout(closeHelp, 400); setTimeout(closeHelp, 1500); setTimeout(closeHelp, 4000);
  if (!raf) { restore(); if (!raf) loop(); }
  return `p17 probe live (archived ${ARCHIVE.length} race(s), now on race ${raceNo})`;
}
export function mark(t, name) { MARKS.push({ t, name }); }
export function shot() { return window.__p17Shots ?? []; }
export function done() { return window.__p17Done ?? null; }
export function current() { return summarise(); }
export function races() { return [...ARCHIVE, summarise()].filter((r) => r.samples > 0); }
export function trace() { return TRACE; }
export function summary() {  const rs = races();
  const n = (f) => rs.map(f).filter((x) => x != null);
  const sp = n((r) => r.spread), lc = n((r) => r.leadChanges), md = n((r) => r.minApproach);
  return {
    races: rs.length,
    closestApproach: md.length ? { min: Math.min(...md), max: Math.max(...md), perRace: md } : null,
    spreadSeconds: sp.length ? { min: Math.min(...sp), max: Math.max(...sp), avg: +(sp.reduce((a, b) => a + b, 0) / sp.length).toFixed(2), perRace: sp } : null,
    leadChanges: lc.length ? { min: Math.min(...lc), max: Math.max(...lc), avg: +(lc.reduce((a, b) => a + b, 0) / lc.length).toFixed(1), perRace: lc } : null,
    botRescues: rs.reduce((a, r) => a + r.botRescues, 0),
    humanRescues: rs.reduce((a, r) => a + r.humanRescues, 0),
    hitsTakenTotal: rs.reduce((a, r) => a + r.hitsTaken, 0),
    hitByKind: rs.reduce((m, r) => { for (const [k, v] of Object.entries(r.hitByKind ?? {})) m[k] = (m[k] ?? 0) + v; return m; }, {}),
    metresLost: rs.reduce((a, r) => a + r.metresLost, 0),
    velSpikes: rs.reduce((m, r) => { for (const [k, v] of Object.entries(r.velSpikes ?? {})) m[k] = (m[k] ?? 0) + v; return m; }, {}),
    neverFinished: rs.flatMap((r) => r.neverFinished),
  };
}
