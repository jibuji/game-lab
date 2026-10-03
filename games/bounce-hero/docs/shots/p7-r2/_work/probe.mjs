// P7-r2 续作取证辅助：探针 + 受控视口截图 + 动帧对（复用 tools/lib/cdp.mjs 的通道）。
// 放在 docs/shots/p7-r2/_work/ 是因为本轮写入面只含 docs/shots/p7-r2/**。
import { openTab, closeTab, evalJs, waitFor, sleep, screenshot, wake, PROXY } from "../../../../tools/lib/cdp.mjs";
import { createHash } from "node:crypto";
import { writeFileSync } from "node:fs";
import { resolve, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const HERE = dirname(fileURLToPath(import.meta.url));
const sha = (f) => createHash("sha256").update(readFileSync(f)).digest("hex");
import { readFileSync } from "node:fs";

// ---- 直连浏览器级 WebSocket 发 CDP 命令（必须先于主流程声明，避免 TDZ）----
import { join as jp } from "node:path";
let ws = null, wsOpening = null, seq = 0;
const pend = new Map();
function sock() {
  if (ws && ws.readyState === 1) return Promise.resolve(ws);
  if (wsOpening) return wsOpening;
  const lines = readFileSync(jp(process.env.LOCALAPPDATA, "Google/Chrome/User Data/DevToolsActivePort"), "utf8").trim().split(/\r?\n/);
  ws = new WebSocket(`ws://127.0.0.1:${lines[0]}${lines[1] || "/devtools/browser"}`);
  ws.addEventListener("message", (m) => { const msg = JSON.parse(m.data); if (msg.id && pend.has(msg.id)) { pend.get(msg.id)(msg); pend.delete(msg.id); } });
  wsOpening = new Promise((res, rej) => {
    const t2 = setTimeout(() => rej(new Error("browser ws connect timeout")), 8000);
    ws.addEventListener("open", () => { clearTimeout(t2); wsOpening = null; res(ws); }, { once: true });
    ws.addEventListener("error", () => { clearTimeout(t2); wsOpening = null; ws = null; rej(new Error("browser ws connect error")); }, { once: true });
  });
  return wsOpening;
}
async function rawCdp(method, params, targetId) {
  const s = await sock();
  if (s._attached !== targetId) {
    const a = await send({ id: ++seq, method: "Target.attachToTarget", params: { targetId, flatten: true } });
    s._sid = a.result.sessionId; s._attached = targetId;
    await send({ id: ++seq, method: "Page.bringToFront", sessionId: s._sid, params: {} });
  }
  return send({ id: ++seq, method, params, sessionId: s._sid });
}
async function send(msg) {
  const s = await sock();
  return new Promise((res, rej) => {
    const timer = setTimeout(() => { pend.delete(msg.id); rej(new Error("cdp timeout: " + msg.method)); }, 10000);
    pend.set(msg.id, (m) => { clearTimeout(timer); m.error ? rej(new Error(msg.method + ": " + JSON.stringify(m.error))) : res(m); });
    s.send(JSON.stringify(msg));
  });
}

const mode = process.argv[2] || "probe";
const t = await openTab("http://localhost:5173/");
try {
  await wake(t);
  await waitFor(t, "!!(window.__bh && window.__bh.ready)", 20000, 250);
  console.log("[probe] __bh.ready = true, proxy =", PROXY);

  if (mode === "probe") {
    console.log("keys:", await evalJs(t, "Object.keys(window.__bh||{}).join(',')"));
    console.log("startLevel:", await evalJs(t, `try { JSON.stringify({ ret: __bh.startLevel(1) }) } catch (e) { JSON.stringify({ threw: String((e && e.stack) || e).slice(0, 900) }) }`));
    await sleep(600);
    console.log("state:", await evalJs(t, `try { JSON.stringify(__bh.state()) } catch (e) { JSON.stringify({ threw: String((e && e.stack) || e).slice(0, 900) }) }`));
  }

  if (mode === "wide") {
    // 对标品同画幅 2241×1115（CSS 1494×743 @ DPR 1.5）三场景
    const OUT = resolve(HERE, "..", "after", "wide-2241");
    await rawCdp("Emulation.setDeviceMetricsOverride", { width: 1494, height: 743, deviceScaleFactor: 1.5, mobile: false }, t);
    await sleep(500);
    for (const scene of ["start", "aim", "volley"]) {
      await evalJs(t, "__bh.startLevel(1)");
      await evalJs(t, "__bh.setSpeed(1)");
      await sleep(800);
      if (scene !== "start") {
        const tgt = JSON.parse(await evalJs(t, "JSON.stringify(__bh.target())"));
        await evalJs(t, `__bh.aimTo({x:${tgt.x},z:${tgt.z}})`);
        await sleep(700);
        if (scene === "volley") { await evalJs(t, "__bh.fire()"); await sleep(260); }
      }
      const f = resolve(OUT, `wide_${scene}.png`);
      await screenshot(t, f);
      console.log(`[wide] ${scene}: ${sha(f).slice(0, 12)} ${f}`);
    }
    await rawCdp("Emulation.clearDeviceMetricsOverride", {}, t);
  }

  if (mode === "evidence") {
    const OUT = resolve(HERE, "..", "after");
    // ---- A. 2241×1115（CSS 1494×743 @ DPR1.5，对标品同画幅）三场景动帧对 ----
    await rawCdp("Emulation.setDeviceMetricsOverride", { width: 1494, height: 743, deviceScaleFactor: 1.5, mobile: false }, t);
    await sleep(400);
    const pairs = [];
    for (const scene of ["start", "aim", "volley"]) {
      await evalJs(t, "__bh.startLevel(1)");
      await evalJs(t, "__bh.setSpeed(1)");
      await sleep(800);
      if (scene !== "start") {
        const tgt = JSON.parse(await evalJs(t, "JSON.stringify(__bh.target())"));
        await evalJs(t, `__bh.aimTo({x:${tgt.x},z:${tgt.z}})`);
        await sleep(700);
        if (scene === "volley") { await evalJs(t, "__bh.fire()"); await sleep(260); }
      }
      const f1 = resolve(OUT, `motion_${scene}_a.png`);
      const f2 = resolve(OUT, `motion_${scene}_b.png`);
      await screenshot(t, f1);
      await sleep(420);
      await screenshot(t, f2);
      const s1 = sha(f1), s2 = sha(f2);
      pairs.push({ scene, a: f1, b: f2, shaA: s1, shaB: s2, motion: s1 !== s2 });
      console.log(`[evidence] ${scene}: ${s1.slice(0, 10)} vs ${s2.slice(0, 10)} -> ${s1 !== s2 ? "MOTION ✓" : "STATIC ✗"}`);
    }
    await rawCdp("Emulation.clearDeviceMetricsOverride", {}, t);
    writeFileSync(resolve(OUT, "motion-pairs.json"), JSON.stringify({ t: new Date().toISOString(), pairs }, null, 2));

    // ---- B. 390×844 窄视口一张（mobile）----
    await rawCdp("Emulation.setDeviceMetricsOverride", { width: 390, height: 844, deviceScaleFactor: 2, mobile: true }, t);
    await evalJs(t, "dispatchEvent(new Event('resize'))");
    await evalJs(t, "__bh.startLevel(1)");
    await sleep(1000);
    const narrow = resolve(OUT, "narrow_390x844_start.png");
    await screenshot(t, narrow);
    await rawCdp("Emulation.clearDeviceMetricsOverride", {}, t);
    console.log("[evidence] narrow shot:", narrow);

    // ---- C. 瞄准契约：unproject/project 往返 + 真实打靶命中 ----
    const contract = JSON.parse(await evalJs(t, `try { JSON.stringify((() => {
      const { unproject, project, cameraPose } = window.__bh.board || {};
      if (!unproject || !project) return { haveExports: false };
      const inner = (w, h) => { const p = unproject(0.62, 0.4, w / h, 0.35); const s = project(p, w / h); return { world: p, back: s }; };
      const wide = inner(1494, 743), narrowVp = inner(390, 844);
      const chk = (r) => Math.abs(r.back.u - 0.62) < 1e-6 && Math.abs(r.back.v - 0.4) < 1e-6;
      return { haveExports: true, wideRoundtrip: chk(wide), narrowRoundtrip: chk(narrowVp), wide, narrowVp };
    })()) } catch (e) { JSON.stringify({ threw: String((e && e.stack) || e).slice(0, 600) }) }`));
    console.log("[contract]", JSON.stringify(contract));
    writeFileSync(resolve(OUT, "aim-contract.json"), JSON.stringify(contract, null, 2));

    // ---- D. console 错误终检 ----
    const errors = JSON.parse(await evalJs(t, "JSON.stringify(__bh.errors())"));
    console.log("[evidence] consoleErrors =", errors.length, JSON.stringify([...new Set(errors.map((e) => e.msg.split("\n")[0]))]));
  }
} finally {
  await closeTab(t);
}
