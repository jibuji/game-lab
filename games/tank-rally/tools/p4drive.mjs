// p4drive.mjs — drive a whole lap of the circuit from a headless Chrome and log what the tank did.
//
// The autopilot below writes the SAME two fields a keyboard writes (input.axes.moveX / moveZ), so it drives
// through the real onInput path with no privileged access: it is a steering line, not a physics override.
// It exists because a fixed key-hold script cannot hold a 60 m corner and a hand-timed one repeats badly.
//
//   node tools/p4drive.mjs --seconds 30 --shot-at 6:accel 12:corner --log
//
// Options
//   --seconds n      how long to drive (default 25)
//   --log            one JSON line per sample (t, speed, heading-vs-velocity error, offset from centreline)
//   --hz n           sample rate (default 10)
//   --limit n        target speed cap in m/s the autopilot slows for corners (default 22)
//   --offset n       metres off the centreline the autopilot aims for (default 0)
//   --shot-at ms:name   screenshot at that many ms after the countdown clears
//   --dir d          screenshot folder (default .shots/p4drive)
//   --turbo          hold Shift
//   --flip           drive the other way round by aiming for the tangent on the wrong side (for a left-hander)
import { chromium } from "playwright-core";
import { mkdirSync, mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";

const argv = process.argv.slice(2);
const flag = (n) => { const i = argv.indexOf(n); return i >= 0 ? argv[i + 1] : null; };
const has = (n) => argv.includes(n);
const all = (n) => argv.reduce((a, v, i) => (v === n ? [...a, argv[i + 1]] : a), []);
const DIR = resolve(process.cwd(), flag("--dir") ?? ".shots/p4drive");
mkdirSync(DIR, { recursive: true });
const SECONDS = Number(flag("--seconds") ?? 25);
const HZ = Number(flag("--hz") ?? 10);
const CHROME = process.env.CHROME_PATH || "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe";

// --shot-when <js>:<name>  photograph the frame when a predicate first becomes true. The predicate is
//   evaluated in the page's own frame loop (see the AUTOPILOT string): two tanks meeting go from 6 m apart to
//   fully overlapping in a third of a second, and polling from Node at 3 Hz misses every one of them.
const shotConds = all("--shot-when").map((s) => { const i = s.lastIndexOf(":"); return { js: s.slice(0, i), name: s.slice(i + 1), hit: 0 }; });
// The racing line, read out of track.yml here so the page never has to import a .yml itself.
const TRACK_POINTS = (() => {
  const lines = readFileSync(resolve(process.cwd(), "scripts/lib/data/track.yml"), "utf8").split(/\r?\n/);
  const i = lines.findIndex((l) => /^points:/.test(l));
  const out = [];
  for (let j = i + 1; j < lines.length; j++) {
    const m = lines[j].match(/^\s*-\s*\[\s*(-?[\d.]+)\s*,\s*(-?[\d.]+)\s*\]/);
    if (!m) break;
    out.push({ x: Number(m[1]), z: Number(m[2]) });
  }
  if (out.length < 8) throw new Error("could not read the racing line out of track.yml");
  return out;
})();

const AUTOPILOT = `(() => {
  const PTS = ${JSON.stringify(TRACK_POINTS)};
  const CONDS = ${JSON.stringify(shotConds)};
  const SEG = PTS.map((a, i) => { const b = PTS[(i + 1) % PTS.length]; return { a, b, dx: b.x - a.x, dz: b.z - a.z, L2: (b.x - a.x) ** 2 + (b.z - a.z) ** 2 }; });
  // cumulative length, so a look-ahead is measured in metres along the racing line
  const AT = [0]; for (const s of SEG) AT.push(AT[AT.length - 1] + Math.sqrt(s.L2));
  const TOTAL = AT[AT.length - 1];
  const at = (d) => { let s = ((d % TOTAL) + TOTAL) % TOTAL; let i = 0; while (i < SEG.length && AT[i + 1] < s) i++; const t = (s - AT[i]) / Math.sqrt(SEG[i].L2); const L = Math.sqrt(SEG[i].L2); return { i, p: { x: SEG[i].a.x + SEG[i].dx * t, z: SEG[i].a.z + SEG[i].dz * t }, tx: SEG[i].dx, tz: SEG[i].dz, nx: -SEG[i].dz / L, nz: SEG[i].dx / L, s }; };
  const nearest = (p) => { let best = null; for (let i = 0; i < SEG.length; i++) { const S = SEG[i], t = Math.max(0, Math.min(1, ((p.x - S.a.x) * S.dx + (p.z - S.a.z) * S.dz) / S.L2)); const x = S.a.x + S.dx * t, z = S.a.z + S.dz * t; const L = Math.sqrt(S.L2); const d = Math.hypot(p.x - x, p.z - z); if (!best || d < best.d) best = { d, s: AT[i] + t * L, p: { x, z }, nx: -S.dz / L, nz: S.dx / L }; } return best; };
  const g = window.__tankRally, R = g.runtime, input = g.input;
  // Hold "w"/"s" as "down" so Input.frame() stops zeroing moveZ between frames. "a"/"d" must NOT be held:
  // with them down, frame() forces moveX to a hard +1/-1 and every analog steer is overwritten. moveX is safe
  // without them because the clearing pass only zeroes an axis that is exactly -1 or +1 — hence the 0.98 clamp.
  input.keys.add("w"); input.keys.add("s");
  const K = ${JSON.stringify({ limit: Number(flag("--limit") ?? 22), offset: Number(flag("--offset") ?? 0), flip: has("--flip"), turbo: has("--turbo") })};
  window.__log = [];
  const drive = () => {
    const P = [...R.objects.values()].find((o) => (o.tags ?? []).includes("tank") && o.controller);
    if (!P) return void (input.axes.moveZ = 0, input.axes.moveX = 0);
    const f = P.feetPosition, v = Math.hypot(P.velocity.x, P.velocity.z);
    const n = nearest(f);
    // steer: aim at a point measured in metres down the racing line, so it tightens as you slow
    // Stanley steering: follow the racing line's heading, corrected by how far off the line the tank is. A pure
    // look-ahead law saturates on a 20 m road and the autopilot drives in circles; this one holds a line.
    const horizon = 14;
    const a = at(n.s + 4), b = at(n.s + 4 + horizon);
    const lineYaw = Math.atan2(-(b.p.x - a.p.x), -(b.p.z - a.p.z)) * 180 / Math.PI;
    const cross = (f.x - n.p.x) * n.nx + (f.z - n.p.z) * n.nz; // signed metres off the line
    let he = ((lineYaw - P.rotation.yaw) % 360 + 540) % 360 - 180;
    if (K.flip) { he = -he; }
    const stanley = he + Math.atan2(1.7 * (K.flip ? -cross : cross), v + 4) * 180 / Math.PI;
    // scripts/tank.js negates moveX (moveX +1 is D, a negative yaw rate), so the sign flips here.
    const damp = -P.angularVelocity.y * 180 / Math.PI;
    const steer = Math.max(-0.98, Math.min(0.98, -(stanley + damp * 0.45) / 42));
    // speed cap from the curvature of the next 50 m of the racing line
    const c0 = at(n.s + 6), c1 = at(n.s + 56);
    let turn = Math.atan2(-(c1.p.x - c0.p.x), -(c1.p.z - c0.p.z)) - Math.atan2(-c0.tx, -c0.tz);
    turn = ((turn * 180 / Math.PI) % 360 + 540) % 360 - 180;
    const curv = Math.abs(turn) * Math.PI / 180 / 50;
    const vmax = Math.min(K.limit, curv > 1e-4 ? Math.sqrt(11 / curv) : 99);
    const thr = v < vmax - 0.6 ? 1 : v > vmax + 1.4 ? -0.75 : v < vmax + 0.6 ? 0.25 : 0;
    input.axes.moveZ = thr; input.axes.moveX = steer;
    const hdg = Math.atan2(-P.velocity.x, -P.velocity.z) * 180 / Math.PI;
    let err = ((hdg - P.rotation.yaw) % 360 + 540) % 360 - 180;
    // nearest rival, so a lap can be read for contact as well as for line and speed
    let near = 1e9, nearV = 0;
    for (const o of R.objects.values()) {
      if (o === P || !(o.tags ?? []).includes("tank")) continue;
      const d = Math.hypot(o.feetPosition.x - f.x, o.feetPosition.z - f.z);
      if (d < near) { near = d; nearV = Math.hypot(o.velocity?.x ?? 0, o.velocity?.z ?? 0); }
    }
    window.__log.push({ t: +((R.clock) / 1000).toFixed(2), v: +v.toFixed(2), err: +err.toFixed(1), off: +n.d.toFixed(1), s: +n.s.toFixed(0), thr, steer: +steer.toFixed(2), wy: +(P.angularVelocity.y).toFixed(2), near: +near.toFixed(1), nearV: +nearV.toFixed(1) });    if (window.__log.length > 4000) window.__log.splice(0, 2000);
    // Shot conditions are evaluated HERE, in the page's own frame loop, not from Node: two tanks meeting
    // pass from 6 m apart to fully overlapping inside a third of a second, and a 3 Hz poll from outside
    // misses every one of them. Each condition latches the clock the first time it is true.
    for (const c of CONDS) { if (!c.hit) { try { if (eval(c.js)) { c.hit = R.clock; window.__shots ??= []; window.__shots.push(c.name); } } catch (e) { c.hit = -1; } } }
    requestAnimationFrame(drive);
  };
  drive();
  return true;
})()`;
const SAMPLE = `(()=>{const R=window.__tankRally.runtime;const P=[...R.objects.values()].find(o=>(o.tags??[]).includes('tank')&&o.controller);return {race:R.place.state?.race?.phase,lap:R.place.state?.race?.lap,t:R.clock,player:P?.id}})()`;

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function main() {
  const profile = mkdtempSync(join(tmpdir(), "p4drive-"));
  const context = await chromium.launchPersistentContext(profile, {
    executablePath: CHROME, headless: true, viewport: { width: 1280, height: 720 },
    args: ["--enable-unsafe-swiftshader", "--ignore-gpu-blocklist", "--mute-audio", "--disable-background-timer-throttling"],
  });
  const page = context.pages()[0] ?? (await context.newPage());
  page.on("pageerror", (e) => console.log("[pageerror]", (e.stack ?? e.message).slice(0, 500)));
  await page.goto("http://localhost:5173/", { waitUntil: "domcontentloaded" });

  const READY = "!!(window.__tankRally && [...window.__tankRally.runtime.objects.values()].some(o=>(o.tags??[]).includes('tank')))";
  for (let i = 0; i < 90; i++) { if (await page.evaluate(READY).catch(() => false)) break; await sleep(500); }
  // wait for the countdown, then clear the how-to-play card so the frame is the race
  for (let i = 0; i < 120; i++) { if (await page.evaluate("window.__tankRally.runtime.place.state?.race?.phase") === "racing") break; await sleep(500); }
  await page.keyboard.press("h").catch(() => {});
  if (has("--turbo")) await page.keyboard.down("Shift").catch(() => {});
  const t0 = Date.now();
  await page.evaluate(AUTOPILOT);
  const t1 = Date.now();

  const shots = all("--shot-at").map((s) => { const [ms, name] = s.split(":"); return { at: Number(ms), name }; }).sort((a, b) => a.at - b.at);
  // Summary, not a row per frame: headless software rendering plus a console line per row slows the page
  // down enough to change what is being measured.
  const acc = { n: 0, sumAbsErr: 0, maxAbsErr: 0, maxV: 0, minV: 999, maxOff: 0, sumV: 0, t0: null, t1: null, nearMin: 1e9, nearAt: null, nearV: null, nearV2: null, maxTankV: 0 };
  const turnErr = []; // rows while actually turning, which is the number the brief asks for
  for (let i = 0; i < SECONDS * HZ; i++) {
    const el = Date.now() - t1;
    while (shots.length && shots[0].at <= el) { await page.screenshot({ path: join(DIR, `${shots[0].name}.png`) }); console.log(`shot ${shots[0].name}`); shots.shift(); }
    const fired = await page.evaluate("(()=>{const s=window.__shots??[];window.__shots=[];return s;})()");
    for (const name of fired) { await page.screenshot({ path: join(DIR, `${name}.png`) }); console.log(`shot ${name}`); }
    const rows = await page.evaluate(`(()=>{const l=window.__log??[];const r=l.splice(0,l.length);return r;})()`);
    if (has("--log")) {
      for (const r of rows) {
        if (r.v < 2) continue;
        acc.n++; acc.sumAbsErr += Math.abs(r.err); acc.maxAbsErr = Math.max(acc.maxAbsErr, Math.abs(r.err));
        acc.maxV = Math.max(acc.maxV, r.v); acc.minV = Math.min(acc.minV, r.v); acc.sumV += r.v; acc.maxOff = Math.max(acc.maxOff, r.off);
        const fast = Math.max(r.v, r.nearV ?? 0);
        if (fast > acc.maxTankV) { acc.maxTankV = +fast.toFixed(1); acc.fastIsPlayer = r.v >= (r.nearV ?? 0); }
        if (r.near < acc.nearMin) { acc.nearMin = r.near; acc.nearAt = r.t; acc.nearV = r.v; acc.nearV2 = r.nearV; }
        if (acc.t0 == null) acc.t0 = r.t;
        acc.t1 = r.t;
        if (has("--trace") && r.t - (acc.lastTrace ?? -9) >= 1) { acc.lastTrace = r.t; console.log("trace", JSON.stringify(r)); }
        if (Math.abs(r.wy) > 0.25 && r.v > 12) turnErr.push(Math.abs(r.err));
      }
    }
    await sleep(Math.max(5, 1000 / HZ - (Date.now() - t1) % (1000 / HZ)));
  }
  while (shots.length) { await page.screenshot({ path: join(DIR, `${shots[0].name}.png`) }); console.log(`shot ${shots[0].name}`); shots.shift(); }
  const mean = (a) => (a.length ? a.reduce((x, y) => x + y, 0) / a.length : NaN);
  const sorted = [...turnErr].sort((a, b) => a - b);
  console.log(JSON.stringify({
    rows: acc.n, clockFrom: acc.t0, clockTo: acc.t1, nearMin: acc.nearMin, nearAt: acc.nearAt,
    playerVAtContact: acc.nearV, rivalVAtContact: acc.nearV2, maxAnyTankV: acc.maxTankV, fastestWasPlayer: acc.fastIsPlayer,
    vMean: +(acc.sumV / Math.max(1, acc.n)).toFixed(2), vMax: +acc.maxV.toFixed(2), vMin: +acc.minV.toFixed(2),
    maxOffCentreline: +acc.maxOff.toFixed(1),
    absErrMean: +(acc.sumAbsErr / Math.max(1, acc.n)).toFixed(1), absErrMax: +acc.maxAbsErr.toFixed(1),
    turning: { n: turnErr.length, mean: +mean(turnErr).toFixed(1), p50: sorted[(sorted.length * 0.5) | 0], p95: sorted[(sorted.length * 0.95) | 0] },
  }, null, 1));
  console.log("drive ms", Date.now() - t0);
  await context.close();
  rmSync(profile, { recursive: true, force: true });
}
main().catch((e) => { console.error("failed:", e.message); process.exit(1); });
