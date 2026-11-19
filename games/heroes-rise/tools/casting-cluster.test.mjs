import assert from "node:assert/strict";
import { mkdirSync } from "node:fs";
import { build } from "esbuild";
import path from "node:path";
import test from "node:test";
import { fileURLToPath, pathToFileURL } from "node:url";

const GAME = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const BUNDLE = path.join(GAME, ".sim/issue139/casting.mjs");

let modPromise;
function loadCasting() {
  // Bundle once for all tests; same esbuild recipe as tools/sim-run.mjs.
  modPromise ??= (async () => {
    mkdirSync(path.join(GAME, ".sim/issue139"), { recursive: true });
    await build({
      entryPoints: [path.join(GAME, "src/sim/bots/casting.ts")],
      bundle: true,
      platform: "node",
      format: "esm",
      outfile: BUNDLE,
      logLevel: "warning",
    });
    return import(pathToFileURL(BUNDLE).href);
  })();
  return modPromise;
}

const unit = (x, y, id) => ({
  id,
  pos: { x, y },
  // Stationary (pos === prevPos) zeroes leadPoint's velocity term, so the
  // predicted point is exactly pos regardless of delay/aimLead.
  prevPos: { x, y },
  radius: 0.6,
  hp: 4000,
  shield: 0,
  stats: { maxHp: 4000 },
  buffs: [],
  alive: true,
});

function bot(heroId, foes) {
  const casts = [];
  const n = {
    heroId,
    me: unit(0, 0, 1),
    foes,
    prof: { comboGap: 0, aimLead: 1, aimError: 0 },
    time: 60,
    fightAdv: 0,
    friendsNear: 0,
    diving: false,
    hpR: 1,
    heroesOnMe: 0,
    nearFoe: null,
    nearFoeD: Infinity,
    act: {
      lastCastAt: -999,
      castAt: (slot, p) => casts.push({ slot, x: p.x, y: p.y }),
      castDir: (slot) => casts.push({ slot }),
      castSelf: (slot) => casts.push({ slot }),
      castTarget: (slot, id) => casts.push({ slot, id }),
    },
    v: {
      // Only the ult is ready: isolates the cluster gate from other skills.
      skillReady: (slot) => slot === "ult",
      attackWindup: () => false,
      // Zeroed rng keeps castPosJitter deterministic; with aimError 0 its
      // spread is 0 anyway, so the recorded point is the aim point exactly.
      rng: { range: () => 0, next: () => 0 },
      enemyStructureCovering: () => null,
      lineClear: () => true,
    },
  };
  return { n, casts };
}

// Panyue ult: aoeRadius 4.5, maxDist 9.5, delay 0.65, window 3 < s <= 13.

test("countInCluster keeps the caller's point intact", async () => {
  const { countInCluster } = await loadCasting();
  const { n } = bot("panyue", [unit(6, 0, 10), unit(6.5, 0, 11)]);
  const p = { x: 6, y: 0 };
  assert.equal(countInCluster(n, p, 4.5, 0), 2);
  assert.deepEqual(p, { x: 6, y: 0 });
});

test("bestCluster writes the best point into a caller-owned buffer", async () => {
  const { bestCluster } = await loadCasting();
  const { n } = bot("panyue", [unit(6, 0, 10), unit(12, 0, 11)]);
  const out = { x: -1, y: -1 };
  // Foe at 12: base point (6,0) counts 1, midpoint (9,0) counts both.
  assert.equal(bestCluster(n, n.foes[0], 4.5, 9.5, 0, out), 2);
  assert.deepEqual(out, { x: 9, y: 0 });
});

test("panyue ult holds fire when the second foe is far outside the aoe", async () => {
  const { fullCombo } = await loadCasting();
  const { n, casts } = bot("panyue", [unit(6, 0, 10), unit(36, 0, 11)]);
  assert.equal(fullCombo(n, n.foes[0]), false);
  assert.deepEqual(casts, []);
});

test("panyue ult fires on a 2-foe cluster at the best point", async () => {
  const { fullCombo } = await loadCasting();
  const { n, casts } = bot("panyue", [unit(6, 0, 10), unit(12, 0, 11)]);
  assert.equal(fullCombo(n, n.foes[0]), true);
  assert.deepEqual(casts, [{ slot: "ult", x: 9, y: 0 }]);
});

// #155: a point inside the cone apex (d <= radius + 0.4) still needs an
// escape dir written into `out`; the original JG has no early return there.
test("coneEscape writes out for a point inside the cone apex", async () => {
  const { coneEscape } = await loadCasting();
  const out = { x: 999, y: 999 };
  const cone = { pos: { x: 0, y: 0 }, dir: { x: 1, y: 0 }, radius: 10, angle: 0.5 };
  assert.equal(coneEscape({ x: 0.2, y: 0.1 }, 0.6, cone, { x: 0, y: 0 }, () => true, out), true);
  assert.ok(Math.abs(Math.hypot(out.x, out.y) - 1) < 1e-9);
});
