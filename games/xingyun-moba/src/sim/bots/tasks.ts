import { heroes, monsters, teamAI, towerRules } from "../../data/index";
import type { MapDef } from "../../data/index";
import type { LaneName, Unit, Vec } from "../types";
import { botAutoBuy } from "../shop";
import { hasBuffId, dist } from "./estimators";
import { waveClear, pokeCombo } from "./casting";
import type { HeroBot } from "./heroBot";
import { MOOD_POKE } from "./heroBot";
import type { LaneState } from "./coach";

const CAMP_STICKY = 6;
const CAMP_ATTACK_RANGE = 9;
const CAMP_WAIT_RANGE = 4.5;

// Reused result buffer of the last-hit predictor (original `Ao`, bundle 70474).
const lastHitResult: { kill: Unit | null; push: Unit | null; wait: Unit | null } = {
  kill: null,
  push: null,
  wait: null,
};

// Scratch point (original `cl`, bundle 70470).
const anchor: Vec = { x: 0, y: 0 };

// Scratch point (original `ur`, bundle 70626).
const gankPoint: Vec = { x: 0, y: 0 };

// Reused camp-monster buffer (original `Qp`, bundle 70623).
const campBuf: Unit[] = [];

/** The support hero's carry: nearest marksman/mage friend (original `iV`, bundle 70480). */
function findCarry(n: HeroBot): Unit | null {
  if (!n.style.support) return null;
  for (const friend of n.friends) {
    const role = heroes[friend.heroId as "panyue"].role;
    if ((role === "marksman" || role === "mage") && dist(friend.pos.x, friend.pos.y, n.me.pos.x, n.me.pos.y) < 13) return friend;
  }
  return null;
}

/** Last-hit / push / wait selection with a future-damage model (original `aV`,
 * bundle 70489). `carry` skips minions the carry is about to kill; `defensive`
 * restricts candidates to minions attacking us or our structure. */
function pickLastHit(n: HeroBot, carry: Unit | null, defensive: boolean): { kill: Unit | null; push: Unit | null; wait: Unit | null } {
  lastHitResult.kill = null;
  lastHitResult.push = null;
  lastHitResult.wait = null;
  if (n.foeMinions.length === 0) return lastHitResult;
  const me = n.me;
  const view = n.v;
  const atk = heroes[n.heroId as "panyue"].basicAttack;
  const range = me.stats.attackRange;
  const atkInterval = 1 / Math.max(0.1, me.stats.attackSpeed);
  const windup = Math.min(atkInterval, 0.7) * atk.windup;
  const projSpeed = atk.projectileSpeed ?? 0;
  const cd = view.attackCooldown();
  const speed = Math.max(1, me.stats.moveSpeed);
  const walk = n.ranged ? 4.5 : 6;
  const myStruct = n.myStruct;
  let bestKill = Infinity;
  let bestPush = Infinity;
  let bestWait = Infinity;
  for (const m of n.foeMinions) {
    const gap = dist(me.pos.x, me.pos.y, m.pos.x, m.pos.y) - m.radius;
    const approach = Math.max(0, gap - range);
    if (approach > walk || !n.safeToHit(m) || !n.safeFromFoes(m) || (defensive && m.targetId !== me.id && !(myStruct && m.targetId === myStruct.id))) continue;
    const mitigation = 600 / (600 + m.stats.armor);
    const hit = me.stats.ad * mitigation;
    let allyDps = 0;
    for (const ally of n.myMinions) if (ally.targetId === m.id) allyDps += ally.stats.ad * ally.stats.attackSpeed * mitigation;
    if (myStruct && myStruct.targetId === m.id) allyDps += myStruct.stats.ad * towerRules.minionMult * myStruct.stats.attackSpeed * mitigation;
    const travel = approach / speed + windup + (projSpeed > 0 ? Math.min(gap, range) / projSpeed : 0) + cd;
    const projectedHp = m.hp - allyDps * travel;
    const killThresh = hit * (1 + view.rng.range(-1, 1) * n.prof.lastHitError);
    if (projectedHp <= killThresh) {
      if (carry && (carry.targetId === m.id || projectedHp > killThresh * 0.4)) continue;
      const slack = projectedHp - (m.minionType === "siege" || m.minionType === "super" ? 600 : 0);
      if (slack < bestKill) {
        bestKill = slack;
        lastHitResult.kill = m;
      }
      continue;
    }
    if (allyDps > 0) {
      const eta = (m.hp - hit) / allyDps - travel;
      if (eta < atkInterval * 1.05 && eta < bestWait) {
        bestWait = eta;
        lastHitResult.wait = m;
      }
    }
    if (m.hp < bestPush) {
      bestPush = m.hp;
      lastHitResult.push = m;
    }
  }
  if (lastHitResult.kill && n.prof.lastHitSkip > 0 && view.rng.chance(n.prof.lastHitSkip)) lastHitResult.kill = null;
  return lastHitResult;
}

/** Harass mood + poke or auto-attack the healthiest nearby foe (original `oV`,
 * bundle 70532). Returns false when the caller should keep doing its own task. */
function harass(n: HeroBot, waiting: boolean, grouped: boolean): boolean {
  if (n.foes.length === 0 || n.adv < teamAI.advPoke || n.inFoeRange || !n.inMood(MOOD_POKE, grouped ? Math.min(1, n.prof.harass + teamAI.groupHarass) : n.prof.harass)) return false;
  const me = n.me;
  const view = n.v;
  let pick: Unit | null = null;
  let best = Infinity;
  for (const foe of n.foes) {
    const d = dist(me.pos.x, me.pos.y, foe.pos.x, foe.pos.y);
    if (d > 13.5) continue;
    const score = foe.hp / foe.stats.maxHp + d * 0.03;
    if (score < best) {
      best = score;
      pick = foe;
    }
  }
  if (!pick || (!view.busy() && pokeCombo(n, pick) && (n.label = "poke"), waiting)) return false;
  const gap = dist(me.pos.x, me.pos.y, pick.pos.x, pick.pos.y) - pick.radius;
  const range = me.stats.attackRange;
  const aggroCap = 3 + Math.floor(me.level! / 3);
  if (n.aggroMinions > aggroCap || !n.safeToHit(pick)) return false;
  const inAuto = n.ranged ? gap <= range + 0.8 && view.attackCooldown() <= 0.25 : gap <= range + 0.3 && n.adv >= 1;
  if (!inAuto) return false;
  n.act.attack(pick.id);
  n.label = "harass";
  return true;
}

/** Siege the lane's foe structure when tankers cover (original `rV`, bundle 70551). */
function siege(n: HeroBot, lane: LaneState): boolean {
  const foeStruct = lane.foeStruct;
  if (
    foeStruct.invulnerable ||
    n.foeStruct !== foeStruct ||
    n.foeStructD - foeStruct.radius > n.me.stats.attackRange + 6 ||
    n.tankers === 0 ||
    n.tankHp < 450 ||
    n.towerOnMe ||
    (n.foes.length > 0 && n.adv < 0.95)
  ) {
    return false;
  }
  n.act.attack(foeStruct.id);
  n.label = "siege";
  return true;
}

/** Enough friends to keep pushing (original `lV`, bundle 70556). */
function enoughPushers(n: HeroBot, lane: LaneName): boolean {
  if (n.brain.aliveFoes <= 1) return true;
  const need = Math.min(teamAI.groupMin, n.brain.pushers(n.v, lane));
  return n.friendsNear + 1 >= need;
}

/** Lane / push / defend task (original `E1`, bundle 70563). */
export function laneTask(n: HeroBot, lane: LaneName, mode: "lane" | "push" | "defend"): void {
  const me = n.me;
  const geo = n.geo;
  const team = n.team;
  const state = n.brain.lanes[lane];
  const range = me.stats.attackRange;
  const foeStruct = state.foeStruct;
  const foeRange = foeStruct.stats.attackRange;
  const laneTotal = geo.total(lane);
  const myProg = geo.prog(team, lane, me.pos.x, me.pos.y);
  const carry = mode === "lane" ? findCarry(n) : null;
  const standOff = n.ranged ? Math.max(2.5, range - 2.2) : n.style.support ? 1.6 : 1;
  const front = state.allyFront >= state.ownP - 6 ? state.allyFront : -1;
  const foeFront = state.enemyFront;
  const midProg = Math.min(Math.max(myProg, state.ownP + 2.5), Math.max(state.ownP + 2.5, laneTotal * 0.5 - 4));
  let goalProg: number;
  if (mode === "defend") {
    goalProg = state.ownP - 1.5;
    if (foeFront >= 0 && foeFront < state.ownP + 9) goalProg = Math.min(foeFront - standOff, state.ownP + 3);
    if (state.threatHeroes >= 3 && n.friendsNear + 1 < Math.min(state.threatHeroes - 1, n.brain.aliveAllies)) {
      goalProg = Math.min(goalProg, Math.max(0, state.ownP - teamAI.regroupBack));
    }
  } else if (front >= 0) {
    goalProg = (foeFront >= 0 && Math.abs(foeFront - front) < 12 ? (front + foeFront) * 0.5 : front + 0.5) - standOff;
    if (goalProg < myProg - 3 && (foeFront < 0 || foeFront - myProg > 10)) goalProg = Math.max(goalProg, Math.min(myProg, midProg));
  } else if (foeFront >= 0) goalProg = Math.min(foeFront - standOff - 1.5, midProg);
  else goalProg = midProg;
  const giveGround = n.myMinions.length === 0 && n.foeMinions.length >= 3;
  if (giveGround && foeFront >= 0) goalProg = Math.min(goalProg, foeFront > state.ownP + 7 ? foeFront - teamAI.minionAggro - 1.5 : state.ownP - 3);
  if (n.adv < 1.15 || n.poker) {
    for (const foe of n.foes) {
      const foeProg = geo.prog(team, lane, foe.pos.x, foe.pos.y);
      if (geo.lateral > 9 || foeProg < myProg - 2) continue;
      let reach = n.respect ? n.threatReach(foe) + 1 : foe.stats.attackRange + foe.radius + me.radius + 0.8;
      if (foe === n.poker) reach = Math.max(reach, foe.stats.attackRange + foe.radius + me.radius + 2.5);
      else if (n.adv >= 1.15) continue;
      if (goalProg > foeProg - reach) goalProg = foeProg - reach;
    }
  }
  if (mode === "lane" && n.prof.harass < 0.3) goalProg = Math.min(goalProg, laneTotal * 0.5 + 3);
  if (mode === "push" && goalProg > state.foeP - foeRange - 9 && !enoughPushers(n, lane)) goalProg = state.foeP - foeRange - 9;
  if (!(n.foeStruct === foeStruct ? n.tankers > 0 && n.tankHp > 450 && !n.towerOnMe : state.atFoeStruct)) {
    goalProg = Math.min(goalProg, state.foeP - (foeRange + teamAI.towerMargin + 0.8));
  }
  goalProg = Math.max(goalProg, state.ownP - 4);
  if (n.anchorLane === lane && Math.abs(goalProg - n.anchorP) < 6) goalProg = n.anchorP + (goalProg - n.anchorP) * 0.35;
  n.anchorLane = lane;
  n.anchorP = goalProg;
  geo.point(team, lane, goalProg, anchor, n.side);
  const anchorDist = dist(me.pos.x, me.pos.y, anchor.x, anchor.y);
  if (anchorDist > 17) {
    if (mode === "defend" && anchorDist > 60 && dist(n.home.x, n.home.y, anchor.x, anchor.y) < anchorDist - 35 && n.recallNow()) {
      n.label = "defend:recall";
      return;
    }
    n.travel(anchor.x, anchor.y);
    n.label = `${mode}:go`;
    return;
  }
  const hasCarry = carry !== null;
  const attackAllowed = mode !== "lane" || state.foeHeroes === 0 || n.adv >= 1.3 || state.threatMinions > 0;
  const pick = pickLastHit(n, carry, giveGround);
  if (pick.kill) {
    n.act.attack(pick.kill.id);
    n.label = `${mode}:lasthit`;
    return;
  }
  const waiting = pick.wait !== null && !attackAllowed;
  if (!harass(n, waiting, mode !== "lane") && !siege(n, state)) {
    if (attackAllowed && !hasCarry && !n.v.busy() && n.foeMinions.length >= 3) waveClear(n, n.foeMinions, false);
    if (pick.push && !hasCarry && !n.respect && !waiting) {
      n.act.attack(pick.push.id);
      n.label = `${mode}:push`;
      return;
    }
    if (waiting && pick.wait) {
      const waitTarget = pick.wait;
      if (dist(me.pos.x, me.pos.y, waitTarget.pos.x, waitTarget.pos.y) - waitTarget.radius > range - 0.3) n.act.moveTo(waitTarget.pos.x, waitTarget.pos.y);
      else n.act.halt();
      n.label = `${mode}:wait`;
      return;
    }
    if (anchorDist > 1.5) n.act.moveTo(anchor.x, anchor.y);
    else n.act.halt();
    n.label = n.respect ? `${mode}:zoned` : giveGround ? `${mode}:wait-wave` : `${mode}:hold`;
  }
}

/** Monsters of one camp, lowest hp first (original `z3`, bundle 70635). */
function campMonsters(n: HeroBot, campId: number): Unit[] {
  campBuf.length = 0;
  for (const m of n.v.monsters()) if (m.campId === campId) campBuf.push(m);
  campBuf.sort((a, b) => a.hp - b.hp);
  return campBuf;
}

/** Jungle camp choice: own side, non-epic, bias toward missing buffs
 * (original `cV`, bundle 70641). */
function chooseCamp(n: HeroBot): MapDef["camps"][number] | null {
  const view = n.v;
  const me = n.me;
  const camps = view.map.camps;
  const mirrors = view.state.camps;
  if (n.campId >= 0 && mirrors[n.campId].alive) return camps[n.campId];
  if (n.campId >= 0 && camps[n.campId].side === n.team && mirrors[n.campId].respawnIn <= CAMP_STICKY) return camps[n.campId];
  let pick: MapDef["camps"][number] | null = null;
  let best = Infinity;
  const speed = Math.max(1, me.stats.moveSpeed);
  for (const camp of camps) {
    if (camp.side !== n.team || monsters[camp.monsterType].epic) continue;
    const d = dist(me.pos.x, me.pos.y, camp.pos.x, camp.pos.y);
    const mirror = mirrors[camp.id];
    const wait = mirror.alive ? 0 : Math.max(0, mirror.respawnIn - d / speed);
    if (wait > CAMP_STICKY && n.time > 30) continue;
    let score = d + wait * speed;
    if (camp.monsterType === "frost_golem" && !hasBuffId(me, "frost_insight")) score -= 10;
    if (camp.monsterType === "ember_golem" && !hasBuffId(me, "ember_might")) score -= 12;
    if (score < best) {
      best = score;
      pick = camp;
    }
  }
  n.campId = pick ? pick.id : -1;
  return pick;
}

/** Gank target evaluation (original `fV`, bundle 70662). */
function evalGank(n: HeroBot): Unit | null {
  const me = n.me;
  const view = n.v;
  if (n.time < n.nextGankAt || me.level! < 2 || n.hpR < 0.6 || n.manaR < 0.3) return null;
  let pick: Unit | null = null;
  let best = 0;
  for (const foe of n.foesAll) {
    const d = dist(me.pos.x, me.pos.y, foe.pos.x, foe.pos.y);
    if (d > 48 || view.enemyStructureCovering(foe.pos, 5) || n.time - (n.gankedAt.get(foe.id) ?? -999) < teamAI.gankSameTarget) continue;
    const lane = n.geo.nearestLane(foe.pos.x, foe.pos.y);
    if (n.time - n.gankLaneAt[lane] < teamAI.gankSameLane) continue;
    let allyNear = false;
    for (const ally of view.alliedHeroes()) {
      if (ally !== me && ally.hp > ally.stats.maxHp * 0.4 && dist(ally.pos.x, ally.pos.y, foe.pos.x, foe.pos.y) < 14) allyNear = true;
    }
    if (!allyNear) continue;
    const adv = n.advantageAt(foe.pos.x, foe.pos.y);
    if (adv < 1.25 / n.prof.aggression) continue;
    const score = adv * (1.4 - foe.hp / foe.stats.maxHp) - d / 60;
    if (score > best) {
      best = score;
      pick = foe;
    }
  }
  return pick;
}

/** Gank abort: resets the target and pushes nextGankAt out (original `Cc`, bundle 70684). */
function cancelGank(n: HeroBot, killed: boolean): false {
  n.gankId = -1;
  n.nextGankAt = n.time + n.prof.gankCooldown * (killed ? 1 : 0.6);
  return false;
}

/** Gank execution: cut off between target and enemy fountain (original `l6`, bundle 70688). */
function runGank(n: HeroBot): boolean {
  const view = n.v;
  const me = n.me;
  const now = n.time;
  const target = view.unit(n.gankId);
  if (now - n.gankSince > 24) return cancelGank(n, false);
  if (!target || target.kind !== "hero" || !target.alive || !view.canSee(target)) {
    const board = view.scoreboard();
    for (let i = 0; i < board.length; i++) {
      if (board[i].id === n.gankId && !board[i].alive) return cancelGank(n, true);
    }
    if (now - n.gankSeenAt > 3.5) return cancelGank(n, false);
    const ghost = view.lastSeen(n.gankId);
    if (ghost) {
      n.act.moveTo(ghost.x, ghost.y);
      n.label = "gank";
      return true;
    }
    return cancelGank(n, false);
  }
  n.gankSeenAt = now;
  if (view.enemyStructureCovering(target.pos, 1.5)) return cancelGank(n, false);
  const d = dist(me.pos.x, me.pos.y, target.pos.x, target.pos.y);
  if (d < 10) {
    if (n.advantageAt(target.pos.x, target.pos.y) < 1) return cancelGank(n, false);
    n.act.moveTo(target.pos.x, target.pos.y);
    n.label = "gank";
    return true;
  }
  const homeDist = dist(n.foeHome.x, n.foeHome.y, target.pos.x, target.pos.y) || 1;
  gankPoint.x = target.pos.x + ((n.foeHome.x - target.pos.x) / homeDist) * 4;
  gankPoint.y = target.pos.y + ((n.foeHome.y - target.pos.y) / homeDist) * 4;
  if (!view.walkable(gankPoint) || view.enemyStructureCovering(gankPoint, 2) || dist(me.pos.x, me.pos.y, gankPoint.x, gankPoint.y) > d + 6) {
    gankPoint.x = target.pos.x;
    gankPoint.y = target.pos.y;
  }
  n.travel(gankPoint.x, gankPoint.y, 2.5);
  n.label = "gank";
  return true;
}

/** Jungle task: gank when healthy, else clear the chosen camp (original `dV`, bundle 70709). */
export function jungleTask(n: HeroBot): void {
  const view = n.v;
  const me = n.me;
  const now = n.time;
  if (n.gankId >= 0 && runGank(n)) return;
  const mirrors = view.state.camps;
  let fighting = false;
  if (n.campId >= 0 && mirrors[n.campId].alive && dist(me.pos.x, me.pos.y, view.map.camps[n.campId].pos.x, view.map.camps[n.campId].pos.y) < CAMP_ATTACK_RANGE) {
    for (const m of campMonsters(n, n.campId)) if (m.hp < m.stats.maxHp * 0.97) fighting = true;
  }
  if (!fighting && now >= n.nextGankEval) {
    n.nextGankEval = now + 1;
    const target = evalGank(n);
    if (target) {
      n.gankId = target.id;
      n.gankSince = now;
      n.gankSeenAt = now;
      n.gankedAt.set(target.id, now);
      n.gankLaneAt[n.geo.nearestLane(target.pos.x, target.pos.y)] = now;
      if (runGank(n)) return;
    }
  }
  const camp = chooseCamp(n);
  if (!camp) {
    let lane = n.brain.pushLane;
    let worst = -1;
    for (const l of ["top", "mid", "bot"] as LaneName[]) {
      const state = n.brain.lanes[l];
      const threat = state.threat + state.foeHeroes * 0.5;
      if (threat > worst) {
        worst = threat;
        lane = l;
      }
    }
    laneTask(n, lane, "lane");
    return;
  }
  const monstersInCamp = campMonsters(n, camp.id);
  const d = dist(me.pos.x, me.pos.y, camp.pos.x, camp.pos.y);
  if (monstersInCamp.length === 0) {
    if (d > CAMP_WAIT_RANGE) n.travel(camp.pos.x, camp.pos.y);
    else n.act.halt();
    n.label = "jungle:wait";
    return;
  }
  if (d > CAMP_ATTACK_RANGE) {
    n.travel(camp.pos.x, camp.pos.y);
    n.label = "jungle:go";
    return;
  }
  if (!view.busy()) waveClear(n, monstersInCamp, true);
  n.act.attack(monstersInCamp[0].id);
  n.label = "jungle:clear";
}

/** Epic-monster task: travel, wait for the team, then AOE + attack lowest
 * (original `hV`, bundle 70748). */
export function epicTask(n: HeroBot, campId: number): void {
  const view = n.v;
  const me = n.me;
  const camp = view.map.camps[campId];
  const group = campMonsters(n, campId);
  if (!camp || group.length === 0) {
    n.act.halt();
    n.label = "epic:none";
    return;
  }
  const lowest = group[0];
  const d = dist(me.pos.x, me.pos.y, camp.pos.x, camp.pos.y);
  if (d > 11) {
    const homeDist = dist(n.home.x, n.home.y, camp.pos.x, camp.pos.y) || 1;
    n.travel(camp.pos.x + ((n.home.x - camp.pos.x) / homeDist) * 5, camp.pos.y + ((n.home.y - camp.pos.y) / homeDist) * 5);
    n.label = "epic:go";
    return;
  }
  const need = camp.monsterType === "star_colossus" ? teamAI.colossusHeroes : teamAI.drakeHeroes;
  if (lowest.hp >= lowest.stats.maxHp * 0.985) {
    let near = 1;
    let healthiest = true;
    for (const friend of n.friends) {
      if (dist(friend.pos.x, friend.pos.y, camp.pos.x, camp.pos.y) > 12) continue;
      near++;
      if (friend.hp > me.hp) healthiest = false;
    }
    if (near < need || !healthiest) {
      if (d > 6) n.act.moveTo(camp.pos.x, camp.pos.y);
      else n.act.halt();
      n.label = "epic:wait";
      return;
    }
  }
  if (!view.busy()) waveClear(n, group, true);
  n.act.attack(lowest.id);
  n.label = "epic:fight";
}

/** Bot-side auto-buy inside think (original `uV`, bundle 70777). */
export function autoBuy(n: HeroBot): boolean {
  return botAutoBuy(n.v.sim, n.me);
}

