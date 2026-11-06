// tc4-drive.mjs — final verdicts for the four open questions:
//   1. arrow keys: read runtime.input.axes live while each arrow is held (parked tank, no coast noise)
//   2. does driving input (w) keep working while the help card is open?
//   3. shell fired at a bot at close range: does a GOLD "命中!" banner appear?
//   4. ram a bot from behind: stun + banners on contact
//   node tools/sessions/tc4-drive.mjs
import { chromium } from "playwright-core";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..", "..");
const CHROME = process.env.CHROME_PATH || "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe";
const DIR = resolve(ROOT, ".shots", "tc4");
mkdirSync(DIR, { recursive: true });

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const log = (...a) => console.log(new Date().toISOString().slice(11, 19), ...a);
const wrap = (d) => { while (d > 180) d -= 360; while (d < -180) d += 360; return d; };

const READ = `(() => {
  const g = window.__tankRally;
  if (!g) return { booted: false };
  const r = g.runtime, race = r.place.state?.race ?? null;
  const objs = [...r.objects.values()];
  const myId = r.place.players?.[0]?.state?.tankId ?? null;
  const me = myId != null ? objs.find(o => o.id === myId) : null;
  const tanks = objs.filter(o => (o.tags ?? []).includes("tank")).map(o => ({
    id: o.id, me: o.id === myId,
    x: +o.feetPosition.x.toFixed(1), z: +o.feetPosition.z.toFixed(1),
    yaw: +((o.rotation?.yaw ?? 0) % 360).toFixed(1),
    vx: +(o.velocity?.x ?? 0).toFixed(2), vz: +(o.velocity?.z ?? 0).toFixed(2),
    stunUntil: o.state?.stunUntil ?? null, lastHit: o.state?.lastHit ?? null,
  }));
  const banners = [...document.querySelectorAll('#hud .banner, #rh .banner')].map(b => ({ c: b.className.slice(0, 40), t: b.textContent.trim().slice(0, 90) }));
  const inp = r.input ?? g.runtime.input;
  return {
    booted: true, clockMs: Math.round(r.clock), phase: race?.phase ?? null, raceNo: race?.raceNo ?? null,
    me: tanks.find(t => t.me) ?? null, tanks, banners,
    axes: inp?.axes ? { ...inp.axes } : null,
    keys: inp ? [...(inp.keys ?? [])] : null,
    pressed: inp ? [...(inp.pressed ?? [])] : null,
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
  const profile = mkdtempSync(join(tmpdir(), "tank-rally-tc4-"));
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
  const read = async () => { try { return await page.evaluate(READ); } catch { return { booted: false }; } };
  const rec = (tag, s, note) => { tl.push({ t: Date.now(), clock: s?.clockMs, tag, note, axes: s?.axes, banners: s?.banners, me: s?.me ? { spd: +Math.hypot(s.me.vx, s.me.vz).toFixed(1), stun: s.me.stunUntil } : null }); log(`${tag}: ${note}`); };
  const held = new Set();
  const kd = async (k) => { if (!held.has(k)) { held.add(k); await page.keyboard.down(k); } };
  const ku = async (k) => { if (held.has(k)) { held.delete(k); await page.keyboard.up(k); } };
  const releaseAll = async () => { for (const k of [...held]) await ku(k); };

  await page.goto("http://localhost:5173/", { waitUntil: "domcontentloaded" });
  let st = null, t0 = Date.now();
  while (Date.now() - t0 < 120000) { st = await read(); if (st?.booted) break; await sleep(1000); }
  if (!st?.booted) { log("NEVER BOOTED"); return end(); }
  await page.keyboard.press("h"); await sleep(300);
  for (let i = 0; i < 60 && st?.phase !== "countdown"; i++) { await sleep(400); st = await read(); }
  for (let i = 0; i < 40 && st?.phase !== "racing"; i++) { await sleep(300); st = await read(); }
  log("GO");
  await sleep(1500);

  // ---- Q3: shell at a bot on the start straight (bots bunched) ----
  {
    const b = await read();
    let bot = null, bd = 1e9;
    for (const t of b.tanks.filter(x => !x.me)) { const d = Math.hypot(t.x - b.me.x, t.z - b.me.z); if (d < bd) { bd = d; bot = { ...t, dist: Math.round(d) }; } }
    if (bot && bot.dist <= 130) {
      const aim = await page.evaluate(projectExpr(bot.id));
      rec("shell", b, `bot ${bot.id} dist=${bot.dist} aim=${JSON.stringify(aim)} myClock=${b.clockMs}`);
      if (aim && aim.x > 20 && aim.x < 1260 && aim.y > 10 && aim.y < 710) {
        await page.mouse.move(aim.x, aim.y); await sleep(150);
        await page.mouse.down(); await sleep(80); await page.mouse.up();
        let gold = null;
        for (let i = 0; i < 12; i++) {
          await sleep(280);
          const s = await read();
          const g2 = s.banners.find(x => /gold/.test(x.c) && /命中|咬|HIT/i.test(x.t));
          const reds = s.banners.filter(x => /red/.test(x.c)).map(x => x.t);
          if (g2 && !gold) { gold = s.clockMs; rec("shell", s, `GOLD banner at clock ${s.clockMs}: ${g2.t}`); await page.screenshot({ path: join(DIR, "shell-gold.png") }); }
          if (reds.length && i > 1) rec("shell", s, `t+${((s.clockMs - b.clockMs) / 1000).toFixed(1)}s red banners: ${JSON.stringify(reds)}`);
          if (gold) break;
        }
        if (!gold) { const f = await read(); rec("shell", f, `no gold banner within 3.4s. banners=${JSON.stringify(f.banners)}`); await page.screenshot({ path: join(DIR, "shell-nogold.png") }); }
      } else rec("shell", b, "bot offscreen, skip");
    } else rec("shell", b, `nearest bot ${bot?.dist}, skip`);
  }

  // ---- Q4: ram from behind ----
  {
    const b = await read();
    let bot = null, bd = 1e9;
    for (const t of b.tanks.filter(x => !x.me)) { const d = Math.hypot(t.x - b.me.x, t.z - b.me.z); if (d < bd) { bd = d; bot = { ...t, dist: Math.round(d) }; } }
    if (bot && bot.dist <= 90) {
      rec("ram", b, `chase ${bot.id} dist=${bot.dist}`);
      const deadline = Date.now() + 11000; let contact = null;
      while (Date.now() < deadline) {
        const s = await read();
        const b2 = s.tanks.find(t => t.id === bot.id); if (!b2) break;
        const sp = Math.hypot(s.me.vx, s.me.vz);
        if (sp > 1.5) {
          const err = wrap(Math.atan2(b2.x - s.me.x, b2.z - s.me.z) - Math.atan2(s.me.vx / sp, s.me.vz / sp));
          await kd("w");
          if (Math.abs(err) > 4) await kd(err < 0 ? "a" : "d"); else { await ku("d"); await ku("a"); }
        }
        const d = Math.hypot(b2.x - s.me.x, b2.z - s.me.z);
        if (d < 6.5 && !contact) {
          contact = s.clockMs;
          rec("ram", s, `CONTACT d=${Math.round(d)} myStun=${s.me.stunUntil} botStun=${b2.stunUntil} botLastHit=${JSON.stringify(b2.lastHit)} banners=${JSON.stringify(s.banners.map(x => x.t))}`);
          await page.screenshot({ path: join(DIR, "ram-contact.png") });
        }
        if (contact && d > 12) break;
        await sleep(140);
      }
      await releaseAll(); await sleep(1000);
      const a2 = await read();
      rec("ram", a2, `end contact=${JSON.stringify(contact)} banners=${JSON.stringify(a2.banners.map(x => x.t))}`);
      if (contact) await page.screenshot({ path: join(DIR, "ram-after.png") });
    } else rec("ram", b, `nearest bot ${bot?.dist}, skip`);
  }

  // ---- Q1: arrows vs axes, parked ----
  await releaseAll();
  // brake to a stop first
  await kd("s"); await sleep(2200); await ku("s");
  for (let i = 0; i < 20; i++) { const s = await read(); if (Math.hypot(s.me.vx, s.me.vz) < 0.6) break; await sleep(500); }
  st = await read();
  rec("park", st, `parked: spd=${Math.hypot(st.me.vx, st.me.vz).toFixed(2)} axes=${JSON.stringify(st.axes)}`);
  for (const k of ["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight"]) {
    await page.keyboard.down(k); await sleep(350);
    const s = await read();
    rec("arrowAxes", s, `${k} held: axes=${JSON.stringify(s.axes)} keys=${JSON.stringify(s.keys)}`);
    await page.keyboard.up(k); await sleep(200);
  }
  for (const k of ["w", "s", "a", "d"]) {
    await page.keyboard.down(k); await sleep(350);
    const s = await read();
    rec("wasdAxes", s, `${k} held: axes=${JSON.stringify(s.axes)}`);
    await page.keyboard.up(k); await sleep(200);
  }

  // ---- Q2: w while help card open ----
  await kd("w"); await sleep(1200);
  const h1 = await read(); rec("help", h1, `w held, card closed: spd=${Math.hypot(h1.me.vx, h1.me.vz).toFixed(1)}`);
  await page.keyboard.press("h"); await sleep(400);
  await page.screenshot({ path: join(DIR, "card-open-w-held.png") });
  const h2 = await read(); rec("help", h2, `card open, w still held: spd=${Math.hypot(h2.me.vx, h2.me.vz).toFixed(1)}`);
  await sleep(1500);
  const h3 = await read(); rec("help", h3, `card open +1.5s: spd=${Math.hypot(h3.me.vx, h3.me.vz).toFixed(1)}`);
  await ku("w"); await sleep(300);
  await page.keyboard.press("h"); await sleep(300);
  // fresh w press WITH card open
  const h4 = await read(); rec("help", h4, `reopen card; fresh w: pre spd=${Math.hypot(h4.me.vx, h4.me.vz).toFixed(1)}`);
  await kd("w"); await sleep(1200);
  const h5 = await read(); rec("help", h5, `card open, fresh w 1.2s: spd=${Math.hypot(h5.me.vx, h5.me.vz).toFixed(1)}`);
  await ku("w"); await page.keyboard.press("h"); await sleep(200);
  await page.screenshot({ path: join(DIR, "final.png") });

  return end();

  async function end() {
    writeFileSync(join(DIR, "timeline.json"), JSON.stringify(tl, null, 1));
    writeFileSync(join(DIR, "console.log"), logs.join("\n"));
    const errs = logs.filter((l) => /pageerror|\[error\]/i.test(l));
    if (errs.length) { log(`--- ${errs.length} console error(s) ---`); for (const e of [...new Set(errs)].slice(0, 10)) log(e); }
    const rl = [...new Set(logs.filter((l) => /\[tank-rally\]/.test(l)))];
    if (rl.length) { log(`--- runtime log(s) ---`); for (const l of rl.slice(0, 15)) log(l.slice(0, 200)); }
    await context.close();
    try { rmSync(profile, { recursive: true, force: true }); } catch { }
    log("done");
  }
}

main().catch((e) => { console.error("driver failed:", e); process.exit(1); });
