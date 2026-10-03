#!/usr/bin/env node
// P9-r7 · turn the run manifests into the tables the log quotes. Reads every run-*.json in this folder
// and writes table-r7.txt. No measuring here: every number came out of a probe, this only lines them up,
// so a disagreement between the log and the evidence is a disagreement between the log and a file.
import { readdirSync, readFileSync, writeFileSync } from "node:fs";
import { resolve, dirname } from "node:path";
import { fileURLToPath } from "node:url";
const HERE = dirname(fileURLToPath(import.meta.url));
const runs = readdirSync(HERE).filter((f) => /^run-.*\.json$/.test(f)).sort();
const all = runs.map((f) => ({ f, j: JSON.parse(readFileSync(resolve(HERE, f), "utf8")) }));
const L = [];
const p = (s = "") => L.push(s);
const num = (v, d = 2) => (v == null || Number.isNaN(v) ? "?" : typeof v === "number" ? v.toFixed(d) : String(v));
const scenesOf = (r) => r.j.probes.map((x) => x.scene);

p("P9-r7 evidence tables");
p("generated from: " + runs.join(", "));
p("");

// ---------- 1 · the adaptive ring: the controlled pair ----------
p("== 1 · bottom pair, ring vs the road — CONTROLLED pair (same build, same probe, only --ring pinned) ==");
p("noadapt-* pins --ring to the light candidate everywhere: that is R6's state on this build, so the");
p("delta is the rule and nothing else. R6's own numbers (docs/critic-trials/P9-r6-blind.md §B.3) were");
p("dE 0.0 and 6.2; measured here, in the probe's own words:");
p("");
p("| run | viewport | scene | chip | ring (measured) | nearestMinDE | p05 | p50 | share<10 | share<20 |");
p("|---|---|---|---|---|---|---|---|---|---|");
for (const r of all.filter((x) => /^(noadapt|after)-/.test(x.j.tag))) {
  const [w, hh] = Object.values({ a: 0 }) && [r.j.viewport.w, r.j.viewport.h];
  for (const pr of r.j.probes) {
    for (const c of pr.r7?.edgeBottom?.controls ?? []) {
      p(`| ${r.j.tag} | ${w}x${hh} | ${pr.scene} | ${c.name.replace("#hud ", "")} | ${(c.ringRgb || []).join(",")} | ` +
        `${num(c.nearestMinDE)} | ${num(c.nearestP05DE)} | ${num(c.nearestP50DE)} | ${num(c.shareUnder10, 1)}% | ${num(c.shareUnder20, 1)}% |`);
    }
  }
}
p("");
p("== 1b · the same band, described (mean L* is what the rule switches on) ==");
p("| run | viewport | scene | group | band px | meanL | minL | maxL | dE(light) | dE(dark) | live ring |");
p("|---|---|---|---|---|---|---|---|---|---|---|");
for (const r of all.filter((x) => /^(noadapt|after)-/.test(x.j.tag))) {
  const { w, h } = r.j.viewport;
  for (const pr of r.j.probes) {
    const rule = pr.r7?.ring?.rule ?? {};
    for (const g of ["topbar", "footer"]) {
      const s = rule[g];
      if (!s || s.error) { p(`| ${r.j.tag} | ${w}x${h} | ${pr.scene} | ${g} | — | — | — | — | — | — | ${s?.error ?? "missing"} |`); continue; }
      const live = g === "footer" ? (pr.r7?.ring?.live?.footer ?? []).map((x) => x.border)[0] : (pr.r7?.ring?.live?.topbar ?? [])[0]?.border;
      p(`| ${r.j.tag} | ${w}x${h} | ${pr.scene} | ${g} | ${s.bandPx} | ${num(s.meanL, 1)} | ${num(s.minL, 1)} | ${num(s.maxL, 1)} | ` +
        `${num((s.score ?? [])[0])} | ${num((s.score ?? [])[1])} | ${live ?? "?"} |`);
    }
  }
}
p("");

// ---------- 2 · the pair's group centre ----------
p("== 2 · bottom pair, GROUP centre vs viewport centre (the acceptance) and the right-hand chip's own cx ==");
p("| run | viewport | scene | viewport cx | group cx | off by | hero world x | hero on centre column | ballchip cx | hpchip cx | right member off |");
p("|---|---|---|---|---|---|---|---|---|---|---|");
for (const r of all.filter((x) => /^(noadapt|after)-/.test(x.j.tag))) {
  const { w, h } = r.j.viewport;
  for (const pr of r.j.probes) {
    const c = pr.r7?.center;
    if (!c || c.error) { p(`| ${r.j.tag} | ${w}x${h} | ${pr.scene} | — | — | ${c?.error ?? "missing"} | — | — | — | — | — |`); continue; }
    p(`| ${r.j.tag} | ${w}x${h} | ${pr.scene} | ${num(c.viewportCx)} | ${num(c.group.cx)} | ${num(c.groupOffBy)} | ${num(c.heroWorldX, 3)} | ${c.heroOnCentreColumn} | ` +
      `${num(c.chips?.[0]?.cx)} | ${num(c.chips?.[1]?.cx)} | ${num(c.rightMemberOffset)} |`);
  }
}
p("");

// ---------- 3 · the two round-key marks ----------
p("== 3 · trophy vs the '?' as two marks, 4x on the real frame ==");
p("| run | viewport | scene | mark | declared box | measured mark box | coverage | mean L* | mean dE vs own key |");
p("|---|---|---|---|---|---|---|---|---|");
for (const r of all.filter((x) => /^(noadapt|after)-/.test(x.j.tag))) {
  const { w, h } = r.j.viewport;
  for (const pr of r.j.probes) {
    for (const m of pr.r7?.mark?.marks ?? []) {
      p(`| ${r.j.tag} | ${w}x${h} | ${pr.scene} | ${m.name} | ${num(m.markCssPx?.w, 0)}x${num(m.markCssPx?.h, 0)} | ` +
        `${num(m.markBoxCssPx?.w)}x${num(m.markBoxCssPx?.h)} | ${num(m.coveragePct, 1)}% | ${num(m.meanLstar, 1)} | ${num(m.meanContrastDE, 1)} |`);
    }
  }
}
p("");

// ---------- 4 · the language chip, and the whole top bar ----------
p("== 4 · top bar edge distances (R6's probe, unchanged) — the language chip is the acceptance ==");
p("| run | viewport | scene | " + ["pause", "speed", "wavePlate", "levelChip", "helpQuestion", "langChip", "coinPlate"].join(" | ") + " | worst |");
p("|---|---|---|---|---|---|---|---|---|---|---|");
const NAMES = ["pause", "speed", "wavePlate", "levelChip", "helpQuestion", "langChip", "coinPlate"];
for (const r of all.filter((x) => /^(noadapt|after)-/.test(x.j.tag))) {
  const { w, h } = r.j.viewport;
  for (const pr of r.j.probes) {
    const cs = pr.r6?.edge?.controls ?? [];
    if (!cs.length) { p(`| ${r.j.tag} | ${w}x${h} | ${pr.scene} | ${pr.r6?.edge?.error ?? "no edge data"} | |`); continue; }
    const row = NAMES.map((n) => num(cs.find((c) => c.name === n)?.nearestMinDE));
    p(`| ${r.j.tag} | ${w}x${h} | ${pr.scene} | ${row.join(" | ")} | ${num(pr.r6.edge.globalMinDE)} |`);
  }
}
p("");

// ---------- 5 · the wave readout ----------
p("== 5 · the wave readout: one stroke, a visible size step ==");
p("| run | viewport | scene | font sizes | size ratio | stroke px (big/small) | stroke spread | baseline spread | white-ink boxes | ink ratio |");
p("|---|---|---|---|---|---|---|---|---|---|");
for (const r of all.filter((x) => /^(noadapt|after)-/.test(x.j.tag))) {
  const { w, h } = r.j.viewport;
  for (const pr of r.j.probes) {
    const parts = pr.r5?.wave?.parts ?? [], v = pr.verdict ?? {};
    const sizes = parts.map((x) => `${x.text}:${x.sizePx}px`).join(" ");
    const strokes = parts.map((x) => `${x.text}:${x.strokePx}`).join(" ");
    const boxes = (pr.r7?.waveGlyph?.parts ?? []).map((x) => `${x.name} ${num(x.markBoxCssPx?.w)}x${num(x.markBoxCssPx?.h)}`).join(" ");
    p(`| ${r.j.tag} | ${w}x${h} | ${pr.scene} | ${sizes} | ${num(v.waveSizeRatio, 3)} | ${strokes} | ${num(v.waveStrokePxSpread, 3)} | ` +
      `${num(v.waveBaselineSpreadPx)} | ${boxes} | ${num(pr.r7?.waveGlyph?.inkHeightRatio)} |`);
  }
}
p("");

// ---------- 6 · regressions ----------
p("== 6 · R3/R4/R5/R6 regression (same probe, same fields) ==");
const rows = [
  ["wave font families", (v) => v.waveFontFamilies, 1, "eq"],
  ["wave font weights", (v) => v.waveWeights, 1, "eq"],
  ["wave baseline spread px", (v) => v.waveBaselineSpreadPx, 0.5, "le"],
  ["wave ink stroke spread px", (v) => v.waveStrokePxSpread, 0.01, "le"],
  ["wave plate occluded by world %", (v, pr) => pr.r5?.occ?.occludedPct, 0.5, "le"],
  ["hit-test grid in-HUD %", (v, pr) => pr.r5?.occ?.hitTest?.inHudPct, 99.99, "ge"],
  ["round-key diameter spread px", (v) => v.keyDiameterSpreadPx, 0.5, "le"],
  ["row-2 control height spread px", (v) => v.row2HeightSpreadPx, 0.5, "le"],
  ["currency coin inside capsule", (v) => v.coinIconInside, true, "eq"],
  ["currency dead ink gap px", (v) => v.coinDeadInkGapPx, 16, "eq"],
  ["bottom chip height delta px", (v) => v.footerHeightDeltaPx, 0.5, "le"],
  ["bottom pair off the hero anchor px", (v) => v.footerOffCenterPx, 0.5, "le"],
  ["hint strip overlaps", (v) => v.hintOverlapsCount, 0, "eq"],
  ["top-bar gap tiers", (v) => v.r6GapTierCount, 1, "eq"],
  ["row-to-row gap px", (v) => v.r6RowGapPx, 8, "eq"],
  ["bottom chips inter/intra ratio", (v) => v.r6FooterTierRatio, 3.2, "ge"],
  ["help mark is a vector svg", (v) => v.r6HelpGlyphIsSvg, true, "eq"],
  ["top-bar controls without role/name/tabindex/key", (v) => `${v.topBarControlsWithoutRole}/${v.topBarControlsWithoutName}/${v.topBarControlsNotFocusable}/${v.topBarControlsWithoutKeydown}`, "0/0/0/0", "eq"],
  ["scrim present", (v) => v.r6ScrimPresent, true, "eq"],
  ["#hud-host z-index", (v, pr) => pr.r5?.tint?.hurt?.state?.hudHostZ, 5, "eq"],
  ["vignette/flash z-index", (v, pr) => pr.r5?.tint?.hurt?.state?.vignetteZ, 4, "eq"],
  ["damage vignette excess over noise", (v, pr) => pr.r5?.tint?.excessOverNoise, 3, "le"],
];
p("| metric | limit | " + all.map((r) => r.j.tag).join(" | ") + " |");
p("|---|---|" + all.map(() => "---").join("|") + "|");
for (const [label, get, limit, kind] of rows) {
  const cells = all.map((r) => {
    const vals = r.j.probes.map((pr) => get(pr.verdict ?? {}, pr)).filter((v) => v != null);
    if (!vals.length) return "—";
    const uniq = [...new Set(vals.map(String))];
    return uniq.length > 1 ? uniq.join("/") : uniq[0];
  });
  p(`| ${label} | ${kind === "eq" ? "= " : kind === "le" ? "<= " : ">= "}${limit} | ${cells.join(" | ")} |`);
}
p("");
p("== 7 · BOSS bar vs the second control row (local/index.html pins the bar at safeTop+114 !important) ==");
p("| run | viewport | scene | boss top | row-2 bottom | overlapX | overlapY | verdict |");
p("|---|---|---|---|---|---|---|---|");
for (const r of all) {
  const { w, h } = r.j.viewport;
  for (const pr of r.j.probes) {
    const b = pr.r6?.bossVsRow2;
    if (!b) continue;
    const bad = b.overlapY > 0.5 && (b.overlapX ?? 0) > 0.5;
    p(`| ${r.j.tag} | ${w}x${h} | ${pr.scene} | ${num(b.bossTop ?? b.probeTopPx)} | ${num(b.rowBottom)} | ${num(b.overlapX)} | ${num(b.overlapY)} | ${bad ? "OVERLAP" : "clear"} |`);
  }
}
p("");
p("== 8 · run health ==");
p("| run | shots | failed | wrong-tab | gate failures | console errors | probe leaks | adapt-off | scrim-off |");
p("|---|---|---|---|---|---|---|---|---|");
for (const r of all) {
  const m = r.j;
  p(`| ${m.tag} | ${m.shots.length} | ${m.shots.filter((s) => s.error).length} | ${m.shots.filter((s) => s.match === false).length} | ` +
    `${m.gate.length} | ${JSON.stringify(m.consoleErrors)} | ${JSON.stringify(m.leftoverProbeStyles)} | ${!!m.adaptOffIntentional} | ${!!m.scrimOffIntentional} |`);
  if (m.gate.length) for (const g of m.gate) p(`|   ^ ${g.scene} | | | | ${g.failures.join(" ; ")} | | | | |`);
}
writeFileSync(resolve(HERE, "table-r7.txt"), L.join("\n") + "\n");
console.log(L.join("\n"));
console.log("\n[table] wrote " + resolve(HERE, "table-r7.txt"));
