#!/usr/bin/env node
// 把 follow-*.json 的逐帧序列压成一张可读的表（拖动中 / 停住 / 阶跃 / 松手 四段分开统计）。
// 用法：node docs/shots/p1-r2/_tools/follow-table.mjs follow-before.json [每段取样行数]
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { SHOTS } from "./lib.mjs";
import { guard } from "./guard.mjs";

await guard("follow-table", async () => {
const f = process.argv[2] || "follow-before.json";
const j = JSON.parse(readFileSync(resolve(SHOTS, f), "utf8"));
const rows = j.rows, m = j.marks;
const seg = (a, b) => rows.filter((r) => r.t >= a && r.t <= b);
const d = (r) => (r.gunDeg != null && r.lineDeg != null ? +(r.gunDeg - r.lineDeg).toFixed(2) : null);
const dl = (r) => (r.gunDeg != null && r.ptrDeg != null ? +(r.gunDeg - r.ptrDeg).toFixed(2) : null);
const stat = (a, f2) => { const v = a.map(f2).filter((x) => x != null); if (!v.length) return null;
  const s = [...v].sort((x, y) => x - y); const q = (p) => s[Math.min(s.length - 1, Math.floor(s.length * p))];
  return { n: v.length, min: q(0), p50: q(0.5), p90: q(0.9), max: s[s.length - 1], absMax: Math.max(...v.map(Math.abs)) }; };

const segs = {
  "拖动中(0..tLastMove)": [0, m.tLastMove],
  "停住 400ms": [m.tLastMove, m.tJump],
  "阶跃后 300ms": [m.tJump, m.tUp],
  "松手后 500ms": [m.tRelease, m.tRelease + 600],
};
console.log(`# ${f}  viewport=${j.viewport.join("x")}  samples=${j.samples}  consoleErrors=${(j.consoleErrors || []).length}`);
console.log("marks:", JSON.stringify(m));
for (const [k, [a, b]] of Object.entries(segs)) {
  const r2 = seg(a, b);
  const withDeg = r2.filter((r) => r.lineDeg != null);
  console.log(`\n## ${k}  帧数=${r2.length}  有虚线帧=${withDeg.length}`);
  console.log("  gun-line  ", JSON.stringify(stat(withDeg, d)));
  console.log("  gun-ptr   ", JSON.stringify(stat(withDeg, dl)));
  console.log("  线尾-枪口Y", JSON.stringify(stat(withDeg, (r) => r.gapTailMuzzleY)));
  console.log("  线尾-枪口X", JSON.stringify(stat(withDeg, (r) => r.gapTailMuzzleX)));
}
console.log("\n## 抽样（等间隔取 24 行）");
const step = Math.max(1, Math.floor(rows.length / 24));
for (let i = 0; i < rows.length; i += step) {
  const r = rows[i];
  console.log(`t=${String(r.t).padStart(7)} gun=${String(r.gunDeg ?? "-").padStart(7)} line=${String(r.lineDeg ?? "-").padStart(7)} ptr=${String(r.ptrDeg ?? "-").padStart(7)} roll=${String(r.roll ?? "-").padStart(7)} travelX=${String(r.travelX ?? "-").padStart(6)} muzzle=${JSON.stringify(r.muzzle ?? null)} tail=${JSON.stringify(r.tailPx ?? null)} gapY=${String(r.gapTailMuzzleY ?? "-").padStart(7)} dash=${r.dashN ?? 0} ring=${r.ringVisible ? "Y" : "n"}`);
}
});
