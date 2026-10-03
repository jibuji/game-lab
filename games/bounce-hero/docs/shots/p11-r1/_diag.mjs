// boot diagnostic v2: capture console + exceptions from page load.
import { URL_, ensureChrome, connect, openGameTab, evalJs, sleep, send, onCdp } from "./_lib.mjs";
await ensureChrome(); await connect();
const tab = await openGameTab(URL_, { w: 390, h: 844, dsf: 2, mobile: true });
await send("Runtime.enable", {}, tab.sid);
await send("Log.enable", {}, tab.sid).catch(() => {});
const lines = [];
onCdp((msg) => {
  if (msg.sessionId !== tab.sid) return;
  if (msg.method === "Runtime.consoleAPICalled") lines.push(`[${msg.params.type}] ` + msg.params.args.map((a) => a.description ?? JSON.stringify(a.value)).join(" ").slice(0, 400));
  if (msg.method === "Runtime.exceptionThrown") lines.push(`[EXCEPTION] ` + (msg.params.exceptionDetails.exception?.description || msg.params.exceptionDetails.text).slice(0, 600));
  if (msg.method === "Log.entryAdded") lines.push(`[log:${msg.params.entry.level}] ${msg.params.entry.text} ${msg.params.entry.url ?? ""}`.slice(0, 400));
});
await sleep(5000);
console.log(lines.join("\n") || "(no console output)");
console.log("__bh:", await evalJs(tab.sid, "typeof window.__bh").catch((e) => "ERR " + e.message));
await send("Target.closeTarget", { targetId: tab.targetId });
process.exit(0);