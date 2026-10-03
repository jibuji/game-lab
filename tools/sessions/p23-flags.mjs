// p23-flags.mjs — verify the two on-screen race flags the critic could not see: the rescue prompt and
// the wrong-way flag. Both are fired by holding the tank in a state for a moment and photographing
// immediately afterwards.
import { writeFileSync, readFileSync } from "node:fs";
const out = process.argv[2] ?? "tools/sessions/p23-flags.json";
const LOOK = readFileSync(new URL("./p23-look.js", import.meta.url), "utf8");
const CLOSE = `(() => { const p = window.__tankRally?.runtime?.place?.players?.[0]; if (p?.state?.helpOpen) { dispatchEvent(new KeyboardEvent("keydown", { key: "h" })); dispatchEvent(new KeyboardEvent("keyup", { key: "h" })); } return !!p?.state?.helpOpen; })()`;
const READ = `(() => { const s = (window.__tankRally.runtime.place.state.race?.standings ?? []).find((x) => x.id === window.__tankRally.runtime.place.players?.[0]?.state?.tankId) ?? window.__tankRally.runtime.place.state.race?.standings?.[0]; const banners = [...document.querySelectorAll("#rh .centre > *")].map((e) => (e.textContent || "").replace(/\\s+/g, " ").trim()).filter(Boolean); return { rescuedAt: s?.rescuedAt ?? null, rescues: s?.id, wrongWay: !!s?.wrongWay, banners }; })()`;
const steps = [
  { do: "wait", ms: 4500 },
  { do: "eval", js: CLOSE },
  // 1. the wrong-way flag: on the main straight, pointing back down the track, under throttle
  { do: "eval", js: `(${LOOK})(${JSON.stringify({ x: 0, z: -20, yaw: 120 })})` },
  { do: "hold", key: "w", ms: 1600 },
  { do: "shot", name: "flag-1-wrong-way" },
  { do: "eval", js: READ },
  { do: "hold", key: "w", ms: 900 },
  { do: "shot", name: "flag-2-wrong-way-still" },
  { do: "eval", js: READ },
  // 2. the rescue prompt: parked well off the centreline, where the referee has to set it back
  { do: "eval", js: `(${LOOK})(${JSON.stringify({ x: 0, z: -20, yaw: 0 })})` },
  { do: "eval", js: `(() => { const me = [...window.__tankRally.runtime.objects.values()].find((o) => o.controller); me.feetPosition.x = 46; me.feetPosition.z = -150; me.feetPosition.y = window.__tankRally.runtime.terrainHeightAt(46, -150); me.velocity.x = 0; me.velocity.z = 0; return "parked off the road"; })()` },
  { do: "wait", ms: 3200 },
  { do: "hold", key: "w", ms: 1400 },
  { do: "wait", ms: 500 },
  { do: "shot", name: "flag-3-just-before-the-rescue" },
  { do: "wait", ms: 1400 },
  { do: "shot", name: "flag-4-rescue" },
  { do: "eval", js: READ },
];
writeFileSync(out, JSON.stringify(steps, null, 1), "utf8");
console.log("wrote", out, steps.length, "steps");