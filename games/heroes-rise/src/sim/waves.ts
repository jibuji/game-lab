import { waves } from "../data/index";
import { aggregateStats } from "./buffs";
import { makeMinion } from "./entities";
import { minionThink } from "./targeting";
import type { LaneName, Sim, Unit } from "./types";

const LANES: LaneName[] = ["top", "mid", "bot"];
const SPAWN_SLOTS = [-0.9, 0.9, 0, -1.7, 1.7, 0.5];
const THINK_DELAY = 0.25;
const spawnPoint = { x: 0, y: 0 };

/** Spawn one minion of a wave at its staggered time (original `zj`, bundle 75287). */
function spawnMinion(sim: Sim, team: number, laneName: LaneName, minionType: "melee" | "ranged" | "siege" | "super", index: number): void {
  if (sim.state.over) return;
  const lanePath = sim.lanes[laneName];
  const spawnPos = sim.map.bases[team].minionSpawn[laneName];
  const prog = lanePath.project(spawnPos.x, spawnPos.y);
  lanePath.pointAt(prog, spawnPoint);
  const offset = SPAWN_SLOTS[index % SPAWN_SLOTS.length];
  const pos = { x: spawnPos.x - lanePath.ty * offset, y: spawnPos.y + lanePath.tx * offset };
  sim.nav.nearestFree(pos.x, pos.y, 0.8, pos);
  const minion: Unit = makeMinion(sim, team, laneName, minionType, pos);
  minion.m!.offset = offset;
  minion.facing = Math.atan2(lanePath.ty * minion.m!.dir, lanePath.tx * minion.m!.dir);
  if (sim.state.teams[team].blessingLeft > 0) aggregateStats(sim, minion);
  sim.addUnit(minion);
  minionThink(sim, minion);
  minion.rt.thinkAt = sim.state.time + THINK_DELAY;
}

/** Build the composition for one wave and schedule staggered spawns (original `Nj`, bundle 75303). */
function spawnWave(sim: Sim, wave: number): void {
  const now = sim.state.time;
  for (const team of [0, 1] as const) {
    const enemy = team === 0 ? 1 : 0;
    for (const lane of LANES) {
      const composition: ("melee" | "ranged" | "siege" | "super")[] = [];
      for (let i = 0; i < waves.melee; i++) composition.push("melee");
      if (sim.towers[enemy][lane][2] === null) {
        composition.push("super");
        if (!sim.superAnnounced[team][lane]) {
          sim.superAnnounced[team][lane] = true;
          sim.emit({ type: "announce", key: "super_minions", team });
        }
      }
      for (let i = 0; i < waves.ranged; i++) composition.push("ranged");
      if (wave >= waves.siegeEvery && wave % waves.siegeEvery === 0) composition.push("siege");
      composition.forEach((type, index) => {
        sim.scheduler.at(now + index * waves.stagger, () => spawnMinion(sim, team, lane, type, index));
      });
    }
  }
}

/** Wave timer: first wave at `firstAt`, then every `interval` (original `Fj`, bundle 75323). */
export function waveTimer(sim: Sim): void {
  const state = sim.state;
  if (sim.opts.noWaves) {
    state.nextWaveIn = 0;
    return;
  }
  if (state.time + 1e-9 >= sim.nextWaveAt) {
    state.wave++;
    sim.nextWaveAt += waves.interval;
    spawnWave(sim, state.wave);
    sim.emit({ type: "waveSpawn", wave: state.wave });
    if (state.wave === 1) sim.emit({ type: "announce", key: "minions_spawn", team: 2 });
  }
  state.nextWaveIn = Math.max(0, sim.nextWaveAt - state.time);
}
