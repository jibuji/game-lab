// p27-item.mjs — press E the instant a box is taken, and photograph what the player is told.
//
//   node tools/p27-item.mjs --out .shots/p27/item
//
// Drives into the first item row, watches for the slot filling, and fires the press on the very next poll —
// inside the HUD's 900 ms roulette — then photographs the frame, the banner, and the state.

import { chromium } from "playwright-core";
import { mkdirSync, writeFileSync, rmSync, mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const CHROME = process.env.CHROME_PATH || "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe";
const argv = process.argv.slice(2);
const flag = (n, d) => { const i = argv.indexOf(n); return i >= 0 ? argv[i + 1] : d; };
const has = (n) => argv.includes(n);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const OUT = resolve(ROOT, flag("--out", ".shots/p27/item"));
mkdirSync(OUT, { recursive: true });
const TAG = flag("--tag", "e");

const HELPERS = `(async () => {
  const r = window.__tankRally.runtime;
  const I = (await import("/scripts/lib/data/items.yml?import")).default;
  window.__p27 = {
    rollMs: I.boxes.rollMs,
    me() { return r.objects.get(r.place.players[0].state.tankId); },
    read() {
      const t = this.me(); if (!t) return null;
      const s = t.state;
      return { clock: r.clock, item: s.item ?? null, itemAt: s.itemAt ?? 0, itemWaitAt: s.itemWaitAt ?? 0,
        fullAt: s.fullAt ?? 0, itemsUsed: s.itemsUsed ?? 0, x: t.feetPosition.x, z: t.feetPosition.z,
        speed: Math.hypot(t.velocity?.x ?? 0, t.velocity?.z ?? 0) };
    },
    place(x, z, yaw, v) {
      const t = this.me();
      t.feetPosition = { x, y: r._terrainApi.heightAt(x, z) + 0.6, z };
      t.rotation = { yaw, pitch: 0, roll: 0 };
      t.velocity = { x: -Math.sin(yaw * Math.PI / 180) * v, y: 0, z: -Math.cos(yaw * Math.PI / 180) * v };
      t.angularVelocity = { x: 0, y: 0, z: 0 }; t.state.stunUntil = 0;
    },
    banner() { return [...document.querySelectorAll("#rh .banner")].map((b) => b.textContent.trim()); },
    cap() { return document.querySelector("#rh .item .cap")?.textContent?.trim() ?? null; },
    lbl() { return document.querySelector("#rh .item .lbl")?.textContent?.trim() ?? null; },
  };
  return "ok";
})()`;

async function main() {
  const [w, h] = (flag("--viewport", "1280x720")).split("x").map(Number);
  const profile = mkdtempSync(join(tmpdir(), "tank-rally-p27i-"));
  const context = await chromium.launchPersistentContext(profile, {
    executablePath: CHROME, headless: !has("--headed"), viewport: { width: w, height: h },
    args: ["--enable-unsafe-swiftshader", "--ignore-gpu-blocklist", "--autoplay-policy=no-user-gesture-required",
      "--mute-audio", "--disable-background-timer-throttling"],
  });
  const page = context.pages()[0] ?? (await context.newPage());
  const logs = [];
  page.on("console", (m) => logs.push(`[${m.type()}] ${m.text()}`.slice(0, 300)));
  page.on("pageerror", (e) => logs.push(`[pageerror] ${(e.stack ?? e.message)}`.slice(0, 500)));
  const shot = async (n) => { const f = join(OUT, `${n}.png`); await page.screenshot({ path: f }); console.log("shot", f); };
  const read = () => page.evaluate(() => window.__p27.read()).catch((e) => { throw new Error("PAGE RELOADED: " + e.message); });

  const boot = async () => {
    for (let i = 0; i < 120; i++) { if (await page.evaluate(() => !!window.__tankRally).catch(() => false)) break; await sleep(500); }
    await sleep(600);
    if (!has("--keep-help")) { await page.keyboard.press("h").catch(() => {}); await sleep(300); }
    for (let i = 0; i < 120; i++) { if (await page.evaluate(() => window.__tankRally?.runtime?.place?.state?.race?.phase === "racing").catch(() => false)) break; await sleep(250); }
    await page.evaluate(HELPERS);
    await sleep(400);
  };
  await page.goto(flag("--url", "http://localhost:5173/"), { waitUntil: "domcontentloaded" });

  const out = { rollMs: null };
  for (let attempt = 0; attempt < 5; attempt++) {
    try {
      await boot();
      out.rollMs = await page.evaluate(() => window.__p27.rollMs);
      console.log("ITEM BOX ROLL (items.yml boxes.rollMs) =", out.rollMs, "ms");
      // the first item row is on seg 1, t=0.5 — (10,-95), boxes at +/-7 and +/-2.4 across
      await page.evaluate(() => window.__p27.place(2.4, -74, 0, 14));
      await sleep(500);
      await shot(`${TAG}-0-before`);
      await page.keyboard.down("w");
      let took = null;
      for (let i = 0; i < 200; i++) {
        const s = await read();
        if (s.item && !took) { took = s; break; }
        await sleep(25);
      }
      if (!took) { console.log("never reached a box"); await page.keyboard.up("w"); break; }
      // the press, inside the roll
      await page.keyboard.press("e");
      const after = await read();
      const waited = after.clock - took.clock;
      console.log(`PRESS E ${waited.toFixed(0)} ms after the box registered (roll is ${out.rollMs} ms)`);
      const frame = await page.evaluate(() => ({ banner: window.__p27.banner(), cap: window.__p27.cap(), lbl: window.__p27.lbl() }));
      console.log("FRAME the player sees:", JSON.stringify(frame));
      console.log("STATE:", JSON.stringify({ item: after.item, itemsUsed: after.itemsUsed, itemWaitAt: after.itemWaitAt, stillRolling: after.clock < after.itemAt }));
      await shot(`${TAG}-1-too-soon`);
      // and now wait it out and press for real
      await page.keyboard.up("w");
      await sleep(Math.max(0, after.itemAt - after.clock) + 120);
      await page.keyboard.press("e");
      await sleep(250);
      const done = await read();
      const frame2 = await page.evaluate(() => ({ banner: window.__p27.banner(), cap: window.__p27.cap(), lbl: window.__p27.lbl() }));
      console.log("AFTER THE ROLL, E works:", JSON.stringify({ item: done.item, itemsUsed: done.itemsUsed }), JSON.stringify(frame2));
      await shot(`${TAG}-2-used`);
      out.pressMs = waited; out.insideRoll = waited < out.rollMs; out.refusedBanner = frame.banner; out.afterUsed = done.itemsUsed;
      break;
    } catch (e) {
      console.log(`attempt ${attempt + 1}: ${e.message}`);
      for (const k of ["w", "e"]) await page.keyboard.up(k).catch(() => {});
    }
  }
  writeFileSync(join(OUT, `item-${TAG}.json`), JSON.stringify(out, null, 2), "utf8");
  const errs = logs.filter((l) => /pageerror|\[error\]/i.test(l));
  if (errs.length) { console.log(`--- ${errs.length} error(s) ---`); for (const e of [...new Set(errs)].slice(0, 8)) console.log(e); }
  const rl = [...new Set(logs.filter((l) => /\[tank-rally\]/.test(l)))];
  if (rl.length) { console.log("--- runtime log ---"); for (const l of rl.slice(0, 12)) console.log(l.slice(0, 240)); }
  await context.close();
  try { rmSync(profile, { recursive: true, force: true }); } catch {}
}
main().catch((e) => { console.error("rig failed:", e.stack); process.exit(1); });
