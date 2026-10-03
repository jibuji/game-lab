// p23-session.mjs — builds a play.mjs session that installs the autopilot and photographs the run.
//   node tools/sessions/p23-session.mjs <out.json> <shotMs:shotName,...> [picks]
// A pick step is a grid of screen points; the picker reports the object under each.
import { writeFileSync } from "node:fs";
import { readFileSync } from "node:fs";

const out = process.argv[2] ?? "tools/sessions/p23.json";
const shots = (process.argv[3] ?? "20000:near").split(",").map((s) => { const [ms, name] = s.split(":"); return { ms: +ms, name }; });
const pick = process.argv[4] ? JSON.parse(process.argv[4]) : null;
const PILOT = readFileSync(new URL("./p23-pilot.js", import.meta.url), "utf8");
const PICK = readFileSync(new URL("./p23-pick.js", import.meta.url), "utf8");

const steps = [{ do: "eval", js: PILOT }];
let t = 1500;
for (const s of shots) {
  const d = s.ms - t;
  if (d > 0) steps.push({ do: "wait", ms: d });
  steps.push({ do: "shot", name: s.name });
  steps.push({ do: "probe" });
  if (pick) steps.push({ do: "eval", js: `(${PICK})(${JSON.stringify(pick)})` });
  t = s.ms;
}
writeFileSync(out, JSON.stringify(steps, null, 1), "utf8");
console.log("wrote", out, steps.length, "steps");