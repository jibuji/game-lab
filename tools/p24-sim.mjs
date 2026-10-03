// p24-sim.mjs — the bot driver's SPEED LAW, run alone down the real line, at the real frame rate.
// This is not a model of the bot: it is the same four lines of bot-drive.js, on the same cap array,
// with the same constants, with no rivals in the world. Whatever this says is the floor. Any race time
// above it is contact, traffic or the band.

import { readFileSync } from "node:fs";
import { resolve, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { parseYaml } from "../runtime/loader/yaml-parse.js";
import { buildPath } from "../scripts/lib/racing-line.js";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const y = (p) => parseYaml(readFileSync(resolve(ROOT, p), "utf8"));
const B = y("scripts/lib/data/bots.yml");
const T = y("scripts/lib/data/tank.yml");
const TRACK = y("scripts/lib/data/track.yml");

const P = (a) => ({ x: a[0], z: a[1] });
const VMAX = T.turboSpeed ?? 30;
const LOOP = buildPath(TRACK.points.map(P), true, TRACK.width / 2, B.line, VMAX);
const N = LOOP.N, DS = LOOP.DS, LEN = N * DS;

const capAt = (u) => { const f = ((u / DS) % N + N) % N; const i = Math.floor(f), j = (i + 1) % N, t = f - i;
  return LOOP.cap[i] + (LOOP.cap[j] - LOOP.cap[i]) * t; };

// mirrors sampleAt().cap
const capOf = (u) => { let f = u / DS; f = ((f % N) + N) % N; const i = Math.floor(f), j = (i + 1) % N, t = f - i;
  return LOOP.cap[i] + (LOOP.cap[j] - LOOP.cap[i]) * t; };

const DT = 1 / 60;
function run(over = {}) {
  const paceMul = over.paceMul ?? 1, cornerMul = over.cornerMul ?? 1, pace = over.pace ?? 0.9925, wob = over.wob ?? 1;
  const latency = over.latency ?? B.latency, accel = over.accel ?? B.accel, brake = over.brake ?? B.brake;
  const capMax = over.capMax ?? Infinity;
  const top = T.topSpeed * pace * wob * paceMul;
  let u = 0, v = 0, t = 0, lapStart = 0, best = Infinity, laps = [], samples = [];
  // 3 laps + a standing start, same as a race
  for (let k = 0; k < 60 * 240; k++) {
    const cap = Math.min(capOf(u + v * latency), capMax) * cornerMul;
    const target = Math.min(cap, top);
    v += Math.max(-brake * DT, Math.min(accel * DT * (1 - 0.5 * Math.min(1, v / (top + 1))), target - v));
    v = Math.max(0, v);
    u += v * DT; t += DT;
    if (u >= LEN) { u -= LEN; const lt = t - lapStart; lapStart = t; laps.push(+lt.toFixed(2)); best = Math.min(best, lt); }
    if (k % 6 === 0) samples.push({ u: Math.round(u), v: +v.toFixed(1), t: +t.toFixed(1) });
  }
  return { laps, best: +best.toFixed(2), samples, top };
}

const base = run();
console.log(`SOLO BOT, the driver's own speed law, no traffic, no band:`);
console.log(`  laps ${base.laps.join(" / ")}   best ${base.best} s   (flat-out top ${base.top.toFixed(1)} m/s)`);

// where does it sit relative to the cap? and what is the cap actually being read?
let capSum = 0, vSum = 0, n = 0, worst = [];
for (let u = 0; u < LEN; u += 2) { const c = capOf(u + 20 * B.latency), v = capOf(u); capSum += c; vSum += v; n++; }
console.log(`  mean cap read at 0.35 s ahead: ${(capSum / n).toFixed(1)} m/s, mean cap on the line: ${(vSum / n).toFixed(1)} m/s`);

const pct = (a) => `${((a / base.best) * 100).toFixed(0)}%`;
console.log(`\n  sensitivity (best lap):`);
for (const [name, ov] of [
  ["latency 0.35 -> 0.15", { latency: 0.15 }],
  ["latency 0.35 -> 0.00", { latency: 0 }],
  ["latAccel 15 -> 18", {}],
  ["accel 7 -> 9", { accel: 9 }],
  ["brake 12 -> 16", { brake: 16 }],
  ["pace 0.99 -> 1.00", { pace: 1.0 }],
  ["pace 0.99 -> 0.95", { pace: 0.95 }],
  ["cap x0.90 (traffic)", { capMax: 0.9 * VMAX }],
  ["cap x0.85 (traffic)", { capMax: 0.85 * VMAX }],
  ["cap x0.80 (traffic)", { capMax: 0.80 * VMAX }],
  ["cornerMul 0.90 (band)", { cornerMul: 0.9 }],
  ["cornerMul 0.80 (band)", { cornerMul: 0.8 }],
  ["paceMul 0.94 (packSlow)", { paceMul: 0.94 }],
  ["paceMul 0.90", { paceMul: 0.9 }],
  ["paceMul 0.80", { paceMul: 0.8 }],
  ["paceMul 0.68 (aheadSlow)", { paceMul: 0.68 }],
  ["paceMul 0.60", { paceMul: 0.6 }],
  ["paceMul 0.50", { paceMul: 0.5 }],
]) {
  if (name.startsWith("latAccel")) continue;
  const r = run(ov);
  console.log(`   ${name.padEnd(26)} ${String(r.best).padStart(6)} s   ${(r.best - base.best >= 0 ? "+" : "") + (r.best - base.best).toFixed(2)}`);
}
