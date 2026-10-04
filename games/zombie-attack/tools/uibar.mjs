#!/usr/bin/env node
/**
 * THE HARSH CRITIC.
 *
 * Bars cannot be raised by the builder marking its own homework. This tool
 * exists so that a UI change is judged by something that did not write it:
 *
 *   1. PER-SIDE DESCRIPTION. Before anything is scored, the judge states what
 *      it can actually see in a frame (how many seed packets, is the tooltip
 *      open, is the progress bar populated). Those are checkable facts.
 *
 *   2. VOID ON A MISREAD. A ground-truth manifest knows what is in each frame.
 *      If the judge's description contradicts it, the pair is VOID and not
 *      scored — a judge that cannot count the packets cannot be trusted about
 *      the shadows. This is the guard against a confidently wrong critic
 *      laundering itself into a verdict.
 *
 *   3. PER-SIDE SCORING on five axes, median across frames, asked without any
 *      side-by-side to anchor it.
 *
 *   4. SIDE BY SIDE, BLIND, FOR THE PREFERENCE. Order randomised, no labels,
 *      no file names, asked LAST so it cannot colour 1-3. This is the actual
 *      question — "which one looks better" — and a tie is scored as a LOSS for
 *      the candidate, because "I cannot tell the difference" is not evidence of
 *      an improvement.
 *
 * The bar is a directory of frames; the candidate is another directory with the
 * same slugs. Pairing is by slug, so a candidate that only covers some screens
 * cannot quietly pass by omitting the ugly ones — missing pairs are reported as
 * failures.
 *
 *   node tools/uibar.mjs --bar shots/bar --cand shots/cand-1
 *   node tools/uibar.mjs --bar shots/bar --cand shots/cand-1 --only help-top,hud-board
 *   node tools/uibar.mjs --bar shots/bar --cand shots/cand-1 --judge-repeat 2
 *
 * Exit code 0 only if every pair is a WIN. Anything else exits 1, which is what
 * the loop keys off.
 */
import fs from "node:fs";
import path from "node:path";
import { askVlm } from "./vlm.mjs";
import { ROOT } from "./cdp.mjs";

/* ------------------------------------------------------------------ *
 * args
 * ------------------------------------------------------------------ */
const argv = process.argv.slice(2);
const arg = (k, d) => {
  const i = argv.indexOf(`--${k}`);
  return i >= 0 && argv[i + 1] && !argv[i + 1].startsWith("--") ? argv[i + 1] : d;
};
const BAR = path.resolve(ROOT, arg("bar", "shots/bar"));
const CAND = path.resolve(ROOT, arg("cand", "shots/cand"));
const ONLY = arg("only", "") ? arg("only", "").split(",").map((s) => s.trim()) : null;
const REPEAT = Math.max(1, Number(arg("judge-repeat", 1)));
const MODEL = process.env.ZOO_VLM_MODEL || undefined;
/**
 * Fast mode: one vision call per pair instead of five.
 *
 * The expensive path (describe each side, score each side, then the blind
 * preference) is the trustworthy one and is what decides whether a build is
 * done. It is also too slow to sit inside a sub-agent's edit loop, where it
 * would run a dozen times an hour.
 *
 * Fast mode keeps the part that cannot be faked — the blind side-by-side, which
 * already asks the judge to describe both images and to name which is which —
 * and drops the redundant per-side scoring, whose only job was to catch a judge
 * drifting off-axis. Void detection still works: A_OVERLAY / B_OVERLAY come back
 * in the side-by-side answer and are checked against the recorded ground truth.
 */
const FAST = argv.includes("--fast");

/* ------------------------------------------------------------------ *
 * Ground truth. What is actually in each frame, taken from the app rather
 * than from memory — see tools/scenarios/uibar-truth.mjs, which fills
 * .uibar-truth.json. A missing entry means no void check for that slug, not a
 * pass.
 * ------------------------------------------------------------------ */
const TRUTH_FILE = path.join(ROOT, "shots", ".uibar-truth.json");
const TRUTH = fs.existsSync(TRUTH_FILE) ? JSON.parse(fs.readFileSync(TRUTH_FILE, "utf8")) : {};

/* ------------------------------------------------------------------ *
 * Axes. Deliberately about the INTERFACE, not the lawn: the lawn is not
 * what this work touches, and scoring it would let a beautiful board carry a
 * muddy HUD.
 * ------------------------------------------------------------------ */
const AXES = [
  ["HIERARCHY", "can you tell at a glance what is a control, what is information, and what is decoration? Or does everything shout at the same volume?"],
  ["CRAFT", "does this look hand-made and deliberate, or like default browser widgets and flat CSS gradients?"],
  ["CONTRAST", "is every piece of text comfortable to read, including the small secondary labels? Or is anything grey-on-brown and muddy?"],
  ["COHESION", "do the panels, cards and buttons look like one family, or like they were styled one at a time by different people?"],
  ["RESTRAINT", "is the decoration serving the content, or is it noise? A busy screen that stays readable scores high; a busy screen that fights itself scores zero."],
];

/**
 * THE BOARD IS NOT UNDER JUDGEMENT.
 *
 * These frames are full of a rendered 3D lawn — grass texture, grid lines,
 * cartoon zombies, combat text splashed across the middle. Left unmentioned, a
 * judge spends its verdict on them: an early round came back complaining that the
 * candidate had "removed the distracting pixel-art grass texture" and "eliminated
 * the noisy brown tooltip background", neither of which was changed, and the
 * second half of which was simply wrong about what was on screen.
 *
 * So every prompt says it outright. The work being judged is the 2D interface
 * chrome and typography drawn on top of that board.
 */
const SCOPE = `
IMPORTANT SCOPE. This screenshot is mostly a rendered 3D game board — grass, grid lines,
plants, zombies, combat text. NONE of that is what is being judged and none of it can be
changed by this work. Ignore the board completely. Judge ONLY the 2D interface: the panels,
cards, buttons, bars and text, their material, depth, typography and contrast. Never
comment on the lawn, the grass, the grid, the plants, the zombies, or the game art, and
never count them as a difference between the two images.`;

const DESCRIBE = `Look at this screenshot of a game interface.${SCOPE}

Before scoring anything, report ONLY what you can actually see IN THE INTERFACE, in this exact form:

TOPBAR: <yes|no — is there a horizontal bar of plant seed cards along the very TOP edge of the screen>
PACKETS: <how many plant seed packets are in that top bar, or NONE>
OVERLAY: <the headline of the modal screen shown, or NONE>

Be literal. Do not correct anything, and do not guess at what "should" be there.`;

const SCORE = `Now score this game INTERFACE on each axis below, 1-10.${SCOPE}

Be a harsh critic: a 7 is competent and unremarkable, an 8 is good, a 9 is genuinely well designed, and a 10 is something you would screenshot as a reference. Do not give a 9 out of politeness.

1. HIERARCHY — ${AXES[0][1]}
2. CRAFT — ${AXES[1][1]}
3. CONTRAST — ${AXES[2][1]}
4. COHESION — ${AXES[3][1]}
5. RESTRAINT — ${AXES[4][1]}

Reply in exactly this form and nothing else:
1. HIERARCHY: <n>
2. CRAFT: <n>
3. CONTRAST: <n>
4. COHESION: <n>
5. RESTRAINT: <n>
FIX: <the one specific change to the INTERFACE that would most improve this screen>`;

const SIDE_BY_SIDE = `You are shown two screenshots of a game interface, labelled only "Image A" and "Image B". They are the same game, the same screen, at the same moment in the same viewport.${SCOPE}

Be a harsh critic. Do not assume either is better because of how it happens to be presented, and do not prefer one for being brighter or more saturated overall — judge the design of the interface itself: hierarchy, craft, legibility, cohesion.

First describe each, factually, counting INTERFACE elements only:
A_TOPBAR: <yes|no>   A_PACKETS: <n|NONE>   A_OVERLAY: <headline or NONE>   A_CARDS: <n|NONE>   A_MOOD: <one word>
B_TOPBAR: <yes|no>   B_PACKETS: <n|NONE>   B_OVERLAY: <headline or NONE>   B_CARDS: <n|NONE>   B_MOOD: <one word>

Then answer, in exactly this form and nothing else:
PICK: A or B
CONFIDENT: yes or no
WHY: <one sentence, about the interface only>
REGRESSION: <the single most obvious INTERFACE thing the image you did NOT pick does worse, or NONE>

PICK answers "which one looks better". Judge on interface design quality only. If you genuinely cannot tell, say so — but be aware that refusing to choose counts as a failure for the newer version, so only decline if the two are truly indistinguishable.`;

void 0;

/* ------------------------------------------------------------------ *
 * parsing — everything is read back out of the judge's own words so a
 * round can be re-checked by hand from the transcript
 * ------------------------------------------------------------------ */
const num = (t, label) => {
  const m = t.match(new RegExp(`${label}\\s*[:=]\\s*(\\d+(?:\\.\\d+)?)`, "i"));
  return m ? Number(m[1]) : null;
};
const word = (t, label) => {
  const m = t.match(new RegExp(`${label}\\s*[:=]\\s*([^\\n]*)`, "i"));
  return m ? m[1].trim() : null;
};
const yesno = (t, label) => {
  const v = word(t, label);
  if (!v) return null;
  if (/^(yes|true)\b/i.test(v)) return true;
  if (/^(no|false|none)\b/i.test(v)) return false;
  return null;
};
/**
 * Read the judge's preference out of its own words.
 *
 * Tolerant on purpose. An earlier run reported five "the judge would not commit"
 * results that were not indecision at all — the judge had answered, in prose,
 * with a bolded letter or a sentence naming an image, and this parser simply
 * could not find the literal token it had been asked for. Counting a formatted
 * non-answer as a design failure is how an instrument starts lying.
 */
const pick = (t) => {
  const direct = t.match(/\bPICK\s*[:=]?\s*\**\s*([AB])\b/i);
  if (direct) return direct[1].toUpperCase();
  // "Image A looks better", "**A** is better", "A wins", "I'd choose A"
  const prose = t.match(/(?:image|picture|screenshot|version)?\s*\**([AB])\**\s*(?:looks|is|feels|reads|appears|wins|is better|wins clearly|prefer)\b/i);
  if (prose) return prose[1].toUpperCase();
  const labelled = t.match(/\b(?:better|stronger|preferred)\b[^.\n]*?\b([AB])\b/i);
  if (labelled) return labelled[1].toUpperCase();
  // "I would choose A", "going with B", "select image A"
  const verb = t.match(/\b(?:choose|select|pick|go with|opt for)\s+(?:with\s+|image\s+|the\s+)?\**([AB])\b/i);
  if (verb) return verb[1].toUpperCase();
  return null;
};

function median(xs) {
  const s = xs.filter((n) => Number.isFinite(n)).sort((a, b) => a - b);
  if (!s.length) return null;
  const mid = s.length >> 1;
  return s.length % 2 ? s[mid] : (s[mid - 1] + s[mid]) / 2;
}

function parseScores(text) {
  const out = {};
  for (const [name] of AXES) out[name] = num(text, name);
  return out;
}

/**
 * The void check. Compares what the judge SAID it saw with what the app says is
 * in the frame. Any hard contradiction and the pair is discarded rather than
 * scored.
 *
 * Tuned deliberately loose, because a void check that fires on trivia voids
 * the rounds worth reading. It exists to catch a judge that is looking at the
 * wrong picture entirely — not to catch one that miscounted by one packet in a
 * row of eight. Questions that do not apply to the frame are skipped rather
 * than failed: if the judge says there is no top bar, then the top-bar
 * questions have no answer to check.
 */
function checkTruth(slug, desc) {
  const t = TRUTH[slug];
  if (!t) return { ok: true, note: "no ground truth recorded" };
  const problems = [];

  const sawTopBar = yesno(desc, "TOPBAR");
  const topBarUp = t.packets > 0;

  const checkNum = (label, key, tol = 0) => {
    const said = num(desc, label);
    const real = t[key];
    if (said === null || real === undefined || real === null) return;
    if (Math.abs(said - real) > tol) problems.push(`${label}: judge said ${said}, frame has ${real}`);
  };
  const checkBool = (label, key) => {
    const said = yesno(desc, label);
    if (said === null || t[key] === undefined || t[key] === null) return;
    // truth arrives from the DOM as both booleans and counts; compare as truth
    if (said !== Boolean(t[key])) problems.push(`${label}: judge said ${said ? "yes" : "no"}, frame has ${t[key] ? "yes" : "no"}`);
  };

  if (sawTopBar === false && topBarUp) {
    problems.push("TOPBAR: judge says there is no top bar, but the frame has one");
  }
  if (sawTopBar === true && !topBarUp) {
    // the judge may legitimately be calling the attract row a "top bar"; only
    // a packet count matters here, and it is checked with slack
  }

  // One packet of slack: eight cards in a row is a counting problem for a
  // vision model, not a sign it is reading a different image. On a title screen
  // the attract row gets called "packets", so the count is not asserted at all
  // there — the overlay check below covers whether the right screen is loaded.
  // What gets asserted, and why the rest does not.
  //
  // A void check has to fire only when the judge is demonstrably looking at a
  // different picture — not when it used a different word for the same thing.
  // Asserting on TOOLTIP and CARDCOUNT voided a dozen perfectly good rounds:
  // the judge called the sun-counter chip and the wave banner "a tooltip", and
  // counted anywhere between 1 and 15 "cards" on the same help page. Neither
  // question is discriminating, so neither is a test of anything.
  //
  // What survives is the set of facts the judge reports reliably: is this the
  // right screen, is there a top bar, how many packets are in it, is there a
  // progress bar underneath.
  if (topBarUp) checkNum("PACKETS", "packets", t.packets > 2 ? 1 : 0);
  if (topBarUp) checkBool("PROGRESSBAR", "progressbar");

  const ov = word(desc, "OVERLAY");
  if (ov && t.overlay && !/^none/i.test(ov) && !/^none/i.test(String(t.overlay))) {
    const a = String(ov).toLowerCase().replace(/[^a-z一-鿿]/g, "");
    const b = String(t.overlay).toLowerCase().replace(/[^a-z一-鿿]/g, "");
    if (a && b && a !== b && !b.includes(a) && !a.includes(b)) problems.push(`OVERLAY: judge said "${ov}", frame is "${t.overlay}"`);
  }
  return { ok: problems.length === 0, problems };
}

/* ------------------------------------------------------------------ *
 * run
 * ------------------------------------------------------------------ */
const barFiles = fs.existsSync(BAR) ? fs.readdirSync(BAR).filter((f) => f.endsWith(".png")) : [];
const candFiles = fs.existsSync(CAND) ? fs.readdirSync(CAND).filter((f) => f.endsWith(".png")) : [];

if (!barFiles.length) {
  console.error(`no bar frames in ${path.relative(ROOT, BAR)} — capture the bar first`);
  process.exit(1);
}

let pairs = barFiles
  .map((f) => ({ slug: f.replace(/__[^.]+\.png$/, ""), file: f }))
  .filter((p) => candFiles.includes(p.file))
  .filter((p) => !ONLY || ONLY.some((o) => p.slug.includes(o)));

// A missing frame is only a failure if it was supposed to be there. When a
// sub-agent is told to look at `--only help-`, every other slug is legitimately
// absent from its candidate, and reporting 39 of them as failures would drown
// the one or two results that matter.
const inScope = (slug) => !ONLY || ONLY.some((o) => slug.includes(o));
const missing = barFiles
  .filter((f) => !candFiles.includes(f))
  .map((f) => f.replace(/__[^.]+\.png$/, ""))
  .filter(inScope);

console.log(`\n${"=".repeat(72)}`);
console.log(`THE BAR vs THE CANDIDATE`);
console.log(`  bar         ${path.relative(ROOT, BAR)}  (${barFiles.length} frames)`);
console.log(`  candidate   ${path.relative(ROOT, CAND)}  (${candFiles.length} frames)`);
console.log(`  comparing   ${pairs.length} paired / ${missing.length} missing from candidate`);
if (missing.length) console.log(`  MISSING     ${missing.join(", ")}`);
console.log(`${"=".repeat(72)}\n`);

if (!pairs.length) {
  console.log("FAIL — nothing to compare. A candidate that covers nothing does not pass.");
  process.exit(1);
}

const results = [];

for (const pair of pairs) {
  const barAbs = path.join(BAR, pair.file);
  const candAbs = path.join(CAND, pair.file);
  const flip = Math.random() < 0.5;
  // A = bar when not flipped; the judge never learns which.
  const pairImgs = flip ? [candAbs, barAbs] : [barAbs, candAbs];
  const candLabel = flip ? "A" : "B";

  process.stdout.write(`  ${pair.slug.padEnd(26)} `);

  let dA, dB, sA, sB;
  if (FAST) {
    dA = dB = sA = sB = { text: "" };
  } else {
    [dA, dB] = await Promise.all([
      askVlm([pairImgs[0]], DESCRIBE, { maxTokens: 700, temperature: 0, model: MODEL }),
      askVlm([pairImgs[1]], DESCRIBE, { maxTokens: 700, temperature: 0, model: MODEL }),
    ]);
    [sA, sB] = await Promise.all([
      askVlm([pairImgs[0]], SCORE, { maxTokens: 700, temperature: 0.2, model: MODEL }),
      askVlm([pairImgs[1]], SCORE, { maxTokens: 700, temperature: 0.2, model: MODEL }),
    ]);
  }

  // Repeat the blind preference; a verdict whose sign flips between samples
  // cannot say which side we are on, and is reported as undecided.
  const picks = [];
  for (let r = 0; r < REPEAT; r++) {
    const sbs = await askVlm(pairImgs, SIDE_BY_SIDE, { maxTokens: 1400, temperature: 0.2, model: MODEL });
    picks.push({ letter: pick(sbs.text), text: sbs.text.trim() });
    // In fast mode the side-by-side answer is also the only description we have,
    // so mine A_/B_ facts out of it for the void check.
    if (FAST) {
      dA.text = `A_OVERLAY: ${word(sbs.text, "A_OVERLAY")} A_TOPBAR: ${word(sbs.text, "A_TOPBAR")} A_PACKETS: ${word(sbs.text, "A_PACKETS")}`;
      dB.text = `B_OVERLAY: ${word(sbs.text, "B_OVERLAY")} B_TOPBAR: ${word(sbs.text, "B_TOPBAR")} B_PACKETS: ${word(sbs.text, "B_PACKETS")}`;
    }
  }
  const letters = picks.map((p) => p.letter).filter(Boolean);
  const agree = new Set(letters).size === 1 && letters.length === REPEAT;
  const choseCand = letters[0] === candLabel;

  const truthA = checkTruth(pair.slug, dA.text);
  const truthB = checkTruth(pair.slug, dB.text);
  const scoresA = parseScores(sA.text);
  const scoresB = parseScores(sB.text);
  const axes = AXES.map(([n]) => n);
  const delta = FAST
    ? {}
    : Object.fromEntries(axes.map((a) => [a, (scoresB[a] ?? 0) - (scoresA[a] ?? 0)]));

  const void_ = !truthA.ok || !truthB.ok;
  let verdict;
  if (void_) verdict = "VOID";
  else if (!agree) verdict = "UNDECIDED";
  else verdict = choseCand ? "WIN" : "LOSS";

  results.push({
    slug: pair.slug, verdict, agree, choseCand, flip,
    bar: scoresA, cand: scoresB, delta,
    voidProblems: [...(truthA.problems || []), ...(truthB.problems || [])],
    fixes: [word(sA.text, "FIX"), word(sB.text, "FIX")].filter(Boolean),
    why: picks[0] ? word(picks[0].text, "WHY") : null,
    describe: { A: dA.text.trim(), B: dB.text.trim() },
    sbs: picks.map((p) => p.text),
  });

  const tag = { WIN: "\x1b[32mWIN\x1b[0m", LOSS: "\x1b[31mLOSS\x1b[0m", VOID: "\x1b[33mVOID\x1b[0m", UNDECIDED: "\x1b[35mUNDECIDED\x1b[0m" }[verdict];
  const axisLine = FAST
    ? (agree ? (choseCand ? "picked the candidate" : "picked the BAR") : "the judge would not commit")
    : axes.map((a) => `${a.slice(0, 3)} ${delta[a] >= 0 ? "+" : ""}${delta[a]}`).join(" ");
  console.log(`${tag}  ${axisLine}`);
  if (verdict !== "WIN") {
    if (verdict === "VOID") console.log(`      judge misread the frame: ${results.at(-1).voidProblems.join("; ")}`);
    if (verdict === "LOSS") {
      console.log(`      why it preferred the bar: ${results.at(-1).why}`);
      const reg = picks.map((p) => word(p.text, "REGRESSION")).filter(Boolean);
      if (reg.length) console.log(`      it said the bar does this better: ${reg[0]}`);
    }
    if (verdict === "UNDECIDED") console.log(`      the judge could not tell them apart — that counts as a failure here`);
    const fix = FAST ? null : results.at(-1).fixes[flip ? 1 : 0];
    if (fix) console.log(`      the bar's own critic said: ${fix}`);
  }
}

/* ------------------------------------------------------------------ *
 * verdict
 * ------------------------------------------------------------------ */
const wins = results.filter((r) => r.verdict === "WIN").length;
const losses = results.filter((r) => r.verdict === "LOSS").length;
const voids = results.filter((r) => r.verdict === "VOID").length;
const undecided = results.filter((r) => r.verdict === "UNDECIDED").length;

const bySlug = new Map();
for (const r of results) {
  const key = r.slug.replace(/__.*$/, "");
  if (!bySlug.has(key)) bySlug.set(key, []);
  bySlug.get(key).push(r);
}

console.log(`\n${"=".repeat(72)}`);
console.log(`VERDICT: ${wins} win / ${losses} loss / ${voids} void / ${undecided} undecided of ${results.length} pairs`);
console.log(`${"-".repeat(72)}`);
for (const [slug, rs] of bySlug) {
  const w = rs.filter((r) => r.verdict === "WIN").length;
  const ok = w === rs.length;
  const axes = AXES.map(([a]) => {
    const m = median(rs.map((r) => r.delta[a]));
    return `${a.slice(0, 3)} ${m === null ? "--" : (m >= 0 ? "+" : "") + m}`;
  }).join("  ");
  console.log(`  ${ok ? "\x1b[32mPASS\x1b[0m" : "\x1b[31mFAIL\x1b[0m"} ${slug.padEnd(18)} ${w}/${rs.length}  ${axes}`);
}
if (missing.length) console.log(`  \x1b[31mFAIL\x1b[0m MISSING SCREENS: ${missing.join(", ")}`);
console.log(`${"=".repeat(72)}\n`);

const allWin = wins === results.length && !missing.length;
if (allWin) console.log("\x1b[32mTHE CANDIDATE BEATS THE BAR ON EVERY FRAME.\x1b[0m\n");
else {
  console.log("\x1b[31mNOT AT THE BAR.\x1b[0m The frames above marked FAIL/LOSS/VOID are not done.\n");
}

const reportPath = path.join(ROOT, "shots", `.uibar-${path.basename(CAND)}.json`);
fs.writeFileSync(reportPath, JSON.stringify({ bar: BAR, cand: CAND, results, wins, losses, voids, undecided, missing }, null, 2));
console.log(`transcript: ${path.relative(ROOT, reportPath)}\n`);

process.exit(allWin ? 0 : 1);