import { monsters } from "../data/index";
import { makeMonster } from "./entities";
import type { Sim, Unit } from "./types";

/** Register runtime camps (original `AW`, bundle 73700). */
export function initCamps(sim: Sim): void {
  for (const def of sim.map.camps) {
    sim.camps.push({ def, members: [], respawnAt: def.firstSpawn });
  }
}

/** Spawn every member of a camp (original `RW`, bundle 73708). */
function spawnCamp(sim: Sim, camp: Sim["camps"][number]): void {
  const def = camp.def;
  for (let i = 0; i < def.spawns.length; i++) {
    const monster = makeMonster(sim, camp, i);
    camp.members.push(monster);
    sim.addUnit(monster);
  }
  sim.emit({ type: "monsterSpawn", campId: def.id, monsterType: def.monsterType, pos: { x: def.pos.x, y: def.pos.y } });
  if (monsters[def.monsterType].epic) sim.emit({ type: "announce", key: "epic_spawn", team: 2 });
}

/** Camp spawn/respawn tick (original `CW`, bundle 73729). */
export function campTick(sim: Sim): void {
  const now = sim.state.time;
  for (let i = 0; i < sim.camps.length; i++) {
    const camp = sim.camps[i];
    if (camp.members.length === 0 && !sim.opts.noCamps && now + 1e-9 >= camp.respawnAt) spawnCamp(sim, camp);
    const alive = camp.members.length > 0;
    sim.state.camps[i].alive = alive;
    sim.state.camps[i].respawnIn = alive ? 0 : Math.max(0, camp.respawnAt - now);
  }
}

/** Damaging a monster pulls its whole camp into combat (original `DW`, bundle 73830). */
export function campAggro(monster: Unit, attacker: Unit): void {
  if (attacker.team === 2 || !attacker.alive) return;
  for (const member of monster.mon!.camp.members) {
    if (member.mon!.state === 0) {
      member.mon!.state = 1;
      member.targetId = attacker.id;
    }
  }
}
