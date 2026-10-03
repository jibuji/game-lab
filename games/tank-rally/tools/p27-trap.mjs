// p27-trap.mjs — drive the running game and photograph the referee's rescue rule at the north bank.
//
//   node tools/p27-trap.mjs --out .shots/p27/trap-before
//
// Boots, closes the card, waits for GO, puts the player's tank on the road up the north straight so the
// referee records real progress, then parks it 19 m off the centreline on the bank and watches what the
// referee does for --watch ms. Every rescue is logged with where the hull was and where it was put.
//
// This is a measurement rig, not a game feature; it never writes to the tree.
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

const URL_ = flag("--url", "http://localhost:5173/");
const OUT = resolve(ROOT, flag("--out", ".shots/p27/trap"));
mkdirSync(OUT, { recursive: true });
const WATCH = Number(flag("--watch", 45000));
const TAG = flag("--tag", "before");

// the north bank the report names: on the road at (77,-163), 19.3 m off the centreline at (98,-172)
const ON_ROAD = { x: 77, z: -163 };
const ON_BANK = { x: 98, z: -172 };

// helpers that run in the page
const HELPERS = `
  const g = window.__tankRally, r = g.runtime;
  const H = (x, z) => r._terrainApi.heightAt(x, z);
  const me = () => r.objects.get(r.place.players[0].state.tankId);
  window.__p27 = {
    put(x, z, yaw, v) {
      const t = me(); if (!t) return null;
      t.feetPosition = { x, y: H(x, z) + 0.6, z };
      t.rotation = { yaw, pitch: 0, roll: 0 };
      t.velocity = { x: Math.sin(yaw*Math.PI/180) * -(v||0), y: 0, z: Math.cos(yaw*Math.PI/180) * -(v||0) };
      t.angularVelocity = { x: 0, y: 0, z: 0 };
      t.state.stunUntil = 0;
      return { x, z, yaw };
    },
    read() {
      const t = me(); if (!t) return null;
      const f = t.feetPosition, st = r.place.state.race?.standings?.find(s => s.id === t.id);
      return {
        clock: +r.clock.toFixed(0), x: +f.x.toFixed(1), y: +f.y.toFixed(1), z: +f.z.toFixed(1),
        speed: +Math.hypot(t.velocity?.x ?? 0, t.velocity?.z ?? 0).toFixed(1),
        rescues: t.state.rescues ?? 0, resets: t.state.resets ?? 0,
        prog: st?.prog ?? 0, lap: st?.lap ?? 0, pos: st?.pos ?? 0, rescuedAt: st?.rescuedAt ?? null,
        item: t.state.item ?? null, frozen: !!t.state.frozen,
      };
    },
    stamp() {
      const a = g.renderer ? null : null;
      return { rescueCfg: r._raceCfg ?? null };
    },
  };
  "ok"`;

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function main() {
  const [w, h] = (flag("--viewport", "1280x720")).split("x").map(Number);
  const profile = mkdtempSync(join(tmpdir(), "tank-rally-p27-"));
  const context = await chromium.launchPersistentContext(profile, {
    executablePath: CHROME, headless: !has("--headed"), viewport: { width: w, height: h },
    args: ["--enable-unsafe-swiftshader", "--ignore-gpu-blocklist", "--autoplay-policy=no-user-gesture-required",
      "--mute-audio", "--disable-background-timer-throttling"],
  });
  const page = context.pages()[0] ?? (await context.newPage());
  const logs = [];
  page.on("console", (m) => logs.push(`[${m.type()}] ${m.text()}`.slice(0, 400)));
  page.on("pageerror", (e) => logs.push(`[pageerror] ${(e.stack ?? e.message)}`.slice(0, 600)));
  const shot = async (name) => { const f = join(OUT, `${name}.png`); await page.screenshot({ path: f }); console.log("shot", f); };

  // the served config, stamped out of the live module: a number quoted from disk is not the number the
  // game is running, and this project has served a pre-edit build twice.
  const stamp = () => page.evaluate(async () => {
    // ?import is vite's own transform of the data file — the same bytes the game's ES import receives.
    const R = (await import("/scripts/lib/data/race.yml?import")).default;
    const I = (await import("/scripts/lib/data/items.yml?import")).default;
    const T = (await import("/scripts/lib/data/tank.yml?import")).default;
    return { rescue: R.rescue, idleMs: R.idleMs, rollMs: I.boxes?.rollMs, lobBands: I.lob?.bands, turboSeconds: T.turboSeconds, turboRefill: T.turboRefill };
  });

  await page.goto(URL_, { waitUntil: "domcontentloaded" });
  for (let i = 0; i < 90; i++) { if (await page.evaluate(() => !!window.__tankRally).catch(() => false)) break; await sleep(500); }
  await sleep(600);
  const cfg = await stamp();
  console.log("SERVED CONFIG", JSON.stringify(cfg));

  const boot = async () => {
    for (let i = 0; i < 120; i++) { if (await page.evaluate(() => !!window.__tankRally).catch(() => false)) break; await sleep(500); }
    await sleep(600);
    if (!has("--keep-help")) { await page.keyboard.press("h").catch(() => {}); await sleep(300); }
    await page.evaluate(HELPERS);
    for (let i = 0; i < 120; i++) {
      if (await page.evaluate(() => window.__tankRally?.runtime?.place?.state?.race?.phase === "racing").catch(() => false)) break;
      await sleep(250);
    }
    await sleep(400);
  };

  // --- 1. give the referee real progress up the north straight, so m.spot is a place it has actually been.
  // --seed parks it at standstill on a named on-road point first (so m.spot is that point and nothing
  // further), --drive runs it in from behind at speed instead.
  const segA = { x: 20, z: -130 }, segB = { x: 80, z: -165 };
  const L = Math.hypot(segB.x - segA.x, segB.z - segA.z);
  const tx = (segB.x - segA.x) / L, tz = (segB.z - segA.z) / L;
  const yaw = (Math.atan2(-tx, -tz) * 180) / Math.PI;
  const read = () => page.evaluate(() => window.__p27.read()).catch((e) => { throw new Error("PAGE RELOADED: " + e.message); });

  for (let attempt = 0; attempt < 5; attempt++) {
    try {
      await boot();
      if (flag("--seed", "drive") === "drive") {
        const startX = ON_ROAD.x - tx * 90, startZ = ON_ROAD.z - tz * 90;
        await page.evaluate(([x, z, y, s]) => window.__p27.put(x, z, y, s), [startX, startZ, yaw, 16]);
        await page.keyboard.down("w");
        for (let i = 0; i < 120; i++) { const s = await read(); if (s && Math.hypot(s.x - ON_ROAD.x, s.z - ON_ROAD.z) < 6) break; await sleep(80); }
        await page.keyboard.up("w");
        await page.keyboard.down("s"); await sleep(1400); await page.keyboard.up("s"); await sleep(500);
      } else {
        await page.evaluate(([x, z, y]) => window.__p27.put(x, z, y, 0), [ON_ROAD.x, ON_ROAD.z, yaw]);
        await sleep(1500);
      }
      const onRoad = await read();
      console.log("ON ROAD", JSON.stringify(onRoad));
      await shot(`${TAG}-1-onroad`);

      // --- 2. park it on the bank and let the referee work
      await page.evaluate(([x, z]) => window.__p27.put(x, z, 0, 0), [ON_BANK.x, ON_BANK.z]);
      const t0 = Date.now();
      const trace = [];
      let rescues = 0, firstRescueAt = null;
      const shots = new Set();
      while (Date.now() - t0 < WATCH) {
        const s = await read();
        trace.push(s);
        if (s && s.rescues > rescues) {
          rescues = s.rescues;
          const dtS = ((Date.now() - t0) / 1000).toFixed(1);
          const idx = trace.length - 1;
          const before = trace[idx - 1] ?? s;
          console.log(`RESCUE ${rescues} @${dtS}s  from (${before.x},${before.z}) -> (${s.x},${s.z})  moved ${Math.hypot(s.x - before.x, s.z - before.z).toFixed(1)} m  prog=${s.prog}`);
          if (firstRescueAt == null) firstRescueAt = Date.now() - t0;
          const k = Math.min(6, rescues);
          if (!shots.has(k)) { shots.add(k); await shot(`${TAG}-2-rescue-${k}`); }
        }
        await sleep(100);
      }
      const end = await read();
      console.log("END", JSON.stringify(end));
      console.log(`SUMMARY tag=${TAG} rescues=${end?.rescues} firstRescueAt=${firstRescueAt}ms windowMs=${WATCH}`);
      const spots = new Map();
      let prev = null;
      for (const s of trace) {
        if (prev && s.rescues > prev.rescues) { const k = `${s.x},${s.z}`; spots.set(k, (spots.get(k) ?? 0) + 1); }
        prev = s;
      }
      console.log("SNAP SPOTS", JSON.stringify([...spots.entries()]));
      const prog0 = trace.find((s) => s.rescues === 0)?.prog, prog1 = end?.prog;
      console.log(`PROG before=${prog0} after=${prog1} delta=${prog1 - prog0}`);
      writeFileSync(join(OUT, `trace-${TAG}.json`), JSON.stringify(trace, null, 0), "utf8");
      await shot(`${TAG}-3-end`);
      break;
    } catch (e) {
      console.log(`attempt ${attempt + 1} lost the page (${e.message}); rebooting`);
      for (const k of ["w", "a", "d", "s"]) await page.keyboard.up(k).catch(() => {});
    }
  }
  const errs = logs.filter((l) => /pageerror|\[error\]/i.test(l));
  if (errs.length) { console.log(`--- ${errs.length} error(s) ---`); for (const e of [...new Set(errs)].slice(0, 10)) console.log(e); }
  const rl = [...new Set(logs.filter((l) => /\[tank-rally\]/.test(l)))];
  if (rl.length) { console.log("--- runtime log ---"); for (const l of rl.slice(0, 20)) console.log(l.slice(0, 260)); }
  writeFileSync(join(OUT, "console.log"), logs.join("\n"), "utf8");
  await context.close();
  try { rmSync(profile, { recursive: true, force: true }); } catch {}
}
main().catch((e) => { console.error("rig failed:", e.stack); process.exit(1); });
