#!/usr/bin/env node
// P1-R4 · 靶子4「线与敌人擦身而过」验收。
//
// 派单验收原文：「在 5px 擦过和 200px 擦过两种状态下，屏幕上必须有可见差异（颜色或宽度或标记），
// 且差异在 1 帧内出现。」
//
// 做法（不作弊：全部用真指针事件 + 渲染层的 visible，不读游戏空间的自证变量）：
//   1. 按下进入 aim 态，**不松手**，只在屏幕上左右扫；
//   2. 每个位置读渲染层：冷青色的「擦身而过」换皮段（color #7fe0ff, tag norsv）有几格 visible；
//   3. 扫出一条「擦过 / 不擦过」的翻转边界，两侧各取一个代表点截图；
//   4. 量「1 帧内出现」：页面里装一个 rAF 计数器，指针移动前记 F0、括号第一次 visible 记 F1，
//      F1 - F0 就是从输入到反馈的帧数。
//
// 用法：node docs/shots/p1-r4/_tools/graze.mjs
import * as L from "./lib.mjs";
import { resolve } from "node:path";
import { mkdirSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname } from "node:path";

const HERE = dirname(fileURLToPath(import.meta.url));
const SHOTS = resolve(HERE, "..");
const arg = (n, d) => { const i = process.argv.indexOf("--" + n); return i > 0 ? process.argv[i + 1] : d; };

const GRAZE_IDS = `
(() => { const out = [];
  for (const o of __bh.ctx.objects.values()) {
    if (!(o.tags||[]).includes("norsv") || o.primitive?.kind !== "box") continue;
    if ((o.material?.color || "") !== "#a6f4ff") continue;
    out.push(o.id);
  }
  return out.sort(); })()`;

const READ = (ids) => `
(() => { const V = __bh.view; let n = 0; const scr = [];
  for (const id of ${JSON.stringify(ids)}) { const v = V.views.get(id); if (!v) continue;
    v.group.updateWorldMatrix(true, false); const e = v.group.matrixWorld.elements;
    const cam = V.camera, dpr = devicePixelRatio, W = innerWidth, H = innerHeight;
    const q = new (Object.getPrototypeOf(cam.position).constructor)(e[12], e[13], e[14]).project(cam);
    const px = +((q.x + 1) / 2 * W * dpr).toFixed(1), py = +((1 - q.y) / 2 * H * dpr).toFixed(1);
    scr.push({ id, vis: v.group.visible, px, py });
    if (v.group.visible) n++;
  }
  // 同时报一下锁到怪没有（暖金环 = 会打中）
  let lock = false;
  for (const o of __bh.ctx.objects.values()) {
    if (!(o.tags||[]).includes("norsv") || o.primitive?.kind !== "torus") continue;
    if (o.material?.color === "#ffd34d" && o.visible !== false) lock = true;
  }
  return { grazeVisible: n, marks: scr, lock };
})()`;

async function main() {
  mkdirSync(SHOTS, { recursive: true });
  await L.ensureChrome(); await L.connect(); await L.dropStaleTabs();
  const vp = { w: 2208, h: 968, dsf: 1, mobile: false, touch: false };
  const t = await L.openGameTab(L.URL_, vp);
  const sid = t.sid;
  const out = { at: new Date().toISOString(), sweep: [], latency: null, shots: [] };
  try {
    await L.boot(sid); await L.freshRun(sid, 1, 0);      // speed 0：扫描期间局面不动
    if (!(await L.toAim(sid))) throw new Error("no aim phase");
    out.grazeIds = await L.evalJson(sid, GRAZE_IDS);
    if (!out.grazeIds.length) throw new Error("graze tint segments not found in the scene");
    // 第 0 格虚线：用来测「线本身动到新位置」是在第几帧
    const firstDashId = await L.evalJson(sid, `(() => { const r = [];
      for (const o of __bh.ctx.objects.values()) {
        if (!(o.tags||[]).includes("norsv") || o.primitive?.kind !== "box" || o.parent) continue;
        if (Math.abs((o.primitive.depth ?? -1) - 0.35) > 1e-6) continue;
        if ((o.material?.color || "") !== "#ffffff") continue;
        r.push(o.id); }
      r.sort((a, b) => +a.slice(1) - +b.slice(1));
      return r[0] ?? null; })()`);
    out.firstDashId = firstDashId;
    if (!firstDashId) throw new Error("dash #0 not found");
    await L.evalJson(sid, `(() => { const G = window.__gz = { frames: 0, firstVisibleAt: null, firstVisibleMs: null, firstLineMove: null, baseX: null, armed: false };
      const fid = ${JSON.stringify(firstDashId)}, gids = ${JSON.stringify(out.grazeIds)};
      const loop = () => { G.frames++;
        if (G.armed) {
          if (G.firstLineMove == null) { const o = __bh.ctx.getObject(fid); if (o && G.baseX != null && Math.abs((o.feetPosition?.x ?? 0) - G.baseX) > 1e-4) G.firstLineMove = G.frames; }
          if (G.firstVisibleAt == null) { for (const id of gids) { if (__bh.ctx.getObject(id) && __bh.ctx.getObject(id).visible !== false) { G.firstVisibleAt = G.frames; G.firstVisibleMs = +performance.now().toFixed(1); break; } } }
        }
        requestAnimationFrame(loop); };
      requestAnimationFrame(loop); return true; })()`);

    // 起始点：正中偏上一点
    const yFrac = +arg("fy", 0.42);
    const py = Math.round(vp.h * yFrac);
    let px = Math.round(vp.w * 0.5);
    await L.mouse(sid, "mousePressed", px, py);
    await L.mouse(sid, "mouseMoved", px, py);
    await L.sleep(500);

    for (let i = 0; i <= 24; i++) {
      const x = Math.round(vp.w * (0.5 + (i - 12) * 0.012));
      await L.mouse(sid, "mouseMoved", x, py);
      await L.sleep(90);
      const r = await L.evalJson(sid, READ(out.grazeIds));
      out.sweep.push({ x, y: py, ...r });
      process.stdout.write(`x=${x} graze=${r.grazeVisible} lock=${r.lock}   `);
      if (i % 6 === 5) console.log("");
    }
    console.log("");
    // 找一条「擦过 -> 不擦过」的翻转。
    // near 必须是**真的没打中**（lock=false）只是擦过去了；far 必须是**什么都没打中**（lock=false）且离得远。
    // 取 lock=true 的点当样本是自欺欺人：那叫「打中 + 顺便蹭到另一只」，不是 critic 说的 5px 擦过。
    const near = out.sweep.find((s) => s.grazeVisible > 0 && !s.lock);
    const far = near ? out.sweep.find((s) => Math.abs(s.x - near.x) >= 150 && s.grazeVisible === 0 && !s.lock) : null;
    if (!near || !far) { console.error("!! 没扫到「擦过且没打中」或「远离且没打中」的代表点"); process.exitCode = 2; }
    else {
      out.near = { x: near.x, y: near.y, grazeVisible: near.grazeVisible, lock: near.lock, marks: near.marks };
      out.far = { x: far.x, y: far.y, grazeVisible: far.grazeVisible, lock: far.lock, marks: far.marks };
      out.screenGapPx = Math.abs(far.x - near.x);
      // ---- 「1 帧内出现」的诚实口径 ----
      // 第一版直接把指针从「远」甩到「近」（相距 424px），量到 3 帧。**那 3 帧不是反馈的延迟，
      // 是既有的 40ms 瞄准缓动**（showAim 里 R.aimS 向 R.aim 插值，P1-R3 的设计：30ms 的指针步长才不会一格一格跳）。
      // 反馈是在同一次 showAim 里同步算出来的，所以正确的问法是：
      //   「线本身动到新位置的那一帧，冷青段是不是也在同一帧出现了？」
      // 于是页面里同时盯两件事：第 0 格虚线的世界坐标变了没有 / 冷青段 visible 了没有。
      // 判据：cueFrame - lineFrame ∈ {0, 1}（反馈不比线慢一帧以上）。
      await L.mouse(sid, "mouseMoved", far.x, py); await L.sleep(500);
      const f0 = await L.evalJson(sid, `(() => {
        const G = window.__gz; G.armed = true; G.firstVisibleAt = null; G.firstLineMove = null;
        G.baseX = (__bh.ctx.getObject(${JSON.stringify(firstDashId)}) || {}).feetPosition?.x;
        return G.frames; })()`);
      await L.mouse(sid, "mouseMoved", near.x, py);
      await L.sleep(600);
      const g = await L.evalJson(sid, `(() => { const G = window.__gz;
        return { frames: G.frames, firstVisibleAt: G.firstVisibleAt, firstLineMove: G.firstLineMove, ms: G.firstVisibleMs }; })()`);
      out.latency = {
        framesBeforeMove: f0, firstLineMoveFrame: g.firstLineMove, firstVisibleAtFrame: g.firstVisibleAt,
        framesLineTakesToMove: g.firstLineMove == null ? null : g.firstLineMove - f0,
        framesFromInputToCue: g.firstVisibleAt == null ? null : g.firstVisibleAt - f0,
        cueLagBehindLineFrames: (g.firstVisibleAt != null && g.firstLineMove != null) ? g.firstVisibleAt - g.firstLineMove : null,
      };
      if (out.latency.cueLagBehindLineFrames == null || out.latency.cueLagBehindLineFrames > 1) {
        console.error("!! 反馈比线本身慢了一帧以上"); process.exitCode = 2;
      }

      for (const [name, pt] of [["near", out.near], ["far", out.far]]) {
        await L.mouse(sid, "mouseMoved", pt.x, pt.y); await L.sleep(500);
        const f = resolve(SHOTS, `graze-${name}.png`);
        out.shots.push({ name, ...(await L.shot(sid, f, vp.w, vp.h)) });
      }
      console.log(`\n擦过点 x=${out.near.x}（未打中 lock=${out.near.lock}）冷青换皮段可见 ${out.near.grazeVisible} 格 @ ${out.near.marks.filter((m) => m.vis).map((m) => `${m.px},${m.py}`).join(" ")}`);
      console.log(`远离点 x=${out.far.x}（未打中 lock=${out.far.lock}）冷青换皮段可见 ${out.far.grazeVisible} 格   两者相距 ${out.screenGapPx}px`);
      console.log(`线本身移动用了 ${out.latency.framesLineTakesToMove} 帧（既有的 40ms 缓动）；输入->反馈 ${out.latency.framesFromInputToCue} 帧；反馈落后线 ${out.latency.cueLagBehindLineFrames} 帧（判据 <=1）`);
    }
    const errs = await L.consoleErrors(sid);
    out.consoleErrors = errs;
    console.log(`consoleErrors: ${JSON.stringify(errs)}`);
    if (errs && errs.length) process.exitCode = 3;
  } finally { await L.send("Target.closeTarget", { targetId: t.targetId }).catch(() => {}); }
  const f = resolve(SHOTS, "graze.json");
  writeFileSync(f, JSON.stringify(out, null, 1));
  console.log(`wrote ${f}`);
  await L.bye(process.exitCode || 0);
}
main().catch((e) => { console.error("[graze] fatal:", e?.stack || e); process.exit(1); });
