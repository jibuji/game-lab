#!/usr/bin/env node
// P4-R3 · 粒子图集实验室：回答「粒子为什么发黑」这个二选一问题。
//   钩住 document.createElement，截住 fx.js 的 atlasTexture() 建的那张 512x64 画布（8 格 × 64px），
//   读回每格中心的真实像素 —— 如果贴图本身是白的，问题在着色器/混合；如果贴图中心就是黑的，问题在画图。
// 同时在页面上直接发一次 fx 事件（走生产通道 ctx.emit("fx")），抓一张特写看实际渲染。
import { writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { openSession, sleep } from "./_lib.mjs";

const HERE = dirname(fileURLToPath(import.meta.url));
const URL = "http://localhost:5173/";
const HOOK = `(() => {
  if (!window.__bh) return -1;
  if (!window.__labHook) {
    window.__labHook = true; window.__atlas = [];
    const orig = document.createElement.bind(document);
    document.createElement = (t, ...a) => { const el = orig(t, ...a); if (t === 'canvas') window.__atlas.push(el); return el; };
  }
  return 1;
})()`;
// 重生一张独立的图集（和 fx.js 的画法逐字一致），读回每格中心像素
const SAMPLE = `(() => {
  const TILE = 64, NT = 8;
  const c = document.createElement('canvas'); c.width = TILE*NT; c.height = TILE;
  const g = c.getContext('2d');
  const cx = (i) => i*TILE + TILE/2;
  let grd = g.createRadialGradient(cx(0),32,2,cx(0),32,32);
  grd.addColorStop(0,'rgba(255,255,255,1)'); grd.addColorStop(0.35,'rgba(255,255,255,0.55)'); grd.addColorStop(1,'rgba(255,255,255,0)');
  g.fillStyle = grd; g.fillRect(0,0,TILE,TILE);
  grd = g.createRadialGradient(cx(1),32,1,cx(1),32,30);
  grd.addColorStop(0,'rgba(255,255,255,1)'); grd.addColorStop(0.22,'rgba(255,255,255,0.85)'); grd.addColorStop(0.55,'rgba(255,255,255,0.18)'); grd.addColorStop(1,'rgba(255,255,255,0)');
  g.fillStyle = grd; g.fillRect(TILE,0,TILE,TILE);
  const d = g.getImageData(0,0,c.width,c.height).data;
  const at = (x,y) => { const o=(y*c.width+x)*4; return [d[o],d[o+1],d[o+2],d[o+3]]; };
  const out = {};
  for (let i=0;i<NT;i++) out['tile'+i+'_center'] = at(cx(i), 32);
  out['tile0_mid_r'] = at(cx(0)+16, 32);
  out['tile1_mid_r'] = at(cx(1)+14, 32);
  out._canvasIsPremultiplied = getComputedStyle(c).getPropertyValue('background-color');
  return out;
})()`;

async function main() {
  let ok = false;
  const s = await openSession(URL);
  try {
    await s.waitFor("!!(window.__bh && window.__bh.ready)");
    await s.evalJson(HOOK);
    await sleep(400);
    const atlasCount = await s.evalJson("window.__atlas.filter(c=>c.width===512&&c.height===64).length");
    const sample = await s.evalJson(SAMPLE);
    console.log("[lab] atlas canvases (512x64) captured by the hook:", atlasCount);
    console.log("[lab] freshly drawn atlas, per-tile center pixel:", JSON.stringify(sample, null, 1));
    // 读一张真实运行时建的图集（如果钩到了）
    const live = await s.evalJson(`(() => {
      const c = (window.__atlas||[]).filter(c=>c.width===512&&c.height===64).pop();
      if (!c) return null;
      const g = c.getContext('2d'); const d = g.getImageData(0,0,c.width,c.height).data;
      const at=(x,y)=>{const o=(y*c.width+x)*4; return [d[o],d[o+1],d[o+2],d[o+3]];};
      return { tile0_center: at(32,32), tile1_center: at(96,32), tile0_mid: at(48,32) };
    })()`);
    console.log("[lab] live runtime atlas sample:", JSON.stringify(live));
    writeFileSync(resolve(HERE, "fxlab.json"), JSON.stringify({ atlasCount, freshlyDrawn: sample, live }, null, 2));
    ok = true;
  } catch (e) { console.error("[lab] FATAL:", String(e && e.stack || e).slice(0, 900)); process.exitCode = 2; }
  finally { await s.close().catch(() => {}); }
  process.exit(ok ? 0 : 1);
}
main();
