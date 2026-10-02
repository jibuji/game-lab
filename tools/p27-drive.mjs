// p27-drive.mjs — drive the real tank around the real circuit with a crude autopilot, and measure what a
// rescue costs in seconds of lap time and metres of ground.
//
//   node tools/p27-drive.mjs --out .shots/p27/cost-before --tag before
//
// One timed stretch of the circuit, run twice from the same start pose:
//   clean   — the autopilot drives the start straight into the north-east run, untouched
//   rescue  — the same, but at 45% of the stretch the hull is lifted `shove` metres off the centreline and
//             the driver lets go. The referee finds it, snaps it back, and the autopilot drives on.
//
// The cost of the rescue is then:
//   metres  — how much track the snap gave back: the arc from where the hull stood at the snap to where the
//             snap put it. Negative means the referee moved it FORWARD.
//   seconds — the time a clean run needs to cover that ground back, plus the time the hull spends below the
//             speed it was doing before it went off (a snap hands the hull back at `exitSpeed`, not at 22).
// Both are measured off ctx.now() (milliseconds) and the track's own geometry, and both are printed.

import { chromium } from "playwright-core";
import { mkdirSync, writeFileSync, rmSync, mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const CHROME = process.env.CHROME_PATH || "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe";
const argv = process.argv.slice(2);
const flag = (n, d) => { const i = argv.indexOf(n); return i >= 0 ? argv[i + 1] : d; };
const has = (n) => argv.includes(n);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const URL_ = flag("--url", "http://localhost:5173/");
const OUT = resolve(ROOT, flag("--out", ".shots/p27/drive"));
mkdirSync(OUT, { recursive: true });
const TAG = flag("--tag", "run");
const TARGET = Number(flag("--prog", 210));
const SHOVE = Number(flag("--shove", 24));

const HELPERS = `(async () => {
  const r = window.__tankRally.runtime;
  const RT = await import("/scripts/lib/race-track.js");
  window.__p27 = {
    me() { return r.objects.get(r.place.players[0].state.tankId); },
    read() {
      const t = this.me(); if (!t) return null;
      const f = t.feetPosition, pr = RT.trackProgress(f);
      return {
        clock: r.clock, x: f.x, y: f.y, z: f.z,
        speed: Math.hypot(t.velocity?.x ?? 0, t.velocity?.z ?? 0),
        d: pr.d, arc: RT.lapArc(pr.s), tx: pr.tx, tz: pr.tz, cx: pr.px, cz: pr.pz, on: pr.on,
        yaw: t.rotation?.yaw ?? 0, rescues: t.state.rescues ?? 0, resets: t.state.resets ?? 0,
        frozen: !!t.state.frozen,
      };
    },
    place(x, z, yaw, v) {
      const t = this.me();
      t.feetPosition = { x, y: r._terrainApi.heightAt(x, z) + 0.6, z };
      t.rotation = { yaw, pitch: 0, roll: 0 };
      t.velocity = { x: -Math.sin(yaw * Math.PI / 180) * v, y: 0, z: -Math.cos(yaw * Math.PI / 180) * v };
      t.angularVelocity = { x: 0, y: 0, z: 0 }; t.state.stunUntil = 0;
      return { x, z, yaw };
    },
    shove(dm) {
      const t = this.me(), pr = RT.trackProgress(t.feetPosition);
      const x = pr.px - pr.tz * dm, z = pr.pz + pr.tx * dm;
      t.feetPosition = { x, y: r._terrainApi.heightAt(x, z) + 0.6, z };
      t.velocity = { x: 0, y: 0, z: 0 }; t.angularVelocity = { x: 0, y: 0, z: 0 }; t.state.stunUntil = 0;
      return { x: +x.toFixed(1), z: +z.toFixed(1), d: +pr.d.toFixed(1) };
    },
  };
  return "ok";
})()`;

async function drive(page, { mode }) {
  // the timed stretch starts 30 m short of the line, on the start straight, facing the line at 18 m/s
  await page.evaluate(() => window.__p27.place(0, 30, 0, 18));
  await sleep(600);
  const p0 = await page.evaluate(() => window.__p27.read());
  const arc0 = p0.arc, endArc = arc0 + TARGET;
  let arc = p0.arc, held = new Set(), shoved = null, snap = null, regained = null, recLog = [];
  let v0 = 0, arcAtCrash = 0, waiting = false, rescuesSeen = 0;
  const set = async (k, want) => {
    if (want && !held.has(k)) { await page.keyboard.down(k); held.add(k); }
    else if (!want && held.has(k)) { await page.keyboard.up(k); held.delete(k); }
  };
  const up = async () => { for (const k of [...held]) await set(k, false); };

  for (let i = 0; i < 1600; i++) {
    const s = await page.evaluate(() => window.__p27.read()).catch((e) => { throw new Error("PAGE RELOADED: " + e.message); });
    if (!s) break;
    arc = s.arc;                                            // lapArc is 0 at the line; the stretch never wraps
    if (s.rescues > rescuesSeen) { rescuesSeen = s.rescues; recLog.push({ event: "rescue", clock: s.clock, arc: +s.arc.toFixed(1), d: +s.d.toFixed(1), speed: +s.speed.toFixed(1), rescues: s.rescues }); }
    if (snap && !regained && s.speed >= v0) regained = s.clock;
    if (arc >= endArc) break;

    if (waiting) {                                           // stranded: hands off until the referee fires
      await up();
      if (snap) { waiting = false; continue; }
      if (recLog.some((e) => e.event === "rescue" && e.clock > shoved.clock)) {
        const r = recLog.filter((e) => e.event === "rescue").at(-1);
        const now = s;
        snap = { ...r, arcAtCrash, metres: +(r.arc - arcAtCrash).toFixed(1) };
        console.log(`  RESCUE at arc ${r.arc.toFixed(1)} (${snap.metres >= 0 ? "+" : ""}${snap.metres} m vs the crash point) at ${now.speed.toFixed(1)} m/s`);
      }
      await sleep(45);
      continue;
    }
    const la = 14, aimX = s.cx + s.tx * la, aimZ = s.cz + s.tz * la;
    const want = (Math.atan2(-(aimX - s.x), -(aimZ - s.z)) * 180) / Math.PI;
    const err = ((want - s.yaw + 540) % 360) - 180;
    await set("w", s.speed < 22 && Math.abs(err) < 45);
    await set("a", err > 2.5);
    await set("d", err < -2.5);

    if (mode === "rescue" && !shoved && arc - arc0 >= TARGET * 0.45) {
      v0 = s.speed; arcAtCrash = arc;
      await up();
      shoved = await page.evaluate((dm) => window.__p27.shove(dm), SHOVE);
      waiting = true; snap = null;
      recLog.push({ event: "shove", clock: s.clock, arc: +arc.toFixed(1), ...shoved, v0: +v0.toFixed(1) });
      console.log(`  stranded at arc ${arc.toFixed(1)} v=${v0.toFixed(1)} -> (${shoved.x},${shoved.z}) d=${shoved.d} m`);
    }
    if (shoved && !snap) { /* the rescue, if any, is caught in the waiting branch above */ }
    await sleep(45);
  }
  await up();
  const fin = await page.evaluate(() => window.__p27.read());
  const out = { mode, arc0: +arc0.toFixed(1), endArc: +fin.arc.toFixed(1), clockMs: Math.round(fin.clock - p0.clock),
    seconds: +((fin.clock - p0.clock) / 1000).toFixed(2), rescues: fin.rescues, resets: fin.resets, log: recLog };
  if (mode === "rescue") {
    out.v0 = +v0.toFixed(1);
    out.metresBack = snap ? snap.metres : null;             // negative = the snap moved the hull forward
    out.snapSpeed = snap ? snap.speed : null;
    out.recoverS = snap && regained != null ? +((regained - snap.clock) / 1000).toFixed(2) : null;
    out.recoverSMinus = out.recoverS != null ? +(out.recoverS - Math.max(0, out.metresBack ?? 0) / (v0 || 1)).toFixed(2) : null;
    console.log(`  metres given back: ${out.metresBack} m; hull back at ${out.snapSpeed} m/s (was ${out.v0}); recover ${out.recoverS}s -> cost ${out.recoverSMinus}s`);
  }
  console.log(`RESULT ${TAG}/${mode}: ${out.seconds}s for ${TARGET} m (${(TARGET / out.seconds).toFixed(1)} m/s), rescues=${out.rescues} resets=${out.resets}`);
  return out;
}

async function main() {
  const [w, h] = (flag("--viewport", "1280x720")).split("x").map(Number);
  const profile = mkdtempSync(join(tmpdir(), "tank-rally-p27d-"));
  const context = await chromium.launchPersistentContext(profile, {
    executablePath: CHROME, headless: !has("--headed"), viewport: { width: w, height: h },
    args: ["--enable-unsafe-swiftshader", "--ignore-gpu-blocklist", "--autoplay-policy=no-user-gesture-required",
      "--mute-audio", "--disable-background-timer-throttling"],
  });
  const page = context.pages()[0] ?? (await context.newPage());
  const logs = [];
  page.on("console", (m) => logs.push(`[${m.type()}] ${m.text()}`.slice(0, 300)));
  page.on("pageerror", (e) => logs.push(`[pageerror] ${(e.stack ?? e.message)}`.slice(0, 500)));
  const shot = async (n) => { const f = join(OUT, `${n}.png`); await page.screenshot({ path: f }); console.log("shot", f); };

  await page.goto(URL_, { waitUntil: "domcontentloaded" });
  for (let i = 0; i < 90; i++) { if (await page.evaluate(() => !!window.__tankRally).catch(() => false)) break; await sleep(500); }
  await sleep(600);
  const cfg = await page.evaluate(async () => {
    const R = (await import("/scripts/lib/data/race.yml?import")).default;
    return { rescue: R.rescue, idleMs: R.idleMs };
  });
  console.log("SERVED CONFIG", JSON.stringify(cfg));
  const boot = async () => {
    for (let i = 0; i < 120; i++) {
      const ok = await page.evaluate(() => !!window.__tankRally).catch(() => false);
      if (ok) break;
      await sleep(500);
    }
    await sleep(500);
    if (!has("--keep-help")) { await page.keyboard.press("h").catch(() => {}); await sleep(250); }
    for (let i = 0; i < 120; i++) {
      if (await page.evaluate(() => window.__tankRally?.runtime?.place?.state?.race?.phase === "racing").catch(() => false)) break;
      await sleep(250);
    }
    await page.evaluate(HELPERS).catch((e) => console.log("HELPERS FAILED", e.message));
    const ok = await page.evaluate(() => !!(window.__p27 && window.__p27.me())).catch(() => false);
    console.log(`  helpers installed: ${ok}`);
    if (!ok) { console.log("rig cannot drive: the page helpers did not install"); process.exit(2); }
  };
  await boot();

  const runs = [];
  for (const mode of (flag("--modes", "clean,rescue")).split(",")) {
    let res = null;
    for (let attempt = 0; attempt < 4; attempt++) {
      if (!(await page.evaluate(() => !!window.__p27).catch(() => false))) await boot();
      try { res = await drive(page, { mode }); break; }
      catch (e) { console.log(`  ${mode} attempt ${attempt + 1} lost the page (${e.message}); rebooting`); await boot(); }
    }
    if (res) runs.push(res);
    await shot(`${TAG}-${mode}`);
  }
  const [a, b] = runs;
  const cost = {
    cleanSpeed: a ? +(TARGET / a.seconds).toFixed(2) : null,
    metresBack: b?.metresBack ?? null,
    snapSpeed: b?.snapSpeed ?? null, crashSpeed: b?.v0 ?? null,
    recoverS: b?.recoverS ?? null,
    costS: b?.recoverSMinus ?? null,
  };
  console.log("COST " + JSON.stringify({ tag: TAG, ...cost }));
  writeFileSync(join(OUT, `cost-${TAG}.json`), JSON.stringify({ cfg, runs, cost }, null, 2), "utf8");
  const errs = logs.filter((l) => /pageerror|\[error\]/i.test(l));
  if (errs.length) { console.log(`--- ${errs.length} error(s) ---`); for (const e of [...new Set(errs)].slice(0, 8)) console.log(e); }
  await context.close();
  try { rmSync(profile, { recursive: true, force: true }); } catch {}
}
main().catch((e) => { console.error("rig failed:", e.stack); process.exit(1); });
