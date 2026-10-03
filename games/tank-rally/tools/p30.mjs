// p30.mjs — the defect-repair harness for P30.
//
// tools/play.mjs holds ONE key at a time, which cannot measure the two things this piece has to measure:
// a turbo burn (Shift + throttle) and a verge rescue (steer + throttle). This is the same headless
// Chrome in a throwaway profile, with a plan step that holds a SET of keys and a per-frame sampler of the
// player's tank that stamps runtime.clock (SIM milliseconds) beside performance.now() (WALL milliseconds)
// on every sample — because on this project the frame loop clamps dtMs to 50 ms, so sim time and wall
// time are not the same clock under a software rasteriser, and quoting one while measuring the other is
// how a number gets retracted.
//
//   node tools/p30.mjs --script tools/sessions/<file>.json
//
// Steps: {do:"wait",ms} {do:"down",keys:[..]} {do:"up",keys:[..]} {do:"hold",keys:[..],ms}
//         {do:"tap",key} {do:"shot",name} {do:"eval",js} {do:"probe"}
//         {do:"sample",on:true|false,clear:true}

import { chromium } from "playwright-core";
import { mkdirSync, writeFileSync, readFileSync, rmSync, mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const CHROME = process.env.CHROME_PATH || "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe";
const argv = process.argv.slice(2);
const flag = (n) => { const i = argv.indexOf(n); return i >= 0 ? argv[i + 1] : null; };
const has = (n) => argv.includes(n);
const url = flag("--url") ?? "http://localhost:5173/";
const dir = resolve(ROOT, flag("--dir") ?? ".shots/p30");
mkdirSync(dir, { recursive: true });

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// Per-frame record of the player's tank. SIM = runtime.clock (ms the simulation has actually advanced);
// WALL = performance.now(). state.turbo is the HUD's own number, quantised to 1/50 and written at 5 Hz.
const sampler = (want) => `(function () {
  const g = window.__tankRally.runtime;
  window.__P30 = window.__P30 || {};
  window.__P30.on = ${want};
  if (window.__P30.raf) { cancelAnimationFrame(window.__P30.raf); window.__P30.raf = null; }
  if (!${want}) return 'sampler off, n=' + (window.__P30.s || []).length;
  const gy = (x, z) => { const h = g.place.terrain?.heightAt?.(x, z); return Number.isFinite(h) ? h : null; };
  const loop = () => {
    if (!window.__P30.on) { window.__P30.raf = null; return; }
    const id = g.place.players?.[0]?.state?.tankId;
    const o = id ? g.getObject(id) : null;
    if (o) {
      const race = g.place.state.race ?? {};
      const me = (race.standings ?? []).find((x) => x.id === id);
      const f = o.feetPosition;
      // every ? box the player's tank actually took: the item it was given, the band the drawer read, and
      // whether the slot was already full (then no roll happened at all)
      const cur = o.state.item ?? null;
      const last = window.__P30.lastItem;
      if (cur && cur !== last) {
        const f2 = (me?.pos - 1) / Math.max(1, (race.standings?.length ?? 2) - 1);
        const band = me?.pos === 1 ? "leader" : f2 < 0.34 ? "front" : f2 < 0.67 ? "mid" : "back";
        window.__P30.items ??= [];
        window.__P30.items.push({ sim: Math.round(g.clock), item: cur, pos: me?.pos ?? null, band, lap: me?.lap ?? null });
      }
      window.__P30.lastItem = cur;
      let lat = null, ahead = null, gY = null, grounded = null;
      try {
        const RT = window.__RT, TER = window.__TER, V = window.__V, PHY = window.__PHY, T = window.__T;
        if (RT) { const n = RT.nearestOnTrack(f); lat = +n.d.toFixed(2); }
        if (TER && RT) { const n = RT.nearestOnTrack(f);
          const y0 = TER.heightAt({ x: f.x, z: f.z });
          const y1 = TER.heightAt({ x: f.x + n.tx * 4, z: f.z + n.tz * 4 });
          if (Number.isFinite(y0) && Number.isFinite(y1)) { gY = +y0.toFixed(2); ahead = +((y1 - y0) / 4).toFixed(3); } }
        if (RT && V && PHY && T) {   // the tank's own six belt rays, counted exactly as scripts/tank.js counts them
          const up = V.rotate(o.rotation, { x: 0, y: 1, z: 0 }); let c = 0;
          for (const [cx, cz] of T.contacts) {
            const origin = V.add(f, V.rotate(o.rotation, { x: cx, y: T.rayH, z: cz }));
            const hit = PHY.raycast(g, origin, { x: -up.x, y: -up.y, z: -up.z }, { distance: T.rest + 0.25, terrain: true, bodies: "none" });
            if (hit && hit.distance < T.rest) c++;
          }
          grounded = c;
        }
      } catch {}
      window.__P30.s.push({
        sim: +g.clock.toFixed(0), wall: +performance.now().toFixed(0),
        v: +(o.state.turbo ?? 0), on: !!o.state.turboOn,
        x: +f.x.toFixed(2), y: +f.y.toFixed(2), z: +f.z.toFixed(2), gy: gY, slope: ahead, lat, grounded,
        yaw: +((o.rotation?.yaw ?? 0) % 360).toFixed(1),
        spd: +Math.hypot(o.velocity?.x ?? 0, o.velocity?.z ?? 0).toFixed(2),
        vy: +(o.velocity?.y ?? 0).toFixed(2),
        stun: Math.max(0, Math.round((o.state.stunUntil ?? 0) - g.clock)),
        boost: Math.max(0, Math.round((o.state.boostUntil ?? 0) - g.clock)),
        item: o.state.item ?? null, lap: me?.lap ?? null, pos: me?.pos ?? null,
        phase: race.phase ?? null, frozen: !!o.state.frozen,
        resc: o.state.rescues ?? 0, unst: o.state.unsticks ?? 0, gl: o.state.glances ?? 0, pins: o.state.pins ?? 0,
      });
    }
    window.__P30.raf = requestAnimationFrame(loop);
  };
  window.__P30.raf = requestAnimationFrame(loop);
  return 'sampler on';
})()`;

// Put the player's hull on the racing line at a chosen spot, facing along the road, at a chosen speed.
// Every verge measurement in this piece starts from here so the run is the same twice.
const rig = (cfg) => `(async () => {
  const cfg = ${JSON.stringify(cfg)};
  const g = window.__tankRally.runtime;
  const t = await import('/runtime/loader/tree.js');
  window.__RT = await t.loadModule('scripts/lib/race-track.js');
  window.__TER = await t.loadModule('scripts/terrain.js');
  window.__V = await import('/runtime/builtins/vec3.js');
  window.__PHY = await import('/runtime/builtins/physics.js');
  window.__T = (await t.loadModule('scripts/lib/data/tank.yml')).default;
  const TRACK = (await t.loadModule('scripts/lib/data/track.yml')).default;
  const P = TRACK.points, n = P.length, i = ((cfg.seg % n) + n) % n;
  const a = P[i], b = P[(i + 1) % n], dx = b[0] - a[0], dz = b[1] - a[1], L = Math.hypot(dx, dz);
  const tx = dx / L, tz = dz / L, cx = a[0] + dx * cfg.t, cz = a[1] + dz * cfg.t;
  const rx = -tz, rz = tx, lat = cfg.lat ?? 0;
  const x = cx + rx * lat, z = cz + rz * lat;
  const id = g.place.players[0]?.state?.tankId, o = id ? g.getObject(id) : null;
  if (!o) return 'no player tank';
  const gy = g.place.terrain?.heightAt?.(x, z);
  o.feetPosition = { x, y: (Number.isFinite(gy) ? gy : 0) + 0.9, z };
  o.rotation = { yaw: (Math.atan2(-tx, -tz) * 180) / Math.PI + (cfg.yawOffset ?? 0), pitch: 0, roll: 0 };
  o.velocity = { x: tx * (cfg.speed ?? 0), y: 0, z: tz * (cfg.speed ?? 0) };
  try { o.angularVelocity = { x: 0, y: 0, z: 0 }; } catch {}
  const s = o.state;
  s.frozen = false; s.stunUntil = 0; s.boostUntil = 0; s.shieldUntil = 0;
  s.rescues = 0; s.unsticks = 0; s.glances = 0; s.pins = 0; s.item = null;
  const nd = window.__RT.nearestOnTrack(o.feetPosition);
  return { seg: i, at: [+x.toFixed(2), +z.toFixed(2)], latFromCentreline: +nd.d.toFixed(2), headingDeg: +o.rotation.yaw.toFixed(1), roadHalf: TRACK.width / 2 };
})()`;

async function main() {
  const [w, h] = (flag("--viewport") ?? "1280x720").split("x").map(Number);
  const profile = mkdtempSync(join(tmpdir(), "tank-rally-p30-"));
  const context = await chromium.launchPersistentContext(profile, {
    executablePath: CHROME, headless: !has("--headed"), viewport: { width: w, height: h },
    args: ["--enable-unsafe-swiftshader", "--ignore-gpu-blocklist", "--autoplay-policy=no-user-gesture-required",
      "--mute-audio", "--disable-background-timer-throttling"],
  });
  const page = context.pages()[0] ?? (await context.newPage());
  const logs = [];
  page.on("console", (m) => logs.push(`[${m.type()}] ${m.text()}`.slice(0, 400)));
  page.on("pageerror", (e) => logs.push(`[pageerror] ${e.stack ?? e.message}`.slice(0, 900)));
  page.on("requestfailed", (r) => logs.push(`[requestfailed] ${r.url()} ${r.failure()?.errorText ?? ""}`.slice(0, 300)));
  page.on("response", (r) => { if (r.status() >= 400) logs.push(`[http ${r.status()}] ${r.url()}`.slice(0, 300)); });

  const shot = async (name) => { const f = join(dir, `${name}.png`); await page.screenshot({ path: f }); console.log(`shot ${f}`); };
  const plan = JSON.parse(readFileSync(resolve(ROOT, flag("--script")), "utf8"));

  const act = async (s) => {
    const k = s.do;
    if (k === "wait") await sleep(s.ms ?? 1000);
    else if (k === "down") { for (const key of s.keys) await page.keyboard.down(key); console.log(`down ${s.keys.join("+")}`); }
    else if (k === "up") { for (const key of s.keys) await page.keyboard.up(key); console.log(`up ${s.keys.join("+")}`); }
    else if (k === "hold") { for (const key of s.keys) await page.keyboard.down(key); await sleep(s.ms ?? 1000); for (const key of s.keys) await page.keyboard.up(key); console.log(`held ${s.keys.join("+")} ${s.ms}ms`); }
    else if (k === "tap") { await page.keyboard.press(s.key); console.log(`tap ${s.key}`); }
    else if (k === "shot") await shot(s.name);
    else if (k === "rig") console.log("rig:", JSON.stringify(await page.evaluate(rig(s))));
    else if (k === "eval") console.log("eval:", JSON.stringify(await page.evaluate(s.js)));
    else if (k === "sample") {
      if (s.clear) await page.evaluate(`window.__P30 = window.__P30 || {}; window.__P30.s = []; 1`);
      console.log("sample:", await page.evaluate(sampler(s.on !== false)));
    } else if (k === "probe") {
      console.log("probe:", JSON.stringify(await page.evaluate(`(() => { const g = window.__tankRally.runtime, race = g.place.state.race ?? {};
        return { clockMs: Math.round(g.clock), phase: race.phase, raceNo: race.raceNo, winner: race.winner,
          finishAt: race.finishAt, resultsAt: race.resultsAt,
          me: (race.standings ?? []).find((x) => x.id === g.place.players?.[0]?.state?.tankId) ?? null,
          standings: (race.standings ?? []).map((x) => ({ pos: x.pos, name: x.name, lap: x.lap, fin: x.finishedAt != null, prog: x.prog })) }; })()`)));
    }
  };

  await page.goto(url, { waitUntil: "domcontentloaded" });
  let booted = false;
  for (let i = 0; i < 90; i++) { if (await page.evaluate(() => !!window.__tankRally).catch(() => false)) { booted = true; break; } await sleep(500); }
  if (!booted) { console.log("WARNING: never booted"); }
  // the how-to-play card opens on a first visit and the referee waits for it, exactly as in play.mjs
  if (!has("--keep-help")) {
    const open = await page.evaluate(() => {
      const g = window.__tankRally;
      const p = g?.runtime?.place?.players?.[0];
      let body = null; for (const o of g?.runtime?.objects?.values?.() ?? []) if ((o.tags ?? []).includes("player")) { body = o; break; }
      return !!(p?.state?.helpOpen ?? body?.state?.helpOpen);
    }).catch(() => false);
    if (open) { await page.keyboard.press("h"); await sleep(300); }
  }
  await page.waitForTimeout(Number(flag("--settle") ?? 3000));

  let reloads = 0;
  page.on("load", () => { if (booted) reloads++; });
  const MAX = has("--no-retry") ? 0 : 3;
  for (let attempt = 0; ; attempt++) {
    const before = reloads;
    let broke = false;
    for (const s of plan) {
      await act(s);
      if (reloads > before) { console.log(`reload ${reloads}: another agent saved — re-running from the top`); broke = true; break; }
    }
    if (!broke || attempt >= MAX) break;
    await page.waitForTimeout(4000);
    await page.evaluate(`(() => { const p = window.__tankRally?.runtime?.place?.players?.[0]; return !!(p?.state?.helpOpen); })()`)
      .then((open) => open ? page.keyboard.press("h") : null).catch(() => {});
    await page.waitForTimeout(Number(flag("--settle") ?? 3000));
  }
  if (reloads) console.log(`NOTE: the page reloaded ${reloads} time(s)`);

  const errs = [...new Set(logs.filter((l) => /pageerror|\[error\]|http [45]\d\d|requestfailed/i.test(l)))];
  console.log(`--- ${errs.length} distinct error/network line(s) ---`);
  for (const e of errs.slice(0, 25)) console.log(e);
  const rt = [...new Set(logs.filter((l) => /\[tank-rally\]/.test(l)))];
  if (rt.length) { console.log(`--- ${rt.length} runtime log line(s) ---`); for (const l of rt.slice(0, 20)) console.log(l.slice(0, 260)); }
  writeFileSync(join(dir, "console.log"), logs.join("\n"), "utf8");
  await context.close();
  try { rmSync(profile, { recursive: true, force: true }); } catch {}
}
main().catch((e) => { console.error("harness failed:", e.message); process.exit(1); });
