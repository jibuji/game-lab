// tc3-drive.mjs — the five tests tc2 starved out (turbo / arrows / wrong-way / reset / help card),
// in a fixed order with no gating, plus a clean shell-hit confirmation (gold banner only — tc2's
// /命中/ match caught the red "hit BY" banner instead) and a ram-contact attempt.
//   node tools/sessions/tc3-drive.mjs
// No HP exists in this game (by design: shells spin tanks, they never kill) — probes record
// stunUntil and banners, not health.

import { chromium } from "playwright-core";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..", "..");
const CHROME = process.env.CHROME_PATH || "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe";
const DIR = resolve(ROOT, ".shots", "tc3");
mkdirSync(DIR, { recursive: true });

const PTS = [
  [0, 40], [0, -60], [20, -130], [80, -165], [150, -145], [185, -80], [165, -10],
  [115, 20], [90, 70], [130, 120], [110, 185], [40, 205], [-30, 175], [-55, 110], [-25, 70],
];

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const log = (...a) => console.log(new Date().toISOString().slice(11, 19), ...a);
const wrap = (d) => { while (d > 180) d -= 360; while (d < -180) d += 360; return d; };

const READ = `(() => {
  const g = window.__tankRally;
  if (!g) return { booted: false };
  const r = g.runtime, race = r.place.state?.race ?? null;
  const objs = [...r.objects.values()];
  const myId = r.place.players?.[0]?.state?.tankId ?? null;
  const me = myId != null ? objs.find(o => o.id === myId) : objs.find(o => (o.tags ?? []).includes("tank") && o.controller != null);
  const tanks = objs.filter(o => (o.tags ?? []).includes("tank")).map(o => ({
    id: o.id, me: o.id === myId, controlled: !!o.controller,
    x: +o.feetPosition.x.toFixed(1), z: +o.feetPosition.z.toFixed(1),
    yaw: +((o.rotation?.yaw ?? 0) % 360).toFixed(1),
    vx: +(o.velocity?.x ?? 0).toFixed(2), vz: +(o.velocity?.z ?? 0).toFixed(2),
    item: o.state?.item ?? null, itemAt: o.state?.itemAt ?? null,
    turbo: +(o.state?.turbo ?? 0).toFixed(2), boostUntil: o.state?.boostUntil ?? null,
    lastHit: o.state?.lastHit ?? null, stunUntil: o.state?.stunUntil ?? null,
  }));
  const row = (race?.standings ?? []).find(s => s.id === myId) ?? null;
  const banners = [...document.querySelectorAll('#hud .banner, #rh .banner, #rh .big')].map(b => ({ c: b.className, t: b.textContent.trim().slice(0, 90) }));
  return {
    booted: true, clockMs: Math.round(r.clock), phase: race?.phase ?? null, raceNo: race?.raceNo ?? null,
    myRow: row ? { pos: row.pos, lap: row.lap, next: row.next, wrongWay: !!row.wrongWay } : null,
    me: tanks.find(t => t.me) ?? null, tanks, banners,
  };
})()`;

const projectExpr = (id) => `(() => {
  const g = window.__tankRally; const o = g.runtime.objects.get(${JSON.stringify(id)}); if (!o) return null;
  const c = g.renderer.camera; const p = o.feetPosition;
  const x = p.x, y = (p.y ?? 0) + 1.4, z = p.z;
  const V = c.matrixWorldInverse.elements, P = c.projectionMatrix.elements;
  const vx = V[0]*x+V[4]*y+V[8]*z+V[12], vy = V[1]*x+V[5]*y+V[9]*z+V[13], vz = V[2]*x+V[6]*y+V[10]*z+V[14];
  const cx = P[0]*vx+P[4]*vy+P[8]*vz+P[12], cy = P[1]*vx+P[5]*vy+P[9]*vz+P[13], cw = P[3]*vx+P[7]*vy+P[11]*vz+P[15];
  if (cw <= 0) return null;
  return { x: Math.round((cx/cw*0.5+0.5)*innerWidth), y: Math.round((-cy/cw*0.5+0.5)*innerHeight) };
})()`;

async function main() {
  const profile = mkdtempSync(join(tmpdir(), "tank-rally-tc3-"));
  const context = await chromium.launchPersistentContext(profile, {
    executablePath: CHROME, headless: true, viewport: { width: 1280, height: 720 },
    args: ["--enable-unsafe-swiftshader", "--ignore-gpu-blocklist", "--autoplay-policy=no-user-gesture-required",
      "--mute-audio", "--disable-background-timer-throttling"],
  });
  const page = context.pages()[0] ?? (await context.newPage());
  const logs = [];
  page.on("console", (m) => logs.push(`[${m.type()}] ${m.text()}`.slice(0, 500)));
  page.on("pageerror", (e) => logs.push(`[pageerror] ${e.stack ?? e.message}`.slice(0, 1000)));

  const tl = [];
  let sn = 0;
  const shot = async (name) => { sn++; const f = join(DIR, `${String(sn).padStart(2, "0")}-${name}.png`); await page.screenshot({ path: f }); log(`shot ${f.split(/[\\/]/).pop()}`); tl.push({ t: Date.now(), shot: f.split(/[\\/]/).pop() }); };
  const read = async () => { try { return await page.evaluate(READ); } catch { return { booted: false }; } };
  const rec = (tag, s, note) => tl.push({ t: Date.now(), clock: s?.clockMs, phase: s?.phase, raceNo: s?.raceNo, tag, note,
    me: s?.me ? { x: s.me.x, z: s.me.z, yaw: s.me.yaw, spd: +Math.hypot(s.me.vx, s.me.vz).toFixed(1), item: s.me.item, turbo: s.me.turbo, boostUntil: s.me.boostUntil, stun: s.me.stunUntil, lastHit: s.me.lastHit } : null,
    row: s?.myRow, banners: s?.banners });
  const spd = (s) => (s?.me ? Math.hypot(s.me.vx, s.me.vz) : 0);

  const held = new Set();
  const kd = async (k) => { if (!held.has(k)) { held.add(k); await page.keyboard.down(k); } };
  const ku = async (k) => { if (held.has(k)) { held.delete(k); await page.keyboard.up(k); } };
  const releaseAll = async () => { for (const k of [...held]) await ku(k); };

  await page.goto("http://localhost:5173/", { waitUntil: "domcontentloaded" });
  let st = null, t0 = Date.now();
  while (Date.now() - t0 < 120000) { st = await read(); if (st?.booted) break; await sleep(1000); }
  if (!st?.booted) { log("NEVER BOOTED"); return finish(); }
  await page.keyboard.press("h"); await sleep(300); // close help
  for (let i = 0; i < 60 && st?.phase !== "countdown"; i++) { await sleep(400); st = await read(); }
  for (let i = 0; i < 40 && st?.phase !== "racing"; i++) { await sleep(300); st = await read(); }
  log("GO");

  // calibration
  await kd("w"); await sleep(2300);
  const c1 = await read();
  await kd("d"); await sleep(600); await ku("d");
  const c2 = await read();
  const steerSign = wrap(c2.me.yaw - c1.me.yaw) >= 0 ? 1 : -1;
  rec("cal", c2, `steerSign=${steerSign} dYaw=${wrap(c2.me.yaw - c1.me.yaw).toFixed(1)} spd=${spd(c2).toFixed(1)}`);

  let wi = 1, lastAdv = 0, slowSince = 0;
  const drive = async (s) => {
    const me = s.me; if (!me) return;
    let [tx, tz] = PTS[wi];
    while (Math.hypot(tx - me.x, tz - me.z) < 24 && Date.now() - lastAdv > 1200) { wi = (wi + 1) % PTS.length; lastAdv = Date.now(); [tx, tz] = PTS[wi]; }
    const v = spd(s) > 1.5 ? { x: me.vx / spd(s), z: me.vz / spd(s) } : { x: Math.sin((me.yaw * Math.PI) / 180), z: Math.cos((me.yaw * Math.PI) / 180) };
    const err = wrap(Math.atan2(tx - me.x, tz - me.z) - Math.atan2(v.x, v.z));
    await kd("w");
    if (Math.abs(err) > 4) await kd(err * steerSign > 0 ? "d" : "a"); else { await ku("d"); await ku("a"); }
    if (Math.abs(err) > 60 && spd(s) > 11) { await ku("w"); await kd("s"); } else await ku("s");
  };
  const backstop = async (s) => {
    if (spd(s) < 1.2) { if (!slowSince) slowSince = Date.now(); } else slowSince = 0;
    if (slowSince && Date.now() - slowSince > 6000) { log("stuck -> R"); slowSince = 0; await releaseAll(); await page.keyboard.press("r"); await sleep(1500); }
  };

  // ---------- T1 turbo, on the first straight ----------
  const tTurbo = async () => {
    await releaseAll();
    const b = await read(); rec("turbo", b, `pre: spd=${spd(b).toFixed(1)} turbo=${b.me.turbo}`);
    await kd("w"); await sleep(600);
    await kd("Shift");
    const curve = [];
    for (let i = 0; i < 6; i++) { await sleep(420); const m = await read(); curve.push(`${spd(m).toFixed(1)}@turbo${m.me.turbo.toFixed(2)}@boost${m.me.boostUntil != null && m.me.boostUntil > m.clockMs ? 1 : 0}`); }
    await shot("turbo-mid");
    const m1 = await read(); rec("turbo", m1, `ON: ${curve.join(" ")}`);
    await ku("Shift"); await sleep(1300);
    const m2 = await read(); rec("turbo", m2, `OFF: spd=${spd(m2).toFixed(1)} turbo=${m2.me.turbo}`);
    await releaseAll();
    return true;
  };

  // ---------- T2 arrows ----------
  const tArrows = async () => {
    await releaseAll(); await sleep(600);
    const res = {};
    for (const [k, ms] of [["ArrowUp", 1600], ["ArrowDown", 1300], ["ArrowLeft", 1300], ["ArrowRight", 1300]]) {
      const b = await read();
      await page.keyboard.down(k); await sleep(ms); await page.keyboard.up(k);
      await sleep(250);
      const a2 = await read();
      res[k] = { moved: +Math.hypot(a2.me.x - b.me.x, a2.me.z - b.me.z).toFixed(1), dSpd: +(spd(a2) - spd(b)).toFixed(1), dYaw: +wrap(a2.me.yaw - b.me.yaw).toFixed(0) };
      rec("arrows", a2, `arrow ${k}: ${JSON.stringify(res[k])}`);
      await sleep(250);
    }
    await shot("after-arrows");
    await kd("w"); await sleep(500);
    const b2 = await read();
    await page.keyboard.down("ArrowUp"); await sleep(900); await page.keyboard.up("ArrowUp");
    const a3 = await read(); rec("arrows", a3, `ArrowUp while w held: dSpd=${(spd(a3) - spd(b2)).toFixed(1)}`);
    await ku("w"); await releaseAll();
    log("arrows:", JSON.stringify(res));
    return true;
  };

  // ---------- T3 wrong way ----------
  const tWrongWay = async () => {
    await releaseAll();
    await kd("s"); await sleep(1600); await ku("s");
    const turn = steerSign >= 0 ? "a" : "d";
    await kd(turn); await kd("w"); await sleep(2700); await ku(turn);
    await releaseAll(); await kd("w");
    let flagged = null; const seq = [];
    for (let i = 0; i < 14; i++) {
      await sleep(500);
      const s = await read();
      seq.push(s.myRow?.wrongWay ? 1 : 0);
      if (!flagged && s.banners.some(b => /方向反了|WRONG WAY/i.test(b.t))) {
        flagged = s.clockMs; rec("ww", s, `WRONG WAY banner at clock ${s.clockMs}: ${JSON.stringify(s.banners)}`);
        await shot("wrong-way-banner");
      }
    }
    const late = await read(); rec("ww", late, `seq=${seq.join("")} flaggedAt=${flagged} banners=${JSON.stringify(late.banners)}`);
    await shot("wrong-way-late");
    await ku("w"); await kd("s"); await sleep(1500); await ku("s");
    await kd(turn); await kd("w"); await sleep(2700); await ku(turn); await releaseAll();
    await sleep(800);
    wi = (wi + 2) % PTS.length;
    return true;
  };

  // ---------- T4 reset ----------
  const tReset = async () => {
    await releaseAll();
    const b = await read(); rec("reset", b, `pre-R: pos=${b.me.x},${b.me.z} spd=${spd(b).toFixed(1)} resets=${b.me.resets ?? "n/a"}`);
    await kd("w"); await page.keyboard.press("r");
    await sleep(400); const m1 = await read(); rec("reset", m1, `R+0.4s: pos=${m1.me.x},${m1.me.z} spd=${spd(m1).toFixed(1)} banners=${JSON.stringify(m1.banners)}`);
    await sleep(1100); await shot("after-reset");
    const m2 = await read(); rec("reset", m2, `R+1.5s: pos=${m2.me.x},${m2.me.z} spd=${spd(m2).toFixed(1)}`);
    await ku("w");
    return true;
  };

  // ---------- T5 shell at a bot, clean gold-banner check ----------
  const tShellBot = async () => {
    await releaseAll();
    const b = await read();
    let bot = null, bd = 1e9;
    for (const t of b.tanks.filter(x => !x.me)) { const d = Math.hypot(t.x - b.me.x, t.z - b.me.z); if (d < bd) { bd = d; bot = { ...t, dist: Math.round(d) }; } }
    if (!bot || bot.dist > 110) { rec("shellbot", b, `nearest bot ${bot?.dist} — skip`); return false; }
    const aim = await page.evaluate(projectExpr(bot.id));
    rec("shellbot", b, `aim ${bot.id} dist=${bot.dist} at ${JSON.stringify(aim)}`);
    if (!aim || aim.x < 30 || aim.x > 1250 || aim.y < 20 || aim.y > 700) { rec("shellbot", b, "offscreen"); return false; }
    await page.mouse.move(aim.x, aim.y); await sleep(200);
    await page.mouse.down(); await sleep(80); await page.mouse.up();
    let goldAt = null, redBanners = [];
    for (let i = 0; i < 10; i++) {
      await sleep(300);
      const s = await read();
      for (const bn of s.banners) {
        if (/命中!|咬!|HIT!/i.test(bn.t) && /gold/.test(bn.c) && !goldAt) goldAt = s.clockMs;
        if (/被炮弹命中|被咬|SHOVED|BY /i.test(bn.t)) redBanners.push(bn.t);
      }
      if (i === 0) await shot("shellbot-tracer");
      if (goldAt) break;
    }
    const fin = await read();
    rec("shellbot", fin, `gold(land.hit)=${goldAt != null} at=${goldAt} redBanners(being hit)=${JSON.stringify([...new Set(redBanners)])}`);
    await shot("shellbot-end");
    return goldAt != null;
  };

  // ---------- T6 ram ----------
  const tRam = async () => {
    await releaseAll();
    const b = await read();
    let bot = null, bd = 1e9;
    for (const t of b.tanks.filter(x => !x.me)) { const d = Math.hypot(t.x - b.me.x, t.z - b.me.z); if (d < bd) { bd = d; bot = { ...t, dist: Math.round(d) }; } }
    if (!bot || bot.dist > 85) { rec("ram", b, `nearest ${bot?.dist} — skip`); return false; }
    rec("ram", b, `chase ${bot.id} dist=${bot.dist}`);
    const deadline = Date.now() + 9000; let contact = null;
    while (Date.now() < deadline) {
      const s = await read();
      const b2 = s.tanks.find(t => t.id === bot.id); if (!b2) break;
      if (spd(s) > 1.5) {
        const v = { x: s.me.vx / spd(s), z: s.me.vz / spd(s) };
        const err = wrap(Math.atan2(b2.x - s.me.x, b2.z - s.me.z) - Math.atan2(v.x, v.z));
        await kd("w");
        if (Math.abs(err) > 4) await kd(err * steerSign > 0 ? "d" : "a"); else { await ku("d"); await ku("a"); }
      }
      const d = Math.hypot(b2.x - s.me.x, b2.z - s.me.z);
      if (d < 6.5 && !contact) {
        contact = { at: s.clockMs };
        rec("ram", s, `CONTACT d=${Math.round(d)} myStun=${s.me.stunUntil} botStun=${b2.stunUntil} myYaw=${s.me.yaw} banners=${JSON.stringify(s.banners.map(x => x.t))}`);
        await shot("ram-contact");
      }
      if (contact && d > 12) break;
      await sleep(140);
    }
    await releaseAll(); await sleep(1000);
    const a2 = await read(); rec("ram", a2, `done contact=${JSON.stringify(contact)} banners=${JSON.stringify(a2.banners.map(x => x.t))}`);
    await shot("ram-after");
    return !!contact;
  };

  // ---------- T7 help card mid-race ----------
  const tHelpMid = async () => {
    await releaseAll();
    const b = await read(); rec("help", b, `pre-H clock=${b.clockMs} spd=${spd(b).toFixed(1)}`);
    await page.keyboard.press("h"); await sleep(500);
    const o = await read(); rec("help", o, `open: clock=${o.clockMs} banners=${JSON.stringify(o.banners.slice(0, 2))}`);
    await shot("help-mid");
    await kd("w"); await sleep(1400);
    const o2 = await read(); rec("help", o2, `driving blind 1.4s: spd=${spd(o2).toFixed(1)} clockMoved=${o2.clockMs - o.clockMs}`);
    await ku("w");
    await page.keyboard.press("h"); await sleep(400);
    const c = await read(); rec("help", c, `closed: clock=${c.clockMs}`);
    return true;
  };

  // ---------- run them in order, regardless of pickups ----------
  const tests = [["turbo", tTurbo], ["arrows", tArrows], ["ww", tWrongWay], ["reset", tReset], ["shellbot", tShellBot], ["ram", tRam], ["helpMid", tHelpMid]];
  for (const [name, fn] of tests) {
    // wait for racing between tests (a rescue/phase change may interrupt)
    for (let i = 0; i < 30 && (await read())?.phase !== "racing"; i++) await sleep(500);
    st = await read();
    if (st.phase !== "racing") { log(`skip ${name}: not racing`); continue; }
    log(`TEST ${name}`);
    try { await fn(); } catch (e) { log(`test ${name} threw: ${e.message}`); }
    await releaseAll();
  }

  // opportunistic item use for 60s while lapping
  const itemDeadline = Date.now() + 60000;
  let itemDone = false;
  while (Date.now() < itemDeadline && !itemDone) {
    const s = await read();
    if (!s?.booted) break;
    if (s.phase !== "racing") { await sleep(600); continue; }
    if (s.me?.item && (s.me.itemAt ?? 0) < s.clockMs) {
      rec("item", s, `using ${s.me.item}`);
      await page.keyboard.press("e");
      await sleep(350); const m1 = await read(); rec("item", m1, `after E: item=${m1.me?.item} banners=${JSON.stringify(m1.banners.map(b => b.t))}`);
      await sleep(700); await shot("item-used");
      const m2 = await read(); rec("item", m2, `after+0.7s: item=${m2.me?.item} banners=${JSON.stringify(m2.banners.map(b => b.t))}`);
      itemDone = true;
    } else { await drive(s); await backstop(s); await sleep(200); }
  }

  const fin = await read(); rec("final", fin, "end");
  await shot("final");
  return finish();

  async function finish() {
    writeFileSync(join(DIR, "timeline.json"), JSON.stringify(tl, null, 1));
    writeFileSync(join(DIR, "console.log"), logs.join("\n"));
    log(`timeline ${tl.length} entries -> ${DIR}`);
    const errs = logs.filter((l) => /pageerror|\[error\]/i.test(l));
    if (errs.length) { log(`--- ${errs.length} console error(s) ---`); for (const e of [...new Set(errs)].slice(0, 12)) log(e); }
    const rl = [...new Set(logs.filter((l) => /\[tank-rally\]/.test(l)))];
    if (rl.length) { log(`--- ${rl.length} runtime log(s) ---`); for (const l of rl.slice(0, 25)) log(l.slice(0, 220)); }
    await context.close();
    try { rmSync(profile, { recursive: true, force: true }); } catch { }
    log("done");
  }
}

main().catch((e) => { console.error("driver failed:", e); process.exit(1); });
