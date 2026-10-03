/**
 * Loads user-level Windows environment variables into process.env.
 *
 * The DSH process is usually started before the user's API keys are exported, so
 * `process.env` is missing them even though they exist at HKCU\Environment.
 */
import { execFileSync } from "node:child_process";

let cached = null;

export function loadUserEnv() {
  if (cached) return cached;
  const merged = {};
  try {
    const out = execFileSync("reg", ["query", "HKCU\\Environment"], {
      encoding: "utf8",
      windowsHide: true,
    });
    const re = /^\s*([A-Za-z_][A-Za-z0-9_]*)\s+REG_(?:SZ|EXPAND_SZ)\s+(.*)$/gm;
    let m;
    while ((m = re.exec(out))) merged[m[1]] = m[2].trim();
  } catch {
    /* registry unavailable; fall back to process env only */
  }
  cached = { ...merged, ...process.env };
  return cached;
}

export function userEnv(name) {
  const env = loadUserEnv();
  return env[name] || process.env[name] || "";
}

loadUserEnv();
