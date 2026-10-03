// 证明 mergeStatic 里 position 属性 NaN 的产生机制。
// 用真实的 gen 脚本数据 + 真实的合并逻辑（世界矩阵 translate/scale/mirror），
// 分别跑「旧索引 (o+i+src)*3」和「新索引 (i+src)*3」，数 NaN。
import { geometry as boardGeo } from "../../../scripts/gen/board.js";
import { geometry as barrierGeo } from "../../../scripts/gen/barrier.js";
import { geometry as pillarGeo } from "../../../scripts/gen/pillar.js";

function bucketsOf(fn) {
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
    b.pos.push(ax, ay, az, bx, by, bz, cx, cy, cz);
    b.norm.push(0, 1, 0, 0, 1, 0, 0, 1, 0);
  };
  const api = { params: {}, flat() {}, smooth() {}, roughness(v) { roughness = v; }, metalness() {}, color(c) { color = c; }, emissive(c) { emissive = c || null; },
    quad(...v) { tri(v[0], v[1], v[2], v[3], v[4], v[5], v[6], v[7], v[8]); tri(v[0], v[1], v[2], v[6], v[7], v[8], v[9], v[10], v[11]); }, tri };
  fn(api);
  return buckets;
}

// 仿 world.js mergeStatic 的合并循环，只把「读源数组的索引」换版本
function merge(items, readIndexUsesOffset) {
  let total = 0;
  for (const it of items) total += it.pos.length / 3;
  const pos = new Float32Array(total * 3);
  let o = 0;
  for (const it of items) {
    const p = it.pos, e = it.m;
    const cnt = p.length / 3;
    const mirror = e[0] * e[5] * e[10] < 0;
    for (let i = 0; i < cnt; i += 3) {
      for (const [dst, src] of mirror ? [[0, 0], [1, 2], [2, 1]] : [[0, 0], [1, 1], [2, 2]]) {
        const k = (readIndexUsesOffset ? o + i + src : i + src) * 3, d = (o + i + dst) * 3;
        const x = p[k], y = p[k + 1], z = p[k + 2];
        pos[d] = e[0] * x + e[4] * y + e[8] * z + e[12];
        pos[d + 1] = e[1] * x + e[5] * y + e[9] * z + e[13];
        pos[d + 2] = e[2] * x + e[6] * y + e[10] * z + e[14];
      }
    }
    o += cnt;
  }
  let nan = 0;
  for (let i = 0; i < pos.length; i++) if (!Number.isFinite(pos[i])) nan++;
  return { total, nan, pos };
}

const I = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1];
const L = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1.092, 0, -3.95, 0, -0.785, 1];      // 左柱
const R = [-1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1.092, 0, 3.95, 0, -0.785, 1];     // 右柱 scale.x=-1

// 把若干「脚本运行结果 + 各自世界矩阵」按颜色归成 merge 桶（= world.js matSignature 的效果）
function report(label, runs) {
  const byColor = new Map();
  for (const { bs, m } of runs) for (const b of bs) {
    const k = b.color + "|" + (b.emissive || "");
    if (!byColor.has(k)) byColor.set(k, []);
    byColor.get(k).push({ pos: b.pos, m });
  }
  let batches = 0, verts = 0, nanOld = 0, nanNew = 0, srcNan = 0, items = 0;
  for (const v of byColor.values()) {
    for (const it of v) { items++; if (merge([it], false).nan > 0) srcNan++; }
    if (v.length < 2) continue;
    batches++;
    const a = merge(v, true), b = merge(v, false);
    verts += a.total; nanOld += a.nan; nanNew += b.nan;
  }
  console.log(`${label.padEnd(30)} items=${String(items).padStart(4)} 可合并批=${String(batches).padStart(4)} 顶点=${String(verts).padStart(6)}` +
    `  源数据自身 NaN=${srcNan}  |  旧索引 (o+i+src)*3 → NaN=${String(nanOld).padStart(7)}   新索引 (i+src)*3 → NaN=${nanNew}`);
  return { batches, verts, nanOld, nanNew };
}

console.log("=== 真实 gen 数据 + 真实合并逻辑 ===");
report("board (整棵棋盘街景)", [{ bs: bucketsOf(boardGeo), m: I }]);
report("barrier", [{ bs: bucketsOf(barrierGeo), m: I }]);
report("pillar 左", [{ bs: bucketsOf(pillarGeo), m: L }]);
report("pillar 右（镜像）", [{ bs: bucketsOf(pillarGeo), m: R }]);
report("左柱 + 右柱（现实：同材质桶）", [{ bs: bucketsOf(pillarGeo), m: L }, { bs: bucketsOf(pillarGeo), m: R }]);
report("board + barrier + 双柱（全街景）", [{ bs: bucketsOf(boardGeo), m: I }, { bs: bucketsOf(barrierGeo), m: I }, { bs: bucketsOf(pillarGeo), m: L }, { bs: bucketsOf(pillarGeo), m: R }]);

console.log("\n=== 最小复现：2 个 6 顶点 item（单位阵），第一个 item 6 顶点、第二个 6 顶点 ===");
const demo = [
  { pos: new Float32Array([0, 0, 0, 1, 0, 0, 1, 0, 1, 0, 0, 0, 1, 0, 1, 0, 0, 1]), m: I },
  { pos: new Float32Array([10, 0, 0, 11, 0, 0, 11, 0, 1, 10, 0, 0, 11, 0, 1, 10, 0, 1]), m: I },
];
for (const off of [true, false]) {
  const r = merge(demo, off);
  console.log(`  读索引 ${off ? "(o+i+src)*3 ← 旧（有 bug）" : "(i+src)*3   ← 新（已修）"}: NaN 数=${r.nan}  写入值=${JSON.stringify([...r.pos].map((v) => (Number.isFinite(v) ? +v.toFixed(2) : "NaN")))}`);
}
