// The media base URL. Nothing under assets/ is committed, so this is the one
// function that decides where an optional clip or texture override is fetched
// from — and therefore the one thing worth a test: get it wrong and every
// dropped-in file 404s, with no error anywhere to say so. The soundtrack and
// the terrain grains themselves need no files: they are synthesised at runtime
// (runtime/builtins/audio.js, builtin/texture.js recipes).
import { describe, test, expect } from "vitest";
import { ASSET_BASE, assetUrl } from "../runtime/loader/asset.js";

describe("asset urls", () => {
  test("defaults to the hub's same-origin R2 route", () => {
    expect(ASSET_BASE).toBe("/assets/tank-rally/");
  });

  test("a tree path becomes an absolute url", () => {
    expect(assetUrl("assets/ui/scope.png")).toBe(
      `${ASSET_BASE}assets/ui/scope.png`,
    );
    expect(assetUrl("assets/audio/sfx-tank-cannon-fire.mp3")).toBe(
      `${ASSET_BASE}assets/audio/sfx-tank-cannon-fire.mp3`,
    );
  });

  test("a leading slash does not produce a double slash", () => {
    expect(assetUrl("/assets/ui/scope.png")).toBe(assetUrl("assets/ui/scope.png"));
  });

  test("the path keeps its shape — no encoding, no traversal surprise", () => {
    // The tree names these paths in yaml; assetUrl must not reinterpret them.
    expect(assetUrl("assets/textures/road-lines-2x.png")).toBe(
      `${ASSET_BASE}assets/textures/road-lines-2x.png`,
    );
  });
});
