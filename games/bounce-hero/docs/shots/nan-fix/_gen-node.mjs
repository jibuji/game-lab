// 在纯 Node 里跑 scripts/gen/*.js 的 geometry()，逐三角检查 position 参数里的 NaN，
// 定位到「哪一次 ctx.quad/tri 调用第一次产生 NaN」。只读源码，不改任何文件。
import { geometry as boardGeo } from "../../../scripts/gen/board.js";
import { geometry as barrierGeo } from "../../../scripts/gen/barrier.js";
import { geometry as pillarGeo } from "../../../scripts/gen/pillar.js";
import { geometry as monsterGeo } from "../../../scripts/gen/monster.js";
import { geometry as heroGeo } from "../../../scripts/gen/hero.js";

// 复制 local/src/geom.js 的 builder，但额外做 NaN 断言 + 调用栈
function run(name, fn, params = {}) {
  const buckets = [];
  let color = "#ffffff", emissive = null, roughness = 0.7;
  let firstBad = null, badTris = 0, totalTris = 0;
  const ensure = () => {
    const last = buckets[buckets.length - 1];
    if (last && last.color === color && last.emissive === emissive && last.roughness === roughness) return last;
    const b = { color, emissive, roughness, pos: [], norm: [] };
    buckets.push(b);
    return b;
  };
  const check = (args) => {
    totalTris++;
    for (const v of args) {
      if (typeof v !== "number" || !Number.isFinite(v)) {
        badTris++;
        if (!firstBad) {
          const e = new Error("NaN arg");
          firstBad = { triIndex: totalTris, bucketIndex: buckets.length - 1, color, emissive, roughness, args: args.map((x) => (Number.isFinite(x) ? +x.toFixed(4) : String(x))), stack: e.stack.split("\n").slice(1, 4).map((s) => s.trim()) };
        }
        return;
      }
    }
  };
  const tri = (...a) => { check(a); const b = ensure(); const [ax, ay, az, bx, by, bz, cx, cy, cz] = a; const ux = bx - ax, uy = by - ay, uz = bz - az, vx = cx - ax, vy = cy - ay, vz = cz - az; let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx; const l = Math.hypot(nx, ny, nz) || 1; b.pos.push(ax, ay, az, bx, by, bz, cx, cy, cz); b.norm.push(nx / l, ny / l, nz / l, nx / l, ny / l, nz / l, nx / l, ny / l, nz / l); };
  const api = {
    params, flat() {}, smooth() {}, roughness(v) { roughness = v; }, metalness() {},
    color(c) { color = c; }, emissive(c) { emissive = c || null; },
    quad(...v) { tri(v[0], v[1], v[2], v[3], v[4], v[5], v[6], v[7], v[8]); tri(v[0], v[1], v[2], v[6], v[7], v[8], v[9], v[10], v[11]); },
    tri,
  };
  try { fn(api); } catch (e) { console.log(`  !! ${name} threw: ${e.message}\n${e.stack.split("\n").slice(1, 5).join("\n")}`); }
  // 最终每个 bucket 数组里的 NaN 统计
  let nanBuckets = 0, nanNums = 0, totNums = 0;
  for (const b of buckets) {
    let n = 0;
    for (const v of b.pos) { totNums++; if (!Number.isFinite(v)) { n++; nanNums++; } }
    if (n) nanBuckets++;
  }
  console.log(`${name.padEnd(10)} tris=${String(totalTris).padStart(7)} badTris=${String(badTris).padStart(7)} buckets=${String(buckets.length).padStart(4)} nanBuckets=${nanBuckets} nanNums=${nanNums}/${totNums}`);
  if (firstBad) console.log(`   first bad tri #${firstBad.triIndex} bucket#${firstBad.bucketIndex} color=${firstBad.color} emissive=${firstBad.emissive} args=${JSON.stringify(firstBad.args)}`);
  return { badTris, totalTris, firstBad };
}

console.log("=== 逐个脚本跑（每次 tri 都检查 9 个参数是否有限）===");
run("board", boardGeo);
run("barrier", barrierGeo);
run("pillar", pillarGeo);
run("monster", monsterGeo, { kind: "green" });
run("monster", monsterGeo, { kind: "blue" });
run("monster", monsterGeo, { kind: "boss" });
run("monster", monsterGeo, { kind: "heal" });
run("monster", monsterGeo, { kind: "mystery" });
run("hero", heroGeo, { part: "body" });
run("hero", heroGeo, { part: "gun" });
