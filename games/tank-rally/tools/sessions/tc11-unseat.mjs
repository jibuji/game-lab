// tc11-unseat.mjs — repro probe for issue #28 (barrel reads as a floating stick; collar unseats from the
// drum on traverse). Holds the player tank still (after 8 s the grid's park rule carries it to the verge,
// where the grass bumps rock the hull a little — both runs equally), commands gun yaws with the cursor,
// waits for the slew to settle, and takes a chase-camera still per yaw. Then fires once and samples the
// barrel's seat offset along the hull forward axis: the stroke's DIRECTION is exact, its size a lower
// bound (first sample lands ~130 ms into the decay). Run against master for the BEFORE set, against the
// fix for the AFTER set:
//   node tools/sessions/tc11-unseat.mjs [tag]     (tag names the shot files, default "run";
//                                                  expects a dev server on PLAYTEST_URL, default :5199)
import { chromium } from "playwright-core";
import { mkdirSync, writeFileSync } from "node:fs";
import { resolve, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const TAG = process.argv[2] || "run";
const URL = process.env.PLAYTEST_URL || "http://localhost:5199/";
const CHROME = process.env.CHROME_PATH || "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe";
const OUT = resolve(dirname(fileURLToPath(import.meta.url)), "..", "..", ".shots", "tc11");
mkdirSync(OUT, { recursive: true });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const log = (...a) => console.log(new Date().toISOString().slice(11, 19), ...a);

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
  const fwd = rotate(me.rotation, { x: 0, y: 0, z: -1 });
  const seat = (a, b, f) => (a.x - b.x) * f.x + (a.y - b.y) * f.y + (a.z - b.z) * f.z;
  return {
    booted: true, phase: race?.phase ?? null,
    helpOpen: r.place.players?.[0]?.state?.helpOpen ?? null,
    me: { id: myId, yaw: me.rotation?.yaw ?? 0, speed: me.state?.speed ?? 0 },
    turretYaw: (br.rotation?.yaw ?? 0) - (me.rotation?.yaw ?? 0),
    gunPitch: br.rotation?.pitch ?? 0,
    // barrel seat: metres from the hull's feet to the mantlet along the hull forward axis (rest ~1.35)
    seat: seat(br.feetPosition, me.feetPosition, fwd),
  };
})()`;

async function main() {
  const { mkdtempSync, rmSync } = await import("node:fs");
  const { tmpdir } = await import("node:os");
  const { join } = await import("node:path");
  const profile = mkdtempSync(join(tmpdir(), "tank-rally-tc11-"));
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
  await page.keyboard.press("h"); await sleep(500);
  for (let i = 0; i < 30; i++) { st = await read(); if (st.helpOpen === false) break; await page.keyboard.press("h"); await sleep(700); }
  for (let i = 0; i < 120 && st?.phase !== "countdown" && st?.phase !== "racing"; i++) { await sleep(1000); st = await read(); }
  for (let i = 0; i < 120 && st?.phase !== "racing"; i++) { await sleep(500); st = await read(); }
  if (st?.phase !== "racing") { log("NEVER RACING", `phase=${st?.phase}`); return end({ error: "never racing", last: st, errors }); }
  log(`racing; holding the grid so the bots clear the frame`);
  await sleep(9000);

  // commanded yaws: cursor x -> gun bearing; the achieved turretYaw is read back and stamped on the file
  const plan = [640, 880, 1060, 1200, 250, 60];
  const shots = [];
  for (const mx of plan) {
    await page.mouse.move(mx, 300);
    await sleep(2000);
    const s = await read();
    const yaw = (s.turretYaw ?? 0).toFixed(1);
    const name = `${TAG}-x${mx}-yaw${yaw}.png`;
    await page.screenshot({ path: join(OUT, name) });
    shots.push({ file: name, mx, turretYaw: s.turretYaw, gunPitch: s.gunPitch, seat: s.seat });
    log(`shot ${name} turretYaw=${yaw} pitch=${s.gunPitch.toFixed(1)} seat=${s.seat.toFixed(2)}`);
  }

  // recoil: fire once dead ahead, sample the barrel's seat at 40 ms while the stroke plays out
  await page.mouse.move(640, 300); await sleep(1500);
  const rest = (await read()).seat;
  await page.mouse.down(); await sleep(90); await page.mouse.up();
  let peak = null, tRead = 0;
  for (let i = 0; i < 15; i++) {
    await sleep(40);
    const s = await read();
    if (peak === null || Math.abs(s.seat - rest) > Math.abs(peak - rest)) peak = s.seat;
    tRead = s.seat;
  }
  const stroke = peak != null ? peak - rest : null;
  log(`recoil: rest seat=${rest.toFixed(3)} peak=${peak?.toFixed(3)} stroke=${stroke?.toFixed(3)} (negative = barrel slams BACK, positive = lunges FORWARD)`);
  return end({ shots, recoil: { rest, peak, settled: tRead, stroke } , errors });

  async function end(result) {
    writeFileSync(join(OUT, `${TAG}-probe.json`), JSON.stringify(result, null, 1));
    if (errors.length) log("PAGE ERRORS:", [...new Set(errors)].slice(0, 4).join(" | "));
    await context.close();
    try { rmSync(profile, { recursive: true, force: true }); } catch {}
    log("done");
  }
}

main().catch((e) => { console.error("probe failed:", e); process.exit(1); });
