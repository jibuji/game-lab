// tc5-arrows.mjs — definitive arrow-key verdict: hold each key, read window.__tankRally.input.axes.
//   node tools/sessions/tc5-arrows.mjs
import { chromium } from "playwright-core";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..", "..");
const CHROME = process.env.CHROME_PATH || "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe";
const DIR = resolve(ROOT, ".shots", "tc5");
mkdirSync(DIR, { recursive: true });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const log = (...a) => console.log(...a);

const AX = `(() => { const g = window.__tankRally; return { axes: { ...g.input.axes }, keys: [...g.input.keys] }; })()`;

const profile = mkdtempSync(join(tmpdir(), "tank-rally-tc5-"));
const context = await chromium.launchPersistentContext(profile, {
  executablePath: CHROME, headless: true, viewport: { width: 1280, height: 720 },
  args: ["--enable-unsafe-swiftshader", "--ignore-gpu-blocklist", "--autoplay-policy=no-user-gesture-required", "--mute-audio"],
});
const page = context.pages()[0] ?? (await context.newPage());
await page.goto("http://localhost:5173/", { waitUntil: "domcontentloaded" });
for (let i = 0; i < 120; i++) { if (await page.evaluate(() => !!window.__tankRally?.input).catch(() => false)) break; await sleep(1000); }
await sleep(1000);
await page.keyboard.press("h"); await sleep(300); // close help

const out = [];
const probe = async (key) => {
  await page.keyboard.down(key); await sleep(300);
  const r = await page.evaluate(AX);
  out.push(`${key}: axes=${JSON.stringify(r.axes)} keys=[${r.keys}]`);
  log(`${key}: axes=${JSON.stringify(r.axes)} keys=[${r.keys}]`);
  await page.keyboard.up(key); await sleep(200);
};
for (const k of ["w", "s", "a", "d", "ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight"]) await probe(k);

writeFileSync(join(DIR, "axes.json"), JSON.stringify(out, null, 1));
await context.close();
try { rmSync(profile, { recursive: true, force: true }); } catch { }
log("done");
