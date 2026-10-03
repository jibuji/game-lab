// p24-smoke.mjs — a short run that only proves the observer and the driver telemetry are alive.
import { readFileSync, writeFileSync } from "node:fs";
import { resolve, dirname } from "node:path";
import { fileURLToPath } from "node:url";
const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const obs = readFileSync(resolve(ROOT, "tools/p24-observer.js"), "utf8");
const plan = [
  { do: "eval", js: `eval(${JSON.stringify(obs)})` },
  { do: "wait", ms: 45000 },
  { do: "eval", js: `(()=>{const b=window.__P24.breakdown();return {races:window.__P24.races.length,rows:window.__P24.driverRows().length,bots:b.bots.map(x=>({id:x.id,laps:x.laps,best:x.bestSec})),lim:b.fieldLimiterShare}})()` },
  { do: "shot", name: "p24-smoke" },
];
writeFileSync(resolve(ROOT, "tools/sessions/p24-smoke.json"), JSON.stringify(plan, null, 1), "utf8");
console.log("smoke session written");
