// tc1-drive.mjs — one full headless race with a closed-loop steering controller and a queue of
// interaction tests (fire / item / turbo / reset / arrows / wrong-way / ram / shell-a-bot / help /
// results / next race). Everything it sees lands in timeline.json; shots go to --dir.
//
//   node tools/sessions/tc1-drive.mjs
//
// Like play.mjs: throwaway Chrome profile, closes when done, writes nothing outside --dir.

import { chromium } from "playwright-core";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..", "..");
const CHROME = process.env.CHROME_PATH || "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe";
const DIR = resolve(ROOT, ".shots", "tc1");
mkdirSync(DIR, { recursive: true });

const PTS = [
  [0, 40], [0, -60], [20, -130], [80, -165], [150, -145], [185, -80], [165, -10],
  [115, 20], [90, 70], [130, 120], [110, 185], [40, 205], [-30, 175], [-55, 110], [-25, 70],
];
const LAPS = 3;

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const log = (...a) => console.log(new Date().toISOString().slice(11, 19), ...a);

// One evaluate that answers everything the controller and the tests read.
const READ = `(() => {
  const g = window.__tankRally;
  if (!g) return { booted: false };
  const r = g.runtime, race = r.place.state?.race ?? null;
  const objs = [...r.objects.values()];
  const myId = r.place.players?.[0]?.state?.tankId ?? null;
  const me = myId != null ? objs.find(o => o.id === myId) : objs.find(o => (o.tags ?? []).includes("tank") && o.controller != null);
  const tanks = objs.filter(o => (o.tags ?? []).includes("tank")).map(o => ({
    id: o.id, me: o.id === myId, controlled: !!o.controller,
    x: +o.feetPosition.x.toFixed(1), z: +o.feetPosition.z.toFixed(1), y: +(o.feetPosition.y ?? 0).toFixed(2),
    yaw: +((o.rotation?.yaw ?? 0) % 360).toFixed(1),
    vx: +(o.velocity?.x ?? 0).toFixed(2), vz: +(o.velocity?.z ?? 0).toFixed(2),
    hp: o.state?.hp ?? null, item: o.state?.item ?? null, turbo: +(o.state?.turbo ?? 0).toFixed(2),
    lastHit: o.state?.lastHit ?? null, rescuedAt: o.state?.rescuedAt ?? null,
    rescues: o.state?.rescues ?? null, resets: o.state?.resets ?? null,
    lap: o.state?.lap ?? null, helpOpen: !!(o.state?.helpOpen ?? r.place.players?.[0]?.state?.helpOpen),
  }));
  const banners = [...document.querySelectorAll('#hud .banner, #rh .banner')].map(b => b.textContent.trim().slice(0, 120));
  const hud = document.getElementById('rh');
  const shells = objs.filter(o => (o.tags ?? []).includes('shell')).length;
  const mines = objs.filter(o => /mine|oil|smoke/.test(o.id)).length;
  const a = g.audio?.debugState ? g.audio.debugState() : null;
  return {
    booted: true, clockMs: Math.round(r.clock), phase: race?.phase ?? null, raceNo: race?.raceNo ?? null,
    laps: race?.laps ?? null, winner: race?.winner ?? null,
    finishAt: race?.finishAt ?? null, nextAtIn: race?.nextAt ? Math.round((race.nextAt - r.clock) / 1000) : null,
    standings: (race?.standings ?? []).map(s => ({ pos: s.pos, id: s.id, name: s.name, lap: s.lap, prog: Math.round(s.prog ?? 0), finished: s.finishedAt != null, wrongWay: !!s.wrongWay })),
    me: tanks.find(t => t.me) ?? null, tanks, shells, mines, banners,
    hudText: hud ? hud.innerText.replace(/\\n+/g, ' | ').slice(0, 500) : null,
    audio: a ? { unlocked: a.unlocked, faults: a.faults, engines: a.engines?.length ?? 0 } : null,
    cam: (() => { const c = g.renderer.camera; return { x: +c.position.x.toFixed(1), y: +c.position.y.toFixed(1), z: +c.position.z.toFixed(1) }; })(),
    helpCard: !!document.querySelector('#rh .card, #help, .howto'),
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

const wrap = (d) => { while (d > 180) d -= 360; while (d < -180) d += 360; return d; };

async function main() {
  const profile = mkdtempSync(join(tmpdir(), "tank-rally-tc1-"));
  const context = await chromium.launchPersistentContext(profile, {
    executablePath: CHROME,
    headless: true,
    viewport: { width: 1280, height: 720 },
    args: [
      "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist",
      "--autoplay-policy=no-user-gesture-required", "--mute-audio",
      "--disable-background-timer-throttling",
    ],
  });
  const page = context.pages()[0] ?? (await context.newPage());
  const logs = [];
  page.on("console", (m) => logs.push(`[${m.type()}] ${m.text()}`.slice(0, 500)));
  page.on("pageerror", (e) => logs.push(`[pageerror] ${e.stack ?? e.message}`.slice(0, 1000)));

  const tl = [];
  const shotN = { n: 0 };
  const shot = async (name) => {
    shotN.n++;
    const f = join(DIR, `${String(shotN.n).padStart(2, "0")}-${name}.png`);
    await page.screenshot({ path: f });
    log(`shot ${f}`);
    tl.push({ t: "shot", at: Date.now(), name: f.split(/[\\/]/).pop() });
    return f;
  };
  const read = async () => { try { return await page.evaluate(READ); } catch { return { booted: false, err: "eval failed" }; } };
  const rec = (s, st, note) => tl.push({ at: Date.now(), clock: st?.clockMs, phase: st?.phase, raceNo: st?.raceNo, note, ...pick(s) });
  const pick = (s) => s ? {
    me: s.me ? { x: s.me.x, z: s.me.z, yaw: s.me.yaw, spd: +Math.hypot(s.me.vx, s.me.vz).toFixed(1), hp: s.me.hp, item: s.me.item, turbo: s.me.turbo } : null,
    banners: s.banners, wrongWay: s.standings?.filter(x => x.wrongWay).map(x => x.id),
  } : {};

  const held = new Set();
  const kd = async (k) => { if (!held.has(k)) { held.add(k); await page.keyboard.down(k); } };
  const ku = async (k) => { if (held.has(k)) { held.delete(k); await page.keyboard.up(k); } };
  const releaseAll = async () => { for (const k of [...held]) await ku(k); };

  // ---------- boot ----------
  await page.goto("http://localhost:5173/", { waitUntil: "domcontentloaded" });
  let st = null;
  const t0 = Date.now();
  while (Date.now() - t0 < 120000) {
    st = await read();
    if (st?.booted) break;
    await sleep(1000);
  }
  if (!st?.booted) { log("GAME NEVER BOOTED:", JSON.stringify(st)); await dump(); return; }
  log(`booted in ${((Date.now() - t0) / 1000).toFixed(0)}s phase=${st.phase} raceNo=${st.raceNo} audio=${JSON.stringify(st.audio)}`);
  await sleep(1500);
  await shot("boot");

  // ---------- help card on first visit ----------
  st = await read();
  if (st.me?.helpOpen || st.helpCard) {
    await shot("help-card-first-visit");
    rec("help", st, "help card open at boot");
    await page.keyboard.press("h"); await sleep(400);
    st = await read();
    rec("help", st, "after H, helpOpen=" + st.me?.helpOpen + " helpCard=" + st.helpCard);
  }

  // ---------- countdown ----------
  for (let i = 0; i < 40 && st?.phase !== "countdown"; i++) { await sleep(500); st = await read(); }
  await sleep(800); await shot("countdown");
  rec("cd", st, "countdown");
  await sleep(2800);
  st = await read(); rec("cd", st, "countdown late"); await shot("countdown-late");

  // ---------- wait GO ----------
  for (let i = 0; i < 40 && st?.phase !== "racing"; i++) { await sleep(300); st = await read(); }
  log("GO at clock " + st.clockMs);
  await shot("go");
  rec("go", st, "GO");

  // ---------- calibration ----------
  await kd("w"); await sleep(1300);
  let p1 = (await read()).me, p2 = null;
  await kd("d"); await sleep(450); p2 = (await read()).me;
  await ku("d");
  const fvx = p2.x - p1.x, fvz = p2.z - p1.z;
  const fl = Math.hypot(fvx, fvz) || 1;
  const forward = { x: fvx / fl, z: fvz / fl };
  const angle = (v) => Math.atan2(v.x, v.z);
  const dDelta = wrap(angle({ x: p2.x - p1.x, z: p2.z - p1.z }) - angle(forward)); // heading change while d held — reuse f as pre-d heading? p2-p1 includes the d turn
  rec("cal", await read(), `calibrated: forward=${forward.x.toFixed(2)},${forward.z.toFixed(2)} dDelta=${dDelta.toFixed(0)}deg`);
  log(`calibration: forward (${forward.x.toFixed(2)}, ${forward.z.toFixed(2)}), d turns heading by ${dDelta.toFixed(0)}°`);
  let steerSign = dDelta >= 0 ? 1 : -1; // pressing d moves heading by steerSign direction

  // ---------- controller state ----------
  let wi = 1;                    // waypoint I am heading to (pts[0] is behind the grid: first forward target is pts[1])
  let lastAdv = 0;
  const drive = async (stt) => {
    const me = stt.me;
    if (!me) return;
    let [tx, tz] = PTS[wi];
    let dx = tx - me.x, dz = tz - me.z;
    // advance target when close; also skip ahead if I am clearly past it
    while (Math.hypot(dx, dz) < 26 && Date.now() - lastAdv > 1500) {
      wi = (wi + 1) % PTS.length; lastAdv = Date.now();
      [tx, tz] = PTS[wi]; dx = tx - me.x; dz = tz - me.z;
    }
    const spd = Math.hypot(me.vx, me.vz);
    const fwd = spd > 1.5 ? { x: me.vx / spd, z: me.vz / spd } : forward;
    const err = wrap(Math.atan2(dx, dz) - Math.atan2(fwd.x, fwd.z));
    await kd("w");
    if (Math.abs(err) > 4) await kd((err * steerSign > 0) ? "d" : "a"); else { await ku("d"); await ku("a"); }
    if (Math.abs(err) > 55 && spd > 10) { await ku("w"); await kd("s"); } else await ku("s");
  };

  // stuck backstop: 6s below 1.5 m/s -> R
  let slowSince = 0;
  const backstop = async (stt) => {
    const spd = stt.me ? Math.hypot(stt.me.vx, stt.me.vz) : 9;
    if (spd < 1.5) { if (!slowSince) slowSince = Date.now(); }
    else slowSince = 0;
    if (slowSince && Date.now() - slowSince > 6000) {
      log("stuck 6s -> pressing R"); slowSince = 0;
      await releaseAll(); await page.keyboard.press("r"); await sleep(1500); rec("stuck", stt, "backstop R pressed");
    }
  };

  const nearestBot = (stt, aheadOnly = false) => {
    if (!stt?.me) return null;
    const bots = stt.tanks.filter(t => !t.me);
    let best = null, bd = 1e9;
    for (const b of bots) {
      const d = Math.hypot(b.x - stt.me.x, b.z - stt.me.z);
      if (aheadOnly) {
        const dot = (b.x - stt.me.x) * stt.me.vx + (b.z - stt.me.z) * stt.me.vz;
        if (dot < 0) continue;
      }
      if (d < bd) { bd = d; best = { ...b, dist: Math.round(d) }; }
    }
    return best;
  };

  // ---------- tests ----------
  let done = {};         // test name -> true
  let lap1 = false, lap2Seen = false;
  let testing = false;

  const testFire = async (stt) => {
    testing = true; await releaseAll();
    const before = await read();
    rec("fire", before, `fire: shells=${before.shells} before click`);
    await page.mouse.move(640, 320); await sleep(120);
    await page.mouse.down(); await sleep(90); await page.mouse.up();
    await sleep(300);
    const a1 = await read(); rec("fire", a1, `fire: shells=${a1.shells} right after click`);
    await sleep(500);
    const a2 = await read(); rec("fire", a2, `fire: shells=${a2.shells} 800ms after`);
    await shot("fire-center");
    // second shot while aiming ahead-right
    await page.mouse.move(900, 300); await page.mouse.down(); await sleep(90); await page.mouse.up();
    await sleep(350); const a3 = await read(); rec("fire", a3, `fire aimed right: shells=${a3.shells}`);
    await shot("fire-aimed");
    done.fire = true; testing = false;
  };

  const testTurbo = async (stt) => {
    testing = true; await releaseAll();
    const b = await read(); const s0 = Math.hypot(b.me.vx, b.me.vz);
    rec("turbo", b, `turbo: speed=${s0.toFixed(1)} turbo=${b.me.turbo}`);
    await kd("w"); await kd("Shift"); 
    await sleep(1200); const m1 = await read(); rec("turbo", m1, `turbo+1.2s: speed=${Math.hypot(m1.me.vx, m1.me.vz).toFixed(1)} turbo=${m1.me.turbo}`);
    await shot("turbo-on");
    await sleep(1600); const m2 = await read(); rec("turbo", m2, `turbo+2.8s: speed=${Math.hypot(m2.me.vx, m2.me.vz).toFixed(1)} turbo=${m2.me.turbo}`);
    await ku("Shift"); await sleep(900);
    const a = await read(); rec("turbo", a, `turbo off: speed=${Math.hypot(a.me.vx, a.me.vz).toFixed(1)} turbo=${a.me.turbo}`);
    done.turbo = true; testing = false;
  };

  const testItem = async (stt) => {
    testing = true; await releaseAll();
    const b = await read();
    rec("item", b, `item test: state.item=${b.me?.item} mines=${b.mines}`);
    if (!b.me?.item) { log("no item in hand at item test moment"); done.item = "no-item"; testing = false; return; }
    await page.keyboard.press("e");
    await sleep(250); const m1 = await read(); rec("item", m1, `after E: item=${m1.me?.item} banners=${JSON.stringify(m1.banners)} shells=${m1.shells} mines=${m1.mines}`);
    await sleep(700); const m2 = await read(); rec("item", m2, `after E+0.7s: item=${m2.me?.item} shells=${m2.shells} mines=${m2.mines}`);
    await shot("item-used");
    done.item = b.me.item; testing = false;
  };

  const testArrows = async (stt) => {
    testing = true; await releaseAll();
    await sleep(600);
    const stop = await read(); rec("arrows", stop, `arrows: stopped speed=${Math.hypot(stop.me.vx, stop.me.vz).toFixed(1)} pos=${stop.me.x},${stop.me.z}`);
    const tests = [["ArrowUp", 1800], ["ArrowDown", 1500], ["ArrowLeft", 1500], ["ArrowRight", 1500]];
    for (const [k, ms] of tests) {
      const b = await read();
      await page.keyboard.down(k); await sleep(ms); await page.keyboard.up(k);
      await sleep(250);
      const a = await read();
      const moved = Math.hypot(a.me.x - b.me.x, a.me.z - b.me.z).toFixed(1);
      const dSpd = (Math.hypot(a.me.vx, a.me.vz) - Math.hypot(b.me.vx, b.me.vz)).toFixed(1);
      rec("arrows", a, `arrow ${k}: moved=${moved}m dSpeed=${dSpd} yaw ${b.me.yaw}->${a.me.yaw}`);
      log(`arrow ${k}: moved ${moved} m, dSpeed ${dSpd}`);
      await sleep(300);
    }
    await shot("after-arrows");
    done.arrows = true; testing = false;
  };

  const testWrongWay = async (stt) => {
    testing = true; await releaseAll();
    rec("ww", await read(), "wrong-way: about to U-turn");
    // brake, spin in place, drive back against the track
    await kd("s"); await sleep(1400); await ku("s");
    const turnKey = "a";
    await kd(turnKey); await kd("w"); await sleep(2600); await ku(turnKey);
    await sleep(4000);
    const mid = await read(); rec("ww", mid, `wrong-way driving back: banners=${JSON.stringify(mid.banners)} wrongWayFlags=${JSON.stringify(mid.standings.filter(x => x.wrongWay).map(x => x.id))}`);
    await shot("wrong-way");
    await sleep(2500);
    const late = await read(); rec("ww", late, `wrong-way late: banners=${JSON.stringify(late.banners)}`);
    await shot("wrong-way-late");
    // U-turn back to race direction
    await ku("w"); await kd("s"); await sleep(1200); await ku("s");
    await kd(turnKey); await kd("w"); await sleep(2600); await ku(turnKey);
    await sleep(1500);
    rec("ww", await read(), "wrong-way: turned back");
    done.wrongWay = true; testing = false;
  };

  const testReset = async (stt) => {
    testing = true; await releaseAll();
    const b = await read();
    rec("reset", b, `reset: pos=${b.me.x},${b.me.z} speed=${Math.hypot(b.me.vx, b.me.vz).toFixed(1)} resets=${b.me.resets}`);
    await kd("w"); await page.keyboard.press("r");
    await sleep(500); const m1 = await read(); rec("reset", m1, `reset+0.5s: pos=${m1.me.x},${m1.me.z} speed=${Math.hypot(m1.me.vx, m1.me.vz).toFixed(1)} resets=${m1.me.resets} banners=${JSON.stringify(m1.banners)}`);
    await sleep(1200); const m2 = await read(); rec("reset", m2, `reset+1.7s: pos=${m2.me.x},${m2.me.z} banners=${JSON.stringify(m2.banners)}`);
    await shot("after-reset");
    done.reset = true; testing = false;
  };

  const testRam = async (stt) => {
    testing = true; await releaseAll();
    const bot = nearestBot(stt, true);
    if (!bot || bot.dist > 90) { done.ram = "no-bot-near"; testing = false; return; }
    rec("ram", stt, `ram: chasing ${bot.id} at ${bot.dist}m, bot hp=${bot.hp}, me hp=${stt.me.hp}`);
    const deadline = Date.now() + 9000;
    let contact = null;
    while (Date.now() < deadline) {
      const s2 = await read();
      const b2 = s2.tanks.find(t => t.id === bot.id);
      if (!b2) break;
      // steer straight at the bot
      const spd = Math.hypot(s2.me.vx, s2.me.vz);
      const fwd = spd > 1.5 ? { x: s2.me.vx / spd, z: s2.me.vz / spd } : forward;
      const err = wrap(Math.atan2(b2.x - s2.me.x, b2.z - s2.me.z) - Math.atan2(fwd.x, fwd.z));
      await kd("w");
      if (Math.abs(err) > 4) await kd((err * steerSign > 0) ? "d" : "a"); else { await ku("d"); await ku("a"); }
      const d = Math.hypot(b2.x - s2.me.x, b2.z - s2.me.z);
      if (d < 6.5 && !contact) { contact = { at: s2.clockMs, myHp: s2.me.hp, botHp: b2.hp, d: Math.round(d) }; rec("ram", s2, `CONTACT with ${bot.id}: d=${Math.round(d)} myHp=${s2.me.hp} botHp=${b2.hp}`); await shot("ram-contact"); }
      if (contact && d > 10) break;
      await sleep(160);
    }
    await releaseAll(); await sleep(1200);
    const after = await read();
    const b3 = after.tanks.find(t => t.id === bot.id);
    rec("ram", after, `ram after: myHp ${contact?.myHp}->${after.me.hp}, botHp ${contact?.botHp}->${b3?.hp}`);
    done.ram = contact ?? "never-contacted"; testing = false;
  };

  const testShellBot = async (stt) => {
    testing = true; await releaseAll();
    const bot = nearestBot(stt, true);
    if (!bot || bot.dist > 110) { done.shellBot = "no-bot-near"; testing = false; return; }
    const hpBefore = bot.hp;
    const aim = await page.evaluate(projectExpr(bot.id));
    rec("shellbot", stt, `shell at bot: ${bot.id} dist=${bot.dist} hp=${hpBefore} aim=${JSON.stringify(aim)}`);
    if (aim && aim.x > 40 && aim.x < 1240 && aim.y > 20 && aim.y < 700) {
      await page.mouse.move(aim.x, aim.y); await sleep(150);
      await page.mouse.down(); await sleep(90); await page.mouse.up();
      await sleep(700); const a1 = await read(); rec("shellbot", a1, `shell: after 0.7s botHp=${a1.tanks.find(t => t.id === bot.id)?.hp} shells=${a1.shells} banners=${JSON.stringify(a1.banners)}`);
      await shot("shell-at-bot");
      await sleep(900);
      const a2 = await read(); rec("shellbot", a2, `shell: after 1.6s botHp=${a2.tanks.find(t => t.id === bot.id)?.hp} banners=${JSON.stringify(a2.banners)}`);
      done.shellBot = { hpBefore, after1: a1.tanks.find(t => t.id === bot.id)?.hp, after2: a2.tanks.find(t => t.id === bot.id)?.hp };
    } else { done.shellBot = "bot-offscreen " + JSON.stringify(aim); }
    testing = false;
  };

  const testHelpMidRace = async (stt) => {
    testing = true; await releaseAll();
    const b = await read(); const spd0 = Math.hypot(b.me.vx, b.me.vz);
    rec("help", b, `help mid-race: open at speed ${spd0.toFixed(1)}`);
    await page.keyboard.press("h"); await sleep(600);
    const o = await read(); rec("help", o, `help open: helpOpen=${o.me?.helpOpen} banners=${JSON.stringify(o.banners.slice(0,3))}`);
    await shot("help-mid-race");
    await sleep(1500); const o2 = await read(); rec("help", o2, `help still open 2s later: speed=${Math.hypot(o2.me.vx, o2.me.vz).toFixed(1)}`);
    await page.keyboard.press("h"); await sleep(400);
    const c = await read(); rec("help", c, `help closed: helpOpen=${c.me?.helpOpen}`);
    done.helpMid = true; testing = false;
  };

  // ---------- main loop ----------
  const RACE_START = Date.now();
  let finishedShot = false, nextRaceShot = false;
  let lastPoll = 0;
  while (Date.now() - RACE_START < 480000) {  // 8 min hard stop
    const s = await read();
    if (!s?.booted) { await sleep(800); continue; }

    // standings lap bookkeeping
    const myRow = s.standings.find(x => x.id === s.me?.id);
    if (!lap1 && myRow && myRow.lap >= 2) { lap1 = true; log("lap 2 begins"); rec("lap", s, "lap 2 begins"); }
    if (!lap2Seen && myRow && myRow.lap >= 3) { lap2Seen = true; log("lap 3 begins"); rec("lap", s, "lap 3 begins"); }

    // passive watch: hit-by / rescue / wrong way — poll banners every tick into tl when they appear
    if (Date.now() - lastPoll > 900) {
      lastPoll = Date.now();
      if (s.banners.length || s.me?.lastHit || s.standings.some(x => x.wrongWay)) rec("watch", s, `watch: hp=${s.me?.hp} item=${s.me?.item} turbo=${s.me?.turbo} spd=${s.me ? Math.hypot(s.me.vx, s.me.vz).toFixed(1) : "?"}`);
    }

    // phase end handling
    if (s.phase === "finished") {
      await releaseAll();
      if (!finishedShot) {
        finishedShot = true;
        log("RACE FINISHED, winner=", JSON.stringify(s.winner), "nextAtIn=", s.nextAtIn);
        await sleep(900); await shot("results");
        const r1 = await read(); rec("results", r1, "results sheet: " + (r1.hudText ?? "").slice(0, 300));
        await sleep(2500); await shot("results-later");
        const r2 = await read(); rec("results", r2, `results: nextAtIn=${r2.nextAtIn} hud=${(r2.hudText ?? "").slice(0, 200)}`);
      }
      if (s.raceNo != null) {
        const n = await read();
        if (n.phase === "countdown" && n.raceNo > s.raceNo && !nextRaceShot) {
          nextRaceShot = true;
          rec("nextrace", n, `next race countdown started, raceNo=${n.raceNo}`);
          await shot("next-race-countdown");
          log("next race started, raceNo=", n.raceNo, " — ending session");
          break;
        }
      }
      await sleep(1000);
      continue;
    }
    if (finishedShot && s.phase === "racing" && s.raceNo > 0 && !nextRaceShot) {
      // missed the countdown window; sample anyway
      nextRaceShot = true; rec("nextrace", s, `next race already racing, raceNo=${s.raceNo}`); break;
    }

    if (testing) { await sleep(220); continue; }

    // ----- test scheduling (between corners, on straights) -----
    const onStraightA = wi >= 0 && wi <= 1;              // pt0->pt2 area (start straight, incl. item row seg1)
    const seg = wi;
    if (s.phase === "racing" && s.me) {
      if (!done.cal && Date.now() - RACE_START > 2000) { done.cal = true; }
      if (!done.fire && onStraightA && s.me && Math.hypot(s.me.vx, s.me.vz) > 8) await testFire(s);
      else if (done.fire && !done.item && s.me.item && s.me.item !== "none") await testItem(s);
      else if (done.item && !done.turbo && seg === 1 && Math.hypot(s.me.vx, s.me.vz) > 8) await testTurbo(s);
      else if (lap1 && !done.arrows && seg === 1 && Math.hypot(s.me.vx, s.me.vz) > 8) await testArrows(s);
      else if (lap1 && done.arrows && !done.wrongWay && seg === 1) await testWrongWay(s);
      else if (done.wrongWay && !done.reset && seg >= 2 && seg <= 3 && Math.hypot(s.me.vx, s.me.vz) > 6) await testReset(s);
      else if (lap2Seen && !done.helpMid && seg >= 5 && seg <= 7) await testHelpMidRace(s);
      else if (lap2Seen && !done.ram && nearestBot(s, true) && nearestBot(s, true).dist < 70) await testRam(s);
      else if ((done.ram === true) && !done.shellBot && nearestBot(s, true) && nearestBot(s, true).dist < 90) await testShellBot(s);
    }

    await drive(s);
    await backstop(s);
    await sleep(200);
  }

  // final state + results
  const fin = await read();
  rec("final", fin, "final state");
  await shot("final");

  async function dump() {
    writeFileSync(join(DIR, "timeline.json"), JSON.stringify(tl, null, 1));
    writeFileSync(join(DIR, "console.log"), logs.join("\n"));
    log(`timeline: ${tl.length} entries, console: ${logs.length} lines -> ${DIR}`);
  }
  await dump();

  const errs = logs.filter((l) => /pageerror|\[error\]/i.test(l));
  if (errs.length) { log(`--- ${errs.length} console error(s) ---`); for (const e of [...new Set(errs)].slice(0, 15)) log(e); }
  const rl = [...new Set(logs.filter((l) => /\[tank-rally\]/.test(l)))];
  if (rl.length) { log(`--- ${rl.length} runtime log line(s) ---`); for (const l of rl.slice(0, 25)) log(l.slice(0, 250)); }

  await context.close();
  try { rmSync(profile, { recursive: true, force: true }); } catch { }
  log("done");
}

main().catch((e) => { console.error("driver failed:", e); process.exit(1); });
