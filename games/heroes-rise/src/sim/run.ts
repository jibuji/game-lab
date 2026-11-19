import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { createSim } from "./sim";
import type { Sim } from "./types";

/**
 * Headless runner: steps the sim for --seconds of sim time, samples the
 * trajectory rows in the exact shape tools/record-original.mjs samples from the
 * original's __moba.state surface, writes JSONL, prints a summary with invariant evidence.
 * Args arrive via process.argv (same CLI as tools/sim-run.mjs).
 * --script <file>: JSON array of {tick, id, cmd} rows, applied via sim.command
 * exactly once when state.tick reaches row.tick (after that step).
 */
interface ScriptRow {
  tick: number;
  id: number;
  cmd: { type: string; [key: string]: unknown };
}

interface Args {
  seed: number;
  hero: string;
  difficulty: string;
  seconds: number;
  noBots: boolean;
  sampleTicks: number;
  out: string;
  script: string | null;
  trace: string | null;
  autobuy: boolean;
}

function parseArgs(): Args {
  const argv = process.argv;
  const get = (key: string): string | undefined => {
    const i = argv.indexOf(`--${key}`);
    return i >= 0 ? argv[i + 1] : undefined;
  };
  return {
    seed: Number(get("seed") ?? 42),
    hero: get("hero") ?? "chijin",
    difficulty: get("difficulty") ?? "normal",
    seconds: Number(get("seconds") ?? 150),
    // Opt-in like the oracle/recorder (oracle-sim.mjs:335, record-original.mjs:37):
    // a bare `npm run sim` drives a live bot match so default-vs-default parity runs align.
    noBots: get("no-bots") === "1" || get("no-bots") === "true",
    sampleTicks: Number(get("sample-ticks") ?? 30),
    out: get("out") ?? ".sim/traj.jsonl",
    script: get("script") ?? null,
    trace: get("trace") ?? null,
    autobuy: get("autobuy") === "1",
  };
}

function loadScript(file: string | null): ScriptRow[] {
  if (!file) return [];
  const rows = JSON.parse(readFileSync(file, "utf8")) as ScriptRow[];
  // Stable sort by tick keeps same-tick rows in file order.
  return rows
    .map((row, order) => ({ row, order }))
    .sort((a, b) => a.row.tick - b.row.tick || a.order - b.order)
    .map((e) => e.row);
}

function sampleRow(sim: Sim): Record<string, unknown> {
  const s = sim.state;
  const heroes = s.heroes.map((h) => ({
    id: h.id,
    team: h.team,
    lane: h.lane,
    level: h.level,
    xp: h.xp,
    gold: h.gold,
    goldEarned: h.goldEarned,
    kills: h.kills,
    deaths: h.deaths,
    assists: h.assists,
    cs: h.cs,
    hp: h.hp,
    mana: h.mana,
    alive: h.alive,
    respawnIn: h.respawnIn,
    pos: h.pos ? [+h.pos.x.toFixed(3), +h.pos.y.toFixed(3)] : null,
    targetId: h.targetId,
    items: h.items ? [...h.items] : [],
  }));
  const units = s.units
    .filter((u) => u && u.kind && String(u.kind).match(/tower|crystal|base|core/) !== null)
    .map((u) => ({ kind: u.kind, team: u.team, hp: u.hp, maxHp: (u as { maxHp?: number }).maxHp, id: u.id, pos: u.pos ? [+u.pos.x.toFixed(3), +u.pos.y.toFixed(3)] : null }));
  const minions = s.units
    .filter((u) => u && u.kind === "minion")
    .map((u) => ({
      t: u.team,
      mt: (u as { minionType?: string }).minionType,
      lane: u.lane,
      x: +u.pos.x.toFixed(2),
      y: +u.pos.y.toFixed(2),
      hp: Math.round(u.hp),
    }));
  const monsters = s.units
    .filter((u) => u && u.kind === "monster")
    .map((u) => ({
      mt: (u as { monsterType?: string }).monsterType,
      camp: (u as { campId?: number }).campId,
      hp: Math.round(u.hp),
      x: +u.pos.x.toFixed(2),
      y: +u.pos.y.toFixed(2),
    }));
  return {
    tick: s.tick,
    time: s.time,
    wave: s.wave,
    nextWaveIn: s.nextWaveIn,
    over: s.over,
    winner: s.winner,
    heroes,
    units,
    minions,
    monsters,
    camps: s.camps,
    projectiles: s.projectiles ? s.projectiles.length : 0,
  };
}

function hasBadNumber(value: unknown, seen = new Set<unknown>()): boolean {
  if (typeof value === "number") return !Number.isFinite(value);
  if (value === null || typeof value !== "object") return false;
  if (seen.has(value)) return false;
  seen.add(value);
  for (const v of Object.values(value as Record<string, unknown>)) if (hasBadNumber(v, seen)) return true;
  return false;
}

function main(): void {
  const args = parseArgs();
  const sim = createSim(
    { seed: args.seed, playerHero: args.hero, difficulty: args.difficulty, autoPlay: !args.noBots, autoBuy: args.autobuy },
    { noBots: args.noBots, noCamps: false, noWaves: false },
  );
  const scriptRows = loadScript(args.script);
  const traceLines: string[] = [];
  let nextRow = 0;
  let applied = 0;
  const applyCommands = (): void => {
    while (nextRow < scriptRows.length && scriptRows[nextRow].tick <= sim.state.tick) {
      const row = scriptRows[nextRow++];
      if (row.cmd.type === "cast") {
        const hero = sim.getUnit(row.id);
        const slot = row.cmd.slot as "s1";
        const skill = hero?.skills?.[slot];
        const manaB = hero?.mana;
        const cdB = skill?.cd;
        const lockB = hero ? hero.rt.lockUntil - sim.state.time : -1;
        const evBase = sim.events.length;
        sim.command(row.id, row.cmd as never);
        const fresh = sim.events.length >= evBase ? sim.events.slice(evBase) : sim.events.slice();
        const rejects = fresh.filter((e) => e.type === "reject" && e.unitId === row.id).map((e) => e.reason);
        const cast = fresh.some((e) => e.type === "skillCast" && e.unitId === row.id && e.slot === slot);
        traceLines.push(
          JSON.stringify({
            tick: sim.state.tick,
            id: row.id,
            slot,
            manaB,
            manaA: hero?.mana,
            cdB,
            cdA: skill?.cd,
            lockB: Math.round(lockB * 1000) / 1000,
            cast,
            reject: rejects,
          }),
        );
      } else {
        sim.command(row.id, row.cmd as never);
      }
      applied++;
    }
  };
  const maxTicks = Math.round(args.seconds * 30);
  const rows: Record<string, unknown>[] = [];
  let lastRow: Record<string, unknown> | null = null;
  for (let tick = 0; tick < maxTicks && !sim.state.over; tick++) {
    sim.step();
    applyCommands();
    const s = sim.state;
    if (s.tick % args.sampleTicks === 0) {
      lastRow = sampleRow(sim);
      rows.push(lastRow);
    }
  }
  if (traceLines.length > 0) {
    mkdirSync(path.dirname(args.trace ?? args.out), { recursive: true });
    writeFileSync(args.trace ?? args.out, traceLines.join("\n") + "\n");
  }
  if (sim.state.over || !lastRow || lastRow.tick !== sim.state.tick) {
    lastRow = sampleRow(sim);
    rows.push(lastRow);
  }
  const jsonl = rows.map((r) => JSON.stringify(r)).join("\n") + "\n";
  mkdirSync(path.dirname(args.out), { recursive: true });
  writeFileSync(args.out, jsonl);

  // Summary + invariant evidence.
  const s = sim.state;
  const kills = s.teams.map((t) => t.kills);
  const towersStanding = s.units.filter((u) => u.kind === "tower" && u.alive).length;
  const gold = s.teams.map((t) => t.gold);
  const minionsAlive: Record<string, number[]> = { top: [0, 0], mid: [0, 0], bot: [0, 0] };
  for (const u of s.units) {
    if (u.kind !== "minion" || !u.alive) continue;
    minionsAlive[u.lane!][u.team]++;
  }
  const t2State = [0, 1].map((team) => {
    return (["top", "mid", "bot"] as const).map((lane) => {
      const t2 = sim.towers[team][lane][1];
      const t1 = sim.towers[team][lane][0];
      return t2 ? { alive: t2.alive, invulnerable: t2.invulnerable, t1Standing: !!t1 && t1.alive } : null;
    });
  });
  const heroKills = s.heroes.every((h) => (h.kills ?? 0) === 0);
  const heroHpFull = s.heroes.every((h) => h.alive && h.hp === h.stats.maxHp);
  const badNumber = hasBadNumber(lastRow);
  const summary = {
    ticks: s.tick,
    heroes: s.heroes.length,
    kills,
    towersStanding,
    gold,
    wave: s.wave,
    nextWaveIn: s.nextWaveIn,
    over: s.over,
    winner: s.winner,
    minionsAlive,
    t2State,
    heroKillsZero: heroKills,
    heroHpFull,
    nanInfInLastRow: badNumber,
    seed: args.seed,
    out: args.out,
    rows: rows.length,
    commandsApplied: applied,
  };
  console.log("summary " + JSON.stringify(summary));
}

main();
