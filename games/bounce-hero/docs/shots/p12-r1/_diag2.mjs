#!/usr/bin/env node
import { ensureChrome, connect, openGameTab, evalJson, sleep, send, dropStaleTabs } from "./_lib.mjs";
import { VT } from "./_probe-core.mjs";
async function main() {
  const url = process.argv[2] || "http://localhost:5173/";
  await ensureChrome(); await connect(); await dropStaleTabs();
  const tab = await openGameTab(url, { w: 1280, h: 720, dsf: 1, mobile: false });
  try {
    await send("Page.addScriptToEvaluateOnNewDocument", { source: VT }, tab.sid);
    await send("Page.reload", {}, tab.sid);
    await sleep(2000);
    const j = async (e) => { try { return await evalJson(tab.sid, e); } catch (x) { return "THROW " + x.message; } };
    console.log("typeof performance.now  =", await j("typeof performance.now"));
    console.log("own descriptor         =", await j("JSON.stringify(Object.getOwnPropertyDescriptor(performance,'now') ? Object.getOwnPropertyDescriptor(performance,'now').get : 'none') ? 'accessor' : 'data')"));
    console.log("getter source          =", await j("String(Object.getOwnPropertyDescriptor(performance,'now').get)"));
    console.log("call it                =", await j("(()=>{try{return String(performance.now())}catch(e){return 'ERR '+e.message}})()"));
    console.log("prototype now          =", await j("typeof Performance.prototype.now"));
    console.log("errors                 =", await j("JSON.stringify(__bh ? __bh.errors() : 'no bh').slice(0,600)"));
  } finally { await send("Target.closeTarget", { targetId: tab.targetId }).catch(() => {}); }
  process.exit(0);
}
main().catch((e) => { console.error("fatal", e); process.exit(1); });
