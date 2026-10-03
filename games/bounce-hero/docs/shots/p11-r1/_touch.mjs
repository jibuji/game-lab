#!/usr/bin/env node
// P11-R1 §2 touch: drive aim + fire with REAL Input.dispatchTouchEvent sequences and compare them against
// the mouse path, then poke a second finger in mid-aim.
//
// Why real events and not window.aimDown(): the pad's listeners are inline `onpointerdown=...` on #aimpad
// (scripts/ui.js). Calling the exported function directly never reaches the DOM listener, so it proves
// nothing about what a finger does — that is exactly the P9-r3 lesson.
//
// What is measured, per case:
//   * the DOM events the page actually saw (captured in the page, capture phase): kind, pointerType,
//     isPrimary, coordinates
//   * the inputs that reached the game (ctx.pushInput wrapper): name + p + normalized u/v
//   * the game's response: phase transition, balls fired, and the settled damage/kill/combo numbers
//
// Usage: node docs/shots/p11-r1/_touch.mjs [--tag base]
import { resolve } from "node:path";
import {
  OUT, URL_, ensureChrome, connect, openGameTab, setViewport, evalJs, evalJson, waitForExpr, ensureBh,
  freshRun, sleep, shot, saveJson, appendJsonl, send, dropStaleTabs, pollJson, waitPhase,
} from "./_lib.mjs";

const VP = { name: "phone-portrait", w: 390, h: 844, dsf: 2, mobile: true };
const CPU = 4;

const sleep2 = sleep;

// ---------- input primitives ----------
function pt(x, y, id = 1) { return { x: Math.round(x), y: Math.round(y), id, radiusX: 14, radiusY: 14, force: 1 }; }
async function touchStart(sid, points) { await send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: points }, sid); }
async function touchMove(sid, points) { await send("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: points }, sid); }
async function touchEnd(sid, points) { await send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: points }, sid); }
async function mouseDown(sid, x, y) { await send("Input.dispatchMouseEvent", { type: "mousePressed", x: Math.round(x), y: Math.round(y), button: "left", buttons: 1, clickCount: 1, pointerType: "mouse" }, sid); }
async function mouseMove(sid, x, y) { await send("Input.dispatchMouseEvent", { type: "mouseMoved", x: Math.round(x), y: Math.round(y), button: "left", buttons: 1, pointerType: "mouse" }, sid); }
async function mouseUp(sid, x, y) { await send("Input.dispatchMouseEvent", { type: "mouseReleased", x: Math.round(x), y: Math.round(y), button: "left", buttons: 0, clickCount: 1, pointerType: "mouse" }, sid); }

async function clearRec(sid) { await evalJs(sid, "__p11.arm()"); }
async function recDump(sid) {
  return await evalJson(sid, `(() => { const r = __p11.rec.filter(e => /^pointer|^touch/.test(e.kind));
    const i = __p11.inputs.filter(x => x.n === "aim");
    return { dom: r, aim: i }; })()`);
}

/** target screen pixel for the current best target, plus the raw world point */
async function targetPx(sid) {
  const t = await evalJson(sid, "__bh.target()");
  if (!t) throw new Error("no monster");
  const s = await evalJson(sid, `__bh.worldToScreen({x:${t.x},z:${t.z}})`);
  return { world: t, u: s.u, v: s.v, x: Math.round(s.u * VP.w), y: Math.round(s.v * VP.h) };
}

/** wait for the volley to finish so the outcome numbers are comparable */
async function settle(sid, timeoutMs = 30000) {
  const t0 = Date.now();
  for (;;) {
    const p = await evalJson(sid, "__bh.state().phase").catch(() => null);
    if (p === "aim" || p === "cards" || p === "over" || p === "win") break;
    if (Date.now() - t0 > timeoutMs) throw new Error("settle timeout, phase=" + p);
    await sleep(150);
  }
  return evalJson(sid, "({phase:__bh.state().phase, kills:__bh.state().kills, dmg:__bh.state().dmg, combo:__bh.state().bestCombo, coins:__bh.state().coins, ballsLeft:__bh.state().ballsLeft, round:__bh.state().round})");
}

// ---------- case: one finger drag = aim, lift = fire ----------
async function caseTouchShot(sid, label) {
  await freshRun(sid, 1, 1);
  const before = await evalJson(sid, "({hp:__bh.state().hp, kills:__bh.state().kills, dmg:__bh.state().dmg})");
  const t = await targetPx(sid);
  await clearRec(sid);
  await touchStart(sid, [pt(t.x, t.y)]);
  await sleep(120);
  for (let i = 1; i <= 6; i++) {
    await touchMove(sid, [pt(t.x + i, t.y - i * 2)]);
    await sleep(45);
  }
  const midPhase = await evalJson(sid, "__bh.state().phase");
  await touchEnd(sid, [pt(t.x + 6, t.y - 12)]);
  await sleep(120);
  const afterRelease = await evalJson(sid, "({phase:__bh.state().phase, ballsLeft:__bh.state().ballsLeft, flying:__bh.state().flyingBalls})");
  const rec = await recDump(sid);
  const out = await settle(sid);
  // equivalence, measured: the first aim input the game received must be the pressed point, normalized
  const d0 = rec.aim.find((a) => a.p === "down");
  const expect = { u: t.x / VP.w, v: t.y / VP.h };
  return { label, kind: "touch", target: t, midPhase, afterRelease, settled: out, before,
    domKinds: [...new Set(rec.dom.map((e) => `${e.kind}:${e.ptype}`))],
    primaryFlags: [...new Set(rec.dom.map((e) => `${e.kind}#${e.id} primary=${e.primary}`))],
    aimStream: rec.aim, outcome: { kills: out.kills - before.kills, dmg: out.dmg - before.dmg },
    downInput: d0, expectU: expect, downErrPx: d0 ? { x: +((d0.u - expect.u) * VP.w).toFixed(2), y: +((d0.v - expect.v) * VP.h).toFixed(2) } : null };
}

// ---------- case: the same shot with the mouse, for the parity comparison ----------
async function caseMouseShot(sid) {
  await freshRun(sid, 1, 1);
  const before = await evalJson(sid, "({hp:__bh.state().hp, kills:__bh.state().kills, dmg:__bh.state().dmg})");
  const t = await targetPx(sid);
  await clearRec(sid);
  await mouseDown(sid, t.x, t.y);
  await sleep(120);
  for (let i = 1; i <= 6; i++) { await mouseMove(sid, t.x + i, t.y - i * 2); await sleep(45); }
  await mouseUp(sid, t.x + 6, t.y - 12);
  await sleep(120);
  const afterRelease = await evalJson(sid, "({phase:__bh.state().phase, ballsLeft:__bh.state().ballsLeft, flying:__bh.state().flyingBalls})");
  const rec = await recDump(sid);
  const out = await settle(sid);
  return { label: "mouse-parity", kind: "mouse", target: t, afterRelease, settled: out, before,
    domKinds: [...new Set(rec.dom.map((e) => `${e.kind}:${e.ptype}`))],
    aimStream: rec.aim, outcome: { kills: out.kills - before.kills, dmg: out.dmg - before.dmg } };
}

// ---------- case: a second finger mashing during the first finger's aim ----------
// `spot` picks where the second finger lands: "field" = bare battlefield (it reaches #aimpad, the realistic
// "resting thumb" case the round is judged on) or "chip" = a HUD button (pause / speed) to document what a
// stray thumb on the chrome does.
async function caseMultiTouch(sid, spot = "field") {
  await freshRun(sid, 1, 1);
  const t = await targetPx(sid);
  // the junk finger's path: it must stay inside #aimpad (bare battlefield) or on the pause button
  const junk = spot === "chip"
    ? [[30, 30], [34, 33], [30, 30]]
    : [[VP.w * 0.5, VP.h * 0.55], [VP.w * 0.56, VP.h * 0.6], [VP.w * 0.6, VP.h * 0.52], [VP.w * 0.55, VP.h * 0.5]];
  const padHit = await evalJson(sid, `(()=>{const e=document.elementFromPoint(${Math.round(junk[0][0])},${Math.round(junk[0][1])});return {id:e&&e.id, cls:e&&String(e.className), tag:e&&e.tagName};})()`);
  await clearRec(sid);
  const pausedBefore = await evalJson(sid, "__bh.state().paused");
  // finger 1: press on the monster
  await touchStart(sid, [pt(t.x, t.y, 1)]);
  await sleep(100);
  for (let i = 1; i <= 4; i++) { await touchMove(sid, [pt(t.x + i, t.y, 1)]); await sleep(40); }
  const aimBefore = (await recDump(sid)).aim.slice();
  const aimsBeforeFinger2 = aimBefore.length;
  const lastAimBefore = aimBefore[aimBefore.length - 1] ?? null;

  // finger 2: slaps and drags, then lifts
  await touchStart(sid, [pt(t.x, t.y, 1), pt(junk[0][0], junk[0][1], 2)]);
  for (const [jx, jy] of junk.slice(1)) { await touchMove(sid, [pt(t.x, t.y, 1), pt(jx, jy, 2)]); await sleep(50); }
  await touchEnd(sid, [pt(junk[junk.length - 1][0], junk[junk.length - 1][1], 2)]);
  await sleep(150);
  const afterFinger2 = await evalJson(sid, "({phase:__bh.state().phase, paused:__bh.state().paused})");
  const recMid = await recDump(sid);
  const aimDuringJunk = recMid.aim.slice(aimsBeforeFinger2);

  // finger 1 keeps aiming, then lifts -> that is the shot
  for (let i = 5; i <= 8; i++) { await touchMove(sid, [pt(t.x + i, t.y - 2, 1)]); await sleep(45); }
  const beforeRelease = await evalJson(sid, "({phase:__bh.state().phase, paused:__bh.state().paused})");
  await touchEnd(sid, [pt(t.x + 8, t.y - 2, 1)]);
  await sleep(150);
  const afterRelease = await evalJson(sid, "({phase:__bh.state().phase, ballsLeft:__bh.state().ballsLeft, flying:__bh.state().flyingBalls})");
  const rec = await recDump(sid);
  const out = await settle(sid);

  const junkCenter = { u: junk[0][0] / VP.w, v: junk[0][1] / VP.h };
  const stolen = aimDuringJunk.filter((a) => a.u != null && Math.hypot((a.u - junkCenter.u) * VP.w, (a.v - junkCenter.v) * VP.h) < 60);
  const downsWhileJunk = aimDuringJunk.filter((a) => a.p === "down").length;
  return {
    label: `multi-touch-${spot}`, spot, junkFingerHits: padHit, target: t,
    pausedBefore, phaseAfterFinger2: afterFinger2, beforeFinger1Release: beforeRelease,
    afterRelease, settled: out,
    aimInputsBeforeJunk: aimsBeforeFinger2, aimInputsDuringJunk: aimDuringJunk,
    aimInputsStolenByJunkFinger: stolen.length, downsWhileJunkFingerDown: downsWhileJunk,
    firedOnFinger1Release: afterRelease.phase === "fire" || afterRelease.flying > 0,
    firedWhileJunkFingerDown: afterFinger2.phase === "fire",
    pausedByJunkFinger: afterFinger2.paused && !pausedBefore,
    lastAimBeforeJunk: lastAimBefore,
    domTail: rec.dom.filter((e) => e.kind !== "pointermove" && e.kind !== "touchmove").slice(-24),
  };
}

// ---------- case: a straight tap (no drag) on a monster ----------
async function caseTap(sid) {
  await freshRun(sid, 1, 1);
  const t = await targetPx(sid);
  await clearRec(sid);
  await touchStart(sid, [pt(t.x, t.y)]);
  await sleep(90);
  const mid = await evalJson(sid, "({phase:__bh.state().phase, pad: !!document.getElementById('aimpad')})");
  await touchEnd(sid, [pt(t.x, t.y)]);
  await sleep(150);
  const after = await evalJson(sid, "({phase:__bh.state().phase, ballsLeft:__bh.state().ballsLeft, flying:__bh.state().flyingBalls})");
  const rec = await recDump(sid);
  const out = await settle(sid);
  return { label: "tap", target: t, mid, after, settled: out,
    domKinds: [...new Set(rec.dom.map((e) => `${e.kind}:${e.ptype}`))], aimStream: rec.aim };
}

async function main() {
  const tag = (process.argv.find((a) => a === "--tag") && process.argv[process.argv.indexOf("--tag") + 1]) || "base";
  const chrome = await ensureChrome();
  await connect();
  const dropped = await dropStaleTabs();
  const tab = await openGameTab(URL_, { ...VP });
  await send("Emulation.setCPUThrottlingRate", { rate: CPU }, tab.sid);
  console.log(`[touch] browser=${chrome} dropped=${dropped} viewport=${VP.w}x${VP.h}@${VP.dsf} cpu=${CPU}x`);
  const m = { t: new Date().toISOString(), viewport: `${VP.w}x${VP.h}@${VP.dsf}`, cpuThrottle: CPU, cases: {}, shots: [] };
  try {
    await waitForExpr(tab.sid, "!!(window.__bh && window.__bh.ready)", 60000).catch(() => ensureBh(tab.sid, 40));
    for (const [name, fn] of [["touch-shot", caseTouchShot], ["mouse-shot", caseMouseShot],
      ["multi-touch-field", () => caseMultiTouch(tab.sid, "field")],
      ["multi-touch-chip", () => caseMultiTouch(tab.sid, "chip")], ["tap", caseTap]]) {
      try {
        await send("Page.bringToFront", {}, tab.sid).catch(() => {});
        await ensureBh(tab.sid);
        const c = await fn(tab.sid, name);
        m.cases[name] = c;
        console.log(`[touch] ${name}: ${JSON.stringify({
          dom: c.domKinds, after: c.afterRelease, settled: c.settled && { kills: c.settled.kills, dmg: c.settled.dmg, combo: c.settled.combo },
          junkHits: c.junkFingerHits && c.junkFingerHits.id, junkSteal: c.aimInputsStolenByJunkFinger, downsWhileJunk: c.downsWhileJunkFingerDown,
          firedOnRelease: c.firedOnFinger1Release, firedEarly: c.firedWhileJunkFingerDown, pausedByJunk: c.pausedByJunkFinger,
          downErrPx: c.downErrPx,
        })}`);
      } catch (e) {
        m.cases[name] = { error: e.message };
        console.error(`[touch] ${name} FAILED: ${e.message}`);
      }
    }
    // a screenshot of the pad mid-aim under touch
    try {
      await ensureBh(tab.sid); await freshRun(tab.sid, 1, 1);
      const t = await targetPx(tab.sid);
      await touchStart(tab.sid, [pt(t.x, t.y)]);
      await sleep(200);
      m.shots.push(await shot(tab.sid, resolve(OUT, `touch-${tag}-aiming.png`), VP.w * VP.dsf, VP.h * VP.dsf));
      await touchEnd(tab.sid, [pt(t.x, t.y)]);
    } catch (e) { console.error("[touch] shot failed: " + e.message); }
    m.consoleErrors = await evalJson(tab.sid, "__bh.errors()").catch(() => null);
  } finally {
    const f = saveJson(`touch-${tag}.json`, m);
    appendJsonl("runs.jsonl", { t: m.t, kind: "touch", tag });
    await send("Target.closeTarget", { targetId: tab.targetId }).catch(() => {});
    console.log(`[touch] -> ${f}`);
  }
  process.exit(0);
}
main().catch((e) => { console.error("[touch] fatal:", e); process.exit(1); });