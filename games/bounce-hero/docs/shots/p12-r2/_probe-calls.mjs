#!/usr/bin/env node
// P12-R1 draw-call decomposition probe.
//
// WHY: PERF-baseline.md reports 193..285 draw calls per frame but no attribution. The correlation it found
// (frame time vs draw calls r = +0.88..+0.99) is only actionable once we know WHICH objects produce them.
//
// HOW THE SCENE IS PINNED (the perf agent's complaint was "自动玩家每轮场面不同", so a bare A/B is invalid):
//   * document-start virtual clock: rAF is a queue we pump, performance.now() advances only when we pump,
//     so every frame sees an identical fixed dt;
//   * seeded Math.random (ctx.random === Math.random), so monster kinds/lanes/particles repeat exactly;
//   * a fixed action script: __bh.demoStep() once every N pumped frames, for a fixed number of pumped frames.
// Two runs of the same label therefore produce the same scene; `fingerprint` proves it (printed as a hash).
//
// USAGE:
//   node _probe-calls.mjs --url http://localhost:5173/ --label base --vp desktop-ref --frames 900 --checkpoints 180,360,540,720,900
import { resolve } from "node:path";
import { createHash } from "node:crypto";
import {
  OUT, ensureChrome, connect, openGameTab, setViewport, evalJs, evalJson, waitForExpr,
  ensureBh, sleep, saveJson, appendJsonl, send, dropStaleTabs,
} from "./_lib.mjs";
import { VT, PROBE } from "./_probe-core.mjs";

const VPS = {
  "phone-portrait": { w: 390, h: 844, dsf: 2, mobile: true, cpu: 4 },
  "phone-landscape": { w: 844, h: 390, dsf: 2, mobile: true, cpu: 4 },
  "tablet-portrait": { w: 768, h: 1024, dsf: 2, mobile: true, cpu: 4 },
  "desktop-ref": { w: 1280, h: 720, dsf: 1, mobile: false, cpu: 1 },
};
const DT = 1000 / 60;          // fixed 60 Hz virtual frame
const STEP_EVERY = 6;          // one demoStep per 6 pumped frames (= every 100 ms of game time)

const sha = (s) => createHash("sha256").update(s).digest("hex").slice(0, 16);
const GAME_SEED = 0x9E3779B9;   // same in every run; only the game's own ctx.random stream is seeded
const SEED_FN = `__bh.ctx.random = __p12vt.mulberry(${GAME_SEED});`;

/** Pump `frames` virtual frames, calling one scripted action per STEP_EVERY frames.
 *  script=autoplay : __bh.demoStep() (aim -> fire -> pick card), the same load the perf baseline used.
 *  script=aim      : aim at the current target but never fire, so the 44-cell aim guide stays on screen.
 *                    This is the WORST frame for draw calls and the one a human player sits in while dragging.
 */
async function runScript(sid, frames, script) {
  let steps = 0, err = null, phases = {};
  for (let f = 0; f < frames; f += STEP_EVERY) {
    const expr = script === "aim"
      ? `(()=>{ try { __p12vt.step(${STEP_EVERY}, ${DT}); const t = __bh.target();
          const s = t ? __bh.aimTo({x:t.x, z:t.z}) : {action:"no-target"};
          const p = __bh.state().phase; return {phase:p, action:"aim", target: t ? t.id : null}; } catch (e) { return {err: String(e && e.stack || e)}; } })()`
      : `(()=>{ try { __p12vt.step(${STEP_EVERY}, ${DT}); const s = __bh.demoStep(); return {phase: __bh.state().phase, action: s && s.action || null}; } catch (e) { return {err: String(e && e.stack || e)}; } })()`;
    const r = await evalJson(sid, expr);
    if (r?.err) { err = r.err; break; }
    steps++;
    phases[r.phase] = (phases[r.phase] || 0) + 1;
    await sleep(0);
  }
  return { steps, err, phaseHistogram: phases };
}

async function snapshot(sid, tag) {
  const inv = await evalJson(sid, "__p12.inventory()");
  const fp = await evalJson(sid, "__p12.fingerprint()");
  const m = await evalJson(sid, "__p12.measure()");
  const sig = await evalJson(sid, "__p12.sigs()");
  return {
    tag,
    inventory: inv,
    sigs: sig,
    fingerprint: { render: sha(fp.render), objects: sha(fp.objects), renderLines: fp.render.split("\n").length, objLines: fp.objects.split("\n").length },
    draw: m,
  };
}

async function main() {
  const arg = (n, d) => (process.argv.includes(n) ? process.argv[process.argv.indexOf(n) + 1] : d);
  const label = arg("--label", "base");
  const vpName = arg("--vp", "desktop-ref");
  const urlBase = arg("--url", "http://localhost:5173/");
  const frames = Number(arg("--frames", 900));
  const script = arg("--script", "autoplay");
  const cps = arg("--checkpoints", "180,360,540,720,900").split(",").map(Number);
  const vp = VPS[vpName];
  // --extra lets the SAME build be run in its pre-R2 state: ?noaiminst=1 disables exactly the aim-guide
  // InstancedMesh path, so `default` vs `?noaiminst=1` is a same-build paired A/B rather than a
  // cross-build comparison (R1's lesson: a cross-build diff is not a valid before/after).
  const extra = arg("--extra", "");
  const url = urlBase + (urlBase.includes("?") ? "&" : "?") + "perf=1" + extra;
  const outName = `calls-${label}-${vpName}-${script}.json`;

  const chrome = await ensureChrome();
  await connect();
  const dropped = await dropStaleTabs();
  const tab = await openGameTab(url, vp);
  const record = { t: new Date().toISOString(), kind: "p12-drawcall-decomposition", label, url, viewport: vpName,
    size: `${vp.w}x${vp.h}@${vp.dsf}`, cpuThrottle: vp.cpu, dt: DT, stepEvery: STEP_EVERY, frames, checkpoints: cps,
    script, snaps: [] };

  try {
    await send("Page.addScriptToEvaluateOnNewDocument", { source: VT }, tab.sid);
    await send("Page.addScriptToEvaluateOnNewDocument", { source: PROBE }, tab.sid);
    await send("Page.reload", {}, tab.sid);
    await waitForExpr(tab.sid, "!!(window.__bh && window.__bh.ready)", 60000).catch(() => ensureBh(tab.sid, 40));
    await setViewport(tab.sid, { w: vp.w, h: vp.h, dsf: vp.dsf, mobile: vp.mobile });
    await send("Emulation.setCPUThrottlingRate", { rate: 1 }, tab.sid);
    await sleep(600);

    const ok = await evalJs(tab.sid, "!!(window.__p12vt && window.__p12 && window.__bh)");
    if (!ok) throw new Error("instrumentation did not install (window.__p12vt / __p12 missing)");

    await evalJson(tab.sid, "__bh.startLevel(1)");
    await evalJson(tab.sid, "__bh.setSpeed(1)");
    await evalJson(tab.sid, "__bh.forceWave(1)");
    // take the clock live only now: startLevel / setSpeed above already ran on the real clock, and re-running
    // them under the virtual clock would restart the level with a different t=0 base.
    await evalJs(tab.sid, "__p12vt.on()");
    // seed ONLY the game's stream. startLevel already ran, but it rolls no gameplay dice before the first
    // update (newRun is driven from the first frame), so swapping the generator here is still ahead of the
    // first random consumption.
    await evalJs(tab.sid, SEED_FN);

    let done = 0;
    const nextCps = [...cps].sort((a, b) => a - b);
    for (const cp of nextCps) {
      if (cp > frames) break;
      const r = await runScript(tab.sid, cp - done, script);
      if (r.err) throw new Error("pump failed at frame " + cp + ": " + r.err);
      done = cp;
      record.snaps.push(await snapshot(tab.sid, `f${cp}`));
      const s = record.snaps[record.snaps.length - 1];
      console.log(`[p12] ${label}/${script} ${vpName} f${cp}: mainCalls=${s.draw.totalCalls} +shadow=${s.draw.shadowPassCalls} =${s.draw.allPasses} tris=${s.draw.totalTris} leaves=${s.draw.visibleLeaves}/${s.draw.leaves} phase=${s.inventory.phase} round=${s.inventory.round} monsters=${s.inventory.monsters} fp=${s.fingerprint.render}/${s.fingerprint.objects}`);
      for (const [c, e] of Object.entries(s.draw.cats).sort((a, b) => b[1].calls - a[1].calls)) {
        console.log(`[p12]        main=${String(e.calls).padStart(4)} +sh=${String(e.allPasses - e.calls).padStart(4)}  ${c}  (visible ${e.visible}/${e.nodes} nodes, tris=${e.tris})`);
      }
      console.log(`[p12]        sigs: scenery buckets ${s.sigs.scenery.bucketsToday}->${s.sigs.scenery.bucketsIfColorDropped} (${s.sigs.scenery.meshes} meshes, ${s.sigs.scenery.distinctColors} colours) | one monster ${s.sigs.oneMonster.bucketsToday}->${s.sigs.oneMonster.bucketsIfColorDropped} (${s.sigs.oneMonster.meshes} meshes) | mergeInfo=${JSON.stringify(s.sigs.mergeInfo)}`);
    }
    record.consoleErrors = await evalJson(tab.sid, "__bh.errors()").catch(() => null);
    record.state = await evalJson(tab.sid, "(()=>{const s=__bh.state();return {phase:s.phase,round:s.round,kills:s.kills,monsters:s.monsterCount,objects:__bh.ctx.objects.size};})()");
    // the "frozen frame" the whole table is about: restore the real clock so nothing is left patched
    record.frozenFrame = record.snaps[record.snaps.length - 1];
  } catch (e) {
    record.error = String(e && e.stack || e);
    throw e;
  } finally {
    const f = saveJson(outName, record);
    appendJsonl("runs.jsonl", { t: record.t, kind: "p12-decomposition", label, viewport: vpName });
    await send("Target.closeTarget", { targetId: tab.targetId }).catch(() => {});
    console.log(`[p12] -> ${f}  (browser=${chrome} droppedTabs=${dropped})`);
  }
  process.exit(0);
}
main().catch((e) => { console.error("[p12] fatal:", e); process.exit(1); });
