// GENERATED FILE — mechanical port of shop helpers Dm/$f/Gf/zm/Tk/Yd/gG/q2/xG/Ek/Ak/M1/Rk/X2/yG + shop CSS vG + scoreboard bG + shop K4/_G/AG + status CSS RG/IG + topbar CSS PG/DG + hud index NG + root FG (bundle 67295-69212).
// Source: recon/original/bundle.pretty.js lines 67295-69212
// (regenerate with: node tools/gen-hud.mjs). Minified identifiers are kept
// verbatim so the bundle text stays diffable; behavior parity is the goal.
// @ts-nocheck
import { HERO_IDS as kr, heroes as Se, items as ln } from "../../data";
import { hudMini } from "../miniAdapter";
import { Hf, Jn, M0, Sf, T0, W8, Zn, _e, j8, po, qx, ro, z, zi } from "./uiKit";
import { z0 } from "./skillText";
import { Ar, BB, IB, Ia, Po, Qx, T3, Tf, UB, Vt, Yh, Zh, ek, kl, ks, lH, ok, u4 } from "./icons";
import { fk, ny } from "./hudData";
import { oG } from "./coachUi";
import { A$, D$, E$, Ef, N$, Na, Vn, a$, br, c$, e$, gk, i$, is, l$, o$, p$, u$, uo, vo } from "./hudA";
import { fG } from "./hudB";

export { Dm };
export { $f };
export { Gf };
export { zm };
export { Tk };
export { Yd };
export { gG };
export { q2 };
export { xG };
export { Ek };
export { Ak };
export { M1 };
export { Rk };
export { X2 };
export { yG };
export { vG };
export { bG };
export { K4 };
export { _G };
export { wG };
export { MG };
export { kG };
export { Y2 };
export { SG };
export { TG };
export { EG };
export { Z4 };
export { K2 };
export { AG };
export { RG };
export { CG };
export { LG };
export { Q4 };
export { J4 };
export { IG };
export { PG };
export { DG };
export { zG };
export { NG };
export { Z2 };
export { FG };

function Dm(n) {
    let t = null;
    for (const e of n) e && ln[e].category === "boots" && (t = e);
    return t
}

function $f(n) {
    const t = Se[n.heroId].build,
        e = n.items,
        s = Dm(e),
        i = e.indexOf(null) < 0,
        a = e.map(() => !1);
    let o = !1;
    for (const r of t) {
        const l = ln[r];
        if (l.category === "boots") {
            if (s && (ln[s].tier === 2 || l.tier === 1)) continue;
            return o && !s ? null : r
        }
        let c = !1;
        for (let f = 0; f < e.length; f++)
            if (!a[f] && e[f] === r) {
                a[f] = !0, c = !0;
                break
            } if (!c) {
            if (!i) return r;
            o = !0
        }
    }
    return null
}

function Gf(n, t) {
    const e = ln[t];
    if (e.category === "boots") {
        const s = Dm(n.items);
        if (s) return e.cost - Math.floor(ln[s].cost * Yh)
    }
    return e.cost
}

function zm(n, t) {
    const e = ln[t];
    if (e.category === "boots") {
        const s = Dm(n.items);
        if (s) return e.tier !== 1 && s !== t
    }
    return n.items.indexOf(null) >= 0
}

function Tk(n, t) {
    return Se[n].build.includes(t)
}

function Yd(n) {
    const t = Se[n.heroId].build,
        e = n.items,
        s = Dm(e),
        i = $f(n),
        a = [];
    let o = null,
        r = null;
    for (const c of t) {
        const f = ln[c];
        f.category === "boots" && (f.tier === 1 ? o = o ?? c : r = c)
    }
    if (o || r) {
        const c = r ?? o,
            f = r !== null;
        let d;
        s && (ln[s].tier === 2 || !f) ? d = "done" : d = s ? "base" : "todo";
        const h = d === "done" ? null : d === "base" ? c : o ?? c;
        a.push({
            finalId: c,
            baseId: f ? o : null,
            stage: d,
            buyId: h,
            cost: h ? Gf(n, h) : 0,
            next: !1,
            order: 1
        })
    }
    const l = e.map(() => !1);
    for (const c of t) {
        if (ln[c].category === "boots") continue;
        let f = !1;
        for (let d = 0; d < e.length; d++)
            if (!l[d] && e[d] === c) {
                l[d] = !0, f = !0;
                break
            } a.push({
            finalId: c,
            baseId: null,
            stage: f ? "done" : "todo",
            buyId: f ? null : c,
            cost: f ? 0 : ln[c].cost,
            next: !1,
            order: a.length + 1
        })
    }
    if (i) {
        const c = a.find(f => f.buyId === i);
        c && (c.next = !0)
    }
    return a
}

function gG(n) {
    return Yd(n).every(t => t.stage === "done")
}

function q2(n) {
    const t = $f(n);
    return !t || !zm(n, t) ? gG(n) ? "done" : "paused" : n.gold >= Gf(n, t) ? "ready" : "saving"
}
const xG = Math.min(...kr.flatMap(n => Se[n].build.map(t => ln[t].cost))),
    Ek = n => Math.floor(ln[n].cost * Yh);

function Ak(n) {
    for (const t of n.items)
        if (t && ln[t].category === "boots") return t;
    return null
}

function M1(n, t) {
    const e = ln[t];
    let s = null;
    if (e.category === "boots") {
        const a = Ak(n);
        if (a) {
            if (a === t) return {
                ok: !1,
                block: "boots_same",
                cost: e.cost,
                replaces: null
            };
            if (e.tier === 1) return {
                ok: !1,
                block: "boots_owned",
                cost: e.cost,
                replaces: null
            };
            s = a
        }
    }
    const i = Gf(n, t);
    return zm(n, t) ? n.gold < i ? {
        ok: !1,
        block: "gold",
        cost: i,
        replaces: s
    } : {
        ok: !0,
        block: "ok",
        cost: i,
        replaces: s
    } : {
        ok: !1,
        block: "full",
        cost: i,
        replaces: s
    }
}
const Rk = {
    gold: "金币不足",
    full: "装备栏已满",
    boots_owned: "已有鞋子",
    boots_same: "已拥有"
};

function X2(n) {
    return $f(n)
}

function yG(n) {
    const t = $f(n);
    if (!t || !zm(n, t)) return -1;
    const e = Gf(n, t);
    return e <= 0 ? 1 : Math.max(0, Math.min(1, n.gold / e))
}
const vG = Jn(`
.sf-hud__sb { position: absolute; inset: 0; z-index: 6; display: none; place-items: center; pointer-events: none;
  padding: max(8u, var(--sf-safe-t)) max(12u, var(--sf-safe-r)) max(8u, var(--sf-safe-b)) max(12u, var(--sf-safe-l)); }
.sf-hud__sb.is-open { display: grid; }
.sf-hud__sb.is-pinned { pointer-events: auto; background: rgba(3, 6, 16, 0.4); }
.sf-hud__sb-panel { display: flex; flex-direction: column; width: min(100%, 780u); max-height: 100%; min-height: 0; animation: sf-pop-in 0.2s var(--sf-ease-out) both; }
.sf-hud__sb-head { display: flex; align-items: center; gap: 12u; flex: none; padding: 7u 8u 5u 20u; box-shadow: inset 0 -1px 0 var(--sf-c-line-strong); }
.sf-hud__sb-title { margin: 0; font-size: var(--sf-fs-lg); font-weight: 800; letter-spacing: 0.24em; line-height: 1.3; }
.sf-hud__sb-time { display: inline-flex; align-items: center; gap: 4u; font-size: var(--sf-fs-sm); font-weight: 700; color: var(--sf-c-text-2); margin-right: auto; }
.sf-hud__sb-time .sf-i { width: 1.1em; height: 1.1em; vertical-align: 0; }
.sf-hud__sb-hint { font-size: var(--sf-fs-xs); color: var(--sf-c-text-3); }
.sf-hud__sb-close { display: none; }
.sf-hud__sb.is-pinned .sf-hud__sb-close { display: inline-grid; }
.sf-hud__sb.is-pinned .sf-hud__sb-hint { display: none; }
.sf-hud__sb-body { flex: 1; min-height: 0; padding: 6u 12u 10u; --cols: minmax(0, 1.5fr) minmax(64u, 0.8fr) minmax(40u, 0.5fr) minmax(52u, 0.6fr) auto; }
.sf-hud__sb-cols, .sf-hud__sb-row { display: grid; grid-template-columns: var(--cols); align-items: center; gap: 0 10u; padding: 0 8u 0 6u; }
.sf-hud__sb-cols { height: 20u; font-size: var(--sf-fs-xs); color: var(--sf-c-text-3); letter-spacing: 0.08em; }
.sf-hud__sb-cols span { white-space: nowrap; }
.sf-hud__sb-short { display: none; }
.sf-hud__sb-cols > :not(:first-child), .sf-hud__sb-row > :not(:first-child) { text-align: center; justify-self: center; }
.sf-hud__sb-team { display: flex; align-items: center; gap: 12u; height: 25u; margin-top: 3u; padding: 0 10u; border-radius: 5u 5u 0 0; font-size: var(--sf-fs-sm); font-weight: 800; letter-spacing: 0.12em; }
.sf-hud__sb-team.is-blue { color: #9ccfff; background: linear-gradient(90deg, rgba(34, 104, 214, 0.5), rgba(34, 104, 214, 0.06)); box-shadow: inset 3px 0 0 var(--sf-c-blue); }
.sf-hud__sb-team.is-red { color: #ff9c9c; background: linear-gradient(90deg, rgba(196, 44, 58, 0.5), rgba(196, 44, 58, 0.06)); box-shadow: inset 3px 0 0 var(--sf-c-red); }
.sf-hud__sb-team span { display: inline-flex; align-items: center; gap: 4u; font-size: var(--sf-fs-xs); font-weight: 700; letter-spacing: 0.02em; color: var(--sf-c-text-2); }
.sf-hud__sb-team .sf-i { width: 1.1em; height: 1.1em; vertical-align: 0; }
.sf-hud__sb-row { height: 36u; background: rgba(20, 34, 72, 0.4); box-shadow: inset 0 -1px 0 var(--sf-c-line); font-size: var(--sf-fs-md); font-weight: 700; }
.sf-hud__sb-row:nth-child(odd) { background: rgba(20, 34, 72, 0.22); }
.sf-hud__sb-row.is-me { background: linear-gradient(90deg, rgba(183, 243, 107, 0.2), rgba(183, 243, 107, 0.04)); box-shadow: inset 0 0 0 1px rgba(183, 243, 107, 0.5); }
.sf-hud__sb-hero { display: flex; align-items: center; gap: 9u; min-width: 0; }
.sf-hud__sb-hero .sf-hud__face { --sz: 28u; }
.sf-hud__sb-facebox { position: relative; flex: none; }
.sf-hud__sb-lv { position: absolute; right: -5u; bottom: -4u; display: grid; place-items: center; min-width: max(14px, 15u); height: max(14px, 15u); padding: 0 2u; border-radius: 99px; font-size: max(10px, 10.5u); font-weight: 800; line-height: 1; color: #2b1a04; background: var(--sf-grad-gold); box-shadow: 0 0 0 1.5px #0a1128; }
.sf-hud__sb-name { display: inline-flex; align-items: center; gap: 3u; min-width: 0; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.sf-hud__sb-rolei { display: none; flex: none; width: 1.15em; height: 1.15em; vertical-align: 0; color: var(--role); }
.sf-hud__sb-respawn { display: none; align-items: center; gap: 3u; flex: none; font-size: var(--sf-fs-xs); color: #ff9c9c; }
.sf-hud__sb-respawn .sf-i { width: 1.1em; height: 1.1em; vertical-align: 0; }
.sf-hud__sb-row.is-dead .sf-hud__sb-respawn { display: inline-flex; }
.sf-hud__sb-row.is-dead .sf-hud__sb-name { color: var(--sf-c-text-3); }
.sf-hud__sb-row.is-dead .sf-hud__face > img { filter: grayscale(1) brightness(0.6); }
.sf-hud__sb-kda i { font-style: normal; color: var(--sf-c-text-4); margin: 0 3u; }
.sf-hud__sb-kda .is-d { color: #ff8d8d; }
.sf-hud__sb-kda .is-a { color: var(--sf-c-text-2); }
.sf-hud__sb-gold { color: var(--sf-c-gold-200); }
.sf-hud__sb-items { display: flex; gap: 3u; }
.sf-hud__sb-items .sf-slot { --sf-slot: 25u; border-radius: 4u; box-shadow: 0 0 0 1px rgba(224, 177, 96, 0.5); }
.sf-hud__sb-items .sf-slot--empty { box-shadow: inset 0 0 0 1px var(--sf-c-line); }

@media (orientation: landscape) and (max-height: 470px) {
  .sf-hud__sb-row { height: 31u; }
  .sf-hud__sb-team { height: 22u; }
  .sf-hud__sb-head { padding-top: 4u; padding-bottom: 3u; }
  .sf-hud__sb-body { padding-bottom: 6u; }
  .sf-hud__sb-hero .sf-hud__face { --sz: 25u; }
  .sf-hud__sb-items .sf-slot { --sf-slot: 23u; }
}
/* 竖屏：装备换到第二行，其余列收窄 */
@media (orientation: portrait) {
  .sf-hud__sb-body { padding: 6u 8u 10u; --cols: minmax(0, 1.5fr) minmax(70u, 0.9fr) minmax(34u, 0.4fr) minmax(46u, 0.5fr); }
  .sf-hud__sb-cols > :last-child { display: none; }
  .sf-hud__sb-long { display: none; }
  .sf-hud__sb-short { display: inline; }
  .sf-hud__sb-row { height: auto; padding-top: 5u; padding-bottom: 5u; row-gap: 4u; }
  .sf-hud__sb-items { grid-column: 1 / -1; justify-self: start !important; padding-left: 37u; }
  .sf-hud__sb-items .sf-slot { --sf-slot: 22u; }
  .sf-hud__sb-hint { display: none; }
  .sf-hud__sb-name .sf-heroname__role { display: none; }
  .sf-hud__sb-rolei { display: inline-block; }
}
`);

function bG(n) {
    Zn("sf-hud-sb", vG);
    let t = !1,
        e = !1,
        s = -1;
    const i = z("span", "sf-num", "00:00"),
        a = Vn(i, gk),
        o = T0({
            icon: Vt("close"),
            label: "关闭战况",
            quiet: !0,
            sound: "back",
            cls: "sf-hud__sb-close",
            onClick: () => n.actions.setScoreboard(!1, !1)
        }),
        r = z("header", "sf-hud__sb-head", z("h2", "sf-hud__sb-title sf-metal", "战况"), z("span", "sf-hud__sb-time", _e(Vt("clock")), i), z("span", "sf-hud__sb-hint", "松开 Tab 关闭"), o),
        l = z("div", "sf-hud__sb-body sf-scroll", z("div", "sf-hud__sb-cols", z("span", null, "英雄"), z("span", null, z("span", "sf-hud__sb-long", "击杀 / 阵亡 / 助攻"), z("span", "sf-hud__sb-short", "杀 / 亡 / 助")), z("span", null, "补兵"), z("span", null, "经济"), z("span", null, "装备"))),
        c = new Map,
        f = [];

    function d(g) {
        const y = Se[g.heroId],
            v = _e(Ar(y.role), "sf-hud__sb-rolei"),
            _ = z("span", "sf-hud__sb-name", v, Qx(g.heroId));
        return _.style.setProperty("--role", Tf[y.role]), _.setAttribute("aria-label", z0(y)), _
    }

    function h(g) {
        const y = z("span", "sf-hud__sb-lv sf-num"),
            v = z("span", "sf-num"),
            _ = z("b", "sf-num"),
            k = z("b", "sf-num is-d"),
            M = z("b", "sf-num is-a"),
            S = z("span", "sf-num"),
            b = z("span", "sf-hud__sb-gold sf-num"),
            w = z("span", "sf-hud__sb-items"),
            T = [];
        for (let A = 0; A < g.items.length; A++) {
            const C = z("span", "sf-slot sf-slot--empty");
            T.push(C), w.appendChild(C)
        }
        const E = z("div", `sf-hud__sb-row${g.isPlayer?" is-me":""}`, z("span", "sf-hud__sb-hero", z("span", "sf-hud__sb-facebox", Na(n.host, g, n.team), y), d(g), g.isPlayer ? z("span", "sf-badge sf-badge--me", "你") : null, z("span", "sf-hud__sb-respawn", _e(Vt("hourglass")), v)), z("span", "sf-hud__sb-kda", _, z("i", null, "/"), k, z("i", null, "/"), M), S, b, w);
        return {
            el: E,
            setLv: Vn(y),
            setK: Vn(_),
            setD: Vn(k),
            setA: Vn(M),
            setCs: Vn(S),
            setGold: Vn(b, kl),
            setRespawn: Vn(v, A => `${A}秒`),
            setDead: is(E, "is-dead"),
            slots: T,
            items: g.items.map(() => null)
        }
    }
    const u = n.team === 0 ? [0, 1] : [1, 0];
    for (const g of u) {
        const y = g === n.team,
            v = z("b", "sf-num"),
            _ = z("b", "sf-num"),
            k = z("b", "sf-num");
        l.appendChild(z("div", `sf-hud__sb-team ${y?"is-blue":"is-red"}`, y ? "我方" : "敌方", z("span", null, _e(Vt("kill")), v), z("span", null, _e(Vt("tower")), _), z("span", null, _e(Vt("gold")), k))), f[g] = {
            kills: Vn(v),
            towers: Vn(_),
            gold: vo(k)
        };
        const M = z("div");
        for (const S of n.state.heroes) {
            if (S.team !== g) continue;
            const b = h(S);
            c.set(S.id, b), M.appendChild(b.el)
        }
        l.appendChild(M)
    }
    const m = z("div", "sf-hud__sb-panel sf-panel", r, l),
        x = z("div", "sf-hud__sb", m);
    x.addEventListener("pointerdown", g => {
        e && g.target === x && n.actions.setScoreboard(!1, !1)
    });

    function p() {
        const g = n.state;
        a(Math.floor(g.time));
        for (const y of u) {
            const v = g.teams[y];
            f[y].kills(v.kills), f[y].towers(v.towersDestroyed);
            let _ = 0;
            for (const k of g.heroes) k.team === y && (_ += k.goldEarned);
            f[y].gold(kl(_))
        }
        for (const y of g.heroes) {
            const v = c.get(y.id);
            if (v) {
                v.setLv(y.level), v.setK(y.kills), v.setD(y.deaths), v.setA(y.assists), v.setCs(y.cs), v.setGold(Math.floor(y.goldEarned)), v.setDead(!y.alive), y.alive || v.setRespawn(Math.ceil(y.respawnIn));
                for (let _ = 0; _ < v.slots.length; _++) {
                    const k = y.items[_] ?? null;
                    k !== v.items[_] && (v.items[_] = k, v.slots[_].innerHTML = k ? Po(k) : "", v.slots[_].classList.toggle("sf-slot--empty", !k))
                }
            }
        }
    }
    return {
        el: x,
        isOpen: () => t,
        isPinned: () => t && e,
        setOpen(g, y) {
            g === t && y === e || (t = g, e = g && y, x.classList.toggle("is-open", t), x.classList.toggle("is-pinned", e), t && (s = n.now, p()))
        },
        update(g) {
            !t || g.now - s < .25 || (s = g.now, p())
        }
    }
}
const K4 = `
  .sf-hud__shop-grid { flex: none; grid-template-columns: repeat(2, minmax(0, 1fr)); grid-template-rows: none; grid-auto-rows: auto; gap: 6u; }
  .sf-hud__card { display: grid; grid-template-columns: auto minmax(0, 1fr) auto; grid-template-rows: auto auto; align-items: center; gap: 3u 8u; min-height: max(50px, 56u); padding: 5u 8u 5u 9u; }
  .sf-hud__card-top { grid-column: 1; grid-row: 1 / span 2; position: relative; margin: 0; gap: 0; }
  .sf-hud__card .sf-slot { --sf-slot: max(36px, 42u); }
  .sf-hud__card-no { position: absolute; left: -6px; top: -5px; z-index: 1; width: 16px; height: 16px; font-size: 10px; }
  .sf-hud__card-dots { position: absolute; left: 50%; bottom: -5px; z-index: 1; transform: translateX(-50%); padding: 2px 4px; border-radius: 99px; background: rgba(4, 8, 22, 0.92); }
  .sf-hud__card-name { grid-column: 2 / span 2; grid-row: 1; font-size: var(--sf-fs-sm); letter-spacing: 0; }
  .sf-hud__card-brief { display: none; }
  .sf-hud__card-price { grid-column: 2; grid-row: 2; margin: 0; padding: 0; font-size: var(--sf-fs-sm); }
  .sf-hud__card-tag { position: static; grid-column: 3; grid-row: 2; justify-self: end; }
  .sf-hud__card.is-done .sf-hud__card-tag { grid-column: 2 / span 2; justify-self: start; }
  .sf-hud__card-tag-more { display: none; }
  .sf-hud__dt-brief { font-size: var(--sf-fs-sm); }
  .sf-hud__dt-stats { flex-direction: row; flex-wrap: wrap; gap: 2u 14u; margin-top: 5u; padding-top: 5u; }
  .sf-hud__dt-stat { justify-content: flex-start; gap: 5u; }
  .sf-hud__dt-nopassive { display: none; }
  .sf-hud__dt-passive { margin-top: 5u; padding: 5u 8u; font-size: var(--sf-fs-xs); line-height: 1.45; }
`,
    _G = Jn(`
/* ── 商店按钮 + 快捷购买气泡 / 自动出装提示条（小地图下方） ── */
.sf-hud__shopbar { position: absolute; left: calc(var(--hud-l) + 4u); top: calc(var(--hud-t) + var(--hud-mini) + 12u); z-index: 3; display: flex; align-items: center; gap: 14u; }
/* 商店按钮：金色圆钮。金币数在右上角与状态栏里已经有了，这里不再重复 */
.sf-hud__shopbtn {
  --p: 0; position: relative; display: grid; place-items: center; flex: none; width: max(40px, 46u); height: max(40px, 46u); padding: 0; margin: 0; border: 0; border-radius: 50%; cursor: pointer;
  color: #2b1a04; background: var(--sf-grad-gold);
  box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.65), 0 0 0 1px #6b4614, 0 0 0 max(3px, 4u) rgba(8, 13, 31, 0.82), 0 0 0 max(4px, 5u) rgba(232, 199, 122, 0.55), 0 4u 12u rgba(2, 4, 12, 0.5);
  transition: transform 0.1s var(--sf-ease-out), filter 0.12s linear;
}
@media (hover: hover) { .sf-hud__shopbtn:hover { filter: brightness(1.12); } }
.sf-hud__shopbtn:active { transform: scale(0.93); }
.sf-hud__shopbtn > .sf-i { width: 58%; height: 58%; }
.sf-hud__shopbtn .sf-hud__key { right: -6u; top: -6u; }
.sf-hud__shopbtn.is-open { box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.65), 0 0 0 1px #6b4614, 0 0 0 max(3px, 4u) rgba(8, 13, 31, 0.82), 0 0 0 max(4px, 5u) #fff4d6, 0 0 16u rgba(255, 214, 130, 0.8); }
/* 自动出装关着、有推荐装备可买时：按钮外圈跟着呼吸 */
.sf-hud__shopbtn.is-ready::after { content: ''; position: absolute; inset: -7u; border-radius: 50%; pointer-events: none; box-shadow: 0 0 0 1.5px rgba(255, 231, 173, 0.85); animation: sf-hud-quick-pulse 1.4s ease-out infinite; }
/* 自动出装开着：外圈画攒钱进度环(当前金币 / 下一件的花费)，快满了就知道要自动买了 */
.sf-hud__shopbtn.is-saving::before {
  content: ''; position: absolute; inset: calc(-1 * max(6px, 7.5u)); border-radius: 50%; pointer-events: none;
  background: conic-gradient(#ffe7ad calc(var(--p) * 360deg), rgba(150, 178, 235, 0.3) 0);
  -webkit-mask: radial-gradient(farthest-side, rgba(0, 0, 0, 0) calc(100% - max(3px, 3.5u)), #000 calc(100% - max(3px, 3.5u) + 0.6px));
  mask: radial-gradient(farthest-side, rgba(0, 0, 0, 0) calc(100% - max(3px, 3.5u)), #000 calc(100% - max(3px, 3.5u) + 0.6px));
  filter: drop-shadow(0 0 3u rgba(2, 4, 12, 0.8));
}

.sf-hud__quick {
  position: relative; display: none; align-items: center; gap: 7u; height: max(40px, 46u); padding: 0 12u 0 4u; margin: 0; border: 0; border-radius: 9u; cursor: pointer;
  background: linear-gradient(180deg, rgba(64, 48, 14, 0.94), rgba(22, 16, 6, 0.95)); color: var(--sf-c-gold-100); text-align: left;
  box-shadow: inset 0 0 0 1px #f3cf85, 0 0 0 1px rgba(8, 13, 31, 0.9), 0 0 16u rgba(255, 214, 130, 0.55), 0 4u 12u rgba(2, 4, 12, 0.5);
  animation: sf-hud-quick-in 0.35s var(--sf-ease-spring) both;
}
.sf-hud__quick.is-on { display: inline-flex; }
.sf-hud__quick:active { transform: scale(0.95); }
.sf-hud__quick::before { content: ''; position: absolute; inset: -3u; border-radius: 12u; pointer-events: none; box-shadow: 0 0 0 1.5px rgba(255, 231, 173, 0.8); animation: sf-hud-quick-pulse 1.4s ease-out infinite; }
.sf-hud__quick .sf-slot, .sf-hud__autobuy .sf-slot { --sf-slot: max(32px, 38u); border-radius: 7u; }
.sf-hud__quick-text { display: flex; flex-direction: column; gap: 2u; }
.sf-hud__quick-tag, .sf-hud__autobuy-tag { font-size: max(10px, 11u); font-weight: 800; letter-spacing: 0.08em; color: #2b1a04; background: var(--sf-grad-gold); border-radius: 3u; padding: 0 5u; align-self: flex-start; line-height: 1.5; white-space: nowrap; }
.sf-hud__quick-price { display: inline-flex; align-items: center; gap: 3u; font-size: var(--sf-fs-sm); font-weight: 800; line-height: 1; white-space: nowrap; }
.sf-hud__quick-price .sf-i { width: 1.1em; height: 1.1em; vertical-align: 0; }
.sf-hud__quick-name { margin-right: 2u; }
@keyframes sf-hud-quick-in { from { opacity: 0; transform: translateX(-16u) scale(0.8); } to { opacity: 1; transform: none; } }
@keyframes sf-hud-quick-pulse { 0% { opacity: 0.9; transform: scale(0.96); } 100% { opacity: 0; transform: scale(1.12); } }

/* 自动出装提示条：沿用气泡的金色底板与位置，但不可点、没有呼吸光圈，停一会儿自己淡出 */
.sf-hud__autobuy {
  position: relative; display: none; align-items: center; gap: 7u; height: max(40px, 46u); padding: 0 13u 0 4u; border-radius: 9u; pointer-events: none;
  background: linear-gradient(180deg, rgba(64, 48, 14, 0.94), rgba(22, 16, 6, 0.95)); color: var(--sf-c-gold-100);
  box-shadow: inset 0 0 0 1px rgba(243, 207, 133, 0.7), 0 0 0 1px rgba(8, 13, 31, 0.9), 0 4u 12u rgba(2, 4, 12, 0.5);
}
.sf-hud__autobuy.is-on { display: inline-flex; animation: sf-hud-quick-in 0.35s var(--sf-ease-spring) both; }
.sf-hud__autobuy.is-on.is-out { animation: sf-hud-autobuy-out 0.3s linear both; }
.sf-hud__autobuy-ico { display: grid; place-items: center; flex: none; width: max(32px, 38u); height: max(32px, 38u); border-radius: 7u; color: var(--sf-c-gold-200); background: rgba(255, 214, 130, 0.1); box-shadow: inset 0 0 0 1px rgba(243, 207, 133, 0.4); }
.sf-hud__autobuy-ico > .sf-i { width: 60%; height: 60%; }
.sf-hud__autobuy-text { display: flex; flex-direction: column; gap: 3u; }
.sf-hud__autobuy-name { font-size: var(--sf-fs-sm); font-weight: 800; line-height: 1.1; white-space: nowrap; }
.sf-hud__autobuy.is-warn { color: #ffe2b0; box-shadow: inset 0 0 0 1px rgba(255, 184, 77, 0.8), 0 0 0 1px rgba(8, 13, 31, 0.9), 0 4u 12u rgba(2, 4, 12, 0.5); }
.sf-hud__autobuy.is-warn .sf-hud__autobuy-tag { background: linear-gradient(180deg, #ffe0ae, #ffb454); }
.sf-hud__autobuy.is-warn .sf-hud__autobuy-ico { color: var(--sf-c-amber); background: rgba(255, 184, 77, 0.12); box-shadow: inset 0 0 0 1px rgba(255, 184, 77, 0.45); }
@keyframes sf-hud-autobuy-out { to { opacity: 0; transform: translateY(-5u); } }

/* 面板开着时提示条的停靠位：面板上沿的正上方、水平居中(top 由脚本按面板位置写入)；放不下就不显示 */
.sf-hud__shop-dock { position: absolute; left: 0; right: 0; top: 0; z-index: 1; display: flex; justify-content: center; pointer-events: none; }
.sf-hud__shop-dock.is-off { visibility: hidden; }

/* ── 商店面板 ── */
.sf-hud__shop { position: absolute; inset: 0; z-index: 7; display: none; place-items: center; pointer-events: auto;
  padding: max(10u, var(--sf-safe-t)) max(12u, var(--sf-safe-r)) max(10u, var(--sf-safe-b)) max(12u, var(--sf-safe-l)); background: rgba(3, 6, 16, 0.5); }
.sf-hud__shop.is-open { display: grid; animation: sf-fade-in 0.16s linear both; }
.sf-hud__shop-panel { display: flex; flex-direction: column; width: min(100%, 960u); height: min(100%, 540u); min-height: 0; animation: sf-pop-in 0.26s var(--sf-ease-out) both; }
.sf-hud__shop-head { display: flex; align-items: center; gap: 10u; flex: none; padding: 5u 8u 0 20u; box-shadow: inset 0 -1px 0 var(--sf-c-line-strong); }
.sf-hud__shop-title { margin: 0; font-size: var(--sf-fs-xl); font-weight: 800; letter-spacing: 0.2em; line-height: 1.2; white-space: nowrap; }
.sf-hud__shop-head .sf-tabs { flex: 1; box-shadow: none; min-width: 0; }
.sf-hud__shop-head .sf-tab { padding: 0 14u; }
.sf-hud__shop-gold { color: var(--sf-c-gold-200); font-size: var(--sf-fs-md); }
/* 自动出装开关：上行「自动出装 + 开关」，下行一句小字说明当前状态。整块都是点击热区 */
.sf-hud__shop-auto { flex: none; display: flex; flex-direction: column; align-items: flex-end; gap: 2u; padding: 3u 7u; margin: 0; border: 0; border-radius: 7u; background: none; cursor: pointer; }
.sf-hud__shop-auto-row { display: flex; align-items: center; gap: 8u; font-size: var(--sf-fs-sm); font-weight: 700; letter-spacing: 0.06em; color: var(--sf-c-text); white-space: nowrap; }
.sf-hud__shop-auto .sf-toggle { --sf-tg-h: max(22px, 24u); --sf-tg-w: max(40px, 44u); }
.sf-hud__shop-auto-hint { font-size: max(10px, 11u); line-height: 1.25; color: var(--sf-c-text-3); white-space: nowrap; }
.sf-hud__shop-auto.is-on .sf-hud__shop-auto-hint { color: var(--sf-c-cyan-300); }
.sf-hud__shop-auto.is-warn .sf-hud__shop-auto-hint { color: var(--sf-c-amber); }
.sf-hud__shop-auto.is-flash { animation: sf-hud-auto-flash 0.9s ease-out; }
@keyframes sf-hud-auto-flash { 0% { background: rgba(255, 214, 130, 0.4); } 100% { background: rgba(255, 214, 130, 0); } }

.sf-hud__shop-body { flex: 1; min-height: 0; display: grid; grid-template-columns: minmax(0, 1fr) max(232px, 268u); }
.sf-hud__shop-list { display: flex; flex-direction: column; min-height: 0; padding: 10u 12u 12u 16u; }
.sf-hud__shop-prog { flex: none; display: flex; align-items: center; gap: 10u; min-width: 0; margin-bottom: 8u; font-size: var(--sf-fs-sm); color: var(--sf-c-text-2); white-space: nowrap; }
.sf-hud__shop-prog-who { min-width: 0; overflow: hidden; text-overflow: ellipsis; }
.sf-hud__shop-prog-who > b { color: var(--sf-c-text); font-weight: 700; }
.sf-hud__shop-prog-n { flex: none; margin-left: auto; }
.sf-hud__shop-prog-n > b { color: var(--sf-c-gold-200); }
.sf-hud__shop-steps { flex: none; display: flex; align-items: center; gap: 3u; }
.sf-hud__shop-steps > i { width: 18u; height: max(4px, 5u); border-radius: 3u; background: rgba(4, 8, 22, 0.8); box-shadow: inset 0 0 0 1px var(--sf-c-line-strong); }
.sf-hud__shop-steps > i.is-done { background: var(--sf-grad-gold); box-shadow: 0 0 6u rgba(255, 214, 130, 0.6); }
/* 鞋那一格：草鞋已有、进阶鞋还没买 = 半格 */
.sf-hud__shop-steps > i.is-half { background: linear-gradient(90deg, #f3cf85 0 50%, rgba(4, 8, 22, 0.8) 50% 100%); }
.sf-hud__shop-prog-n > small { margin-left: 4u; font-size: var(--sf-fs-xs); color: var(--sf-c-text-3); }
.sf-hud__shop-steps > i.is-next { background: var(--sf-c-cyan-400); box-shadow: 0 0 6u rgba(92, 214, 247, 0.7); animation: sf-hud-blink 1s steps(2, jump-none) infinite; }
/* 桌面：3 列 2 行铺满(每页最多 6 件，不用滚动)；内容实在放不下时整列可滚 */
.sf-hud__shop-grid { flex: 1 0 auto; display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); grid-template-rows: repeat(2, minmax(min-content, 1fr)); gap: 8u; }

/* 卡片：序号 + 图标(+ 鞋的两个阶段点) → 名字 → 一句大白话 → 价格；右上角是状态标签 */
.sf-hud__card {
  position: relative; display: flex; flex-direction: column; align-items: flex-start; gap: 4u; min-width: 0; padding: 11u 12u 10u; margin: 0; border: 0; border-radius: 9u; cursor: pointer; text-align: left; color: var(--sf-c-text);
  background: linear-gradient(180deg, rgba(34, 54, 110, 0.5), rgba(10, 17, 40, 0.6)); box-shadow: inset 0 0 0 1px var(--sf-c-line-strong);
  transition: box-shadow 0.12s linear, background 0.12s linear, transform 0.1s var(--sf-ease-out), opacity 0.2s linear;
}
@media (hover: hover) { .sf-hud__card:hover { background: linear-gradient(180deg, rgba(48, 74, 146, 0.6), rgba(14, 24, 54, 0.7)); } }
.sf-hud__card:active { transform: scale(0.98); }
.sf-hud__card-top { display: flex; align-items: center; gap: 9u; margin-bottom: 5u; }
.sf-hud__card .sf-slot { --sf-slot: max(44px, 60u); }
.sf-hud__card-no { display: grid; place-items: center; flex: none; width: max(18px, 20u); height: max(18px, 20u); border-radius: 50%; font-size: max(10px, 11.5u); font-weight: 800; line-height: 1; color: var(--sf-c-text-2); background: rgba(4, 8, 22, 0.75); box-shadow: inset 0 0 0 1px var(--sf-c-line-strong); }
.sf-hud__card-dots { display: inline-flex; gap: 3u; }
.sf-hud__card-dots > i { width: max(6px, 8u); height: max(6px, 8u); border-radius: 50%; background: rgba(4, 8, 22, 0.8); box-shadow: inset 0 0 0 1px rgba(232, 199, 122, 0.6); }
.sf-hud__card-dots > i.is-on { background: var(--sf-grad-gold); box-shadow: 0 0 5u rgba(255, 214, 130, 0.7); }
.sf-hud__card-name { max-width: 100%; font-size: var(--sf-fs-lg); font-weight: 700; line-height: 1.3; letter-spacing: 0.03em; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.sf-hud__card-brief { max-width: 100%; display: -webkit-box; -webkit-box-orient: vertical; -webkit-line-clamp: 2; overflow: hidden; font-size: var(--sf-fs-sm); line-height: 1.45; color: var(--sf-c-text-2); }
.sf-hud__card-price { display: inline-flex; align-items: center; gap: 4u; flex: none; margin-top: auto; padding-top: 3u; font-size: var(--sf-fs-md); font-weight: 800; line-height: 1.2; color: var(--sf-c-gold-200); }
.sf-hud__card-price .sf-i { width: 1.1em; height: 1.1em; vertical-align: 0; }
.sf-hud__card-tag { position: absolute; right: 7u; top: 7u; display: inline-flex; align-items: center; gap: 2u; padding: 1u 6u; border-radius: 3u; font-size: max(10px, 10.5u); font-weight: 800; line-height: 1.4; letter-spacing: 0.04em; white-space: nowrap; }
.sf-hud__card-tag:empty { display: none; }
.sf-hud__card.is-poor .sf-hud__card-price { color: #ff8d8d; }
.sf-hud__card.is-blocked .sf-slot > svg { filter: saturate(0.5) brightness(0.72); }
.sf-hud__card.is-blocked { opacity: 0.62; }
.sf-hud__card.is-afford { box-shadow: inset 0 0 0 1px rgba(232, 199, 122, 0.55); }
/* 已买：变暗；价格位置空出来 */
.sf-hud__card.is-done { opacity: 0.6; }
.sf-hud__card.is-done .sf-hud__card-price { display: none; }
/* 下一件：金色描边 + 外发光慢呼吸 */
.sf-hud__card.is-next { box-shadow: inset 0 0 0 max(2px, 2u) #f3cf85, 0 0 12u rgba(255, 214, 130, 0.35); }
.sf-hud__card.is-next::after { content: ''; position: absolute; inset: -3u; border-radius: 12u; pointer-events: none; box-shadow: 0 0 0 1.5px rgba(255, 231, 173, 0.85); animation: sf-hud-quick-pulse 1.4s ease-out infinite; }
/* 选中(详情区正在看的那件)：底色提亮 + 浅色描边；与「下一件」叠加时保留金边 */
.sf-hud__card.is-sel { background: linear-gradient(180deg, rgba(86, 124, 210, 0.42), rgba(20, 34, 72, 0.8)); box-shadow: inset 0 0 0 max(1.5px, 2u) #dfe8ff; }
.sf-hud__card.is-sel.is-done, .sf-hud__card.is-sel.is-blocked { opacity: 0.9; }
.sf-hud__card.is-sel.is-next { box-shadow: inset 0 0 0 max(2px, 2.5u) var(--sf-c-gold-100), 0 0 14u rgba(255, 214, 130, 0.5); }
.sf-hud__card-tag.is-own { color: #0f2a1a; background: linear-gradient(180deg, #b8f5cf, #6fe3a1); }
/* 鞋卡：草鞋已经在身上，升级排在后面——淡绿描边的说明标签，不抢「下一件」的风头 */
.sf-hud__card-tag.is-have { color: #b9f5d2; background: rgba(12, 40, 26, 0.75); box-shadow: inset 0 0 0 1px rgba(111, 227, 161, 0.55); }
.sf-hud__card-tag.is-next { color: #06222c; background: linear-gradient(180deg, #c9f6ff, #5cd6f7); }
.sf-hud__card-tag.is-done, .sf-hud__card-tag.is-auto { color: #2b1a04; background: var(--sf-grad-gold); }
.sf-hud__card-tag.is-step { color: var(--sf-c-text-2); background: rgba(4, 8, 22, 0.7); box-shadow: inset 0 0 0 1px var(--sf-c-line-strong); }
.sf-hud__card.is-flash { animation: sf-hud-card-buy 0.5s ease-out; }
@keyframes sf-hud-card-buy { 0% { filter: brightness(2.2); } 100% { filter: none; } }

/* 详情：标题(★ 下一件 / 第 N 件) → 图标 + 名字 → 大白话 → 属性 → 被动 → 提示 → 攒钱进度 → 购买 */
.sf-hud__shop-detail { display: flex; flex-direction: column; min-height: 0; padding: 10u 14u 12u; box-shadow: inset 1px 0 0 var(--sf-c-line-strong); background: rgba(4, 8, 22, 0.35); }
.sf-hud__dt-title { flex: none; display: flex; align-items: center; gap: 5u; margin-bottom: 7u; font-size: var(--sf-fs-sm); font-weight: 800; letter-spacing: 0.12em; line-height: 1.2; color: var(--sf-c-text-2); }
.sf-hud__dt-title.is-next { color: var(--sf-c-gold-200); text-shadow: 0 0 8u rgba(255, 214, 130, 0.45); }
.sf-hud__dt-title .sf-i { width: 1.15em; height: 1.15em; vertical-align: 0; }
.sf-hud__dt-head { display: flex; align-items: center; gap: 10u; flex: none; }
.sf-hud__dt-head .sf-slot { --sf-slot: max(46px, 56u); }
.sf-hud__dt-headtext { flex: 1; min-width: 0; }
.sf-hud__dt-name { font-size: var(--sf-fs-lg); font-weight: 800; color: var(--sf-c-gold-200); line-height: 1.25; letter-spacing: 0.04em; }
.sf-hud__dt-meta { display: flex; flex-wrap: wrap; align-items: center; gap: 5u; margin-top: 3u; }
.sf-hud__dt-price { display: none; align-items: center; gap: 3u; flex: none; align-self: flex-start; font-size: var(--sf-fs-md); font-weight: 800; color: var(--sf-c-gold-200); }
.sf-hud__dt-price .sf-i { width: 1.1em; height: 1.1em; vertical-align: 0; }
.sf-hud__dt-body { flex: 1; min-height: 0; margin: 8u -6u 6u 0; padding-right: 6u; }
.sf-hud__dt-brief { font-size: var(--sf-fs-md); font-weight: 600; line-height: 1.45; color: var(--sf-c-text); }
.sf-hud__dt-stats { display: flex; flex-direction: column; gap: 3u; margin-top: 8u; padding-top: 8u; box-shadow: inset 0 1px 0 var(--sf-c-line); font-size: var(--sf-fs-sm); line-height: 1.35; }
.sf-hud__dt-stat { display: flex; justify-content: space-between; gap: 10u; }
.sf-hud__dt-stat > span { color: var(--sf-c-text-2); }
.sf-hud__dt-stat > b { color: var(--sf-c-cyan-300); font-weight: 700; text-align: right; white-space: nowrap; }
.sf-hud__dt-passive { margin-top: 8u; padding: 7u 9u; border-radius: 6u; background: rgba(255, 184, 77, 0.08); box-shadow: inset 0 0 0 1px rgba(255, 184, 77, 0.28); font-size: var(--sf-fs-sm); line-height: 1.5; color: var(--sf-c-text-2); }
.sf-hud__dt-passive b { display: block; color: var(--sf-c-amber); font-weight: 700; }
.sf-hud__dt-nopassive { margin-top: 8u; font-size: var(--sf-fs-xs); color: var(--sf-c-text-3); }
.sf-hud__dt-note { flex: none; margin-bottom: 5u; font-size: var(--sf-fs-sm); line-height: 1.4; color: var(--sf-c-text-3); }
.sf-hud__dt-note:empty { display: none; }
.sf-hud__dt-note.is-warn { color: #ff9c9c; }
.sf-hud__dt-note.is-good { color: var(--sf-c-green); }
.sf-hud__dt-note b { font-weight: 800; }
/* 攒钱进度：金币 / 花费，满了变绿 */
.sf-hud__dt-save { --p: 0; flex: none; display: flex; align-items: center; gap: 8u; margin-bottom: 7u; font-size: var(--sf-fs-xs); line-height: 1.2; color: var(--sf-c-text-2); white-space: nowrap; }
.sf-hud__dt-save-bar { position: relative; flex: 1; height: max(6px, 7u); border-radius: 99px; overflow: hidden; background: rgba(3, 6, 16, 0.82); box-shadow: inset 0 0 0 1px rgba(150, 178, 235, 0.3); }
.sf-hud__dt-save-bar > i { position: absolute; inset: 0; transform-origin: left center; transform: scaleX(var(--p)); transition: transform 0.3s var(--sf-ease-out); background: linear-gradient(90deg, #c08c3c, #ffe7ad); }
.sf-hud__dt-save.is-full .sf-hud__dt-save-bar > i { background: linear-gradient(90deg, #1f9d58, #6fe3a1); }
.sf-hud__dt-save-text > b { font-weight: 800; color: #ff9c9c; }
.sf-hud__dt-save.is-full .sf-hud__dt-save-text { font-weight: 700; color: var(--sf-c-green); }
.sf-hud__dt-empty { margin: auto; text-align: center; color: var(--sf-c-text-3); font-size: var(--sf-fs-sm); }
.sf-hud__dt-owned { flex: none; display: flex; align-items: center; justify-content: center; gap: 6u; min-height: max(36px, 40u); border-radius: 7u; font-size: var(--sf-fs-sm); font-weight: 700; color: var(--sf-c-gold-200); background: rgba(255, 214, 130, 0.08); box-shadow: inset 0 0 0 1px rgba(232, 199, 122, 0.3); }
.sf-hud__dt-owned .sf-i { width: 1.15em; height: 1.15em; vertical-align: 0; }
.sf-hud__shop-detail .sf-btn { flex: none; padding: 0 12u; letter-spacing: 0.1em; }
.sf-hud__shop-detail .sf-btn .sf-i { width: 1.15em; height: 1.15em; }
.sf-hud__shop-detail .sf-btn > .sf-hud__key { position: absolute; right: 8u; top: 50%; transform: translateY(-50%); }
/* 「还差 N · 攒够自动买」：一句话比较长，收小字号；此时回车买不了，键位角标与金币图标都不放 */
.sf-hud__shop-detail .sf-btn.is-wait { font-size: var(--sf-fs-sm); letter-spacing: 0.04em; }
.sf-hud__shop-detail .sf-btn.is-wait > .sf-hud__key, .sf-hud__shop-detail .sf-btn.is-wait > .sf-i { display: none; }

/* 装备栏 */
.sf-hud__shop-inv { display: flex; align-items: center; gap: 10u; flex: none; padding: 8u 16u 10u; box-shadow: inset 0 1px 0 var(--sf-c-line-strong); }
.sf-hud__shop-inv > .sf-heading { flex: none; width: auto; }
.sf-hud__shop-inv > .sf-heading::after { display: none; }
.sf-hud__shop-slots { display: flex; gap: 6u; }
.sf-hud__shop-slots .sf-slot { --sf-slot: max(36px, 40u); }
.sf-hud__shop-slots button.sf-slot--empty { cursor: default; }
.sf-hud__shop-hint { margin-left: auto; font-size: var(--sf-fs-xs); color: var(--sf-c-text-3); text-align: right; }

/* 矮横屏(手机)：面板几乎铺满；卡片 2 列 3 行，图标在左、右边 名字 / 大白话(一行) / 价格 */
@media (orientation: landscape) and (max-height: 460px) {
  .sf-hud__shop { padding-top: max(4px, var(--sf-safe-t)); padding-bottom: max(4px, var(--sf-safe-b)); }
  .sf-hud__shop-head { padding: 0 6u 0 14u; gap: 8u; }
  .sf-hud__shop-title { font-size: var(--sf-fs-lg); letter-spacing: 0.14em; }
  .sf-hud__shop-head .sf-tab { padding: 0 10u; min-height: 40px; }
  .sf-hud__shop-auto { padding: 2u 5u; }
  .sf-hud__shop-list { padding: 6u 10u 6u 12u; }
  .sf-hud__shop-prog { margin-bottom: 6u; }
  .sf-hud__shop-inv { padding: 5u 12u 6u; }
  .sf-hud__shop-slots .sf-slot { --sf-slot: 34px; }
  .sf-hud__shop-detail { padding: 6u 12u 8u; }
  .sf-hud__shop-hint { display: none; }
  .sf-hud__dt-title { margin-bottom: 5u; }
  .sf-hud__dt-head .sf-slot { --sf-slot: 40px; }
  .sf-hud__dt-body { margin: 5u -6u 4u 0; }
  .sf-hud__dt-save { margin-bottom: 5u; }
  .sf-hud__shop-detail .sf-btn { --sf-btn-h: 36px; }
  ${K4}
  /* 横屏竖向还有余量：卡片中间多放一行大白话(一行，放不下就省略) */
  .sf-hud__card { grid-template-rows: auto auto auto; gap: 1u 8u; min-height: max(62px, 70u); }
  .sf-hud__card-top { grid-row: 1 / span 3; }
  .sf-hud__card .sf-slot { --sf-slot: max(40px, 48u); }
  .sf-hud__card-brief { display: block; grid-column: 2 / span 2; grid-row: 2; font-size: max(10px, 11u); line-height: 1.35; white-space: nowrap; text-overflow: ellipsis; }
  .sf-hud__card-price, .sf-hud__card-tag { grid-row: 3; }
}
/* 竖屏：「下一件」提到最上面做成一张带购买键的大卡，下面是 2 列 3 行的卡片；提示条收窄(两行：标签 / 装备名)，给右侧击杀流让位 */
@media (orientation: portrait) {
  .sf-hud__quick-name { display: none; }
  .sf-hud__quick-tag, .sf-hud__autobuy-tag { letter-spacing: 0; }
  .sf-hud__shopbar { gap: 11u; }
  .sf-hud__autobuy { padding-right: 9u; gap: 6u; }
  .sf-hud__shop-panel { height: min(100%, 860u); }
  .sf-hud__shop-head { flex-wrap: wrap; padding: 8u 8u 0 14u; gap: 2u 10u; }
  .sf-hud__shop-title { flex: 1; }
  .sf-hud__shop-auto { order: 4; flex: 0 0 100%; flex-direction: row; align-items: center; justify-content: flex-start; gap: 10u; padding: 2u 0 3u; }
  .sf-hud__shop-auto-hint { font-size: var(--sf-fs-xs); }
  .sf-hud__shop-head .sf-tabs { order: 5; flex: 0 0 100%; }
  .sf-hud__shop-head .sf-tab { flex: 1; padding: 0 4u; }
  .sf-hud__shop-body { grid-template-columns: minmax(0, 1fr); grid-template-rows: auto minmax(0, 1fr); }
  .sf-hud__shop-detail { grid-row: 1; max-height: 330u; margin: 10u 10u 0; padding: 9u 12u 11u; border-radius: 10u; background: linear-gradient(180deg, rgba(40, 60, 118, 0.42), rgba(8, 14, 34, 0.55)); box-shadow: inset 0 0 0 1px rgba(232, 199, 122, 0.45), 0 4u 14u rgba(2, 4, 12, 0.35); }
  .sf-hud__shop-list { grid-row: 2; padding: 10u; }
  .sf-hud__dt-title { margin-bottom: 6u; }
  .sf-hud__dt-head .sf-slot { --sf-slot: max(42px, 50u); }
  .sf-hud__dt-price { display: inline-flex; }
  .sf-hud__dt-body { margin: 6u -6u 5u 0; }
  .sf-hud__shop-inv { padding: 8u 12u 10u; }
  .sf-hud__shop-hint { display: none; }
  ${K4}
}
`),
    wG = ["recommend", "attack", "magic", "defense", "boots"],
    MG = {
        1: "基础鞋",
        2: "进阶鞋"
    },
    kG = {
        attack: "攻击装备",
        magic: "法术装备",
        defense: "防御装备",
        boots: "鞋"
    },
    Y2 = 2.6,
    SG = 1.2,
    TG = .3,
    EG = 320,
    Z4 = n => n.brief ?? BB(n.stats, 2),
    K2 = n => ln[n].name.slice(-2);

function AG(n) {
    Zn("sf-hud-shop", _G);
    const {
        host: t
    } = n, e = Tt => ln[Tt];
    let s = !1,
        i = "recommend",
        a = null,
        o = null,
        r = [],
        l = "",
        c = null;
    const f = z("button", "sf-hud__shopbtn", _e(Vt("shop")), z("span", "sf-hud__key", "P"));
    f.type = "button", f.tabIndex = -1, f.dataset.sfSnd = "click", f.setAttribute("aria-label", "商店"), f.addEventListener("click", () => n.actions.toggleShop());
    const d = is(f, "is-open"),
        h = is(f, "is-ready"),
        u = is(f, "is-saving"),
        m = br(f, "--p", .01),
        x = ro(null),
        p = z("span", "sf-hud__quick-name"),
        g = z("span", "sf-num"),
        y = z("button", "sf-hud__quick", x, z("span", "sf-hud__quick-text", z("span", "sf-hud__quick-tag", "推荐 · 可购买"), z("span", "sf-hud__quick-price", _e(Vt("gold")), p, g)));
    y.type = "button", y.tabIndex = -1, y.addEventListener("click", () => {
        c && n.actions.buy(c)
    });
    const v = is(y, "is-on"),
        _ = ro(null),
        k = z("span", "sf-hud__autobuy-ico", _e(Vt("info"))),
        M = z("span", "sf-hud__autobuy-tag"),
        S = z("span", "sf-hud__autobuy-name"),
        b = z("div", "sf-hud__autobuy", _, k, z("span", "sf-hud__autobuy-text", M, S));
    b.setAttribute("role", "status"), b.setAttribute("aria-live", "polite");
    const w = [];
    let T = null,
        E = 0,
        A = 0;

    function C(Tt, Zt) {
        T = Tt, E = Zt, A = 0, _.hidden = Tt.itemId === null, k.hidden = Tt.itemId !== null, Tt.itemId && (_.innerHTML = Po(Tt.itemId), _.classList.remove("sf-slot--empty")), M.textContent = Tt.tag, S.textContent = Tt.text, S.hidden = Tt.text === "", b.classList.toggle("is-warn", Tt.warn), b.classList.remove("is-out"), uo(b, "is-on"), R(), F()
    }

    function R() {
        if (!s) {
            b.parentElement !== L && L.appendChild(b);
            return
        }
        b.parentElement !== B && B.appendChild(b);
        const Tt = U.offsetTop,
            Zt = b.offsetHeight || 46;
        B.style.top = `${Math.max(0,Math.round(Tt-Zt-8))}px`, B.classList.toggle("is-off", Tt < Zt + 12)
    }

    function I(Tt) {
        for (w.push(Tt); w.length > 3;) w.shift()
    }

    function P(Tt) {
        if (!T) {
            const ce = w.shift();
            ce && C(ce, Tt);
            return
        }
        if (A > 0) {
            Tt >= A && (A = 0, T = null, b.classList.remove("is-on", "is-out"), F());
            return
        }
        const Zt = Tt - E,
            be = w.length > 0 && Zt >= SG ? w.shift() : void 0;
        be ? C(be, Tt) : Zt >= Y2 && (b.classList.add("is-out"), A = Tt + TG)
    }

    function F() {
        v(c !== null && T === null)
    }
    const L = z("div", "sf-hud__shopbar", f, y, b),
        B = z("div", "sf-hud__shop-dock"),
        G = W8({
            tabs: wG.map(Tt => ({
                id: Tt,
                label: u4[Tt]
            })),
            value: i,
            onChange: Tt => {
                i = Tt, a = null, ft()
            }
        }),
        q = j8({
            value: n.me.autoBuy === !0,
            label: "自动出装",
            onChange: Tt => {
                n.state.over || (t.command({
                    type: "autoBuy",
                    enabled: Tt
                }), t.updateSettings({
                    autoBuy: Tt
                }), Ue())
            }
        }),
        et = z("span", "sf-hud__shop-auto-hint"),
        ct = vo(et),
        rt = z("div", "sf-hud__shop-auto", z("span", "sf-hud__shop-auto-row", "自动出装", q.el), et);
    rt.dataset.sfSnd = "click", rt.addEventListener("click", () => q.flip());
    const mt = is(rt, "is-on"),
        nt = is(rt, "is-warn");
    let H = null,
        st = !1,
        tt = !1;
    const it = z("b", "sf-num", "0"),
        D = Vn(it),
        Q = T0({
            icon: Vt("close"),
            label: "关闭商店",
            quiet: !0,
            sound: "back",
            onClick: () => n.actions.setShop(!1)
        }),
        $ = z("header", "sf-hud__shop-head", z("h2", "sf-hud__shop-title sf-metal", "商店"), G.el, rt, z("span", "sf-hud__chip sf-hud__shop-gold", _e(Vt("gold")), it), Q),
        ut = z("b", "sf-num"),
        N = z("span", "sf-hud__shop-steps"),
        J = z("small"),
        Z = z("div", "sf-hud__shop-prog", z("span", "sf-hud__shop-prog-who", z("b", null, z0(n.me.heroId)), " 的推荐出装"), z("span", "sf-hud__shop-prog-n", "已买 ", ut, J), N),
        ot = z("div", "sf-hud__shop-grid"),
        j = z("div", "sf-hud__shop-list sf-scroll", Z, ot),
        at = z("aside", "sf-hud__shop-detail"),
        Rt = [],
        kt = z("div", "sf-hud__shop-slots");
    for (let Tt = 0; Tt < n.me.items.length; Tt++) {
        const Zt = ro(null, {
            button: !0
        });
        Zt.dataset.sfSnd = "select", Zt.addEventListener("click", () => {
            n.me.items[Tt] && (a = {
                kind: "inv",
                index: Tt
            }, Ue())
        }), Rt.push(Zt), kt.appendChild(Zt)
    }
    const V = z("footer", "sf-hud__shop-inv", z("h3", "sf-heading", "我的装备"), kt, z("span", "sf-hud__shop-hint", `点选装备可出售，返还 ${Math.round(Yh*100)}%`)),
        U = z("div", "sf-hud__shop-panel sf-panel", $, z("div", "sf-hud__shop-body", j, at), V);
    U.setAttribute("role", "dialog"), U.setAttribute("aria-label", "商店");
    const ht = z("div", "sf-hud__shop", U, B);
    ht.addEventListener("pointerdown", Tt => {
        Tt.target === ht && n.actions.setShop(!1)
    });

    function lt(Tt, Zt) {
        return Tt.buyId ? Tt.buyId : ln[Tt.finalId].category === "boots" ? Ak(Zt) ?? Tt.finalId : Tt.finalId
    }
    let O = null,
        Y = 0;

    function gt(Tt, Zt, be) {
        const ce = e(Zt),
            Ze = ro(Po(Zt)),
            hs = z("span", "sf-hud__card-name", ce.name),
            gi = z("span", "sf-hud__card-brief", Z4(ce)),
            js = z("b", "sf-num"),
            qs = z("span", "sf-hud__card-tag"),
            Re = be ? [z("i"), z("i")] : null,
            Oe = z("button", "sf-hud__card", z("span", "sf-hud__card-top", Tt > 0 ? z("span", "sf-hud__card-no sf-num", String(Tt)) : null, Ze, Re ? z("span", "sf-hud__card-dots", ...Re) : null), hs, gi, z("span", "sf-hud__card-price", _e(Vt("gold")), js), qs);
        Oe.type = "button", Oe.dataset.sfSnd = "select", Oe.dataset.item = Zt;
        const X = {
            el: Oe,
            order: Tt,
            id: Zt,
            slot: Ze,
            name: hs,
            brief: gi,
            price: js,
            tag: qs,
            dots: Re,
            autoUntil: 0
        };
        return Oe.addEventListener("click", () => {
            const vt = performance.now(),
                St = O === X && vt - Y < EG;
            if (O = X, Y = St ? 0 : vt, St) {
                const Et = X.order > 0 ? Yd(n.me)[X.order - 1]?.buyId ?? null : X.id;
                Et && n.actions.buy(Et);
                return
            }
            a = X.order > 0 ? {
                kind: "card",
                order: X.order
            } : {
                kind: "shop",
                id: X.id
            }, Ue()
        }), ot.appendChild(Oe), X
    }

    function ft() {
        const Tt = n.me;
        if (ot.textContent = "", r = [], O = null, i === "recommend")
            for (const Zt of Yd(Tt)) r.push(gt(Zt.order, lt(Zt, Tt), ln[Zt.finalId].category === "boots"));
        else {
            const Zt = IB.filter(be => be.category === i).sort((be, ce) => be.cost - ce.cost);
            for (const be of Zt) r.push(gt(0, be.id, !1))
        }(!a || a.kind !== "inv") && (a = _t(Tt)), j.scrollTop = 0, Ue()
    }

    function _t(Tt) {
        if (i === "recommend") {
            const Zt = Yd(Tt),
                be = Zt.find(ce => ce.next) ?? Zt.find(ce => ce.stage !== "done") ?? Zt[0];
            return be ? {
                kind: "card",
                order: be.order
            } : null
        }
        return r[0] ? {
            kind: "shop",
            id: r[0].id
        } : null
    }

    function Dt(Tt, Zt) {
        if (!a) return null;
        if (a.kind === "inv") {
            const ce = Tt.items[a.index];
            return ce ? {
                id: ce,
                kind: "inv",
                title: "我的装备",
                star: !1,
                invIndex: a.index
            } : null
        }
        if (a.kind === "card") {
            const ce = Zt?.[a.order - 1];
            if (!ce) return null;
            if (!ce.buyId) return {
                id: lt(ce, Tt),
                kind: "own",
                title: "已买",
                star: !1,
                invIndex: -1
            };
            const Ze = ce.stage === "base" && ce.baseId ? `已有${K2(ce.baseId)} · 稍后升级` : `第 ${ce.order} 件`;
            return {
                id: ce.buyId,
                kind: "buy",
                title: ce.next ? ce.stage === "base" ? "下一件 · 升级" : "下一件" : Ze,
                star: ce.next,
                invIndex: -1
            }
        }
        const be = X2(Tt) === a.id;
        return {
            id: a.id,
            kind: "buy",
            title: be ? "下一件" : kG[e(a.id).category],
            star: be,
            invIndex: -1
        }
    }
    let zt = null,
        Ot = null,
        Jt = null,
        ue = null,
        Kt = null,
        Ie = null,
        xt = null;

    function qt(Tt) {
        if (at.textContent = "", Ot = Jt = ue = Kt = Ie = xt = null, zt = Tt, !Tt) {
            at.appendChild(z("div", "sf-hud__dt-empty", "选择一件装备查看详情"));
            return
        }
        const Zt = e(Tt.id),
            be = Tt.id,
            ce = z("div", `sf-hud__dt-title${Tt.star?" is-next":""}`, Tt.star ? _e(Vt("star")) : Tt.kind === "own" ? _e(Vt("check")) : null, Tt.title),
            Ze = z("div", "sf-hud__dt-meta", z("span", "sf-badge sf-badge--mute", u4[Zt.category]), Zt.category === "boots" ? z("span", `sf-badge${Zt.tier===2?"":" sf-badge--mute"}`, MG[Zt.tier]) : null),
            hs = z("b", "sf-num");
        Kt = hs;
        const gi = z("div", "sf-hud__dt-head", ro(Po(be)), z("div", "sf-hud__dt-headtext", z("div", "sf-hud__dt-name", Zt.name), Ze), Tt.kind === "buy" ? z("span", "sf-hud__dt-price", _e(Vt("gold")), hs) : null),
            js = z("div", "sf-hud__dt-stats");
        for (const Re of ek(Zt.stats)) js.appendChild(z("span", "sf-hud__dt-stat", z("span", null, Re.label), z("b", "sf-num", Re.value)));
        const qs = z("div", "sf-hud__dt-body sf-scroll", Zt.brief ? z("div", "sf-hud__dt-brief", Zt.brief) : null, js);
        if (Zt.passive ? qs.appendChild(z("div", "sf-hud__dt-passive", z("b", null, `被动 · ${Zt.passive.name}`), Zt.passive.desc)) : qs.appendChild(z("div", "sf-hud__dt-nopassive", "(无被动)")), Ot = z("div", "sf-hud__dt-note"), at.append(ce, gi, qs, Ot), Tt.kind === "own") {
            at.appendChild(z("div", "sf-hud__dt-owned", _e(Vt("check")), "已经在装备栏里了"));
            return
        }
        if (Tt.kind === "inv") {
            const Re = Tt.invIndex;
            Ie = po({
                label: "出售",
                icon: Vt("gold"),
                variant: "danger",
                block: !0,
                sound: "none",
                onClick: () => {
                    const Oe = n.me.autoBuy === !0;
                    n.actions.sell(Re), Oe && n.me.autoBuy !== !0 && (tt = !0)
                }
            })
        } else ue = z("span", "sf-hud__dt-save-text sf-num"), Jt = z("div", "sf-hud__dt-save", "金币", z("span", "sf-hud__dt-save-bar", z("i")), ue), at.appendChild(Jt), Ie = po({
            label: "购买",
            icon: Vt("gold"),
            variant: "primary",
            block: !0,
            sound: "none",
            onClick: () => n.actions.buy(be)
        }), Ie.style.pointerEvents = "auto", Ie.appendChild(z("span", "sf-hud__key", "Enter"));
        xt = Ie.querySelector(".sf-btn__label"), at.appendChild(Ie)
    }

    function te(Tt) {
        const Zt = zt;
        if (!Zt || !Ot) return;
        const be = Ot;
        if (be.textContent = "", be.className = "sf-hud__dt-note", Zt.kind === "own" || !Ie || !xt) return;
        if (Zt.kind === "inv") {
            const qs = Ek(Zt.id);
            Tt.autoBuy && Tk(Tt.heroId, Zt.id) ? (be.classList.add("is-warn"), be.append("这是推荐装备：卖掉后本局自动出装会关闭")) : be.append("出售后返还 ", z("b", "sf-num sf-gold", String(qs)), " 金币"), xt.textContent = `出售 +${qs}`;
            return
        }
        const ce = e(Zt.id),
            Ze = M1(Tt, Zt.id),
            hs = Math.floor(Tt.gold),
            gi = Math.max(1, Math.ceil(Ze.cost - Tt.gold));
        if (Ze.replaces ? (be.classList.add("is-good"), be.append(`替换${ln[Ze.replaces].name}，已抵 `, z("b", "sf-num", String(ce.cost - Ze.cost)))) : Ze.block === "full" ? (be.classList.add("is-warn"), be.append("装备栏已满，先卖掉一件再买")) : Ze.block === "boots_owned" ? (be.classList.add("is-warn"), be.append("已经有鞋了，可以直接买进阶鞋替换")) : Ze.block === "boots_same" && (be.classList.add("is-warn"), be.append("已经穿着这双鞋了")), Kt && (Kt.textContent = String(Ze.cost)), Jt && ue) {
            const qs = Ze.block === "ok" || Ze.block === "gold";
            Jt.hidden = !qs, qs && (Jt.style.setProperty("--p", Ef(Ze.cost > 0 ? Tt.gold / Ze.cost : 1).toFixed(3)), Jt.classList.toggle("is-full", Ze.ok), ue.textContent = "", Ze.ok ? ue.append(`✓ ${hs}/${Ze.cost}`) : ue.append("还差 ", z("b", null, String(gi))))
        }
        const js = Ze.block === "gold" && Tt.autoBuy === !0 && X2(Tt) === Zt.id;
        xt.textContent = js ? `还差 ${gi} · 攒够自动买` : `购买 ${Ze.cost}`, Ie.classList.toggle("is-wait", js), Ie.classList.toggle("is-disabled", !Ze.ok)
    }
    let ve = "",
        Wt = "",
        Nt = 0;

    function Me(Tt) {
        const Zt = Tt.autoBuy === !0;
        q.get() !== Zt && q.set(Zt), mt(Zt), H && n.now >= H.until && (H = null);
        let be, ce = !1;
        if (H) be = H.text, ce = H.warn;
        else if (!Zt) be = st ? "卖了推荐装，本局已关闭" : "已关闭，自己点购买", ce = st;
        else {
            const Ze = q2(Tt);
            Ze === "paused" ? (be = "装备栏已满，已暂停", ce = !0) : Ze === "done" ? be = "推荐出装已买齐" : be = "钱够自动买下一件"
        }
        ct(be), nt(ce)
    }

    function Ue() {
        const Tt = n.me,
            Zt = n.now,
            be = Tt.items.join(",");
        D(Math.floor(Tt.gold)), Me(Tt);
        const ce = i === "recommend" ? Yd(Tt) : null;
        if (ce && a?.kind === "card" && be !== Wt) {
            const Re = ce[a.order - 1],
                Oe = ce.find(X => X.next);
            Re && Oe && Re.buyId !== o && (a = {
                kind: "card",
                order: Oe.order
            })
        }
        Wt = be, a?.kind === "inv" && !Tt.items[a.index] && (a = _t(Tt));
        const Ze = new Map;
        for (const Re of Tt.items) Re && Ze.set(Re, (Ze.get(Re) ?? 0) + 1);
        let hs = 0;
        for (const Re of r) {
            const Oe = ce ? ce[Re.order - 1] : null;
            let X = Re.id;
            if (Oe) {
                X = Oe.buyId;
                const _n = lt(Oe, Tt);
                if (_n !== Re.id) {
                    Re.id = _n;
                    const ts = e(_n);
                    Re.slot.innerHTML = Po(_n), Re.name.textContent = ts.name, Re.brief.textContent = Z4(ts), Re.el.dataset.item = _n
                }
                Re.dots && (Re.dots[0].classList.toggle("is-on", Oe.stage !== "todo"), Re.dots[1].classList.toggle("is-on", Oe.stage === "done"))
            }
            const vt = X ? M1(Tt, X) : null,
                St = !!Oe && Oe.stage === "done",
                Et = !!vt && (vt.block === "full" || vt.block === "boots_owned" || vt.block === "boots_same"),
                wt = a?.kind === "card" ? a.order === Re.order && Re.order > 0 : a?.kind === "shop" && Re.order === 0 && a.id === Re.id,
                Gt = Re.el.classList;
            Gt.toggle("is-afford", !!vt && vt.ok);
            const fe = !!Oe && Oe.stage === "base" && !Oe.next;
            Gt.toggle("is-poor", !!vt && vt.block === "gold" && !fe), Gt.toggle("is-blocked", Et), Gt.toggle("is-done", St), Gt.toggle("is-next", !!Oe && Oe.next), Gt.toggle("is-sel", wt);
            const we = vt ? String(vt.cost) : "";
            Re.price.textContent !== we && (Re.price.textContent = we);
            let re = "",
                Te = "",
                De = "";
            const Ce = Ze.get(Re.id) ?? 0;
            Re.autoUntil > 0 && (Zt >= Re.autoUntil || !St) && (Re.autoUntil = 0), Re.autoUntil > 0 ? ([re, Te] = ["已自动购买", "is-auto"], hs = hs > 0 ? Math.min(hs, Re.autoUntil) : Re.autoUntil) : Oe ? St ? [re, Te] = ["✓ 已买", "is-done"] : Oe.next ? [re, Te, De] = ["下一件", "is-next", Oe.stage === "base" ? " · 升级" : ""] : Oe.stage === "base" && Oe.baseId ? [re, Te, De] = [`已有${K2(Oe.baseId)}`, "is-have", " · 稍后升级"] : Et ? [re, Te] = ["栏位已满", "is-step"] : [re, Te] = [`第 ${Oe.order} 件`, "is-step"] : Ce > 0 ? [re, Te] = [Ce > 1 ? `已有 ×${Ce}` : "已有", "is-own"] : Et && vt && ([re, Te] = [Rk[vt.block], "is-step"]), Re.tag.textContent !== re + De && (Re.tag.textContent = re, De && Re.tag.appendChild(z("span", "sf-hud__card-tag-more", De)));
            const cn = `sf-hud__card-tag ${Te}`;
            Re.tag.className !== cn && (Re.tag.className = cn)
        }
        Nt = hs;
        const gi = ce ? be : "-";
        if (gi !== ve && (ve = gi, Z.hidden = !ce, ce)) {
            ut.textContent = `${ce.filter(Oe=>Oe.stage==="done").length}/${ce.length}`;
            const Re = ce.find(Oe => Oe.stage === "base" && Oe.baseId);
            J.textContent = Re?.baseId ? `(${K2(Re.baseId)}已有)` : "", N.textContent = "";
            for (const Oe of ce) N.appendChild(z("i", Oe.stage === "done" ? "is-done" : Oe.next ? "is-next" : Oe.stage === "base" ? "is-half" : ""))
        }
        for (let Re = 0; Re < Rt.length; Re++) {
            const Oe = Tt.items[Re],
                X = Rt[Re];
            X.dataset.item !== (Oe ?? "") && (X.dataset.item = Oe ?? "", X.innerHTML = Oe ? Po(Oe) : "", X.classList.toggle("sf-slot--empty", !Oe), X.setAttribute("aria-label", Oe ? `${ln[Oe].name}（点选可出售）` : "空装备栏")), X.classList.toggle("is-active", a?.kind === "inv" && a.index === Re)
        }
        o = a?.kind === "card" ? ce?.[a.order - 1]?.buyId ?? null : null;
        const js = Dt(Tt, ce),
            qs = js ? `${js.kind}|${js.id}|${js.title}|${js.invIndex}` : "";
        qs !== l && (l = qs, qt(js)), te(Tt)
    }
    let zn = null,
        Tn = !1,
        ra = !1;

    function Ma(Tt) {
        const Zt = Tt.autoBuy === !0;
        if (zn === null) return zn = Zt, ra = q2(Tt) === "done", !0;
        const be = tt;
        return tt = !1, Zt === zn ? !1 : (zn = Zt, Zt ? (st = !1, n.toast("自动出装：已开启", "good")) : be ? (st = !0, I({
            tag: "自动出装已关闭",
            text: "商店顶部可重新打开",
            itemId: null,
            warn: !0
        }), H = null, s && uo(rt, "is-flash")) : (st = !1, n.toast("自动出装：已关闭", "info")), !0)
    }

    function Wf(Tt) {
        const Zt = Tt.autoBuy === !0,
            be = Zt ? yG(Tt) : -1;
        u(be >= 0), be >= 0 && m(be);
        const ce = Zt ? null : X2(Tt),
            Ze = ce ? M1(Tt, ce) : null,
            hs = ce && Ze && Ze.ok && !s ? ce : null;
        if (hs !== c && (c = hs, h(!!hs), hs && (x.innerHTML = Po(hs), x.classList.remove("sf-slot--empty"), y.setAttribute("aria-label", `快捷购买 ${ln[hs].name}`)), F()), hs && Ze && (p.textContent = ln[hs].name, g.textContent = String(Ze.cost)), Zt) {
            const gi = q2(Tt);
            gi === "paused" && !Tn && (Tn = !0, I({
                tag: "自动出装暂停",
                text: "装备栏满了",
                itemId: null,
                warn: !0
            })), gi === "done" && !ra && (ra = !0, I({
                tag: "推荐出装已买齐",
                text: "",
                itemId: null,
                warn: !1
            }))
        }
    }
    let Mo = -1;
    const Fr = [];

    function ou(Tt) {
        const Zt = Math.floor(Tt.gold);
        let be = Zt !== Mo || Fr.length !== Tt.items.length;
        for (let ce = 0; ce < Tt.items.length && !be; ce++) be = Fr[ce] !== Tt.items[ce];
        if (be) {
            Mo = Zt, Fr.length = Tt.items.length;
            for (let ce = 0; ce < Tt.items.length; ce++) Fr[ce] = Tt.items[ce]
        }
        return be
    }
    const jf = Tt => {
        !s || Tt.code !== "Enter" && Tt.code !== "NumpadEnter" || !n.enabled || n.paused || Sf() || Tt.ctrlKey || Tt.metaKey || Tt.altKey || (Tt.preventDefault(), !(Tt.repeat || !zt || zt.kind !== "buy") && n.actions.buy(zt.id))
    };
    return window.addEventListener("keydown", jf), {
        els: [L, ht],
        isOpen: () => s,
        setOpen(Tt) {
            Tt !== s && (s = Tt, ht.classList.toggle("is-open", Tt), d(Tt), Tt && (i = "recommend", G.set(i), a = null, l = "", ve = "", H = null, Wt = n.me.items.join(","), ft()), R(), Wf(n.me))
        },
        update(Tt) {
            const Zt = Tt.me,
                be = Ma(Zt);
            ou(Zt) || be ? (Wf(Zt), s && Ue()) : s && (Nt > 0 && Tt.now >= Nt || H !== null && Tt.now >= H.until) && Ue(), P(Tt.now)
        },
        handleEvent(Tt, Zt) {
            if (Tt.type !== "itemBought" || Tt.unitId !== Zt.state.playerId) return;
            const be = ln[Tt.itemId];
            if (Tt.auto) {
                const Ze = be.category === "boots" && be.tier === 2 ? "已自动升级" : "已自动购买";
                I({
                    tag: Ze,
                    text: be.name,
                    itemId: Tt.itemId,
                    warn: !1
                }), s && (H = {
                    text: `${Ze} ${be.name}`,
                    warn: !1,
                    until: Zt.now + Y2
                })
            }
            if (s) {
                for (const ce of r) ce.id === Tt.itemId && (uo(ce.el, "is-flash"), Tt.auto && (ce.autoUntil = Zt.now + Y2));
                Tt.auto && uo(rt, "is-flash")
            }
        },
        dispose() {
            window.removeEventListener("keydown", jf)
        }
    }
}
const RG = Jn(`
.sf-hud { --hud-lift: 0px; }
.sf-hud__status {
  --w: 458u;
  position: absolute; bottom: 0; z-index: 3; left: min(50%, calc(100% - var(--hud-cw) - var(--w) / 2 - 6u)); transform: translateX(-50%);
  display: flex; align-items: flex-end; gap: 8u; width: var(--w); padding: 7u 10u max(6u, var(--sf-safe-b)); border-radius: 12u 12u 0 0;
  background: var(--hud-plate); box-shadow: 0 -4u 16u rgba(2, 4, 12, 0.5), inset 0 1px 0 rgba(143, 233, 255, 0.12);
}
/* 上沿的金色星轨线：中间亮，向两侧渐隐 */
.sf-hud__status::before { content: ''; position: absolute; left: 10u; right: 10u; top: 0; height: 1.5px; pointer-events: none; background: linear-gradient(90deg, rgba(255, 231, 173, 0), rgba(255, 231, 173, 0.95) 18%, rgba(224, 177, 96, 0.35) 50%, rgba(255, 231, 173, 0.95) 82%, rgba(255, 231, 173, 0)); }
.sf-hud__status.is-dead .sf-hud__st-bars, .sf-hud__status.is-dead .sf-hud__st-items { filter: saturate(0.25) brightness(0.8); }

/* ── 头像 ── */
.sf-hud__st-por { position: relative; flex: none; width: 62u; height: 62u; margin: -18u 2u 2u 2u; }
.sf-hud__st-por > .sf-portrait { width: 100%; height: 100%; border-radius: 50%; box-shadow: 0 0 0 max(2px, 2.5u) #0a1128, 0 0 0 max(3.5px, 4.5u) var(--sf-c-gold-400), 0 0 14u rgba(255, 214, 130, 0.35), 0 4u 10u rgba(0, 0, 0, 0.6); transition: filter 0.4s linear; }
.sf-hud__status.is-dead .sf-hud__st-por > .sf-portrait { filter: grayscale(1) brightness(0.55); }
.sf-hud__st-respawn { position: absolute; inset: 0; display: none; place-items: center; font-size: max(20px, 27u); font-weight: 800; color: #fff; text-shadow: 0 1px 3px #000, 0 0 12u rgba(255, 93, 93, 0.9); }
.sf-hud__status.is-dead .sf-hud__st-respawn { display: grid; }
.sf-hud__st-lv {
  position: absolute; right: -5u; bottom: -3u; display: grid; place-items: center; min-width: max(20px, 23u); height: max(20px, 23u); padding: 0 3u; border-radius: 50%;
  font-size: max(11px, 13u); font-weight: 800; line-height: 1; color: #2b1a04; background: var(--sf-grad-gold); box-shadow: 0 0 0 max(1.5px, 2u) #0a1128, 0 2u 5u rgba(0, 0, 0, 0.6);
}
.sf-hud__st-lv.is-up { animation: sf-hud-lvup 0.9s var(--sf-ease-out); }
@keyframes sf-hud-lvup { 0% { transform: scale(2.2); box-shadow: 0 0 0 2px #0a1128, 0 0 0 0 rgba(255, 244, 214, 0.95); } 60% { transform: scale(0.94); } 100% { transform: none; box-shadow: 0 0 0 2px #0a1128, 0 0 0 22u rgba(255, 244, 214, 0); } }
.sf-hud__st-passive { --sf-slot: max(22px, 25u); position: absolute; left: -6u; bottom: -4u; }
/* 名签：压在头像上沿正中，职业图标(职业色) + 名字 */
.sf-hud__st-name {
  position: absolute; left: 50%; top: -9u; transform: translateX(-50%); display: inline-flex; align-items: center; gap: 2u; height: max(15px, 16u); padding: 0 6u 0 4u; border-radius: 99px; pointer-events: none;
  font-size: max(10px, 11u); font-weight: 800; line-height: 1; letter-spacing: 0.06em; white-space: nowrap; color: var(--sf-c-text);
  background: rgba(6, 10, 24, 0.9); box-shadow: 0 0 0 1px var(--sf-c-gold-line), 0 1px 3px rgba(0, 0, 0, 0.6);
}
.sf-hud__st-name .sf-i { width: 1.15em; height: 1.15em; vertical-align: 0; color: var(--role, var(--sf-c-gold-300)); }

/* ── 生命 / 法力 / 经验 ── */
.sf-hud__st-bars { flex: 1; min-width: 0; display: flex; flex-direction: column; gap: 3u; }
.sf-hud__st-stats { display: flex; align-items: baseline; justify-content: space-between; gap: 4u; height: max(13px, 14u); padding: 0 2u; font-size: max(10px, 11u); line-height: 1; color: var(--sf-c-text-3); white-space: nowrap; cursor: default; }
.sf-hud__st-stats b { margin-left: 2u; font-weight: 700; color: var(--sf-c-text); }
.sf-hud__bar { --p: 1; --s: 0; --seg: 100%; position: relative; height: 20u; border-radius: 4u; overflow: hidden; background: rgba(3, 6, 16, 0.82); box-shadow: inset 0 0 0 1px rgba(150, 178, 235, 0.3); }
.sf-hud__bar > i { position: absolute; left: 0; top: 0; bottom: 0; width: 100%; transform-origin: left center; }
.sf-hud__bar-trail { background: linear-gradient(180deg, #ffd9c9, #ff7a5c); transform: scaleX(var(--p)); transition: transform 0.55s cubic-bezier(0.3, 0, 0.2, 1) 0.2s; }
.sf-hud__bar-fill { transform: scaleX(var(--p)); transition: transform 0.12s linear; }
.is-hp > .sf-hud__bar-fill { background: linear-gradient(180deg, #a6f7c0 0%, #4fd98a 38%, #1f9d58 100%); }
.is-hp.is-mid > .sf-hud__bar-fill { background: linear-gradient(180deg, #ffe7a6 0%, #f3bb48 38%, #c07e16 100%); }
.is-hp.is-low > .sf-hud__bar-fill { background: linear-gradient(180deg, #ffb8a8 0%, #f0584f 38%, #a8222d 100%); }
.is-mp > .sf-hud__bar-fill { background: linear-gradient(180deg, #a9d6ff 0%, #4da3ff 40%, #1e5fc4 100%); }
.sf-hud__bar-shield { transform: translateX(calc(var(--p) * 100%)) scaleX(var(--s)); background: linear-gradient(180deg, #ffffff, #cfe2ff); transition: transform 0.12s linear; }
/* 每 1000 生命一道刻度：血厚的英雄一眼能看出来 */
.sf-hud__bar-ticks { background: repeating-linear-gradient(90deg, rgba(3, 6, 16, 0) 0, rgba(3, 6, 16, 0) calc(var(--seg) - 1px), rgba(3, 6, 16, 0.6) calc(var(--seg) - 1px), rgba(3, 6, 16, 0.6) var(--seg)); }
.sf-hud__bar-gloss { background: linear-gradient(180deg, rgba(255, 255, 255, 0.3), rgba(255, 255, 255, 0) 48%, rgba(0, 0, 0, 0.16)); }
.sf-hud__bar-text { position: absolute; inset: 0; display: flex; align-items: center; justify-content: center; gap: 5u; font-size: max(11px, 12.5u); font-weight: 800; line-height: 1; color: #fff; text-shadow: 0 1px 1px rgba(2, 4, 12, 0.95), 0 0 4u rgba(2, 4, 12, 0.9); white-space: nowrap; }
.sf-hud__bar-text em { font-style: normal; color: #dff0ff; }
.sf-hud__bar-text em:empty { display: none; }
.sf-hud__bar.is-mp { height: 13u; }
.sf-hud__bar.is-mp .sf-hud__bar-text { font-size: max(10px, 10.5u); }
.sf-hud__xp { --p: 0; position: relative; height: max(3px, 4u); border-radius: 2u; overflow: hidden; background: rgba(3, 6, 16, 0.82); box-shadow: inset 0 0 0 1px rgba(150, 178, 235, 0.22); }
.sf-hud__xp > i { position: absolute; inset: 0; transform-origin: left center; transform: scaleX(var(--p)); transition: transform 0.3s var(--sf-ease-out); background: linear-gradient(90deg, #c08c3c, #ffe7ad); box-shadow: 0 0 6u rgba(255, 214, 130, 0.8); }

/* ── 装备 ── */
.sf-hud__st-items { flex: none; display: grid; grid-template-columns: repeat(3, auto); gap: 3u; }
.sf-hud__st-items .sf-slot { --sf-slot: 27u; border-radius: 5u; box-shadow: 0 0 0 1px rgba(8, 13, 31, 0.95), 0 0 0 max(1.5px, 2u) rgba(224, 177, 96, 0.5); }
.sf-hud__st-items .sf-slot--empty { box-shadow: inset 0 0 0 1px var(--sf-c-line-strong); }
/* 新到手的装备(手动买的、自动出装买的都算)：那一格亮一下再落定 */
.sf-hud__st-items .sf-slot.is-new { animation: sf-hud-item-new 1.1s var(--sf-ease-out); }
@keyframes sf-hud-item-new {
  0% { transform: scale(1.5); filter: brightness(2.4); box-shadow: 0 0 0 1px rgba(8, 13, 31, 0.95), 0 0 0 max(2px, 2.5u) #fff4d6, 0 0 0 0 rgba(255, 231, 173, 0.9); }
  35% { transform: scale(0.94); filter: brightness(1.5); }
  100% { transform: none; filter: none; box-shadow: 0 0 0 1px rgba(8, 13, 31, 0.95), 0 0 0 max(1.5px, 2u) rgba(224, 177, 96, 0.5), 0 0 0 16u rgba(255, 231, 173, 0); }
}

/* ── 金币 + 商店入口（与小地图下方的商店按钮是同一个入口，放在装备旁边顺手） ── */
.sf-hud__st-shop {
  flex: none; align-self: stretch; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 4u; width: 46u; padding: 0; margin: 0; border: 0; border-radius: 6u; cursor: pointer;
  color: var(--sf-c-gold-200); background: linear-gradient(180deg, rgba(74, 54, 14, 0.7), rgba(22, 16, 6, 0.8)); box-shadow: inset 0 0 0 1px rgba(243, 207, 133, 0.55), inset 0 1px 0 1px rgba(255, 244, 214, 0.12);
  transition: transform 0.1s var(--sf-ease-out), filter 0.12s linear;
}
@media (hover: hover) { .sf-hud__st-shop:hover { filter: brightness(1.25); } }
.sf-hud__st-shop:active { transform: scale(0.95); }
.sf-hud__st-shop-ico { display: grid; place-items: center; width: 24u; height: 24u; border-radius: 50%; color: #2b1a04; background: var(--sf-grad-gold); box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.6), 0 0 0 1px #6b4614; }
.sf-hud__st-shop-ico > .sf-i { width: 64%; height: 64%; }
.sf-hud__st-shop-gold { font-size: max(11px, 12.5u); font-weight: 800; line-height: 1; }
/* 窄横屏放不下：收起这个入口，状态栏变窄（左侧的商店按钮还在） */
@media (orientation: landscape) and (max-width: 760px) {
  .sf-hud__status { --w: 404u; }
  .sf-hud__st-shop { display: none; }
}

/* ── 状态图标行 ── */
.sf-hud__buffs { position: absolute; left: 80u; right: 6u; bottom: calc(100% + 5u); display: flex; flex-wrap: wrap-reverse; gap: 4u; pointer-events: none; }
.sf-hud__buff {
  --t: 1; position: relative; flex: none; width: max(22px, 25u); height: max(22px, 25u); border-radius: 5u; overflow: hidden; pointer-events: auto;
  box-shadow: 0 0 0 1px rgba(8, 13, 31, 0.95), 0 0 0 max(1.5px, 2u) rgba(111, 227, 161, 0.75), 0 2u 6u rgba(0, 0, 0, 0.5);
  animation: sf-hud-buff-in 0.22s var(--sf-ease-spring) both;
}
.sf-hud__buff.is-debuff { box-shadow: 0 0 0 1px rgba(8, 13, 31, 0.95), 0 0 0 max(1.5px, 2u) rgba(255, 93, 93, 0.9), 0 2u 6u rgba(0, 0, 0, 0.5); }
.sf-hud__buff.is-neutral { box-shadow: 0 0 0 1px rgba(8, 13, 31, 0.95), 0 0 0 max(1.5px, 2u) rgba(143, 233, 255, 0.75), 0 2u 6u rgba(0, 0, 0, 0.5); }
.sf-hud__buff > svg { display: block; width: 100%; height: 100%; }
/* 已流逝的部分盖上暗色扇形：从 12 点方向顺时针扩大 */
.sf-hud__buff-cd { position: absolute; inset: -30%; background: conic-gradient(rgba(3, 6, 16, 0.72) calc((1 - var(--t)) * 360deg), rgba(3, 6, 16, 0) 0); pointer-events: none; }
.sf-hud__buff-n { position: absolute; right: 1px; bottom: 0; font-size: max(10px, 11u); font-weight: 800; line-height: 1.05; color: #fff; text-shadow: 0 0 2px #000, 0 1px 1px #000, 0 0 3px #000; }
@keyframes sf-hud-buff-in { from { opacity: 0; transform: scale(0.4); } to { opacity: 1; transform: none; } }

/* 竖屏：铺满底边的一条；技能区与摇杆整体上移让位 */
@media (orientation: portrait) {
  .sf-hud { --hud-lift: max(58px, 68u); }
  .sf-hud__status { left: 0; right: 0; width: auto; transform: none; border-radius: 0; padding-left: max(10u, var(--sf-safe-l)); padding-right: max(10u, var(--sf-safe-r)); align-items: center; }
  .sf-hud__st-por { width: 48u; height: 48u; margin: -12u 3u 3u 3u; }
  .sf-hud__st-stats { display: none; }
  .sf-hud__st-shop { display: none; }
  .sf-hud__st-items { grid-template-columns: repeat(6, auto); }
  .sf-hud__st-items .sf-slot { --sf-slot: 28u; }
  .sf-hud__st-passive { --sf-slot: max(20px, 22u); left: -7u; top: -9u; bottom: auto; }
  .sf-hud__st-lv { right: -7u; }
  /* 竖屏：左上角是被动图标，名签排在它右边，只写名字(职业图标省掉)，状态图标行相应右移一点 */
  .sf-hud__st-name { left: calc(max(20px, 22u) - 5u); top: -10u; transform: none; height: max(14px, 15u); padding: 0 5u; font-size: max(10px, 10u); }
  .sf-hud__st-name .sf-i { display: none; }
  /* 状态图标只排到技能区左缘为止，多了向上换行 */
  .sf-hud__buffs { left: max(68u, 66px); right: calc(var(--hud-sk) * 2.9 + var(--hud-r)); }
}
`),
    CG = .4,
    LG = Object.keys(T3),
    Q4 = new Map(LG.map((n, t) => [n, t])),
    J4 = 10;

function IG(n) {
    Zn("sf-hud-status", RG);
    const {
        host: t
    } = n, e = n.me.heroId, s = Se[e], i = [], a = z("span", "sf-hud__st-respawn sf-num"), o = z("span", "sf-hud__st-lv sf-num", "1"), r = ro(Ia(e, "passive"), {
        round: !0,
        cls: "sf-hud__st-passive",
        label: `被动：${s.passive.name}`
    });
    r.setAttribute("data-hud-hit", ""), i.push(M0(r, () => u$(s)));
    const l = z("span", "sf-hud__st-name", _e(Ar(s.role)), s.name);
    l.style.setProperty("--role", Tf[s.role]), l.setAttribute("aria-label", z0(s));
    const c = z("div", "sf-hud__st-por", Zh(t, e), a, l, o, r),
        f = z("span", "sf-num"),
        d = z("em", "sf-num"),
        h = z("span", "sf-num"),
        u = z("div", "sf-hud__bar is-hp", z("i", "sf-hud__bar-trail"), z("i", "sf-hud__bar-fill"), z("i", "sf-hud__bar-shield"), z("i", "sf-hud__bar-ticks"), z("i", "sf-hud__bar-gloss"), z("span", "sf-hud__bar-text", f, d, h)),
        m = z("span", "sf-hud__bar-text sf-num"),
        x = z("div", "sf-hud__bar is-mp", z("i", "sf-hud__bar-fill"), z("i", "sf-hud__bar-gloss"), m),
        p = z("div", "sf-hud__xp", z("i"));
    p.setAttribute("data-hud-hit", ""), i.push(M0(p, () => {
        const N = n.me;
        return N.xpToNext > 0 ? `<div class="sf-tip__title"><span>等级 ${N.level}</span><span class="sf-tip__meta sf-num">${Math.floor(N.xp)} / ${N.xpToNext}</span></div><div>获得经验可提升等级，技能会自动升级。</div>` : `<div class="sf-tip__title"><span>等级 ${N.level}</span><span class="sf-tip__meta">已满级</span></div>`
    }));
    const y = [s.role === "mage" ? ["法强", N => Math.round(N.stats.ap), String] : ["物攻", N => Math.round(N.stats.ad), String],
            ["护甲", N => Math.round(N.stats.armor), String],
            ["魔抗", N => Math.round(N.stats.mr), String],
            ["移速", N => Math.round(N.stats.moveSpeed * 10) / 10, N => N.toFixed(1)]
        ],
        v = z("div", "sf-hud__st-stats");
    v.setAttribute("data-hud-hit", "");
    const _ = y.map(([N, , J]) => {
        const Z = z("b", "sf-num");
        return v.appendChild(z("span", null, N, Z)), Vn(Z, J)
    });
    i.push(M0(v, () => {
        const N = n.me.stats,
            J = ot => `${Math.round(ot*100)}%`,
            Z = [
                ["物攻", String(Math.round(N.ad))],
                ["法强", String(Math.round(N.ap))],
                ["护甲", String(Math.round(N.armor))],
                ["魔抗", String(Math.round(N.mr))],
                ["攻速", N.attackSpeed.toFixed(2)],
                ["移速", N.moveSpeed.toFixed(1)],
                ["冷却缩减", J(N.cdr)],
                ["吸血", J(N.lifesteal)],
                ["暴击", J(N.critChance)],
                ["暴击伤害", J(N.critDamage)],
                ["物穿", J(N.armorPen)],
                ["法穿", J(N.magicPen)],
                ["回血", `${N.hpRegen.toFixed(1)}/秒`],
                ["回蓝", `${N.manaRegen.toFixed(1)}/秒`],
                ["射程", N.attackRange.toFixed(1)],
                ["", ""]
            ];
        return `<div class="sf-tip__title"><span>${ks(z0(s))}</span><span class="sf-tip__meta">属性</span></div><div style="display:grid;grid-template-columns:auto auto auto auto;gap:1px 10px;margin-top:4px">${Z.map(([ot,j])=>`<span style="color:var(--sf-c-text-3)">${ot}</span><b class="sf-num" style="color:var(--sf-c-text);text-align:right">${j}</b>`).join("")}</div><div style="margin-top:5px;font-size:var(--sf-fs-xs);color:var(--sf-c-text-3)">冷却缩减上限 ${J(CG)}；吸血只对普攻生效。</div>`
    }));
    const k = z("div", "sf-hud__st-bars", v, u, x, p),
        M = z("div", "sf-hud__st-items"),
        S = [];
    for (let N = 0; N < n.me.items.length; N++) {
        const J = ro(null);
        J.setAttribute("data-hud-hit", ""), M.appendChild(J), S.push({
            el: J,
            id: null,
            off: null
        })
    }
    const b = z("span", "sf-hud__st-shop-gold sf-num", "0"),
        w = z("button", "sf-hud__st-shop", z("span", "sf-hud__st-shop-ico", _e(Vt("shop"))), b);
    w.type = "button", w.tabIndex = -1, w.dataset.sfSnd = "click", w.setAttribute("aria-label", "金币 / 打开商店"), w.addEventListener("click", () => n.actions.toggleShop());
    const T = Vn(b),
        E = z("div", "sf-hud__buffs"),
        A = new Map,
        C = [],
        R = z("div", "sf-hud__status", E, c, k, M, w);
    R.setAttribute("data-hud-hit", "");
    const I = br(u, "--p"),
        P = br(u, "--s"),
        F = br(x, "--p"),
        L = br(p, "--p", .005),
        B = Vn(f),
        G = Vn(h, N => `/ ${N}`),
        q = Vn(d, N => N > 0 ? `+${N}` : ""),
        et = vo(m),
        ct = Vn(o),
        rt = Vn(a),
        mt = is(R, "is-dead"),
        nt = is(u, "is-mid"),
        H = is(u, "is-low");
    let st = -1,
        tt = -1,
        it = -1,
        D = !1;

    function Q(N) {
        for (let J = 0; J < S.length; J++) {
            const Z = S[J],
                ot = N.items[J] ?? null;
            ot !== Z.id && (Z.id = ot, Z.off?.(), Z.off = null, Z.el.classList.toggle("sf-slot--empty", ot === null), Z.el.innerHTML = ot ? Po(ot) : "", ot ? (Z.el.setAttribute("aria-label", ln[ot].name), Z.off = M0(Z.el, () => fk(ln[ot])), D && uo(Z.el, "is-new")) : (Z.el.removeAttribute("aria-label"), Z.el.classList.remove("is-new")))
        }
        D = !0
    }

    function $(N) {
        const J = n.me.buffs.find(at => at.id === N),
            Z = T3[N],
            ot = J && Number.isFinite(J.timeLeft) ? `${J.timeLeft>=10?Math.ceil(J.timeLeft):J.timeLeft.toFixed(1)} 秒` : "持续",
            j = J && J.stacks > 1 ? ` ×${J.stacks}` : "";
        return `<div class="sf-tip__title"><span>${ks(Z.name)}${j}</span><span class="sf-tip__meta sf-num">${ot}</span></div><div>${J?ks(UB(J)):""}</div>`
    }

    function ut(N) {
        C.length = 0;
        for (const J of N.buffs) {
            let Z = !1;
            for (let ot = 0; ot < C.length; ot++)
                if (C[ot].id === J.id) {
                    J.timeLeft > C[ot].timeLeft && (C[ot] = J), Z = !0;
                    break
                } Z || C.push(J)
        }
        if (C.length > 1 && C.sort((J, Z) => (Q4.get(J.id) ?? 0) - (Q4.get(Z.id) ?? 0)), C.length > J4 && (C.length = J4), A.size > 0)
            for (const [J, Z] of A) {
                let ot = !1;
                for (const j of C) j.id === J && (ot = !0);
                ot || (Z.off(), Z.el.remove(), A.delete(J))
            }
        for (let J = 0; J < C.length; J++) {
            const Z = C[J];
            let ot = A.get(Z.id);
            if (!ot) {
                const j = T3[Z.id],
                    at = z("i", "sf-hud__buff-cd"),
                    Rt = z("b", "sf-hud__buff-n sf-num"),
                    kt = z("span", `sf-hud__buff is-${j.kind}`);
                kt.innerHTML = lH(Z.id), kt.append(at, Rt), kt.setAttribute("aria-label", j.name);
                const V = Z.id;
                ot = {
                    el: kt,
                    setT: br(kt, "--t", 1 / 90),
                    setN: vo(Rt),
                    off: M0(kt, () => $(V))
                }, A.set(Z.id, ot);
                const U = E.children[J] ?? null;
                E.insertBefore(kt, U)
            }
            ot.setT(Number.isFinite(Z.timeLeft) && Z.duration > 0 && Number.isFinite(Z.duration) ? Ef(Z.timeLeft / Z.duration) : 1), ot.setN(Z.stacks > 1 ? String(Z.stacks) : "")
        }
    }
    return {
        el: R,
        update(N) {
            const J = N.me,
                Z = J.stats,
                ot = Math.max(0, J.shield),
                j = Math.max(1, Z.maxHp, J.hp + ot),
                at = J.alive ? Math.max(0, J.hp) : 0;
            I(at / j), P(ot / j), B(Math.ceil(at)), G(Math.round(Z.maxHp)), q(Math.round(ot));
            const Rt = at / Math.max(1, Z.maxHp);
            H(Rt < .25), nt(Rt >= .25 && Rt < .5);
            const kt = Math.round(j);
            kt !== st && (st = kt, u.style.setProperty("--seg", `${(1e3/j*100).toFixed(3)}%`));
            const V = Math.round(Z.maxMana),
                U = Math.floor(Math.max(0, J.mana));
            F(V > 0 ? U / V : 0), (U !== tt || V !== it) && (tt = U, it = V, et(`${U} / ${V}`)), L(J.xpToNext > 0 ? Ef(J.xp / J.xpToNext) : 1), ct(J.level), T(Math.floor(J.gold)), mt(!J.alive), J.alive || rt(Math.ceil(J.respawnIn));
            for (let ht = 0; ht < y.length; ht++) _[ht](y[ht][1](J));
            Q(J), ut(J)
        },
        handleEvent(N, J) {
            N.type === "levelUp" && N.unitId === J.state.playerId && uo(o, "is-up")
        },
        dispose() {
            for (const N of i) N();
            for (const N of S) N.off?.();
            for (const N of A.values()) N.off();
            A.clear()
        }
    }
}
const PG = Jn(`
/* ── 比分牌：贴着屏幕上沿的倒梯形，左蓝右红，中间垂下一块计时牌 ── */
.sf-hud__score { position: absolute; left: 50%; top: 0; z-index: 3; transform: translateX(-50%); padding-top: var(--sf-safe-t); filter: drop-shadow(0 4u 10u rgba(2, 4, 12, 0.55)); }
.sf-hud__score-plate {
  position: relative; display: grid; grid-template-columns: 1fr auto 1fr; align-items: center; width: 356u; height: 40u; padding: 0 22u;
  clip-path: polygon(0 0, 100% 0, calc(100% - 16u) 100%, 16u 100%);
  background:
    linear-gradient(90deg, rgba(232, 199, 122, 0), rgba(255, 231, 173, 0.9) 22%, rgba(255, 231, 173, 0.25) 42%, rgba(255, 231, 173, 0.25) 58%, rgba(255, 231, 173, 0.9) 78%, rgba(232, 199, 122, 0)) left bottom / 100% 1.5px no-repeat,
    linear-gradient(90deg, rgba(34, 104, 214, 0.62), rgba(9, 15, 36, 0.94) 36%, rgba(9, 15, 36, 0.94) 64%, rgba(196, 44, 58, 0.62));
}
/* 击杀数靠近计时牌：蓝侧「队名 塔 击杀」靠右排，红侧镜像 */
.sf-hud__score-side { display: flex; align-items: center; justify-content: flex-end; gap: 9u; min-width: 0; }
.sf-hud__score-side.is-red { flex-direction: row-reverse; }
/* 两位数击杀也要放得下：数字列留足宽度，且不允许被压缩 */
.sf-hud__score-kills { flex: none; font-size: max(20px, 28u); font-weight: 800; line-height: 1; text-shadow: 0 1px 0 rgba(2, 4, 12, 0.9), 0 0 10u currentColor; min-width: 1.35em; text-align: center; }
.is-blue > .sf-hud__score-kills { color: #8cc6ff; }
.is-red > .sf-hud__score-kills { color: #ff8d8d; }
.sf-hud__score-kills.is-bump { animation: sf-hud-bump 0.5s var(--sf-ease-spring); }
.sf-hud__score-towers { display: inline-flex; align-items: center; gap: 3u; font-size: var(--sf-fs-xs); font-weight: 700; color: var(--sf-c-text-2); line-height: 1; }
.sf-hud__score-towers .sf-i { width: 1.25em; height: 1.25em; vertical-align: 0; }
.is-blue > .sf-hud__score-towers .sf-i { color: #6cb6ff; }
.is-red > .sf-hud__score-towers .sf-i { color: #ff7a7a; }
.sf-hud__score-team { font-size: var(--sf-fs-xs); font-weight: 700; letter-spacing: 0.1em; color: var(--sf-c-text-3); line-height: 1; }

.sf-hud__score-mid { position: relative; width: 98u; height: 40u; }
/* 计时牌比两翼多垂下一截：外层金边 + 内层深底，用两层同形裁切叠出描边 */
.sf-hud__clock { position: absolute; left: 50%; top: 0; width: 104u; height: 54u; margin-left: -52u; }
.sf-hud__clock::before, .sf-hud__clock::after { content: ''; position: absolute; clip-path: polygon(0 0, 100% 0, 100% 68%, 50% 100%, 0 68%); }
.sf-hud__clock::before { inset: 0; background: linear-gradient(180deg, rgba(255, 231, 173, 0.25), #f3cf85 70%, #fff4d6); }
.sf-hud__clock::after { inset: 0 1.5px 1.5px; background: linear-gradient(180deg, #0c1530, #16254f 60%, #1c2f60); }
.sf-hud__clock-in { position: absolute; inset: 0; z-index: 1; display: flex; flex-direction: column; align-items: center; padding-top: 5u; }
.sf-hud__time { font-size: max(15px, 19u); font-weight: 800; line-height: 1.1; color: var(--sf-c-gold-100); letter-spacing: 0.04em; }
.sf-hud__wave { display: inline-flex; align-items: center; gap: 3u; margin-top: 1u; font-size: max(10px, 10.5u); font-weight: 700; line-height: 1.2; color: var(--sf-c-cyan-300); }
.sf-hud__wave .sf-i { width: 1.05em; height: 1.05em; vertical-align: 0; }
.sf-hud__wave.is-soon { color: #fff4d6; animation: sf-hud-blink 0.5s steps(2, jump-none) infinite; }
@keyframes sf-hud-bump { 0% { transform: scale(1.7); filter: brightness(2); } 100% { transform: none; filter: none; } }
@keyframes sf-hud-blink { 50% { opacity: 0.45; } }

/* ── 右上角 ── */
.sf-hud__tr { position: absolute; right: var(--hud-r); top: var(--hud-t); z-index: 3; display: flex; align-items: center; gap: 6u; }
.sf-hud__kda { gap: 4u; }
.sf-hud__kda b { font-weight: 800; }
.sf-hud__kda .is-d { color: #ff8d8d; }
.sf-hud__kda .is-a { color: var(--sf-c-text-2); }
.sf-hud__kda i { font-style: normal; color: var(--sf-c-text-4); margin: 0 -1u; }
.sf-hud__kda-cs { display: inline-flex; align-items: center; gap: 4u; margin-left: 6u; padding-left: 8u; box-shadow: inset 1px 0 0 var(--sf-c-line-strong); color: var(--sf-c-text-2); }
.sf-hud__gold { color: var(--sf-c-gold-200); min-width: 76u; }
.sf-hud__gold.is-pop > b { animation: sf-hud-goldpop 0.45s var(--sf-ease-out); }
.sf-hud__gold > b { display: inline-block; font-weight: 800; transform-origin: left center; }
@keyframes sf-hud-goldpop { 0% { transform: scale(1.35); color: #fff; } 100% { transform: none; } }
.sf-hud__tr .sf-iconbtn { width: max(38px, 40u); height: max(38px, 40u); }
.sf-hud__tr .sf-hud__key { right: -4u; bottom: -8u; min-width: max(15px, 16u); height: max(14px, 15u); font-size: max(9px, 9.5u); }

/* 横屏逐级收紧：屏越窄，比分牌与右上角越挤（按两位数击杀、五位数金币的最坏情况留位置） */
/* ≤920px(主流手机横屏)：去掉队名与补兵 */
@media (orientation: landscape) and (max-width: 920px) {
  .sf-hud__score-plate { width: 300u; padding: 0 20u; }
  .sf-hud__score-team { display: none; }
  .sf-hud__kda-cs { display: none; }
  .sf-hud__gold { min-width: 0; }
  .sf-hud__tr { gap: 5u; }
}
/* ≤700px(小手机)：比分牌只留击杀与计时，右上角再压一压 */
@media (orientation: landscape) and (max-width: 700px) {
  .sf-hud__score-plate { width: 204u; padding: 0 14u; }
  .sf-hud__score-towers { display: none; }
  .sf-hud__kda > .sf-i { display: none; }
  .sf-hud__tr { gap: 4u; }
  .sf-hud__tr .sf-hud__chip { padding: 0 8u; }
}
/* ≤620px(568 宽一类的极小屏)：居中已经放不下，比分牌改为紧贴小地图右侧 */
@media (orientation: landscape) and (max-width: 620px) {
  .sf-hud { --hud-mini: 156u; }
  .sf-hud__score { left: calc(var(--hud-l) + var(--hud-mini) + 6u); transform: none; }
}
/* 竖屏：比分牌挪到小地图右侧，第二行放个人数据与按钮（宽度只有小地图右边那一截，数值牌用紧凑样式） */
@media (orientation: portrait) {
  .sf-hud__score { left: calc(var(--hud-l) + var(--hud-mini) + 8u); right: var(--hud-r); top: 0; transform: none; }
  .sf-hud__score-plate { width: auto; padding: 0 16u; }
  .sf-hud__score-team { display: none; }
  .sf-hud__tr { top: calc(var(--hud-t) + 56u); gap: 4u; }
  .sf-hud__tr .sf-hud__chip { height: max(27px, 31u); padding: 0 7u; gap: 4u; font-size: var(--sf-fs-xs); }
  .sf-hud__kda > .sf-i, .sf-hud__kda-cs { display: none; }
  .sf-hud__gold { min-width: 0; }
  .sf-hud__tr .sf-iconbtn { width: max(36px, 40u); height: max(36px, 40u); }
}
`);

function DG(n) {
    Zn("sf-hud-top", PG);
    const t = (q, et = "") => z("span", q, et),
        e = t("sf-hud__score-kills sf-num", "0"),
        s = t("sf-hud__score-kills sf-num", "0"),
        i = t("sf-num", "0"),
        a = t("sf-num", "0"),
        o = z("span", "sf-hud__score-towers", _e(Vt("tower")), i),
        r = z("span", "sf-hud__score-towers", _e(Vt("tower")), a);
    o.title = "我方已推掉的塔", r.title = "敌方已推掉的塔";
    const l = t("sf-hud__time sf-num", "00:00"),
        c = t("sf-num", ""),
        f = z("span", "sf-hud__wave", _e(Vt("hourglass")), c);
    f.title = "下一波小兵";
    const d = z("div", "sf-hud__score", z("div", "sf-hud__score-plate", z("div", "sf-hud__score-side is-blue", t("sf-hud__score-team", "蓝"), o, e), z("div", "sf-hud__score-mid"), z("div", "sf-hud__score-side is-red", t("sf-hud__score-team", "红"), r, s)), z("div", "sf-hud__clock", z("div", "sf-hud__clock-in", l, f))),
        h = z("b", "sf-num", "0"),
        u = z("b", "sf-num is-d", "0"),
        m = z("b", "sf-num is-a", "0"),
        x = z("b", "sf-num", "0"),
        p = z("div", "sf-hud__chip sf-hud__kda", _e(Vt("kill")), h, z("i", null, "/"), u, z("i", null, "/"), m, z("span", "sf-hud__kda-cs", _e(Vt("cs")), x));
    p.title = "击杀 / 阵亡 / 助攻 · 补兵";
    const g = z("b", "sf-num", "0"),
        y = z("div", "sf-hud__chip sf-hud__gold", _e(Vt("gold")), g);
    y.title = "金币";
    const v = T0({
        icon: Vt("scoreboard"),
        label: "战况",
        onClick: () => n.actions.toggleScoreboard()
    });
    v.appendChild(z("span", "sf-hud__key", "Tab"));
    const _ = T0({
        icon: Vt("pause"),
        label: "暂停 / 设置",
        onClick: () => n.actions.openSettings()
    });
    _.appendChild(z("span", "sf-hud__key", "Esc"));
    const k = z("div", "sf-hud__tr", p, y, v, _),
        M = Vn(e),
        S = Vn(s),
        b = Vn(i),
        w = Vn(a),
        T = Vn(l, gk),
        E = vo(c),
        A = Vn(h),
        C = Vn(u),
        R = Vn(m),
        I = Vn(x),
        P = Vn(g);
    let F = -1,
        L = -1,
        B = -1,
        G = !1;
    return {
        els: [d, k],
        update(q) {
            const et = q.state,
                ct = et.teams[q.team],
                rt = et.teams[q.team === 0 ? 1 : 0];
            M(ct.kills), S(rt.kills), ct.kills !== F && (F >= 0 && uo(e, "is-bump"), F = ct.kills), rt.kills !== L && (L >= 0 && uo(s, "is-bump"), L = rt.kills), b(ct.towersDestroyed), w(rt.towersDestroyed), T(Math.floor(et.time));
            const mt = Math.ceil(et.nextWaveIn);
            E(mt > 0 ? `${mt}秒` : "出兵");
            const nt = mt > 0 && mt <= 3;
            nt !== G && (G = nt, f.classList.toggle("is-soon", nt));
            const H = q.me;
            A(H.kills), C(H.deaths), R(H.assists), I(H.cs);
            const st = Math.floor(H.gold);
            P(st), st !== B && (B >= 0 && st - B >= 15 && uo(y, "is-pop"), B = st)
        }
    }
}
const zG = 2,
    NG = Jn(`
/* 对局结束：收起操作类部件，把画面留给终局演出与结算页 */
.sf-hud__skills, .sf-hud__joy, .sf-hud__shopbar, .sf-hud__status { transition: opacity 0.5s linear; }
.sf-hud.is-over .sf-hud__skills, .sf-hud.is-over .sf-hud__joy, .sf-hud.is-over .sf-hud__shopbar, .sf-hud.is-over .sf-hud__status { opacity: 0; pointer-events: none; }
.sf-hud.is-over .sf-hud__skills *, .sf-hud.is-over .sf-hud__shopbar *, .sf-hud.is-over .sf-hud__status * { pointer-events: none; }
/* 宿主关闭了输入(加载页还盖着 / 提示层开着)：控件与战场都不接指针，暂停对话框除外 */
.sf-hud.is-locked .sf-hud__field, .sf-hud.is-locked button, .sf-hud.is-locked [data-hud-hit] { pointer-events: none; }
.sf-hud.is-locked .sf-dialog-scrim, .sf-hud.is-locked .sf-dialog-scrim button { pointer-events: auto; }
`);

function Z2(n) {
    for (const t of n.heroes)
        if (t.id === n.playerId) return t;
    return n.heroes[0]
}

function FG(n, t, e, s = {}) {
    Hf(), N$(), c$(), Zn("sf-hud-index", NG);
    const i = s.input === "touch" || s.input === "kbm" ? s.input : null,
        a = z("div", "sf-root sf-hud");
    let o = null,
        r = !1;
    const l = {
            root: a,
            host: t,
            state: e,
            me: Z2(e),
            team: Z2(e).team,
            mode: E$(i),
            paused: !1,
            enabled: s.inputEnabled !== !1,
            now: performance.now() / 1e3,
            toast: (tt, it) => v.show(tt, it),
            inputBlocked: () => !l.enabled || !l.me.alive || l.paused || l.state.over,
            hero(tt) {
                for (const it of l.state.heroes)
                    if (it.id === tt) return it
            },
            unit(tt) {
                if (!(tt < 0)) {
                    for (const it of l.state.units)
                        if (it.id === tt) return it
                }
            },
            actions: null
        },
        c = z("div", "sf-hud__field"),
        f = hudMini(l),
        d = DG(l),
        h = fG(l),
        u = D$(),
        m = IG(l),
        x = p$(l),
        p = AG(l),
        g = bG(l),
        y = e$(l, {
            dimTarget: s.dimTarget ?? null,
            onDeathChange: s.onDeathChange
        }),
        v = i$(l),
        _ = a$(),
        k = o$(l),
        M = oG(l, {
            banner: u,
            minimap: f
        }),
        S = l$(l, M.replacesTips ? 0 : s.tipsSeconds ?? 8);

    function b(tt) {
        if (!(tt === l.mode && a.classList.contains(`sf-hud--${tt}`))) {
            l.mode = tt, a.classList.toggle("sf-hud--touch", tt === "touch"), a.classList.toggle("sf-hud--kbm", tt === "kbm");
            for (const it of A) it.onMode?.(tt)
        }
    }
    const w = {
        setShop(tt) {
            tt !== p.isOpen() && (tt && l.state.over || (zi(), tt && (g.setOpen(!1, !1), T.cancelAim()), p.setOpen(tt)))
        },
        toggleShop: () => w.setShop(!p.isOpen()),
        isShopOpen: () => p.isOpen(),
        setScoreboard(tt, it) {
            tt && it && p.setOpen(!1), g.setOpen(tt, it)
        },
        toggleScoreboard: () => w.setScoreboard(!g.isPinned(), !0),
        isScoreboardPinned: () => g.isPinned(),
        openSettings() {
            o || r || l.state.over || (zi(), T.reset(), l.paused = !0, t.setPaused(!0), o = ny(a, {
                mode: "match",
                get: () => ({
                    ...t.getSettings(),
                    autoBuy: l.me.autoBuy === !0
                }),
                update: tt => {
                    tt.autoBuy !== void 0 && !l.state.over && t.command({
                        type: "autoBuy",
                        enabled: tt.autoBuy
                    }), t.updateSettings(tt)
                },
                autoBuyNote: () => t.getSettings().autoBuy && l.me.autoBuy !== !0 && !l.state.over ? "卖了推荐装，本局已关闭。点一下重新打开。" : null,
                audio: t.audio,
                onReplayTutorial: () => M.restartGuide(),
                onQuit: () => t.quit(),
                onClose: () => {
                    o = null, l.paused = !1, r || t.setPaused(!1)
                }
            }))
        },
        buy(tt) {
            if (l.state.over) return !1;
            const it = M1(l.me, tt);
            return it.ok ? (t.command({
                type: "buy",
                itemId: tt
            }), t.audio.ui("buy"), l.toast(`已购买 ${ln[tt].name}`, "good"), !0) : (t.audio.ui("error"), l.toast(Rk[it.block], "warn"), !1)
        },
        sell(tt) {
            const it = l.me.items[tt];
            !it || l.state.over || (t.command({
                type: "sell",
                index: tt
            }), t.audio.ui("confirm"), l.toast(`已出售 ${ln[it].name}，返还 ${Ek(it)} 金币`, "info"))
        }
    };
    l.actions = w;
    const T = A$(l, {
        field: c,
        skills: x,
        forced: i,
        setMode: b
    });
    a.append(...y.els.slice(0, 2), c, T.joystick, f.el, ...p.els.slice(0, 1), ...d.els, h.el, k.el, m.el, x.el, u.el, ...M.els, _.el, S.el, v.el, y.els[2], g.el, p.els[1]);
    const E = [
            ["minimap", f],
            ["topbar", d],
            ["feed", h],
            ["banner", u],
            ["coach", M],
            ["status", m],
            ["skills", x],
            ["shop", p],
            ["scoreboard", g],
            ["death", y],
            ["toasts", v],
            ["channel", _],
            ["fps", k],
            ["tips", S],
            ["input", T]
        ],
        A = E.map(tt => tt[1]),
        C = A.filter(tt => tt.update),
        R = A.filter(tt => tt.handleEvent),
        I = A.filter(tt => tt.afterEvents);
    let P = !1;
    const F = new Map,
        L = tt => {
            let it = F.get(tt);
            return it || F.set(tt, it = {
                calls: 0,
                total: 0,
                max: 0,
                slow: 0,
                evBatches: 0,
                evTotal: 0,
                evMax: 0,
                evCur: 0
            }), it
        };

    function B(tt) {
        for (let it = 0; it < C.length; it++) {
            const D = C[it],
                Q = performance.now();
            D.update(l, tt);
            const $ = performance.now() - Q,
                ut = L(D);
            ut.calls++, ut.total += $, $ > ut.max && (ut.max = $), $ > zG && ut.slow++
        }
    }

    function G(tt) {
        for (let it = 0; it < R.length; it++) {
            const D = R[it],
                Q = performance.now();
            for (let $ = 0; $ < tt.length; $++) D.handleEvent(tt[$], l);
            L(D).evCur += performance.now() - Q
        }
        for (let it = 0; it < I.length; it++) {
            const D = I[it],
                Q = performance.now();
            D.afterEvents(l), L(D).evCur += performance.now() - Q
        }
        for (const it of F.values()) it.evCur <= 0 || (it.evBatches++, it.evTotal += it.evCur, it.evCur > it.evMax && (it.evMax = it.evCur), it.evCur = 0)
    }
    b(l.mode), a.classList.toggle("is-locked", !l.enabled), n.appendChild(a);
    const q = qx(a, t.audio),
        et = () => {
            document.hidden && s.autoPause !== !1 && !l.state.over && w.openSettings()
        };
    document.addEventListener("visibilitychange", et);
    const ct = .4;
    let rt = -1 / 0,
        mt = "";

    function nt(tt) {
        if (!t.setOverlayAvoid || tt - rt < ct) return;
        rt = tt;
        const it = [],
            D = $ => {
                if (!$) return;
                const ut = $.getBoundingClientRect();
                ut.width < 2 || ut.height < 2 || it.push({
                    left: Math.round(ut.left),
                    top: Math.round(ut.top),
                    right: Math.round(ut.right),
                    bottom: Math.round(ut.bottom)
                })
            };
        for (const $ of d.els) D($);
        if (D(f.el), u.isShowing()) D(u.el.firstElementChild);
        else
            for (const $ of Array.from(M.els[M.els.length - 1].children)) D($);
        let Q = "";
        for (const $ of it) Q += `${$.left},${$.top},${$.right},${$.bottom};`;
        Q !== mt && (mt = Q, t.setOverlayAvoid(it))
    }
    let H = !1;

    function st(tt) {
        l.state = tt, l.me = Z2(tt)
    }
    return {
        el: a,
        update(tt, it) {
            if (!r) {
                if (st(tt), l.now = performance.now() / 1e3, tt.over !== H && (H = tt.over, a.classList.toggle("is-over", H), H && (p.setOpen(!1), g.setOpen(!1, !1), T.reset())), P) B(it);
                else
                    for (let D = 0; D < C.length; D++) C[D].update(l, it);
                nt(l.now)
            }
        },
        handleEvents(tt, it) {
            if (!(r || tt.length === 0)) {
                if (st(it), l.now = performance.now() / 1e3, P) {
                    G(tt);
                    return
                }
                for (let D = 0; D < tt.length; D++) {
                    const Q = tt[D];
                    for (let $ = 0; $ < R.length; $++) R[$].handleEvent(Q, l)
                }
                for (let D = 0; D < I.length; D++) I[D].afterEvents(l)
            }
        },
        dispose() {
            if (!r) {
                r = !0, document.removeEventListener("visibilitychange", et), o?.close();
                for (const tt of A) tt.dispose?.();
                q(), zi(), t.setAim(null), t.setCameraPeek(null), t.setOverlayAvoid?.(null), a.remove()
            }
        },
        setShopOpen: tt => w.setShop(tt),
        setScoreboardOpen: tt => w.setScoreboard(tt, !0),
        openSettings: () => w.openSettings(),
        announce(tt, it, D, Q) {
            u.demo({
                type: "announce",
                key: tt,
                team: it,
                unitId: D,
                victimId: Q
            }, l)
        },
        getInputMode: () => l.mode,
        setInputEnabled(tt) {
            tt === l.enabled || r || (l.enabled = tt, a.classList.toggle("is-locked", !tt), tt || (zi(), T.reset()))
        },
        setProfiling(tt) {
            P = tt, tt && F.clear()
        },
        coach: {
            restartGuide: () => M.restartGuide(),
            debug: () => M.debug()
        },
        getProfile() {
            const tt = [];
            for (const [it, D] of E) {
                const Q = F.get(D);
                Q && tt.push({
                    part: it,
                    calls: Q.calls,
                    avg: Q.calls > 0 ? Q.total / Q.calls : 0,
                    max: Q.max,
                    slow: Q.slow,
                    evBatches: Q.evBatches,
                    evAvg: Q.evBatches > 0 ? Q.evTotal / Q.evBatches : 0,
                    evMax: Q.evMax
                })
            }
            return tt.sort((it, D) => D.max - it.max)
        }
    }
}
