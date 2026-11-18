import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";

const script = fileURLToPath(new URL("./parity-diff.mjs", import.meta.url));
const hero = (id) => ({
  id,
  kills: 0,
  deaths: 0,
  assists: 0,
  level: 1,
  gold: 300,
  hp: 4000,
  alive: true,
  pos: [id, id],
  items: ["boots", null, null, null, null, null],
});
const tower = () => ({ id: 20, kind: "tower", hp: 1000, maxHp: 1000 });
const row = () => ({
  tick: 30,
  over: false,
  winner: null,
  wave: 0,
  heroes: [hero(1), hero(2)],
  units: [tower()],
  minions: [{ t: 0, mt: "melee", lane: "mid", x: 1, y: 2 }],
});

function diff(original, port, extraArgs = []) {
  const dir = mkdtempSync(join(tmpdir(), "xingyun-parity-"));
  try {
    const originalFile = join(dir, "original.jsonl");
    const portFile = join(dir, "port.jsonl");
    writeFileSync(originalFile, JSON.stringify(original) + "\n");
    writeFileSync(portFile, JSON.stringify(port) + "\n");
    return spawnSync(process.execPath, [script, "--original", originalFile, "--port", portFile, ...extraArgs], { encoding: "utf8" });
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

const divergentPort = () => {
  const port = row();
  port.heroes[0].hp = 1;
  return port;
};

test("identical trajectories pass", () => {
  const result = diff(row(), row());
  assert.equal(result.status, 0, result.stdout + result.stderr);
});

test("numeric deviations beyond tolerance fail", () => {
  const port = row();
  port.heroes[0].hp = 1;
  const result = diff(row(), port);
  assert.equal(result.status, 1, result.stdout + result.stderr);
});

test("minion position deviations fail", () => {
  const port = row();
  port.minions[0].x = 100;
  port.minions[0].y = 100;
  const result = diff(row(), port);
  assert.equal(result.status, 1, result.stdout + result.stderr);
});

test("entities missing from the port fail", () => {
  const missingHero = row();
  missingHero.heroes.pop();
  assert.equal(diff(row(), missingHero).status, 1);
  const missingUnit = row();
  missingUnit.units = [];
  assert.equal(diff(row(), missingUnit).status, 1);
});

test("item ids are compared exactly", () => {
  const original = row();
  original.heroes[0].items[1] = "starweave_cloak";
  const port = row();
  port.heroes[0].items[1] = "undying_heart";
  const result = diff(original, port);
  assert.equal(result.status, 1, result.stdout + result.stderr);
});

test("legacy numeric item counts remain comparable", () => {
  const original = row();
  const port = row();
  for (const trajectory of [original, port]) {
    for (const h of trajectory.heroes) h.items = h.items.length;
  }
  const result = diff(original, port);
  assert.equal(result.status, 0, result.stdout + result.stderr);
});

test("registered label turns divergence into an expected result", () => {
  const result = diff(row(), divergentPort(), ["--allow-divergence", "AoE cluster fix"]);
  assert.equal(result.status, 0, result.stdout + result.stderr);
  assert.match(result.stdout, /EXPECTED DIVERGENCE \(registered: AoE cluster fix, issue #139\)/);
  assert.match(result.stdout, /FAILURES/);
});

test("unregistered label is a usage error", () => {
  const result = diff(row(), divergentPort(), ["--allow-divergence", "not a thing"]);
  assert.equal(result.status, 2);
  assert.match(result.stderr, /unknown divergence label: not a thing/);
  assert.match(result.stderr, /registered labels: AoE cluster fix/);
});

test("registered label on identical trajectories still passes", () => {
  const result = diff(row(), row(), ["--allow-divergence", "AoE cluster fix"]);
  assert.equal(result.status, 0, result.stdout + result.stderr);
  assert.match(result.stdout, /no divergence observed \(registered: AoE cluster fix\)/);
});
