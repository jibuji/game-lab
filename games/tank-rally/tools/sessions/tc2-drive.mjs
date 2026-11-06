// tc2-drive.mjs — targeted interaction tests that tc1's race-long scheduler missed, plus the two
// open questions: the lap-timer readback (0.86 -> 0.26 while parked) and the results-sheet window.
//   node tools/sessions/tc2-drive.mjs
// Same contract as tc1: throwaway Chrome profile, everything into .shots/tc2.

import { chromium } from "playwright-core";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..", "..");
const CHROME = process.env.CHROME_PATH || "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe";
const DIR = resolve(ROOT, ".shots", "tc2");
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
    hp: o.state?.hp ?? null, item: o.state?.item ?? null, itemAt: o.state?.itemAt ?? null,
    turbo: +(o.state?.turbo ?? 0).toFixed(2), boostUntil: o.state?.boostUntil ?? null,
    lastHit: o.state?.lastHit ?? null, land: o.state?.land ?? null,
    rescuedAt: o.state?.rescuedAt ?? null, resets: o.state?.resets ?? null,
    stunUntil: o.state?.stunUntil ?? null, frozen: !!o.state?.frozen,
  }));
  const row = (race?.standings ?? []).find(s => s.id === myId) ?? null;
  const banners = [...document.querySelectorAll('#hud .banner, #rh .banner, #rh .big')].map(b => b.textContent.trim().slice(0, 120));
  const sheetBtn = document.querySelector('#rh .sheet .btn.go');
  const a = g.audio?.debugState ? g.audio.debugState() : null;
  return {
    booted: true, clockMs: Math.round(r.clock), phase: race?.phase ?? null, raceNo: race?.raceNo ?? null,
    goAt: race?.goAt ?? null, resultsAt: race?.resultsAt ?? null, winner: race?.winner ?? null,
    myRow: row ? { pos: row.pos, lap: row.lap, finishedAt: row.finishedAt, next: row.next, wrongWay: !!row.wrongWay, time: row.time, bestLap: row.bestLap } : null,
    me: tanks.find(t => t.me) ?? null, tanks, banners,
    sheet: (() => { const s = document.querySelector('#rh .sheet'); if (!s) return null; const b = s.getBoundingClientRect();
      const hit = document.elementFromPoint(b.left + b.width / 2, Math.min(b.top + 60, innerHeight - 2));
      return { inDom: true, shown: b.width > 50 && b.height > 50, topHit: hit ? (hit.closest('.sheet') ? 'sheet' : hit.tagName + '.' + (hit.className ?? '').toString().slice(0, 30)) : 'nothing' }; })(),
    audio: a ? { unlocked: a.unlocked, faults: a.faults, engines: a.engines?.length ?? 0, skipped: a.skipped } : null,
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
  const profile = mkdtempSync(join(tmpdir(), "tank-rally-tc2-"));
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
  const shot = async (name) => { sn++; const f = join(DIR, `${String(sn).padStart(2, "0")}-${name}.png`); await page.screenshot({ path: f }); log(`shot ${f.split(/[\\/]/).pop()}`); tl.push({ t: Date.now(), shot: f.split(/[\\/]/).pop() }); return f; };
  const read = async () => { try { return await page.evaluate(READ); } catch { return { booted: false }; } };
  const rec = (tag, s, note) => tl.push({ t: Date.now(), clock: s?.clockMs, phase: s?.phase, raceNo: s?.raceNo, tag, note,
    me: s?.me ? { x: s.me.x, z: s.me.z, yaw: s.me.yaw, spd: +Math.hypot(s.me.vx, s.me.vz).toFixed(1), hp: s.me.hp, item: s.me.item, turbo: s.me.turbo, resets: s.me.resets, stun: s.me.stunUntil } : null,
    row: s?.myRow, banners: s?.banners, audio: s?.audio, sheet: s?.sheet });
  const spd = (s) => (s?.me ? Math.hypot(s.me.vx, s.me.vz) : 0);

  const held = new Set();
  const kd = async (k) => { if (!held.has(k)) { held.add(k); await page.keyboard.down(k); } };
  const ku = async (k) => { if (held.has(k)) { held.delete(k); await page.keyboard.up(k); } };
  const releaseAll = async () => { for (const k of [...held]) await ku(k); };

  await page.goto("http://localhost:5173/", { waitUntil: "domcontentloaded" });
  let st = null, t0 = Date.now();
  while (Date.now() - t0 < 120000) { st = await read(); if (st?.booted) break; await sleep(1000); }
  if (!st?.booted) { log("NEVER BOOTED"); return finish(); }
  log(`booted ${((Date.now() - t0) / 1000).toFixed(0)}s`);
  await sleep(400);
  // first keypress wakes audio; then measure audio state right after
  await page.keyboard.press("h"); await sleep(250); // close first-visit help card (also a gesture)
  st = await read(); rec("audio", st, `audio after first keypress: ${JSON.stringify(st.audio)}`);

  // ---- wait for GO, bracketing the transition with read+shot pairs (lap-timer repro) ----
  for (let i = 0; i < 60 && st?.phase !== "countdown"; i++) { await sleep(400); st = await read(); }
  await sleep(2600);
  for (let i = 0; i < 5; i++) { st = await read(); rec("goBracket", st, `bracket ${i}: phase=${st.phase} clock=${st.clockMs} goAt=${st.goAt}`); await shot(`gobracket-${i}`); await sleep(700); }

  // ---- calibration at speed ----
  await kd("w"); await sleep(2400);
  const c1 = await read();
  await kd("d"); await sleep(600); await ku("d");
  const c2 = await read();
  const dYaw = wrap(c2.me.yaw - c1.me.yaw);
  const steerSign = dYaw >= 0 ? 1 : -1; // d moves yaw by +|dYaw| when steerSign=1
  rec("cal", c2, `calibration: yaw ${c1.me.yaw}->${c2.me.yaw} dYaw=${dYaw.toFixed(1)} steerSign=${steerSign} (speed ${spd(c1).toFixed(1)}->${spd(c2).toFixed(1)})`);
  log(`steerSign(d)=${steerSign}, dYaw=${dYaw.toFixed(1)}°`);

  // waypoint drive
  let wi = 1, lastAdv = 0, slowSince = 0;
  const drive = async (s) => {
    const me = s.me; if (!me) return;
    let [tx, tz] = PTS[wi];
    while (Math.hypot(tx - me.x, tz - me.z) < 24 && Date.now() - lastAdv > 1200) { wi = (wi + 1) % PTS.length; lastAdv = Date.now(); [tx, tz] = PTS[wi]; }
    const v = spd(s) > 1.5 ? { x: me.vx / spd(s), z: me.vz / spd(s) } : { x: Math.sin((me.yaw * Math.PI) / 180), z: Math.cos((me.yaw * Math.PI) / 180) };
    const err = wrap(Math.atan2(tx - me.x, tz - me.z) - Math.atan2(v.x, v.z));
    await kd("w");
    const turn = err * steerSign > 0 ? "d" : "a";
    if (Math.abs(err) > 4) await kd(turn); else { await ku("d"); await ku("a"); }
    if (Math.abs(err) > 60 && spd(s) > 11) { await ku("w"); await kd("s"); } else await ku("s");
  };
  const backstop = async (s) => {
    if (spd(s) < 1.2) { if (!slowSince) slowSince = Date.now(); } else slowSince = 0;
    if (slowSince && Date.now() - slowSince > 6000) { log("stuck -> R"); slowSince = 0; await releaseAll(); await page.keyboard.press("r"); await sleep(1500); }
  };
  const nearestBot = (s, ahead) => {
    let best = null, bd = 1e9;
    for (const b of s.tanks.filter(t => !t.me)) {
      const d = Math.hypot(b.x - s.me.x, b.z - s.me.z);
      if (ahead && s.me.vx * (b.x - s.me.x) + s.me.vz * (b.z - s.me.z) < 0) continue;
      if (d < bd) { bd = d; best = { ...b, dist: Math.round(d) }; }
    }
    return best;
  };

  // ---- tests ----
  const testFireVisual = async () => {
    await releaseAll(); await kd("w");
    const b = await read();
    const bot = nearestBot(b, true);
    if (bot && bot.dist < 120) { const aim = await page.evaluate(projectExpr(bot.id)); if (aim) await page.mouse.move(Math.min(Math.max(aim.x, 60), 1220), Math.min(Math.max(aim.y, 60), 660)); }
    else await page.mouse.move(640, 300);
    await page.mouse.down(); await sleep(80); await page.mouse.up();
    await sleep(120); await shot("fire-tracer");
    const a1 = await read(); rec("fire", a1, `fire at clock ${a1.clockMs}: shells seen after`);
    await sleep(150); await shot("fire-tracer2");
    await releaseAll();
    return true;
  };

  const testItemUse = async () => {
    await releaseAll();
    const b = await read();
    if (!b.me?.item) { rec("item", b, "no item at use moment"); return false; }
    const rolling = (b.me.itemAt ?? 0) > b.clockMs;
    rec("item", b, `item=${b.me.item} rolling=${rolling} (itemAt ${b.me.itemAt} vs clock ${b.clockMs})`);
    if (rolling) { await sleep((b.me.itemAt ?? 0) - b.clockMs + 200); }
    await page.keyboard.press("e");
    await sleep(300); const m1 = await read(); rec("item", m1, `after E: item=${m1.me?.item} banners=${JSON.stringify(m1.banners)}`);
    await sleep(600); await shot("item-after-use");
    const m2 = await read(); rec("item", m2, `after E+0.9s: item=${m2.me?.item} banners=${JSON.stringify(m2.banners)}`);
    return true;
  };

  const testTurbo = async () => {
    await releaseAll();
    const b = await read(); rec("turbo", b, `turbo pre: spd=${spd(b).toFixed(1)} turbo=${b.me.turbo}`);
    await kd("w"); await sleep(500);
    const s0 = await read();
    await kd("Shift");
    const curve = [];
    for (let i = 0; i < 6; i++) { await sleep(450); const m = await read(); curve.push(`${spd(m).toFixed(1)}@t${m.me.turbo.toFixed(2)}`); }
    await shot("turbo-mid");
    const m1 = await read(); rec("turbo", m1, `turbo ON curve: s0=${spd(s0).toFixed(1)} ${curve.join(" ")}`);
    await ku("Shift"); await sleep(1200);
    const m2 = await read(); rec("turbo", m2, `turbo OFF: spd=${spd(m2).toFixed(1)} turbo=${m2.me.turbo}`);
    await releaseAll();
    return true;
  };

  const testArrows = async () => {
    await releaseAll(); await sleep(700);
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
    // arrows WHILE driving: do they fight or co-exist with w?
    await kd("w"); await sleep(600);
    const b2 = await read();
    await page.keyboard.down("ArrowUp"); await sleep(900); await page.keyboard.up("ArrowUp");
    const a3 = await read(); rec("arrows", a3, `ArrowUp while w: dSpd=${(spd(a3) - spd(b2)).toFixed(1)} moved=${Math.hypot(a3.me.x - b2.me.x, a3.me.z - b2.me.z).toFixed(1)}`);
    await ku("w"); await releaseAll();
    log("arrows:", JSON.stringify(res));
    return true;
  };

  const testWrongWay = async () => {
    await releaseAll(); await kd("s"); await sleep(1600); await ku("s");
    const turn = steerSign >= 0 ? "a" : "d";
    await kd(turn); await kd("w"); await sleep(2700); await ku(turn);
    await releaseAll(); await kd("w");
    // drive against race direction for ~6s
    const seq = [];
    for (let i = 0; i < 12; i++) {
      await sleep(500);
      const s = await read();
      seq.push(s.myRow?.wrongWay ? 1 : 0);
      if (s.banners.some(b => /方向反了|WRONG WAY/i.test(b)) && !seq.flagged) { seq.flagged = true; rec("ww", s, `WRONG WAY banner shown: ${JSON.stringify(s.banners)}`); await shot("wrong-way-banner"); }
    }
    const late = await read(); rec("ww", late, `wrong-way seq=${seq.join("")} banners=${JSON.stringify(late.banners)}`);
    await shot("wrong-way-late");
    // U-turn back
    await ku("w"); await kd("s"); await sleep(1400); await ku("s");
    await kd(turn); await kd("w"); await sleep(2700); await ku(turn); await releaseAll();
    return true;
  };

  const testReset = async () => {
    await releaseAll();
    const b = await read(); rec("reset", b, `pre-R: pos=${b.me.x},${b.me.z} spd=${spd(b).toFixed(1)} resets=${b.me.resets}`);
    await kd("w"); await page.keyboard.press("r");
    await sleep(400); const m1 = await read(); rec("reset", m1, `R+0.4s: pos=${m1.me.x},${m1.me.z} spd=${spd(m1).toFixed(1)} resets=${m1.me.resets} banners=${JSON.stringify(m1.banners)}`);
    await sleep(1100); await shot("after-reset");
    const m2 = await read(); rec("reset", m2, `R+1.5s: pos=${m2.me.x},${m2.me.z} spd=${spd(m2).toFixed(1)} resets=${m2.me.resets}`);
    await ku("w");
    return true;
  };

  const testRam = async () => {
    await releaseAll();
    const b = await read();
    const bot = nearestBot(b, true);
    if (!bot || bot.dist > 85) { rec("ram", b, `no bot near (${bot?.dist})`); return false; }
    rec("ram", b, `ram chase ${bot.id} dist=${bot.dist} myHp=${b.me.hp} botHp=${bot.hp}`);
    const deadline = Date.now() + 10000; let contact = null;
    while (Date.now() < deadline) {
      const s = await read();
      const b2 = s.tanks.find(t => t.id === bot.id); if (!b2) break;
      const v = spd(s) > 1.5 ? { x: s.me.vx / spd(s), z: s.me.vz / spd(s) } : null;
      if (v) {
        const err = wrap(Math.atan2(b2.x - s.me.x, b2.z - s.me.z) - Math.atan2(v.x, v.z));
        await kd("w");
        const turn = err * steerSign > 0 ? "d" : "a";
        if (Math.abs(err) > 4) await kd(turn); else { await ku("d"); await ku("a"); }
      }
      const d = Math.hypot(b2.x - s.me.x, b2.z - s.me.z);
      if (d < 6.5 && !contact) {
        contact = true; rec("ram", s, `CONTACT d=${Math.round(d)} myHp=${s.me.hp} botHp=${b2.hp} myStun=${s.me.stunUntil} banners=${JSON.stringify(s.banners)}`);
        await shot("ram-contact");
      }
      if (contact && d > 12) break;
      await sleep(150);
    }
    await releaseAll(); await sleep(1100);
    const a2 = await read();
    const b3 = a2.tanks.find(t => t.id === bot.id);
    rec("ram", a2, `ram done: myHp=${a2.me.hp} botHp=${b3?.hp} banners=${JSON.stringify(a2.banners)}`);
    await shot("ram-after");
    return !!contact;
  };

  const testShellBot = async () => {
    await releaseAll();
    const b = await read();
    const bot = nearestBot(b, true);
    if (!bot || bot.dist > 110) { rec("shellbot", b, `no bot (${bot?.dist})`); return false; }
    const aim = await page.evaluate(projectExpr(bot.id));
    rec("shellbot", b, `shell ${bot.id} dist=${bot.dist} hp=${bot.hp} aim=${JSON.stringify(aim)}`);
    if (!aim || aim.x < 30 || aim.x > 1250 || aim.y < 20 || aim.y > 700) { rec("shellbot", b, "bot offscreen"); return false; }
    await page.mouse.move(aim.x, aim.y); await sleep(200);
    await page.mouse.down(); await sleep(80); await page.mouse.up();
    for (let i = 0; i < 8; i++) {
      await sleep(350);
      const s = await read();
      const hit = s.tanks.find(t => t.id === bot.id)?.hp !== bot.hp || s.banners.some(x => /命中/.test(x));
      if (i === 0) await shot("shellbot-tracer");
      if (hit) { const s2 = await read(); rec("shellbot", s2, `HIT: botHp ${bot.hp}->${s.tanks.find(t => t.id === bot.id)?.hp} banners=${JSON.stringify(s2.banners)}`); await shot("shellbot-hit"); return true; }
    }
    const fin = await read(); rec("shellbot", fin, `no hit: botHp still ${fin.tanks.find(t => t.id === bot.id)?.hp}`);
    return false;
  };

  const testHelpMid = async () => {
    await releaseAll();
    const b = await read(); rec("help", b, `pre-H: spd=${spd(b).toFixed(1)} clock=${b.clockMs}`);
    await page.keyboard.press("h"); await sleep(500);
    const o = await read(); rec("help", o, `card open: banners/helpState=${JSON.stringify(o.banners.slice(0, 2))}`);
    await shot("help-mid");
    await kd("w"); await sleep(1500); // drive blind with the card open
    const o2 = await read(); rec("help", o2, `card open +1.5s driving: spd=${spd(o2).toFixed(1)} moved=${o2.me ? "yes" : "?"}`);
    await ku("w");
    await page.keyboard.press("h"); await sleep(400);
    const c = await read(); rec("help", c, `card closed: banners=${JSON.stringify(c.banners.slice(0, 2))}`);
    return true;
  };

  // ---------- scheduler during lap 1 ----------
  const done = {};
  const RACE_T0 = Date.now();
  let sheetCaptured = false, escDone = false;
  let winnerAt = 0;

  while (Date.now() - RACE_T0 < 600000) {
    const s = await read();
    if (!s?.booted) { await sleep(700); continue; }

    if (s.phase === "racing" && !done.cal) {
      // sequence on lap 1 straights
      if (!done.fire && spd(s) > 10) { done.fire = await testFireVisual(); }
      else if (done.fire && !done.item && s.me?.item && (s.me.itemAt ?? 0) < s.clockMs) { done.item = await testItemUse(); }
      else if (!done.item && s.me?.item && (s.me.itemAt ?? 0) >= s.clockMs) { await sleep(400); }
      else if (done.item && !done.turbo && wi >= 2 && wi <= 3 && spd(s) > 8) { done.turbo = await testTurbo(); }
      else if (done.turbo && !done.arrows && wi >= 4 && wi <= 5) { done.arrows = await testArrows(); }
      else if (done.arrows && !done.ww && wi >= 5 && wi <= 6) { done.ww = await testWrongWay(); wi = (wi + 2) % PTS.length; }
      else if (done.ww && !done.reset && wi >= 7 && wi <= 8 && spd(s) > 6) { done.reset = await testReset(); }
      else if (!done.helpMid && wi >= 9 && wi <= 11) { done.helpMid = await testHelpMid(); }
      else if (!done.shellbot) { done.shellbot = await testShellBot(); }
      else if (!done.ram) { done.ram = await testRam(); }
    }

    // ---- results-sheet window (any phase; race 1 finished) ----
    if (s.phase === "finished" && !sheetCaptured) {
      if (!winnerAt) { winnerAt = Date.now(); rec("finish", s, `phase=finished winner=${JSON.stringify(s.winner)} resultsAt=${s.resultsAt} myRow=${JSON.stringify(s.myRow)}`); }
      if (s.sheet?.shown && s.sheet.topHit === "sheet") {
        sheetCaptured = true;
        rec("sheet", s, `RESULTS SHEET VISIBLE: ${JSON.stringify(s.sheet)}`);
        await shot("results-sheet");
        // click 再来一场
        const btn = await page.evaluate(`(() => { const b = document.querySelector('#rh .sheet .btn.go'); if (!b) return null; const r = b.getBoundingClientRect(); return { x: Math.round(r.left + r.width/2), y: Math.round(r.top + r.height/2) }; })()`);
        rec("sheet", s, `again button at ${JSON.stringify(btn)}`);
        if (btn) { await page.mouse.click(btn.x, btn.y); await sleep(800);
          const n = await read(); rec("sheet", n, `after click 再来一场: phase=${n.phase} raceNo=${n.raceNo}`);
          await shot("after-again-click");
        }
      } else {
        if (Date.now() - (tl.lastSheetPoll ?? 0) > 2000) { tl.lastSheetPoll = Date.now(); rec("sheetWait", s, `waiting sheet: shown=${s.sheet?.shown} topHit=${s.sheet?.topHit} clock=${s.clockMs} resultsAt=${s.resultsAt}`); }
      }
    }

    // ---- race 2: ESC test ----
    if (sheetCaptured && !escDone && s.phase === "racing" && (s.raceNo ?? 0) >= 2 && wi < 99) {
      // take the wheel for a few seconds, then ESC
      await drive(s); await sleep(2500);
      const pre = await read(); rec("esc", pre, `pre-ESC: phase=${pre.phase} raceNo=${pre.raceNo} clock=${pre.clockMs}`);
      await page.keyboard.press("Escape"); await sleep(900);
      const post = await read(); rec("esc", post, `post-ESC: phase=${post.phase} raceNo=${post.raceNo} clock=${post.clockMs}`);
      await shot("after-esc");
      escDone = true;
      break;
    }

    const testsDone = done.ram && done.shellbot && done.helpMid;
    if (s.phase === "racing" && !testsDone && !s.sheet?.shown) { /* scheduler above ran a test this tick */ }
    else { await drive(s); await backstop(s); }
    await sleep(180);
  }

  const fin = await read(); rec("final", fin, `final: phase=${fin.phase} raceNo=${fin.raceNo} done=${JSON.stringify(done)} sheet=${JSON.stringify(fin.sheet)} esc=${escDone}`);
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
