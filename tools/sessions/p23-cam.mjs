// p23-cam.mjs — build a scouting session from a list of free-camera viewpoints.
//   node tools/sessions/p23-cam.mjs <out.json> <json array of {name, from:[x,y,z], to:[x,y,z], picks}>
import { writeFileSync, readFileSync } from "node:fs";
const out = process.argv[2] ?? "tools/sessions/p23-cam.json";
const plan = JSON.parse(process.argv[3]);
const CAM = readFileSync(new URL("./p23-cam.js", import.meta.url), "utf8");
const PICK = readFileSync(new URL("./p23-pick.js", import.meta.url), "utf8");
const OFF = `(() => { window.__camOff = false; return "cam off"; })()`;
const steps = [];
for (const s of plan) {
  steps.push({ do: "eval", js: `(${OFF})` });
  steps.push({ do: "eval", js: `(${CAM})(${JSON.stringify({ from: s.from, to: s.to, at: s.at })})` });
  steps.push({ do: "wait", ms: s.ms ?? 1200 });
  steps.push({ do: "shot", name: s.name });
  if (s.picks) steps.push({ do: "eval", js: `(${PICK})(${JSON.stringify(s.picks)})` });
}
steps.push({ do: "eval", js: `(${OFF})` });
writeFileSync(out, JSON.stringify(steps, null, 1), "utf8");
console.log("wrote", out, steps.length, "steps");