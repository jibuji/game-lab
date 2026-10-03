// builtin/three — the three.js re-exports the material scripts use. Re-exported here so the game code
// says `from "builtin/three"` and never names the renderer library directly.
export * from "three";
export { default as THREE } from "three";
