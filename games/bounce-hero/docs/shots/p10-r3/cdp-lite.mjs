// P10-R3: 极简 CDP 客户端（自起 headless Chrome，不依赖用户浏览器授权）
import { spawn } from "node:child_process";
import { mkdtempSync, readFileSync, writeFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const CHROME = "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe";

export async function launchHeadlessChrome({ port = 9333, keepProfile = false } = {}) {
  const profile = mkdtempSync(join(tmpdir(), "p10r3-chrome-"));
  const proc = spawn(CHROME, [
    "--headless=new",
    `--remote-debugging-port=${port}`,
    `--user-data-dir=${profile}`,
    "--no-first-run", "--no-default-browser-check", "--mute-audio", "--autoplay-policy=no-user-gesture-required",
    // R3: 同机多 agent 同时跑 headless chrome（实测 70+ 进程），默认 flag 下调试端口经常起不来
    "--disable-gpu", "--disable-dev-shm-usage", "--no-sandbox", "--disable-extensions",
    "--disable-background-networking", "--disable-renderer-backgrounding", "--renderer-process-limit=2",
    "about:blank",
  ], { stdio: "ignore", detached: false });
  // 等调试端口就绪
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
        const { res, rej } = this.pending.get(msg.id);
        this.pending.delete(msg.id);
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
      this.pending.set(id, { res, rej });
      this.ws.send(JSON.stringify({ id, method, params }));
      setTimeout(() => {
        if (this.pending.has(id)) { this.pending.delete(id); rej(new Error("CDP 超时: " + method)); }
      }, 1200000);   // R3: 32s 全编曲离线渲染 + 同机其它 agent 的 headless chrome 抢 CPU，实测会超过 300s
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
  const cdp = await new CDP(target.webSocketDebuggerUrl).connect();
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

