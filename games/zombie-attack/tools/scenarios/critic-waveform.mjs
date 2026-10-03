/**
 * critic-waveform — what does the back half of the level actually look like?
 *
 * Every honest playthrough dies at wave 6-7 of 12, so waves 8-12 — including
 * the flag wave at 10 and the 30-zombie final assault at 12, the two beats the
 * whole pacing curve is built around — have never been observed.
 *
 * Two things, both cheap and both from the real game:
 *  1. the director's own generated schedule for all 12 waves (levelPlan), which
 *     is what the game will actually spawn, not what the config table claims;
 *  2. live observation of wave 10 and wave 12, reached with ZOO.startWave(),
 *     the harness's documented wave jump, on a real lawn built with real clicks.
 *
 * Another agent is editing src/ during these runs and each save reloads the
 * page, so this file minimises round trips and re-establishes the level after
 * any reload.
 */

const LANES = [0, 1, 2, 3, 4];

const INSTALL = `
(() => {
  if (window.__C) return "already";
  const Z = window.ZOO;
  const S = [];
  const ev = [];
  for (const n of ["wave:start","wave:cleared","wave:huge","game:over","game:win","mower:triggered","zombie:spawned","zombie:escaped"]) {
    Z.game.bus.on(n, (p) => { if (ev.length < 1500) ev.push({ t: +Z.loop.elapsed.toFixed(2), n, v: (p && typeof p === "object") ? (p.wave ?? p.row ?? p.count ?? null) : p }); });
  }
  function sample() {
    const s = Z.state();
    const tb = Z.threatByLane();
    let lead = null, tr = 0;
    for (const l of tb) { if (l.cellsToHouse === null) continue; if (lead === null || l.cellsToHouse < lead) lead = l.cellsToHouse; if (l.cellsToHouse < 2.5) tr++; }
    S.push({ t: s.elapsed, ph: s.phase, w: s.wave, a: s.zombies.length, p: s.plants.length,
             m: s.mowers.filter(x => !x.alive).length, lead: lead === null ? -1 : +lead.toFixed(2), tr,
             lanes: tb.filter(l => l.zombies > 0).length });
    return s;
  }
  window.__C = {
    stamp: String(Date.now()) + Math.random(),
    ev,
    reset() { S.length = 0; ev.length = 0; },
    // The schedule the director generated for the whole level, wave by wave.
    plan() {
      return Z.game.director.levelPlan.map((sp, i) => {
        const lanes = [...new Set(sp.map(s => s.row))].sort((a, b) => a - b);
        const types = {};
        for (const s of sp) types[s.typeId] = (types[s.typeId] || 0) + 1;
        const at = sp.map(s => s.at);
        const beats = [...new Set(sp.map(s => s.shape))];
        return { wave: i + 1, count: sp.length, lanes, spanSec: at.length ? +(Math.max(...at) - Math.min(...at)).toFixed(2) : 0,
                 firstAt: at.length ? +Math.min(...at).toFixed(2) : null, types, beats,
                 maxInLane: Math.max(0, ...lanes.map(l => sp.filter(s => s.row === l).length)) };
      });
    },
    step(sec, dt) { dt = dt || 0.25; const n = Math.ceil(sec / dt); for (let i = 0; i < n; i++) { if (sample().phase !== "playing") return i + 1; Z.advance(dt); } return n; },
    stepUntil(secMax, dt, src) {
      const f = new Function("s", "return (" + src + ")");
      dt = dt || 0.25; const n = Math.ceil(secMax / dt);
      for (let i = 0; i < n; i++) { const s = sample(); if (s.phase !== "playing") return "over"; if (f(s)) return "hit"; Z.advance(dt); }
      return "timeout";
    },
    summary() {
      const last = S[S.length - 1];
      if (!last) return { corrupt: "empty" };
      const danger = S.filter(s => s.lead >= 0 && s.lead < 2.0);
      return {
        outcome: last.ph, seconds: +last.t.toFixed(1), waveReached: last.w,
        plantsAtEnd: last.p, mowersLost: last.m, samples: S.length,
        peakAlive: Math.max(0, ...S.map(s => s.a)),
        maxLanesBusyAtOnce: Math.max(0, ...S.map(s => s.lanes)),
        dangerPct: +((danger.length / Math.max(1, S.length)) * 100).toFixed(1),
        pctTimeLawnHadAZombie: +((S.filter(s => s.a > 0).length / Math.max(1, S.length)) * 100).toFixed(1),
        spawns: ev.filter(e => e.n === "zombie:spawned").map(e => ({ t: e.t, row: e.v })),
        events: ev.filter(e => e.n !== "zombie:spawned"),
      };
    },
    sunScreens() {
      const out = [];
      for (const s of Z.game.sunField.suns) { if (s.collected || !s.active) continue; const p = Z.worldToScreen(s.position.x, s.position.y, s.position.z); if (p && isFinite(p.x) && isFinite(p.y)) out.push(p); }
      return out;
    },
    banners() { return [...document.querySelectorAll(".banner")].map(b => b.textContent.trim()).filter(Boolean); },
  };
  return "installed";
})()
`;

export default async function criticWaveform(ctx) {
  const { run, shot, state, pickPlant, say, page, sleep } = ctx;
  const out = { notes: [], plan: null, observations: [] };
  const note = (m) => { out.notes.push(m); say(m); };

  let reloads = 0, stamp = null;
  async function helpers() { await run(INSTALL); stamp = await run("return window.__C && window.__C.stamp;"); }
  async function ev(code) {
    const ok = await run("return !!(window.__C && window.__C.stamp === " + JSON.stringify(stamp) + ");").catch(() => false);
    if (!ok) { reloads++; await helpers(); }
    return run(code);
  }
  await helpers();

  async function ensurePlaying() {
    if ((await state()).phase === "playing") return true;
    await run("return window.ZOO.startLevel();");
    await run("return window.ZOO.restart(20240101);");
    await helpers();
    return false;
  }
  /** Real seed-packet + cell clicks. addSun is setup only (CRITIC.md). */
  async function build(t, c, r) {
    for (let i = 0; i < 40; i++) {
      if (!(await ensurePlaying())) return false;
      await run("window.ZOO.addSun(200); return window.ZOO.collectAllSun();");
      await pickPlant(t, c, r);
      if (await run(`return window.ZOO.state().plants.some(p=>p.type===${JSON.stringify(t)}&&p.col===${c}&&p.row===${r});`)) return true;
      await ev("return window.__C.step(4, 0.25);");
    }
    return false;
  }

  await run("return window.ZOO.startLevel();");
  await run("return window.ZOO.restart(20240101);");
  await helpers();

  /* ---- 1. the director's real generated schedule ---------------------- */
  out.plan = await ev("return window.__C.plan();");
  note("GENERATED LEVEL SCHEDULE (director.levelPlan, seed 20240101):");
  for (const w of out.plan) {
    note(`  wave ${String(w.wave).padStart(2)}: ${String(w.count).padStart(2)} zombies, ${w.lanes.length} lanes ${JSON.stringify(w.lanes)}, spawn window ${w.spanSec}s, max ${w.maxInLane} in one lane, beats ${JSON.stringify(w.beats)}, types ${JSON.stringify(w.types)}`);
  }

  /* ---- 2. a real lawn, then jump the director to the climax ----------- */
  const PLAN = [
    ...LANES.map((r) => ["sunflower", 0, r]),
    ...LANES.map((r) => ["sunflower", 1, r]),
    ...LANES.map((r) => ["peashooter", 2, r]),
    ...LANES.map((r) => ["repeater", 3, r]),
  ];
  for (let attempt = 1; attempt <= 3; attempt++) {
    if (!(await ensurePlaying())) continue;
    await ev("return window.__C.reset();");
    let n = 0;
    for (const [t, c, r] of PLAN) if (await build(t, c, r)) n++;
    if (n >= 12) { note(`lawn up: ${n}/${PLAN.length} plants`); break; }
    note(`build attempt ${attempt}: only ${n}/${PLAN.length}`);
  }
  await shot("critic-waveform-01-lawn.png");
  note(`lawn state: ${JSON.stringify((await state()).plants.length)} plants, t=${(await state()).elapsed}s`);

  /* ---- 3. wave 10: the flag wave -------------------------------------- */
  await ensurePlaying();
  await ev("return window.__C.reset();");
  // jump the director to wave 10; earlier queues are retired, not spawned
  await run("for(let i=0;i<9;i++) window.ZOO.startWave(); return window.ZOO.game.director.wave;");
  await ev("return window.__C.step(0.5, 0.25);");
  const b10 = await ev("return window.__C.banners();");
  await shot("critic-waveform-02-huge-banner.png");
  note(`wave 10 banner text on screen: ${JSON.stringify(b10)}`);

  const hit10 = await ev("return window.__C.stepUntil(45, 0.25, 's.a>=12');");
  await shot("critic-waveform-03-huge-wall.png");
  const w10 = await state();
  note(`FLAG WAVE @${hit10}: t=${w10.elapsed}s wave=${w10.wave} alive=${w10.zombies.length}`);
  const r10 = await ev("return window.__C.summary();");
  out.observations.push({ what: "wave10-flag", ...r10 });
  note(`  wave10: peakAlive ${r10.peakAlive}, max lanes busy at once ${r10.maxLanesBusyAtOnce}, danger ${r10.dangerPct}%, spawn timestamps first..last: ${r10.spawns.length ? r10.spawns[0].t + "s.." + r10.spawns[r10.spawns.length - 1].t + "s" : "n/a"}`);
  note(`  wave10 spawn gaps (s): ${r10.spawns.slice(1).map((s, i) => +(s.t - r10.spawns[i].t).toFixed(2)).slice(0, 30).join(",")}`);

  const done10 = await ev("return window.__C.stepUntil(200, 0.25, 'false');");
  note(`  after flag wave: ${done10}, state ${JSON.stringify({ t: (await state()).elapsed, phase: (await state()).phase, mowers: (await state()).mowers.filter(m => !m.alive).length })}`);
  await shot("critic-waveform-04-after-huge.png");

  /* ---- 4. wave 12: the final assault ---------------------------------- */
  if ((await state()).phase === "playing") {
    await ev("return window.__C.reset();");
    await run("window.ZOO.startWave(); return window.ZOO.game.director.wave;");
    await run("window.ZOO.startWave(); return window.ZOO.game.director.wave;");
    await ev("return window.__C.step(0.5, 0.25);");
    const b12 = await ev("return window.__C.banners();");
    await shot("critic-waveform-05-final-banner.png");
    note(`wave 12 banner: ${JSON.stringify(b12)} (director.wave=${await run("return window.ZOO.game.director.wave;")})`);
    const hit12 = await ev("return window.__C.stepUntil(45, 0.25, 's.a>=15');");
    await shot("critic-waveform-06-final-wall.png");
    const r12 = await ev("return window.__C.summary();");
    out.observations.push({ what: "wave12-final", ...r12 });
    note(`FINAL @${hit12}: peakAlive ${r12.peakAlive}, max lanes busy ${r12.maxLanesBusyAtOnce}, spawns ${r12.spawns.length}, first..last ${r12.spawns.length ? r12.spawns[0].t + "s.." + r12.spawns[r12.spawns.length - 1].t + "s" : "n/a"}`);
    await ev("return window.__C.stepUntil(220, 0.25, 'false');");
    await sleep(900);
    await shot("critic-waveform-07-end.png");
    const fin = await state();
    out.observations.push({ what: "final-result", outcome: fin.phase, seconds: fin.elapsed, wave: fin.wave, mowersLost: fin.mowers.filter((m) => !m.alive).length });
    note(`FINAL RESULT: ${fin.phase} at wave ${fin.wave}, t=${fin.elapsed}s, mowers lost ${fin.mowers.filter((m) => !m.alive).length}`);
  }

  out.reloads = reloads;
  note(`page reloads during this run: ${reloads}`);
  console.log("\n=== CRITIC WAVEFORM SUMMARY ===");
  console.log(JSON.stringify(out, null, 2));
  return out;
}
