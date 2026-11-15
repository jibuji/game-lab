// GENERATED FILE — mechanical port of result screen: score scale P4/mk/YH + scoring KH + CSS ZH + cells D4/ll + result QH (bundle 63091-63380).
// Source: recon/original/bundle.pretty.js lines 63091-63380
// (regenerate with: node tools/gen-hud.mjs). Minified identifiers are kept
// verbatim so the bundle text stays diffable; behavior parity is the goal.
// @ts-nocheck
import { items as ln } from "../../data";
import { Hf, Jn, M0, Sf, Xx, Zn, _e, po, qx, ro, z, za, zi } from "./uiKit";
import { Po, Qx, Vt, Zh, kl, rk } from "./icons";
import { Kx } from "./menuBackdrop";
import { uk } from "./menuSelect";

export { P4 };
export { mk };
export { YH };
export { KH };
export { ZH };
export { D4 };
export { ll };
export { QH };

const P4 = 3,
    mk = 16;

function YH(n) {
    const t = (n - P4) / (mk - P4) * 10;
    return Math.max(0, Math.min(10, t)).toFixed(1)
}

function KH(n) {
    const t = new Map,
        e = Math.max(1, (n.endTime ?? n.time) / 60);
    for (const s of [0, 1]) {
        const i = n.heroes.filter(f => f.team === s),
            a = f => Math.max(1, i.reduce((d, h) => d + f(h), 0)),
            o = a(f => f.kills),
            r = a(f => f.dmgDealt),
            l = a(f => f.dmgTaken),
            c = a(f => f.dmgTower);
        for (const f of i) {
            const d = (f.kills + f.assists * .6) / Math.max(1, f.deaths),
                h = Math.min(1, (f.kills + f.assists) / o),
                u = 3 + Math.min(4, d * .8) + h * 2.5 + f.dmgDealt / r * 6 + f.dmgTaken / l * 3 + f.dmgTower / c * 2.5 + Math.min(1, f.cs / (e * 6)) + (n.winner === s ? 1 : 0);
            t.set(f.id, {
                score: Math.max(0, Math.min(mk, u)),
                participation: h
            })
        }
    }
    return t
}
const ZH = Jn(`
.sf-result { display: grid; grid-template-rows: auto minmax(0, 1fr) auto; gap: 10u; padding: max(10u, var(--sf-safe-t)) max(28u, var(--sf-safe-r)) max(14u, var(--sf-safe-b)) max(28u, var(--sf-safe-l)); background: rgba(3, 6, 16, 0.35); --tone: var(--sf-c-gold-200); --tone-rgb: 255, 214, 130; }
.sf-result--lose { --tone: #9fb0d0; --tone-rgb: 150, 170, 215; }

/* ── 标题横幅 ── */
.sf-result__banner { position: relative; display: flex; flex-direction: column; align-items: center; gap: 2u; padding-top: 2u; isolation: isolate; }
.sf-result__rays { --r: max(190px, 380u); position: absolute; left: calc(50% - var(--r)); top: calc(46% - var(--r)); width: calc(var(--r) * 2); height: calc(var(--r) * 2); z-index: -1; border-radius: 50%; pointer-events: none;
  background: repeating-conic-gradient(from 0deg, rgba(var(--tone-rgb), 0.2) 0deg 5deg, rgba(var(--tone-rgb), 0) 5deg 15deg);
  -webkit-mask-image: radial-gradient(circle, #000 0, rgba(0, 0, 0, 0.5) 22%, transparent 62%); mask-image: radial-gradient(circle, #000 0, rgba(0, 0, 0, 0.5) 22%, transparent 62%);
  animation: sf-spin 60s linear infinite; }
.sf-result--lose .sf-result__rays { display: none; }
.sf-result__titlewrap { position: relative; }
.sf-result__title { position: relative; margin: 0; font-weight: 900; font-size: max(44px, 84u); line-height: 1.08; letter-spacing: 0.34em; margin-right: -0.34em; white-space: nowrap; }
.sf-result--win .sf-result__title { filter: drop-shadow(0 max(1px, 2u) 0 #6b4614) drop-shadow(0 max(2px, 5u) 0 rgba(24, 12, 0, 0.75)) drop-shadow(0 0 34u rgba(255, 200, 110, 0.6)); animation: sf-result-win 0.9s var(--sf-ease-out) both; }
.sf-result--lose .sf-result__title { background-image: linear-gradient(180deg, #e3ebfb 0%, #9fb0d0 38%, #56648a 56%, #3a4566 62%, #8a6470 84%, #c98a92 100%); filter: drop-shadow(0 max(1px, 2u) 0 #10162c) drop-shadow(0 max(2px, 5u) 0 rgba(0, 0, 0, 0.7)) drop-shadow(0 0 26u rgba(182, 60, 70, 0.35)); animation: sf-result-lose 1.1s var(--sf-ease-out) both; }
@keyframes sf-result-win { 0% { opacity: 0; transform: scale(2.4); filter: brightness(3); } 55% { opacity: 1; transform: scale(0.96); } 100% { opacity: 1; transform: none; } }
@keyframes sf-result-lose { 0% { opacity: 0; transform: translateY(-40u) rotate(-2deg); } 55% { opacity: 1; transform: translateY(4u) rotate(0.6deg); } 100% { opacity: 1; transform: none; } }
.sf-result__wing { position: absolute; top: 50%; width: max(60px, 190u); height: 2px; background: linear-gradient(90deg, rgba(var(--tone-rgb), 0), var(--tone)); animation: sf-fade-in 0.8s 0.5s linear both; }
.sf-result__wing::after { content: ''; position: absolute; right: -4u; top: 50%; width: 8u; height: 8u; margin-top: -4u; transform: rotate(45deg); background: var(--tone); box-shadow: 0 0 10u var(--tone); }
.sf-result__wing--l { right: calc(100% + 26u); }
.sf-result__wing--r { left: calc(100% + 26u - 0.34em); transform: scaleX(-1); }
.sf-result__sub { display: none; margin: 0; font-size: var(--sf-fs-sm); letter-spacing: 0.4em; margin-right: -0.4em; color: var(--sf-c-text-2); text-shadow: 0 1px 4px rgba(0, 0, 0, 0.9); animation: sf-rise-in 0.6s 0.45s var(--sf-ease-out) both; }
.sf-result__summary { display: flex; align-items: center; gap: 18u; margin-top: 2u; animation: sf-rise-in 0.6s 0.55s var(--sf-ease-out) both; }
.sf-result__vs { display: flex; align-items: center; gap: 12u; font-size: max(20px, 30u); font-weight: 800; line-height: 1; }
.sf-result__vs b { font-family: var(--sf-font-num); }
.sf-result__vs .is-blue { color: var(--sf-c-blue); text-shadow: 0 0 12u rgba(77, 163, 255, 0.6); }
.sf-result__vs .is-red { color: var(--sf-c-red); text-shadow: 0 0 12u rgba(255, 93, 93, 0.6); }
.sf-result__vs .sf-i { width: 0.8em; height: 0.8em; color: var(--sf-c-text-3); }
.sf-result__vs small { font-weight: 600; font-size: var(--sf-fs-xs); letter-spacing: 0.14em; color: var(--sf-c-text-3); }
.sf-result__chip { display: inline-flex; align-items: center; gap: 6u; font-size: var(--sf-fs-sm); letter-spacing: 0.08em; color: var(--sf-c-text-2); white-space: nowrap; }
.sf-result__chip .sf-i { color: var(--sf-c-gold-300); }
.sf-result__chip b { font-family: var(--sf-font-num); font-size: var(--sf-fs-md); color: var(--sf-c-text); }

/* ── 战绩表 ── */
.sf-result__board { display: flex; flex-direction: column; min-height: 0; animation: sf-rise-in 0.6s 0.65s var(--sf-ease-out) both; }
.sf-result__scroll { flex: 1; min-height: 0; padding: 6u 12u 8u; }
.sf-rt { --cols: minmax(0, 1.7fr) 100u 52u 74u minmax(0, 1.05fr) minmax(0, 0.9fr) 70u auto 62u; display: flex; flex-direction: column; gap: 3u; min-width: 0; }
.sf-rt__head, .sf-rt__row { display: grid; grid-template-columns: var(--cols); align-items: center; column-gap: 10u; padding: 0 10u; }
.sf-rt__head { position: sticky; top: 0; z-index: 2; height: max(22px, 24u); font-size: var(--sf-fs-xs); letter-spacing: 0.12em; color: var(--sf-c-text-3); background: linear-gradient(180deg, #0d1736 70%, rgba(13, 23, 54, 0)); }
.sf-rt__head > span { white-space: nowrap; }
.sf-rt__c { text-align: center; }
.sf-rt__items-h { width: calc(max(24px, 29u) * 6 + max(3px, 4u) * 5); text-align: center; }
.sf-rt__h-short { display: none; }
.sf-rt__team { display: flex; align-items: center; gap: 14u; height: max(22px, 26u); padding: 0 10u; margin-top: 4u; border-radius: 5u; font-size: var(--sf-fs-xs); letter-spacing: 0.1em; color: var(--sf-c-text-2); background: linear-gradient(90deg, rgba(var(--team-rgb), 0.3), rgba(var(--team-rgb), 0.04) 70%); box-shadow: inset max(3px, 3u) 0 0 rgb(var(--team-rgb)); }
.sf-rt__team:first-of-type { margin-top: 0; }
.sf-rt__team b { font-weight: 800; font-size: var(--sf-fs-sm); letter-spacing: 0.2em; color: rgb(var(--team-rgb)); }
.sf-rt__team span { display: inline-flex; align-items: center; gap: 4u; white-space: nowrap; }
.sf-rt__team .sf-num { font-size: var(--sf-fs-sm); color: var(--sf-c-text); }
.sf-rt__team .sf-badge { margin-left: auto; }
.sf-rt__row { position: relative; min-height: max(34px, 37u); border-radius: 6u; background: rgba(20, 34, 72, 0.4); box-shadow: inset 0 0 0 1px rgba(150, 178, 235, 0.08); font-size: var(--sf-fs-sm); animation: sf-rise-in 0.4s var(--sf-ease-out) both; }
.sf-rt__row.is-me { background: linear-gradient(90deg, rgba(183, 243, 107, 0.2), rgba(183, 243, 107, 0.05) 60%, rgba(20, 34, 72, 0.4)); box-shadow: inset 0 0 0 1px rgba(183, 243, 107, 0.5), inset max(3px, 3u) 0 0 var(--sf-c-me); }
.sf-rt__row.is-mvp:not(.is-me) { background: linear-gradient(90deg, rgba(255, 214, 130, 0.16), rgba(20, 34, 72, 0.4) 55%); box-shadow: inset 0 0 0 1px rgba(255, 214, 130, 0.38); }
.sf-rt__hero { display: flex; align-items: center; gap: 9u; min-width: 0; }
.sf-rt__pic-wrap { position: relative; flex: none; }
.sf-rt__pic { width: max(28px, 31u); height: max(28px, 31u); border-radius: 6u; box-shadow: 0 0 0 1px rgba(8, 13, 31, 0.9), 0 0 0 max(1.5px, 2u) rgba(var(--team-rgb), 0.8); }
.sf-rt__lv { position: absolute; right: -5u; bottom: -4u; min-width: max(15px, 17u); height: max(15px, 17u); padding: 0 3u; display: grid; place-items: center; border-radius: 99px; font-family: var(--sf-font-num); font-weight: 700; font-size: max(10px, 11u); line-height: 1; color: var(--sf-c-gold-100); background: #0a1128; box-shadow: 0 0 0 1px var(--sf-c-gold-500); }
.sf-rt__name { flex: none; font-weight: 700; font-size: var(--sf-fs-md); letter-spacing: 0.08em; color: var(--sf-c-text); white-space: nowrap; }
.sf-rt__badges { display: flex; align-items: center; gap: 4u; min-width: 0; overflow: hidden; }
.sf-rt__cell { display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 2u; min-width: 0; text-align: center; }
.sf-rt__lab { display: none; font-size: var(--sf-fs-xs); color: var(--sf-c-text-3); letter-spacing: 0.06em; }
.sf-rt__val { font-family: var(--sf-font-num); font-variant-numeric: tabular-nums; font-size: var(--sf-fs-md); color: var(--sf-c-text); white-space: nowrap; }
.sf-rt__kda { letter-spacing: 0.04em; }
.sf-rt__kda i { font-style: normal; color: var(--sf-c-text-4); margin: 0 0.18em; }
.sf-rt__kda .is-d { color: #ff9a9a; }
.sf-rt__kda .is-a { color: var(--sf-c-text-2); }
.sf-rt__gold { color: var(--sf-c-gold-200); }
.sf-rt__bar { width: 100%; max-width: 110u; height: max(3px, 4u); border-radius: 99px; background: rgba(4, 8, 22, 0.7); overflow: hidden; }
.sf-rt__bar i { display: block; height: 100%; width: calc(var(--v) * 100%); border-radius: inherit; background: rgb(var(--team-rgb)); transform-origin: 0 50%; animation: sf-bar-grow 0.9s 0.9s var(--sf-ease-out) both; }
.sf-rt__bar--taken i { background: #9fb0d0; }
@keyframes sf-bar-grow { from { transform: scaleX(0); } to { transform: none; } }
.sf-rt__items { display: flex; gap: max(3px, 4u); }
.sf-rt__items .sf-slot { --sf-slot: max(24px, 29u); border-radius: 5u; box-shadow: 0 0 0 1px rgba(150, 178, 235, 0.3); }
.sf-rt__items .sf-slot--empty { box-shadow: inset 0 0 0 1px rgba(150, 178, 235, 0.16); }
.sf-rt__score .sf-rt__val { font-weight: 700; font-size: var(--sf-fs-lg); color: var(--sf-c-text); }
.sf-rt__row.is-mvp .sf-rt__score .sf-rt__val { color: var(--sf-c-gold-200); text-shadow: 0 0 10u rgba(255, 214, 130, 0.6); }

.sf-result__actions { display: flex; justify-content: center; gap: 16u; animation: sf-rise-in 0.6s 0.8s var(--sf-ease-out) both; }
.sf-result__actions .sf-btn { min-width: max(150px, 220u); }
.sf-result-root.is-closing { animation: sf-fade-out 0.35s linear both; pointer-events: none; }

/* ── 矮屏（横屏手机）：横幅压成一行 ── */
@media (max-height: 520px) and (orientation: landscape) {
  .sf-result { gap: 6u; padding-top: max(4u, var(--sf-safe-t)); padding-bottom: max(8u, var(--sf-safe-b)); }
  .sf-result__banner { flex-direction: row; justify-content: center; gap: 22u; }
  .sf-result__title { font-size: max(34px, 52u); }
  .sf-result__wing { display: none; }
  .sf-rt__h-full { display: none; }
  .sf-rt__h-short { display: inline; }
  .sf-result__summary { margin-top: 0; }
  .sf-result__rays { top: calc(50% - var(--r)); }
  .sf-rt { --cols: minmax(0, 1.5fr) 92u 46u 66u minmax(0, 1fr) minmax(0, 0.85fr) 62u auto 54u; }
  .sf-rt__head, .sf-rt__row { column-gap: 7u; padding: 0 8u; }
  .sf-result__actions .sf-btn { --sf-btn-h: max(40px, 46u); }
  /* 英雄列窄：只留名字(职业看头像)，把地方让给「你 / MVP」徽标 */
  .sf-rt__name .sf-heroname__role { display: none; }
}

/* ── 小横屏（如 667×375）：去掉补兵与推塔两列，保持一行一人 ── */
@media (orientation: landscape) and (max-width: 780px) {
  .sf-rt { --cols: minmax(0, 1.5fr) 84u minmax(0, 0.8fr) minmax(0, 1fr) minmax(0, 0.9fr) auto 50u; }
  .sf-rt__cell[data-c='cs'], .sf-rt__cell[data-c='tower'], .sf-rt__head > [data-c='cs'], .sf-rt__head > [data-c='tower'] { display: none; }
  .sf-rt__items { gap: 2px; }
  .sf-rt__items .sf-slot { --sf-slot: 22px; }
  .sf-rt__items-h { width: 142px; }
  .sf-rt__badges .sf-badge { padding: 0 4u; }
  .sf-result__chip:last-child { display: none; }
}

/* ── 竖屏：每位英雄一张卡片 ── */
@media (orientation: portrait) {
  .sf-result { padding-left: max(10u, var(--sf-safe-l)); padding-right: max(10u, var(--sf-safe-r)); }
  .sf-result__sub { display: block; }
  .sf-result__summary { flex-wrap: wrap; justify-content: center; gap: 6u 16u; margin-top: 6u; }
  .sf-result__wing { display: none; }
  .sf-result__scroll { padding: 8u; }
  .sf-rt { gap: 6u; }
  .sf-rt__head { display: none; }
  .sf-rt__row { grid-template-columns: repeat(3, minmax(0, 1fr)); grid-template-areas: 'hero hero score' 'kda cs gold' 'dmg taken tower' 'items items items'; row-gap: 7u; padding: 9u 10u; }
  .sf-rt__hero { grid-area: hero; }
  .sf-rt__score { grid-area: score; align-items: flex-end; }
  .sf-rt__cell[data-c='kda'] { grid-area: kda; }
  .sf-rt__cell[data-c='cs'] { grid-area: cs; }
  .sf-rt__cell[data-c='gold'] { grid-area: gold; }
  .sf-rt__cell[data-c='dmg'] { grid-area: dmg; }
  .sf-rt__cell[data-c='taken'] { grid-area: taken; }
  .sf-rt__cell[data-c='tower'] { grid-area: tower; }
  .sf-rt__items { grid-area: items; justify-content: flex-start; }
  .sf-rt__items .sf-slot { --sf-slot: max(30px, 36u); }
  .sf-rt__lab { display: block; }
  .sf-rt__cell { flex-direction: row; justify-content: flex-start; gap: 6u; flex-wrap: wrap; }
  .sf-rt__score { flex-direction: row; justify-content: flex-end; }
  .sf-rt__bar { flex-basis: 100%; max-width: none; }
  .sf-result__actions { gap: 10u; }
  .sf-result__actions .sf-btn { flex: 1; min-width: 0; padding: 0 10u; }
}
`);

function D4(n, t) {
    const e = z("span", "sf-rt__c", n);
    return e.dataset.c = t, e
}

function ll(n, t, e, s, i) {
    const a = z("span", "sf-rt__cell", z("span", "sf-rt__lab", t), z("span", `sf-rt__val${i?` ${i}`:""}`, e), s);
    return a.dataset.c = n, a
}

function QH(n, t, e, s = {}) {
    if (s.signal?.aborted) return new Promise(() => {});
    Hf(), Zn("sf-menu-result", ZH);
    const i = t.heroes.find(E => E.isPlayer) ?? t.heroes[0],
        a = i ? i.team : 0,
        o = t.winner ?? (t.teams[0].kills >= t.teams[1].kills ? 0 : 1),
        r = o === a,
        l = KH({
            ...t,
            winner: o
        }),
        c = [],
        f = E => {
            let A = -1,
                C = -1;
            for (const R of t.heroes) {
                const I = l.get(R.id)?.score ?? 0;
                R.team === E && I > C && (C = I, A = R.id)
            }
            return A
        },
        d = f(o),
        h = f(o === 0 ? 1 : 0),
        u = Math.max(1, ...t.heroes.map(E => E.dmgDealt)),
        m = Math.max(1, ...t.heroes.map(E => E.dmgTaken)),
        x = z("h1", "sf-result__title sf-metal", r ? "胜利" : "失败"),
        p = z("div", "sf-result__titlewrap", z("i", "sf-result__wing sf-result__wing--l"), x, z("i", "sf-result__wing sf-result__wing--r")),
        g = t.teams[0],
        y = t.teams[1],
        v = z("header", "sf-result__banner", z("div", "sf-result__rays"), p, z("p", "sf-result__sub", r ? "敌方水晶已被摧毁" : "我方水晶被摧毁"), z("div", "sf-result__summary", z("span", "sf-result__vs", z("small", null, "蓝方"), z("b", "is-blue", String(g.kills)), _e(Vt("kill")), z("b", "is-red", String(y.kills)), z("small", null, "红方")), z("span", "sf-result__chip", _e(Vt("clock")), "时长", z("b", null, rk(t.endTime ?? t.time))), z("span", "sf-result__chip", _e(Vt("tower")), "推塔", z("b", null, `${g.towersDestroyed} : ${y.towersDestroyed}`)))),
        _ = z("div", "sf-rt", z("div", "sf-rt__head", z("span", null, "英雄"), z("span", "sf-rt__c", z("span", "sf-rt__h-full", "击杀 / 阵亡 / 助攻"), z("span", "sf-rt__h-short", "战绩")), D4("补兵", "cs"), z("span", "sf-rt__c", "经济"), z("span", "sf-rt__c", "对英雄伤害"), z("span", "sf-rt__c", "承受伤害"), D4("推塔伤害", "tower"), z("span", "sf-rt__items-h", "装备"), z("span", "sf-rt__c", "评分")));
    let k = 0;
    for (const E of [a, a === 0 ? 1 : 0]) {
        const A = t.teams[E],
            C = t.heroes.filter(F => F.team === E),
            R = E === 0 ? "77, 163, 255" : "255, 93, 93",
            I = A.gold > 0 ? A.gold : C.reduce((F, L) => F + L.goldEarned, 0),
            P = z("div", "sf-rt__team", z("b", null, E === 0 ? "蓝色方" : "红色方"), z("span", null, E === a ? "我方" : "敌方"), z("span", null, _e(Vt("kill")), z("span", "sf-num", String(A.kills))), z("span", null, _e(Vt("tower")), z("span", "sf-num", String(A.towersDestroyed))), z("span", null, _e(Vt("gold")), z("span", "sf-num", kl(I))), za(E === o ? "胜利" : "失败", E === o ? "solid" : "mute"));
        P.style.setProperty("--team-rgb", R), _.appendChild(P);
        for (const F of C) {
            const L = l.get(F.id)?.score ?? 0,
                B = F.id === d,
                G = F.id === h,
                q = z("span", "sf-rt__badges", F.isPlayer ? za("你", "me") : null, B ? za("MVP", "solid", Vt("crown")) : null, G ? za("败方最佳", "mute") : null),
                et = z("span", "sf-rt__hero", z("span", "sf-rt__pic-wrap", Zh(e, F.heroId, "sf-rt__pic"), z("span", "sf-rt__lv", String(F.level))), Qx(F.heroId, "sf-rt__name"), q),
                ct = ll("kda", "战绩", "");
            ct.querySelector(".sf-rt__val").innerHTML = `<span class="sf-rt__kda">${F.kills}<i>/</i><span class="is-d">${F.deaths}</span><i>/</i><span class="is-a">${F.assists}</span></span>`;
            const rt = (st, tt) => {
                    const it = z("span", `sf-rt__bar ${tt}`, z("i"));
                    return it.style.setProperty("--v", String(Math.max(.02, Math.min(1, st)))), it
                },
                mt = z("span", "sf-rt__items");
            for (let st = 0; st < 6; st++) {
                const tt = F.items[st] ?? null,
                    it = ro(tt ? Po(tt) : null, tt ? {
                        label: ln[tt].name
                    } : {});
                if (tt) {
                    const D = ln[tt];
                    it.tabIndex = 0, c.push(M0(it, () => uk(D)))
                }
                mt.appendChild(it)
            }
            const nt = ll("score", "评分", YH(L));
            nt.classList.add("sf-rt__score");
            const H = z("div", `sf-rt__row${F.isPlayer?" is-me":""}${B?" is-mvp":""}`, et, ct, ll("cs", "补兵", String(F.cs)), ll("gold", "经济", kl(F.goldEarned), null, "sf-rt__gold"), ll("dmg", "伤害", kl(F.dmgDealt), rt(F.dmgDealt / u, "sf-rt__bar--dealt")), ll("taken", "承伤", kl(F.dmgTaken), rt(F.dmgTaken / m, "sf-rt__bar--taken")), ll("tower", "推塔", kl(F.dmgTower)), mt, nt);
            H.style.setProperty("--team-rgb", R), H.style.animationDelay = `${.7+k*.04}s`, k++, _.appendChild(H)
        }
    }
    const M = z("section", "sf-result__board sf-panel", z("div", "sf-result__scroll sf-scroll", _)),
        S = z("div", `sf-screen sf-result sf-result--${r?"win":"lose"}`, v, M),
        b = z("div", "sf-root sf-result-root", S),
        w = Kx(b, r ? "victory" : "defeat"),
        T = qx(b, e.audio);
    return new Promise(E => {
        let A = !1,
            C = 0;
        const R = () => {
                s.signal?.removeEventListener("abort", I), window.clearTimeout(C), window.removeEventListener("keydown", F);
                for (const L of c.splice(0)) L();
                T(), w.dispose(), b.remove()
            },
            I = () => {
                A = !0, zi(), R()
            };
        s.signal?.addEventListener("abort", I);
        const P = L => {
                if (!A) {
                    A = !0, window.removeEventListener("keydown", F), zi();
                    for (const B of c.splice(0)) B();
                    b.classList.add("is-closing"), C = window.setTimeout(() => {
                        R(), E(L)
                    }, 350)
                }
            },
            F = L => {
                Sf() || L.repeat || L.key === "Enter" && Xx(b) || (L.key === "Enter" ? (L.preventDefault(), e.audio.ui("confirm"), P("again")) : L.key === "Escape" && (L.preventDefault(), e.audio.ui("back"), P("menu")))
            };
        S.appendChild(z("footer", "sf-result__actions", po({
            label: "返回主菜单",
            icon: Vt("home"),
            sound: "back",
            onClick: () => P("menu")
        }), po({
            label: "再来一局",
            icon: Vt("again"),
            variant: "primary",
            pulse: !0,
            sound: "confirm",
            onClick: () => P("again")
        }))), window.addEventListener("keydown", F), n.appendChild(b), e.audio.setMusic(r ? "victory" : "defeat")
    })
}
