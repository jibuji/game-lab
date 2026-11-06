// tc9-fire.mjs — where does a fired shell actually spawn? Read the barrel child's local feetPosition,
// the hull's world position, then fire and read the spawned shell's feetPosition. Also rapid captures
// of the gun area for the flicker look.
//   node tools/sessions/tc9-fire.mjs
import { chromium } from "playwright-core";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..", "..");
const CHROME = process.env.CHROME_PATH || "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe";
const DIR = resolve(ROOT, ".shots", "tc9");
mkdirSync(DIR, { recursive: true });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const log = (...a) => console.log(new Date().toISOString().slice(11, 19), ...a);

const READ = `(() => {
  const g = window.__tankRally;
  if (!g) return { booted: false };
  const r = g.runtime, race = r.place.state?.race ?? null;
  const myId = r.place.players?.[0]?.state?.tankId ?? null;
  const me = myId != null ? [...r.objects.values()].find(o => o.id === myId) : null;
  const barrel = me ? [...r.objects.values()].find(o => o.id === myId + "/barrel") : null;
  const turret = me ? [...r.objects.values()].find(o => o.id === myId + "/turret") : null;
  const shells = [...r.objects.values()].filter(o => (o.tags ?? []).includes("shell")).map(o => ({
    id: o.id, x: +o.feetPosition.x.toFixed(2), y: +o.feetPosition.y.toFixed(2), z: +o.feetPosition.z.toFixed(2),
    vx: +(o.state?.vel?.x ?? 0).toFixed(1), vz: +(o.state?.vel?.z ?? 0).toFixed(1), born: o.state?.bornAt ?? null,
  }));
  const p = me?.feetPosition, c = g.renderer.camera;
  let scr = null;
  if (p && c) {
    const x = p.x, y = (p.y ?? 0) + 1.8, z = p.z;
    const V = c.matrixWorldInverse.elements, P = c.projectionMatrix.elements;
    const vx = V[0]*x+V[4]*y+V[8]*z+V[12], vy = V[1]*x+V[5]*y+V[9]*z+V[13], vz = V[2]*x+V[6]*y+V[10]*z+V[14];
    const cx = P[0]*vx+P[4]*vy+P[8]*vz+P[12], cy = P[1]*vx+P[5]*vy+P[9]*vz+P[13], cw = P[3]*vx+P[7]*vy+P[11]*vz+P[15];
    if (cw > 0) scr = { x: Math.round((cx/cw*0.5+0.5)*innerWidth), y: Math.round((-cy/cw*0.5+0.5)*innerHeight) };
  }
  return {
    booted: true, phase: race?.phase ?? null,
    me: me ? { id: me.id, x: +me.feetPosition.x.toFixed(2), y: +me.feetPosition.y.toFixed(2), z: +me.feetPosition.z.toFixed(2),
      yaw: +((me.rotation?.yaw ?? 0) % 360).toFixed(1), shots: me.state?.shotsFired ?? 0, reloadAt: me.state?.reloadAt ?? null } : null,
    barrel: barrel ? { id: barrel.id, x: +barrel.feetPosition.x.toFixed(3), y: +barrel.feetPosition.y.toFixed(3), z: +barrel.feetPosition.z.toFixed(3),
      yaw: +((barrel.rotation?.yaw ?? 0) % 360).toFixed(1), visible: barrel.visible !== false, hasPhysics: !!barrel.physics } : null,
    turret: turret ? { yaw: +((turret.rotation?.yaw ?? 0) % 360).toFixed(1) } : null,
    shells, meScreen: scr, now: Math.round(r.clock),
  };
})()`;

async function main() {
  const profile = mkdtempSync(join(tmpdir(), "tank-rally-tc9-"));
  const context = await chromium.launchPersistentContext(profile, {
    executablePath: CHROME, headless: true, viewport: { width: 1280, height: 720 },
    args: ["--enable-unsafe-swiftshader", "--ignore-gpu-blocklist", "--autoplay-policy=no-user-gesture-required",
      "--mute-audio", "--disable-background-timer-throttling"],
  });
  const page = context.pages()[0] ?? (await context.newPage());
  const logs = [];
  page.on("console", (m) => logs.push(`[${m.type()}] ${m.text()}`.slice(0, 300)));
  page.on("pageerror", (e) => logs.push(`[pageerror] ${e.message}`.slice(0, 400)));
  const read = async () => { try { return await page.evaluate(READ); } catch { return { booted: false }; } };

  await page.goto("http://localhost:5173/", { waitUntil: "domcontentloaded" });
  let st = null, t0 = Date.now();
  while (Date.now() - t0 < 120000) { st = await read(); if (st?.booted) break; await sleep(1000); }
  if (!st?.booted) { log("NEVER BOOTED"); return end(); }
  await page.keyboard.press("h"); await sleep(300);
  for (let i = 0; i < 60 && st?.phase !== "countdown"; i++) { await sleep(400); st = await read(); }
  for (let i = 0; i < 40 && st?.phase !== "racing"; i++) { await sleep(300); st = await read(); }
  await page.keyboard.down("w"); await sleep(5500); await page.keyboard.up("w"); await sleep(800);

  const pre = await read();
  log(`pre: me@(${pre.me.x},${pre.me.z}) yaw=${pre.me.yaw} shots=${pre.me.shots} barrel(local data)=(${pre.barrel.x},${pre.barrel.y},${pre.barrel.z}) barrelYaw=${pre.barrel.yaw} turretYaw=${pre.turret?.yaw} hasPhysics=${pre.barrel.hasPhysics}`);

  // gun-area baseline captures
  const clip = pre.meScreen ? { x: Math.max(0, pre.meScreen.x - 220), y: Math.max(0, pre.meScreen.y - 190), width: 440, height: 340 } : null;
  if (clip) { await page.screenshot({ path: join(DIR, "gun-before.png"), clip }); log(`clip=${JSON.stringify(clip)}`); }

  // FIRE at screen center-ish (aim roughly ahead)
  const aim = { x: 640, y: 300 };
  await page.mouse.move(aim.x, aim.y); await sleep(700);
  await page.mouse.down(); await sleep(90); await page.mouse.up();
  await sleep(250);
  const post = await read();
  log(`post-fire: shots=${post.me.shots} (delta ${post.me.shots - pre.me.shots}) reloadAt=${post.me.reloadAt} shells=${post.shells.length}`);
  for (const s of post.shells) {
    const dHull = Math.hypot(s.x - post.me.x, s.z - post.me.z), dOrigin = Math.hypot(s.x, s.z);
    log(`  shell ${s.id}: spawn@(${s.x},${s.y},${s.z}) dist-to-hull=${dHull.toFixed(1)}m dist-to-ORIGIN=${dOrigin.toFixed(1)}m vel=(${s.vx},${s.vz})`);
  }
  if (clip) await page.screenshot({ path: join(DIR, "gun-after.png"), clip });

  // second shot after reload (reloadMs ~1.2s?) + muzzle-region rapid captures for flicker
  await sleep(1400);
  await page.mouse.move(aim.x + 120, aim.y); await sleep(500);
  await page.mouse.down(); await sleep(90); await page.mouse.up();
  await sleep(200);
  const post2 = await read();
  log(`shot2: shots=${post2.me.shots} shells=${post2.shells.length}`);
  for (const s of post2.shells) log(`  shell ${s.id}: @(${s.x},${s.y},${s.z}) dHull=${Math.hypot(s.x - post2.me.x, s.z - post2.me.z).toFixed(1)}m dOrigin=${Math.hypot(s.x, s.z).toFixed(1)}m`);
  const frames = [];
  for (let i = 0; i < 8; i++) {
    const s = await read();
    if (s.meScreen) {
      const c2 = { x: Math.max(0, s.meScreen.x - 220), y: Math.max(0, s.meScreen.y - 190), width: 440, height: 340 };
      const f = join(DIR, `gun-f${i}.png`);
      await page.screenshot({ path: f, clip: c2 });
      frames.push(f);
    }
    await sleep(150);
  }
  // barrel visibility + track check: barrel should track the hull's rotation
  const fin = await read();
  log(`fin: barrelYaw=${fin.barrel.yaw} meYaw=${fin.me.yaw} visible=${fin.barrel.visible} barrelLocal=(${fin.barrel.x},${fin.barrel.y},${fin.barrel.z})`);
  log(`expected muzzle world ≈ hull + rotate(yaw, (0,1.8,-4.85)) — compare with shell spawn points above`);

  return end();

  async function end() {
    writeFileSync(join(DIR, "reads.json"), JSON.stringify({ pre, post, post2, fin }, null, 1));
    const errs = logs.filter((l) => /pageerror|\[error\]/i.test(l));
    if (errs.length) log(`ERRORS:\n` + [...new Set(errs)].slice(0, 6).join("\n"));
    await context.close();
    try { rmSync(profile, { recursive: true, force: true }); } catch { }
    log("done");
  }
}

main().catch((e) => { console.error("driver failed:", e); process.exit(1); });
