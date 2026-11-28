import fs from "node:fs";
import os from "node:os";
import { join } from "node:path";

const segment = (pattern) => new RegExp("^" + pattern.split("*").map((s) => s.replace(/[.+?^${}()|[\]\\]/g, "\\$&")).join(".*") + "$");
const versionKey = (file) => (file.match(/\d+(?:\.\d+)*/g) ?? []).slice(0, 3).map(Number);
const byVersion = (a, b) => {
  const va = versionKey(a), vb = versionKey(b);
  for (let i = 0; i < 3; i++) { const d = (vb[i] ?? 0) - (va[i] ?? 0); if (d) return d; }
  return 0;
};
const newest = (pattern) => {
  let paths = [pattern[0]];
  for (const seg of pattern.slice(1)) {
    paths = paths.flatMap((dir) => {
      if (!fs.existsSync(dir) || !fs.statSync(dir).isDirectory()) return [];
      return fs.readdirSync(dir).filter((name) => seg.includes("*") ? segment(seg).test(name) : name === seg).map((name) => join(dir, name));
    });
  }
  return paths.filter((file) => fs.existsSync(file)).sort(byVersion)[0];
};

const home = () => os.homedir();
const chromium = [join(home(), "AppData", "Local", "ms-playwright"), "chromium-*", "chrome-win*", "chrome.exe"];
const SHELL_PATTERNS = [
  [join(home(), "AppData", "Local", "ms-playwright"), "chromium_headless_shell-*", "chrome-headless-shell-win64", "chrome-headless-shell.exe"],
  [join(home(), ".cache", "puppeteer"), "chrome-headless-shell", "*", "chrome-headless-shell-win64", "chrome-headless-shell.exe"],
  chromium,
];
const CHROMIUM_PATTERNS = [
  chromium,
  [join(home(), ".cache", "puppeteer"), "chrome", "*", "chrome-win64", "chrome.exe"],
];

const lookup = (patterns) => {
  if (process.env.CHROME_BIN) return process.env.CHROME_BIN;
  for (const pattern of patterns) {
    const found = newest(pattern);
    if (found) return found;
  }
  throw new Error("no headless Chromium found; set CHROME_BIN");
};

/** A pinned build number stops working when the package updates, so the lookup
 *  is by pattern. */
export const findChrome = () => lookup(SHELL_PATTERNS);
export const findChromium = () => lookup(CHROMIUM_PATTERNS);
