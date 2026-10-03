#!/usr/bin/env node
// P1-R4 · 幽灵线的**差分法**验收（把 P1-R3 的差分法搬过来，补上「棋盘格分不开」这个坑）。
//
// 为什么必须用差分：地板是棋盘格，相邻砖的亮度差 19 级（实测 230 vs 211），而幽灵影压暗 20~95 级。
// 任何「量一条水平横截面」的方法都在拿 19 级的砖缝和 32 级的描边打架 —— 静态剖面分不开「2px 的描边」
// 和「11px 的 VSM 软影」。差分法不问「暗不暗」，只问「**把虚线藏掉之后，这块地砖变亮了没有**」。
//
// 两步：
//   1. 停住游戏时钟（setSpeed(0)）—— 否则两张图之间虚线走了 27px，任何差分都是假的（P1-R3 的教训）；
//   2. 全亮拍一张 -> 只藏掉所有 tag 含 norsv 的物体 -> 再拍一张 -> 逐像素求 |A-B|。
// 判据：在虚线走廊里，**离���芯 >= 4px 且 |A-B| >= 4 级**的像素 = 虚线留在地板上的额外痕迹（幽灵影）。
// 报两件事：这些像素在左/右侧各占多宽、每行有多少 —— 修好之后左侧应该 ≈ 0。
//
// 用法：node docs/shots/p1-r4/_tools/ghostdiff.mjs [--vp 2208x968]
import * as L from "./lib.mjs";
import { resolve } from "node:path";
import { readPng } from "./png.mjs";
import { mkdirSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname } from "node:path";

const HERE = dirname(fileURLToPath(import.meta.url));
const SHOTS = resolve(HERE, "..");
const arg = (n, d) => { const i = process.argv.indexOf("--" + n); return i > 0 ? process.argv[i + 1] : d; };
const VP = { name: arg("vp", "2208x968"), w: 2208, h: 968, dsf: 1, mobile: false, touch: false };
const MODE = arg("mode", "fixed"); // fixed = 当前代码；legacy = 把弹道的 receiveShadow 拨回 true（R4 之前）

// 只藏「白色弹道本体」：虚线(depth 0.35) + 实心引导段(0.66) + 两者的描边(0.37)。
// **冷青的「擦身而过」段不算**：它是 R4 新加的另一种皮（color #a6f4ff），一旦它落在走廊里，
// 差分的「线芯」就会被它撑宽，量到的就不是白线自己的足迹了。
// 另外两个踩过的坑：
//   * 一开始「藏掉所有 norsv 物体」，结果**拖动起点小环**（torus，外径 0.33m ≈ 20px）正好在走廊里；
//   * 一开始用整条走廊的**同一个** coreX，于是「线在 200px 里横移了 12.6px」被当成了「左边多了一条暗带」。
// 现在按颜色分开藏、按行各自找芯。
const isDash = `m.geometry?.type === 'BoxGeometry' && [0.35, 0.66, 0.37].some((d) => Math.abs((m.geometry.parameters?.depth ?? -1) - d) < 1e-6) && (m.material?.color?.getHexString() !== '39d6ff')`;
const hideNonDash = `
(() => { let n = 0;
  for (const v of __bh.view.views.values()) v.group.traverse((m) => {
    if (!m.isMesh || m.userData.hull) return;
    if (m.castShadow === false && m.receiveShadow === false && !(${isDash})) { m.visible = false; n++; }
  });
  return n; })()`;
const hideDash = `
(() => { let n = 0;
  for (const v of __bh.view.views.values()) v.group.traverse((m) => {
    if (!m.isMesh || m.userData.hull) return;
    if (m.castShadow === false && m.receiveShadow === false && (${isDash})) { m.visible = false; n++; }
  });
  return n; })()`;
// --legacy：把弹道物体的 receiveShadow 强行拨回 true —— 这正是 R4 修掉之前的状态
// （VSM 下 receiveShadow=true 即被当投影体）。这样 before/after 用的是**同一把尺子、同���帧**，
// 不用回到旧代码再截一次图。
const legacyRecv = `
(() => { let n = 0;
  for (const v of __bh.view.views.values()) v.group.traverse((m) => {
    if (!m.isMesh || m.userData.hull) return;
    if (m.castShadow === false && (${isDash})) { m.receiveShadow = true; n++; }
  });
  __bh.view.renderer.shadowMap.needsUpdate = true;
  return n; })()`;

async function main() {
  mkdirSync(SHOTS, { recursive: true });
  await L.ensureChrome(); await L.connect(); await L.dropStaleTabs();
  const t = await L.openGameTab(L.URL_, VP);
  const sid = t.sid;
  const out = { vp: VP.name, mode: MODE, at: new Date().toISOString(), rows: [] };
  try {
    await L.boot(sid);
    await L.freshRun(sid, 1, 0);            // speed 0：游戏时钟停住，两张图之间虚线不会走
    if (!(await L.toAim(sid))) throw new Error("no aim phase");
    const s = await L.evalJson(sid, `__bh.worldToScreen({x:1.2,z:-6.0})`);
    const p = { x: s.u * VP.w, y: s.v * VP.h };
    await L.mouse(sid, "mousePressed", p.x, p.y);
    await L.mouse(sid, "mouseMoved", p.x, p.y);
    await L.sleep(700);
    // 再停一次：showAim 每帧重排虚线（off = (R.t*1.6) % spacing），只要 R.t 还在走就永远对不齐
    await L.evalJson(sid, `__bh.setSpeed(0)`);
    await L.sleep(300);
    const tip = await L.evalJson(sid, `(() => { const v=__bh.view, a=__bh.ctx;
      const d=[...a.objects.values()].filter(o=>(o.tags||[]).includes('norsv') && o.primitive?.kind==='box' && o.material?.emissiveIntensity===1.5 && !o.parent);
      const p0=d[0]; const e=__bh.view.views.get(p0.id).group.matrixWorld.elements;
      const V=new (Object.getPrototypeOf(v.camera.position).constructor)(e[12],e[13],e[14]).project(v.camera);
      const dpr=devicePixelRatio;
      return { dash0px:[Math.round((V.x+1)/2*innerWidth*dpr), Math.round((1-V.y)/2*innerHeight*dpr)], nDash:d.length }; })()`);
    out.dash0px = tip.dash0px;
    const fA = resolve(SHOTS, `ghostdiff-${VP.name}-${MODE}-A.png`), fB = resolve(SHOTS, `ghostdiff-${VP.name}-${MODE}-B.png`);
    out.hideNonDash = await L.evalJson(sid, hideNonDash);
    if (MODE === "legacy") out.legacyRecv = await L.evalJson(sid, legacyRecv);
    await L.sleep(400);
    const shA = await L.shot(sid, fA, VP.w, VP.h);
    if (MODE === "legacy") await L.evalJson(sid, legacyRecv); // 确认 A 拍完之后 legacy 仍在
    out.hideDash = await L.evalJson(sid, hideDash);
    await L.sleep(300);
    const shB = await L.shot(sid, fB, VP.w, VP.h);
    out.shots = [shA.file, shB.file];
    const A = readPng(fA), B = readPng(fB);
    if (A.w !== B.w || A.h !== B.h) throw new Error("frame size mismatch");
    const w = A.w;
    // 线芯：差分里 >30 级（每通道 10）的像素就是被藏掉的物体本身，用它定走廊
    const d0y = tip.dash0px[1];
    const y0 = Math.max(0, d0y - 200), y1 = d0y;
    // 每一行**各自**找自己的线芯（差分 > 90 = 被藏掉的物体本身）。
    // 踩过的坑：一开始用整条走廊的**同一个** coreX，于是「线在 200px 里横移了 12.6px」被当成了
    // 「左边多了一条 12px 的暗带」（线倾角 3.6° x 200px = 12.6px，逐位吻合）。
    const rows = [];
    for (let y = y0; y <= y1; y++) {
      const hot = [], warm = [];
      for (let x = 0; x < w; x++) {
        const i = (y * w + x) * 4;
        const d = (Math.abs(A.data[i] - B.data[i]) + Math.abs(A.data[i + 1] - B.data[i + 1]) + Math.abs(A.data[i + 2] - B.data[i + 2])) / 3;
        if (d > 30) hot.push(x);        // 线芯/描边本体
        if (d > 4) warm.push(x);        // 任何可见的痕迹
      }
      if (!hot.length || !warm.length) continue;
      const cl = hot[0], cr = hot[hot.length - 1];
      rows.push({ y, coreLo: cl, coreHi: cr, coreW: cr - cl + 1, lo: warm[0], hi: warm[warm.length - 1],
        leftW: cl - warm[0], rightW: warm[warm.length - 1] - cr,
        far: Math.max(cl - warm[0], warm[warm.length - 1] - cr) });
    }
    // 只看「芯宽 >= 6px」的行：虚线两端那两行是斜切端面的抗锯齿行，芯宽只有 1~3px，
    // 它们量到的是端面而不是线身（和 P1-R3 §3 靶子 1 同一个坑）。
    const body = rows.filter((r) => r.coreW >= 6);
    const q = (a) => { const v = [...a].sort((x, y2) => x - y2); return { min: v[0], p50: v[v.length >> 1], p90: v[Math.floor(v.length * 0.9)], max: v[v.length - 1] }; };
    out.rowsDropped = rows.length - body.length;
    out.summary = {
      rows: body.length, y0, y1,
      coreW: q(body.map((r) => r.coreW)),
      leftW: q(body.map((r) => r.leftW)), rightW: q(body.map((r) => r.rightW)),
      far: q(body.map((r) => r.far)),
      farOver5: body.filter((r) => r.far > 4).map((r) => ({ y: r.y, coreW: r.coreW, far: r.far, lo: r.lo, hi: r.hi, coreLo: r.coreLo, coreHi: r.coreHi })).slice(0, 8),
    };
    console.log(JSON.stringify(out, null, 1));
    console.log(`\n[${MODE}] 差分逐行宽度（像素）: 芯 ${JSON.stringify(out.summary.coreW)}  左 ${JSON.stringify(out.summary.leftW)}  右 ${JSON.stringify(out.summary.rightW)}`);
    console.log(`[${MODE}] 差分最外沿离线芯 ${JSON.stringify(out.summary.far)} px`);
    console.log(`[${MODE}]   判据：far.p90 <= 4px（幽灵影会把它顶到 10~13px 且**单侧**）`);
    if (MODE === "fixed" && out.summary.far.p90 > 4) { console.error("!! 差分里有远离线芯的痕迹 —— 幽灵影还在"); process.exitCode = 2; }
  } finally { await L.send("Target.closeTarget", { targetId: t.targetId }).catch(() => {}); }
  const f = resolve(SHOTS, `ghostdiff-${VP.name}-${MODE}.json`);
  writeFileSync(f, JSON.stringify(out, null, 1));
  console.log(`wrote ${f}`);
  await L.bye(process.exitCode || 0);
}
main().catch((e) => { console.error("[ghostdiff] fatal:", e?.stack || e); process.exit(1); });
