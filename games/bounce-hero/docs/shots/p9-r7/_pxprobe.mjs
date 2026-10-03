import { spawn } from "node:child_process";
import { resolve } from "node:path";
import { tmpdir } from "node:os";
const PORT = "9459", URL_ = "http://localhost:5173/";
const CHROME = "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe";
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let ws, seq = 0; const pend = new Map();
function send(m, p = {}, s) { return new Promise((res, rej) => { const id = ++seq;
  const t = setTimeout(() => { pend.delete(id); rej(new Error("timeout " + m)); }, 30000);
  pend.set(id, (x) => { clearTimeout(t); x.error ? rej(new Error(m + ": " + JSON.stringify(x.error))) : res(x); });
  ws.send(JSON.stringify(s ? { id, method: m, params: p, sessionId: s } : { id, method: m, params: p })); }); }
const ev = async (s, c) => (await send("Runtime.evaluate", { expression: c, returnByValue: true, awaitPromise: true }, s)).result?.result?.value;
const main = async () => {
  try { await fetch(`http://127.0.0.1:${PORT}/json/version`, { signal: AbortSignal.timeout(1200) }); } catch {
    const c = spawn(CHROME, ["--headless=new", `--remote-debugging-port=${PORT}`, `--user-data-dir=${resolve(tmpdir(),"p9r7-px")}`, "--no-first-run", "--hide-scrollbars", "--window-size=800,500", "--force-device-scale-factor=1","about:blank"], { detached: true, stdio: "ignore", windowsHide: true }); c.unref();
    for (let i=0;i<40;i++){await sleep(250);try{const r=await fetch(`http://127.0.0.1:${PORT}/json/version`,{signal:AbortSignal.timeout(1000)});if(r.ok)break;}catch{}} }
  const v = await (await fetch(`http://127.0.0.1:${PORT}/json/version`)).json();
  ws = new WebSocket(v.webSocketDebuggerUrl);
  await new Promise((r, j) => { ws.addEventListener("open", r); ws.addEventListener("error", j); });
  ws.addEventListener("message", (m) => { const x = JSON.parse(m.data); if (x.id && pend.has(x.id)) { pend.get(x.id)(x); pend.delete(x.id); } });
  const t = await send("Target.createTarget", { url: URL_ });
  const sid = (await send("Target.attachToTarget", { targetId: t.result.targetId, flatten: true })).result.sessionId;
  await send("Page.enable", {}, sid); await send("Runtime.enable", {}, sid);
  await send("Emulation.setDeviceMetricsOverride", { width: 2208, height: 968, deviceScaleFactor: 1, mobile: false }, sid);
  for (let i=0;i<40;i++){await sleep(500); if(await ev(sid,"!!(window.__bh&&window.__bh.ready)").catch(()=>false)) break;}
  await ev(sid, "__bh.startLevel(1)"); await sleep(3000);
  console.log(await ev(sid, `new Promise((res) => requestAnimationFrame(() => requestAnimationFrame(() => res((() => {
    const cv = document.querySelector("#app canvas"); const gl = cv.getContext("webgl2") || cv.getContext("webgl");
    const hp = document.querySelector("#hud .hpchip").getBoundingClientRect();
    const at = (x, y) => { const b = new Uint8Array(4); gl.readPixels(Math.round(x), cv.height - 1 - Math.round(y), 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, b); return [b[0],b[1],b[2]]; };
    const rows = [];
    for (let dx = 1; dx <= 20; dx += 1) rows.push(dx + ":" + at(hp.right + dx - 0.5, hp.top + 11).join(","));
    const cols = [];
    for (let dy = 1; dy <= 20; dy += 1) cols.push(dy + ":" + at(hp.right + 3, hp.top + dy - 0.5).join(","));
    // what is drawn there? elementFromPoint ignores the HUD overlay, so ask the world
    return JSON.stringify({ hp: [hp.x, hp.y, hp.width, hp.height], right: rows, down: cols }, null, 1);
  })())))))`));
  await send("Target.closeTarget", { targetId: t.result.targetId }).catch(()=>{});
  process.exit(0);
};
main().catch(e=>{console.error(e);process.exit(1);});
