// GENERATED FILE — mechanical port of skill text helpers: name builder z0, tag labels Br, max level eh, level allocator lm, per-rank getter Nh, number format Cy, desc templating US (bundle 4263-4310).
// Source: recon/original/bundle.pretty.js lines 4263-4310
// (regenerate with: node tools/gen-hud.mjs). Minified identifiers are kept
// verbatim so the bundle text stays diffable; behavior parity is the goal.
// @ts-nocheck
import { heroes as Se } from "../../data";

export { z0 };
export { Br };
export { eh };
export { lm };
export { Nh };
export { Cy };
export { US };

function z0(n) {
    const t = typeof n == "string" ? Se[n] : n;
    return `${t.name} · ${t.roleName}`
}
const Br = {
        dash: "位移",
        control: "控制",
        slow: "减速",
        burst: "爆发",
        dot: "持续伤害",
        shield: "护盾",
        heal: "回复",
        buff: "增益"
    },
    eh = 15;

function lm(n) {
    let t = 0,
        e = 0,
        s = 0,
        i = 0;
    for (let a = 1; a <= Math.min(n, eh); a++) a === 4 || a === 8 || a === 12 ? s++ : i++ % 2 === 0 && t < 6 || e >= 6 ? t++ : e++;
    return {
        s1: t,
        s2: e,
        ult: s
    }
}

function Nh(n, t, e) {
    const s = n.values[t];
    if (s === void 0) throw new Error(`skill ${n.name} has no value "${t}"`);
    if (typeof s == "number") return s;
    const i = Math.max(0, Math.min(s.length - 1, e - 1));
    return s[i]
}

function Cy(n, t) {
    return t ? `${Math.round(n*100)}%` : Number.isInteger(n) ? String(n) : String(Math.round(n * 100) / 100)
}

function US(n, t) {
    return n.desc.replace(/\{(\w+)(%?)\}/g, (e, s, i) => {
        const a = n.values[s],
            o = i === "%";
        return a === void 0 ? `{${s}}` : typeof a == "number" ? Cy(a, o) : a.map(r => Cy(r, o)).join("/")
    })
}
