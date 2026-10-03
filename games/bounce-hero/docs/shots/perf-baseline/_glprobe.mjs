#!/usr/bin/env node
// Which GL backend does a headless Chrome actually give WebGL on THIS machine?
// This decides how every frame-time number in the baseline must be read: if the renderer is
// SwiftShader (software rasteriser), the absolute fps is a CPU-rasterisation number, not a phone-GPU number.
//
// Own ports only (9481-9484, unique profile dirs). Kills ONLY the PIDs it spawned itself.
import { spawn } from "node:child_process";
import { resolve } from "node:path";
import { tmpdir } from "node:os";
import { writeFileSync, mkdirSync } from "node:fs";
import { dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { sleep } from "./_lib.mjs";

const HERE = dirname(fileURLToPath(import.meta.url));
const CHROME = process.env.P11_CHROME || "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe";
const CASES = [
  { port: 9481, flags: [], label: "headless=new (harness default)" },
  { port: 9482, flags: ["--use-angle=d3d11"], label: "headless=new --use-angle=d3d11" },
  { port: 9483, flags: ["--use-gl=angle", "--use-angle=default", "--enable-gpu", "--ignore-gpu-blocklist"], label: "headless=new --use-angle=default --enable-gpu" },
  { port: 9484, flags: ["--use-angle=swiftshader"], label: "headless=new --use-angle=swiftshader" },
];
const res = [];
for (const c of CASES) {
  const profile = resolve(tmpdir(), `perfbase-gl-${c.port}`);
  const child = spawn(CHROME, [
    "--headless=new", `--remote-debugging-port=${c.port}`, `--user-data-dir=${profile}`,
    "--no-first-run", "--no-default-browser-check", "--hide-scrollbars",
    "--window-size=800,600", ...c.flags, "about:blank",
  ], { detached: true, stdio: "ignore", windowsHide: true });
  child.unref();
  let up = false;
  for (let i = 0; i < 40; i++) {
    await sleep(250);
    try { const r = await fetch(`http://127.0.0.1:${c.port}/json/version`, { signal: AbortSignal.timeout(800) }); if (r.ok) { up = true; break; } } catch {}
  }
  const rec = { label: c.label, port: c.port, flags: c.flags, startedPid: child.pid, up };
  if (!up) { console.log(`${c.label}: DID NOT START`); res.push(rec); continue; }
  const v = await fetch(`http://127.0.0.1:${c.port}/json/version`).then((r) => r.json()).catch(() => null);
  rec.browser = v?.Browser ?? null;
  const t = await fetch(`http://127.0.0.1:${c.port}/json/new?about:blank`, { method: "PUT" }).then((r) => r.json()).catch(() => null);
  if (t?.webSocketDebuggerUrl) {
    const ws = new WebSocket(t.webSocketDebuggerUrl);
    await new Promise((ok, no) => { ws.addEventListener("open", ok); ws.addEventListener("error", no); setTimeout(() => no(new Error("ws timeout")), 5000); }).catch(() => {});
    const expr = `(()=>{const c=document.createElement('canvas');c.width=780;c.height=1688;const g=c.getContext('webgl2')||c.getContext('webgl');
      if(!g)return {err:'no webgl context'};const d=g.getExtension('WEBGL_debug_renderer_info');
      return {vendor:d?g.getParameter(d.UNMASKED_VENDOR_WEBGL):'?',renderer:d?g.getParameter(d.UNMASKED_RENDERER_WEBGL):'?',
        version:g.getParameter(g.VERSION), maxTex:g.getParameter(g.MAX_TEXTURE_SIZE)};})()`;
    const got = await new Promise((ok) => {
      const to = setTimeout(() => ok("timeout"), 6000);
      ws.addEventListener("message", (m) => {
        const msg = JSON.parse(m.data);
        if (msg.id === 1) { clearTimeout(to); ok(msg.result?.result?.value ?? msg.error ?? "no value"); }
      });
      ws.send(JSON.stringify({ id: 1, method: "Runtime.evaluate", params: { expression: expr, returnByValue: true } }));
    });
    rec.gl = got;
    ws.close();
  }
  console.log(`${c.label} (:${c.port}) ->`, JSON.stringify(rec.gl));
  res.push(rec);
  // only ever the PID this script spawned itself
  try { process.kill(child.pid); } catch {}
  await sleep(700);
}
mkdirSync(HERE, { recursive: true });
writeFileSync(resolve(HERE, "gl-probe.json"), JSON.stringify({ t: new Date().toISOString(), cases: res }, null, 2));
console.log("-> gl-probe.json");
process.exit(0);
