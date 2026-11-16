// GENERATED FILE — mechanical port of rotating gameplay tips pool GH + control hints VH + loading mixer WH (bundle 62937-62948).
// Source: recon/original/bundle.pretty.js lines 62937-62948
// (regenerate with: node tools/gen-hud.mjs). Minified identifiers are kept
// verbatim so the bundle text stays diffable; behavior parity is the goal.
// @ts-nocheck


export { GH };
export { VH };
export { WH };

const GH = ["摧毁敌方水晶才算胜利——别只顾着击杀，记得带兵线推塔。", "防御塔会优先攻击小兵：等己方兵线进塔，再去攻击塔下的敌人。", "每条路要按 一塔 → 二塔 → 高地塔 的顺序拆，前面的没破，后面的塔和水晶打不动。", "补到最后一击可获得全额金币，只是站在附近只能拿到三成多。", "草丛可以隐藏身形，但在草里出手会暴露 1.5 秒。", "金币够了会自动购买推荐装备；想自己挑，随时打开商店。", "打掉蓝buff：技能冷却更短、回蓝更快；打掉红buff：普攻附带灼烧和减速。", "河道巨龙给全队金币和经验；星陨巨灵让全队变强、小兵也更猛。别一个人去打，等队友一起。", "残血别硬撑：回城要原地站 5 秒才能回到泉水，移动、攻击或受伤都会打断。", "被防御塔连续命中，伤害会越打越高——及时退出攻击范围。", "连杀会抬高你的赏金，被终结时对手将获得额外金币。", "樊哙的大盾最扛打：让他先冲，其他人跟上。", "程咬金放完技能后的下一下普攻会回血，换血别光放技能。", "王昭君的技能打中同一个人三次会眩晕，被她连中两下就该躲了。", "李广站着不动连续射击会越射越快，优先打断他。", "荆轲专挑残血下手：血量低于四成时离他远一点。"],
    VH = {
        kbm: ["按住 Q / E / R 能看到技能范围，松开施放；按住时点鼠标右键或按 Esc 取消。", "鼠标右键点地面移动、点敌人攻击；按空格会自动打最合适的目标。"],
        touch: ["轻点技能键会自动瞄准；按住拖动可以自己瞄准，拖到「取消」圈里松手就不放。", "原地按住技能键不动，可以看这个技能的说明。"]
    };

function WH(n) {
    const t = GH.slice(),
        e = VH[n],
        s = Math.floor(t.length / (e.length + 1));
    return e.forEach((i, a) => t.splice((a + 1) * s + a, 0, i)), t
}
