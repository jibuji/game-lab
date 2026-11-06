// tc9-fire.mjs — where does a fired shell actually spawn?
// Reads BOTH coordinate spaces that #17 mixed up:
//   raw    = runtime.objects.get(id).feetPosition   → hull-local on the barrel child
//   handle = runtime.getObject(id).feetPosition     → worldFeet (what bore() reads)
// Then intercepts spawn so the shell's authored tip is captured before it flies.
// Predicts master's formula (handle feet + bore) vs PR #21's double compose.
//
//   CHROME_PATH=google-chrome node tools/sessions/tc9-fire.mjs
import { chromium } from "playwright-core";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..", "..");
const CHROME = process.env.CHROME_PATH
  || (process.platform === "win32"
    ? "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe"
    : "google-chrome");
const DIR = resolve(ROOT, ".shots", "tc9");
const URL = process.env.GAME_URL || "http://localhost:5173/";
mkdirSync(DIR, { recursive: true });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const log = (...a) => console.log(new Date().toISOString().slice(11, 19), ...a);

const BARREL_LEN = 3.5;

const READ = `(() => {
  const g = window.__tankRally;
  if (!g) return { booted: false };
  const r = g.runtime, race = r.place.state?.race ?? null;
  const myId = r.place.players?.[0]?.state?.tankId ?? null;
  const meRaw = myId != null ? r.objects.get(myId) : null;
  const meH = myId != null ? r.getObject(myId) : null;
  const barrelRaw = myId != null ? r.objects.get(myId + "/barrel") : null;
  const barrelH = myId != null ? r.getObject(myId + "/barrel") : null;
  const p3 = (p) => p ? { x: +p.x.toFixed(3), y: +p.y.toFixed(3), z: +p.z.toFixed(3) } : null;
  const rot = (o) => o ? { pitch: +(o.rotation?.pitch ?? 0).toFixed(2), yaw: +((o.rotation?.yaw ?? 0) % 360).toFixed(2), roll: +(o.rotation?.roll ?? 0).toFixed(2) } : null;
  const D2R = Math.PI / 180;
  const rotate = (r0, v) => {
    const yaw = r0?.yaw ?? 0, pitch = r0?.pitch ?? 0, roll = r0?.roll ?? 0;
    const cy = Math.cos(yaw * D2R), sy = Math.sin(yaw * D2R);
    let x = v.x * cy + v.z * sy, z = -v.x * sy + v.z * cy, y = v.y;
    if (pitch) { const cp = Math.cos(pitch * D2R), sp = Math.sin(pitch * D2R); const y2 = y * cp - z * sp; z = y * sp + z * cp; y = y2; }
    if (roll) { const cr = Math.cos(roll * D2R), sr = Math.sin(roll * D2R); const x2 = x * cr - y * sr; y = x * sr + y * cr; x = x2; }
    return { x, y, z };
  };
  const add = (a, b) => ({ x: a.x + b.x, y: a.y + b.y, z: a.z + b.z });
  const hypot = (a, b) => Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);
  let pred = null;
  if (meH && barrelH) {
    const dir = rotate(barrelH.rotation, { x: 0, y: 0, z: -1 });
    const masterAt = barrelH.feetPosition;
    const pr21At = add(meH.feetPosition, rotate(meH.rotation, barrelH.feetPosition));
    const masterTip = add(masterAt, { x: dir.x * ${BARREL_LEN}, y: dir.y * ${BARREL_LEN}, z: dir.z * ${BARREL_LEN} });
    const pr21Tip = add(pr21At, { x: dir.x * ${BARREL_LEN}, y: dir.y * ${BARREL_LEN}, z: dir.z * ${BARREL_LEN} });
    pred = { dir: p3(dir), masterTip: p3(masterTip), pr21Tip: p3(pr21Tip), dTips: +hypot(masterTip, pr21Tip).toFixed(2) };
  }
  const spawned = (window.__tc9spawned ?? []).map((s) => ({
    id: s.id, tags: s.tags, ownerId: s.ownerId, tip: p3(s.tip), at: s.at,
  }));
  return {
    booted: true, phase: race?.phase ?? null, now: Math.round(r.clock),
    meRaw: meRaw ? { id: meRaw.id, feet: p3(meRaw.feetPosition), rot: rot(meRaw), shots: meRaw.state?.shotsFired ?? 0 } : null,
    meH: meH ? { id: meH.id, feet: p3(meH.feetPosition), rot: rot(meH) } : null,
    barrelRaw: barrelRaw ? { id: barrelRaw.id, feet: p3(barrelRaw.feetPosition), rot: rot(barrelRaw), visible: barrelRaw.visible !== false } : null,
    barrelH: barrelH ? { id: barrelH.id, feet: p3(barrelH.feetPosition), rot: rot(barrelH) } : null,
    pred, spawned,
  };
})()`;

const INSTALL_SPAWN = `(() => {
  const g = window.__tankRally; if (!g || window.__tc9spawnedHook) return false;
  const r = g.runtime;
  window.__tc9spawned = [];
  const orig = r.spawn.bind(r);
  r.spawn = (a, b) => {
    const spec = typeof a === "string" ? (b ?? {}) : (a ?? {});
    const id = orig(a, b);
    if ((spec.tags ?? []).includes("shell")) {
      window.__tc9spawned.push({
        id, tags: spec.tags, ownerId: spec.state?.ownerId ?? null,
        tip: spec.feetPosition ? { ...spec.feetPosition } : null, at: r.clock,
      });
    }
    return id;
  };
  window.__tc9spawnedHook = true;
  return true;
})()`;

async function main() {
  const profile = mkdtempSync(join(tmpdir(), "tank-rally-tc9-"));
  const context = await chromium.launchPersistentContext(profile, {
    executablePath: CHROME, headless: true, viewport: { width: 1280, height: 720 },
    args: ["--enable-unsafe-swiftshader", "--ignore-gpu-blocklist", "--autoplay-policy=no-user-gesture-required",
      "--mute-audio", "--disable-background-timer-throttling"],
  });
  const page = context.pages()[0] ?? (await context.newPage());
  const logs = [];
  page.on("console", (m) => logs.push(`[${m.type()}] ${m.text()}`.slice(0, 300)));
  page.on("pageerror", (e) => logs.push(`[pageerror] ${e.message}`.slice(0, 400)));
  const read = async () => { try { return await page.evaluate(READ); } catch { return { booted: false }; } };

  const SETUP = `(() => {
    const g = window.__tankRally; if (!g) return { ok: false };
    const r = g.runtime;
    for (const p of r.place.players ?? []) p.state.helpOpen = false;
    for (const o of r.objects.values()) {
      if ((o.tags ?? []).includes("player")) o.state.helpOpen = false;
    }
    const race = r.place.state.race ?? (r.place.state.race = {});
    race.phase = "racing";
    race.helpPaused = false;
    const myId = r.place.players?.[0]?.state?.tankId;
    const me = myId != null ? r.objects.get(myId) : null;
    if (me) {
      me.state.frozen = false;
      me.state.gridPark = false;
      // the live numbers from the #17 write-up: hull far down the start straight
      me.feetPosition = { x: 5.5, y: 4.96, z: -84 };
      me.rotation = { ...(me.rotation ?? {}), yaw: 0, pitch: 0, roll: 0 };
      me.velocity = { x: 0, y: 0, z: 0 };
    }
    return { ok: true, id: myId, z: me?.feetPosition?.z };
  })()`;
  const FIRE = `(() => {
    const g = window.__tankRally; if (!g) return Promise.resolve({ ok: false });
    const r = g.runtime;
    const myId = r.place.players?.[0]?.state?.tankId;
    const me = myId != null ? r.objects.get(myId) : null;
    if (!me) return Promise.resolve({ ok: false, reason: "no hull" });
    me.state.frozen = false;
    me.state.stunUntil = 0;
    return Promise.resolve(me.ready).then(() => {
      if (me.hooks == null) r.resolveHooks(me);
      return Promise.resolve(me.hooksReady);
    }).then(() => {
      const mods = r.hooksOf(me) ?? [];
      const names = mods.flatMap((m) => Object.keys(m || {}).filter((k) => typeof m[k] === "function"));
      r.callHook(me, "onInput", { pressed: { fire: true }, axes: {}, held: {} });
      return {
        ok: true, shots: me.state?.shotsFired ?? 0, frozen: !!me.state.frozen,
        hooks: names, clock: r.clock, barrel: !!r.objects.get(myId + "/barrel"),
      };
    });
  })()`;

  await page.goto(URL, { waitUntil: "domcontentloaded" });
  let st = null, t0 = Date.now();
  while (Date.now() - t0 < 120000) { st = await read(); if (st?.booted) break; await sleep(1000); }
  if (!st?.booted) { log("NEVER BOOTED"); return end({ ok: false, reason: "never booted" }); }
  await page.evaluate(INSTALL_SPAWN);
  t0 = Date.now();
  while (Date.now() - t0 < 60000) {
    st = await read();
    if (st?.barrelRaw && st?.meRaw) break;
    await sleep(400);
  }
  if (!st?.barrelRaw) { log("NO BARREL"); return end({ ok: false, reason: "no barrel child" }); }
  const setup = await page.evaluate(SETUP);
  log(`setup ${JSON.stringify(setup)}`);
  await sleep(400);

  const pre = await read();
  log(`pre hull raw=${JSON.stringify(pre.meRaw?.feet)} handle=${JSON.stringify(pre.meH?.feet)} yaw=${pre.meH?.rot?.yaw}`);
  log(`pre barrel RAW (local storage)=${JSON.stringify(pre.barrelRaw?.feet)}`);
  log(`pre barrel HANDLE (worldFeet)=${JSON.stringify(pre.barrelH?.feet)}`);
  log(`pred masterTip=${JSON.stringify(pre.pred?.masterTip)} pr21Tip=${JSON.stringify(pre.pred?.pr21Tip)} dTips=${pre.pred?.dTips}m`);

  const fired = await page.evaluate(FIRE);
  log(`fire ${JSON.stringify(fired)}`);
  await sleep(50);
  const post = await read();
  const mine = (post.spawned ?? []).filter((s) => s.ownerId === post.meRaw?.id);
  const shell = mine[mine.length - 1] ?? post.spawned[post.spawned.length - 1] ?? null;
  log(`post shots=${post.meRaw?.shots} spawned=${post.spawned.length} mine=${mine.length}`);
  if (shell?.tip && post.pred) {
    const dMaster = Math.hypot(shell.tip.x - post.pred.masterTip.x, shell.tip.y - post.pred.masterTip.y, shell.tip.z - post.pred.masterTip.z);
    const dPr21 = Math.hypot(shell.tip.x - post.pred.pr21Tip.x, shell.tip.y - post.pred.pr21Tip.y, shell.tip.z - post.pred.pr21Tip.z);
    const dHull = Math.hypot(shell.tip.x - post.meH.feet.x, shell.tip.z - post.meH.feet.z);
    const dOrigin = Math.hypot(shell.tip.x, shell.tip.z);
    log(`shell tip=${JSON.stringify(shell.tip)} dMaster=${dMaster.toFixed(3)}m dPr21=${dPr21.toFixed(2)}m dHull=${dHull.toFixed(2)}m dOrigin=${dOrigin.toFixed(1)}m`);
    post.match = { dMaster, dPr21, dHull, dOrigin, winner: dMaster < dPr21 ? "master" : "pr21" };
  } else {
    log("no owned shell tip captured");
  }

  return end({ ok: true, pre, post });

  async function end(out) {
    writeFileSync(join(DIR, "reads.json"), JSON.stringify(out, null, 1));
    const errs = logs.filter((l) => /pageerror|\[error\]/i.test(l));
    if (errs.length) log(`ERRORS:\n` + [...new Set(errs)].slice(0, 6).join("\n"));
    await context.close();
    try { rmSync(profile, { recursive: true, force: true }); } catch { }
    log("done");
    if (!out.ok) process.exit(2);
    if (!out.post?.match) {
      log("FAIL: no shell tip captured");
      process.exit(1);
    }
    if (out.post.match.winner !== "master") {
      log("FAIL: spawn matched PR #21 double-compose, not master handle path");
      process.exit(1);
    }
    if (out.post.match.dMaster > 0.5) {
      log("FAIL: spawn was not at master's predicted world muzzle");
      process.exit(1);
    }
  }
}

main().catch((e) => { console.error("driver failed:", e); process.exit(1); });
