#!/usr/bin/env node
// P11-R1 §1 A/B: where does the frame time actually go, and which quality knob buys what?
// Every case runs the SAME real-input autoplay at the SAME viewport; only the renderer knob changes.
//
// Usage: node docs/shots/p11-r1/_ab.mjs [--vp phone-portrait] [--cpu 4] [--sec 8]
import { resolve } from "node:path";
import {
  OUT, URL_, ensureChrome, connect, openGameTab, setViewport, evalJs, evalJson, waitForExpr, ensureBh,
  freshRun, sleep, shot, statsOf, saveJson, appendJsonl, send, dropStaleTabs,
} from "./_lib.mjs";

const VPS = {
  "phone-portrait": { w: 390, h: 844, dsf: 2, mobile: true },
  "phone-landscape": { w: 844, h: 390, dsf: 2, mobile: true },
  "tablet-portrait": { w: 768, h: 1024, dsf: 2, mobile: true },
  "desktop-ref": { w: 1280, h: 720, dsf: 1, mobile: false },
};

const AUTOPLAY = `
window.__p11auto = { on:false, steps:0, last:null, err:null };
window.__p11auto.timer = setInterval(() => {
  const A = window.__p11auto; if (!A.on) return;
  try { const r = __bh.demoStep(); A.steps++; A.last = r && r.action; }
  catch (e) { A.err = String(e && e.message || e); }
}, 60);
window.__p11autoStart = () => { window.__p11auto.on = true; window.__p11auto.steps = 0; };
window.__p11autoStop = () => { window.__p11auto.on = false; };`;

// each case: a JS snippet applied to window.__bh.view.renderer, plus a screenshot tag
const CASES = [
  { name: "A-baseline", note: "as shipped", js: "null" },
  { name: "B-no-shadow", note: "shadowMap.enabled = false (isolates the shadow pass)", js: "__bh.view.renderer.shadowMap.enabled = false; __bh.view.scene.traverse(n=>{if(n.isDirectionalLight)n.castShadow=false;});" },
  { name: "C-dpr1", note: "setPixelRatio(1) (isolates fill rate)", js: "__bh.view.renderer.setPixelRatio(1); __bh.view.syncSize(true);" },
  { name: "D-dpr1-no-shadow", note: "both", js: "__bh.view.renderer.shadowMap.enabled=false; __bh.view.scene.traverse(n=>{if(n.isDirectionalLight)n.castShadow=false;}); __bh.view.renderer.setPixelRatio(1); __bh.view.syncSize(true);" },
  { name: "E-shadow-on-dpr1", note: "dpr1 but shadows back on (A vs C shows fill cost)", js: "__bh.view.renderer.setPixelRatio(1); __bh.view.syncSize(true);" },
  { name: "F-fx-off", note: "hide every fx object (isolates particle cost)", js: "window.__p11noFx = true; const m = __bh.ctx.objects.values(); for (const o of m) if (o.fx?.script) o.visible = false;" },
];

async function measure(sid, sec) {
  await evalJs(sid, "__p11.arm(); __p11autoStart()");
  await sleep(sec * 1000);
  const frames = await evalJson(sid, "(()=>{__p11autoStop(); __p11.disarm(); return __p11.frames;})()");
  const ph = await evalJson(sid, "({...window.__perf})").catch(() => null);
  const st = await evalJson(sid, "({phase:__bh.state().phase, round:__bh.state().round, kills:__bh.state().kills, steps:__p11auto.steps, err:__p11auto.err, objects:__bh.ctx.objects.size})");
  return { frames: statsOf(frames || []), perf: ph, state: st };
}

async function main() {
  const arg = (n, d) => (process.argv.includes(n) ? process.argv[process.argv.indexOf(n) + 1] : d);
  const vpName = arg("--vp", "phone-portrait"), cpu = Number(arg("--cpu", 4)), sec = Number(arg("--sec", 8));
  const vp = VPS[vpName];
  const chrome = await ensureChrome();
  await connect();
  await dropStaleTabs();
  const tab = await openGameTab(URL_ + "?perf=1", vp);
  await send("Emulation.setCPUThrottlingRate", { rate: cpu }, tab.sid);
  console.log(`[ab] browser=${chrome} vp=${vpName} ${vp.w}x${vp.h}@${vp.dsf} cpu=${cpu}x sec=${sec}`);
  const m = { t: new Date().toISOString(), viewport: vpName, size: `${vp.w}x${vp.h}@${vp.dsf}`, cpuThrottle: cpu, cases: [] };
  try {
    await waitForExpr(tab.sid, "!!(window.__bh && window.__bh.ready)", 60000).catch(() => ensureBh(tab.sid, 40));
    for (const c of CASES) {
      try {
        await send("Page.bringToFront", {}, tab.sid).catch(() => {});
        await freshRun(tab.sid, 1, 1);
        await evalJs(tab.sid, AUTOPLAY);
        await evalJs(tab.sid, c.js); // apply the knob (A applies nothing = as shipped)
        await sleep(700);
        const r = await measure(tab.sid, sec);
        const f = r.frames;
        m.cases.push({ name: c.name, note: c.note, js: c.js, frames: f, viewMs: r.perf ? +(r.perf.view / r.perf.n).toFixed(2) : null, hudMs: r.perf ? +(r.perf.hud / r.perf.n).toFixed(2) : null, state: r.state });
        console.log(`[ab] ${c.name}: n=${f?.n} mean=${f?.meanMs}ms fps=${f?.fpsMean} p95=${f?.p95}ms >50ms=${f?.longOver50Pct}% view=${m.cases.at(-1).viewMs}ms state=${JSON.stringify(r.state)}`);
        m.cases.at(-1).shot = await shot(tab.sid, resolve(OUT, `ab-${vpName}-${c.name}.png`), vp.w * vp.dsf, vp.h * vp.dsf);
      } catch (e) {
        m.cases.push({ name: c.name, error: e.message });
        console.error(`[ab] ${c.name} FAILED: ${e.message}`);
      }
    }
    m.consoleErrors = await evalJson(tab.sid, "__bh.errors()").catch(() => null);
  } finally {
    const f = saveJson(`ab-${vpName}.json`, m);
    appendJsonl("runs.jsonl", { t: m.t, kind: "ab", vp: vpName });
    await send("Target.closeTarget", { targetId: tab.targetId }).catch(() => {});
    console.log(`[ab] -> ${f}`);
  }
  process.exit(0);
}
main().catch((e) => { console.error("[ab] fatal:", e); process.exit(1); });