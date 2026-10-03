#!/usr/bin/env node
// P9-r8 · turn the run manifests into the tables the log quotes. The log's numbers are GENERATED from the
// same JSON the gate reads, so a number in docs/logs/P9-r8.md cannot drift away from the run that produced
// it — which is exactly how a log starts lying.
import { readFileSync, existsSync, writeFileSync } from "node:fs";
import { resolve, dirname } from "node:path";
import { fileURLToPath } from "node:url";
const HERE = dirname(fileURLToPath(import.meta.url));
const rd = (tag) => {
  const p = resolve(HERE, `run-${tag}.json`);
  return existsSync(p) ? JSON.parse(readFileSync(p, "utf8")) : null;
};
const pad = (s, n) => String(s).padEnd(n);
const out = [];
const say = (s = "") => { out.push(s); console.log(s); };

const TAGS = ["after-2208", "after-2241", "after-phone", "scrimoff-2208", "scrimoff-2241", "scrimoff-phone"];

say("=== 1 · the bottom pair, all scenes, all three viewports (headline: nearestMinDE, the brief's metric) ===");
say(pad("run", 15) + pad("scene", 8) + pad("ammo chip", 12) + pad("HP chip", 10) + pad("live ring", 22) + "ring decision");
for (const tag of TAGS) {
  const m = rd(tag);
  if (!m) { say(pad(tag, 15) + "(no run)"); continue; }
  for (const p of m.probes) {
    const c = (p.r7?.edgeBottom?.controls ?? []).map((x) => x.nearestMinDE ?? x.error);
    const rings = (p.r7?.ring?.live?.footer ?? []).map((x) => x.border).join(" ");
    const rule = p.r7?.ring?.rule?.footer;
    say(pad(tag, 15) + pad(p.scene, 8) + pad(c[0] ?? "?", 12) + pad(c[1] ?? "?", 10) + pad(rings, 22)
      + (rule ? `band meanL ${rule.meanL} · candidates [${rule.score.map((v, i) => ["light", "dark", "gold"][i] + " " + v).join(", ")}]` : ""));
  }
}
say("");
say("=== 2 · the worst crossing the R8 rule acted on, per scene (nearestMinDE + the neighbour) ===");
say(pad("run", 15) + pad("scene", 8) + pad("chip", 6) + pad("dE", 8) + pad("p50", 8) + pad("neighbour rgb", 20) + pad("at", 14) + "share<10");
for (const tag of TAGS) {
  const m = rd(tag);
  if (!m) continue;
  for (const p of m.probes) for (const c of (p.r7?.edgeBottom?.controls ?? [])) {
    if (c.error) continue;
    const a = c.nearestAt ?? {};
    say(pad(tag, 15) + pad(p.scene, 8) + pad((c.name || "").includes("hp") ? "HP" : "ammo", 6)
      + pad(c.nearestMinDE, 8) + pad(c.nearestP50DE ?? "?", 8)
      + pad("rgb(" + (a.neighbourAt?.rgb ?? []).join(",") + ")", 20)
      + pad((a.neighbourAt?.distCss ?? "?") + "px", 14) + ((c.shareUnder10 ?? 0) + "%"));
  }
}
say("");
say("=== 3 · top bar (must stay #D6D7DD) and the language chip ===");
say(pad("run", 15) + pad("scene", 8) + "topbar rings                                                                                        langChip dE");
for (const tag of TAGS) {
  const m = rd(tag);
  if (!m) continue;
  for (const p of m.probes) {
    const t = (p.r7?.ring?.live?.topbar ?? []).map((x) => x.border).join(" ");
    const lang = (p.r6?.edge?.controls ?? []).find((c) => c.name === "langChip");
    const worst = (p.r6?.edge?.controls ?? []).map((c) => `${c.name}:${c.nearestMinDE}`).join(" ");
    say(pad(tag, 15) + pad(p.scene, 8) + pad(t.slice(0, 84), 86) + (lang ? lang.nearestMinDE : "?") + "   | all: " + worst);
  }
}
say("");
say("=== 4 · menu accessibility, straight off the live DOM ===");
say(pad("run", 15) + pad("scene", 8) + pad("controls", 10) + pad("menu", 7) + pad("topbar", 9) + pad("<button>", 10) + pad("bare onclick", 13) + pad("nameless", 10) + "unfocusable");
for (const tag of TAGS) {
  const m = rd(tag);
  if (!m) continue;
  for (const p of m.probes) {
    const a = p.r8?.a11y;
    if (!a || a.error) { say(pad(tag, 15) + pad(p.scene, 8) + "a11y probe: " + (a?.error ?? "not run")); continue; }
    say(pad(tag, 15) + pad(p.scene, 8) + pad(a.controlCount, 10) + pad(a.menuControls, 7) + pad(a.topbarControls, 9)
      + pad(a.realButtons, 10) + pad(a.bare.length, 13) + pad(a.nameless.length, 10) + a.unfocus.length
      + (a.bare.length ? "  " + a.bare.map((b) => b.cls).join(",") : ""));
  }
}
say("");
say("=== 5 · R3-R7 regression (the lines that must not move) ===");
const ROWS = [
  ["waveFontFamilies", "= 1"], ["waveWeights", "= 1"], ["waveBaselineSpreadPx", "<= 0.5"],
  ["waveStrokePxSpread", "<= 0.01"], ["waveSizeRatio", ">= 1.5"], ["footerHeightDeltaPx", "<= 0.5"],
  ["footerOffCenterPx", "|.| <= 0.5"], ["hintOverlapsCount", "= 0"], ["coinDeadInkGapPx", "report"],
  ["r6GapTierCount", "= 1"], ["r6RowGapPx", ">= 6"], ["r6FooterTierRatio", ">= 2"],
];
for (const tag of ["after-2208", "after-2241", "after-phone"]) {
  const m = rd(tag);
  if (!m) continue;
  say("-- " + tag);
  for (const [k, lim] of ROWS) {
    const vals = m.probes.map((p) => p.verdict?.[k]).filter((v) => v != null);
    say("   " + pad(k, 24) + pad(lim, 14) + "[" + [...new Set(vals.map((v) => String(v)))].join(", ") + "]");
  }
  const occ = m.probes.map((p) => p.r5?.occ?.occludedPct).filter((v) => v != null);
  const hit = m.probes.map((p) => p.r5?.occ?.hitTest?.inHudPct).filter((v) => v != null);
  const tint = m.probes.map((p) => p.r5?.tint?.excessOverNoise).filter((v) => v != null);
  const boss = m.probes.map((p) => p.r6?.bossVsRow2).filter(Boolean);
  say("   " + pad("occluded%", 24) + pad("<= 0.5", 14) + "[" + [...new Set(occ)].join(", ") + "]");
  say("   " + pad("hitTest inHud%", 24) + pad(">= 99.99", 14) + "[" + [...new Set(hit)].join(", ") + "]");
  say("   " + pad("vignette excess", 24) + pad("<= 3", 14) + "[" + [...new Set(tint)].join(", ") + "]");
  say("   " + pad("bossVsRow2", 24) + pad("no overlap", 14) + boss.map((b) => `top ${b.bossTop ?? "?"} row2 ${b.rowBottom} X ${b.overlapX} Y ${b.overlapY}`).join(" | "));
  say("   " + pad("consoleErrors", 24) + pad("[]", 14) + JSON.stringify(m.consoleErrors));
  say("   " + pad("leftoverProbeStyles", 24) + pad("[]", 14) + JSON.stringify(m.leftoverProbeStyles));
  say("   " + pad("shots failed", 24) + pad("0", 14) + m.shots.filter((s) => s.error).length);
  say("   " + pad("wrong-tab suspect", 24) + pad("0", 14) + m.shots.filter((s) => s.match === false).length);
  say("   " + pad("gate failures", 24) + pad("0", 14) + m.gate.length + (m.gate.length ? " -> " + m.gate.map((g) => g.scene + ": " + g.failures.join("; ")).join(" || ") : ""));
}
say("");
say("=== 6 · run health ===");
for (const tag of TAGS) {
  const m = rd(tag);
  if (!m) continue;
  say(pad(tag, 16) + pad(m.viewport.w + "x" + m.viewport.h, 12) + "shots " + m.shots.length
    + "  console " + JSON.stringify(m.consoleErrors) + "  leak " + JSON.stringify(m.leftoverProbeStyles)
    + "  scrimOff=" + !!m.scrimOffIntentional);
}
writeFileSync(resolve(HERE, "tables-r8.txt"), out.join("\n") + "\n");
console.log("\n-> " + resolve(HERE, "tables-r8.txt"));
