#!/usr/bin/env node
// P11-R1 §3 safe area + §4 orientation: HUD layout under a simulated notch / home indicator, and across a
// portrait <-> landscape rotation.
//
// HOW THE SAFE AREA IS SIMULATED
//   The page already resolves env(safe-area-inset-*) through --spawn-safe-area-* (local/index.html), but a
//   desktop/emulated Chrome has no notch, so env() is 0 everywhere. This harness injects a stylesheet that
//   pins those custom properties to iPhone-X-class values (portrait: top 47, bottom 34; landscape:
//   top 0, bottom 21, right 47 — the notch moves to one side) and then MEASURES every on-screen HUD box
//   against the safe rectangle. Nothing is eyeballed: a box is a violation if it intersects the unsafe
//   strips, and overlapping HUD leaves are reported with their overlap in px.
//
//   It also draws the unsafe strips as a red hatch overlay so a screenshot alone shows the verdict.
//
// HOW ORIENTATION IS SIMULATED
//   Emulation.setDeviceMetricsOverride with swapped w/h + screenOrientation, which is what a real rotation
//   does to the layout viewport. After each rotate we check: canvas backing store matches viewport x DPR,
//   canvas CSS box matches the viewport, ctx.world.camera.aspect == innerWidth/innerHeight, and no two HUD
//   leaves overlap.
//
// Usage:
//   node docs/shots/p11-r1/_layout.mjs --tag base
import { resolve } from "node:path";
import {
  OUT, URL_, ensureChrome, connect, openGameTab, setViewport, evalJs, evalJson, waitForExpr, ensureBh,
  freshRun, sleep, shot, saveJson, appendJsonl, send, dropStaleTabs, overlayCss,
} from "./_lib.mjs";

const DEVICES = [
  { name: "phone-portrait", w: 390, h: 844, dsf: 2, mobile: true, safe: { top: 47, bottom: 34, right: 0, left: 0 } },
  { name: "phone-landscape", w: 844, h: 390, dsf: 2, mobile: true, safe: { top: 0, bottom: 21, right: 47, left: 0 } },
  { name: "tablet-portrait", w: 768, h: 1024, dsf: 2, mobile: true, safe: { top: 24, bottom: 20, right: 0, left: 0 } },
];

const APPLY_SAFE = (s) => `
(function(){
  const st = document.createElement("style"); st.id = "p11-safe-sim";
  st.textContent = ":root{--spawn-safe-area-top:${s.top}px !important;--spawn-safe-area-bottom:${s.bottom}px !important;"
    + "--spawn-safe-area-left:${s.left}px !important;--spawn-safe-area-right:${s.right}px !important;}";
  document.head.appendChild(st);
})();`;
const CLEAR_SAFE = `(()=>{const e=document.getElementById("p11-safe-sim"); if(e) e.remove(); return true;})();`;

// every HUD box measured against the safe rectangle + every overlapping pair
const AUDIT = `
window.__p11audit = function(){
  const cs = getComputedStyle(document.documentElement);
  const n = (k) => parseFloat(cs.getPropertyValue(k)) || 0;
  const top = n("--spawn-safe-area-top"), bottom = n("--spawn-safe-area-bottom");
  const left = n("--spawn-safe-area-left"), right = n("--spawn-safe-area-right");
  const W = innerWidth, H = innerHeight;
  const R = (el) => { const r = el.getBoundingClientRect(); return { x:+r.x.toFixed(1), y:+r.y.toFixed(1), w:+r.width.toFixed(1), h:+r.height.toFixed(1), right:+r.right.toFixed(1), bottom:+r.bottom.toFixed(1) }; };
  const vis = (el) => { const c = getComputedStyle(el); return c.display !== "none" && c.visibility !== "hidden" && +c.opacity > 0.02; };
  const root = document.getElementById("hud") || document.body;
  const items = [];
  for (const el of root.querySelectorAll("*")) {
    if (el.children.length) continue;
    const t = (el.textContent || "").replace(/\\s+/g, "");
    const hasArt = !!el.querySelector("svg,img,canvas,.coin,.balldot,.ic");
    if (!t && !hasArt) continue;
    if (!vis(el)) continue;
    const r = el.getBoundingClientRect();
    if (r.width < 1 || r.height < 1) continue;
    if (r.width > W * 0.98 && r.height > H * 0.98) continue; // full-screen scrim / aim pad
    if (r.bottom < 0 || r.right < 0 || r.top > H || r.left > W) continue;
    items.push({ tag: el.tagName.toLowerCase(), id: el.id || null,
      cls: typeof el.className === "string" ? el.className : null, text: t.slice(0, 18), rect: R(el), el,
      // a modal (选卡/复活/结算/通关/帮助) is supposed to sit on top of the HUD chrome — counting those as
      // "overlaps" is a false positive, so they are excluded from the pair scan.
      inModal: !!el.closest("[data-modal]"),
      // violation = the box pokes into any unsafe strip (or off-screen)
      unsafe: {
        top: +Math.max(0, top - r.top).toFixed(1),
        bottom: +Math.max(0, r.bottom - (H - bottom)).toFixed(1),
        left: +Math.max(0, left - r.left).toFixed(1),
        right: +Math.max(0, r.right - (W - right)).toFixed(1),
        offscreen: +(Math.max(0, -r.left) + Math.max(0, -r.top) + Math.max(0, r.right - W) + Math.max(0, r.bottom - H)).toFixed(1),
      } });
  }
  const violations = items.filter((i) => i.unsafe.top || i.unsafe.bottom || i.unsafe.left || i.unsafe.right || i.unsafe.offscreen)
    // an element that lives inside a scroll container is clipped by it, not hidden by the notch: its box can
    // stick out below the fold without anything being covered. Keep it, but flagged.
    .map((v) => { let el = v.el; let clipped = false;
      while (el && el.id !== "hud") { const c = getComputedStyle(el);
        if (/(auto|scroll)/.test(c.overflowY + c.overflowX) && el !== v.el) { clipped = true; break; } el = el.parentElement; }
      return { id: v.id, cls: v.cls, text: v.text, rect: v.rect, unsafe: v.unsafe, scrollClipped: clipped }; });
  // overlapping leaf pairs (both visible, both real boxes)
  const overlaps = [];
  for (let a = 0; a < items.length; a++) for (let b = a + 1; b < items.length; b++) {
    if (items[a].inModal || items[b].inModal) continue; // modal over chrome is by design
    const A = items[a].rect, B = items[b].rect;
    const ox = Math.min(A.right, B.right) - Math.max(A.x, B.x), oy = Math.min(A.bottom, B.bottom) - Math.max(A.y, B.y);
    if (ox > 1 && oy > 1) overlaps.push({ a: { id: items[a].id, cls: items[a].cls, text: items[a].text }, b: { id: items[b].id, cls: items[b].cls, text: items[b].text },
      overlap: { x: +ox.toFixed(1), y: +oy.toFixed(1) } });
  }
  const cv = document.querySelector("#app canvas");
  const hud = document.getElementById("hud");
  const hcs = hud ? getComputedStyle(hud) : null;
  return {
    viewport: { W, H, dpr: devicePixelRatio, orientation: W >= H ? "landscape" : "portrait" },
    safe: { top, bottom, left, right },
    hudPadding: hcs ? { l: hcs.paddingLeft, r: hcs.paddingRight } : null,
    canvas: cv ? { attrW: cv.width, attrH: cv.height,
      cssW: +cv.getBoundingClientRect().width.toFixed(1), cssH: +cv.getBoundingClientRect().height.toFixed(1),
      bufferAspect: +(cv.width / cv.height).toFixed(4), cssAspect: +(cv.getBoundingClientRect().width / cv.getBoundingClientRect().height).toFixed(4) } : null,
    cameraAspect: +__bh.ctx.world.camera.aspect.toFixed(4),
    expectAspect: +(W / H).toFixed(4),
    leafCount: items.length,
    items: items.slice(0, 40).map((i) => ({ tag: i.tag, id: i.id, cls: i.cls, text: i.text, rect: i.rect })),
    violations,
    hardViolations: violations.filter((v) => !v.scrollClipped),
    overlaps: overlaps.slice(0, 24), overlapCount: overlaps.length,
    key: Object.fromEntries(["#coinplate", "#hintdock", "[data-hero-hp]", ".skilltray", ".bossbar", ".toast"].map((sel) => {
      const el = document.querySelector(sel);
      return [sel, el ? R(el) : null];
    })),
  };
};`;

async function audit(sid, safe, overlay) {
  // another agent editing a watched file reloads the page mid-scene; re-wait and re-apply the simulated
  // safe-area CSS before giving up (the audit itself is what was throwing "bh is not defined")
  for (let i = 0; i < 5; i++) {
    try {
      if (safe) { await evalJs(sid, APPLY_SAFE(safe)); await evalJs(sid, overlayCss(safe.top, safe.bottom, safe.right)); await sleep(350); }
      await evalJs(sid, AUDIT);
      return await evalJson(sid, "window.__p11audit()");
    } catch (e) {
      if (!/__bh is not defined/.test(e.message)) throw e;
      await ensureBh(sid);
      await sleep(600);
    }
  }
  throw new Error("audit kept losing the page to a reload");
}

/** the five HUD states that can break on a phone */
const SCENES = {
  start: async (sid) => { await freshRun(sid, 1, 1); await sleep(1000); },
  aim: async (sid) => {
    await freshRun(sid, 1, 1);
    const t = await evalJson(sid, "__bh.target()");
    if (t) await evalJson(sid, `__bh.aimTo({x:${t.x},z:${t.z}})`);
    await sleep(700);
  },
  hit: async (sid) => {
    await freshRun(sid, 1, 1);
    const t = await evalJson(sid, "__bh.target()");
    if (t) { await evalJson(sid, `__bh.aimTo({x:${t.x},z:${t.z}})`); await evalJson(sid, "__bh.fire()"); }
    const t0 = Date.now();
    while (Date.now() - t0 < 15000) { const c = await evalJson(sid, "__bh.state().combo"); if (c > 0) break; await sleep(120); }
    await sleep(500);
  },
  card: async (sid) => {
    await freshRun(sid, 1, 1);
    await evalJson(sid, "__bh.forceWave(3)");
    const t = await evalJson(sid, "__bh.target()");
    if (t) { await evalJson(sid, `__bh.aimTo({x:${t.x},z:${t.z}})`); await evalJson(sid, "__bh.fire()"); }
    const t0 = Date.now();
    while (Date.now() - t0 < 25000) { const p = await evalJson(sid, "__bh.state().phase"); if (p === "cards") break; await sleep(200); }
    await sleep(900);
  },
  boss: async (sid) => {
    await freshRun(sid, 1, 1);
    await evalJson(sid, "__bh.forceWave(9)");
    const t = await evalJson(sid, "__bh.target()");
    if (t) { await evalJson(sid, `__bh.aimTo({x:${t.x},z:${t.z}})`); await evalJson(sid, "__bh.fire()"); }
    const t0 = Date.now();
    while (Date.now() - t0 < 40000) { const s = await evalJson(sid, "({p:__bh.state().phase, r:__bh.state().round})"); if (s.r >= 10) break; if (s.p === "cards") await evalJson(sid, "__bh.pickCard(0)"); else if (s.p === "aim") { const m = await evalJson(sid, "__bh.target()"); if (m) { await evalJson(sid, `__bh.aimTo({x:${m.x},z:${m.z}})`); await evalJson(sid, "__bh.fire()"); } } await sleep(350); }
    await sleep(1200);
  },
  gameover: async (sid) => {
    await freshRun(sid, 1, 1);
    await evalJson(sid, "__bh.setHp(0)");
    await evalJs(sid, "__bh.revive()");
    await evalJson(sid, "__bh.setHp(0)");
    const t0 = Date.now();
    while (Date.now() - t0 < 20000) { const p = await evalJson(sid, "__bh.state().phase"); if (p === "over") break; await sleep(200); }
    await sleep(1200);
  },
};

async function main() {
  const tag = (process.argv.includes("--tag") ? process.argv[process.argv.indexOf("--tag") + 1] : "base");
  const scenes = (process.argv.includes("--scenes") ? process.argv[process.argv.indexOf("--scenes") + 1] : "start,aim,hit,card,boss,gameover").split(",").filter(Boolean);
  const chrome = await ensureChrome();
  await connect();
  await dropStaleTabs();
  const m = { t: new Date().toISOString(), devices: {}, rotation: {}, shots: [], consoleErrors: null };
  const tab = await openGameTab(URL_, { w: 390, h: 844, dsf: 2, mobile: true });
  console.log(`[layout] browser=${chrome} scenes=${scenes.join(",")}`);
  try {
    await waitForExpr(tab.sid, "!!(window.__bh && window.__bh.ready)", 60000).catch(() => ensureBh(tab.sid, 40));
    // ---- §3: each device, each scene, safe area ON (simulated) and OFF (desktop baseline) ----
    for (const d of DEVICES) {
      m.devices[d.name] = { viewport: `${d.w}x${d.h}@${d.dsf}`, safe: d.safe, scenes: {} };
      await setViewport(tab.sid, { w: d.w, h: d.h, dsf: d.dsf, mobile: d.mobile });
      for (const sc of scenes) {
        try {
          await send("Page.bringToFront", {}, tab.sid).catch(() => {});
          await ensureBh(tab.sid);
          await evalJs(tab.sid, CLEAR_SAFE);
          await SCENES[sc](tab.sid);
          await evalJs(tab.sid, APPLY_SAFE(d.safe));
          await evalJs(tab.sid, overlayCss(d.safe.top, d.safe.bottom, d.safe.right));
          await sleep(500);
          const a = await audit(tab.sid, d.safe);
          m.devices[d.name].scenes[sc] = a;
          m.shots.push({ device: d.name, scene: sc, ...(await shot(tab.sid, resolve(OUT, `layout-${tag}-${d.name}-${sc}-safe.png`), d.w * d.dsf, d.h * d.dsf)) });
          console.log(`[layout] ${d.name}/${sc}: leaves=${a.leafCount} violations=${a.violations.length} hard=${a.hardViolations.length} overlaps=${a.overlapCount} camAsp=${a.cameraAspect}/${a.expectAspect} canvas=${JSON.stringify(a.canvas)}`);
          if (a.hardViolations.length) console.log("   hard violations: " + JSON.stringify(a.hardViolations.slice(0, 6)));
        } catch (e) {
          m.devices[d.name].scenes[sc] = { error: e.message };
          console.error(`[layout] ${d.name}/${sc} FAILED: ${e.message}`);
        }
      }
    }
    // ---- §4: rotate one phone live: portrait -> landscape -> portrait, HUD must survive each step ----
    const p = DEVICES[0];
    const seq = [
      { label: "portrait", w: p.w, h: p.h, o: { type: "portraitPrimary", angle: 0 } },
      { label: "landscape", w: p.h, h: p.w, o: { type: "landscapePrimary", angle: 90 } },
      { label: "portrait-again", w: p.w, h: p.h, o: { type: "portraitPrimary", angle: 0 } },
    ];
    await evalJs(tab.sid, CLEAR_SAFE);
    for (const s of seq) {
      await setViewport(tab.sid, { w: s.w, h: s.h, dsf: p.dsf, mobile: true, screenOrientation: s.o });
      await sleep(1200);
      await ensureBh(tab.sid).catch(() => {});
      await SCENES.aim(tab.sid);
      await sleep(500);
      const safe = { top: s.w > s.h ? 0 : 47, bottom: s.w > s.h ? 21 : 34, left: 0, right: s.w > s.h ? 47 : 0 };
      const a = await audit(tab.sid, safe);
      m.rotation[s.label] = { requested: `${s.w}x${s.h}`, ...a };
      m.shots.push({ rotation: s.label, ...(await shot(tab.sid, resolve(OUT, `layout-${tag}-rotate-${s.label}.png`), s.w * p.dsf, s.h * p.dsf)) });
      console.log(`[layout] rotate->${s.label}: viewport=${a.viewport.W}x${a.viewport.H} leaves=${a.leafCount} violations=${a.violations.length} hard=${a.hardViolations.length} overlaps=${a.overlapCount} camAsp=${a.cameraAspect}/${a.expectAspect} canvas=${JSON.stringify(a.canvas)}`);
    }
    m.consoleErrors = await evalJson(tab.sid, "__bh.errors()").catch(() => null);
  } finally {
    const f = saveJson(`layout-${tag}.json`, m);
    appendJsonl("runs.jsonl", { t: m.t, kind: "layout", tag });
    await send("Target.closeTarget", { targetId: tab.targetId }).catch(() => {});
    console.log(`[layout] -> ${f}`);
  }
  process.exit(0);
}
main().catch((e) => { console.error("[layout] fatal:", e); process.exit(1); });