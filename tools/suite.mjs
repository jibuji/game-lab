#!/usr/bin/env node
/**
 * Run the whole scenario suite as one integration gate.
 *
 *   node tools/suite.mjs                  run everything
 *   node tools/suite.mjs plant-behaviour  run one or more by name
 *   node tools/suite.mjs --list           list what exists
 *
 * Each scenario is an independent check with its own PASS/FAIL assertions. The
 * gate is meaningful only when the suite runs to completion — a scenario that
 * dies on a dev-server reload mid-run is NOT a pass, and the summary says so
 * rather than quietly skipping it.
 */
import fs from "node:fs";
import path from "node:path";
import { spawn, spawnSync } from "node:child_process";
import { pathToFileURL } from "node:url";
import { ROOT, sleep } from "./cdp.mjs";

const DIR = path.join(ROOT, "tools", "scenarios");

function scenarios() {
  if (!fs.existsSync(DIR)) return [];
  return fs
    .readdirSync(DIR)
    .filter((f) => f.endsWith(".mjs"))
    .map((f) => f.replace(/\.mjs$/, ""))
    .filter((n) => !n.startsWith("_") && n !== "critic-play");
}

/**
 * Scenarios that exist to feed the blind judge need the English build.
 *
 * The game auto-detects the browser locale and this machine's headless profile
 * resolves to zh, so `ab-capture` produced frames reading 向日葵 / 第 1 天 —
 * which the judge cannot compare against the English PvZ reference and which
 * void the round on the impact-word audit. ab-capture asserts the locale and
 * throws with this same instruction, and the first suite run after adding that
 * guard failed on it, which is the guard working exactly as intended.
 */
const NEEDS_ENGLISH = new Set(["ab-capture"]);

function run(name) {
  return new Promise((resolve) => {
    const t0 = Date.now();
    const argv = [path.join(ROOT, "tools", "harness.mjs"), "run", path.join("tools", "scenarios", `${name}.mjs`)];
    if (NEEDS_ENGLISH.has(name)) {
      argv.push("--url", `${process.env.ZOO_URL || "http://127.0.0.1:5180/"}?lang=en`);
    }
    const proc = spawn(process.execPath, argv, {
      cwd: ROOT,
      stdio: ["ignore", "pipe", "pipe"],
    });
    let out = "";
    proc.stdout.on("data", (d) => (out += d));
    proc.stderr.on("data", (d) => (out += d));
    proc.on("exit", (code) => resolve({ name, code, ms: Date.now() - t0, out }));
  });
}

const args = process.argv.slice(2);
const all = scenarios();
if (args.includes("--list")) {
  console.log(all.join("\n"));
  process.exit(0);
}

const chosen = args.length ? all.filter((n) => args.includes(n)) : all;
if (!chosen.length) {
  console.error("no matching scenarios. known: " + all.join(", "));
  process.exit(1);
}

console.log(`running ${chosen.length} scenario(s)\n`);

// Pre-flight: parse every source file first. A single syntax error anywhere
// makes window.ZOO never appear and every scenario fails with the same opaque
// "game never became ready", which costs far more time to diagnose than the
// check itself.
const syntax = spawnSync(process.execPath, [path.join(ROOT, "tools", "syntaxcheck.mjs")], {
  cwd: ROOT,
  encoding: "utf8",
});
if (syntax.status !== 0) {
  console.log("  SYNTAX   FAIL");
  console.log(syntax.stdout || syntax.stderr);
  process.exit(1);
}
console.log("  syntaxcheck PASS\n");

// Pre-flight 2: localisation coverage. A missing key is not a crash — it is a
// screen that silently renders its own dotted key path to the player, which no
// behavioural scenario would ever notice. Gate it here so it cannot ship.
const i18n = spawnSync(process.execPath, [path.join(ROOT, "tools", "i18n-check.mjs")], {
  cwd: ROOT,
  encoding: "utf8",
});
if (i18n.status !== 0) {
  console.log("  I18N     FAIL");
  console.log(i18n.stdout || i18n.stderr);
  process.exit(1);
}
console.log("  i18n-check PASS\n");

const results = [];
for (const name of chosen) {
  process.stdout.write(`  ${name.padEnd(22)} ... `);
  const r = await run(name);
  const crashed = /eval failed|CDP timeout|never became ready|ERR_|TypeError|ReferenceError|SyntaxError/.test(r.out);
  // "ran without throwing" is NOT the same as "passed". Require the scenario to
  // actually declare success — otherwise the summary flatters a broken gate.
  const declaredPass = /\b\d+\/\d+ assertions PASS\b|ALL ASSERTIONS PASSED|\b\d+\/\d+ checks passed\b|\b\d+\/\d+ PASS\b/.test(r.out);
  const declaredFail = /\bFAILED:|assertions FAIL\b|\bFAIL\b.*\d+\/\d+/.test(r.out);
  // The page's own console is part of the result. A scenario whose game is
  // throwing every frame still prints its assertions as PASS while the tab is
  // on fire, and that is exactly the class of bug a critic should not have to
  // go and discover by hand. tools/harness.mjs prints one REPORT console line
  // per run; a run that never printed one cannot be called clean either.
  const consoleLine = r.out.match(/REPORT console: (.+)/);
  const consoleDirty = consoleLine ? /^\d+ error/.test(consoleLine[1].trim()) : true;
  let verdict = r.code === 0 && !crashed ? (declaredFail ? "FAIL" : declaredPass ? "PASS" : "ran") : "FAIL";
  let why = "";
  if (verdict !== "FAIL" && consoleDirty) {
    verdict = "FAIL";
    why = consoleLine ? " (console errors)" : " (no console report)";
  }
  console.log(`${verdict}${why}  (${(r.ms / 1000).toFixed(1)}s)`);
  results.push({ ...r, verdict, console: consoleLine ? consoleLine[1].trim() : null });
  await sleep(400);
}

const fails = results.filter((r) => r.verdict === "FAIL");
const summary = {
  total: results.length,
  pass: results.filter((r) => r.verdict === "PASS").length,
  ranWithoutDeclaring: results.filter((r) => r.verdict === "ran").length,
  fail: fails.length,
  failedScenarios: fails.map((f) => f.name),
  console: results.map((r) => ({ name: r.name, console: r.console })),
};
console.log("\n=== SUITE SUMMARY ===");
console.log(JSON.stringify(summary, null, 2));
if (summary.ranWithoutDeclaring) {
  console.log(
    `\nnote: ${summary.ranWithoutDeclaring} scenario(s) ran without throwing but never ` +
      `declared a pass count. That is not a pass — read their output.`,
  );
}

const outFile = path.join(ROOT, "shots", "suite-summary.json");
fs.mkdirSync(path.dirname(outFile), { recursive: true });
fs.writeFileSync(
  outFile,
  JSON.stringify({ summary, results: results.map(({ name, verdict, ms }) => ({ name, verdict, ms })) }, null, 2),
);

for (const f of fails) {
  console.log(`\n----- ${f.name} (last 25 lines) -----`);
  console.log(f.out.split("\n").slice(-25).join("\n"));
}
process.exit(fails.length ? 1 : 0);
