// p23-look.mjs — build a scouting session: stand the tank at a few places, photograph, raycast.
//   node tools/sessions/p23-look.mjs <out.json> <json array of {name,x,z,yaw,picks:[{x,y}]}>
import { writeFileSync, readFileSync } from "node:fs";
const out = process.argv[2] ?? "tools/sessions/p23-look.json";
const plan = JSON.parse(process.argv[3]);
const LOOK = readFileSync(new URL("./p23-look.js", import.meta.url), "utf8");
const PICK = readFileSync(new URL("./p23-pick.js", import.meta.url), "utf8");
const CLOSE = `(() => { const p = window.__tankRally?.runtime?.place?.players?.[0]; if (p?.state?.helpOpen) { dispatchEvent(new KeyboardEvent("keydown", { key: "h" })); dispatchEvent(new KeyboardEvent("keyup", { key: "h" })); } return !!p?.state?.helpOpen; })()`;
const steps = [];
for (const s of plan) {
  steps.push({ do: "eval", js: `(${LOOK})(${JSON.stringify({ x: s.x, z: s.z, look: s.look, yaw: s.yaw })})` });
  steps.push({ do: "wait", ms: s.ms ?? 1200 });
  steps.push({ do: "eval", js: CLOSE });
  steps.push({ do: "wait", ms: 400 });
  steps.push({ do: "shot", name: s.name });
  if (s.picks) steps.push({ do: "eval", js: `(${PICK})(${JSON.stringify(s.picks)})` });
  steps.push({ do: "probe" });
}
writeFileSync(out, JSON.stringify(steps, null, 1), "utf8");
console.log("wrote", out, steps.length, "steps");