// P10-R4: 复用 R3 的极简 CDP 客户端（自起 headless Chrome，不依赖用户浏览器授权）
// 与 docs/shots/p10-r3/cdp-lite.mjs 同源，仅注释/超时标记为 R4。
import { spawn } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const CHROME = "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe";

export async function launchHeadlessChrome({ port = 9333, keepProfile = false } = {}) {
  const profile = mkdtempSync(join(tmpdir(), "p10r4-chrome-"));
  const proc = spawn(CHROME, [
    "--headless=new",
    `--remote-debugging-port=${port}`,
    `--user-data-dir=${profile}`,
    "--no-first-run", "--no-default-browser-check", "--mute-audio", "--autoplay-policy=no-user-gesture-required",
    // 同机多 agent 同时跑 headless chrome，默认 flag 下调试端口经常起不来
    "--disable-gpu", "--disable-dev-shm-usage", "--no-sandbox", "--disable-extensions",
    "--disable-background-networking", "--disable-renderer-backgrounding", "--renderer-process-limit=2",
    "about:blank",
  ], { stdio: "ignore", detached: false });
  for (let i = 0; i < 160; i++) {
    try {
      const r = await fetch(`http://127.0.0.1:${port}/json/version`);
      if (r.ok) return { proc, port, profile, cleanup: () => { try { proc.kill(); } catch (e) {} if (!keepProfile) { try { rmSync(profile, { recursive: true, force: true }); } catch (e) {} } } };
    } catch (e) { /* 还没起来 */ }
    await new Promise((r) => setTimeout(r, 250));
  }
  throw new Error("headless chrome 调试端口未就绪");
}

export class CDP {
  constructor(wsUrl) {
    this.wsUrl = wsUrl;
    this.id = 0;
    this.pending = new Map();
    this.ws = null;
    this.onEvent = null;
  }
  async connect() {
    this.ws = new WebSocket(this.wsUrl);
    await new Promise((res, rej) => {
      this.ws.onopen = res;
      this.ws.onerror = (e) => rej(new Error("ws connect failed: " + (e.message ?? e.type)));
      setTimeout(() => rej(new Error("ws connect timeout")), 8000);
    });
    this.ws.onmessage = (m) => {
      const msg = JSON.parse(m.data);
      if (msg.id && this.pending.has(msg.id)) {
        const { res, rej, timer } = this.pending.get(msg.id);
        this.pending.delete(msg.id);
        clearTimeout(timer);
        msg.error ? rej(new Error(JSON.stringify(msg.error))) : res(msg.result);
      } else if (msg.method) {
        this.onEvent?.(msg);
      }
    };
    return this;
  }
  send(method, params = {}) {
    const id = ++this.id;
    return new Promise((res, rej) => {
      // R4 修正：R3 版 setTimeout 后从不 clear，未完成的 20 分钟计时器会把 node 进程吊住不退出。
      const timer = setTimeout(() => {
        if (this.pending.has(id)) { this.pending.delete(id); rej(new Error("CDP 超时: " + method)); }
      }, 1800000);
      this.pending.set(id, { res, rej, timer });
      this.ws.send(JSON.stringify({ id, method, params }));
    });
  }
  async evaluate(expr, { awaitPromise = true } = {}) {
    const r = await this.send("Runtime.evaluate", { expression: expr, returnByValue: true, awaitPromise });
    if (r.exceptionDetails) {
      const d = r.exceptionDetails.exception?.description ?? r.exceptionDetails.text ?? "";
      throw new Error("页面异常: " + d.slice(0, 600));
    }
    return r.result?.value;
  }
  close() { try { this.ws?.close(); } catch (e) {} }
}

export async function openPage(port, url) {
  const list = await (await fetch(`http://127.0.0.1:${port}/json/list`)).json();
  let target = list.find((t) => t.type === "page");
  const cdp = await new CDP(target.webSocketDebuggerUrl).connect();   // R4 修正：R3 版漏了 await，connect() 返回 Promise
  await cdp.send("Page.enable");
  await cdp.send("Runtime.enable");
  await cdp.send("Page.navigate", { url });
  return cdp;
}

export async function pollPage(cdp, expr, ok, { timeoutMs = 15000, intervalMs = 300 } = {}) {
  const t0 = Date.now();
  let last;
  while (Date.now() - t0 < timeoutMs) {
    try {
      last = await cdp.evaluate(expr);
      if (ok(last)) return last;
    } catch (e) { last = String(e); }
    await new Promise((r) => setTimeout(r, intervalMs));
  }
  throw new Error("等待页面条件超时: " + expr.slice(0, 80) + " | last=" + JSON.stringify(last)?.slice(0, 200));
}
