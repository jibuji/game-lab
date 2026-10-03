// web-access skill 的 CDP Proxy（http://localhost:3456）极简客户端 —— 零 npm 依赖（Node 22+ 原生 fetch）。
// 启动前置（必须）：
//   node "C:\Users\T14P\.agents\skills\web-access\scripts\check-deps.mjs" --browser chrome
// 参考：~/.agents/skills/web-access/references/cdp-api.md
import { stat, mkdir } from "node:fs/promises";
import { dirname } from "node:path";

export const PROXY = process.env.CDP_PROXY || "http://localhost:3456";

export async function req(path, { method = "GET", body, timeoutMs = 20000 } = {}) {
  const ctl = new AbortController();
  const timer = setTimeout(() => ctl.abort(), timeoutMs);
  try {
    const r = await fetch(PROXY + path, { method, body, signal: ctl.signal });
    const text = await r.text();
    if (!r.ok) throw new Error(`CDP ${method} ${path} -> HTTP ${r.status}: ${text.slice(0, 400)}`);
    try { return JSON.parse(text); } catch { return text; }
  } finally {
    clearTimeout(timer);
  }
}

export const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

export async function health() { return req("/health"); }
export async function listTargets() { return req("/targets"); }

/** 新建后台 tab，返回 targetId。URL 走 POST body（含 query 也不会被切分）。 */
export async function openTab(url) {
  const j = await req("/new", { method: "POST", body: url, timeoutMs: 40000 });
  const id = j?.targetId;
  if (!id) throw new Error(`openTab: no targetId in ${JSON.stringify(j).slice(0, 300)}`);
  return id;
}

export async function closeTab(target) {
  try { return await req(`/close?target=${encodeURIComponent(target)}`); } catch { return null; }
}

export async function navigate(target, url) {
  return req(`/navigate?target=${encodeURIComponent(target)}`, { method: "POST", body: url, timeoutMs: 40000 });
}

/** 在页面里执行 JS 表达式，返回其值（必须可序列化）。 */
export async function evalJs(target, code) {
  const j = await req(`/eval?target=${encodeURIComponent(target)}`, { method: "POST", body: code, timeoutMs: 30000 });
  if (j && typeof j === "object" && j.error) throw new Error(`eval error: ${JSON.stringify(j.error).slice(0, 500)} (code: ${code.slice(0, 120)})`);
  return j && typeof j === "object" && "value" in j ? j.value : j;
}

/** 执行表达式并把结果 JSON 传输回来（大对象也安全）。 */
export async function evalJson(target, expr) {
  const v = await evalJs(target, `JSON.stringify(${expr})`);
  return v == null ? null : JSON.parse(v);
}

/** 轮询直到表达式为真（或超时抛错）。 */
export async function waitFor(target, expr, timeoutMs = 15000, intervalMs = 200) {
  const t0 = Date.now();
  for (;;) {
    let ok = false;
    try { ok = !!(await evalJs(target, expr)); } catch { ok = false; }
    if (ok) return true;
    if (Date.now() - t0 > timeoutMs) throw new Error(`waitFor timeout (${timeoutMs}ms): ${expr}`);
    await sleep(intervalMs);
  }
}

/** 轮询取值，直到 pred(value) 为真；返回该值。 */
export async function pollJson(target, expr, pred, { timeoutMs = 15000, intervalMs = 100, what = expr } = {}) {
  const t0 = Date.now();
  let last = null;
  for (;;) {
    try { last = await evalJson(target, expr); } catch { last = null; }
    if (pred(last)) return last;
    if (Date.now() - t0 > timeoutMs) throw new Error(`pollJson timeout (${timeoutMs}ms): ${what} (last=${JSON.stringify(last).slice(0, 200)})`);
    await sleep(intervalMs);
  }
}

// ---------- wake：把 tab 置前（关键！） ----------
// Chrome 对隐藏 tab 暂停 requestAnimationFrame，而游戏主循环是 rAF 驱动的 —— 后台 tab 里游戏根本不动。
// web-access proxy 没有 bring-to-front 端点，所以这里额外直连 Chrome 的 browser 级 WebSocket
// （与 web-access 的 browser-discovery 同源：从 DevToolsActivePort 读真实 wsPath，GUID 端点支持多客户端；
//   裸 /devtools/browser 别名在多客户端下会挂死。CDP_BROWSER_WS / CDP_PORT 可覆盖）。
import { readFileSync } from "node:fs";
import { join } from "node:path";

function discoverBrowserWs() {
  if (process.env.CDP_BROWSER_WS) return process.env.CDP_BROWSER_WS;
  const cands = [];
  if (process.env.LOCALAPPDATA) {
    cands.push(
      join(process.env.LOCALAPPDATA, "Google/Chrome/User Data/DevToolsActivePort"),
      join(process.env.LOCALAPPDATA, "Chromium/User Data/DevToolsActivePort"),
      join(process.env.LOCALAPPDATA, "Microsoft/Edge/User Data/DevToolsActivePort"),
    );
  }
  for (const f of cands) {
    try {
      const lines = readFileSync(f, "utf8").trim().split(/\r?\n/).filter(Boolean);
      const port = parseInt(lines[0], 10);
      if (port > 0 && port < 65536) return `ws://127.0.0.1:${port}${lines[1] || "/devtools/browser"}`;
    } catch {}
  }
  return `ws://127.0.0.1:${process.env.CDP_PORT || 9222}/devtools/browser`;
}

let bws = null, bseq = 0;
const bpend = new Map();

function browserSocket() {
  if (bws && bws.readyState === 1) return bws;
  if (bws) { try { bws.close(); } catch {} bws = null; }
  const ws = new WebSocket(discoverBrowserWs());
  ws.addEventListener("message", (m) => {
    const msg = JSON.parse(m.data);
    if (msg.id && bpend.has(msg.id)) { bpend.get(msg.id)(msg); bpend.delete(msg.id); }
  });
  bws = ws;
  return ws;
}
function browserCdp(method, params = {}, sessionId) {
  const ws = browserSocket();
  return new Promise((res, rej) => {
    const id = ++bseq;
    const timer = setTimeout(() => { bpend.delete(id); rej(new Error(`browser CDP timeout: ${method}`)); }, 10000);
    bpend.set(id, (msg) => { clearTimeout(timer); if (msg.error) rej(new Error(`${method}: ${JSON.stringify(msg.error)}`)); else res(msg); });
    ws.send(JSON.stringify(sessionId ? { id, method, params, sessionId } : { id, method, params }));
  });
}

/** 把 target 置前为可见 tab 并模拟焦点，让 rAF 正常跑。成功返回 true，失败抛错。 */
export async function wake(targetId) {
  let lastErr = null;
  for (let attempt = 1; attempt <= 3; attempt++) {
    try {
      if (!bws || bws.readyState !== 1) await new Promise((res, rej) => {
        const ws = browserSocket();
        const t = setTimeout(() => rej(new Error("browser WS connect timeout")), 8000);
        ws.addEventListener("open", () => { clearTimeout(t); res(); }, { once: true });
        ws.addEventListener("error", () => { clearTimeout(t); rej(new Error("browser WS connect error: " + (ws?.url ?? "(browser ws)"))); }, { once: true });
      });
      const a = await browserCdp("Target.attachToTarget", { targetId, flatten: true });
      const sid = a?.result?.sessionId;
      if (!sid) throw new Error("no sessionId: " + JSON.stringify(a).slice(0, 200));
      await browserCdp("Page.bringToFront", {}, sid);
      await browserCdp("Emulation.setFocusEmulationEnabled", { enabled: true }, sid);
      return true;
    } catch (e) {
      lastErr = e;
      bws = null; // 连接坏掉就丢弃重建
      await sleep(500 * attempt);
    }
  }
  throw new Error(`wake(bringToFront) failed: ${lastErr?.message} —— 隐藏 tab 里 rAF 暂停、游戏循环不会跑`);
}

/** 截图到本地 PNG（原尺寸）。file 用绝对路径；自动建目录并校验落盘。 */
export async function screenshot(target, file) {
  await mkdir(dirname(file), { recursive: true });
  const q = `/screenshot?target=${encodeURIComponent(target)}&file=${encodeURIComponent(file)}`;
  const r = await req(q, { timeoutMs: 30000 });
  let size = 0;
  try { size = (await stat(file)).size; } catch { size = 0; }
  if (!size) throw new Error(`screenshot: file not written: ${file} (proxy said: ${JSON.stringify(r).slice(0, 200)})`);
  return { file, bytes: size, proxy: r };
}
