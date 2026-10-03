// 分析 docs/shots/*/manifest*.json* 里记录的 computeBoundingSphere NaN 报错，
// 抽出每条 geometry 的 position 数组，定位 NaN 顶点的分布。只读。
import { readFileSync, readdirSync, writeFileSync, mkdirSync } from "node:fs";
import { resolve, dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "../../..");
const OUT = resolve(ROOT, "docs/shots/nan-fix");

// 找所有含 "radius is NaN" 的文件
const hits = [];
function walk(dir, depth = 0) {
  if (depth > 4) return;
  let ents = [];
  try { ents = readdirSync(dir, { withFileTypes: true }); } catch { return; }
  for (const e of ents) {
    const p = join(dir, e.name);
    if (e.isDirectory()) { if (e.name === "node_modules") continue; walk(p, depth + 1); }
    else if (/\.(json|jsonl|err|txt|log|md)$/.test(e.name)) {
      try {
        const t = readFileSync(p, "utf8");
        const n = (t.match(/radius is NaN/g) || []).length;
        if (n) hits.push({ file: p, count: n, size: t.length });
      } catch {}
    }
  }
}
walk(resolve(ROOT, "docs"));
hits.sort((a, b) => b.count - a.count);
console.log("[an] files with 'radius is NaN':");
for (const h of hits) console.log(`  ${h.count}\t${h.file}`);

// 解析出所有 geometry dump 并做结构化分析
const analyses = [];
for (const h of hits.slice(0, 4)) {
  // manifest 里的 msg 本身是 JSON 字符串，里面的引号被转义成 \" —— 先反转义再按括号配平切出 geometry JSON
  const text = readFileSync(h.file, "utf8").replace(/\\"/g, '"').replace(/\\\\/g, "\\");
  const out = [];
  let idx = 0;
  for (;;) {
    const at = text.indexOf("radius is NaN", idx);
    if (at < 0) break;
    idx = at + 1;
    // 找这一条报错所属的 JSON：向前找最近的 {"metadata"，向后做括号配平
    const start = text.lastIndexOf('{"metadata"', at);
    if (start < 0) continue;
    // 括号配平（字符串内跳过转义）
    let depth = 0, i = start, inStr = false, esc = false, end = -1;
    for (; i < text.length; i++) {
      const c = text[i];
      if (inStr) { if (esc) esc = false; else if (c === "\\") esc = true; else if (c === '"') inStr = false; continue; }
      if (c === '"') inStr = true;
      else if (c === "{") depth++;
      else if (c === "}") { depth--; if (depth === 0) { end = i + 1; break; } }
    }
    if (end < 0) continue;
    let geo;
    try { geo = JSON.parse(text.slice(start, end)); } catch { continue; }
    const pos = geo?.data?.attributes?.position?.array;
    if (!Array.isArray(pos)) continue;
    const nanIdx = [];
    for (let k = 0; k < pos.length; k += 3) {
      if (pos[k] === null || pos[k + 1] === null || pos[k + 2] === null) nanIdx.push(k / 3);
    }
    const bb = { x0: Infinity, x1: -Infinity, y0: Infinity, y1: -Infinity, z0: Infinity, z1: -Infinity };
    let fin = 0;
    for (let k = 0; k < pos.length; k += 3) {
      const x = pos[k], y = pos[k + 1], z = pos[k + 2];
      if (x === null || y === null || z === null) continue;
      fin++;
      bb.x0 = Math.min(bb.x0, x); bb.x1 = Math.max(bb.x1, x);
      bb.y0 = Math.min(bb.y0, y); bb.y1 = Math.max(bb.y1, y);
      bb.z0 = Math.min(bb.z0, z); bb.z1 = Math.max(bb.z1, z);
    }
    out.push({
      uuid: geo.uuid, verts: pos.length / 3, finiteVerts: fin, nanVerts: nanIdx.length,
      nanIdxFirst: nanIdx.slice(0, 6), nanIdxLast: nanIdx.slice(-6),
      contiguous: nanIdx.length ? nanIdx[nanIdx.length - 1] - nanIdx[0] === nanIdx.length - 1 : false,
      tailAllNaN: nanIdx.length ? nanIdx[0] === pos.length / 3 - nanIdx.length : false,
      finiteBox: fin ? { x: [+bb.x0.toFixed(3), +bb.x1.toFixed(3)], y: [+bb.y0.toFixed(3), +bb.y1.toFixed(3)], z: [+bb.z0.toFixed(3), +bb.z1.toFixed(3)] } : null,
      firstVerts: Array.from({ length: Math.min(6, pos.length / 3) }, (_, v) => [pos[v * 3], pos[v * 3 + 1], pos[v * 3 + 2]].map((n) => (n === null ? null : +n.toFixed(3)))),
    });
  }
  analyses.push({ file: h.file, geometries: out });
  console.log(`\n=== ${h.file}: ${out.length} geometries parsed ===`);
  for (const g of out) {
    console.log(`  ${g.uuid} verts=${g.verts} nan=${g.nanVerts}/${g.verts} finite=${g.finiteVerts} contiguous=${g.contiguous} tailAllNaN=${g.tailAllNaN} nanIdx=${JSON.stringify(g.nanIdxFirst)}..${JSON.stringify(g.nanIdxLast)}`);
    console.log(`     box=${JSON.stringify(g.finiteBox)} head=${JSON.stringify(g.firstVerts)}`);
  }
}
mkdirSync(OUT, { recursive: true });
writeFileSync(resolve(OUT, "dump-analysis.json"), JSON.stringify({ at: new Date().toISOString(), hits, analyses }, null, 2));
console.log("\n[an] ->", resolve(OUT, "dump-analysis.json"));
