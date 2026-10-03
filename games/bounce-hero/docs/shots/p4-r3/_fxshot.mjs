#!/usr/bin/env node
// P4-R3 · 粒子渲染实验台：一次截图同时看清 alpha 混合与加色混合两条路的真实像素。
//
// 走生产事件通道 ctx.emit("fx") 打三簇寿命 8s 的粒子（普通 alpha / 加色 alpha / 加色 HDR），
// 等 0.6s 让它们定住，再抓一张特写。用它来迭代 local/src/fx.js 的 FRAG/混合设置，
// 不用每次都跑一整轮真·对局连拍。
// 产出：docs/shots/p4-r3/fxlab/shot.png + fxlab/pixels.json（各簇中心/边缘的真实 RGB）
import { writeFileSync, mkdirSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { openSession, sleep } from "./_lib.mjs";
import { decodePng } from "./_lib.mjs";

const HERE = dirname(fileURLToPath(import.meta.url));
const URL = "http://localhost:5173/";
const OUT = resolve(HERE, "fxlab");
mkdirSync(OUT, { recursive: true });

// 三簇并排，**每簇一条独立的 script**（同一条 script 里三个 pop 会叠在一起，加色的 HDR 把另外两簇洗白）
// a = alpha 混合金橙 / b = 加色同色 / c = 加色 HDR。世界坐标 x = -2.2 / 0 / 2.2，z = 0
const SCRIPTS = {
  a_alpha: `fx
pop a burst=1 life=8..9 v=sdir()*.15 size=.9 col=<1,.66,.12> a=1 r=sprite(soft-disc,alpha)`,
  b_add: `fx
pop b burst=1 life=8..9 v=sdir()*.15 size=.9 col=<1,.66,.12> a=1 r=sprite(soft-disc,add)`,
  c_hdr: `fx
pop c burst=1 life=8..9 v=sdir()*.15 size=.9 col=hdr(4,3,1) a=1 r=sprite(soft-disc,add)`,
};

async function main() {
  let ok = false;
  const s = await openSession(URL);
  try {
    await s.waitFor("!!(window.__bh && window.__bh.ready)");
    await s.evalJson("__bh.startLevel(1)");
    await s.evalJson("__bh.setSpeed(1)");
    await sleep(900);
    for (const [name, x] of [["a_alpha", -2.2], ["b_add", 0], ["c_hdr", 2.2]]) {
      await s.evalJson(`__bh.ctx.emit('fx', { position: { x: ${x}, y: 0.6, z: 0 }, script: ${JSON.stringify(SCRIPTS[name])} })`);
    }
    await sleep(700);
    const sc = await s.evalJson("(() => { const s = __bh.worldToScreen({x:0,y:0.6,z:0}); return {u:s.u,v:s.v,w:innerWidth,h:innerHeight}; })()");
    const px = Math.round(sc.u * sc.w), py = Math.round(sc.v * sc.h);
    const clip = { x: Math.max(0, Math.min(sc.w - 620, px - 310)), y: Math.max(0, Math.min(sc.h - 260, py - 130)), width: 620, height: 260, scale: 2 };
    const bytes = await s.grab(resolve(OUT, "shot.png"), clip);
    // 采样：三簇各自的中心像素（应当分别是 金橙 / 金橙 / 过曝白）与簇间空地（应当是地板色）
    const img = decodePng(await import("node:fs").then((m) => m.readFileSync(resolve(OUT, "shot.png"))));
    const dpr = 1;
    const k = clip.scale * (await s.evalJson("devicePixelRatio"));
    const at = (cssX, cssY) => {
      const x = Math.round((cssX - clip.x) * k), y = Math.round((cssY - clip.y) * k);
      if (x < 0 || y < 0 || x >= img.w || y >= img.h) return null;
      const o = (y * img.w + x) * img.ch;
      return [img.data[o], img.data[o + 1], img.data[o + 2]];
    };
    const cA = await s.evalJson("(() => { const s=__bh.worldToScreen({x:-2.2,y:0.6,z:0}); return {u:s.u,v:s.v}; })()");
    const cB = await s.evalJson("(() => { const s=__bh.worldToScreen({x:0,y:0.6,z:0}); return {u:s.u,v:s.v}; })()");
    const cC = await s.evalJson("(() => { const s=__bh.worldToScreen({x:2.2,y:0.6,z:0}); return {u:s.u,v:s.v}; })()");
    const cs = (c) => [Math.round(c.u * sc.w), Math.round(c.v * sc.h)];
    const [ax, ay] = cs(cA), [bx, by] = cs(cB), [cx2, cy2] = cs(cC);
    const pixels = {
      a_alpha_center: at(ax, ay), a_alpha_off: at(ax + 8, ay),
      b_add_center: at(bx, by), b_add_off: at(bx + 8, by),
      c_hdr_center: at(cx2, cy2), c_hdr_off: at(cx2 + 8, cy2),
      floor_between: at(Math.round((ax + bx) / 2), Math.round((ay + by) / 2) + 60),
    };
    const errs = await s.evalJson("__bh.errors()");
    writeFileSync(resolve(OUT, "pixels.json"), JSON.stringify({ note: "三簇 8s 长寿命粒子的真实像素。a=alpha 混合的 soft-disc 金橙，b=加色同色，c=加色 HDR。期望：a/b ≈ (255,168,31) 金橙，c 接近过曝白，floor_between 是不含粒子的地板色。", clip, imgSize: [img.w, img.h], centers: { a: [ax, ay], b: [bx, by], c: [cx2, cy2] }, pixels, consoleErrors: errs.length }, null, 2));
    console.log("[fxlab] shot", bytes, "bytes", img.w + "x" + img.h);
    console.log("[fxlab] pixels", JSON.stringify(pixels));
    console.log("[fxlab] errors", errs.length);
    ok = errs.length === 0;
  } catch (e) { console.error("[fxlab] FATAL:", String(e && e.stack || e).slice(0, 900)); process.exitCode = 2; }
  finally { await s.close().catch(() => {}); }
  process.exit(ok ? 0 : 1);
}
main();

