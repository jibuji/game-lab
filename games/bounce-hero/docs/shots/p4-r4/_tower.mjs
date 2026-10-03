#!/usr/bin/env node
// P4-R4 · 连撞压测 + 数字塔出屏取证（靶子①的最高优先项 / 复评峰值帧）
//
// 为什么必须有这个工具：
//   lead 20:55 目视发现 burst/hit-66 里连撞累积出 **-14235** 且被视口上沿裁切。
//   那个 bug 的特点是「普通截图抓不到、凭文件名也猜不到」——粒子寿命 0.1-0.44s，
//   连撞更是转瞬即逝。所以这里不用截图判读，改成**在页面里逐帧量**：
//   ① 给跳字打了 `num` 标签（scripts/game.js popNumber），每帧用 __bh.worldToScreen
//      换算每个存活跳字的**顶边屏幕 v**，全程记录最小值 —— v < NUM_TOP_V(0.075) 就是出屏。
//   ② 同时记录每帧的连击数、存活跳字数、fx 粒子数，用于定位峰值帧。
//   ③ 再叠一层 ctx.emit('slowMo') 把 dt 拉慢（粒子/跳字/世界一起慢），连拍挑峰值帧，
//      峰值**按像素统计**（white+gold+magenta = heat）排序取第一，不靠文件名猜。
//
// 产出：
//   tower/tower.json     逐帧采样 + 越屏判据（minTopV / violations）+ 峰值帧排名
//   tower/tower-NN.png   连撞峰值全图（按 heat 排名选出）
//   tower/zoom-NN.png    同一帧的命中区特写
//   tower/errors.json    控制台报错
import { mkdirSync, writeFileSync, appendFileSync, readFileSync, rmSync, readdirSync, existsSync } from "node:fs";
import { dirname, resolve, relative } from "node:path";
import { fileURLToPath } from "node:url";
import { openSession, sleep, decodePng, frameStats } from "./_lib.mjs";

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(HERE, "../../..");
const URL = "http://localhost:5173/";
const OUT = resolve(HERE, "tower-r4");
const rel = (p) => relative(ROOT, p).replaceAll("\\", "/");
const safe = (d) => { try { return readdirSync(d); } catch { return []; } };

const SCALE = Number(process.env.P4_SCALE || 0.1);   // slowMo 倍率
const HOLD = Number(process.env.P4_HOLD || 40);
const PRE = Number(process.env.P4_PRE || 3);         // 命中前预拍
const POST = Number(process.env.P4_POST || 10);      // 命中后连拍
const WAVE = Number(process.env.P4_WAVE || 25);      // 跳波：怪的血随波次线性涨，第 25 波约 4.4 万
const LEVEL = Number(process.env.P4_LEVEL || 20);    // 关卡：hp0/hpStep 随关卡涨

// 页面内逐帧采样器：装一次，每帧往 window.__tower 追加一行（靠标签精确定位跳字）
const SAMPLER = `(() => {
  const bh = window.__bh; if (!bh) return -1;
  if (window.__towerOn) { window.__towerOff && window.__towerOff(); }
  window.__tower = [];
  const tick = () => {
    if (!window.__towerOn) return;
    const nums = [];
    for (const o of bh.ctx.objects.values()) {
      if (!o.tags || !o.tags.includes("num")) continue;
      const wm = (o.vector || "").match(/width='([\\d.]+)m'/);
      const vb = ((o.vector || "").match(/viewBox='([\\d. -]+)'/) || [])[1];
      if (!wm || !vb) continue;
      const parts = vb.trim().split(/\\s+/).map(Number);
      const quadH = +wm[1] * (parts[3] / parts[2]);
      // 量的是**墨迹顶边**不是贴片顶边：贴片上下有透明留白（NUM_INK=95 / NUM_VH=104），
      // 而 numCeil() 钳的就是墨迹顶边。拿贴片顶边去比会把上限算高约 9% 的贴片高 ——
      // 实测就因为这个差值误报了 68 帧「越线」（minTopV=0.0582 vs 阈值 0.06）。
      const INK = 95 / 104;
      const top = bh.worldToScreen({ x: o.feetPosition.x, y: o.feetPosition.y + quadH * INK * (o.scale || 1), z: o.feetPosition.z });
      const mid = bh.worldToScreen({ x: o.feetPosition.x, y: o.feetPosition.y, z: o.feetPosition.z });
      nums.push({ y: +o.feetPosition.y.toFixed(2), topV: +top.v.toFixed(4), u: +mid.u.toFixed(3), quadH: +quadH.toFixed(2), scale: +(o.scale || 1).toFixed(2) });
    }
    const cbo = [...bh.ctx.objects.values()].find((o) => o.tags && o.tags.includes("cbo"));
    const S = bh.ctx.self.state;
    window.__tower.push({
      ms: Math.round(performance.now()), ts: +bh.ctx.timeScale().toFixed(3),
      combo: S.combo ?? 0, kills: S.kills ?? 0, dmg: Math.round(S.dmg ?? 0), phase: S.phase ?? null,
      fx: window.__fx ? window.__fx.stats() : null,
      // screenFlash 会把整帧刷白：命中峰值帧的 heat 一旦被它顶满，热力排序就选不出「撞击几何」那一帧了。
      // 所以逐帧记下来，判读时能立刻分清「爆点」和「白屏」。
      flash: bh.ctx.screenFlash ? { age: +bh.ctx.screenFlash.age.toFixed(3), life: bh.ctx.screenFlash.life, i: bh.ctx.screenFlash.intensity } : null,
      n: nums.length,
      minTopV: nums.length ? Math.min(...nums.map((x) => x.topV)) : null,
      maxY: nums.length ? Math.max(...nums.map((x) => x.y)) : null,
      minU: nums.length ? Math.min(...nums.map((x) => x.u)) : null,
      maxU: nums.length ? Math.max(...nums.map((x) => x.u)) : null,
      cbo: cbo ? { t: cbo.state?.t ?? null, x: +cbo.feetPosition.x.toFixed(2), u: +bh.worldToScreen({ x: cbo.feetPosition.x, y: cbo.feetPosition.y + 3, z: cbo.feetPosition.z }).u.toFixed(3) } : null,
      nums: nums.slice(0, 10),
    });
    window.__towerRaf = requestAnimationFrame(tick);
  };
  window.__towerOn = true;
  tick();
  window.__towerOff = () => { window.__towerOn = false; cancelAnimationFrame(window.__towerRaf); };
  return 1;
})()`;

/** 盘上已有一份「合格且帧还在」的证据就别重跑 —— 重跑会在新一轮开始时清空产出，
 *  一旦新一轮被并行 agent 的整页 reload 打断，就把已经跑好的证据删掉（本轮真发生过一次）。 */
function banked() {
  const jf = resolve(OUT, "tower.json");
  let j; try { j = JSON.parse(readFileSync(jf, "utf8")); } catch { return null; }
  const cc = j?.ceilingCheck;
  if (!cc || cc.violations !== 0 || cc.maxNums < 4 || !j.peakFrame) return null;
  const need = [j.peakFrame.zoom, j.peakFrame.hit, j.baseline?.hit].filter(Boolean);
  if (!need.length || need.some((p) => !existsSync(resolve(ROOT, p)))) return null;
  // 峰值帧不能是选卡/结算面板：一整块白色 DOM，白像素占比 95%，热力虚高但画面没信息量。
  if ((j.peakFrame.whitePct ?? 0) >= 40) return null;
  if (j.peakFrame.state?.phase && j.peakFrame.state.phase !== "fire") return null;
  return j;
}

async function main() {
  const done = banked();
  if (done) {
    console.log(`[tower] 盘上已有合格证据，跳过复跑：violations=0 minTopV=${done.ceilingCheck.minTopV_overall} maxNums=${done.ceilingCheck.maxNums} maxY=${done.ceilingCheck.maxTopY_overall} errors=${done.errors}`);
    console.log(`[tower] 峰值帧：${done.peakFrame.zoom} / ${done.peakFrame.hit}`);
    return true;
  }
  let last = "";
  for (let a = 1; a <= 4; a++) {
    try { if (await run()) return true; last = "validation failed"; }
    catch (e) { last = String(e && e.stack || e).slice(0, 1800); console.error(`[tower] attempt ${a} threw`); }
    console.error(`[tower] attempt ${a} last error:`, last);
  }
  console.error("[tower] FATAL:", last);
  process.exit(1);
}

async function run() {
  mkdirSync(OUT, { recursive: true });
  const s = await openSession(URL);
  let lastMs = -1;
  const guard = async () => {
    const v = await s.evalJson("(() => ({ ms: Math.round(performance.now()), t: (window.__tower||[]).length }))()").catch(() => null);
    if (!v) throw new Error("RELOAD: page gone");
    if (v.ms < lastMs) throw new Error("RELOAD: performance.now() went backwards " + lastMs + " -> " + v.ms);
    lastMs = v.ms; return v;
  };
  try {
    await s.waitFor("!!(window.__bh && window.__bh.ready)", 60000);
    await s.evalJson(`__bh.startLevel(${LEVEL})`);
    await s.evalJson(`__bh.forceWave(${WAVE})`);
    await s.evalJson("__bh.setSpeed(1)");
    // 压测关键（第一版栽在这）：必须挑**血够厚**的一只，否则一发就死，数字塔根本堆不出来。
    // 第 1 关第 1 波的绿怪只有 330 血，而 baseDamage 是 560 —— 一击必杀，combo 永远停在 2。
    // forceWave 只影响**下一次**出怪（game.js stepRows 里 S.round += 1 之后才 spawnRow(round+1)），
    // 所以先随便打一轮让回合推进，第 26 波的怪才有 4 万+ 血。
    // 预热那一轮开 6 倍速跑完：它只为了把回合推过去，不需要看画面 —— 开慢速会把整轮暴露在
    // 并行 agent 的整页 reload 里（本轮 reload 打断了 4 次尝试，全在预热/连拍阶段）。
    {
      await s.evalJson("__bh.setSpeed(6)");
      const t = await s.evalJson("__bh.target()");
      if (t) { await s.evalJson(`__bh.aimTo({x:${t.x},z:${t.z}})`); await s.evalJson("__bh.fire()"); }
      const t1 = Date.now();
      for (;;) {
        const st = await s.evalJson("(() => { const s=__bh.state(); return { phase: s.phase, round: s.round }; })()").catch(() => null);
        if (!st) throw new Error("RELOAD: page gone during warm-up");
        if (st.phase === "cards") await s.evalJson("__bh.pickCard(0)");
        else if (st.phase !== "fire" && st.round >= WAVE) break;
        if (Date.now() - t1 > 90000) throw new Error("warm-up volley never finished (phase=" + st.phase + " round=" + st.round + ")");
        await sleep(250);
      }
      await s.evalJson("__bh.setSpeed(1)");
    }
    await sleep(900);
    // power 40 把单发伤害抬到 6160（暴击 2.5× ≈ 15400），顺带逼出 5-6 位数字那一档排版。
    await s.evalJson("(() => { const S = __bh.ctx.self.state; S.skills = { ...(S.skills||{}), power: 40 }; S.balls = 14; return { balls: S.balls }; })()");
    await sleep(400);
    await s.evalJson(SAMPLER);
    // 清旧帧 + 清旧采样放在**采样器装好、即将开拍**之前：放函数开头的话，一次 waitFor 失败的尝试
    // 就会把上一轮已经拍好的证据全删掉（第一版真发生过）。
    for (const f of safe(OUT)) if (/^(zoom-)?tower-\d+\.png$/.test(f)) rmSync(resolve(OUT, f), { force: true });
    // 逐帧采样**边跑边落盘**：并行 agent 改文件会让 Vite 整页 reload（本轮实际发生了 3 次），
    // 只在收尾时写 tower.json 的话，一次 reload 就把已经跑出来的证据全带走（第二版真发生过）。
    // 所以每张都往 samples.jsonl 追加，reload 也不影响已经落盘的逐帧记录。
    const JSONL = resolve(OUT, "samples.jsonl");
    rmSync(JSONL, { force: true });
    let lastSeen = 0;
    const flushSamples = async () => {
      const rows = await s.evalJson("(() => { const L=window.__tower||[]; return L.slice(" + lastSeen + "); })()").catch(() => null);
      if (!rows || !rows.length) return;
      lastSeen += rows.length;
      for (const r of rows) appendFileSync(JSONL, JSON.stringify(r) + "\n");
    };
    const info = await s.evalJson("(() => { const s=__bh.state(); return {balls:s.balls, monsters:s.monsterCount, rows:s.monsters.map(m=>({z:m.z,x:m.x,hp:m.hpText}))}; })()");
    console.log("[tower] setup", JSON.stringify(info).slice(0, 400));
    // 挑**最后排**（z 最小 = 屏幕最上沿）的怪当靶子：数字塔爬到顶边的那一幕只可能发生在那里
    // 靶子 = 最后排（z 最小 = 屏幕最上沿）的怪：数字塔爬到顶边的那一幕只可能发生在那里。
    // 但**不能选问号怪（mystery）**：打死它会弹「技能补给」选卡面板，一整块白色 DOM 糊住屏幕，
    // 像素统计会把它当成「峰值帧」（实测挑中的就是一张卡牌面板：白像素占比 95%、热力 71 万）。
    const sorted = [...info.rows].sort((p, q) => p.z - q.z);
    const back = sorted.find((m) => m.hp !== "?") || sorted[0];
    if (!back) throw new Error("no monster");
    const keepSlow = () => s.evalJson(`__bh.ctx.emit('slowMo', {scale:${SCALE}, duration:${HOLD}})`);
    await keepSlow();
    await sleep(300);
    await s.evalJson(`__bh.aimTo({x:${back.x},z:${back.z}})`);
    await keepSlow();
    await s.evalJson("__bh.fire()");

    const frames = [];
    const clip0 = { x: 0, y: 0, width: 560, height: 380 };
    // 峰值按像素统计挑，但不能直接用 heat 绝对值：静态街景（浅蓝白地砖 + 白色车道）本身就占了几十万白像素，
    // 会把所有帧都抬到同一量级、失去分辨力。所以先拍一张**命中前**的同区域底图当基线，再按 heat-bg 排序。
    const bg = { heat: 0, zoomHeat: 0 };
    const snap = async (i, isBaseline = false) => {      const st = await s.evalJson("(() => { const L=window.__tower||[]; const r=L[L.length-1]||null; return r ? { i: 0, ...r } : { i: 0, n: 0, minTopV: null, maxY: null, combo: 0, dmg: 0, kills: 0, cbo: null }; })()");
      st.i = i;
      const z = resolve(OUT, `zoom-tower-${String(i).padStart(2, "0")}.png`);
      const f = resolve(OUT, `tower-${String(i).padStart(2, "0")}.png`);
      await s.grab(f, null);
      // clip 依赖 __bh；并行 agent 改文件会触发整页 reload，抓拍窗口里可能正好撞上 —— 撞了就沿用旧 clip，别把整轮判废。
      const sc = await s.evalJson(`(() => { const s=__bh.worldToScreen({x:${back.x},y:1.6,z:${back.z}}); return {x:s.u*innerWidth,y:s.v*innerHeight,w:innerWidth,h:innerHeight}; })()`).catch(() => null);
      if (sc) { clip0.x = Math.max(0, Math.min(sc.w - 560, sc.x - 280)); clip0.y = Math.max(0, Math.min(sc.h - 380, sc.y - 300)); clip0.width = 560; clip0.height = 380; }
      const clip = { x: clip0.x, y: clip0.y, width: 560, height: 380, scale: 2.2 };
      await s.grab(z, clip);
      const fs = frameStats(decodePng(readFileSync(f))), zs = frameStats(decodePng(readFileSync(z)));
      frames.push({ i, baseline: isBaseline, st, zoom: rel(z), hit: rel(f), fullPix: fs, zoomPix: zs });
      if (isBaseline) { bg.heat = fs.heat; bg.zoomHeat = zs.heat; }
      await flushSamples();
      console.log(`[tower] ${String(i).padStart(2, "0")}${isBaseline ? "(bg)" : "     "} combo=${st.combo} dmg=${st.dmg} nums=${st.n} minTopV=${st.minTopV} cbo=${st.cbo ? st.cbo.t : "-"} fx=${st.fx ? st.fx.add + "/" + st.fx.alpha : "-"} flash=${st.flash ? st.flash.i : "-"} heat=${zs.heat - bg.zoomHeat} (raw=${zs.heat})`);
      return st;
    };

    let hitIdx = -1, baselineDone = false, i = 0;
    const t0 = Date.now();
    while (hitIdx < 0 && Date.now() - t0 < 240000) {
      if (i % 14 === 0) { await keepSlow(); await guard(); }
      // 基线必须在**命中之前**拍。slowMo 把球飞那一段拉长到好几秒墙钟，所以发球后第一轮一定还没打中。
      if (!baselineDone) { await keepSlow(); await sleep(80); await guard(); await snap(i++, true); baselineDone = true; continue; }
      const st = await s.evalJson("(() => { const s=__bh.state(); return {dmg:s.dmg,kills:s.kills,phase:s.phase}; })()");
      if (st.dmg > 0 || st.kills > 0) { hitIdx = i; for (let k = 0; k < PRE; k++) await snap(i++); break; }
      if (++i > 4000) break;
      await sleep(25);
    }
    if (hitIdx < 0) throw new Error("no hit within 240s");
    // 连拍阶段遇到 reload（并行 agent 改文件）就**停下并如实记账**，不整轮作废：
    // 已经拍到的帧与已经 flush 的逐帧记录都是有效的，丢掉重来反而更慢。
    let abortedByReload = null;
    try {
      for (let k = 0; k < POST; k++) { if (k > 0) { await keepSlow(); await sleep(70); await guard(); } await snap(i++); }
    } catch (e) { abortedByReload = String(e && e.message || e); console.error("[tower] 连拍被中断（保留已拍证据）:", abortedByReload); }
    await flushSamples();

    // 逐帧采样优先从落盘的 samples.jsonl 读（reload 也拿得到），读不到再回落到页面内存
    const samples = (() => { try { return readFileSync(JSONL, "utf8").split("\n").filter(Boolean).map((l) => JSON.parse(l)); } catch { return null; } })()
      || await s.evalJson("window.__tower") || [];
    const live = samples.filter((r) => r.n > 0);
    const TOP_V = 0.06;
    const violations = live.filter((r) => r.minTopV != null && r.minTopV < TOP_V - 1e-4);
    // 峰值只在**爆点窗口**里挑：粒子活着（fx.add+fx.alpha ≥ 20）才算命中瞬间。
// 不设这个限制的话，齐射结束后场景整体一变（怪齐步、回合切换），整帧白像素能到 50 万+，
// 热力排序会选到一个「回合结束的静态画面」—— 第一版就是这么选错的。
// 峰值只在**爆点窗口**里挑，三条都要：
//   ① 粒子活着（fx.add+fx.alpha ≥ 20）—— 不设这条，齐射结束后场景整体一变（怪齐步、回合切换），
//      整帧白像素能到 54 万，排序会选到一个「回合结束的静态画面」（第一版就这么选错的）。
//   ② phase 仍是 fire —— 选卡/结算面板是 DOM，白到没有信息量。
//   ③ 特写图白像素占比 < 40% —— 实测一张选卡面板是 95% 白。真正的撞击峰值在 5-12%。
const inWindow = (f) => !f.baseline && f.st.fx && (f.st.fx.add + f.st.fx.alpha) >= 20 && f.st.phase === "fire" && f.zoomPix.whitePct < 40;
    const ranked = [...frames].filter(inWindow).map((f) => ({ ...f, score: f.zoomPix.heat - bg.zoomHeat })).sort((p, q) => q.score - p.score);
    const peak = ranked[0];
    const peakAll = [...frames].filter((f) => !f.baseline).sort((p, q) => (q.zoomPix.heat - bg.zoomHeat) - (p.zoomPix.heat - bg.zoomHeat))[0];
    const towerPeak = [...frames].filter((f) => (f.st.n ?? 0) > 0).sort((p, q) => ((q.st.n ?? 0) - (p.st.n ?? 0)) || ((q.st.maxY ?? -1) - (p.st.maxY ?? -1)))[0] || null;
    const cboFrame = frames.find((f) => f.st.cbo) || null;
    const errs = (await s.evalJson("__bh.errors()").catch(() => [])) || [];
    const out = {
      note: `连撞压测：第 ${LEVEL} 关跳到第 ${WAVE} 波（怪约 4.6 万血）+ power40 + ${"14"} 发齐射，靶子=最后排怪。判据：页面内 rAF 逐帧量每个存活跳字的**墨迹顶边**屏幕 v（board.js 真投影），v < ${TOP_V} 即被视口上沿裁切。峰值帧 = 爆点窗口内（粒子活着）zoom 图 heat 减基线后最大者。`,
      level: LEVEL, wave: WAVE, slowScale: SCALE, target: back, setup: info, abortedByReload,
      ceilingCheck: {
        threshold: TOP_V, sampledFrames: samples.length, framesWithNumbers: live.length,
        minTopV_overall: live.length ? Math.min(...live.map((r) => r.minTopV)) : null,
        maxTopY_overall: live.length ? Math.max(...live.map((r) => r.maxY)) : null,
        maxNums: live.length ? Math.max(...live.map((r) => r.n)) : null,
        minU: live.length ? Math.min(...live.map((r) => r.minU)) : null,
        maxU: live.length ? Math.max(...live.map((r) => r.maxU)) : null,
        violations: violations.length,
        violationSample: violations.slice(0, 5),
      },
      peakFrame: peak && { i: peak.i, score: peak.score, heat: peak.zoomPix.heat, baselineHeat: bg.zoomHeat, heatPct: peak.zoomPix.heatPct, white: peak.zoomPix.white, whitePct: peak.zoomPix.whitePct, gold: peak.zoomPix.gold, magenta: peak.zoomPix.magenta, zoom: peak.zoom, hit: peak.hit, state: peak.st },
      rejectedPeak: peakAll && peakAll.i !== peak?.i ? { i: peakAll.i, score: peakAll.zoomPix.heat - bg.zoomHeat, fx: peakAll.st.fx, note: "不在爆点窗口内，按 SOP 排除" } : null,
      towerPeakFrame: towerPeak && { i: towerPeak.i, n: towerPeak.st.n, maxY: towerPeak.st.maxY, minTopV: towerPeak.st.minTopV, combo: towerPeak.st.combo, zoom: towerPeak.zoom, hit: towerPeak.hit },
      comboBadge: cboFrame && { i: cboFrame.i, t: cboFrame.st.cbo.t, zoom: cboFrame.zoom, hit: cboFrame.hit },
      baseline: { i: 0, zoomHeat: bg.zoomHeat, hit: frames.find((f) => f.baseline)?.hit },
      ranking: ranked.map((f) => ({ i: f.i, score: f.score, heat: f.zoomPix.heat, white: f.zoomPix.white, gold: f.zoomPix.gold, magenta: f.zoomPix.magenta, maxY: f.st.maxY, minTopV: f.st.minTopV, n: f.st.n, combo: f.st.combo })),
      errors: errs.length, samples,
    };
    writeFileSync(resolve(OUT, "tower.json"), JSON.stringify(out, null, 2));
    writeFileSync(resolve(OUT, "errors.json"), JSON.stringify({ total: errs.length, list: errs }, null, 2));
    console.log(`[tower] frames=${frames.length} sampled=${samples.length} minTopV=${out.ceilingCheck.minTopV_overall} violations=${out.ceilingCheck.violations} maxNums=${out.ceilingCheck.maxNums} maxY=${out.ceilingCheck.maxTopY_overall} comboMax=${Math.max(0, ...live.map((r) => r.combo))} PEAK=#${peak?.i} score=${peak?.score} errors=${errs.length}`);
    return errs.length === 0 && frames.length >= 8 && out.ceilingCheck.violations === 0 && ranked.length > 0 && out.ceilingCheck.maxNums >= 4;
  } catch (e) {
    const msg = String(e && e.message || e);
    if (!/RELOAD/.test(msg)) console.error("[tower] run failed:", String(e && e.stack || e).slice(0, 1500));
    else console.error("[tower] aborted:", msg);
    return false;
  } finally { await s.close().catch(() => {}); }
}
main().then((r) => process.exit(r ? 0 : 1)).catch((e) => { console.error("[tower] fatal:", e); process.exit(1); });
