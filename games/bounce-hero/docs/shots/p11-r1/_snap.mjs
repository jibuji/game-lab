// eyeball check: a normal in-game frame at the phone viewport, merged vs unmerged, in the SAME tab order
import { resolve } from "node:path";
import { URL_, ensureChrome, connect, openGameTab, evalJs, evalJson, waitForExpr, ensureBh, freshRun, sleep, shot, send, dropStaleTabs } from "./_lib.mjs";
const arg = (n, d) => (process.argv.includes(n) ? process.argv[process.argv.indexOf(n) + 1] : d);
await ensureChrome(); await connect(); await dropStaleTabs();
const vp = { w: 390, h: 844, dsf: 2, mobile: true };
const first = arg("--first", "merge"); // merge | nomerge
const url = first === "merge" ? URL_ : URL_ + "?nomerge=1";
const tab = await openGameTab(url, vp);
await waitForExpr(tab.sid, "!!(window.__bh && window.__bh.ready)", 60000).catch(() => ensureBh(tab.sid, 40));
await freshRun(tab.sid, 1, 1);
await sleep(1500);
console.log(first, JSON.stringify(await evalJson(tab.sid, `(()=>{const v=__bh.view;let m=0;v.scene.traverse(n=>{if(n.isMesh)m++});return {meshes:m, calls:v.renderer.info.render.calls, phase:__bh.state().phase};})()`)));
await shot(tab.sid, resolve(process.argv.includes("--out") ? process.argv[process.argv.indexOf("--out") + 1] : `docs/shots/p11-r1/eye-${first}.png`), vp.w * vp.dsf, vp.h * vp.dsf);
await send("Target.closeTarget", { targetId: tab.targetId });
process.exit(0);