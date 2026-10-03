// 把 lead-check20 里记录的 NaN geometry dump 与「Node 里干净生成的 bucket」逐一对账：
// 1) 打印 NaN/有限顶点的位图，看 NaN 是怎么分布的；
// 2) 用 head 顶点坐标 + 顶点数匹配到具体的 bucket（= board/barrier/pillar 的哪一段代码）。
import { readFileSync } from "node:fs";
import { resolve, dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { geometry as boardGeo } from "../../../scripts/gen/board.js";
import { geometry as barrierGeo } from "../../../scripts/gen/barrier.js";
import { geometry as pillarGeo } from "../../../scripts/gen/pillar.js";
import { geometry as monsterGeo } from "../../../scripts/gen/monster.js";
import { geometry as heroGeo } from "../../../scripts/gen/hero.js";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "../../..");

// ---------- 1) Node 侧：干净的 bucket 表（head 前 6 个顶点 + 顶点数） ----------
function buildBuckets(fn, params = {}) {
  const buckets = [];
  let color = "#ffffff", emissive = null, roughness = 0.7;
  const ensure = () => {
    const last = buckets[buckets.length - 1];
    if (last && last.color === color && last.emissive === emissive && last.roughness === roughness) return last;
    const b = { color, emissive, roughness, pos: [], norm: [] };
    buckets.push(b);
    return b;
  };
  const tri = (ax, ay, az, bx, by, bz, cx, cy, cz) => {
    const b = ensure();
    const ux = bx - ax, uy = by - ay, uz = bz - az, vx = cx - ax, vy = cy - ay, vz = cz - az;
    let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
    const l = Math.hypot(nx, ny, nz) || 1;
    b.pos.push(ax, ay, az, bx, by, bz, cx, cy, cz);
    b.norm.push(nx / l, ny / l, nz / l, nx / l, ny / l, nz / l, nx / l, ny / l, nz / l);
  };
  const api = { params, flat() {}, smooth() {}, roughness(v) { roughness = v; }, metalness() {}, color(c) { color = c; }, emissive(c) { emissive = c || null; },
    quad(...v) { tri(v[0], v[1], v[2], v[3], v[4], v[5], v[6], v[7], v[8]); tri(v[0], v[1], v[2], v[6], v[7], v[8], v[9], v[10], v[11]); }, tri };
  fn(api);
  return buckets;
}
const SOURCES = {
  "board.js": buildBuckets(boardGeo),
  "barrier.js": buildBuckets(barrierGeo),
  "pillar.js": buildBuckets(pillarGeo),
  "monster.js:green": buildBuckets(monsterGeo, { kind: "green" }),
  "hero.js:body": buildBuckets(heroGeo, { part: "body" }),
};
const key6 = (a) => a.slice(0, 6).map((n) => (n === null ? "NaN" : +n.toFixed(4))).join(",");
console.log("[cf] Node 侧 bucket 数：", Object.entries(SOURCES).map(([k, v]) => `${k}=${v.length}`).join(" "));

// ---------- 2) dump 侧 ----------
const text = readFileSync(resolve(ROOT, "docs/shots/lead-check20/manifest.json"), "utf8").replace(/\\"/g, '"').replace(/\\\\/g, "\\");
const geos = [];
{
  let idx = 0;
  for (;;) {
    const at = text.indexOf("radius is NaN", idx);
    if (at < 0) break;
    idx = at + 1;
    const start = text.lastIndexOf('{"metadata"', at);
    if (start < 0) continue;
    let depth = 0, i = start, inStr = false, esc = false, end = -1;
    for (; i < text.length; i++) {
      const c = text[i];
      if (inStr) { if (esc) esc = false; else if (c === "\\") esc = true; else if (c === '"') inStr = false; continue; }
      if (c === '"') inStr = true; else if (c === "{") depth++; else if (c === "}") { depth--; if (depth === 0) { end = i + 1; break; } }
    }
    if (end < 0) continue;
    let g; try { g = JSON.parse(text.slice(start, end)); } catch { continue; }
    const pos = g?.data?.attributes?.position?.array;
    if (Array.isArray(pos)) geos.push({ uuid: g.uuid, pos, bs: g?.data?.boundingSphere || null });
  }
}
console.log("[cf] dump 侧 geometry 数：", geos.length);

const T = 1e-3;
const near = (a, b) => (a === null || b === null ? a === b : Math.abs(a - b) < T);
function matchBucket(pos) {
  const head = key6(pos);
  const n = pos.length / 3;
  for (const [src, bs] of Object.entries(SOURCES)) {
    for (let bi = 0; bi < bs.length; bi++) {
      const b = bs[bi];
      if (b.pos.length / 3 !== n) continue;
      let ok = true;
      for (let k = 0; k < 18; k++) if (!near(pos[k], b.pos[k])) { ok = false; break; }
      if (ok) return { src, bi, color: b.color, emissive: b.emissive, verts: n };
    }
  }
  return null;
}
const bySource = new Map();
const unmatched = [];
for (const g of geos) {
  const m = matchBucket(g.pos);
  if (!m) { unmatched.push({ uuid: g.uuid, verts: g.pos.length / 3, head: key6(g.pos) }); continue; }
  const k = `${m.src}#${m.color}`;
  bySource.set(k, (bySource.get(k) || 0) + 1);
}
console.log("\n[cf] 按 (脚本 + 颜色) 归组：");
for (const [k, n] of [...bySource.entries()].sort((a, b) => b[1] - a[1])) console.log(`  ${String(n).padStart(4)}  ${k}`);
console.log(`\n[cf] 未匹配到 Node bucket 的 geometry：${unmatched.length}`);
for (const u of unmatched.slice(0, 10)) console.log(`  ${u.uuid} verts=${u.verts} head=${u.head}`);

// ---------- 3) 位图：NaN 在顶点数轴上怎么分布 ----------
console.log("\n[cf] NaN 位图（前 8 个 geometry，每行 100 顶点，#=NaN .=有限）:");
for (const g of geos.slice(0, 8)) {
  const n = g.pos.length / 3;
  let bits = "";
  for (let i = 0; i < n; i++) bits += (g.pos[i * 3] === null || g.pos[i * 3 + 1] === null || g.pos[i * 3 + 2] === null) ? "#" : ".";
  const m = matchBucket(g.pos);
  console.log(`  ${g.uuid} verts=${n} ${m ? m.src + "#" + m.color : "(未匹配)"}`);
  for (let r = 0; r * 100 < bits.length && r < 6; r++) console.log(`     ${String(r * 100).padStart(5)} |${bits.slice(r * 100, r * 100 + 100)}|`);
  if (bits.length > 600) console.log(`     ... 共 ${bits.length} 顶点`);
}
