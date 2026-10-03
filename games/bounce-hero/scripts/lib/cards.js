// the skill cards: id -> name, line, max level. Numbers in the lines match scripts/game.js and tuning.yml.
export const CARDS = {
  pierce: { name: "穿甲弹", desc: "25%的子弹变为穿甲弹，撞到怪物时55%几率穿透，可连穿多只，每多穿一只伤害+20%（升级提高几率）", max: 4, icon: "🎯" },
  freeze: { name: "冰冻弹", desc: "20%的子弹变为冰冻弹，冻住第一只碰到的怪物1回合，冻住的怪不前进不射击（每级+10%几率、+1回合）", max: 3, icon: "❄️" },
  blast:  { name: "爆裂弹", desc: "15%的子弹变为爆裂弹，每次命中对周围8格造成40%溅射伤害（每级+8%几率、+15%溅射）", max: 3, icon: "💣" },
  chain:  { name: "闪电弹", desc: "15%的子弹变为闪电弹，命中时闪电跳向最近的2只怪物，造成75%伤害（每级+8%几率、多跳1只）", max: 3, icon: "🌩" },
  poison: { name: "毒液弹", desc: "20%的子弹变为毒液弹，命中叠加毒层，每层每回合扣5%最大血量，最多5层（每级+10%几率、+1%）", max: 3, icon: "🧪" },
  burn:   { name: "燃烧弹", desc: "使敌人每回合受到火焰伤害（每级 35% 子弹伤害）", max: 3, icon: "🔥" },
  rocket: { name: "死亡火箭", desc: "击败敌人时，对随机敌人发射一枚死亡火箭（3 倍子弹伤害，每级 +2 倍）", max: 3, icon: "🚀" },
  vigor:  { name: "强身健体", desc: "血量上限提升初始血量的30%，并回复", max: 5, icon: "💪" },
  strong: { name: "强壮", desc: "每回合增加1%的血量上限，累计最高+50%（每级每回合+1%）", max: 3, icon: "🛡" },
  power:  { name: "力量", desc: "子弹伤害 +25%", max: 9, icon: "⚡" },
  multi:  { name: "分裂", desc: "每回合多发射 2 颗子弹", max: 9, icon: "✨" },
  crit:   { name: "暴击", desc: "暴击率 +12%，暴击 2.5 倍伤害", max: 4, icon: "💥" },
  heal:   { name: "急救", desc: "立即恢复 40% 最大生命", max: 99, icon: "💚" },
};
