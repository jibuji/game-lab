// 一次性诊断：角标在屏上为什么是「灰」的不是「白」的。只读 + 页面内临时拨杆，拍完拨回。
import { openSession, sleep, decodePng } from "./_lib.mjs";
import { diffImage } from "./_png.mjs";
import { writeFileSync, readFileSync, mkdirSync } from "node:fs";
import { resolve, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const HERE = dirname(fileURLToPath(import.meta.url));
const OUT = resolve(HERE, "diag");
mkdirSync(OUT, { recursive: true });

const PROPS = `(() => {
  const c = __bh.ctx, views = __bh.view.views;
  const id = [...c.objects.values()].filter(o => o.tags && o.tags.indexOf('cbo') >= 0).map(o => o.id)[0];
  const o = c.getObject(id), v = views.get(id), n = v.node, m = n.material;
  const sc = __bh.view.scene || __bh.view.root || null;
  const rend = window.__bh.renderer || (sc && sc.__r) || null;
  const fog = sc && sc.fog ? { type: sc.fog.type, color: sc.fog.color && sc.fog.color.getHexString(), near: sc.fog.near, far: sc.fog.far, density: sc.fog.density } : null;
  return {
    id, opacity: m.opacity, transparent: m.transparent, depthTest: m.depthTest, depthWrite: m.depthWrite,
    fog: m.fog, blending: m.blending, toneMapped: m.toneMapped, colorHex: m.color && m.color.getHexString(),
    mapColorSpace: m.map && m.map.colorSpace, mapW: m.map && m.map.image && m.map.image.width,
    renderOrder: n.renderOrder, nodeScale: [n.scale.x, n.scale.y],
    worldPos: [n.matrixWorld.elements[12], n.matrixWorld.elements[13], n.matrixWorld.elements[14]],
    camPos: window.__bh.cameraPos ? window.__bh.cameraPos() : null,
    sceneFog: fog,
    renderer: rend ? { toneMapping: rend.toneMapping, exposure: rend.toneMappingExposure, outputColorSpace: rend.outputColorSpace } : "no handle",
    parentScale: v.group ? [v.group.scale.x, v.group.scale.y, v.group.scale.z] : null,
    parentOpacity: v.group ? v.group.material && v.group.material.opacity : null,
  };
})()`;

async function main() {
  const s = await openSession("http://localhost:5173/");
  try {
    await s.waitFor("!!(window.__bh && window.__bh.ready)", 30000);
    await sleep(700);
    await s.evalJson("__bh.startLevel(20)");
    await s.evalJson("(() => { const S = __bh.ctx.self.state; S.skills = Object.assign({}, S.skills, { power: 40, multi: 6 }); return 1; })()");
    await s.evalJson("__bh.setSpeed(1)");
    await s.evalJson("__bh.forceWave(9)");
    await sleep(1400);
    await s.evalJson("(() => { const c = __bh.ctx; const o = c.emit.bind(c); c.emit = (n, p) => { if (n === 'screenShake' || n === 'cameraPunch') return undefined; return o(n, p); }; return 1; })()");
    for (let i = 0; i < 3000; i++) {
      const st = await s.evalJson("(() => { const g = __bh.state(); return { phase: g.phase, combo: g.combo, cards: g.phase === 'cards' }; })()");
      if (st.combo >= 3) break;
      if (st.cards) { await s.evalJson("__bh.pickCard(0)"); await sleep(120); continue; }
      if (st.phase === "aim") { await s.evalJson("__bh.demoStep()"); await sleep(60); continue; }
      await sleep(40);
    }
    await s.evalJson("(() => { const c = __bh.ctx; window.__f = setInterval(() => { c.hitUntil = performance.now() + 400; }, 10); const st = document.createElement('style'); st.textContent = '*,*::before,*::after{animation-play-state:paused !important;transition:none !important}'; document.head.appendChild(st); try { for (const a of document.getAnimations()) a.pause(); } catch (e) {} return 1; })()");
    await sleep(400);
    console.log("PROPS", JSON.stringify(await s.evalJson(PROPS), null, 1));
    const BID = JSON.stringify(await s.evalJson("(() => { const c = __bh.ctx; const id = [...c.objects.values()].filter(o => o.tags && o.tags.indexOf('cbo') >= 0).map(o => o.id)[0]; return id; })()"));
    const setVis = (v) => s.evalJson(`(() => { __bh.ctx.getObject(${BID}).visible = ${v}; return 1; })()`);
    const grab = async (n) => { const f = resolve(OUT, n + ".png"); await s.grab(f, null); return decodePng(readFileSync(f)); };
    const vary = async (n, expr) => { await s.evalJson(`(() => { const n = __bh.view.views.get(${BID}).node; ${expr}; n.material.needsUpdate = true; return 1; })()`); await sleep(280); return grab(n); };
    await setVis(true); await sleep(250); const base = await grab("0-base");
    await setVis(false); await sleep(250); const bg = await grab("z-bg");
    const cases = [
      ["1-fogOff", "n.material.fog = false"],
      ["2-mapOff-color", "n.material.map = null; n.material.color.setHex(0xffffff)"],
      ["3-colorBoost", "n.material.map = n.material.map; n.material.color.setRGB(4,4,4)"],
    ];
    const out = {};
    for (const [nm, expr] of cases) out[nm] = await vary(nm, expr);
    // 复位
    await s.evalJson(`(() => { const n = __bh.view.views.get(${BID}).node; n.material.fog = true; n.material.map = null; return 1; })()`).catch(() => {});
    const md = (X, Y, i) => Math.max(Math.abs(X.data[i * X.ch] - Y.data[i * X.ch]), Math.abs(X.data[i * X.ch + 1] - Y.data[i * Y.ch + 1]), Math.abs(X.data[i * X.ch + 2] - Y.data[i * Y.ch + 2]));
    const maskStats = (X) => {   // 只在「角标画出/没画出来」的掩膜像素上统计
      let n = 0, mx = 0, white = 0, sr = 0, sg = 0, sb = 0, x0 = 1e9, y0 = 1e9, x1 = -1, y1 = -1;
      for (let i = 0; i < X.w * X.h; i++) {
        if (md(base, bg, i) < 24) continue;
        const o = i * X.ch, r = X.data[o], g = X.data[o + 1], b = X.data[o + 2];
        n++; sr += r; sg += g; sb += b; mx = Math.max(mx, r, g, b);
        if (r >= 240 && g >= 235 && b >= 215) white++;
        const x = i % X.w, y = (i / X.w) | 0;
        if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y;
      }
      return { n, max: mx, white, mean: n ? [Math.round(sr / n), Math.round(sg / n), Math.round(sb / n)] : null, bbox: x1 < 0 ? null : [x0, y0, x1 - x0 + 1, y1 - y0 + 1] };
    };
    console.log("掩膜内统计（n=掩膜像素, max=最大通道, white=字面白 r>=240, mean=平均 RGB）");
    console.log(" base          ", JSON.stringify(maskStats(base)));
    for (const [nm] of cases) console.log((" " + nm).padEnd(15), JSON.stringify(maskStats(out[nm])));
    const d = diffImage(base, bg, 24, 1); writeFileSync(resolve(OUT, "diff-base-bg.png"), d.buf);
    console.log("maskPx", d.hot);
    console.log("errors", (await s.evalJson("__bh.errors()")).length);
  } finally { await s.close().catch(() => {}); }
}
main().catch((e) => { console.error("FATAL", String(e && e.stack || e).slice(0, 1200)); process.exit(2); });
