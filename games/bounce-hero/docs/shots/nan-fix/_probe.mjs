// NaN 几何体定位探针 v2（诊断用；只读，不改任何游戏文件）
// 用法：node docs/shots/nan-fix/_probe.mjs
import { openTab, closeTab, evalJson, evalJs, waitFor, sleep, wake } from "../../../tools/lib/cdp.mjs";
import { writeFileSync, mkdirSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "../../..");
const OUT = resolve(ROOT, "docs/shots/nan-fix");

// 遍历场景，找出 position 里有 NaN 的 geometry（interleaved 安全）
const SCAN = `(() => {
  const scene = __bh.view.scene;
  const out = { geometries: 0, meshes: 0, nan: [] };
  const seen = new Set();
  const chain = (o) => { const a = []; let n = o; while (n) { a.push(n.name || n.type); n = n.parent; } return a.join(" < "); };
  scene.updateMatrixWorld(true);
  scene.traverse((o) => {
    out.meshes++;
    const geo = o.geometry;
    if (!geo || !geo.attributes || !geo.attributes.position) return;
    if (seen.has(geo.uuid)) return;
    seen.add(geo.uuid);
    out.geometries++;
    const a = geo.attributes.position;
    const n = a.count;
    const bad = [], inf = [];
    const bb = { x0: Infinity, x1: -Infinity, y0: Infinity, y1: -Infinity, z0: Infinity, z1: -Infinity };
    let finiteVerts = 0;
    for (let i = 0; i < n; i++) {
      const x = a.getX(i), y = a.getY(i), z = a.getZ(i);
      if (Number.isNaN(x) || Number.isNaN(y) || Number.isNaN(z)) { if (bad.length < 24) bad.push(i); continue; }
      if (!Number.isFinite(x) || !Number.isFinite(y) || !Number.isFinite(z)) { if (inf.length < 8) inf.push(i); continue; }
      finiteVerts++;
      if (x < bb.x0) bb.x0 = x; if (x > bb.x1) bb.x1 = x;
      if (y < bb.y0) bb.y0 = y; if (y > bb.y1) bb.y1 = y;
      if (z < bb.z0) bb.z0 = z; if (z > bb.z1) bb.z1 = z;
    }
    if (!bad.length && !inf.length) return;
    const m = Array.isArray(o.material) ? o.material[0] : o.material;
    out.nan.push({
      uuid: geo.uuid, geoType: geo.type,
      objName: o.name || "(unnamed)", objType: o.type,
      parentChain: chain(o), hull: !!o.userData.hull,
      frustumCulled: o.frustumCulled, visible: o.visible,
      vertices: n, nanVerts: bad.length ? "(>" + bad.length + ")" : 0, infVerts: inf.length,
      nanVertIndices: bad, infVertIndices: inf,
      finiteBox: finiteVerts ? bb : null, finiteVerts,
      attrs: Object.keys(geo.attributes),
      matType: m && m.type,
      matColor: m && m.color ? m.color.getHexString() : null,
      matEmissive: m && m.emissive ? m.emissive.getHexString() : null,
      worldMatrixHasNaN: Array.from(o.matrixWorld.elements).some((v) => !Number.isFinite(v)),
      worldPos: [o.matrixWorld.elements[12], o.matrixWorld.elements[13], o.matrixWorld.elements[14]],
    });
  });
  return out;
})()`;

// 强制给每个可见 mesh 重算 boundingSphere（视锥剔除每帧都会这么干），把 warning 逼出来
const FORCE = `(() => {
  let n = 0;
  const walk = (o) => {
    if (o.geometry && o.geometry.attributes && o.geometry.attributes.position) { o.geometry.boundingSphere = null; o.geometry.computeBoundingSphere(); n++; }
    for (const c of o.children) walk(c);
  };
  walk(__bh.view.scene);
  return n;
})()`;

// 直接问 three：这个 geometry 的 boundingSphere 是不是 NaN
const RADIUS = `(() => {
  const bad = [];
  const seen = new Set();
  __bh.view.scene.traverse((o) => {
    const g = o.geometry;
    if (!g || !g.attributes || !g.attributes.position || seen.has(g.uuid)) return;
    seen.add(g.uuid);
    g.boundingSphere = null; g.computeBoundingSphere();
    if (!Number.isFinite(g.boundingSphere.radius)) bad.push({ uuid: g.uuid, type: o.type, name: o.name || "(unnamed)", hull: !!o.userData.hull, radius: String(g.boundingSphere.radius) });
  });
  return bad;
})()`;

const ERRS = `(() => {
  const es = __bh.errors();
  return es.map((e) => {
    const m = e.msg;
    const uu = (m.match(/"uuid":"([0-9a-f-]{36})"/) || [])[1] || null;
    const nulls = (m.match(/null/g) || []).length;
    return { kind: e.kind, first: m.slice(0, 130).replace(/\\s+/g, " "), uuid: uu, nullCount: nulls, len: m.length };
  });
})()`;

const main = async () => {
  mkdirSync(OUT, { recursive: true });
  const t = await openTab("http://localhost:5173/");
  const steps = [];
  try {
    await wake(t).catch((e) => console.log("[probe] wake failed (继续):", e.message));
    await waitFor(t, "!!(window.__bh && window.__bh.ready)", 25000, 250);
    await sleep(1500);

    const snap = async (label) => {
      const scan = await evalJson(t, SCAN);
      const radiusBad = await evalJson(t, RADIUS);
      const errs = await evalJson(t, ERRS);
      steps.push({ label, geometries: scan.geometries, meshes: scan.meshes, nan: scan.nan, radiusBad, errCount: errs.length, errKinds: [...new Set(errs.map((e) => e.first))].slice(0, 8), errUuids: [...new Set(errs.map((e) => e.uuid).filter(Boolean))].slice(0, 30) });
      return steps[steps.length - 1];
    };

    const s0 = await snap("load");
    console.log("[probe] load: geoms=%d meshes=%d nan=%d radiusBad=%d errs=%d", s0.geometries, s0.meshes, s0.nan.length, s0.radiusBad.length, s0.errCount);

    await evalJson(t, "__bh.startLevel(1)");
    await sleep(1200);
    const s1 = await snap("level-start");
    console.log("[probe] level: geoms=%d meshes=%d nan=%d radiusBad=%d errs=%d", s1.geometries, s1.meshes, s1.nan.length, s1.radiusBad.length, s1.errCount);

    // 打几发：命中、连击、飘字、粒子全都会在飞行/命中时生成几何体
    for (let i = 0; i < 3; i++) {
      await evalJson(t, `(() => { const tg = __bh.target(); if (!tg) return null; __bh.aimTo({x:tg.x,z:tg.z}); return __bh.fire(); })()`);
      await sleep(900);
      const s = await snap(`volley-${i + 1}`);
      console.log("[probe] volley%d: geoms=%d meshes=%d nan=%d radiusBad=%d errs=%d", i + 1, s.geometries, s.meshes, s.nan.length, s.radiusBad.length, s.errCount);
    }
    await sleep(2500);
    const s2 = await snap("settle");
    console.log("[probe] settle: geoms=%d meshes=%d nan=%d radiusBad=%d errs=%d", s2.geometries, s2.meshes, s2.nan.length, s2.radiusBad.length, s2.errCount);
    await evalJson(t, FORCE).catch(() => null);

    // 最后再扫一次，把强制重算后新出现的错误也收进来
    const s3 = await snap("after-force");
    console.log("[probe] after-force: nan=%d radiusBad=%d errs=%d", s3.nan.length, s3.radiusBad.length, s3.errCount);

    const file = resolve(OUT, "scan.json");
    writeFileSync(file, JSON.stringify({ at: new Date().toISOString(), steps }, null, 2));
    console.log("[probe] ->", file);
    if (steps.some((s) => s.nan.length)) console.log("[probe] FOUND NaN:\n" + JSON.stringify(steps.filter((s) => s.nan.length).map((s) => ({ label: s.label, nan: s.nan })), null, 2));
    if (steps.some((s) => s.radiusBad.length)) console.log("[probe] radiusNaN:\n" + JSON.stringify(steps.filter((s) => s.radiusBad.length).map((s) => ({ label: s.label, radiusBad: s.radiusBad })), null, 2));
    console.log("[probe] errs:\n" + JSON.stringify(steps.map((s) => ({ label: s.label, errs: s.errCount, kinds: s.errKinds, uuids: s.errUuids })), null, 2));
  } finally {
    await closeTab(t);
  }
};
main().catch((e) => { console.error("[probe] fatal:", e); process.exit(1); });
