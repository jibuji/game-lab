/**
 * Minimal Chrome DevTools Protocol driver.
 *
 * Why not Playwright: Playwright launches Chromium with a control pipe, which the
 * Windows sandbox denies (EPERM). This module spawns Chromium ourselves with
 * `stdio: "ignore"` and speaks raw CDP over a TCP WebSocket, so it works under the
 * sandbox and under the plain shell alike.
 *
 * Used by the critic harness: it lets an agent *actually play* the running game
 * with synthetic mouse/keyboard input and capture real screenshots.
 */
import { spawn } from "node:child_process";
import fs from "node:fs";
import net from "node:net";
import os from "node:os";
import path from "node:path";

export const ROOT = path.resolve(import.meta.dirname, "..");

function msPlaywrightRoot() {
  return path.join(process.env.LOCALAPPDATA || os.homedir(), "ms-playwright");
}

export function findChromium() {
  const root = msPlaywrightRoot();
  const override = process.env.ZOO_CHROME;
  if (override && fs.existsSync(override)) return override;
  const dirs = fs
    .readdirSync(root)
    .filter((d) => /^chromium_headless_shell-\d+$/.test(d))
    .sort((a, b) => parseInt(b.split("-")[1], 10) - parseInt(a.split("-")[1], 10));
  const rels = [
    ["chrome-headless-shell-win64", "chrome-headless-shell.exe"],
    ["chrome-headless-shell-win32", "chrome-headless-shell.exe"],
    ["chrome-headless-shell-win64", "chrome-headless-shell"],
  ];
  for (const d of dirs) {
    for (const rel of rels) {
      const p = path.join(root, d, ...rel);
      if (fs.existsSync(p)) return p;
    }
  }
  throw new Error("No chrome-headless-shell found in " + root + ". Set ZOO_CHROME.");
}

function waitForPort(port, timeoutMs = 30000, host = "127.0.0.1") {
  const t0 = Date.now();
  return new Promise((resolve, reject) => {
    const attempt = () => {
      const sock = net.connect(port, host);
      sock.on("connect", () => {
        sock.destroy();
        resolve();
      });
      sock.on("error", () => {
        sock.destroy();
        if (Date.now() - t0 > timeoutMs) reject(new Error(`CDP port ${port} never opened`));
        else setTimeout(attempt, 100);
      });
    };
    attempt();
  });
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

class Connection {
  constructor(ws) {
    this.ws = ws;
    this.nextId = 1;
    this.pending = new Map();
    this.listeners = new Set();
    ws.addEventListener("message", (ev) => {
      let msg;
      try {
        msg = JSON.parse(typeof ev.data === "string" ? ev.data : Buffer.from(ev.data).toString("utf8"));
      } catch {
        return;
      }
      if (msg.id !== undefined && this.pending.has(msg.id)) {
        const { resolve, reject } = this.pending.get(msg.id);
        this.pending.delete(msg.id);
        if (msg.error) reject(new Error(`${msg.error.message} (${msg.error.code})`));
        else resolve(msg.result);
      } else if (msg.method) {
        for (const fn of this.listeners) fn(msg);
      }
    });
  }

  send(method, params = {}, sessionId, timeoutMs = 30000) {
    const id = this.nextId++;
    const payload = { id, method, params };
    if (sessionId) payload.sessionId = sessionId;
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => {
        this.pending.delete(id);
        reject(new Error(`CDP timeout: ${method}`));
      }, timeoutMs);
      this.pending.set(id, {
        resolve: (v) => {
          clearTimeout(timer);
          resolve(v);
        },
        reject: (e) => {
          clearTimeout(timer);
          reject(e);
        },
      });
      this.ws.send(JSON.stringify(payload));
    });
  }

  on(fn) {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }

  waitFor(method, predicate = () => true, timeoutMs = 30000, sessionId) {
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => {
        off();
        reject(new Error(`waitFor(${method}) timed out`));
      }, timeoutMs);
      const off = this.on((msg) => {
        if (msg.method === method && (!sessionId || msg.sessionId === sessionId) && predicate(msg)) {
          clearTimeout(timer);
          off();
          resolve(msg);
        }
      });
    });
  }
}

export class Browser {
  constructor(proc, conn, port) {
    this.proc = proc;
    this.conn = conn;
    this.port = port;
    this.consoleLog = [];
    this.pageErrors = [];
  }

  static async launch({ width = 1600, height = 900, port = 0, headless = true, dpr = 1, userDataDir } = {}) {
    const exe = findChromium();
    const isShell = /headless-shell/i.test(path.basename(exe));
    port = port || 9400 + Math.floor(Math.random() * 500);
    const userDir = userDataDir || path.join(os.tmpdir(), `zoo-chrome-${process.pid}-${port}`);
    fs.mkdirSync(userDir, { recursive: true });
    const args = [
      `--remote-debugging-port=${port}`,
      `--user-data-dir=${userDir}`,
      "--no-first-run",
      "--no-default-browser-check",
      "--disable-extensions",
      "--disable-background-networking",
      "--disable-component-update",
      "--disable-sync",
      "--disable-features=Translate,OptimizationHints,MediaRouter,CalculateNativeWinOcclusion",
      "--disable-component-extensions-with-background-pages",
      "--mute-audio",
      "--autoplay-policy=no-user-gesture-required",
      // Prefer the real GPU. SwiftShader is a pure-CPU rasteriser and costs about
      // a full core per browser, which is ruinous when several agents test at
      // once. D3D11 via ANGLE reaches the integrated GPU headlessly.
      // Set ZOO_GL=swiftshader to force software rendering as a fallback.
      ...(process.env.ZOO_GL === "swiftshader"
        ? ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader"]
        : ["--use-angle=d3d11", "--ignore-gpu-blocklist", "--enable-gpu-rasterization"]),
      "--disable-gpu-sandbox",
      "--no-sandbox",
      "--hide-scrollbars",
      `--window-size=${width},${height}`,
    ];
    if (headless && !isShell) args.push("--headless=new");
    args.push("about:blank");
    const proc = spawn(exe, args, { stdio: "ignore" });
    await waitForPort(port);
    const res = await fetch(`http://127.0.0.1:${port}/json/version`);
    const info = await res.json();
    const ws = new WebSocket(info.webSocketDebuggerUrl);
    await new Promise((resolve, reject) => {
      ws.addEventListener("open", resolve, { once: true });
      ws.addEventListener("error", () => reject(new Error("CDP websocket failed")), { once: true });
    });
    const conn = new Connection(ws);
    const browser = new Browser(proc, conn, port);
    conn.on((msg) => {
      if (msg.method === "Runtime.consoleAPICalled") {
        browser.consoleLog.push({
          type: msg.params.type,
          text: msg.params.args.map((a) => a.value ?? a.description ?? a.unserializableValue ?? "").join(" "),
        });
      }
      if (msg.method === "Runtime.exceptionThrown") {
        browser.pageErrors.push(msg.params.exceptionDetails?.exception?.description || msg.params.exceptionDetails?.text || "unknown error");
      }
    });
    browser.viewport = { width, height, dpr };
    return browser;
  }

  async setWindowSize(width, height) {
    const { windowId } = await this.conn.send("Browser.getWindowForTarget", { targetId: this.firstTargetId });
    await this.conn.send("Browser.setWindowBounds", { windowId, bounds: { width, height } });
  }

  async newPage(url = "about:blank") {
    const { targetId } = await this.conn.send("Target.createTarget", { url: "about:blank" });
    const { sessionId } = await this.conn.send("Target.attachToTarget", { targetId, flatten: true });
    const page = new Page(this, sessionId, targetId);
    await page.init();
    if (!this.firstTargetId) this.firstTargetId = targetId;
    if (this.viewport) await page.setViewport(this.viewport.width, this.viewport.height, this.viewport.dpr);
    if (url && url !== "about:blank") await page.goto(url);
    return page;
  }

  async close() {
    try {
      this.conn.ws.close();
    } catch {}
    try {
      this.proc.kill();
    } catch {}
    await sleep(120);
  }
}

export class Page {
  constructor(browser, sessionId, targetId) {
    this.browser = browser;
    this.conn = browser.conn;
    this.sessionId = sessionId;
    this.targetId = targetId;
    this.consoleLog = [];
    this.pageErrors = [];
    this.requestFailures = [];
  }

  s(method, params, timeoutMs) {
    return this.conn.send(method, params, this.sessionId, timeoutMs);
  }

  async init() {
    await this.s("Page.enable");
    await this.s("Runtime.enable");
    await this.s("Log.enable");
    await this.s("Network.enable");
    this.conn.on((msg) => {
      if (msg.sessionId !== this.sessionId) return;
      if (msg.method === "Runtime.consoleAPICalled") {
        this.consoleLog.push({
          type: msg.params.type,
          text: msg.params.args
            .map((a) => a.value ?? a.description ?? a.unserializableValue ?? "")
            .join(" "),
        });
      }
      if (msg.method === "Runtime.exceptionThrown") {
        this.pageErrors.push(
          msg.params.exceptionDetails?.exception?.description ||
            msg.params.exceptionDetails?.text ||
            "unknown error",
        );
      }
      if (msg.method === "Network.loadingFailed") {
        this.requestFailures.push(`${msg.params.type} ${msg.params.errorText}`);
      }
    });
  }

  async goto(url, { waitLoad = true, timeoutMs = 45000 } = {}) {
    // The load event is the least reliable readiness signal under a loaded
    // machine (module graph + shader compiles can outlast it or never fire in a
    // headless target). Navigate, then wait for the app to announce itself.
    const loaded = waitLoad
      ? this.conn.waitFor("Page.loadEventFired", () => true, Math.min(timeoutMs, 20000), this.sessionId).catch(() => null)
      : Promise.resolve(null);
    await this.s("Page.navigate", { url });
    await loaded;
    return this;
  }

  async evaluate(fnOrString, { awaitPromise = true } = {}) {
    const expression =
      typeof fnOrString === "function"
        ? `(${fnOrString.toString()})()`
        : typeof fnOrString === "string" && /^\s*(return|\{|const|let|var|\w+\s*=)/.test(fnOrString) === false && fnOrString.trim().startsWith("(")
          ? fnOrString
          : `(function(){ ${fnOrString} })()`;
    const res = await this.s("Runtime.evaluate", {
      expression: typeof fnOrString === "function" ? `(${fnOrString.toString()})()` : expression,
      awaitPromise,
      returnByValue: true,
      userGesture: true,
    });
    if (res.exceptionDetails) {
      throw new Error(
        "eval failed: " +
          (res.exceptionDetails.exception?.description || res.exceptionDetails.text),
      );
    }
    return res.result?.value;
  }

  async waitForFunction(expr, { timeoutMs = 20000, pollMs = 100 } = {}) {
    const t0 = Date.now();
    for (;;) {
      const ok = await this.evaluate(`return !!(${expr});`);
      if (ok) return true;
      if (Date.now() - t0 > timeoutMs) throw new Error(`waitForFunction timeout: ${expr}`);
      await sleep(pollMs);
    }
  }

  async mouseMove(x, y) {
    await this.s("Input.dispatchMouseEvent", { type: "mouseMoved", x, y, buttons: 0 });
  }

  async mouseDown(x, y, button = "left") {
    await this.s("Input.dispatchMouseEvent", {
      type: "mousePressed",
      x,
      y,
      button,
      buttons: button === "left" ? 1 : button === "right" ? 2 : 4,
      clickCount: 1,
    });
  }

  async mouseUp(x, y, button = "left") {
    await this.s("Input.dispatchMouseEvent", {
      type: "mouseReleased",
      x,
      y,
      button,
      buttons: 0,
      clickCount: 1,
    });
  }

  async click(x, y, { button = "left", delayMs = 40 } = {}) {
    await this.mouseMove(x, y);
    await sleep(delayMs);
    await this.mouseDown(x, y, button);
    await sleep(20);
    await this.mouseUp(x, y, button);
    await sleep(delayMs);
  }

  /* ------------------------------------------------------------------ */
  /* Touch                                                              */
  /*                                                                    */
  /* A mouse is not a finger. `Input.dispatchMouseEvent` cannot tell you  */
  /* whether the game works under a real touch, because a browser served  */
  /* a touch device still gets pointer events with pointerType "mouse"   */
  /* from synthetic mouse input — it never exercises the touch-only     */
  /* paths (touch-action, preventDefault, gesture suppression), which    */
  /* are exactly the ones that break. These helpers dispatch real touch  */
  /* points, so a scenario can play the game the way a phone would.      */
  /* ------------------------------------------------------------------ */

  /**
   * Put the page into touch mode. `maxTouchPoints: 1` is the honest default:
   * it is a single-finger device, and it is what catches the two-finger cases
   * the game has no opinion about rather than letting them pass silently.
   */
  async enableTouch({ maxTouchPoints = 1 } = {}) {
    await this.s("Emulation.setTouchEmulationEnabled", { enabled: true, maxTouchPoints });
    // Mobile metrics: a phone-shaped viewport, so the layout is exercised too.
    await this.s("Emulation.setDeviceMetricsOverride", {
      width: 844,
      height: 390,
      deviceScaleFactor: 3,
      mobile: true,
    });
    this.touchEnabled = true;
  }

  async disableTouch() {
    this.touchEnabled = false;
    await this.s("Emulation.setTouchEmulationEnabled", { enabled: false }).catch(() => {});
  }

  #touchPoints(x, y, id = 0) {
    return [{ x: Math.round(x), y: Math.round(y), radiusX: 12, radiusY: 12, force: 1, id }];
  }

  async touchStart(x, y, id = 0) {
    await this.s("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: this.#touchPoints(x, y, id) });
  }

  async touchMove(x, y, id = 0) {
    await this.s("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: this.#touchPoints(x, y, id) });
  }

  async touchEnd(x, y, id = 0) {
    await this.s("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: this.#touchPoints(x, y, id) });
  }

  /** A finger down and up in the same place, with a human-ish gap between. */
  async tap(x, y, { holdMs = 60, id = 0 } = {}) {
    await this.touchStart(x, y, id);
    await sleep(holdMs);
    await this.touchEnd(x, y, id);
    await sleep(40);
  }

  /**
   * A finger dragged from one point to another. Touch has no hover, so this is
   * the ONLY way a packet can reach the lawn on a phone — which makes it the
   * path that matters, not a convenience.
   */
  async touchDrag(x1, y1, x2, y2, { steps = 14, stepMs = 16, holdMs = 50 } = {}) {
    await this.touchStart(x1, y1);
    await sleep(holdMs);
    for (let i = 1; i <= steps; i++) {
      const t = i / steps;
      await this.touchMove(x1 + (x2 - x1) * t, y1 + (y2 - y1) * t);
      await sleep(stepMs);
    }
    await sleep(holdMs);
    await this.touchEnd(x2, y2);
    await sleep(40);
  }

  /** A press held down long enough to count as a long-press, then released. */
  async longPress(x, y, { holdMs = 700 } = {}) {
    await this.touchStart(x, y);
    await sleep(holdMs);
    await this.touchEnd(x, y);
    await sleep(40);
  }

  async drag(x1, y1, x2, y2, steps = 12) {
    await this.mouseMove(x1, y1);
    await this.mouseDown(x1, y1);
    for (let i = 1; i <= steps; i++) {
      const t = i / steps;
      await this.s("Input.dispatchMouseEvent", {
        type: "mouseMoved",
        x: x1 + (x2 - x1) * t,
        y: y1 + (y2 - y1) * t,
        button: "left",
        buttons: 1,
      });
      await sleep(16);
    }
    await this.mouseUp(x2, y2);
  }

  async wheel(x, y, deltaY) {
    await this.s("Input.dispatchMouseEvent", {
      type: "mouseWheel",
      x,
      y,
      deltaX: 0,
      deltaY,
      buttons: 0,
    });
  }

  async key(text, { code, keyCode, modifiers = 0 } = {}) {
    const base = { key: text, code: code ?? text, windowsVirtualKeyCode: keyCode, modifiers };
    await this.s("Input.dispatchKeyEvent", { type: "keyDown", ...base });
    await this.s("Input.dispatchKeyEvent", { type: "keyUp", ...base });
  }

  async resize(width, height, dpr = 1) {
    await this.setViewport(width, height, dpr);
  }

  async setViewport(width, height, dpr = 1) {
    this.viewport = { width, height, dpr };
    await this.s("Emulation.setDeviceMetricsOverride", {
      width,
      height,
      deviceScaleFactor: dpr,
      mobile: false,
    });
  }

  async screenshot(file, { fullPage = false, format = "png", timeoutMs = 150000 } = {}) {
    const params = { format, captureBeyondViewport: fullPage };
    if (fullPage) {
      const m = await this.s("Page.getLayoutMetrics");
      const w = Math.ceil(m.cssContentSize.width);
      const h = Math.ceil(m.cssContentSize.height);
      params.clip = { x: 0, y: 0, width: w, height: h, scale: 1 };
    }
    // Software WebGL (SwiftShader, the only GL available headless here) makes a
    // 1600x900 capture of a shadowed scene take tens of seconds. The default 30s
    // CDP timeout fails constantly and looks like a broken harness, so give
    // captures a budget of their own.
    const { data } = await this.s("Page.captureScreenshot", params, timeoutMs);
    const out = path.isAbsolute(file) ? file : path.join(ROOT, file);
    fs.mkdirSync(path.dirname(out), { recursive: true });
    fs.writeFileSync(out, Buffer.from(data, "base64"));
    return out;
  }

  drainConsole(filter = () => true) {
    const out = this.consoleLog.filter(filter);
    this.consoleLog = [];
    return out;
  }
}

export { sleep };
