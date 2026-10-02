// p25-rig.mjs — writes tools/sessions/p25.json: the session that measures the cannon at range.
//
// The rig lives in the page and patches runtime.frame, so it runs at a known point in the game's own frame
// (input has been sampled, the sim has not yet ticked). From there it:
//   * stands the player's hull a chosen range from a chosen rival, nose on it, and keeps it there for the
//     second it takes the gun to come round — so the shot's geometry is a known number, not a guess;
//   * puts the cursor on that rival every frame, the way a player's hand tracks a tank;
//   * fires, then gets out of the way: the rival races for real and the stun, the spin and the metres lost
//     are the game's own, not the rig's;
//   * reads the shell's own trace line back out of runtime.logLines, so "did it hit" is the shell's word.
//
// Nothing here edits game data. It drives the same objects a mouse and the keys drive.
//
//   node tools/p25-rig.mjs --ranges 40,70,100,130,160 --shots 5
//   node tools/p25-rig.mjs --ranges 150 --shots 1        one long shot, traced
import { writeFileSync } from "node:fs";
import { resolve, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const argv = process.argv.slice(2);
const flag = (n, d) => { const i = argv.indexOf(n); return i >= 0 ? argv[i + 1] : d; };

const RIG = `(() => {
  const g = window.__tankRally; if (!g) return "no game";
  const rt = g.runtime, R = g.renderer, IN = g.input;
  if (window.__p25) return "already installed";
  const tanks = () => [...rt.objects.values()].filter((o) => (o.tags ?? []).includes("tank"));
  const me = () => { const id = rt.place.players[0]?.state?.tankId; return (id && rt.objects.get(id)) || tanks().find((o) => o.controller); };
  // NDC of a world point, done by hand against the two matrices the camera already holds (three.js keeps
  // them column-major). The Input's pointer is raw NDC, which is what the camera raycast is built from.
  const ndcOf = (p) => {
    const cam = R.viewCamera || R.camera; cam.updateMatrixWorld();
    const e = cam.matrixWorldInverse.elements, q = cam.projectionMatrix.elements;
    const vx = e[0]*p.x + e[4]*p.y + e[8]*p.z + e[12];
    const vy = e[1]*p.x + e[5]*p.y + e[9]*p.z + e[13];
    const vz = e[2]*p.x + e[6]*p.y + e[10]*p.z + e[14];
    const w = -vz; if (w <= 1e-6) return null;
    return { x: (q[0]*vx)/w, y: (q[5]*vy)/w };
  };
  const orig = rt.frame.bind(rt);
  const W = { phase: "idle", stand: null, bearing: null, mark: 0, cur: null, results: [], seq: 0 };
  // long enough for a 160 m shell (2.3 s) to arrive and for a second and a half of its hit to play out
  const WINDOW = 3600;
  window.__p25 = W;

  // Is this shot FAIR? Not "is the ground flat" — the real question is whether the shell has a road to
  // fly over. The rig lays out the arc the gun's own sight asks for (theta = (dy + g t^2 / 2) / D) and
  // walks it in 50 ms steps, and only takes the shot if that arc stays a little over the terrain all the
  // way. Without this the numbers are a hillside's worth of misses rather than the cannon's. The test is
  // the same before and after the fix, so both tables are measured on the same shots.
  function arcClear(sx, sz, tx, tz) {
    const S = T_SHELL, dx = tx - sx, dz = tz - sz, D = Math.hypot(dx, dz) || 1;
    if (D < 12) return true;
    const sy = rt.terrainHeightAt(sx, sz) + 1.8, ty = rt.terrainHeightAt(tx, tz) + 1.2;
    const t = D / S, th = Math.atan2((ty - sy) + 0.5 * G_SHELL * t * t, D);
    const vy = S * Math.sin(th), vh = S * Math.cos(th);
    for (let u = 0.02; u < t; u += u < 1 ? 0.02 : 0.1) {
      const x = sx + (dx / D) * vh * u, z = sz + (dz / D) * vh * u;
      if (sy + vy * u - 0.5 * G_SHELL * u * u < rt.terrainHeightAt(x, z) + 0.5) return false;
    }
    return true;
  }
  const T_SHELL = 70, G_SHELL = 3.6;

  // Is the cursor actually ON the tank? At 150 m a hull is about twenty pixels wide, and a pointer a few
  // pixels out resolves to the road beside it — the drum then lays on the road and the shot goes into the
  // tarmac. That is the rig's aiming, not the gun's, so the rig checks it with the same ray the game uses:
  // the perpendicular distance from the hull's centre to the camera ray through the cursor.
  function cursorOnTank(n, t) {
    const ray = R.inputRay({ pointer: { x: n.x, y: n.y } });
    if (!ray) return false;
    const c = { x: t.feetPosition.x, y: t.feetPosition.y + 1.1, z: t.feetPosition.z };
    const ax = c.x - ray.origin.x, ay = c.y - ray.origin.y, az = c.z - ray.origin.z;
    const L = ax * ray.direction.x + ay * ray.direction.y + az * ray.direction.z;
    if (L < 5) return false;
    const px = ax - ray.direction.x * L, py = ay - ray.direction.y * L, pz = az - ray.direction.z * L;
    return Math.hypot(px, py, pz) < 2.0;
  }

  W.begin = (range) => {
    const m = me(); if (!m) return "no player tank";
    const p = m.feetPosition;
    const cands = tanks().filter((o) => o !== m && !o.dead && o.state)
      .map((o) => ({ o, spd: Math.hypot(o.velocity?.x ?? 0, o.velocity?.z ?? 0) }))
      .filter((c) => c.spd > 11)
      .sort((a, b) => (a.o.state.hitsTaken ?? 0) - (b.o.state.hitsTaken ?? 0) || b.spd - a.spd);
    if (!cands.length) return "no rival moving";
    const { o: t, spd } = cands[0];
    const fx = t.feetPosition.x - p.x, fz = t.feetPosition.z - p.z, L = Math.hypot(fx, fz) || 1;
    W.target = t.id; W.range = range; W.me = m.id;
    W.bearing = { fx: fx / L, fz: fz / L };
    W.stand = { yaw: (Math.atan2(-fx / L, -fz / L) * 180) / Math.PI };
    W.phase = "aim"; W.aimUntil = rt.clock + 6000; W.mark = rt.clock; W.last = null;
    W.cur = { seq: ++W.seq, t0: rt.clock, want: range, tgtId: t.id, tgtSpeed: +spd.toFixed(1),
              x0: +t.feetPosition.x.toFixed(2), z0: +t.feetPosition.z.toFixed(2), samples: [], hist: [] };
    return { seq: W.cur.seq, target: t.id, want: range, tgtSpeed: +spd.toFixed(1) };
  };
  W.all = () => W.results;
  W.raw = () => trace();
  W.status = () => ({ phase: W.phase, target: W.target, want: W.range, seq: W.seq, taken: W.results.length, aborts: W.aborts ?? 0 });

  const trace = () => rt.logLines.filter((l) => /shell|gun fire/.test(l) && Number(l.slice(1, l.indexOf("]"))) >= W.mark);
  const cut = (l) => (l ? l.slice(l.indexOf("]") + 1) : null);

  function finish() {
    const c = W.cur; if (!c) return;
    W.cur = null; W.stand = null; W.phase = "idle";
    // the PLAYER's shell, picked out of a race in which five bots are firing too
    const L = trace();
    const gun = [...L].reverse().find((l) => l.includes("gun fire " + W.me));
    const sp = [...L].reverse().find((l) => l.includes("shell spawn") && l.includes("from " + W.me));
    const shId = sp ? (/shell spawn (\\S+)/.exec(sp) || [])[1] : null;
    const en = shId ? [...L].reverse().find((l) => l.includes("shell end " + shId)) : null;
    const t = rt.objects.get(c.tgtId);
    const at = en ? Number(en.slice(1, en.indexOf("]"))) : null;
    const fired = gun ? Number(gun.slice(1, gun.indexOf("]"))) : null;
    // where the target actually was when the shell arrived
    let near = c.samples[0];
    if (at != null) for (const s of c.samples) if (s.ms <= at) near = s;
    const hit = !!(en && en.includes("tank: " + c.tgtId));      // on the tank it was laid on
    const hitAny = !!(en && /tank: (?!no)\\b/.test(en));        // on any tank at all — a lucky hit on a
                                                                 // third tank in the way is not a hit here
    const im = en && / at (-?[\\d.]+) (-?[\\d.]+) (-?[\\d.]+)/.exec(en);
    let miss = null;
    if (!hit && im && near && W.bearing) {
      const dx = +im[1] - near.x, dz = +im[3] - near.z, B = W.bearing;
      miss = { along: +(dx * B.fx + dz * B.fz).toFixed(1), side: +(dx * -B.fz + dz * B.fx).toFixed(1),
               d: +Math.hypot(dx, dz).toFixed(1) };
    }
    // 1.5 s after the shot, and 1.5 s after the shell actually arrived — the second is the one the
    // cannon's work is judged on at range, where the shell itself takes two seconds to arrive
    const at15 = c.samples.find((s) => s.t >= 1.5) || null;
    const aft15 = at != null ? c.samples.find((s) => s.ms >= at + 1500) || null : null;
    const ran = (s) => (s ? +Math.hypot(s.x - c.x0, s.z - c.z0).toFixed(1) : null);
    // what the hit cost, measured from the moment the shell ARRIVED: the metres a rival at its pre-shot
    // speed would have covered in the next 1.5 s, less the metres it actually did
    const cost = aft15 && near ? +(c.tgtSpeed * 1.5 - Math.hypot(aft15.x - near.x, aft15.z - near.z)).toFixed(1) : null;
    // how far the target had actually strayed from the point the gun was laid on, at the moment the shell
    // arrived. This separates "the gun's solution was wrong" from "the rival turned mid-flight", which a
    // gunner's sight cannot see coming and which is the game, not the cannon
    const ap = gun && /aimPoint (-?[\\d.]+),(-?[\\d.]+),(-?[\\d.]+)/.exec(gun);
    const predErr = ap && near ? +Math.hypot(+ap[1] - near.x, +ap[3] - near.z).toFixed(1) : null;
    W.results.push({
      seq: c.seq, want: c.want, aimDist: c.aimDist ?? null, tgtSpeed: c.tgtSpeed, hit, hitAny, miss, predErr,
      turn: c.turn ?? null,
      flight: at != null && fired != null ? +((at - fired) / 1000).toFixed(2) : null,
      spd15: at15 ? at15.spd : null, lost15: at15 ? +(c.tgtSpeed * 1.5 - ran(at15)).toFixed(1) : null,
      spdAfter: aft15 ? aft15.spd : null, lostAfter: cost,
      stunMs: t ? Math.max(0, Math.round((t.state.stunUntil ?? 0) - c.t0)) : 0,
      gun: cut(gun), spawn: cut(sp), end: cut(en),
    });
  }

  function tick() {
    const m = me(), c = W.cur;
    // no incoming fire while a shot is being measured: a rival's shell would land on the target and the
    // numbers would be the rig's accident, not the cannon's work. Only the player's gun goes off.
    for (const o of tanks()) if (o.state.ai) { o.state.ai.fire = false; o.state.ai.item = false; }
    const t = c ? rt.objects.get(c.tgtId) : null;
    if (t && !t.dead && c) {
      const h = Math.atan2(-(t.velocity?.x ?? 0), -(t.velocity?.z ?? 0)) * 180 / Math.PI;
      if (c.hist.length > 40) c.hist.shift();
      c.hist.push(Math.round(h));
      c.samples.push({ ms: rt.clock, t: +((rt.clock - c.t0) / 1000).toFixed(2), x: +t.feetPosition.x.toFixed(2),
                       z: +t.feetPosition.z.toFixed(2), spd: +Math.hypot(t.velocity?.x ?? 0, t.velocity?.z ?? 0).toFixed(1) });
    }
    if (W.stand && m && t && !t.dead) {                 // the shooting platform, held for the aiming second
      const B = W.bearing;
      const p = { x: t.feetPosition.x - B.fx * W.range, z: t.feetPosition.z - B.fz * W.range };
      m.feetPosition = { x: p.x, y: rt.terrainHeightAt(p.x, p.z), z: p.z };
      m.rotation = { yaw: W.stand.yaw, pitch: 0, roll: 0 };
      const d = Math.hypot(t.feetPosition.x - p.x, t.feetPosition.z - p.z);
      if (c && c.aimDist == null) c.aimDist = +d.toFixed(1);
      const n = ndcOf({ x: t.feetPosition.x, y: t.feetPosition.y + 1.2, z: t.feetPosition.z });
      if (n) IN.pointer = { x: Math.max(-0.97, Math.min(0.97, n.x)), y: Math.max(-0.9, Math.min(0.9, n.y)) };
      m.velocity = { x: 0, y: 0, z: 0 }; m.angularVelocity = { x: 0, y: 0, z: 0 }; m.state.stunUntil = 0;
      if (W.phase === "aim") {
        // the drum has had half a second to come round; from then on the rig waits for a fair shot —
        // an arc with clear air under it and a target on screen — and takes the first one it is offered
        const ready = rt.clock >= (c.t0 + 500);
        // and the rival has to be holding a course: at 160 m the shell is two and a half seconds in the
        // air, and a bot that turns a corner inside that window is not a miss the gunner's sight could
        // have seen coming. Straight-line shots only, so the number is the cannon's and not the circuit's.
        const hist = c.hist, turn = hist.length > 12 ? Math.abs(hist[hist.length - 1] - hist[hist.length - 12]) : 99;
        c.turn = turn;
        const fair = arcClear(p.x, p.z, t.feetPosition.x, t.feetPosition.z) && n && Math.abs(n.x) < 0.95
          && Math.abs(n.y) < 0.92 && turn < 12 && cursorOnTank(n, t);
        if (ready && fair) { W.phase = "fly"; IN.pressed.add("fire"); }
        else if (rt.clock >= W.aimUntil) {           // no fair shot came: not taken, and not counted
          W.aborts = (W.aborts ?? 0) + 1; W.cur = null; W.stand = null; W.phase = "idle";
        }
      }
    }
    if (c && rt.clock - c.t0 > WINDOW) finish();
  }
  rt.frame = (dt) => { try { tick(); } catch (e) { rt.log("p25 rig error", String(e)); } orig(dt); };
  return "rig installed";
})()`;

const RANGES = String(flag("--ranges", "40,70,100,130,160")).split(",").map(Number);
const SHOTS = Number(flag("--shots", "5"));
const COOL = Number(flag("--cool", "5000"));

const shot = (range) => [
  { do: "eval", js: `(() => window.__p25.begin(${range}))()` },
  { do: "wait", ms: 6400 },
  { do: "wait", ms: 200 },
  { do: "eval", js: `(() => { const W = window.__p25; if (W.cur) W.cur.t0 = window.__tankRally.runtime.clock - 3601; return W.status(); })()` },
  { do: "wait", ms: 120 },
  { do: "eval", js: `(() => { const r = window.__p25.results, x = r[r.length - 1];
      return x ? { seq: x.seq, want: x.want, aim: x.aimDist, v0: x.tgtSpeed, hit: x.hit, any: x.hitAny,
                   flight: x.flight, miss: x.miss, predErr: x.predErr, spd15: x.spd15, lost15: x.lost15,
                   spdAfter: x.spdAfter, lostAfter: x.lostAfter, stun: x.stunMs,
                   end: (x.end || "").slice(0, 70) } : null; })()` },
  // stun immunity is 1.6 s of stun + 4.5 s of grace, so the next shot wants a rival that has forgotten
  { do: "wait", ms: COOL },
];

const plan = [{ do: "wait", ms: Number(flag("--lead", "9000")) }, { do: "eval", js: RIG }];
for (const r of RANGES) for (let i = 0; i < SHOTS; i++) plan.push(...shot(r));
plan.push({ do: "eval", js: `(() => window.__p25.all())()` });

const out = resolve(ROOT, "tools/sessions/p25.json");
writeFileSync(out, JSON.stringify(plan, null, 1), "utf8");
console.log(`wrote ${out}: ${plan.length} steps, ranges ${RANGES.join("/")} x ${SHOTS}`);
