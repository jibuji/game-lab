#!/usr/bin/env node
/**
 * One round of the loop, end to end, in a single command.
 *
 *   node tools/round.mjs                 # full round
 *   node tools/round.mjs --skip-capture  # re-judge the frames already on disk
 *   node tools/round.mjs --theirs reference/pvz/level1-5.png
 *
 * The point is that a round must be REPRODUCIBLE and SELF-RECORDING. Two
 * things went wrong for a long time in this project that this exists to stop:
 *
 *   1. The ledger in progress.json stopped at round 4, so the history that
 *      later rounds were reasoning about was not written down anywhere.
 *   2. Rounds were assembled by hand from whatever the last command happened
 *      to print, which is how a discarded round (round 6, where the judge
 *      hallucinated that SPUDOW was not from PvZ) stayed in circulation as if
 *      it were a result.
 *
 * So: this runs the gates, captures the frames, runs the blind judge, refuses
 * to record a VOID round as a score, and appends the result to progress.json
 * whether it won or lost. A void round is still appended — as void, with the
 * reason — because "we threw a round out and here is why" is a result.
 *
 * It does NOT decide what to build next. That is a reading of the numbers, and
 * a reading belongs to whoever can look at the pictures.
 */
import fs from "node:fs";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { ROOT, sleep } from "./cdp.mjs";
import { round as abRound } from "./ab.mjs";

/**
 * Everything below the guard runs only when this file is the entry point.
 *
 * Importing it must do nothing. A side-effecting script that can also be
 * imported is a script whose behaviour depends on how you spell the path, and
 * one that launches a browser suite is emphatically not a thing to discover by
 * importing it — which is exactly how it was discovered.
 */
const isMain = process.argv[1] && path.resolve(process.argv[1]) === path.resolve(fileURLToPath(import.meta.url));
export const FRAME_NAMES = ["ab-1-early.png", "ab-2-combat.png", "ab-3-impact.png", "ab-4-final.png"];
if (isMain) await main();

async function main() {
const args = {};
for (let i = 2; i < process.argv.length; i++) {
  const k = process.argv[i];
  if (!k.startsWith("--")) continue;
  const v = process.argv[i + 1];
  if (v === undefined || v.startsWith("--")) args[k.slice(2)] = true;
  else { args[k.slice(2)] = v; i++; }
}

const FRAMES = ["ab-1-early.png", "ab-2-combat.png", "ab-3-impact.png", "ab-4-final.png"];
const THEIRS = args.theirs || "reference/pvz/level1-10.png";
const note = (s) => console.log(s);
const hr = (t) => console.log(`\n${"─".repeat(72)}\n${t}\n${"─".repeat(72)}`);

/**
 * Pull the judge's "THE SINGLE BIGGEST GAP" sentence out of its side-by-side
 * answer. The model is not required to use our headings, so this is a best
 * effort with a visible fallback — an unparsed tail beats losing the sentence
 * a future round needs most, and whatever comes back is visibly the judge's
 * own wording rather than something this file made up.
 */
function extractGap(sbs) {
  if (!sbs) return undefined;
  const m = sbs.match(/(?:biggest gap|THE SINGLE BIGGEST GAP)[^\n]*\n+([^\n]{10,})/i);
  if (m) return m[1].trim();
  const lines = sbs.split("\n").map((l) => l.trim()).filter(Boolean);
  return lines.length ? lines[lines.length - 1] : undefined;
}

function runNode(label, argv, { quiet = false } = {}) {  note(`\n▶ ${label}\n  node ${argv.join(" ")}`);
  const p = spawnSync(process.execPath, argv, { cwd: ROOT, encoding: "utf8", maxBuffer: 64 * 1024 * 1024 });
  const out = (p.stdout || "") + (p.stderr || "");
  if (!quiet) console.log(out.split("\n").slice(-40).join("\n"));
  return { code: p.status, out };
}

/* ------------------------------------------------------------------ */
hr("1/4  pre-flight gates");

const syntax = runNode("syntaxcheck", [path.join(ROOT, "tools", "syntaxcheck.mjs")], { quiet: true });
note(syntax.out.trim().split("\n").slice(-1)[0]);
if (syntax.code !== 0) {
  console.error("\nsyntaxcheck failed — every later step would fail with the same opaque message. Stopping.");
  process.exit(1);
}

const i18n = runNode("i18n-check", [path.join(ROOT, "tools", "i18n-check.mjs")], { quiet: true });
note(i18n.out.trim().split("\n").slice(0)[0]);
if (i18n.code !== 0) {
  console.error("\ni18n-check failed — a missing key is a screen rendering its own dotted key path. Stopping.");
  process.exit(1);
}

/* ------------------------------------------------------------------ */
hr("2/4  scenario suite");

const suite = runNode("suite", [path.join(ROOT, "tools", "suite.mjs")], { quiet: true });
const summary = JSON.parse(fs.readFileSync(path.join(ROOT, "shots", "suite-summary.json"), "utf8")).summary;
note(`  total ${summary.total}  pass ${summary.pass}  ran ${summary.ranWithoutDeclaring}  FAIL ${summary.fail}`);
for (const f of summary.failedScenarios) note(`    FAILED: ${f}`);
if (suite.code !== 0) {
  console.error("\nthe suite is red. Fix it before judging a screenshot — a page that is throwing every frame\nwill still photograph as a pretty green lawn.");
  process.exit(1);
}

/* ------------------------------------------------------------------ */
hr("3/4  capture the frames");

if (args["skip-capture"]) {
  note("  skipped, using the frames already in shots/");
} else {
  const cap = runNode("ab-capture", [
    path.join(ROOT, "tools", "harness.mjs"),
    "run",
    "tools/scenarios/ab-capture.mjs",
    "--w",
    "1600",
    "--h",
    "900",
    // English, explicitly. The game auto-detects the browser locale, and a
    // zh-CN headless profile produces frames reading 向日葵 / 第 1 天 — which
    // the judge cannot compare against an English reference, and which void the
    // round on the impact-word audit. ab-capture asserts this and throws with
    // the same instruction, so the failure is loud either way; naming the URL
    // here means the normal path never hits it.
    "--url",
    `${(process.env.ZOO_URL || "http://127.0.0.1:5180/")}?lang=en`,
  ]);
  if (cap.code !== 0) {
    console.error("\ncapture failed — there is nothing to judge. Stopping.");
    process.exit(1);
  }
}
const missing = FRAMES.filter((f) => !fs.existsSync(path.join(ROOT, "shots", f)));
if (missing.length) {
  console.error(`\nmissing frames: ${missing.join(", ")} — nothing to judge. Stopping.`);
  process.exit(1);
}
if (args["skip-capture"]) {
  note("  note: --skip-capture trusts the PNGs already in shots/. Only ab-capture guarantees they are");
  note("        gameplay frames; a picture taken with an overlay up is a menu, not the game.");
}

/* ------------------------------------------------------------------ */
hr("4/4  blind A/B");

const r = await abRound({
  ours: FRAMES.map((f) => "shots/" + f),
  theirs: THEIRS,
  model: args.model,
  label: args.label || `round vs ${path.basename(THEIRS)}`,
});

note("  axis          ours  theirs   delta");
for (const [ax, m] of Object.entries(r.medians)) {
  note(`  ${ax.padEnd(12)} ${String(m.ours ?? "-").padStart(4)}  ${String(m.theirs ?? "-").padStart(7)}  ${m.delta === null ? "-" : (m.delta > 0 ? "+" : "") + m.delta}`);
}
note(`\n  ${r.verdict}`);

/* ------------------------------------------------------------------ */
hr("recording the round");

const pjPath = path.join(ROOT, "progress.json");
const pj = JSON.parse(fs.readFileSync(pjPath, "utf8"));
const n = (pj.rounds?.length ?? 0) + 1;

// The page's "Live shots" panel reads this list. It used to be three filenames
// from round 3 that had been frozen ever since, which is how a "live" panel
// comes to show a board that no longer exists.
pj.shots = [
  ...FRAMES.map((f) => "shots/" + f),
  THEIRS,
  "reference/pvz/level1-5.png",
];

const worst = Object.entries(r.medians)
  .filter(([, m]) => m.delta !== null)
  .sort((a, b) => a[1].delta - b[1].delta)[0];

pj.rounds = pj.rounds || [];
pj.rounds.push({
  n,
  verdict: r.void ? "VOID" : r.verdict.startsWith("OURS") ? "OURS MATCHES" : "OURS LOSES",
  void: r.void,
  voidReason: r.voids.length ? r.voids.join(" | ") : undefined,
  win: !r.void && r.margin >= 0,
  frames: FRAMES.length,
  reference: THEIRS,
  scores: r.void ? null : {
    ours: +(Object.values(r.medians).reduce((a, m) => a + (m.ours ?? 0), 0) / Object.keys(r.medians).length).toFixed(2),
    theirs: +(Object.values(r.medians).reduce((a, m) => a + (m.theirs ?? 0), 0) / Object.keys(r.medians).length).toFixed(2),
  },
  perAxis: r.void ? null : Object.fromEntries(Object.entries(r.medians).map(([k, m]) => [k, m.delta])),
  worstAxis: r.void ? null : worst ? { axis: worst[0], delta: worst[1].delta } : null,
  // The judge's own "single biggest gap" line, lifted out of the side-by-side
  // answer. It is not parsed strictly — the model is free to word it however it
  // likes — but an unparsed tail is far better than losing the one sentence a
  // future round needs most, and a wrong guess is visibly a guess.
  gap: r.void ? undefined : extractGap(r.sbs),
  suite: `${summary.total} scenarios, ${summary.fail} fail`,
  note: args.note || undefined,
});
fs.writeFileSync(pjPath, JSON.stringify(pj, null, 2) + "\n", "utf8");
note(`  appended round ${n} to progress.json (${pj.rounds.length} rounds recorded)`);
note(`\n  next: read shots/ab-*.png and reference/${path.basename(THEIRS)} with your own eyes,`);
note(`  then send the worst axis (${r.void ? "n/a — round void" : worst?.[0] + " " + worst?.[1]?.delta}) back to a builder.`);
}
