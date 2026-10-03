// P4-R3 公共取证库：浏览器 WS 会话 + 零依赖 PNG 解码/像素统计
// 纪律（来自 P4-R2 教训）：
//   1) 判读命中瞬间只准用 zoom/（特写）与 burst/（真对局连拍）；
//   2) 峰值帧由**像素统计**挑（flash+white+gold 合计最大），不靠文件名猜；
//   3) 每个工具必须 catch + 非零 exitCode，异常不许被吞成 exit 0。
import { readFileSync, writeFileSync, mkdirSync, statSync } from "node:fs";
import { dirname } from "node:path";
import { inflateSync } from "node:zlib";
import { openTab, closeTab, sleep } from "../../../tools/lib/cdp.mjs";

export { sleep };

/** 浏览器级 WebSocket（多客户端 GUID 端点；裸 /devtools/browser 别名在多客户端下会挂死）。 */
export function browserWs() {
  const lines = readFileSync(process.env.LOCALAPPDATA + "/Google/Chrome/User Data/DevToolsActivePort", "utf8").trim().split(/\r?\n/);
  const ws = new WebSocket(`ws://127.0.0.1:${lines[0]}${lines[1]}`);
  const st = { id: 0, pend: new Map() };
  ws.onmessage = (m) => {
    const msg = JSON.parse(m.data);
    if (msg.id && st.pend.has(msg.id)) { st.pend.get(msg.id)(msg); st.pend.delete(msg.id); }
  };
  st.send = (method, params = {}, sessionId) => new Promise((res, rej) => {
    const i = ++st.id;
    st.pend.set(i, (msg) => msg.error ? rej(new Error(JSON.stringify(msg.error))) : res(msg.result));
    ws.send(JSON.stringify(sessionId ? { id: i, method, params, sessionId } : { id: i, method, params }));
    setTimeout(() => { if (st.pend.has(i)) { st.pend.delete(i); rej(new Error("timeout " + method)); } }, 15000);
  });
  st.ready = new Promise((res, rej) => { ws.onopen = res; ws.onerror = () => rej(new Error("browser ws error")); });
  st.close = () => { try { ws.close(); } catch {} };
  return st;
}

/** 开 tab + 自建 WS 会话，页面求值全部走本会话的 Runtime.evaluate（避开 proxy /eval 的间歇性 target 丢失）。 */
export async function openSession(url) {
  const tab = await openTab(url);
  const bws = browserWs();
  await bws.ready;
  const { sessionId: sid } = await bws.send("Target.attachToTarget", { targetId: tab, flatten: true });
  await bws.send("Page.enable", {}, sid).catch(() => {});
  await bws.send("Runtime.enable", {}, sid).catch(() => {});
  const front = async () => {
    await bws.send("Page.bringToFront", {}, sid).catch(() => {});
    await bws.send("Emulation.setFocusEmulationEnabled", { enabled: true }, sid).catch(() => {});
  };
  await front();
  const raw = (expression) => bws.send("Runtime.evaluate", { expression, returnByValue: true, awaitPromise: true }, sid);
  const evalJson = async (expr) => {
    const v = await raw(`JSON.stringify(${expr})`);
    if (v.exceptionDetails) throw new Error("page: " + JSON.stringify(v.exceptionDetails).slice(0, 400));
    return v.result?.value == null ? null : JSON.parse(v.result.value);
  };
  const evalJs = (expr) => raw(expr);
  const grab = async (file, clip) => {
    const r = await bws.send("Page.captureScreenshot", clip ? { format: "png", clip } : { format: "png" }, sid);
    mkdirSync(dirname(file), { recursive: true });
    writeFileSync(file, Buffer.from(r.data, "base64"));
    return statSync(file).size;
  };
  // P4-R7：只要 buffer、不落盘的版本（留一法一次要十几张，留内存里算就行）
  const grabBytes = async (clip) => {
    const r = await bws.send("Page.captureScreenshot", clip ? { format: "png", clip } : { format: "png" }, sid);
    return Buffer.from(r.data, "base64");
  };
  const waitFor = async (expr, ms = 25000, iv = 250) => {
    const t0 = Date.now();
    for (;;) {
      const v = await raw(expr);
      if (!v.exceptionDetails && v.result?.value) return true;
      if (Date.now() - t0 > ms) throw new Error("waitFor timeout: " + expr);
      await sleep(iv);
    }
  };
  const close = async () => { bws.close(); await closeTab(tab).catch(() => {}); };
  return { tab, bws, sid, raw, evalJs, evalJson, grab, grabBytes, waitFor, front, close };
}

/** 标准收尾：ok=false 必须留非零 exitCode（别把半份证据当完整证据）。 */
export function finish(ok, close) {
  return close().finally(() => process.exit(ok ? 0 : 1));
}

// ---------------------------------------------------------------- PNG 解码
// 零依赖：8bit RGB/RGBA 非隔行（Chrome captureScreenshot 的输出）。够用且不装包。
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

// 峰值判读用的分类（沿用盲评 P4-r2 §附 的阈值，保证与批评者同一把尺子）
export function classify(px) {
  const [r, g, b] = px;
  if (r >= 235 && g >= 225 && b >= 200) return "white";   // 纯白/暖白：爆闪、白字、金币高光
  if (r >= 200 && g >= 130 && b <= 110 && r - b >= 100) return "gold"; // 金橙：金币、火花
  if (r >= 200 && g <= 90 && b <= 90) return "red";
  if (r >= 170 && b >= 140 && g <= 90) return "magenta"; // 暴击品红
  if (g >= 140 && b >= 150 && r < 130) return "cool";    // 冷色底（青蓝紫）
  return "other";
}

/** 一帧的分类像素计数（整幅，不降采样——截图只有几百 KB，够快）。 */
export function frameStats(img) {
  const { w, h, ch, data } = img;
  const c = { white: 0, gold: 0, red: 0, magenta: 0, cool: 0, other: 0 };
  for (let i = 0; i < w * h; i++) {
    const o = i * ch;
    c[classify([data[o], data[o + 1], data[o + 2]])]++;
  }
  c.total = w * h;
  c.whitePct = +(100 * c.white / c.total).toFixed(3);
  c.goldPct = +(100 * c.gold / c.total).toFixed(3);
  // 冲击热力 = flash(白) + 金橙(火花/金币) + 暴击品红；峰值帧就是它最大的那张
  c.heat = c.white + c.gold + c.magenta;
  c.heatPct = +(100 * c.heat / c.total).toFixed(3);
  return c;
}
