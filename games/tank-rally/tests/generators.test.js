// Every scripted geometry must actually build, with the parameters the game really hands it.
//
// This exists because a geometry script that throws is dropped without a trace: `Renderer.buildScripted`
// catches, logs and returns, so the object keeps an empty mesh and simply is not there. Both grandstands
// disappeared that way for a whole build round and nothing said so. A test that runs the real placements
// through the real BuildCtx turns that silence into a failure.
//
// The scene cells carry the parameters, so this exercises the generators exactly as the game calls them
// rather than against invented ones.

import { describe, it, expect } from "vitest";
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { parseScene } from "../runtime/loader/tree.js";

// renderer.js reaches three's WebGPU build directly ("three" is aliased to it in vite.config.js, and
// "three/tsl" resolves to the same file), and that build reads `self` at module scope. Node has no
// `self`; a browser does. Define it before the import rather than after, which is why these two are
// dynamic.
if (typeof globalThis.self === "undefined") globalThis.self = globalThis;
const { BuildCtx } = await import("../runtime/engine/renderer.js");
const { makeNoiseKit } = await import("../runtime/engine/world.js");
const { scatterNodes } = await import("../runtime/engine/scatter.js");

const CELL_DIR = fileURLToPath(new URL("../places/main/cells/", import.meta.url));

// The renderer surface a BuildCtx reaches for: the terrain's own answer for "how high is the ground here",
// and the noise kit. Everything else the generators need they get from the BuildCtx itself.
const stubRenderer = { runtime: { terrainHeightAt: () => 0 }, noiseKit: makeNoiseKit(1) };

function scriptedPlacements() {
  const out = [];
  for (const file of readdirSync(CELL_DIR).filter((f) => f.endsWith(".scene"))) {
    const cell = parseScene(readFileSync(join(CELL_DIR, file), "utf8"), file);
    for (const obj of Object.values(cell.objects)) {
      if (obj?.primitive?.kind === "scripted" && obj.primitive.script) {
        out.push({ file, id: obj.id, script: obj.primitive.script, params: obj.primitive.params ?? {} });
      }
    }
  }
  return out;
}

const placements = scriptedPlacements();

describe("every scripted geometry in the scene builds", () => {
  it("the scene cells really do carry scripted placements", () => {
    expect(placements.length).toBeGreaterThan(20);
  });

  for (const p of placements) {
    it(`${p.script} builds for ${p.id} (${p.file})`, async () => {
      const mod = await import(/* @vite-ignore */ "/" + p.script);
      const fn = mod.geometry ?? mod.default;
      expect(typeof fn, `${p.script} exports no geometry()`).toBe("function");
      const ctx = new BuildCtx(stubRenderer, p.params, 0);
      expect(() => fn(ctx), `${p.script} threw on ${p.id}`).not.toThrow();
      expect(ctx.indices.length, `${p.script} produced no triangles for ${p.id}`).toBeGreaterThan(0);
      // toGeometry() is where a bad group range or a missing material index would show up, and it is the
      // step that used to hand three.js a material *name* where it wanted an index.
      const geo = ctx.toGeometry();
      expect(geo.getAttribute("position").count).toBeGreaterThan(0);
      // A vertex that is not finite produces a bounding sphere of NaN, and three.js then refuses to
      // frustum-cull the whole mesh — it silently stops being drawn, with only a console warning. That
      // warning is easy to miss and impossible to notice in a screenshot, so it is an assertion here.
      const pos = geo.getAttribute("position").array;
      let bad = 0;
      for (let i = 0; i < pos.length; i++) if (!Number.isFinite(pos[i])) bad++;
      expect(bad, `${p.script} emitted ${bad} non-finite vertex value(s) for ${p.id}`).toBe(0);
      for (const g of geo.groups) {
        expect(Number.isInteger(g.materialIndex), `${p.script} emitted a non-integer group index`).toBe(true);
        expect(g.materialIndex).toBeGreaterThanOrEqual(0);
        expect(g.materialIndex).toBeLessThan(Math.max(1, geo.groups.length));
      }
    });
  }
});

// The per-plant attribute names are the engine surface a material script reads through ctx.scatter
// (grass-look.js names groundTint, position, heightFraction; random is spare). Rename one here without
// renaming the geometry attributes in scatter.js and the meadow quietly falls back to flat colour.
describe("scatterNodes", () => {
  it("exposes the per-plant facts by the names the material scripts read", () => {
    const nodes = scatterNodes();
    expect(Object.keys(nodes).sort()).toEqual(["groundTint", "heightFraction", "position", "random"]);
  });
});