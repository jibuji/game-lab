import { resolve } from "node:path";
import * as L from "./lib.mjs";
import { guard } from "./guard.mjs";
const arg = (n, d) => { const i = process.argv.indexOf("--" + n); return i > 0 ? process.argv[i + 1] : d; };
const W = +arg("w", 2208), H = +arg("h", 968), TAG = arg("tag", "after");
const CX = +arg("cx", 0.5), CY = +arg("cy", 0.78), CW = +arg("cw", 700), CH = +arg("ch", 460), SCALE = +arg("scale", 2);
const vp = { w: W, h: H, dsf: 1, mobile: false, touch: false };
await guard("crop", async () => {
await L.ensureChrome(); await L.connect(); await L.dropStaleTabs();
const t = await L.openGameTab(L.URL_, vp);
const sid = t.sid;
try {
  await L.boot(sid);
  await L.freshRun(sid, 1, 1);
  if (!(await L.toAim(sid))) throw new Error("no aim");
  const w2s = async (x, z) => { const r = await L.evalJson(sid, `__bh.worldToScreen({x:${x},z:${z}})`); return { x: r.u * W, y: r.v * H }; };
  const A = await w2s(2.4, -6.0), B = await w2s(-2.4, -6.0);
  await L.mouse(sid, "mousePressed", A.x, A.y);
  for (let i = 1; i <= 8; i++) { await L.mouse(sid, "mouseMoved", A.x + ((B.x - A.x) * i) / 8, A.y + ((B.y - A.y) * i) / 8); await L.sleep(30); }
  await L.sleep(400);
  const f = resolve(L.SHOTS, `p1r2-${TAG}-crop-hero.png`);
  const s = await L.shot(sid, f, 0, 0, { x: Math.round(CX * W - CW / 2), y: Math.round(CY * H - CH / 2), width: CW, height: CH, scale: SCALE });
  console.log(JSON.stringify({ f, ...s }));
  await L.mouse(sid, "mouseReleased", W * 0.5, H * 1.3);
  console.log("errors", JSON.stringify(await L.consoleErrors(sid)).slice(0, 400));
  await L.bye(0);
} finally { await L.send("Target.closeTarget", { targetId: t.targetId }).catch(() => {}); }
});
