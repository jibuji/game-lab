#!/usr/bin/env node
// Direct proof that the dev page and the dist page ran the SAME source, recorded with a timestamp.
// (The in-run fingerprint field inside ab-all.json is empty: that helper stringified a Promise, so it
//  returned {}. This script does the same check properly, outside the timed sample window.)
import {
  ensureChrome, connect, openGameTab, evalJs, waitForExpr, send, dropStaleTabs, setViewport,
} from "./_lib.mjs";

const URLS = { dev: "http://localhost:5173/?perf=1", dist: "http://127.0.0.1:5187/?perf=1" };
const EXPR = `(async()=>{
  const sum=(t)=>{let h=0;for(let i=0;i<t.length;i++){h=(h*31+t.charCodeAt(i))|0;}return h;};
  const grab=async(u)=>{try{const r=await fetch(u,{cache:'no-store'});const t=await r.text();
    return {ok:r.ok,len:t.length,sum:sum(t),head:t.slice(0,20).replace(/\\s+/g,' ')};}catch(e){return {err:String(e&&e.message||e)}}};
  return JSON.stringify({
    scripts:[...document.querySelectorAll('script[src]')].map(s=>s.getAttribute('src')),
    fx: await grab('/src/fx.js'), world: await grab('/src/world.js'),
    resources: performance.getEntriesByType('resource').filter(r=>/\\/src\\//.test(r.name)).map(r=>r.name.split('/').pop()).slice(0,20),
  });
})()`;

const out = { t: new Date().toISOString(), sides: {} };
await ensureChrome(); await connect(); await dropStaleTabs();
const tab = await openGameTab(URLS.dev, { w: 390, h: 844, dsf: 2, mobile: true });
for (const [name, url] of Object.entries(URLS)) {
  await send("Page.navigate", { url }, tab.sid);
  await waitForExpr(tab.sid, "!!(window.__bh && window.__bh.ready)", 60000).catch(() => {});
  // evalJs (not evalJson): the expression is async, and evalJson would JSON.stringify the Promise itself
  const raw = await evalJs(tab.sid, EXPR).then((s) => { try { return JSON.parse(s); } catch { return { raw: s }; } })
    .catch((e) => ({ err: e.message }));
  out.sides[name] = raw;
  console.log(`${name}:`, JSON.stringify(raw));
}
await setViewport(tab.sid, { w: 390, h: 844, dsf: 2, mobile: true });
await send("Target.closeTarget", { targetId: tab.targetId }, undefined).catch(() => {});
console.log(JSON.stringify(out.sides.dev?.fx?.sum) === JSON.stringify(out.sides.dist?.fx?.sum)
  ? "fx.js checksum IDENTICAL on both origins (note: dist has no /src/, see head field)"
  : "fx.js checksum DIFFERS (check head field: dist may return index.html via SPA fallback)");
process.exit(0);
