#!/usr/bin/env node
// P4-R7 · 靶子④「角标屏上被压暗」的成因，是否也打在伤害跳字 `num` 上
//
// 背景（R6 §1.5 / 欠账②）：连击角标贴图明明是 `#fffdf6` 白牌面，**屏上实测最大通道只有 143**。
//   R6 排除了雾（fog=false 不变）、排除了材质系数（摘 map 换纯白、color 拉到 4× 都不变），
//   怀疑是 renderer 的 toneMapping，但 `__bh` 不暴露 renderer 句柄，**拿不到**。
//   本轮角标随靶子①删掉了，但**同一个压暗问题可能打在伤害跳字 `num` 上** —— 而跳字是命中反馈的主角。
//
// 本工具（能补上 R6 缺的那一环，因为 `num` 的 node 句柄是可以从 `__bh.view` 摸到的）：
//   ① 同帧 A/B 差分把跳字从屏上摘出来（hide 的是 **ctx 对象**的 visible，不是 view.group —— world.js 每帧会回写 group.visible）。
//   ② 量它在屏上的最大通道 / 均值 / p99，与**贴图自己**的非零像素最大值比。
//   ③ **对照实验（决定性）**：在同一张截图里塞一个 DOM 色块（#ffffff / #c4122f / #8b1a00），
//      DOM 走浏览器合成、WebGL sprite 走 GPU 管线。DOM 对、WebGL 错 ⇒ 压暗在 WebGL 管线里。
//   ④ 直接试 `material.toneMapped = false`（SpriteMaterial 默认 toneMapped=true）：
//      改完屏上变亮 ⇒ **成因就是 tone mapping**，R6 那条怀疑成立；不变 ⇒ 不是它。
//   ⑤ 再跑 R6 已经排除过的两条（fog=false / color 拉到 4×）作反向对照。
//   ⑥ 最后判「可读性」：跳字是「近黑 26 单位描边 + 彩色填充」三层叠的，
//      所以压暗打击的是**填充色**，判可读性要看它与近黑描边的对比，不是看绝对亮度。
//
// 跑法：node docs/shots/p4-r7/_num.mjs <tag> [desktop|laptop|phone]
import { mkdirSync, writeFileSync, readFileSync } from "node:fs";
import { dirname, resolve, relative } from "node:path";
import { fileURLToPath } from "node:url";
import { openSession, sleep, decodePng } from "./_lib.mjs";

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(HERE, "../../..");
const URL = "http://localhost:5173/";
const TAG = process.argv[2] || "num";
const OUT = resolve(HERE, "num", TAG);
const rel = (p) => relative(ROOT, p).replaceAll("\\", "/");
const VIEWS = { desktop: [2208, 968, 1], laptop: [2241, 1115, 1], phone: [390, 844, 2] };
const KEYS = process.argv.slice(3).length ? process.argv.slice(3) : Object.keys(VIEWS);
const SEED = process.env.P4_SEED ? +process.env.P4_SEED : 0;
const DIFF = 20;          // A/B 差分阈值：跳字把该像素改到多少才算它画的
const SWATCHES = ["#ffffff", "#c4122f", "#8b1a00", "#fff27a"];
// 每个色块的**应有**屏上值（DOM 走浏览器合成，理论上逐通道精确）
const SWATCH_RGB = SWATCHES.map((h) => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)]);

const numList = `(() => {
  const c = __bh.ctx, out = [];
  for (const o of c.objects.values()) {
    if (!o.tags || o.tags.indexOf("num") < 0) continue;
    const v = __bh.view && __bh.view.views ? __bh.view.views.get(o.id) : null;
    out.push({ id: o.id, visible: o.visible !== false, text: (v && v.node && v.node.userData && v.node.userData.label) ? String(v.node.userData.label.text) : null, feet: o.feetPosition, hasNode: !!(v && v.node), isSprite: !!(v && v.node && v.node.isSprite) });
  }
  return out;
})()`;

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
    if (SEED) await ev(`(() => { let s = ${SEED} >>> 0; const m = () => { s |= 0; s = s + 0x6D2B79F5 | 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; Math.random = m; if (__bh.ctx.random) __bh.ctx.random = m; return 1; })()`);
    await ev("__bh.startLevel(20)");
    await ev(`(() => { const S = __bh.ctx.self.state; S.skills = Object.assign({}, S.skills, { multi: 6 }); return 1; })()`);
    await ev("__bh.setSpeed(1)");
    await ev("__bh.forceWave(9)");
    await sleep(1400);
    await ev(`(() => { const c = __bh.ctx; const o = c.emit.bind(c); c.emit = (n, p) => { if (n === "screenShake" || n === "cameraPunch") return undefined; return o(n, p); }; return 1; })()`);
    // 冻结 + 掐拖尾 + 掐逐物体白剪影（剪影会把接触点糊成一片白，污染跳字周围的像素）
    await ev(`(() => {
      const c = __bh.ctx;
      window.__hit = { frozen: 0, cp: null };
      const orig = c.emit.bind(c);
      c.emit = (n, p) => {
        if (n === "shockwave" && p && p.position && p.position.y < 1.0 && !window.__hit.frozen) {
          window.__hit.frozen = 1; window.__hit.cp = { x: p.position.x, y: p.position.y, z: p.position.z };
          c.hitUntil = performance.now() + 500;
          if (!window.__hit.timer) window.__hit.timer = setInterval(() => { c.hitUntil = performance.now() + 400; if (window.__fx && window.__fx.trail) window.__fx.trail = () => {}; }, 10);
        }
        if (n === "flash" && p && p.target) return undefined;   // 白剪影
        return orig(n, p);
      };
      // DOM 对照色块：与 WebGL sprite 同一张截图，DOM 走浏览器合成
      const box = document.createElement("div");
      box.id = "__swatchbox";
      box.style.cssText = "position:fixed;left:4px;top:4px;z-index:2147483647;display:flex";
      for (const c2 of ${JSON.stringify(SWATCHES)}) {
        const d = document.createElement("div");
        d.style.cssText = "width:12px;height:12px;background:" + c2;
        box.appendChild(d);
      }
      document.body.appendChild(box);
      return 1;
    })()`);
    for (let g = 0; g < 3000; g++) {
      const st = await ev("(() => ({ phase: __bh.state().phase }))()");
      if (st.phase === "aim") break;
      if (st.phase === "cards") { await ev("__bh.pickCard(0)"); await sleep(100); continue; }
      if (st.phase === "aim") { await ev("__bh.demoStep()"); await sleep(60); continue; }
      await sleep(40);
    }
    const tgt = await ev("__bh.target()");
    if (!tgt) throw new Error("no target");
    await ev(`__bh.aimTo({x:${tgt.x},z:${tgt.z}})`);
    await sleep(140);
    await ev("__bh.fire()");
    let st = null;
    for (let i = 0; i < 4000; i++) {
      st = await ev("(() => !!(window.__hit && window.__hit.frozen))()");
      if (st) break;
      await sleep(20);
    }
    if (!st) throw new Error("no hit within 80s");
    const ts0 = await ev("+__bh.ctx.timeScale().toFixed(3)");
    if (ts0 !== 0) throw new Error("freeze did not hold: ts=" + ts0);
    // ★ svgTexture 是**异步上墨**的（R1/R2 记着 234~325ms / 2~4 帧），必须等它画完
    await sleep(900);
    await ev("__fx.step(0.02)");   // 把粒子推进 20ms：让冲击核开始退，别让它压在跳字上
    await sleep(200);

    const nums = (await ev(numList)) || [];
    const live = nums.filter((n) => n.visible && n.hasNode && n.isSprite);
    if (!live.length) throw new Error("no live num sprite on screen: " + JSON.stringify(nums).slice(0, 300));
    // 跳字的屏幕框：锚在 feet（底边中心），字在它**上方**
    const boxCss = await ev(`(() => {
      const o = __bh.ctx.getObject(${JSON.stringify(live[0].id)});
      const f = o.feetPosition;
      const sc = __bh.worldToScreen({ x: f.x, y: f.y, z: f.z });
      const w = 260, h = 150;
      const x = Math.max(0, Math.min(innerWidth - w, Math.round(sc.u * innerWidth) - w / 2));
      const y = Math.max(0, Math.min(innerHeight - h, Math.round(sc.v * innerHeight) - h));
      return { x, y, width: w, height: h, scale: 1, anchor: [Math.round(sc.u * innerWidth), Math.round(sc.v * innerHeight)], w: innerWidth, h: innerHeight };
    })()`);
    const swatchClip = { x: 0, y: 0, width: 4 + SWATCHES.length * 12 + 4, height: 20, scale: 1 };

    // --- 贴图自己的像素（源） ---
    const tex = await ev(`(() => {
      const v = __bh.view.views.get(${JSON.stringify(live[0].id)});
      const m = v.node.material, img = m.map && m.map.image;
      if (!img) return { err: "no map.image" };
      const c = document.createElement("canvas"); c.width = img.width; c.height = img.height;
      const g = c.getContext("2d"); g.drawImage(img, 0, 0);
      const d = g.getImageData(0, 0, c.width, c.height).data;
      let nz = 0, maxCh = 0, sum = [0, 0, 0], white = 0, whiteMax = 0;
      for (let i = 0; i < c.width * c.height; i++) {
        const o = i * 4, a = d[o + 3];
        if (!a) continue;
        nz++;
        const mx = Math.max(d[o], d[o + 1], d[o + 2]);
        if (mx > maxCh) maxCh = mx;
        sum[0] += d[o]; sum[1] += d[o + 1]; sum[2] += d[o + 2];
        if (d[o] >= 250 && d[o + 1] >= 250 && d[o + 2] >= 250) { white++; if (a > whiteMax) whiteMax = a; }
      }
      return { w: c.width, h: c.height, nonZero: nz, opaque: undefined, maxChannel: maxCh, meanRGB: sum.map((x) => Math.round(x / Math.max(1, nz))), pureWhitePx: white, pureWhiteMaxAlpha: whiteMax, colorSpace: m.map.colorSpace, matColor: [m.color.r, m.color.g, m.color.b], toneMapped: m.toneMapped, fog: m.fog, opacity: m.opacity, transparent: m.transparent, depthWrite: m.depthWrite, depthTest: m.depthTest, blending: m.blending };
    })()`);

    // --- 同帧 A/B：hide 跳字 vs 显示跳字 ---
    const hideNums = (on) => ev(`(() => { const c = __bh.ctx; for (const o of c.objects.values()) { if (o.tags && o.tags.indexOf("num") >= 0) o.visible = ${on}; } return 1; })()`);
    const grabClip = async (tag) => {
      const f = resolve(OUT, `num-${tag}.png`);
      await s.grab(f, boxCss);
      return { f, buf: readFileSync(f) };
    };
    await hideNums(true); await sleep(140);
    const B = await grabClip("B-hidden");
    await hideNums(false); await sleep(140);
    const A = await grabClip("A-shown");
    // 材质实验：toneMapped / fog / color 各改一次，每改一次拍一张
    const matSet = async (js) => { await ev(`(() => { const v = __bh.view.views.get(${JSON.stringify(live[0].id)}); ${js}; v.node.material.needsUpdate = true; return 1; })()`); await sleep(200); };
    const setTone = async (on) => matSet(`v.node.material.toneMapped = ${on};`);
    const setFog = async (on) => matSet(`v.node.material.fog = ${on};`);
    const setColor = async (k) => matSet(`v.node.material.color.setScalar(${k});`);
    await setTone(false); const noTone = await grabClip("C-toneMappedOff");
    await setTone(true); await setFog(false); const noFog = await grabClip("D-fogOff");
    await setFog(true); await setColor(4); const color4 = await grabClip("E-color4x");
    await setColor(1);
    // DOM 对照色块
    const fSw = resolve(OUT, "swatch.png");
    await s.grab(fSw, swatchClip);
    const swatchBuf = readFileSync(fSw);
    const errs = await ev("__bh.errors()");
    return { nums: live, boxCss, tex, A, B, noTone, noFog, color4, swatchBuf, swatchClip, errs, viewport: V };
  } finally { await s.close().catch(() => {}); }
}

// 掩膜 = 两次 A/B 差分 ≥ DIFF；在这个掩膜里量「跳字画成什么颜色」
function maskStats(A, B) {
  const img = decodePng(A);
  const other = decodePng(B);           // 两边都是 PNG buffer，解码只做一次，别拿 buffer 当 image 用
  const { w, h, ch, data } = img;
  const m = new Uint8Array(w * h);
  let n = 0;
  for (let i = 0; i < w * h; i++) {
    const o = i * ch;
    if (Math.max(Math.abs(data[o] - other.data[o]), Math.abs(data[o + 1] - other.data[o + 1]), Math.abs(data[o + 2] - other.data[o + 2])) >= DIFF) { m[i] = 1; n++; }
  }
  let maxCh = 0, sr = 0, sg = 0, sb = 0, cnt = 0;
  const vs = [];
  for (let i = 0; i < w * h; i++) {
    if (!m[i]) continue;
    const o = i * ch;
    const mx = Math.max(data[o], data[o + 1], data[o + 2]);
    if (mx > maxCh) maxCh = mx;
    sr += data[o]; sg += data[o + 1]; sb += data[o + 2]; cnt++;
    vs.push(0.299 * data[o] + 0.587 * data[o + 1] + 0.114 * data[o + 2]);
  }
  vs.sort((a, b) => a - b);
  const pct = (p) => (vs.length ? Math.round(vs[Math.min(vs.length - 1, Math.round((vs.length - 1) * p))]) : null);
  return { w, h, maskPx: n, maxChannel: maxCh, meanRGB: cnt ? [Math.round(sr / cnt), Math.round(sg / cnt), Math.round(sb / cnt)] : null, Vmedian: pct(0.5), Vp99: pct(0.99), Vmax: vs.length ? Math.round(vs[vs.length - 1]) : null };
}

function swatchStats(buf, clip) {
  const img = decodePng(buf);
  const out = [];
  for (let i = 0; i < SWATCHES.length; i++) {
    // clip 起点 (4,4)，每个色块 12×12；dsf=2 时图上是两倍
    const k = img.w / clip.width;
    const x = Math.round((4 + i * 12 + 6) * k), y = Math.round((4 + 6) * k);
    const o = (y * img.w + x) * img.ch;
    const got = [img.data[o], img.data[o + 1], img.data[o + 2]];
    // 「DOM 有没有被压暗」的正确判据是**逐通道与应有值比**，不是「最大通道 ≥ 250」
    // （#8b1a00 的最大通道本来就只有 139，用后者判会得出「DOM 也不正常」的假结论）。
    out.push({ css: SWATCHES[i], want: SWATCH_RGB[i], onScreen: got, maxAbsErr: Math.max(...got.map((v, j) => Math.abs(v - SWATCH_RGB[i][j]))) });
  }
  return { w: img.w, h: img.h, dpr: img.w / clip.width, swatches: out };
}

async function main() {
  mkdirSync(OUT, { recursive: true });
  const all = []; let anyBad = false;
  for (const key of KEYS) {
    const V = VIEWS[key];
    if (!V) { console.error(`[num:${TAG}] unknown view ${key}`); anyBad = true; continue; }
    let run = null, lastErr = "";
    for (let a = 1; a <= 5; a++) {
      try { run = await once(V); break; }
      catch (e) { lastErr = String(e && e.message || e); console.error(`[num:${key}] attempt ${a}: ${lastErr.slice(0, 200)}`); await sleep(1200); }
    }
    if (!run) { console.error(`[num:${key}] FATAL ${lastErr}`); anyBad = true; continue; }
    const st = {
      shown: maskStats(run.A.buf, run.B.buf),
      toneMappedOff: maskStats(run.noTone.buf, run.B.buf),
      fogOff: maskStats(run.noFog.buf, run.B.buf),
      color4x: maskStats(run.color4.buf, run.B.buf),
    };
    const sw = swatchStats(run.swatchBuf, run.swatchClip);
    const res = {
      tag: TAG, view: key, viewport: run.viewport, seed: SEED, num: run.nums, box: run.boxCss,
      texture: run.tex, swatch: sw, screen: st,
      verdict: {
        // 判据：贴图里的纯白是 255；屏上若显著低于它 ⇒ 压暗确实存在
        screenMaxVsTextureMax: st.shown.maxChannel, textureMax: run.tex.maxChannel,
        darkened: st.shown.maxChannel < (run.tex.maxChannel ?? 255) * 0.85,
        domSwatchOK: sw.swatches.every((x) => x.maxAbsErr <= 2),
        domSwatchMaxErr: Math.max(...sw.swatches.map((x) => x.maxAbsErr)),
        toneMappingIsCause: st.toneMappedOff.maxChannel > st.shown.maxChannel + 20,
        fogIsCause: st.fogOff.maxChannel > st.shown.maxChannel + 20,
        colorIsCause: st.color4x.maxChannel > st.shown.maxChannel + 20,
      },
      consoleErrors: run.errs.length, errorList: run.errs.slice(0, 5),
    };
    writeFileSync(resolve(OUT, `num-${key}.json`), JSON.stringify(res, null, 2));
    if (res.consoleErrors) anyBad = true;
    console.log(`\n[num:${TAG}] ===== ${key} ${V.join("x")}  跳字=${run.nums[0].text}  box=${JSON.stringify(run.boxCss)}`);
    console.log(` 贴图: ${run.tex.w}x${run.tex.h} 非零alpha=${run.tex.nonZero} 最大通道=${run.tex.maxChannel} 纯白像素=${run.tex.pureWhitePx} colorSpace=${run.tex.colorSpace} matColor=${JSON.stringify(run.tex.matColor)} toneMapped=${run.tex.toneMapped} fog=${run.tex.fog} blending=${run.tex.blending}`);
    console.log(` 屏上(A-B掩膜 ${st.shown.maskPx}px): 最大通道=${st.shown.maxChannel} 均值=${JSON.stringify(st.shown.meanRGB)} V中位=${st.shown.Vmedian} p99=${st.shown.Vp99}`);
    console.log(` 材质对照: toneMapped=false→${st.toneMappedOff.maxChannel}  fog=false→${st.fogOff.maxChannel}  color×4→${st.color4x.maxChannel}  （基准 ${st.shown.maxChannel}）`);
    console.log(` DOM 对照色块: ${sw.swatches.map((x) => `${x.css}→rgb(${x.onScreen}) 误差${x.maxAbsErr}`).join("  ")}`);
    console.log(` 判定: 压暗=${res.verdict.darkened} DOM正常=${res.verdict.domSwatchOK} toneMapping是成因=${res.verdict.toneMappingIsCause} fog是成因=${res.verdict.fogIsCause} color是成因=${res.verdict.colorIsCause}  errors=${run.errs.length}`);
    all.push(res);
  }
  writeFileSync(resolve(OUT, `num-${TAG}.json`), JSON.stringify({ tag: TAG, views: all }, null, 2));
  process.exit(anyBad ? 1 : 0);
}
main().catch((e) => { console.error("[num] FATAL:", String(e && e.stack || e).slice(0, 1600)); process.exit(2); });
