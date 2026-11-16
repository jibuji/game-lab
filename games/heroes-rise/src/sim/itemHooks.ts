import { items } from "../data/index";
import { addBuff } from "./buffs";
import { dealDamage } from "./combat";
import { heroHookSet, type HeroHooks } from "./hooks";
import type { Sim, Unit } from "./types";

const SPELL_SHIELD_HP = 0.35;
const SPELL_SHIELD_CD = 60;
const OOC_REGEN_DELAY = 5;

/** Structure guard (original `Ss`, bundle 73148). */
function isStructureUnit(u: Unit): boolean {
  return u.kind === "tower" || u.kind === "core";
}

/** Per-hero cooldown map gate (original `eq`, bundle 75709). */
function cooldownGate(sim: Sim, unit: Unit, key: string, cd: number): boolean {
  const now = sim.state.time;
  const until = unit.h!.cooldowns.get(key) ?? -Infinity;
  if (now < until) return false;
  unit.h!.cooldowns.set(key, now + cd);
  return true;
}

/** Item passive factories (original `ql` registry, bundle 76439-76473). */
const ITEM_PASSIVES: Record<string, (item: { value: number; value2?: number }) => HeroHooks> = {
  onhit_magic: (item) => ({
    modifyBasicAttack: (_sim, _attacker, target, mods) => {
      if (!isStructureUnit(target)) mods.bonusMagic += item.value;
    },
  }),
  thorns: (item) => ({
    onDamageTaken: (sim, target, attacker, amount, meta) => {
      if (meta.kind !== "basic" || !attacker || !attacker.alive || isStructureUnit(attacker)) return;
      dealDamage(sim, target, attacker, amount * item.value, "magic", "proc");
    },
  }),
  spell_slow: (item) => ({
    onSkillHit: (sim, attacker, target) => {
      if (!target.alive) return;
      addBuff(sim, target, "slow", {
        duration: item.value2 ?? 0,
        value: item.value,
        sourceId: attacker ? attacker.id : -1,
        key: "item_frost",
      });
    },
  }),
  regen_ooc: (item) => ({
    onTick: (sim, unit, dt) => {
      if (unit.inCombat || unit.hp >= unit.stats.maxHp) return;
      if (sim.state.time - unit.lastHitTime < OOC_REGEN_DELAY) return;
      unit.hp = Math.min(unit.stats.maxHp, unit.hp + unit.stats.maxHp * item.value * dt);
    },
  }),
  cripple_aura: (item) => ({
    onDamageTaken: (sim, target, attacker, _amount, meta) => {
      if (meta.kind !== "basic" || !attacker || !attacker.alive || isStructureUnit(attacker)) return;
      addBuff(sim, attacker, "attack_speed", {
        duration: item.value2 ?? 0,
        value: -item.value,
        sourceId: target.id,
        key: "item_cripple",
        merge: "replace",
      });
    },
  }),
  execute_bonus: (item) => ({
    modifyDamageDealt: (_sim, _attacker, target, meta) => {
      if (isStructureUnit(target)) return;
      if (target.hp < target.stats.maxHp * (item.value2 ?? 0)) meta.amount *= 1 + item.value;
    },
  }),
  spell_shield: (item) => ({
    onDamageTaken: (sim, target) => {
      if (!target.alive || target.hp >= target.stats.maxHp * SPELL_SHIELD_HP) return;
      if (!cooldownGate(sim, target, "item_spell_shield", SPELL_SHIELD_CD)) return;
      addBuff(sim, target, "shield", {
        duration: 4,
        value: item.value + (item.value2 ?? 0) * target.level!,
        sourceId: target.id,
        key: "item_spell_shield",
        merge: "replace",
      });
    },
  }),
};

const hookCache = new Map<string, HeroHooks>();

function itemHook(itemId: string): HeroHooks | null {
  const passive = items[itemId]?.passive;
  if (!passive) return null;
  let hooks = hookCache.get(passive.id);
  if (!hooks) {
    const factory = ITEM_PASSIVES[passive.id];
    if (!factory) return null;
    hooks = factory(passive);
    hookCache.set(passive.id, hooks);
  }
  return hooks;
}

/** Full hook list: hero passive first, then one hook per item passive id,
 * deduped (original `rS`, bundle 74788). */
export function rebuildHooks(sim: Sim, hero: Unit): void {
  const hooks: HeroHooks[] = [];
  const heroSet = hero.heroId ? heroHookSet(hero.heroId) : undefined;
  if (heroSet) hooks.push(heroSet);
  const seen = new Set<string>();
  for (const id of hero.items!) {
    if (!id) continue;
    const passive = items[id]?.passive;
    if (!passive || seen.has(passive.id)) continue;
    const itemHooks = itemHook(id);
    if (itemHooks) {
      seen.add(passive.id);
      hooks.push(itemHooks);
    }
  }
  hero.h!.hooks = hooks;
  void sim;
}
