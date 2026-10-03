// p4hold.mjs — hold one fixed analog throttle + steer in the running game and report what the tank did.
// The keys a keyboard sends are +1/-1 and nothing between, so a corner can only ever be measured at full
// lock. This writes the two fields input.frame() reads, with the drive keys marked held so the clearing
// pass in Input.frame() leaves them alone, which is the same path a key press uses.
//
//   node tools/p4hold.mjs --steer 0.25 --throttle 1 --seconds 12 --log
import { chromium } from "playwright-core";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const argv = process.argv.slice(2);
const flag = (n) => { const i = argv.indexOf(n); return i >= 0 ? argv[i + 1] : null; };
const has = (n) => argv.includes(n);
const STEER = Number(flag("--steer") ?? 0); // + = right (D)
const THR = Number(flag("--throttle") ?? 1);
const SECONDS = Number(flag("--seconds") ?? 12);
const HZ = Number(flag("--hz") ?? 10);
const CHROME = process.env.CHROME_PATH || "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe";

const DRIVE = `(() => {
  const g = window.__tankRally, R = g.runtime, input = g.input;
  input.keys.add("w"); input.keys.add("s");
  window.__rows = [];
  // Hold "w" and "s" as down so Input.frame() keeps moveZ at +1 instead of clearing it each frame. Do NOT
  // add "a"/"d": with those held, frame() *forces* moveX to +1 (or -1) and every analog steer is overwritten.
  // moveX is safe without them because the clearing pass only zeroes an axis that is exactly -1 or +1, which
  // is why the steer is clamped to 0.98 rather than 1.
  const T = ${THR}, S = ${Math.max(-0.98, Math.min(0.98, STEER))};
  const loop = () => {
    // scripts/tank.js reads m.steer = -moveX, so a right turn (D, moveX +1) is S here.
    input.axes.moveZ = T; input.axes.moveX = -S;
    const P = [...R.objects.values()].find((o) => (o.tags ?? []).includes("tank") && o.controller);
    if (P) {
      const v = Math.hypot(P.velocity.x, P.velocity.z);
      const hdg = Math.atan2(-P.velocity.x, -P.velocity.z) * 180 / Math.PI;
      let err = ((hdg - P.rotation.yaw) % 360 + 540) % 360 - 180;
      window.__rows.push({ t: +(R.clock / 1000).toFixed(2), v: +v.toFixed(2), err: +err.toFixed(1), wy: +P.angularVelocity.y.toFixed(3), d: P.state.__dbg, mx: input.axes.moveX, mz: input.axes.moveZ, nc: Object.entries(P.forces ?? {}).filter(([k, v]) => k[0] === "c" && v).length, x: +P.feetPosition.x.toFixed(1), z: +P.feetPosition.z.toFixed(1) });
      if (window.__rows.length > 4000) window.__rows.splice(0, 2000);
    }
    requestAnimationFrame(loop);
  };
  loop(); return true;
})()`;

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const profile = mkdtempSync(join(tmpdir(), "p4hold-"));
const ctx = await chromium.launchPersistentContext(profile, {
  executablePath: CHROME, headless: true, viewport: { width: 1280, height: 720 },
  args: ["--enable-unsafe-swiftshader", "--ignore-gpu-blocklist", "--mute-audio", "--disable-background-timer-throttling"],
});
const page = ctx.pages()[0] ?? (await ctx.newPage());
page.on("pageerror", (e) => console.log("[pageerror]", (e.stack ?? e.message).slice(0, 400)));
await page.goto("http://localhost:5173/", { waitUntil: "domcontentloaded" });
const READY = "!!(window.__tankRally && [...window.__tankRally.runtime.objects.values()].some(o=>(o.tags??[]).includes('tank')))";
for (let i = 0; i < 90; i++) { if (await page.evaluate(READY).catch(() => false)) break; await sleep(500); }
for (let i = 0; i < 120; i++) { if (await page.evaluate("window.__tankRally.runtime.place.state?.race?.phase") === "racing") break; await sleep(500); }
await page.evaluate(DRIVE);
const rows = [];
const t1 = Date.now();
while (Date.now() - t1 < SECONDS * 1000) {
  rows.push(...await page.evaluate("(()=>{const r=window.__rows??[];return r.splice(0,r.length);})()"));
  await sleep(Math.max(5, 1000 / HZ - (Date.now() - t1) % (1000 / HZ)));
}
await ctx.close();
rmSync(profile, { recursive: true, force: true });

const moving = rows.filter((r) => r.v > 3);
const onRoad = (r) => r.d?.road !== false;
const steady = moving.filter((r) => Math.abs(r.wy) > 0.12 && onRoad(r) && r.v > 8); // the brief's "steady left-hander"
const abs = (a) => a.map((x) => Math.abs(x.err)).sort((x, y) => x - y);
const q = (a, p) => (a.length ? a[Math.min(a.length - 1, Math.floor(a.length * p))] : NaN);
const mean = (a) => (a.length ? a.reduce((x, y) => x + y, 0) / a.length : NaN);
const A = abs(steady), B = abs(moving);
console.log(JSON.stringify({
  steer: STEER, throttle: THR, samples: rows.length,
  clock: [rows[0]?.t, rows[rows.length - 1]?.t],
  vMax: Math.max(...rows.map((r) => r.v)),
  steadyTurnOnRoad: { n: steady.length, vMean: +mean(steady.map((r) => r.v)).toFixed(1), wyMean: +mean(steady.map((r) => r.wy)).toFixed(3), absErrMean: +mean(A).toFixed(1), p50: q(A, 0.5), p95: q(A, 0.95), max: A[A.length - 1] },
  allMoving: { n: moving.length, absErrMean: +mean(B).toFixed(1), p95: q(B, 0.95), max: B[B.length - 1] },
}, null, 1));
if (has("--log")) for (const r of rows) console.log(JSON.stringify(r));
