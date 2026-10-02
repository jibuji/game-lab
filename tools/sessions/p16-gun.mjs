// p16-gun.mjs — P16's own instrument. Drives the running game in a throwaway headless Chrome and measures
// the gun: where the barrel points, whether the shell flies, whether it hits, and what the target's speed and
// distance do afterwards. Nothing here is part of the game; it is a measuring rig.
//
//   node tools/sessions/p16-gun.mjs --dir .shots/p16            the acceptance test + traverse + shell life
//   node tools/sessions/p16-gun.mjs --dir .shots/p16 --turbo    the turbo meter, sampled
//   node tools/sessions/p16-gun.mjs --dir .shots/p16 --shots    extra photographs while driving
import { chromium } from "playwright-core";
import { mkdirSync, rmSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";

const ROOT = resolve(process.cwd());
const CHROME = process.env.CHROME_PATH || "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe";
const argv = process.argv.slice(2);
const flag = (n) => { const i = argv.indexOf(n); return i >= 0 ? argv[i + 1] : null; };
const has = (n) => argv.includes(n);
const dir = resolve(ROOT, flag("--dir") ?? ".shots/p16");
const url = flag("--url") ?? "http://localhost:5173/";
const only = flag("--only") ?? "gun";
mkdirSync(dir, { recursive: true });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const log = (...a) => console.log(...a);

// ---- the page-side instrument -------------------------------------------------------------------
const INSTALL = () => {
  const g = window.__tankRally;
  if (!g) return false;
  const r = g.runtime;
  window.__p16gen = (window.__p16gen ?? 0) + 1;   // bumped on every (re)install, so the driver sees a reload
  const S = (window.__p16 = {
    gen: window.__p16gen, shells: [], hits: [], log: [], t0: performance.now(),
  });
  const tanks = () => [...r.objects.values()].filter((o) => (o.tags ?? []).includes("tank"));
  const player = () => tanks().find((o) => o.controller) ?? null;
  S.tanks = tanks;
  S.player = player;
  S.obj = (id) => r.objects.get(id) ?? null;
  S.worldYaw = (o) => (o ? o.rotation?.yaw ?? null : null);
  S.barrelYaw = (id) => r.objects.get(id)?.rotation?.yaw ?? null;
  S.barrelFwd = (id) => {
    const b = r.objects.get(id);
    if (!b) return null;
    const y = ((b.rotation?.yaw ?? 0) * Math.PI) / 180;
    // a three.js YXZ euler with yaw y points its local -Z at (-sin y, 0, -cos y)
    return { x: -Math.sin(y), y: 0, z: -Math.cos(y) };
  };
  S.turretYaw = (tid) => r.objects.get(tid)?.rotation?.yaw ?? null;
  S.tankState = (id) => r.objects.get(id)?.state ?? null;
  S.snap = () => {
    const p = player();
    const out = { at: Math.round(r.clock), phase: r.place.state?.race?.phase ?? null, turbo: p?.state?.turbo ?? null, speed: p ? +Math.hypot(p.velocity?.x ?? 0, p.velocity?.z ?? 0).toFixed(2) : null };
    out.tanks = tanks().map((o) => ({
      id: o.id, name: o.state?.racerName ?? null, bot: !!o.state?.bot,
      x: +o.feetPosition.x.toFixed(2), y: +o.feetPosition.y.toFixed(2), z: +o.feetPosition.z.toFixed(2),
      yaw: +(((o.rotation?.yaw ?? 0) % 360 + 360) % 360).toFixed(1),
      spd: +Math.hypot(o.velocity?.x ?? 0, o.velocity?.z ?? 0).toFixed(2),
      stun: Math.max(0, Math.round((o.state?.stunUntil ?? 0) - r.clock)),
      hitsTaken: o.state?.hitsTaken ?? 0, hitsLanded: o.state?.hitsLanded ?? 0,
      barrelYaw: S.barrelYaw(o.id + "/barrel"), turretYaw: S.turretYaw(o.id + "/turret"),
    }));
    out.shells = S.shells;
    return out;
  };
  // the rival straight ahead: nearest in the player's own frame, in front, within range
  S.target = (lockId) => {
    const p = player(); if (!p) return null;
    const yaw = ((p.rotation?.yaw ?? 0) * Math.PI) / 180;
    const fx = -Math.sin(yaw), fz = -Math.cos(yaw);
    let best = null;
    for (const o of tanks()) {
      if (o.id === p.id) continue;
      // once a target is locked, keep measuring THAT tank even when it spins off the nose: the question
      // is what a hit costs it, not whether it is still in front
      if (lockId && o.id !== lockId) continue;
      const dx = o.feetPosition.x - p.feetPosition.x, dz = o.feetPosition.z - p.feetPosition.z;
      const d = Math.hypot(dx, dz), ahead = (dx * fx + dz * fz) / (d || 1);
      if (!lockId && ahead < 0.35) continue;
      const lat = Math.abs(dx * fz - dz * fx);
      if (!best || d < best.d) best = { o, d, ahead, lat };
    }
    if (!best) return null;
    const scr = g.renderer.worldToScreen({ x: best.o.feetPosition.x, y: best.o.feetPosition.y + 1.2, z: best.o.feetPosition.z });
    return {
      id: best.o.id, name: best.o.state?.racerName ?? null, d: +best.d.toFixed(1), ahead: +best.ahead.toFixed(2),
      lat: +best.lat.toFixed(1),
      spd: +Math.hypot(best.o.velocity?.x ?? 0, best.o.velocity?.z ?? 0).toFixed(2),
      x: +best.o.feetPosition.x.toFixed(2), z: +best.o.feetPosition.z.toFixed(2),
      px: Math.round(scr.x * innerWidth), py: Math.round(scr.y * innerHeight), onScreen: scr.onScreen,
    };
  };
  // a 60 Hz tap. Keyed on the OBJECT, not its id: the runtime reuses ids, and a record keyed by id silently
  // splices one shell's track onto another's, which is how a shot that hits reads as one that missed.
  const seen = new Map();
  const tap = () => {
    const now = r.clock;
    for (const o of r.objects.values()) {
      if (!(o.tags ?? []).includes("shell")) continue;
      let rec = seen.get(o.id);
      if (!rec || rec.obj !== o) {
        rec = { id: o.id, obj: o, born: now, age: 0, from: o.state?.ownerId ?? null, dead: false, trail: [], v: o.state?.vel ? [+o.state.vel.x.toFixed(1), +o.state.vel.y.toFixed(1), +o.state.vel.z.toFixed(1)] : null };
        seen.set(o.id, rec); S.shells.push(rec);
      }
      rec.age = Math.round(now - rec.born);
      rec.p = [+o.feetPosition.x.toFixed(1), +o.feetPosition.y.toFixed(1), +o.feetPosition.z.toFixed(1)];
      if (!rec.trail.length || now - (rec.trail[rec.trail.length - 1]?.a ?? 0) > 80) rec.trail.push({ a: rec.age, p: rec.p.slice() });
    }
    while (S.shells.length > 24) S.shells.shift();
    requestAnimationFrame(tap);
  };
  requestAnimationFrame(tap);
  return true;
};

async function boot(page) {
  for (let i = 0; i < 120; i++) {
    const ok = await page.evaluate(() => !!window.__tankRally).catch(() => false);
    if (ok) break;
    await sleep(500);
  }
  const open = await page.evaluate(() => !!window.__tankRally?.runtime?.place?.players?.[0]?.state?.helpOpen).catch(() => false);
  if (open) { await page.keyboard.press("h"); await sleep(400); }
  await page.waitForFunction(() => !!window.__tankRally, null, { timeout: 60000 });
  await page.evaluate(INSTALL);
  await page.waitForFunction(() => window.__p16 && window.__p16.player(), null, { timeout: 30000 });
  // wait for the race to actually be green
  for (let i = 0; i < 120; i++) {
    const ph = await page.evaluate(() => window.__tankRally.runtime.place.state?.race?.phase ?? null);
    if (ph === "racing") return true;
    await sleep(500);
  }
  return false;
}

// Another agent editing the tree makes vite reload the page, which wipes window.__p16, puts the tank back on
// the grid and re-opens the how-to-play card (whose scrim eats the click). Every read goes through this, so a
// reload mid-measurement costs one restart rather than the whole run: the instrument goes back up, the card is
// closed and the keys we were holding are pressed again.
const HELD = new Set();
async function hold(page, key) { if (HELD.has(key)) return; HELD.add(key); await page.keyboard.down(key); }
async function release(page, key) { if (!HELD.delete(key)) return; await page.keyboard.up(key).catch(() => { }); }
async function closeCard(page) {
  const open = await page.evaluate(() => !!window.__tankRally?.runtime?.place?.players?.[0]?.state?.helpOpen).catch(() => false);
  if (open) { await page.keyboard.press("h"); await sleep(400); }
}
async function ev(page, fn, arg) {
  for (let i = 0; i < 60; i++) {
    const ok = await page.evaluate(() => !!window.__p16 && !!window.__p16.player()).catch(() => false);
    if (ok) return page.evaluate(fn, arg);
    await sleep(400);
    log("  (page reloaded — restarting the instrument)");
    await page.waitForFunction(() => !!window.__tankRally, null, { timeout: 60000 }).catch(() => { });
    await page.evaluate(INSTALL).catch(() => { });
    await closeCard(page);
    for (const k of [...HELD]) { await page.keyboard.down(k); }
    await page.waitForFunction(() => window.__tankRally?.runtime?.place?.state?.race?.phase === "racing", null, { timeout: 90000 }).catch(() => { });
  }
  throw new Error("the game page went away for good");
}

async function main() {
  const profile = mkdtempSync(join(tmpdir(), "tank-p16-"));
  const context = await chromium.launchPersistentContext(profile, {
    executablePath: CHROME, headless: !has("--headed"), viewport: { width: 1280, height: 720 },
    args: ["--enable-unsafe-swiftshader", "--ignore-gpu-blocklist", "--autoplay-policy=no-user-gesture-required", "--mute-audio", "--disable-background-timer-throttling"],
  });
  const page = context.pages()[0] ?? (await context.newPage());
  const logs = [];
  page.on("console", (m) => logs.push(`[${m.type()}] ${m.text()}`.slice(0, 300)));
  page.on("pageerror", (e) => logs.push(`[pageerror] ${(e.stack ?? e.message)}`.slice(0, 800)));
  const shot = async (n) => { const f = join(dir, `${n}.png`); await page.screenshot({ path: f }); log("shot", f); };

  await page.goto(url, { waitUntil: "domcontentloaded" });
  if (!await boot(page)) { log("FATAL: never reached the racing phase"); }
  log("booted, racing");

  if (only === "turbo") { await turbo(page, shot); }
  else if (only === "pose") { for (let a = 1; a <= 3; a++) { log(`pose attempt ${a}`); if (await pose(page, shot) !== false) break; } }
  else if (only === "setup") { for (let a = 1; a <= 4; a++) { log(`setup attempt ${a}`); const run = await setup(page, shot); if (run) { await report(page, { marks: run.marks, t: run.t }, { barrel: run.t.drum }); return; } } }
  else { await gun(page, shot); }

  writeFileSync(join(dir, `p16-console-${only}.log`), logs.join("\n"), "utf8");
  const errs = [...new Set(logs.filter((l) => /pageerror|\[error\]/i.test(l)))];
  if (errs.length) { log("--- errors ---"); for (const e of errs.slice(0, 10)) log(e); }
  await context.close();
  try { rmSync(profile, { recursive: true, force: true }); } catch { }
}

// ---- the acceptance test -------------------------------------------------------------------------
async function gun(page, shot) {
  // Another agent's edit reloads the page mid-measurement; the shot is the one thing here that cannot be
  // repeated inside a run, so start over rather than report half of it.
  for (let attempt = 1; attempt <= 4; attempt++) {
    const run = await gunOnce(page, shot);
    if (!run) { log(`  (attempt ${attempt} lost to a page reload — starting over)`); continue; }
    await report(page, run, run.g0);
    return;
  }
  log("could not hold a page still long enough to measure a shot");
}

async function gunOnce(page, shot) {
  // The acceptance test wants a rival 50-90 m up the road, and the field is quicker off the line than a
  // standing start: brake for a moment so the pack launches past, then wind it back on and let our 22 m/s
  // close the gap back to exactly that window.
  await hold(page, "s");
  await sleep(2600);
  await release(page, "s");
  await hold(page, "w");
  await sleep(800);
  if (has("--shots")) await shot("p16-01-driving");

  let t = null, found = false;
  for (let tries = 0; tries < 900; tries++) {
    const s = await ev(page, () => {
      const S = window.__p16, p = S.player();
      return { t: S.target(), self: +Math.hypot(p.velocity?.x ?? 0, p.velocity?.z ?? 0).toFixed(1) };
    });
    t = s.t;
    // A rival ahead and INSIDE the gun's 90 m — a shot at 160 m cannot land and is not a measurement. On a
    // circuit this twisty the nearest tank "in front" is often one on a different loop segment, hence the
    // distance and the bearing. Only the SPEED condition is ever relaxed, and only late.
    const ok = t && t.d > 45 && t.d < 88 && t.ahead > 0.6 && t.lat < 25 && t.onScreen;
    if (ok && (s.self > 19 && t.spd > 17)) { found = true; break; }
    if (tries % 90 === 0) log("  …", JSON.stringify(s));
    await sleep(100);
  }
  if (!found) { log("no window in 90 s — the last candidate was", JSON.stringify(t)); return null; }
  if (!t || !t.onScreen) { log("no usable target found", JSON.stringify(t)); return; }
  log("target:", JSON.stringify(t));
  const before = await ev(page, () => window.__p16.snap());
  if (has("--shots")) await shot("p16-02-before-click");

  // the barrel before the click, and the player's own pose
  const g0 = await ev(page, () => {
    const S = window.__p16, p = S.player();
    return { hullYaw: p.rotation?.yaw, barrelYaw: S.barrelYaw(p.id + "/barrel"), barrelLocal: S.obj(p.id + "/barrel")?.feetPosition ?? null, speed: +Math.hypot(p.velocity?.x ?? 0, p.velocity?.z ?? 0).toFixed(2), shells: S.shells.length };
  });
  log("barrel before click:", JSON.stringify(g0));

  // aim at the rival and shoot
  await page.mouse.move(t.px, t.py);
  await sleep(150);
  const aim = await ev(page, () => {
    const g = window.__tankRally, p = window.__p16.player();
    return {
      pointer: g.input?.pointer ?? null, px: window.__p16.target()?.px, py: window.__p16.target()?.py,
      cardOpen: !!g.runtime.place.players?.[0]?.state?.helpOpen, frozen: !!p.state?.frozen,
      selfSpeed: +Math.hypot(p.velocity?.x ?? 0, p.velocity?.z ?? 0).toFixed(2),
      reloadAt: p.state?.reloadAt ?? 0, pointerHitsCanvas: document.elementFromPoint(g.input?.pointer ? (g.input.pointer.x * 0.5 + 0.5) * innerWidth : 0, g.input?.pointer ? (-g.input.pointer.y * 0.5 + 0.5) * innerHeight : 0)?.id,
    };
  });
  log("aim:", JSON.stringify(aim));
  await page.mouse.down(); await sleep(40); await page.mouse.up();
  const gen0 = await ev(page, () => window.__p16.gen);
  const marks = [];
  for (let i = 0; i < 34; i++) {
    await sleep(110);
    const s = await ev(page, (id) => {
      const S = window.__p16, p = S.player(), tt = S.target(id);
      return {
        gen: S.gen,
        at: Math.round(window.__tankRally.runtime.clock),
        t: tt, barrelYaw: S.barrelYaw(p.id + "/barrel"), turretYaw: S.turretYaw(p.id + "/turret"),
        landed: p.state?.hitsLanded ?? 0, stun: tt ? Math.round((window.__p16.tankState(tt.id)?.stunUntil ?? 0) - window.__tankRally.runtime.clock) : null,
        selfSpeed: +Math.hypot(p.velocity?.x ?? 0, p.velocity?.z ?? 0).toFixed(2),
      };
    }, t.id);
    marks.push(s);
    if (s.gen !== gen0) { log("  (page reloaded mid-shot — discarding this run)"); return null; }
    if (i === 0) await shot("p16-03-just-fired");
    if (i === 3) await shot("p16-04-in-flight");
    if (i === 8) await shot("p16-05-after-1s");
    if (i === 15) await shot("p16-06-after-1.8s");
  }
  return { marks, t, gen0, g0 };
}

async function report(page, run, g0) {
  const { marks, t } = run;
  const after = await ev(page, () => window.__tankRally.runtime.place.state?.race?.standings?.map((s) => ({ pos: s.pos, name: s.name, prog: Math.round(s.prog ?? 0) })));
  await release(page, "w");

  const first = marks[0], at1500 = marks.find((m) => m.at - first.at >= 1500) ?? marks[marks.length - 1];
  const last = marks[marks.length - 1];
  const hit = marks.find((m) => m.landed > 0);
  log("\n=== THE ACCEPTANCE TEST ===");
  log("target at click      :", JSON.stringify(t));
  log("target 1.5 s after   :", JSON.stringify(at1500?.t));
  log(`  speed  ${t.spd} m/s  ->  ${at1500?.t?.spd} m/s     (must be < 12)`);
  log(`  gap    ${t.d} m    ->  ${at1500?.t?.d} m`);
  if (hit && at1500 && hit !== at1500) {
    // What the hit costs, with the gap taken out of it: how far the target actually covered between the hit
    // and a mark later, against how far it was doing before the shell arrived. This is the game's whole
    // combat economy — a hit that costs no metres is not a hit.
    const settled = marks.find((m) => m.at - hit.at >= (hit.stun ?? 1200) + 500) ?? last;
    for (const [label, m] of [["1.5 s after the click", at1500], ["once the spin-out is over", settled]]) {
      if (!m.t || m === hit) continue;
      const moved = Math.hypot(m.t.x - hit.t.x, m.t.z - hit.t.z);
      const secs = (m.at - hit.at) / 1000, would = t.spd * secs;
      log(`  hit landed ${hit.at - first.at} ms after the click, target at ${hit.t.spd} m/s`);
      log(`  by ${label} (${secs.toFixed(2)} s after the hit): it covered ${moved.toFixed(1)} m, unshot it would have covered ${would.toFixed(1)} m  ->  COST ${(would - moved).toFixed(1)} m`);
    }
  } else {
    log("  (no hit recorded in this run)");
  }
  log(`  stun still on the target at the 1.5 s mark: ${at1500?.stun} ms`);
  log("\n=== THE TRAVERSE ===");
  log("barrel yaw  before click :", g0.barrelYaw);
  log("barrel yaw  1 frame after:", first?.barrelYaw, " turret:", first?.turretYaw);
  log("barrel yaw  after shot   :", at1500?.barrelYaw, " turret:", at1500?.turretYaw);
  log("\n=== THE SHELL'S LIFE ===");
  const all = await ev(page, () => window.__p16.shells.map((s) => ({ id: s.id, from: s.from, born: Math.round(s.born), age: s.age, v: s.v, p: s.p, n: s.trail.length, first: s.trail[0]?.p, last: s.trail[s.trail.length - 1]?.p })));
  for (const sh of all) log("  shell", JSON.stringify(sh));
  log("\n=== HITS ===");
  for (const m of marks) log(`  t+${m.at - first.at}ms landed=${m.landed} targetSpd=${m.t?.spd} gap=${m.t?.d} stun=${m.stun}ms barrelYaw=${m.barrelYaw} turretYaw=${m.turretYaw} self=${m.selfSpeed}`);
  const tk = await ev(page, () => window.__p16.snap().tanks);
  for (const x of tk) log("  ", JSON.stringify(x));
  log("standings:", JSON.stringify(after));
}

// ---- the turbo meter ----------------------------------------------------------------------------
async function turbo(page, shot) {
  await hold(page, "w");
  await sleep(3000);
  const samples = [];
  await hold(page, "Shift");
  for (let i = 0; i < 40; i++) {
    await sleep(250);
    const s = await ev(page, () => {
      const p = window.__p16.player();
      return {
        turbo: p.state?.turbo, spd: +Math.hypot(p.velocity?.x ?? 0, p.velocity?.z ?? 0).toFixed(2),
        on: !!p.state?.turboOn, frozen: !!p.state?.frozen, stateSpeed: p.state?.speed,
        boostUntil: p.state?.boostUntil, item: p.state?.item, ctrl: p.controller, dbg: p.state?.turboDbg,
      };
    });
    samples.push({ t: (i + 1) * 0.25, ...s });
    if (i === 2) await shot("p16-t1-turbo-on");
  }
  log("=== TURBO, Shift held, 10 s ===");
  for (const s of samples) log(`  t+${s.t.toFixed(2)}s  turbo=${s.turbo} speed=${s.spd} on=${s.on} | ${JSON.stringify(s.dbg)}`);
  await release(page, "Shift");
  const refill = [];
  for (let i = 0; i < 40; i++) {
    await sleep(250);
    const s = await ev(page, () => {
      const p = window.__p16.player();
      return { turbo: p.state?.turbo, spd: +Math.hypot(p.velocity?.x ?? 0, p.velocity?.z ?? 0).toFixed(2), on: !!p.state?.turboOn };
    });
    refill.push({ t: (i + 1) * 0.25, ...s });
  }
  log("=== TURBO released, 10 s ===");
  for (const s of refill) log(`  t+${s.t.toFixed(2)}s  turbo=${s.turbo}  speed=${s.spd}  on=${s.on}`);
  await shot("p16-t2-after");
  await release(page, "Shift");
  await release(page, "w");
}

// The photograph: a rival OFF the nose, so the drum is visibly swung when the frame is taken. The money
// shot of this piece is not a tank with a gun pointing away from the camera; it is the gun laid on a target.
async function pose(page, shot) {
  // pre-flight: the how-to-play card's scrim eats the pointer and the click, and a tank left on the grid is
  // a tank the camera is looking at from a standstill. Neither is a fault of the game; both are a fault of
  // photographing it.
  await closeCard(page);
  await hold(page, "w");
  await sleep(1500);
  const st0 = await ev(page, () => {
    const g = window.__tankRally, p = window.__p16.player();
    return { card: !!g.runtime.place.players?.[0]?.state?.helpOpen, frozen: !!p.state?.frozen, ctrl: p.controller, spd: +Math.hypot(p.velocity?.x ?? 0, p.velocity?.z ?? 0).toFixed(1), phase: g.runtime.place.state?.race?.phase };
  });
  log("pre-flight:", JSON.stringify(st0));
  if (st0.card) { await page.keyboard.press("h"); await sleep(500); await hold(page, "w"); }
  // pin the page generation BEFORE hunting: a reload during the search leaves the target's screen position
  // pointing at empty road, and the gun dutifully aims at the horizon
  const gen0 = await ev(page, () => window.__p16.gen);
  let t = null;
  for (let tries = 0; tries < 600; tries++) {
    const s = await ev(page, () => {
      const S = window.__p16, p = S.player();
      const yaw = ((p.rotation?.yaw ?? 0) * Math.PI) / 180, fx = -Math.sin(yaw), fz = -Math.cos(yaw);
      let best = null;
      for (const o of S.tanks()) {
        if (o.id === p.id) continue;
        const dx = o.feetPosition.x - p.feetPosition.x, dz = o.feetPosition.z - p.feetPosition.z;
        const d = Math.hypot(dx, dz), ahead = (dx * fx + dz * fz) / (d || 1);
        const lat = dx * fz - dz * fx;                       // signed: + is to the hull's right
        if (ahead < 0.55 || Math.abs(lat) < 12 || Math.abs(lat) > 45 || d < 28 || d > 90) continue;
        if (!best || d < best.d) best = { o, d, lat, ahead };
      }
      if (!best) return { t: null };
      const g = window.__tankRally;
      const sc = g.renderer.worldToScreen({ x: best.o.feetPosition.x, y: best.o.feetPosition.y + 1.2, z: best.o.feetPosition.z });
      return { t: { id: best.o.id, name: best.o.state?.racerName, d: +best.d.toFixed(1), lat: +best.lat.toFixed(1), bearingDeg: +(-Math.atan2(best.lat, Math.sqrt(Math.max(0, best.d * best.d - best.lat * best.lat))) * 180 / Math.PI).toFixed(1), px: Math.round(sc.x * innerWidth), py: Math.round(sc.y * innerHeight), onScreen: sc.onScreen, spd: +Math.hypot(best.o.velocity?.x ?? 0, best.o.velocity?.z ?? 0).toFixed(1) } };
    });
    t = s.t;
    if (await ev(page, () => window.__p16.gen) !== gen0) { log("  (reloaded during the search)"); return false; }
    if (t && t.onScreen && t.spd > 14) break;
    await sleep(120);
  }
  if (!t || !t.onScreen) { log("pose: no off-axis target", JSON.stringify(t)); return false; }
  log("pose target:", JSON.stringify(t));
  // put the cursor on it and let the drum finish slewing before the shutter
  for (let i = 0; i < 5; i++) {
    await page.mouse.move(t.px, t.py);
    await sleep(240);
    const y = await ev(page, (id) => ({ gen: window.__p16.gen, yaw: window.__p16.barrelYaw(window.__p16.player().id + "/barrel"), ptr: window.__tankRally.input?.pointer ?? null, hits: (() => { const g = window.__tankRally, p = g.input?.pointer; if (!p) return "no-pointer"; const e = document.elementFromPoint((p.x * 0.5 + 0.5) * innerWidth, (-p.y * 0.5 + 0.5) * innerHeight); return e?.id ?? e?.className ?? "?"; })(), t: window.__p16.target(id) }), t.id);
    if (y.gen !== gen0) { log("  (page reloaded while posing — no photograph this run)"); return false; }
    log(`  cursor held, drum at ${y.yaw?.toFixed(1)} deg, pointer ${JSON.stringify(y.ptr)} on ${y.hits}`);
  }
  await shot("p16-10-gun-laid-on-target");
  const g0 = await ev(page, () => ({ barrel: window.__p16.barrelYaw(window.__p16.player().id + "/barrel"), turret: window.__p16.turretYaw(window.__p16.player().id + "/turret"), hull: window.__p16.player().rotation?.yaw }));
  log("at the shutter: barrel " + g0.barrel.toFixed(2) + " deg, turret " + g0.turret.toFixed(2) + " deg, hull " + g0.hull.toFixed(2) + " deg");
  await page.mouse.down(); await sleep(30); await page.mouse.up();
  await sleep(90); await shot("p16-11-muzzle-flash");
  await sleep(260); await shot("p16-12-shell-in-flight");
  await sleep(500); await shot("p16-13-target-hit");
  await sleep(900); await shot("p16-14-after");
  await release(page, "w");
  const s1 = await ev(page, (id) => window.__p16.target(id), t.id);
  log("target 1.8 s after the shot:", JSON.stringify(s1));
  return true;
}

// The acceptance test, set up rather than waited for. The critic's scenario is "70 m behind a rival at
// 20 m/s"; on a twisty circuit with six spread-out tanks that geometry happens whenever it happens, which
// makes the number intermittent and therefore useless. So the SCENARIO is written — the player is put on
// the road 60 m directly behind a moving rival, at 20 m/s, pointing at it — and then everything that
// decides the answer is the game's: the gun slews, the shell flies, the hull test runs, the hit lands.
async function setup(page, shot) {
  await hold(page, "w");
  await sleep(2500);
  const gen0 = await ev(page, () => window.__p16.gen);
  // 1. a rival, rolling, and a lane to sit in behind it
  const sc = await ev(page, () => {
    const S = window.__p16;
    const ts = S.tanks().filter((o) => o !== S.player());
    // the one going fastest is the one worth shooting at
    let best = null;
    for (const o of ts) { const sp = Math.hypot(o.velocity?.x ?? 0, o.velocity?.z ?? 0); if (!best || sp > best.sp) best = { o, sp }; }
    if (!best) return null;
    const b = best.o, v = b.velocity ?? { x: 0, y: 0, z: 0 };
    const yaw = ((b.rotation?.yaw ?? 0) * Math.PI) / 180, fx = -Math.sin(yaw), fz = -Math.cos(yaw);
    return { id: b.id, name: b.state?.racerName, sp: +best.sp.toFixed(1), yaw: b.rotation?.yaw, bx: b.feetPosition.x, by: b.feetPosition.y, bz: b.feetPosition.z, fx, fz, vx: v.x, vz: v.z };
  });
  if (!sc) { log("setup: no rival"); return null; }
  log("rival:", JSON.stringify(sc));
  // 2. the player, 60 m behind on the same heading at 20 m/s
  const D = 60, put = await ev(page, (c) => {
    const S = window.__p16, p = S.player();
    const back = { x: c.bx - c.fx * c.D, y: c.by, z: c.bz - c.fz * c.D };
    p.feetPosition = back;
    p.rotation = { yaw: c.yaw, pitch: 0, roll: 0 };
    p.velocity = { x: c.fx * 20, y: 0, z: c.fz * 20 };
    p.angularVelocity = { x: 0, y: 0, z: 0 };
    p.state.stunUntil = 0;
    return { at: back, d: Math.hypot(back.x - c.bx, back.z - c.bz) };
  }, { ...sc, D });
  log("placed the player:", JSON.stringify(put));
  // 3. let the camera settle on the new pose, then lay the gun on the rival and wait for the drum to finish
  await sleep(700);
  await hold(page, "w");
  let t = null;
  for (let i = 0; i < 60; i++) {
    t = await ev(page, (id) => {
      const S = window.__p16, o = S.obj(id);
      if (!o) return null;
      const sc2 = window.__tankRally.renderer.worldToScreen({ x: o.feetPosition.x, y: o.feetPosition.y + 1.2, z: o.feetPosition.z });
      return { id, d: +Math.hypot(o.feetPosition.x - S.player().feetPosition.x, o.feetPosition.z - S.player().feetPosition.z).toFixed(1), spd: +Math.hypot(o.velocity?.x ?? 0, o.velocity?.z ?? 0).toFixed(1), px: Math.round(sc2.x * innerWidth), py: Math.round(sc2.y * innerHeight), onScreen: sc2.onScreen, drum: S.barrelYaw(S.player().id + "/barrel") };
    }, sc.id);
    if (!t || !t.onScreen) { await sleep(200); continue; }
    await page.mouse.move(t.px, t.py);
    await sleep(260);
    t = await ev(page, (id) => ({ ...window.__p16.target(id), drum: window.__p16.barrelYaw(window.__p16.player().id + "/barrel") }), sc.id);
    if (t && Math.abs(t.drum) > 0.2) break;
  }
  log("gun laid:", JSON.stringify(t));
  if (!t) return null;
  const before = { d: t.d, spd: t.spd, drum: t.drum };
  if (has("--shots")) await shot("p16-30-laid-on");
  await page.mouse.down(); await sleep(30); await page.mouse.up();
  const gen1 = await ev(page, () => window.__p16.gen);
  const marks = [];
  for (let i = 0; i < 34; i++) {
    await sleep(110);
    const s = await ev(page, (id) => {
      const S = window.__p16, p = S.player(), tt = S.target(id);
      return {
        gen: S.gen, at: Math.round(window.__tankRally.runtime.clock), t: tt,
        drum: S.barrelYaw(p.id + "/barrel"), turret: S.turretYaw(p.id + "/turret"),
        landed: p.state?.hitsLanded ?? 0, stun: tt ? Math.round((S.tankState(id)?.stunUntil ?? 0) - window.__tankRally.runtime.clock) : null,
        self: +Math.hypot(p.velocity?.x ?? 0, p.velocity?.z ?? 0).toFixed(2),
      };
    }, sc.id);
    marks.push(s);
    if (i === 0) await shot("p16-31-fired");
    if (i === 4) await shot("p16-32-inflight");
    if (i === 14) await shot("p16-33-at-1.5s");
    if (i === 30) await shot("p16-34-settled");
  }
  await release(page, "w");
  if (await ev(page, () => window.__p16.gen) !== gen1) { log("  (reloaded — discarding)"); return null; }
  return { marks, t: before, id: sc.id, gen: gen1 };
}

main().catch((e) => { console.error("p16 failed:", e.stack ?? e.message); process.exit(1); });
