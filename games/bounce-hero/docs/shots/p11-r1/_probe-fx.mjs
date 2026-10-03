// P11 §5: is P4's fx mobile tier actually in effect? fx.js sizes its two particle systems at createFx()
// from matchMedia("(pointer: coarse)"); the system's geometry capacity IS the cap, so read it off the scene.
import { URL_, ensureChrome, connect, openGameTab, evalJson, waitForExpr, sleep, send, dropStaleTabs } from "./_lib.mjs";
const arg = (n, d) => (process.argv.includes(n) ? process.argv[process.argv.indexOf(n) + 1] : d);
await ensureChrome(); await connect(); await dropStaleTabs();
const out = [];
for (const [label, vp] of [["phone-portrait(coarse)", { w: 390, h: 844, dsf: 2, mobile: true }],
                            ["desktop-ref(fine)", { w: 1280, h: 720, dsf: 1, mobile: false }]]) {
  const tab = await openGameTab(URL_, vp);
  await waitForExpr(tab.sid, "!!(window.__bh && window.__bh.ready)", 60000).catch(() => {});
  await sleep(1200);
  const r = await evalJson(tab.sid, `(()=>{
    const caps = [];
    __bh.view.scene.traverse(n => { if (n.isPoints) caps.push({ cap: n.geometry.attributes.position.count, order: n.renderOrder }); });
    return { coarse: matchMedia("(pointer: coarse)").matches, dpr: devicePixelRatio, points: caps };
  })()`);
  out.push({ label, ...r });
  console.log(label, JSON.stringify(r));
  await send("Target.closeTarget", { targetId: tab.targetId });
  await sleep(300);
}
process.exit(0);