import { coachMirror, teamAI } from "../../data/index";
import type { Vec } from "../../data/index";
import { STEP_DT } from "../sim";
import type { Unit } from "../types";
import { skillValue } from "../primitives";
import { ccTimeLeft, estimateSkillDamageFull, hasBuffId, isSlowed, dist } from "./estimators";
import type { HeroBot } from "./heroBot";

// Scratch objects shared across one synchronous think() call, mirroring the
// original's module-level Bt/lf/Q2 buffers (bundle 70117, 70171).
const Bt: Vec = { x: 0, y: 0 };
const lf: Vec = { x: 0, y: 0 };
const Q2: Vec = { x: 0, y: 0 };
// The original reuses Bt as both the cluster helpers' out buffer and
// countInCluster's p argument, so countInCluster clobbers p mid-scan and
// every distance reads 0 — clusters always count every foe and the aim point
// is whatever foe was scanned last (bundle 70176-70197). Registered
// intentional divergence (issue #139): the port keeps a dedicated scratch so
// `p`/`out` are never clobbered.
const lp: Vec = { x: 0, y: 0 };

/** Skill ready and outside the combo gap (original `wn`, bundle 70145). */
export function castReady(n: HeroBot, slot: string, ignore = false): boolean {
  if (!n.v.skillReady(slot)) return false;
  if (ignore) return true;
  if (n.time - n.act.lastCastAt < n.prof.comboGap) return false;
  return !n.v.attackWindup();
}

/** Mana fraction after paying `slot`'s cost (original `x0`, bundle 70149). */
export function manaAfter(n: HeroBot, slot: string): number {
  return (n.me.mana - n.me.skills![slot as "s1"].cost) / Math.max(1, n.me.stats.maxMana);
}

/** Lead position of `target` for a skill with delay `lead` and travel speed
 * `speed`; velocity is zeroed past 12/s or under CC (original `_s`, bundle 70153). */
export function leadPoint(n: HeroBot, target: Unit, lead: number, speed: number, out: Vec): Vec {
  const me = n.me;
  let vx = (target.pos.x - target.prevPos.x) / STEP_DT;
  let vy = (target.pos.y - target.prevPos.y) / STEP_DT;
  if (Math.hypot(vx, vy) > 12 || ccTimeLeft(target) > 0.05) {
    vx = 0;
    vy = 0;
  }
  let frac = lead;
  if (speed > 0) frac += Math.hypot(target.pos.x - me.pos.x, target.pos.y - me.pos.y) / speed;
  frac = Math.min(1, frac) * n.prof.aimLead;
  out.x = target.pos.x + vx * frac;
  out.y = target.pos.y + vy * frac;
  return out;
}

/** Directional cast with angular aim error (original `$s`, bundle 70162). */
export function castDirJitter(n: HeroBot, slot: string, p: Vec): void {
  const me = n.me;
  const angle = Math.atan2(p.y - me.pos.y, p.x - me.pos.x) + n.v.rng.range(-1, 1) * n.prof.aimError;
  n.act.castDir(slot, Math.cos(angle), Math.sin(angle));
}

/** Positional cast with radial aim error (original `Bc`, bundle 70168). */
export function castPosJitter(n: HeroBot, slot: string, p: Vec): void {
  const me = n.me;
  const spread = Math.hypot(p.x - me.pos.x, p.y - me.pos.y) * n.prof.aimError;
  const angle = n.v.rng.range(0, Math.PI * 2);
  const radius = n.v.rng.next() * spread;
  lf.x = p.x + Math.cos(angle) * radius;
  lf.y = p.y + Math.sin(angle) * radius;
  n.act.castAt(slot, lf);
}

/** Foes whose predicted position falls inside the circle (original `i6`, bundle 70176). */
export function countInCluster(n: HeroBot, p: Vec, radius: number, delay: number): number {
  let count = 0;
  for (const foe of n.foes) {
    leadPoint(n, foe, delay, 0, lp);
    if (Math.hypot(lp.x - p.x, lp.y - p.y) <= radius + foe.radius * 0.5) count++;
  }
  return count;
}

/** Best cluster point around `target` (original `Zp`, bundle 70182). */
export function bestCluster(n: HeroBot, target: Unit, radius: number, maxDist: number, delay: number, out: Vec): number {
  const me = n.me;
  leadPoint(n, target, delay, 0, out);
  let best = countInCluster(n, out, radius, delay);
  const bx = out.x;
  const by = out.y;
  for (const foe of n.foes) {
    if (foe === target) continue;
    leadPoint(n, foe, delay, 0, lp);
    const mx = (bx + lp.x) * 0.5;
    const my = (by + lp.y) * 0.5;
    if (Math.hypot(mx - bx, my - by) > radius * 0.8 || Math.hypot(mx - me.pos.x, my - me.pos.y) > maxDist) continue;
    lf.x = mx;
    lf.y = my;
    const count = countInCluster(n, lf, radius, delay);
    if (count > best) {
      best = count;
      out.x = mx;
      out.y = my;
    }
  }
  return best;
}

/** Is the line to the point blocked by enemy minions (original `ay`, bundle 70201)? */
export function lineBlockedByMinions(n: HeroBot, p: Vec, width: number): boolean {
  const me = n.me;
  const dx = p.x - me.pos.x;
  const dy = p.y - me.pos.y;
  const len = Math.hypot(dx, dy);
  if (len < 0.5) return false;
  const ux = dx / len;
  const uy = dy / len;
  for (const m of n.foeMinions) {
    const mx = m.pos.x - me.pos.x;
    const my = m.pos.y - me.pos.y;
    const along = mx * ux + my * uy;
    if (along < 0.3 || along > len - 0.3) continue;
    if (Math.abs(mx * uy - my * ux) < width + m.radius) return true;
  }
  return false;
}

/** Centroid of `units` into `out` + count within radius (original `Dd`, bundle 70218). */
export function centroid(units: Unit[], radius: number, out: Vec): number {
  if (units.length === 0) return 0;
  let sx = 0;
  let sy = 0;
  for (const u of units) {
    sx += u.pos.x;
    sy += u.pos.y;
  }
  out.x = sx / units.length;
  out.y = sy / units.length;
  let count = 0;
  for (const u of units) {
    if (Math.hypot(u.pos.x - out.x, u.pos.y - out.y) <= radius + u.radius) count++;
  }
  return count;
}

/** Units within `width` of the ray from me along (dx,dy) up to `range`
 * (original `J2`, bundle 70229). */
export function countOnRay(n: HeroBot, units: Unit[], dx: number, dy: number, range: number, width: number): number {
  const me = n.me;
  const len = Math.hypot(dx, dy) || 1;
  const ux = dx / len;
  const uy = dy / len;
  let count = 0;
  for (const u of units) {
    const rx = u.pos.x - me.pos.x;
    const ry = u.pos.y - me.pos.y;
    const along = rx * ux + ry * uy;
    if (along < 0 || along > range + u.radius) continue;
    if (Math.abs(rx * uy - ry * ux) <= width + u.radius) count++;
  }
  return count;
}

/** Safe to dash `dist` along (dx,dy): line clear and no enemy structure zone
 * at the landing point (original `Cl`, bundle 70244). */
export function dashSafe(n: HeroBot, dx: number, dy: number, distTo: number): boolean {
  const me = n.me;
  Bt.x = me.pos.x + dx * distTo;
  Bt.y = me.pos.y + dy * distTo;
  if (!n.v.lineClear(me.pos, Bt)) return false;
  return n.diving || n.v.enemyStructureCovering(Bt, teamAI.towerMargin) === null;
}

/** Per-rank value at the current skill level (original `Ii`, bundle 70249). */
export function skillRank(n: HeroBot, slot: string, name: string): number {
  const level = Math.max(1, n.me.skills![slot as "s1"].level);
  const def = n.me.h!.def.skills[slot as "s1"];
  return skillValue(def, name, level);
}

/** Escape-direction dash with small angle alternatives (original `Kd`, bundle 70435). */
export function escapeDash(n: HeroBot, slot: string, dx: number, dy: number, reach: number): boolean {
  const base = Math.atan2(dy, dx);
  for (const off of [0, 0.5, -0.5, 1, -1]) {
    const angle = base + off;
    const cx = Math.cos(angle);
    const cy = Math.sin(angle);
    Bt.x = n.me.pos.x + cx * reach;
    Bt.y = n.me.pos.y + cy * reach;
    if (n.v.lineClear(n.me.pos, Bt) && n.v.enemyStructureCovering(Bt, 0) === null) {
      n.act.castDir(slot, cx, cy);
      return true;
    }
  }
  return false;
}

/** Full combo per hero (original `nV`, bundle 70253). */
export function fullCombo(n: HeroBot, target: Unit): boolean {
  const me = n.me;
  const s = dist(me.pos.x, me.pos.y, target.pos.x, target.pos.y);
  const hpFrac = target.hp / target.stats.maxHp;
  switch (n.heroId) {
    case "panyue": {
      if (castReady(n, "ult") && s <= 13 && s > 3) {
        const ult = coachMirror.panyue.ult;
        const count = bestCluster(n, target, ult.aoeRadius, 9.5, ult.delay, Bt);
        if ((count >= 2 || (count >= 1 && (hpFrac < 0.6 || n.fightAdv >= 1.5 || n.friendsNear >= 1))) && (n.diving || n.v.enemyStructureCovering(Bt, 0) === null)) {
          castPosJitter(n, "ult", Bt);
          return true;
        }
      }
      if (castReady(n, "s1") && s <= 9.6 && ccTimeLeft(target) < 0.35) {
        leadPoint(n, target, 0, skillRank(n, "s1", "dashSpeed"), Bt);
        castDirJitter(n, "s1", Bt);
        return true;
      }
      if (castReady(n, "s2") && (s <= 4.3 + target.radius || (n.hpR < 0.55 && n.heroesOnMe > 0))) {
        n.act.castSelf("s2");
        return true;
      }
      return false;
    }
    case "chijin": {
      const ember = hasBuffId(me, "chijin_ember");
      const inRange = s <= me.stats.attackRange + target.radius + 0.4;
      const saveEmber = ember && inRange && n.v.attackCooldown() < 0.35 && !hasBuffId(me, "chijin_spin");
      if (castReady(n, "s2") && s > 3.2 && s <= 8.2) {
        leadPoint(n, target, 0, skillRank(n, "s2", "dashSpeed"), Bt);
        const dx = Bt.x - me.pos.x;
        const dy = Bt.y - me.pos.y;
        const len = Math.hypot(dx, dy) || 1;
        if (dashSafe(n, dx / len, dy / len, Math.min(5.5, len))) {
          castDirJitter(n, "s2", Bt);
          return true;
        }
      }
      if (saveEmber) return false;
      if (castReady(n, "ult") && s <= 4.4) {
        let near = 0;
        for (const foe of n.foes) if (dist(me.pos.x, me.pos.y, foe.pos.x, foe.pos.y) <= 4.2 + foe.radius) near++;
        if (near >= 2 || hpFrac < 0.7 || n.fightAdv >= 1.4 || n.hpR < 0.5) {
          n.act.castSelf("ult");
          return true;
        }
      }
      if (castReady(n, "s1") && s <= 5.4) {
        leadPoint(n, target, 0.1, 0, Bt);
        castDirJitter(n, "s1", Bt);
        return true;
      }
      if (castReady(n, "s2") && inRange && !ember && hpFrac > 0.25 && me.skills!.s1.cd > 1.5) {
        const dx = target.pos.x - me.pos.x;
        const dy = target.pos.y - me.pos.y;
        const len = Math.hypot(dx, dy) || 1;
        if (dashSafe(n, dx / len, dy / len, 5.5)) {
          n.act.castDir("s2", dx / len, dy / len);
          return true;
        }
      }
      return false;
    }
    case "xingli": {
      const cc = ccTimeLeft(target);
      if (castReady(n, "s2") && s <= 12) {
        const well = coachMirror.xingli.s2;
        if (s < 4.5 && target.stats.attackRange < 4) {
          Bt.x = (me.pos.x + target.pos.x) * 0.5;
          Bt.y = (me.pos.y + target.pos.y) * 0.5;
          castPosJitter(n, "s2", Bt);
          return true;
        }
        bestCluster(n, target, well.aoeRadius, 9, well.delay, Bt);
        if (Math.hypot(Bt.x - me.pos.x, Bt.y - me.pos.y) <= 9 + well.aoeRadius * 0.5) {
          castPosJitter(n, "s2", Bt);
          return true;
        }
      }
      if (castReady(n, "ult") && s <= 15) {
        const ult = coachMirror.xingli.ult;
        const count = bestCluster(n, target, ult.aoeRadius, 11, ult.delay + 0.3, Bt);
        if (count >= 2 || (count >= 1 && (cc > 0.2 || isSlowed(target) || hpFrac < 0.6 || n.fightAdv >= 1.4))) {
          castPosJitter(n, "ult", Bt);
          return true;
        }
      }
      if (castReady(n, "s1") && s <= 12.2) {
        leadPoint(n, target, 0.08, skillRank(n, "s1", "speed"), Bt);
        castDirJitter(n, "s1", Bt);
        return true;
      }
      return false;
    }
    case "fengling": {
      if (castReady(n, "s2", true) && n.nearFoe && n.nearFoeD < 3.4 && n.nearFoe.stats.attackRange < 4 && escapeDash(n, "s2", me.pos.x - n.nearFoe.pos.x, me.pos.y - n.nearFoe.pos.y, 5)) return true;
      if (castReady(n, "s1") && s <= 13.2) {
        leadPoint(n, target, 0.12, skillRank(n, "s1", "speed"), Bt);
        castDirJitter(n, "s1", Bt);
        return true;
      }
      if (castReady(n, "ult") && s <= 15) {
        const ult = coachMirror.fengling.ult;
        const count = bestCluster(n, target, ult.aoeRadius, 11.5, ult.delay + 0.3, Bt);
        if (count >= 2 || (count >= 1 && (isSlowed(target) || ccTimeLeft(target) > 0.2 || hpFrac < 0.55 || n.fightAdv >= 1.4))) {
          castPosJitter(n, "ult", Bt);
          return true;
        }
      }
      const reach = me.stats.attackRange + target.radius;
      if (castReady(n, "s2") && s > reach + 0.5 && s < reach + 5 && hpFrac < 0.3 && n.fightAdv >= 1.2) {
        const dx = target.pos.x - me.pos.x;
        const dy = target.pos.y - me.pos.y;
        const len = Math.hypot(dx, dy) || 1;
        if (dashSafe(n, dx / len, dy / len, 5)) {
          n.act.castDir("s2", dx / len, dy / len);
          return true;
        }
      }
      return false;
    }
    case "yeque": {
      if (castReady(n, "ult") && s <= 8.4 && target.alive) {
        const est = estimateSkillDamageFull(me, "ult", target);
        const effHp = target.hp + target.shield;
        if (est >= effHp * 0.9 || (hpFrac < 0.45 && est >= effHp * 0.6 && me.skills!.s1.cd > 0.5)) {
          n.act.castTarget("ult", target.id);
          return true;
        }
      }
      if (castReady(n, "s2") && s <= 8.4) {
        leadPoint(n, target, 0.06, skillRank(n, "s2", "speed"), Bt);
        if (s < 4.2 || !lineBlockedByMinions(n, Bt, 0.5)) {
          castDirJitter(n, "s2", Bt);
          return true;
        }
      }
      if (castReady(n, "s1") && s <= 7.6 && s > 1.2) {
        leadPoint(n, target, 0, skillRank(n, "s1", "dashSpeed"), Bt);
        const dx = Bt.x - me.pos.x;
        const dy = Bt.y - me.pos.y;
        const len = Math.hypot(dx, dy) || 1;
        if (dashSafe(n, dx / len, dy / len, Math.min(6.5, len + 1))) {
          castDirJitter(n, "s1", Bt);
          return true;
        }
      }
      return false;
    }
  }
  return false;
}

/** Execute combo (original `sV`, bundle 70342). */
export function executeCombo(n: HeroBot, target: Unit): boolean {
  const me = n.me;
  const s = dist(me.pos.x, me.pos.y, target.pos.x, target.pos.y);
  const effHp = (target.hp + target.shield) * 1.08;
  const kills = (slot: string, hits?: number) => castReady(n, slot) && estimateSkillDamageFull(me, slot as "s1", target, hits) >= effHp;
  switch (n.heroId) {
    case "panyue": {
      if (s <= 9.4 && kills("s1")) {
        leadPoint(n, target, 0, skillRank(n, "s1", "dashSpeed"), Bt);
        const len = Math.hypot(Bt.x - me.pos.x, Bt.y - me.pos.y) || 1;
        if (dashSafe(n, (Bt.x - me.pos.x) / len, (Bt.y - me.pos.y) / len, Math.min(7.5, len))) {
          castDirJitter(n, "s1", Bt);
          return true;
        }
      }
      return false;
    }
    case "chijin": {
      if (s <= 5.3 && kills("s1")) {
        leadPoint(n, target, 0.1, 0, Bt);
        castDirJitter(n, "s1", Bt);
        return true;
      }
      if (s <= 6.3 && kills("s2")) {
        leadPoint(n, target, 0, skillRank(n, "s2", "dashSpeed"), Bt);
        const len = Math.hypot(Bt.x - me.pos.x, Bt.y - me.pos.y) || 1;
        if (dashSafe(n, (Bt.x - me.pos.x) / len, (Bt.y - me.pos.y) / len, 5.5)) {
          castDirJitter(n, "s2", Bt);
          return true;
        }
      }
      return false;
    }
    case "xingli":
      if (s <= 12.2 && kills("s1")) {
        leadPoint(n, target, 0.08, skillRank(n, "s1", "speed"), Bt);
        castDirJitter(n, "s1", Bt);
        return true;
      }
      return false;
    case "fengling":
      if (s <= 13.6 && kills("s1")) {
        leadPoint(n, target, 0.12, skillRank(n, "s1", "speed"), Bt);
        castDirJitter(n, "s1", Bt);
        return true;
      }
      return false;
    case "yeque":
      if (s <= 8.4 && kills("s2", 1)) {
        leadPoint(n, target, 0.06, skillRank(n, "s2", "speed"), Bt);
        if (!lineBlockedByMinions(n, Bt, 0.5)) {
          castDirJitter(n, "s2", Bt);
          return true;
        }
      }
      if (s <= 8.3 && kills("ult") && (n.diving || n.v.enemyStructureCovering(target.pos, 0.5) === null) && n.advantageAt(target.pos.x, target.pos.y) >= 0.8) {
        n.act.castTarget("ult", target.id);
        return true;
      }
      return false;
  }
  return false;
}

/** Poke combo (original `Uk`, bundle 70372). */
export function pokeCombo(n: HeroBot, target: Unit): boolean {
  const me = n.me;
  const s = dist(me.pos.x, me.pos.y, target.pos.x, target.pos.y);
  switch (n.heroId) {
    case "panyue":
      if (castReady(n, "s2") && s <= 4 + target.radius && manaAfter(n, "s2") >= teamAI.pokeMana) {
        n.act.castSelf("s2");
        return true;
      }
      return false;
    case "chijin":
      if (castReady(n, "s1") && s <= 5.2 && manaAfter(n, "s1") >= teamAI.pokeMana) {
        leadPoint(n, target, 0.1, 0, Bt);
        castDirJitter(n, "s1", Bt);
        return true;
      }
      return false;
    case "xingli":
      if (castReady(n, "s1") && s <= 11.6 && manaAfter(n, "s1") >= teamAI.pokeMana) {
        leadPoint(n, target, 0.08, skillRank(n, "s1", "speed"), Bt);
        castDirJitter(n, "s1", Bt);
        return true;
      }
      if (castReady(n, "s2") && s <= 9 && manaAfter(n, "s2") >= 0.5 && (isSlowed(target) || ccTimeLeft(target) > 0.2)) {
        leadPoint(n, target, coachMirror.xingli.s2.delay, 0, Bt);
        castPosJitter(n, "s2", Bt);
        return true;
      }
      return false;
    case "fengling":
      if (castReady(n, "s1") && s <= 12.8 && manaAfter(n, "s1") >= teamAI.pokeMana) {
        leadPoint(n, target, 0.12, skillRank(n, "s1", "speed"), Bt);
        castDirJitter(n, "s1", Bt);
        return true;
      }
      return false;
    case "yeque":
      if (castReady(n, "s2") && s <= 8 && manaAfter(n, "s2") >= teamAI.pokeMana) {
        leadPoint(n, target, 0.06, skillRank(n, "s2", "speed"), Bt);
        if (!lineBlockedByMinions(n, Bt, 0.5)) {
          castDirJitter(n, "s2", Bt);
          return true;
        }
      }
      return false;
  }
  return false;
}

/** AOE waveclear / jungle clear (original `oy`, bundle 70389). */
export function waveClear(n: HeroBot, targets: Unit[], jungle: boolean): boolean {
  if (targets.length === 0) return false;
  const me = n.me;
  const manaFloor = jungle ? teamAI.jungleMana : teamAI.waveclearMana;
  const minCount = jungle ? 1 : 3;
  const usable = (slot: string) => castReady(n, slot) && manaAfter(n, slot) >= manaFloor;
  const first = targets[0];
  switch (n.heroId) {
    case "panyue": {
      if (!usable("s2")) return false;
      let near = 0;
      for (const u of targets) if (dist(me.pos.x, me.pos.y, u.pos.x, u.pos.y) <= 4.5 + u.radius) near++;
      if (near >= minCount + (jungle ? 0 : 1)) {
        n.act.castSelf("s2");
        return true;
      }
      return false;
    }
    case "chijin": {
      if (!usable("s1")) return false;
      if (centroid(targets, 4, Bt) >= minCount && dist(me.pos.x, me.pos.y, Bt.x, Bt.y) <= 4.5) {
        n.act.castDir("s1", Bt.x - me.pos.x, Bt.y - me.pos.y);
        return true;
      }
      return false;
    }
    case "xingli": {
      if (usable("s1")) {
        centroid(targets, 4, Bt);
        const dx = Bt.x - me.pos.x;
        const dy = Bt.y - me.pos.y;
        if (Math.hypot(dx, dy) <= 11 && countOnRay(n, targets, dx, dy, 12, 0.65) >= minCount) {
          n.act.castDir("s1", dx, dy);
          return true;
        }
      }
      if (castReady(n, "s2") && manaAfter(n, "s2") >= manaFloor + 0.1 && centroid(targets, 3.4, Bt) >= minCount + 1 && dist(me.pos.x, me.pos.y, Bt.x, Bt.y) <= 9) {
        n.act.castAt("s2", Bt);
        return true;
      }
      return false;
    }
    case "fengling": {
      if (!usable("s1")) return false;
      centroid(targets, 4, Bt);
      const dx = Bt.x - me.pos.x;
      const dy = Bt.y - me.pos.y;
      if (Math.hypot(dx, dy) <= 12 && countOnRay(n, targets, dx, dy, 14, 0.65) >= minCount) {
        n.act.castDir("s1", dx, dy);
        return true;
      }
      return false;
    }
    case "yeque": {
      if (usable("s2") && dist(me.pos.x, me.pos.y, first.pos.x, first.pos.y) <= 3.6 + first.radius) {
        n.act.castDir("s2", first.pos.x - me.pos.x, first.pos.y - me.pos.y);
        return true;
      }
      if (usable("s1")) {
        centroid(targets, 4, Bt);
        const dx = Bt.x - me.pos.x;
        const dy = Bt.y - me.pos.y;
        const len = Math.hypot(dx, dy);
        if (len > 0.8 && len <= 6 && countOnRay(n, targets, dx, dy, 6.5, 1) >= minCount && dashSafe(n, dx / len, dy / len, 6.5)) {
          n.act.castDir("s1", dx, dy);
          return true;
        }
      }
      return false;
    }
  }
  return false;
}

/** Escape skill per hero (original `a6`, bundle 70446). */
export function escapeSkill(n: HeroBot, dx: number, dy: number): boolean {
  const foe = n.nearFoe;
  const foeClose = foe !== null && n.nearFoeD < 7;
  switch (n.heroId) {
    case "panyue": {
      if (foeClose && castReady(n, "s2", true) && n.nearFoeD < 4.5) {
        n.act.castSelf("s2");
        return true;
      }
      if (castReady(n, "s1", true) && escapeDash(n, "s1", dx, dy, 7.5)) return true;
      if (n.hpR < 0.25 && castReady(n, "ult", true)) {
        const len = Math.hypot(dx, dy) || 1;
        Bt.x = n.me.pos.x + (dx / len) * 9.5;
        Bt.y = n.me.pos.y + (dy / len) * 9.5;
        const p = n.v.nearestWalkable(Bt);
        if (n.v.enemyStructureCovering(p, 0) === null) {
          n.act.castAt("ult", p);
          return true;
        }
      }
      return false;
    }
    case "chijin":
      return castReady(n, "s2", true) && escapeDash(n, "s2", dx, dy, 5.5);
    case "xingli":
      if (foeClose && foe && castReady(n, "s2", true)) {
        Bt.x = foe.pos.x + (n.me.pos.x - foe.pos.x) * 0.3;
        Bt.y = foe.pos.y + (n.me.pos.y - foe.pos.y) * 0.3;
        n.act.castAt("s2", Bt);
        return true;
      }
      return false;
    case "fengling":
      if (castReady(n, "s2", true) && escapeDash(n, "s2", dx, dy, 5)) return true;
      if (foeClose && foe && castReady(n, "s1", true) && n.hpR > 0.2) {
        leadPoint(n, foe, 0.12, skillRank(n, "s1", "speed"), Bt);
        castDirJitter(n, "s1", Bt);
        return true;
      }
      return false;
    case "yeque":
      return castReady(n, "s1", true) && escapeDash(n, "s1", dx, dy, 6.5);
  }
  return false;
}

/** Cone escape direction (original `JG`, bundle 70057): pick the perpendicular
 * side with more room; writes the escape dir into `out`. */
export function coneEscape(
  p: Vec,
  radius: number,
  cone: { pos: Vec; dir: Vec; radius: number; angle: number },
  home: Vec,
  canStand: (p: Vec) => boolean,
  out: Vec,
): boolean {
  const dx = p.x - cone.pos.x;
  const dy = p.y - cone.pos.y;
  const d = Math.hypot(dx, dy);
  const r = radius + 0.4;
  if (d > cone.radius + r) return false;
  if (d <= r) return true;
  if (Math.atan2(Math.abs(dy * cone.dir.x - dx * cone.dir.y), dx * cone.dir.x + dy * cone.dir.y) > cone.angle * 0.5 + Math.asin(r / d)) return false;
  const cross = dy * cone.dir.x - dx * cone.dir.y;
  const side = Math.atan2(Math.abs(cross), dx * cone.dir.x + dy * cone.dir.y);
  const along = d * Math.max(0, cone.angle * 0.5 + (d > radius + 0.4 ? Math.asin((radius + 0.4) / d) : Math.PI) - side);
  if (cone.radius + radius + 0.4 - d < along && d > 0.3) {
    out.x = dx / d;
    out.y = dy / d;
    return true;
  }
  let sign = cross >= 0 ? 1 : -1;
  if (Math.abs(cross) < 0.25) sign = (home.y - p.y) * cone.dir.x - (home.x - p.x) * cone.dir.y >= 0 ? 1 : -1;
  out.x = -cone.dir.y * sign;
  out.y = cone.dir.x * sign;
  Q2.x = p.x + out.x * 1.6;
  Q2.y = p.y + out.y * 1.6;
  if (!canStand(Q2)) {
    out.x = -out.x;
    out.y = -out.y;
  }
  return true;
}
