// p8-tour.mjs — the four places the piece has to be judged at, placed deterministically.
//
// The autopilot bot is a bad driver: it wedges itself on scenery at 3-5 km/h, so "drive a lap and hope"
// produces frames of a tank nosing into a hedge. These are fixed viewpoints instead — put the hull at a
// known point facing down the road, let the rig settle, photograph.
//
// yaw is chosen so the hull faces (fx, fz): the rig puts the eye at feet + (sin yaw, cos yaw) * dist, so
// facing means (sin yaw, cos yaw) = -(fx, fz).
const PLACE = (x, z, fx, fz) => `(() => {
  const g = window.__tankRally, R = g.renderer;
  const t = [...R.runtime.objects.values()].find((o) => o.controller);
  if (!t) return "no controlled hull";
  const L = Math.hypot(${fx}, ${fz}) || 1;
  const yaw = Math.atan2(-(${fx}) / L, -(${fz}) / L) * 180 / Math.PI;
  t.feetPosition = { x: ${x}, y: 0, z: ${z} };
  t.velocity = { x: 0, y: 0, z: 0 };
  t.rotation = { ...t.rotation, yaw };
  t.autoDrive = false;
  return { at: [${x}, ${z}], yaw: +yaw.toFixed(0) };
})()`;

const WALK = (ms) => ({ do: "wait", ms });

const out = [
  { do: "tap", key: "h" },            // the card opens on load and dims every frame behind it
  { do: "wait", ms: 600 },

  // the start/finish straight, between the two grandstands, heading for the gantry
  { do: "eval", js: PLACE(0, 35, 0, -1) }, WALK(2500), { do: "shot", name: "tour-1-start-finish" },
  { do: "hold", key: "w", ms: 2500 }, WALK(600), { do: "shot", name: "tour-1b-start-moving" },

  // the grandstand itself, alongside the straight
  { do: "eval", js: PLACE(-4, 30, 0, -1) }, WALK(2500), { do: "shot", name: "tour-2-grandstand" },

  // the gully shortcut, at its mouth on the east side
  { do: "eval", js: PLACE(163, -12, -7, 65) }, WALK(3000), { do: "shot", name: "tour-3-gully" },

  // the town: town-row-s runs x 12..95 at z 162..187, and the circuit passes [-30,175] -> [40,205] right
  // beside it, so stand on that segment looking along it. Shot quickly: a teleported hull trips the
  // referee's rescue rule and the BACK ON TRACK banner lands over the frame within about a second.
  { do: "eval", js: PLACE(6, 180, 34, 25) }, WALK(500), { do: "shot", name: "tour-4-town" },
  { do: "eval", js: PLACE(30, 193, 34, 25) }, WALK(500), { do: "shot", name: "tour-4b-town" },

  // and a wide open look back down the long straight, for the sky and the horizon
  { do: "eval", js: PLACE(0, -40, 0, -1) }, WALK(2500), { do: "shot", name: "tour-5-horizon" },

  // the money shot for the sightline: off the tarmac on the east side and steered into the lane hedge at
  // speed, which is the case the reference never lets happen and this piece exists to stop
  { do: "eval", js: PLACE(9.0, 20, 0, -1) },
  { do: "hold", key: "w", ms: 1800 },
  { do: "hold", key: "d", ms: 900 }, WALK(300), { do: "shot", name: "tour-6-into-the-hedge" },
  { do: "hold", key: "w", ms: 1200 }, WALK(300), { do: "shot", name: "tour-6b-into-the-hedge" },
];
console.log(JSON.stringify(out, null, 2));