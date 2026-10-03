/**
 * critic-strategy — the strategy / pacing audit.
 *
 *  v2. The first pass had a bug in THIS file: it read the sun's live position
 *  from `s.x/s.y/s.z`, but a Sun keeps it in `s.position` (a Vector3). That made
 *  every synthetic sun-click miss. v2 projects `s.position` and, before anything
 *  else, CALIBRATES the sun: for each sun on the lawn it measures how far the
 *  ground point under the sun's rendered pixels is from the sun's own (x,z),
 *  and compares that to the pickup radius the game uses. If a player cannot
 *  click the sun they can see, that is the finding; if they can, the numbers
 *  below are finally a measurement of the game instead of of my harness.
 *
 *  The page reloads itself during long runs (another agent editing src/ makes
 *  Vite full-reload), so every run is stamped and retried; a run hit by a
 *  reload is reported as CORRUPT, never as a result.
 */

const SEEDS_TORCH = ["sunflower", "peashooter", "wallnut", "repeater", "torchwood", "snowpea", "threepeater", "cherrybomb"];
const LANES = [0, 1, 2, 3, 4];
const across = (type, col) => LANES.map((r) => [type, col, r]);

const INSTALL = `
(() => {
  if (window.__C) return "already";
  const Z = window.ZOO;
  const ev = [];
  for (const n of ["wave:start","wave:cleared","wave:huge","game:over","game:win","mower:triggered","zombie:escaped","plant:planted","sun:collected"]) {
    Z.game.bus.on(n, (p) => { if (ev.length < 1200) ev.push({ t: +Z.loop.elapsed.toFixed(2), n, v: (p && typeof p === "object") ? (p.wave ?? p.row ?? p.amount ?? null) : p }); });
  }
  const S = [];
  function sample() {
    const s = Z.state();
    const tb = Z.threatByLane();
    let lead = null, tr = 0;
    for (const l of tb) { if (l.cellsToHouse === null) continue; if (lead === null || l.cellsToHouse < lead) lead = l.cellsToHouse; if (l.cellsToHouse < 2.5) tr++; }
    S.push({ t: s.elapsed, ph: s.phase, w: s.wave, sun: s.sun, a: s.zombies.length, p: s.plants.length,
             m: s.mowers.filter(x => !x.alive).length, lead: lead === null ? -1 : +lead.toFixed(2), tr });
    return s;
  }
  window.__C = {
    stamp: String(Date.now()) + Math.random(),
    ev,
    reset() { S.length = 0; ev.length = 0; },
    collected() { return ev.filter(e => e.n === "sun:collected").length; },
    step(sec, dt) { dt = dt || 0.25; const n = Math.ceil(sec / dt); for (let i = 0; i < n; i++) { if (sample().phase !== "playing") return i + 1; Z.advance(dt); } return n; },
    stepUntil(secMax, dt, src) {
      const f = new Function("s", "return (" + src + ")");
      dt = dt || 0.25; const n = Math.ceil(secMax / dt);
      for (let i = 0; i < n; i++) {
        const s = sample();
        if (s.phase !== "playing") return "over";
        if (f(s)) return "hit";
        Z.advance(dt);
      }
      return "timeout";
    },
    summary() {
      const last = S[S.length - 1];
      if (!last) return { corrupt: "empty trace" };
      const waves = [];
      for (let i = 1; i < S.length; i++) {
        if (S[i].w !== S[i - 1].w) {
          const prev = waves[waves.length - 1];
          if (prev) { prev.gap = +(S[i].t - prev.startT).toFixed(2); prev.quietBefore = +(S[i].t - prev.lastT).toFixed(2); }
          waves.push({ wave: S[i].w, startT: +S[i].t.toFixed(2), lastT: +S[i].t.toFixed(2), peakAlive: S[i].a, sunAtStart: S[i].sun, plantsAtStart: S[i].p });
        }
        const cur = waves[waves.length - 1];
        if (cur) { cur.lastT = +S[i].t.toFixed(2); if (S[i].a > cur.peakAlive) cur.peakAlive = S[i].a; }
      }
      const danger = S.filter(s => s.lead >= 0 && s.lead < 2.0);
      const two = S.filter(s => s.tr >= 2);
      const b = {};
      for (const s of S) { const k = Math.floor(s.t / 30) * 30; (b[k] = b[k] || []).push(s.sun); }
      const sunCurve = Object.keys(b).map(Number).sort((x, y) => x - y)
        .map(k => ({ t: k, avgSun: Math.round(b[k].reduce((x, y) => x + y, 0) / b[k].length) }));
      return {
        outcome: last.ph, seconds: +last.t.toFixed(1), waveReached: last.w,
        sunAtEnd: last.sun, plantsAtEnd: last.p, mowersLost: last.m, samples: S.length,
        peakAlive: Math.max(0, ...S.map(s => s.a)), peakPlants: Math.max(0, ...S.map(s => s.p)),
        dangerPct: +((danger.length / Math.max(1, S.length)) * 100).toFixed(1),
        twoLanesTenseSec: +(two.length * 0.25).toFixed(1),
        waves, sunCurve,
        events: ev.filter(e => e.n !== "plant:planted" && e.n !== "sun:collected"),
        plantsPlaced: ev.filter(e => e.n === "plant:planted").length,
        sunsCollected: ev.filter(e => e.n === "sun:collected").length,
      };
    },
    sunScreens() {
      const out = [];
      for (const s of Z.game.sunField.suns) {
        if (s.collected || !s.active) continue;
        const p = Z.worldToScreen(s.position.x, s.position.y, s.position.z);
        if (p && isFinite(p.x) && isFinite(p.y)) out.push(p);
      }
      return out;
    },
    // For each sun: where it is drawn, where the ground ray from those pixels
    // lands, and how far apart those are in the plane the game tests.
    calibrate() {
      return Z.game.sunField.suns.filter(s => !s.collected && s.active).map(s => {
        const p = Z.worldToScreen(s.position.x, s.position.y, s.position.z);
        const g = Z.pick(p.x, p.y);
        const d = g ? Math.hypot(g.world.x - s.position.x, g.world.z - s.position.z) : null;
        return { y: +s.position.y.toFixed(2), screen: { x: Math.round(p.x), y: Math.round(p.y) },
                 ground: g ? { x: +g.world.x.toFixed(2), z: +g.world.z.toFixed(2) } : null,
                 sunXZ: { x: +s.position.x.toFixed(2), z: +s.position.z.toFixed(2) },
                 pickErrorTiles: d === null ? null : +d.toFixed(3) };
      });
    },
  };
  return "installed";
})()
`;

export default async function criticStrategy(ctx) {
  const { run, shot, state, pickPlant, say, page, sleep } = ctx;
  const out = { runs: [], notes: [], integrity: {}, sunCalibration: [] };
  const note = (m) => { out.notes.push(m); say(m); };

  let reloads = 0, stamp = null;
  async function helpers() { await run(INSTALL); stamp = await run("return window.__C && window.__C.stamp;"); }
  async function ev(code) {
    const ok = await run("return !!(window.__C && window.__C.stamp === " + JSON.stringify(stamp) + ");").catch(() => false);
    if (!ok) { reloads++; say(`!! page reloaded [total=${reloads}]`); await helpers(); }
    return run(code);
  }
  await helpers();

  /* ---------------- real input -------------------------------------- */
  let sunClicks = 0, sunHits = 0;
  async function clickAllSun(maxN = 8) {
    const pts = await ev("return window.__C.sunScreens();");
    const before = (await state()).sun;
    for (const p of pts.slice(0, maxN)) { await page.click(p.x, p.y); sunClicks++; }
    const after = (await state()).sun;
    if (after > before) sunHits++;
    if (!pts.length) await run("return window.ZOO.collectAllSun();");
    return pts.length;
  }
  async function tryPlant(t, c, r) { await pickPlant(t, c, r); return run(`return window.ZOO.state().plants.some(p=>p.type===${JSON.stringify(t)}&&p.col===${c}&&p.row===${r});`); }
  async function ensurePlant(t, c, r, maxSec = 200) {
    let w = 0;
    while (w < maxSec) {
      if (await tryPlant(t, c, r)) return true;
      await clickAllSun();
      if ((await state()).phase !== "playing") return false;
      await ev("return window.__C.step(2, 0.25);");
      w += 2;
    }
    return tryPlant(t, c, r);
  }

  /* ================================================================== */
  /* 0. SUN CALIBRATION — can a player click the sun they can see?       */
  /* ================================================================== */
  await run("return window.ZOO.startLevel();");
  await run("return window.ZOO.restart(20240101);");
  await helpers();
  await ev("return window.__C.reset();");
  await pickPlant("sunflower", 1, 2);
  await ev("return window.__C.step(14, 0.25);");
  const cal = await ev("return window.__C.calibrate();");
  out.sunCalibration = cal;
  note(`sun calibration (pickup radius used by game = 0.89 tiles): ${JSON.stringify(cal)}`);
  // now actually click them
  const c0 = await ev("return window.__C.collected();");
  const s0 = (await state()).sun;
  const pts = await ev("return window.__C.sunScreens();");
  for (const p of pts) await page.click(p.x, p.y);
  const s1 = (await state()).sun;
  const c1 = await ev("return window.__C.collected();");
  note(`REAL CLICK TEST: ${pts.length} sun(s) on lawn, clicked all, sun ${s0}->${s1}, collect events ${c0}->${c1}`);
  out.integrity.realSunClick = { sunsOnLawn: pts.length, sunBefore: s0, sunAfter: s1, collectEvents: c1 - c0 };
  await shot("critic-strategy-00-sun.png");

  /* ================================================================== */
  /* measured run helper                                                 */
  /* ================================================================== */
  async function measured(name, note_, seeds, order, { shots = null, stopAt = null } = {}) {
    for (let attempt = 1; attempt <= 3; attempt++) {
      const r0 = reloads;
      if (seeds) await run(`return window.ZOO.startLevel(${JSON.stringify(seeds)});`);
      else await run("return window.ZOO.startLevel();");
      await run("return window.ZOO.restart(20240101);");
      await helpers();
      await ev("return window.__C.reset();");
      if (shots?.open) await shot(shots.open);
      let built = 0;
      for (const [t, c, r] of order) {
        if ((await state()).phase !== "playing") break;
        if (await ensurePlant(t, c, r)) built++;
      }
      const ab = await state();
      if (shots?.built) await shot(shots.built);
      if (reloads !== r0) { note(`${name} attempt ${attempt}: reload during build — redo`); continue; }
      if (stopAt) {
        const hit = await ev(`return window.__C.stepUntil(${stopAt[0]}, 0.25, ${JSON.stringify(stopAt[1])});`);
        const sn = await state();
        if (shots?.mid) await shot(shots.mid);
        note(`${name}: checkpoint=${hit} t=${sn.elapsed} wave=${sn.wave} alive=${sn.zombies.length}`);
      }
      await ev("return window.__C.stepUntil(600, 0.25, 'false');");
      await sleep(700);
      if (shots?.end) await shot(shots.end);
      const rec = await ev("return window.__C.summary();");
      if (!rec.corrupt && reloads === r0 && rec.samples > 40) {
        const row = { name, plan: note_, built, buildFinishedAt: +ab.elapsed.toFixed(1), ...rec };
        out.runs.push(row);
        note(`${name}: ${rec.outcome} @ wave ${rec.waveReached}, ${rec.seconds}s, ${built} plants by ${row.buildFinishedAt}s, suns collected ${rec.sunsCollected}, peakAlive ${rec.peakAlive}, danger ${rec.dangerPct}%, mowers ${rec.mowersLost}`);
        note(`  ${name} waves: ${rec.waves.map((w) => `${w.wave}@${w.startT}s gap${w.gap ?? "-"} quiet${w.quietBefore ?? "-"} peak${w.peakAlive} sun${w.sunAtStart} pl${w.plantsAtStart}`).join(" | ")}`);
        return row;
      }
      note(`${name} attempt ${attempt} CORRUPT (reloads ${r0}->${reloads}, samples ${rec.samples ?? 0})`);
    }
    const bad = { name, plan: note_, corrupt: true };
    out.runs.push(bad);
    note(`${name}: CORRUPT after 3 attempts`);
    return bad;
  }

  /* ================================================================== */
  /* 1. raw director curve, nobody playing                              */
  /* ================================================================== */
  {
    const r0 = reloads;
    await run("return window.ZOO.startLevel();");
    await run("return window.ZOO.restart(20240101);");
    await helpers();
    await ev("return window.__C.reset();");
    await ev("return window.__C.stepUntil(700, 0.25, 'false');");
    const rec = await ev("return window.__C.summary();");
    if (!rec.corrupt && reloads === r0) {
      out.runs.push({ name: "P0-no-player", plan: "nobody touches anything", ...rec });
      note(`P0: ${rec.outcome} @ wave ${rec.waveReached}, ${rec.seconds}s, mowers ${rec.mowersLost}, peak ${rec.peakAlive} alive`);
    } else note("P0 CORRUPT");
  }

  /* ================================================================== */
  /* 2-5. strategy space                                                */
  /* ================================================================== */
  const A = await measured("A-textbook", "5 SF, 5 SF, 5 pea, 5 pea, 5 repeater, 5 wall-nut", null,
    [...across("sunflower", 0), ...across("sunflower", 1), ...across("peashooter", 2),
     ...across("peashooter", 3), ...across("repeater", 3), ...across("wallnut", 6)],
    { shots: { open: "critic-strategy-01-opening.png", built: "critic-strategy-02-defence.png", mid: "critic-strategy-03-huge.png", end: "critic-strategy-04-end.png" }, stopAt: [400, "s.w>=10"] });

  await measured("B-economy-heavy", "10 SF first; guns only once the bank is up", null,
    [...across("sunflower", 0), ...across("sunflower", 1), ...across("peashooter", 2),
     ...across("sunflower", 2), ...across("sunflower", 3), ...across("peashooter", 3),
     ...across("repeater", 3), ...across("wallnut", 6), ...across("repeater", 4)]);

  await measured("C-defence-heavy", "pea in every lane before the 2nd SF column", null,
    [...across("sunflower", 0), ...across("peashooter", 2), ...across("peashooter", 3),
     ...across("sunflower", 1), ...across("repeater", 3), ...across("sunflower", 1),
     ...across("wallnut", 6), ...across("repeater", 4), ...across("peashooter", 4)]);

  await measured("D-no-shooters", "potato mines only (25 sun, 14s arm) — no peas at all", null,
    [...across("sunflower", 0), ...across("sunflower", 1), ...across("potatomine", 5),
     ...across("potatomine", 6), ...across("potatomine", 4), ...across("potatomine", 3)]);

  await measured("E-torchwood", "custom bag; DESIGN.md claims torchwood'd pea ~= 3x plain", SEEDS_TORCH,
    [...across("sunflower", 0), ...across("sunflower", 1), ...across("peashooter", 2),
     ...across("torchwood", 3), ...across("peashooter", 4), ...across("repeater", 2),
     ...across("repeater", 4), ...across("wallnut", 6)]);

  await measured("F-passive-control", "control: sunflowers only, never defends", null,
    [...across("sunflower", 0), ...across("sunflower", 1)]);

  out.integrity.sunClicks = { attempted: sunClicks, roundsThatPaid: sunHits };
  out.reloads = reloads;
  out.pageErrors = page.pageErrors.slice(0, 6);
  note(`sun click rounds that paid: ${sunHits}; page reloads ${reloads}; errors ${JSON.stringify(out.pageErrors)}`);

  console.log("\n=== CRITIC STRATEGY SUMMARY ===");
  console.log(JSON.stringify(out, null, 2));
  return out;
}
