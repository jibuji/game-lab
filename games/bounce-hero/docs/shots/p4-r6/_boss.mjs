#!/usr/bin/env node
// P4-R6 · 靶子③「boss 场景下 HP 胶囊相关的遮挡」复查（R5 §3.5 之后 R3/R5 都没做的那条）
//
// 拆成三件事分别问，每件都只回答「屏上到底有没有东西」：
//   ① **DOM 的 boss HP 条**（`ui.js` 的 `.bossbar`，z-index:12）：
//      它在不在？矩形多大？**正中心那个点上最顶层是谁**（elementFromPoint）？有没有更上层的东西压着它？
//   ② **世界里的 boss 血条标签 sprite**（`game.js spawnBoss()` 里 `tags:["bs"]` + `vector: labelSvg("boss",...)`）：
//      这是**世界对象**，材质的 depthTest 由 world.js 定（只有 tags 含 cbo 的才被我关掉），
//      所以它**可能**被 boss 自己的身体/街景挡住。用同帧 A/B 差分（藏/不藏）量它在屏上真实贡献的像素，
//      再用 depthTest 开/关各拍一张做反向对照。
//   ③ **三者的互相重叠**：DOM bossbar 的矩形 vs 世界标签的屏幕 bbox vs 连击角标的 bbox，有交集就是「同屏打架」。
import { mkdirSync, writeFileSync, readFileSync } from "node:fs";
import { dirname, resolve, relative } from "node:path";
import { fileURLToPath } from "node:url";
import { openSession, sleep, decodePng } from "./_lib.mjs";
import { diffImage } from "./_png.mjs";

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(HERE, "../../..");
const OUT = resolve(HERE, "boss");
const URL = "http://localhost:5173/";
const rel = (p) => relative(ROOT, p).replaceAll("\\", "/");
const TAG = process.argv[2] || "r6";
const VIEWS = {
  desktop: { w: 2208, h: 968, dsf: 1, mobile: false },
  laptop: { w: 2241, h: 1115, dsf: 1, mobile: false },
  phone: { w: 390, h: 844, dsf: 2, mobile: true },
};
const ONLY = process.argv[3];

const maxd = (A, B, i) => Math.max(Math.abs(A.data[i * A.ch] - B.data[i * B.ch]), Math.abs(A.data[i * A.ch + 1] - B.data[i * B.ch + 1]), Math.abs(A.data[i * A.ch + 2] - B.data[i * B.ch + 2]));

/** 掩膜 → 8 邻接连通块 → 逐块 bbox / 质心 */
function clusters(A, B, thr = 24) {
  const w = A.w, h = A.h, n = Math.min(w * h, B.w * B.h);
  const m = new Uint8Array(n);
  for (let i = 0; i < n; i++) if (maxd(A, B, i) >= thr) m[i] = 1;
  const seen = new Uint8Array(n), stack = [], out = [];
  for (let i = 0; i < n; i++) {
    if (!m[i] || seen[i]) continue;
    let px = 0, x0 = 1e9, y0 = 1e9, x1 = -1, y1 = -1, sx = 0, sy = 0;
    stack.length = 0; stack.push(i); seen[i] = 1;
    while (stack.length) {
      const j = stack.pop(), x = j % w, y = (j / w) | 0;
      px++; sx += x; sy += y;
      if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y;
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
        if (!dx && !dy) continue;
        const X = x + dx, Y = y + dy;
        if (X < 0 || Y < 0 || X >= w || Y >= h) continue;
        const k = Y * w + X;
        if (m[k] && !seen[k]) { seen[k] = 1; stack.push(k); }
      }
    }
    out.push({ px, bbox: [x0, y0, x1 - x0 + 1, y1 - y0 + 1], cx: Math.round(sx / px), cy: Math.round(sy / px) });
  }
  out.sort((a, b) => b.px - a.px);
  return { maskPx: m.reduce((a, b) => a + b, 0), clusters: out };
}

const DOM_PROBE = `(() => {
  const bar = document.querySelector("#hud .bossbar, .bossbar");
  const out = { found: !!bar };
  if (!bar) return out;
  const r = bar.getBoundingClientRect();
  const cs = getComputedStyle(bar);
  const cx = Math.round(r.left + r.width / 2), cy = Math.round(r.top + r.height / 2);
  const top = document.elementFromPoint(cx, cy);
  out.rect = [Math.round(r.left), Math.round(r.top), Math.round(r.width), Math.round(r.height)];
  out.zIndex = cs.zIndex; out.position = cs.position; out.opacity = cs.opacity; out.display = cs.display;
  out.text = (bar.textContent || "").trim().slice(0, 40);
    out.topAtCenter = top ? { tag: top.tagName, cls: String(top.className || "").slice(0, 40), isBarOrChild: bar.contains(top) } : null;
  // ⚠️ elementFromPoint 对 pointer-events:none 的 HUD **无效**（本轮实测：bossbar 中心命中的是 CANVAS）。
  // 所以「有没有被压住」必须用**像素 A/B**来答，见 main() 里的 bossbarVisibleDiff。
  // 正中心上方压着的一切（elementFromPoint 只给最顶层；这里再看一层 4 个角）
  out.corners = [[r.left + 3, r.top + 3], [r.right - 3, r.top + 3], [r.left + 3, r.bottom - 3], [r.right - 3, r.bottom - 3]].map(([x, y]) => {
    const e = document.elementFromPoint(Math.round(x), Math.round(y));
    return e ? { at: [Math.round(x), Math.round(y)], tag: e.tagName, cls: String(e.className || "").slice(0, 30), inBar: bar.contains(e) } : null;
  });
  // 谁的 z-index 比它高（可能压它）
  out.higherZ = [];
  for (const e of document.querySelectorAll("#hud *")) {
    const z = parseInt(getComputedStyle(e).zIndex || "0", 10);
    if (!(z >= out.zIndexNum) && false) continue;
  }
  out.higherZ = Array.from(document.querySelectorAll("#hud *"))
    .map((e) => ({ e, z: parseInt(getComputedStyle(e).zIndex || "0", 10), r: e.getBoundingClientRect() }))
    .filter((o) => o.z > (parseInt(cs.zIndex, 10) || 0) && o.r.width > 4 && o.r.height > 4 && o.r.left < r.right && o.r.right > r.left && o.r.top < r.bottom && o.r.bottom > r.top)
    .slice(0, 8)
    .map((o) => ({ z: o.z, tag: o.e.tagName, cls: String(o.e.className || "").slice(0, 30), rect: [Math.round(o.r.left), Math.round(o.r.top), Math.round(o.r.width), Math.round(o.r.height)] }));
  return out;
})()`;

const LABEL_PROBE = `(() => {
  const c = __bh.ctx, views = __bh.view.views;
  const ids = [];
  for (const o of c.objects.values()) {
    if (!o.tags) continue;
    if (o.tags.indexOf("bl") >= 0 || (o.state && /boss/i.test(JSON.stringify(o.state || {})))) ids.push(o.id);
    if (o.tags.indexOf("bs") >= 0 && o.vector) ids.push(o.id);
  }
  const seen = new Set(); const uniq = ids.filter((i) => !seen.has(i) && seen.add(i));
  const out = [];
  for (const id of uniq) {
    const o = c.getObject(id), v = views.get(id);
    if (!v || !v.node) continue;
    const n = v.node, m = n.material;
    const wp = [n.matrixWorld.elements[12], n.matrixWorld.elements[13], n.matrixWorld.elements[14]];
    const cs = [wp[0] - n.scale.x / 2, wp[1] - n.scale.y, wp[2]], cs2 = [wp[0] + n.scale.x / 2, wp[1], wp[2]];
    const a = __bh.worldToScreen({ x: cs[0], y: cs[1], z: cs[2] }), b = __bh.worldToScreen({ x: cs2[0], y: cs2[1], z: cs2[2] });
    out.push({
      id, tags: o.tags, stateT: o.state && o.state.t, renderOrder: n.renderOrder, depthTest: m.depthTest,
      scale: [n.scale.x, n.scale.y], worldPos: wp.map((q) => +q.toFixed(3)),
      screenRectUV: [a.u, a.v, b.u, b.v],
      // ⚠️ 这里**不能**写含斜杠的正则字面量：探针整段是模板字符串，转义后正则会在标签的收尾斜杠处提前结束，
      // 后面的内容被当成 flags，页面上抛 SyntaxError: Invalid regular expression flags（本轮第一版就栽在这，
      // docs/shots/p4-r6/boss/boss-r6c.json 的 worldLabelsError 记着）。这里改成直接读 state.t。
      text: o.state && o.state.t != null ? String(o.state.t) : null,
      hasVector: !!o.vector,
    });
  }
  return out;
})()`;

async function runView(name) {
  const V = VIEWS[name];
  const s = await openSession(URL);
  try {
    await s.bws.send("Emulation.setDeviceMetricsOverride", { width: V.w, height: V.h, deviceScaleFactor: V.dsf, mobile: V.mobile }, s.sid).catch(() => {});
    await s.waitFor("!!(window.__bh && window.__bh.ready)", 30000);
    await sleep(700);
    const ev = async (e, tries = 3) => { for (let k = 0; k < tries; k++) { try { return await s.evalJson(e); } catch (x) { if (k === tries - 1) throw x; await sleep(600); } } return null; };
    await ev("__bh.startLevel(1)");
    const out = { view: name, viewport: [V.w, V.h], dsf: V.dsf };
    await ev("__bh.setSpeed(1)");
    // boss 每 10 波来一次（scripts/lib/data/tuning.yml: bossEvery:10），且只在 row===0 且 !sparse 时出。
    // forceWave 只改 state.round，真正的出怪发生在「下一行刷怪」时，所以必须配合持续开火推进波次。
    let got = false, tries = 0, lastRound = -1;
    // 关键：boss 只在 `row===0 && !sparse && round%10===0` 的那一波出（game.js:494），
    // 而 forceWave 只改 state.round，出怪要等「下一行刷怪」。所以**每一轮都重新钉住 round=10**，
    // 只要有一行是 row 0 在 round 10 刷出来，boss 就到了。
    for (; tries < 300 && !got; tries++) {
      await ev(`__bh.forceWave(${10 + 10 * Math.floor(tries / 80)})`).catch(() => null);
      const st = await ev("(() => { const g = __bh.state(); return { boss: g.boss || null, phase: g.phase, round: g.round, monsters: (g.monsters || []).length }; })()").catch(() => null);
      if (!st) continue;
      if (st.round !== lastRound || tries % 40 === 0) { lastRound = st.round; out.roundTrace = (out.roundTrace || []).concat([[tries, st.round, st.phase, st.monsters]]); }
      if (st.boss) { got = true; break; }
      if (st.phase === "cards") { await ev("__bh.pickCard(0)"); await sleep(90); continue; }
      if (st.phase === "aim") { await ev("__bh.demoStep()"); await sleep(45); continue; }
      await sleep(50);
    }
    // 即使真 boss 没刷出来，**HP 胶囊本身**（ui.js 的 .bossbar）也可以直接验：
    // 它只读 `state.boss`，直接把它写上就能问「这个胶囊在屏上有没有被压住」。
    if (!got) {
      // 自动开火把怪全清光了 ⇒ 场上没有血条标签可量。重开一局、**只等怪出场不开火**，
      // 让普通怪的血条标签稳定留在屏上（boss 标签和它们走同一条 contentFor 分支，见 labelProxyNote）。
      await ev("__bh.startLevel(1)").catch(() => null);
      await ev("__bh.setSpeed(1)").catch(() => null);
      for (let i = 0; i < 90; i++) {
        const st = await ev("(() => { const g = __bh.state(); return { phase: g.phase, m: (g.monsters || []).length }; })()").catch(() => null);
        if (st && st.phase === "aim" && st.m > 0) break;
        await sleep(80);
      }
      out.labelSettle = await ev("(() => { const g = __bh.state(); return { phase: g.phase, monsters: (g.monsters || []).length }; })()").catch(() => null);
      out.labelNote = "重开一局并只等怪出场（不开火），以便量血条标签的遮挡";
    }
    await sleep(400);
    out.bossAppeared = got; out.forceWaveTries = tries; out.roundAtEnd = lastRound;
    // HP 胶囊（ui.js 的 .bossbar）只读 `state.boss`，直接写上就能渲染出来 —— 真 boss 没来也照样验得了它
    await ev("(() => { const S = __bh.ctx.self.state; S.boss = { hp: 41385, max: 57000 }; return 1; })()").catch(() => null);
    if (!got) out.bossNote = "真 boss 没刷出来（forceWave 只改 state.round，出怪要等「下一行刷怪」且必须 row===0 且 !sparse；本轮 300 次尝试没等到）。" +
      "**HP 胶囊本身（.bossbar）验到了**（它只读 state.boss，直接写 state.boss 就渲染）；世界标签那一半见 labelNote。";
    await sleep(300);
    await sleep(400);
    // 冻结：hitstop 重挂 + 掐屏幕抖动 + 停 CSS 动画（同 _cbo.mjs 的口径，否则 DOM toast 会一直动）
    await ev(`(() => {
      const c = __bh.ctx;
      const o = c.emit.bind(c);
      c.emit = (n, p) => { if (n === "screenShake" || n === "cameraPunch") return undefined; return o(n, p); };
      window.__f = setInterval(() => { c.hitUntil = performance.now() + 400; }, 10);
      c.hitUntil = performance.now() + 400;
      const st = document.createElement("style"); st.textContent = "*,*::before,*::after{animation-play-state:paused !important;transition:none !important}"; document.head.appendChild(st);
      try { for (const a of document.getAnimations()) a.pause(); } catch (e) {}
      return 1;
    })()`);
    await sleep(400);
    out.timeScale = await ev("+__bh.ctx.timeScale().toFixed(3)");
    // ---- ① DOM boss HP 条 ----
    out.domBossbar = await step("dom", () => ev(DOM_PROBE));
    // ---- ② 世界里的 boss 标签 sprite ----
    out.worldLabels = await step("labels", () => ev(LABEL_PROBE));
    if (!Array.isArray(out.worldLabels)) { out.worldLabelsError = out.worldLabels; out.worldLabels = []; }
    // 真 boss 没刷出来时，用**普通怪的血条标签**回答同一个机制问题：
    // 它们和 boss 标签走的是**同一条** world.js `contentFor()` 的 `obj.vector` 分支、同样的 tags=["bs"]、
    // 同样 depthTest=true（只有 tags 含 cbo 的才被我 R6 关掉）。
    // 所以「怪血条标签会不会被挡」这一问，机制上和 boss 标签完全一样 —— 但它是**代理证据，不是 boss 本尊**。
    out.labelProxyNote = got ? "直接量的 boss 标签" :
      "**代理证据**：真 boss 没刷出来（见 bossNote），这里量的是普通怪的血条标签 —— 与 boss 标签同一条 contentFor(obj.vector) 分支、同 tags=[\"bs\"]、同 depthTest=true。";

    // ---- ①bis DOM 胶囊的**像素**可见性（elementFromPoint 对 pointer-events:none 的 HUD 无效）----
    // 口径：把 `.bossbar` display:none 抓一张、恢复再抓一张，两张之差就是「胶囊在屏上真实画出来的像素」。
    // 差分为 0 ⇒ 胶囊没画出来；差分里如果有「本该属于胶囊却被别的 DOM 压住」的空洞，用 top3 连通块的形状看。
    {
      const grabAll = async (nm) => { const f = resolve(OUT, `${V.w}x${V.h}-${TAG}-${nm}.png`); await s.grab(f, null); return decodePng(readFileSync(f)); };
      await ev(`(() => { const b = document.querySelector("#hud .bossbar, .bossbar"); if (!b) return 0; window.__bar = b; b.dataset.prevDisp = b.style.display; b.style.display = "none"; return 1; })()`);
      await sleep(260);
      const barOff = await grabAll("bossbar-off");
      await ev(`(() => { const b = window.__bar; if (!b) return 0; b.style.display = b.dataset.prevDisp || ""; return 1; })()`);
      await sleep(260);
      const barOn = await grabAll("bossbar-on");
      writeFileSync(resolve(OUT, `${V.w}x${V.h}-${TAG}-full.png`), readFileSync(resolve(OUT, `${V.w}x${V.h}-${TAG}-bossbar-on.png`)));
      writeFileSync(resolve(OUT, `${V.w}x${V.h}-${TAG}-diff-bossbar.png`), diffImage(barOn, barOff, 24, 1).buf);
      const cs2 = clusters(barOn, barOff);
      // 胶囊自身的颜色：暗红底 (#2a0d16..) + 亮红血条 + 奶白描边文字
      let dark = 0, bright = 0;
      for (let i = 0; i < Math.min(barOn.w * barOn.h, barOff.w * barOff.h); i++) {
        if (maxd(barOn, barOff, i) < 24) continue;
        const o = i * barOn.ch, r = barOn.data[o], g = barOn.data[o + 1], b = barOn.data[o + 2];
        if (r > 200 && g > 120 && b > 100) bright++; else dark++;
      }
      out.bossbarVisible = { maskPx: cs2.maskPx, nClusters: cs2.clusters.length, top3: cs2.clusters.slice(0, 3), darkPx: dark, brightPx: bright };
    }

    const labelId = out.worldLabels.find((l) => l.tags?.includes("bl"))?.id
      ?? out.worldLabels.find((l) => l.renderOrder === 5)?.id
      ?? out.worldLabels[0]?.id ?? null;
    out.labelNote = got ? "" : "没有真 boss ⇒ 世界里没有 boss 标签 sprite，本轮**世界标签这一半未取证**。";
    if (labelId == null) {
      out.labelScreen = { maskPx: 0, clusters: [] };
      out.labelScreen_depthTestOff = { maskPx: 0, clusters: [] };
      out.labelDepthTestFlag = null;
      out.overlap = { note: "没有世界标签可比" };
    } else {
      const BID = JSON.stringify(labelId);
      const setVis = (v) => ev(`(() => { const o = __bh.ctx.getObject(${BID}); if (!o) return 0; o.visible = ${v}; return 1; })()`);
      const setDepth = (d) => ev(`(() => { const n = __bh.view.views.get(${BID}) && __bh.view.views.get(${BID}).node; if (!n) return 0; n.material.depthTest = ${d}; n.material.needsUpdate = true; return 1; })()`);
      // 冻结期间那条 comboBadge 的 tween 会每帧回写 feetPosition —— 位姿类探针要先把它摘掉
      const killTween = () => ev(`(() => { const o = __bh.ctx.getObject(${BID}); if (o) o._sq = o._sq || {x:1,y:1,z:1}; return 1; })()`);
      const grab = async (nm) => { const f = resolve(OUT, `${V.w}x${V.h}-${TAG}-${nm}.png`); await s.grab(f, null); return decodePng(readFileSync(f)); };
      await setVis(true); await sleep(260);
      const A = await grab("label-on");
      await setVis(false); await sleep(260);
      const B = await grab("label-off");
      await setVis(true); await setDepth(false); await sleep(260);
      const C = await grab("label-depthoff");
      await setDepth(true); await sleep(200);
      out.labelScreen = clusters(A, B);
      out.labelScreen_depthTestOff = clusters(C, B);
      out.labelDepthTestFlag = out.worldLabels.find((l) => l.id === labelId)?.depthTest ?? null;
      out.labelMeta = out.worldLabels.find((l) => l.id === labelId) ?? null;
      void killTween;
      for (const [nm, X, Y] of [["label-on", A, B], ["label-depthoff", C, B]]) {
        writeFileSync(resolve(OUT, `${V.w}x${V.h}-${TAG}-diff-${nm}.png`), diffImage(X, Y, 24, 1).buf);
      }
      writeFileSync(resolve(OUT, `${V.w}x${V.h}-${TAG}-full.png`), readFileSync(resolve(OUT, `${V.w}x${V.h}-${TAG}-label-on.png`)));
      // ---- ③ 重叠判定 ----
      const k = A.w / V.w;
      const rectOf = (uv) => uv ? [Math.round(uv[0] * V.w * k), Math.round(uv[1] * V.h * k), Math.round((uv[2] - uv[0]) * V.w * k), Math.round((uv[3] - uv[1]) * V.h * k)] : null;
      const meta = out.labelMeta;
      const lblRect = rectOf(meta?.screenRectUV);
      const barRect = out.domBossbar?.rect ?? null;
      const barScaled = barRect && [barRect[0] * k, barRect[1] * k, barRect[2] * k, barRect[3] * k];
      const inter = (a, b) => (a && b) ? [Math.max(0, Math.min(a[0] + a[2], b[0] + b[2]) - Math.max(a[0], b[0])), Math.max(0, Math.min(a[1] + a[3], b[1] + b[3]) - Math.max(a[1], b[1]))] : null;
      const box = out.labelScreen.clusters[0];
      out.overlap = {
        worldLabelRectImg: lblRect,
        domBossbarRectCss: barRect,
        note: "世界标签 bbox 是**图上像素**（已按 dsf 换算），DOM 矩形是 **CSS px**；比较前把 DOM 的乘上 dsf",
        overlapPxScaled: inter(lblRect, barScaled),
        overlapLabelClusterVsBossbar: box ? inter(box.bbox, barScaled) : null,
      };
    }
    out.consoleErrors = (await ev("__bh.errors()")).length;
    out.state = await ev("(() => { const g = __bh.state(); return { boss: g.boss, phase: g.phase, round: g.round }; })()");
    return out;
  } finally { await s.close().catch(() => {}); }
}
async function step(label, fn) { try { return await fn(); } catch (e) { return { error: `[${label}] ${String(e && e.message || e).slice(0, 300)}` }; } }

async function main() {
  mkdirSync(OUT, { recursive: true });
  const names = ONLY ? [ONLY] : Object.keys(VIEWS);
  const results = []; let bad = 0;
  for (const n of names) {
    let r = null, lastErr = "";
    for (let a = 1; a <= 3; a++) { try { r = await runView(n); break; } catch (e) { lastErr = String(e && e.message || e); console.error(`[boss:${n}] attempt ${a}: ${lastErr.slice(0, 300)}`); await sleep(1500); } }
    if (!r) { results.push({ view: n, fatal: lastErr }); bad++; continue; }
    results.push(r);
    const L0 = r.labelScreen?.clusters?.[0];
    const L1 = r.labelScreen_depthTestOff?.clusters?.[0];
    console.log(`[boss:${n}] ${r.viewport.join("x")} 冻结ts=${r.timeScale} bossAppeared=${r.bossAppeared} 尝试${r.forceWaveTries}次 state.boss=${JSON.stringify(r.state?.boss)} err=${r.consoleErrors}`);
    console.log(`   ① DOM bossbar: ${r.domBossbar?.found ? `rect=${JSON.stringify(r.domBossbar.rect)} z=${r.domBossbar.zIndex} pos=${r.domBossbar.position} 文案="${(r.domBossbar.text || "").replace(/\s+/g, " ")}" 高z压它元素=${JSON.stringify(r.domBossbar.higherZ)}` : "**没找到**"}${r.domBossbar?.error ? " err=" + r.domBossbar.error : ""}`);
    console.log(`   ①bis 胶囊像素(显示−隐藏): mask=${r.bossbarVisible?.maskPx} 块=${r.bossbarVisible?.nClusters} 暗底${r.bossbarVisible?.darkPx} 亮条${r.bossbarVisible?.brightPx} top3=${JSON.stringify(r.bossbarVisible?.top3)}`);
    console.log(`   ② 世界标签 sprite: ${L0 ? `${L0.px}px bbox${JSON.stringify(L0.bbox)}` : "无（" + (r.labelNote || "无标签") + "）"} | depthTest关掉后=${L1 ? `${L1.px}px bbox${JSON.stringify(L1.bbox)}` : "无"}`);
    console.log(`   ③ 重叠(世界标签 vs DOM bossbar，图上像素)=${JSON.stringify(r.overlap?.overlapLabelClusterVsBossbar)}  世界标签screenRect=${JSON.stringify(r.overlap?.worldLabelRectImg)}`);
    if (r.consoleErrors) bad++;
    if (!r.labelScreen?.maskPx) bad++;
  }
  const file = resolve(OUT, `boss-${TAG}.json`);
  writeFileSync(file, JSON.stringify({ note: "P4-R6 靶子③。① DOM .bossbar 的矩形/z-index/最顶层元素；② 世界 boss 标签 sprite 的同帧 A/B 差分屏上像素 + depthTest 反向对照；③ 两者重叠（世界标签用图上像素、DOM 用 CSS px × dsf）。", results }, null, 2));
  console.log(`[boss] -> ${rel(file)}  fail=${bad}`);
  process.exit(bad ? 1 : 0);
}
main().catch((e) => { console.error("[boss] FATAL:", String(e && e.stack || e).slice(0, 1500)); process.exit(2); });
