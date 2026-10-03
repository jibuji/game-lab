// p24-analyse.mjs — read a run's log: the race summary and, from the raw driver rows, the corner-by-corner
//   breakdown of the bots' best clean lap.
//   node tools/p24-analyse.mjs .shots/p24/before.log
// Everything is recomputed here from the raw rows, so a new question never costs another race.
import { readFileSync } from "node:fs";
import { resolve } from "node:path";

const log = readFileSync(resolve(process.argv[2]), "utf8");
const lines = log.split(/\r?\n/);
// play.mjs prints JSON.stringify(result) and the steps already returned strings, so payloads are encoded
// more than once: keep parsing while the value is a string.
const unwrap = (s) => { let v = s.trim(); for (let i = 0; i < 4 && typeof v === "string"; i++) { try { v = JSON.parse(v); } catch { break; } } return v; };
const evals = lines.filter((l) => l.startsWith("eval: ")).map((l) => unwrap(l.slice(6)));
let S = null, raw = null;
for (const e of evals) {
  if (Array.isArray(e) && e.length && Array.isArray(e[0]) && typeof e[0][0] === "number" && typeof e[0][1] === "string") raw = e;
  else if (Array.isArray(e) && e.length && e[0] && typeof e[0] === "object" && "no" in e[0] && "table" in e[0]) S = e;
}

console.log("=== RACES ===");
const stamp = evals.find((e) => e && typeof e === "object" && !Array.isArray(e) && e.cfg);
if (stamp) console.log(`build the page ran: ${JSON.stringify(stamp.cfg)}   telemetry cols ${stamp.cols}   rows ${stamp.rows}`);
for (const r of (S ?? []).filter((x) => x.winner)) {
  const bots = r.table.filter((t) => t.bot);
  // a lead change that lasts under 2 s is two cars level on a straight, not a change of lead
  const dur = r.leadLog.map((l) => parseFloat(l));
  let sustained = 0;
  for (let i = 1; i < dur.length; i++) if (dur[i] - dur[i - 1] >= 2) sustained++;
  console.log(`race ${r.no}  winner ${r.winner.name} ${r.winner.time}s | spread ${r.spread}s over ${r.nFinished} | lead changes ${r.leads} raw, ${sustained} lasting >=2s | ${r.span}s`);
  console.log(`   best laps: ${bots.map((b) => `${b.name} ${b.best}`).join("   ")}`);
  const pl = r.table.find((t) => !t.bot);
  if (pl?.time) console.log(`   PLAYER ${pl.name}: race ${pl.time}s, best lap ${pl.best}s`);
}

if (!raw) { console.log("\n(no raw driver rows in this log)"); process.exit(0); }

// ---- rebuild every bot's laps from the raw rows, then keep the best clean one ---------------------
// row: [t, id, u, v, cornerCap, top, target, limiter, paceMul, cornerMul, gap, contactCap, onGully]
const LIMS = ["corner", "top/band", "traffic", "gully", "follow", "lock", "finished", "stunned"];
const SEG = 20, NSEG = 51, LEN = 1014;
const perBot = {};
for (const r of raw) {
  const id = r[1];
  if (!perBot[id]) perBot[id] = { cur: blank(), lastU: r[2], lastT: r[0], onGully: false, laps: [] };
  const b = perBot[id], dt = r[0] - b.lastT, du = r[2] - b.lastU, gul = !!r[12];
  if (r[2] < b.lastU - 20 || (!b.onGully && gul)) { b.laps.push(b.cur); b.cur = blank(); }
  const c = b.cur;
  if (gul) c.gul += Math.max(0, dt);
  else if (dt > 0 && dt < 0.5 && du >= 0 && du < 20) {
    const k = Math.min(NSEG - 1, Math.max(0, Math.floor(r[2] / SEG))), s = c.seg[k];
    s.t += dt; s.n++; s.lim[r[7] & 7]++; s.v += r[3]; s.gap += r[10]; s.pm += r[8]; s.top += r[5]; s.cCap += r[4]; s.tgt += r[6];
    c.d += du;
  }
  b.onGully = gul; b.lastU = r[2]; b.lastT = r[0];
}
function blank() { return { seg: Array.from({ length: NSEG }, () => ({ t: 0, n: 0, lim: new Array(8).fill(0), v: 0, gap: 0, pm: 0, top: 0, cCap: 0, tgt: 0 })), d: 0, gul: 0 }; }

const bests = [];
for (const [id, b] of Object.entries(perBot)) {
  const laps = b.laps.map((c) => ({ sec: c.seg.reduce((a, s) => a + s.t, 0), m: c.d, gul: c.gul, seg: c.seg }))
    .filter((l) => l.sec > 25 && l.m > LEN * 0.96 && l.gul < 1.0).sort((x, y) => x.sec - y.sec);
  console.log(`  ${id}: ${laps.length} clean laps [${laps.map((l) => l.sec.toFixed(2)).join(", ")}]`);
  if (laps[0]) bests.push({ id, ...laps[0] });
}
const fieldBest = bests.reduce((a, o) => a + o.sec, 0) / Math.max(1, bests.length);
console.log(`\n=== FIELD BEST CLEAN LAP: ${fieldBest.toFixed(2)} s (spread ${(Math.max(...bests.map((o) => o.sec)) - Math.min(...bests.map((o) => o.sec))).toFixed(2)} s over ${bests.length} bots) ===`);

const avg = (o, k) => { let t = 0, n = 0; for (const s of o.seg) if (s.n) { t += s[k] / s.n * s.n; n += s.n; } return t / Math.max(1, n); };
const tot = bests.reduce((a, o) => a + o.sec, 0);
const limShare = LIMS.map((_, i) => ({ n: LIMS[i], s: bests.reduce((a, o) => a + o.seg.reduce((b, g) => b + (g.lim[i] / Math.max(1, g.n)) * g.t, 0), 0) / tot * 100 }));
console.log(`mean speed ${avg(bests[0], "v").toFixed(1)} m/s, mean top-speed cap ${avg(bests[0], "top").toFixed(1)}, mean corner cap ${avg(bests[0], "cCap").toFixed(1)}, mean paceMul ${avg(bests[0], "pm").toFixed(3)}`);
console.log(`\n=== WHAT HELD THE SPEED DOWN (share of the best laps' time) ===`);
for (const l of limShare.sort((a, b2) => b2.s - a.s)) if (l.s > 0.05) console.log(`  ${l.n.padEnd(9)} ${l.s.toFixed(1)}%`);

console.log(`\n=== CORNER BY CORNER (mean over the bots' best clean lap) ===`);
console.log("   m   sec    v   top  cap  paceMul  gap   limiter");
for (let k = 0; k < NSEG; k++) {
  const rs = bests.map((o) => o.seg[k]).filter((s) => s.n);
  if (!rs.length) continue;
  const mean = (f) => rs.reduce((a, s) => a + f(s), 0) / rs.length;
  const t = mean((s) => s.t), n = mean((s) => s.n);
  const L = LIMS.map((nm, i) => [nm, mean((s) => s.lim[i] / Math.max(1, s.n))]).filter(([, x]) => x > 12).sort((a, b2) => b2[1] - a[1]).map(([nm, x]) => `${nm} ${Math.round(x)}`).join(" ");
  console.log(`${String(k * SEG).padStart(5)} ${t.toFixed(2).padStart(6)} ${mean((s) => s.v / s.n).toFixed(1).padStart(5)} ${mean((s) => s.top / s.n).toFixed(1).padStart(5)} ${mean((s) => s.cCap / s.n).toFixed(1).padStart(5)} ${mean((s) => s.pm / s.n).toFixed(2).padStart(8)} ${Math.round(mean((s) => s.gap / s.n)).toString().padStart(5)}   ${L}`);
}
