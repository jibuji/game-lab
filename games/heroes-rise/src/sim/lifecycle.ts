import { fountain } from "../data/index";
import { addBuff, findBuff, aggregateStats } from "./buffs";
import { dealDamage } from "./combat";
import { fx } from "./events";
import type { LaneName, Sim, Unit } from "./types";

const LANES: LaneName[] = ["top", "mid", "bot"];
const FOUNTAIN_INTERVAL = 0.5;

/**
 * Invulnerability chain (original `nS`, bundle 74150): t2 locked while own t1
 * stands, t3 while t1 or t2 stands; core vulnerable once ANY lane t3 falls.
 */
export function recomputeInvulnerability(sim: Sim): void {
  for (const team of [0, 1] as const) {
    let laneFallen = false;
    for (const lane of LANES) {
      const [t1, t2, t3] = sim.towers[team][lane];
      if (t1) t1.invulnerable = false;
      if (t2) t2.invulnerable = t1 !== null;
      if (t3) t3.invulnerable = t1 !== null || t2 !== null;
      if (!t3) laneFallen = true;
    }
    const coreUnit = sim.cores[team];
    if (coreUnit.alive) coreUnit.invulnerable = !laneFallen;
  }
}

/** Core destroyed: match over (original `XW`, bundle 74237). */
export function coreDestroyed(sim: Sim, coreUnit: Unit): void {
  const state = sim.state;
  const winner = coreUnit.team === 0 ? 1 : 0;
  sim.nav.removeObstacle(coreUnit.id);
  state.over = true;
  state.winner = winner;
  state.endTime = state.time;
  fx(sim, "core_destroyed", coreUnit.pos, coreUnit.team, { unitId: coreUnit.id });
  sim.emit({ type: "gameOver", winner });
  sim.emit({ type: "announce", key: winner === 0 ? "victory" : "defeat", team: winner });
}

/** Fountain heal + laser (original `YW`, bundle 74252). */
export function fountainTick(sim: Sim, dt: number): void {
  const state = sim.state;
  for (const hero of sim.heroes) {
    if (!hero.alive) continue;
    const base = sim.map.bases[hero.team];
    const dx = hero.pos.x - base.fountain.x;
    const dy = hero.pos.y - base.fountain.y;
    if (dx * dx + dy * dy > base.fountainRadius * base.fountainRadius) continue;
    const stats = hero.stats;
    if (hero.hp < stats.maxHp) hero.hp = Math.min(stats.maxHp, hero.hp + stats.maxHp * fountain.regenRatio * dt);
    if (hero.mana < stats.maxMana) hero.mana = Math.min(stats.maxMana, hero.mana + stats.maxMana * fountain.regenRatio * dt);
    const existing = findBuff(hero, "fountain");
    if (existing) existing.timeLeft = 0.3;
    else addBuff(sim, hero, "fountain", { duration: 0.3 });
  }
  if (state.tick % Math.round(FOUNTAIN_INTERVAL / dt) === 0) {
    const scan: Unit[] = [];
    for (const base of sim.map.bases) {
      if (sim.grid.query(base.fountain.x, base.fountain.y, base.fountainRadius, scan) === 0) continue;
      const inside = scan.slice();
      for (const u of inside) {
        if (!u.alive || u.team === base.team || u.team === 2) continue;
        const dx = u.pos.x - base.fountain.x;
        const dy = u.pos.y - base.fountain.y;
        if (dx * dx + dy * dy > base.fountainRadius * base.fountainRadius) continue;
        dealDamage(sim, null, u, u.stats.maxHp * fountain.enemyDamageRatio, "true", "env");
      }
    }
  }
}


/** Team blessing timer (original `updateBlessing`, bundle 76748). */
export function updateBlessing(sim: Sim, dt: number): void {
  for (const team of [0, 1] as const) {
    const t = sim.state.teams[team];
    if (t.blessingLeft <= 0) continue;
    t.blessingLeft -= dt;
    if (t.blessingLeft > 0) continue;
    t.blessingLeft = 0;
    for (const u of sim.units) if (u.kind === "minion" && u.team === team && u.alive) aggregateStats(sim, u);
  }
}
