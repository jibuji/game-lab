#!/usr/bin/env node
// 诊断「整帧被 2x2 平铺」：查真实窗口尺寸，并试验两种修法。
// 闸门：解码后比较左上/右上象限，像素几乎一样 => 就是平铺，必须判废。
import { writeFileSync } from "node:fs";
import { resolve, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { openSession, sleep, decodePng, statsIn } from "./_lib.mjs";

const HERE = dirname(fileURLToPath(import.meta.url));
const URL = "http://localhost:5173/";
const W = 2208, H = 968;

function tileScore(img) {
  // 象限相同度：取左上/右上/左下/右下四象限，按步长采样比较
  const qw = img.w >> 1, qh = img.h >> 1;
  const cmp = (ax, ay, bx, by) => {
    let same = 0, n = 0;
    for (let y = 0; y < qh; y += 7) for (let x = 0; x < qw; x += 7) {
      const a = (y * img.w + x) * img.ch, b = ((by + y) * img.w + (bx + x)) * img.ch;
      if (img.data[a] === img.data[b] && img.data[a + 1] === img.data[b + 1] && img.data[a + 2] === img.data[b + 2]) same++;
      n++;
    }
    return +(same / n).toFixed(4);
  };
  return { tl_tr: cmp(0, 0, qw, 0), tl_bl: cmp(0, 0, 0, qh), tr_br: cmp(qw, 0, qw, qh) };
}

async function probe(tag, s, opts) {
  const buf = await s.grabBuf(opts);
  const img = decodePng(buf);
  const t = tileScore(img);
  const verdict = (t.tl_tr > 0.97 && t.tl_bl > 0.97) ? "TILED (BAD)" : "OK";
  writeFileSync(resolve(HERE, `probe-${tag}.png`), buf);
  console.log(`[probe:${tag}] ${img.w}x${img.h} bytes=${buf.length} tiles(LR=${t.tl_tr} TB=${t.tl_bl}) => ${verdict}`);
  return { tag, ...t, verdict, w: img.w, h: img.h };
}

const s = await openSession(URL, { width: W, height: H, deviceScaleFactor: 1, screenWidth: W, screenHeight: H });
try {
  const w = await s.bws.send("Browser.getWindowForTarget", { targetId: s.tab }).catch((e) => ({ error: String(e) }));
  console.log("[probe] window bounds BEFORE =", JSON.stringify(w));
  await s.waitFor("!!(window.__bh && window.__bh.ready)", 40000);
  await s.evalJson("__bh.startLevel(1)").catch(() => {});
  await sleep(1500);

  await probe("a-plain", s, { fromSurface: true });
  await probe("b-beyond", s, { fromSurface: true, captureBeyondViewport: true });
  await probe("c-clip", s, { fromSurface: true, captureBeyondViewport: true, clip: { x: 0, y: 0, width: W, height: H, scale: 1 } });

  // 修法：把真实窗口撑到 2208x968，再抓
  if (w?.windowId != null) {
    const r = await s.bws.send("Browser.setWindowBounds", { windowId: w.windowId, bounds: { left: 0, top: 0, width: W, height: H } }).catch((e) => ({ error: String(e) }));
    console.log("[probe] setWindowBounds =", JSON.stringify(r));
    await sleep(1200);
    const w2 = await s.bws.send("Browser.getWindowForTarget", { targetId: s.tab }).catch((e) => ({ error: String(e) }));
    console.log("[probe] window bounds AFTER =", JSON.stringify(w2?.bounds ?? w2));
    await probe("d-winb-plain", s, { fromSurface: true });
    await probe("e-winb-beyond", s, { fromSurface: true, captureBeyondViewport: true });
  }
} catch (e) {
  console.error("[probe] FATAL:", String(e && e.stack || e).slice(0, 1200));
  process.exitCode = 1;
} finally { await s.close().catch(() => {}); }
