// p24-race.mjs — generate a play.mjs session that observes whole races in the running game.
//   node tools/p24-race.mjs 3 900000  > tools/sessions/p24.json
// args: <races to wait for> <timeout ms>
import { readFileSync, writeFileSync } from "node:fs";
import { resolve, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const n = Number(process.argv[2] ?? 3), to = Number(process.argv[3] ?? 900000);
const obs = readFileSync(resolve(ROOT, "tools/p24-observer.js"), "utf8");

const plan = [
  { do: "eval", js: `eval(${JSON.stringify(obs)})` },
  { do: "wait", ms: 3000 },
  { do: "eval", js: `JSON.stringify({cfg:window.__P24.cfg(), cols:window.__P24.driverRows()[0]?.length, rows:window.__P24.driverRows().length})` },
  { do: "eval", js: `window.__P24.wait(${n}, ${to})` },
  { do: "eval", js: `JSON.stringify(window.__P24.summary())` },
  { do: "eval", js: `(()=>{const b=window.__P24.breakdown();return JSON.stringify({field:b.field,lim:b.fieldLimiterShare})})()` },
  { do: "eval", js: `JSON.stringify(window.__P24.driverRows())` },
  { do: "shot", name: "p24-flag" },
];
writeFileSync(resolve(ROOT, "tools/sessions/p24.json"), JSON.stringify(plan, null, 1), "utf8");
console.log(`session written: ${n} races, timeout ${Math.round(to / 1000)} s`);
