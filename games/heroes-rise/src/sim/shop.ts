import { HERO_IDS, heroes, items } from "../data/index";
import { aggregateStats } from "./buffs";
import type { Sim, Unit } from "./types";
import { rebuildHooks } from "./itemHooks";

export const SELL_RATIO = 0.6;

/** Cheapest build-item price across every hero (original `xG`, bundle 67410);
 * the bot autobuy's gold gate. */
export const MIN_BUILD_COST = Math.min(...HERO_IDS.flatMap((h) => heroes[h].build.map((t) => items[t].cost)));

/** Current boots item in the inventory, or null (original `Dm`, bundle 67295). */
function bootsSlot(hero: Unit): string | null {
  let found: string | null = null;
  for (const id of hero.items!) if (id && items[id].category === "boots") found = id;
  return found;
}

/** Next unpurchased build item (original `$f`, bundle 67301). Null when the
 * boots stage blocks (owning a tier-2 pair or buying tier-1 over it) or when
 * the inventory is full behind an unpurchased boots upgrade. */
export function nextBuildItem(hero: Unit): string | null {
  const build = heroes[hero.heroId!].build;
  const slots = hero.items!;
  const boots = bootsSlot(hero);
  const full = slots.indexOf(null) < 0;
  const used = slots.map(() => false);
  let bootsBlocked = false;
  for (const id of build) {
    const def = items[id];
    if (def.category === "boots") {
      if (boots && (items[boots].tier === 2 || def.tier === 1)) continue;
      return bootsBlocked && !boots ? null : id;
    }
    let owned = false;
    for (let i = 0; i < slots.length; i++) {
      if (!used[i] && slots[i] === id) {
        used[i] = true;
        owned = true;
        break;
      }
    }
    if (!owned) {
      if (!full) return id;
      bootsBlocked = true;
    }
  }
  return null;
}

/** Effective buy price, crediting the tier-1 boots refund (original `Gf`). */
export function buyCost(hero: Unit, itemId: string): number {
  const def = items[itemId];
  if (def.category === "boots") {
    const boots = bootsSlot(hero);
    if (boots) return def.cost - Math.floor(items[boots].cost * SELL_RATIO);
  }
  return def.cost;
}

/** Would `itemId` find a slot right now? (original `zm`). */
export function hasSlotFor(hero: Unit, itemId: string): boolean {
  const def = items[itemId];
  if (def.category === "boots") {
    const boots = bootsSlot(hero);
    if (boots) return def.tier !== 1 && boots !== itemId;
  }
  return hero.items!.indexOf(null) >= 0;
}

/** Is `itemId` part of the hero's recommended build? (original `Tk`). */
export function isBuildItem(heroId: string, itemId: string): boolean {
  return heroes[heroId as "panyue"].build.includes(itemId);
}

/** Buy (original `cS`, bundle 74807). Boots rule: one pair only; a tier-2 buy
 * over tier-1 refunds 60%. Rejects emit to the owning player only. */
export function buyItem(sim: Sim, hero: Unit, itemId: string, auto = false): boolean {
  const def = items[itemId];
  if (!def) return false;
  const slots = hero.items!;
  let cost = def.cost;
  let slot = -1;
  if (def.category === "boots") {
    const boots = slots.findIndex((s) => s !== null && items[s].category === "boots");
    if (boots >= 0) {
      const old = items[slots[boots]!];
      if (def.tier === 1 || old.id === itemId) return rejectBuy(sim, hero, "full", auto);
      slot = boots;
      cost -= Math.floor(old.cost * SELL_RATIO);
    }
  }
  if (slot < 0) slot = slots.indexOf(null);
  if (slot < 0) return rejectBuy(sim, hero, "full", auto);
  if (hero.gold! < cost) return rejectBuy(sim, hero, "gold", auto);
  hero.gold! -= cost;
  slots[slot] = itemId;
  rebuildHooks(sim, hero);
  aggregateStats(sim, hero);
  if (auto) sim.emit({ type: "itemBought", unitId: hero.id, itemId, auto: true });
  else sim.emit({ type: "itemBought", unitId: hero.id, itemId });
  return true;
}

function rejectBuy(sim: Sim, hero: Unit, reason: string, auto: boolean): false {
  if (hero.isPlayer && !auto) sim.emit({ type: "reject", unitId: hero.id, reason });
  return false;
}

/** Sell slot `index` at 60% (original `bj`, bundle 74833). Selling a build item
 * silently turns autoBuy off. */
export function sellItem(sim: Sim, hero: Unit, index: number): boolean {
  if (!Number.isInteger(index) || index < 0 || index >= hero.items!.length) return false;
  const id = hero.items![index];
  if (!id) return false;
  hero.gold! += Math.floor(items[id].cost * SELL_RATIO);
  hero.items![index] = null;
  if (hero.autoBuy && isBuildItem(hero.heroId!, id)) hero.autoBuy = false;
  rebuildHooks(sim, hero);
  aggregateStats(sim, hero);
  return true;
}

/** Sim-side auto-buy every 15 ticks, even while dead (original `_j`, bundle 74839). */
export function simAutoBuy(sim: Sim, hero: Unit): void {
  const next = nextBuildItem(hero);
  if (!next || !hasSlotFor(hero, next) || hero.gold! < buyCost(hero, next)) return;
  buyItem(sim, hero, next, true);
}

/** Bot-side auto-buy inside think() (original `uV`, bundle 70777): same planner,
 * separate gold gate, buys through the command path. */
export function botAutoBuy(sim: Sim, hero: Unit): boolean {
  if (hero.gold! < MIN_BUILD_COST) return false;
  const next = nextBuildItem(hero);
  if (!next || hero.gold! < buyCost(hero, next)) return false;
  sim.command(hero.id, { type: "buy", itemId: next } as never);
  return true;
}
