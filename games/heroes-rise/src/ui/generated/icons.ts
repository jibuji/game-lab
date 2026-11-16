// GENERATED FILE — mechanical port of SVG icon kit: item list helpers IB/Yh + reject copy PB + role/lane icons aH/oH + buff copy FB + item icons tH/Po + summoner icons YB/K1 + skill icon builders Ia + glyph registry Vt/rH + text escape ks + tag chips ty/ck/lk + cast text X1/Y1/OB/UB + portrait element Zh + prewarm pH + skill face cH (bundle 60482-61663).
// Source: recon/original/bundle.pretty.js lines 60482-61663
// (regenerate with: node tools/gen-hud.mjs). Minified identifiers are kept
// verbatim so the bundle text stays diffable; behavior parity is the goal.
// @ts-nocheck
import { HERO_IDS as kr, heroes as Se, items as ln, jungleConfig as yn, summoners as ea } from "../../data";
import { _e, z } from "./uiKit";
import { Br, z0 } from "./skillText";
import { Jx } from "./hudData";

export { IB };
export { Yh };
export { PB };
export { Ps };
export { v1 };
export { DB };
export { Pl };
export { _3 };
export { zB };
export { NB };
export { FB };
export { UB };
export { OB };
export { X1 };
export { Y1 };
export { J8 };
export { tk };
export { ek };
export { BB };
export { w3 };
export { u4 };
export { p4 };
export { E2 };
export { m4 };
export { B0 };
export { Hn };
export { Ln };
export { nk };
export { fn };
export { Vo };
export { HB };
export { Kh };
export { dn };
export { Is };
export { hn };
export { Mr };
export { Wo };
export { wl };
export { je };
export { We };
export { xe };
export { Rs };
export { b1 };
export { g4 };
export { on };
export { A2 };
export { Up };
export { Op };
export { x4 };
export { y4 };
export { $B };
export { pn };
export { Bp };
export { Hp };
export { GB };
export { an };
export { R2 };
export { v4 };
export { VB };
export { Ge };
export { WB };
export { b4 };
export { jB };
export { Cn };
export { $p };
export { Gp };
export { qB };
export { XB };
export { Ia };
export { YB };
export { K1 };
export { Mi };
export { sk };
export { ik };
export { ak };
export { _4 };
export { KB };
export { w4 };
export { ok };
export { Pe };
export { ZB };
export { QB };
export { JB };
export { C2 };
export { tH };
export { Po };
export { Ye };
export { Ne };
export { eH };
export { M3 };
export { Vp };
export { Zx };
export { M4 };
export { nH };
export { sH };
export { iH };
export { Vt };
export { aH };
export { Ar };
export { oH };
export { k3 };
export { S3 };
export { T3 };
export { Ys };
export { Eo };
export { Hs };
export { k4 };
export { S4 };
export { rH };
export { lH };
export { cH };
export { Ml };
export { Tf };
export { fH };
export { Ad };
export { dH };
export { hH };
export { hh };
export { uH };
export { Z1 };
export { Zh };
export { pH };
export { T4 };
export { rk };
export { kl };
export { ks };
export { Qx };

const     IB = Object.values(ln),
    Yh = .6,
    PB = {
        cooldown: "技能冷却中",
        mana: "法力不足",
        disabled: "当前无法行动",
        no_target: "没有可用目标",
        gold: "金币不足",
        full: "装备栏已满"
    },
    Ps = n => `${Math.round(n*100)}%`,
    v1 = {
        top: "上路",
        mid: "中路",
        bot: "下路"
    },
    DB = {
        1: "一塔",
        2: "二塔",
        3: "高地塔"
    },
    Pl = (n, t) => `${v1[n]}${DB[t]}`;

function _3(n) {
    return n.x + n.y < 0 ? "左上河道" : "右下河道"
}

function zB(n, t) {
    const e = yn,
        s = t ? "全队" : "敌方全队";
    return n === "abyss_drake" ? `${s} +${e.drakeTeamGold} 金币 +${e.drakeTeamXp} 经验` : n === "star_colossus" ? t ? `全队 ${e.blessingDuration} 秒内伤害 +${Ps(e.blessingDamage)}、持续回血、小兵更强` : `敌方全队 ${e.blessingDuration} 秒内更强，先避一避` : t ? "全队获得奖励" : "敌方获得奖励"
}
const NB = {
        frost_insight: `拿到蓝buff：冷却缩减 +${Ps(yn.frostCdr)}，回蓝更快(${yn.buffDuration} 秒)`,
        ember_might: `拿到红buff：普攻附带灼烧和减速(${yn.buffDuration} 秒)`
    },
    FB = {
        stun: () => "无法移动、攻击和施放技能。",
        airborne: () => "被击飞：无法移动、攻击和施放技能。",
        root: () => "无法移动，仍可攻击与施放技能。",
        slow: n => n.value > 0 ? `移速降低 ${Ps(n.value)}。` : "移速降低。",
        silence: () => "无法施放技能。",
        shield: n => n.value > 0 ? `可吸收 ${Math.round(n.value)} 点伤害。` : "吸收即将受到的伤害。",
        haste: n => n.value > 0 ? `移速提高 ${Ps(n.value)}。` : "移速提高。",
        attack_speed: n => n.value > 0 ? `攻速提高 ${Ps(n.value)}。` : "攻速提高。",
        dmg_reduction: n => n.value > 0 ? `受到的伤害降低 ${Ps(n.value)}。` : "受到的伤害降低。",
        untargetable: () => "不可被选中，免疫一切伤害。",
        unstoppable: () => "免疫控制效果。",
        burn: n => n.value > 0 ? `持续灼烧，每跳受到 ${Math.round(n.value)} 点真实伤害。` : "持续受到灼烧伤害。",
        recall: () => "原地站满时间就传送回泉水。移动、攻击或挨打会打断。",
        restore: () => "疗伤中：持续回血回蓝。被英雄或防御塔打到会打断。",
        fountain: () => "在泉水里：快速回血回蓝。",
        respawn_guard: () => "刚刚复活，短时间内免疫伤害。",
        frost_insight: () => `蓝buff：冷却缩减 +${Ps(yn.frostCdr)}(总上限 40%)，回蓝更快。打掉蓝buff 怪获得，持续 ${yn.buffDuration} 秒。`,
        ember_might: () => `红buff：普攻附带灼烧，并让目标减速 ${Ps(yn.emberSlow)}。打掉红buff 怪获得，持续 ${yn.buffDuration} 秒。`,
        star_blessing: () => `巨灵buff(星陨祝福)：伤害 +${Ps(yn.blessingDamage)}，持续回血，我方小兵更强。打掉星陨巨灵后全队获得，持续 ${yn.blessingDuration} 秒。`,
        panyue_passive: n => `盾击蓄势 ${n.stacks}/3：第三次普攻改用大盾砸地，附带额外伤害与减速。`,
        panyue_bulwark: () => "拥盾而立：护盾生效中，盾破或到期即结束。",
        chijin_ember: () => "下一次普攻变为重斧，并回复自身生命。",
        chijin_blaze: n => n.value > 0 ? `攻速提高 ${Ps(n.value)}。` : "攻速大幅提高。",
        chijin_spin: () => "斧影持续劈砍周围敌人；期间免疫减速并获得减伤。",
        xingli_mark: n => `余音 ${n.stacks}/3：叠满后弦音共振，造成伤害并眩晕。`,
        fengling_gale: n => `连射 ${n.stacks}/5：每层提高攻速，满层后移速提高、普攻附带额外伤害。`,
        fengling_crit: () => "下一次普攻必定暴击。",
        yeque_shadow: () => "刚刚得手：一、二技能的冷却已刷新。",
        tower_focus: n => `塔在打你：塔的伤害越打越疼，现在 +${Ps(Math.min(yr.rampMax,n.stacks*yr.rampPerHit))}。塔下没有小兵就先退出来。`
    };

function UB(n) {
    return FB[n.id](n)
}

function OB(n) {
    const t = Y1(n);
    return t ? `${X1(n)} · ${t}` : X1(n)
}

function X1(n) {
    switch (n.type) {
        case "direction":
            return "朝一个方向";
        case "cone":
            return "面前一片扇形";
        case "position":
            return "选一块地方";
        case "target":
            return "点一个敌人";
        default:
            return "原地放"
    }
}

function Y1(n) {
    return n.type === "self" ? n.radius > 0 ? `半径 ${n.radius} 米` : "" : `距离 ${n.range} 米`
}
const J8 = {
        flash: {
            type: "direction",
            range: ea.flash.range,
            width: 1.2
        },
        heal: {
            type: "self",
            radius: 0
        },
        recall: {
            type: "self",
            radius: 0
        }
    },
    tk = [
        ["ad", "物攻", n => `+${n}`],
        ["ap", "法强", n => `+${n}`],
        ["apPct", "法强", n => `+${Ps(n)}`],
        ["hp", "生命", n => `+${n}`],
        ["mana", "法力", n => `+${n}`],
        ["armor", "护甲", n => `+${n}`],
        ["mr", "魔抗", n => `+${n}`],
        ["attackSpeedPct", "攻速", n => `+${Ps(n)}`],
        ["moveSpeed", "移速", n => `+${n}`],
        ["cdr", "冷却缩减", n => `+${Ps(n)}`],
        ["lifesteal", "吸血", n => `+${Ps(n)}(仅普攻)`],
        ["critChance", "暴击", n => `+${Ps(n)}`],
        ["critDamage", "暴击伤害", n => `+${Ps(n)}`],
        ["armorPen", "物穿", n => `+${Ps(n)}`],
        ["magicPen", "法穿", n => `+${Ps(n)}`],
        ["hpRegen", "回血", n => `+${n}/秒`],
        ["manaRegen", "回蓝", n => `+${n}/秒`]
    ];

function ek(n) {
    const t = [];
    for (const [e, s, i] of tk) {
        const a = n[e];
        a !== void 0 && t.push({
            label: s,
            value: i(a)
        })
    }
    return t
}

function BB(n, t = 3) {
    const e = [];
    for (const [s, i, a] of tk) {
        const o = n[s];
        o !== void 0 && e.length < t && e.push(`${i}${a(o).replace(/\(.*\)$/,"")}`)
    }
    return e.join("  ")
}
const w3 = {
        dash: {
            name: Br.dash,
            short: "位移",
            color: "#5cd6f7"
        },
        control: {
            name: Br.control,
            short: "控制",
            color: "#b9a2ff"
        },
        slow: {
            name: Br.slow,
            short: "减速",
            color: "#8fc7ff"
        },
        burst: {
            name: Br.burst,
            short: "爆发",
            color: "#ff8a7a"
        },
        dot: {
            name: Br.dot,
            short: "持续",
            color: "#ffb454"
        },
        shield: {
            name: Br.shield,
            short: "护盾",
            color: "#dfe8ff"
        },
        heal: {
            name: Br.heal,
            short: "回复",
            color: "#6fe3a1"
        },
        buff: {
            name: Br.buff,
            short: "增益",
            color: "#f3cf85"
        }
    },
    u4 = {
        recommend: "推荐",
        attack: "攻击",
        magic: "法术",
        defense: "防御",
        boots: "鞋"
    },
    p4 = {
        match_start: 1,
        minions_spawn: 1,
        super_minions: 2,
        epic_spawn: 2,
        first_blood: 3,
        double_kill: 3,
        triple_kill: 3,
        quadra_kill: 4,
        penta_kill: 4,
        killing_spree: 2,
        unstoppable: 3,
        legendary: 4,
        shutdown: 2,
        ace: 4,
        tower_destroyed: 2,
        epic_slain: 3,
        victory: 4,
        defeat: 4
    },
    E2 = {
        first_blood: "首杀",
        double_kill: "双杀",
        triple_kill: "三杀",
        quadra_kill: "四杀",
        penta_kill: "五杀·星陨降临",
        killing_spree: "星芒乍现",
        unstoppable: "星火燎原",
        legendary: "星陨传说",
        shutdown: "终结"
    };

function m4(n) {
    const t = n.replace("#", ""),
        e = t.length === 3 ? t.split("").map(i => i + i).join("") : t,
        s = parseInt(e, 16);
    return [s >> 16 & 255, s >> 8 & 255, s & 255]
}

function B0(n, t, e) {
    const [s, i, a] = m4(n), [o, r, l] = m4(t), c = (f, d) => Math.round(f + (d - f) * e).toString(16).padStart(2, "0");
    return `#${c(s,o)}${c(i,r)}${c(a,l)}`
}
const Hn = (n, t) => B0(n, "#ffffff", t),
    Ln = (n, t) => B0(n, "#000000", t),
    nk = n => n.map(([t, e, s]) => `<stop offset="${t}" stop-color="${e}"${s===void 0?"":` stop-opacity="${s}"`}/>`).join(""),
    fn = (n, t, e, s, i, a) => `<linearGradient id="@${n}" gradientUnits="userSpaceOnUse" x1="${t}" y1="${e}" x2="${s}" y2="${i}">${nk(a)}</linearGradient>`,
    Vo = (n, t, e, s, i) => `<radialGradient id="@${n}" gradientUnits="userSpaceOnUse" cx="${t}" cy="${e}" r="${s}">${nk(i)}</radialGradient>`;
let HB = 0;

function Kh(n, t, e = "sf-ico") {
    const s = `sfi${(HB++).toString(36)}-`;
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${n} ${n}" class="${e}" aria-hidden="true" focusable="false">${t.replace(/@/g,s)}</svg>`
}

function dn(n, t, e) {
    return Kh(64, `<defs>${Vo("bg",32,27,48,[[0,n[0]],[.5,n[1]],[1,n[2]]])}${Vo("vg",32,32,46,[[.6,"#000",0],[1,"#000",.5]])}${fn("gl",0,0,0,30,[[0,"#fff",.24],[1,"#fff",0]])}${t}</defs><rect width="64" height="64" fill="url(#@bg)"/>${e}<rect width="64" height="64" fill="url(#@vg)"/><path d="M0 0H64V19Q32 31 0 19Z" fill="url(#@gl)"/>`)
}
const Is = n => Math.round(n * 100) / 100;

function hn(n, t, e, s = .18) {
    const i = Is(e * s);
    return `M${n} ${Is(t-e)}Q${Is(n+i)} ${Is(t-i)} ${Is(n+e)} ${t}Q${Is(n+i)} ${Is(t+i)} ${n} ${Is(t+e)}Q${Is(n-i)} ${Is(t+i)} ${Is(n-e)} ${t}Q${Is(n-i)} ${Is(t-i)} ${n} ${Is(t-e)}Z`
}

function Mr(n, t, e, s, i, a = -90) {
    let o = "";
    for (let r = 0; r < e * 2; r++) {
        const l = (a + r * 180 / e) * Math.PI / 180,
            c = r % 2 === 0 ? s : i;
        o += `${r===0?"M":"L"}${Is(n+Math.cos(l)*c)} ${Is(t+Math.sin(l)*c)}`
    }
    return `${o}Z`
}

function Wo(n, t, e, s) {
    const i = s * Math.PI / 180;
    return [Is(n + Math.cos(i) * e), Is(t + Math.sin(i) * e)]
}

function wl(n, t, e, s, i) {
    const [a, o] = Wo(n, t, e, s), [r, l] = Wo(n, t, e, i), c = ((i - s) % 360 + 360) % 360 > 180 ? 1 : 0;
    return `M${a} ${o}A${e} ${e} 0 ${c} 1 ${r} ${l}`
}
const je = (n, t, e = .85) => `<radialGradient id="@${n}"><stop offset="0" stop-color="${t}" stop-opacity="${e}"/><stop offset="0.45" stop-color="${t}" stop-opacity="${Is(e*.35)}"/><stop offset="1" stop-color="${t}" stop-opacity="0"/></radialGradient>`,
    We = (n, t, e, s) => `<circle cx="${t}" cy="${e}" r="${s}" fill="url(#@${n})"/>`,
    xe = "#070b16";

function Rs(n, t = !1) {
    const e = Se[n].palette,
        s = n === "yeque" ? Hn(e.primary, .12) : e.primary;
    return t ? [B0(s, e.glow, .45), Ln(s, .35), Ln(s, .82)] : [B0(s, e.glow, .18), Ln(s, .5), Ln(s, .86)]
}

function b1(n, t, e, s, i) {
    let a = "";
    for (let o = 0; o < e; o++) {
        const r = Math.round((n + o * 4.8) * 10) / 10,
            l = `M${r} ${t}L${r+2.2} ${t-8.5}`;
        a += `<path d="${l}" stroke="${xe}" stroke-width="4.6" stroke-linecap="round"/><path d="${l}" stroke="${i&&o===e-1?i:s}" stroke-width="2.3" stroke-linecap="round"/>`
    }
    return a
}
const g4 = (n, t, e = 1.8) => `<path d="${n}" fill="none" stroke="#150e05" stroke-width="${e+2.8}" stroke-linejoin="round" stroke-linecap="round"/><path d="${n}" fill="none" stroke="${t}" stroke-width="${e}" stroke-linejoin="round" stroke-linecap="round"/>`,
    on = {
        lacquer: "#2a2327",
        lacquerL: "#63545a",
        red: "#d04a32",
        bronze: "#d9a441",
        bronzeL: "#ffe6a8",
        bronzeD: "#7d5518",
        glow: "#ffcf70",
        hot: "#fff3cf",
        dust: "#c2a274",
        skin: "#dba87e",
        hair: "#231c1b",
        dark: "#1a1d25",
        wood: "#6b5236",
        steel: "#dfe6ee"
    },
    A2 = "M0 -22Q4.2 -15.4 15 -15.8L14.1 4.4Q12 15.4 0 22Q-12 15.4 -14.1 4.4L-15 -15.8Q-4.2 -15.4 0 -22Z",
    Up = fn("sh", -12, -20, 12, 20, [
        [0, on.lacquerL],
        [.5, on.lacquer],
        [1, "#100d10"]
    ]) + Vo("boss", -1.4, -3.4, 7, [
        [0, "#fffbe9"],
        [.45, on.bronze],
        [1, on.bronzeD]
    ]);

function Op(n) {
    return `<g transform="${n}"><path d="${A2}" fill="${on.bronze}" stroke="${xe}" stroke-width="1.6" stroke-linejoin="round"/><path d="${A2}" transform="scale(.85)" fill="url(#@sh)"/><path d="${A2}" transform="scale(.66)" fill="none" stroke="${on.red}" stroke-width="1.9" stroke-linejoin="round"/><path d="M0 -12.5V13.5" stroke="${on.bronze}" stroke-width="1.3" opacity=".75"/><circle cx="0" cy="-1.5" r="5.2" fill="url(#@boss)" stroke="${xe}" stroke-width="1"/><path d="M-13.4 -14.3Q-5 -14.7 -.8 -19.4" fill="none" stroke="${on.bronzeL}" stroke-width="1.2" stroke-linecap="round"/></g>`
}

function x4(n, t, e, s, i = !1) {
    return `<g transform="translate(${n} ${t}) rotate(${e})${i?" scale(-1 1)":""}"><path d="M0 7V${s}" stroke="${xe}" stroke-width="4.4" stroke-linecap="round"/><path d="M0 7V${s}" stroke="${on.wood}" stroke-width="2.3" stroke-linecap="round"/><path d="M2 12Q10 11 10.500 3Q6.500 7 2 6.500Z" fill="${on.steel}" stroke="${xe}" stroke-width="1" stroke-linejoin="round"/><path d="M0 -3L-2.800 7H2.800Z" fill="${on.steel}" stroke="${xe}" stroke-width="1" stroke-linejoin="round"/></g>`
}

function y4(n, t, e) {
    return `<g transform="translate(${n} ${t}) scale(${e})"><path d="M-11.500 -2L-16 -13L-8.500 -7.500L-6.500 -16L-2.500 -8.500L0 -17.500L2.500 -8.500L6.500 -16L8.500 -7.500L16 -13L11.500 -2Z" fill="${on.hair}" stroke="${xe}" stroke-width="1.200" stroke-linejoin="round"/><ellipse cx="0" cy="1.500" rx="11.500" ry="8.500" fill="${on.skin}" stroke="${xe}" stroke-width="1.300"/><path d="M-11 -3.200Q0 -5.800 11 -3.200" fill="none" stroke="${on.red}" stroke-width="2.600"/><path d="M-10 -1.200L-2.600 2.600M10 -1.200L2.600 2.600" stroke="${on.hair}" stroke-width="2.700" stroke-linecap="round"/><ellipse cx="-5.600" cy="4" rx="2.900" ry="1.900" fill="#fff"/><circle cx="-4.900" cy="4" r="1.250" fill="${xe}"/><ellipse cx="5.600" cy="4" rx="2.900" ry="1.900" fill="#fff"/><circle cx="4.900" cy="4" r="1.250" fill="${xe}"/></g>`
}
const $B = {
        passive: () => dn(Rs("panyue"), je("g", on.glow) + Up, `<ellipse cx="34" cy="51.500" rx="25" ry="6" fill="none" stroke="${on.bronze}" stroke-width="1.800" opacity=".85"/><ellipse cx="34" cy="51.500" rx="15.500" ry="3.600" fill="none" stroke="${on.glow}" stroke-width="1.100" opacity=".5"/>` + We("g", 35, 50, 17) + g4("M35 50L26 52.500L18 50.500L10 53M35 50L43 54L51 52L58 54.500M35 50L32 57L25 60M35 50L40 59.500", on.glow) + Op("translate(30 28) rotate(-14)") + `<path d="M20 46L15.500 39.500L23 42.500Z" fill="${on.dust}" stroke="${xe}" stroke-width=".9" stroke-linejoin="round"/><path d="M48 46.500L53.500 41L52.500 48.500Z" fill="${on.dust}" stroke="${xe}" stroke-width=".9" stroke-linejoin="round"/><path d="${hn(35.5,49.5,5.5,.14)}" fill="#fffdf2"/>` + b1(41.5, 23, 3, on.bronze, on.hot)),
        s1: () => dn(Rs("panyue"), je("g", on.glow) + Up + fn("st", 1, 0, 19, 0, [
            [0, on.glow, 0],
            [1, on.hot, .95]
        ]), x4(57, 13.5, 30, 42) + x4(43.5, 8.5, -19, 46, !0) + '<path d="M3 21H18M0 32H15M4 43H18" fill="none" stroke="url(#@st)" stroke-width="2.800" stroke-linecap="round"/>' + We("g", 42, 32, 16) + Op("translate(27.500 32) rotate(11) skewY(-7) scale(.68 1.02)") + `<path d="M39.500 12.500Q49 32 39.500 51.500" fill="none" stroke="${on.hot}" stroke-width="2.300" stroke-linecap="round" opacity=".95"/><path d="M44 20Q49.500 32 44 44" fill="none" stroke="${on.glow}" stroke-width="1.300" stroke-linecap="round" opacity=".6"/><path d="${hn(44.5,32,5.6,.14)}" fill="#fffdf2"/><path d="M52 22L56.500 19L55 25ZM53 41L57.500 43.500L52.500 45.500Z" fill="${on.bronzeL}"/>`),
        s2: () => dn(Rs("panyue"), je("g", on.glow) + Up, We("g", 32, 34, 30) + `<circle cx="32" cy="34" r="27.500" fill="none" stroke="${on.glow}" stroke-width="1.500" stroke-dasharray="6 3.500" opacity=".6"/><circle cx="32" cy="34" r="23.500" fill="none" stroke="${on.bronze}" stroke-width="2.200" opacity=".9"/>` + y4(32, 16, .9) + Op("translate(32 39.500) scale(1.02 .92)")),
        ult: () => dn(Rs("panyue", !0), je("g", on.glow, 1) + Up + fn("fall", 0, 0, 0, 24, [
            [0, on.hot, 0],
            [1, on.hot, .9]
        ]), `<ellipse cx="32" cy="54" rx="27" ry="6.500" fill="none" stroke="${on.bronze}" stroke-width="1.600" opacity=".7"/>` + We("g", 32, 53, 21) + g4("M32 53L22 50L13 54.500L4 51.500M32 53L26.500 59L18 61M32 53L42 56.500L51 52.500L60 55.500M32 53L38 61", on.glow, 1.9) + `<path d="M11 3V23M53 2V22M19.500 0V11M45 0V12" fill="none" stroke="url(#@fall)" stroke-width="2.400" stroke-linecap="round"/><path d="M46 19L55.500 6.500" stroke="${xe}" stroke-width="4" stroke-linecap="round"/><path d="M46 19L55.500 6.500" stroke="${on.steel}" stroke-width="1.900" stroke-linecap="round"/><path d="M17.500 31Q15 19.500 25 17L32 14L39 17Q49.500 19.500 46.500 31Z" fill="${on.dark}" stroke="${xe}" stroke-width="1.500" stroke-linejoin="round"/><path d="M17.500 31Q15 19.500 25 17" fill="none" stroke="${on.bronze}" stroke-width="1.200" stroke-linecap="round" opacity=".85"/>` + y4(32, 11.5, .6) + Op("translate(32 35) scale(.84)") + `<path d="${hn(32,53.5,7,.14)}" fill="#fffdf2"/>`)
    },
    pn = {
        red: "#d2402a",
        deep: "#7c1f14",
        dark: "#1e1719",
        iron: "#4a4447",
        steel: "#c9ced6",
        edge: "#fff4e2",
        gold: "#e2a13a",
        goldL: "#ffd98a",
        glow: "#ff7a2a",
        hot: "#ffe7a3",
        wood: "#6b4a2e",
        heal: "#6fe3a1"
    },
    Bp = fn("ax", 1, 0, 23, 0, [
        [0, pn.iron],
        [.45, "#8d9299"],
        [.82, pn.steel],
        [1, pn.edge]
    ]);

function Hp(n, t = 26) {
    const e = t > 0 ? `<path d="M0 -10V${t}" stroke="${xe}" stroke-width="5.600" stroke-linecap="round"/><path d="M0 -10V${t}" stroke="${pn.wood}" stroke-width="3.200" stroke-linecap="round"/><path d="M-1.600 5.500H1.600M-1.600 ${t-4}H1.600" stroke="${pn.gold}" stroke-width="2.200"/>` : "";
    return `<g transform="${n}">` + e + `<path d="M-1.500 -13L-9.500 -8L-1.500 -2Z" fill="${pn.iron}" stroke="${xe}" stroke-width="1.200" stroke-linejoin="round"/><path d="M1 -15Q10 -15 16 -22Q27.500 -6.500 16 9Q10 2 1 1Z" fill="url(#@ax)" stroke="${xe}" stroke-width="1.500" stroke-linejoin="round"/><path d="M16 -22Q27.500 -6.500 16 9" fill="none" stroke="${pn.edge}" stroke-width="1.600" stroke-linecap="round"/><path d="M5.500 -10.500Q13 -7 5.500 -3.500" fill="none" stroke="${pn.gold}" stroke-width="1.400" stroke-linecap="round"/><rect x="-2.800" y="-16" width="5.600" height="18" rx="1.600" fill="${pn.gold}" stroke="${xe}" stroke-width="1.100"/><path d="M0 -23.500L-2.600 -16H2.600Z" fill="${pn.steel}" stroke="${xe}" stroke-width="1" stroke-linejoin="round"/><path d="M-2.600 2Q-7.500 7 -4.500 13Q-1 8 -.6 2Z" fill="${pn.red}" stroke="${xe}" stroke-width=".8" stroke-linejoin="round"/></g>`
}
const GB = {
        passive: () => dn(Rs("chijin"), je("g", pn.glow) + je("gh", pn.heal, .9) + Bp, We("g", 36, 22, 24) + Hp("translate(22.500 34) rotate(-30) scale(1.160)", 21) + We("gh", 48, 48, 13) + `<path d="M45.400 40H50.600V45.400H56V50.600H50.600V56H45.400V50.600H40V45.400H45.400Z" fill="#effff5" stroke="#12603a" stroke-width="1.400" stroke-linejoin="round"/><path d="M47 41.800H49V47H54.200" fill="none" stroke="${pn.heal}" stroke-width="1.300" stroke-linecap="round" stroke-linejoin="round"/><path d="${hn(47.5,13,3.4)}" fill="${pn.edge}"/>`),
        s1: () => dn(Rs("chijin"), je("g", pn.glow) + Bp + fn("sw", 60, 0, 8, 0, [
            [0, pn.deep, 0],
            [.35, pn.glow, .85],
            [.8, pn.gold],
            [1, pn.edge]
        ]), We("g", 22, 30, 22) + `<path d="M60 31.500A27.500 27.500 0 0 0 8 34.500L21 37.500A23 23 0 0 1 60 31.500Z" fill="url(#@sw)"/><path d="M48 18.500A27.500 27.500 0 0 0 8 34.500" fill="none" stroke="${pn.edge}" stroke-width="1.700" stroke-linecap="round"/><path d="M55 37Q44 28 30 31" fill="none" stroke="${pn.goldL}" stroke-width="1.200" stroke-linecap="round" opacity=".7"/>` + Hp("translate(21 31) rotate(8) matrix(0 .8 .8 0 0 0)", 0) + b1(38.5, 56, 1, pn.gold)),
        s2: () => dn(Rs("chijin"), je("g", pn.glow) + Bp + fn("st", 0, 0, 30, 0, [
            [0, pn.glow, 0],
            [1, pn.hot, .95]
        ]), '<g transform="rotate(-9 32 32)">' + We("g", 46, 30, 19) + `<path d="M0 17H24M-2 26.500H17M2 39H21" fill="none" stroke="url(#@st)" stroke-width="2.800" stroke-linecap="round"/><path d="M20 12Q34 8 46 13M22 47Q33 50 42 47" fill="none" stroke="${pn.goldL}" stroke-width="1.400" stroke-linecap="round" opacity=".75"/>` + Hp("translate(37 28.500) rotate(90) scale(.9)", 30) + `<path d="${hn(59.5,28.5,4)}" fill="#fffdf2"/></g>` + b1(15, 55.5, 2, pn.gold)),
        ult: () => {
            const n = `<path d="M52.500 20A24 24 0 0 0 9.400 23.800L15.500 27A18.500 18.500 0 0 1 52.500 20Z" fill="url(#@sw)"/><path d="M41 9.800A24 24 0 0 0 9.400 23.800" fill="none" stroke="${pn.edge}" stroke-width="1.400" stroke-linecap="round"/>`,
                t = Hp("translate(13 30.500) rotate(-70) matrix(0 .62 .62 0 0 0)", 0);
            return dn(Rs("chijin", !0), je("g", pn.glow, 1) + Bp + fn("sw", 52, 0, 9, 0, [
                [0, pn.deep, 0],
                [.4, pn.glow, .9],
                [.85, pn.gold],
                [1, pn.edge]
            ]), We("g", 32, 32, 30) + `<circle cx="32" cy="32" r="26.500" fill="none" stroke="${pn.hot}" stroke-width="1.100" stroke-dasharray="9 5" opacity=".65"/><g>${n}${t}</g><g transform="rotate(180 32 32)">${n}${t}</g><circle cx="32" cy="32" r="10.500" fill="${pn.dark}" fill-opacity=".55" stroke="${pn.gold}" stroke-width="1"/>` + b1(26.1, 36.5, 3, pn.gold))
        }
    },
    an = {
        indigo: "#3d4c9e",
        deep: "#161c48",
        moon: "#eef5ff",
        glow: "#a9d4ff",
        gold: "#ffd98a",
        goldD: "#b98a3a",
        wood: "#7a4a2c",
        woodL: "#c08a52",
        sand: "#e0c084",
        sandD: "#6c5634"
    };

function R2(n, t, e, s) {
    return `<g transform="translate(${n} ${t}) rotate(${e}) scale(${s})"><path d="M-10 0H-30" stroke="${an.glow}" stroke-width="1.800" stroke-linecap="round" opacity=".5"/><path d="M14 0L5 -1.500Q3 -7.500 -4 -13.500Q-1.500 -6.500 -3 -1.700L-10 -2.400L-8 0L-10 2.400L-3 1.700Q-1.500 6.500 -4 13.500Q3 7.500 5 1.500Z" fill="#ffffff" stroke="${an.deep}" stroke-width="1.500" stroke-linejoin="round"/><path d="M14 0L10.500 -.7V.7Z" fill="${an.deep}"/></g>`
}

function v4(n, t, e, s, i, a) {
    let r = "";
    for (let l = 0; l <= 30; l++) {
        const c = l / 30,
            [f, d] = Wo(n, t, e + (s - e) * c, i + a * 360 * c);
        r += `${l===0?"M":"L"}${f} ${d}`
    }
    return r
}
const VB = {
        passive: () => dn(Rs("xingli"), je("g", an.glow) + je("gg", an.gold, .8), `<path d="M4 61L27 38" stroke="${an.gold}" stroke-width="1.300" stroke-linecap="round" opacity=".8"/>` + We("g", 15, 50, 13) + We("gg", 42, 23, 17) + `<path d="${wl(15,50,13,281,354)}" fill="none" stroke="${an.moon}" stroke-width="2.800" stroke-linecap="round"/><path d="${wl(15,50,24.5,280,355)}" fill="none" stroke="${an.glow}" stroke-width="3.300" stroke-linecap="round"/><path d="${wl(15,50,37,279,356)}" fill="none" stroke="#3a2a08" stroke-width="6.400" stroke-linecap="round" opacity=".55"/><path d="${wl(15,50,37,279,356)}" fill="none" stroke="${an.gold}" stroke-width="4.200" stroke-linecap="round"/><path d="${wl(15,50,37,290,345)}" fill="none" stroke="#fffdf2" stroke-width="1.200" stroke-linecap="round" opacity=".9"/><circle cx="15" cy="50" r="3.600" fill="#ffffff" stroke="${an.goldD}" stroke-width="1.200"/><circle cx="50.500" cy="16" r="1.500" fill="${an.gold}"/><circle cx="55" cy="29" r="1.100" fill="#fffdf2"/>`),
        s1: () => dn(Rs("xingli"), je("g", an.glow, 1) + fn("ln", 22, 0, 66, 0, [
            [0, an.gold],
            [.3, "#ffffff"],
            [1, an.glow]
        ]) + fn("nk", 0, 28, 0, 36, [
            [0, an.woodL],
            [1, an.wood]
        ]), `<g transform="rotate(-45 32 32)"><path d="M46 23.500Q46 18 51.500 18.500Q54 13.500 59 17Q64 16 64 22Q66 25.500 62 26.500H48.500Q45.500 26.500 46 23.500Z" fill="${an.moon}" fill-opacity=".42" stroke="${an.glow}" stroke-width="1.100" stroke-linejoin="round"/><path d="M44 40.500Q44 46 49.500 45.500Q52 50.500 57 47Q62 48 62 42Q64 38.500 60 37.500H46.500Q43.500 37.500 44 40.500Z" fill="${an.moon}" fill-opacity=".42" stroke="${an.glow}" stroke-width="1.100" stroke-linejoin="round"/><path d="M26 32H70" stroke="${an.glow}" stroke-width="8" stroke-linecap="round" opacity=".32"/><path d="M34 25.500Q38 32 34 38.500M41 27Q44.500 32 41 37" fill="none" stroke="${an.moon}" stroke-width="1.500" stroke-linecap="round" opacity=".85"/><path d="M-6 32H70" stroke="url(#@ln)" stroke-width="3" stroke-linecap="round"/>` + We("g", 54, 32, 10) + `<path d="M46 32L54 29.300L66 32L54 34.700Z" fill="#ffffff"/><path d="M8 28.500L4.500 19.500M17 28.500L13.500 19.500M11 35.500L7.500 44.500M20 35.500L16.500 44.500" stroke="${xe}" stroke-width="4.200" stroke-linecap="round"/><path d="M8 28.500L4.500 19.500M17 28.500L13.500 19.500M11 35.500L7.500 44.500M20 35.500L16.500 44.500" stroke="${an.woodL}" stroke-width="2.200" stroke-linecap="round"/><circle cx="4.200" cy="18.800" r="2.400" fill="${an.gold}" stroke="${xe}" stroke-width=".9"/><circle cx="13.200" cy="18.800" r="2.400" fill="${an.gold}" stroke="${xe}" stroke-width=".9"/><circle cx="7.200" cy="45.200" r="2.400" fill="${an.gold}" stroke="${xe}" stroke-width=".9"/><circle cx="16.200" cy="45.200" r="2.400" fill="${an.gold}" stroke="${xe}" stroke-width=".9"/><path d="M-6 28H22Q30.500 25.500 31 32Q30.500 38.500 22 36H-6Z" fill="url(#@nk)" stroke="${xe}" stroke-width="1.400" stroke-linejoin="round"/><path d="M24 29.200Q28.300 29.500 28.300 32Q28.300 34.500 24 34.800" fill="none" stroke="${an.gold}" stroke-width="1.400" stroke-linecap="round"/><path d="M-6 32H24" stroke="#fffdf2" stroke-width="1.300" stroke-linecap="round"/></g>`),
        s2: () => {
            const n = t => {
                const [e, s] = Wo(32, 32, 27, t - 16), [i, a] = Wo(32, 32, 17.5, t);
                return `<path d="M${e} ${s}L${i} ${a}" stroke="${an.gold}" stroke-width="1.700" stroke-linecap="round" opacity=".75"/><circle cx="${i}" cy="${a}" r="2.900" fill="${an.gold}" stroke="${xe}" stroke-width=".9"/>`
            };
            return dn(Rs("xingli"), je("g", an.glow, 1) + Vo("sp", 32, 32, 26, [
                [.15, "#ffffff"],
                [.6, an.glow],
                [1, an.indigo, .5]
            ]), `<circle cx="32" cy="32" r="26.500" fill="none" stroke="${an.glow}" stroke-width="1.300" stroke-dasharray="2 4" opacity=".7"/><path d="${v4(32,32,24,6,200,1.35)}" fill="none" stroke="url(#@sp)" stroke-width="2.800" stroke-linecap="round" stroke-linejoin="round"/><path d="${v4(32,32,24,6,20,1.35)}" fill="none" stroke="url(#@sp)" stroke-width="2.800" stroke-linecap="round" stroke-linejoin="round"/>` + [50, 140, 230, 320].map(n).join("") + We("g", 32, 32, 13) + `<circle cx="32" cy="32" r="4.200" fill="#ffffff" stroke="${an.goldD}" stroke-width="1.200"/>`)
        },
        ult: () => dn(Rs("xingli", !0), je("g", an.moon, .8) + Vo("mo", 39, 15, 16, [
            [0, "#ffffff"],
            [.7, "#e3eeff"],
            [1, "#b9cdf5"]
        ]) + fn("sd", 0, 44, 0, 64, [
            [0, an.sand],
            [1, an.sandD]
        ]) + fn("sd2", 0, 40, 0, 60, [
            [0, "#8f7a52"],
            [1, "#3b3020"]
        ]), We("g", 42, 18, 24) + `<circle cx="42" cy="18" r="12.500" fill="url(#@mo)" stroke="${an.deep}" stroke-width=".8"/><path d="M0 50Q14 40 30 45Q46 50 64 41V64H0Z" fill="url(#@sd2)"/><path d="M0 58Q18 45 36 52Q50 57 64 49V64H0Z" fill="url(#@sd)"/><path d="M0 58Q18 45 36 52Q50 57 64 49" fill="none" stroke="#fff3cf" stroke-width="1.300" stroke-linecap="round" opacity=".9"/><ellipse cx="22" cy="55.500" rx="12" ry="2.400" fill="${an.moon}" opacity=".3"/>` + R2(48.5, 21.5, 142, .6) + R2(34, 32.5, 142, .76) + R2(19, 43.5, 142, .64))
    },
    Ge = {
        teal: "#3fae8c",
        deep: "#12403f",
        ink: "#0b2422",
        cream: "#f6f3e6",
        gold: "#e9c46a",
        mint: "#9df5d2",
        leather: "#8a5a36",
        skin: "#dba87e",
        bow: "#2a262c",
        stoneL: "#c5ccd2",
        stone: "#8c959d",
        stoneD: "#555e67",
        grass: "#4fbf8f",
        grassD: "#1d6b58"
    },
    WB = `<path d="M0 -22V-12" stroke="${Ge.mint}" stroke-width="1.100" stroke-linecap="round" opacity=".55"/><path d="M0 -12V5" stroke="${Ge.cream}" stroke-width="1.900" stroke-linecap="round"/><path d="M-2.600 -13L0 -10L2.600 -13M-2.600 -10L0 -7L2.600 -10" fill="none" stroke="#ffffff" stroke-width="1.200" stroke-linecap="round" stroke-linejoin="round"/><path d="M-3.400 3L0 11.500L3.400 3L0 5.200Z" fill="#ffffff" stroke="${Ge.ink}" stroke-width=".7" stroke-linejoin="round"/>`;

function b4(n, t, e) {
    const s = (i, a, o, r) => `<path d="M${n+i-1.6} ${t}Q${n+i+a*.3} ${t-e*o*.6} ${n+i+a} ${t-e*o}Q${n+i+a*.5+1.4} ${t-e*o*.5} ${n+i+1.6} ${t}Z" fill="${r}"/>`;
    return s(-4, -5, .75, Ge.grassD) + s(4.5, 5, .85, Ge.grassD) + s(0, 1.5, 1, Ge.grass) + s(-2, -3, .6, Ge.grass)
}
const jB = {
        passive: () => {
            let n = "";
            for (let t = 0; t < 5; t++) {
                const e = 17.5 + t * 6.6,
                    s = 4.5 + t * 2.1,
                    i = `M${e} 58L${Math.round((e+s*.42)*10)/10} ${58-s}`;
                n += `<path d="${i}" stroke="${xe}" stroke-width="4.200" stroke-linecap="round"/><path d="${i}" stroke="${t===4?Ge.gold:Ge.cream}" stroke-width="2.200" stroke-linecap="round"/>`
            }
            return dn(Rs("fengling"), je("g", Ge.mint), '<g transform="rotate(-10 32 26)">' + We("g", 46, 25, 17) + `<path d="M-2 39.500L14.500 27.500L18.500 32.500L1 46.500Z" fill="${Ge.skin}" stroke="${xe}" stroke-width="1.300" stroke-linejoin="round"/><path d="M3.500 36L9.500 31.500L13.500 36.500L7.500 41Z" fill="${Ge.leather}" stroke="${xe}" stroke-width="1" stroke-linejoin="round"/><path d="M40 6.500L17.500 25L40 43.500" fill="none" stroke="${Ge.cream}" stroke-width="1.200" stroke-linejoin="round"/><path d="M40 6.500Q50.500 13.500 47.500 25Q50.500 36.500 40 43.500" fill="none" stroke="${xe}" stroke-width="5.800" stroke-linecap="round"/><path d="M40 6.500Q50.500 13.500 47.500 25Q50.500 36.500 40 43.500" fill="none" stroke="${Ge.bow}" stroke-width="3.400" stroke-linecap="round"/><path d="M41.500 8.500Q49.500 15 46.800 24" fill="none" stroke="${Ge.mint}" stroke-width=".9" stroke-linecap="round" opacity=".8"/><path d="M47.300 21.500V28.500" stroke="${Ge.gold}" stroke-width="4.600"/><circle cx="40" cy="6.500" r="1.900" fill="${Ge.gold}"/><circle cx="40" cy="43.500" r="1.900" fill="${Ge.gold}"/><path d="M17.500 25H56" stroke="${xe}" stroke-width="3.400" stroke-linecap="round"/><path d="M17.500 25H56" stroke="${Ge.cream}" stroke-width="1.700" stroke-linecap="round"/><path d="M54 21.200L62.500 25L54 28.800L56 25Z" fill="#ffffff" stroke="${xe}" stroke-width="1" stroke-linejoin="round"/><path d="M21.500 24.300L24 20.800H30.500L28 24.300ZM21.500 25.700L24 29.200H30.500L28 25.700Z" fill="#ffffff" stroke="${xe}" stroke-width=".8" stroke-linejoin="round"/><circle cx="17" cy="26.500" r="3.900" fill="${Ge.skin}" stroke="${xe}" stroke-width="1.300"/></g>` + n)
        },
        s1: () => dn(Rs("fengling"), je("g", Ge.mint) + fn("rk", 28, 20, 58, 56, [
            [0, Ge.stoneL],
            [.5, Ge.stone],
            [1, Ge.stoneD]
        ]), b4(9, 60, 15) + b4(22, 62, 11) + `<path d="M29 56L26 39L34 25.500L49.500 20.500L60 30L62 48L53 57.500Z" fill="url(#@rk)" stroke="${xe}" stroke-width="1.600" stroke-linejoin="round"/><path d="M26 39L34 25.500L49.500 20.500L44.500 32L33 37Z" fill="#dfe5ea" opacity=".85"/><path d="M49.500 20.500L60 30L62 48L48 45L44.500 32Z" fill="${Ge.stoneD}" opacity=".55"/>` + We("g", 38.5, 36, 12) + `<path d="M38.500 36L45 31.500L50.500 33.500M38.500 36L44 42L43 49.500M38.500 36L47.500 39.500L54.500 45.500M38.500 36L34.500 44.500L37 51M38.500 36L37 29.500" fill="none" stroke="#0b1210" stroke-width="3" stroke-linejoin="round" stroke-linecap="round"/><path d="M38.500 36L45 31.500L50.500 33.500M38.500 36L44 42L43 49.500M38.500 36L47.500 39.500L54.500 45.500M38.500 36L34.500 44.500L37 51M38.500 36L37 29.500" fill="none" stroke="${Ge.mint}" stroke-width="1.100" stroke-linejoin="round" stroke-linecap="round"/><g transform="translate(38.500 36) rotate(40)"><path d="M-37 0H-1" stroke="${xe}" stroke-width="3.800" stroke-linecap="round"/><path d="M-37 0H-1" stroke="${Ge.cream}" stroke-width="2" stroke-linecap="round"/><path d="M-39 -.6L-37.500 -6.200L-32.500 -4.200L-31.500 -7L-23.500 -5L-18.500 -.6Z" fill="#ffffff" stroke="${xe}" stroke-width="1" stroke-linejoin="round"/><path d="M-39 .6L-37.500 6.200L-32.500 4.200L-31.500 7L-23.500 5L-18.500 .6Z" fill="#e3ede6" stroke="${xe}" stroke-width="1" stroke-linejoin="round"/><path d="M-35 -4.500L-33 0L-35 4.500M-28.500 -5L-26.500 0L-28.500 5M-24.500 -4L-22.500 0L-24.500 4" fill="none" stroke="${Ge.deep}" stroke-width=".8" opacity=".55"/><path d="M-17 0H-13" stroke="${Ge.gold}" stroke-width="2.200"/></g><path d="M30 27L26.500 22L32.500 23.500ZM43 26.500L44.500 21L47.500 26ZM28.500 45L23.500 46.500L27 50Z" fill="${Ge.stoneL}" stroke="${xe}" stroke-width=".8" stroke-linejoin="round"/><path d="${hn(38.5,36,4.2)}" fill="#ffffff"/>`),
        s2: () => {
            const n = "M37 23Q33.500 29 26.500 31M26.500 31L17.500 27L11.500 32.500M26.500 31L20 37.500L12 37M36 24L45.500 21.500M36 24L39.500 27.500";
            return dn(Rs("fengling"), je("g", Ge.mint) + je("gg", Ge.gold, 1), `<path d="M7 53.500Q31 37 56 52" fill="none" stroke="${Ge.gold}" stroke-width="1.800" stroke-linecap="round" stroke-dasharray="1 4"/><path d="M53.500 47.500L59.500 53.500L51.500 54.500Z" fill="${Ge.gold}"/><g transform="rotate(-14 32 28)">` + We("g", 30, 26, 22) + `<path d="M2 20H12M0 28H9M4 36H11" fill="none" stroke="${Ge.mint}" stroke-width="1.600" stroke-linecap="round" opacity=".6"/><path d="M35 21.500Q25 14 14 17.500Q22 21.500 28 28.500Z" fill="${Ge.teal}" stroke="${xe}" stroke-width="1.100" stroke-linejoin="round"/><path d="${n}" fill="none" stroke="${Ge.mint}" stroke-width="6.400" stroke-linecap="round" stroke-linejoin="round"/><circle cx="39" cy="18.500" r="5" fill="${Ge.mint}"/><path d="${n}" fill="none" stroke="${Ge.ink}" stroke-width="4.200" stroke-linecap="round" stroke-linejoin="round"/><circle cx="39" cy="18.500" r="3.900" fill="${Ge.ink}"/><path d="M40.500 14.800L45.500 9M38.500 14.600L41 8" stroke="${Ge.cream}" stroke-width="1.300" stroke-linecap="round"/><path d="M46 8.500L41.500 21.500L46 35" fill="none" stroke="${Ge.cream}" stroke-width="1" stroke-linejoin="round"/><path d="M46 8.500Q54 15 51.500 21.500Q54 28.500 46 35" fill="none" stroke="${xe}" stroke-width="4.600" stroke-linecap="round"/><path d="M46 8.500Q54 15 51.500 21.500Q54 28.500 46 35" fill="none" stroke="${Ge.bow}" stroke-width="2.600" stroke-linecap="round"/><path d="M41.500 21.500H58" stroke="${Ge.cream}" stroke-width="1.600" stroke-linecap="round"/>` + We("gg", 59.5, 21.5, 8) + `<path d="${hn(59.5,21.5,5.4,.14)}" fill="#fff6dc"/></g>`)
        },
        ult: () => {
            const n = [
                [12, 22, .8],
                [25, 13, .95],
                [38.5, 24, 1.1],
                [52, 15, .8],
                [21, 40, .95],
                [49, 40.5, 1],
                [35, 45, .75]
            ];
            return dn(Rs("fengling", !0), je("g", Ge.mint, .75) + fn("mt", 0, 24, 0, 50, [
                [0, "#1d5e5a"],
                [1, "#0a2624"]
            ]), `<path d="M0 41L8 33.500L14.500 38L25 26.500L33 35.500L41 30L50 37.500L57 32.500L64 38V64H0Z" fill="url(#@mt)"/><path d="M0 41L8 33.500L14.500 38L25 26.500L33 35.500L41 30L50 37.500L57 32.500L64 38" fill="none" stroke="${Ge.mint}" stroke-width="1.400" stroke-linejoin="round" opacity=".9"/><ellipse cx="32" cy="54" rx="26" ry="6.800" fill="url(#@g)"/><ellipse cx="32" cy="54" rx="25" ry="6.500" fill="none" stroke="${Ge.mint}" stroke-width="1.700"/><ellipse cx="32" cy="54" rx="15" ry="3.600" fill="none" stroke="${Ge.gold}" stroke-width="1.100" opacity=".8"/>` + n.map(([t, e, s]) => `<g transform="translate(${t} ${e}) rotate(18) scale(${s})">${WB}</g>`).join("") + '<path d="M17 55.500H23M43 56H49M31 58H36" stroke="#ffffff" stroke-width="1.200" stroke-linecap="round" opacity=".8"/>')
        }
    },
    Cn = {
        ink: "#0e0a16",
        dark: "#1c1630",
        mid: "#4d3f86",
        accent: "#b48cff",
        glow: "#a886ff",
        steel: "#e8f0ff",
        cyan: "#bfe9e2",
        pale: "#e3d4ff",
        hp: "#f0584f",
        paper: "#e6d6a8",
        paperD: "#a58c56",
        map: "#5a4630"
    },
    $p = fn("dg", 0, -4, 0, 4, [
        [0, "#ffffff"],
        [.5, Cn.steel],
        [.5, "#b4c2e4"],
        [1, "#8794c8"]
    ]);

function Gp(n, t = !0) {
    const e = t ? `<path d="M-3 -1.900H-12.500V1.900H-3Z" fill="${Cn.dark}" stroke="${xe}" stroke-width="1"/><path d="M-5.300 -1.900V1.900M-7.800 -1.900V1.900M-10.300 -1.900V1.900" stroke="${Cn.accent}" stroke-width=".9"/><circle cx="-15.300" cy="0" r="2.700" fill="none" stroke="${xe}" stroke-width="3"/><circle cx="-15.300" cy="0" r="2.700" fill="none" stroke="${Cn.cyan}" stroke-width="1.400"/><path d="M-.5 -6.500Q-2.600 0 -.5 6.500L-3.200 6.500Q-5.300 0 -3.200 -6.500Z" fill="${Cn.accent}" stroke="${xe}" stroke-width="1" stroke-linejoin="round"/>` : "";
    return `<g transform="${n}"><path d="M22 0Q10 -5.200 -.5 -3.700V3.700Q10 5.200 22 0Z" fill="url(#@dg)" stroke="${xe}" stroke-width="1.200" stroke-linejoin="round"/><path d="M1 0H20" stroke="#ffffff" stroke-width=".8" stroke-linecap="round" opacity=".9"/>` + e + "</g>"
}
const qB = {
        passive: () => dn(Rs("yeque"), je("g", Cn.glow) + je("gr", Cn.hp, .9) + $p + fn("hp", 0, 45, 0, 54, [
            [0, "#ffb8a8"],
            [.4, Cn.hp],
            [1, "#a8222d"]
        ]), We("g", 38, 24, 22) + We("gr", 18, 49.5, 13) + `<rect x="8.500" y="44.500" width="47" height="10" rx="3.200" fill="#07050c" stroke="${xe}" stroke-width="1.400"/><rect x="8.500" y="44.500" width="47" height="10" rx="3.200" fill="none" stroke="${Cn.pale}" stroke-width="1" opacity=".55"/><rect x="10.200" y="46.200" width="14.500" height="6.600" rx="1.800" fill="url(#@hp)"/><path d="M27.400 45.500V53.500" stroke="${Cn.pale}" stroke-width="1.100" stroke-dasharray="1.600 1.400"/>` + Gp("translate(38.500 26.500) rotate(135) scale(1.080)") + `<path d="${hn(21.5,43,4,.14)}" fill="#ffffff"/>`),
        s1: () => dn(Rs("yeque"), je("g", Cn.glow, 1) + $p, `<path d="M5 31Q21 24 33 11.500" fill="none" stroke="${Cn.steel}" stroke-width="1.500" stroke-linecap="round" opacity=".7"/><path d="M24 59Q42 51 57 36" fill="none" stroke="${Cn.steel}" stroke-width="1.500" stroke-linecap="round" opacity=".7"/><path d="M2.500 55.500Q5 47.500 13.500 44.500Q29 38 41.500 23L47 28.500Q34 45 17 55Q8 60.500 2.500 55.500Z" fill="${Cn.ink}" stroke="${Cn.accent}" stroke-width="1.100" stroke-linejoin="round"/><path d="M6 53.500Q14 50 22 44.500M9.500 57Q19 53 28 46" fill="none" stroke="${Cn.mid}" stroke-width="1.100" stroke-linecap="round"/><circle cx="7" cy="44" r="1.700" fill="${Cn.ink}" stroke="${Cn.accent}" stroke-width=".6"/><circle cx="25" cy="57.500" r="1.300" fill="${Cn.ink}" stroke="${Cn.accent}" stroke-width=".6"/><circle cx="33" cy="48" r="1" fill="${Cn.ink}"/>` + We("g", 54, 14, 13) + Gp("translate(41 27.500) rotate(-44) scale(.98 1.150)", !1) + `<path d="${hn(56.5,12,5.5,.14)}" fill="#ffffff"/>`),
        s2: () => {
            const n = (t, e, s) => {
                const [i, a] = Wo(9, 56, e, t), [o, r] = Wo(9, 56, e - 14, t - 7), [l, c] = Wo(9, 56, e - 14, t + 7);
                return `<path d="M9 56L${o} ${r}L${l} ${c}Z" fill="url(#@tr)"/>` + Gp(`translate(${i} ${a}) rotate(${t}) scale(${s})`)
            };
            return dn(Rs("yeque"), je("g", Cn.glow, .9) + $p + Vo("tr", 9, 56, 34, [
                [0, Cn.accent, .85],
                [1, Cn.accent, 0]
            ]), We("g", 36, 30, 26) + n(-70, 32, .8) + n(-16, 32, .8) + n(-43, 36, .95) + `<circle cx="9" cy="56" r="2.600" fill="${Cn.pale}"/>`)
        },
        ult: () => dn(Rs("yeque", !0), je("g", Cn.steel, .9) + $p + fn("pp", 0, 24, 0, 48, [
            [0, "#f6ecc8"],
            [.6, Cn.paper],
            [1, Cn.paperD]
        ]) + fn("rl", 0, 20, 0, 52, [
            [0, "#f3e6bd"],
            [.5, Cn.paperD],
            [1, "#6b5630"]
        ]), `<g transform="rotate(-13 32 36)"><path d="M10 25H47V48H10Z" fill="url(#@pp)" stroke="${xe}" stroke-width="1.400" stroke-linejoin="round"/><path d="M15 39L20 31.500L24 36.500L29.500 29.500L34.500 37.500" fill="none" stroke="${Cn.map}" stroke-width="1.400" stroke-linejoin="round" stroke-linecap="round"/><path d="M14.500 43.500Q21 40 27 43.500T39.500 42.500" fill="none" stroke="#3f6f96" stroke-width="1.300" stroke-linecap="round"/><rect x="37.500" y="28.500" width="5" height="5" rx=".8" fill="#b8323a"/><rect x="4" y="21" width="9" height="31" rx="4.500" fill="url(#@rl)" stroke="${xe}" stroke-width="1.400"/><path d="M8.500 17.500V21M8.500 52V55.500" stroke="${Cn.dark}" stroke-width="4.200" stroke-linecap="round"/><path d="M8.500 17.500V21M8.500 52V55.500" stroke="${Cn.accent}" stroke-width="1.600" stroke-linecap="round"/></g>` + We("g", 50, 24, 17) + Gp("translate(39.500 35) rotate(-40) scale(1.060)") + `<g transform="rotate(-13 32 36)"><path d="M41 24.500Q52 22 51.500 34Q51 46 41 48.500Q45.500 42 45.500 36.500Q45.500 30.500 41 24.500Z" fill="url(#@rl)" stroke="${xe}" stroke-width="1.400" stroke-linejoin="round"/></g><path d="${hn(56.5,20.5,5,.14)}" fill="#ffffff"/>`)
    },
    XB = {
        panyue: $B,
        chijin: GB,
        xingli: VB,
        fengling: jB,
        yeque: qB
    };

function Ia(n, t) {
    return XB[n][t]()
}
const YB = {
    recall: () => dn(["#3c86e6", "#143a86", "#050d26"], je("g", "#8fe9ff", .9) + fn("bm", 0, 4, 0, 52, [
        [0, "#c9f6ff", 0],
        [1, "#5cd6f7", .55]
    ]), '<path d="M21 51L26.5 4H37.5L43 51Z" fill="url(#@bm)"/><ellipse cx="32" cy="51" rx="23" ry="6.6" fill="url(#@g)"/><ellipse cx="32" cy="51" rx="22" ry="6.3" fill="none" stroke="#8fe9ff" stroke-width="2"/><ellipse cx="32" cy="42" rx="15.5" ry="4.5" fill="none" stroke="#8fe9ff" stroke-width="1.6" opacity=".8"/><ellipse cx="32" cy="34" rx="10.5" ry="3" fill="none" stroke="#c9f6ff" stroke-width="1.3" opacity=".6"/>' + We("g", 32, 24, 18) + `<path d="M32 5L40.5 24L32 46L23.5 24Z" fill="#2f8fd8" stroke="${xe}" stroke-width="1.3" stroke-linejoin="round"/><path d="M32 5L23.5 24L32 28.5Z" fill="#f2feff"/><path d="M32 5L40.5 24L32 28.5Z" fill="#9aeaff"/><path d="M23.5 24L32 28.5V46Z" fill="#5cd6f7"/><path d="M11 31L15.5 25.5L20 31M11 38.5L15.5 33L20 38.5M44 31L48.5 25.5L53 31M44 38.5L48.5 33L53 38.5" fill="none" stroke="#ffffff" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" opacity=".85"/>`),
    heal: () => dn(["#46c98a", "#14744a", "#04241a"], je("g", "#c9ffe0", .9) + fn("pl", 0, 14, 0, 50, [
        [0, "#ffffff"],
        [1, "#9dffc8"]
    ]), We("g", 32, 32, 28) + `<path d="${wl(32,32,24,205,335)}" fill="none" stroke="#c9ffe0" stroke-width="3.2" stroke-linecap="round"/><path d="M57.5 20.5L55.5 30.5L47.5 24Z" fill="#c9ffe0"/><path d="${wl(32,32,24,25,155)}" fill="none" stroke="#8fd8ff" stroke-width="3.2" stroke-linecap="round"/><path d="M6.5 43.5L8.5 33.5L16.5 40Z" fill="#8fd8ff"/><path d="M27 16H37V27H48V37H37V48H27V37H16V27H27Z" fill="url(#@pl)" stroke="${xe}" stroke-width="1.4" stroke-linejoin="round"/><path d="M29.5 18.5H34.5V29.5H45.5" fill="none" stroke="#ffffff" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" opacity=".9"/><path d="M51 9V15M48 12H54M12 49V55M9 52H15" stroke="#ffffff" stroke-width="1.6" stroke-linecap="round"/>`),
    flash: () => dn(["#f5b84a", "#a25f17", "#2a1405"], je("g", "#fff6dc", 1) + fn("st", 14, 48, 46, 18, [
        [0, "#ffffff", 0],
        [1, "#ffffff", .95]
    ]), '<path d="M16 37L24.5 48L16 59L7.5 48Z" fill="#ffffff" fill-opacity=".1" stroke="#fff6dc" stroke-width="1.5" stroke-dasharray="2.6 2.4" stroke-linejoin="round" opacity=".8"/><path d="M13 43.5L44 15.5L48 20L19.5 50Z" fill="url(#@st)"/><path d="M9 36L33 14M24 54L51 30" stroke="#fff6dc" stroke-width="1.3" stroke-linecap="round" opacity=".5"/>' + We("g", 45, 19, 19) + `<path d="${hn(45,19,16,.13)}" fill="#ffffff"/><path d="${hn(45,19,10,.16)}" transform="rotate(45 45 19)" fill="#fff3cf"/><circle cx="45" cy="19" r="3.8" fill="#ffffff"/><path d="${hn(52,46,3)}" fill="#fff6dc"/><circle cx="24" cy="14" r="1.2" fill="#fff6dc"/>`)
};

function K1(n) {
    return YB[n]()
}
const Mi = n => [B0(n, "#182246", .55), B0(n, "#0b1128", .8), "#050914"],
    sk = "#f4f7fb",
    ik = "#aeb8c6",
    ak = "#56627a",
    _4 = "#8a5a34",
    KB = "#3d2817",
    w4 = (n, t, e, s, i) => fn(n, t, e, s, i, [
        [0, sk],
        [.5, ik],
        [1, ak]
    ]),
    ok = (n, t, e, s, i, a) => fn(n, e, s, i, a, [
        [0, Hn(t, .55)],
        [.5, t],
        [1, Ln(t, .5)]
    ]),
    Pe = (n = 1.3) => `stroke="${xe}" stroke-width="${n}" stroke-linejoin="round"`,
    ZB = "M15 7H30V28Q30 33 35 35.5L44 40Q49 42.5 49 48V51H15Z",
    QB = "M14 51H50V55Q50 57 48 57H16Q14 57 14 55Z",
    JB = "M13.5 6H31.5V13H13.5Z";

function C2(n, t, e, s) {
    return dn(Mi(n), ok("bt", n, 14, 6, 46, 54) + je("g", Hn(n, .3), .6) + t, We("g", 32, 32, 28) + e + `<path d="${ZB}" fill="url(#@bt)" ${Pe()}/><path d="M30 28Q30 33 35 35.5L44 40" fill="none" stroke="${Ln(n,.45)}" stroke-width="1.1" opacity=".7"/><path d="M17.5 13V49" stroke="#ffffff" stroke-width="1.4" stroke-linecap="round" opacity=".35"/><path d="${QB}" fill="${Ln(n,.72)}" ${Pe(1.2)}/><path d="${JB}" fill="${Hn(n,.35)}" ${Pe(1.2)}/>` + s)
}
const tH = {
    boots: n => {
        const t = B0(n, "#e9c873", .6),
            e = i => `<path d="${i}" fill="none" stroke="${xe}" stroke-width="4.8" stroke-linecap="round" stroke-linejoin="round"/><path d="${i}" fill="none" stroke="${Hn(t,.35)}" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/>`;
        let s = "";
        for (let i = 13; i <= 49; i += 4.5) s += `M${i} 43.5L${i+3} 51.5`;
        return dn(Mi(n), fn("sl", 0, 40, 0, 54, [
            [0, Hn(t, .45)],
            [.5, t],
            [1, Ln(t, .5)]
        ]) + je("g", Hn(n, .3), .55), We("g", 32, 36, 28) + `<path d="M1 24H9M0 33H7M2 42H6" stroke="${Hn(n,.45)}" stroke-width="1.8" stroke-linecap="round" opacity=".65"/>` + e("M14 42Q10 25 21 22Q30 20.5 31.5 31") + `<path d="M8 46Q8 42 12 42H46Q52 42 56.5 37.5Q60 41 58 47Q55.5 53.5 48 53.5H13Q8 53.5 8 49.5Z" fill="url(#@sl)" ${Pe(1.4)}/><path d="${s}" stroke="${Ln(t,.55)}" stroke-width="1.1" stroke-linecap="round" opacity=".7"/><path d="M10.5 44H47Q52 44 55.5 41" fill="none" stroke="#ffffff" stroke-width="1.1" stroke-linecap="round" opacity=".45"/>` + e("M23 42Q25 31 31.5 31Q39 33 45 42") + e("M41 42Q45 33.5 51.5 39") + `<circle cx="31.5" cy="31" r="3.2" fill="${Hn(t,.5)}" ${Pe(1.1)}/>`)
    },
    boots_guard: n => C2(n, w4("pl", 16, 10, 30, 36), "", `<path d="M17 13H28V28.5L22.5 34L17 28.5Z" fill="url(#@pl)" ${Pe(1.1)}/><path d="M22.5 15V31" stroke="#ffffff" stroke-width="1" opacity=".7"/><path d="M37 36.5L44 40Q49 42.5 49 48V51H35.5Z" fill="url(#@pl)" ${Pe(1.1)}/><circle cx="19.5" cy="15.5" r="1" fill="${xe}"/><circle cx="25.5" cy="15.5" r="1" fill="${xe}"/><circle cx="39" cy="48" r="1" fill="${xe}"/><circle cx="45.5" cy="48" r="1" fill="${xe}"/><path d="M11.5 3.5H33.5L31.5 9.5H13.5Z" fill="${Hn(n,.45)}" ${Pe(1.1)}/>`),
    boots_arcane: n => C2(n, je("gs", "#ffe7ad", 1), "", '<path d="M13.5 6H31.5V9.2H13.5Z" fill="#f3cf85"/>' + We("gs", 23, 25, 12) + `<path d="${hn(23,25,7.5,.2)}" fill="#fff4d6" stroke="#8a5a14" stroke-width=".7"/><path d="M14.5 54H49.5" stroke="#8fe9ff" stroke-width="1.6" stroke-linecap="round"/><path d="${hn(45,22,3.4)}" fill="#ffffff"/><path d="${hn(52,33,2.4)}" fill="#c9f6ff"/><circle cx="40" cy="12" r="1.2" fill="#c9f6ff"/>`),
    boots_fury: n => C2(n, fn("wg", 2, 10, 24, 38, [
        [0, "#ffffff"],
        [1, Hn(n, .55)]
    ]), `<path d="M0 50H9M3 44H9" stroke="${Hn(n,.5)}" stroke-width="1.6" stroke-linecap="round" opacity=".6"/>`, `<path d="M25 27Q9 23 2 9Q13 14 25 18Z" fill="url(#@wg)" ${Pe(1.1)}/><path d="M25 32Q11 31 3 21Q13 24.5 25 25.5Z" fill="url(#@wg)" ${Pe(1.1)}/><path d="M25 37Q14 38.5 7 32.5Q15 33.5 25 32Z" fill="url(#@wg)" ${Pe(1.1)}/><circle cx="25.5" cy="27.5" r="3" fill="#f3cf85" ${Pe(1)}/>`),
    starfall_blade: n => dn(Mi(n), fn("bl", 0, 2, 0, 42, [
        [0, "#fffbe9"],
        [.45, n],
        [1, Ln(n, .4)]
    ]) + je("g", n, .85) + je("gs", "#fff6dc", 1), `<path d="M60 22L42 40M52 8L40 20" stroke="${Hn(n,.4)}" stroke-width="1.3" stroke-linecap="round" opacity=".5"/><g transform="rotate(40 32 32)">` + We("g", 32, 20, 24) + `<path d="M32 1L40 13L38.4 42H25.6L24 13Z" fill="url(#@bl)" ${Pe()}/><path d="M32 1L40 13L38.4 42H32Z" fill="#6a2f00" opacity=".26"/><path d="M32 7V40" stroke="#fffdf2" stroke-width="1.3" stroke-linecap="round" opacity=".9"/><path d="M16.5 39.5Q24 44 32 41.5Q40 44 47.5 39.5L45.5 47Q38 46 32 48.5Q26 46 18.5 47Z" fill="#3a4257" stroke="#f3cf85" stroke-width="1.2" stroke-linejoin="round"/><rect x="29.4" y="47.6" width="5.2" height="8" fill="${KB}" ${Pe(1)}/><path d="M32 55L35.4 58.6L32 62.2L28.6 58.6Z" fill="${n}" ${Pe(1)}/>` + We("gs", 32, 44.5, 7) + `<path d="${hn(32,44.5,4.6)}" fill="#fffdf2"/>` + We("gs", 32, 3, 9) + `<path d="${hn(32,3,5.5,.14)}" fill="#ffffff"/></g>`),
    sunchaser_bow: n => {
        const t = "M25.5 2.5Q19.5 5 22 9.5Q31 13 36.5 21Q42 29 39.5 32Q42 35 36.5 43Q31 51 22 54.5Q19.5 59 25.5 61.5",
            e = (s, i) => `<g transform="translate(0 ${s})" opacity="${i}"><path d="M13 32H52" stroke="#fff7da" stroke-width="1.8" stroke-linecap="round"/><path d="M50 27.5L60 32L50 36.5L53 32Z" fill="#ffffff"/></g>`;
        return dn(Mi(n), fn("bw", 0, 2, 0, 62, [
            [0, "#4a3018"],
            [.16, n],
            [.5, Hn(n, .5)],
            [.84, n],
            [1, "#4a3018"]
        ]) + je("g", n, .8), We("g", 36, 30, 26) + '<g transform="rotate(-38 32 32)">' + e(-10, .22) + e(10, .38) + `<path d="M22.5 6.5L11 32L22.5 57.5" fill="none" stroke="#fff7da" stroke-width="1.1" stroke-linejoin="round"/><path d="${t}" fill="none" stroke="${xe}" stroke-width="6.6" stroke-linecap="round"/><path d="${t}" fill="none" stroke="url(#@bw)" stroke-width="4.4" stroke-linecap="round"/><path d="M30 13.5Q35 17.5 38 23M30 50.5Q35 46.5 38 41" fill="none" stroke="#ffffff" stroke-width="1" stroke-linecap="round" opacity=".55"/><rect x="37" y="27" width="5.6" height="10" rx="1.6" fill="#7a4a1c" ${Pe(1)}/><path d="M37 30.3H42.6M37 33.7H42.6" stroke="#f3cf85" stroke-width=".9"/><path d="M11 32H53" stroke="${xe}" stroke-width="3.6" stroke-linecap="round"/><path d="M11 32H53" stroke="#fff7da" stroke-width="1.8" stroke-linecap="round"/><path d="M50 27L61.5 32L50 37L53.5 32Z" fill="#ffffff" ${Pe(1)}/><path d="M11 32L8 28H13L16.5 32L13 36H8Z" fill="#ff8a3a" ${Pe(.9)}/></g>`)
    },
    blood_scythe: n => dn(Mi(n), fn("bl", 27.5, 0, 36.5, 0, [
        [0, ak],
        [.28, sk],
        [.62, "#d9dee6"],
        [1, n]
    ]) + je("g", n, .7), '<g transform="rotate(42 32 32)">' + We("g", 32, 22, 22) + `<path d="M28 1.5L36 10V43H28Z" fill="url(#@bl)" ${Pe()}/><path d="M30.3 7V41" stroke="#ffffff" stroke-width="1.1" stroke-linecap="round" opacity=".85"/><path d="M36 10V43" stroke="${n}" stroke-width="1.6" opacity=".9"/><path d="M26.5 43H37.5V46.6H26.5Z" fill="#f3cf85" ${Pe(1)}/><rect x="29.2" y="46.6" width="5.6" height="8.4" fill="${Ln(n,.55)}" ${Pe(1)}/><path d="M29.2 49.3H34.8M29.2 52.1H34.8" stroke="#f3cf85" stroke-width=".9"/><circle cx="32" cy="59" r="4" fill="none" stroke="${xe}" stroke-width="4.6"/><circle cx="32" cy="59" r="4" fill="none" stroke="#f3cf85" stroke-width="2.4"/></g><path d="M45 30Q48.5 35 45 38.2Q41.5 35 45 30Z" fill="#ff5a55" ${Pe(.8)}/><path d="M38 41Q40.3 44.4 38 46.6Q35.7 44.4 38 41Z" fill="#ff5a55" ${Pe(.8)}/>`),
    piercing_spear: n => dn(Mi(n), w4("hd", -8, -16, 8, 8) + je("g", "#ffffff", .7), `<g fill="none" stroke="${Hn(n,.25)}" stroke-width="2.6" stroke-linecap="round" opacity=".8"><path d="M21 17A19 19 0 0 0 11.5 39"/><path d="M19 49.5A19 19 0 0 0 46 46.5"/><path d="M49.5 38A19 19 0 0 0 49 27"/></g><path d="M14 26L20 29M40 51L38 45M52.5 33L46.5 33" stroke="${Hn(n,.5)}" stroke-width="1.3" stroke-linecap="round" opacity=".7"/><path d="M9 57L42 22" stroke="${xe}" stroke-width="5.6" stroke-linecap="round"/><path d="M9 57L42 22" stroke="${_4}" stroke-width="3" stroke-linecap="round"/><path d="M38.5 25Q31.5 25.5 29.5 34Q34.5 32 40.5 31Z" fill="#e0453f" ${Pe(.9)}/><circle cx="9" cy="57" r="2.8" fill="${ik}" ${Pe(1)}/><g transform="translate(44 20) rotate(45)"><path d="M0 2L-9.5 1.5L-15 -5L-13.5 4.5L-9 8.5H0Z" fill="url(#@hd)" ${Pe()}/><path d="M-1 5H-9.5L-13 0" fill="none" stroke="#ffffff" stroke-width=".9" stroke-linejoin="round" opacity=".7"/><path d="M0 -16L6.2 -3L0 3.5L-6.2 -3Z" fill="url(#@hd)" ${Pe()}/><path d="M0 -14V2" stroke="#ffffff" stroke-width="1" opacity=".8"/><rect x="-3.4" y="7.5" width="6.8" height="3.6" rx="1" fill="#f3cf85" ${Pe(.9)}/></g>` + We("g", 56.5, 8.5, 8) + `<path d="${hn(56.5,8.5,4.2,.14)}" fill="#ffffff"/>`),
    phantom_edge: n => {
        const t = "M27 42Q20.5 21 32.5 7Q40 -1.5 48.5 7.5Q41.5 5.5 38 12Q30.5 24 35.5 42Z";
        return dn(Mi(n), fn("bl", 22, 0, 46, 0, [
            [0, "#ffffff"],
            [.45, Hn(n, .55)],
            [1, n]
        ]) + je("g", n, .8) + je("gs", "#ffffff", 1), `<g transform="translate(-1 2) rotate(30 32 32)"><path d="${t}" transform="translate(-8 3)" fill="${n}" opacity=".26"/>` + We("g", 34, 20, 22) + `<path d="${t}" fill="url(#@bl)" ${Pe()}/><path d="M29.5 40Q24 22 34 9.5Q39.5 3 45 6" fill="none" stroke="#ffffff" stroke-width="1.2" stroke-linecap="round" opacity=".9"/><path d="M22 42H40.5Q42.5 42 42.5 44.2Q42.5 46.4 40.5 46.4H22Q20 46.4 20 44.2Q20 42 22 42Z" fill="#2a2244" stroke="${Hn(n,.2)}" stroke-width="1.1"/><rect x="28.6" y="46.4" width="5.4" height="9.2" fill="#15131f" ${Pe(1)}/><path d="M28.6 49.4H34M28.6 52.4H34" stroke="${n}" stroke-width="1"/><path d="M31.3 55.6L35 59.3L31.3 63L27.6 59.3Z" fill="${Hn(n,.2)}" ${Pe(1)}/>` + We("gs", 48, 7, 9) + `<path d="${hn(48,7,6.5,.12)}" fill="#ffffff"/></g>`)
    },
    astral_staff: n => dn(Mi(n), fn("st", 35, 5, 55, 25, [
        [0, "#ffffff"],
        [1, n]
    ]) + je("g", n, 1), `<path d="M16 59L38 26" stroke="${xe}" stroke-width="5.8" stroke-linecap="round"/><path d="M16 59L38 26" stroke="#9fb7e8" stroke-width="3" stroke-linecap="round"/><path d="M22 46.5L26 49.2M29.5 35.5L33.5 38.2" stroke="#f3cf85" stroke-width="2" stroke-linecap="round"/><path d="M38 26Q28 20 33 8M38 26Q46 32 57 26" fill="none" stroke="${xe}" stroke-width="5" stroke-linecap="round"/><path d="M38 26Q28 20 33 8M38 26Q46 32 57 26" fill="none" stroke="#f3cf85" stroke-width="2.6" stroke-linecap="round"/><circle cx="38" cy="26" r="3.2" fill="#fff4d6" ${Pe(1)}/>` + We("g", 45, 15, 17) + `<ellipse cx="45" cy="15" rx="14" ry="4.6" transform="rotate(-25 45 15)" fill="none" stroke="#c9f6ff" stroke-width="1.1" opacity=".8"/><path d="${hn(45,15,11,.22)}" fill="url(#@st)" stroke="${Ln(n,.5)}" stroke-width=".8"/><path d="${hn(45,15,5)}" fill="#ffffff"/><circle cx="16" cy="59" r="2.6" fill="#f3cf85" ${Pe(1)}/><circle cx="14" cy="22" r="1.3" fill="#c9f6ff"/><path d="${hn(20,13,2.8)}" fill="#ffffff"/>`),
    void_crown: n => dn(Mi(n), ok("cr", n, 8, 10, 56, 52) + Vo("vo", 32, 34, 8.5, [
        [0, "#000000"],
        [.55, "#1c0845"],
        [1, n]
    ]) + je("g", n, .85), We("g", 32, 32, 28) + `<path d="M11 44L7.5 19L21 30L32 10.5L43 30L56.5 19L53 44Z" fill="url(#@cr)" ${Pe()}/><path d="M21 30L22.5 44M43 30L41.5 44" stroke="${Ln(n,.55)}" stroke-width="1.1" opacity=".55"/><path d="M7.5 19L21 30L32 10.5" fill="none" stroke="#ffffff" stroke-width="1" stroke-linejoin="round" opacity=".55"/><path d="M10.5 44H53.5V51Q53.5 53.5 51 53.5H13Q10.5 53.5 10.5 51Z" fill="#241c42" stroke="${Hn(n,.4)}" stroke-width="1.2"/><path d="M20 46L22.6 48.8L20 51.6L17.4 48.8ZM44 46L46.6 48.8L44 51.6L41.4 48.8ZM32 46L34.6 48.8L32 51.6L29.4 48.8Z" fill="${Hn(n,.6)}"/><circle cx="7.5" cy="19" r="2.8" fill="#ece2ff" ${Pe(1)}/><circle cx="56.5" cy="19" r="2.8" fill="#ece2ff" ${Pe(1)}/><circle cx="32" cy="10.5" r="3.2" fill="#ece2ff" ${Pe(1)}/><circle cx="32" cy="34" r="7.8" fill="url(#@vo)" stroke="#ece2ff" stroke-width="1.3"/><path d="M27.5 32Q29.5 28.5 33.5 29" fill="none" stroke="#ffffff" stroke-width="1.3" stroke-linecap="round" opacity=".85"/>`),
    winter_scepter: n => dn(Mi(n), fn("ic", 30, 6, 56, 32, [
        [0, "#ffffff"],
        [1, n]
    ]) + je("g", n, .9), `<path d="M14 59L37 27" stroke="${xe}" stroke-width="5.8" stroke-linecap="round"/><path d="M14 59L37 27" stroke="#c4d8e8" stroke-width="3" stroke-linecap="round"/><path d="M20 47.5L24 50.5M27 37.5L31 40.5" stroke="#5c7fa6" stroke-width="2" stroke-linecap="round"/><path d="M35 33L27 27L36 27.5Z" fill="#e8fbff" ${Pe(1)}/><path d="M39 33L47 36L40.5 29Z" fill="${n}" ${Pe(1)}/>` + We("g", 43, 19, 20) + `<path d="${Mr(43,19,6,14.5,5.2)}" fill="url(#@ic)" stroke="#1b4a66" stroke-width="1.1" stroke-linejoin="round"/><path d="M43 4.5V33.5M30.4 11.8L55.6 26.2M30.4 26.2L55.6 11.8" stroke="#ffffff" stroke-width=".9" opacity=".75"/><path d="${Mr(43,19,6,5.6,3.4)}" fill="#ffffff"/><circle cx="14" cy="59" r="2.6" fill="#c4d8e8" ${Pe(1)}/><g stroke="#e8fbff" stroke-width="1.2" stroke-linecap="round"><path d="M14 14V22M10.5 16L17.5 20M10.5 20L17.5 16"/><path d="M53 42V48M50.4 43.5L55.6 46.5M50.4 46.5L55.6 43.5"/></g>`),
    sage_codex: n => {
        let t = "",
            e = "";
        for (let s = 0; s < 7; s++) {
            const i = 9.5 + s * 5.2,
                a = 13 + s % 2 * 1.2;
            t += `<rect x="${i.toFixed(1)}" y="${a.toFixed(1)}" width="4.8" height="38" rx="1" fill="url(#@bm)" ${Pe(.9)}/>`, s > 0 && (e += `M${(i+1.3).toFixed(1)} 27h2.2M${(i+1.3).toFixed(1)} 31h2.2M${(i+1.3).toFixed(1)} 35h2.2M${(i+1.3).toFixed(1)} 39h2.2`)
        }
        return dn(Mi(n), fn("bm", 0, 12, 0, 52, [
            [0, Hn(n, .5)],
            [.5, n],
            [1, Ln(n, .45)]
        ]) + fn("rl", 45, 0, 56, 0, [
            [0, Ln(n, .35)],
            [.45, Hn(n, .35)],
            [1, Ln(n, .6)]
        ]) + je("g", "#fff6dc", .85), '<g transform="rotate(-8 32 32)">' + We("g", 28, 33, 24) + t + `<path d="${e}" stroke="#5a3a12" stroke-width="1.3" stroke-linecap="round"/><path d="M8.5 20.5H47M8.5 45H47" stroke="${xe}" stroke-width="3.2" stroke-linecap="round"/><path d="M8.5 20.5H47M8.5 45H47" stroke="#c8523c" stroke-width="1.7" stroke-linecap="round"/><rect x="45.5" y="10" width="10" height="44" rx="5" fill="url(#@rl)" ${Pe(1.2)}/><ellipse cx="50.5" cy="13" rx="3.6" ry="1.8" fill="${Ln(n,.62)}"/><path d="M45.5 20.5H55.5M45.5 45H55.5" stroke="#c8523c" stroke-width="1.7"/><path d="M48 17V50" stroke="#ffffff" stroke-width="1" stroke-linecap="round" opacity=".5"/><path d="M50.5 54V60" stroke="#c8523c" stroke-width="1.5" stroke-linecap="round"/><path d="M48.8 59.5H52.2L51.3 63H49.7Z" fill="#c8523c"/></g><path d="${hn(51,9,3.6)}" fill="#ffffff"/><path d="${hn(8,54,2.4)}" fill="#fff6dc"/>`)
    },
    guardian_plate: n => dn(Mi(n), fn("pl", 10, 8, 54, 56, [
        [0, Hn(n, .6)],
        [.45, n],
        [1, Ln(n, .55)]
    ]) + je("g", "#ffcf70", 1), `<path d="M32 13L41 9Q48 7.5 54 12.5L57.5 25L48 30V44Q42 54 32 57.5Q22 54 16 44V30L6.5 25L10 12.5Q16 7.5 23 9Z" fill="url(#@pl)" ${Pe(1.5)}/><path d="M6.5 25L10 12.5Q16 7.5 23 9L20.5 22Q13.5 22 6.5 25Z" fill="${Hn(n,.5)}" ${Pe(1.1)}/><path d="M57.5 25L54 12.5Q48 7.5 41 9L43.5 22Q50.5 22 57.5 25Z" fill="${n}" ${Pe(1.1)}/><path d="M23 9L32 13L41 9L38.5 17.5Q32 20.5 25.5 17.5Z" fill="${Ln(n,.5)}" ${Pe(1.1)}/><path d="M32 20V57" stroke="#ffffff" stroke-width="1.2" opacity=".4"/><path d="M19.5 30.5Q26 36.5 32 33.5Q38 36.5 44.5 30.5M18 40Q32 46.5 46 40M21.5 47.5Q32 52.5 42.5 47.5" fill="none" stroke="${Ln(n,.6)}" stroke-width="1.3" stroke-linecap="round" opacity=".7"/><circle cx="13" cy="17" r="1.2" fill="${xe}"/><circle cx="51" cy="17" r="1.2" fill="${xe}"/>` + We("g", 32, 27, 9) + '<path d="M32 22L36.2 27L32 32L27.8 27Z" fill="#ffcf70" stroke="#fffdf2" stroke-width="1"/>'),
    starweave_cloak: n => {
        const t = "M17.5 21Q13.5 16.5 18.5 13.5Q18.5 8.5 24.5 9.5Q27.5 5 32 8Q36.5 5 39.5 9.5Q45.5 8.5 45.5 13.5Q50.5 16.5 46.5 21Q48.5 26.5 42.5 26Q39.5 30 36 26.5Q32 30.5 28 26.5Q24.5 30 21.5 26Q15.5 26.5 17.5 21Z",
            e = "M11 57Q21.5 50.5 32 57Q42.5 50.5 53 57";
        return dn(Mi(n), fn("ck", 0, 10, 0, 58, [
            [0, Hn(n, .35)],
            [.45, n],
            [1, B0(n, "#0a1838", .72)]
        ]) + fn("fr", 0, 5, 0, 30, [
            [0, "#ffffff"],
            [1, "#e2d3b4"]
        ]) + je("g", n, .7), We("g", 32, 36, 30) + `<path d="M22 15L45 15.5Q56 34 54 58Q43 51.5 32 58Q21 51.5 10 58Q8 34 19 15.5Z" fill="url(#@ck)" ${Pe(1.4)}/><path d="M26 27Q24 41 21 53M38 27Q40 41 43 53M32 29V56" fill="none" stroke="${Ln(n,.6)}" stroke-width="1.2" stroke-linecap="round" opacity=".4"/><path d="M19 15.5Q11 30 10.5 50" fill="none" stroke="#ffffff" stroke-width="1" stroke-linecap="round" opacity=".35"/><path d="${e}" fill="none" stroke="${xe}" stroke-width="7" stroke-linecap="round"/><path d="${e}" fill="none" stroke="#efe3c8" stroke-width="4.8" stroke-linecap="round"/><path d="M15 53.5V57M20 51.5V55M25.5 52.5V56M32 55V58.5M38.5 52.5V56M44 51.5V55M49 53.5V57" stroke="#b9a57e" stroke-width=".9" stroke-linecap="round"/><path d="${t}" fill="url(#@fr)" ${Pe(1.3)}/><path d="M21 17.5L23 20.5M26 13L27.5 16M37 13L36 16M43 17.5L41 20.5M25 22.5L26.5 24.5M39 22.5L37.5 24.5M32 22.5V25.5" stroke="#b9a57e" stroke-width="1" stroke-linecap="round"/><ellipse cx="32" cy="14.5" rx="5.4" ry="2.7" fill="#061220"/><circle cx="32" cy="27.5" r="2.8" fill="#f3cf85" ${Pe(1)}/>`)
    },
    undying_heart: n => {
        let t = "";
        for (let s = 0; s < 8; s++) {
            const [i, a] = Wo(32, 32, 20.2, s * 45 + 22.5);
            t += `<circle cx="${i}" cy="${a}" r="1.3" fill="#fff4d6" stroke="#6b4614" stroke-width=".5"/>`
        }
        const e = s => `<path d="${s}" stroke="${xe}" stroke-width="6" stroke-linecap="round"/><path d="${s}" stroke="${_4}" stroke-width="3.6" stroke-linecap="round"/>`;
        return dn(Mi(n), fn("rm", 10, 10, 54, 54, [
            [0, "#fff1c4"],
            [.45, "#d9a548"],
            [1, "#6b4614"]
        ]) + Vo("ht", 27, 25, 26, [
            [0, Hn(n, .62)],
            [.5, n],
            [1, Ln(n, .55)]
        ]) + je("g", n, .85) + je("gc", "#fff0f3", .9), We("g", 32, 32, 31) + e("M7 7L17 17") + e("M57 7L47 17") + e("M7 57L17 47") + e("M57 57L47 47") + `<circle cx="32" cy="32" r="23" fill="url(#@rm)" ${Pe(1.5)}/><circle cx="32" cy="32" r="17.2" fill="url(#@ht)" stroke="#6b4614" stroke-width="1.2"/>` + t + '<path d="M19.5 25A14.5 14.5 0 0 1 30 17.7" fill="none" stroke="#ffffff" stroke-width="2.2" stroke-linecap="round" opacity=".6"/>' + We("gc", 32, 32, 12) + `<path d="M32 42L23.3 33Q20 27.5 24.7 24.7Q29.2 22.8 32 27.4Q34.8 22.8 39.3 24.7Q44 27.5 40.7 33Z" fill="#fff3f5" stroke="${Ln(n,.5)}" stroke-width="1" stroke-linejoin="round"/><path d="M26 28.5Q27.2 26.3 29.3 26.6" fill="none" stroke="${n}" stroke-width="1.1" stroke-linecap="round" opacity=".7"/>`)
    },
    thorn_mail: n => {
        let t = "";
        for (let e = 0; e < 8; e++) {
            const [s, i] = Wo(32, 33, 14.5, e * 45 - 90);
            t += `<circle cx="${s}" cy="${i}" r="1.3" fill="#f1f8d8" stroke="${Ln(n,.6)}" stroke-width=".5"/>`
        }
        return dn(Mi(n), Vo("bd", 26, 26, 30, [
            [0, Hn(n, .5)],
            [.5, n],
            [1, Ln(n, .6)]
        ]) + fn("sp", 0, 4, 0, 62, [
            [0, "#f8fbe6"],
            [1, Ln(n, .15)]
        ]), `<path d="${Mr(32,33,8,28.5,15,-67.5)}" fill="url(#@sp)" ${Pe(1.2)}/><circle cx="32" cy="33" r="20" fill="url(#@bd)" ${Pe(1.5)}/><circle cx="32" cy="33" r="17.3" fill="none" stroke="${Ln(n,.55)}" stroke-width="1.2" opacity=".6"/><circle cx="32" cy="33" r="10.5" fill="none" stroke="${Ln(n,.6)}" stroke-width="1.3" opacity=".65"/><path d="M32 13V22.5M32 43.5V53M12 33H21.5M42.5 33H52" stroke="${Ln(n,.6)}" stroke-width="1.1" opacity=".5"/>` + t + `<path d="M17.5 25.5A16.5 16.5 0 0 1 28.5 16.8" fill="none" stroke="#ffffff" stroke-width="1.8" stroke-linecap="round" opacity=".5"/><circle cx="32" cy="33" r="7" fill="${Ln(n,.35)}" ${Pe(1.2)}/><path d="${Mr(32,33,4,9,3,-90)}" fill="url(#@sp)" ${Pe(1)}/><circle cx="32" cy="33" r="1.6" fill="#ffffff"/>`)
    }
};

function Po(n) {
    return tH[n](ln[n].color)
}
const Ye = 'fill="currentColor"',
    Ne = (n = 2.2) => `fill="none" stroke="currentColor" stroke-width="${n}" stroke-linecap="round" stroke-linejoin="round"`;

function eH() {
    let t = "";
    for (let e = 0; e < 8; e++) {
        const s = e * 360 / 8,
            i = [
                [s - 13, 7.4],
                [s - 8, 10.2],
                [s + 8, 10.2],
                [s + 13, 7.4]
            ];
        for (const [a, o] of i) {
            const r = (a - 90) * Math.PI / 180;
            t += `${t?"L":"M"}${(12+Math.cos(r)*o).toFixed(2)} ${(12+Math.sin(r)*o).toFixed(2)}`
        }
    }
    return `${t}ZM12 8.4a3.6 3.6 0 1 0 0 7.2a3.6 3.6 0 1 0 0-7.2Z`
}
const M3 = `<path d="M21.2 2.8l-1 5.6-8.9 8.9-3.6-3.6 8.9-8.9z" ${Ye}/><path d="M4.6 12.6l6.8 6.8M7.2 16.8l-3.6 3.6" ${Ne(2.5)}/>`,
    Vp = '<rect x="2.8" y="2.8" width="18.4" height="18.4" rx="3" fill="currentColor" fill-opacity=".12" stroke="currentColor" stroke-opacity=".5" stroke-width="1.4"/><rect x="4.6" y="15.6" width="3.8" height="3.8" rx=".8" fill="currentColor" fill-opacity=".55"/><rect x="15.6" y="4.6" width="3.8" height="3.8" rx=".8" fill="currentColor" fill-opacity=".55"/>',
    Zx = {
        kill: M3,
        death: `<path fill-rule="evenodd" d="M12 2.4c-4.8 0-8.2 3.2-8.2 7.7 0 2.6 1.2 4.6 3 5.9v2.8c0 .9.7 1.6 1.6 1.6h7.2c.9 0 1.6-.7 1.6-1.6V16c1.8-1.3 3-3.3 3-5.9 0-4.5-3.400-7.700-8.200-7.700zM8.700 8.600a2.300 2.300 0 1 0 0 4.600a2.300 2.300 0 1 0 0-4.600zM15.300 8.600a2.300 2.300 0 1 0 0 4.600a2.300 2.300 0 1 0 0-4.600zM12 13.400l-1.300 2.400h2.600zM10 17.600h.9v2.800H10zM13.100 17.600h.9v2.800h-.9z" ${Ye}/>`,
        assist: `<g ${Ye}><rect x="6.600" y="10" width="11" height="11.400" rx="3.600"/><rect x="6.600" y="4.800" width="2.300" height="8" rx="1.150"/><rect x="9.500" y="2.800" width="2.300" height="9" rx="1.150"/><rect x="12.400" y="3.200" width="2.300" height="9" rx="1.150"/><rect x="15.300" y="5.200" width="2.300" height="8" rx="1.150"/><rect x="2.900" y="11" width="2.500" height="7.200" rx="1.250" transform="rotate(-32 4.150 14.600)"/></g>`,
        cs: `<path fill-rule="evenodd" d="M5.500 9.500l-2-5.700 5 2.700a8.500 8.500 0 0 1 7 0l5-2.700-2 5.700c1 1.300 1.500 2.800 1.500 4.500 0 4-3.400 7-8 7s-8-3-8-7c0-1.700.5-3.200 1.500-4.500zM6.800 12.800l4 1.400v1.600l-4-.6zM17.200 12.800l-4 1.400v1.600l4-.6z" ${Ye}/>`,
        damage: `<path d="${Mr(12,12,8,10.4,4.6)}" ${Ye}/>`,
        shield: `<path fill-rule="evenodd" d="M12 2.200l8 3v6.300c0 5-3.400 8.500-8 10.300-4.600-1.800-8-5.300-8-10.300V5.200zM12 5l-5.400 2v4.500c0 3.300 2.200 5.900 5.400 7.300z" ${Ye}/>`,
        tower: `<path d="M12 1.800l3.600 6.200-1.700 7.500h-3.800L8.400 8z" ${Ye}/><path d="M5.500 10.500Q12 14 18.500 10.500" ${Ne(1.6)} opacity=".7"/><path d="M7 17.200h10l1.800 4.300H5.200z" ${Ye}/>`,
        core: `<path d="M12 1.800l6 7.200-6 9.200-6-9.200z" ${Ye}/><path d="M4 16.500Q12 22.500 20 16.500" ${Ne(1.8)}/><path d="M7.500 20.800h9" ${Ne(1.8)}/>`,
        monster: `<path d="M5 3.500C7.500 8.500 8 14 6 20.500M11 2.500C13.500 8 14 14.500 12 21.500M17 3.500C19.500 8.500 20 14 18 20.500" ${Ne(2.6)}/>`,
        heart: `<path d="M12 21l-8.200-8.200C1.500 10.300 2 6.300 5 4.600c2.400-1.300 5.200-.5 7 1.900 1.800-2.400 4.600-3.200 7-1.900 3 1.700 3.500 5.700 1.200 8.200z" ${Ye}/>`,
        mana: `<path d="M12 2.200c3.200 4.200 6.500 8 6.500 12a6.500 6.500 0 0 1-13 0c0-4 3.300-7.800 6.500-12z" ${Ye}/>`,
        level: `<path d="M12 3l7.500 8H15v4.500H9V11H4.500zM9 17.500h6v2.800H9z" ${Ye}/>`,
        crown: `<path d="M3.500 17.500L2 7l5.500 4.200L12 3.500l4.500 7.700L22 7l-1.500 10.500zM4 19.300h16v2.200H4z" ${Ye}/>`,
        settings: `<path fill-rule="evenodd" d="${eH()}" ${Ye}/>`,
        pause: `<rect x="5.500" y="4" width="4.600" height="16" rx="1.500" ${Ye}/><rect x="13.900" y="4" width="4.600" height="16" rx="1.500" ${Ye}/>`,
        play: `<path d="M7 3.800v16.400c0 .8.900 1.300 1.600.8l12-8.200c.6-.4.6-1.200 0-1.600l-12-8.200c-.7-.5-1.600 0-1.600.8z" ${Ye}/>`,
        close: `<path d="M5.500 5.500l13 13M18.500 5.500l-13 13" ${Ne(2.8)}/>`,
        check: `<path d="M4.500 12.500l5 5L19.500 7" ${Ne(2.9)}/>`,
        plus: `<path d="M12 4.500v15M4.500 12h15" ${Ne(2.8)}/>`,
        minus: `<path d="M4.500 12h15" ${Ne(2.8)}/>`,
        back: `<path d="M10.500 5L3.500 12l7 7M4.500 12H20.500" ${Ne(2.6)}/>`,
        chevron_left: `<path d="M14.500 4.500L7 12l7.500 7.500" ${Ne(2.8)}/>`,
        chevron_right: `<path d="M9.500 4.500L17 12l-7.500 7.500" ${Ne(2.8)}/>`,
        chevron_up: `<path d="M4.500 14.500L12 7l7.500 7.500" ${Ne(2.8)}/>`,
        chevron_down: `<path d="M4.500 9.500L12 17l7.500-7.500" ${Ne(2.8)}/>`,
        home: `<path d="M12 2.800L2.500 11h2.800v9.200h5v-6h3.400v6h5V11h2.800z" ${Ye}/>`,
        again: `<path d="M19.500 12a7.500 7.500 0 1 1-2.400-5.500" ${Ne(2.5)}/><path d="M20.500 2.800v5.400h-5.400z" ${Ye}/>`,
        lock: `<path d="M8 10.200V7.800a4 4 0 0 1 8 0v2.400" ${Ne(2.3)}/><path fill-rule="evenodd" d="M6.500 10h11c1 0 1.800.8 1.800 1.800v7.400c0 1-.8 1.800-1.800 1.800h-11c-1 0-1.800-.8-1.800-1.800v-7.400c0-1 .8-1.800 1.800-1.800zM12 13.200a1.700 1.700 0 0 0-.9 3.100v2h1.800v-2a1.700 1.700 0 0 0-.9-3.100z" ${Ye}/>`,
        info: `<circle cx="12" cy="12" r="9" ${Ne(2)}/><path d="M12 11v6" ${Ne(2.4)}/><circle cx="12" cy="7.600" r="1.400" ${Ye}/>`,
        clock: `<circle cx="12" cy="12" r="9" ${Ne(2)}/><path d="M12 6.800V12l3.600 2.400" ${Ne(2.2)}/>`,
        hourglass: `<path d="M6 3h12M6 21h12M7.500 3v3.500c0 2.500 4.500 4 4.500 5.500s-4.500 3-4.500 5.500V21M16.500 3v3.500c0 2.500-4.500 4-4.500 5.500s4.500 3 4.500 5.500V21" ${Ne(2)}/>`,
        eye: `<path d="M1.800 12C4.500 7.500 8 5.300 12 5.300S19.500 7.500 22.200 12c-2.700 4.500-6.200 6.700-10.200 6.700S4.500 16.500 1.800 12z" ${Ne(2)}/><circle cx="12" cy="12" r="3.200" ${Ye}/>`,
        target: `<circle cx="12" cy="12" r="7" ${Ne(2)}/><path d="M12 2v5M12 17v5M2 12h5M17 12h5" ${Ne(2.2)}/><circle cx="12" cy="12" r="1.800" ${Ye}/>`,
        cancel: `<circle cx="12" cy="12" r="9" ${Ne(2.3)}/><path d="M5.800 5.800l12.400 12.400" ${Ne(2.3)}/>`,
        shop: `<path fill-rule="evenodd" d="M9 2.800h6l-1.300 3.400c3.600 2.200 6.300 6.200 6.300 9.800 0 3.600-3 5.500-8 5.500s-8-1.900-8-5.500c0-3.600 2.700-7.600 6.300-9.800zM${hn(12,14,4.6,.2).slice(1)}" ${Ye}/>`,
        scoreboard: `<g ${Ye}><rect x="2.800" y="3.600" width="4.400" height="4.400" rx="1.100"/><rect x="9.300" y="4.600" width="12" height="2.400" rx="1.200"/><rect x="2.800" y="9.800" width="4.400" height="4.400" rx="1.100"/><rect x="9.300" y="10.800" width="12" height="2.400" rx="1.200"/><rect x="2.800" y="16" width="4.400" height="4.400" rx="1.100"/><rect x="9.300" y="17" width="12" height="2.400" rx="1.200"/></g>`,
        volume: `<path d="M3 9.200h3.600L12 4.500v15l-5.400-4.700H3z" ${Ye}/><path d="M15.300 8.500a5 5 0 0 1 0 7M18 5.800a8.800 8.800 0 0 1 0 12.400" ${Ne(2.1)}/>`,
        mute: `<path d="M3 9.200h3.600L12 4.500v15l-5.400-4.700H3z" ${Ye}/><path d="M15.500 9l5.500 6M21 9l-5.500 6" ${Ne(2.3)}/>`,
        sfx: `<path d="M3 9.200h3.600L12 4.500v15l-5.400-4.700H3z" ${Ye}/><path d="M${hn(18,12,4.8,.2).slice(1)}" ${Ye}/>`,
        music: `<path d="M8.800 18V5.800l10.400-2.300V15.500" ${Ne(2.2)}/><ellipse cx="6.300" cy="18" rx="3" ry="2.500" ${Ye}/><ellipse cx="16.700" cy="15.500" rx="3" ry="2.500" ${Ye}/>`,
        quality: `<path d="M12 2.500l7.500 6.500-7.500 12.500L4.500 9z" ${Ne(2)}/><path d="M4.500 9h15M9 9l3 12.500M15 9l-3 12.500M12 2.500L9 9M12 2.500l3 6.500" ${Ne(1.3)}/>`,
        fps: `<path d="M3.500 17a8.500 8.500 0 1 1 17 0" ${Ne(2.3)}/><path d="M12 17l4.500-7" ${Ne(2.5)}/><circle cx="12" cy="17" r="2" ${Ye}/>`,
        shake: `<rect x="6.500" y="6" width="11" height="12" rx="2.200" ${Ne(2.2)}/><circle cx="12" cy="12" r="2.400" ${Ye}/><path d="M2.500 8.500v7M21.500 8.500v7" ${Ne(2.2)}/>`,
        keyboard: `<rect x="2" y="5.500" width="20" height="13" rx="2.500" ${Ne(2)}/><path d="M6 9.500h1M10 9.500h1M14 9.500h1M18 9.500h.300M6 12.500h1M10 12.500h1M14 12.500h1M18 12.500h.300M8 15.500h8" ${Ne(1.8)}/>`,
        mouse: `<rect x="6.500" y="2.500" width="11" height="19" rx="5.500" ${Ne(2)}/><path d="M12 2.500v7M6.500 9.500h11" ${Ne(1.8)}/>`,
        touch: `<path d="M9.200 11.500V5.200a1.900 1.900 0 0 1 3.800 0v5.300l4.600 1.200c1.200.3 2 1.500 1.800 2.700l-.8 4.800c-.2 1.200-1.200 2-2.400 2h-4.500c-.8 0-1.500-.4-2-1l-4-5.200c-.6-.8-.4-1.900.4-2.400.7-.4 1.500-.3 2.100.2z" ${Ye}/><path d="M5.500 6.500a5.700 5.700 0 0 1 11.200-1.500" ${Ne(1.7)} opacity=".7"/>`,
        joystick: `<circle cx="12" cy="12" r="9.500" ${Ne(1.8)} opacity=".6"/><circle cx="12" cy="12" r="4.400" ${Ye}/>`,
        star: `<path d="${Mr(12,12.6,5,10.2,4.3)}" ${Ye}/>`,
        star_empty: `<path d="${Mr(12,12.6,5,9.4,4.1)}" ${Ne(1.7)}/>`,
        spark: `<path d="${hn(12,12,10.5,.18)}" ${Ye}/>`
    },
    M4 = n => Zx[n],
    nH = Ye,
    sH = Ne;

function iH() {
    return Kh(24, `<defs>${fn("c",4,2,20,22,[[0,"#fff6d8"],[.45,"#f3cf85"],[1,"#a8742c"]])}${Vo("h",9,8,9,[[0,"#ffffff",.9],[1,"#ffffff",0]])}</defs><circle cx="12" cy="12" r="10" fill="url(#@c)" stroke="#6b4614" stroke-width="1.200"/><circle cx="12" cy="12" r="7.200" fill="none" stroke="#8d6226" stroke-width="1" opacity=".8"/><path d="${hn(12,12,5.6,.22)}" fill="#7a5220"/><path d="${hn(12,11.5,5.2,.22)}" fill="#fff4d6"/><circle cx="9" cy="8" r="6" fill="url(#@h)"/>`, "sf-ico sf-ico--color")
}

function Vt(n) {
    return n === "gold" ? iH() : Kh(24, Zx[n])
} [...Object.keys(Zx)];
const aH = {
    tank: `<path fill-rule="evenodd" d="M12 1.800l8.500 3.200v6.500c0 5.200-3.600 8.900-8.500 10.700-4.900-1.800-8.500-5.500-8.500-10.700V5zM12 4.700L6.200 6.900v4.600c0 3.600 2.400 6.300 5.800 7.800 3.400-1.500 5.800-4.200 5.800-7.800V6.900zM12 7.500l3.500 4.300-3.500 4.700-3.500-4.700z" ${Ye}/>`,
    fighter: `${M3}<g transform="matrix(-1 0 0 1 24 0)">${M3}</g>`,
    mage: `<path d="${hn(10,13.5,8.8,.2)}" ${Ye}/><path d="${hn(18.8,5.6,4,.2)}" ${Ye}/><path d="${hn(19.5,18.2,2.6,.2)}" ${Ye}/>`,
    marksman: `<path d="M6.500 2.800c8.500 3 8.500 15.400 0 18.400" ${Ne(2.5)}/><path d="M6.500 2.800v18.400" ${Ne(1.3)}/><path d="M2.500 12h14" ${Ne(2.2)}/><path d="M15.500 7.800L22.300 12l-6.800 4.200z" ${Ye}/>`,
    assassin: `<path d="M12 22.500l-3.400-12.300L12 7.200l3.400 3-3.400 12.300z" ${Ye}/><path d="M6.800 7h10.400" ${Ne(2.6)}/><path d="M12 1.800v4" ${Ne(3)}/><path d="M4 13.500l2.500 4M20 13.500l-2.500 4" ${Ne(1.7)} opacity=".75"/>`
};

function Ar(n) {
    return Kh(24, aH[n])
}
const oH = {
    top: `${Vp}<path d="M6.500 14.500V8.500q0-2 2-2h6" ${Ne(2.6)}/>`,
    mid: `${Vp}<path d="M8.300 15.700l7.400-7.400" ${Ne(2.6)}/>`,
    bot: `${Vp}<path d="M9.500 17.500h6q2 0 2-2v-6" ${Ne(2.6)}/>`,
    jungle: `${Vp}<path d="M12.200 6.200c2.800 1.600 3.800 4.400 2.600 7.400-.5 1.300-1.500 2.300-2.800 2.800-2.200-1.600-3-4-2.200-6.600.4-1.400 1.200-2.600 2.400-3.600zM12 11v6.800" fill="currentColor" stroke="currentColor" stroke-width="1" stroke-linecap="round" stroke-linejoin="round"/>`
};

function k3(n) {
    return Kh(24, oH[n])
}
const S3 = {
        top: "上路",
        mid: "中路",
        bot: "下路",
        jungle: "打野"
    },
    T3 = {
        stun: {
            name: "眩晕",
            kind: "debuff"
        },
        airborne: {
            name: "击飞",
            kind: "debuff"
        },
        root: {
            name: "定身",
            kind: "debuff"
        },
        slow: {
            name: "减速",
            kind: "debuff"
        },
        silence: {
            name: "沉默",
            kind: "debuff"
        },
        shield: {
            name: "护盾",
            kind: "buff"
        },
        haste: {
            name: "加速",
            kind: "buff"
        },
        attack_speed: {
            name: "攻速提升",
            kind: "buff"
        },
        dmg_reduction: {
            name: "减伤",
            kind: "buff"
        },
        untargetable: {
            name: "不可选中",
            kind: "buff"
        },
        unstoppable: {
            name: "免疫控制",
            kind: "buff"
        },
        burn: {
            name: "灼烧",
            kind: "debuff"
        },
        recall: {
            name: "回城中",
            kind: "neutral"
        },
        restore: {
            name: "疗伤中",
            kind: "buff"
        },
        fountain: {
            name: "泉水回复",
            kind: "buff"
        },
        respawn_guard: {
            name: "复活保护",
            kind: "buff"
        },
        frost_insight: {
            name: "蓝buff",
            kind: "buff"
        },
        ember_might: {
            name: "红buff",
            kind: "buff"
        },
        star_blessing: {
            name: "巨灵buff",
            kind: "buff"
        },
        panyue_passive: {
            name: "覆盾震地",
            kind: "buff"
        },
        panyue_bulwark: {
            name: "拥盾怒目",
            kind: "buff"
        },
        chijin_ember: {
            name: "越砍越勇",
            kind: "buff"
        },
        chijin_blaze: {
            name: "半路杀出 · 攻速",
            kind: "buff"
        },
        chijin_spin: {
            name: "抡圆了砍",
            kind: "buff"
        },
        xingli_mark: {
            name: "余音",
            kind: "debuff"
        },
        fengling_gale: {
            name: "连射",
            kind: "buff"
        },
        fengling_crit: {
            name: "下一箭必暴",
            kind: "buff"
        },
        yeque_shadow: {
            name: "得手",
            kind: "buff"
        },
        tower_focus: {
            name: "防御塔锁定",
            kind: "debuff"
        }
    },
    Ys = nH,
    Eo = sH;

function Hs(n, t) {
    return dn([Hn(n, .3), Ln(n, .3), Ln(n, .82)], je("g", Hn(n, .55), .75), We("g", 32, 30, 27) + `<g transform="translate(8.8 10) scale(1.96)" style="color:#060a16" opacity=".5">${t}</g><g transform="translate(8 8) scale(2)" style="color:#ffffff">${t}</g>`)
}
const k4 = "M12.500 1.800c.6 4.200 5.500 5.700 5.500 11.200a6 6 0 0 1-12 0c0-2.600 1.300-4.200 2.700-5.400.1 1.900.9 2.900 1.900 3.100-.2-3.300.3-6.400 1.900-8.900z",
    S4 = "M12 2.200l8 3v6.300c0 5-3.400 8.500-8 10.300-4.600-1.800-8-5.300-8-10.300V5.200z",
    rH = {
        stun: () => Hs("#c9a227", `<path d="M12 12.500a2 2 0 0 1 4 0a4 4 0 0 1-8 0a6 6 0 0 1 12 0" ${Eo(2.3)}/><path d="${hn(5.5,6,3.4)}" ${Ys}/><path d="${hn(18.5,19.5,2.6)}" ${Ys}/>`),
        airborne: () => Hs("#b9832e", `<path d="M12 2.500l7 7.500h-4.200v5H9.200v-5H5z" ${Ys}/><path d="M5 19.500h14M8 22h8" ${Eo(2)}/>`),
        root: () => Hs("#8a6a3a", `<path d="M3 21l3.500-11L10 21zM8.500 21L12 5l3.500 16zM14 21l3.500-11L21 21z" ${Ys}/><path d="M12 5v16M6.500 10v11M17.500 10v11" stroke="#060a16" stroke-opacity=".35" stroke-width="1"/>`),
        slow: () => Hs("#6c70c4", `<path d="M5 4.500l7 6.500 7-6.500M5 12.500l7 6.500 7-6.500" ${Eo(3)}/>`),
        silence: () => Hs("#7a4fb8", `<path d="M4 4.500h16v10.500h-9l-4.500 4v-4H4z" ${Eo(2.2)}/><path d="M4.500 21L19.500 3" ${Eo(2.6)}/>`),
        shield: () => Hs("#4f7fc8", `<path d="${S4}" ${Ys}/><path d="M12 5.200v13.800M7 8.500l5 2 5-2" stroke="#060a16" stroke-opacity=".3" stroke-width="1.200" fill="none"/>`),
        haste: () => Hs("#2f9e6a", `<path d="M4 5.500l7 6.500-7 6.500M12.500 5.500l7 6.500-7 6.500" ${Eo(3)}/>`),
        attack_speed: () => Hs("#c8642a", `${M4("kill")}<path d="M3 5h5M2 9h4" ${Eo(1.8)}/>`),
        dmg_reduction: () => Hs("#5f6f86", `<path fill-rule="evenodd" d="${S4}M10.700 7h2.600v5.200h2.700L12 17l-4-4.800h2.700z" ${Ys}/>`),
        untargetable: () => Hs("#6a55a8", `<circle cx="12" cy="12" r="9.500" ${Eo(1.8)} stroke-dasharray="3.200 3"/><circle cx="12" cy="9" r="3.200" ${Ys} opacity=".85"/><path d="M5.800 18.500c1-3.600 3.400-5 6.200-5s5.200 1.400 6.200 5z" ${Ys} opacity=".85"/>`),
        unstoppable: () => Hs("#c89a2a", `<path d="${Mr(12,12,8,10.6,5.2)}" ${Ys}/><circle cx="12" cy="12" r="2.600" fill="#060a16" fill-opacity=".4"/>`),
        burn: () => Hs("#c8402a", `<path d="${k4}" ${Ys}/><path d="M12 12.500c1.800 1.400 2.600 2.800 2.600 4.300a2.600 2.600 0 0 1-5.200 0c0-1.500.8-2.900 2.600-4.300z" fill="#060a16" fill-opacity=".35"/>`),
        recall: () => K1("recall"),
        restore: () => K1("heal"),
        fountain: () => Hs("#2a9fb8", `<path d="M12 2c2.800 3.700 5.500 6.800 5.500 10.200a5.500 5.500 0 0 1-11 0C6.500 8.800 9.200 5.700 12 2z" ${Ys}/><path d="M3.500 20.500q4.200-3 8.500 0t8.500 0" ${Eo(2)}/>`),
        respawn_guard: () => Hs("#c8a83a", `<circle cx="12" cy="12" r="4.600" ${Ys}/><g ${Eo(2.2)}>${[0,45,90,135,180,225,270,315].map(n=>`<path d="M12 2v3" transform="rotate(${n} 12 12)"/>`).join("")}</g>`),
        frost_insight: () => Hs("#3a78d0", `<path d="${Mr(12,12,6,10.6,5.4)}" ${Ys}/><path d="M12 5v14M5.900 8.500l12.200 7M5.900 15.500l12.200-7" stroke="#060a16" stroke-opacity=".35" stroke-width="1.100"/><circle cx="12" cy="12" r="2" fill="#060a16" fill-opacity=".35"/>`),
        ember_might: () => Hs("#d0502a", `<path d="${k4}" ${Ys}/><path d="${hn(12,15,3.6,.2)}" fill="#060a16" fill-opacity=".5"/>`),
        star_blessing: () => Hs("#d8a83a", `<path d="${hn(10.5,13,8.8,.2)}" ${Ys}/><path d="${hn(19,5.5,3.8,.2)}" ${Ys}/><path d="${hn(19.5,19,2.4,.2)}" ${Ys}/>`),
        panyue_passive: () => Ia("panyue", "passive"),
        panyue_bulwark: () => Ia("panyue", "s2"),
        chijin_ember: () => Ia("chijin", "passive"),
        chijin_blaze: () => Ia("chijin", "s2"),
        chijin_spin: () => Ia("chijin", "ult"),
        xingli_mark: () => Ia("xingli", "passive"),
        fengling_gale: () => Ia("fengling", "passive"),
        fengling_crit: () => Ia("fengling", "s2"),
        yeque_shadow: () => Ia("yeque", "passive"),
        tower_focus: () => Hs("#c8303a", M4("target"))
    };

function lH(n) {
    return rH[n]()
}

function cH(n, t) {
    return t === "s1" || t === "s2" || t === "ult" ? Ia(n, t) : K1(t)
}
const Ml = kr,
    Tf = {
        tank: "#8fb8e8",
        fighter: "#ff9466",
        mage: "#9aa8ff",
        marksman: "#7fe6b6",
        assassin: "#c3a0ff"
    },
    fH = {
        survive: "生存",
        damage: "输出",
        control: "控制",
        mobility: "机动",
        ease: "上手"
    },
    Ad = ["survive", "damage", "control", "mobility", "ease"],
    dH = {
        tank: "皮厚能扛，冲在最前面替队友挡伤害",
        fighter: "能打也能扛，贴上去近身缠斗",
        mage: "站在后排放法术，伤害高、身板脆",
        marksman: "远远地普攻输出，越到后期越厉害",
        assassin: "专挑残血和脆皮下手，来去都快"
    },
    hH = {
        panyue: {
            survive: 9.6,
            damage: 4.6,
            control: 9.4,
            mobility: 5.4,
            ease: 9
        },
        chijin: {
            survive: 7.2,
            damage: 7.6,
            control: 4.4,
            mobility: 7.4,
            ease: 7
        },
        xingli: {
            survive: 4.2,
            damage: 9,
            control: 8,
            mobility: 2.6,
            ease: 6.2
        },
        fengling: {
            survive: 3.8,
            damage: 9.6,
            control: 5,
            mobility: 6.8,
            ease: 6.6
        },
        yeque: {
            survive: 5.4,
            damage: 9.2,
            control: 3.4,
            mobility: 9.6,
            ease: 3.6
        }
    },
    hh = {
        easy: {
            label: "简单",
            desc: "敌人反应慢、技能不准、很少越线；队友也不强，输赢看你。适合第一次玩。"
        },
        normal: {
            label: "普通",
            desc: "AI 会补兵换血、游走抱团，接近普通玩家。"
        },
        hard: {
            label: "困难",
            desc: "AI 反应快，会集火、反蹲与连招收割。"
        }
    },
    uH = ["easy", "normal", "hard"],
    Z1 = new Set;

function Zh(n, t, e) {
    const s = Se[t],
        i = z("span", `sf-portrait${e?` ${e}`:""}`, _e(Ar(s.role), "sf-portrait__fallback"));
    i.style.setProperty("--sf-hero-a", s.palette.primary), i.style.setProperty("--sf-hero-b", s.palette.secondary), i.style.setProperty("--sf-hero-c", s.palette.glow);
    let a = "";
    try {
        a = n.portrait(t)
    } catch {
        a = ""
    }
    if (a) {
        const o = document.createElement("img");
        o.alt = z0(s), o.draggable = !1;
        const r = Z1.has(a);
        o.decoding = r ? "sync" : "async", r && i.classList.add("is-loaded"), o.addEventListener("load", () => {
            Z1.add(a), i.classList.add("is-loaded")
        }), o.addEventListener("error", () => {
            i.classList.remove("is-loaded"), o.remove()
        }), o.src = a, i.appendChild(o)
    }
    return i
}

function pH(n, t) {
    const e = [],
        s = new Set;
    for (const i of t) {
        let a = "";
        try {
            a = n.portrait(i)
        } catch {
            a = ""
        }!a || s.has(a) || Z1.has(a) || (s.add(a), e.push(new Promise(o => {
            const r = new Image,
                l = () => {
                    Z1.add(a), o()
                };
            r.src = a, typeof r.decode == "function" ? r.decode().then(l, () => o()) : (r.addEventListener("load", l), r.addEventListener("error", () => o()))
        })))
    }
    return Promise.all(e).then(() => {})
}

function T4(n, t = 3) {
    const e = z("span", "sf-stars");
    e.setAttribute("aria-label", `难度 ${n} / ${t}`);
    for (let s = 0; s < t; s++) e.appendChild(_e(Vt(s < n ? "star" : "star_empty"), s < n ? "is-on" : ""));
    return e
}

function rk(n) {
    const t = Math.max(0, Math.floor(n));
    return `${String(Math.floor(t/60)).padStart(2,"0")}:${String(t%60).padStart(2,"0")}`
}

function kl(n) {
    const t = Math.round(n);
    return t >= 1e4 ? `${(t/1e3).toFixed(1)}k` : String(t)
}

function ks(n) {
    return n.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;")
}

function Qx(n, t) {
    Jx();
    const e = Se[n],
        s = z("small", "sf-heroname__role", ` · ${e.roleName}`),
        i = z("span", `sf-heroname${t?` ${t}`:""}`, e.name, s);
    return i.style.setProperty("--role", Tf[e.role]), i
}
