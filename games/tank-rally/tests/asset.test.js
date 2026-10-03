// The media base URL. Nothing under assets/ is committed, so this is the one
// function that decides where a clip or a texture is actually fetched from — and
// therefore the one thing worth a test: get it wrong and every sound is silent
// and every texture is flat, with no error anywhere to say so.
import { describe, test, expect } from "vitest";
import { ASSET_BASE, assetUrl } from "../runtime/loader/asset.js";

describe("asset urls", () => {
  test("defaults to the game-lab prefix on OSS", () => {
    expect(ASSET_BASE).toBe("https://pub-static1.oss-cn-qingdao.aliyuncs.com/game-lab/tank-rally/");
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
