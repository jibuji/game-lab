// P9-r6 · print the before/after tables from the run-*.json manifests. Read-only summary of the probes;
// the raw data stays in the manifests. Usage: node _summarise.mjs before|after
import { readFileSync, existsSync } from "node:fs";
import { resolve, dirname } from "node:path";
import { fileURLToPath } from "node:url";
const HERE = dirname(fileURLToPath(import.meta.url));
const phase = process.argv[2] || "before";
const runs = (existsSync(resolve(HERE, `runs.jsonl`)) ? readFileSync(resolve(HERE, "runs.jsonl"), "utf8") : "")
  .split("\n").filter(Boolean).map((l) => JSON.parse(l)).filter((r) => r.phase === phase && r.probes?.length);
const seen = new Set();
for (const r of runs) if (existsSync(resolve(HERE, `run-${r.tag}.json`))) seen.add(r.tag);
for (const k of [...seen]) {
  const m = JSON.parse(readFileSync(resolve(HERE, `run-${k}.json`), "utf8"));
  console.log(`\n### ${k}   ${m.viewport.w}x${m.viewport.h}   consoleErrors=${JSON.stringify(m.consoleErrors)}  leaks=${JSON.stringify(m.leftoverProbeStyles)}`);
  for (const p of m.probes) {
    const r6 = p.r6 ?? {}, rh = r6.rhythm, g = r6.groups, gl = r6.glyph, sc = r6.scrim, e = r6.edge;
    console.log(`-- ${p.scene}  level=${p.scene.startsWith("lv") ? p.scene.slice(2) : "-"}`);
    if (rh) console.log(`   rhythm  gaps=[${rh.allAdjacentPx.join(", ")}] tiers=${rh.gapTierCount} row1=${rh.row1Top}..${rh.row1Bottom} row2=${rh.row2Top}..${rh.row2Bottom} leftInset=${rh.leftInsetPx} coinTopDelta=${rh.coin ? rh.coin.topDeltaVsRow1Px : "?"}`);
    if (g) console.log(`   groups  inter=${g.interChipPx} intra=${g.intraChipPx} ratio=${g.tierRatio} cssGap=${g.groupCssGap}`);
    if (gl) console.log(`   glyph   help=${gl.help.isSvg ? "svg " + gl.help.w + "x" + gl.help.h : "TEXT '" + gl.help.legacyText + "'"} trophy=${gl.trophy ? gl.trophy.w + "x" + gl.trophy.h : "-"}`);
    if (r6.glyphInk?.targets) for (const t of r6.glyphInk.targets)
      console.log(`   ink     ${t.name.padEnd(12)} ringH=${t.ringCssH} ringW=${t.ringCssW} inkH=${t.inkBoxCssH} fillH=${t.fillBoxCssH} ${t.error ? "ERROR " + t.error : ""}`);
    if (sc) console.log(`   scrim   present=${sc.present} ${sc.present ? `h=${sc.height} rowsCovered=${sc.coversControlRows}px rowsInside=${sc.rowsInsideScrim} vp=${sc.viewportCoveredPct}% z=${sc.zIndex} pe=${sc.pointerEvents} corner=${sc.topmostAtBareCorner}` : ""}`);
    if (e && !e.error) {
      console.log(`   EDGE    globalMinDE=${e.globalMinDE}  worst=${e.worst ? e.worst.control : "?"}`);
      for (const c of e.controls) if (!c.error)
        console.log(`     ${c.name.padEnd(13)} min=${String(c.minDE).padStart(6)} p05=${String(c.p05DE).padStart(6)} p50=${String(c.p50DE).padStart(6)} | nearMin=${String(c.nearestMinDE).padStart(6)} nearP05=${String(c.nearestP05DE).padStart(6)} | under10=${c.shareUnder10}% edge=${c.controlRgb || "-"}`);
      if (e.worst) console.log(`     worstPair: control rgb(${e.worst.controlRgb.join(",")}) hue ${e.worst.controlHue} @(${e.worst.cssX},${e.worst.cssY})  vs  world rgb(${e.worst.neighbourAt.rgb.join(",")}) hue ${e.worst.neighbourAt.hue} @(${e.worst.neighbourAt.cssX},${e.worst.neighbourAt.cssY})  hueGap=${e.worst.hueGapDeg}deg`);
    } else if (e) console.log(`   EDGE    ERROR ${e.error}`);
    if (r6.bossVsRow2) console.log(`   boss    ${JSON.stringify(r6.bossVsRow2)}`);
    console.log(`   R5regr  waveFam=${p.verdict.waveFontFamilies} wt=${p.verdict.waveWeights} base=${p.verdict.waveBaselineSpreadPx} ink=${p.verdict.waveStrokePxSpread} occ=${p.r5.occ?.occludedPct}% hit=${p.r5.occ?.hitTest?.inHudPct}% tint=${p.r5.tint?.excessOverNoise} dia=${p.verdict.keyDiameterSpreadPx} row2H=${p.verdict.row2HeightSpreadPx} hintOv=${p.verdict.hintOverlapsCount} a11y=${p.verdict.topBarControlsWithoutRole}/${p.verdict.topBarControlsWithoutName}/${p.verdict.topBarControlsNotFocusable}/${p.verdict.topBarControlsWithoutKeydown} hpOff=${p.r4.footer?.hpInk?.offCentrePx ?? "?"}`);
  }
}
