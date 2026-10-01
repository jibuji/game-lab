// play.mjs — drive the running game in a throwaway headless Chrome and photograph what it actually draws.
//
//   node tools/play.mjs --shot shots/a.png                       boot, wait, one frame
//   node tools/play.mjs --hold w:4000 --hold d:600 --shot shots/b.png
//   node tools/play.mjs --script plan.json --dir shots/wave1     a whole recorded session
//   node tools/play.mjs --probe                                  race state as JSON, no screenshot
//
// This never touches your daily browser: it launches Chrome with its own temporary profile, headless,
// and closes it when the script ends. Nothing is written outside --dir.
//
// Flags
//   --url <u>        page to load                 (default http://localhost:5173/)
//   --dir <d>        where screenshots go        (default .shots)
//   --shot <name>    take one screenshot
//   --shot-at <ms>:<name>   take a screenshot that many ms after boot (repeatable)
//   --wait <ms>      wait before the shot
//   --hold <key>:<ms>       hold a key down for ms, e.g. w:2500   (repeatable)
//   --tap <key>      press and release (repeatable)
//   --mouse <x>:<y>  move the cursor (fire aims at it)  (repeatable)
//   --click <x>:<y>  click at viewport coords     (repeatable)
//   --eval <js>      evaluate in the page and print the JSON result
//   --probe          print the referee's race state as JSON
//   --script <file>  JSON array of steps: [{do:"hold",key:"w",ms:2500},{shot:"x"},{eval:"..."}]
//   --viewport <w>x<h>      (default 1280x720)
//   --headed         show the window (debugging only)
//   --slow <n>       wait n ms after every action (default 60)

import { chromium } from "playwright-core";
import { mkdirSync, writeFileSync, readFileSync, rmSync, mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const CHROME = process.env.CHROME_PATH
  || "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe";

const argv = process.argv.slice(2);
const flag = (n) => { const i = argv.indexOf(n); return i >= 0 ? argv[i + 1] : null; };
const all = (n) => argv.reduce((a, v, i) => (v === n ? [...a, argv[i + 1]] : a), []);
const has = (n) => argv.includes(n);

const url = flag("--url") ?? "http://localhost:5173/";
const dir = resolve(ROOT, flag("--dir") ?? ".shots");
mkdirSync(dir, { recursive: true });

// --- the game state a critic actually wants: where the race is, who is where --------------------
// Frame rate is measured, not inferred: with a post chain installed the renderer's draw-call counter
// reports the composer's final fullscreen quad, so `info` is useless and only a timed rAF loop counts.
// Headless Chrome renders in software, so treat this as a lower bound, not a verdict.
const PROBE = `(async () => {
  const g = window.__tankRally;
  if (!g) return { booted: false, boot: document.getElementById("boot")?.textContent ?? null };
  let n = 0; const t0 = performance.now();
  await new Promise((res) => { const f = () => { n++; if (performance.now() - t0 < 1200) requestAnimationFrame(f); else res(); }; requestAnimationFrame(f); });
  const r = g.runtime, race = r.place.state?.race ?? null;
  const objs = [...r.objects.values()];
  const tanks = objs.filter(o => (o.tags ?? []).includes("tank")).map(o => ({
    id: o.id, controlled: !!o.controller,
    pos: { x: +o.feetPosition.x.toFixed(1), y: +o.feetPosition.y.toFixed(1), z: +o.feetPosition.z.toFixed(1) },
    yaw: +((o.rotation?.yaw ?? 0) % 360).toFixed(0),
    speed: +Math.hypot(o.velocity?.x ?? 0, o.velocity?.z ?? 0).toFixed(1),
    hp: o.state?.hp ?? null, item: o.state?.item ?? null,
    turbo: +(o.state?.turbo ?? 0).toFixed(2),
  }));
  const cam = g.renderer.camera;
  return {
    booted: true, clockMs: Math.round(r.clock),
    fps: +(n / ((performance.now() - t0) / 1000)).toFixed(1),
    phase: race?.phase ?? null, raceNo: race?.raceNo ?? null, laps: race?.laps ?? null,
    winner: race?.winner ?? null, nextAtIn: race?.nextAt ? Math.round((race.nextAt - r.clock) / 1000) : null,
    standings: (race?.standings ?? []).map(s => ({
      pos: s.pos, id: s.id, name: s.name, lap: s.lap, next: s.next,
      prog: Math.round(s.prog ?? 0), finished: s.finishedAt != null, wrongWay: !!s.wrongWay,
    })),
    playerId: r.place.players?.[0]?.state?.tankId ?? null,
    tanks, objectCount: objs.length, meshCount: g.renderer.meshes.size,
    camera: { x: +cam.position.x.toFixed(1), y: +cam.position.y.toFixed(1), z: +cam.position.z.toFixed(1), fov: +cam.fov.toFixed(1) },
    grade: !!g.renderer.composer,
    triangles: g.renderer.renderer.info.render.triangles,
    audio: g.audio?.debugState ? (() => { const a = g.audio.debugState(); return { unlocked: a.unlocked, faults: a.faults, engines: a.engines?.length ?? 0 }; })() : null,
  };
})()`;

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// Another agent editing the tree makes vite reload the page under us, which quietly removes the running
// game between two steps. Before anything that reads game state, wait for it to be back.
async function ensureGame(page) {
  for (let i = 0; i < 120; i++) {
    const ok = await page.evaluate(() => !!window.__tankRally).catch(() => false);
    if (ok) return true;
    await sleep(500);
  }
  return false;
}

async function main() {
  const [w, h] = (flag("--viewport") ?? "1280x720").split("x").map(Number);
  const slow = Number(flag("--slow") ?? 60);

  // A fresh profile directory per run: several agents drive the game at the same time, and Chrome takes
  // a single-instance lock on its user-data-dir, so a shared one makes concurrent runs fail to launch.
  const profile = mkdtempSync(join(tmpdir(), "tank-rally-harness-"));
  const context = await chromium.launchPersistentContext(profile, {
    executablePath: CHROME,
    headless: !has("--headed"),
    viewport: { width: w, height: h },
    args: [
      "--enable-unsafe-swiftshader",       // WebGL in headless
      "--ignore-gpu-blocklist",
      "--autoplay-policy=no-user-gesture-required",
      "--mute-audio",
      "--disable-background-timer-throttling",
    ],
  });
  const page = context.pages()[0] ?? (await context.newPage());

  const logs = [];
  page.on("console", (m) => logs.push(`[${m.type()}] ${m.text()}`.slice(0, 400)));
  page.on("pageerror", (e) => logs.push(`[pageerror] ${e.stack ?? e.message}`.slice(0, 900)));

  let n = 0;
  const shot = async (name) => {
    const file = join(dir, `${name}.png`);
    await page.screenshot({ path: file });
    console.log(`shot ${file}`);
    return file;
  };
  const act = async (step) => {
    const kind = step.do ?? "noop";
    if (kind === "hold") {
      await page.keyboard.down(step.key);
      await sleep(step.ms ?? 1000);
      await page.keyboard.up(step.key);
    } else if (kind === "tap") {
      await page.keyboard.press(step.key);
    } else if (kind === "mouse") await page.mouse.move(step.x, step.y);
    else if (kind === "click") await page.mouse.click(step.x, step.y);
    else if (kind === "wheel") await page.mouse.wheel(0, step.dy ?? 0);
    else if (kind === "wait") await sleep(step.ms ?? 1000);
    else if (kind === "shot") await shot(step.name ?? `frame-${++n}`);
    else if (kind === "eval") { await ensureGame(page); console.log("eval:", JSON.stringify(await page.evaluate(step.js))); }
    else if (kind === "probe") { await ensureGame(page); console.log("probe:", JSON.stringify(await page.evaluate(PROBE))); }
    else if (kind === "viewport") await page.setViewportSize({ width: step.width, height: step.height });
    if (slow) await sleep(slow);
  };

  await page.goto(url, { waitUntil: "domcontentloaded" });

  // Wait for the game to finish booting, or report why it did not.
  let booted = false;
  for (let i = 0; i < 90; i++) {
    const st = await page.evaluate(PROBE).catch(() => null);
    if (st?.booted) { booted = true; break; }
    await sleep(500);
  }
  if (!booted) console.log("WARNING: the game never finished booting within 45 s");

  const wait0 = Number(flag("--wait") ?? 1500);
  if (wait0) await sleep(wait0);

  const plan = flag("--script")
    ? JSON.parse(readFileSync(resolve(ROOT, flag("--script")), "utf8"))
    : [
      ...all("--shot-at").map((s) => { const [ms, name] = s.split(":"); return { do: "wait", ms: Number(ms) - (Number(flag("--wait") ?? 1500)) }; }),
      ...all("--hold").map((s) => { const [key, ms] = s.split(":"); return { do: "hold", key, ms: Number(ms) }; }),
      ...all("--tap").map((key) => ({ do: "tap", key })),
      ...all("--mouse").map((s) => { const [x, y] = s.split(":"); return { do: "mouse", x: +x, y: +y }; }),
      ...all("--click").map((s) => { const [x, y] = s.split(":"); return { do: "click", x: +x, y: +y }; }),
      ...(flag("--shot") ? [{ do: "shot", name: flag("--shot") }] : []),
      ...(flag("--eval") ? [{ do: "eval", js: flag("--eval") }] : []),
      ...(has("--probe") ? [{ do: "probe" }] : []),
    ];

  // --shot-at pairs wait, then photograph: run them in order.
  for (const step of plan) await act(step);
  for (const pair of all("--shot-at")) {
    const [ms, name] = pair.split(":");
    await sleep(Math.max(0, Number(ms) - plan.reduce((a, s) => a + (s.ms ?? 0), 0)));
    await shot(name);
  }

  const errs = logs.filter((l) => /pageerror|\[error\]/i.test(l));
  if (errs.length) {
    console.log(`--- ${errs.length} console error(s) ---`);
    for (const e of [...new Set(errs)].slice(0, 15)) console.log(e);
  }
  writeFileSync(join(dir, "console.log"), logs.join("\n"), "utf8");

  await context.close();
  try { rmSync(profile, { recursive: true, force: true }); } catch { /* the OS will clean the temp dir */ }
}

main().catch((e) => { console.error("harness failed:", e.message); process.exit(1); });