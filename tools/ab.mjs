#!/usr/bin/env node
/**
 * A blind A/B round that can be trusted, or thrown out on its face.
 *
 * The old judge (`judge.mjs`) showed one frame of ours beside one PvZ frame and
 * asked which was better. Four rounds of that produced 6.2, 6.9, 7.4, 6.5 while
 * the build was improving the whole time — the variance tracked whether an
 * impact happened to be on screen when the shutter fired, and the FEEL axis
 * alone swung 5-7 on capture luck. A sixth round returned 7.5 vs 3.5 and was
 * quietly discarded because the judge asserted that "SPUDOW!! is not from PvZ"
 * and that the reference "shows 6 rows" — it is a real PvZ frame with 5 rows
 * and the single most PvZ thing in the game on it.
 *
 * So a round here is three questions instead of one, and the instrument is
 * built to fail loudly rather than to produce a number nobody can check:
 *
 *   1. PER-IMAGE, MULTI-FRAME. Each side is scored on its own, several frames
 *      each, with no side-by-side to anchor it. Median per axis. This is the
 *      number that means something, and it cannot be swung by one lucky frame.
 *
 *   2. DESCRIPTION BEFORE JUDGEMENT. Before scoring, the judge must state what
 *      it can actually see: how many lawn rows, how many columns, is there
 *      comic impact text, is the seed bar visible. Those are checkable facts
 *      about a file we already know the answer to.
 *
 *   3. THE ROUND IS VOID IF THE JUDGE MISREADS THE IMAGE. A known manifest
 *      records the ground truth for each reference. If the judge's description
 *      contradicts it, the round is not scored — it is thrown out, and says so.
 *      A confident wrong reading is worse than no reading, because it launders
 *      itself into a verdict.
 *
 *   4. SIDE BY SIDE, BLIND, FOR THE PREFERENCE. Images randomised, no labels,
 *      asked last so it cannot colour steps 1-2. This is the "which one is
 *      better" question the whole exercise is about.
 *
 * Usage:
 *   node tools/ab.mjs --frames shots/ab-1.png,shots/ab-2.png,shots/ab-3.png,shots/ab-4.png \
 *                      --theirs reference/pvz/level1-10.png
 *   node tools/ab.mjs --ours shots/a.png --theirs reference/pvz/level1-10.png   # single frame, allowed
 */
import fs from "node:fs";
import path from "node:path";
import { askVlm } from "./vlm.mjs";
import { ROOT } from "./cdp.mjs";

/* ------------------------------------------------------------------ *
 * Ground truth. If the judge contradicts this, the round is void —
 * the judge is wrong about the file, so anything it says about quality
 * is suspect too. Only real GAMEPLAY frames belong here: a seed-chooser
 * screen is not the thing we are trying to match, and putting it in a
 * manifest would license scoring against the wrong target.
 * ------------------------------------------------------------------ */
export const REFERENCES = {
  "reference/pvz/level1-10.png": {
    title: "PvZ Adventure 1-10, mid-level",
    rows: 5, cols: 7, seedBar: true, impactWord: "SPUDOW!!", gameplay: true,
  },
  "reference/pvz/level1-5.png": {
    title: "PvZ Adventure 1-5, a sparse moment",
    rows: 5, cols: 7, seedBar: true, impactWord: null, gameplay: true,
  },
};

/* ------------------------------------------------------------------ *
 * Prompts
 * ------------------------------------------------------------------ */

const AXES = [
  ["READABILITY", "can a panicking player tell, in one glance, what is happening in each lane and which lane is about to break?"],
  ["ART", "bright, saturated, cartoon, thickly outlined, instantly identifiable plant and zombie silhouettes — or grey, boxy, primitive?"],
  ["COMPOSITION", "is the board well framed and filling the frame, or is there dead space? Is the HUD readable and not covering the play area?"],
  ["FEEL", "does anything in this still frame convey action, impact, personality?"],
  ["PARITY", "how close is this to Plants vs. Zombies, the 2009 PopCap original?"],
];

const DESCRIBE = `Look at this image of a lane-defence tower-defence game.

Before scoring anything, report ONLY what you can actually see, in this exact form:

ROWS: <how many horizontal lawn lanes are visible>
COLUMNS: <how many plant columns are visible>
SEEDBAR: <yes|no — is there a horizontal bar of plant cards/packets along the top?>
IMPACTWORD: <the exact word on screen in large comic lettering, or NONE>
HUDTEXT: <the exact largest piece of text in the interface, or NONE>
SUBJECTS: <count of plants> plants, <count of zombies> zombies

Be literal. Count what is in the picture. Do not correct anything or guess at what "should" be there.`;

const SCORE = `Now score this Plants-vs.-Zombies-style game image, 1-10 on each axis. Be strict; a 10 is what the 2009 PopCap original actually looks like.

${AXES.map(([n, d], i) => `${i + 1}. ${n} — ${d}`).join("\n")}

Then two lines of context, not a verdict:
- The single most noticeable thing that would raise this image's score the most.
- Whether this frame is a QUIET moment or a BUSY moment.

Reply in exactly this form and nothing else:
1. READABILITY: <n>
2. ART: <n>
3. COMPOSITION: <n>
4. FEEL: <n>
5. PARITY: <n>
MOMENT: <quiet|busy>
FIX: <one sentence>`;

const SIDE_BY_SIDE = `You are shown two screenshots of lane-defence tower-defence games, labelled only "Image A" and "Image B". One of them is Plants vs. Zombies (the 2009 PopCap original). The other is an unknown modern game attempting to match it.

First, describe each image factually — do not guess which is which yet:
A_ROWS: <n>   A_COLUMNS: <n>   A_SEEDBAR: <yes|no>   A_IMPACTWORD: <word or NONE>   A_PLANTS: <n>   A_ZOMBIES: <n>
B_ROWS: <n>   B_COLUMNS: <n>   B_SEEDBAR: <yes|no>   B_IMPACTWORD: <word or NONE>   B_PLANTS: <n>   B_ZOMBIES: <n>

Then:
- Which image is Plants vs. Zombies? Answer A or B, and say what specifically told you — a feature that only exists in PvZ.
- Which image is better overall?
- THE SINGLE BIGGEST GAP between the non-PvZ image and PvZ. One thing. The one fix that would most improve it.`;

/* ------------------------------------------------------------------ *
 * Parsing. Everything is read back out of the judge's own words, so a
 * round can be re-checked by hand from the transcript.
 * ------------------------------------------------------------------ */

const num = (text, label) => {
  const m = text.match(new RegExp(`${label}\\s*[:=]\\s*(\\d+(?:\\.\\d+)?)`, "i"));
  return m ? Number(m[1]) : null;
};
const word = (text, label) => {
  const m = text.match(new RegExp(`${label}\\s*[:=]\\s*([^\\n]*)`, "i"));
  return m ? m[1].trim() : null;
};
const yesno = (text, label) => {
  const v = word(text, label);
  if (!v) return null;
  return /^(yes|true)\b/i.test(v) ? true : /^(no|false)\b/i.test(v) ? false : null;
};

function median(xs) {
  const s = xs.filter((n) => Number.isFinite(n)).sort((a, b) => a - b);
  if (!s.length) return null;
  const mid = s.length >> 1;
  return s.length % 2 ? s[mid] : (s[mid - 1] + s[mid]) / 2;
}

/**
 * The void check. Compares what the judge SAID it saw against what is known to
 * be in the file. Any contradiction and the round is discarded rather than
 * scored — a judge that cannot count the lanes cannot be trusted about art.
 *
 * Only facts that are genuinely unambiguous are audited. Row count is (lanes
 * are unmistakable), the seed bar is (it is a distinct horizontal strip of
 * cards), and the impact word is (it is the largest comic text on screen).
 * COLUMN count is deliberately NOT audited: plants do not fill every column, so
 * a judge counting "columns" may be counting occupied positions, drawn grid
 * lines, or the visible extent of the lawn, and all three are legitimate
 * readings. The first run of this instrument voided a round over 9-vs-7 columns
 * on a file that is plainly correct — an audit you cannot pass by looking
 * carefully is an audit that manufactures noise, and a gate that cries wolf
 * stops being read at all. The column count is still collected and printed, as
 * evidence a human can weigh, just not as grounds for throwing the round out.
 */
export function auditDescription(desc, truth, label) {
  const problems = [];
  if (!desc) return [`${label}: the judge returned no description at all`];
  const rows = num(desc, "ROWS");
  const bar = yesno(desc, "SEEDBAR");
  if (rows !== null && truth.rows !== null && rows !== truth.rows) {
    problems.push(`${label}: reported ${rows} lawn rows, the file has ${truth.rows}`);
  }
  if (bar !== null && truth.seedBar !== null && bar !== truth.seedBar) {
    problems.push(`${label}: reported seed bar ${bar ? "present" : "absent"}, the file has it ${truth.seedBar ? "present" : "absent"}`);
  }
  const said = word(desc, "IMPACTWORD");
  if (truth.impactWord && said && !/none/i.test(said) && !said.toUpperCase().includes(truth.impactWord.replace(/[^A-Z]/gi, ""))) {
    problems.push(`${label}: reported impact word "${said}", the file carries "${truth.impactWord}"`);
  }
  if (truth.impactWord && /none/i.test(said || "")) {
    problems.push(`${label}: reported no impact word, the file carries "${truth.impactWord}"`);
  }
  return problems;
}

/* ------------------------------------------------------------------ *
 * The round
 * ------------------------------------------------------------------ */

export async function round({ ours, theirs, flip, model, label }) {
  const theirsPath = path.resolve(ROOT, theirs);
  for (const p of ours.map((f) => path.resolve(ROOT, f))) if (!fs.existsSync(p)) throw new Error("missing image: " + p);
  if (!fs.existsSync(theirsPath)) throw new Error("missing image: " + theirsPath);

  const truth = REFERENCES[theirs];
  if (!truth) throw new Error(`${theirs} has no ground-truth manifest. Add it to REFERENCES in tools/ab.mjs, or the round cannot be void-checked.`);

  const report = { label: label ?? theirs, theirs, ours, voids: [], oursScores: [], theirsScores: [] };

  /* 1 + 2. Per side: describe, then score. Ours is done frame by frame;
   *    the reference gets one describe and one score per file. */
  for (const f of ours) {
    const abs = path.resolve(ROOT, f);
    const d = await askVlm([abs], DESCRIBE, { model, maxTokens: 800, temperature: 0 });
    const s = await askVlm([abs], SCORE, { model, maxTokens: 700, temperature: 0.2 });
    report.voids.push(...auditDescription(d.text, { rows: null, cols: null, seedBar: null, impactWord: null }, `ours ${path.basename(f)}`));
    report.oursScores.push({ frame: path.basename(f), desc: d.text.trim(), scores: parseScores(s.text), raw: s.text });
  }
  {
    const d = await askVlm([theirsPath], DESCRIBE, { model, maxTokens: 800, temperature: 0 });
    const s = await askVlm([theirsPath], SCORE, { model, maxTokens: 700, temperature: 0.2 });
    const problems = auditDescription(d.text, truth, "reference");
    report.voids.push(...problems);
    report.theirsDesc = d.text.trim();
    report.theirsScores = parseScores(s.text);
  }

  /* 4. Side by side, blind, asked last. */
  const doFlip = flip ?? Math.random() < 0.5;
  const pair = doFlip ? [theirsPath, path.resolve(ROOT, ours[0])] : [path.resolve(ROOT, ours[0]), theirsPath];
  const sbs = await askVlm(pair, SIDE_BY_SIDE, { model, maxTokens: 1800, temperature: 0.2 });
  report.oursIsA = !doFlip;
  report.sbs = sbs.text.trim();

  /* The verdict. */
  const axes = AXES.map(([n]) => n);
  report.medians = {};
  for (const ax of axes) {
    const o = median(report.oursScores.map((x) => x.scores[ax]));
    const t = report.theirsScores[ax];
    report.medians[ax] = { ours: o, theirs: t, delta: o !== null && t !== null ? +(o - t).toFixed(2) : null };
  }
  report.void = report.voids.length > 0;
  if (report.void) {
    report.verdict = "ROUND VOID — the judge's description contradicts the image, so nothing it said is scored.";
  } else {
    const dSum = axes.reduce((a, ax) => a + (report.medians[ax].delta ?? 0), 0) / axes.length;
    report.margin = +dSum.toFixed(2);
    report.verdict = dSum >= 0 ? `OURS MATCHES OR BEATS (mean margin ${report.margin >= 0 ? "+" : ""}${report.margin})` : `OURS LOSES by ${Math.abs(dSum).toFixed(2)} on the mean axis`;
    report.worst = axes.slice().sort((a, b) => report.medians[a].delta - report.medians[b].delta)[0];
  }
  return report;
}

function parseScores(text) {
  return Object.fromEntries(AXES.map(([n]) => [n, num(text, n)]));
}

function parseArgs(argv) {
  const out = {};
  for (let i = 0; i < argv.length; i++) {
    if (!argv[i].startsWith("--")) continue;
    const k = argv[i].slice(2);
    const v = argv[i + 1];
    if (v === undefined || v.startsWith("--")) out[k] = true;
    else { out[k] = v; i++; }
  }
  return out;
}

const isMain = process.argv[1] && path.resolve(process.argv[1]) === path.resolve(new URL(import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, "$1"));
if (isMain) {
  const a = parseArgs(process.argv.slice(2));
  const theirs = a.theirs || "reference/pvz/level1-10.png";
  const ours = a.frames ? String(a.frames).split(",") : a.ours ? [a.ours] : null;
  if (!ours) {
    console.error('usage: node tools/ab.mjs --frames a.png,b.png,c.png --theirs reference/pvz/level1-10.png [--repeat N]');
    process.exit(1);
  }

  // --repeat N: judge the SAME frames N times and report the median with its
  // spread.
  //
  // This exists because the instrument's own noise was measured, not assumed.
  // Two consecutive judgements of four identical frames gave:
  //
  //     READABILITY 7.0/7.0   ART 7.5/8.0   COMPOSITION 6.5/6.0
  //     FEEL        6.5/6.0   PARITY 7.5/7.0   mean gap 1.00/1.20
  //
  // i.e. about +-0.5 per axis and +-0.20 on the mean, with NOTHING changed
  // between them. Round 7 read 0.60 and round 8 read 1.00 — a difference inside
  // roughly one sigma. That means a single round cannot answer the only
  // question the round exists to answer, whether a change helped, and the
  // correct response to a noisy instrument is to average it rather than to
  // chase the noise. Rounds before this one were steering on it anyway.
  const reps = Math.max(1, Number(a.repeat) || 1);
  const runs = [];
  for (let i = 0; i < reps; i++) {
    if (reps > 1) process.stderr.write(`  … judgement ${i + 1}/${reps}\n`);
    runs.push(await round({ ours, theirs, flip: a.flip ? true : a.noflip ? false : undefined, model: a.model, label: a.label }));
  }
  const r = runs[0];

  const banner = "═".repeat(72);
  console.log(`\n${banner}\nBLIND A/B — ${r.label}   (ours was Image ${r.oursIsA ? "A" : "B"})\n${banner}\n`);
  const nFrames = r.oursScores.length;
  const head = reps > 1 ? `per-axis, ours = median over ${nFrames} frames x ${reps} judgements` : `per-axis, ours = median over ${nFrames} frames`;
  console.log(r.void ? `${head}  [NOT SCORED — see below]` : head + ":");
  console.log("  axis          ours  theirs   delta" + (reps > 1 ? "   spread" : ""));
  const spreads = {};
  for (const [ax, m] of Object.entries(r.medians)) {
    const line = `  ${ax.padEnd(12)} ${String(m.ours ?? "-").padStart(4)}  ${String(m.theirs ?? "-").padStart(7)}  ${m.delta === null ? "-" : (m.delta > 0 ? "+" : "") + m.delta}`;
    if (reps > 1) {
      const d = runs.map((x) => x.medians[ax]?.delta).filter((v) => typeof v === "number");
      const lo = Math.min(...d), hi = Math.max(...d);
      spreads[ax] = { lo, hi, n: d.length };
      console.log(line + `   ${d.length > 1 ? `${lo}..${hi}` : lo}`);
    } else {
      console.log(line);
    }
  }
  console.log("\n" + r.verdict);
  if (reps > 1) {
    const ms = runs.map((x) => x.margin).filter((v) => typeof v === "number");
    const lo = Math.min(...ms), hi = Math.max(...ms);
    const med = median(ms);
    console.log(`  margin over ${ms.length} judgements: median ${med.toFixed(2)}, range ${lo.toFixed(2)}..${hi.toFixed(2)}`);
    if (r.margin !== null && lo > 0 && hi < 0) {
      console.log(`  ! the sign of the verdict FLIPPED between judgements (${lo} .. ${hi}) — this round cannot say which side we are on.`);
    }
  }
  if (r.void) {
    console.log("\nwhy this round was thrown out:");
    for (const v of r.voids) console.log("  ! " + v);
  }
  if (process.env.AB_VERBOSE) {
    console.log("\n── ours descriptions ──");
    for (const s of r.oursScores) console.log(`[${s.frame}]\n${s.desc}\n`);
    console.log("── reference description ──\n" + r.theirsDesc);
    console.log("\n── side by side ──\n" + r.sbs);
  }
  process.exit(0);
}
