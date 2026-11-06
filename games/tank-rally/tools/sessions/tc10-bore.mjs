// tc10-bore.mjs — decisive two-branch probe for PR #21 / issue #17 symptom 1.
// Drive far from the origin, wrap rt.spawn, fire once, and compare the shell's exact spawn
// spec against three hypotheses: world-muzzle oracle (master's bore), raw-local-as-world
// (issue #17's root-cause claim), and hull+world double-compose (PR #21's formula).
//   node tools/sessions/tc10-bore.mjs   (expects a dev server on PLAYTEST_URL, default :5199)
import { chromium } from "playwright-core";
import { mkdirSync, writeFileSync } from "node:fs";
import { resolve, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const URL = process.env.PLAYTEST_URL || "http://localhost:5199/";
const CHROME = process.env.CHROME_PATH || "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe";
const OUT = resolve(dirname(fileURLToPath(import.meta.url)), "..", "..", ".shots", "tc10");
mkdirSync(OUT, { recursive: true });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const log = (...a) => console.log(new Date().toISOString().slice(11, 19), ...a);

const SETUP = `(() => {
  const g = window.__tankRally;
  if (!g?.runtime) return { booted: false };
  const r = g.runtime;
  if (!r.__tc10) {
    r.__tc10 = { spawns: [] };
    const d2r = Math.PI / 180;
    const rotate = (rot, v) => {
      const { yaw = 0, pitch = 0, roll = 0 } = rot ?? {};
      const cy = Math.cos(yaw * d2r), sy = Math.sin(yaw * d2r);
      let x = v.x * cy + v.z * sy, z = -v.x * sy + v.z * cy, y = v.y;
      if (pitch) { const cp = Math.cos(pitch * d2r), sp = Math.sin(pitch * d2r); const y2 = y * cp - z * sp; z = y * sp + z * cp; y = y2; }
      if (roll) { const cr = Math.cos(roll * d2r), sr = Math.sin(roll * d2r); const x2 = x * cr - y * sr; y = x * sr + y * cr; x = x2; }
      return { x, y, z };
    };
    const orig = r.spawn.bind(r);
    r.spawn = (...a) => {
      const spec = a.find((x) => x && typeof x === "object" && (x.tags ?? []).includes("shell"));
      if (spec) {
        const own = spec.state?.ownerId ?? null;
        const br = own != null ? r.getObject(own + "/barrel") : null;
        r.__tc10.spawns.push({
          ownerId: own,
          feetPosition: { ...spec.feetPosition },
          barrelAt: br ? { at: { ...br.feetPosition }, rotation: { ...br.rotation }, raw: { ...r.objects.get(own + "/barrel").feetPosition } } : null,
          t: performance.now(),
        });
      }
      return orig(...a);
    };
  }
  return { booted: true };
})()`;

const READ = `(() => {
  const g = window.__tankRally, r = g?.runtime;
  if (!r) return { booted: false };
  const race = r.place.state?.race ?? null;
  const myId = r.place.players?.[0]?.state?.tankId ?? null;
  const me = myId != null ? r.getObject(myId) : null;
  const br = myId != null ? r.getObject(myId + "/barrel") : null;
  if (!me || !br) return { booted: true, phase: race?.phase ?? null, me: null };
  const d2r = Math.PI / 180;
  const rotate = (rot, v) => {
    const { yaw = 0, pitch = 0, roll = 0 } = rot ?? {};
    const cy = Math.cos(yaw * d2r), sy = Math.sin(yaw * d2r);
    let x = v.x * cy + v.z * sy, z = -v.x * sy + v.z * cy, y = v.y;
    if (pitch) { const cp = Math.cos(pitch * d2r), sp = Math.sin(pitch * d2r); const y2 = y * cp - z * sp; z = y * sp + z * cp; y = y2; }
    if (roll) { const cr = Math.cos(roll * d2r), sr = Math.sin(roll * d2r); const x2 = x * cr - y * sr; y = x * sr + y * cr; x = x2; }
    return { x, y, z };
  };
  const add = (a, b) => ({ x: a.x + b.x, y: a.y + b.y, z: a.z + b.z });
  const BARREL_LEN = 3.5;
  const hull = { ...me.feetPosition };
  const at = { ...br.feetPosition };                 // handle: world mantlet
  const rawLocal = (() => { const o = r.objects.get(myId + "/barrel"); return { ...o.feetPosition }; })();
  const dir = rotate(br.rotation, { x: 0, y: 0, z: -1 });
  const muzzle = add(at, { x: dir.x * BARREL_LEN, y: dir.y * BARREL_LEN, z: dir.z * BARREL_LEN });
  const rawAsWorld = add(rawLocal, { x: dir.x * BARREL_LEN, y: dir.y * BARREL_LEN, z: dir.z * BARREL_LEN });
  const at2 = add(hull, rotate(me.rotation, at));    // PR #21: world point composed a second time
  const doubled = add(at2, { x: dir.x * BARREL_LEN, y: dir.y * BARREL_LEN, z: dir.z * BARREL_LEN });
  return {
    booted: true, phase: race?.phase ?? null, spawns: r.__tc10?.spawns?.length ?? 0, helpOpen: r.place.players?.[0]?.state?.helpOpen ?? null,
    me: { id: myId, ...hull, yaw: me.rotation?.yaw ?? 0, shots: me.state?.shotsFired ?? 0 },
    barrelRaw: rawLocal, barrelHandle: at, barrelYaw: br.rotation?.yaw ?? 0,
    oracle: { muzzle, rawAsWorld, doubled },
  };
})()`;

async function main() {
  const { mkdtempSync, rmSync } = await import("node:fs");
  const { tmpdir } = await import("node:os");
  const { join } = await import("node:path");
  const profile = mkdtempSync(join(tmpdir(), "tank-rally-tc10-"));
  const context = await chromium.launchPersistentContext(profile, {
    executablePath: CHROME, headless: true, viewport: { width: 1280, height: 720 },
    args: ["--enable-unsafe-swiftshader", "--ignore-gpu-blocklist", "--autoplay-policy=no-user-gesture-required", "--mute-audio", "--disable-background-timer-throttling"],
  });
  const page = context.pages()[0] ?? (await context.newPage());
  const errors = [];
  page.on("pageerror", (e) => errors.push(`pageerror: ${e.message.slice(0, 300)}`));
  page.on("console", (m) => { if (m.type() === "error") errors.push(`console: ${m.text().slice(0, 300)}`); });
  const read = async () => { try { return await page.evaluate(READ); } catch (e) { return { booted: false, evalError: String(e).slice(0, 200) }; } };

  await page.goto(URL, { waitUntil: "domcontentloaded" });
  let st = null, t0 = Date.now();
  while (Date.now() - t0 < 120000) { st = await read(); if (st?.booted) break; await sleep(1000); }
  if (!st?.booted) { log("NEVER BOOTED", JSON.stringify(st)); return end({ error: "never booted", last: st, errors }); }
  await page.evaluate(SETUP); // install the spawn capture BEFORE any shell can exist
  await page.keyboard.press("h"); await sleep(500);
  for (let i = 0; i < 30; i++) { st = await read(); if (st.helpOpen === false) break; await page.keyboard.press("h"); await sleep(700); }
  log(`help closed: helpOpen=${st.helpOpen} phase=${st.phase}`);
  for (let i = 0; i < 120 && st?.phase !== "countdown" && st?.phase !== "racing"; i++) {
    await sleep(1000); st = await read();
    if (i % 15 === 0) log(`wait countdown: phase=${st?.phase} err=${errors.length} ${errors[0] ?? ""}`);
  }
  for (let i = 0; i < 120 && st?.phase !== "racing"; i++) { await sleep(500); st = await read(); }
  if (st?.phase !== "racing") {
    await page.screenshot({ path: join(OUT, "stuck.png") });
    const body = await page.evaluate(() => (document.body?.innerText ?? "").slice(0, 400));
    log("NEVER RACING", `phase=${st?.phase}`, `body=${JSON.stringify(body)}`, `errors=${errors.length}`);
    return end({ error: "never racing", last: st, body, errors });
  }

  await page.keyboard.down("w"); await sleep(5500); await page.keyboard.up("w"); await sleep(800);
  await page.mouse.move(640, 300); await sleep(600);

  const pre = await read();
  if (pre.spawns > 0) { log(`note: ${pre.spawns} shells already in flight (bots)`); }
  log(`pre: me=(${pre.me.x},${pre.me.y},${pre.me.z}) yaw=${pre.me.yaw} barrelHandle=(${pre.barrelHandle.x},${pre.barrelHandle.y},${pre.barrelHandle.z}) barrelRaw=(${pre.barrelRaw.x},${pre.barrelRaw.y},${pre.barrelRaw.z})`);
  log(`oracle: muzzle=(${pre.oracle.muzzle.x.toFixed(2)},${pre.oracle.muzzle.y.toFixed(2)},${pre.oracle.muzzle.z.toFixed(2)}) rawAsWorld=(${pre.oracle.rawAsWorld.x.toFixed(2)},${pre.oracle.rawAsWorld.y.toFixed(2)},${pre.oracle.rawAsWorld.z.toFixed(2)}) doubled=(${pre.oracle.doubled.x.toFixed(2)},${pre.oracle.doubled.y.toFixed(2)},${pre.oracle.doubled.z.toFixed(2)})`);

  const n0 = pre.spawns;
  await page.mouse.down(); await sleep(90); await page.mouse.up();
  let seen = false;
  for (let i = 0; i < 40; i++) {
    await sleep(50);
    const s = await read();
    if (s.spawns > n0) { seen = true; break; }
  }
  if (!seen) { log("NO SPAWN CAPTURED"); return end({ error: "no spawn", pre, errors }); }
  const all = await page.evaluate(() => window.__tankRally.runtime.__tc10.spawns);
  const mine = all.filter((s) => s.ownerId === pre.me.id);
  const cap2 = mine.at(-1);
  if (!cap2?.barrelAt) { log("NO PLAYER SHELL CAPTURED"); return end({ error: "no player shell", pre, all, errors }); }
  const d2r = Math.PI / 180;
  const rotate = (rot, v) => {
    const { yaw = 0, pitch = 0, roll = 0 } = rot ?? {};
    const cy = Math.cos(yaw * d2r), sy = Math.sin(yaw * d2r);
    let x = v.x * cy + v.z * sy, z = -v.x * sy + v.z * cy, y = v.y;
    if (pitch) { const cp = Math.cos(pitch * d2r), sp = Math.sin(pitch * d2r); const y2 = y * cp - z * sp; z = y * sp + z * cp; y = y2; }
    if (roll) { const cr = Math.cos(roll * d2r), sr = Math.sin(roll * d2r); const x2 = x * cr - y * sr; y = x * sr + y * cr; x = x2; }
    return { x, y, z };
  };
  const add = (a, b) => ({ x: a.x + b.x, y: a.y + b.y, z: a.z + b.z });
  const BL = 3.5;
  const spawn = cap2.feetPosition, at = cap2.barrelAt.at, raw = cap2.barrelAt.raw, brot = cap2.barrelAt.rotation;
  const dir = rotate(brot, { x: 0, y: 0, z: -1 });
  const muzzleTick = add(at, { x: dir.x * BL, y: dir.y * BL, z: dir.z * BL });
  const rawAsWorldTick = add(raw, { x: dir.x * BL, y: dir.y * BL, z: dir.z * BL });
  const doubledTick = add(add(pre.me, rotate({ yaw: pre.me.yaw }, at)), { x: dir.x * BL, y: dir.y * BL, z: dir.z * BL });
  const d = (a, b) => Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);
  const dists = {
    toMuzzleAtFireTick: d(spawn, muzzleTick),
    toRawAsWorldAtFireTick: d(spawn, rawAsWorldTick),
    toDoubledAtFireTick: d(spawn, doubledTick),
    toHull: Math.hypot(spawn.x - pre.me.x, spawn.z - pre.me.z),
  };
  log(`playerShell spawn=(${spawn.x.toFixed(2)},${spawn.y.toFixed(2)},${spawn.z.toFixed(2)}) barrelAtFire=(${at.x.toFixed(2)},${at.y.toFixed(2)},${at.z.toFixed(2)}) barrelRotYaw=${brot.yaw?.toFixed(1)}`);
  log(`dist: muzzle@tick=${dists.toMuzzleAtFireTick.toFixed(3)}m rawAsWorld@tick=${dists.toRawAsWorldAtFireTick.toFixed(2)}m doubled@tick=${dists.toDoubledAtFireTick.toFixed(2)}m hull=${dists.toHull.toFixed(2)}m`);
  const verdict = dists.toMuzzleAtFireTick < 8 ? "MASTER-SEMANTICS (world muzzle)" : dists.toDoubledAtFireTick < 8 ? "PR21-SEMANTICS (double compose)" : dists.toRawAsWorldAtFireTick < 8 ? "RAW-LOCAL-AS-WORLD (issue 17 claim)" : "UNCLASSIFIED";
  log(`verdict: ${verdict}`);
  return end({ pre, spawn, barrelAt: cap2.barrelAt, dists, verdict, errors });

  async function end(result) {
    writeFileSync(join(OUT, "probe.json"), JSON.stringify(result, null, 1));
    if (errors.length) log("PAGE ERRORS:", [...new Set(errors)].slice(0, 4).join(" | "));
    await context.close();
    try { rmSync(profile, { recursive: true, force: true }); } catch {}
    log("done");
  }
}

main().catch((e) => { console.error("probe failed:", e); process.exit(1); });
