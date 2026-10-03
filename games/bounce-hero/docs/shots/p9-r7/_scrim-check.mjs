import { spawn } from "node:child_process";
import { resolve } from "node:path";
import { tmpdir } from "node:os";
const PORT = "9457", URL_ = "http://localhost:5173/";
const CHROME = "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe";
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let ws, seq = 0; const pend = new Map();
function send(method, params = {}, sessionId) {
  return new Promise((res, rej) => { const id = ++seq;
    const t = setTimeout(() => { pend.delete(id); rej(new Error("cdp timeout " + method)); }, 30000);
    pend.set(id, (m) => { clearTimeout(t); m.error ? rej(new Error(method + ": " + JSON.stringify(m.error))) : res(m); });
    ws.send(JSON.stringify(sessionId ? { id, method, params, sessionId } : { id, method, params })); });
}
const ev = async (sid, code) => (await send("Runtime.evaluate", { expression: code, returnByValue: true, awaitPromise: true }, sid)).result?.result?.value;
const main = async () => {
  try { await fetch(`http://127.0.0.1:${PORT}/json/version`, { signal: AbortSignal.timeout(1200) }); } catch {
    const c = spawn(CHROME, ["--headless=new", `--remote-debugging-port=${PORT}`, `--user-data-dir=${resolve(tmpdir(),"p9r7-scrim")}`, "--no-first-run", "--hide-scrollbars", "--window-size=800,500", "--force-device-scale-factor=1","about:blank"], { detached: true, stdio: "ignore", windowsHide: true }); c.unref();
    for (let i=0;i<40;i++){await sleep(250);try{const r=await fetch(`http://127.0.0.1:${PORT}/json/version`,{signal:AbortSignal.timeout(1000)});if(r.ok)break;}catch{}}
  }
  const v = await (await fetch(`http://127.0.0.1:${PORT}/json/version`)).json();
  ws = new WebSocket(v.webSocketDebuggerUrl);
  await new Promise((res, rej) => { ws.addEventListener("open", res); ws.addEventListener("error", rej); });
  ws.addEventListener("message", (m) => { const j = JSON.parse(m.data); if (j.id && pend.has(j.id)) { pend.get(j.id)(j); pend.delete(j.id); } });
  const t = await send("Target.createTarget", { url: URL_ });
  const sid = (await send("Target.attachToTarget", { targetId: t.result.targetId, flatten: true })).result.sessionId;
  await send("Page.enable", {}, sid); await send("Runtime.enable", {}, sid);
  await send("Emulation.setDeviceMetricsOverride", { width: 2208, height: 968, deviceScaleFactor: 1, mobile: false }, sid);
  for (let i=0;i<40;i++){await sleep(500); if(await ev(sid,"!!(window.__bh&&window.__bh.ready)").catch(()=>false)) break;}
  await ev(sid, "__bh.startLevel(1)"); await sleep(2500);
  console.log(await ev(sid, `(() => {
    const hud = document.getElementById("hud"); const cs = getComputedStyle(hud);
    const s = hud.querySelector(".topscrim"); const ss = s && getComputedStyle(s); const r = s && s.getBoundingClientRect();
    return JSON.stringify({ ctl: cs.getPropertyValue("--ctl"), sp: cs.getPropertyValue("--sp"),
      hold: cs.getPropertyValue("--scrim-hold"), h: cs.getPropertyValue("--scrim-h"),
      ink: cs.getPropertyValue("--scrim-ink"),
      scrimH: ss && ss.height, scrimRect: r && [Math.round(r.x),Math.round(r.y),Math.round(r.width),Math.round(r.height)],
      bg: ss && ss.backgroundImage.slice(0,160), display: ss && ss.display }, null, 2);
  })()`));
  await send("Target.closeTarget", { targetId: t.result.targetId }).catch(()=>{});
  process.exit(0);
};
main().catch(e=>{console.error(e);process.exit(1);});
