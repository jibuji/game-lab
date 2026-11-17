#!/usr/bin/env node
/**
 * Run the ORIGINAL game's own simulation headless in node.
 *
 * The sim logic (minified) is pulled out of recon/original/index.html by
 * declaration extraction — the same machinery as extract-data.mjs, anchored
 * on the symbols the recon reports identified, with automatic dependency
 * pull-in on ReferenceError. The result is an oracle: the original's exact
 * sim math and ordering, driven tick by tick with no browser and no wall
 * clock, sampled into the same trajectory shape the CDP recorder produces.
 *
 * Usage:
 *   node tools/oracle-sim.mjs --seed 42 --hero chijin --difficulty normal
 *        [--no-bots 1] [--seconds 900] [--out traj.jsonl] [--probe-only]
 */
import fs from "node:fs";
import path from "node:path";
import url from "node:url";

const HERE = path.dirname(url.fileURLToPath(import.meta.url));
const GAME = path.resolve(HERE, "..");
const html = fs.readFileSync(path.join(GAME, "recon", "original", "index.html"), "utf8");
const main = [...html.matchAll(/<script([^>]*)>([\s\S]*?)<\/script>/g)].find((m) => m[1].includes("type=\"module\""))?.[2];
if (!main) throw new Error("main module not found");

// --- declaration extraction (shared semantics with extract-data.mjs) -------
// The vendored three.js chunk (revision const at its head, renderer warnings
// inside) must never supply declarations: short minified names collide with
// it and its GLSL breaks the scope. Compute its byte span once.
const THREE_START = main.indexOf('G3="180"');
const THREE_END = main.lastIndexOf("THREE.WebGLRenderer:");
const IN_THREE = (idx) => THREE_START >= 0 && idx >= THREE_START - 64 && (THREE_END < 0 || idx <= THREE_END + 2048);

// Byte mask over string/template-literal/comment content — identifier matches
// inside those regions are text (GLSL, SVG, copy), not code.
const codeMask = (() => {
  const mask = new Uint8Array(main.length);
  let i = 0, inStr = null, esc = false;
  while (i < main.length) {
    const c = main[i], n = main[i + 1];
    if (inStr) {
      mask[i] = 1;
      if (esc) esc = false;
      else if (c === "\\") esc = true;
      else if (c === inStr) inStr = null;
      i++;
      continue;
    }
    if (c === '"' || c === "'" || c === "`") { mask[i] = 1; inStr = c; i++; continue; }
    if (c === "/" && n === "/") { while (i < main.length && main[i] !== "\n") { mask[i] = 1; i++; } continue; }
    if (c === "/" && n === "*") { const j = main.indexOf("*/", i); const end = j < 0 ? main.length : j + 2; for (let k = i; k < end; k++) mask[k] = 1; i = end; continue; }
    i++;
  }
  return mask;
})();
const inString = (idx) => codeMask[idx] === 1;

function findDeclaration(sym) {
  const esc = sym.replace(/\$/g, "\\$");
  // Class first (unambiguous), then function, then the FIRST const/let
  // assignment — esbuild emits top-level declarations before any same-named
  // local shadowing inside function bodies, so first match wins for consts.
  const re = new RegExp(
    `class\\s+${esc}(?![\\w$])|function\\s+${esc}\\s*\\(|(?<![\\w$])${esc}(?![\\w$])\\s*=\\s*([\\w$"'\\\`{[(.-])`,
    "g");
  let classHit = null, fnHit = null, constHit = null;
  for (const m of main.matchAll(re)) {
    if (inString(m.index) || IN_THREE(m.index)) continue;
    if (m[0].startsWith("class")) { classHit ??= m; continue; }
    if (m[0].startsWith("function")) { fnHit ??= m; continue; }
    constHit ??= m;
  }
  const hit = classHit ?? fnHit ?? constHit;
  if (!hit) throw new Error(`declaration of ${sym} not found`);
  if (hit[0].startsWith("class") || hit[0].startsWith("function")) {
    let scanFrom = hit.index + hit[0].length;
    if (hit[0].startsWith("class")) {
      // Skip heritage: `class X extends Base(...)?` before the body brace.
      const rest = main.slice(scanFrom, scanFrom + 200);
      const extendsM = /^\s+extends\s+[\w$]+(\s*\([^)]*\))?/.exec(rest);
      if (extendsM) scanFrom += extendsM[0].length;
    } else {
      // Skip the parameter list (which may contain `{}` default values).
      const openParen = main.indexOf("(", hit.index);
      let pdepth = 0, endParen = -1;
      for (let i = openParen; i < main.length; i++) {
        const c = main[i];
        if (c === "(") pdepth++;
        else if (c === ")") { pdepth--; if (pdepth === 0) { endParen = i; break; } }
      }
      scanFrom = endParen + 1;
    }
    const brace = main.indexOf("{", scanFrom);
    let depth = 0, inStr = null, e2 = false;
    for (let i = brace; i < main.length; i++) {
      const c = main[i];
      if (inStr) { if (e2) e2 = false; else if (c === "\\") e2 = true; else if (c === inStr) inStr = null; continue; }
      if (c === '"' || c === "'" || c === "`") { inStr = c; continue; }
      if (c === "{") depth++;
      else if (c === "}") { depth--; if (depth === 0) return { code: main.slice(hit.index, i + 1), kind: hit[0].startsWith("class") ? "class" : "function" }; }
    }
    throw new Error(`${hit[0].startsWith("class") ? "class" : "function"} ${sym}: unbalanced`);
  }
  const initStart = hit.index + hit[0].length - 1;
  let depth = 0, inStr = null, e3 = false;
  for (let i = initStart; i < main.length; i++) {
    const c = main[i], n = main[i + 1];
    if (inStr) { if (e3) e3 = false; else if (c === "\\") e3 = true; else if (c === inStr) inStr = null; continue; }
    if (c === '"' || c === "'" || c === "`") { inStr = c; continue; }
    if (c === "/" && n === "/") { const j = main.indexOf("\n", i); i = j < 0 ? main.length : j; continue; }
    if (c === "/" && n === "*") { const j = main.indexOf("*/", i); i = j < 0 ? main.length : j + 1; continue; }
    if (c === "{" || c === "[" || c === "(") depth++;
    else if (c === "}" || c === "]" || c === ")") depth--;
    else if (depth === 0 && (c === "," || c === ";")) {
      return { code: `const ${sym} = ${main.slice(initStart, i)};`, kind: "const" };
    }
  }
  throw new Error(`declarator ${sym}: no terminator`);
}

// Sim-side symbols named by the recon reports (lane-sim.md, lane-ai-items.md).
// The retry loop pulls anything else the code references.
const ANCHORS = [
  // rng + scheduler + map/nav/grid
  "om", "Oj", "rf", "tV", "NV", "zV", "yq", "m6",
  // factories + stats + movement
  "su", "nu", "Um", "KV", "ZV", "QV", "JV", "tW", "G0", "cW", "Yk", "Ph", "dy", "Hm", "fW", "hy", "dW", "py",
  // combat + buffs
  "Bo", "uj", "Gm", "ij", "$m", "rj", "sS", "gy", "Wn", "Vf", "iS", "hj", "Va", "ej", "_o", "A6", "p", "nj",
  // targeting
  "dS", "B3", "Mj", "kj", "pS", "WW", "zW", "z6", "KW", "a5", "Ej", "hS", "Sj", "Do", "mj", "vy", "em", "cy",
  // primitives (queries, projectiles, areas, cones)
  "Pr", "$j", "ia", "my", "OW", "FW", "Zo", "LW",
  // economy/leveling/respawn
  "D0", "MW", "NW", "wW", "qW", "nm", "bW", "Z6", "f5", "lm", "vW", "wS", "Rj", "va",
  // waves/camps/fountain/lifecycle/step
  "Fj", "Nj", "zj", "CW", "nS", "XW", "YW", "hW", "x6", "qV", "HW", "XV", "Cj", "Uj", "jW",
  // items/buy + passives
  "cS", "bj", "_j", "$f", "ql", "rS", "Yh",
  // view/fog + bots + coach + mirror + estimator
  "jV", "yV", "TV", "RV", "EV", "AV", "vV", "VG", "Oa", "bi", "Pk", "Nm", "Ik", "Lk", "Dk", "S1", "zk", "jG", "se", "OG", "f6", "d6", "BG", "pV",
  "Zp", "nV", "sV", "Uk", "oy", "a6", "aV", "dV", "hV", "cV", "fV", "l6", "E1", "oV", "rV", "uV", "Gf", "q2",
  "advantageAt", "Kp", "e6", "YG", "qG", "XG", "t6", "_s", "$s", "Bc",
  // timers + misc helpers
  "E0", "UG", "qq", "Aj", "Wj", "gS", "Ss", "jj", "yS", "Gj", "tr", "Vj", "qj", "fj", "tq", "O6", "zh", "Wm", "Yj", "lq", "G6",
  "kP", "xo", "vq", "bq", "_q", "Oq", "B$", "V2", "ai", "I0", "e_", "$t",
  // sim class + factory + loop
  "wq", "Mq", "kq", "Sq", "Cq", "N6", "mS",
  // literal data tables referenced by captured sim code (rn templates read yn,
  // factories read va/Qd/v0/K6/yr/eo/Xm/ui, casts read Se/ea/ln)
  "Y6", "v0", "K6", "yr", "eo", "Xm", "yn", "rn", "va", "Qd", "ui", "ea", "Se", "ln",
];

// Locate a literal occurrence outside strings/comments/three.js.
function findMaskedLiteral(str) {
  let idx = 0;
  for (;;) {
    const i = main.indexOf(str, idx);
    if (i < 0) return -1;
    if (!inString(i) && !IN_THREE(i)) return i;
    idx = i + 1;
  }
}

// Walk from a statement start to its terminating `;` at depth 0.
function statementEnd(from) {
  let depth = 0, inStr = null, esc = false;
  for (let i = from; i < main.length; i++) {
    const c = main[i];
    if (inStr) {
      if (esc) esc = false;
      else if (c === "\\") esc = true;
      else if (c === inStr) inStr = null;
      continue;
    }
    if (c === '"' || c === "'" || c === "`") { inStr = c; continue; }
    if (c === "(" || c === "{" || c === "[") depth++;
    else if (c === ")" || c === "}" || c === "]") depth--;
    else if (c === ";" && depth === 0) return i;
  }
  throw new Error("kit span: statement end not found");
}

// Walk backward from a marker to the nearest top-level `;`.
function prevStatementEnd(from) {
  let depth = 0, inStr = null, esc = false;
  for (let i = from; i >= 0; i--) {
    const c = main[i];
    if (inStr) {
      if (esc) esc = false;
      else if (c === "\\") esc = true;
      else if (c === inStr) inStr = null;
      continue;
    }
    if (c === '"' || c === "'" || c === "`") { inStr = c; continue; }
    if (c === ")" || c === "}" || c === "]") depth++;
    else if (c === "(" || c === "{" || c === "[") depth--;
    else if (c === ";" && depth === 0) return i;
  }
  throw new Error("kit span: previous statement not found");
}

// The hero-kit + summoner registration STATEMENTS (tu/Oi/ly calls) are top-level
// statements, not declarations, so the anchor pull never picks them up. Without
// them the oracle's sim casts through the framework (mana/cd/lock/anim) but the
// kit cast() bodies never run. Extract the two regions verbatim:
//   A: ly("recall") .. ly("flash")  (summoner registrations + their helpers)
//   B: const Lc= .. Oi("yeque","ult")  (kit consts + tu/Oi hero kits)
//   C: ql("onhit_magic") .. ql("spell_shield")  (item passive registrations)
function kitSpans() {
  const spans = [];
  const a0 = findMaskedLiteral('ly("recall"');
  if (a0 < 0) throw new Error("kit span A start not found");
  const a1 = findMaskedLiteral('ly("flash"');
  if (a1 < 0) throw new Error("kit span A end marker not found");
  spans.push(main.slice(a0, statementEnd(a1) + 1));
  const lc0 = findMaskedLiteral("Lc=Se.panyue.passive.values");
  if (lc0 < 0) throw new Error("kit span B start marker not found");
  const bStart = prevStatementEnd(lc0 - 1) + 1;
  const b1 = findMaskedLiteral('Oi("yeque","ult"');
  if (b1 < 0) throw new Error("kit span B end marker not found");
  spans.push(main.slice(bStart, statementEnd(b1) + 1));
  const q0 = findMaskedLiteral('ql("onhit_magic"');
  if (q0 < 0) throw new Error("kit span C start not found");
  const q1 = findMaskedLiteral('ql("spell_shield"');
  if (q1 < 0) throw new Error("kit span C end marker not found");
  spans.push(main.slice(q0, statementEnd(q1) + 1));
  return spans;
}

function buildScope() {
  const scope = [];
  const pulled = new Set();
  for (const sym of ANCHORS) {
    if (pulled.has(sym)) continue;
    try {
      const d = findDeclaration(sym);
      scope.push(d.code);
      pulled.add(sym);
    } catch { /* anchor not present or unresolved; retry loop may still need it */ }
  }
  for (const span of kitSpans()) scope.push(span);
  return { scope, pulled };
}

// Browser shims for code paths the sim never really exercises headlessly.
const shims = `
const window = globalThis;
const document = { createElement: () => ({ getContext: () => null, style: {}, setAttribute(){}, appendChild(){} }), getElementById: () => null, createElementNS: () => ({}) };
const localStorage = { getItem: () => null, setItem(){}, removeItem(){} };
const navigator = { userAgent: "node", webdriver: true, language: "zh-CN", languages: ["zh-CN"] };
const performance = globalThis.performance ?? { now: () => Date.now() };
const requestAnimationFrame = (fn) => setTimeout(() => fn(Date.now()), 0);
const cancelAnimationFrame = (id) => clearTimeout(id);
const location = { search: "", hash: "", pathname: "/oracle" };
const history = {};
const Image = class {};
const AudioContext = class {};
const speechSynthesis = { speak(){}, cancel(){}, getVoices: () => [] };
const getComputedStyle = () => ({ getPropertyValue: () => "" });
`;

const ORACLE_SCOPE = buildScope().scope;
function recompile() {
  // Evaluate the scope; on failure pull the missing declaration and retry
  // (handles both ReferenceError and TDZ ordering).
  for (;;) {
    const body = shims + "\n" + ORACLE_SCOPE.join("\n") + `\nreturn { Mq, wq, kq, Sq, om, rf, tV };`;
    let err = null, value = null;
    try { value = new Function(body)(); } catch (e) { err = e; }
    if (!err) return value;
    if (err?.name !== "ReferenceError") throw err;
    const msg = String(err.message);
    const m = /(\S+) is not defined/.exec(msg) ?? /Cannot access '(\S+)' before initialization/.exec(msg);
    if (!m) throw err;
    const sym = m[1];
    const tdz = /Cannot access/.test(msg);
    const decl = findDeclaration(sym).code;
    const existing = ORACLE_SCOPE.indexOf(decl);
    if (existing >= 0) ORACLE_SCOPE.splice(existing, 1);
    ORACLE_SCOPE[tdz ? "unshift" : "push"](decl);
  }
}
function compileOracle() {
  const scope = ORACLE_SCOPE;
  const dump = () => { fs.mkdirSync(path.join(GAME, ".sim"), { recursive: true }); fs.writeFileSync(path.join(GAME, ".sim", "oracle-scope.js"), scope.join("\n")); console.log("scope dumped:", scope.length, "declarations"); };
  for (;;) {
    let fn;
    try { fn = new Function(shims + "\n" + scope.join("\n") + `\nreturn { Mq, wq, kq, Sq, om, rf, tV };`); } catch (e) {
      // Binary-search the first declaration that breaks compilation.
      if (process.argv.includes("--dump-scope")) { dump(); }
      let lo = 1, hi = scope.length;
      while (lo < hi) {
        const mid = (lo + hi) >> 1;
        try { new Function(shims + "\n" + scope.slice(0, mid + 1).join("\n") + ";"); lo = mid + 1; }
        catch { hi = mid; }
      }
      throw new Error(`syntax error at scope[${lo}] ` + JSON.stringify(scope[lo]?.slice(0, 300)) + " :: " + e.message);
    }
    let err = null, value = null;
    try {
      value = fn();
      // Instantiate + step INSIDE the compiled scope so field initializers
      // and early-step paths pull their constants through the same loop.
      const probe = value.Mq({ seed: 1, playerHero: "chijin", difficulty: "normal", autoPlay: false, autoBuy: false }, { noBots: true });
      for (let i = 0; i < 40; i++) probe.step();
    } catch (e) { err = e; }
    if (!err) return value;
    if (process.argv.includes("--dump-scope")) { dump(); }
    if (err?.name !== "ReferenceError") throw err;
    const msg = String(err.message);
    const m = /(\S+) is not defined/.exec(msg) ?? /Cannot access '(\S+)' before initialization/.exec(msg);
    if (!m) throw err;
    const sym = m[1];
    const tdz = /Cannot access/.test(msg);
    const decl = findDeclaration(sym).code;
    const existing = scope.indexOf(decl);
    if (existing >= 0) scope.splice(existing, 1);
    scope[tdz ? "unshift" : "push"](decl);
  }
}

const oracle = compileOracle();
console.log("oracle compiled:", Object.keys(oracle).join(","));
if (process.argv.includes("--probe-only")) process.exit(0);

// --- drive a match -----------------------------------------------------------
const args = {};
for (let i = 2; i < process.argv.length; i++) {
  if (process.argv[i].startsWith("--")) args[process.argv[i].slice(2)] = process.argv[++i];
}
const seed = Number(args.seed ?? 42);
const hero = args.hero ?? "chijin";
const difficulty = args.difficulty ?? "normal";
const noBots = args["no-bots"] === "1";
const maxSeconds = Number(args.seconds ?? 900);
const out = args.out ?? `traj-oracle-s${seed}${noBots ? "-nobots" : ""}.jsonl`;

// --script <file>: JSON array of {tick, id, cmd} rows, applied via sim.command
// exactly once when state.tick reaches row.tick (after that step) — the same
// discipline tools/sim-run.mjs + src/sim/run.ts follow.
const scriptRows = args.script
  ? JSON.parse(fs.readFileSync(args.script, "utf8"))
      .map((row, order) => ({ row, order }))
      .sort((a, b) => a.row.tick - b.row.tick || a.order - b.order)
      .map((e) => e.row)
  : [];
let nextRow = 0;
let commandsApplied = 0;
const traceLines = [];
function applyCommands(sim) {
  while (nextRow < scriptRows.length && scriptRows[nextRow].tick <= sim.state.tick) {
    const row = scriptRows[nextRow++];
    if (row.cmd.type === "cast") {
      const hero = sim.getUnit(row.id);
      const slot = row.cmd.slot;
      const skill = hero ? hero.skills[slot] : null;
      const manaB = hero ? hero.mana : null;
      const cdB = skill ? skill.cd : null;
      const lockB = hero ? Math.round((hero.rt.lockUntil - sim.state.time) * 1000) / 1000 : -1;
      const evBase = sim.events.length;
      sim.command(row.id, row.cmd);
      const fresh = sim.events.length >= evBase ? sim.events.slice(evBase) : sim.events.slice();
      const rejects = fresh.filter((e) => e.type === "reject" && e.unitId === row.id).map((e) => e.reason);
      const cast = fresh.some((e) => e.type === "skillCast" && e.unitId === row.id && e.slot === slot);
      traceLines.push(JSON.stringify({
        tick: sim.state.tick, id: row.id, slot,
        manaB, manaA: hero ? hero.mana : null, cdB, cdA: skill ? skill.cd : null,
        lockB, cast, reject: rejects,
      }));
    } else {
      sim.command(row.id, row.cmd);
    }
    commandsApplied++;
  }
}

const config = { seed, playerHero: hero, difficulty, autoPlay: !noBots, autoBuy: args.autobuy === "1" };
const opts = { noBots };

const round = (v, n) => (v == null ? null : Number(v.toFixed(n)));
const sampleRow = (s) => ({
  tick: s.tick, time: s.time, wave: s.wave, nextWaveIn: s.nextWaveIn,
  over: s.over, winner: s.winner,
  heroes: s.heroes.map((h) => ({ id: h.id, team: h.team, lane: h.lane, level: h.level,
    xp: h.xp, gold: h.gold, goldEarned: h.goldEarned, kills: h.kills, deaths: h.deaths,
    assists: h.assists, cs: h.cs, hp: h.hp, mana: h.mana, alive: h.alive,
    respawnIn: h.respawnIn, pos: h.pos ? [round(h.pos.x, 3), round(h.pos.y, 3)] : null,
    targetId: h.targetId, items: h.items ? [...h.items] : [] })),
  units: (s.units ?? []).filter((u) => u && u.kind && /tower|crystal|base|core/.test(String(u.kind)))
    .map((u) => ({ kind: u.kind, team: u.team, hp: u.hp, maxHp: u.maxHp, id: u.id,
      pos: u.pos ? [round(u.pos.x, 3), round(u.pos.y, 3)] : null })),
  minions: (s.units ?? []).filter((u) => u && u.kind === "minion")
    .map((u) => ({ t: u.team, mt: u.minionType, lane: u.lane,
      x: round(u.pos.x, 2), y: round(u.pos.y, 2), hp: Math.round(u.hp) })),
  monsters: (s.units ?? []).filter((u) => u && u.kind === "monster")
    .map((u) => ({ mt: u.monsterType, camp: u.campId, hp: Math.round(u.hp),
      x: round(u.pos.x, 2), y: round(u.pos.y, 2) })),
  camps: s.camps, projectiles: s.projectiles ? s.projectiles.length : 0,
});

// Run the whole match; a ReferenceError on a lazily-touched symbol (scratch
// arrays, rare branches) recompiles the scope and restarts the run — the sim
// is deterministic, so a restart is lossless.
const rows = [];
let sim = null;
const t0 = Date.now();
const maxTicks = maxSeconds * 30;
for (;;) {
  rows.length = 0;
  nextRow = 0;
  commandsApplied = 0;
  traceLines.length = 0;
  let nextSample = 30;
  let err = null;
  try {
    // The construction path (bot factory → coach cache) touches symbols no
    // noBots probe ever reaches; pull them through the same retry machinery.
    sim = oracle.Mq(config, opts);
    while (sim.state.tick < maxTicks && !sim.state.over) {
      sim.step();
      applyCommands(sim);
      if (process.env.DEBUG_BUFFS && sim.state.tick >= 1885 && sim.state.tick <= 1920 && sim.state.tick % 5 === 0) {
        const u = sim.getUnit(1);
        console.log("t=" + sim.state.tick, "chi1 hp", Math.round(u.hp), "buffs", JSON.stringify(u.buffs.map(b => ({ id: b.id, key: b.key, timeLeft: Math.round(b.timeLeft * 100) / 100, stacks: b.stacks }))));
      }
      if (sim.state.tick >= nextSample) {
        rows.push(sampleRow(sim.state));
        nextSample += 30;
      }
    }
  } catch (e) { err = e; }
  if (!err) break;
  if (err?.name !== "ReferenceError") throw err;
  const msg = String(err.message);
  const m = /(\S+) is not defined/.exec(msg) ?? /Cannot access '(\S+)' before initialization/.exec(msg);
  if (!m) throw err;
  console.log("runtime pull:", m[1]);
  const decl = findDeclaration(m[1]).code;
  const idx = ORACLE_SCOPE.indexOf(decl);
  if (idx >= 0) ORACLE_SCOPE.splice(idx, 1);
  ORACLE_SCOPE.push(decl);
  Object.assign(oracle, recompile());
}
rows.push(sampleRow(sim.state));
fs.writeFileSync(path.join(GAME, out), rows.map((r) => JSON.stringify(r)).join("\n") + "\n");
if (args.trace && traceLines.length > 0) {
  fs.writeFileSync(path.join(GAME, args.trace), traceLines.join("\n") + "\n");
  console.log("wrote", args.trace, traceLines.length, "cast traces");
}
console.log("wrote", out, rows.length, "samples,", sim.state.tick, "ticks in", ((Date.now() - t0) / 1000).toFixed(1) + "s");
console.log("over", sim.state.over, "winner", sim.state.winner, "commands", commandsApplied);
