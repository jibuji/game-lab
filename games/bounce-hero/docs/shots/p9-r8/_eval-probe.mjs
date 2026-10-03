// P9-r8 · evaluate one expression from the capture file in the live page and print the real error.
// A gate that says "SyntaxError" has told you nothing; this tells you WHICH token and WHERE.
import { spawn } from "node:child_process";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { tmpdir } from "node:os";
const CDP = "9482", URL_ = "http://localhost:5173/";
const CHROME = "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe";
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let ws, seq = 0; const pend = new Map();
const send = (m, p = {}, s) => new Promise((res, rej) => { const id = ++seq;
  const t = setTimeout(() => rej(new Error("timeout " + m)), 30000);
  pend.set(id, (x) => { clearTimeout(t); x.error ? rej(new Error(m + ": " + JSON.stringify(x.error))) : res(x); });
  ws.send(JSON.stringify(s ? { id, method: m, params: p, sessionId: s } : { id, method: m, params: p })); });
const src = readFileSync(process.argv[2], "utf8");
const start = src.indexOf("const a11yStats");
const end = src.indexOf("})()`).catch", start);
const decl = src.slice(start, src.indexOf("\n", src.indexOf("}));", end) + 3));
const body = decl.slice(decl.indexOf("`") + 1, decl.lastIndexOf("`"));
const expr = `(() => {${body}})()`;
try {
  const r = await fetch(`http://127.0.0.1:${CDP}/json/version`, { signal: AbortSignal.timeout(1200) });
  if (!r.ok) throw new Error("no chrome");
} catch {
  const c = spawn(CHROME, ["--headless=new", `--remote-debugging-port=${CDP}`, `--user-data-dir=${resolve(tmpdir(), "p9r8-eval")}`,
    "--no-first-run", "--hide-scrollbars", "about:blank"], { detached: true, stdio: "ignore", windowsHide: true });
  c.unref();
  for (let i = 0; i < 40; i++) { await sleep(250);
    try { const r = await fetch(`http://127.0.0.1:${CDP}/json/version`, { signal: AbortSignal.timeout(800) }); if (r.ok) break; } catch {} }
}
const v = await (await fetch(`http://127.0.0.1:${CDP}/json/version`)).json();
ws = new WebSocket(v.webSocketDebuggerUrl);
await new Promise((res, rej) => { ws.addEventListener("open", res); ws.addEventListener("error", rej); });
ws.addEventListener("message", (m) => { const j = JSON.parse(m.data); if (j.id && pend.has(j.id)) { pend.get(j.id)(j); pend.delete(j.id); } });
const t = await send("Target.createTarget", { url: URL_ });
const sid = (await send("Target.attachToTarget", { targetId: t.result.targetId, flatten: true })).result.sessionId;
await send("Page.enable", {}, sid); await send("Runtime.enable", {}, sid);
for (let i = 0; i < 40; i++) { await sleep(400);
  const r = await send("Runtime.evaluate", { expression: "!!(window.__bh && window.__bh.ready)", returnByValue: true }, sid).catch(() => null);
  if (r?.result?.result?.value) break; }
const r = await send("Runtime.evaluate", { expression: "JSON.stringify(" + expr + ")", returnByValue: true }, sid);
if (r.result?.exceptionDetails) {
  const d = r.result.exceptionDetails;
  console.log("EXCEPTION:", d.text, "|", d.exception?.description?.slice(0, 300),
    "@ line", d.lineNumber, "col", d.columnNumber);
} else console.log("OK:", String(r.result?.result?.value).slice(0, 900));
await send("Target.closeTarget", { targetId: t.result.targetId }).catch(() => {});
process.exit(r.result?.exceptionDetails ? 1 : 0);
