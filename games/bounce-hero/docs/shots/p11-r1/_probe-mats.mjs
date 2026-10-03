// how mergeable is the scene? group every mesh by a material signature and report the distribution.
import { URL_, ensureChrome, connect, openGameTab, evalJson, waitForExpr, ensureBh, freshRun, sleep, send, dropStaleTabs } from "./_lib.mjs";
await ensureChrome(); await connect(); await dropStaleTabs();
const tab = await openGameTab(URL_, { w: 390, h: 844, dsf: 2, mobile: true });
await waitForExpr(tab.sid, "!!(window.__bh && window.__bh.ready)", 60000).catch(() => ensureBh(tab.sid, 40));
await freshRun(tab.sid, 1, 1);
await sleep(1200);
const r = await evalJson(tab.sid, `(()=>{
  const sig = (m) => [m.type, m.color && m.color.getHexString(), m.emissive && m.emissive.getHexString(), m.emissiveIntensity,
    m.roughness, m.metalness, m.flatShading, m.side, m.transparent, m.opacity, m.depthWrite, m.visible,
    m.map ? m.map.uuid : "-", m.fog].join("|");
  const groups = new Map();
  let meshes = 0, hulls = 0, named = 0;
  const byName = {};
  __bh.view.scene.traverse(n => {
    if (!n.isMesh) return;
    meshes++;
    if (n.userData.hull) hulls++;
    const k = sig(n.material);
    if (!groups.has(k)) groups.set(k, []);
    groups.get(k).push(n);
    // classify by top-level ancestor
    let a = n; while (a.parent && a.parent !== __bh.view.scene) a = a.parent;
    byName[a.name || a.type] = (byName[a.name || a.type] || 0) + 1;
  });
  const sizes = [...groups.values()].map(v => v.length).sort((a,b)=>b-a);
  return { meshes, hulls, distinctMaterials: groups.size, groups: sizes.length, top20: sizes.slice(0,20),
    mergeable: sizes.filter(n=>n>1).reduce((a,b)=>a+b,0), byAncestor: byName,
    sample: [...groups.entries()].slice(0,3).map(([k,v])=>({sig:k, n:v.length})) };
})()`);
console.log(JSON.stringify(r, null, 1));
await send("Target.closeTarget", { targetId: tab.targetId });
process.exit(0);