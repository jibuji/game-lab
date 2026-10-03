// the fixed board camera: the rig authors the whole pose (scripts/camera.js)
export const camera = {
  behavior: ["scripts/camera.js"],
  kind: "custom",
  orientation: { source: "script" },
  pointerLock: false,
  fov: 34,
  state: {},
};
