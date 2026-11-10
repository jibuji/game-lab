// p31-race.mjs — the measurement rig for P31 ("the field laps as one field").
//
//   node tools/p31-race.mjs --races 4 --human off  --tag base-off
//   node tools/p31-race.mjs --races 6 --human park --tag base-park
//   node tools/p31-race.mjs --races 6 --human drive --tag base-drive
//
// What it collects, per complete race, with the per-lap sets printed rather than averaged:
//   laps      every completed lap, per racer, in seconds — the thing the critic's verdict turns on
//   spread    best-lap spread inside the race, and the slowest bot's best-lap minus the fastest's
//   fieldM    the field's metre spread (leader - tail of the bots) sampled every 0.5 s
//   finish    P1->P2 and P1->P5 at the flag, in seconds
//   leads     how many times P1 changed hands
//   traffic   seconds each lap spent with a rival inside 16 m ahead and inside 4.2 m sideways
//   band      the bot-side numbers (paceMul / topMul / the reference the band keyed off) sampled with the field
//
// --human
//   off     the player never touches anything: the tank stands on the grid-side lane at GO
//   park    the tank is stopped dead in its own lane `parkAt` ms into the race (default 12 s): the critic's
//           "a player who crashes early hands the race to the bots" scenario
//   drive   an in-page autopilot holds the throttle and steers along the racing line for the human tank
//
// The bots.yml stamp is the whole point of this rig: a dev server can serve a pre-edit build, so the rig
// reads the bytes the SERVER is serving at the exact URL the game imports, asserts the marker this build
// must contain, and prints both. A run whose stamp fails is not a result.

import { chromium } from "playwright-core";
import { mkdirSync, writeFileSync, readFileSync, rmSync, mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const CHROME = process.env.CHROME_PATH || "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe";
const argv = process.argv.slice(2);
const flag = (n, d) => { const i = argv.indexOf(n); return i >= 0 ? argv[i + 1] : d; };
const has = (n) => argv.includes(n);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const RACES = Number(flag("--races", "3"));
const HUMAN = flag("--human", "off");
const TAG = flag("--tag", "run");
const PARK_AT = Number(flag("--park-at", "12000"));
const OUT = resolve(ROOT, flag("--dir", ".shots/p31"));
const MARKER = flag("--marker", "");            // a literal string bots.yml must contain (e.g. "aheadSlow: 0.07")
mkdirSync(OUT, { recursive: true });

// ---------------------------------------------------------------- the in-page watcher -----------------
const WATCH = `(async () => {
  const g = window.__tankRally;
  if (!g) return { ok: false, why: "no game" };
  const rt = g.runtime;
  if (window.__p31) return { ok: true, already: true };

  // --- the stamp: what the SERVER is serving at the exact URL the game imports -------------------
  const stamp = { url: "/scripts/lib/data/bots.yml", served: null, bytes: 0, marker: ${JSON.stringify(MARKER)}, markerOk: null, module: null, moduleOk: null, live: null, liveOk: null };
  try {
    const r = await fetch(stamp.url, { cache: "no-store" });
    stamp.served = await r.text();
    stamp.bytes = stamp.served.length;
    stamp.markerOk = stamp.marker ? stamp.served.includes(stamp.marker) : null;
  } catch (e) { stamp.served = "FETCH FAILED " + e; }
  try {
    const M = (await import("/scripts/lib/data/bots.yml?import")).default;
    stamp.module = { pace: M.pace, lapWobble: M.lapWobble, band: M.band, line: M.line, gully: M.gully };
  } catch (e) { stamp.module = { error: String(e) }; }
  // the module instance the GAME loaded, not a second import of the file
  try {
    const BD = await import("/scripts/bot-drive.js");
    stamp.live = BD.botConfig ? { pace: BD.botConfig.pace, lapWobble: BD.botConfig.lapWobble, band: BD.botConfig.band } : null;
    stamp.liveOk = !!BD.botConfig;
  } catch (e) { stamp.liveOk = String(e); }

  // --- the racing line, rebuilt exactly as scripts/bot-drive.js builds it ------------------------
  const TRACK = (await import("/scripts/lib/data/track.yml?import")).default;
  const TANKS = (await import("/scripts/lib/data/tank.yml?import")).default;
  const BOTS = (await import("/scripts/lib/data/bots.yml?import")).default;
  const { buildPath, project } = await import("/scripts/lib/racing-line.js");
  const P = (a) => ({ x: a[0], z: a[1] });
  const LOOP = buildPath(TRACK.points.map(P), true, TRACK.width / 2, BOTS.line, TANKS.turboSpeed ?? 30);
  const hints = new Map();

  const S = {
    stamp, races: [], cur: null, errs: [], humanMode: ${JSON.stringify(HUMAN)},
    humanParked: false, humanX: null, humanZ: null,
    t0: rt.clock,
  };
  window.__p31 = S;
  if (!window.__P31_DIAG) window.__P31_DIAG = { laps: [], cur: {} };
  // Push each finished race straight out to the harness. Several agents edit this tree at once and every save
  // makes vite reload the page, which takes window.__p31 with it; a race that was measured and then thrown away
  // on a reload is a three-minute race thrown away for nothing. window.__p31sink is a Playwright binding.
  const drainDiag = () => { const D = window.__P31_DIAG, out = D.laps.splice(0); return out; };
  const send = (m) => { try { window.__p31sink?.(m); } catch {} };
  send({ kind: "stamp", stamp });

  const finish = () => {
    const c = S.cur; if (!c) return;
    for (const id in c.rows) c.rows[id].prog = null;
    S.races.push(c); S.cur = null;
    const D = window.__P31_DIAG;
    send({ kind: "race", race: c, diag: drainDiag(), parkedAt: S.parkedAt, errors: S.errs.splice(0) });
  };

  const orig = rt.frame.bind(rt);
  let acc = 0, acc2 = 0, humanDone = false;
  rt.frame = (dt) => {
    try { acc += dt; acc2 += dt;
      const R = rt.place.state?.race;
      const now = rt.clock;
      // human behaviour
      if (!humanDone && R?.phase === "racing" && now - (R.startAt ?? now) > 0) {
        const p = rt.place.players?.[0], t = p?.state?.tankId ? rt.objects.get(p.state.tankId) : null;
        if (t) {
          const el = now - R.startAt;
          if (${JSON.stringify(HUMAN)} === "park" && el > ${PARK_AT} && !S.humanParked) {
            S.humanParked = true;
            S.humanX = t.feetPosition.x; S.humanZ = t.feetPosition.z;
            S.parkedAt = el;
            t.velocity = { x: 0, y: 0, z: 0 };
          }
          if (${JSON.stringify(HUMAN)} === "off") {
            // stand still on the grid lane: no throttle, no steering. The referee's human rules do not
            // rescue a hull that is ON the road, so this is a permanent, honest absence.
            t.velocity = { x: 0, y: 0, z: 0 };
          }
          if (${JSON.stringify(HUMAN)} === "park" && S.humanParked) t.velocity = { x: 0, y: 0, z: 0 };
        }
      }
      if (acc >= 100) {
        acc = 0;
        if (R && R.raceNo != null) {
          if (!S.cur || S.cur.raceNo !== R.raceNo) { finish(); S.cur = { raceNo: R.raceNo, laps: R.laps, rows: {}, leads: 0, fieldM: [], at: [], humanMode: ${JSON.stringify(HUMAN)} }; }
          const c = S.cur;
          for (const s of (R.standings ?? [])) {
            let row = c.rows[s.id];
            if (!row) { row = c.rows[s.id] = { id: s.id, name: s.name, bot: !!s.bot, laps: [], samples: [], finishMs: null, best: null, lead: 0 }; }
            if (s.lastLap != null && row.last !== s.lastLap && s.lapStartAt != null) {
              row.last = s.lastLap;
              row.laps.push({ t: +(s.lastLap / 1000).toFixed(2), lap: s.lap, at: Math.round(s.lapStartAt - R.startAt) });
            }
            if (s.bestLap != null && (row.best == null || s.bestLap < row.best)) row.best = +(s.bestLap / 1000).toFixed(2);
            if (s.finishedAt != null && row.finishMs == null) { row.finishMs = Math.round(s.finishedAt - R.startAt); row.finished = true; }
            if (s.prog != null) row.prog = s.prog;
          }
          // lead changes, sampled at 10 Hz: P1's id changing between samples
          const lead = (R.standings ?? []).find((s) => s.pos === 1 && s.finishedAt == null);
          const lid = lead?.id ?? (R.standings ?? [])[0]?.id ?? null;
          if (lid && c.lastLead != null && lid !== c.lastLead) c.leads++;
          if (lid) c.lastLead = lid;
        }
      }
      if (acc2 >= 500 && S.cur && R?.phase === "racing") {
        acc2 = 0;
        const c = S.cur;
        const bots = (R.standings ?? []).filter((s) => s.bot && s.finishedAt == null && s.prog != null);
        if (bots.length >= 2) {
          const ps = bots.map((s) => s.prog);
          c.fieldM.push({ at: Math.round(R.startAt ? now - R.startAt : 0), spread: Math.max(...ps) - Math.min(...ps), lead: Math.max(...ps), tail: Math.min(...ps) });
        }
        for (const s of (R.standings ?? [])) {
          const row = c.rows[s.id]; if (!row) continue;
          const o = rt.objects.get(s.id); if (!o) continue;
          const f = o.feetPosition, pr = project(LOOP, f, hints.get(s.id) ?? null); hints.set(s.id, pr.i);
          // nearest rival ahead along the line, and how far sideways it sits from my lane
          let bestDu = 1e9, bestLat = 0;
          for (const o2 of rt.objects.values()) {
            if (o2.id === s.id || !(o2.tags ?? []).includes("tank")) continue;
            const q = project(LOOP, o2.feetPosition, hints.get(o2.id) ?? null); hints.set(o2.id, q.i);
            const du = q.i * LOOP.DS - pr.i * LOOP.DS;
            if (du > 0 && du < bestDu) { bestDu = du; bestLat = Math.abs(q.lat - LOOP.off[q.i]); }
          }
          row.samples.push({
            at: Math.round(R.startAt ? now - R.startAt : 0),
            lap: s.lap, spd: +(o.state?.speed ?? 0).toFixed(1), prog: s.prog,
            ahead: bestDu > 1e8 ? null : +bestDu.toFixed(1), aheadLat: bestDu > 1e8 ? null : +bestLat.toFixed(1),
            stun: (o.state?.stunUntil ?? 0) > now, item: o.state?.item ?? null,
            aiR: o.state?.aiRace ? { avg: o.state.aiRace.avg, slowPct: o.state.aiRace.slowPct, hits: o.state.aiRace.hits } : null,
          });
          if (row.samples.length > 4000) row.samples.shift();
        }
      }
    } catch (e) { if (S.errs.length < 20) S.errs.push(String(e && e.stack || e)); }
    orig(dt);
  };
  return { ok: true };
})()`;

// The human autopilot: hold the throttle, steer toward a point on the racing line ahead. It is a crude
// driver, not a good one, and it is labelled as such — it exists so "the human is racing" is a measurement
// rather than an assumption.
const AUTOPILOT = `(() => {
  if (window.__p31auto) return "already";
  const rt = window.__tankRally.runtime;
  const A = { on: true, err: null, exc: null, keys: { w: false, a: false, s: false, d: false } };
  window.__p31auto = A;
  const orig = rt.frame.bind(rt);
  rt.frame = (dt) => {
    try {
      const R = rt.place.state?.race;
      if (A.on && R?.phase === "racing") {
        const p = rt.place.players?.[0], t = p?.state?.tankId ? rt.objects.get(p.state.tankId) : null;
        if (t) {
          const f = t.feetPosition, s = Math.hypot(t.velocity?.x ?? 0, t.velocity?.z ?? 0);
          const near = RTX.nearestOnTrack(f), la = 12;
          const ax = near.px + near.tx * la, az = near.pz + near.tz * la;
          const want = (Math.atan2(-(ax - f.x), -(az - f.z)) * 180) / Math.PI;
          const err = ((want - (t.rotation?.yaw ?? 0) + 540) % 360) - 180;
          A.err = +err.toFixed(1); A.spd = +s.toFixed(1);
          const K = A.keys;
          K.w = s < 21 && Math.abs(err) < 55; K.s = s > 23; K.a = err > 3; K.d = err < -3;
        }
      }
    } catch (e) { A.exc = String(e); }
    orig(dt);
  };
  return "auto installed";
})()`;

const HELD = { w: false, a: false, s: false, d: false };
async function syncKeys(page) {
  const st = await page.evaluate(() => window.__p31auto ?? null).catch(() => null);
  for (const k of ["w", "a", "s", "d"]) {
    const want = !!(st && st.keys && st.keys[k]);
    if (want && !HELD[k]) { await page.keyboard.down(k); HELD[k] = true; }
    else if (!want && HELD[k]) { await page.keyboard.up(k); HELD[k] = false; }
  }
}
async function release(page) {
  for (const k of ["w", "a", "s", "d"]) if (HELD[k]) { await page.keyboard.up(k); HELD[k] = false; }
}

function fmt(n, d = 2) { return n == null || !Number.isFinite(n) ? "  -  " : n.toFixed(d); }
const med = (a) => { const b = a.slice().sort((x, y) => x - y); return b.length ? b[b.length >> 1] : null; };
const stdev = (a) => { if (a.length < 2) return 0; const m = a.reduce((p, q) => p + q, 0) / a.length; return Math.sqrt(a.reduce((p, q) => p + (q - m) ** 2, 0) / (a.length - 1)); };

function report(races) {
  const allBest = [], allSpread = [];
  for (const c of races) {
    const rows = Object.values(c.rows);
    const bots = rows.filter((r) => r.bot && r.laps.length);
    const humans = rows.filter((r) => !r.bot);
    const bests = bots.map((r) => Math.min(...r.laps.map((l) => l.t))).sort((a, b) => a - b);
    const spread = bests.length > 1 ? bests.at(-1) - bests[0] : null;
    const fin = rows.filter((r) => r.finishMs != null).sort((a, b) => a.finishMs - b.finishMs);
    const p12 = fin.length > 1 ? (fin[1].finishMs - fin[0].finishMs) / 1000 : null;
    const p15 = fin.length > 4 ? (fin[4].finishMs - fin[0].finishMs) / 1000 : null;
    const fm = c.fieldM.map((x) => x.spread);
    const peak = fm.length ? Math.max(...fm) : null;
    const late = fm.filter((_, i) => i >= fm.length * 0.6);
    console.log(`\n--- race ${c.raceNo} (human: ${c.humanMode}) ---`);
    console.log(`  best lap per bot : ${bests.map((b) => b.toFixed(2)).join(" / ")}   spread ${fmt(spread)} s`);
    console.log(`  per-lap sets     :`);
    for (const r of rows.filter((x) => x.laps.length).sort((a, b) => Math.min(...a.laps.map((l) => l.t)) - Math.min(...b.laps.map((l) => l.t)))) {
      const ts = r.laps.map((l) => l.t.toFixed(2)).join(" / ");
      console.log(`      ${(r.name + (r.bot ? "" : " [you]")).padEnd(14)} ${ts}`);
    }
    for (const r of humans) if (r.laps.length) console.log(`      ${(r.name + " [you]").padEnd(14)} ${r.laps.map((l) => l.t.toFixed(2)).join(" / ")}`);
    console.log(`  field spread (bots, leader - tail): median ${fmt(med(fm), 0)} m, peak ${fmt(peak, 0)} m, last 40% median ${fmt(med(late), 0)} m`);
    if (fm.length) {
      const buckets = new Map();
      for (const x of c.fieldM) { const b = Math.floor(x.at / 20000) * 20; if (!buckets.has(b)) buckets.set(b, []); buckets.get(b).push(x.spread); }
      console.log(`  stretch over the race (m, 20 s buckets): ${[...buckets.entries()].map(([b, v]) => `${b}:${Math.round(v.reduce((p, q) => p + q, 0) / v.length)}`).join("  ")}`);
    }
    console.log(`  flag: P1-P2 ${fmt(p12)} s, P1-P5 ${fmt(p15)} s   lead changes ${c.leads}`);
    console.log(`  finish order     : ${fin.map((r, i) => `${i + 1} ${r.name}`).join(" | ")}`);
    allBest.push(...bests); if (spread != null) allSpread.push(spread);
  }
  console.log(`\n=== ${races.length} races, human=${HUMAN} ===`);
  console.log(`  best-lap values   : n=${allBest.length} median ${fmt(med(allBest))} s, sd ${fmt(stdev(allBest))} s, min ${fmt(Math.min(...allBest))} max ${fmt(Math.max(...allBest))}`);
  console.log(`  within-race spread: median ${fmt(med(allSpread))} s, max ${fmt(Math.max(...allSpread))} s  (target <= 2.0)`);
}

async function main() {
  const profile = mkdtempSync(join(tmpdir(), "tank-rally-p31-"));
  const context = await chromium.launchPersistentContext(profile, {
    executablePath: CHROME, headless: !has("--headed"), viewport: { width: 960, height: 540 },
    args: ["--enable-unsafe-swiftshader", "--ignore-gpu-blocklist", "--autoplay-policy=no-user-gesture-required",
      "--mute-audio", "--disable-background-timer-throttling"],
  });
  const page = context.pages()[0] ?? (await context.newPage());
  const logs = [];
  page.on("console", (m) => logs.push(`[${m.type()}] ${m.text()}`.slice(0, 400)));
  page.on("pageerror", (e) => logs.push(`[pageerror] ${(e.stack ?? e.message)}`.slice(0, 900)));

  let reloads = 0;
  page.on("load", () => { reloads++; });
  const HARVEST = `(() => {
    const S = window.__p31;
    if (!S) return null;
    const c = S.cur; if (c) { S.cur = null; S.races.push(c); }
    const D = window.__P31_DIAG;
    return { stamp: S.stamp, errs: S.errs, humanParked: S.humanParked, parkedAt: S.parkedAt, races: S.races,
      diag: D ? [...D.laps, ...Object.values(D.cur)].filter((r) => r && r.t > 1) : [] };
  })()`;
  const boot = async () => {
    for (let i = 0; i < 240; i++) { if (await page.evaluate(() => !!window.__tankRally).catch(() => false)) return true; await sleep(500); }
    return false;
  };
  await page.goto("http://localhost:5173/", { waitUntil: "domcontentloaded" });
  await boot();
  await sleep(800);
  await page.keyboard.press("h").catch(() => {});          // close the how-to-play card
  await sleep(400);
  // The autopilot needs a track helper in scope; install it before the watcher wraps the frame.
  await page.evaluate(async () => { window.RTX = await import("/scripts/lib/race-track.js"); }).catch(() => {});

  // Several agents edit this tree at once and every save makes vite reload the page, which throws away a
  // three-minute race. The page pushes each finished race out through __p31sink as it completes, so a reload
  // costs nothing, and what arrives is written to disk immediately in case the rig itself is killed.
  const got = { races: [], diag: [], stamp: null, errs: [], parkedAt: null };
  const file = join(OUT, `p31-${TAG}-${HUMAN}.json`);
  const flush = () => writeFileSync(file, JSON.stringify(got, null, 1), "utf8");
  const bank = (m) => {
    if (!m) return;
    if (m.kind === "stamp") { got.stamp ??= m.stamp; flush(); return; }
    if (m.kind !== "race") return;
    if (!m.race) return;
    got.parkedAt ??= m.parkedAt;
    got.errs.push(...(m.errors ?? []));
    const done = Object.values(m.race.rows).filter((r) => r.finishMs != null).length;
    if (done < 3) return;                                  // a race torn in half by a reload is not a race
    got.races.push(m.race);
    got.diag.push(...(m.diag ?? []));
    flush();
    console.log(`  banked race ${m.race.raceNo} (${done} finishers, ${(m.diag ?? []).length} diag rows) — ${got.races.length} of ${RACES}`);
  };
  await page.exposeFunction("__p31sink", (m) => { bank(m); });
  let done = false, attempt = 0;
  while (!done && attempt < 20) {
    attempt++;
    if (attempt > 1) {
      console.log("  waiting for the game to come back after another agent's save...");
      if (!(await boot())) { console.log("  the game did not come back; stopping"); break; }
      await sleep(1200);
      await page.keyboard.press("h").catch(() => {});
      await page.evaluate(async () => { window.RTX = await import("/scripts/lib/race-track.js"); }).catch(() => {});
    }
    const w = await page.evaluate(WATCH).catch((e) => ({ ok: false, why: String(e) }));
    if (!w?.ok) { console.log(`watcher install failed: ${w?.why}`); await sleep(2000); continue; }
    if (HUMAN === "drive") { await page.evaluate(AUTOPILOT).catch((e) => console.log("autopilot failed", e.message)); }
    console.log(`\n### ${TAG} races=${RACES} human=${HUMAN} attempt ${attempt} (${got.races.length} banked)`);

    // wait for the first race to start
    for (let i = 0; i < 240; i++) {
      const st = await page.evaluate(() => ({ ph: window.__tankRally.runtime.place.state?.race?.phase, n: window.__tankRally.runtime.place.state?.race?.raceNo })).catch(() => null);
      if (st?.ph === "racing") { console.log(`  race ${st.n} under way`); break; }
      await sleep(500);
    }
    const t0 = Date.now();
    let lastN = -1, autoExcShown = false;
    while (Date.now() - t0 < (flag("--max-min", "60")) * 60000) {
      const st = await page.evaluate(() => {
        const S = window.__p31; if (!S) return null;
        const R = window.__tankRally.runtime.place.state?.race;
        return { cur: S.cur?.raceNo ?? null, phase: R?.phase, nextAt: R?.nextAt ? Math.round((R.nextAt - window.__tankRally.runtime.clock) / 1000) : null,
                 aexc: window.__p31auto?.exc ?? null };
      }).catch(() => null);
      if (!st) { console.log("  page reloaded (another agent saved); re-arming — banked races are already safe"); break; }
      if (st.aexc && !autoExcShown) { autoExcShown = true; console.log(`  autopilot exception: ${st.aexc}`); }
      if (got.races.length >= RACES) { done = true; break; }
      if (st.cur != null && st.cur !== lastN) { lastN = st.cur; console.log(`  race ${st.cur} running (${st.phase}, next race in ${fmt(st.nextAt, 0)} s)`); }
      if (HUMAN === "drive") await syncKeys(page);
      await sleep(1000);
    }
    if (!done) console.log(`  attempt ${attempt} ended after ${((Date.now() - t0) / 60000).toFixed(1)} min`);
  }
  await release(page);
  // whatever is still in the page (the in-flight race) is worth taking if it actually finished
  await page.evaluate(HARVEST).then((o) => { if (o) { o.races.forEach((c) => bank({ kind: "race", race: c, diag: [], parkedAt: o.parkedAt })); got.stamp ??= o.stamp; } }).catch(() => {});

  const out = got;
  flush();
  console.log(`\nwrote ${file}`);

  if (!out) { console.log("no data"); }
  else {
    const st = out.stamp;
    if (!st) console.log("\n===== BOTS.YML STAMP =====\n  *** no stamp was ever received: this run cannot prove which build it measured ***");
    else {
    const onDisk = readFileSync(resolve(ROOT, "scripts/lib/data/bots.yml"), "utf8");
    const served = st.served ?? "";
    const same = served.replace(/\r\n/g, "\n") === onDisk.replace(/\r\n/g, "\n");
    console.log("\n===== BOTS.YML STAMP =====");
    console.log(`  served bytes from ${st.url}: ${st.bytes}   identical to scripts/lib/data/bots.yml on disk: ${same}`);
    console.log(`  marker ${JSON.stringify(st.marker)} present in the SERVED file: ${st.markerOk}`);
    console.log(`  live bot-drive botConfig.band: ${JSON.stringify(st.live?.band ?? st.live)}`);
    if (!same) console.log("  *** STAMP FAILED — the dev server is NOT serving the edited bots.yml; these numbers measure the previous build ***");
    if (st.marker && !st.markerOk) console.log("  *** MARKER FAILED — the served file does not contain the string this build must have ***");
    if (!st.liveOk) console.log(`  *** bot-drive.js botConfig could not be read: ${st.liveOk}`);
    }
    console.log(`  watcher errors  : ${out.errs.length}${out.errs.length ? " -> " + out.errs.slice(0, 3).join(" | ") : ""}`);
    if (out.parkedAt) console.log(`  human parked ${(out.parkedAt / 1000).toFixed(1)} s into the race`);
    report(out.races.filter((c) => Object.values(c.rows).filter((r) => r.finishMs != null).length >= 3));
    const D = out.diag ?? [];
    if (D.length) {
      console.log(`\n--- what limited each bot-lap (${D.length} bot-laps; s, and % of that lap) ---`);
      console.log(`  ${"name".padEnd(11)}${"lap".padStart(4)}  ${"t".padStart(6)}  ${"corner".padStart(7)} ${"top".padStart(7)} ${"traffic".padStart(8)} ${"lock".padStart(6)} ${"stun".padStart(6)} ${"rub".padStart(6)} ${"cut".padStart(6)} ${"band".padStart(6)}  ${"meanV".padStart(6)} ${"paceXwob".padStart(9)} ${"tgtMean".padStart(9)} ${"arcm".padStart(6)} ${"paceMul".padStart(8)} ${"lift".padStart(6)}`);
      for (const r of D.filter((x) => !x.fin).sort((a, b) => (a.name > b.name ? 1 : -1) || a.lap - b.lap)) {
        const pc = (x) => `${(x).toFixed(1)} (${((x / r.t) * 100).toFixed(0)}%)`.padStart(7);
        const band = (x) => `${(x).toFixed(0)}%`.padStart(6);
        console.log(`  ${String(r.name).padEnd(11)}${String(r.lap).padStart(4)}  ${r.t.toFixed(1).padStart(6)}  ${pc(r.corner)} ${pc(r.top)} ${pc(r.traffic).padStart(8)} ${pc(r.lock)} ${pc(r.stun)} ${pc(r.hold)} ${pc(r.cut)} ${band((r.band / r.t) * 100)}  ${(r.vSum / r.n).toFixed(1).padStart(6)} ${(r.paceSum / r.n).toFixed(3).padStart(9)} ${(r.tgtSum / r.t).toFixed(1).padStart(9)} ${Math.round(r.arcSum).toString().padStart(6)} ${(r.slowSum / r.n).toFixed(3).padStart(8)} ${(r.liftSum / r.n).toFixed(3).padStart(6)}`);
      }
      const race = D.filter((x) => !x.fin);
      const tot = race.reduce((p, r) => ({ t: p.t + r.t, corner: p.corner + r.corner, top: p.top + r.top, traffic: p.traffic + r.traffic, lock: p.lock + r.lock, cut: p.cut + r.cut, stun: p.stun + r.stun, hold: p.hold + r.hold, band: p.band + r.band }), { t: 0, corner: 0, top: 0, traffic: 0, lock: 0, cut: 0, stun: 0, hold: 0, band: 0 });
      console.log(`  ALL RACING LAPS: corner ${(tot.corner / tot.t * 100).toFixed(0)}%, top ${(tot.top / tot.t * 100).toFixed(0)}%, traffic ${(tot.traffic / tot.t * 100).toFixed(0)}%, lock ${(tot.lock / tot.t * 100).toFixed(0)}%, stun ${(tot.stun / tot.t * 100).toFixed(0)}%, rub ${(tot.hold / tot.t * 100).toFixed(0)}%, shortcut ${(tot.cut / tot.t * 100).toFixed(0)}%, band on ${(tot.band / tot.t * 100).toFixed(0)}%`);
      console.log(`  mean paceXwob ${(race.reduce((p, r) => p + r.paceSum / r.n, 0) / Math.max(1, race.length)).toFixed(3)} (pace roll 0.97-1.0 x lap wobble 0.985-1.015); mean lift ${(race.reduce((p, r) => p + r.liftSum, 0) / Math.max(1, race.length)).toFixed(3)}; laps with lift 0.000: ${race.filter((r) => r.liftSum === 0).length}/${race.length}`);
      console.log(`  arc the driver asked for, per lap: ${race.map((r) => Math.round(r.arcSum)).join(" ")} m (a lap is ${D[0] ? "" : ""}1014 m)`);
      console.log(`  shortcut taken: ${race.filter((r) => r.gullyT > 0.5).length} of ${race.length} bot-laps`);
    }
  }
  const errs = logs.filter((l) => /pageerror|\[error\]/i.test(l));
  if (errs.length) { console.log(`--- ${errs.length} console error(s) ---`); for (const e of [...new Set(errs)].slice(0, 8)) console.log(e); }
  const rl = [...new Set(logs.filter((l) => /\[tank-rally\]/.test(l)))];
  if (rl.length) { console.log(`--- ${rl.length} runtime log line(s) ---`); for (const l of rl.slice(0, 25)) console.log(l.slice(0, 220)); }
  writeFileSync(join(OUT, `console-${TAG}-${HUMAN}.log`), logs.join("\n"), "utf8");
  await context.close();
  try { rmSync(profile, { recursive: true, force: true }); } catch {}
}
main().catch((e) => { console.error("rig failed:", e.stack); process.exit(1); });