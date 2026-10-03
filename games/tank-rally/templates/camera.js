// Tank Rally's chase camera rig (scripts/chase-camera.js): low, behind, slightly down.
export const camera = {
  behavior: ["scripts/chase-camera.js"],
  kind: "custom",
  fov: 70,
  clip: { near: 0.2, far: 400 }, // 2026-09-30 phone budget: the haze (config fog far 380) closes before this edge; fewer terrain chunks drawn
  pointerLock: false, // 2026-09-30 buji: a free cursor to click-aim the cannon
  state: {},
};
