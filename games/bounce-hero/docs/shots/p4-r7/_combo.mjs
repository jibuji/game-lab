#!/usr/bin/env node
// P4-R7 · 靶子① 取证：连击读数（DOM 读数 vs 3D 世界角标）
//
// 要回答的三个问题（三画幅各答一遍）：
//   Q1 DOM 连击读数**有没有被右屏边裁掉**？ —— 量它的每个子节点 getBoundingClientRect()，
//      与 innerWidth/innerHeight 求交，看溢出量。
//   Q2 屏上有几个连击读数？ —— 一边数 DOM 节点（#hud 里 id^="combo-" 的），
//      一边数 3D 世界对象（ctx.objects 里 tags 含 "cbo" 的），并把 3D 那个的投影框也列出来。
//   Q3 DOM 版可访问吗？ —— 记 aria/role/tabIndex 之类（P9-R8 把菜单做成真 <button> 之后，
//      「可访问」是留 DOM 版的一条硬理由，日志要引它就不能只是口说）。
//
// 跑法： node docs/shots/p4-r7/_combo.mjs <tag> [desktop|laptop|phone|...]
import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, resolve, relative } from "node:path";
import { fileURLToPath } from "node:url";
import { openSession, sleep, decodePng } from "./_lib.mjs";

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(HERE, "../../..");
const URL = "http://localhost:5173/";
const TAG = process.argv[2] || "x";
const OUT = resolve(HERE, "combo", TAG);
const SEED = process.env.P4_SEED ? +process.env.P4_SEED : 0;

const VIEWS = {
  desktop: [2208, 968, 1],
  laptop: [2241, 1115, 1],
  phone: [390, 844, 2],
};
const only = process.argv.slice(3);
const KEYS = only.length ? only : Object.keys(VIEWS);
const rel = (p) => relative(ROOT, p).replaceAll("\\", "/");

// ---- 页面里量连击读数的那一段（DOM 侧 + 3D 侧一次问完） ----------------------------
const PROBE = `(() => {
  const out = { w: innerWidth, h: innerHeight, dpr: devicePixelRatio, cssVarRail: getComputedStyle(document.documentElement).getPropertyValue("--spawn-chrome-reservation-right-inset") };
  // --- DOM 侧：连击读数是 #hud 里 id^=combo- 的那一坨
  const inner = document.querySelector('#hud div[id^="combo-"]');
  out.dom = { found: !!inner };
  if (inner) {
    const outer = inner.parentElement;
    const pack = (el) => {
      const r = el.getBoundingClientRect();
      const cs = getComputedStyle(el);
      return {
        tag: el.tagName, id: el.id || null, text: (el.textContent || "").trim().slice(0, 12),
        rect: [+r.x.toFixed(2), +r.y.toFixed(2), +r.width.toFixed(2), +r.height.toFixed(2)],
        right: +(r.right).toFixed(2), bottom: +(r.bottom).toFixed(2),
        overflowRightPx: +(r.right - innerWidth).toFixed(2),
        overflowBottomPx: +(r.bottom - innerHeight).toFixed(2),
        overflowLeftPx: +(-r.left).toFixed(2), overflowTopPx: +(-r.top).toFixed(2),
        clippedRight: Math.max(0, r.right - innerWidth), clippedBottom: Math.max(0, r.bottom - innerHeight),
        clippedLeft: Math.max(0, -r.left), clippedTop: Math.max(0, -r.top),
        fontSize: cs.fontSize, transform: cs.transform, zIndex: cs.zIndex, display: cs.display, opacity: cs.opacity,
        role: el.getAttribute("role"), ariaLive: el.getAttribute("aria-live"),
        ariaLabel: el.getAttribute("aria-label"), tabIndex: el.getAttribute("tabindex"),
        el: el.tagName,
      };
    };
    out.dom.outer = pack(outer);
    out.dom.inner = pack(inner);
    out.dom.children = [...inner.children].map(pack);
    // 整块（outer 的 border box，含被 rotate/scale 转出去的部分）的最大越界。
    // **必须取「整棵子树的并集 bbox」而不是 outer 自己的 rect**：外层盒没有被 transform，
    // 真正被切的是里面那个 rotate(-8deg)+kick 动画的子块。
    const paint = (root) => {
      const b = { l: Infinity, t: Infinity, r: -Infinity, btm: -Infinity };
      for (const el of [root, ...root.querySelectorAll("*")]) {
        const r = el.getBoundingClientRect();
        if (!r.width && !r.height) continue;
        b.l = Math.min(b.l, r.left); b.t = Math.min(b.t, r.top);
        b.r = Math.max(b.r, r.right); b.btm = Math.max(b.btm, r.bottom);
      }
      return b;
    };
    const pb = paint(outer);
    out.dom.paintRect = [+pb.l.toFixed(2), +pb.t.toFixed(2), +(pb.r - pb.l).toFixed(2), +(pb.btm - pb.t).toFixed(2)];
    const clipOf = (b) => ({
      right: +Math.max(0, b.r - innerWidth).toFixed(2),
      left: +Math.max(0, -b.l).toFixed(2),
      top: +Math.max(0, -b.t).toFixed(2),
      bottom: +Math.max(0, b.btm - innerHeight).toFixed(2),
    });
    out.dom.blockClippedPx = clipOf(pb);
    const or = outer.getBoundingClientRect();
    out.dom.blockRect = [+or.x.toFixed(2), +or.y.toFixed(2), +or.width.toFixed(2), +or.height.toFixed(2)];
    // ---- 最坏情况：把 kick 动画用 WAAPI **钉在每一帧**上量，而不是碰运气撞上那一拍 ----
    // @keyframes kick 是 0.2s，峰值在 0%（scale(1.8) rotate(-14deg)），随机抓帧很容易只抓到
    // 已经弹回去的帧 —— R6 就是这么记下「被右屏边裁掉一截」的。钉帧量到的才是真最坏值。
    out.dom.sweep = [];
    let anims = [];
    try { anims = (inner.getAnimations ? inner.getAnimations() : []).filter((a) => a.animationName === "kick" || a.id === undefined ? true : true); } catch (e) { out.dom.animErr = String(e && e.message || e); }
    const playable = anims.filter((a) => { try { a.pause(); return true; } catch { return false; } });
    if (playable.length) {
      for (const t of [0, 50, 100, 150, 199, 200]) {
        for (const a of playable) { try { a.currentTime = t; } catch {} }
        void document.body.offsetHeight;              // 强制样式重算，让动画帧真的落到计算样式上
        out.dom.sweep.push({ t, clipped: clipOf(paint(outer)), paintRect: paint(outer) });
      }
      for (const a of playable) { try { a.currentTime = 200; a.play(); } catch {} }
      void document.body.offsetHeight;
    }
    out.dom.animCount = anims.length;
    // 整个动画里最糟的一次
    const all = [out.dom.blockClippedPx, ...out.dom.sweep.map((s) => s.clipped)];
    out.dom.worstClippedPx = all.reduce((m, c) => ({
      right: Math.max(m.right, c.right), left: Math.max(m.left, c.left),
      top: Math.max(m.top, c.top), bottom: Math.max(m.bottom, c.bottom),
    }), { right: 0, left: 0, top: 0, bottom: 0 });
    // ---- 同帧 A/B：把锚点拨回**改前**的样子（= 现在的锚点再往右挪 cKick px）----
    // 这样「改前被裁 / 改后不裁」是在**同一帧、同一动画、同一字号**上量的，
    // 而不是拿两次不同的对局比（那是 R6 §4 记的「没固定种子就没法归因」的病）。
    const comboTxt = parseInt((inner.textContent || "").trim(), 10);
    if (Number.isFinite(comboTxt)) {
      const cfs = Math.min(80, 50 + comboTxt * 0.8);
      const cW = 0.875 * cfs * String(comboTxt).length, cH = 0.9 * cfs + 28;
      const cKick = Math.ceil((1.8 * (cW * Math.cos(14 * Math.PI / 180) + cH * Math.sin(14 * Math.PI / 180)) - cW) / 2) + 9;
      out.dom.cKick = cKick; out.dom.combo = comboTxt;
      for (const a of playable) { try { a.pause(); } catch {} }   // 必须重新 pause：上一轮结尾 play() 过，播放中的动画不吃同步 currentTime
      // 改前的锚点 = 现在的锚点再往右挪 cKick px。内联 right 里已经含了 +cKick，
      // 所以这里要把**计算后的 right 减掉 cKick**（加 margin-right 是反方向，会再往左推）。
      const curRight = parseFloat(getComputedStyle(outer).right);
      const preRight = Number.isFinite(curRight) ? curRight - cKick : NaN;
      outer.style.right = preRight + "px";
      void document.body.offsetHeight;
      const pre = { sweep: [], curRightPx: curRight, preRightPx: preRight };
      for (const t of [0, 50, 100, 150, 199, 200]) {
        for (const a of playable) { try { a.currentTime = t; } catch {} }
        void document.body.offsetHeight;
        const pb2 = paint(outer);
        pre.sweep.push({ t, connected: outer.isConnected, rightPx: parseFloat(getComputedStyle(outer).right), paintRect: [+pb2.l.toFixed(2), +pb2.t.toFixed(2), +(pb2.r - pb2.l).toFixed(2), +(pb2.btm - pb2.t).toFixed(2)], clipped: clipOf(pb2) });
      }
      pre.worst = pre.sweep.map((s) => s.clipped).reduce((m, c) => ({
        right: Math.max(m.right, c.right), left: Math.max(m.left, c.left),
        top: Math.max(m.top, c.top), bottom: Math.max(m.bottom, c.bottom),
      }), { right: 0, left: 0, top: 0, bottom: 0 });
      outer.style.right = "";
      for (const a of playable) { try { a.currentTime = 200; a.play(); } catch {} }
      void document.body.offsetHeight;
      out.dom.preFix = pre;
    }
  }
  // --- 3D 侧：世界里带 cbo 标签的对象（连击世界角标）
  const cbo = [];
  try {
    for (const o of __bh.ctx.objects.values()) {
      if (!o.tags || o.tags.indexOf("cbo") < 0) continue;
      cbo.push({ id: o.id, visible: o.visible !== false, feet: o.feetPosition, state: o.state, vector: !!o.vector });
    }
  } catch (e) { out.cboErr = String(e && e.message || e); }
  out.cbo = cbo;
  out.cboCount = cbo.length;
  // --- 屏上**可见**的连击读数个数（两个来源加起来）
  out.readoutsOnScreen = (inner ? 1 : 0) + cbo.filter((c) => c.visible).length;
  return out;
})()`;

async function once(V) {
  const s = await openSession(URL);
  try {
    await s.bws.send("Emulation.setDeviceMetricsOverride", { width: V[0], height: V[1], deviceScaleFactor: V[2], mobile: false }, s.sid).catch(() => {});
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
    if (SEED) await ev(`(() => { let s = ${SEED} >>> 0; const m = () => { s |= 0; s = s + 0x6D2B79F5 | 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; Math.random = m; if (__bh.ctx.random) __bh.ctx.random = m; return 1; })()`);
    await ev("__bh.startLevel(20)");
    await ev(`(() => { const S = __bh.ctx.self.state; S.skills = Object.assign({}, S.skills, { multi: 6 }); return 1; })()`);
    await ev("__bh.setSpeed(1)");
    await ev("__bh.forceWave(9)");
    await sleep(1500);
    // 打到 combo>=4（连击读数的最低可见档是 >=2；4 让数字块够大，裁切最容易被量出来）
    // **只在 phase==="fire" || "step" 时量**：DOM 连击读数就是这两个相位才渲的
    // （ui.js:873 `if ((s.combo ?? 0) >= 2 && (phase === "fire" || phase === "step"))`），
    // aim 相位它根本不在 DOM 里 —— 拿 aim 相位去量会得到「读数不存在」这种假阴性。
    let probe = null;
    for (let g = 0; g < 4000 && !probe; g++) {
      const st = await ev("(() => { const s = __bh.state(); return { phase: s.phase, combo: s.combo }; })()");
      if (st.combo >= 4 && (st.phase === "fire" || st.phase === "step")) {
        const p = await ev(PROBE);
        if (p && p.dom && p.dom.found) { probe = p; break; }
        // 没量到 DOM（可能正好在两次 HUD 重写之间）—— 再等一拍
        await sleep(60);
        const p2 = await ev(PROBE);
        if (p2 && p2.dom && p2.dom.found) { probe = p2; break; }
      }
      if (st.phase === "cards") { await ev("__bh.pickCard(0)"); await sleep(100); continue; }
      if (st.phase === "aim") {
        const t = await ev("__bh.target()");
        if (t) { await ev(`__bh.aimTo({x:${t.x},z:${t.z}})`).catch(() => {}); await ev("__bh.fire()").catch(() => {}); }
        await sleep(70);
        continue;
      }
      await sleep(30);
    }
    if (!probe) throw new Error("combo DOM readout never observed (combo>=4, phase fire/step)");
    // 再等一拍重复量一次，确认不是「正好在动画中途」
    await sleep(650);
    const probe2 = await ev(PROBE);
    const shot = resolve(OUT, "full.png");
    const n = await s.grab(shot);
    const errs = await ev("__bh.errors()");
    return { probe, probe2, shot, size: n, errs };
  } finally { await s.close().catch(() => {}); }
}

async function main() {
  mkdirSync(OUT, { recursive: true });
  const all = []; let anyBad = false;
  for (const key of KEYS) {
    const V = VIEWS[key];
    if (!V) { console.error(`[combo:${TAG}] unknown view ${key}`); anyBad = true; continue; }
    let run = null, last = "";
    for (let a = 1; a <= 5; a++) {
      try { run = await once(V); break; }
      catch (e) { last = String(e && e.message || e); console.error(`[combo:${TAG}/${key}] attempt ${a}: ${last.slice(0, 200)}`); await sleep(1200); }
    }
    if (!run) { console.error(`[combo:${TAG}/${key}] FATAL ${last}`); anyBad = true; continue; }
    const p = run.probe, p2 = run.probe2;
    const bp = (q) => (q && q.dom ? (q.dom.worstClippedPx || q.dom.blockClippedPx) : { right: null, left: null, top: null, bottom: null });
    const verdict = {
      domFound: !!(p.dom && p.dom.found),
      // 「完整可见」= 整块绘制 bbox（**含 kick 动画最坏那一帧**）不越任何一个屏边
      domFullyVisible: p.dom ? (bp(p).right === 0 && bp(p).left === 0 && bp(p).top === 0 && bp(p).bottom === 0) : false,
      clippedPx: bp(p),
      animFramesSwept: p.dom ? (p.dom.sweep || []).length : 0,
      cboCount: p.cboCount,
      readoutsOnScreen: p.readoutsOnScreen,
      stable: p.dom && p2 && p2.dom ? JSON.stringify(bp(p)) === JSON.stringify(bp(p2)) : false,
    };
    verdict.pass = verdict.domFound && verdict.domFullyVisible && verdict.readoutsOnScreen === 1;
    const res = { tag: TAG, view: key, viewport: V, seed: SEED, verdict, probe: p, probe2: p2, shot: rel(run.shot), consoleErrors: run.errs.length, errorList: run.errs.slice(0, 5) };
    writeFileSync(resolve(OUT, `combo-${key}.json`), JSON.stringify(res, null, 2));
    if (res.consoleErrors) anyBad = true;
    console.log(`[combo:${TAG}] ${key} ${V.join("x")}  dom=${verdict.domFound}  越界=${JSON.stringify(verdict.clippedPx)}  3D角标数=${verdict.cboCount}  屏上读数=${verdict.readoutsOnScreen}  动画帧扫=${verdict.animFramesSwept}  ${verdict.pass ? "PASS" : "FAIL"}  errors=${res.consoleErrors}`);
    if (p.dom) console.log(`   outer rect=${JSON.stringify(p.dom.blockRect)}  数字块=${JSON.stringify(p.dom.children[0] ? p.dom.children[0].rect : null)} font=${p.dom.children[0] ? p.dom.children[0].fontSize : "?"}  rail="${p.cssVarRail}"`);
    if (p.dom && p.dom.preFix) console.log(`   同帧A/B: 改前最坏越界=${JSON.stringify(p.dom.preFix.worst)}  改后=${JSON.stringify(bp(p))}  cKick=${p.dom.cKick}px combo=${p.dom.combo}`);
    all.push(res);
  }
  writeFileSync(resolve(OUT, `combo-${TAG}.json`), JSON.stringify({ tag: TAG, views: all }, null, 2));
  const bad = all.filter((r) => !r.verdict.pass);
  if (bad.length) console.error(`[combo:${TAG}] ${bad.length}/${all.length} 画幅未通过`);
  process.exit(anyBad || bad.length ? 1 : 0);
}
main().catch((e) => { console.error("[combo] FATAL:", String(e && e.stack || e).slice(0, 1600)); process.exit(2); });
