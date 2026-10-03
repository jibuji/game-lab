// P4-R5 公共测量模块：把「明度层级 / 暖芯 / 粒子分档」三件事在一张图上量出来。
//
// 设计原则（照抄盲评 P4-r4 的尺子，见 docs/critic-trials/P4-r4-blind.md）：
//   · 同一份代码既能量 R4 盲评的 A.png（= 改前），也能量本轮的真实峰值帧（= 改后）——
//     口径一致，改前改后才是同一把尺子。
//   · 只在接触点 ROI 里量。整幅统计会被护栏黄柱 / 楼顶黄条 / 怪物黄血条吃掉（盲评 P4-r2 栽过）。
//
// 三个量：
//   ① ΔV_core  白核明度层级：core 像素（V>=0.60，与盲评同判据）的平均 V 减去脚下地板的中位 V。
//      盲评实测我方 +0.075（本轮目标 >=0.20），对标品 +0.114~0.130。
//   ② ΔV_ring  环明度层级：先在径向剖面里定位冲击环所在半径，再取环带与紧邻环带内外两侧地板的中位 V 之差，
//      环内外都报，取绝对值较大的一侧；同时报环带里的 5% 分位 V（暗描边能不能被量出来就看它）。
//   ③ 暖像素占比  V>=0.50 && S>=0.15 && 12<=H<=55（琥珀→金橙）。与 R4 的 _impact.mjs 同一谓词。
//   ④ 粒子分档   按颜色族做 8 邻接连通块，按面积分 1-2 / 3-11 / 12-30 / 31+ 档（与盲评那张表同口径）。

export function rgb2hsv(r, g, b) {
  r /= 255; g /= 255; b /= 255;
  const mx = Math.max(r, g, b), mn = Math.min(r, g, b), d = mx - mn;
  let h = 0;
  if (d > 1e-6) {
    if (mx === r) h = 60 * (((g - b) / d) % 6);
    else if (mx === g) h = 60 * ((b - r) / d + 2);
    else h = 60 * ((r - g) / d + 4);
    if (h < 0) h += 360;
  }
  return [h, mx <= 1e-6 ? 0 : d / mx, mx];
}
export const isWarm = (h, s, v) => v >= 0.5 && s >= 0.15 && h >= 12 && h <= 55;

/** 盲评 P4-r2 起沿用的同一把尺子。 */
export function classify(px) {
  const [r, g, b] = px;
  if (r >= 235 && g >= 225 && b >= 200) return "white";
  if (r >= 200 && g >= 130 && b <= 110 && r - b >= 100) return "gold";
  if (r >= 200 && g <= 90 && b <= 90) return "red";
  if (r >= 170 && b >= 140 && g <= 90) return "magenta";
  if (g >= 140 && b >= 150 && r < 130) return "cool";
  return "other";
}

const pct = (arr, p) => {
  if (!arr.length) return null;
  const a = [...arr].sort((x, y) => x - y);
  const i = Math.min(a.length - 1, Math.max(0, Math.round((a.length - 1) * p)));
  return a[i];
};
const mean = (arr) => (arr.length ? arr.reduce((a, b) => a + b, 0) / arr.length : null);
const r3 = (x) => (x == null ? null : +x.toFixed(3));

/**
 * ①+②+③：以 (cx,cy)（图上像素）为接触点中心量窗口。
 * @param win  核心统计窗边长（图上像素）。盲评用 20，这里默认 20。
 * @param rad  径向剖面最大半径（图上像素），环在这一段里找。
 * @param base **命中前的同 ROI 基线帧**。给了就把「地板参照」取自基线帧的同一批像素 ——
 *             峰值帧上冲击核/白剪影/金币簇把接触点整片盖住，峰值帧里已经找不到地板了
 *             （实测：地板参照只剩 4 个像素，ΔV 完全失真）。基线帧里那一圈就是这一击之前的地面。
 */
export function measureCore(img, cx, cy, win = 20, rad = 90, base = null) {
  const { w, h, ch, data } = img;
  const at = (x, y) => {
    const o = (y * w + x) * ch;
    return [data[o], data[o + 1], data[o + 2]];
  };
  const inImg = (x, y) => x >= 0 && y >= 0 && x < w && y < h;
  // ---- 核心窗：亮像素（V>=0.60）----
  const half = win / 2;
  const coreV = [], coreHSV = [];
  let warm = 0, n = 0;
  for (let y = Math.round(cy - half); y < Math.round(cy + half); y++) {
    for (let x = Math.round(cx - half); x < Math.round(cx + half); x++) {
      if (!inImg(x, y)) continue;
      const p = at(x, y), [hh, s, v] = rgb2hsv(p[0], p[1], p[2]);
      n++;
      if (v >= 0.6) { coreV.push(v); coreHSV.push([hh, s, v]); }
      if (isWarm(hh, s, v)) warm++;
    }
  }
  // ---- 地板参照：接触点周围一圈。两种口径分别报：
  //  road  = **命中前基线帧**里同一批位置的「冷色且 V>=0.7」像素（近白的浅蓝跑道地砖）的中位 V。
  //          这是盲评那句「闪核与脚下地板的明度差」的字面口径。
  //  local = **本帧**同一圈的**全部**像素的中位 V（脚下此刻真实的背景，含任何压暗/描边）。
  //          冲击核要能读出来，靠的是压低**脚下**而不是把核调得更亮（V 已经封顶 1.0，
  //          地板 0.92 时 ΔV 的数学上限只有 0.08 —— 这就是明度层级永远拉不开的物理原因）。
  const roadV = [], localV = [];
  const FL = 1.2 * half, FH = 3.0 * half;
  for (let y = Math.max(0, Math.round(cy - FH)); y < Math.min(h, Math.round(cy + FH)); y++) {
    for (let x = Math.max(0, Math.round(cx - FH)); x < Math.min(w, Math.round(cx + FH)); x++) {
      const rr = Math.hypot(x - cx, (y - cy) / 0.9);
      if (rr < FL || rr > FH) continue;
      localV.push(rgb2hsv(...at(x, y))[2]);
      if (base && x < base.w && y < base.h) {
        const o = (y * base.w + x) * base.ch;
        const [bh, , bv] = rgb2hsv(base.data[o], base.data[o + 1], base.data[o + 2]);
        if (bh >= 165 && bh <= 262 && bv >= 0.7) roadV.push(bv);
      }
    }
  }
  // 环带里一颗路面都找不到（接触点贴着怪的血条/球）时，退回整张基线图里的路面中位
  if (base && roadV.length < 30) {
    for (let i = 0; i < base.w * base.h; i += 3) {
      const o = i * base.ch;
      const [bh, , bv] = rgb2hsv(base.data[o], base.data[o + 1], base.data[o + 2]);
      if (bh >= 165 && bh <= 262 && bv >= 0.7) roadV.push(bv);
    }
  }
  const coreMeanV = mean(coreV);
  const roadMedV = pct(roadV, 0.5);
  const localMedV = pct(localV, 0.5);
  const roadSrc = base ? (roadV.length ? "命中前基线帧的浅蓝跑道地砖" : "基线帧全图路面(环带内无路面)") : "无基线";
  // ---- ② 环：径向剖面里找「亮且暖」的局部峰 ----
  const prof = [];
  for (let r = 4; r <= rad; r++) {
    let sv = 0, ss = 0, n2 = 0;
    for (let a = 0; a < 180; a++) {
      const t = (a * Math.PI) / 90;
      const x = Math.round(cx + r * Math.cos(t)), y = Math.round(cy + r * Math.sin(t) * 0.62); // 0.62 ≈ 相机俯角 70° 的地面压扁
      if (!inImg(x, y)) continue;
      const [, s, v] = rgb2hsv(...at(x, y));
      sv += v; ss += s; n2++;
    }
    prof.push({ r, v: n2 ? sv / n2 : 0, s: n2 ? ss / n2 : 0 });
  }
  // 环 = 剖面上「比两侧邻域都亮 + 饱和度高于本地中位」的局部峰。
  // 搜索下限 r>win/2（核的半径），上限 rad*0.9 —— 冲击环在 100~300px 量级，核只有 10~20px。
  let ring = null;
  for (let i = 3; i < prof.length - 3; i++) {
    const p = prof[i];
    if (p.r <= half + 3 || p.r > rad * 0.9) continue;
    const nb = (prof[i - 3].v + prof[i - 2].v + prof[i - 1].v + prof[i + 1].v + prof[i + 2].v + prof[i + 3].v) / 6;
    const lift = p.v - nb;
    if (lift > 0.02) {
      if (!ring || lift > ring.lift) ring = { r: p.r, lift, v: p.v, s: p.s };
    }
  }
  let ringStats = null;
  if (ring) {
    const r0 = ring.r;
    const band = [], inA = [], outA = [];
    for (let y = Math.max(0, Math.round(cy - rad)); y < Math.min(h, Math.round(cy + rad)); y++) {
      for (let x = Math.max(0, Math.round(cx - rad)); x < Math.min(w, Math.round(cx + rad)); x++) {
        const dx = x - cx, dy = (y - cy) / 0.9;
        const rr = Math.hypot(dx, dy);
        if (rr < half + 1) continue;
        const v = rgb2hsv(...at(x, y))[2];
        if (rr >= r0 - 3 && rr <= r0 + 3) band.push(v);
        else if (rr >= r0 - 10 && rr <= r0 - 3.5) inA.push(v);
        else if (rr >= r0 + 3.5 && rr <= r0 + 10) outA.push(v);
      }
    }
    const bandMed = pct(band, 0.5), inMed = pct(inA, 0.5), outMed = pct(outA, 0.5);
    ringStats = {
      rPx: r0, lift: r3(ring.lift), bandPx: band.length,
      bandV: r3(bandMed), bandVp5: r3(pct(band, 0.05)), bandVp95: r3(pct(band, 0.95)),
      innerV: r3(inMed), outerV: r3(outMed),
      dV_in: bandMed != null && inMed != null ? r3(bandMed - inMed) : null,
      dV_out: bandMed != null && outMed != null ? r3(bandMed - outMed) : null,
    };
    ringStats.dV = r3(Math.max(Math.abs(ringStats.dV_in ?? 0), Math.abs(ringStats.dV_out ?? 0)));
  }
  const hueW = coreHSV.length ? coreHSV.reduce((a, c) => a + c[0] * c[1], 0) / Math.max(1e-9, coreHSV.reduce((a, c) => a + c[1], 0)) : null;
  const satW = coreHSV.length ? coreHSV.reduce((a, c) => a + c[1], 0) / coreHSV.length : null;
  return {
    center: [cx, cy], win,
    corePx: coreV.length, coreMeanV: r3(coreMeanV),
    coreHueWarmWeighted: hueW == null ? null : +hueW.toFixed(1), coreMeanSat: r3(satW),
    warmPx: warm, warmFrac: r3(n ? warm / n : 0), n,
    roadPx: roadV.length, roadMedV: r3(roadMedV), roadSource: roadSrc,
    localPx: localV.length, localMedV: r3(localMedV),
    // 头条口径：核 vs **本帧脚下**（压暗/描边作用在这一圈上，这是明度层级真正能被拉开的地方）
    dV_core: coreMeanV != null && localMedV != null ? r3(coreMeanV - localMedV) : null,
    // 盲评的字面口径：核 vs **命中前**的跑道地板（V 封顶 1.0，地板 0.92 ⇒ 数学上限 0.08）
    dV_core_road: coreMeanV != null && roadMedV != null ? r3(coreMeanV - roadMedV) : null,
    ring: ringStats,
    radialProfile: prof.filter((p) => p.r % 3 === 0 || p.r < 12).map((p) => [p.r, r3(p.v), r3(p.s)]),
  };
}

/** 8 邻接连通块（掩码由调用方给）。 */
function components(mask, w, h) {
  const seen = new Uint8Array(w * h), stack = [], out = [];
  for (let i = 0; i < w * h; i++) {
    if (!mask[i] || seen[i]) continue;
    let area = 0, bx0 = 1e9, bx1 = -1, by0 = 1e9, by1 = -1, sr = 0, sg = 0, sb = 0;
    stack.length = 0; stack.push(i); seen[i] = 1;
    while (stack.length) {
      const j = stack.pop();
      const x = j % w, y = (j / w) | 0;
      area++; bx0 = Math.min(bx0, x); bx1 = Math.max(bx1, x); by0 = Math.min(by0, y); by1 = Math.max(by1, y);
      const o = j * 4;
      sr += mask[o]; sg += mask[o + 1]; sb += mask[o + 2];
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
        if (!dx && !dy) continue;
        const X = x + dx, Y = y + dy;
        if (X < 0 || Y < 0 || X >= w || Y >= h) continue;
        const k = Y * w + X;
        if (mask[k] && !seen[k]) { seen[k] = 1; stack.push(k); }
      }
    }
    const [hue, sat, val] = rgb2hsv(sr / area, sg / area, sb / area);
    out.push({ area, bbox: [bx0, by0, bx1 - bx0 + 1, by1 - by0 + 1], hue: +hue.toFixed(0), sat: +sat.toFixed(2), val: +val.toFixed(2), warm: isWarm(hue, sat, val) });
  }
  return out;
}

/**
 * ④ 粒子分档：把窗口裁成 w×h 的小图，按颜色族做连通块，按面积分档。
 * 族：white（爆闪/白芒/白字）· gold（金橙火花/碎屑/金币）· mint（绿/青的碎屑与尘土）· magenta（暴击）。
 * 注意：白族会把「白到淡蓝的地砖棋盘格」也算进去（盲评 P4-r4 自己也说白族 7663px² 里大部分是闪核+白芒），
 *      所以给了两种读法：
 *        · absolute：整窗直接数（与盲评那张表同口径，可跨图比，但含静态布景）
 *        · diff：传 baseImg（同 ROI 的命中**前**基线帧）时，只数「基线里不是这个颜色」的像素 ——
 *          掩码 = 分类命中 且 与基线同位置逐通道差 >= 24。静态棋盘格/楼面黄条/血条被排除，
 *          剩下的才是这一拍新画上去的粒子。**可数性必须用这个口径**（R3 §8 纪律 7/8）。
 */
export function particleBands(img, cx, cy, winW, winH, baseImg = null, dThr = 24) {
  const x0 = Math.max(0, Math.min(img.w - winW, Math.round(cx - winW / 2)));
  const y0 = Math.max(0, Math.min(img.h - winH, Math.round(cy - winH / 2)));
  const w = Math.min(winW, img.w - x0), h = Math.min(winH, img.h - y0);
  const baseAt = baseImg ? (x, y) => {
    if (x < 0 || y < 0 || x >= baseImg.w || y >= baseImg.h) return null;
    const o = (y * baseImg.w + x) * baseImg.ch;
    return [baseImg.data[o], baseImg.data[o + 1], baseImg.data[o + 2]];
  } : null;
  const fam = { white: [], gold: [], mint: [], magenta: [] };
  const fdiff = { white: [], gold: [], mint: [], magenta: [] };
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const o = ((y + y0) * img.w + (x + x0)) * img.ch;
    const p = [img.data[o], img.data[o + 1], img.data[o + 2]];
    const k = classify(p);
    const idx = (y * w + x) * 4;
    if (k !== "white" && k !== "gold" && k !== "cool" && k !== "magenta") continue;
    if (k === "cool") {
      const [, s] = rgb2hsv(p[0], p[1], p[2]);
      if (s < 0.2) continue;                       // 淡蓝地砖不算「薄荷绿碎片」
    }
    fam[k === "cool" ? "mint" : k][idx] = p[0];
    fam[k === "cool" ? "mint" : k][idx + 1] = p[1];
    fam[k === "cool" ? "mint" : k][idx + 2] = p[2];
    if (baseAt) {
      const b = baseAt(x + x0, y + y0);
      if (b) {
        const d = Math.max(Math.abs(p[0] - b[0]), Math.abs(p[1] - b[1]), Math.abs(p[2] - b[2]));
        if (d >= dThr) { const f = fdiff[k === "cool" ? "mint" : k]; f[idx] = p[0]; f[idx + 1] = p[1]; f[idx + 2] = p[2]; }
      }
    }
  }
  const bandOf = (arr) => {
    const c = components(arr, w, h);
    const b = (lo, hi) => { const s = c.filter((k) => k.area >= lo && (hi ? k.area < hi : true)); return { n: s.length, px: s.reduce((a, k) => a + k.area, 0), warm: s.filter((k) => k.warm).length }; };
    return { total: c.length, "1-2": b(1, 3), "3-11": b(3, 12), "12-30": b(12, 31), "31+": b(31, 0), top: c.slice(0, 5) };
  };
  return {
    window: [x0, y0, w, h], hasBase: !!baseImg,
    absolute: { white: bandOf(fam.white), gold: bandOf(fam.gold), mint: bandOf(fam.mint), magenta: bandOf(fam.magenta) },
    diff: baseImg ? { white: bandOf(fdiff.white), gold: bandOf(fdiff.gold), mint: bandOf(fdiff.mint), magenta: bandOf(fdiff.magenta) } : null,
  };
}

/** 整帧热度（R3 起的峰值排序口径）：白+金+品红。 */
export function heat(img) {
  let white = 0, gold = 0, magenta = 0;
  for (let i = 0; i < img.w * img.h; i++) {
    const o = i * img.ch;
    const k = classify([img.data[o], img.data[o + 1], img.data[o + 2]]);
    if (k === "white") white++; else if (k === "gold") gold++; else if (k === "magenta") magenta++;
  }
  return { white, gold, magenta, heat: white + gold + magenta };
}
