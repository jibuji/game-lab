#!/usr/bin/env node
// P4-R5 · 靶子④ 收尾：连击角标锚点的**经验扫描**。
// 为什么要扫：角标 sprite 的 depthTest 由 world.js 定（不在可写面），所以「能不能看见」
// 完全取决于锚点有没有被街景建筑挡住。离线用 board.js 的 project 算四角在屏内 ≠ 屏上可见
// （R4 就是这么把「零像素」漏掉的）。这一条直接按**屏上像素**扫，扫完给出表。
//
// 做法：造出角标对象（正常打到 combo>=2），然后逐个候选 (u,v)：
//   ① 把角标对象的 feetPosition 改成 unproject(u,v,aspect,2.2)（world.js 每帧照读，改了会生效）
//   ② 按投影外接框裁剪，数「角标自己的颜色」像素（白牌面 + 红框）
//   ③ 记录
// 最后挑「三画幅都过阈值、且不压 HUD」的候选。
import { mkdirSync, writeFileSync, readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { openSession, sleep, decodePng } from "./_lib.mjs";

const HERE = dirname(fileURLToPath(import.meta.url));
const OUT = resolve(HERE, "cbo");
const VIEWS = { desktop: [2208, 968, 1, false], laptop: [2241, 1115, 1, false], phone: [390, 844, 2, true] };
const CANDIDATES = process.env.P4_CANDS
  ? process.env.P4_CANDS.split(";").map((s) => s.split(",").map(Number))
  : [[0.70, 0.105], [0.70, 0.16], [0.66, 0.13], [0.74, 0.13], [0.78, 0.10], [0.78, 0.17],
  [0.62, 0.11], [0.62, 0.18], [0.58, 0.12], [0.82, 0.09], [0.86, 0.175], [0.66, 0.24], [0.74, 0.22]];
const ONLY = process.env.P4_ONLYVIEW;

const MOVE = (u, v) => `(() => {
  const c = __bh.ctx;
  const id = [...c.objects.values()].filter(o => o.tags && o.tags.indexOf("cbo") >= 0).map(o => o.id)[0];
  if (!id) return null;
  const o = c.objects.get(id);
  if (!o) return null;
  const a = innerWidth / Math.max(1, innerHeight);
  // board.js 的 unproject：屏幕 uv -> y=2.2 平面上的世界点
  const PITCH = 70 * Math.PI / 180, FOV = 34, Z_TOP = -7.6, Z_BOT = 9.4, WIDTH = 8.9;
  const aa = a > 0.2 ? a : 0.5625, t = Math.tan(FOV * Math.PI / 360);
  const H = (Z_BOT - Z_TOP) * Math.sin(PITCH);
  const d = Math.max(H / (2 * t), WIDTH / (2 * t * aa));
  const target = { x: 0, y: 0, z: (Z_TOP + Z_BOT) / 2 };
  const eye = { x: 0, y: Math.sin(PITCH) * d, z: target.z + Math.cos(PITCH) * d };
  let f = { x: target.x - eye.x, y: target.y - eye.y, z: target.z - eye.z };
  const fl = Math.hypot(f.x, f.y, f.z); f = { x: f.x / fl, y: f.y / fl, z: f.z / fl };
  let r = { x: -f.z, y: 0, z: f.x }; const rl = Math.hypot(r.x, r.z); r = { x: r.x / rl, y: 0, z: r.z / rl };
  const up = { x: r.y * f.z - r.z * f.y, y: r.z * f.x - r.x * f.z, z: r.x * f.y - r.y * f.x };
  const nx = 2 * ${u} - 1, ny = 1 - 2 * ${v};
  const dir = { x: f.x + r.x * nx * t * aa + up.x * ny * t, y: f.y + r.y * nx * t * aa + up.y * ny * t, z: f.z + r.z * nx * t * aa + up.z * ny * t };
  const k = (2.2 - eye.y) / dir.y;
  const wx = eye.x + dir.x * k, wz = eye.z + dir.z * k;
  if (!o.feetPosition) o.feetPosition = { x: wx, y: 2.2, z: wz };
  else { o.feetPosition.x = wx; o.feetPosition.y = 2.2; o.feetPosition.z = wz; }
  return { x: +o.feetPosition.x.toFixed(2), y: 2.2, z: +o.feetPosition.z.toFixed(2) };
})()`;

const BOX = `(() => {
  const c = __bh.ctx, views = __bh.view.views;
  const id = [...c.objects.values()].filter(o => o.tags && o.tags.indexOf("cbo") >= 0).map(o => o.id)[0];
  if (id == null) return null;
  const node = views.get(id)?.node; if (!node) return null;
  const W = innerWidth, H = innerHeight, m = node.matrixWorld.elements;
  const pts = [[-0.5, -0.5], [0.5, -0.5], [0.5, 0.5], [-0.5, 0.5]].map(([lx, ly]) =>
    __bh.worldToScreen({ x: m[0] * lx + m[4] * ly + m[12], y: m[1] * lx + m[5] * ly + m[13], z: m[2] * lx + m[6] * ly + m[14] }));
  const us = pts.map((p) => p.u), vs = pts.map((p) => p.v);
  return { W, H, u0: Math.min(...us), u1: Math.max(...us), v0: Math.min(...vs), v1: Math.max(...vs) };
})()`;

function count(img) {
  let white = 0, red = 0;
  for (let i = 0; i < img.w * img.h; i++) {
    const o = i * img.ch, r = img.data[o], g = img.data[o + 1], b = img.data[o + 2];
    if (r >= 235 && g >= 220 && b >= 205) white++;
    else if (r >= 165 && r <= 240 && g <= 95 && b <= 95) red++;
  }
  return { white, red, total: white + red };
}

async function scanView(name) {
  const [W, H, DSF, mobile] = VIEWS[name];
  const s = await openSession("http://localhost:5173/");
  const rows = [];
  try {
    await s.bws.send("Emulation.setDeviceMetricsOverride", { width: W, height: H, deviceScaleFactor: DSF, mobile }, s.sid).catch(() => {});
    await s.waitFor("!!(window.__bh && window.__bh.ready)", 30000);
    await sleep(600);
    await s.evalJson("__bh.startLevel(20)");
    await s.evalJson("(() => { const S = __bh.ctx.self.state; S.skills = Object.assign({}, S.skills, { power: 40, multi: 6 }); return 1; })()");
    await s.evalJson("__bh.setSpeed(1)");
    await s.evalJson("__bh.forceWave(9)");
    await sleep(1200);
    // 角标在停手 1.1s（COM combo_HOLD）后就退场了，所以扫的时候要能**把它叫回来**：
    // 先正常打到 combo>=3（与 _cbo.mjs 同一套循环，那套是验过能拿到对象的），
    // 之后每扫一格前先确认对象还在，不在就再打几发。
    for (let g = 0; g < 3000; g++) {
      const st = await s.evalJson("(() => { const s = __bh.state(); return { phase: s.phase, combo: s.combo }; })()");
      if (st.combo >= 3) break;
      if (st.phase === "cards") { await s.evalJson("__bh.pickCard(0)"); await sleep(100); continue; }
      if (st.phase === "aim") { await s.evalJson("__bh.demoStep()"); await sleep(60); continue; }
      if (st.phase === "over") { await s.evalJson("__bh.revive()"); await sleep(120); continue; }
      await sleep(40);
    }
    const reviveIfGone = async () => {
      for (let g = 0; g < 2500; g++) {
        const has = await s.evalJson("(() => [...__bh.ctx.objects.values()].some(o => o.tags && o.tags.indexOf('cbo') >= 0))()");
        if (has) return true;
        const st = await s.evalJson("(() => { const s = __bh.state(); return { phase: s.phase }; })()");
        if (st.phase === "cards") await s.evalJson("__bh.pickCard(0)");
        else if (st.phase === "aim") { await s.evalJson("__bh.setHp(1e9)"); await s.evalJson("__bh.demoStep()"); }
        else if (st.phase === "over") await s.evalJson("__bh.revive()");
        await sleep(45);
      }
      return false;
    };
    for (const [u, v] of CANDIDATES) {
      let wp = await s.evalJson(MOVE(u, v));
      if (!wp) {
        const diag = await s.evalJson("(() => { const c = __bh.ctx; const s = __bh.state(); const objs = [...c.objects.values()]; return { phase: s.phase, combo: s.combo, kills: s.kills, ballsLeft: s.ballsLeft, nObj: objs.length, tagSample: objs.slice(0, 40).map(o => (o.tags || []).join('+')).join(',') }; })()");
        console.log(`  [${name}] MOVE 空：${JSON.stringify(diag).slice(0, 300)}`);
        if (!(await reviveIfGone())) throw new Error(`no cbo object at u=${u} v=${v}`);
        wp = await s.evalJson(MOVE(u, v));
      }
      if (!wp) throw new Error(`no cbo object at u=${u} v=${v}`);
      await sleep(220);
      const box = await s.evalJson(BOX);
      if (!box) throw new Error("no cbo node");
      const M = Math.round(18 * DSF);
      const x0 = Math.max(0, Math.floor(box.u0 * box.W) - M), y0 = Math.max(0, Math.floor(box.v0 * box.H) - M);
      const w = Math.min(box.W - x0, Math.ceil((box.u1 - box.u0) * box.W) + M * 2);
      const h = Math.min(box.H - y0, Math.ceil((box.v1 - box.v0) * box.H) + M * 2);
      const clip = { x: x0, y: y0, width: Math.max(8, w), height: Math.max(8, h), scale: 1 };
      const f = resolve(OUT, `scan-${name}-${u}-${v}.png`);
      await s.grab(f, clip);
      const c = count(decodePng(readFileSync(f)));
      rows.push({ u, v, world: wp, box: { u0: +box.u0.toFixed(3), u1: +box.u1.toFixed(3), v0: +box.v0.toFixed(3), v1: +box.v1.toFixed(3) }, ...c, ok: c.total >= 400 });
      console.log(`  [${name}] u=${u} v=${v} world=(${wp.x},${wp.z}) 白${c.white} 红${c.red} ${c.ok ? "OK" : "--"}`);
    }
    const errs = (await s.evalJson("__bh.errors()")).length;
    return { view: name, viewport: [W, H], dsf: DSF, rows, consoleErrors: errs };
  } finally { await s.close().catch(() => {}); }
}

async function main() {
  mkdirSync(OUT, { recursive: true });
  const res = [];
  for (const n of (ONLY ? [ONLY] : Object.keys(VIEWS))) {
    let r = null, last = "";
    for (let a = 1; a <= 3 && !r; a++) { try { r = await scanView(n); } catch (e) { last = String(e && e.message || e); await sleep(1200); } }
    res.push(r || { view: n, fatal: last });
  }
  const tally = CANDIDATES.map(([u, v]) => {
    const per = res.map((r) => (r.rows || []).find((x) => x.u === u && x.v === v));
    return { u, v, okAll: per.every((p) => p && p.ok), per: per.map((p) => (p ? `${p.white + p.red}` : "ERR")) };
  }).sort((a, b) => (b.okAll - a.okAll) || (Math.min(...b.per.map(Number)) - Math.min(...a.per.map(Number))));
  writeFileSync(resolve(OUT, "cbo-scan.json"), JSON.stringify({ candidates: CANDIDATES, results: res, tally }, null, 2));
  console.log("\n[scan] 排序（okAll = 三画幅都过阈值）:");
  for (const t of tally) console.log(`  u=${t.u} v=${t.v} okAll=${t.okAll} per=${t.per.join("/")}`);
  process.exit(0);
}
main().catch((e) => { console.error("[scan] FATAL:", String(e && e.stack || e).slice(0, 1200)); process.exit(2); });
