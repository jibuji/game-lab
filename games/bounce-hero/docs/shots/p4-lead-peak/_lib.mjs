// P4-LEAD-PEAK 取证库 —— **直连 lead 起的私有无头 Chrome**，全程不碰 web-access CDP 代理。
//
// 为什么不用 p4-r3/_lib.mjs：那一版的 openTab() 走 tools/lib/cdp.mjs 的 `PROXY`（默认
// http://localhost:3456，web-access skill 的 CDP 代理）。那个代理依赖**用户宿主 Chrome**的
// 「允许远程调试」开关，用户刚重启浏览器后开关没开，`POST /new` 一直 500
// （P4-R7 §兜底② 已经踩过一次）。本文件把整条链路换成
//   HTTP :9499/json/version  → 拿带 GUID 的 webSocketDebuggerUrl
//   ws://127.0.0.1:9499/devtools/browser/<guid>  → Target.createTarget + flatten 会话
// 裸 `/devtools/browser` 别名在多客户端下会挂死（P12 实测），所以必须用 GUID 全路径。
//
// **纪律**：本文件不 spawn、也不 kill 任何 chrome.exe。只 close 自己 createTarget 出来的 tab。
import { readFileSync, writeFileSync, mkdirSync, statSync } from "node:fs";
import { dirname } from "node:path";
import { inflateSync } from "node:zlib";

export const PORT = +(process.env.PEAK_PORT || 9499);
export const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/** 浏览器级 WebSocket（GUID 全路径，避开裸别名挂死）。 */
export function browserWs(port = PORT) {
  const st = { id: 0, pend: new Map(), _url: null };
  st.connect = async () => {
    const r = await fetch(`http://127.0.0.1:${port}/json/version`, { signal: AbortSignal.timeout(6000) });
    const j = await r.json();
    st._url = j.webSocketDebuggerUrl;
    if (!/\/devtools\/browser\/[0-9a-f-]{36}$/.test(st._url)) {
      throw new Error("not a GUID browser ws url: " + st._url);
    }
    // 注意：ready 必须在挂 onopen/onerror **之前**建好，否则 handler 装不上（会死等）。
    st.ready = new Promise((res, rej) => {
      const t = setTimeout(() => rej(new Error("browser ws connect timeout: " + st._url)), 10000);
      st._resolve = () => { clearTimeout(t); res(); };
      st._reject = (e) => { clearTimeout(t); rej(e); };
    });
    const ws = new WebSocket(st._url);
    ws.onmessage = (m) => {
      const msg = JSON.parse(m.data);
      if (msg.id && st.pend.has(msg.id)) { st.pend.get(msg.id)(msg); st.pend.delete(msg.id); }
    };
    ws.onopen = () => st._resolve();
    ws.onerror = () => st._reject(new Error("browser ws error: " + st._url));
    st.ws = ws;
    return st.ready;
  };
  st.send = (method, params = {}, sessionId) => new Promise((res, rej) => {
    const i = ++st.id;
    st.pend.set(i, (msg) => msg.error ? rej(new Error(JSON.stringify(msg.error))) : res(msg.result));
    st.ws.send(JSON.stringify(sessionId ? { id: i, method, params, sessionId } : { id: i, method, params }));
    setTimeout(() => { if (st.pend.has(i)) { st.pend.delete(i); rej(new Error("timeout " + method)); } }, 20000);
  });
  st.close = () => { try { st.ws && st.ws.close(); } catch {} };
  st.ready = st.connect();
  return st;
}

/**
 * 开 tab + flat 会话。所有页面求值走本会话的 Runtime.evaluate（不经过任何代理）。
 * metrics 传了就立刻 Emulation.setDeviceMetricsOverride（画幅在这一步就定死）。
 */
export async function openSession(url, metrics) {
  const bws = browserWs();
  await bws.ready;
  const st = { windowBounds: null };
  const { targetId } = await bws.send("Target.createTarget", { url });
  if (!targetId) throw new Error("openSession: Target.createTarget returned no targetId");
  const { sessionId: sid } = await bws.send("Target.attachToTarget", { targetId, flatten: true });
  await bws.send("Page.enable", {}, sid).catch(() => {});
  await bws.send("Runtime.enable", {}, sid).catch(() => {});
  await bws.send("Page.bringToFront", {}, sid).catch(() => {});
  await bws.send("Emulation.setFocusEmulationEnabled", { enabled: true }, sid).catch(() => {});
  if (metrics) {
    // ⚠️ 必须先把**真实窗口**撑到 metrics 尺寸，再设 device metrics。否则 headless 合成器只有
    // 一个 780x580 的窗口面却要画 2208x968 的图层，captureScreenshot 会吐出 **2x2 平铺的假整帧**
    // （实测左上/右上象限 heat 完全相等，像素相似度 0.97+；整帧看着像游戏、其实只有左上四分之一
    //  是真的，HUD 和英雄都被切没了）。它**不报错、尺寸还是对的 2208x968**，只能靠像素闸门抓。
    const w = await bws.send("Browser.getWindowForTarget", { targetId }).catch(() => null);
    if (w?.windowId != null) {
      await bws.send("Browser.setWindowBounds", { windowId: w.windowId, bounds: { left: 0, top: 0, width: metrics.width, height: metrics.height } }).catch(() => {});
      await sleep(400);
      st.windowBounds = (await bws.send("Browser.getWindowForTarget", { targetId }).catch(() => null))?.bounds ?? null;
    }
    await bws.send("Emulation.setDeviceMetricsOverride", { mobile: false, ...metrics }, sid);
    await sleep(600);
  }

  const raw = (expression) => bws.send("Runtime.evaluate", { expression, returnByValue: true, awaitPromise: true }, sid);
  const evalJson = async (expr) => {
    const v = await raw(`JSON.stringify(${expr})`);
    if (v.exceptionDetails) throw new Error("page: " + JSON.stringify(v.exceptionDetails).slice(0, 500));
    return v.result?.value == null ? null : JSON.parse(v.result.value);
  };
  const evalJs = (expr) => raw(expr);
  const shot = (opts = {}) => bws.send("Page.captureScreenshot", { format: "png", fromSurface: true, ...opts }, sid);
  const grabBuf = async (opts) => Buffer.from((await shot(opts)).data, "base64");
  const grab = async (file, opts = {}) => {
    const buf = await grabBuf(opts);
    mkdirSync(dirname(file), { recursive: true });
    writeFileSync(file, buf);
    return statSync(file).size;
  };
  const waitFor = async (expr, ms = 30000, iv = 250) => {
    const t0 = Date.now();
    for (;;) {
      const v = await raw(expr);
      if (!v.exceptionDetails && v.result?.value) return true;
      if (Date.now() - t0 > ms) throw new Error("waitFor timeout: " + expr);
      await sleep(iv);
    }
  };
  const close = async () => {
    try { bws.close(); } catch {}
    await bws.send("Target.closeTarget", { targetId }).catch(() => {});
  };
  return { tab: targetId, bws, sid, raw, evalJs, evalJson, shot, grabBuf, grab, waitFor, close, windowBounds: st.windowBounds, browserWsUrl: bws._url };
}

/**
 * **平铺检测**（画幅闸门②）。
 *
 * 坑（实测）：headless 下用 `Promise.all` **并行**发「整帧 captureScreenshot」和
 * 「clip scale=2.4 的特写 captureScreenshot」，整帧会被吐成**横向平铺的假图** ——
 * 平铺周期恰好等于特写图的像素宽（520 × 2.4 = 1248），因为带 scale 的 clip 抓帧会临时
 * 改渲染缩放，和并发中的整帧抓帧打架。它**不报错、尺寸还是对的 2208x968**，
 * 肉眼看只是「画面重复了」，很容易当真的交上去。所以：① 抓帧改串行；② 这里做像素闸门。
 *
 * 判据（不靠逐像素相等 —— 屏震 Math.random 会让两份拷贝有细微差异，逐像素相等抓不到）：
 * 把图降采样成 64x64 的块均值网格，扫所有位移 (dx,dy)，取块级平均绝对差 MAD 的最小值。
 * 正常画面 minMAD 明显 > 阈值；平铺画面在那个周期上 minMAD 接近 0。
 */
export function tileCheck(img) {
  const G = 64;
  const gw = new Float64Array(G * G * 3);
  for (let gy = 0; gy < G; gy++) {
    const y0 = Math.floor(gy * img.h / G), y1 = Math.max(y0 + 1, Math.floor((gy + 1) * img.h / G));
    for (let gx = 0; gx < G; gx++) {
      const x0 = Math.floor(gx * img.w / G), x1 = Math.max(x0 + 1, Math.floor((gx + 1) * img.w / G));
      let r = 0, g = 0, b = 0, n = 0;
      for (let y = y0; y < y1; y += 2) for (let x = x0; x < x1; x += 2) {
        const o = (y * img.w + x) * img.ch;
        r += img.data[o]; g += img.data[o + 1]; b += img.data[o + 2]; n++;
      }
      const k = (gy * G + gx) * 3;
      gw[k] = r / n; gw[k + 1] = g / n; gw[k + 2] = b / n;
    }
  }
  let best = Infinity, bx = 0, by = 0, bestH = Infinity, bxh = 0;
  for (let dy = 1; dy < G; dy++) {
    for (let dx = 1; dx < G; dx++) {
      let sad = 0, n = 0;
      for (let gy = 0; gy + dy < G; gy++) {
        for (let gx = 0; gx + dx < G; gx++) {
          const a = (gy * G + gx) * 3, b = ((gy + dy) * G + (gx + dx)) * 3;
          sad += Math.abs(gw[a] - gw[b]) + Math.abs(gw[a + 1] - gw[b + 1]) + Math.abs(gw[a + 2] - gw[b + 2]);
          n++;
        }
      }
      if (!n) continue;
      const mad = sad / (n * 3);
      if (mad < best) { best = mad; bx = dx; by = dy; }
      // 横向近周期（本坑的签名：平铺周期 = 特写图像素宽，只在水平方向重复）
      if (dy <= 3 && dx > 8 && mad < bestH) { bestH = mad; bxh = dx; }
    }
  }
  const minMad = +best.toFixed(2), minMadH = +bestH.toFixed(2);
  // 标定（见 docs/logs/lead-peak-capture.md）：正常游戏整帧 minMad≈18~20、minMadH≈同量级；
  // 并行抓帧造成的平铺假图 minMad≈8~9、minMadH 明显更低。阈值取中间。
  return {
    minMad, minMadH, periodPx: { dx: Math.round(bx * img.w / G), dy: Math.round(by * img.h / G) },
    hPeriodPx: Math.round(bxh * img.w / G),
    tiled: minMad < 12 || minMadH < 8,
  };
}

// ---------------------------------------------------------------- PNG 解码
// 零依赖：8bit RGB/RGBA 非隔行（Chrome captureScreenshot 的输出）。逻辑与
// p4-r3/_lib.mjs / p4-r7/_lib.mjs 完全一致（同一把尺子）。
export function decodePng(buf) {
  if (buf.readUInt32BE(0) !== 0x89504e47) throw new Error("not a png");
  let p = 8, w = 0, h = 0, bitDepth = 0, colorType = 0, inter = 0;
  const idat = [];
  while (p < buf.length) {
    const len = buf.readUInt32BE(p), type = buf.toString("ascii", p + 4, p + 8);
    const data = buf.subarray(p + 8, p + 8 + len);
    if (type === "IHDR") { w = data.readUInt32BE(0); h = data.readUInt32BE(4); bitDepth = data[8]; colorType = data[9]; inter = data[12]; }
    else if (type === "IDAT") idat.push(data);
    else if (type === "IEND") break;
    p += 12 + len;
  }
  if (bitDepth !== 8 || inter !== 0 || (colorType !== 2 && colorType !== 6)) throw new Error(`unsupported png: depth=${bitDepth} color=${colorType} interlace=${inter}`);
  const ch = colorType === 6 ? 4 : 3;
  const raw = inflateSync(Buffer.concat(idat));
  const stride = w * ch;
  const out = Buffer.alloc(h * stride);
  let ri = 0;
  for (let y = 0; y < h; y++) {
    const ft = raw[ri++];
    const line = raw.subarray(ri, ri + stride); ri += stride;
    const cur = out.subarray(y * stride, (y + 1) * stride);
    const prev = y ? out.subarray((y - 1) * stride, y * stride) : null;
    for (let x = 0; x < stride; x++) {
      const a = x >= ch ? cur[x - ch] : 0, b = prev ? prev[x] : 0, c = prev && x >= ch ? prev[x - ch] : 0;
      let v = line[x];
      if (ft === 1) v += a; else if (ft === 2) v += b; else if (ft === 3) v += (a + b) >> 1;
      else if (ft === 4) { const pp = a + b - c, pa = Math.abs(pp - a), pb = Math.abs(pp - b), pc = Math.abs(pp - c); v += pa <= pb && pa <= pc ? a : pb <= pc ? b : c; }
      cur[x] = v & 255;
    }
  }
  return { w, h, ch, data: out };
}

// 峰值判读用的分类：**阈值逐字沿用** p4-r3/_lib.mjs（= 盲评 P4-r2 §附），
// 保证与前几轮批评者同一把尺子。改任何一个数字这轮读数就与历史不可比。
export function classify(px) {
  const [r, g, b] = px;
  if (r >= 235 && g >= 225 && b >= 200) return "white";
  if (r >= 200 && g >= 130 && b <= 110 && r - b >= 100) return "gold";
  if (r >= 200 && g <= 90 && b <= 90) return "red";
  if (r >= 170 && b >= 140 && g <= 90) return "magenta";
  if (g >= 140 && b >= 150 && r < 130) return "cool";
  return "other";
}

/** 冲击热力 heat = white(爆闪) + gold(金橙火花/金币) + magenta(暴击品红)。 */
export function statsIn(img, r) {
  const c = { white: 0, gold: 0, magenta: 0, red: 0 };
  const x0 = Math.max(0, r.x | 0), y0 = Math.max(0, r.y | 0);
  const x1 = Math.min(img.w, (r.x | 0) + (r.w | 0)), y1 = Math.min(img.h, (r.y | 0) + (r.h | 0));
  for (let y = y0; y < y1; y++) {
    for (let x = x0; x < x1; x++) {
      const o = (y * img.w + x) * img.ch;
      const R = img.data[o], G = img.data[o + 1], B = img.data[o + 2];
      if (R >= 235 && G >= 225 && B >= 200) c.white++;
      else if (R >= 200 && G >= 130 && B <= 110 && R - B >= 100) c.gold++;
      else if (R >= 170 && B >= 140 && G <= 90) c.magenta++;
      else if (R >= 200 && G <= 90 && B <= 90) c.red++;
    }
  }
  c.total = Math.max(1, (x1 - x0) * (y1 - y0));
  c.box = { x: x0, y: y0, w: x1 - x0, h: y1 - y0 };
  c.heat = c.white + c.gold + c.magenta;
  c.heatPct = +(100 * c.heat / c.total).toFixed(3);
  c.whitePct = +(100 * c.white / c.total).toFixed(3);
  c.goldPct = +(100 * c.gold / c.total).toFixed(3);
  c.magentaPct = +(100 * c.magenta / c.total).toFixed(3);
  return c;
}

/**
 * heat 像素的**质心 + 最密 64x64 块**，用来独立验证「ROI 是不是真盖住了爆点」。
 * （P4-R7 闸门②：clip 按开火前的目标投影算，接触点是命中后的真实位置，两者可以差很远。）
 */
export function heatCentroid(img, r) {
  let sx = 0, sy = 0, n = 0;
  const x0 = Math.max(0, r.x | 0), y0 = Math.max(0, r.y | 0);
  const x1 = Math.min(img.w, (r.x | 0) + (r.w | 0)), y1 = Math.min(img.h, (r.y | 0) + (r.h | 0));
  for (let y = y0; y < y1; y++) {
    for (let x = x0; x < x1; x++) {
      const o = (y * img.w + x) * img.ch;
      const R = img.data[o], G = img.data[o + 1], B = img.data[o + 2];
      const hot = (R >= 235 && G >= 225 && B >= 200) || (R >= 200 && G >= 130 && B <= 110 && R - B >= 100) || (R >= 170 && B >= 140 && G <= 90);
      if (hot) { sx += x; sy += y; n++; }
    }
  }
  // 最密 64x64 滑窗
  const B = 64; let best = -1, bx = 0, by = 0;
  const step = 16;
  for (let y = y0; y + B <= y1; y += step) {
    for (let x = x0; x + B <= x1; x += step) {
      let c = 0;
      for (let yy = y; yy < y + B; yy++) {
        for (let xx = x; xx < x + B; xx++) {
          const o = (yy * img.w + xx) * img.ch;
          const R = img.data[o], G = img.data[o + 1], Bb = img.data[o + 2];
          if ((R >= 235 && G >= 225 && Bb >= 200) || (R >= 200 && G >= 130 && Bb <= 110 && R - Bb >= 100) || (R >= 170 && Bb >= 140 && G <= 90)) c++;
        }
      }
      if (c > best) { best = c; bx = x; by = y; }
    }
  }
  return { hotPx: n, cx: n ? +(sx / n).toFixed(1) : null, cy: n ? +(sy / n).toFixed(1) : null, densest: best >= 0 ? { x: bx, y: by, w: B, h: B, heat: best } : null };
}

/** 相对 _rank.mjs 的 ROI：以 520x330@scale 的特写图为坐标系，固定 170x130 CSS px、cy=0.58。 */
export const ROI_CSS = { w: 170, h: 130, cxFrac: 0.5, cyFrac: 0.58 };
export function roiOfZoom(img, clipW, clipH, scale, dpr) {
  const k = scale * dpr;
  const w = Math.min(img.w, Math.round(ROI_CSS.w * k));
  const h = Math.min(img.h, Math.round(ROI_CSS.h * k));
  const x = Math.max(0, Math.min(img.w - w, Math.round((ROI_CSS.cxFrac * clipW - ROI_CSS.w / 2) * k)));
  const y = Math.max(0, Math.min(img.h - h, Math.round((ROI_CSS.cyFrac * clipH - ROI_CSS.h / 2) * k)));
  return { x, y, w, h };
}

export function finish(ok, close) {
  return (async () => { try { if (close) await close(); } catch {} process.exit(ok ? 0 : 1); })();
}
