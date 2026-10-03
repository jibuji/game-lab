// dump every merged scenery batch: material, vertex count, bounding box — to find which bucket lost geometry
import { URL_, ensureChrome, connect, openGameTab, evalJson, waitForExpr, ensureBh, sleep, send, dropStaleTabs } from "./_lib.mjs";
const arg = (n, d) => (process.argv.includes(n) ? process.argv[process.argv.indexOf(n) + 1] : d);
await ensureChrome(); await connect(); await dropStaleTabs();
const first = arg("--first", "merge");
const url = first === "merge" ? URL_ : URL_ + "?nomerge=1";
const tab = await openGameTab(url, { w: 390, h: 844, dsf: 2, mobile: true });
await waitForExpr(tab.sid, "!!(window.__bh && window.__bh.ready)", 60000).catch(() => ensureBh(tab.sid, 40));
await sleep(1200);
const r = await evalJson(tab.sid, `(()=>{
  const scenery = __bh.view.scene.children.find(c => c.type === "Group" && c.children.length > 3);
  const out = [];
  const box = new (Object.getPrototypeOf(__bh.view.scene).constructor === Object ? Object : window.Object)();
  const rows = [];
  let totalV = 0, meshes = 0;
  scenery.traverse(n => {
    if (!n.isMesh) return;
    meshes++;
    const g = n.geometry;
    if (!g.boundingBox) g.computeBoundingBox();
    const b = g.boundingBox;
    totalV += g.attributes.position.count;
    if (rows.length < 40) rows.push({
      hull: !!n.userData.hull, type: n.material.type, color: n.material.color && n.material.color.getHexString(),
      side: n.material.side, verts: g.attributes.position.count, indexed: !!g.index,
      min: [b.min.x, b.min.y, b.min.z].map(v => +v.toFixed(2)), max: [b.max.x, b.max.y, b.max.z].map(v => +v.toFixed(2)),
    });
  });
  return { meshes, totalV, rows };
})()`);
console.log(first, "meshes=", r.meshes, "totalVerts=", r.totalV);
for (const row of r.rows) console.log(" ", JSON.stringify(row));
await send("Target.closeTarget", { targetId: tab.targetId });
process.exit(0);