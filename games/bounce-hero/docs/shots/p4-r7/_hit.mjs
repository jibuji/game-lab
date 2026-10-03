#!/usr/bin/env node
// P4-R7 · 固定种子回归（真实对局 · **1× 原速** · 命中即冻 · 逐帧读数（靶子①②③ 的主证据）
//
// 为什么不用慢放连拍当主证据（P4-R5 实测出来的坑，务必记住）：
//   慢放 ts=0.05 时，球的拖尾 `TRAIL`（fx.trail 吃的是 **未缩放** 的 dt，R3 §4.1 已知）按 50/s 的
//   速率狂喷，而粒子寿命在慢放里被拉长 20 倍 ⇒ **alpha 池被拖尾灌满 418/420，
//   命中自己的 alpha 粒子（spark/shard/dust/heat）几帧内全被挤掉**。
//   于是慢放帧上量到的「没有暖核」有一部分是**取证方式的假象**。
//   （fxdump.json 的实测：alpha 池 = soft-disc 418 颗 + smoke-puff 2 颗，没有一颗是命中特效。）
//
// 本工具的做法：**1× 原速跑真实对局**，在 `shockwave` emit 的第一时间把 `ctx.hitUntil` 顶到未来、
// 用页面内 setInterval 每 10ms 重挂（hitstop 处理器会把它夹回 120ms，一次性设置无效）。
// 于是 ctx.timeScale() 恒 0、fx.step(0)，粒子停在撞击那一刻 —— **正是玩家看到的那一帧**，
// 而且时序是真的（没有慢放带来的拖尾灌池）。之后用 __fx.step(dt) 手动推进到 1/2/3 帧后各拍一张。
// 拖尾在冻结前已经跑过，量到的是**真实对局真实时序**下的核心/环/粒子。
//
// 产出：
//   hit/<tag>/pre-NN.png   命中前的同 ROI 帧（地板参照 + 静态布景基线）
//   hit/<tag>/a000.png     冻结瞬间（age≈0）
//   hit/<tag>/a016/a032/a048.png  再推进 1/2/3 帧（16ms/帧 @60fps）
//   hit/<tag>/hit.json     每一档的 ΔV_core / 暖像素 / ΔV_ring / 粒子分档 + fxdump + 控制台错误
import { mkdirSync, writeFileSync, readFileSync } from "node:fs";
import { dirname, resolve, relative } from "node:path";
import { fileURLToPath } from "node:url";
import { openSession, sleep, decodePng } from "./_lib.mjs";
import { measureCore, particleBands, heat } from "./_meas.mjs";

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(HERE, "../../..");
const URL = "http://localhost:5173/";
const TAG = process.argv[2] || "x";
const OUT = resolve(HERE, "hit", TAG);

const VW = +(process.env.P4_VW || 1600), VH = +(process.env.P4_VH || 900), DSF = +(process.env.P4_DSF || 1);
const VIEWS = process.env.P4_VIEWS ? process.env.P4_VIEWS.split(",").map((s) => s.split("x").map(Number))
  : [[VW, VH, DSF]];
const ROI_W = 320, ROI_H = 240;
const SCEN = process.env.P4_SCEN || "lvl20";
const SCENARIOS = {
  lvl1: { level: 1, wave: 1, power: 0, aimCombo: 0, kills: 0 },
  lvl20: { level: 20, wave: 9, power: 0, aimCombo: 2, kills: 0 },
  lvl20p: { level: 20, wave: 9, power: 40, aimCombo: 2, kills: 1 },
};
const HIDE_NUM = process.env.P4_HIDENUM === "1";
// P4_NOFLASH=1：掐掉**打在物体上的** `flash`（damage()/kill() 给怪物的那 0.05s 全白剪影、暴击数字白闪）。
// 为什么需要：怪物剪影 0.84m ≈ 55px，正好盖住 20px 核心窗和 12~30px 的「脚下」环带 ——
// 而它是 3 帧的事，量任何与「接触点」有关的读数都会被它污染。
// **这一趟是「只看冲击特效本身」的口径**，另一趟不掐（默认）的才是玩家看到的那一帧，两趟分别报。
// 注意 screenFlash 一直在掐（否则整幅染色），所以这里掐的只有逐物体剪影。
const NOFLASH = process.env.P4_NOFLASH === "1";
const SEED = process.env.P4_SEED ? +process.env.P4_SEED : 0;
const STEPS = (process.env.P4_STEPS || "0,16,32,48,80").split(",").map((x) => +x / 1000);
const rel = (p) => relative(ROOT, p).replaceAll("\\", "/");

async function once(V) {
  const [VW, VH, DSF] = V;
  const s = await openSession(URL);
  try {
    await s.bws.send("Emulation.setDeviceMetricsOverride", { width: VW, height: VH, deviceScaleFactor: DSF, mobile: false }, s.sid).catch(() => {});
    await s.waitFor("!!(window.__bh && window.__bh.ready)", 30000);
    await sleep(700);
    const ev = async (expr, tries = 3) => {
      for (let k = 0; k < tries; k++) {
        try { return await s.evalJson(expr); }
        catch (e) {
          const m = String(e && e.message || e);
          if (!/__bh is not defined|Cannot read|page gone|WebSocket|target/i.test(m) || k === tries - 1) throw e;
          await s.waitFor("!!(window.__bh && window.__bh.ready)", 30000).catch(() => {});
          await sleep(500);
        }
      }
      return null;
    };
    const SC = SCENARIOS[SCEN] || SCENARIOS.lvl20;
    // P4_SEED：**从这一刻**接管 Math.random 与 ctx.random（mulberry32）——
    // 「逐比特可复现」的来源。此前 P4-R4 的做法是**合成 bench**（手动在固定世界点发 SPARK+POP，
    // 没有球、没有怪、没有拖尾），它的结论代替不了真实帧的结论（P4-R5 的暖核就是这么丢的）。
    // 这一版把可复现性搬到**真实对局**上：同一种子 ⇒ 同一盘面、同一发、同一接触点。
    if (SEED) await ev(`(() => { let s = ${SEED} >>> 0; const m = () => { s |= 0; s = s + 0x6D2B79F5 | 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; Math.random = m; if (__bh.ctx.random) __bh.ctx.random = m; return 1; })()`);
    await ev(`__bh.startLevel(${SC.level})`);
    if (SC.power) await ev(`(() => { const S = __bh.ctx.self.state; S.skills = Object.assign({}, S.skills, { power: ${SC.power} }); return 1; })()`);
    if (SC.level >= 20) await ev(`(() => { const S = __bh.ctx.self.state; S.skills = Object.assign({}, S.skills, { multi: 6 }); return 1; })()`);
    await ev("__bh.setSpeed(1)");
    await ev(`__bh.forceWave(${SC.wave})`);
    await sleep(1400);
    if (HIDE_NUM) await ev(`(() => { const c = __bh.ctx; setInterval(() => { for (const o of c.objects.values()) if (o.tags && o.tags.indexOf("num") >= 0) o.visible = false; }, 16); return 1; })()`);
    // 冻结器 + 事件钩子（一定要在 startLevel 之前注入 RNG/钩子？这里不需要固定种子，只记位置）
    await ev(`(() => {
      const c = __bh.ctx;
      window.__hit = { frozen: 0, cp: null, at: 0 };
      const orig = c.emit.bind(c);
      c.emit = (n, p) => {
        if (n === 'shockwave' && p && p.position) {
          const q = p.position;
          if (!window.__hit.frozen && q.y < 1.0) {        // y<1.0 过滤掉枪口/出生位置的那一发
            window.__hit.frozen = 1; window.__hit.cp = { x: q.x, y: q.y, z: q.z }; window.__hit.at = performance.now();
            c.hitUntil = performance.now() + 500;
            if (!window.__hit.timer) window.__hit.timer = setInterval(() => {
              c.hitUntil = performance.now() + 400;
              // **关键**：冻住之后必须掐掉球的拖尾。
              // fx.trail 吃的是**未缩放**的 dt（R3 §4.1 已知），冻结期间它照旧按 50/s 喷，
              // 而 fx.step(0) 让粒子永远不过期 —— 抓图那几秒墙钟就能把 alpha 池灌到 420/420、
              // add 池灌到 620/620，命中自己的粒子**全被挤掉**（实测 fxdump：全是 age 0 的拖尾）。
              // 不掐的话量到的「没有暖核」是取证方式的假象，不是游戏真的没有。
              if (window.__fx && window.__fx.trail) window.__fx.trail = () => {};
            }, 10);
          }
        }
        ${NOFLASH ? "if (n === 'flash' && p && p.target) return undefined;   // P4_NOFLASH=1：掐掉逐物体白剪影" : ""}
        return orig(n, p);
      };
      return 1;
    })()`);

    for (let g = 0; g < 3000; g++) {
      const st = await ev("(() => { const s = __bh.state(); return { phase: s.phase, combo: s.combo, kills: s.kills, flying: s.flyingBalls }; })()");
      if (st.phase === "aim" && st.combo >= SC.aimCombo && st.kills >= SC.kills) break;
      if (st.phase === "cards") { await ev("__bh.pickCard(0)"); await sleep(100); continue; }
      if (st.phase === "aim") { await ev("__bh.demoStep()"); await sleep(60); continue; }
      await sleep(40);
    }
    const tgt = await ev("__bh.target()");
    if (!tgt) throw new Error("no target");
    const sc = await ev(`(() => { const s = __bh.worldToScreen({x:${tgt.x}, y:0.9, z:${tgt.z}}); return {u:s.u, v:s.v, w:innerWidth, h:innerHeight}; })()`);
    const cx = Math.round(sc.u * sc.w), cy = Math.round(sc.v * sc.h);
    const rx = Math.max(0, Math.min(sc.w - ROI_W, cx - ROI_W / 2)), ry = Math.max(0, Math.min(sc.h - ROI_H, cy - ROI_H / 2));
    const clip = { x: rx, y: ry, width: ROI_W, height: ROI_H, scale: 1 };
    console.log(`[hit:${TAG}] target=(${tgt.x},${tgt.z}) clip=${JSON.stringify(clip)}`);

    await ev(`__bh.aimTo({x:${tgt.x},z:${tgt.z}})`);
    // 命中前抓一张同 ROI 的「地板」参照帧
    await ev("__bh.ctx.emit('fx', { position: { x: 1e6, y: -999, z: 1e6 }, script: 'fx' })");   // no-op，占位防止脚本缓存
    const fPre = resolve(OUT, "pre-00.png");
    await s.grab(fPre, clip);
    await ev("__bh.fire()");

    let st = null, lastMs = -1;
    for (let i = 0; i < 4000; i++) {
      // null-safe：并行 agent 存文件会整页 reload，window.__hit 会连同注入一起消失。
      // 这里不能抛（会把整轮作废），但要**认出来**并立刻判废重来 —— reload 之后盘面也重建了，
      // 拿旧截图接着量就是伪造证据（R3 §14 纪律）。
      st = await ev("(() => { const h = window.__hit; return { f: !!(h && h.frozen), cp: h ? h.cp : null, ms: Math.round(performance.now()) }; })()");
      if (st.ms < lastMs) throw new Error("RELOAD mid-capture");
      lastMs = st.ms;
      if (st.f) break;
      await sleep(20);
    }
    if (!st || !st.f) throw new Error("no hit within 80s");
    const ts0 = await ev("+__bh.ctx.timeScale().toFixed(3)");
    if (ts0 !== 0) throw new Error("freeze did not hold: ts=" + ts0);
    const cp = st.cp;
    const q = await ev(`(() => { const s = __bh.worldToScreen({x:${cp.x}, y:${cp.y}, z:${cp.z}}); return { u:s.u, v:s.v, w:innerWidth, h:innerHeight }; })()`);
    const cpx = Math.round(q.u * q.w) - clip.x, cpy = Math.round(q.v * q.h) - clip.y;
    // ---- P4-R7 闸门②：接触点必须**落在 ROI 里**（R6 §1.6 坑 3 的加强版）----
    // clip 是**开火前**按目标投影算的，而接触点是**命中后**的真实位置；两者可以差很远。
    // 手机档实测：clip 被夹到 (70,73)，而接触点在 ROI 外 ⇒ 抓到的是一片静止背景，
    // 于是「5 个年龄档 heat 完全相同 / 暖像素 0」。这种帧一律判废。
    if (cpx < 24 || cpy < 24 || cpx > clip.width - 24 || cpy > clip.height - 24) {
      throw new Error(`contact outside ROI: local=(${cpx},${cpy}) clip=${JSON.stringify(clip)}`);
    }
    await sleep(260);   // 让浏览器把 svg 贴图上墨、让冻结稳定

    const shots = [];
    let prev = 0;
    for (let k = 0; k < STEPS.length; k++) {
      const d = +(STEPS[k] - prev).toFixed(4);
      if (d > 0) await ev(`(() => { for (let i=0;i<${Math.round(d / 0.004)};i++) window.__fx.step(0.004); return 1; })()`);
      prev = STEPS[k];
      const nm = `a${String(Math.round(STEPS[k] * 1000)).padStart(3, "0")}.png`;
      const f = resolve(OUT, nm);
      await s.grab(f, clip);
      const dump = await ev("(() => (window.__fx && __fx.dump) ? __fx.dump() : null)()").catch(() => null);
      const pr = await ev("(() => (window.__fx ? __fx.probe() : null))()").catch(() => null);
      shots.push({ age: STEPS[k], name: nm, rel: rel(f), buf: readFileSync(f), dump, probe: pr });
    }
    const errs = await ev("__bh.errors()");
    // ---- P4-R7 有效性闸门 ----
    // 实测踩到的：手机档跑到「5 个年龄档 heat 完全相同（10956）」+ 暖像素 0/400 + 色相 211°
    //   —— 抓到的是一帧**静止的空画面**。根因是 clip 按**开火前**的目标投影算，而接触点是**命中后**的真实位置，
    //   两者可以差很远（手机档 clip 被夹到 (70,73)，接触点在 ROI 外）⇒ 上面那道「接触点必须在 ROI 里」才是根因闸门。
    // 下面两条只**记录**不判废：活体粒子 12 颗是合法帧（一发打空/ volley 尾段），拿它当硬闸门会误杀好数据。
    const popTotal = shots[0]?.dump?.popTotal ?? 0;
    const first = shots[0]?.buf, last = shots[shots.length - 1]?.buf;
    let differs = false;
    if (first && last && first.length === last.length) {
      for (let i = 0; i < first.length && !differs; i += 997) if (first[i] !== last[i]) differs = true;
    }
    const state = await ev("(() => { const g = __bh.state(); return { combo: g.combo, kills: g.kills, dmg: g.dmg, coins: g.coins, phase: g.phase }; })()");
    return { shots, pre: readFileSync(fPre), clip, contact: cp, contactLocal: [cpx, cpy], errs, state, target: tgt, scen: SC, hideNum: HIDE_NUM, noflash: NOFLASH, seed: SEED, viewport: [VW, VH], popTotal, roiAnimates: differs };
  } finally {
    await s.close().catch(() => {});
  }
}

async function main() {
  mkdirSync(OUT, { recursive: true });
  const all = [];
  let anyBad = false;
  for (const V of VIEWS) {
    const key = `${V[0]}x${V[1]}x${V[2]}`;
    let run = null, last = "";
    for (let a = 1; a <= 10; a++) {
      try { run = await once(V); break; }
      catch (e) { last = String(e && e.message || e); console.error(`[hit:${TAG}/${key}] attempt ${a}: ${last.slice(0, 200)}`); await sleep(1200); }
    }
    if (!run) { console.error(`[hit:${TAG}/${key}] FATAL ${last}`); anyBad = true; continue; }
    const base = decodePng(run.pre);
    // clip 的 x/y/width/height 是 **CSS px**，而 dsf=2 时截图 PNG 是它的两倍。
    // 读数坐标必须换算到**图上像素**，否则手机档整份读数都会错位（实测：暖像素恒 0、ΔV 恒 ±0.01）。
    const k = base.w / run.clip.width;
    const cc = run.contactLocal.map((q) => Math.round(q * k));
    const res = {
      note: `P4-R5 主读数。**1× 原速**真实对局（非慢放！慢放会把球拖尾灌满 alpha 池、挤掉命中自己的 alpha 粒子，见 fxdump）。
命中瞬间在 shockwave emit 里把 ctx.hitUntil 顶到未来并每 10ms 重挂 ⇒ timeScale()≡0、fx.step(0)，
粒子停在撞击那一刻（玩家看到的那一帧），然后 __fx.step 手动推进到各档毫秒（60fps 的 1/2/3…帧）各拍一张。
核心窗口 = 以**真实接触点**为心 20x20 图上像素，芯像素 V>=0.60（与盲评同判据）；
dV_core = 核的平均 V 减去**本帧**脚下 1.2~3.0 核半径环带的 V 中位（scorch 暗池作用在这一圈上）；
dV_core_road = 减去**命中前基线帧**里同一圈的浅蓝跑道地砖中位（盲评的字面口径，V 封顶 1.0 ⇒ 上限 0.08）。
ΔV_ring = 径向剖面（核半径以外、rad 的 90% 以内）里最陡的亮局部峰所在半径，其环带中位 V 与紧邻外侧中位 V 之差。`,
      tag: TAG, view: key, scen: run.scen, hideNum: run.hideNum, noflash: run.noflash, seed: run.seed, viewport: run.viewport, clip: run.clip,
      target: run.target, contact: run.contact, contactLocalCss: run.contactLocal, contactLocal: cc, roiScale: +k.toFixed(3), stateAtHit: run.state, popTotalAtHit: run.popTotal, roiAnimates: run.roiAnimates,
      frames: run.shots.map((sh) => {
        const img = decodePng(sh.buf);
        const core = measureCore(img, cc[0], cc[1], 20, 120, base);
        return { age: sh.age, name: sh.name, rel: sh.rel, heat: heat(img).heat, probe: sh.probe, dump: sh.dump, core, particles: particleBands(img, cc[0], cc[1], 300, 220, base, 24) };
      }),
      consoleErrors: run.errs.length, errorList: run.errs.slice(0, 5),
    };
    writeFileSync(resolve(OUT, `hit-${key}.json`), JSON.stringify(res, null, 2));
    if (res.consoleErrors) anyBad = true;
    console.log(`\n[hit:${TAG}] ===== ${key} =====`);
    for (const f of res.frames) {
      const c = f.core, r = c.ring;
      console.log(` age=${(f.age * 1000).toFixed(0)}ms heat=${f.heat} ΔV_core=${c.dV_core}(核V=${c.coreMeanV} 脚下V=${c.localMedV}) ΔV_core_road=${c.dV_core_road}(跑道V=${c.roadMedV}) 暖像素=${c.warmPx}/${c.n}(${(c.warmFrac * 100).toFixed(1)}%) 核内暖色相=${c.coreHueWarmWeighted}° 核均S=${c.coreMeanSat}`);
      console.log(`   环: ${r ? `r=${r.rPx}px 环带V=${r.bandV} 内${r.innerV} 外${r.outerV} ΔV_in=${r.dV_in} ΔV_out=${r.dV_out} |ΔV|=${r.dV}` : "未检出"}`);
      for (const [n, f2] of Object.entries(f.particles.diff || {})) {
        if (!f2.total) continue;
        console.log(`   差分/${n.padEnd(6)} 1-2px:${f2["1-2"].n} 3-11px:${f2["3-11"].n} 12-30px:${f2["12-30"].n} ≥31px:${f2["31+"].n} 总块${f2.total} 总px${f2["1-2"].px + f2["3-11"].px + f2["12-30"].px + f2["31+"].px}`);
      }
    }
    console.log(` errors=${run.errs.length}`);
    all.push(res);
  }
  writeFileSync(resolve(OUT, `hit-${TAG}.json`), JSON.stringify({ tag: TAG, views: all }, null, 2));
  process.exit(anyBad ? 1 : 0);
}
main().catch((e) => { console.error("[hit] FATAL:", String(e && e.stack || e).slice(0, 1600)); process.exit(2); });
