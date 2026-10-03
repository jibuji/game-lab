#!/usr/bin/env node
// P4-R4 靶子③ · 场内连击角标的**实拍**验证（三种画幅）
//
// 为什么必须单独拍：角标是 ctx.spawn 出来的 billboard 贴图，world.js 的 svgTexture() 走
// Image.onload **异步**上墨 —— 角标诞生后的头 ~300ms 屏幕上什么都没有（R3 §1.5 量到 234-325ms）。
// R3 的 _tower.mjs 正好在命中后立刻连拍，于是采样器读到 cbo 还在、截图里却没有角标。
// 本脚本：等到连击 ≥2 **且** 角标诞生后 ≥700ms 墙钟，再把游戏整个冻住（ctx.hitUntil 顶到未来并每 10ms 重挂），
// 然后抓全图、按角标自己的配色（近白牌面 #fffdf6 + 红框 #c4122f）在图上**找出它的外接框**，
// 再用 board.js 的真投影把 ctx 里那个对象的四角算出来，两边对照 ——
// 「对象存在」与「对象真的画出来了」是两件事，只有后者才算取证。
//
// 产出：combo-r4/<aspect>.png + combo-r4/live.json（含检测框、投影框、两者差、越界判定）
import { mkdirSync, writeFileSync, readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { openSession, sleep, decodePng } from "./_lib.mjs";
import { project } from "../../../scripts/lib/board.js";

const HERE = dirname(fileURLToPath(import.meta.url));
const URL = "http://localhost:5173/";
const OUT = resolve(HERE, "combo-r4");
const TAG = process.argv[2] || "live";
const VIEWPORTS = [
  { name: "desktop_2208x968", w: 2208, h: 968 },
  { name: "laptop_1600x900", w: 1600, h: 900 },
  { name: "phone_390x844", w: 390, h: 844, mobile: true },
];
const COMBO_U = 0.9, COMBO_V = 0.175, COMBO_Y = 2.2, COMBO_TARGET_U = 0.085;
const COMBO_VW = 300, COMBO_VH = 150;
const SAFE_U = 0.995, WARM_MS = 750;

/** 角标自己的配色：白牌面（#fffdf6，fill-opacity .94）+ 红框（#c4122f）。返回最大连通块的外接框。 */
function detectBadge(img) {
  const W = img.w, H = img.h;
  const isRed = (r, g, b) => r > 150 && r < 235 && g < 70 && b > 20 && b < 90;
  const isPlate = (r, g, b) => r > 244 && g > 240 && b > 226;
  const red = new Uint8Array(W * H), plate = new Uint8Array(W * H);
  for (let i = 0; i < W * H; i++) {
    const o = i * img.ch, r = img.data[o], g = img.data[o + 1], b = img.data[o + 2];
    if (isRed(r, g, b)) red[i] = 1;
    else if (isPlate(r, g, b)) plate[i] = 1;
  }
  // 连通块（含红框与白牌面，8 邻接）
  const seen = new Uint8Array(W * H), stack = [];
  let best = null;
  for (let i = 0; i < W * H; i++) {
    if ((!red[i] && !plate[i]) || seen[i]) continue;
    let area = 0, x0 = 1e9, x1 = -1, y0 = 1e9, y1 = -1, nRed = 0, nPlate = 0;
    stack.length = 0; stack.push(i); seen[i] = 1;
    while (stack.length) {
      const j = stack.pop(), x = j % W, y = (j / W) | 0;
      area++; x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y);
      if (red[j]) nRed++; else nPlate++;
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
        const X = x + dx, Y = y + dy;
        if (X < 0 || Y < 0 || X >= W || Y >= H) continue;
        const k = Y * W + X;
        if ((red[k] || plate[k]) && !seen[k]) { seen[k] = 1; stack.push(k); }
      }
    }
    // 角标必须**又宽又扁**（viewBox 300×150 在俯视投影下更扁）且带一圈红框
    const bw = x1 - x0 + 1, bh = y1 - y0 + 1;
    const flat = bh > 0 ? bw / bh : 0;
    const cand = { area, bbox: [x0, y0, x1, y1], w: bw, h: bh, flat: +flat.toFixed(2), nRed, nPlate, u: [+(x0 / W).toFixed(4), +((x1 + 1) / W).toFixed(4)], v: [+(y0 / H).toFixed(4), +((y1 + 1) / H).toFixed(4)] };
    if (!best || (cand.flat >= 2.2 && cand.nRed > 40 && cand.w > 60) ||
      (best && (best.flat < 2.2 || best.nRed <= 40 || best.w <= 60) && (cand.flat >= 2.2 && cand.nRed > 40 && cand.w > 60))) best = cand;
  }
  return best;
}

const INJECT = `(() => {
  const c = window.__bh.ctx;
  const orig = c.emit.bind(c);
  window.__b = { frozen: 0, t0: 0, timer: null };
  window.__thaw = () => { if (window.__b.timer) { clearInterval(window.__b.timer); window.__b.timer = null; } window.__b.frozen = 0; c.hitUntil = 0; };
  c.emit = (n, p) => {
    if (n === 'screenShake' || n === 'cameraPunch' || n === 'screenFlash') return undefined;
    return orig(n, p);
  };
  return 1; })()`;
// 冻住：把 ctx.hitUntil 顶到未来并每 10ms 重挂（hitstop 处理器会把一次性设置夹回 120ms）
const FREEZE = `(() => { const c = __bh.ctx; c.hitUntil = performance.now() + 60000; if (!window.__b.timer) window.__b.timer = setInterval(() => { c.hitUntil = performance.now() + 400; }, 10); window.__b.frozen = 1; return 1; })()`;

const READ = `(() => {
  const c = __bh.ctx;
  const cbo = [...c.objects.values()].find((o) => o.tags && o.tags.includes("cbo"));
  return { ts: +c.timeScale().toFixed(3), combo: __bh.state().combo, phase: __bh.state().phase, cbo: cbo ? { t: cbo.state?.t ?? null, x: cbo.feetPosition.x, y: cbo.feetPosition.y, z: cbo.feetPosition.z, scale: cbo.scale, wm: (cbo.vector || "").match(/width='([\\d.]+)m'/)?.[1] ?? null } : null };
})()`;

async function diag(expr) { try { return await s.evalJson(expr); } catch (e) { return { err: String(e).slice(0, 200) }; } }

async function main() {
  mkdirSync(OUT, { recursive: true });
  const s = await openSession(URL);
  const out = { note: `P4-R4 靶子③实拍。角标是 billboard 贴图，svgTexture 异步上墨要 ~300ms，所以这里**先等**角标诞生后
≥${WARM_MS}ms 墙钟再冻住（hitstop emit 里把 ctx.hitUntil 顶到未来并每 10ms 重挂）。检测口径：按角标自己的配色
（白牌面 #fffdf6 + 红框 #c4122f）取最大「又宽又扁且带红框」的连通块；投影口径：用 board.js 把 ctx 里那个对象的
四角算出来。「对象存在」≠「对象画出来了」，两份口径必须对上。`, viewports: [] };
  let ok = false;
  try {
    for (const vp of VIEWPORTS) {
      await s.bws.send("Emulation.setDeviceMetricsOverride", { width: vp.w, height: vp.h, deviceScaleFactor: 1, mobile: !!vp.mobile, screenWidth: vp.w, screenHeight: vp.h }, s.sid).catch(() => {});
      await s.waitFor("!!(window.__bh && window.__bh.ready)");
      await sleep(500);
      for (let k = 0; k < 6; k++) { if (await s.evalJson("!!window.__bh").catch(() => false)) break; if (k === 5) throw new Error("page keeps reloading"); await sleep(600); }
      await s.evalJson(INJECT);
      await s.evalJson("window.__thaw()");
      await s.evalJson("__bh.startLevel(1)");
      await s.evalJson("__bh.setSpeed(1)");
      await s.evalJson("__bh.forceWave(2)");
      await sleep(1300);
      // 单发只能打一次 → combo 停在 1，角标根本不会诞生。连发才是连击的来源（R3 的 _tower.mjs 同理）
      await s.evalJson("(() => { const S = __bh.ctx.self.state; S.balls = 8; S.ballsLeft = 8; return S.balls; })()");
      const t = await s.evalJson("__bh.target()");
      if (!t) throw new Error("no monster @ " + vp.name);
      await s.evalJson(`__bh.aimTo({x:${t.x},z:${t.z}})`);
      await s.evalJson("__bh.fire()");
      // 角标在 combo ≥2 时才诞生，所以必须等**第二发**命中才冻；冻住之后再等贴图上墨（~300ms）
      let combo = 0;
      for (let i = 0; i < 1800; i++) { combo = await s.evalJson("__bh.state().combo").catch(() => 0); if (combo >= 2) break; await sleep(20); }
      if (combo < 2) {
        // 单发打空（球先撞墙）不算失败：补一轮
        await s.evalJson("(() => { const S=__bh.ctx.self.state; S.balls = 8; S.ballsLeft = 8; return 1; })()");
        const t2 = await s.evalJson("__bh.target()");
        if (t2) { await s.evalJson(`__bh.aimTo({x:${t2.x},z:${t2.z}})`); await s.evalJson("__bh.fire()"); }
        for (let i = 0; i < 1800; i++) { combo = await s.evalJson("__bh.state().combo").catch(() => 0); if (combo >= 2) break; await sleep(20); }
      }
      if (combo < 2) { console.log(`  ${vp.name.padEnd(18)} 两轮都没打出 combo>=2（球没命中），记为未取证`); out.viewports.push({ aspect: vp.name, viewport: [vp.w, vp.h], skipped: "combo never reached 2" }); continue; }
      await s.evalJson(FREEZE);
      const tsChk = await s.evalJson("+__bh.ctx.timeScale().toFixed(3)");
      if (tsChk !== 0) throw new Error("freeze did not hold @ " + vp.name + " ts=" + tsChk);
      await sleep(WARM_MS);
      const r = await s.evalJson(READ);
      const file = resolve(OUT, `${TAG}-${vp.name}.png`);
      await s.grab(file, null);
      const img = decodePng(readFileSync(file));
      const det = detectBadge(img);
      const asp = vp.w / vp.h;
      // 投影口径：对象的世界宽（vector 的 width='X m'）× 峰值弹动 1.3
      let proj = null;
      if (r.cbo && r.cbo.wm) {
        const W = Number(r.cbo.wm), H = (W * COMBO_VH) / COMBO_VW, k = 1.3;
        const cs = [[-1, 0], [1, 0], [-1, 1], [1, 1]].map(([sx, sy]) => {
          const q = project({ x: r.cbo.x + sx * W / 2 * k, y: r.cbo.y + sy * H * k, z: r.cbo.z }, asp);
          return { u: +q.u.toFixed(4), v: +q.v.toFixed(4) };
        });
        proj = { worldW: +W.toFixed(3), popScale: k, corners: cs, uSpanBase: +COMBO_TARGET_U.toFixed(4), u: [Math.min(...cs.map((c) => c.u)), Math.max(...cs.map((c) => c.u))].map((q) => +q.toFixed(4)), v: [Math.min(...cs.map((c) => c.v)), Math.max(...cs.map((c) => c.v))].map((q) => +q.toFixed(4)) };
      }
      const inScreen = det ? det.u[0] >= 0 && det.u[1] <= 1 && det.v[0] >= 0 && det.v[1] <= 1 : false;
      const clearOfEdge = det ? det.u[1] <= SAFE_U : false;
      const rec = { aspect: vp.name, viewport: [vp.w, vp.h], img: [img.w, img.h], read: r, detected: det, projected: proj, inScreen, clearOfEdge, diag: await diag(READ + `, scene: (() => {
        const c = __bh.ctx, v = __bh.view;
        const o = [...c.objects.values()].find((q) => q.tags && q.tags.includes("cbo"));
        if (!o) return null;
        const view = v.views.get(o.id), n = view && view.node, g = view && view.group;
        const map = n && n.material && n.material.map, im = map && map.image;
        let px = null;
        try { if (im && im.getContext) { const q = im.getContext("2d").getImageData(0, 0, im.width, im.height).data; let nz = 0; for (let i = 3; i < q.length; i += 4) if (q[i] > 8) nz++; px = { w: im.width, h: im.height, nonZeroAlpha: nz }; } } catch (e) { px = "ERR " + e.message; }
        return { nodeType: n && n.type, nodeVisible: n && n.visible, mapImage: im ? (im.tagName || im.constructor.name) + " " + im.width + "x" + im.height : null, canvasPx: px, groupScale: g && { x: +g.scale.x.toFixed(3) }, groupVisible: g && g.visible, aspectCtx: c.world && c.world.camera && +c.world.camera.aspect.toFixed(4), inner: [innerWidth, innerHeight], vectorHead: (o.vector || "").slice(0, 90) };
      })()}`), file: `combo-r4/${TAG}-${vp.name}.png` };
      out.viewports.push(rec);
      console.log(`  ${vp.name.padEnd(18)} combo=${r.combo} phase=${r.phase} cbo=${r.cbo ? r.cbo.t + "@x" + r.cbo.x.toFixed(2) : "无"} | 实测框 ${det ? `u[${det.u}] v[${det.v}] ${det.w}x${det.h} flat=${det.flat} red=${det.nRed}` : "未检出"} | 投影框 ${proj ? `u[${proj.u}] v[${proj.v}]` : "-"} | 屏内=${inScreen} 不压边=${clearOfEdge}`);
      if (!r.cbo || !det || !inScreen || !clearOfEdge) ok = false; else ok = true;
    }
    out.errors = (await s.evalJson("__bh.errors()").catch(() => [])) || [];
    writeFileSync(resolve(OUT, `${TAG}.json`), JSON.stringify(out, null, 2));
    console.log(`  errors=${out.errors.length}`);
    ok = ok && out.errors.length === 0;
  } catch (e) {
    console.error("[combo-live] FATAL:", String(e && e.stack || e).slice(0, 1400));
    writeFileSync(resolve(OUT, `${TAG}.json`), JSON.stringify({ ...out, fatal: String(e && e.stack || e).slice(0, 1200) }, null, 2));
    await s.close().catch(() => {});
    process.exit(2);
  }
  await s.close().catch(() => {});
  process.exit(ok ? 0 : 1);
}
main();
