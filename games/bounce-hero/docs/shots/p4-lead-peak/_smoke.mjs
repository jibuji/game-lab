#!/usr/bin/env node
// 连通性 + 画幅 + 抓帧耗时 冒烟测试（不产出证据，只验通路）
import { resolve, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { openSession, sleep, decodePng, statsIn } from "./_lib.mjs";

const HERE = dirname(fileURLToPath(import.meta.url));
const URL = "http://localhost:5173/";
const W = +(process.env.PEAK_W || 2208), H = +(process.env.PEAK_H || 968), DSF = +(process.env.PEAK_DSF || 1);

// 硬看门狗：任何一步死等都必须在 150s 内炸掉，绝不静默挂住。
const watchdog = setTimeout(() => { console.error("[smoke] WATCHDOG: hard timeout 150s"); process.exit(3); }, 150000);
watchdog.unref?.();

const s = await openSession(URL, { width: W, height: H, deviceScaleFactor: DSF, screenWidth: W, screenHeight: H });
console.log("[smoke] browserWs =", s.browserWsUrl);
try {
  await s.waitFor("!!(window.__bh && window.__bh.ready)", 40000);
  const vp = await s.evalJson("({ iw: innerWidth, ih: innerHeight, dpr: devicePixelRatio, cw: document.querySelector('#app canvas')?.width, chh: document.querySelector('#app canvas')?.height })");
  console.log("[smoke] viewport", JSON.stringify(vp));

  // 抓帧耗时：full 与 zoom 各 5 次，量中位
  const zoomClip = { x: 700, y: 300, width: 520, height: 330, scale: 2.4 };
  const ft = [], zt = [];
  let full0 = null, zoom0 = null;
  for (let i = 0; i < 5; i++) {
    let t = Date.now();
    const fb = await s.grabBuf({ fromSurface: true });
    ft.push(Date.now() - t);
    if (!full0) { full0 = fb; await s.grab(resolve(HERE, "smoke-full.png"), { fromSurface: true }); }
    t = Date.now();
    const zb = await s.grabBuf({ fromSurface: true, clip: zoomClip });
    zt.push(Date.now() - t);
    if (!zoom0) { zoom0 = zb; await s.grab(resolve(HERE, "smoke-zoom.png"), { fromSurface: true, clip: zoomClip }); }
    await sleep(30);
  }
  const fimg = decodePng(full0), zimg = decodePng(zoom0);
  console.log(`[smoke] FULL  png = ${fimg.w}x${fimg.h}  bytes=${full0.length}  grabMs=${ft.join(",")}`);
  console.log(`[smoke] ZOOM  png = ${zimg.w}x${zimg.h}  bytes=${zoom0.length}  grabMs=${zt.join(",")}`);
  console.log("[smoke] full-ROI(300x300@centre) =", JSON.stringify(statsIn(fimg, { x: (fimg.w - 300) / 2 | 0, y: (fimg.h - 300) / 2 | 0, w: 300, h: 300 })));

  // 并发抓帧（full+zoom 同时发）耗时
  let t = Date.now();
  const [a, b] = await Promise.all([s.grabBuf({ fromSurface: true }), s.grabBuf({ fromSurface: true, clip: zoomClip })]);
  console.log(`[smoke] PARALLEL full+zoom = ${Date.now() - t}ms (serial would be ~${ft[1] + zt[1]}ms), bytes=${a.length}/${b.length}`);

  const errs = await s.evalJson("__bh.errors()");
  console.log("[smoke] consoleErrors =", errs.length);
  if (fimg.w !== W || fimg.h !== H) { console.error(`[smoke] FAIL: full frame is ${fimg.w}x${fimg.h}, expected ${W}x${H}`); process.exitCode = 1; }
  else console.log(`[smoke] OK: full frame is exactly ${fimg.w}x${fimg.h}`);
} catch (e) {
  console.error("[smoke] FATAL:", String(e && e.stack || e).slice(0, 1500));
  process.exitCode = 1;
} finally {
  await s.close().catch(() => {});
}
