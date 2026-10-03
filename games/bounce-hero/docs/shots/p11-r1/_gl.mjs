// Which GL backend does this Chrome give WebGL? SwiftShader (software) frame times are NOT a phone's
// frame times, so the P11 numbers need the answer before they can be trusted.
import { spawn } from "node:child_process";
import { resolve } from "node:path";
import { tmpdir } from "node:os";
import { sleep } from "./_lib.mjs";
import { ensureChrome, connect, openGameTab, evalJs, send } from "./_lib.mjs";

const CHROME = "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe";
const CASES = [
  { port: 9466, flags: [], label: "already-running headless" },
  { port: 9467, flags: ["--use-angle=d3d11"], label: "headless --use-angle=d3d11" },
  { port: 9468, flags: ["--use-gl=angle", "--use-angle=default", "--enable-gpu"], label: "headless --use-gl=angle --use-angle=default --enable-gpu" },
  { port: 9469, flags: [], label: "headful (no --headless)", headful: true },
];
for (const c of CASES) {
  const profile = resolve(tmpdir(), `p11r1-gl-${c.port}`);
  const child = spawn(CHROME, [
    ...(c.headful ? [] : ["--headless=new"]),
    `--remote-debugging-port=${c.port}`, `--user-data-dir=${profile}`,
    "--no-first-run", "--no-default-browser-check", "--hide-scrollbars",
    "--window-size=800,600", ...c.flags, "about:blank",
  ], { detached: true, stdio: "ignore", windowsHide: true });
  child.unref();
  let up = false;
  for (let i = 0; i < 40; i++) {
    await sleep(250);
    try { const r = await fetch(`http://127.0.0.1:${c.port}/json/version`, { signal: AbortSignal.timeout(800) }); if (r.ok) { up = true; break; } } catch {}
  }
  if (!up) { console.log(`${c.label}: DID NOT START`); continue; }
  process.env.P11_CDP_PORT = String(c.port);
  const mod = await import(`./_lib.mjs`);
  await mod.connect(c.port);
  const tab = await mod.openGameTab("about:blank", { w: 400, h: 400, dsf: 1, mobile: false });
  const info = await evalJs(tab.sid, `(()=>{const c=document.createElement('canvas');const g=c.getContext('webgl2');if(!g)return 'no webgl2';const d=g.getExtension('WEBGL_debug_renderer_info');return {vendor:d?g.getParameter(d.UNMASKED_VENDOR_WEBGL):'?',renderer:d?g.getParameter(d.UNMASKED_RENDERER_WEBGL):'?',ver:g.getParameter(g.VERSION)};})()`).catch((e) => "ERR " + e.message);
  console.log(`${c.label} (:${c.port}) ->`, JSON.stringify(info));
  await mod.send("Target.closeTarget", { targetId: tab.targetId }).catch(() => {});
  try { process.kill(child.pid); } catch {}
  await sleep(500);
}
process.exit(0);