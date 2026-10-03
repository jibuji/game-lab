// p18-plan.mjs — writes the two proof sessions for P18 (the chase camera).
//
// The critic's complaint is a number, not an adjective: with a rival inside 10 m the rig sat on its 3.2 m
// floor and the deck filled the bottom of the frame. So the instrument reads the eye-to-hull distance every
// frame, tags each frame with what was near the hull and what the sightline query actually said, and the
// report splits the race by those tags. "Alone on the road" and "a rival within 10 m behind" are then two
// medians of the same measurement, and the acceptance test is whether they differ.
//
//   node tools/p18-plan.mjs
//   node tools/play.mjs --dir .shots/p18 --script tools/sessions/p18.json
//   node tools/play.mjs --dir .shots/p18-race --script tools/sessions/p18-race.json
import { writeFileSync } from "node:fs";
import { resolve, dirname } from "node:path";
import { fileURLToPath } from "node:url";
const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..");

// Page-side helpers, shared by every gate and the sampler. Everything is an IIFE expression: playwright
// evaluates a string as an expression, so a bare `const` at the top level would collide between steps.
const HELPERS = `
  const g = window.__tankRally; if (!g) return { err: "no game" };
  const R = g.renderer;
  const hull = () => [...R.runtime.objects.values()].find((o) => o.controller);
  const rivals = (t) => [...R.runtime.objects.values()].filter((o) => (o.tags || []).includes("tank") && o !== t);
  // the rig's own convention: -(sin yaw, cos yaw) is where the nose points
  const fwd = (o) => { const y = ((o.rotation && o.rotation.yaw) || 0) * Math.PI / 180; return { x: -Math.sin(y), z: -Math.cos(y) }; };
  const rel = (t, o) => { const f = t.feetPosition, p = o.feetPosition, u = fwd(t);
    const dx = p.x - f.x, dz = p.z - f.z;
    return { d: Math.hypot(dx, dz), along: dx * u.x + dz * u.z, side: Math.abs(dx * u.z - dz * u.x) }; };
  // what the occlusion query says, split the way the brief splits it: scenery is a wall, a tank is the race
  const blocks = (t) => {
    const f = t.feetPosition, c = R.camera.position;
    const all = R.sightBlock(f.x, f.y + 2.3, f.z, c.x, c.y, c.z, 0.9, t.id) || [];
    let scenery = 0, racer = 0, thing = 0;
    for (const b of all) {
      const isR = b.kind === "racer" || (!b.kind && !b.static && b.obj && (b.obj.tags || []).includes("racer"));
      if (isR) racer++; else if (b.static) scenery++; else thing++;
    }
    return { scenery, racer, thing, all: all.length };
  };
  const spd = (o) => Math.hypot(o.velocity && o.velocity.x || 0, o.velocity && o.velocity.z || 0);
  // The log lives in sessionStorage, not in the page. Another agent editing the tree makes vite reload the
  // page under a run, which takes window state with it; a race measured in fragments proves nothing.
  const load = () => { try { return JSON.parse(sessionStorage.getItem("p18") || "[]"); } catch (e) { return []; } };
  const save = (a) => { try { sessionStorage.setItem("p18", JSON.stringify(a)); } catch (e) { /* full */ } };
`;

// One line of truth about right now: where the eye actually is and what the query actually says.
const NOW = `(() => {${HELPERS}
  const t = hull(); if (!t) return "no hull";
  const c = R.camera.position, f = t.feetPosition;
  return { dist: +Math.hypot(c.x - f.x, c.z - f.z).toFixed(2), height: +(c.y - f.y).toFixed(2),
    speed: +spd(t).toFixed(1),
    fov: +R.camera.fov.toFixed(1), blocks: blocks(t),
    rivalsWithin12: rivals(t).filter((o) => rel(t, o).d < 12).length };
})()`;

// The per-frame sampler. Records the eye-to-hull distance, what was near, what the query said, and the
// fraction of the viewport the hull covers. Re-armed by the gates, so a vite reload costs time, not evidence.
// The corners are carried as plain numbers and transformed by hand: no three.js object is needed, and a
// Vector3 method that does not exist on this build cannot take a whole measurement run down with it.
const SAMPLER = `(() => {${HELPERS}
  if (window.__p18) return "already on";
  const P = window.__p18 = { log: load(), prev: null, hullId: null, corners: null, n: 0 };
  const xf = (e, p) => ({ x: e[0]*p.x + e[4]*p.y + e[8]*p.z + e[12],
                          y: e[1]*p.x + e[5]*p.y + e[9]*p.z + e[13],
                          z: e[2]*p.x + e[6]*p.y + e[10]*p.z + e[14] });
  // the hull's own eight corners, in the hull mesh's own space, measured once. The mast (a 2 m whip aerial)
  // is cut at HULL_TOP so what is reported is the body a player reads the shape of, as p8-frame.mjs does.
  const measure = (t) => {
    const grp = R.meshes.get(t.id); if (!grp) return null;
    grp.updateMatrixWorld(true);
    const M4 = grp.matrixWorld.constructor;
    const inv = new M4().copy(grp.matrixWorld).invert().elements;
    const pts = [];
    grp.traverse((o) => {
      if (!o.isMesh || !o.geometry) return;
      if (!o.geometry.boundingBox) o.geometry.computeBoundingBox();
      const b = o.geometry.boundingBox;
      for (let i = 0; i < 8; i++) {
        const c = { x: i & 1 ? b.max.x : b.min.x, y: i & 2 ? b.max.y : b.min.y, z: i & 4 ? b.max.z : b.min.z };
        pts.push(xf(inv, xf(o.matrixWorld.elements, c)));
      }
    });
    return { grp, pts };
  };
  const frac = (m, f) => {
    m.grp.updateMatrixWorld();
    const e = m.grp.matrixWorld.elements;
    let a = 1e9, b = -1e9;
    for (const p of m.pts) {
      const w = xf(e, p);
      if (w.y > f.y + 2.3) w.y = f.y + 2.3;
      const s = R.worldToScreen(w);
      if (!s || !s.onScreen) continue;
      if (s.y < a) a = s.y; if (s.y > b) b = s.y;
    }
    return a > b ? null : b - a;
  };
  const loop = () => {
    const gg = window.__tankRally;
    if (gg && window.__p18) {
      const P2 = window.__p18;
      const t = hull();
      if (t) {
        if (t.id !== P2.hullId) { P2.hullId = t.id; P2.corners = measure(t); P2.prev = null; }
        const c = R.camera.position, f = t.feetPosition;
        const rv = rivals(t).map((o) => rel(t, o));
        const behind = rv.filter((r) => r.along < -1.0);
        const near = rv.filter((r) => r.d <= 12);
        const b = blocks(t);
        const row = {
          d: +Math.hypot(c.x - f.x, c.z - f.z).toFixed(2),
          h: +(c.y - f.y).toFixed(2),
          sp: +spd(t).toFixed(1),
          fov: +R.camera.fov.toFixed(1),
          x: +f.x.toFixed(0), z: +f.z.toFixed(0),
          rBack: behind.length ? +Math.min(...behind.map((r) => r.d)).toFixed(1) : null,
          rNear: rv.length ? +Math.min(...rv.map((r) => r.d)).toFixed(1) : null,
          n12: near.length,
          side3: near.filter((r) => r.side > 1.4).length,
          sc: b.scenery, rc: b.racer, th: b.thing,
          fr: P2.corners ? frac(P2.corners, f) : null,
        };
        // how far the HULL moved this frame. A rescue, a reset or one of this tool's own teleports moves it
        // metres in a frame; those rows measure the harness, not the camera, and are dropped from the stats.
        row.hullJump = P2.prev ? +Math.hypot(f.x - P2.prev[4], f.z - P2.prev[5]).toFixed(2) : 0;
        row.jump = P2.prev ? +Math.hypot(c.x - P2.prev[0], c.y - P2.prev[1], c.z - P2.prev[2]).toFixed(2) : 0;
        row.dd = P2.prev ? +Math.abs(row.d - P2.prev[3]).toFixed(2) : 0;
        P2.prev = [c.x, c.y, c.z, row.d, f.x, f.z];
        P2.log.push(row);
        if (P2.log.length > 6000) P2.log.splice(0, 2000);
        if (++P2.n % 45 === 0) save(P2.log);
      }
    }
    requestAnimationFrame(loop);
  };
  requestAnimationFrame(loop);
  return "sampler on";
})()`;

// The drive bot. The racing line is the game's own (scripts/lib/racing-line.js, loaded into the page as a
// real module) fed the place's own circuit points, so the player's tank takes the same line and the same
// corner-speed cap the arcade bots do — which is the only way to actually be in a pack at 80 km/h. Steering
// alone is not enough: the rig has to brake for the corner before it, and only the line knows by how much.
const BOT = `(() => {${HELPERS}
  if (window.__p18bot) return "bot on";
  const held = new Set();
  const set = (k, on) => {
    if (on && !held.has(k)) { held.add(k); dispatchEvent(new KeyboardEvent("keydown", { key: k })); }
    else if (!on && held.has(k)) { held.delete(k); dispatchEvent(new KeyboardEvent("keyup", { key: k })); }
  };
  window.__p18bot = { on: true, ready: false, path: null, L: null, hint: null };
  import("/scripts/lib/racing-line.js").then((L) => {
    const B = window.__p18bot;
    if (!B) return;
    const pts = g.world.place.terrain.marks.circuit.points;
    const line = { step: 2, margin: 2.6, iterations: 400, relax: 0.5, curveSpan: 5, latAccel: 15, brake: 9 };
    B.L = L;
    B.path = L.buildPath(pts.map((a) => ({ x: a[0], z: a[1] })), true, 10, line, 30);
    B.ready = true;
  }).catch((e) => { if (window.__p18bot) window.__p18bot.ready = "line failed: " + e.message; });
  const loop = () => {
    const B = window.__p18bot;
    if (!B || !B.on) return;
    const t = hull();
    if (t && B.ready === true) {
      const f = t.feetPosition, v = spd(t);
      const pr = B.L.project(B.path, { x: f.x, z: f.z }, B.hint);
      B.hint = pr.i;
      const u = pr.i * B.path.DS;
      // steer at a point on the line a car-length ahead: pure pursuit, so the tank cuts the same line
      const look = B.L.sampleAt(B.path, u + 6 + Math.min(18, v * 0.55));
      const want = Math.atan2(-(look.x - f.x), -(look.z - f.z));
      let d = want - ((t.rotation && t.rotation.yaw) || 0) * Math.PI / 180;
      while (d > Math.PI) d -= 2 * Math.PI;
      while (d < -Math.PI) d += 2 * Math.PI;
      // the line's own corner cap, read a braking-distance ahead, and the lane edge it is allowed to use
      const cap = B.L.sampleAt(B.path, u + 4 + v * 0.55).cap;
      const off = Math.abs(pr.lat - B.path.off[pr.i]);
      const tooWide = off > 7.0;
      set("w", v < cap * 0.99 || tooWide);
      set("s", !tooWide && v > cap * 1.06);
      // A/D are measured against the yaw, and pressing D makes the yaw FALL: steer toward a lower number
      // with D. (Measured, not assumed — an inverted sign here drives the tank backwards up the circuit.)
      set("a", d > 0.03); set("d", d < -0.03);
      // insurance: a tank wedged against a barrier never recovers on its own, and a stalled tank is not a
      // sample of the camera. R is the game's own reset, so the rescue costs the run nothing.
      B.stuck = v < 2 ? (B.stuck || 0) + 1 : 0;
      if (B.stuck === 120) { set("w", false); set("s", false); set("a", false); set("d", false);
        dispatchEvent(new KeyboardEvent("keydown", { key: "r" }));
        setTimeout(() => dispatchEvent(new KeyboardEvent("keyup", { key: "r" })), 60);
        B.hint = null; B.stuck = 0; }
    }
    requestAnimationFrame(loop);
  };
  requestAnimationFrame(loop);
  return "bot on";
})()`;

// A gate: resolve the moment the condition holds, or after `ms`, whichever comes first. Every shot that
// matters is taken through one of these, so a frame is photographed at the moment it proves the thing. The
// bot and the sampler are re-armed on the way past, so a vite reload under a run costs time, not evidence.
const gate = (name, cond, ms) => ({ do: "eval", js: `(() => {${HELPERS}
  if (!window.__p18bot) { ${BOT} }
  if (!window.__p18) { ${SAMPLER} }
  const t0 = performance.now();
  return new Promise((res) => {
    const tick = () => {
      const t = hull();
      if (t) { let ok = false; try { ok = ${cond}; } catch (e) { ok = false; }
        if (ok) { const c = R.camera.position, f = t.feetPosition;
          res({ gate: "${name}", hit: true, dist: +Math.hypot(c.x - f.x, c.z - f.z).toFixed(2),
            speed: +spd(t).toFixed(1), waited: Math.round(performance.now() - t0) }); return; } }
      if (performance.now() - t0 > ${ms}) { res({ gate: "${name}", hit: false, waited: Math.round(performance.now() - t0) }); return; }
      requestAnimationFrame(tick);
    };
    tick();
  });
})()` });

// The same re-arm ahead of a measurement that is not a gate, so the race does not lose its wheels.
const ENSURE = `(() => {${HELPERS}
  if (!window.__p18bot) { ${BOT} }
  if (!window.__p18) { ${SAMPLER} }
  return { bot: !!window.__p18bot, sampler: !!window.__p18, rows: load().length };
})()`;

// The full-vertex framing measurement, p8-frame.mjs's method, so the 23.3% / ~30% numbers stay comparable.
const FRAMING = `(() => {${HELPERS}
  const t = hull(); const cam = R.camera; cam.updateMatrixWorld();
  const three = R.meshes.get(t.id);
  three.updateMatrixWorld(true);
  const pts = [];
  three.traverse((o) => {
    if (!o.isMesh || !o.geometry || !o.geometry.attributes || !o.geometry.attributes.position) return;
    const p = o.geometry.attributes.position.array, wm = o.matrixWorld.elements;
    for (let i = 0; i < p.length; i += 3) {
      const x = p[i], y = p[i+1], z = p[i+2];
      const wx = wm[0]*x + wm[4]*y + wm[8]*z + wm[12], wy = wm[1]*x + wm[5]*y + wm[9]*z + wm[13], wz = wm[2]*x + wm[6]*y + wm[10]*z + wm[14];
      const s = R.worldToScreen({ x: wx, y: wy, z: wz });
      if (!s || !s.onScreen) continue;
      pts.push({ x: s.x, y: s.y, wy });
    }
  });
  const bb = (arr) => { if (!arr.length) return null; let a = 1e9, b = -1e9;
    for (const v of arr) { if (v.y < a) a = v.y; if (v.y > b) b = v.y; }
    return { topPct: +(a*100).toFixed(1), bottomPct: +(b*100).toFixed(1), heightPct: +((b-a)*100).toFixed(1) }; };
  const ys = pts.map((p) => p.wy).sort((a, b) => a - b);
  const cut = ys.length ? ys[Math.floor(ys.length * 0.875)] : 0;
  const f = t.feetPosition;
  return { speed: +spd(t).toFixed(1),
    fov: +cam.fov.toFixed(1),
    eyeToHull: +Math.hypot(cam.position.x - f.x, cam.position.y - f.y, cam.position.z - f.z).toFixed(2),
    fullHull: bb(pts), bodyNoAntenna: bb(pts.filter((p) => p.wy <= cut)) };
})()`;

// The report. The four numbers the brief asks for, each a separate population of the same measurement.
// Cumulative: it reads the whole session, so the last call in a session is the race.
const REPORT = (label) => `(() => {${HELPERS}
  const ALL = load();
  // a row is a sample of the CAMERA only if the hull was not teleported that frame
  const L = ALL.filter((r) => (r.hullJump ?? 0) < 3);
  const skipped = ALL.length - L.length;
  const q = (a, p) => { const b = [...a].sort((x, y) => x - y); return b.length ? +b[Math.floor((b.length - 1) * p)].toFixed(2) : null; };
  const q4 = (a, p) => { const b = [...a].sort((x, y) => x - y); return b.length ? b[Math.floor((b.length - 1) * p)] : null; };
  const dists = (rows) => rows.map((r) => r.d).filter((v) => v > 1);
  const stat = (rows) => { const d = dists(rows);
    return { n: d.length, min: q(d, 0), p05: q(d, 0.05), med: q(d, 0.5), p95: q(d, 0.95), max: q(d, 1) }; };
  const alone = L.filter((r) => r.rNear == null || r.rNear > 25);
  const clear = L.filter((r) => r.rc === 0);              // nothing in the sightline at all: the "empty road" case
  const pack = L.filter((r) => r.rBack != null && r.rBack <= 10);
  const packSide = L.filter((r) => r.n12 >= 2);
  const scen = L.filter((r) => r.sc > 0);
  const moving = L.filter((r) => r.sp > 3);
  const rest = L.filter((r) => r.sp < 1.5 && r.d > 1);
  const fast = L.filter((r) => r.sp > 15);
  const fr = (rows) => { const v = rows.map((r) => r.fr).filter((x) => x != null && x > 0);
    return { n: v.length, p05: q4(v, 0.05), med: q4(v, 0.5), p95: q4(v, 0.95) }; };
  const res = {
    label: "${label}", frames: L.length, droppedTeleports: skipped, moving: moving.length,
    distAlone: stat(alone), distNoRacerInSight: stat(clear), distRivalBehind10: stat(pack),
    distPackSide: stat(packSide), distScenery: stat(scen),
    distAllMoving: stat(moving),
    aloneVsPack_delta: (pack.length && alone.length) ? +(q(dists(pack), 0.5) - q(dists(alone), 0.5)).toFixed(2) : null,
    clearVsPack_delta: (pack.length && clear.length) ? +(q(dists(pack), 0.5) - q(dists(clear), 0.5)).toFixed(2) : null,
    packUnder9: +(100 * (pack.length ? pack.filter((r) => r.d < 8.9).length / pack.length : 0)).toFixed(1),
    clearUnder9: +(100 * (clear.length ? clear.filter((r) => r.d < 8.9).length / clear.length : 0)).toFixed(1),
    blockFrames: { scenery: scen.length, racer: L.filter((r) => r.rc > 0).length, thing: L.filter((r) => r.th > 0).length },
    hullFracRest: fr(rest), hullFracFast: fr(fast),
    hullFracFastCleanRoad: fr(fast.filter((r) => r.rc === 0)),
    hullFracFastInPack: fr(fast.filter((r) => r.n12 >= 1)),
    heightAloneMed: q(alone.map((r) => r.h), 0.5), heightPackMed: q(pack.map((r) => r.h), 0.5),
    jump: { maxFrameMove: +Math.max(0, ...moving.map((r) => r.jump)).toFixed(2),
             maxDistStep: +Math.max(0, ...moving.map((r) => r.dd)).toFixed(2),
             p99FrameMove: q(moving.map((r) => r.jump), 0.99) },
    worstTight: moving.filter((r) => r.d < 8.4).slice(0, 6),
  };
  if (window.__p18) save(window.__p18.log);
  return res;
})()`;

// Scenery occlusion, proven by its OUTCOME rather than by a guess about where a hedge is.
//
// A hedge that SWALLOWS both the hull and the eye is not the interesting case: there is no pose left that
// clears it, the rig keeps its authored pose, and nothing is proved either way. The interesting case is a
// hull on the tarmac with something standing between it and the eye nine metres back — which on a real
// circuit is a lane hedge, a tree or a bank just off the shoulder, taken at an angle.
//
// So: sweep every point on the circuit, every lateral offset and every heading, ask the renderer's own grid
// which of those has scenery across the segment, and then hold the hull at each promising one and see
// whether the rig actually MOVES. The first pose where the eye leaves its 9.0 m / 3.6 m is the frame.
const HEDGE = `(() => {${HELPERS}
  const t = hull(); if (!t) return "no hull";
  const B = window.__p18bot; if (B) B.on = false;
  dispatchEvent(new KeyboardEvent("keyup", { key: "w" }));
  const pts = g.world.place.terrain.marks.circuit.points;
  const hAt = (x, z) => { const h = g.world.place.terrain && g.world.place.terrain.heightAt && g.world.place.terrain.heightAt(x, z); return Number.isFinite(h) ? h : 0; };
  const cands = [];
  for (let i = 0; i < pts.length; i++) {
    const p = pts[i], q = pts[(i + 1) % pts.length];
    const tx = q[0] - p[0], tz = q[1] - p[1], L = Math.hypot(tx, tz) || 1;
    const ux = tx / L, uz = tz / L;
    for (const off of [-8, -6, -4, 4, 6, 8]) {
      const hx = p[0] - uz * off, hz = p[1] + ux * off, hy = hAt(hx, hz);
      for (let a = -60; a <= 60; a += 12) {
        const r = a * Math.PI / 180, c = Math.cos(r), s = Math.sin(r);
        const dx = ux * c - uz * s, dz = uz * c + ux * s;             // the heading, swung off the road
        const ex = hx - dx * 9, ez = hz - dz * 9, ey = hy + 3.6;
        const hit = R.sightBlock(hx, hy + 2.3, hz, ex, ey, ez, 0.9, t.id, { racers: false }) || [];
        const sc = hit.filter((b) => b.kind === "scenery");
        // a hit that starts AT the hull is a hedge the hull is standing in; one that starts part way along
        // is a thing BETWEEN the eye and the hull, which is the case that has to give way
        if (sc.length && sc[0].t > 0.06) cands.push({ hx, hy, hz, dx, dz, off, a, t: +sc[0].t.toFixed(2) });
      }
    }
  }
  cands.sort((x, y) => y.t - x.t);
  if (!cands.length) return { hedge: false, cands: 0, note: "nothing static ever crosses the sightline on this circuit" };
  const tryList = cands.slice(0, 12);
  return new Promise((res) => {
    let i = -1, wait = 0, seen = [];
    const place = (c) => {
      const h = hull(); if (!h) return;
      h.feetPosition = { x: c.hx, y: c.hy, z: c.hz };
      h.velocity = { x: 0, y: 0, z: 0 };
      h.rotation = Object.assign({}, h.rotation, { yaw: Math.atan2(-c.dx, -c.dz) * 180 / Math.PI });
    };
    const loop = () => {
      if (i < 0) { i = 0; place(tryList[0]); wait = 0; requestAnimationFrame(loop); return; }
      const h = hull();
      if (h) {
        place(tryList[i]);
        const c = R.camera.position, f = h.feetPosition;
        const d = Math.hypot(c.x - f.x, c.z - f.z), hgt = c.y - f.y;
        seen.push({ i, d: +d.toFixed(2), h: +hgt.toFixed(2) });
        if (Math.abs(d - 9) > 0.2 || Math.abs(hgt - 3.6) > 0.2) {     // the rig gave way: this is the case
          window.__p18hedge = tryList[i];
          const hold = () => { if (!window.__p18hedge) return; place(window.__p18hedge); requestAnimationFrame(hold); };
          requestAnimationFrame(hold);
          return res({ hedge: true, gaveWay: true, eye: { dist: +d.toFixed(2), height: +hgt.toFixed(2) },
            at: [+tryList[i].hx.toFixed(1), +tryList[i].hz.toFixed(1)], offCentre: tryList[i].off,
            headingOff: tryList[i].a, blockAt: tryList[i].t, tried: i + 1, cands: cands.length });
        }
      }
      if (++wait > 22) { wait = 0; i++; if (i >= tryList.length) { res({ hedge: false, gaveWay: false, tried: i, cands: cands.length, seen: seen.slice(-8) }); return; } }
      requestAnimationFrame(loop);
    };
    requestAnimationFrame(loop);
  });
})()`;

const UNHEDGE = `(() => { window.__p18hedge = null; return "released"; })()`;

// Back on the centre line, facing the way the road goes — where the camera has to return to on its own.
const ONROAD = `(() => {${HELPERS}
  const t = hull(); if (!t) return "no hull";
  const B = window.__p18bot; if (B) B.i = 0;
  const pts = g.world.place.terrain.marks.circuit.points, f = t.feetPosition;
  let bi = 0, bd = 1e9;
  for (let i = 0; i < pts.length; i++) { const d = Math.hypot(f.x - pts[i][0], f.z - pts[i][1]); if (d < bd) { bd = d; bi = i; } }
  const p = pts[bi], q = pts[(bi + 1) % pts.length];
  const tx = q[0] - p[0], tz = q[1] - p[1], L = Math.hypot(tx, tz) || 1;
  t.feetPosition = { x: p[0], y: f.y, z: p[1] };
  t.velocity = { x: 0, y: 0, z: 0 };
  t.rotation = Object.assign({}, t.rotation, { yaw: Math.atan2(-tx / L, -tz / L) * 180 / Math.PI });
  return { at: [+p[0].toFixed(1), +p[1].toFixed(1)] };
})()`;

const SPIN = `(() => {${HELPERS}
  const t = hull(); const B = window.__p18bot; if (B) B.on = false;
  dispatchEvent(new KeyboardEvent("keyup", { key: "w" }));
  t.rotation = Object.assign({}, t.rotation, { yaw: ((t.rotation && t.rotation.yaw) || 0) + 165 });
  t.velocity = { x: 0, y: 0, z: 0 };
  return { spun: true };
})()`;

const H = (ms) => ({ do: "wait", ms });

// The critic's exact case, made certain rather than waited for: a rival pinned 4.5 m behind the player for
// a couple of seconds while the player drives. Nothing about it is natural except the tank that is driving.
const PURSUIT = (on) => `(() => {${HELPERS}
  if (${on}) {
    if (window.__p18pursue) return "already pursuing";
    const P = window.__p18pursue = { on: true };
    const loop = () => {
      if (!P.on) { window.__p18pursue = null; return; }
      const t = hull(), rv = rivals(t);
      if (t && rv.length) {
        const u = fwd(t), f = t.feetPosition, r = rv[0];
        r.feetPosition = { x: f.x - u.x * 4.5, y: f.y, z: f.z - u.z * 4.5 };
        r.rotation = Object.assign({}, r.rotation, { yaw: (t.rotation && t.rotation.yaw) || 0 });
      }
      requestAnimationFrame(loop);
    };
    requestAnimationFrame(loop);
    return "rival pinned 4.5 m behind";
  }
  if (window.__p18pursue) window.__p18pursue.on = false;
  return "released";
})()`;

const pack = [
  { do: "eval", js: BOT },
  { do: "eval", js: SAMPLER },
  H(2500), { do: "shot", name: "00-grid" },
  H(3500), { do: "shot", name: "01-launch" },
  gate("pack-3wide", "spd(t) > 18 && rivals(t).filter((o) => rel(t, o).d < 16).length >= 2 && rivals(t).some((o) => rel(t, o).side > 1.4)", 40000),
  { do: "eval", js: ENSURE }, { do: "eval", js: NOW }, { do: "shot", name: "02-pack-3wide" },
  gate("pack-wide", "spd(t) > 18 && rivals(t).filter((o) => rel(t, o).d < 16).length >= 2", 40000),
  { do: "eval", js: ENSURE }, { do: "eval", js: NOW }, { do: "shot", name: "03-pack-wide" },
  gate("rival-behind", "spd(t) > 18 && rivals(t).some((o) => { const r = rel(t, o); return r.along < -2 && r.d < 10; })", 40000),
  { do: "eval", js: ENSURE }, { do: "eval", js: NOW }, { do: "shot", name: "04-rival-behind" },
  gate("rival-behind-close", "spd(t) > 17 && rivals(t).some((o) => { const r = rel(t, o); return r.along < -2 && r.d < 7; })", 40000),
  { do: "eval", js: ENSURE }, { do: "eval", js: NOW }, { do: "shot", name: "05-rival-behind-close" },
  gate("overtake", "spd(t) > 18 && rivals(t).some((o) => { const r = rel(t, o); return r.side > 1.2 && r.d < 9; })", 40000),
  { do: "eval", js: ENSURE }, { do: "eval", js: NOW }, { do: "shot", name: "06-overtake" },
  gate("three-wide", "spd(t) > 18 && rivals(t).filter((o) => { const r = rel(t, o); return r.d < 13 && r.side > 1.3; }).length >= 1 && rivals(t).some((o) => { const r = rel(t, o); return r.along < -2 && r.d < 11; })", 40000),
  { do: "eval", js: ENSURE }, { do: "eval", js: NOW }, { do: "shot", name: "07-three-wide" },
  { do: "eval", js: FRAMING }, { do: "eval", js: REPORT("pack") },
  // --- the case, made certain -------------------------------------------------------------------
  { do: "eval", js: PURSUIT(true) },
  H(2600),
  { do: "eval", js: NOW }, { do: "shot", name: "11-pinned-behind" }, { do: "eval", js: FRAMING },
  { do: "eval", js: REPORT("pinned-behind") },
  { do: "eval", js: PURSUIT(false) },
  H(2000), { do: "eval", js: NOW }, { do: "shot", name: "12-released" },
  { do: "eval", js: REPORT("released") },
];

const occl = [
  { do: "eval", js: HEDGE },
  H(1600), { do: "eval", js: NOW },
  { do: "shot", name: "08-hedge" }, { do: "eval", js: FRAMING },
  H(1600), { do: "eval", js: NOW }, { do: "shot", name: "08b-hedge-settled" },
  { do: "eval", js: REPORT("hedge") },
  { do: "eval", js: UNHEDGE },
  { do: "eval", js: ONROAD },
  H(2500), { do: "eval", js: NOW }, { do: "shot", name: "09-recovered" },
  { do: "eval", js: REPORT("recovered") },
  { do: "eval", js: SPIN },
  H(2500), { do: "eval", js: NOW }, { do: "shot", name: "10-spin" },
  { do: "eval", js: REPORT("spin") },
];

// A whole race, sampled the whole way: three laps, whatever rescues and results the referee decides. The
// bot and the sampler are re-armed before every beat, because another agent's edit reloads the page under a
// long run and a race measured in fragments is not a race.
const beats = [
  [H(18000), "r01-lap1"],
  [H(22000), "r02-lap1b"],
  [H(22000), "r03-lap2"],
  [{ do: "eval", js: REPORT("lap1-2") }],
  [H(22000), "r04-lap2b"],
  [H(22000), "r05-lap3"],
  [H(22000), "r06-lap3b"],
  [{ do: "eval", js: REPORT("mid") }],
  [H(22000), "r07-late"],
  [H(22000), "r08-late2"],
  [{ do: "eval", js: REPORT("late") }],
  [H(20000), "r09-end"], [{ do: "probe" }],
  [H(14000), "r10-results"], [{ do: "probe" }],
  [{ do: "eval", js: REPORT("results") }],
  [H(18000), "r11-after"], [{ do: "probe" }],
  [{ do: "eval", js: REPORT("final") }],
];
const race = [
  { do: "eval", js: BOT },
  { do: "eval", js: SAMPLER },
];
for (const [step] of beats) {
  race.push({ do: "eval", js: ENSURE });
  if (step.name) race.push({ do: "shot", name: step.name });
  else race.push(step);
}

const p18 = [...pack, ...occl];
writeFileSync(resolve(ROOT, "tools/sessions/p18.json"), JSON.stringify(p18, null, 2), "utf8");
writeFileSync(resolve(ROOT, "tools/sessions/p18-race.json"), JSON.stringify(race, null, 2), "utf8");

// The two states the brief names that a 90-second run never reaches: a rescue and the results screen. Driven
// off the road on purpose for the rescue, then raced to the flag for the results, with the camera sampled
// through both. Every beat re-arms first, because another agent's edit reloads the page under a long run.
const RESCUE = `(() => {${HELPERS}
  const t = hull(); if (!t) return "no hull";
  const B = window.__p18bot; if (B) { B.on = true; B.hint = null; }
  const pts = g.world.place.terrain.marks.circuit.points, f = t.feetPosition;
  let bi = 0, bd = 1e9;
  for (let i = 0; i < pts.length; i++) { const d = Math.hypot(f.x - pts[i][0], f.z - pts[i][1]); if (d < bd) { bd = d; bi = i; } }
  const p = pts[bi], q = pts[(bi + 1) % pts.length];
  const tx = q[0] - p[0], tz = q[1] - p[1], L = Math.hypot(tx, tz) || 1;
  const off = 26;                                     // well off the tarmac: the referee's rule, not mine
  t.feetPosition = { x: p[0] - (tz / L) * off, y: f.y, z: p[1] + (tx / L) * off };
  t.rotation = Object.assign({}, t.rotation, { yaw: Math.atan2(-tx / L, -tz / L) * 180 / Math.PI });
  return { offRoadTo: [+t.feetPosition.x.toFixed(1), +t.feetPosition.z.toFixed(1)] };
})()`;

const PHASE = () => `(() => {
  const g = window.__tankRally; if (!g) return "no game";
  const R = g.runtime.place.state.race, t = [...g.runtime.objects.values()].find((o) => o.controller);
  const c = g.renderer.camera.position, f = t ? t.feetPosition : null;
  return { phase: R && R.phase, raceNo: R && R.raceNo, winner: R && R.winner, nextIn: R && R.nextAt ? Math.round((R.nextAt - g.runtime.clock) / 1000) : null,
    dist: f ? +Math.hypot(c.x - f.x, c.z - f.z).toFixed(2) : null, height: f ? +(c.y - f.y).toFixed(2) : null };
})()`;

const atResults = `(() => {${HELPERS}
  if (!window.__p18bot) { ${BOT} }
  if (!window.__p18) { ${SAMPLER} }
  const t0 = performance.now();
  return new Promise((res) => {
    const tick = () => {
      const R = g.runtime.place.state.race;
      const done = R && (R.phase === "results" || R.winner || (R.nextAt && R.nextAt - g.runtime.clock < 6000));
      if (done) { const t = hull(), c = R.camera.position, f = t && t.feetPosition;
        return res({ gate: "results", hit: true, phase: R.phase, winner: R.winner,
          dist: f ? +Math.hypot(c.x - f.x, c.z - f.z).toFixed(2) : null,
          height: f ? +(c.y - f.y).toFixed(2) : null, waited: Math.round(performance.now() - t0) }); }
      if (performance.now() - t0 > 300000) return res({ gate: "results", hit: false, phase: R && R.phase, waited: 300000 });
      setTimeout(tick, 250);
    };
    tick();
  });
})()`;

const finish = [
  { do: "eval", js: BOT },
  { do: "eval", js: SAMPLER },
  { do: "eval", js: ENSURE }, H(9000), { do: "shot", name: "f01-launch" },
  { do: "eval", js: RESCUE },
  { do: "eval", js: ENSURE }, H(6000), { do: "eval", js: PHASE() }, { do: "shot", name: "f02-offroad" },
  { do: "eval", js: ENSURE }, H(12000), { do: "eval", js: PHASE() }, { do: "shot", name: "f03-rescued" },
  { do: "eval", js: REPORT("after-rescue") },
  { do: "eval", js: ENSURE }, H(20000), { do: "eval", js: PHASE() }, { do: "shot", name: "f04-lap1" },
  { do: "eval", js: ENSURE }, H(20000), { do: "eval", js: PHASE() }, { do: "shot", name: "f05-lap2" },
  { do: "eval", js: REPORT("lap2") },
  { do: "eval", js: ENSURE }, H(20000), { do: "eval", js: PHASE() }, { do: "shot", name: "f06-lap2b" },
  { do: "eval", js: ENSURE }, H(20000), { do: "eval", js: PHASE() }, { do: "shot", name: "f07-lap3" },
  { do: "eval", js: REPORT("lap3") },
  { do: "eval", js: atResults },
  { do: "eval", js: PHASE() }, { do: "shot", name: "f08-results" }, { do: "probe" },
  H(4000), { do: "shot", name: "f09-results" },
  { do: "eval", js: REPORT("results") },
  H(14000), { do: "eval", js: PHASE() }, { do: "shot", name: "f10-next-grid" },
  { do: "eval", js: REPORT("next-grid") },
  H(6000), { do: "eval", js: PHASE() }, { do: "shot", name: "f11-after" },
  { do: "eval", js: REPORT("final") },
];
writeFileSync(resolve(ROOT, "tools/sessions/p18-finish.json"), JSON.stringify(finish, null, 2), "utf8");

// The results screen, on demand. Racing three laps to it takes nearly three minutes of uninterrupted page,
// and another agent's edit reloads the page under a long run every few minutes — so the phase machine is
// stepped forward the way the referee itself steps it (phase "finished" is what a crossing sets, and
// resultsAt in the past is what puts the results up), and the camera is watched through the results screen
// and through the rebuild of the next grid. The rig's two branches for this are untouched by P18; this run
// is here to prove they still hold.
const FORCE_RESULTS = `(() => {${HELPERS}
  const race = g.runtime.place.state.race; if (!race) return "no race";
  const lead = (race.standings || []).slice().sort((a, b) => (a.prog ?? 0) - (b.prog ?? 0))[0];
  race.phase = "finished";
  race.winner = race.winner ?? (lead ? lead.id : null);
  race.resultsAt = 0;
  race.nextAt = null;
  return { forced: true, winner: race.winner, lap: lead && lead.lap };
})()`;

const results = [
  { do: "eval", js: BOT },
  { do: "eval", js: SAMPLER },
  { do: "eval", js: ENSURE }, H(11000), { do: "shot", name: "g01-racing" }, { do: "eval", js: PHASE() },
  { do: "eval", js: FORCE_RESULTS },
  { do: "eval", js: PHASE() }, { do: "shot", name: "g02-results" },
  H(2500), { do: "eval", js: PHASE() }, { do: "shot", name: "g03-results" },
  { do: "eval", js: REPORT("results") },
  H(6000), { do: "eval", js: PHASE() }, { do: "shot", name: "g04-results-late" },
  H(8000), { do: "eval", js: PHASE() }, { do: "shot", name: "g05-next-grid" },
  { do: "eval", js: REPORT("next-grid") },
  H(4000), { do: "eval", js: PHASE() }, { do: "shot", name: "g06-next-grid-2" },
  H(6000), { do: "eval", js: PHASE() }, { do: "shot", name: "g07-countdown" },
  { do: "eval", js: REPORT("countdown") },
  H(8000), { do: "eval", js: PHASE() }, { do: "shot", name: "g08-go" },
  { do: "eval", js: REPORT("final") },
];
writeFileSync(resolve(ROOT, "tools/sessions/p18-results.json"), JSON.stringify(results, null, 2), "utf8");
console.log("wrote p18.json (" + p18.length + "), p18-race.json (" + race.length + "), p18-finish.json (" + finish.length + "), p18-results.json (" + results.length + ")");
