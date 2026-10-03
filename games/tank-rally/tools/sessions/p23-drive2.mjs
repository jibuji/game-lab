// p23-drive2.mjs — the drive-past.
//
// The tank is put on the racing line at the entry to the north-east sweep, aimed north-west across the
// outside of the corner, and is then DRIVEN with real held keys through the harness's own input path. It
// has to cross the ground bridge-nesweep's outer pier used to stand on — (41.8, -162.4), 17 m off the
// centreline — and keep rolling. Photographed once a second, with the race table probed at each step.
//
// The run is deliberately short. A human more than 20 m off the centreline for 4 s is set back on the
// circuit by the referee, and that is the point: the pier used to sit INSIDE that 20 m, so a tank that
// ran wide reached it while the referee still thought it was on the road, and stopped dead against it.
import { writeFileSync, readFileSync } from "node:fs";
const out = process.argv[2] ?? "tools/sessions/p23-drive.json";
const LOOK = readFileSync(new URL("./p23-look.js", import.meta.url), "utf8");
const CLOSE = `(() => { const p = window.__tankRally?.runtime?.place?.players?.[0]; if (p?.state?.helpOpen) { dispatchEvent(new KeyboardEvent("keydown", { key: "h" })); dispatchEvent(new KeyboardEvent("keyup", { key: "h" })); } return !!p?.state?.helpOpen; })()`;
const start = { x: 52, z: -149, yaw: 38.7 };
const steps = [
  { do: "wait", ms: 4500 },
  { do: "eval", js: CLOSE },
  { do: "eval", js: `(${LOOK})(${JSON.stringify(start)})` },
  { do: "shot", name: "past-0-on-the-line" },
  { do: "hold", key: "w", ms: 900 },
  { do: "shot", name: "past-1" }, { do: "probe" },
  { do: "hold", key: "w", ms: 900 },
  { do: "shot", name: "past-2" }, { do: "probe" },
  { do: "hold", key: "w", ms: 900 },
  { do: "shot", name: "past-3" }, { do: "probe" },
  { do: "hold", key: "w", ms: 900 },
  { do: "shot", name: "past-4" }, { do: "probe" },
  { do: "hold", key: "w", ms: 1200 },
  { do: "shot", name: "past-5" }, { do: "probe" },
];
writeFileSync(out, JSON.stringify(steps, null, 1), "utf8");
console.log("wrote", out, steps.length, "steps");