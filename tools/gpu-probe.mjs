/**
 * Which headless Chromium config actually gets hardware GL on this machine?
 *
 * We hard-coded SwiftShader (software) which burns a full CPU core per browser.
 * If the integrated GPU is reachable from headless, we should use it.
 */
import { spawn } from "node:child_process";
import fs from "node:fs";
import net from "node:net";
import os from "node:os";
import path from "node:path";

const MS = path.join(process.env.LOCALAPPDATA, "ms-playwright");
const SHELL = path.join(MS, "chromium_headless_shell-1243", "chrome-headless-shell-win64", "chrome-headless-shell.exe");
const CHROME = path.join(MS, "chromium-1243", "chrome-win64", "chrome.exe");

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

function waitPort(port, timeoutMs = 25000) {
  const t0 = Date.now();
  return new Promise((resolve, reject) => {
    const tick = () => {
      const s = net.connect(port, "127.0.0.1");
      s.on("connect", () => { s.destroy(); resolve(); });
      s.on("error", () => {
        s.destroy();
        if (Date.now() - t0 > timeoutMs) reject(new Error("timeout"));
        else setTimeout(tick, 150);
      });
    };
    tick();
  });
}

async function probe(name, exe, extraFlags, headlessFlag) {
  const port = 9800 + Math.floor(Math.random() * 300);
  const ud = path.join(os.tmpdir(), `zooprobe-${name}-${port}`);
  fs.mkdirSync(ud, { recursive: true });
  const args = [
    `--remote-debugging-port=${port}`,
    `--user-data-dir=${ud}`,
    "--no-first-run",
    "--no-default-browser-check",
    "--no-sandbox",
    ...extraFlags,
    ...(headlessFlag ? [headlessFlag] : []),
    "about:blank",
  ];
  const proc = spawn(exe, args, { stdio: "ignore" });
  const t0 = Date.now();
  try {
    await waitPort(port);
  } catch {
    proc.kill();
    return { name, ok: false, why: "devtools port never opened" };
  }
  try {
    const info = await (await fetch(`http://127.0.0.1:${port}/json/version`)).json();
    const ws = new WebSocket(info.webSocketDebuggerUrl);
    await new Promise((res, rej) => {
      ws.addEventListener("open", res, { once: true });
      ws.addEventListener("error", () => rej(new Error("ws")), { once: true });
    });
    const list = await (await fetch(`http://127.0.0.1:${port}/json/list`)).json();
    const target = list.find((t) => t.type === "page");
    const pws = new WebSocket(target.webSocketDebuggerUrl);
    await new Promise((res, rej) => {
      pws.addEventListener("open", res, { once: true });
      pws.addEventListener("error", () => rej(new Error("ws")), { once: true });
    });
    const result = await new Promise((resolve) => {
      const onMsg = (e) => {
        const m = JSON.parse(typeof e.data === "string" ? e.data : Buffer.from(e.data).toString());
        if (m.id === 1) {
          pws.removeEventListener("message", onMsg);
          resolve(m.result?.result?.value);
        }
      };
      pws.addEventListener("message", onMsg);
      pws.send(JSON.stringify({
        id: 1,
        method: "Runtime.evaluate",
        params: {
          returnByValue: true,
          expression: `(() => {
            const c = document.createElement('canvas');
            const gl = c.getContext('webgl2');
            if (!gl) return { webgl: false };
            const dbg = gl.getExtension('WEBGL_debug_renderer_info');
            return {
              webgl: true,
              version: gl.getParameter(gl.VERSION),
              vendor: dbg ? gl.getParameter(dbg.UNMASKED_VENDOR_WEBGL) : gl.getParameter(gl.VENDOR),
              renderer: dbg ? gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER),
              maxTex: gl.getParameter(gl.MAX_TEXTURE_SIZE),
            };
          })()`,
        },
      }));
      setTimeout(() => resolve({ webgl: false, why: "eval timeout" }), 15000);
    });
    return { name, ok: true, ms: Date.now() - t0, ...result };
  } catch (e) {
    return { name, ok: false, why: e.message };
  } finally {
    proc.kill();
    await sleep(200);
  }
}

const results = [];
results.push(await probe("shell+swiftshader (current)", SHELL,
  ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--disable-gpu-sandbox"], null));
results.push(await probe("shell+default gl", SHELL, ["--ignore-gpu-blocklist", "--enable-gpu-rasterization"], null));
results.push(await probe("shell+d3d11", SHELL, ["--use-angle=d3d11", "--ignore-gpu-blocklist", "--enable-gpu-rasterization", "--disable-gpu-sandbox"], null));
results.push(await probe("chrome+default gl", CHROME, ["--ignore-gpu-blocklist", "--enable-gpu-rasterization", "--disable-gpu-sandbox"], "--headless=new"));
results.push(await probe("chrome+swiftshader", CHROME, ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--disable-gpu-sandbox"], "--headless=new"));

for (const r of results) {
  console.log(
    r.ok
      ? `${r.name.padEnd(30)} OK ${String(r.ms).padStart(6)}ms  ${r.version || ""} | ${r.renderer || r.why || ""}`
      : `${r.name.padEnd(30)} FAIL  ${r.why}`,
  );
}
process.exit(0);
