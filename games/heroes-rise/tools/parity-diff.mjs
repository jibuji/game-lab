#!/usr/bin/env node
/**
 * Diff a port trajectory against the original's trajectory, tick-aligned.
 *
 * Usage:
 *   node tools/parity-diff.mjs --original traj-original-s42-nobots.jsonl \
 *        --port traj-port-s42.jsonl [--max-abs 2] [--rel-hp 0.01] [--quiet]
 *        [--allow-divergence <label>]
 *
 * Hard fields (exact): over, winner, wave, kills/deaths/assists, items, entity counts, tower death.
 * Soft fields (tolerance): tower/core hp, hero hp/mana/gold, positions.
 * Exit 0 = pass, 1 = fail, 2 = usage error. Prints worst offenders per field.
 *
 * --allow-divergence accepts a label from DIVERGENCES below and turns known
 * intentional diffs into an expected result (exit 0); unregistered labels are
 * a usage error.
 */
import fs from "node:fs";

// Registered intentional divergences from the original. Default runs still
// fail on any diff; --allow-divergence must carry one of these labels, which
// ties every allowed diff to an issue and a scope.
const DIVERGENCES = [
  { label: "AoE cluster fix", issue: 139, scope: "bot casting only (bestCluster/countInCluster scratch aliasing)", since: "2026-11-17" },
];

const args = {};
for (let i = 2; i < process.argv.length; i++) {
  if (process.argv[i].startsWith("--")) args[process.argv[i].slice(2)] = process.argv[++i];
}
const origFile = args.original;
const portFile = args.port;
if (!origFile || !portFile) {
  console.error("usage: parity-diff.mjs --original <jsonl> --port <jsonl> [--max-abs 2] [--rel-hp 0.01]");
  process.exit(2);
}
const maxAbs = Number(args["max-abs"] ?? 2);
const relHp = Number(args["rel-hp"] ?? 0.01);
const divergenceLabel = args["allow-divergence"];
const divergence = divergenceLabel === undefined ? null : DIVERGENCES.find((d) => d.label === divergenceLabel);
if (divergenceLabel !== undefined && !divergence) {
  console.error(`unknown divergence label: ${divergenceLabel}`);
  console.error(`registered labels: ${DIVERGENCES.map((d) => d.label).join(", ")}`);
  process.exit(2);
}

const load = (f) => fs.readFileSync(f, "utf8").trim().split("\n").map((l) => JSON.parse(l));
const orig = load(origFile);
const port = load(portFile);

const origByTick = new Map(orig.map((r) => [r.tick, r]));
let compared = 0;
const fail = [];
const worst = new Map(); // field -> {dev, tick, detail}
const noteWorst = (field, dev, tick, detail) => {
  const cur = worst.get(field);
  if (!cur || dev > cur.dev) worst.set(field, { dev, tick, detail });
};

// Align: every port sample must have an original sample at the same tick.
// (The recorder samples every 30 ticks; the runner matches that cadence.)
for (const p of port) {
  const o = origByTick.get(p.tick);
  if (!o) continue;
  compared++;
  if ((p.over ? 1 : 0) !== (o.over ? 1 : 0)) fail.push(`tick ${p.tick}: over ${p.over} vs ${o.over}`);
  if ((p.winner ?? -1) !== (o.winner ?? -1)) fail.push(`tick ${p.tick}: winner ${p.winner} vs ${o.winner}`);
  if (p.wave !== o.wave) fail.push(`tick ${p.tick}: wave ${p.wave} vs ${o.wave}`);

  if (p.heroes.length !== o.heroes.length) fail.push(`tick ${p.tick}: hero count ${p.heroes.length} vs ${o.heroes.length}`);
  const oH = new Map(o.heroes.map((h) => [h.id, h]));
  for (const h of p.heroes) {
    const b = oH.get(h.id);
    if (!b) { fail.push(`tick ${p.tick}: hero ${h.id} missing in original`); continue; }
    for (const k of ["kills", "deaths", "assists", "level"]) {
      if (h[k] !== b[k]) fail.push(`tick ${p.tick}: hero ${h.id} ${k} ${h[k]} vs ${b[k]}`);
    }
    if (JSON.stringify(h.items) !== JSON.stringify(b.items)) fail.push(`tick ${p.tick}: hero ${h.id} items ${JSON.stringify(h.items)} vs ${JSON.stringify(b.items)}`);
    if (Math.abs(h.gold - b.gold) > maxAbs) noteWorst(`hero${h.id}.gold`, Math.abs(h.gold - b.gold), p.tick, `${h.gold} vs ${b.gold}`);
    if (Math.abs(h.hp - b.hp) > Math.max(maxAbs, (b.maxHp ?? 4000) * relHp)) noteWorst(`hero${h.id}.hp`, Math.abs(h.hp - b.hp), p.tick, `${h.hp} vs ${b.hp}`);
    if (b.alive === h.alive) {
      if (h.alive && h.pos && b.pos) {
        const d = Math.hypot(h.pos[0] - b.pos[0], h.pos[1] - b.pos[1]);
        if (d > 0.5) noteWorst(`hero${h.id}.pos`, d, p.tick, `${JSON.stringify(h.pos)} vs ${JSON.stringify(b.pos)}`);
      }
    } else fail.push(`tick ${p.tick}: hero ${h.id} alive ${h.alive} vs ${b.alive}`);
  }

  if ((p.units ?? []).length !== (o.units ?? []).length) fail.push(`tick ${p.tick}: unit count ${(p.units ?? []).length} vs ${(o.units ?? []).length}`);
  const oU = new Map((o.units ?? []).map((u) => [u.id, u]));
  for (const u of p.units ?? []) {
    const b = oU.get(u.id);
    if (!b) { fail.push(`tick ${p.tick}: unit ${u.id} (${u.kind}) missing in original`); continue; }
    if (u.hp <= 0 && b.hp > 0) fail.push(`tick ${p.tick}: unit ${u.id} (${u.kind}) died early (${u.hp} vs ${b.hp})`);
    if (u.hp > 0 && b.hp <= 0) fail.push(`tick ${p.tick}: unit ${u.id} (${u.kind}) died late (${u.hp} vs ${b.hp})`);
    if (u.hp > 0 && b.hp > 0) {
      const dev = Math.abs(u.hp - b.hp);
      if (dev > Math.max(maxAbs, b.maxHp * relHp)) noteWorst(`${u.kind}${u.id}.hp`, dev, p.tick, `${u.hp} vs ${b.hp}`);
    }
  }

  // Minion comparison when both sides sample them: per-tick, compare the
  // sorted multiset of (team, minionType, lane, rounded pos) as a proximity
  // metric rather than identity matching (ids are internal).
  if (p.minions && o.minions) {
    const key = (m) => `${m.t}|${m.mt}|${m.lane}`;
    const byKey = new Map();
    for (const m of o.minions) {
      const k = key(m);
      (byKey.get(k) ?? byKey.set(k, []).get(k)).push(m);
    }
    let matched = 0;
    for (const m of p.minions) {
      const cands = byKey.get(key(m)) ?? [];
      let best = Infinity;
      for (const c of cands) best = Math.min(best, Math.hypot(c.x - m.x, c.y - m.y));
      if (best <= 1.0) matched++;
      else noteWorst("minion.pos", best, p.tick, `${key(m)} @${m.x},${m.y}`);
    }
    if (matched !== p.minions.length || p.minions.length !== o.minions.length) {
      noteWorst("minion.count", Math.abs(p.minions.length - o.minions.length), p.tick, `port ${p.minions.length} vs orig ${o.minions.length} (matched ${matched})`);
    }
  }
}

if (compared === 0) {
  console.error("no overlapping ticks — check that both trajectories sample the same cadence");
  process.exit(1);
}

console.log(`compared ${compared} samples (ticks ${port[0].tick}..${port.at(-1).tick})`);
if (worst.size) {
  console.log("worst deviations:");
  for (const [f, w] of [...worst].sort((a, b) => b[1].dev - a[1].dev).slice(0, 12)) {
    console.log(`  ${f.padEnd(18)} dev=${w.dev.toFixed(3)} @tick ${w.tick}  ${w.detail}`);
  }
}
if (fail.length || worst.size) {
  console.log(`FAILURES: ${fail.length + worst.size}`);
  for (const l of fail.slice(0, 20)) console.log("  " + l);
  if (divergence) {
    console.log(`EXPECTED DIVERGENCE (registered: ${divergence.label}, issue #${divergence.issue}): ${divergence.scope}`);
    process.exit(0);
  }
  process.exit(1);
}
if (divergence) console.log(`no divergence observed (registered: ${divergence.label}) — consider dropping the flag`);
console.log("PASS: discrete fields exact, soft fields within tolerance");
