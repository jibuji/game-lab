// P9-r6 · the before/after table for the backdrop probe: same build, same scenes, the only variable is
// the new .topscrim (the "before" run injects `#hud .topscrim{display:none}`). Prints the per-control
// nearest-world dE for every scene and viewport, side by side.
import { readFileSync, existsSync, writeFileSync } from "node:fs";
import { resolve, dirname } from "node:path";
import { fileURLToPath } from "node:url";
const HERE = dirname(fileURLToPath(import.meta.url));
const read = (tag) => existsSync(resolve(HERE, `run-${tag}.json`)) ? JSON.parse(readFileSync(resolve(HERE, `run-${tag}.json`), "utf8")) : null;
const pairs = [["noscrim-2208", "after-2208"], ["noscrim-2241", "after-2241"], ["noscrim-phone", "after-phone"]];
const out = [];
for (const [b, a] of pairs) {
  const B = read(b), A = read(a);
  if (!B || !A) { out.push(`## ${b} / ${a}: MISSING`); continue; }
  out.push(`\n## ${a.replace("after-", "")}   ${A.viewport.w}x${A.viewport.h}   (before = same build, .topscrim display:none)`);
  const byScene = (M) => Object.fromEntries((M.probes ?? []).map((p) => [p.scene, p]));
  const bs = byScene(B), as = byScene(A);
  out.push(`scene    ctrl          ringBEFORE     dE-before   dE-after   x     |  share<10 before/after   |  worst after: at / world / hueGap`);
  for (const scene of Object.keys(as)) {
    const p = as[scene], q = bs[scene];
    const pc = Object.fromEntries(p.r6.edge.controls.map((c) => [c.name, c]));
    const qc = Object.fromEntries((q?.r6?.edge?.controls ?? []).map((c) => [c.name, c]));
    out.push(`-- ${scene}  scrim: ${q?.r6?.scrim?.display ?? "?"} -> ${p.r6.scrim.display}   global dE ${q?.r6?.edge?.globalMinDE ?? "?"} -> ${p.r6.edge.globalMinDE}`);
    for (const c of p.r6.edge.controls) {
      if (c.error) { out.push(`   ${c.name.padEnd(12)} ERROR ${c.error}`); continue; }
      const d = qc[c.name];
      const w = p.r6.edge.controls.length && p.r6.edge.worst?.control === c.name ? p.r6.edge.worst : null;
      out.push(`   ${c.name.padEnd(12)} ${(d?.ringRgb ?? c.ringRgb).join(",").padEnd(13)} ${String(d?.nearestMinDE ?? "?").padStart(6)}   ${String(c.nearestMinDE).padStart(6)}   ${(c.nearestMinDE / (d?.nearestMinDE || 1)).toFixed(2).padStart(5)}x | ${String(d?.shareUnder10 ?? "?").padStart(5)}% / ${String(c.shareUnder10).padStart(5)}%`
        + (w ? `  |  (${w.cssX},${w.cssY}) ${w.neighbourAt.distCss}px rgb(${w.neighbourAt.rgb.join(",")}) hue${w.hueGapDeg}deg` : ""));
    }
  }
  // the scene that has the worst control in the whole "after" set, for the headline
  let worst = null;
  for (const p of A.probes ?? []) for (const c of p.r6.edge.controls ?? []) {
    if (c.error) continue;
    const q = (byScene(B)[p.scene]?.r6?.edge?.controls ?? []).find((x) => x.name === c.name);
    if (!worst || c.nearestMinDE < worst.after) worst = { scene: p.scene, ctrl: c.name, before: q?.nearestMinDE, after: c.nearestMinDE, at: `${c.nearestAt.cssX},${c.nearestAt.cssY}`, world: c.nearestAt.neighbourAt.rgb, hueGap: c.nearestAt.hueGapDeg, share: c.shareUnder10, shareBefore: q?.shareUnder10 };
  }
  if (worst) out.push(`   >> tightest crossing on the whole bar: ${worst.ctrl} in "${worst.scene}" dE ${worst.before} -> ${worst.after}; edge pixels within dE<10: ${worst.shareBefore}% -> ${worst.share}% (at ${worst.at}, ${worst.hueGap}deg hue gap from rgb(${worst.world.join(",")}))`);
}
writeFileSync(resolve(HERE, "table-scrim.txt"), out.join("\n") + "\n");
console.log(out.join("\n"));
