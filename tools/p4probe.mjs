// p4probe.mjs — one line of numbers out of the running game, sampled on a timer while keys are held.
// Usage: node tools/p4probe.mjs '<js expression using P (the player tank) and R (the runtime)>'
//   node tools/p4probe.mjs '({t:Math.round(R.clock),spd:+Math.hypot(P.velocity.x,P.velocity.z).toFixed(2)})'
// Prints one JSON per sample, so a drive reads as a table.
import { chromium } from "playwright-core";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const CHROME = process.env.CHROME_PATH || "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe";
const expr = process.argv[2] ?? "({spd:Math.hypot(P.velocity.x,P.velocity.z)})";
const keys = (process.argv[3] ?? "").split(",").filter(Boolean);
const seconds = Number(process.argv[4] ?? 8);
const hz = Number(process.argv[5] ?? 8);

const profile = mkdtempSync(join(tmpdir(), "p4-"));
const ctx = await chromium.launchPersistentContext(profile, {
  executablePath: CHROME, headless: true, viewport: { width: 1280, height: 720 },
  args: ["--enable-unsafe-swiftshader", "--ignore-gpu-blocklist", "--mute-audio", "--disable-background-timer-throttling"],
});
const page = ctx.pages()[0] ?? (await ctx.newPage());
page.on("pageerror", (e) => console.log("[pageerror]", (e.stack ?? e.message).slice(0, 400)));
await page.goto("http://localhost:5173/", { waitUntil: "domcontentloaded" });

const READY = "!!(window.__tankRally && [...window.__tankRally.runtime.objects.values()].some(o=>(o.tags??[]).includes('tank')))";
let booted = false;
for (let i = 0; i < 90 && !booted; i++) { booted = await page.evaluate(READY).catch(() => false); if (!booted) await new Promise((r) => setTimeout(r, 500)); }
if (!booted) { console.log("never booted"); await ctx.close(); rmSync(profile, { recursive: true, force: true }); process.exit(1); }

// wait for the countdown to release the field
const phase = () => page.evaluate("window.__tankRally.runtime.place.state?.race?.phase ?? null");
for (let i = 0; i < 60; i++) { if ((await phase()) === "racing") break; await new Promise((r) => setTimeout(r, 500)); }

const sample = () => page.evaluate(`(()=>{const R=window.__tankRally.runtime;const P=[...R.objects.values()].find(o=>(o.tags??[]).includes('tank')&&o.controller);return (${expr});})()`);
for (const k of keys) await page.keyboard.down(k);
const t0 = Date.now(), every = Math.max(20, Math.round(1000 / hz));
for (let i = 0; Date.now() - t0 < seconds * 1000; i++) {
  console.log(JSON.stringify(await sample().catch((e) => ({ err: String(e) }))));
  const wait = every - ((Date.now() - t0) % every);
  await new Promise((r) => setTimeout(r, wait));
}
for (const k of keys) await page.keyboard.up(k);
await ctx.close();
rmSync(profile, { recursive: true, force: true });
