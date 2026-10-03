// p23-hud.mjs — build a session that photographs and measures the left HUD stack at four viewports.
//   node tools/sessions/p23-hud.mjs <out.json> <outDirName>
import { writeFileSync, readFileSync } from "node:fs";
const out = process.argv[2] ?? "tools/sessions/p23-hud.json";
const dir = process.argv[3] ?? "hud";
const MEASURE = readFileSync(new URL("./p23-hud.js", import.meta.url), "utf8");
const PILOT = readFileSync(new URL("./p23-pilot.js", import.meta.url), "utf8");
const CLOSE = `(() => { const p = window.__tankRally?.runtime?.place?.players?.[0]; if (p?.state?.helpOpen) { dispatchEvent(new KeyboardEvent("keydown", { key: "h" })); dispatchEvent(new KeyboardEvent("keyup", { key: "h" })); } return !!p?.state?.helpOpen; })()`;
const VIEWS = [["1920x1080", 1920, 1080], ["1280x720", 1280, 720], ["1024x640", 1024, 640], ["390x844", 390, 844]];
const steps = [{ do: "eval", js: PILOT }, { do: "wait", ms: 7000 }];
for (const [name, width, height] of VIEWS) {
  steps.push({ do: "viewport", width, height });
  steps.push({ do: "wait", ms: 1400 });
  steps.push({ do: "eval", js: CLOSE });
  steps.push({ do: "wait", ms: 500 });
  steps.push({ do: "eval", js: MEASURE });
  steps.push({ do: "shot", name: `${dir}/${name}-hud` });
}
writeFileSync(out, JSON.stringify(steps, null, 1), "utf8");
console.log("wrote", out, steps.length, "steps");