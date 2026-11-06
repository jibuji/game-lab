// tc6-pr14.mjs — e2e verdicts for PR #14's three fixes, plus the pause-refill suspicion:
//   1. turbo bar full at GO and draining under Shift (state.turbo + DOM segments)
//   2. help card mid-race freezes clock, bots, and my tank; resume is clean (incl. pause-coast: max tank
//      movement while paused, expect ~0 — the freeze also zeroes velocity)
//   3. help open/close mid-race: does m.turbo refill to 1 (free turbo exploit)?
//   4. verge overrun: leave the track at an angle, sample every 200 ms — one interval far above its
//      neighbours is the one-frame teleport the depenetration cap removed
//   5. hedge scrape: drive into boundary, then escape (soft-lock regression)
//   node tools/sessions/tc6-pr14.mjs
import { chromium } from "playwright-core";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..", "..");
const CHROME = process.env.CHROME_PATH || "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe";
const DIR = resolve(ROOT, ".shots", "tc6");
mkdirSync(DIR, { recursive: true });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const log = (...a) => console.log(new Date().toISOString().slice(11, 19), ...a);

const READ = `(() => {
  const g = window.__tankRally;
  if (!g) return { booted: false };
  const r = g.runtime, race = r.place.state?.race ?? null;
  const objs = [...r.objects.values()];
  const myId = r.place.players?.[0]?.state?.tankId ?? null;
  const me = myId != null ? objs.find(o => o.id === myId) : null;
  const tanks = objs.filter(o => (o.tags ?? []).includes("tank")).map(o => ({
    id: o.id, me: o.id === myId,
    x: +o.feetPosition.x.toFixed(2), z: +o.feetPosition.z.toFixed(2),
    vx: +(o.velocity?.x ?? 0).toFixed(2), vz: +(o.velocity?.z ?? 0).toFixed(2),
    frozen: !!o.state?.frozen,
  }));
  const timer = document.querySelector('.plate.timer .mid')?.textContent ?? null;
  const segs = document.querySelector('.segs');
  return {
    booted: true, clockMs: Math.round(r.clock), phase: race?.phase ?? null,
    race: race ? {
      helpPaused: !!race.helpPaused, pauseOpenAt: race.pauseOpenAt ?? null,
      pauseAccum: race.pauseAccum ?? null,
      lap0: race.standings?.[0]?.lapStartAt ?? null,
      prog0: race.standings?.[0]?.prog ?? null,
    } : null,
    me: me ? { id: me.id, turbo: me.state?.turbo ?? null, turboOn: !!me.state?.turboOn, ...tanks.find(t => t.me) } : null,
    tanks,
    timer, segsId: segs?.id ?? null, onCount: document.querySelectorAll('.segs .on').length,
  };
})()`;

async function main() {
  const profile = mkdtempSync(join(tmpdir(), "tank-rally-tc6-"));
  const context = await chromium.launchPersistentContext(profile, {
    executablePath: CHROME, headless: true, viewport: { width: 1280, height: 720 },
    args: ["--enable-unsafe-swiftshader", "--ignore-gpu-blocklist", "--autoplay-policy=no-user-gesture-required",
      "--mute-audio", "--disable-background-timer-throttling"],
  });
  const page = context.pages()[0] ?? (await context.newPage());
  const logs = [];
  page.on("console", (m) => logs.push(`[${m.type()}] ${m.text()}`.slice(0, 400)));
  page.on("pageerror", (e) => logs.push(`[pageerror] ${e.stack ?? e.message}`.slice(0, 900)));
  const tl = [];
  const read = async () => { try { return await page.evaluate(READ); } catch { return { booted: false }; } };
  const rec = (tag, s, note) => { tl.push({ t: Date.now(), tag, note, s: JSON.parse(JSON.stringify(s)) }); log(`${tag}: ${note}`); };
  const held = new Set();
  const kd = async (k) => { if (!held.has(k)) { held.add(k); await page.keyboard.down(k); } };
  const ku = async (k) => { if (held.has(k)) { held.delete(k); await page.keyboard.up(k); } };
  const releaseAll = async () => { for (const k of [...held]) await ku(k); };

  await page.goto("http://localhost:5173/", { waitUntil: "domcontentloaded" });
  let st = null, t0 = Date.now();
  while (Date.now() - t0 < 120000) { st = await read(); if (st?.booted) break; await sleep(1000); }
  if (!st?.booted) { log("NEVER BOOTED"); return end(); }
  await page.keyboard.press("h"); await sleep(300);
  for (let i = 0; i < 60 && st?.phase !== "countdown"; i++) { await sleep(400); st = await read(); }
  for (let i = 0; i < 40 && st?.phase !== "racing"; i++) { await sleep(300); st = await read(); }

  // ---- F1: turbo at GO ----
  const go = await read();
  rec("go", go, `phase=${go.phase} state.turbo=${go.me?.turbo} turboOn=${go.me?.turboOn} segsId=${go.segsId} on=${go.onCount} timer=${JSON.stringify(go.timer)}`);
  await page.screenshot({ path: join(DIR, "go-turbo.png") });

  // ---- F1b: drain under Shift while driving ----
  await kd("w"); await sleep(1800);
  const pre = await read();
  await kd("Shift"); await sleep(2600);
  const drained = await read();
  rec("drain", drained, `w+Shift 2.6s: state.turbo=${drained.me?.turbo} (was ${pre.me?.turbo}) on=${drained.onCount} segsId=${drained.segsId} spd=${Math.hypot(drained.me.vx, drained.me.vz).toFixed(1)}`);
  await ku("Shift");
  await sleep(1500);
  const refilled = await read();
  rec("refill", refilled, `Shift released 1.5s: state.turbo=${refilled.me?.turbo} on=${refilled.onCount} segsId=${refilled.segsId}`);

  // ---- F2: help pause freezes the world ----
  await page.keyboard.press("h"); await sleep(450);
  const p1 = await read();
  const bots1 = p1.tanks.map(t => `${t.id}:${t.x},${t.z}`).join(" ");
  rec("pause", p1, `card open: helpPaused=${p1.race?.helpPaused} pauseOpenAt=${p1.race?.pauseOpenAt} myFrozen=${p1.me?.frozen} timer=${JSON.stringify(p1.timer)} prog0=${p1.race?.prog0}`);
  await sleep(2200);
  const p2 = await read();
  const bots2 = p2.tanks.map(t => `${t.id}:${t.x},${t.z}`).join(" ");
  const byId = new Map(p2.tanks.map((t) => [t.id, t]));
  const botsMoved = p1.tanks.filter((a) => { const b = byId.get(a.id); return b && (Math.abs(a.x - b.x) > 0.3 || Math.abs(a.z - b.z) > 0.3); }).map(t => t.id);
  const maxMove = p1.tanks.reduce((mx, a) => { const b = byId.get(a.id); return Math.max(mx, b ? Math.hypot(a.x - b.x, a.z - b.z) : 0); }, 0);
  rec("pause+2.2s", p2, `timer=${JSON.stringify(p2.timer)} (was ${JSON.stringify(p1.timer)}) prog0=${p2.race?.prog0} n=${p1.tanks.length}->${p2.tanks.length} moved=${JSON.stringify(botsMoved)} myFrozen=${p2.me?.frozen} pause-coast maxMove=${maxMove.toFixed(2)}m (expect ~0)`);
  await page.screenshot({ path: join(DIR, "paused.png") });
  await page.keyboard.press("h"); await sleep(400);
  const p3 = await read();
  rec("resume", p3, `card closed: helpPaused=${p3.race?.helpPaused} pauseAccum=${p3.race?.pauseAccum} myFrozen=${p3.me?.frozen}`);
  await sleep(1600);
  const p4 = await read();
  rec("resume+1.6s", p4, `timer=${JSON.stringify(p4.timer)} (paused at ${JSON.stringify(p1.timer)}) prog0=${p4.race?.prog0}`);

  // ---- F3: pause/open-close refill exploit ----
  await kd("Shift"); await sleep(2600);
  const e1 = await read();
  rec("exploit", e1, `drained again: state.turbo=${e1.me?.turbo} on=${e1.onCount}`);
  await ku("Shift");
  await page.keyboard.press("h"); await sleep(1200);
  await page.keyboard.press("h"); await sleep(500);
  const e2 = await read();
  rec("exploit", e2, `after help open+close 1.2s: state.turbo=${e2.me?.turbo} on=${e2.onCount} (refill-to-1 = exploit)`);
  await page.screenshot({ path: join(DIR, "after-help-cycle.png") });

  // ---- F4: verge overrun (no one-frame teleport off the virtual verge) ----
  await releaseAll(); await sleep(400);
  const v0 = await read();
  await kd("w"); await kd("a");
  const samples = [];
  for (let i = 0; i < 22; i++) { const s = await read(); if (s.me) samples.push({ x: s.me.x, z: s.me.z }); await sleep(200); }
  await ku("a"); await ku("w");
  const steps = samples.slice(1).map((s, i) => ({ d: Math.hypot(s.x - samples[i].x, s.z - samples[i].z), x: s.x, z: s.z }));
  const ds = steps.map((s) => s.d).sort((a, b) => a - b), med = ds[Math.floor(ds.length / 2)] ?? 0;
  const mx = steps.reduce((a, b) => (b.d > a.d ? b : a), { d: 0, x: 0, z: 0 });
  rec("verge", await read(), `w+a 4.4s leaving the track: ${v0.me.x},${v0.me.z} -> ${samples.at(-1).x},${samples.at(-1).z} max step ${mx.d.toFixed(2)}m (median ${med.toFixed(2)}m, ~${(mx.d / 0.2).toFixed(1)}m/s) at ${mx.x},${mx.z} — a teleport reads as one interval >> its neighbours`);

  // ---- F5: hedge scrape + escape ----
  await releaseAll(); await sleep(400);
  const s0 = await read();
  await kd("w"); await kd("d"); await sleep(5200); // arc right into the boundary hedge
  const s1 = await read();
  rec("hedge", s1, `w+d 5.2s: pos ${s0.me.x},${s0.me.z} -> ${s1.me.x},${s1.me.z} spd=${Math.hypot(s1.me.vx, s1.me.vz).toFixed(1)}`);
  await page.screenshot({ path: join(DIR, "hedge.png") });
  await ku("d"); await ku("w");
  await kd("s"); await kd("a"); await sleep(2600);
  const s2 = await read();
  const esc = Math.hypot(s2.me.x - s1.me.x, s2.me.z - s1.me.z);
  rec("hedge", s2, `reverse s+a 2.6s: escaped ${esc.toFixed(1)}m spd=${Math.hypot(s2.me.vx, s2.me.vz).toFixed(1)}`);
  await releaseAll();

  return end();

  async function end() {
    writeFileSync(join(DIR, "timeline.json"), JSON.stringify(tl, null, 1));
    writeFileSync(join(DIR, "console.log"), logs.join("\n"));
    const errs = logs.filter((l) => /pageerror|\[error\]/i.test(l));
    if (errs.length) { log(`--- ${errs.length} console error(s) ---`); for (const e of [...new Set(errs)].slice(0, 8)) log(e); }
    await context.close();
    try { rmSync(profile, { recursive: true, force: true }); } catch { }
    log("done");
  }
}

main().catch((e) => { console.error("driver failed:", e); process.exit(1); });
