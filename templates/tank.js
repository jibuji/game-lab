// A racing tank (scripts/tank.js drives it; a bot adds scripts/bot-drive.js). Spawn:
// spawn({ template: "templates/tank.js#tank", feetPosition, rotation, state: { racerName, color, bot } })
export const tank = {
  tags: ["tank", "racer"],
  physics: { body: "dynamic", mass: 2500, centerOfMass: [0, 0.5, 0], friction: 0.3, restitution: 0.1, linearDamping: 0.02, angularDamping: 0.8,
    // Hull vs hull (runtime/builtins/physics.js shove): a spring on the overlap and a dashpot on the closing
    // speed, both capped so six tanks leaning on each other on a 20 m road shove and settle instead of
    // firing one of them off the map. 11 kN on 2500 kg is 4.4 m/s^2; doubled for an immovable partner (a bot),
    // so a ram shoves the tank at most 8.8 m/s^2 — a couple of metres a second over a clip, never a launch.
    shove: { k: 120000, c: 12000, cap: 11000 } },
  primitive: { kind: "scripted", script: "scripts/gen/tank.js", params: { part: "hull", color: "#d9442b" } },
  material: { pbr: true },
  behavior: ["scripts/tank.js"],
  interpolation: { teleportThreshold: 4 },
  audio: { clip: "assets/audio/sfx-heavy-tank-diesel-engine-running-with-steel-track-clatter-loop.mp3", loop: true, gain: 0.32, pitch: 0.72, spatial: true, maxDistance: 70 },
  state: { speed: 0, turbo: 1, item: null, stunUntil: 0, shieldUntil: 0, boostUntil: 0, frozen: false },
  children: [
    { id: "treads", feetPosition: { x: 0, y: 0, z: 0 }, primitive: { kind: "scripted", script: "scripts/gen/tank.js", params: { part: "treads" } }, material: { kind: "scripted", script: "scripts/material-tread.js", params: { rateL: 0, rateR: 0, offL: 0, offR: 0 } } },
    // The drum is a child of its own so the gun can traverse: scripts/tank.js carries it round to whatever
    // the tank is aiming at. The barrel is its SIBLING, not its child, because the renderer gives a child
    // its position from the parent chain but takes its orientation from its own rotation alone; nesting it
    // would leave the barrel pointing where the hull points however far the drum swung.
    { id: "turret", feetPosition: { x: 0, y: 0, z: 0 }, primitive: { kind: "scripted", script: "scripts/gen/tank.js", params: { part: "turret", color: "#d9442b" } }, material: { pbr: true } },
    { id: "barrel", feetPosition: { x: 0, y: 1.47, z: -1.35 }, primitive: { kind: "scripted", script: "scripts/gen/tank.js", params: { part: "barrel" } }, material: { pbr: true } },
    { id: "exhaust", feetPosition: { x: 0.45, y: 0.68, z: 2.8 } },
    { id: "dust", feetPosition: { x: 0, y: -0.25, z: 2.4 } },
    { id: "numR", feetPosition: { x: 1.57, y: 1.35, z: 0.15 }, rotation: { yaw: -90 }, state: { number: 1 },
      vector: "<svg viewBox='0 0 100 100' width='0.58m'><circle cx='50' cy='50' r='44' fill='#f4efe2' stroke='#15171a' stroke-width='7'/><text x='50' y='69' font-size='56' font-family='display' text-anchor='middle' fill='#15171a'>{{ state.number }}</text></svg>" },
    { id: "numL", feetPosition: { x: -1.57, y: 1.35, z: 0.15 }, rotation: { yaw: 90 }, state: { number: 1 },
      vector: "<svg viewBox='0 0 100 100' width='0.58m'><circle cx='50' cy='50' r='44' fill='#f4efe2' stroke='#15171a' stroke-width='7'/><text x='50' y='69' font-size='56' font-family='display' text-anchor='middle' fill='#15171a'>{{ state.number }}</text></svg>" },
  ],
};
