#!/usr/bin/env node
// P4-R5 · 真·对局命中峰值连拍 + ROI 热度排名 + 峰值帧读数（靶子①②③的主证据）
//
// 纪律（任务书 + R3/R4 留下的）：
//   · 峰值帧**必须**用 burst 连拍 + ROI 热度排名取，不许用 tools/capture.mjs --scenes hit（那不是峰值）。
//   · 必须带一张**命中前的同 ROI 基线帧**：静态街景（浅蓝白棋盘格 + 楼面黄条）本身就有十几万白像素，
//     不减基线就没有分辨力（R3 §13 的坑 1）。差分口径同时排除了布景与「相机抖动错位」。
//   · 为了让基线可对齐，本脚本在页面里把 screenShake / cameraPunch / screenFlash 摘掉
//     （它们每帧随机消耗 Math.random 且让整幅内容位移）。**粒子/冲击环/顿帧一条不动。**
//
// 产出：
//   peak/<tag>/base.png      命中前同 ROI 基线
//   peak/<tag>/f-NN.png      命中后的连拍（ROI，含前后 4 帧）
//   peak/<tag>/f-NN-full.png 峰值帧整图
//   peak/<tag>/peak.json     每帧状态 + ROI 热度排名 + 峰值帧的 ΔV_core / ΔV_ring / 暖像素 / 粒子分档
import { mkdirSync, writeFileSync, readFileSync, rmSync, readdirSync } from "node:fs";
import { dirname, resolve, relative } from "node:path";
import { fileURLToPath } from "node:url";
import { openSession, sleep, decodePng } from "./_lib.mjs";
import { measureCore, particleBands, heat } from "./_meas.mjs";

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(HERE, "../../..");
const URL = "http://localhost:5173/";
const TAG = process.argv[2] || "r5";
const OUT = resolve(HERE, "peak", TAG);

const VW = +(process.env.P4_VW || 1600), VH = +(process.env.P4_VH || 900), DSF = +(process.env.P4_DSF || 1);
const ROI_W = 320, ROI_H = 240;                 // 读数窗（图上像素）
const SCALE = +(process.env.P4_SCALE || 0.05);  // slowMo 倍率
const HOLD = +(process.env.P4_HOLD || 30);
const PRE = +(process.env.P4_PRE || 4);         // 命中后继续拍的帧数（峰值通常在第 1-3 张）
const WARMUP = +(process.env.P4_WARMUP || 2);   // 命中前先拍几张（建立基线 + 让场景稳定）
// 场景可切换：默认 P4_SCEN=lvl1（第 1 关第 1 波、无技能）—— 这正是 R4 盲评 A.png 的场景，
// 改前改后同场景才算同一把尺子。lvl20 = 第 20 关第 9 波 + power40（打不死的血厚怪，粒子/连击全在峰值上）。
const SCEN = process.env.P4_SCEN || "lvl1";
const SCENARIOS = {
  // 第 1 关第 1 波、无技能 —— R4 盲评 A.png 的场景（-539、一次命中即击杀）
  lvl1: { level: 1, wave: 1, power: 0, waitAimCombo: 0, waitKill: 0 },
  // 第 20 关第 9 波、无 power：怪 5.7 万血，一发打不死 ⇒ **不击杀**、没有金币簇与死亡白剪影，
  // 20px 核心窗口不会被别的东西盖住。核心/暖核/环的读数用这一档。
  lvl20: { level: 20, wave: 9, power: 0, waitAimCombo: 2, waitKill: 0 },
  // 同上 + power40：重击（击杀 + 金币喷泉 + 数字塔 + 连击角标），粒子密度与纵深的压力档
  lvl20p: { level: 20, wave: 9, power: 40, waitAimCombo: 2, waitKill: 1 },
};

const INJECT = `(() => {
  if (!window.__bh) return -1;
  const ctx = window.__bh.ctx;
  window.__ev = [];
  const orig = ctx.emit.bind(ctx);
  ctx.emit = (n, p) => {
    if (n === 'shockwave' && p && p.position) window.__ev.push({ n, t: performance.now(), pos: { x: p.position.x, y: p.position.y, z: p.position.z }, intensity: p.intensity ?? null });
    // 摘掉会让整幅内容位移/整体染色的三件：相机抖动、相机推、全屏闪
    if (n === 'screenShake' || n === 'cameraPunch' || n === 'screenFlash') return undefined;
    return orig(n, p);
  };
  return 1;
})()`;

// P4_HIDENUM=1：只给**读数**用的那一趟把 "num" 跳字藏起来。
// 为什么需要：跳字出生点就在接触点正上方（0.63m），相机俯角压扁后它盖住接触点上方一大片，
// 20px 核心窗口会被它和金币簇一起污染。生产代码一行不动，只是在页面里把跳字对象 visible=false；
// 另有一趟不藏（默认），那一趟的画面就是给 critic 看的真实观感帧，两个读数分别报。
const HIDE_NUM = process.env.P4_HIDENUM === "1";
const INJECT_HIDE = `(() => {
  const c = window.__bh.ctx;
  window.__hide = setInterval(() => {
    for (const o of c.objects.values()) if (o.tags && o.tags.indexOf("num") >= 0) o.visible = false;
  }, 16);
  return 1;
})()`;

const rel = (p) => relative(ROOT, p).replaceAll("\\", "/");
const safe = (d) => { try { return readdirSync(d); } catch { return []; } };

async function once() {
  const s = await openSession(URL);
  const frames = [];
  let frameDump = null;
  let lastMs = -1;
  // 共享机器：别的 agent 一存文件 Vite 就整页 reload（__bh 重建、performance.now() 归零）。
  // ev() 把「reload 后 __bh 没了」这种一次性失败自己吃掉（重新等 ready 再试一次），
  // 连续两次才判废 —— R3 §14 纪律 4「抓拍期间不要因为 reload 整轮作废」。
  const ev = async (expr, tries = 3) => {
    for (let k = 0; k < tries; k++) {
      try { return await s.evalJson(expr); }
      catch (e) {
        const msg = String(e && e.message || e);
        if (!/__bh is not defined|Cannot read prop|page gone|WebSocket|target/i.test(msg) || k === tries - 1) throw e;
        console.error(`[peak:${TAG}] reload-recover #${k + 1}: ${msg.slice(0, 90)}`);
        await s.waitFor("!!(window.__bh && window.__bh.ready)", 30000).catch(() => {});
        lastMs = -1;
        await sleep(500);
      }
    }
    return null;
  };
  const guard = async () => {
    const v = await s.evalJson("(() => ({ ms: Math.round(performance.now()) }))()").catch(() => null);
    if (!v) throw new Error("RELOAD: page gone");
    if (v.ms < lastMs) { lastMs = v.ms; return; }   // 记一笔但不立刻判废：ev() 会重新等 ready
    lastMs = v.ms;
  };
  try {
    await s.bws.send("Emulation.setDeviceMetricsOverride", { width: VW, height: VH, deviceScaleFactor: DSF, mobile: false }, s.sid).catch(() => {});
    await s.waitFor("!!(window.__bh && window.__bh.ready)", 30000);
    await sleep(700);
    // 血厚的关卡 + power：否则一击必杀、粒子层次与连击都出不来（R3 §15 踩过）
    const SC = SCENARIOS[SCEN] || SCENARIOS.lvl1;
    await ev(`__bh.startLevel(${SC.level})`);
    if (SC.power) await ev(`(() => { const S = __bh.ctx.self.state; S.skills = Object.assign({}, S.skills, { power: ${SC.power} }); return 1; })()`);
    if (SC.level >= 20) await ev(`(() => { const S = __bh.ctx.self.state; S.skills = Object.assign({}, S.skills, { multi: 6 }); return 1; })()`);
    await ev("__bh.setSpeed(1)");
    await ev(`__bh.forceWave(${SC.wave})`);
    await sleep(1400);
    await ev(INJECT);
    if (HIDE_NUM) await ev(INJECT_HIDE);

    // lvl20 场景要先把连击与击杀攒出来（角标、伤害塔、金币簇都在峰值上）；lvl1 一击就够
    for (let guardN = 0; guardN < 3000; guardN++) {
      const st = await ev("(() => { const g = __bh.state(); return { phase: g.phase, combo: g.combo, kills: g.kills }; })()");
      if (st.phase === "aim" && st.combo >= SC.waitAimCombo && st.kills >= SC.waitKill) break;
      if (st.phase === "cards") { await ev("__bh.pickCard(0)"); await sleep(100); continue; }
      if (st.phase === "aim") { await ev("__bh.demoStep()"); await sleep(60); continue; }
      await sleep(40);
    }
    const before = await ev("(() => { const g = __bh.state(); return { phase: g.phase, combo: g.combo, kills: g.kills, monsters: g.monsterCount }; })()");
    if (before.phase !== "aim" || before.monsters === 0) throw new Error(`not in aim phase: ${JSON.stringify(before)}`);

    const tgt = await ev("__bh.target()");
    if (!tgt) throw new Error("no target");
    // ROI 以靶子为中心（接触点在它表面上，偏移 <0.5m ⇒ 屏上 <30px，报告里给实际偏移）
    const sc = await ev(`(() => { const s = __bh.worldToScreen({x:${tgt.x}, y:0.9, z:${tgt.z}}); return {u:s.u, v:s.v, w:innerWidth, h:innerHeight, dpr:devicePixelRatio}; })()`);
    const cx = Math.round(sc.u * sc.w), cy = Math.round(sc.v * sc.h);
    const rx = Math.max(0, Math.min(sc.w - ROI_W, cx - ROI_W / 2)), ry = Math.max(0, Math.min(sc.h - ROI_H, cy - ROI_H / 2));
    const clip = { x: rx, y: ry, width: ROI_W, height: ROI_H, scale: 1 };
    console.log(`[peak:${TAG}] target=(${tgt.x},${tgt.z}) roiClip=${JSON.stringify(clip)}`);

    const keepSlow = () => ev(`__bh.ctx.emit('slowMo', {scale:${SCALE}, duration:${HOLD}})`).catch(() => null);
    const snap = async (name, clipArg, withFull) => {
      const st = await ev("(() => { const g = __bh.state(); return { ts:+__bh.ctx.timeScale().toFixed(3), phase:g.phase, combo:g.combo, kills:g.kills, dmg:g.dmg, coins:g.coins, fx: window.__fx?__fx.stats():null }; })()");
      const f = resolve(OUT, name);
      await s.grab(f, clipArg);
      let full = null;
      if (withFull) { full = resolve(OUT, name.replace(".png", "-full.png")); await s.grab(full, null); }
      frames.push({ name, rel: rel(f), full: full ? rel(full) : null, state: st, buf: readFileSync(f) });
      if (process.env.P4_PROBE === "1") {
        try { frameDump = await ev("(() => (window.__fx && __fx.dump) ? __fx.dump() : null)()"); } catch {}
      }
      return st;
    };

    // ---- 基线：命中前，靶子还在、球还没到 ----
    for (let k = 0; k < WARMUP; k++) { await keepSlow(); await guard(); await sleep(220); }
    await keepSlow();
    await snap("base.png", clip, true);
    const baseBuf = frames[frames.length - 1].buf;

    // ---- 开球，连拍到命中为止 ----
    await keepSlow();
    await ev(`__bh.aimTo({x:${tgt.x},z:${tgt.z}})`);
    await keepSlow();
    await ev("window.__ev = []");
    await ev("__bh.fire()");
    let n = 0, hitSeen = -1;
    const t0 = Date.now();
    while (n < 60 && Date.now() - t0 < 120000) {
      if (n % 6 === 0) { await keepSlow(); await guard(); }
      const nSw = await ev("(() => (window.__ev||[]).filter(e=>e.n==='shockwave').length)()");
      await snap(`f-${String(n).padStart(2, "0")}.png`, clip, false);
      if (nSw > 0) { hitSeen = n; break; }
      await sleep(40);
      n++;
    }
    if (hitSeen < 0) throw new Error("no shockwave (hit) within 120s");
    for (let k = 1; k <= PRE; k++) { await keepSlow(); await guard(); await snap(`f-${String(n + k).padStart(2, "0")}.png`, clip, false); }
    const evs = await ev("window.__ev");
    const contact = (evs.find((e) => e.n === "shockwave") || {}).pos || null;
    // 接触点在 ROI 裁剪块里的局部像素（核心窗口要钉在它上面，不是钉在靶子中心）
    let contactLocal = null;
    if (contact) {
      const q = await ev(`(() => { const s = __bh.worldToScreen({x:${contact.x}, y:${contact.y}, z:${contact.z}}); return { u:s.u, v:s.v, w:innerWidth, h:innerHeight }; })()`);
      contactLocal = [Math.round(q.u * q.w - clip.x), Math.round(q.v * q.h - clip.y)];
    }
    const errs = await ev("__bh.errors()");
    if (frameDump) { try { writeFileSync(resolve(OUT, "fxdump.json"), JSON.stringify(frameDump, null, 2)); } catch {} }
    return { frames, baseBuf, clip, roiCenter: [cx - rx, cy - ry], contactLocal, target: tgt, contact, evs, errs, viewport: [VW, VH], dpr: DSF, before };
  } finally {
    await s.close().catch(() => {});
  }
}

async function main() {
  mkdirSync(OUT, { recursive: true });
  let run = null, last = "";
  for (let a = 1; a <= 5; a++) {
    try { run = await once(); break; }
    catch (e) { last = String(e && e.message || e); console.error(`[peak:${TAG}] attempt ${a}: ${last.slice(0, 200)}`); await sleep(1500); }
  }
  if (!run) { console.error(`[peak:${TAG}] FATAL ${last}`); process.exit(2); }

  const baseImg = decodePng(run.baseBuf);
  const baseROI = heat(baseImg);
  // 排名：ROI 热度（白+金+品红）—— ROI 已经收在接触点上、不含护栏/楼顶黄条
  const ranked = run.frames.map((f) => {
    const img = decodePng(f.buf);
    const h = heat(img);
    return { name: f.name, rel: f.rel, state: f.state, heat: h.heat, white: h.white, gold: h.gold, magenta: h.magenta, delta: h.heat - baseROI.heat };
  }).sort((p, q) => q.delta - p.delta);
  const top = ranked[0];
  const peakFrame = run.frames.find((f) => f.name === top.name);
  const peakImg = decodePng(peakFrame.buf);

  // 核心窗口钉在**真实接触点**（onHit 发的 shockwave 的位置）上，不是靶子中心。
  const cc = run.contactLocal || run.roiCenter;
  const core = measureCore(peakImg, cc[0], cc[1], 20, 110, baseImg);
  const parts = particleBands(peakImg, cc[0], cc[1], 300, 220, baseImg, 24);
  // 峰值帧整图也存一份 rel（snap 时已存 full 的只有 base/前几张，这里补一张峰值整图）
  const fullFile = resolve(OUT, top.name.replace(".png", "-full.png"));
  let hasFull = false;
  try { hasFull = !!readFileSync(fullFile); } catch {}

  const res = {
    note: `P4-R5 峰值帧。慢放 ctx.emit('slowMo',{scale:${SCALE}})；ROI=${ROI_W}x${ROI_H} 图上像素（dsf=${DSF}，故图上像素=CSS像素），收在靶子中心周围。
排名 = ROI 热度(白+金+品红) 减「命中前同 ROI 基线帧」的热度（静态街景本身就有十几万白像素，不减基线没有分辨力）。
页面里摘掉了 screenShake/cameraPunch/screenFlash（每帧随机消耗 Math.random 且让整幅内容位移，基线无法对齐）；粒子/冲击环/顿帧一条没动。
核心窗口 = 以 ROI 中心为心 20x20 图上像素，芯像素判据 V>=0.60（与盲评同判据）；地板参照 = 环带 1.15~2.4 倍半径内冷色（蓝青）像素的 V 中位。
ΔV_ring = 径向剖面里定位到的环带中位 V 与紧邻内外两侧地板中位 V 之差，取绝对值较大的一侧。`,
    tag: TAG, scen: SCEN, hideNum: HIDE_NUM, viewport: run.viewport, dpr: run.dpr, clip: run.clip, roiCenter: run.roiCenter, contactLocal: run.contactLocal,
    target: run.target, contact: run.contact, stateBefore: run.before,
    baselineHeat: baseROI, ranking: ranked,
    peak: { name: top.name, rel: top.rel, full: hasFull ? rel(fullFile) : null, heat: top.heat, delta: top.delta, state: top.state, core, particles: parts },
    emits: run.evs.filter((e) => e.n === "shockwave").slice(0, 6),
    consoleErrors: run.errs.length, errorList: run.errs.slice(0, 5),
  };
  writeFileSync(resolve(OUT, "peak.json"), JSON.stringify(res, null, 2));
  console.log(`[peak:${TAG}] frames=${run.frames.length} baseHeat=${baseROI.heat} peak=${top.name} Δ=${top.delta} (heat ${top.heat}) fx=${JSON.stringify(top.state.fx)} errors=${run.errs.length}`);
  console.log(`  ΔV_core=${core.dV_core} (核V=${core.coreMeanV} / 脚下本帧V=${core.localMedV} ${core.localPx}px) ΔV_core_road=${core.dV_core_road} (命中前跑道V=${core.roadMedV} ${core.roadPx}px) 暖像素=${core.warmPx}/${core.n} (${(core.warmFrac * 100).toFixed(1)}%) 核内暖色相=${core.coreHueWarmWeighted}° 核均S=${core.coreMeanSat}`);
  console.log(`  环: ${core.ring ? `r=${core.ring.rPx}px 环带V=${core.ring.bandV} 内${core.ring.innerV} 外${core.ring.outerV} ΔV_in=${core.ring.dV_in} ΔV_out=${core.ring.dV_out} |ΔV|=${core.ring.dV} 5%分位=${core.ring.bandVp5}` : "未检出"}`);
  for (const [n, f2] of Object.entries(parts.diff || {})) {
    if (!f2.total) continue;
    console.log(`  差分/${n.padEnd(6)} 1-2px:${f2["1-2"].n} 3-11px:${f2["3-11"].n} 12-30px:${f2["12-30"].n} ≥31px:${f2["31+"].n} 总块${f2.total} 总px${f2["1-2"].px + f2["3-11"].px + f2["12-30"].px + f2["31+"].px}`);
  }
  process.exit(run.errs.length === 0 ? 0 : 1);
}
main().catch((e) => { console.error("[peak] FATAL:", String(e && e.stack || e).slice(0, 1600)); process.exit(2); });
