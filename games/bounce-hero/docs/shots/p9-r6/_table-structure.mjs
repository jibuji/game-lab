// P9-r6 · the structural tables (rhythm / grouping / glyph / boss coupling / R3-R5 regression), read
// out of the run-*.json manifests. Writes table-structure.txt and prints it.
import { readFileSync, writeFileSync, existsSync } from "node:fs";
import { resolve, dirname } from "node:path";
import { fileURLToPath } from "node:url";
const HERE = dirname(fileURLToPath(import.meta.url));
const read = (t) => existsSync(resolve(HERE, `run-${t}.json`)) ? JSON.parse(readFileSync(resolve(HERE, `run-${t}.json`), "utf8")) : null;
const out = [];
const pick = (M, s) => (M.probes ?? []).find((p) => p.scene === s) ?? (M.probes ?? [])[0];

out.push("### 1. top-bar spacing census (r6.rhythm) — every adjacent gap, rows and row gap together");
out.push("tag                scene  gaps (row1 | row2 | row-to-row)        tiers  row1        row2        leftInset  coinTopDelta");
for (const t of ["before-2208", "before-2241", "before-phone", "after-2208", "after-2241", "after-phone", "noscrim-2208", "noscrim-phone"]) {
  const M = read(t); if (!M) continue;
  for (const p of M.probes ?? []) {
    const r = p.r6?.rhythm; if (!r) continue;
    out.push(`${t.padEnd(17)} ${p.scene.padEnd(6)} ${JSON.stringify(r.gapsRow1).padEnd(12)} ${JSON.stringify(r.gapsRow2).padEnd(12)} ${String(r.rowGapPx).padEnd(6)}      ${r.gapTierCount}   ${(r.row1Top + ".." + r.row1Bottom).padEnd(11)} ${(r.row2Top + ".." + r.row2Bottom).padEnd(11)} ${String(r.leftInsetPx).padEnd(10)} ${r.coin ? r.coin.topDeltaVsRow1Px : "?"}`);
  }
}

out.push("\n### 2. bottom pair as a group (r6.groups)");
out.push("tag                scene  interChip  intraChip  ratio   cssGap  groupOffHero  hpInkOffCentre  ballH  hpH");
for (const t of ["before-2208", "before-2241", "before-phone", "after-2208", "after-2241", "after-phone"]) {
  const M = read(t); if (!M) continue;
  for (const p of M.probes ?? []) {
    const g = p.r6?.groups; if (!g) continue;
    out.push(`${t.padEnd(17)} ${p.scene.padEnd(6)} ${String(g.interChipPx).padEnd(9)} ${String(g.intraChipPx).padEnd(9)} ${String(g.tierRatio).padEnd(7)} ${String(g.groupCssGap).padEnd(7)} ${(p.r4?.footer?.groupOffCenterPx ?? "?").toString().padEnd(13)} ${(p.r4?.footer?.hpInk?.offCentrePx ?? "?").toString().padEnd(15)} ${p.r4?.footer?.ball?.heightPx ?? "-"}   ${p.r4?.footer?.hp?.heightPx ?? "-"}`);
  }
}

out.push("\n### 3. help glyph (r6.glyph + r6.glyphInk)");
out.push("tag                help node     svg box    inkBoxCssH/W  fillBoxCssH/W  ringCssH/W   declared ring  trophy ring");
for (const t of ["before-2208", "before-2241", "before-phone", "after-2208", "after-2241", "after-phone"]) {
  const M = read(t); if (!M) continue;
  const p = pick(M, "start"); const g = p.r6?.glyph; if (!g) continue;
  const h = (p.r6?.glyphInk?.targets ?? []).find((x) => x.name === "helpQuestion");
  const tr = (p.r6?.glyphInk?.targets ?? []).find((x) => x.name === "trophy");
  const declared = g.help.isSvg ? `${(2.6 / 48 * +g.help.w).toFixed(2)}px @ ${g.help.w}px` : "n/a (text glyph)";
  out.push(`${t.padEnd(17)} ${(g.help.isSvg ? "svg " + g.help.w + "x" + g.help.h : "TEXT '" + g.help.legacyText + "'").padEnd(13)} ${(g.help.isSvg ? g.help.w + "x" + g.help.h : "-").padEnd(10)} ${(h ? h.inkBoxCssH + "/" + h.inkBoxCssW : "-").padEnd(13)} ${(h ? h.fillBoxCssH + "/" + h.fillBoxCssW : "-").padEnd(14)} ${(h ? h.ringCssH + "/" + h.ringCssW : "-").padEnd(11)} ${declared.padEnd(14)} ${tr ? tr.ringCssH : "-"}`);
}

out.push("\n### 4. BOSS bar vs the second control row (r6.bossVsRow2) — local/index.html pins the bar at safeTop+114 !important");
out.push("tag                scene  mode      bossTop  rowBottom  overlapX  overlapY  cssTop");
for (const t of ["before-2208", "before-2241", "before-phone", "after-2208", "after-2241", "after-phone"]) {
  const M = read(t); if (!M) continue;
  for (const p of M.probes ?? []) {
    const b = p.r6?.bossVsRow2; if (!b) continue;
    if (b.error) { out.push(`${t.padEnd(17)} ${p.scene.padEnd(6)} ERROR ${b.error}`); continue; }
    out.push(`${t.padEnd(17)} ${p.scene.padEnd(6)} ${(b.bossTop != null ? "live plate" : "rule probe").padEnd(9)} ${String(b.bossTop ?? b.probeTopPx).padEnd(8)} ${String(b.rowBottom).padEnd(10)} ${String(b.overlapX).padEnd(9)} ${String(b.overlapY).padEnd(9)} ${b.cssTop ?? b.probeTopCss}`);
  }
}

out.push("\n### 5. R3/R4/R5 regression guards (same probe, all runs)");
out.push("tag                scene  waveFam wt baseSpread inkSpread  occInt%  hitTest%  tintExcess  diaSpread row2HSpread hintOv  a11y(r/n/f/k)  coinDeadInk  r1Ovfl  r2Ovfl  lvWrap");
for (const t of ["before-2208", "before-2241", "before-phone", "after-2208", "after-2241", "after-phone"]) {
  const M = read(t); if (!M) continue;
  for (const p of M.probes ?? []) {
    const v = p.verdict ?? {};
    out.push(`${t.padEnd(17)} ${p.scene.padEnd(6)} ${String(v.waveFontFamilies).padEnd(7)} ${v.waveWeights}  ${String(v.waveBaselineSpreadPx).padEnd(10)} ${String(v.waveStrokePxSpread).padEnd(9)} ${String(p.r5?.occ?.occludedPct).padEnd(7)} ${String(p.r5?.occ?.hitTest?.inHudPct).padEnd(8)} ${String(p.r5?.tint?.excessOverNoise).padEnd(10)} ${v.keyDiameterSpreadPx}       ${String(v.row2HeightSpreadPx).padEnd(9)} ${String(v.hintOverlapsCount).padEnd(6)}  ${[v.topBarControlsWithoutRole, v.topBarControlsWithoutName, v.topBarControlsNotFocusable, v.topBarControlsWithoutKeydown].join("/")}          ${String(v.coinDeadInkGapPx).padEnd(10)} ${String(v.row1OverflowPx).padEnd(7)} ${String(v.row2OverflowPx).padEnd(6)} ${v.lvChipWrapped}`);
  }
  out.push(`${t.padEnd(17)} consoleErrors=${JSON.stringify(M.consoleErrors)}  leaks=${JSON.stringify(M.leftoverProbeStyles)}  gateFailures=${(M.gate ?? []).length}`);
}
writeFileSync(resolve(HERE, "table-structure.txt"), out.join("\n") + "\n");
console.log(out.join("\n"));
