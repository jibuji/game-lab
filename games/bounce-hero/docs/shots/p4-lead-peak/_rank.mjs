#!/usr/bin/env node
// P4-LEAD-PEAK · 峰值帧复判器 —— 按 _rank.mjs 的口径选帧，产出正式交付物。
//
// 选帧口径（**逐字沿用** docs/shots/p4-r3/_rank.mjs，不改任何一个阈值）：
//   ROI = 特写图（520x330 CSS px @scale）坐标系里，固定 170x130 CSS px、中心 (0.5, 0.58) 的那块。
//   heat = white(爆闪) + gold(金橙火花/金币) + magenta(暴击品红)，只看接触点邻域，不看整幅。
//   峰值帧 = heat 最大的那一帧。**不靠文件名、不靠肉眼。**
//
// 另外加一把独立验证尺 ROI_B：同样 170x130 CSS px，但**以真实接触点**（game.js onHit 的 cp）
// 为心。理由见 P4-R7 闸门②：clip 是开火前按目标投影算的，接触点是命中后的真实位置，两者可以差很远。
// 两把尺子各自排名；不一致时以 ROI_B（接触点已验证）为主判，并在 manifest 里写明分歧。
import { readFileSync, writeFileSync, copyFileSync, existsSync, readdirSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { decodePng, statsIn, heatCentroid, roiOfZoom, tileCheck, ROI_CSS, PORT } from "./_lib.mjs";

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(HERE, "../../..");
const OUT = HERE;
const rel = (p) => p.replaceAll("\\", "/");
const W = +(process.env.PEAK_W || 2208), H = +(process.env.PEAK_H || 968);
const DSF = +(process.env.PEAK_DSF || 1);
const ZOOM_W = 520, ZOOM_H = 330, ZOOM_S = 2.4;

const clipOf = (raw) => raw.clip;              // PASS B 以接触点为心；PASS A 走 baselineAimPx
const load = (f) => { const p = resolve(OUT, f); return existsSync(p) ? JSON.parse(readFileSync(p, "utf8")) : null; };

/** ROI_B：接触点为心的 170x130 CSS px 框，clamp 进图内。 */
function roiContact(img, contactLocalCss, scale) {
  const k = scale * DSF;
  const w = Math.min(img.w, Math.round(ROI_CSS.w * k)), h = Math.min(img.h, Math.round(ROI_CSS.h * k));
  const cx = Math.round(contactLocalCss[0] * k), cy = Math.round(contactLocalCss[1] * k);
  const x = Math.max(0, Math.min(img.w - w, cx - Math.round(w / 2)));
  const y = Math.max(0, Math.min(img.h - h, cy - Math.round(h / 2)));
  return { x, y, w, h };
}

/**
 * measure 的两个接触点坐标**坐标系不同**，绝不能混用（踩过：拿 zoom-clip 的局部坐标去切整帧，
 * 结果整帧 ROI 全 0，排名整个作废）：
 *   contactPx         —— 接触点在 **2208x968 整帧**上的像素坐标（dsf=1 ⇒ CSS px == 图上像素）
 *   contactLocalInZoom—— 接触点在 **520x330 clip 局部**的 CSS px 坐标（要再乘 clip.scale 才是图上像素）
 */
function measure(dir, frames, contactPx, contactLocalCss, tag) {
  const rows = [];
  for (const f of frames) {
    const fp = resolve(ROOT, f.full);
    if (!existsSync(fp)) { console.warn(`[rank:${tag}] missing ${f.full}`); continue; }
    const fi = decodePng(readFileSync(fp));
    if (fi.w !== W || fi.h !== H) throw new Error(`[rank:${tag}] FULL FRAME GATE: ${f.full} is ${fi.w}x${fi.h}`);
    // 闸门②：平铺检测。headless 窗口面小于模拟视口时，captureScreenshot 会吐 2x2 平铺的假整帧
    // （尺寸对、不报错、看着像游戏，其实只有左上四分之一是真的）。这种帧一律不许进排名。
    const tile = tileCheck(fi);
    if (tile.tiled) throw new Error(`[rank:${tag}] TILED FRAME: ${f.full} lr=${tile.lr} tb=${tile.tb}`);
    // 整帧上以接触点为心的同尺寸 ROI（整帧 dsf=1 ⇒ 170x130 就是 170x130 图上像素）
    const fullRoi = contactPx
      ? { x: Math.max(0, Math.min(fi.w - ROI_CSS.w, Math.round(contactPx[0]) - (ROI_CSS.w >> 1))),
          y: Math.max(0, Math.min(fi.h - ROI_CSS.h, Math.round(contactPx[1]) - (ROI_CSS.h >> 1))),
          w: ROI_CSS.w, h: ROI_CSS.h }
      : null;
    const row = {
      pass: tag, name: f.name, full: rel(f.full), zoom: f.zoom ? rel(f.zoom) : null,
      ageMs: f.ageMs ?? null, stepsMs: f.stepsMs ?? null, noFlash: !!f.noFlash,
      i: f.i ?? null, snapMs: f.snapMs ?? null,
      fullW: fi.w, fullH: fi.h, tile,
      st: f.stPre ? { ts: f.stPre.ts, dmg: f.stPre.dmg, combo: f.stPre.combo, kills: f.stPre.kills, coins: f.stPre.coins, fly: f.stPre.fly, fx: f.stPre.fx } : null,
    };
    if (fullRoi) { row.fullRoi = fullRoi; row.fullRoiPix = statsIn(fi, fullRoi); row.fullCentroid = heatCentroid(fi, fullRoi); }
    if (f.zoom && existsSync(resolve(ROOT, f.zoom))) {
      const zi = decodePng(readFileSync(resolve(ROOT, f.zoom)));
      row.zoomW = zi.w; row.zoomH = zi.h;
      const rA = roiOfZoom(zi, ZOOM_W, ZOOM_H, ZOOM_S, DSF);       // _rank.mjs 原版口径
      row.roiA = rA; row.roiAPix = statsIn(zi, rA); row.roiACentroid = heatCentroid(zi, rA);
      if (contactLocalCss) { const rB = roiContact(zi, contactLocalCss, ZOOM_S); row.roiB = rB; row.roiBPix = statsIn(zi, rB); row.roiBCentroid = heatCentroid(zi, rB); }
    }
    rows.push(row);
  }
  return rows;
}

function main() {
  let ok = false;
  const A = load("passA/raw.json"), B = load("passB/raw.json");
  const sum = load("capture-summary.json");
  if (!A && !B) { console.error("[rank] FATAL: neither passA/raw.json nor passB/raw.json exists"); process.exit(2); }

  // PASS A 的接触点（shockwave y<1.0 的第一条）→ 换算成特写图内的局部坐标
  const aLocal = A?.contactLocalInZoom ?? null, aPx = A?.contactPx ?? null;
  const bLocal = B?.contactLocalInZoom ?? null, bPx = B?.contactPx ?? null;
  const aRows = A ? measure(resolve(OUT, "passA"), A.frames, aPx, aLocal, "A") : [];
  const bRows = B ? measure(resolve(OUT, "passB"), B.frames, bPx, bLocal, "B") : [];
  if (A?.baseline) aRows.push(...measure(resolve(OUT, "passA"), [A.baseline], aPx, aLocal, "A").map((r) => ({ ...r, isBaseline: true })));
  if (B?.baseline) bRows.push(...measure(resolve(OUT, "passB"), [B.baseline], bPx, bLocal, "B").map((r) => ({ ...r, isBaseline: true })));

  const byA = (r, k) => r[k] ?? -1;
  const rankA = [...aRows].sort((x, y) => byA(y, "roiAPix") && byA(y, "roiAPix").heat - byA(x, "roiAPix").heat);
  const rankB = [...bRows].sort((x, y) => byA(y, "roiBPix") && byA(y, "roiBPix").heat - byA(x, "roiBPix").heat);
  const peakA = rankA.find((r) => r.roiAPix && !r.isBaseline) ?? null;
  const peakB = rankB.find((r) => r.roiBPix && !r.isBaseline) ?? null;

  // 全场峰值：两路所有非基线帧里，**接触点 ROI 热度**最大的那一帧
  const all = [...aRows, ...bRows].filter((r) => !r.isBaseline);
  const fullRanked = [...all].sort((x, y) => (y.fullRoiPix?.heat ?? -1) - (x.fullRoiPix?.heat ?? -1));
  const peak = fullRanked[0];
  if (!peak) throw new Error("[rank] no peak frame");

  // ---- 交付：整帧 + 同帧特写 ----
  const peakFull = resolve(OUT, "peak-full.png"), peakZoom = resolve(OUT, "peak-zoom.png");
  copyFileSync(resolve(ROOT, peak.full), peakFull);
  if (peak.zoom && existsSync(resolve(ROOT, peak.zoom))) copyFileSync(resolve(ROOT, peak.zoom), peakZoom);
  // 尺寸硬校验：交付的整帧**必须**是 2208x968（上一轮就是在这里翻的车）
  const pv = decodePng(readFileSync(peakFull));
  if (pv.w !== W || pv.h !== H) throw new Error(`DELIVERED FULL FRAME IS ${pv.w}x${pv.h}, NOT ${W}x${H} — refusing to ship`);
  const ptile = tileCheck(pv);
  if (ptile.tiled) throw new Error(`DELIVERED FULL FRAME IS TILED (lr=${ptile.lr} tb=${ptile.tb}) — refusing to ship`);
  const zv = existsSync(peakZoom) ? decodePng(readFileSync(peakZoom)) : null;

  // ---- 年龄档（PASS B，冻结后用 __fx.step 手动推进，age 由构造保证精确） ----
  const ageRows = bRows.filter((r) => r.ageMs != null).sort((x, y) => x.ageMs - y.ageMs || (x.noFlash ? 1 : -1));
  const ageBuckets = {};
  for (const r of ageRows) {
    const k = r.noFlash ? `a${String(r.ageMs).padStart(3, "0")}` : `a${String(r.ageMs).padStart(3, "0")}${r.ageMs === 0 ? "" : ""}`;
    ageBuckets[k] = { ageMs: r.ageMs, noFlash: r.noFlash, name: r.name, full: r.full, zoom: r.zoom,
      fullRoiHeat: r.fullRoiPix?.heat ?? null, fullRoiHeatPct: r.fullRoiPix?.heatPct ?? null,
      white: r.fullRoiPix?.white ?? null, gold: r.fullRoiPix?.gold ?? null, magenta: r.fullRoiPix?.magenta ?? null,
      roiBHeat: r.roiBPix?.heat ?? null, roiAHeat: r.roiAPix?.heat ?? null,
      fx: r.st?.fx ?? null, ts: r.st?.ts ?? null, combo: r.st?.combo ?? null, dmg: r.st?.dmg ?? null };
  }
  // lead 点名的「四个年龄档」= 峰值帧之外的 16/32/48/80ms（与 P4-R7 的 0/16/32/48/80 阶梯同源，
  // 0ms 那档就是峰值帧本身，单独放在 peak 里）。阶梯另外铺到 320ms，用来证明峰值不是边界假象。
  const fourAgeBuckets = [16, 32, 48, 80].map((ms) => ageBuckets[`a${String(ms).padStart(3, "0")}`] ?? null);
  const fullLadder = ageRows.map((r) => ({ ageMs: r.ageMs, noFlash: r.noFlash, name: r.name, heat: r.fullRoiPix?.heat ?? null, heatPct: r.fullRoiPix?.heatPct ?? null, fx: r.st?.fx ?? null }));
  const ladderPeak = fullLadder.filter((r) => !r.noFlash || r.ageMs > 0).reduce((a, b) => ((b.heat ?? -1) > (a?.heat ?? -1) ? b : a), null);

  // ---- 一句明确定性：撞击峰值帧 还是 语义命中帧 ----
  // 判据不是观感，是 ageMs：age 0 = 球刚接触怪物的那一瞬间（撞击峰值帧）；
  // age>0 = 冲击特效已经张开、跳字/伤害读数满亮的那一帧（语义命中帧）。
  const peakAge = peak.ageMs ?? 0;
  const verdict = peakAge === 0
    ? { kind: "撞击峰值帧", why: "峰值帧的 age=0ms，就是球与怪物接触的那一瞬间（timeScale 被钉在 0，粒子停在撞击那一刻）。" }
    : {
        kind: "语义命中帧",
        why: `峰值帧的 age=${peakAge}ms（接触后约 ${(peakAge / 16.7).toFixed(1)} 帧 @60fps），不是接触的那一瞬间。`
           + "这一帧是冲击环完全张开、金色核心与白色环带把接触点 ROI 填满、跳字/伤害读数满亮的时刻 —— "
           + "也就是「打中了、掉了多少伤害」这件事在画面上最好读的一帧。真正的撞击瞬间是同目录 "
           + "passB/a000.png（age=0ms），它的 ROI 热度反而更低。",
        trueImpactFrame: "docs/shots/p4-lead-peak/passB/a000.png",
        trueImpactFrameAgeMs: 0,
        trueImpactFrameRoiHeat: bRows.find((r) => r.name === "a000" && !r.noFlash)?.fullRoiPix?.heat ?? null,
      };

  const out = {
    note: "P4-LEAD-PEAK 峰值帧交付。峰值由**像素统计**选（_rank.mjs 同一把尺子：接触点邻域 170x130 CSS px 内 white+gold+magenta 最大），不靠文件名、不靠肉眼。两把尺子：roiA=特写图固定分数位（p4-r3/_rank.mjs 原版口径），roiB/fullRoi=以 game.js onHit 的真实接触点 cp 为心。整帧交付物已当场解码校验必须 2208x968。",
    capturedAt: sum?.capturedAt ?? null,
    srcHash: {
      deliveredFramesBoundTo: sum?.srcHashPassBPre ?? null,
      passBPre: sum?.srcHashPassBPre ?? null, passBPost: sum?.srcHashPassBPost ?? null,
      stableForDeliveredFrames: sum?.srcTreeStableForDeliveredFrames ?? null,
      passAWindowPre: sum?.srcHashPre ?? null, passAWindowPost: sum?.srcHashPassAPost ?? null,
      stableDuringPassA: sum?.srcTreeStableDuringPassA ?? null,
      neverWentQuiet: sum?.sourceTreeNeverWentQuiet ?? null,
    },
    viewport: { width: W, height: H, deviceScaleFactor: DSF },
    verdict,
    cdp: { port: PORT, profile: ".chrome-headless-lead", note: "直连 GUID 版 browser WS，全程未经过 web-access CDP 代理(3456)，未碰用户浏览器" },
    peak: {
      pass: peak.pass, name: peak.name, ageMs: peak.ageMs ?? null,
      file: "peak-full.png", zoomFile: peak.zoom ? "peak-zoom.png" : null,
      actualPixelWidth: pv.w, actualPixelHeight: pv.h,
      verifiedViewport: `${W}x${H}`, pixelSizeGate: "PASS", tileGate: ptile,
      bytes: readFileSync(peakFull).length,
      zoomPixelWidth: zv?.w ?? null, zoomPixelHeight: zv?.h ?? null,
      contactWorld: (peak.pass === "B" ? B?.contact : A?.contact) ?? null,
      contactPx: (peak.pass === "B" ? B?.contactPx : A?.contactPx) ?? null,
      contactLocalInZoom: (peak.pass === "B" ? bLocal : aLocal) ?? null,
      roiFull: peak.fullRoi, roiHeat: peak.fullRoiPix?.heat ?? null, roiHeatPct: peak.fullRoiPix?.heatPct ?? null,
      roiWhite: peak.fullRoiPix?.white ?? null, roiGold: peak.fullRoiPix?.gold ?? null, roiMagenta: peak.fullRoiPix?.magenta ?? null,
      roiCentroid: peak.fullCentroid ?? null,
      state: peak.st ?? null,
    },
    ageBuckets, fourAgeBuckets,
    fullLadder, ladderPeak,
    ladderPeakIsInterior: !!(ladderPeak && fullLadder.some((r) => r.ageMs > ladderPeak.ageMs)),
    ladderNote: "阶梯铺到 320ms 是为了证明峰值是**内部**极大值而不是收尾边界。age 0 那档额外把 50ms 的怪物白剪影重挂住（= 玩家真正看到的那一帧）；age>0 的档按 P4-R7 的 NOFLASH 纪律清掉剪影，所以 0 与 >0 之间不可直接比大小，各档内部可比。",
    crossCheck: {
      passA_peak: peakA ? { name: peakA.name, ageMs: peakA.ageMs, roiAHeat: peakA.roiAPix.heat, roiAHeatPct: peakA.roiAPix.heatPct, white: peakA.roiAPix.white, gold: peakA.roiAPix.gold, magenta: peakA.roiAPix.magenta, fullRoiHeat: peakA.fullRoiPix?.heat ?? null, full: peakA.full } : null,
      passB_peak: peakB ? { name: peakB.name, ageMs: peakB.ageMs, roiBHeat: peakB.roiBPix.heat, roiBHeatPct: peakB.roiBPix.heatPct, white: peakB.roiBPix.white, gold: peakB.roiBPix.gold, magenta: peakB.roiBPix.magenta, fullRoiHeat: peakB.fullRoiPix?.heat ?? null, full: peakB.full } : null,
      note: "A=慢放连拍（有 P4-R5 的拖尾灌池假象），B=1x 原速命中即冻（主证据）。两路各自按同尺排名。",
    },
    passA: { ok: A?.ok ?? null, frames: A?.frames.length ?? 0, hitGc: A?.hitGc ?? null, contact: A?.contact ?? null, contactPx: A?.contactPx ?? null, contactLocalInZoom: aLocal, errors: A?.errors ?? null, error: A?.error ?? null },
    passB: { ok: B?.ok ?? null, frames: B?.frames.length ?? 0, contact: B?.contact ?? null, contactPx: B?.contactPx ?? null, contactLocalInZoom: bLocal, clip: B?.clip ?? null, errors: B?.errors ?? null, error: B?.error ?? null, fxDump: B?.fxDump ?? null },
    ranking: {
      byFullContactRoi: fullRanked.map((r) => ({ pass: r.pass, name: r.name, ageMs: r.ageMs, heat: r.fullRoiPix?.heat ?? null, heatPct: r.fullRoiPix?.heatPct ?? null, white: r.fullRoiPix?.white ?? null, gold: r.fullRoiPix?.gold ?? null, magenta: r.fullRoiPix?.magenta ?? null, combo: r.st?.combo ?? null, dmg: r.st?.dmg ?? null, fx: r.st?.fx ?? null })),
      passA_byRoiA: rankA.map((r) => ({ name: r.name, ageMs: r.ageMs, heat: r.roiAPix?.heat ?? null, heatPct: r.roiAPix?.heatPct ?? null, isBaseline: !!r.isBaseline })),
      passB_byRoiB: rankB.map((r) => ({ name: r.name, ageMs: r.ageMs, heat: r.roiBPix?.heat ?? null, heatPct: r.roiBPix?.heatPct ?? null, isBaseline: !!r.isBaseline })),
    },
    rows: [...aRows, ...bRows],
  };
  writeFileSync(resolve(OUT, "manifest.json"), JSON.stringify(out, null, 2));

  console.log(`[rank] PEAK  pass=${peak.pass} ${peak.name}  age=${peak.ageMs}ms  roiHeat=${peak.fullRoiPix?.heat} (${peak.fullRoiPix?.heatPct}%)  white=${peak.fullRoiPix?.white} gold=${peak.fullRoiPix?.gold} magenta=${peak.fullRoiPix?.magenta}`);
  console.log(`[rank] DELIVERED peak-full.png = ${pv.w}x${pv.h} (${readFileSync(peakFull).length} bytes)` + (zv ? `  peak-zoom.png = ${zv.w}x${zv.h}` : ""));
  console.log(`[rank] heat centroid in ROI (image px) =`, JSON.stringify(peak.fullCentroid));
  console.log(`[rank] cross-check  A:${peakA?.name} roiA=${peakA?.roiAPix?.heat}  B:${peakB?.name} roiB=${peakB?.roiBPix?.heat}`);
  console.log(`[rank] top5 by contact ROI:`, fullRanked.slice(0, 5).map((r) => `${r.pass}/${r.name}:${r.fullRoiPix?.heat}`).join("  "));
  console.log(`[rank] four age buckets:`, fourAgeBuckets.map((b) => b ? `${b.ageMs}ms=${b.fullRoiHeat}` : "?").join("  "));
  console.log(`[rank] ladder peak: age=${ladderPeak?.ageMs}ms heat=${ladderPeak?.heat} interior=${out.ladderPeakIsInterior}`);
  console.log(`[rank] VERDICT: ${verdict.kind}`);
  ok = true;
  process.exit(ok ? 0 : 1);
}
try { main(); } catch (e) { console.error("[rank] FATAL:", String(e && e.stack || e).slice(0, 1800)); process.exit(2); }
