// p17-run.mjs — measure the opponents over N real races, in one browser, without ever stopping the game.
//
//   node tools/p17-run.mjs --races 3 --dir .shots/p17
//
// Why this exists and why it is not tools/play.mjs: several agents edit the tree at once, so vite reloads
// the page under a running measurement and tools/play.mjs's one-shot script loses its state halfway through.
// Here the probe is re-imported on EVERY page load (addInitScript), each race is archived when its flag
// falls, and the runner keeps driving for the next grid. Nothing is written outside --dir.

import { chromium } from "playwright-core";
import { mkdirSync, writeFileSync, readFileSync, rmSync, mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { dirname } from "node:path";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const CHROME = process.env.CHROME_PATH || "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe";
const argv = process.argv.slice(2);
const flag = (n, d) => { const i = argv.indexOf(n); return i >= 0 ? argv[i + 1] : d; };
const has = (n) => argv.includes(n);

const races = Number(flag("--races", 3));
const dir = resolve(ROOT, flag("--dir", ".shots/p17"));
const url = flag("--url", "http://localhost:5173/");
const marksFile = flag("--marks", null);
const shotPrefix = flag("--prefix", "race");
const quiet = has("--quiet");
mkdirSync(dir, { recursive: true });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// Re-injected on every navigation: when the game appears, install the probe and hand it the photo marks.
const marks = marksFile ? JSON.parse(readFileSync(resolve(ROOT, marksFile), "utf8")) : [];
const INIT = `
window.__p17Armed = true;
(function arm(){
  const G = window.__tankRally;
  if (!G) { setTimeout(arm, 200); return; }
  if (G.input?.keys?.has("h")) { /* help card handled by the runner */ }
  import("/tools/p17-probe.js").then((m) => { window.__p17 = m; m.install(${JSON.stringify(marks)}); })
    .catch((e) => { window.__p17Err = String(e); setTimeout(arm, 500); });
})();
`;

const log = (...a) => { if (!quiet) console.log(...a); };

async function main() {
  const profile = mkdtempSync(join(tmpdir(), "tank-rally-p17-"));
  const context = await chromium.launchPersistentContext(profile, {
    executablePath: CHROME,
    headless: !has("--headed"),
    viewport: { width: Number(flag("--vw", 1280)), height: Number(flag("--vh", 720)) },
    args: ["--enable-unsafe-swiftshader", "--ignore-gpu-blocklist", "--autoplay-policy=no-user-gesture-required",
      "--mute-audio", "--disable-background-timer-throttling"],
  });
  await context.addInitScript(INIT);
  const page = context.pages()[0] ?? (await context.newPage());
  const logs = [];
  let navigations = 0;
  page.on("framenavigated", (f) => { if (f === page.mainFrame()) navigations++; });
  page.on("console", (m) => logs.push(`[${m.type()}] ${m.text()}`.slice(0, 400)));
  page.on("pageerror", (e) => logs.push(`[pageerror] ${(e.stack ?? e.message).slice(0, 600)}`));

  await page.goto(url, { waitUntil: "domcontentloaded" });
  for (let i = 0; i < 120; i++) { if (await page.evaluate(() => !!window.__tankRally).catch(() => false)) break; await sleep(500); }
  await page.keyboard.press("h").catch(() => {});   // the how-to-play card dims every frame behind it
  await sleep(400);

  const probe = () => page.evaluate(() => {
    // read what is durable first: a reload between two polls still leaves the race in sessionStorage
    let arch = [], live = null;
    try { arch = JSON.parse(sessionStorage.getItem("p17-measure-v1") || "{}").arch ?? []; } catch {}
    try { live = JSON.parse(sessionStorage.getItem("p17-live-v1") || "null"); } catch {}
    const P = window.__p17;
    if (P) { try { arch = P.races(); live = P.current(); } catch {} }
    const rs = arch.filter((r) => r && r.samples > 0);
    return {
      arch, live,
      shots: P?.shot?.() ?? [], done: P?.done?.() ?? null, probeReady: !!P, err: window.__p17Err ?? null,
      phase: window.__tankRally?.place?.state?.race?.phase ?? window.__tankRally?.runtime?.place?.state?.race?.phase ?? null,
    };
  }).catch(() => ({ arch: [], live: null, shots: [], done: null, probeReady: false, reloading: true }));
  for (let i = 0; i < 90; i++) { const s = await probe(); if (s.probeReady) break; await sleep(500); }

  let taken = new Set(), finished = 0, guard = 0, t0 = Date.now();
  const budget = Number(flag("--budget", 18 * 60 * 1000));
  const flags = [];
  while (finished < races && Date.now() - t0 < budget && guard++ < 4000) {
    const s = await probe();
    const live = s.live ?? {};
    for (const sh of s.shots ?? []) {
      const key = sh.id ?? `${live.race}-${sh.name}`;
      if (taken.has(key)) continue;
      taken.add(key);
      const file = join(dir, `${shotPrefix}${live.race}-${sh.name}.png`);
      try {
        await page.screenshot({ path: file, timeout: 8000 });
        log(`shot ${file}  (t=${sh.t}s, closest approach so far ${live.minApproach} m)`);
      } catch (e) { log(`shot ${key} FAILED: ${e.message.split("\n")[0]}`); }
    }
    // a flag is a race whose finish order is complete: every racer has a finish time
    const complete = (r) => r && r.samples > 0 && Array.isArray(r.finishOrder) && r.finishOrder.length >= 5 && r.neverFinished.length === 0;
    for (const r of s.arch ?? []) {
      if (complete(r) && !flags.includes(r.race)) {
        flags.push(r.race);
        await page.screenshot({ path: join(dir, `${shotPrefix}${r.race}-flag.png`) }).catch(() => {});
        console.log(`--- race ${r.race} at the flag ---`);
        console.log(JSON.stringify({ race: r.race, minApproach: r.minApproach, minPair: r.minPairName, pairMin: r.pairMin,
          spread: r.spread, leadChanges: r.leadChanges, order: r.finishOrder, botRescues: r.botRescues,
          humanRescues: r.humanRescues, hits: r.hitsTaken, by: r.hitByKind, lostM: r.metresLost, stick: r.stick,
          spikes: r.velSpikes, offRoad: r.offRoadFrames, samples: r.samples }));
        finished++;
      }
    }
    if (finished >= races) break;
    await sleep(1000);
  }

  const final = await probe();
  const rs = (final.arch ?? []).filter((r) => r && r.samples > 0);
  const sum = {
    races: rs.length,
    closestApproach: { min: Math.min(...rs.map((r) => r.minApproach ?? 1e9)), max: Math.max(...rs.map((r) => r.minApproach ?? 0)), perRace: rs.map((r) => r.minApproach) },
    spreadSeconds: { min: Math.min(...rs.map((r) => r.spread ?? 1e9)), max: Math.max(...rs.map((r) => r.spread ?? 0)), perRace: rs.map((r) => r.spread) },
    leadChanges: { perRace: rs.map((r) => r.leadChanges), avg: +(rs.reduce((a, r) => a + r.leadChanges, 0) / Math.max(1, rs.length)).toFixed(1) },
    botRescues: rs.reduce((a, r) => a + r.botRescues, 0),
    humanRescues: rs.reduce((a, r) => a + r.humanRescues, 0),
    hitsTakenTotal: rs.reduce((a, r) => a + r.hitsTaken, 0),
    hitByKind: rs.reduce((m, r) => { for (const [k, v] of Object.entries(r.hitByKind ?? {})) m[k] = (m[k] ?? 0) + v; return m; }, {}),
    metresLost: rs.reduce((a, r) => a + r.metresLost, 0),
    velSpikes: rs.reduce((m, r) => { for (const [k, v] of Object.entries(r.velSpikes ?? {})) m[k] = (m[k] ?? 0) + v; return m; }, {}),
    neverFinished: rs.flatMap((r) => r.neverFinished),
  };
  const out = { summary: sum, races: rs, trace: (await page.evaluate(() => window.__p17?.trace?.() ?? []).catch(() => [])).filter((_, i) => i % 10 === 0) };
  writeFileSync(join(dir, "measure.json"), JSON.stringify(out, null, 1), "utf8");
  writeFileSync(join(dir, "console.log"), logs.join("\n"), "utf8");
  const rescues = logs.filter((l) => /\[tank-rally\] rescue/.test(l));
  console.log(`\n===== ${flags.length} of ${races} race(s) measured to the flag =====`);
  console.log(JSON.stringify(sum, null, 1));
  console.log(`rescue log lines:`, rescues.length, " bot-named:", rescues.filter((l) => !/"Driver"/.test(l)).length);
  console.log("page reloads during the run:", navigations);
  await context.close();
  try { rmSync(profile, { recursive: true, force: true }); } catch {}
}
main().catch((e) => { console.error("p17-run failed:", e.message); process.exit(1); });
