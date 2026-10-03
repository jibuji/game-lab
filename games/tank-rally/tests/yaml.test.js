// The YAML parser is the load-bearing piece of the local runtime: every config, data file and scene
// cell is read through it. These cover the constructs the game tree actually uses.
import { describe, test, expect } from "vitest";
import { parseYaml } from "../runtime/loader/yaml-parse.js";

describe("block mappings", () => {
  test("flat pairs", () => {
    expect(parseYaml("a: 1\nb: two\nc: true\nd: null")).toEqual({ a: 1, b: "two", c: true, d: null });
  });

  test("nested by indentation", () => {
    expect(parseYaml("top:\n  mid:\n    leaf: 7\nother: 1")).toEqual({ top: { mid: { leaf: 7 } }, other: 1 });
  });

  test("comments and blank lines are ignored", () => {
    expect(parseYaml("# lead\na: 1  # trailing\n\nb: 2\n")).toEqual({ a: 1, b: 2 });
  });

  test("a hash inside a quoted scalar is not a comment", () => {
    expect(parseYaml('a: "x # y"')).toEqual({ a: "x # y" });
  });
});

describe("sequences", () => {
  test("block sequence of scalars", () => {
    expect(parseYaml("xs:\n  - 1\n  - 2\n  - 3")).toEqual({ xs: [1, 2, 3] });
  });

  test("block sequence at the same indent as its key", () => {
    expect(parseYaml("xs:\n- 1\n- 2")).toEqual({ xs: [1, 2] });
  });

  test("sequence of mappings", () => {
    const v = parseYaml("bots:\n  - { name: A, color: \"#fff\" }\n  - { name: B }");
    expect(v.bots).toEqual([{ name: "A", color: "#fff" }, { name: "B" }]);
  });
});

describe("flow collections", () => {
  test("flow sequence", () => {
    expect(parseYaml("pts: [[0, 40], [0, -60]]")).toEqual({ pts: [[0, 40], [0, -60]] });
  });
  test("flow mapping", () => {
    expect(parseYaml("m: {a: 1, b: [2, 3]}")).toEqual({ m: { a: 1, b: [2, 3] } });
  });
  test("quoted keys and values", () => {
    expect(parseYaml('"barrier-0": {style: hay}')).toEqual({ "barrier-0": { style: "hay" } });
  });
  test("nested flow with braces inside a value", () => {
    expect(parseYaml("m: {pts: {items: [[0, 1, 2]]}}")).toEqual({ m: { pts: { items: [[0, 1, 2]] } } });
  });
});

describe("scalars", () => {
  test("numbers, including floats and negatives", () => {
    expect(parseYaml("a: 1\nb: -2.5\nc: 1e3")).toEqual({ a: 1, b: -2.5, c: 1000 });
  });
  test("unquoted values that are not numbers stay strings", () => {
    expect(parseYaml("a: oklch(0.72 0.19 30)")).toEqual({ a: "oklch(0.72 0.19 30)" });
  });
  test("quoted strings with escapes", () => {
    expect(parseYaml('a: "line\\nbreak"')).toEqual({ a: "line\nbreak" });
  });
  test("empty value is null", () => {
    expect(parseYaml("a:\nb: 1")).toEqual({ a: null, b: 1 });
  });
});

describe("the real data files", () => {
  test("race.yml parses to the referee's tunables", async () => {
    const { readFileSync } = await import("node:fs");
    const txt = readFileSync(new URL("../scripts/lib/data/race.yml", import.meta.url), "utf8");
    const v = parseYaml(txt);
    expect(v.racers).toBe(6);
    expect(v.countdownMs).toBe(4500);
    expect(v.bots.length).toBeGreaterThan(3);
    expect(v.sounds.beep).toMatch(/\.mp3$/);
    expect(v.sounds.beep.startsWith("assets/")).toBe(true);
  });

  test("track.yml carries the circuit", async () => {
    const { readFileSync } = await import("node:fs");
    const txt = readFileSync(new URL("../scripts/lib/data/track.yml", import.meta.url), "utf8");
    const v = parseYaml(txt);
    expect(v.points.length).toBeGreaterThan(4);
    expect(Array.isArray(v.checkpoints)).toBe(true);
    expect(v.startLine).toBeDefined();
    expect(v.width).toBeGreaterThan(0);
  });

  test("world.config.yaml names the camera, player and default place", async () => {
    const { readFileSync } = await import("node:fs");
    const txt = readFileSync(new URL("../world.config.yaml", import.meta.url), "utf8");
    const v = parseYaml(txt);
    expect(v.defaultPlace).toBe("main");
    expect(v.camera).toContain("camera.js#");
    expect(v.player).toContain("player.js#");
    expect(v.ui.render).toBe("scripts/ui.js");
  });
});
