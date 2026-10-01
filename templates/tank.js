// A racing tank (scripts/tank.js drives it; a bot adds scripts/bot-drive.js). Spawn:
// spawn({ template: "templates/tank.js#tank", feetPosition, rotation, state: { racerName, color, bot } })
export const tank = {
  tags: ["tank", "racer"],
  physics: { body: "dynamic", mass: 2500, centerOfMass: [0, 0.5, 0], friction: 0.3, restitution: 0.1, linearDamping: 0.02, angularDamping: 0.8 },
  primitive: { kind: "scripted", script: "scripts/gen/tank.js", params: { part: "hull", color: "#d9442b" } },
  material: { pbr: true },
  behavior: ["scripts/tank.js"],
  interpolation: { teleportThreshold: 4 },
  audio: { clip: "assets/audio/sfx-heavy-tank-diesel-engine-running-with-steel-track-clatter-loop.mp3", loop: true, gain: 0.32, pitch: 0.72, spatial: true, maxDistance: 70 },
  state: { speed: 0, turbo: 1, item: null, stunUntil: 0, shieldUntil: 0, boostUntil: 0, frozen: false },
  children: [
    { id: "treads", feetPosition: { x: 0, y: 0, z: 0 }, primitive: { kind: "scripted", script: "scripts/gen/tank.js", params: { part: "treads" } }, material: { kind: "scripted", script: "scripts/material-tread.js", params: { rateL: 0, rateR: 0, offL: 0, offR: 0 } } },
    { id: "barrel", feetPosition: { x: 0, y: 1.47, z: -1.35 }, primitive: { kind: "scripted", script: "scripts/gen/tank.js", params: { part: "barrel" } }, material: { pbr: true } },
    { id: "exhaust", feetPosition: { x: 0.45, y: 0.68, z: 2.8 } },
    { id: "dust", feetPosition: { x: 0, y: -0.25, z: 2.4 } },
    { id: "numR", feetPosition: { x: 1.57, y: 1.35, z: 0.15 }, rotation: { yaw: -90 }, state: { number: 1 },
      vector: "<svg viewBox='0 0 100 100' width='0.58m'><circle cx='50' cy='50' r='44' fill='#f4efe2' stroke='#15171a' stroke-width='7'/><text x='50' y='69' font-size='56' font-family='display' text-anchor='middle' fill='#15171a'>{{ state.number }}</text></svg>" },
    { id: "numL", feetPosition: { x: -1.57, y: 1.35, z: 0.15 }, rotation: { yaw: 90 }, state: { number: 1 },
      vector: "<svg viewBox='0 0 100 100' width='0.58m'><circle cx='50' cy='50' r='44' fill='#f4efe2' stroke='#15171a' stroke-width='7'/><text x='50' y='69' font-size='56' font-family='display' text-anchor='middle' fill='#15171a'>{{ state.number }}</text></svg>" },
  ],
};
