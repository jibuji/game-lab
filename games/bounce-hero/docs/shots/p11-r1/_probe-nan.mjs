// locate the NaN source in the static merge: scan every scenery mesh's geometry + world matrix for non-finite values
import { URL_, ensureChrome, connect, openGameTab, evalJson, waitForExpr, sleep, send, dropStaleTabs } from "./_lib.mjs";
await ensureChrome(); await connect(); await dropStaleTabs();
const tab = await openGameTab(URL_ + "?nomerge=1", { w: 390, h: 844, dsf: 2, mobile: true });
await waitForExpr(tab.sid, "!!(window.__bh && window.__bh.ready)", 60000).catch(() => {});
await sleep(1200);
const r = await evalJson(tab.sid, `(()=>{
  const scenery = __bh.view.scene.children.find(c => c.type === "Group" && c.children.length > 3);
  scenery.updateWorldMatrix(true, true);
  const bad = [];
  let n = 0;
  const fin = (v) => Number.isFinite(v);
  scenery.traverse(node => {
    if (!node.isMesh) return;
    n++;
    const e = node.matrixWorld.elements;
    const mBad = !e.every(fin);
    const p = node.geometry.attributes.position, na = node.geometry.attributes.normal;
    let pBad = false, vBad = false;
    if (p && !fin(p.array[0])) pBad = "posFirst";
    else if (p) for (let i = 0; i < p.array.length; i++) if (!fin(p.array[i])) { pBad = "pos@" + i; break; }
    if (!pBad && na) for (let i = 0; i < na.array.length; i++) if (!fin(na.array[i])) { vBad = "nrm@" + i; break; }
    const det = node.matrixWorld.determinant();
    if (mBad || pBad || vBad || !fin(det)) bad.push({
      hull: !!node.userData.hull, color: node.material.color && node.material.color.getHexString(),
      verts: p ? p.count : -1, mBad, pBad, vBad, det,
      mw: Array.from(e).map(v => +v.toFixed(3)),
      local: { pos: node.position.toArray().map(v => +v.toFixed(3)), scale: node.scale.toArray().map(v => +v.toFixed(3)) },
    });
  });
  return { meshes: n, badCount: bad.length, bad: bad.slice(0, 12) };
})()`);
console.log(JSON.stringify(r, null, 1));
await send("Target.closeTarget", { targetId: tab.targetId });
process.exit(0);