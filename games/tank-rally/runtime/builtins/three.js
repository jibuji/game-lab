// builtin/three — the three.js re-exports the material scripts use. Re-exported here so the game code
// says `from "builtin/three"` and never names the renderer library directly.
//
// No `default` re-export: the main three build has none, and the line used to make this whole module
// fail to link (SyntaxError) the moment anything imported it — silently, because nothing did.
export * from "three";
