/** Hero kits + summoners, verbatim ports of bundle 75464-76432. Numbers live in
 * src/data/heroes.json (`Se`) / summoners.json (`ea`); this file only expresses
 * the behavior around them. */
import { heroes, summoners } from "../data/index";
import type { Area, Buff, Sim, Unit, Vec } from "./types";
import { addBuff, buffStacks, findBuff, hasBuff, removeBuff, removeBuffsById } from "./buffs";
import { spawnArea, endArea } from "./areas";
import { isStructure } from "./entities";
import { fx } from "./events";
import { registerHero, registerSkill, registerSummoner, type CastCtx } from "./hooks";
import { setAct, startDash, stopMove, teleportNearestFree, face } from "./movement";
import { blinkTo } from "./primitives";
import { spawnDirectedProjectile } from "./projectiles";
import { circleQuery, enemyFilter, sectorQuery } from "./queries";
import {
  addDisarm,
  dashProbe,
  delayedDamage,
  estimateDamage,
  healFx,
  procDamage,
  pullToward,
  refundCooldown,
  skillDamage,
  skillDelay,
  skillValue1,
  startLeap,
  zeroCooldown,
} from "./primitives";
import { dealDamage, heal } from "./combat";
import { finishRecall } from "./cast";

const applySlow = (sim: Sim, target: Unit, value: number, duration: number, source: Unit, key: string): Buff | null =>
  addBuff(sim, target, "slow", { duration, value, sourceId: source.id, key });

const applyStun = (sim: Sim, target: Unit, duration: number, source: Unit): boolean =>
  addBuff(sim, target, "stun", { duration, sourceId: source.id }) !== null;

const applyAirborne = (sim: Sim, target: Unit, duration: number, source: Unit): boolean =>
  addBuff(sim, target, "airborne", { duration, sourceId: source.id }) !== null;

const applyHaste = (sim: Sim, target: Unit, value: number, duration: number, source: Unit, key: string): Buff | null =>
  addBuff(sim, target, "haste", { duration, value, sourceId: source.id, key, merge: "replace" });

// --- panyue 樊哙 (bundle 75740-75901) ------------------------------------------

const panyue = heroes.panyue;
const panyuePassive = panyue.passive.values as Record<string, number>;
const PANYUE_FISSURE_TICK = 0.25;
const PANYUE_FISSURE_SLOW_DUR = 0.5;

registerHero("panyue", {
  modifyBasicAttack(_sim, unit, target, mods) {
    if (!isStructure(target) && buffStacks(unit, "panyue_passive") >= panyuePassive.hits - 1) {
      mods.bonusMagic += unit.stats.maxHp * panyuePassive.hpRatio;
    }
  },
  onBasicAttackHit(sim, unit, target) {
    if (isStructure(target)) return;
    if (buffStacks(unit, "panyue_passive") >= panyuePassive.hits - 1) {
      removeBuffsById(sim, unit, "panyue_passive");
      fx(sim, "panyue_passive_hit", target.pos, unit.team, { unitId: unit.id, targetId: target.id });
      if (target.alive) applySlow(sim, target, panyuePassive.slow, panyuePassive.slowDur, unit, "panyue_passive");
      return;
    }
    addBuff(sim, unit, "panyue_passive", { duration: Infinity, maxStacks: panyuePassive.hits - 1, sourceId: unit.id });
  },
});

registerSkill("panyue", "s1", {
  movement: true,
  noAnim: true,
  lockTime: 0,
  aimSpeed: skillValue1(panyue.skills.s1, "dashSpeed"),
  aimRange: (panyue.skills.s1.cast.range ?? 0) + skillValue1(panyue.skills.s1, "impactRadius") * 0.6,
  cast(ctx) {
    const { sim, caster } = ctx;
    fx(sim, "panyue_s1_dash", ctx.origin, caster.team, { unitId: caster.id, dir: { x: ctx.dir.x, y: ctx.dir.y } });
    startDash(sim, caster, {
      dir: ctx.dir,
      distance: ctx.range,
      speed: ctx.val("dashSpeed"),
      hitRadius: ctx.width * 0.5,
      filter: enemyFilter(caster.team, { heroesOnly: true }),
      onHit: () => true,
      onEnd(reason) {
        if (reason === "interrupted" || !caster.alive) return;
        const radius = ctx.val("impactRadius");
        const damage = estimateDamage(ctx, "damage", { ad: "adRatio" });
        fx(sim, "panyue_s1_impact", caster.pos, caster.team, { unitId: caster.id, radius });
        for (const u of circleQuery(sim, caster.pos, radius, enemyFilter(caster.team))) {
          skillDamage(ctx, u, damage, "physical");
          applyAirborne(sim, u, ctx.val("knockup"), caster);
        }
      },
    });
  },
});

registerSkill("panyue", "s2", {
  cast(ctx) {
    const { sim, caster } = ctx;
    const duration = ctx.val("duration");
    fx(sim, "panyue_s2_cast", caster.pos, caster.team, { unitId: caster.id, radius: ctx.radius });
    removeBuffsById(sim, caster, "shield", "panyue_s2");
    addBuff(sim, caster, "panyue_bulwark", { duration, sourceId: caster.id, merge: "replace" });
    const aura = spawnArea(sim, {
      visual: "panyue_s2_aura",
      owner: caster,
      pos: caster.pos,
      radius: ctx.radius,
      duration,
      follow: caster,
    });
    addBuff(sim, caster, "shield", {
      duration,
      value: estimateDamage(ctx, "shield", { hp: "hpRatio" }),
      sourceId: caster.id,
      key: "panyue_s2",
      merge: "replace",
      onRemove(sim2, unit) {
        removeBuffsById(sim2, unit, "panyue_bulwark");
        endArea(sim2, aura, false);
      },
    });
    const damage = ctx.val("damage");
    for (const u of circleQuery(sim, caster.pos, ctx.radius, enemyFilter(caster.team))) {
      skillDamage(ctx, u, damage, "magic");
      applySlow(sim, u, ctx.val("slow"), ctx.val("slowDur"), caster, "panyue_s2");
    }
  },
});

registerSkill("panyue", "ult", {
  movement: true,
  noAnim: true,
  aimLead: skillValue1(panyue.skills.ult, "leapTime"),
  cast(ctx) {
    const { sim, caster } = ctx;
    const leapTime = ctx.val("leapTime");
    const from = { x: caster.pos.x, y: caster.pos.y };
    let telegraph: Area | null = null;
    startLeap(sim, caster, ctx.targetPos.x, ctx.targetPos.y, leapTime, (reason) => {
      removeBuffsById(sim, caster, "unstoppable", "panyue_ult");
      if (reason !== "arrived" || !caster.alive) {
        if (telegraph) endArea(sim, telegraph, false);
        return;
      }
      const at = { x: caster.pos.x, y: caster.pos.y };
      const damage = estimateDamage(ctx, "damage", { hp: "hpRatio" });
      fx(sim, "panyue_ult_land", at, caster.team, { unitId: caster.id, radius: ctx.radius });
      for (const u of circleQuery(sim, at, ctx.radius, enemyFilter(caster.team))) {
        skillDamage(ctx, u, damage, "physical");
        applyAirborne(sim, u, ctx.val("knockup"), caster);
      }
      spawnArea(sim, {
        visual: "panyue_ult_fissure",
        owner: caster,
        pos: at,
        radius: ctx.radius,
        duration: ctx.val("zoneDur"),
        tickInterval: PANYUE_FISSURE_TICK,
        firstTick: 0,
        onTick(sim2, area) {
          for (const m of circleQuery(sim2, area.pos, area.radius, enemyFilter(caster.team))) {
            applySlow(sim2, m, ctx.val("slow"), PANYUE_FISSURE_SLOW_DUR, caster, "panyue_fissure");
          }
        },
      });
    });
    const dash = caster.rt.dash;
    const dest = dash ? { x: dash.toX, y: dash.toY } : { x: caster.pos.x, y: caster.pos.y };
    addBuff(sim, caster, "unstoppable", { duration: leapTime + 0.1, sourceId: caster.id, key: "panyue_ult", merge: "replace" });
    fx(sim, "panyue_ult_leap", from, caster.team, { unitId: caster.id, from, to: { x: dest.x, y: dest.y } });
    telegraph = spawnArea(sim, {
      visual: "telegraph",
      owner: caster,
      pos: dest,
      radius: ctx.radius,
      duration: leapTime,
    });
  },
});

// --- chijin 程咬金 (bundle 75902-76031) ----------------------------------------

const chijin = heroes.chijin;
const chijinPassive = chijin.passive.values as Record<string, number>;
const chijinS1Delay = skillDelay("chijin", "s1");

registerHero("chijin", {
  onSkillCast(sim, unit, slot) {
    if (slot === "s1" || slot === "s2" || slot === "ult") {
      addBuff(sim, unit, "chijin_ember", { duration: chijinPassive.window, sourceId: unit.id, merge: "replace" });
    }
  },
  modifyBasicAttack(_sim, unit, target, mods) {
    if (!isStructure(target) && hasBuff(unit, "chijin_ember")) {
      mods.bonus += chijinPassive.damage + chijinPassive.adRatio * unit.stats.ad;
    }
  },
  onBasicAttackHit(sim, unit, target) {
    if (isStructure(target) || !hasBuff(unit, "chijin_ember")) return;
    removeBuffsById(sim, unit, "chijin_ember");
    fx(sim, "chijin_passive_hit", target.pos, unit.team, { unitId: unit.id, targetId: target.id });
    healFx(sim, unit, unit, unit.stats.maxHp * chijinPassive.healHpRatio, true);
  },
  statMods(_sim, unit, acc) {
    const blaze = findBuff(unit, "chijin_blaze");
    if (blaze) acc.asPct += blaze.value;
  },
  onTick(sim, unit) {
    if (unit.rt.act !== null) return;
    const spin = findBuff(unit, "chijin_spin");
    if (spin) setAct(sim, unit, "spin", spin.timeLeft, false);
  },
});

registerSkill("chijin", "s1", {
  aimLead: chijinS1Delay,
  cast(ctx) {
    const { sim, caster } = ctx;
    delayedDamage(ctx, chijinS1Delay, () => {
      const damage = estimateDamage(ctx, "damage", { ad: "adRatio" });
      fx(sim, "chijin_s1_slash", caster.pos, caster.team, {
        unitId: caster.id,
        dir: { x: ctx.dir.x, y: ctx.dir.y },
        radius: ctx.range,
        angle: ctx.angle,
      });
      for (const u of sectorQuery(sim, caster.pos, ctx.dir, ctx.range, ctx.angle, enemyFilter(caster.team))) {
        skillDamage(ctx, u, damage, "physical");
        applySlow(sim, u, ctx.val("slow"), ctx.val("slowDur"), caster, "chijin_s1");
      }
    });
  },
});

registerSkill("chijin", "s2", {
  movement: true,
  noAnim: true,
  lockTime: 0,
  aimSpeed: skillValue1(chijin.skills.s2, "dashSpeed"),
  cast(ctx) {
    const { sim, caster } = ctx;
    const from = { x: caster.pos.x, y: caster.pos.y };
    fx(sim, "chijin_s2_dash", from, caster.team, {
      unitId: caster.id,
      from,
      to: dashProbe(sim, caster, ctx.dir, ctx.range),
      dir: { x: ctx.dir.x, y: ctx.dir.y },
    });
    addBuff(sim, caster, "chijin_blaze", {
      duration: ctx.val("asDur"),
      value: ctx.val("asBonus"),
      sourceId: caster.id,
      merge: "replace",
    });
    startDash(sim, caster, {
      dir: ctx.dir,
      distance: ctx.range,
      speed: ctx.val("dashSpeed"),
      hitRadius: ctx.width * 0.5,
      filter: enemyFilter(caster.team),
      onHit(u) {
        skillDamage(ctx, u, estimateDamage(ctx, "damage", { ad: "adRatio" }), "physical");
      },
    });
  },
});

registerSkill("chijin", "ult", {
  noAnim: true,
  lockTime: 0,
  cast(ctx) {
    const { sim, caster } = ctx;
    const duration = ctx.val("duration");
    const tick = ctx.val("tick");
    const maxTicks = Math.round(duration / tick);
    let ticks = 0;
    fx(sim, "chijin_ult_start", caster.pos, caster.team, { unitId: caster.id });
    addBuff(sim, caster, "chijin_spin", { duration, sourceId: caster.id, merge: "replace" });
    removeBuffsById(sim, caster, "slow");
    addBuff(sim, caster, "dmg_reduction", {
      duration,
      value: ctx.val("reduction"),
      sourceId: caster.id,
      key: "chijin_ult",
      merge: "replace",
    });
    setAct(sim, caster, "spin", duration, false);
    addDisarm(sim, caster, duration);
    spawnArea(sim, {
      visual: "chijin_ult_spin",
      owner: caster,
      pos: caster.pos,
      radius: ctx.radius,
      duration,
      follow: caster,
      tickInterval: tick,
      firstTick: ctx.def ? ctx.def.castTime : 0,
      onTick(sim2, area) {
        if (ticks >= maxTicks) return;
        ticks++;
        const damage = estimateDamage(ctx, "damage", { ad: "adRatio" });
        fx(sim2, "chijin_ult_tick", area.pos, caster.team, { unitId: caster.id, radius: area.radius });
        for (const u of circleQuery(sim2, area.pos, area.radius, enemyFilter(caster.team))) {
          skillDamage(ctx, u, damage, "physical");
        }
        caster.rt.revealUntil = sim2.state.time + 1.5;
      },
    });
  },
});

// --- xingli 王昭君 (bundle 76032-76178) ----------------------------------------

const xingli = heroes.xingli;
const xingliPassive = xingli.passive.values as Record<string, number>;
const xingliS1Delay = skillDelay("xingli", "s1");
const XINGLI_METEORS = 3;
const XINGLI_METEOR_RADIUS = 1.7;
const XINGLI_ULT_EXTRA_LEAD = 0.2;

registerHero("xingli", {
  onSkillHit(sim, attacker, target) {
    if (!target.alive || isStructure(target)) return;
    const mark = addBuff(sim, target, "xingli_mark", {
      duration: xingliPassive.duration,
      maxStacks: xingliPassive.stacks,
      sourceId: attacker.id,
    });
    if (!mark || mark.stacks < xingliPassive.stacks) return;
    removeBuff(sim, target, mark);
    fx(sim, "xingli_passive_burst", target.pos, attacker.team, { unitId: attacker.id, targetId: target.id });
    let damage = target.stats.maxHp * xingliPassive.hpRatio;
    if (target.kind !== "hero") damage = Math.min(damage, xingliPassive.cap);
    applyStun(sim, target, xingliPassive.stun, attacker);
    procDamage(sim, attacker, target, damage, "magic");
  },
});

registerSkill("xingli", "s1", {
  aimSpeed: skillValue1(xingli.skills.s1, "speed"),
  aimLead: xingliS1Delay,
  cast(ctx) {
    const { sim, caster } = ctx;
    delayedDamage(ctx, xingliS1Delay, () => {
      const damage = estimateDamage(ctx, "damage", { ap: "apRatio" });
      fx(sim, "xingli_s1_cast", caster.pos, caster.team, { unitId: caster.id, dir: { x: ctx.dir.x, y: ctx.dir.y } });
      spawnDirectedProjectile(sim, {
        visual: "xingli_s1",
        owner: caster,
        from: caster.pos,
        dir: ctx.dir,
        speed: ctx.val("speed"),
        range: ctx.range,
        radius: ctx.width * 0.5,
        pierce: true,
        filter: enemyFilter(caster.team),
        onHit(sim2, _proj, target) {
          dealDamage(sim2, caster, target, damage, "magic", "skill", ctx.slot);
        },
      });
    });
  },
});

registerSkill("xingli", "s2", {
  aimLead: skillValue1(xingli.skills.s2, "delay"),
  cast(ctx) {
    const { sim, caster } = ctx;
    const pos = { x: ctx.targetPos.x, y: ctx.targetPos.y };
    const delay = ctx.val("delay");
    spawnArea(sim, {
      visual: "telegraph",
      owner: caster,
      pos,
      radius: ctx.radius,
      duration: delay,
    });
    spawnArea(sim, {
      visual: "xingli_s2_well",
      owner: caster,
      pos,
      radius: ctx.radius,
      duration: delay,
      onEnd(sim2, area, natural) {
        if (!natural) return;
        const damage = estimateDamage(ctx, "damage", { ap: "apRatio" });
        fx(sim2, "xingli_s2_burst", area.pos, caster.team, { unitId: caster.id, radius: area.radius });
        for (const u of circleQuery(sim2, area.pos, area.radius, enemyFilter(caster.team))) {
          skillDamage(ctx, u, damage, "magic");
          if (u.alive) {
            pullToward(sim2, u, area.pos, ctx.val("pull"));
            applySlow(sim2, u, ctx.val("slow"), ctx.val("slowDur"), caster, "xingli_s2");
          }
        }
      },
    });
  },
});

/** Uniform disc point for meteor visuals (original `lq`, bundle 76120). Draws
 * from the SIM rng — part of the deterministic stream. */
function meteorPoint(sim: Sim, center: Vec, radius: number): Vec {
  const dist = Math.sqrt(sim.rng.next()) * Math.max(0, radius - XINGLI_METEOR_RADIUS * 0.5);
  const angle = sim.rng.next() * Math.PI * 2;
  return { x: center.x + Math.cos(angle) * dist, y: center.y + Math.sin(angle) * dist };
}

function xingliUltWave(ctx: CastCtx, caster: Unit, center: Vec, radius: number, interval: number): void {
  const { sim } = ctx;
  const damage = estimateDamage(ctx, "damage", { ap: "apRatio" });
  for (let i = 0; i < XINGLI_METEORS; i++) {
    const point = meteorPoint(sim, center, radius);
    const emitFx = () => fx(sim, "xingli_meteor", point, caster.team, { unitId: caster.id, radius: XINGLI_METEOR_RADIUS });
    if (i === 0) emitFx();
    else sim.schedule((interval * i) / XINGLI_METEORS, emitFx);
  }
  for (const u of circleQuery(sim, center, radius, enemyFilter(caster.team))) {
    skillDamage(ctx, u, damage, "magic");
    applySlow(sim, u, ctx.val("slow"), ctx.val("slowDur"), caster, "xingli_ult");
  }
}

registerSkill("xingli", "ult", {
  aimLead: skillValue1(xingli.skills.ult, "delay") + XINGLI_ULT_EXTRA_LEAD,
  cast(ctx) {
    const { sim, caster } = ctx;
    const pos = { x: ctx.targetPos.x, y: ctx.targetPos.y };
    const duration = ctx.val("duration");
    const waves = ctx.val("waves");
    const interval = duration / waves;
    fx(sim, "xingli_ult_cast", caster.pos, caster.team, { unitId: caster.id });
    spawnArea(sim, {
      visual: "telegraph",
      owner: caster,
      pos,
      radius: ctx.radius,
      duration: ctx.val("delay"),
      onEnd(sim2, _area, natural) {
        if (!natural) return;
        let fired = 1;
        const storm = spawnArea(sim2, {
          visual: "xingli_ult_storm",
          owner: caster,
          pos,
          radius: ctx.radius,
          duration,
          tickInterval: interval,
          onTick(_sim3, area2) {
            if (fired >= waves) return;
            fired++;
            xingliUltWave(ctx, caster, area2.pos, area2.radius, interval);
          },
        });
        xingliUltWave(ctx, caster, storm.pos, storm.radius, interval);
      },
    });
  },
});

// --- fengling 李广 (bundle 76179-76303) ----------------------------------------

const fengling = heroes.fengling;
const fenglingPassive = fengling.passive.values as Record<string, number>;
const fenglingS1Delay = skillDelay("fengling", "s1");
const FENGLING_ULT_EXTRA_LEAD = 0.2;

registerHero("fengling", {
  statMods(_sim, unit, acc) {
    const stacks = buffStacks(unit, "fengling_gale");
    if (stacks <= 0) return;
    acc.asPct += stacks * fenglingPassive.asPerStack;
    if (stacks >= fenglingPassive.maxStacks) acc.movePct += fenglingPassive.haste;
  },
  modifyBasicAttack(_sim, unit, target, mods) {
    if (isStructure(target)) return;
    if (buffStacks(unit, "fengling_gale") >= fenglingPassive.maxStacks) {
      mods.bonus += fenglingPassive.bonus + fenglingPassive.bonusPerLevel * unit.level!;
    }
    if (hasBuff(unit, "fengling_crit")) mods.forceCrit = true;
  },
  onBasicAttackHit(sim, unit, target) {
    addBuff(sim, unit, "fengling_gale", {
      duration: fenglingPassive.duration,
      maxStacks: fenglingPassive.maxStacks,
      sourceId: unit.id,
    });
    if (!isStructure(target)) removeBuffsById(sim, unit, "fengling_crit");
  },
});

registerSkill("fengling", "s1", {
  aimSpeed: skillValue1(fengling.skills.s1, "speed"),
  aimLead: fenglingS1Delay,
  cast(ctx) {
    const { sim, caster } = ctx;
    delayedDamage(ctx, fenglingS1Delay, () => {
      const damage = estimateDamage(ctx, "damage", { ad: "adRatio" });
      fx(sim, "fengling_s1_cast", caster.pos, caster.team, { unitId: caster.id, dir: { x: ctx.dir.x, y: ctx.dir.y } });
      spawnDirectedProjectile(sim, {
        visual: "fengling_s1",
        owner: caster,
        from: caster.pos,
        dir: ctx.dir,
        speed: ctx.val("speed"),
        range: ctx.range,
        radius: ctx.width * 0.5,
        pierce: true,
        filter: enemyFilter(caster.team),
        onHit(sim2, _proj, target) {
          if (target.kind !== "hero") {
            dealDamage(sim2, caster, target, damage * ctx.val("minionRatio"), "physical", "skill", ctx.slot);
            return false;
          }
          dealDamage(sim2, caster, target, damage, "physical", "skill", ctx.slot);
          applySlow(sim2, target, ctx.val("slow"), ctx.val("slowDur"), caster, "fengling_s1");
          return true;
        },
      });
    });
  },
});

registerSkill("fengling", "s2", {
  aim: "facing",
  movement: true,
  noAnim: true,
  lockTime: 0,
  cast(ctx) {
    const { sim, caster } = ctx;
    const from = { x: caster.pos.x, y: caster.pos.y };
    fx(sim, "fengling_s2_dash", from, caster.team, {
      unitId: caster.id,
      from,
      to: dashProbe(sim, caster, ctx.dir, ctx.range),
      dir: { x: ctx.dir.x, y: ctx.dir.y },
    });
    startDash(sim, caster, {
      dir: ctx.dir,
      distance: ctx.range,
      speed: ctx.val("dashSpeed"),
      onEnd() {
        if (!caster.alive) return;
        applyHaste(sim, caster, ctx.val("haste"), ctx.val("hasteDur"), caster, "fengling_s2");
        addBuff(sim, caster, "fengling_crit", { duration: ctx.val("critWindow"), sourceId: caster.id, merge: "replace" });
      },
    });
  },
});

registerSkill("fengling", "ult", {
  aimLead: skillValue1(fengling.skills.ult, "delay") + FENGLING_ULT_EXTRA_LEAD,
  cast(ctx) {
    const { sim, caster } = ctx;
    const pos = { x: ctx.targetPos.x, y: ctx.targetPos.y };
    const duration = ctx.val("duration");
    const tick = ctx.val("tick");
    const maxTicks = Math.round(duration / tick);
    fx(sim, "fengling_ult_cast", caster.pos, caster.team, { unitId: caster.id });
    spawnArea(sim, {
      visual: "telegraph",
      owner: caster,
      pos,
      radius: ctx.radius,
      duration: ctx.val("delay"),
      onEnd(sim2, _area, natural) {
        if (!natural) return;
        let ticks = 0;
        const rainWave = (rainArea: Area) => {
          ticks++;
          const damage = estimateDamage(ctx, "damage", { ad: "adRatio" });
          fx(sim2, "fengling_ult_tick", rainArea.pos, caster.team, { unitId: caster.id, radius: rainArea.radius });
          for (const u of circleQuery(sim2, rainArea.pos, rainArea.radius, enemyFilter(caster.team))) {
            skillDamage(ctx, u, damage, "physical");
            applySlow(sim2, u, ctx.val("slow"), ctx.val("slowDur"), caster, "fengling_ult");
          }
        };
        const rain = spawnArea(sim2, {
          visual: "fengling_ult_rain",
          owner: caster,
          pos,
          radius: ctx.radius,
          duration,
          tickInterval: tick,
          onTick(_sim3, rainArea) {
            if (ticks < maxTicks) rainWave(rainArea);
          },
        });
        rainWave(rain);
      },
    });
  },
});

// --- yeque 荆轲 (bundle 76304-76432) -------------------------------------------

const yeque = heroes.yeque;
const yequePassive = yeque.passive.values as Record<string, number>;
const yequeS2Delay = skillDelay("yeque", "s2");
const YEQUE_SHADOW_DURATION = 3;
const YEQUE_BLINK_PAD = 0.3;

registerHero("yeque", {
  modifyDamageDealt(_sim, _unit, target, meta) {
    if (isStructure(target)) return;
    if (target.hp < target.stats.maxHp * yequePassive.threshold) meta.amount *= 1 + yequePassive.bonus;
    if (target.kind === "monster") meta.amount *= 1 + yequePassive.monsterBonus;
  },
  onTakedown(sim, unit) {
    zeroCooldown(unit, "s1");
    zeroCooldown(unit, "s2");
    if (unit.alive) {
      healFx(sim, unit, unit, unit.stats.maxHp * yequePassive.healHpRatio, true);
      addBuff(sim, unit, "yeque_shadow", { duration: YEQUE_SHADOW_DURATION, sourceId: unit.id, merge: "replace" });
    }
  },
});

registerSkill("yeque", "s1", {
  movement: true,
  noAnim: true,
  lockTime: 0,
  aimSpeed: skillValue1(yeque.skills.s1, "dashSpeed"),
  cast(ctx) {
    const { sim, caster } = ctx;
    const from = { x: caster.pos.x, y: caster.pos.y };
    let heroHit = false;
    fx(sim, "yeque_s1_dash", from, caster.team, {
      unitId: caster.id,
      from,
      to: dashProbe(sim, caster, ctx.dir, ctx.range),
      dir: { x: ctx.dir.x, y: ctx.dir.y },
    });
    startDash(sim, caster, {
      dir: ctx.dir,
      distance: ctx.range,
      speed: ctx.val("dashSpeed"),
      hitRadius: ctx.width * 0.5,
      filter: enemyFilter(caster.team),
      onHit(u) {
        const isHero = u.kind === "hero";
        skillDamage(ctx, u, estimateDamage(ctx, "damage", { ad: "adRatio" }), "physical");
        if (isHero && !heroHit) {
          heroHit = true;
          refundCooldown(caster, "s1", ctx.val("refund"));
        }
      },
    });
  },
});

registerSkill("yeque", "s2", {
  aimSpeed: skillValue1(yeque.skills.s2, "speed"),
  aimLead: yequeS2Delay,
  cast(ctx) {
    const { sim, caster } = ctx;
    delayedDamage(ctx, yequeS2Delay, () => {
      const damage = estimateDamage(ctx, "damage", { ad: "adRatio" });
      const blades = Math.round(ctx.val("blades"));
      const spread = ctx.val("spread");
      const base = Math.atan2(ctx.dir.y, ctx.dir.x);
      const hit = new Set<number>();
      fx(sim, "yeque_s2_cast", caster.pos, caster.team, { unitId: caster.id, dir: { x: ctx.dir.x, y: ctx.dir.y } });
      for (let i = 0; i < blades; i++) {
        const angle = base + (i - (blades - 1) * 0.5) * spread;
        spawnDirectedProjectile(sim, {
          visual: "yeque_s2",
          owner: caster,
          from: caster.pos,
          dir: { x: Math.cos(angle), y: Math.sin(angle) },
          speed: ctx.val("speed"),
          range: ctx.range,
          radius: ctx.width * 0.5,
          filter: enemyFilter(caster.team),
          onHit(sim2, _proj, target) {
            const ratio = hit.has(target.id) ? ctx.val("repeatRatio") : 1;
            hit.add(target.id);
            dealDamage(sim2, caster, target, damage * ratio, "physical", "skill", ctx.slot);
            applySlow(sim2, target, ctx.val("slow"), ctx.val("slowDur"), caster, "yeque_s2");
          },
        });
      }
    });
  },
});

registerSkill("yeque", "ult", {
  movement: true,
  cast(ctx) {
    const { sim, caster } = ctx;
    const target = ctx.target;
    if (!target) return;
    const from = { x: caster.pos.x, y: caster.pos.y };
    fx(sim, "yeque_ult_vanish", from, caster.team, { unitId: caster.id, targetId: target.id });
    addBuff(sim, caster, "untargetable", {
      duration: ctx.val("vanish"),
      sourceId: caster.id,
      key: "yeque_ult",
      merge: "replace",
      onExpire() {
        if (!caster.alive || !target.alive || sim.byId.get(target.id) !== target) return;
        const angle = target.facing + Math.PI;
        const offset = target.radius + caster.radius + YEQUE_BLINK_PAD;
        const to = { ...blinkTo(sim, caster, target.pos.x + Math.cos(angle) * offset, target.pos.y + Math.sin(angle) * offset) };
        face(caster, target.pos.x, target.pos.y);
        fx(sim, "yeque_ult_strike", target.pos, caster.team, { unitId: caster.id, targetId: target.id, from, to });
        const damage = estimateDamage(ctx, "damage", { ad: "adRatio" }) + ctx.val("missingRatio") * (target.stats.maxHp - target.hp);
        skillDamage(ctx, target, damage, "physical");
      },
    });
  },
});

// --- summoners (bundle 75454-75528) --------------------------------------------

const HEAL_TICK = 0.5;

registerSummoner("recall", {
  canCast: (_sim, unit) => (hasBuff(unit, "recall") ? "disabled" : null),
  cast(ctx) {
    const { sim, caster } = ctx;
    stopMove(caster);
    caster.h!.atkOrder = false;
    addBuff(sim, caster, "recall", {
      duration: summoners.recall.channel!,
      sourceId: caster.id,
      merge: "replace",
      onExpire: (sim2, unit) => finishRecall(sim2, unit),
    });
    setAct(sim, caster, "channel", 0, false);
    fx(sim, "recall_start", caster.pos, caster.team, { unitId: caster.id });
  },
});

registerSummoner("heal", {
  cast(ctx) {
    const { sim, caster } = ctx;
    const ticks = Math.round(summoners.heal.duration! / HEAL_TICK);
    addBuff(sim, caster, "restore", {
      duration: summoners.heal.duration!,
      sourceId: caster.id,
      merge: "replace",
      tickInterval: HEAL_TICK,
      onTick(sim2, unit) {
        heal(sim2, unit, unit, unit.stats.maxHp * summoners.heal.hpRatio! / ticks);
        unit.mana = Math.min(unit.stats.maxMana, unit.mana + unit.stats.maxMana * summoners.heal.manaRatio! / ticks);
      },
    });
    fx(sim, "heal", caster.pos, caster.team, { unitId: caster.id });
  },
});

registerSummoner("flash", {
  aim: "facing",
  cast(ctx) {
    const { sim, caster, dir } = ctx;
    const from = { x: caster.pos.x, y: caster.pos.y };
    const to = teleportNearestFree(sim, caster, from.x + dir.x * summoners.flash.range!, from.y + dir.y * summoners.flash.range!);
    fx(sim, "flash", to, caster.team, {
      unitId: caster.id,
      from,
      to: { x: to.x, y: to.y },
      dir: { x: dir.x, y: dir.y },
    });
  },
});
