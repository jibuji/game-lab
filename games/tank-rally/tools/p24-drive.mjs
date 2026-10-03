// p24-drive.mjs — the same observer, with the PLAYER actually driving, so a bot lap and a human lap come
// off the same race. The pilot is tools/p24-pilot.js: real key events, a real corner-speed profile at the
// tank's own grip. The number it produces is a driven lap.
//   node tools/p24-drive.mjs <races> <timeout ms>
import { readFileSync, writeFileSync } from "node:fs";
import { resolve, dirname } from "node:path";
import { fileURLToPath } from "node:url";
const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const obs = readFileSync(resolve(ROOT, "tools/p24-observer.js"), "utf8");
const pilot = readFileSync(resolve(ROOT, "tools/p24-pilot.js"), "utf8");
const n = Number(process.argv[2] ?? 1), to = Number(process.argv[3] ?? 900000);
const plan = [
  { do: "eval", js: `eval(${JSON.stringify(pilot)})` },
  { do: "eval", js: `eval(${JSON.stringify(obs)})` },
  { do: "wait", ms: 3000 },
  { do: "eval", js: `JSON.stringify({cfg:window.__P24.cfg(),cols:window.__P24.driverRows()[0]?.length})` },
  { do: "eval", js: `window.__P24P.start()` },
  { do: "eval", js: `window.__P24.wait(${n}, ${to})` },
  { do: "eval", js: `JSON.stringify(window.__P24.summary())` },
  { do: "eval", js: `JSON.stringify(window.__P24P.report())` },
  { do: "eval", js: `JSON.stringify(window.__P24.driverRows())` },
  { do: "shot", name: "p24-drive-flag" },
];
writeFileSync(resolve(ROOT, "tools/sessions/p24-drive.json"), JSON.stringify(plan, null, 1), "utf8");
console.log(`driven session written: ${n} races, timeout ${Math.round(to / 1000)} s`);
