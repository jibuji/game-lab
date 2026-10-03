#!/usr/bin/env node
// P4-LEAD-PEAK · 弹丸命中敌人那一瞬间的「整场景峰值帧」取证 —— 只取帧，不改任何源码。
//
// 交付画幅恒为 2208x968（Emulation.setDeviceMetricsOverride + captureScreenshot{fromSurface:true}）。
// 上一轮把一张 640x480 的 ROI 小图当整帧发出去毁掉了一次判决，所以本脚本有两道硬闸门：
//   闸门①：每张「整帧」都当场解码验尺寸，w/h 不等于 2208x968 立刻抛错（绝不带病帧进排名）。
//   闸门②：接触点必须落在 ROI 里（P4-R7 的老坑：clip 按开火前的目标投影算，接触点是命中后的真实位置）。
//
// 两条取证路线（互为交叉验证，都不肉眼挑帧）：
//   PASS A · 慢放连拍（_burst.mjs 那一路）
//     ctx.emit('slowMo',{scale}) 把 dt 拉低 ⇒ 世界/粒子/冲击环一起变慢，普通截图才够得着爆点。
//     每帧同时抓「整帧 2208x968」+「特写 520x330@2.4x」，抓帧循环里一行像素计算都不做
//     （这台机器上一次 snap 两次 capture 就要 0.5~1.9s，循环里解码会被粒子寿命跨过去）。
//     排名交给 _rank.mjs 离线做。
//   PASS B · 1x 原速「命中即冻」+ 精确年龄档（P4-R7 那一路，主证据）
//     不用慢放：慢放 ts=0.05 时球的拖尾按未缩放 dt 狂喷，会把 alpha 池灌满、**挤掉命中自己的粒子**
//     （P4-R5 实测的取证假象）。所以 PASS B 跑 1x 原速，在 shockwave emit 的第一时间把
//     ctx.hitUntil 顶到未来并每 10ms 重挂 ⇒ timeScale()≡0、fx.step(0)，粒子停在撞击那一刻
//     —— 正是玩家看到的那一帧。之后用 __fx.step(dt) 手动推进到 16/32/48/80ms 各拍一张。
//     冻结期间 50ms 的怪物白剪影会被 performance.now() 吃掉（抓帧要 0.5~1.9s，够它过期 10 次），
//     所以 a000 那一档额外把 ctx.flashes 的 until 重挂住（**只动观察，不动游戏逻辑**，manifest 里如实登记）；
//     年龄档 16/32/48/80 则先 clear 掉剪影（P4-R7 的 NOFLASH 纪律：3 帧的剪影会盖住接触点核心窗）。
//
// 峰值帧由 _rank.mjs 按 _rank.mjs 的 ROI 口径（white+gold+magenta）排名取第一，本脚本不选帧。
import { mkdirSync, writeFileSync, readFileSync, readdirSync, rmSync, statSync } from "node:fs";
import { createHash } from "node:crypto";
import { dirname, resolve, relative, join } from "node:path";
import { fileURLToPath } from "node:url";
import { openSession, sleep, decodePng, tileCheck, PORT } from "./_lib.mjs";

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(HERE, "../../..");
const URL = "http://localhost:5173/";
const OUT = resolve(HERE);
const rel = (p) => relative(ROOT, p).replaceAll("\\", "/");
const W = +(process.env.PEAK_W || 2208), H = +(process.env.PEAK_H || 968), DSF = +(process.env.PEAK_DSF || 1);
const SCALE = Number(process.env.PEAK_SCALE || 0.02);   // PASS A 慢放倍率
const HOLD = Number(process.env.PEAK_HOLD || 40);       // PASS A 慢放续杯墙钟秒
const NBURST = Number(process.env.PEAK_NBURST || 22);   // PASS A 命中后连拍张数
const AGES = (process.env.PEAK_AGES || "0,16,32,48,80,112,144,176,208,256,320").split(",").map(Number); // PASS B 年龄档 ms
// 阶梯必须**越过**热度峰值再收尾：实测 0→80ms 热度一路单调上升（7982→10584），
// 在 80ms 收尾就等于把边界当峰值。粒子寿命 0.2~0.9s，所以铺到 320ms。
const QUIET_MS = Number(process.env.PEAK_QUIET || 45000);
const MAX_QUIET_WAIT_MS = Number(process.env.PEAK_MAXWAIT || 420000); // 最多等 7 分钟；还不静默就带警告开跑并如实记哈希
const ZOOM_W = 520, ZOOM_H = 330, ZOOM_S = 2.4;

const watchdog = setTimeout(() => { console.error("[peak] WATCHDOG hard timeout"); process.exit(3); }, 28 * 60 * 1000);

// ---------------------------------------------------------------- 源码树哈希 / 静默闸门
const SRCHASH = resolve(HERE, "../perf-baseline/_srchash.mjs");
async function hashNow() {
  const { execFileSync } = await import("node:child_process");
  const txt = execFileSync(process.execPath, [SRCHASH], { encoding: "utf8", maxBuffer: 1 << 24 });
  const j = JSON.parse(txt);
  return { treeHash: j.treeHash, fileCount: j.fileCount, t: j.t };
}
const WATCHED = [join(ROOT, "local", "src"), join(ROOT, "local", "public"), join(ROOT, "scripts"), join(ROOT, "local", "index.html")];
function srcSignature() {
  const parts = [];
  const walk = (p) => {
    let st; try { st = statSync(p); } catch { return; }
    if (st.isDirectory()) { let es = []; try { es = readdirSync(p); } catch { return; } for (const e of es.sort()) walk(join(p, e)); }
    else parts.push(p + ":" + st.mtimeMs + ":" + st.size);
  };
  for (const w of WATCHED) walk(w);
  return createHash("sha256").update(parts.join("\n")).digest("hex").slice(0, 16);
}
async function waitQuiet() {
  const t0 = Date.now();
  let sig = srcSignature(), quietSince = Date.now(), gaveUp = false;
  for (;;) {
    await sleep(3000);
    const s2 = srcSignature();
    if (s2 !== sig) { sig = s2; quietSince = Date.now(); console.log("[peak] source tree moved, waiting for quiet..."); }
    const quiet = Date.now() - quietSince;
    console.log(`[peak] quiet ${Math.round(quiet / 1000)}s / ${Math.round(QUIET_MS / 1000)}s  (waited ${Math.round((Date.now() - t0) / 1000)}s)`);
    if (quiet >= QUIET_MS) return { waitedMs: Date.now() - t0, sig, gaveUp };
    // 并行 agent 一直在改 world.js：不无限等，也不装作没看见 —— 超时后带警告开跑，哈希如实记录。
    if (Date.now() - t0 > MAX_QUIET_WAIT_MS) {
      gaveUp = true;
      console.warn(`[peak] WARN: source tree never went quiet for ${QUIET_MS}ms in ${Math.round(MAX_QUIET_WAIT_MS / 1000)}s. Proceeding with the hash recorded at capture time.`);
      return { waitedMs: Date.now() - t0, sig, gaveUp };
    }
  }
}

// ---------------------------------------------------------------- 公共工具
function rmOut(d) { for (const f of readdirSyncSafe(d)) rmSync(resolve(d, f), { force: true }); }
function readdirSyncSafe(d) { try { return readdirSync(d); } catch { return []; } }

const GUARD_INJECT = `(() => { const c = window.__bh.ctx; window.__pg = { ms: performance.now(), hits: [] };
  window.__gc = { t: 0, last: performance.now() };
  (function loop(){ const n = performance.now(); window.__gc.t += Math.min(0.05,(n-window.__gc.last)/1000) * c.timeScale(); window.__gc.last = n; requestAnimationFrame(loop); })();
  const orig = c.emit.bind(c);
  c.emit = (n, p) => { if (['hitstop','slowMo','screenShake','shockwave','screenFlash','fx','uiEvent'].includes(n))
      window.__pg.hits.push({ n, t: Math.round(performance.now()), gc: +window.__gc.t.toFixed(4), dur: p?.duration ?? null, scale: p?.scale ?? null,
        intensity: p?.intensity ?? null, pos: p?.position ? [+p.position.x.toFixed(3), +p.position.y.toFixed(3), +p.position.z.toFixed(3)] : null }); return orig(n, p); };
  return 1; })()`;

/** 页面求值 + RELOAD 守卫（并行 agent 改文件会让 Vite 整页 reload，__bh 连同注入一起消失）。 */
function guard(s) {
  let lastMs = -1;
  return async () => {
    const v = await s.evalJson("(() => ({ ms: Math.round(performance.now()), bh: !!(window.__bh), gc: window.__gc ? window.__gc.t : null, hits: window.__pg ? window.__pg.hits.length : -1 }))()")
      .catch((e) => { throw new Error("RELOAD: page gone (" + String(e).slice(0, 100) + ")"); });
    if (!v.bh) throw new Error("RELOAD: __bh gone (Vite full reload)");
    if (v.ms < lastMs) throw new Error(`RELOAD: performance.now() backwards ${lastMs} -> ${v.ms}`);
    if (v.hits < 0) throw new Error("RELOAD: __pg gone");
    lastMs = v.ms;
    return v;
  };
}
const stateExpr = `(() => { const s = __bh.state(); return { ts:+__bh.ctx.timeScale().toFixed(4), gc: window.__gc?+window.__gc.t.toFixed(4):null,
  phase:s.phase, dmg:s.dmg, combo:s.combo, kills:s.kills, coins:s.coins, fly:s.flyingBalls, hp:s.hp,
  fx: window.__fx?__fx.stats():null, ms: Math.round(performance.now()) }; })()`;

async function setupGame(s, out) {
  await s.waitFor("!!(window.__bh && window.__bh.ready)", 40000);
  await sleep(600);
  const vp = await s.evalJson("({ iw: innerWidth, ih: innerHeight, dpr: devicePixelRatio, cw: document.querySelector('#app canvas')?.width, chh: document.querySelector('#app canvas')?.height })");
  if (vp.iw !== W || vp.ih !== H) throw new Error(`viewport ${vp.iw}x${vp.ih} != ${W}x${H}`);
  if (vp.cw !== W || vp.chh !== H) throw new Error(`canvas backing store ${vp.cw}x${vp.chh} != ${W}x${H}`);
  if (out) { out.viewport = vp; out.windowBounds = s.windowBounds; }
  await s.evalJson("__bh.startLevel(1)");
  await s.evalJson("__bh.setSpeed(1)");
  await s.evalJson("__bh.forceWave(1)");
  await sleep(1100);
  await s.evalJson(GUARD_INJECT);
  return vp;
}

/**
 * 抓一帧：整帧 + 特写。
 *
 * ⚠️ 必须**串行**抓。实测：`Promise.all` 并行发「整帧」和「clip scale=2.4 的特写」时，
 * 带 scale 的 clip 抓帧会临时改渲染缩放，和并发中的整帧抓帧打架，整帧被吐成
 * **横向平铺的假图**（平铺周期 = 特写图像素宽 520×2.4 = 1248，块级 MAD≈5.6）。
 * 它不报错、尺寸还是 2208x968，肉眼只是觉得「画面重复了」—— 极易当真图交上去。
 * 串行多花 ~150ms，换整帧可信，值得。
 */
async function snap(s, dir, name, clip) {
  const t0 = Date.now();
  const st = await s.evalJson(stateExpr);
  const fullBuf = await s.grabBuf({ fromSurface: true });
  // 闸门①：整帧必须真的是 W x H
  const fi = decodePng(fullBuf);
  if (fi.w !== W || fi.h !== H) throw new Error(`FULL FRAME GATE FAILED: ${name} is ${fi.w}x${fi.h}, expected ${W}x${H}`);
  // 闸门②：不能是平铺的假整帧（尺寸对、不报错、肉眼骗人）
  const tile = tileCheck(fi);
  if (tile.tiled) throw new Error(`TILED FRAME GATE FAILED: ${name} minMAD=${tile.minMad} period=${JSON.stringify(tile.periodPx)} — 整帧是平铺假图，整轮作废`);
  const zoomBuf = clip ? await s.grabBuf({ fromSurface: true, clip }) : null;
  const fp = resolve(dir, name + ".png"), zp = clip ? resolve(dir, name + "-zoom.png") : null;
  writeFileSync(fp, fullBuf);
  let zi = null;
  if (zp) { writeFileSync(zp, zoomBuf); zi = decodePng(zoomBuf); }
  const st2 = await s.evalJson(stateExpr);
  return {
    name, full: rel(fp), fullW: fi.w, fullH: fi.h, fullBytes: fullBuf.length, tile,
    zoom: zp ? rel(zp) : null, zoomW: zi?.w ?? null, zoomH: zi?.h ?? null,
    stPre: st, stPost: st2, snapMs: Date.now() - t0,
  };
}

function clipFor(px, py) {
  return { x: Math.max(0, Math.min(W - ZOOM_W, px - ZOOM_W / 2)), y: Math.max(0, Math.min(H - ZOOM_H, py - ZOOM_H / 2)), width: ZOOM_W, height: ZOOM_H, scale: ZOOM_S };
}

// ================================================================ PASS A
async function passA() {
  const dir = resolve(OUT, "passA");
  mkdirSync(dir, { recursive: true }); rmOut(dir);
  const s = await openSession(URL, { width: W, height: H, deviceScaleFactor: DSF, screenWidth: W, screenHeight: H });
  const out = { pass: "A", note: "慢放连拍（_burst.mjs 那一路）。ts=" + SCALE, frames: [] };
  try {
    const vp = await setupGame(s, out);
    out.viewport = vp;
    const g = guard(s);
    const tgt = await s.evalJson("__bh.target()");
    if (!tgt) throw new Error("no monster");
    // 基线帧（开火前）：用来定位命中点、量「打击反馈在场景里的净增量」
    const sc0 = await s.evalJson(`(() => { const s = __bh.worldToScreen({x:${tgt.x}, y:0.35, z:${tgt.z}}); return {u:s.u, v:s.v}; })()`);
    const bx = Math.round(sc0.u * W), by = Math.round(sc0.v * H);
    out.target = tgt;
    out.baseline = await snap(s, dir, "base", clipFor(bx, by));
    out.baselineAimPx = [bx, by];
    await g();

    const keepSlow = () => s.evalJson(`__bh.ctx.emit('slowMo', {scale:${SCALE}, duration:${HOLD}})`);
    await keepSlow(); await sleep(400);
    await s.evalJson(`__bh.aimTo({x:${tgt.x},z:${tgt.z}})`);
    await keepSlow();
    await s.evalJson("__bh.fire()");

    // 快轮询等命中（不截图，只读 state）
    let hitAt = -1, i = 0;
    const t0 = Date.now();
    for (; i < 6000 && Date.now() - t0 < 240000; i++) {
      const st = await s.evalJson("(() => { const s = __bh.state(); return { dmg:s.dmg, kills:s.kills, phase:s.phase }; })()")
        .catch(() => { throw new Error("RELOAD: poll failed at i=" + i); });
      if (st.dmg > 0 || st.kills > 0) { hitAt = i; break; }
      if (i % 20 === 0) { await keepSlow(); await g(); }
      await sleep(18);
    }
    if (hitAt < 0) throw new Error("no hit within 240s");
    out.hitPollIndex = hitAt;
    out.hitGc = await s.evalJson("window.__gc.t");

    for (let k = 0; k < NBURST; k++) {
      if (k > 0) { await keepSlow(); await g(); }
      const f = await snap(s, dir, "burst-" + String(k).padStart(2, "0"), clipFor(bx, by));
      f.i = k; f.ageMs = +(((f.stPre.gc ?? 0) + (f.stPost.gc ?? 0)) / 2 - out.hitGc).toFixed(4) * 1000;
      out.frames.push(f);
      console.log(`[peak:A] ${f.name} age=${f.ageMs}ms ts=${f.stPre.ts} dmg=${f.stPre.dmg} combo=${f.stPre.combo} fx=${JSON.stringify(f.stPre.fx)} snapMs=${f.snapMs}`);
    }
    out.events = await s.evalJson("window.__pg.hits");
    out.errors = await s.evalJson("__bh.errors()");
    // 真实接触点（第一条 y<1.0 的 shockwave = game.js onHit 的 cp）
    const cp = out.events.find((e) => e.n === "shockwave" && e.pos && e.pos[1] < 1.0);
    out.contact = cp ? { x: cp.pos[0], y: cp.pos[1], z: cp.pos[2], atGc: cp.gc } : null;
    if (out.contact) {
      const q = await s.evalJson(`(() => { const s = __bh.worldToScreen({x:${out.contact.x}, y:${out.contact.y}, z:${out.contact.z}}); return {u:s.u, v:s.v}; })()`);
      out.contactPx = [Math.round(q.u * W), Math.round(q.v * H)];
      out.contactLocalInZoom = [out.contactPx[0] - (bx - ZOOM_W / 2), out.contactPx[1] - (by - ZOOM_H / 2)];
    }
    out.ok = true;
  } catch (e) {
    out.ok = false; out.error = String(e && e.stack || e).slice(0, 1500);
    console.error("[peak:A] " + out.error);
  } finally { await s.close().catch(() => {}); }
  writeFileSync(resolve(dir, "raw.json"), JSON.stringify(out, null, 2));
  return out;
}

// ================================================================ PASS B（主证据）
const FREEZE_INJECT = `(() => { const c = __bh.ctx;
  window.__hit = { frozen: 0, cp: null, at: 0, rearm: 0 };
  const orig = c.emit.bind(c);
  c.emit = (n, p) => {
    if (n === 'shockwave' && p && p.position) { const q = p.position;
      if (!window.__hit.frozen && q.y < 1.0) {          // y<1.0 过滤掉枪口/出生位置那一发
        window.__hit.frozen = 1; window.__hit.cp = { x:q.x, y:q.y, z:q.z }; window.__hit.at = performance.now();
        c.hitUntil = performance.now() + 500;
      } }
    return orig(n, p);
  };
  return 1; })()`;
// 冻结续挂：hitstop 处理器把 hitUntil 夹回 120ms，必须每 10ms 重挂。
// **额外**重挂 ctx.flashes 的 until：50ms 的怪物白剪影否则会在抓帧的 0.5~3.6s 里过期几十次，
// 冻结帧就只剩「撞击减去白剪影」——那不是玩家看到的那一帧。只动观察，不动游戏逻辑。
// flashRearm 开关：a000 拍完就关掉，之后仍然**只**续挂 hitUntil（时间轴必须一直冻在 0，
// 一旦解冻主循环的 fx.step(dt*1) 会在我手动推进之前就把撞击粒子全部飞完 ——
// 实测踩过：解冻后 a016/a032/a048/a080 的活体粒子全是 0/0/0，年龄档整条作废）。
const REARM = `(() => { const c = __bh.ctx; if (window.__hit.timer) return 1;
  window.__hit.flashRearm = 1;
  window.__hit.timer = setInterval(() => { c.hitUntil = performance.now() + 400;
    if (window.__hit.flashRearm) for (const [k,v] of c.flashes) v.until = performance.now() + 400;
    if (window.__fx && window.__fx.trail) window.__fx.trail = () => {};   // P4-R7：掐掉球的拖尾，别把 alpha 池灌爆
  }, 10); return 1; })()`;

async function passB() {
  const dir = resolve(OUT, "passB");
  mkdirSync(dir, { recursive: true }); rmOut(dir);
  const s = await openSession(URL, { width: W, height: H, deviceScaleFactor: DSF, screenWidth: W, screenHeight: H });
  const out = { pass: "B", note: "1x 原速 · 命中即冻 · 精确年龄档（主证据）", ages: AGES, frames: [] };
  try {
    const vp = await setupGame(s, out);
    out.viewport = vp;
    const g = guard(s);
    await s.evalJson(FREEZE_INJECT);
    const tgt = await s.evalJson("__bh.target()");
    if (!tgt) throw new Error("no monster");
    out.target = tgt;
    const sc0 = await s.evalJson(`(() => { const s = __bh.worldToScreen({x:${tgt.x}, y:0.35, z:${tgt.z}}); return {u:s.u, v:s.v}; })()`);
    const bx = Math.round(sc0.u * W), by = Math.round(sc0.v * H);
    out.baselineAimPx = [bx, by];
    // 基线帧：开火前、同一 clip
    out.baseline = await snap(s, dir, "base", clipFor(bx, by));
    await g();

    await s.evalJson(`__bh.aimTo({x:${tgt.x},z:${tgt.z}})`);
    await s.evalJson("__bh.fire()");

    let hit = null, lastMs = -1;
    for (let i = 0; i < 8000; i++) {
      const st = await s.evalJson("(() => { const h = window.__hit; return { f: !!(h && h.frozen), cp: h ? h.cp : null, ms: Math.round(performance.now()) }; })()")
        .catch(() => { throw new Error("RELOAD: poll failed at i=" + i); });
      if (st.ms < lastMs) throw new Error("RELOAD mid-capture");
      lastMs = st.ms;
      if (st.f) { hit = st; break; }
      await sleep(15);
    }
    if (!hit) throw new Error("no impact within 120s");
    const cp = hit.cp;
    out.contact = cp;
    const q = await s.evalJson(`(() => { const s = __bh.worldToScreen({x:${cp.x}, y:${cp.y}, z:${cp.z}}); return {u:s.u, v:s.v}; })()`);
    const cpx = Math.round(q.u * W), cpy = Math.round(q.v * H);
    out.contactPx = [cpx, cpy];
    // 以**真实接触点**为心的 clip（不是开火前的目标投影）
    const zclip = clipFor(cpx, cpy);
    out.clip = zclip;
    out.contactLocalInZoom = [cpx - zclip.x, cpy - zclip.y];
    // 闸门②：接触点必须落在 clip 里
    if (cpx - zclip.x < 24 || cpy - zclip.y < 24 || cpx - zclip.x > zclip.width - 24 || cpy - zclip.y > zclip.height - 24)
      throw new Error(`contact outside clip: local=(${cpx - zclip.x},${cpy - zclip.y}) clip=${JSON.stringify(zclip)}`);

    await s.evalJson(REARM);
    await sleep(400);   // 让浏览器把 svg 贴图上墨、让冻结稳定
    const gc0 = await s.evalJson("window.__gc.t");
    out.frozenAtGc = gc0;

    // ---- a000：冻结瞬间（白剪影保留）= 玩家看到的那一帧 ----
    const f0 = await snap(s, dir, "a000", zclip);
    f0.ageMs = 0; f0.stepsMs = 0; out.frames.push(f0);
    console.log(`[peak:B] a000 age=0ms ts=${f0.stPre.ts} fx=${JSON.stringify(f0.stPre.fx)} snapMs=${f0.snapMs}`);

    // ---- 年龄档：关掉白剪影的重挂（时间轴**继续冻在 0**），再用 __fx.step 手动推进 ----
    // 只清剪影、不解冻：解冻后主循环 fx.step(dt*1) 会先把撞击粒子全飞完（实测 a016~a080 全是 0/0/0）。
    await s.evalJson("(() => { window.__hit.flashRearm = 0; __bh.ctx.flashes.clear(); return { ts:+__bh.ctx.timeScale().toFixed(3) }; })()");
    const tsChk = await s.evalJson("+__bh.ctx.timeScale()");
    if (tsChk !== 0) throw new Error("freeze released before age ladder: timeScale=" + tsChk);
    await sleep(250);
    const f0b = await snap(s, dir, "a000-noflash", zclip);
    f0b.ageMs = 0; f0b.stepsMs = 0; f0b.noFlash = true; out.frames.push(f0b);
    console.log(`[peak:B] a000-noflash fx=${JSON.stringify(f0b.stPre.fx)}`);

    let prev = 0;
    for (let k = 1; k < AGES.length; k++) {
      const want = AGES[k];
      const d = +(want / 1000 - prev).toFixed(4);
      if (d > 0) await s.evalJson(`(() => { for (let i=0;i<${Math.round(d / 0.004)};i++) window.__fx.step(0.004); return 1; })()`);
      prev = want / 1000;
      await g();
      const f = await snap(s, dir, "a" + String(want).padStart(3, "0"), zclip);
      f.ageMs = want; f.stepsMs = +(prev * 1000).toFixed(1); f.noFlash = true;
      out.frames.push(f);
      console.log(`[peak:B] a${String(want).padStart(3, "0")} age=${want}ms fx=${JSON.stringify(f.stPre.fx)} snapMs=${f.snapMs}`);
      // 有效性闸门：**早期**年龄档必须还有活体粒子。全 0 = 时间轴没冻住 / 粒子被提前清空 ⇒ 整轮作废
      // （P4-R7 实测踩过：5 个年龄档 heat 完全相同 + 暖像素 0，就是这种「静止空画面」）
      // 晚期档（>80ms）粒子自然耗尽是合法的，只记录不判废 —— 阶梯要越过峰值再收尾。
      const fx = f.stPre.fx;
      if (want <= 80 && (!fx || (fx.add === 0 && fx.alpha === 0 && fx.rings === 0))) {
        throw new Error(`VOID: age ${want}ms has no live particles (fx=${JSON.stringify(fx)}) — timeline not frozen, discard whole pass B`);
      }
      if (f.stPre.combo < 1) throw new Error(`VOID: age ${want}ms combo=${f.stPre.combo}, no hit registered`);
    }
    out.fxDump = await s.evalJson("(() => (window.__fx && __fx.dump) ? __fx.dump() : null)()").catch(() => null);
    out.errors = await s.evalJson("__bh.errors()");
    out.ok = true;
  } catch (e) {
    out.ok = false; out.error = String(e && e.stack || e).slice(0, 1800);
    console.error("[peak:B] " + out.error);
  } finally {
    await s.evalJson("(() => { try { clearInterval(window.__hit && window.__hit.timer); } catch {} return 1; })()").catch(() => {});
    await s.close().catch(() => {});
  }
  writeFileSync(resolve(dir, "raw.json"), JSON.stringify(out, null, 2));
  return out;
}

// ================================================================ main
// 树哈希绑定策略：**交付帧来自 PASS B，所以绑定窗口只包 PASS B 那 ~40 秒**。
// PASS A（慢放连拍，~2.5 分钟）只是交叉验证，它的窗口里并行 agent 改 world.js 是常事
// （实测 3 次尝试全被 PASS A 窗口里的改动否掉，而 PASS B 窗口一直是稳的）。
// PASS A 的前后哈希照样如实记录，但不参与「本轮是否作废」的判定。
async function attempt() {
  const pre = await hashNow();
  console.log(`[peak] tree BEFORE = ${pre.treeHash} (${pre.fileCount} files)`);
  const quiet = await waitQuiet();
  const A = await passA();
  const aPost = await hashNow();
  const bPre = await hashNow();          // ← 绑定窗口开始（交付帧的树）
  const B = await passB();
  const bPost = await hashNow();         // ← 绑定窗口结束
  console.log(`[peak] tree AFTER PASS B = ${bPost.treeHash}`);
  const stableB = bPre.treeHash === bPost.treeHash;
  const stableA = pre.treeHash === aPost.treeHash;
  return { pre, aPost, bPre, bPost, stableA, stableB, quiet, A, B };
}

async function main() {
  const TRIES = Number(process.env.PEAK_TRIES || 3);
  let r = null;
  for (let t = 1; t <= TRIES; t++) {
    r = await attempt();
    if (r.stableB && r.A.ok && r.B.ok) { console.log(`[peak] attempt ${t}/${TRIES} ACCEPTED (passB tree stable)`); break; }
    console.error(`[peak] attempt ${t}/${TRIES} rejected: passB-stable=${r.stableB} A.ok=${r.A.ok} B.ok=${r.B.ok}`);
    if (t < TRIES) await sleep(4000);
  }
  const { pre, aPost, bPre, bPost, stableA, stableB, quiet, A, B } = r;
  const summary = {
    capturedAt: new Date().toISOString(),
    viewport: { width: W, height: H, deviceScaleFactor: DSF },
    cdp: { port: PORT, profile: ".chrome-headless-lead" },
    quietWaitMs: quiet.waitedMs,
    sourceTreeNeverWentQuiet: !!quiet.gaveUp,
    // 交付帧（PASS B）绑定在这两个哈希上；两者相同才有效
    srcHashPassBPre: bPre.treeHash, srcHashPassBPost: bPost.treeHash, srcTreeStableForDeliveredFrames: stableB,
    // PASS A 交叉验证的窗口哈希（如实记录，不参与作废判定）
    srcHashPre: pre.treeHash, srcHashPassAPost: aPost.treeHash, srcTreeStableDuringPassA: stableA,
    A: { ok: A.ok, frames: A.frames.length, error: A.error ?? null, contact: A.contact ?? null, contactPx: A.contactPx ?? null, hitGc: A.hitGc ?? null, errors: A.errors?.length ?? null },
    B: { ok: B.ok, frames: B.frames.length, error: B.error ?? null, contact: B.contact ?? null, contactPx: B.contactPx ?? null, clip: B.clip ?? null, errors: B.errors?.length ?? null },
  };
  writeFileSync(resolve(OUT, "capture-summary.json"), JSON.stringify(summary, null, 2));
  console.log("[peak] " + JSON.stringify(summary, null, 2));
  const ok = A.ok && B.ok && stableB && (A.errors?.length ?? 1) === 0 && (B.errors?.length ?? 1) === 0;
  if (!stableB) console.error("[peak] VOID: source tree changed during the PASS B (delivered) window");
  process.exitCode = ok ? 0 : 1;
}
main().catch((e) => { console.error("[peak] fatal:", String(e && e.stack || e).slice(0, 2000)); process.exit(1); });
