// p8-groups.mjs — the draw-group A/B, measured in the running page.
//
// It re-runs every scripted primitive's geometry() through a fresh BuildCtx, exactly as the renderer did
// at boot, and counts:
//   before = ctx.groups.length after the final flush  -> what HEAD emitted: one group per material CHANGE
//   after  = ctx.toGeometry().groups.length           -> what the merge emits: one run per distinct recipe
// Same code, same params, same generators, in one page: the only variable is the merge.
const A_B = `(async () => {
  const g = window.__tankRally; if (!g) return { booted: false };
  const R = g.renderer;
  const { BuildCtx } = await import('/runtime/engine/renderer.js');
  const before = {}, after = {}, tris = {};
  let bTot = 0, aTot = 0, tTot = 0, n = 0;
  for (const o of R.runtime.objects.values()) {
    const p = o.primitive;
    if (!p || p.kind !== 'scripted') continue;
    let mod; try { mod = await import('/' + p.script); } catch (e) { continue; }
    const fn = mod.geometry ?? mod.default;
    if (typeof fn !== 'function') continue;
    const ctx = new BuildCtx(R, p.params ?? {}, 0);
    try { fn(ctx); } catch (e) { continue; }
    if (!ctx.indices.length) continue;
    ctx._flushGroup();                       // what HEAD would have emitted, to the last triangle
    const b = ctx.groups.length;
    const geo = ctx.toGeometry();
    const a = geo.groups.length;
    const t = geo.index.count / 3;
    const k = p.script.replace('scripts/gen/', '');
    before[k] = (before[k] || 0) + b; after[k] = (after[k] || 0) + a; tris[k] = (tris[k] || 0) + t;
    bTot += b; aTot += a; tTot += t; n++;
  }
  const rows = Object.keys(before).map((k) => ({ gen: k, before: before[k], after: after[k], tris: Math.round(tris[k]) }))
    .sort((x, y) => y.before - x.before);
  return { objects: n, before: bTot, after: aTot, triangles: Math.round(tTot), rows };
})()`;

const out = [
  { do: "wait", ms: 800 },
  { do: "eval", js: A_B },
];
console.log(JSON.stringify(out, null, 2));