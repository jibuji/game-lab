#!/usr/bin/env node
// P4-R3 · 峰值帧复判器：只统计**接触点邻域**，不统计整幅。
//
// 为什么需要：整幅图的热力被布景吃掉 —— 两侧护栏的黄色立柱、楼顶的黄条、
// 怪物自己的黄血条，全都是「金色像素」。R2 的盲评就吃过这个亏（金色像素峰值格
// 落在静态布景上而不是爆点上）。所以这里按 clip 矩形换算出一个接触点 ROI
// （放大 2.4 倍的特写图上，以命中点为中心的一块），只数 ROI 里的白/金/品红。
//
// 产出：docs/shots/p4-r3/burst/roi-rank.json（每帧 ROI 计数 + 排名 + 判读结论）
import { readFileSync, writeFileSync, readdirSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { decodePng, frameStats } from "./_lib.mjs";

const HERE = dirname(fileURLToPath(import.meta.url));
const BURST = resolve(HERE, "burst");

// ROI 定义（CSS px，窗口坐标系）：以命中点为中心 170x130 —— 只盖接触点/怪物上半身/跳字，
// 刻意避开两侧护栏的黄柱（那是静态布景，不是打击反馈）
const ROI_CSS = { w: 170, h: 130, cxFrac: 0.5, cyFrac: 0.58 };

function roiOf(img, scale, dpr) {
  const k = scale * dpr; // clip.scale × devicePixelRatio = 图上像素/CSS px
  const w = Math.min(img.w, Math.round(ROI_CSS.w * k));
  const h = Math.min(img.h, Math.round(ROI_CSS.h * k));
  const x = Math.max(0, Math.min(img.w - w, Math.round((ROI_CSS.cxFrac * 520 - ROI_CSS.w / 2) * k)));
  const y = Math.max(0, Math.min(img.h - h, Math.round((ROI_CSS.cyFrac * 330 - ROI_CSS.h / 2) * k)));
  return { x, y, w, h };
}

function statsIn(img, r) {
  const c = { white: 0, gold: 0, magenta: 0, red: 0 };
  for (let yy = r.y; yy < r.y + r.h; yy++) {
    for (let xx = r.x; xx < r.x + r.w; xx++) {
      const o = (yy * img.w + xx) * img.ch;
      const R = img.data[o], G = img.data[o + 1], B = img.data[o + 2];
      if (R >= 235 && G >= 225 && B >= 200) c.white++;
      else if (R >= 200 && G >= 130 && B <= 110 && R - B >= 100) c.gold++;
      else if (R >= 170 && B >= 140 && G <= 90) c.magenta++;
      else if (R >= 200 && G <= 90 && B <= 90) c.red++;
    }
  }
  c.total = r.w * r.h;
  c.heat = c.white + c.gold + c.magenta;
  c.heatPct = +(100 * c.heat / c.total).toFixed(3);
  c.whitePct = +(100 * c.white / c.total).toFixed(3);
  c.goldPct = +(100 * c.gold / c.total).toFixed(3);
  return c;
}

function main() {
  let ok = false;
  try {
    const man = JSON.parse(readFileSync(resolve(BURST, "manifest.json"), "utf8"));
    const dpr = man.viewport?.dpr ?? (man.frames?.[0] ? 2 : 1);
    const files = readdirSync(BURST).filter((f) => /^zoom-hit-\d+\.png$/.test(f)).sort();
    if (!files.length) throw new Error("no zoom-hit-*.png in " + BURST);
    const rows = [];
    for (const f of files) {
      const fr = man.frames.find((x) => x.zoom.endsWith(f));
      const img = decodePng(readFileSync(resolve(BURST, f)));
      const roi = roiOf(img, man.clip.scale, dpr);
      const roiPix = statsIn(img, roi);
      const fullPix = frameStats(img);
      rows.push({ f, i: fr?.i ?? null, ms: fr?.state?.ms ?? null, ts: fr?.state?.ts ?? null,
        fx: fr?.state?.fx ?? null, kills: fr?.state?.kills ?? null, dmg: fr?.state?.dmg ?? null,
        imgW: img.w, imgH: img.h, roi, roiPix, fullHeat: fullPix.heat });
    }
    const ranked = [...rows].sort((a, b) => b.roiPix.heat - a.roiPix.heat);
    const pre = rows.filter((r) => r.fx && r.fx.add === 0 && r.fx.alpha === 0 && r.fx.rings === 0);
    const preHeat = pre.length ? Math.max(...pre.map((r) => r.roiPix.heat)) : 0;
    const peak = ranked[0];
    const out = {
      note: "峰值帧复判：只统计接触点邻域 ROI（特写图 520x330@2.4x 坐标系里以命中点为中心 170x130 CSS px，cy 取 0.58，刻意避开两侧护栏黄柱）。分类阈值沿用盲评 P4-r2。heat=white+gold+magenta。preHitMaxRoiHeat 取同一场景里 add/alpha/rings 全为 0 的静帧（撞击早飞完了，ROI 里只剩布景），peakOverPre 即打击反馈在 ROI 里的净增量。",
      clip: man.clip, viewport: man.viewport ?? { dpr }, hitSample: man.hitSample,
      preHitMaxRoiHeat: preHeat, quietFrames: pre.map((r) => r.f),
      peak: { f: peak.f, i: peak.i, roiPix: peak.roiPix, roi: peak.roi, fx: peak.fx },
      peakOverPre: preHeat ? +(peak.roiPix.heat / preHeat).toFixed(2) : null,
      ranking: ranked.map((r) => ({ f: r.f, i: r.i, ts: r.ts, heat: r.roiPix.heat, heatPct: r.roiPix.heatPct, white: r.roiPix.white, gold: r.roiPix.gold, magenta: r.roiPix.magenta, add: r.fx?.add, alpha: r.fx?.alpha, rings: r.fx?.rings })),
      rows,
    };
    writeFileSync(resolve(BURST, "roi-rank.json"), JSON.stringify(out, null, 2));
    console.log("[rank] PEAK", peak.f, "roiHeat=" + peak.roiPix.heat, `(${peak.roiPix.heatPct}%)`,
      "white=" + peak.roiPix.white, "gold=" + peak.roiPix.gold, "magenta=" + peak.roiPix.magenta,
      "preHitMax=" + preHeat, "ratio=" + out.peakOverPre);
    console.log("[rank] top5:", ranked.slice(0, 5).map((r) => `${r.f}:${r.roiPix.heat}`).join("  "));
    ok = true;
  } catch (e) {
    console.error("[rank] FATAL:", String(e && e.stack || e).slice(0, 1200));
    process.exitCode = 2;
  }
  process.exit(ok ? 0 : 1);
}
main();
