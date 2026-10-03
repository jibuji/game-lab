import { URL_, ensureChrome, connect, openGameTab, evalJs, evalJson, sleep, waitForExpr, dropStaleTabs, ensureBh } from "./_lib.mjs";
await ensureChrome(); await connect();
await dropStaleTabs();
const tab = await openGameTab(URL_, { w: 390, h: 844, dsf: 2, mobile: true });
await waitForExpr(tab.sid, "!!(window.__bh && window.__bh.ready)", 30000).catch(() => {});
console.log("p11:", await evalJson(tab.sid, "({has:!!window.__p11, keys:Object.keys(window.__p11||{}), arm:typeof (window.__p11||{}).arm, push:typeof (window.__p11||{}).push})"));
console.log("push result:", await evalJson(tab.sid, "(()=>{try{__p11.push(); return {ok:true, wrapped:!!__bh.ctx.pushInput.__p11wrapped, armed:!!__bh.ctx.pushInput.__p11wrapped};}catch(e){return {ok:false, err:String(e)}}})()"));
console.log("final:", await evalJson(tab.sid, "({p11:!!window.__p11, arm:typeof (window.__p11||{}).arm, bh:!!window.__bh, wrapped: !!(window.__bh && __bh.ctx.pushInput.__p11wrapped)})"));
await send2("Target.closeTarget", { targetId: tab.targetId });
async function send2(m, p) { const { send } = await import("./_lib.mjs"); return send(m, p, tab.sid); }
process.exit(0);