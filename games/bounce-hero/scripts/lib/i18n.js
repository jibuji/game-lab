// Two languages: zh (简体中文) and en. A player's pick lives in player.state.lang; with none, the browser's language decides
// (zh* → zh, anything else → en), and the HUD reports it to the game as state.langAuto so the 3D pop texts match.
export const langOf = (s) => (s?.lang === "zh" || s?.lang === "en" ? s.lang : s?.langAuto === "en" ? "en" : s?.langAuto === "zh" ? "zh" : "zh");

export const LEVEL_EN = ["", "Boot Camp", "Street Corner", "Robots Arrive", "Red Light", "Two Lanes", "Rush Hour", "Super Monsters", "Overpass", "Tunnel Mouth", "Crossroad Fort",
  "Rainy Block", "Steel Convoy", "Night Patrol", "Old Factory", "Purple Storm", "Highway Lockdown", "City Heart", "Last Line", "Iron Tide", "Final Battle"];

export const CARDS_EN = {
  pierce: { name: "Piercing Rounds", desc: "25% of shots become piercing: 55% chance to pass through a monster, can chain, +20% damage per extra monster (upgrades raise the chance)" },
  freeze: { name: "Frost Rounds", desc: "20% of shots freeze the first monster hit for 1 turn: it can't move or shoot (+10% chance, +1 turn per level)" },
  blast: { name: "Blast Rounds", desc: "15% of shots explode on every hit for 40% splash damage to the 8 cells around (+8% chance, +15% splash per level)" },
  chain: { name: "Lightning Rounds", desc: "15% of shots arc to the 2 nearest monsters for 75% damage (+8% chance, +1 jump per level)" },
  poison: { name: "Venom Rounds", desc: "20% of shots stack poison: 5% max HP per stack per turn, up to 5 stacks (+10% chance, +1% per level)" },
  burn: { name: "Fire Rounds", desc: "Enemies take fire damage each turn (35% of shot damage per level)" },
  rocket: { name: "Death Rocket", desc: "Each kill fires a rocket at a random enemy (3x shot damage, +2x per level)" },
  vigor: { name: "Fitness", desc: "Max HP +30% of starting HP, and heal it" },
  strong: { name: "Tough", desc: "+1% max HP every turn, up to +50% total (+1% per turn per level)" },
  power: { name: "Power", desc: "Shot damage +25%" },
  multi: { name: "Split Shot", desc: "Fire 2 more shots each turn" },
  crit: { name: "Critical", desc: "Crit chance +12%, crits deal 2.5x damage" },
  heal: { name: "First Aid", desc: "Heal 40% of max HP now" },
};

// the 3D pop texts scripts/game.js throws, zh → en
const POP = [[/^召唤小弟!$/, "Summon!"], [/^光球雨!$/, "Orb Rain!"], [/^全员护盾!$/, "Shields Up!"], [/^击败BOSS!$/, "BOSS DOWN!"], [/^技能补给!$/, "Bonus Card!"],
  [/^穿透×(\d+)$/, "Pierce ×$1"], [/^连弹×(\d+)$/, "Bounce ×$1"], [/^新纪录!$/, "New Record!"], [/^满血$/, "Full HP"], [/^冰冻(\d+)回合$/, "Frozen $1"], [/^上限\+(.*)$/, "Max +$1"]];
export function popText(lang, text) {
  if (lang !== "en" || typeof text !== "string") return text;
  for (const [re, en] of POP) if (re.test(text)) return text.replace(re, en);
  return text;
}
