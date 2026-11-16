// GENERATED FILE — mechanical port of bound setters D2/Ef/vo/Vn/br/is/uo + clock gk + portrait cache JH + face helpers Dl/Na/Rl + overlays CSS t$ + death e$ + toasts i$ + channel a$ + fps o$ + tips l$ + ripple z2 + skills CSS f$ + skill buttons p$ + aim solver Cd/m$/U4/C3/bk/g$/x$ + input CSS y$ + pointer helpers T$/E$ + input A$ + banner CSS R$ + banner D$ + hud base CSS z$/N$ + garrow CSS F$ (bundle 63381-65224).
// Source: recon/original/bundle.pretty.js lines 63381-65224
// (regenerate with: node tools/gen-hud.mjs). Minified identifiers are kept
// verbatim so the bundle text stays diffable; behavior parity is the goal.
// @ts-nocheck
import { heroes as Se, monsters as rn, summoners as ea } from "../../data";
import { Fp, H8, Jn, Sf, T2, Wx, Zn, _e, z, zi } from "./uiKit";
import { Nh, lm, z0 } from "./skillText";
import { Ar, E2, J8, NB, OB, PB, Pl, Vt, X1, Y1, Zh, _3, cH, ks, p4, zB } from "./icons";
import { Jx, ck, ey, lk, ny, ty } from "./hudData";

export { D2 };
export { Ef };
export { vo };
export { Vn };
export { br };
export { is };
export { uo };
export { gk };
export { JH };
export { Dl };
export { Na };
export { Rl };
export { t$ };
export { e$ };
export { n$ };
export { s$ };
export { i$ };
export { a$ };
export { o$ };
export { xk };
export { r$ };
export { l$ };
export { z2 };
export { c$ };
export { A3 };
export { N2 };
export { z4 };
export { R3 };
export { xr };
export { F2 };
export { U2 };
export { N4 };
export { O2 };
export { F4 };
export { f$ };
export { d$ };
export { h$ };
export { u$ };
export { p$ };
export { Cd };
export { m$ };
export { U4 };
export { yk };
export { C3 };
export { vk };
export { bk };
export { g$ };
export { _k };
export { x$ };
export { y$ };
export { v$ };
export { b$ };
export { _$ };
export { O4 };
export { B4 };
export { w$ };
export { M$ };
export { Wp };
export { k$ };
export { S$ };
export { B2 };
export { T$ };
export { E$ };
export { A$ };
export { R$ };
export { C$ };
export { L$ };
export { I$ };
export { H2 };
export { H4 };
export { P$ };
export { D$ };
export { z$ };
export { N$ };
export { F$ };
export { jp };
export { Ld };
export { U$ };
export { qp };
export { Xp };
export { $2 };
export { O$ };

const D2 = (n, t, e) => n < t ? t : n > e ? e : n,
    Ef = n => n < 0 ? 0 : n > 1 ? 1 : n;

function vo(n) {
    let t = null;
    return e => {
        e !== t && (t = e, n.textContent = e)
    }
}

function Vn(n, t = String) {
    let e = NaN;
    return s => {
        s !== e && (e = s, n.textContent = t(s))
    }
}

function br(n, t, e = .002) {
    let s = NaN;
    return i => {
        const a = Math.round(i / e) * e;
        a !== s && (s = a, n.style.setProperty(t, a.toFixed(4)))
    }
}

function is(n, t) {
    let e = null;
    return s => {
        s !== e && (e = s, n.classList.toggle(t, s))
    }
}

function uo(n, t) {
    n.classList.remove(t), n.offsetWidth, n.classList.add(t)
}

function gk(n) {
    const t = Math.max(0, Math.floor(n)),
        e = Math.floor(t / 60),
        s = t % 60;
    return `${e<10?"0":""}${e}:${s<10?"0":""}${s}`
}

function JH(n) {
    const t = new Map;
    return e => {
        let s = t.get(e);
        if (s === void 0) {
            s = null;
            try {
                const i = n.portrait(e);
                i && (s = new Image, s.decoding = "async", s.src = i)
            } catch {
                s = null
            }
            t.set(e, s)
        }
        return s && s.complete && s.naturalWidth > 0 ? s : null
    }
}

function Dl(n, t, e = !1) {
    return e ? "is-me" : n === t ? "is-blue" : "is-red"
}

function Na(n, t, e, s = "") {
    return Zh(n, t.heroId, `sf-hud__face ${Dl(t.team,e,t.isPlayer)}${s?` ${s}`:""}`)
}

function Rl(n, t = "") {
    return z("span", `sf-hud__face sf-hud__face--glyph${t?` ${t}`:""}`, _e(n))
}
const t$ = Jn(`
/* ── 阵亡：去色层 + 面板 ── */
/* 宿主没给去色目标时的兜底：用 backdrop-filter 把身后的战场去色（只在阵亡期间存在） */
.sf-hud__gray { position: absolute; inset: 0; z-index: 0; pointer-events: none; opacity: 0; transition: opacity 0.6s linear; background: rgba(8, 12, 24, 0.28);
  -webkit-backdrop-filter: grayscale(0.92) brightness(0.82); backdrop-filter: grayscale(0.92) brightness(0.82); display: none; }
.sf-hud.is-dead .sf-hud__gray { display: block; opacity: 1; }
.sf-hud__gray.is-tint { -webkit-backdrop-filter: none; backdrop-filter: none; background: radial-gradient(ellipse at center, rgba(8, 12, 24, 0.12), rgba(8, 12, 24, 0.5)); }
/* 给宿主的渲染容器用的去色类（createHud 的 dimTarget） */
.sf-hud-dim { transition: filter 0.6s linear; }
.sf-hud-dim.is-on { filter: grayscale(0.92) brightness(0.8); }

/* 位置让开上方的播报横幅区 */
.sf-hud__death { position: absolute; left: 0; right: 0; top: max(19%, calc(var(--hud-t) + 152u)); z-index: 4; isolation: isolate; display: none; flex-direction: column; align-items: center; gap: 6u; pointer-events: none; }
/* 高屏：标题 → 倒计时环 → 「秒后复活」→ 击杀者，纵向一列；矮屏改成环在左、文字在右的一行 */
.sf-hud__death-main { display: contents; }
.sf-hud__death-title { order: 1; }
.sf-hud__death-count { order: 2; }
.sf-hud__death-label { order: 3; }
.sf-hud__death-killer { order: 4; }
.sf-hud__death-tip { order: 5; }
.sf-hud.is-dead .sf-hud__death { display: flex; animation: sf-hud-death-in 0.6s var(--sf-ease-out) both; }
/* 面板背后垫一团柔和的暗影：去色后的战场是中灰色，文字需要更深的底才立得住 */
.sf-hud__death::before { content: ''; position: absolute; left: 50%; top: 50%; z-index: -1; width: max(360px, 560u); height: 150%; transform: translate(-50%, -50%); background: radial-gradient(ellipse closest-side, rgba(4, 7, 18, 0.72), rgba(4, 7, 18, 0.4) 55%, rgba(4, 7, 18, 0)); pointer-events: none; }
.sf-hud__death-title { margin: 0; font-size: max(24px, 38u); font-weight: 900; letter-spacing: 0.4em; margin-right: -0.4em; line-height: 1.2;
  background-image: linear-gradient(180deg, #ffffff 0%, #d5def2 34%, #8e9bbb 54%, #5a6788 61%, #d47f8b 82%, #ffc9cd 100%); filter: drop-shadow(0 1u 0 #0a1020) drop-shadow(0 0 2px rgba(4, 7, 18, 0.9)) drop-shadow(0 3u 12u rgba(0, 0, 0, 0.8)); }
.sf-hud__death-count { --p: 1; position: relative; display: grid; place-items: center; width: max(64px, 84u); height: max(64px, 84u); margin-top: 2u; border-radius: 50%;
  background: radial-gradient(circle, rgba(8, 13, 31, 0.92) 58%, rgba(8, 13, 31, 0) 60%), conic-gradient(#ffe7ad calc(var(--p) * 360deg), rgba(150, 178, 235, 0.22) 0); box-shadow: 0 0 0 1px rgba(8, 13, 31, 0.9), 0 6u 18u rgba(0, 0, 0, 0.5); }
.sf-hud__death-count::before { content: ''; position: absolute; inset: 9%; border-radius: 50%; background: radial-gradient(circle at 50% 35%, #16254f, #070c1e); box-shadow: inset 0 0 0 1px rgba(232, 199, 122, 0.4); }
.sf-hud__death-count > b { position: relative; font-size: max(26px, 36u); font-weight: 800; line-height: 1; color: #fff; text-shadow: 0 2px 4px rgba(0, 0, 0, 0.8); }
.sf-hud__death-label { font-size: var(--sf-fs-sm); font-weight: 700; letter-spacing: 0.2em; color: var(--sf-c-text-2); text-shadow: var(--hud-shadow-text); }
.sf-hud__death-killer { display: flex; align-items: center; gap: 8u; margin-top: 4u; padding: 5u 14u 5u 8u; border-radius: 99px; background: rgba(8, 13, 31, 0.82); box-shadow: inset 0 0 0 1px rgba(255, 93, 93, 0.45); font-size: var(--sf-fs-sm); font-weight: 700; color: var(--sf-c-text); white-space: nowrap; }
.sf-hud__death-killer:empty { display: none; }
.sf-hud__death-killer .sf-hud__face { --sz: 30u; }
.sf-hud__death-killer .is-dim { color: var(--sf-c-text-3); font-weight: 600; }
.sf-hud__death-killer .is-red { color: #ff9c9c; }
.sf-hud__death-assists { display: flex; align-items: center; margin-left: 4u; }
.sf-hud__death-assists .sf-hud__face { --sz: 20u; margin-left: -4u; }
.sf-hud__death-tip { font-size: var(--sf-fs-xs); color: var(--sf-c-text-2); text-shadow: var(--hud-shadow-text); }
@keyframes sf-hud-death-in { from { opacity: 0; transform: translateY(-16u) scale(1.06); } to { opacity: 1; transform: none; } }

/* ── 残血红边 ── */
.sf-hud__lowhp { position: absolute; inset: 0; z-index: 0; pointer-events: none; opacity: 0; transition: opacity 0.3s linear;
  background: radial-gradient(ellipse 64% 62% at center, rgba(210, 24, 34, 0) 56%, rgba(210, 24, 34, 0.26) 80%, rgba(210, 24, 34, 0.5) 100%); }
.sf-hud__lowhp.is-on { opacity: 1; animation: sf-hud-lowhp 1.1s ease-in-out infinite; }
@keyframes sf-hud-lowhp { 0%, 100% { opacity: 0.55; } 50% { opacity: 1; } }

/* ── 轻提示 ── */
.sf-hud__toasts { position: absolute; left: 0; right: 0; bottom: calc(var(--hud-b) + var(--hud-lift) + max(118px, 150u)); z-index: 5; display: flex; flex-direction: column-reverse; align-items: center; gap: 5u; pointer-events: none; }
.sf-hud__toast { display: inline-flex; align-items: center; gap: 6u; height: max(26px, 30u); padding: 0 14u 0 10u; border-radius: 99px; font-size: var(--sf-fs-sm); font-weight: 700; letter-spacing: 0.06em; line-height: 1; white-space: nowrap;
  color: #ffd9d9; background: linear-gradient(180deg, rgba(74, 18, 28, 0.94), rgba(30, 8, 16, 0.94)); box-shadow: inset 0 0 0 1px rgba(255, 120, 120, 0.6), 0 4u 12u rgba(0, 0, 0, 0.45); animation: sf-hud-toast-in 0.2s var(--sf-ease-spring) both; }
.sf-hud__toast.is-info { color: var(--sf-c-cyan-200); background: linear-gradient(180deg, rgba(16, 44, 70, 0.94), rgba(7, 16, 30, 0.94)); box-shadow: inset 0 0 0 1px rgba(92, 214, 247, 0.55), 0 4u 12u rgba(0, 0, 0, 0.45); }
.sf-hud__toast.is-good { color: var(--sf-c-gold-100); background: linear-gradient(180deg, rgba(64, 48, 14, 0.94), rgba(22, 16, 6, 0.94)); box-shadow: inset 0 0 0 1px rgba(243, 207, 133, 0.7), 0 4u 12u rgba(0, 0, 0, 0.45); }
.sf-hud__toast .sf-i { width: 1.15em; height: 1.15em; vertical-align: 0; }
.sf-hud__toast.is-out { animation: sf-hud-toast-out 0.25s linear both; }
.sf-hud__toast.is-again { animation: sf-hud-toast-again 0.25s var(--sf-ease-out); }
@keyframes sf-hud-toast-in { from { opacity: 0; transform: translateY(8u) scale(0.9); } to { opacity: 1; transform: none; } }
@keyframes sf-hud-toast-out { to { opacity: 0; transform: translateY(-6u); } }
@keyframes sf-hud-toast-again { 0% { transform: scale(1.12); filter: brightness(1.5); } 100% { transform: none; filter: none; } }

/* ── 回城引导条 ── */
.sf-hud__channel { --p: 0; position: absolute; left: 50%; bottom: calc(var(--hud-b) + var(--hud-lift) + max(92px, 112u)); z-index: 4; width: max(200px, 250u); transform: translateX(-50%); display: none; flex-direction: column; align-items: center; gap: 4u; pointer-events: none; }
.sf-hud__channel.is-on { display: flex; animation: sf-hud-toast-in 0.2s var(--sf-ease-out) both; }
.sf-hud__channel-label { display: flex; align-items: baseline; gap: 8u; font-size: var(--sf-fs-sm); font-weight: 800; letter-spacing: 0.12em; color: var(--sf-c-cyan-200); text-shadow: var(--hud-shadow-text); }
.sf-hud__channel-label small { font-size: var(--sf-fs-xs); font-weight: 600; letter-spacing: 0.02em; color: var(--sf-c-text-2); }
.sf-hud__channel-bar { position: relative; width: 100%; height: max(7px, 9u); border-radius: 99px; overflow: hidden; background: rgba(3, 6, 16, 0.82); box-shadow: inset 0 0 0 1px rgba(143, 233, 255, 0.5), 0 0 12u rgba(92, 214, 247, 0.35); }
.sf-hud__channel-bar > i { position: absolute; inset: 0; transform-origin: left center; transform: scaleX(var(--p)); background: linear-gradient(90deg, #1c84b0, #5cd6f7 70%, #fff); }

/* ── 帧率 ── */
.sf-hud__fps { position: absolute; left: calc(var(--hud-l) + var(--hud-mini) + 10u); top: var(--hud-t); z-index: 3; display: none; font-family: var(--sf-font-num); font-size: max(11px, 12u); font-weight: 700; line-height: 1.4; color: var(--sf-c-green); text-shadow: var(--hud-shadow-text); pointer-events: none; }
.sf-hud__fps.is-on { display: block; }
.sf-hud__fps.is-mid { color: var(--sf-c-amber); }
.sf-hud__fps.is-low { color: var(--sf-c-red); }

/* ── 开局操作提示条 ── */
/* 提示条本身不接指针(只有关闭按钮接)：它盖着的地方照样能起摇杆、点地面。
   width: max-content：绝对定位 + left:50% 时可用宽度只剩半屏，不写的话内容会被挤成一列(竖屏尤其明显)；上限由 max-width 管。
   横屏时提示条与右下技能区同高：宽度再扣掉两侧各一个技能区，居中的条才不会伸到技能键底下 */
.sf-hud__tips { position: absolute; left: 50%; bottom: calc(var(--hud-b) + var(--hud-lift) + max(96px, 116u)); z-index: 5; transform: translateX(-50%); display: none; align-items: center; gap: 4u; width: max-content; max-width: min(94vw, 880u, calc(100vw - 2 * var(--hud-cw) - 20u)); padding: 6u 4u 6u 14u; border-radius: 10u; pointer-events: none;
  background: var(--hud-plate); box-shadow: inset 0 0 0 1px rgba(232, 199, 122, 0.45), 0 6u 18u rgba(2, 4, 12, 0.55); }
.sf-hud__tips.is-on { display: flex; animation: sf-hud-tips-in 0.4s var(--sf-ease-out) both; }
.sf-hud__tips.is-out { animation: sf-hud-tips-out 0.35s var(--sf-ease-in) both; }
.sf-hud__tips-list { display: flex; flex-wrap: wrap; align-items: center; justify-content: center; gap: 5u 14u; font-size: var(--sf-fs-xs); color: var(--sf-c-text-2); line-height: 1.2; }
.sf-hud__tips-list > span { display: inline-flex; align-items: center; gap: 4u; white-space: nowrap; }
.sf-hud__tips-list .sf-kbd { min-width: max(19px, 20u); height: max(19px, 20u); padding: 0 4u; font-size: max(10px, 10.5u); }
.sf-hud__tips-list .sf-i { color: var(--sf-c-gold-300); }
.sf-hud__tips-list b { color: var(--sf-c-gold-200); font-weight: 700; }
.sf-hud__tips .sf-iconbtn { width: max(30px, 32u); height: max(30px, 32u); flex: none; }
@keyframes sf-hud-tips-in { from { opacity: 0; transform: translateX(-50%) translateY(14u); } to { opacity: 1; transform: translateX(-50%); } }
@keyframes sf-hud-tips-out { to { opacity: 0; transform: translateX(-50%) translateY(10u); } }

/* ── 点地落点波纹 ── */
.sf-hud__ripple { position: absolute; z-index: 2; width: 0; height: 0; pointer-events: none; }
.sf-hud__ripple::before, .sf-hud__ripple::after { content: ''; position: absolute; left: -15u; top: -9u; width: 30u; height: 18u; border-radius: 50%; border: max(1.5px, 2u) solid var(--col, #b7f36b); animation: sf-hud-ripple 0.5s ease-out both; }
.sf-hud__ripple::after { animation-delay: 0.1s; }
.sf-hud__ripple.is-atk { --col: #ff7a7a; }
@keyframes sf-hud-ripple { from { opacity: 1; transform: scale(1.5); } to { opacity: 0; transform: scale(0.25); } }

/* 窄横屏：帧率挪到商店按钮下方，不和比分牌抢位置 */
@media (orientation: landscape) and (max-width: 700px) {
  .sf-hud__fps { left: var(--hud-l); top: calc(var(--hud-t) + var(--hud-mini) + max(60px, 66u)); }
}
@media (orientation: landscape) and (max-height: 520px) {
  .sf-hud__death { flex-direction: row; justify-content: center; gap: 14u; top: calc(var(--hud-t) + 150u); }
  .sf-hud__death-main { display: flex; flex-direction: column; align-items: flex-start; gap: 3u; }
  .sf-hud__death-title { font-size: max(20px, 28u); letter-spacing: 0.3em; }
  .sf-hud__death-count { order: 0; width: max(60px, 76u); height: max(60px, 76u); margin: 0; }
  .sf-hud__death-main { order: 1; }
  .sf-hud__death-killer { margin-top: 2u; }
  .sf-hud__death-tip { display: none; }
}
@media (orientation: portrait) {
  .sf-hud__death { top: calc(var(--hud-t) + var(--hud-mini) + 150u); }
  .sf-hud__fps { left: var(--hud-l); top: calc(var(--hud-t) + var(--hud-mini) + max(60px, 66u)); }
  /* 顶部指引位(引导卡 / 当前目标)在竖屏下正好占着这一行：有指引时帧率读数挪到小地图右边、右上角按钮的下面 */
  .sf-hud.is-coach .sf-hud__fps { left: calc(var(--hud-l) + var(--hud-mini) + 8u); top: calc(var(--hud-t) + var(--hud-mini) - 6u); }
  .sf-hud__toasts { bottom: calc(var(--hud-ch) + var(--hud-lift) + 40u); }
  .sf-hud__channel { bottom: calc(var(--hud-ch) + var(--hud-lift) + 6u); }
  .sf-hud__tips { bottom: calc(var(--hud-ch) + var(--hud-lift) + 10u); padding-left: 10u; max-width: 94vw; }
}
`);

function e$(n, t) {
    const e = z("div", "sf-hud__gray"),
        s = typeof window.CSS < "u" ? window.CSS : null,
        i = !!s && (s.supports("backdrop-filter", "grayscale(1)") || s.supports("-webkit-backdrop-filter", "grayscale(1)"));
    (t.dimTarget || !i) && e.classList.add("is-tint"), t.dimTarget && t.dimTarget.classList.add("sf-hud-dim");
    const a = z("div", "sf-hud__lowhp"),
        o = z("b", "sf-num", "0"),
        r = z("div", "sf-hud__death-count", o),
        l = z("div", "sf-hud__death-killer"),
        c = z("div", "sf-hud__death-tip"),
        f = vo(c),
        d = z("div", "sf-hud__death", r, z("div", "sf-hud__death-main", z("h2", "sf-hud__death-title sf-metal", "你已阵亡"), z("div", "sf-hud__death-label", "秒后复活"), l, c)),
        h = Vn(o),
        u = br(r, "--p", 1 / 180),
        m = is(a, "is-on");
    let x = !1,
        p = 1;

    function g(y, v) {
        x = y, n.root.classList.toggle("is-dead", y), t.dimTarget?.classList.toggle("is-on", y), y ? (p = Math.max(1, v.respawnIn), f(v.autoBuy ? "阵亡期间金币照涨，自动出装照买。" : "阵亡期间金币照涨，可以打开商店买装备。")) : l.textContent = "", t.onDeathChange?.(y)
    }
    return {
        els: [e, a, d],
        update(y) {
            const v = y.me;
            !v.alive !== x && g(!v.alive, v), x && (v.respawnIn > p && (p = v.respawnIn), h(Math.ceil(v.respawnIn)), u(Ef(v.respawnIn / p))), m(v.alive && v.hp > 0 && v.hp / Math.max(1, v.stats.maxHp) < .25)
        },
        handleEvent(y, v) {
            if (y.type !== "heroKill" || y.victimId !== v.state.playerId) return;
            l.textContent = "";
            const _ = v.hero(y.killerId);
            if (l.appendChild(z("span", "is-dim", "击杀者")), _) l.append(Na(v.host, _, v.team), z("span", "is-red", `敌方 ${z0(_.heroId)}`), z("span", "is-dim sf-num", `Lv.${_.level}`));
            else {
                const M = v.unit(y.killerId),
                    S = v.team === 0 ? 1 : 0,
                    b = M?.kind,
                    w = b === "tower" ? "敌方防御塔" : b === "core" ? "敌方水晶" : M && M.kind === "monster" ? rn[M.monsterType].name : b === "minion" ? "敌方小兵" : "战场";
                l.append(Rl(Vt(b === "tower" || b === "core" ? "tower" : b === "monster" ? "monster" : "cs"), Dl(S, v.team)), z("span", "is-red", w))
            }
            const k = y.assistIds.map(M => v.hero(M)).filter(M => !!M);
            if (k.length > 0) {
                const M = z("span", "sf-hud__death-assists");
                for (const S of k.slice(0, 4)) M.appendChild(Na(v.host, S, v.team));
                l.append(z("span", "is-dim", "助攻"), M)
            }
        },
        dispose() {
            n.root.classList.remove("is-dead"), t.dimTarget?.classList.remove("sf-hud-dim", "is-on")
        }
    }
}
const n$ = 1.7,
    s$ = {
        warn: Vt("cancel"),
        info: Vt("info"),
        good: Vt("check")
    };

function i$(n) {
    const t = z("div", "sf-hud__toasts");
    t.setAttribute("aria-live", "assertive");
    const e = [];

    function s(i, a = "warn", o = n$) {
        const r = Math.max(o, .9 + i.length * .12);
        for (const c of e)
            if (c.text === i && !c.leaving) {
                c.until = n.now + r, c.el.classList.remove("is-again"), c.el.offsetWidth, c.el.classList.add("is-again");
                return
            } const l = z("div", `sf-hud__toast${a==="warn"?"":` is-${a}`}`, _e(s$[a]), i);
        for (t.appendChild(l), e.push({
                el: l,
                text: i,
                until: n.now + r,
                leaving: !1
            }); e.length > 3;) e.shift()?.el.remove()
    }
    return {
        el: t,
        show: s,
        update(i) {
            for (let a = e.length - 1; a >= 0; a--) {
                const o = e[a];
                !o.leaving && i.now >= o.until ? (o.leaving = !0, o.el.classList.add("is-out")) : o.leaving && i.now >= o.until + .26 && (o.el.remove(), e.splice(a, 1))
            }
        },
        handleEvent(i, a) {
            if (i.type === "reject" && i.unitId === a.state.playerId) s(PB[i.reason], "warn");
            else if (i.type === "fx" && i.key === "buff_gain" && i.unitId === a.state.playerId) {
                let o = null,
                    r = -1;
                for (const l of a.me.buffs)(l.id === "frost_insight" || l.id === "ember_might") && l.timeLeft > r && (r = l.timeLeft, o = l.id);
                o && s(NB[o], "info")
            }
        }
    }
}

function a$() {
    const n = z("span", "sf-num"),
        t = z("div", "sf-hud__channel", z("div", "sf-hud__channel-label", "回城中", n, z("small", null, "移动、攻击或受击会打断")), z("div", "sf-hud__channel-bar", z("i"))),
        e = is(t, "is-on"),
        s = br(t, "--p", 1 / 200),
        i = vo(n);
    return {
        el: t,
        update(a) {
            let o = -1,
                r = 1;
            for (const c of a.me.buffs) c.id === "recall" && (o = c.timeLeft, r = c.duration > 0 ? c.duration : 1);
            const l = o >= 0 && a.me.alive;
            e(l), l && (s(Ef(1 - o / r)), i(o.toFixed(1)))
        }
    }
}

function o$(n) {
    const t = z("div", "sf-hud__fps"),
        e = is(t, "is-on"),
        s = is(t, "is-mid"),
        i = is(t, "is-low"),
        a = vo(t);
    let o = -1;
    return {
        el: t,
        update(r) {
            const l = n.host.getSettings().showFps;
            if (e(l), !l || r.now - o < .5) return;
            o = r.now;
            const c = Math.round(n.host.getFps());
            a(`${c} FPS`), i(c < 28), s(c >= 28 && c < 50)
        }
    }
}
const xk = "starfall.hud.tips.v1";

function r$() {
    return H8(xk) === "1"
}

function l$(n, t) {
    const e = z("div", "sf-hud__tips-list"),
        s = z("button", "sf-iconbtn sf-iconbtn--quiet", _e(Vt("close")));
    s.type = "button", s.tabIndex = -1, s.setAttribute("aria-label", "关闭操作提示"), s.dataset.sfSnd = "back";
    const i = z("div", "sf-hud__tips", e, s);
    let a = -1,
        o = t <= 0 || r$(),
        r = 0;
    const l = (...d) => d.map(h => z("span", "sf-kbd", h));

    function c(d) {
        e.textContent = "", d === "kbm" ? e.append(z("span", null, ...l("W", "A", "S", "D"), "移动"), z("span", null, ...l("右键"), "点地移动 / 攻击"), z("span", null, ...l("空格"), "普攻"), z("span", null, ...l("Q", "E", "R"), "技能：按住瞄准，松开施放"), z("span", null, ...l("F", "G", "B"), "闪现 / 疗伤 / 回城"), z("span", null, ...l("P"), "商店"), z("span", null, ...l("Tab"), "战况"), z("span", null, ...l("Esc"), "暂停")) : e.append(z("span", null, _e(Vt("joystick")), z("b", null, "左下拖动"), "移动"), z("span", null, _e(Vt("touch")), z("b", null, "轻点技能"), "自动瞄准"), z("span", null, _e(Vt("target")), z("b", null, "按住拖动"), "手动瞄准，松手施放"), z("span", null, _e(Vt("cancel")), "拖到", z("b", null, "取消"), "松手放弃"), z("span", null, _e(Vt("info")), z("b", null, "长按技能"), "看说明"))
    }
    c(n.mode);

    function f() {
        o || (o = !0, i.classList.add("is-out"), r = n.now + .36)
    }
    return s.addEventListener("click", () => {
        f(), Wx(xk, "1")
    }), {
        el: i,
        dismiss: f,
        onMode(d) {
            o || c(d)
        },
        update(d) {
            if (o) {
                r > 0 && d.now >= r && (r = 0, i.classList.remove("is-on"));
                return
            }
            a < 0 ? (a = d.now, i.classList.add("is-on")) : d.now - a > t && f()
        }
    }
}

function z2(n, t, e, s) {
    const i = n.getBoundingClientRect(),
        a = z("i", `sf-hud__ripple${s?" is-atk":""}`);
    a.style.left = `${t-i.left}px`, a.style.top = `${e-i.top}px`, n.appendChild(a), window.setTimeout(() => a.remove(), 700)
}

function c$() {
    Zn("sf-hud-overlays", t$)
}
const A3 = ["s1", "s2", "ult", "recall", "heal", "flash"],
    N2 = {
        attack: "空格",
        s1: "Q",
        s2: "E",
        ult: "R",
        flash: "F",
        heal: "G",
        recall: "B"
    },
    z4 = {
        s1: "一技能",
        s2: "二技能",
        ult: "大招"
    },
    R3 = {
        x: .86,
        y: .86
    },
    xr = (n, t) => ({
        x: R3.x - Math.cos(n * Math.PI / 180) * t,
        y: R3.y + Math.sin(n * Math.PI / 180) * t
    }),
    F2 = 1.52,
    U2 = 2.62,
    N4 = {
        attack: R3,
        s1: xr(187, F2),
        s2: xr(138.5, F2),
        ult: xr(90, F2),
        recall: xr(159.5, U2),
        heal: xr(138.5, U2),
        flash: xr(117.5, U2)
    },
    O2 = 2.75,
    F4 = {
        recall: xr(120, O2),
        heal: xr(102.5, O2),
        flash: xr(85, O2)
    },
    f$ = Jn(`
.sf-hud__skills { position: absolute; right: var(--hud-r); bottom: calc(var(--hud-b) + var(--hud-lift)); z-index: 3; width: 0; height: 0; }
.sf-hud__sk {
  --d: var(--hud-sk); --cd: 0; --x: 1; --y: 1;
  position: absolute; right: calc(var(--hud-sk) * var(--x) - var(--d) / 2); bottom: calc(var(--hud-sk) * var(--y) - var(--d) / 2); width: var(--d); height: var(--d);
  padding: 0; margin: 0; border: 0; border-radius: 50%; background: none; color: #fff; cursor: pointer; touch-action: none;
  transition: transform 0.09s var(--sf-ease-out), filter 0.15s linear;
}
/* 设计系统给所有按钮设了 touch-action: manipulation；技能键要自己处理拖动瞄准，必须彻底关掉浏览器手势 */
.sf-hud .sf-hud__sk { touch-action: none; }
.sf-hud__sk:focus-visible { outline: none; }
.sf-hud__sk.is-ult { --d: calc(var(--hud-sk) * 1.07); }
.sf-hud__sk.is-sum { --d: calc(var(--hud-sk) * 0.74); }
.sf-hud__sk.is-atk { --d: calc(var(--hud-sk) * 1.43); }
.sf-hud__sk.is-down { transform: scale(0.93); }
/* 竖屏：通用技能键换到大招键上方那组位置(见 LAYOUT_PORTRAIT)；右下技能区随之高出一截，中下的读条 / 提示条跟着上移 */
@media (orientation: portrait) {
  .sf-hud__sk.is-sum { right: calc(var(--hud-sk) * var(--xp, var(--x)) - var(--d) / 2); bottom: calc(var(--hud-sk) * var(--yp, var(--y)) - var(--d) / 2); }
  .sf-hud { --hud-ch: calc(var(--hud-sk) * 4.1 + var(--hud-b)); }
}

/* 图标面：圆形裁切 + 双层描边（深色隔离线 + 金环） */
.sf-hud__sk-face {
  position: absolute; inset: 0; border-radius: 50%; overflow: hidden; background: #0a1128;
  box-shadow: 0 0 0 1px rgba(8, 13, 31, 0.95), 0 0 0 max(2px, calc(var(--d) * 0.045)) rgba(224, 177, 96, 0.82), 0 calc(var(--d) * 0.06) calc(var(--d) * 0.18) rgba(0, 0, 0, 0.55);
  transition: box-shadow 0.12s linear;
}
.sf-hud__sk-face > svg { display: block; width: 100%; height: 100%; transition: filter 0.15s linear; }
.sf-hud__sk-face::after { content: ''; position: absolute; inset: 0; border-radius: 50%; box-shadow: inset 0 0 0 1px rgba(255, 255, 255, 0.18), inset 0 calc(var(--d) * -0.14) calc(var(--d) * 0.2) rgba(0, 0, 0, 0.32); pointer-events: none; }
/* 大招：金环外再套一圈青色星轨 */
.sf-hud__sk.is-ult .sf-hud__sk-face { box-shadow: 0 0 0 1px rgba(8, 13, 31, 0.95), 0 0 0 max(2px, calc(var(--d) * 0.045)) #ffe7ad, 0 0 0 max(3px, calc(var(--d) * 0.07)) rgba(8, 13, 31, 0.9), 0 0 0 max(4px, calc(var(--d) * 0.09)) rgba(92, 214, 247, 0.75), 0 0 calc(var(--d) * 0.3) rgba(92, 214, 247, 0.4); }
.sf-hud__sk.is-down .sf-hud__sk-face, .sf-hud__sk.is-aim .sf-hud__sk-face { box-shadow: 0 0 0 1px rgba(8, 13, 31, 0.95), 0 0 0 max(2px, calc(var(--d) * 0.055)) #fff4d6, 0 0 calc(var(--d) * 0.36) rgba(255, 214, 130, 0.95); }
.sf-hud__sk.is-active .sf-hud__sk-face { box-shadow: 0 0 0 1px rgba(8, 13, 31, 0.95), 0 0 0 max(2px, calc(var(--d) * 0.055)) var(--sf-c-cyan-300), 0 0 calc(var(--d) * 0.4) rgba(92, 214, 247, 0.9); }

/* 冷却：暗色扇形从 12 点方向顺时针退去，边界带一道亮线 */
.sf-hud__sk-cd {
  --a: calc((1 - var(--cd)) * 360deg);
  position: absolute; inset: 0; border-radius: 50%; display: none; pointer-events: none;
  background: conic-gradient(rgba(3, 6, 16, 0) 0deg, rgba(3, 6, 16, 0) calc(var(--a) - 2.5deg), rgba(190, 236, 255, 0.9) var(--a), rgba(3, 6, 16, 0.74) calc(var(--a) + 0.8deg), rgba(3, 6, 16, 0.74) 360deg);
}
.sf-hud__sk.is-cd .sf-hud__sk-cd { display: block; }
.sf-hud__sk.is-cd .sf-hud__sk-face > svg { filter: saturate(0.55) brightness(0.8); }
.sf-hud__sk-sec { position: absolute; inset: 0; display: grid; place-items: center; font-size: calc(var(--d) * 0.37); font-weight: 800; line-height: 1; color: #fff; text-shadow: 0 1px 2px #000, 0 0 calc(var(--d) * 0.12) rgba(2, 4, 12, 0.95); pointer-events: none; }

/* 状态角标：未学会(锁)/缺蓝(水滴)/被控(禁止) */
.sf-hud__sk-mark { position: absolute; inset: 0; display: none; place-items: center; border-radius: 50%; pointer-events: none; }
.sf-hud__sk-mark > .sf-i { width: 44%; height: 44%; filter: drop-shadow(0 1px 2px rgba(0, 0, 0, 0.9)); }
.sf-hud__sk.is-locked .sf-hud__sk-mark.is-lock { display: grid; background: rgba(3, 6, 16, 0.66); color: var(--sf-c-text-2); }
.sf-hud__sk.is-locked .sf-hud__sk-face > svg { filter: grayscale(1) brightness(0.55); }
.sf-hud__sk.is-nomana .sf-hud__sk-face > svg { filter: grayscale(0.9) brightness(0.72); }
.sf-hud__sk.is-nomana .sf-hud__sk-mark.is-mana { display: grid; place-items: end center; background: linear-gradient(180deg, rgba(40, 90, 190, 0.18), rgba(30, 70, 170, 0.55)); color: #9ccfff; }
.sf-hud__sk.is-nomana .sf-hud__sk-mark.is-mana > .sf-i { width: 30%; height: 30%; margin-bottom: 9%; }
.sf-hud__sk.is-forbid .sf-hud__sk-mark.is-ban { display: grid; background: rgba(120, 16, 26, 0.5); color: #ffb3b3; }
.sf-hud__sk.is-forbid .sf-hud__sk-face > svg { filter: grayscale(0.7) brightness(0.65); }
.sf-hud__sk.is-locked .sf-hud__sk-sec, .sf-hud__sk.is-locked .sf-hud__sk-cd { display: none; }

/* 技能等级点 */
.sf-hud__sk-pips { position: absolute; left: 50%; bottom: calc(var(--d) * -0.1); display: flex; gap: max(1.5px, calc(var(--d) * 0.028)); transform: translateX(-50%); pointer-events: none; }
.sf-hud__sk-pips > i { width: max(4px, calc(var(--d) * 0.085)); height: max(4px, calc(var(--d) * 0.085)); border-radius: 50%; background: #0a1128; box-shadow: 0 0 0 1px rgba(150, 178, 235, 0.6); }
.sf-hud__sk-pips > i.is-on { background: #ffe7ad; box-shadow: 0 0 0 1px #6b4614, 0 0 4px rgba(255, 214, 130, 0.9); }
.sf-hud__sk > .sf-hud__key { left: calc(var(--d) * -0.06); top: calc(var(--d) * -0.06); }
.sf-hud__sk.is-atk > .sf-hud__key { left: 6%; top: 6%; }

/* 类型标签角标：右上角两个字(键位角标在左上、等级点在下方，互不重叠)。深色半透明底 + 标签色文字，颜色只是辅助 */
.sf-hud__sk-tag {
  --tag: 243, 207, 133;
  position: absolute; right: calc(var(--d) * -0.07); top: calc(var(--d) * -0.07); z-index: 1; padding: 0.22em 0.42em 0.24em; border-radius: 99px; pointer-events: none;
  font-size: max(10px, calc(var(--d) * 0.175)); font-weight: 800; font-style: normal; line-height: 1; letter-spacing: 0.02em; white-space: nowrap;
  color: rgb(var(--tag)); background: rgba(6, 10, 24, 0.88); box-shadow: 0 0 0 1px rgba(var(--tag), 0.6), 0 1px 3px rgba(0, 0, 0, 0.6);
  transition: color 0.15s linear, box-shadow 0.15s linear, background 0.15s linear;
}
.sf-hud__sk-tag.is-ult { color: #2b1a04; background: var(--sf-grad-gold); box-shadow: 0 0 0 1px rgba(8, 13, 31, 0.9), 0 1px 3px rgba(0, 0, 0, 0.6); }
/* 通用技能键的名字(闪现 / 疗伤 / 回城)：只在触控布局显示——键鼠有 F / G / B 键帽，文案也写「按 B 回城」；
   触控的文案写的是「点『回城』」，键上得有这两个字才对得上。压在键的下沿，不挡图标中心的冷却秒数 */
.sf-hud__sk-name {
  position: absolute; left: 50%; bottom: calc(var(--d) * -0.14); z-index: 1; display: none; transform: translateX(-50%); padding: 0.18em 0.42em 0.2em; border-radius: 99px; pointer-events: none;
  font-size: max(10px, calc(var(--d) * 0.24)); font-weight: 800; font-style: normal; line-height: 1; letter-spacing: 0.04em; white-space: nowrap;
  color: #e9f2ff; background: rgba(6, 10, 24, 0.88); box-shadow: 0 0 0 1px rgba(150, 178, 235, 0.55), 0 1px 3px rgba(0, 0, 0, 0.6);
}
.sf-hud--touch .sf-hud__sk-name { display: block; }
/* 未学会：角标一并变灰 */
.sf-hud__sk.is-locked .sf-hud__sk-tag { color: #8b96b3; background: rgba(6, 10, 24, 0.88); box-shadow: 0 0 0 1px rgba(139, 150, 179, 0.5); }

/* 就绪 / 升级闪光 */
.sf-hud__sk-fx { position: absolute; inset: -18%; border-radius: 50%; opacity: 0; pointer-events: none; }
.sf-hud__sk.is-ready .sf-hud__sk-fx { background: radial-gradient(circle, rgba(255, 255, 255, 0.95) 0, rgba(190, 236, 255, 0.7) 38%, rgba(92, 214, 247, 0) 68%); animation: sf-hud-sk-ready 0.5s ease-out; }
.sf-hud__sk.is-lvup .sf-hud__sk-fx { background: radial-gradient(circle, rgba(255, 244, 214, 0) 46%, rgba(255, 231, 173, 0.95) 56%, rgba(255, 214, 130, 0) 70%); animation: sf-hud-sk-lvup 0.9s ease-out; }
.sf-hud__sk.is-lvup .sf-hud__sk-face { animation: sf-hud-sk-glow 0.9s ease-out; }
@keyframes sf-hud-sk-ready { 0% { opacity: 1; transform: scale(0.5); } 100% { opacity: 0; transform: scale(1.15); } }
@keyframes sf-hud-sk-lvup { 0% { opacity: 1; transform: scale(0.6); } 100% { opacity: 0; transform: scale(1.5); } }
@keyframes sf-hud-sk-glow { 0%, 40% { filter: brightness(1.9) saturate(1.2); } 100% { filter: none; } }

/* 普攻键：金属外环 + 深蓝内面 + 大号武器字形 */
.sf-hud__atk-face {
  position: absolute; inset: 0; border-radius: 50%; display: grid; place-items: center; color: #ffe9b8;
  background: radial-gradient(circle at 50% 38%, rgba(60, 96, 180, 0.95), rgba(16, 28, 66, 0.96) 58%, rgba(6, 10, 26, 0.98));
  box-shadow: 0 0 0 1px rgba(8, 13, 31, 0.95), 0 0 0 max(2.5px, calc(var(--d) * 0.04)) #e0b160, 0 0 0 max(3.5px, calc(var(--d) * 0.055)) rgba(8, 13, 31, 0.9), 0 0 0 max(4.5px, calc(var(--d) * 0.068)) rgba(255, 231, 173, 0.45),
    0 calc(var(--d) * 0.06) calc(var(--d) * 0.2) rgba(0, 0, 0, 0.6), inset 0 0 calc(var(--d) * 0.22) rgba(92, 214, 247, 0.28), inset 0 2px 0 rgba(255, 255, 255, 0.2);
  transition: box-shadow 0.1s linear, background 0.1s linear;
}
.sf-hud__atk-face > .sf-i { width: 50%; height: 50%; filter: drop-shadow(0 2px 3px rgba(0, 0, 0, 0.7)); }
.sf-hud__sk.is-atk.is-down .sf-hud__atk-face { background: radial-gradient(circle at 50% 38%, #ffe7ad, #b17a2c 62%, #4a2f0c); color: #2b1a04; box-shadow: 0 0 0 1px rgba(8, 13, 31, 0.95), 0 0 0 max(2.5px, calc(var(--d) * 0.04)) #fff4d6, 0 0 calc(var(--d) * 0.36) rgba(255, 214, 130, 0.95); }
.sf-hud__sk.is-atk.is-forbid .sf-hud__atk-face { filter: grayscale(0.8) brightness(0.65); }

.sf-hud__skills.is-dead .sf-hud__sk { filter: grayscale(1) brightness(0.55); }

/* 「取消」区：手动瞄准时出现，拖进去松手 = 不放 */
.sf-hud__cancel {
  --d: calc(var(--hud-sk) * 1.16);
  position: absolute; right: calc(var(--hud-sk) * 4.4); bottom: calc(var(--hud-sk) * 2.7); width: var(--d); height: var(--d); border-radius: 50%; display: grid; place-items: center; pointer-events: none;
  color: #ffd0d0; background: radial-gradient(circle at 50% 35%, rgba(90, 22, 34, 0.9), rgba(30, 8, 16, 0.92)); box-shadow: 0 0 0 1px rgba(8, 13, 31, 0.9), 0 0 0 max(2px, 2.5u) rgba(255, 120, 120, 0.75), 0 4u 14u rgba(0, 0, 0, 0.55);
  opacity: 0; transform: scale(0.6); transition: opacity 0.12s linear, transform 0.16s var(--sf-ease-spring), background 0.1s linear;
}
.sf-hud__cancel.is-on { opacity: 1; transform: none; }
.sf-hud__cancel.is-hot { transform: scale(1.14); color: #fff; background: radial-gradient(circle at 50% 35%, #ff7a6e, #c2262f 62%, #6e1019); box-shadow: 0 0 0 1px rgba(8, 13, 31, 0.9), 0 0 0 max(2px, 3u) #fff, 0 0 22u rgba(255, 93, 93, 0.95); }
.sf-hud__cancel > span { display: flex; flex-direction: column; align-items: center; gap: 1u; font-size: max(10px, 11u); font-weight: 800; letter-spacing: 0.1em; line-height: 1.1; }
.sf-hud__cancel .sf-i { width: calc(var(--d) * 0.36); height: calc(var(--d) * 0.36); }
/* 竖屏：屏幕窄，取消区正好落在摇杆正上方——往上抬一点，别和摇杆底盘叠在一起 */
@media (orientation: portrait) { .sf-hud__cancel { bottom: calc(var(--hud-sk) * 3.12); } }

/* 技能详情浮层：标签行 → 大白话(比正文大一号，主文字色) → 分隔线 → 数值行 → 详细描述(次文字色) */
.sf-tip .sf-hud-v { color: var(--sf-c-gold-200); font-weight: 700; }
.sf-tip .sf-hud-tiptags { display: flex; flex-wrap: wrap; align-items: center; gap: 4u 8u; margin: 4u 0 1u; }
.sf-tip .sf-hud-tipcast { font-size: var(--sf-fs-xs); color: var(--sf-c-text-3); letter-spacing: 0.06em; }
.sf-tip .sf-hud-tipbrief { margin: 4u 0 0; font-size: var(--sf-fs-md); font-weight: 700; line-height: 1.45; color: var(--sf-c-text); }
.sf-tip .sf-hud-tipline { display: flex; flex-wrap: wrap; gap: 3u 10u; margin: 2u 0 5u; font-size: var(--sf-fs-xs); color: var(--sf-c-cyan-300); }
.sf-tip .sf-hud-tipline .is-warn { color: #ff9c9c; }
.sf-tip .sf-hud-tipbrief + .sf-hud-tipline, .sf-tip .sf-hud-tipbrief + .sf-hud-tipdesc { margin-top: 7u; padding-top: 6u; box-shadow: inset 0 1px 0 var(--sf-c-line); }
.sf-tip .sf-hud-tipdesc { color: var(--sf-c-text-2); }
/* 手机横屏(屏高很小)：详细描述最多三行，其余完整 */
@media (max-height: 460px) and (orientation: landscape) {
  .sf-tip .sf-hud-tipdesc { display: -webkit-box; -webkit-box-orient: vertical; -webkit-line-clamp: 3; overflow: hidden; }
}
`);

function d$(n) {
    for (let t = 1; t <= 15; t++)
        if (lm(t)[n] >= 1) return t;
    return 1
}

function h$(n, t) {
    const e = Math.max(1, t);
    return ks(n.desc).replace(/\{(\w+)(%?)\}/g, (s, i, a) => {
        if (n.values[i] === void 0) return "";
        const o = Nh(n, i, e);
        return `<span class="sf-hud-v sf-num">${a==="%"?`${Math.round(o*100)}%`:Number.isInteger(o)?String(o):String(Math.round(o*100)/100)}</span>`
    })
}

function u$(n) {
    const t = n.passive;
    return `<div class="sf-tip__title"><span>${ks(t.name)}</span><span class="sf-tip__meta">被动</span></div><div class="sf-hud-tiptags">${ty("passive",t.tags)}</div>` + (t.brief ? `<div class="sf-hud-tipbrief">${ks(t.brief)}</div>` : "") + `<div class="sf-hud-tipdesc">${ks(t.desc)}</div>`
}

function p$(n) {
    Zn("sf-hud-skills", f$), Jx();
    const t = n.me.heroId,
        e = Se[t],
        s = z("div", "sf-hud__skills"),
        i = {},
        a = {},
        o = (p, g) => {
            p.style.setProperty("--x", N4[g].x.toFixed(3)), p.style.setProperty("--y", N4[g].y.toFixed(3)), (g === "recall" || g === "heal" || g === "flash") && (p.style.setProperty("--xp", F4[g].x.toFixed(3)), p.style.setProperty("--yp", F4[g].y.toFixed(3)))
        },
        r = e.attackType === "melee" ? Vt("kill") : e.role === "mage" ? Ar("mage") : Ar("marksman"),
        l = z("button", "sf-hud__sk is-atk", z("span", "sf-hud__atk-face", _e(r)), z("span", "sf-hud__key", N2.attack));
    l.type = "button", l.tabIndex = -1, l.dataset.btn = "attack", l.setAttribute("aria-label", "普通攻击"), o(l, "attack"), a.attack = l;
    for (const p of A3) {
        const g = p === "s1" || p === "s2" || p === "ult",
            y = z("span", "sf-hud__sk-face");
        y.innerHTML = cH(t, p);
        const v = z("b", "sf-hud__sk-sec sf-num"),
            _ = g ? z("span", "sf-hud__sk-pips") : null,
            k = [];
        if (_) {
            const w = e.skills[p].maxLevel;
            for (let T = 0; T < w; T++) {
                const E = z("i");
                k.push(E), _.appendChild(E)
            }
        }
        const M = g ? ck(p, e.skills[p].tags) : null;
        let S = null;
        M && (S = z("i", `sf-hud__sk-tag${p==="ult"?" is-ult":""}`, M.text), S.style.setProperty("--tag", lk(M.color)));
        const b = z("button", `sf-hud__sk ${p==="ult"?"is-ult":g?"":"is-sum"}`, y, z("i", "sf-hud__sk-cd"), z("span", "sf-hud__sk-mark is-mana", _e(Vt("mana"))), z("span", "sf-hud__sk-mark is-ban", _e(Vt("cancel"))), z("span", "sf-hud__sk-mark is-lock", _e(Vt("lock"))), v, z("i", "sf-hud__sk-fx"), _, z("span", "sf-hud__key", N2[p]), S, g ? null : z("i", "sf-hud__sk-name", ea[p].name));
        b.type = "button", b.tabIndex = -1, b.dataset.btn = p, b.setAttribute("aria-label", g ? `${z4[p]} ${e.skills[p].name}` : ea[p].name), o(b, p), a[p] = b, i[p] = {
            el: b,
            setCd: br(b, "--cd", 1 / 360),
            setSec: vo(v),
            setOnCd: is(b, "is-cd"),
            setLocked: is(b, "is-locked"),
            setNoMana: is(b, "is-nomana"),
            setForbid: is(b, "is-forbid"),
            pips: k,
            level: -1,
            wasCd: !1
        }
    }
    s.append(a.recall, a.heal, a.flash, a.s1, a.s2, a.ult, l);
    const c = z("div", "sf-hud__cancel", z("span", null, _e(Vt("close")), "取消"));
    s.appendChild(c);
    const f = is(s, "is-dead"),
        d = is(l, "is-forbid"),
        h = is(a.recall, "is-active"),
        u = is(a.heal, "is-active");
    let m = null;

    function x(p) {
        const g = n.me.skills[p],
            y = n.mode === "kbm" ? `<span class="sf-kbd">${N2[p]}</span>` : "",
            v = g.cd > .05 ? `<span class="is-warn">剩余 ${g.cd>=10?Math.ceil(g.cd):g.cd.toFixed(1)} 秒</span>` : "";
        if (p === "s1" || p === "s2" || p === "ult") {
            const M = e.skills[p],
                S = g.level,
                b = Math.max(0, Math.min(M.maxLevel, Math.max(1, S)) - 1),
                w = S > 0 && g.cdMax > 0 && g.cd > 0 ? g.cdMax : M.cooldown[b] * (1 - n.me.stats.cdr),
                T = S > 0 ? g.cost : M.manaCost[b],
                E = S > 0 ? `Lv.${S}/${M.maxLevel}` : `${d$(p)} 级解锁`,
                A = S > 0 && n.me.mana < T ? '<span class="is-warn">法力不足</span>' : "",
                C = M.brief || M.tags?.length ? `<div class="sf-hud-tiptags">${ty(p,M.tags)}<span class="sf-hud-tipcast">${X1(M.cast)}</span></div>` : "",
                R = C ? Y1(M.cast) : OB(M.cast);
            return `<div class="sf-tip__title"><span>${ks(M.name)}</span><span class="sf-tip__meta sf-num">${z4[p]} · ${E}</span></div>` + C + (M.brief ? `<div class="sf-hud-tipbrief">${ks(M.brief)}</div>` : "") + `<div class="sf-hud-tipline"><span>冷却 <b class="sf-num">${Math.round(w*10)/10}</b> 秒</span><span>消耗 <b class="sf-num">${T}</b> 法力</span>${R?`<span>${R}</span>`:""}${v}${A}${y}</div><div class="sf-hud-tipdesc">${h$(M,S)}</div>`
        }
        const _ = ea[p],
            k = Y1(J8[p]);
        return `<div class="sf-tip__title"><span>${ks(_.name)}</span><span class="sf-tip__meta">通用技能</span></div><div class="sf-hud-tipbrief">${ks(_.brief)}</div><div class="sf-hud-tipline"><span>冷却 <b class="sf-num">${_.cooldown}</b> 秒</span>${k?`<span>${k}</span>`:""}${v}${y}</div><div class="sf-hud-tipdesc">${ks(_.desc)}</div>`
    }
    return {
        el: s,
        buttons: a,
        cancelZone: c,
        tipHtml: x,
        setDown(p, g) {
            a[p].classList.toggle("is-down", g)
        },
        setAiming(p, g) {
            m && m !== p && a[m].classList.remove("is-aim"), m = p, p && a[p].classList.add("is-aim"), c.classList.toggle("is-on", !!p && g), (!p || !g) && c.classList.remove("is-hot")
        },
        setCancelHot(p) {
            c.classList.toggle("is-hot", p)
        },
        update(p) {
            const g = p.me;
            f(!g.alive);
            let y = !1,
                v = !1,
                _ = !1,
                k = !1;
            for (const M of g.buffs) M.id === "stun" || M.id === "airborne" ? y = !0 : M.id === "silence" ? v = !0 : M.id === "recall" ? _ = !0 : M.id === "restore" && (k = !0);
            d(g.alive && y), h(_), u(k);
            for (const M of A3) {
                const S = i[M],
                    b = g.skills[M],
                    w = b.cd > .03,
                    T = b.level <= 0;
                if (S.setOnCd(w), w ? (S.setCd(b.cdMax > 0 ? Ef(b.cd / b.cdMax) : 1), S.setSec(b.cd >= 9.95 ? String(Math.ceil(b.cd)) : b.cd.toFixed(1))) : (S.setSec(""), S.wasCd && g.alive && uo(S.el, "is-ready")), S.wasCd = w, S.setLocked(T), S.setNoMana(!T && b.cost > 0 && g.mana < b.cost), S.setForbid(g.alive && !T && (y || v)), b.level !== S.level) {
                    for (let E = 0; E < S.pips.length; E++) S.pips[E].classList.toggle("is-on", E < b.level);
                    S.level >= 0 && b.level > S.level && uo(S.el, "is-lvup"), S.level = b.level
                }
            }
        }
    }
}

function Cd(n, t) {
    return t === "s1" || t === "s2" || t === "ult" ? Se[n.heroId].skills[t].cast : J8[t]
}

function m$(n) {
    return n.type !== "self" || n.radius > 0
}

function U4(n) {
    return n.type === "self" ? n.radius > 0 ? {
        kind: "self",
        radius: n.radius
    } : null : n.type === "target" ? {
        kind: "target",
        targetId: -1,
        range: n.range
    } : {
        kind: "self",
        radius: n.range
    }
}
const yk = 1;

function C3(n, t, e, s, i, a, o = 0) {
    const r = n.me;
    let l = -1,
        c = 1 / 0;
    for (const f of n.state.heroes) {
        if (f.team === n.team || !f.alive || !f.visible[n.team]) continue;
        const d = f.pos.x - r.pos.x,
            h = f.pos.y - r.pos.y,
            u = Math.hypot(d, h);
        if (u > s + f.radius + yk) continue;
        let m = !1;
        for (const p of f.buffs) p.id === "untargetable" && (m = !0);
        if (m) continue;
        let x;
        if (a) {
            const p = Math.hypot(f.pos.x - a.x, f.pos.y - a.y);
            if (p > o + f.radius) continue;
            x = p
        } else {
            const p = u > 1e-4 ? (d * t + h * e) / u : 1,
                g = Math.acos(Math.max(-1, Math.min(1, p)));
            if (g > i) continue;
            x = g * 12 + u
        }
        x < c && (c = x, l = f.id)
    }
    return l
}
const vk = Math.PI / 180;

function bk(n, t, e, s, i) {
    const a = n.me,
        o = {
            x: e,
            y: s
        };
    switch (t.type) {
        case "direction":
            return {
                indicator: {
                    kind: "direction",
                    dir: o,
                    range: t.range,
                    width: t.width
                }, dir: o
            };
        case "cone":
            return {
                indicator: {
                    kind: "cone",
                    dir: o,
                    range: t.range,
                    angle: t.angle
                }, dir: o
            };
        case "position": {
            const r = t.range * Math.max(0, Math.min(1, i)),
                l = {
                    x: a.pos.x + e * r,
                    y: a.pos.y + s * r
                };
            return {
                indicator: {
                    kind: "position",
                    pos: l,
                    range: t.range,
                    radius: t.radius
                },
                pos: l
            }
        }
        case "target": {
            const r = C3(n, e, s, t.range, 50 * vk);
            return r >= 0 ? {
                indicator: {
                    kind: "target",
                    targetId: r,
                    range: t.range
                },
                targetId: r
            } : {
                indicator: {
                    kind: "target",
                    targetId: -1,
                    range: t.range
                }
            }
        }
        default:
            return {
                indicator: {
                    kind: "self",
                    radius: t.radius
                }
            }
    }
}

function g$(n, t, e, s) {
    const i = n.me;
    let a = e.x - i.pos.x,
        o = e.y - i.pos.y;
    const r = Math.hypot(a, o);
    if (r > .001 ? (a /= r, o /= r) : (a = Math.cos(i.facing), o = Math.sin(i.facing)), t.type === "position") {
        const l = Math.min(r, t.range),
            c = {
                x: i.pos.x + a * l,
                y: i.pos.y + o * l
            };
        return {
            indicator: {
                kind: "position",
                pos: c,
                range: t.range,
                radius: t.radius
            },
            pos: c
        }
    }
    if (t.type === "target") {
        let l = -1;
        const c = s >= 0 ? n.hero(s) : void 0;
        return c && c.team !== n.team && c.alive && Math.hypot(c.pos.x - i.pos.x, c.pos.y - i.pos.y) <= t.range + c.radius + yk && (l = c.id), l < 0 && (l = C3(n, a, o, t.range, 0, e, 3.5)), l < 0 && (l = C3(n, a, o, t.range, 22 * vk)), l >= 0 ? {
            indicator: {
                kind: "target",
                targetId: l,
                range: t.range
            },
            targetId: l
        } : {
            indicator: {
                kind: "target",
                targetId: -1,
                range: t.range
            }
        }
    }
    return bk(n, t, a, o, 1)
}
const _k = 400;

function x$(n, t, e = _k) {
    const s = t - n;
    return !Number.isFinite(s) || s < 0 ? !0 : s <= e
}
const y$ = Jn(`
/* 虚拟摇杆：空闲时半透明停在左下角提示位置；按下后跳到手指处 */
.sf-hud__joy { position: absolute; z-index: 2; left: calc(var(--hud-l) + var(--hud-sk) * 1.85); bottom: calc(var(--hud-b) + var(--hud-lift) + var(--hud-sk) * 1.65); width: 0; height: 0; pointer-events: none; display: none; opacity: 0.55; transition: opacity 0.25s linear; }
.sf-hud--touch .sf-hud__joy { display: block; }
.sf-hud__joy.is-active { opacity: 1; transition: none; }
.sf-hud.is-dead .sf-hud__joy { filter: grayscale(1); opacity: 0.35; }
.sf-hud__joy-base {
  --d: calc(var(--hud-sk) * 2.3); position: absolute; left: calc(var(--d) / -2); top: calc(var(--d) / -2); width: var(--d); height: var(--d); border-radius: 50%;
  background: radial-gradient(circle, rgba(40, 64, 124, 0.16) 0, rgba(8, 13, 31, 0.42) 60%, rgba(8, 13, 31, 0.6) 100%);
  box-shadow: inset 0 0 0 1.5px rgba(232, 199, 122, 0.6), inset 0 0 0 max(5px, 7u) rgba(8, 13, 31, 0.28), inset 0 0 0 max(6px, 8u) rgba(143, 233, 255, 0.22), 0 4u 18u rgba(2, 4, 12, 0.4);
}
/* 四个方向刻度 */
.sf-hud__joy-base::before { content: ''; position: absolute; inset: 9%; border-radius: 50%;
  background: conic-gradient(from -6deg, rgba(255, 231, 173, 0.85) 0 12deg, transparent 12deg 90deg, rgba(255, 231, 173, 0.85) 90deg 102deg, transparent 102deg 180deg, rgba(255, 231, 173, 0.85) 180deg 192deg, transparent 192deg 270deg, rgba(255, 231, 173, 0.85) 270deg 282deg, transparent 282deg 360deg);
  -webkit-mask-image: radial-gradient(circle closest-side, transparent 0, transparent 86%, #000 88%); mask-image: radial-gradient(circle closest-side, transparent 0, transparent 86%, #000 88%); }
.sf-hud__joy-knob {
  --d: calc(var(--hud-sk) * 0.98); position: absolute; left: calc(var(--d) / -2); top: calc(var(--d) / -2); width: var(--d); height: var(--d); border-radius: 50%; will-change: transform;
  background: radial-gradient(circle at 40% 30%, #7fa2ee, #27459a 52%, #0d1a44);
  box-shadow: 0 0 0 1px rgba(8, 13, 31, 0.9), 0 0 0 max(2px, 2.5u) rgba(255, 231, 173, 0.9), 0 3u 10u rgba(0, 0, 0, 0.5), inset 0 2px 0 rgba(255, 255, 255, 0.32);
}
.sf-hud__joy.is-active .sf-hud__joy-knob { box-shadow: 0 0 0 1px rgba(8, 13, 31, 0.9), 0 0 0 max(2px, 2.5u) #fff4d6, 0 0 20u rgba(92, 214, 247, 0.75), inset 0 2px 0 rgba(255, 255, 255, 0.4); }
`),
    v$ = Math.cos(7 * Math.PI / 180),
    b$ = .08,
    _$ = .15,
    O4 = 12,
    B4 = 8,
    w$ = .09,
    M$ = .5,
    Wp = 8,
    k$ = {
        KeyQ: "s1",
        KeyE: "s2",
        KeyR: "ult"
    },
    S$ = new Set(["KeyW", "KeyA", "KeyS", "KeyD", "ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight", "Space", "KeyJ", "KeyQ", "KeyE", "KeyR", "KeyF", "KeyG", "KeyB", "KeyP", "Tab"]),
    B2 = (n, t) => Math.abs(n.x - t.x) < 1e-4 && Math.abs(n.y - t.y) < 1e-4;

function T$(n, t) {
    if (n === t) return !0;
    if (!n || !t || n.kind !== t.kind || !!n.cancel != !!t.cancel || !!n.pointer != !!t.pointer) return !1;
    switch (n.kind) {
        case "direction":
            return t.kind === "direction" && n.range === t.range && n.width === t.width && B2(n.dir, t.dir);
        case "cone":
            return t.kind === "cone" && n.range === t.range && n.angle === t.angle && B2(n.dir, t.dir);
        case "position":
            return t.kind === "position" && n.range === t.range && n.radius === t.radius && B2(n.pos, t.pos);
        case "target":
            return t.kind === "target" && n.range === t.range && n.targetId === t.targetId;
        default:
            return t.kind === "self" && n.radius === t.radius
    }
}

function E$(n) {
    return n ?? ey()
}

function A$(n, t) {
    Zn("sf-hud-input", y$);
    const {
        host: e,
        root: s
    } = n, {
        field: i,
        skills: a
    } = t, o = () => performance.now() / 1e3, r = [], l = (O, Y, gt, ft) => {
        O.addEventListener(Y, gt, ft), r.push(() => O.removeEventListener(Y, gt, ft))
    }, c = (O, Y, gt) => {
        window.addEventListener(O, Y, gt), r.push(() => window.removeEventListener(O, Y, gt))
    }, f = O => e.command(O), d = O => {
        t.forced || (O === "touch" || O === "pen" ? t.setMode("touch") : O === "mouse" && t.setMode("kbm"))
    }, h = O => O.pointerType !== "mouse" || t.forced === "touch", u = {
        up: !1,
        down: !1,
        left: !1,
        right: !1
    };
    let m = null,
        x = 0,
        p = 0,
        g = 0,
        y = 0,
        v = 0,
        _ = 0,
        k = -1;
    const M = z("div", "sf-hud__joy-knob"),
        S = z("div", "sf-hud__joy", z("div", "sf-hud__joy-base"), M);

    function b() {
        if (n.inputBlocked()) return;
        let O = g,
            Y = y;
        m === null && (O = (u.right ? 1 : 0) - (u.left ? 1 : 0), Y = (u.down ? 1 : 0) - (u.up ? 1 : 0), O !== 0 && Y !== 0 && (O *= Math.SQRT1_2, Y *= Math.SQRT1_2));
        const gt = O === 0 && Y === 0,
            ft = v === 0 && _ === 0;
        if (gt) {
            ft || (v = _ = 0, f({
                type: "move",
                dir: {
                    x: 0,
                    y: 0
                }
            }));
            return
        }
        const _t = o();
        (ft || O * v + Y * _ < v$ || _t - k >= b$) && (v = O, _ = Y, k = _t, f({
            type: "move",
            dir: {
                x: O,
                y: Y
            }
        }))
    }
    const w = () => a.buttons.s1.offsetWidth || 56;

    function T(O) {
        m = O.pointerId;
        const Y = s.getBoundingClientRect();
        x = O.clientX, p = O.clientY, g = y = 0, S.style.left = `${x-Y.left}px`, S.style.top = `${p-Y.top}px`, S.style.bottom = "auto", M.style.transform = "", S.classList.add("is-active");
        try {
            i.setPointerCapture(O.pointerId)
        } catch {}
    }

    function E(O) {
        const Y = w() * 1.05;
        let gt = O.clientX - x,
            ft = O.clientY - p,
            _t = Math.hypot(gt, ft);
        if (_t > Y) {
            const Dt = (_t - Y) / _t;
            x += gt * Dt, p += ft * Dt;
            const zt = s.getBoundingClientRect();
            S.style.left = `${x-zt.left}px`, S.style.top = `${p-zt.top}px`, gt = O.clientX - x, ft = O.clientY - p, _t = Y
        }
        M.style.transform = `translate(${gt.toFixed(1)}px, ${ft.toFixed(1)}px)`, _t < Y * .14 ? g = y = 0 : (g = gt / _t, y = ft / _t), b()
    }

    function A() {
        m !== null && (m = null, g = y = 0, S.classList.remove("is-active"), S.style.left = "", S.style.top = "", S.style.bottom = "", M.style.transform = "", b())
    }

    function C(O) {
        const Y = s.getBoundingClientRect(),
            gt = (O.clientX - Y.left) / Math.max(1, Y.width),
            ft = (O.clientY - Y.top) / Math.max(1, Y.height);
        return Y.height >= Y.width ? gt < .56 && ft > .45 : gt < .5 && ft > .3
    }
    let R = null,
        I = null;
    const P = O => {
        T$(O, I) || (I = O, e.setAim(O))
    };

    function F(O) {
        O === null || R !== O || (R = null, P(null), a.setAiming(null, !1))
    }

    function L(O, Y) {
        if (n.inputBlocked()) return;
        if (n.me.skills[O].level <= 0) {
            n.toast("技能尚未学会", "warn"), e.audio.ui("error");
            return
        }
        const gt = {
            type: "cast",
            slot: O
        };
        Y && (Y.dir && (gt.dir = Y.dir), Y.pos && (gt.pos = Y.pos), Y.targetId !== void 0 && (gt.targetId = Y.targetId)), f(gt)
    }
    const B = new Set;
    let G = -1;

    function q() {
        n.inputBlocked() || (G = o(), f({
            type: "attack"
        }))
    }
    const et = new Map;
    let ct = null;

    function rt(O, Y) {
        if (!ct) return !1;
        const gt = ct.left + ct.width / 2,
            ft = ct.top + ct.height / 2;
        return Math.hypot(O - gt, Y - ft) <= ct.width / 2 * 1.2
    }

    function mt(O) {
        const Y = w(),
            gt = s.getBoundingClientRect();
        let ft = 1 / 0;
        return O.nx > .001 ? ft = Math.min(ft, (gt.right - Wp - O.x0) / O.nx) : O.nx < -.001 && (ft = Math.min(ft, (O.x0 - gt.left - Wp) / -O.nx)), O.ny > .001 ? ft = Math.min(ft, (gt.bottom - Wp - O.y0) / O.ny) : O.ny < -.001 && (ft = Math.min(ft, (O.y0 - gt.top - Wp) / -O.ny)), Math.max(Y * .45, Math.min(Y * 1.15, ft))
    }

    function nt(O) {
        if (O.btn === "attack" || O.state !== "aim") return;
        const Y = bk(n, Cd(n.me, O.btn), O.nx, O.ny, O.mag);
        O.cancel && (Y.indicator.cancel = !0), O.sol = Y, P(Y.indicator)
    }

    function H(O, Y, gt = Number.NaN) {
        if (window.clearTimeout(O.timer), et.delete(O.id), a.setDown(O.btn, !1), O.btn === "attack") {
            B.delete(O.id);
            return
        }
        const ft = O.btn,
            _t = a.buttons[ft];
        if (O.state === "aim") {
            const Dt = O.sol,
                zt = O.cancel;
            F(O.id), Y && !zt && L(ft, Dt);
            return
        }
        F(O.id), !(O.state === "void" || !Y) && (!O.touch || x$(O.t0, gt) ? (O.state === "info" && Fp(_t) && zi(), L(ft, null)) : O.state === "press" && T2(_t, a.tipHtml(ft), 4200))
    }

    function st(O) {
        const Y = a.buttons[O];
        l(Y, "pointerdown", ft => {
            if (ft.pointerType === "mouse" && ft.button !== 0 || (ft.preventDefault(), !n.enabled || et.has(ft.pointerId))) return;
            try {
                Y.setPointerCapture(ft.pointerId)
            } catch {}
            const _t = ft.pointerType !== "mouse",
                Dt = {
                    id: ft.pointerId,
                    btn: O,
                    x0: ft.clientX,
                    y0: ft.clientY,
                    t0: ft.timeStamp,
                    state: "press",
                    timer: 0,
                    touch: _t,
                    nx: 0,
                    ny: -1,
                    mag: 0,
                    sol: null,
                    cancel: !1
                };
            if (et.set(ft.pointerId, Dt), a.setDown(O, !0), O === "attack") {
                B.add(ft.pointerId), q();
                return
            }
            _t && (Dt.timer = window.setTimeout(() => {
                if (Dt.state !== "press" || !et.has(Dt.id)) return;
                Dt.state = "info", T2(Y, a.tipHtml(O), 4200);
                const zt = Cd(n.me, O),
                    Ot = U4(zt);
                Ot && R === null && !n.inputBlocked() && n.me.skills[O].level > 0 && (R = Dt.id, P(Ot))
            }, _k))
        }), l(Y, "pointermove", ft => {
            const _t = et.get(ft.pointerId);
            if (!_t || _t.btn === "attack") return;
            const Dt = _t.btn,
                zt = ft.clientX - _t.x0,
                Ot = ft.clientY - _t.y0,
                Jt = Math.hypot(zt, Ot);
            if (_t.state !== "void") {
                if (_t.state !== "aim") {
                    if (Jt < (_t.touch ? O4 : B4)) return;
                    const ue = Cd(n.me, Dt);
                    if (!m$(ue)) {
                        Jt >= Math.max(_t.touch ? O4 : B4, Y.offsetWidth * M$) && (window.clearTimeout(_t.timer), Fp(Y) && zi(), F(_t.id), _t.state = "void", a.setDown(Dt, !1));
                        return
                    }
                    if (!(R === null || R === _t.id) || n.inputBlocked() || n.me.skills[Dt].level <= 0) return;
                    window.clearTimeout(_t.timer), Fp(Y) && zi(), _t.state = "aim", R = _t.id, a.setAiming(Dt, !0), ct = a.cancelZone.getBoundingClientRect()
                }
                Jt > .5 && (_t.nx = zt / Jt, _t.ny = Ot / Jt), _t.mag = Jt / mt(_t), _t.cancel = rt(ft.clientX, ft.clientY), a.setCancelHot(_t.cancel), nt(_t)
            }
        });
        const gt = (ft, _t) => {
            const Dt = et.get(ft.pointerId);
            Dt && H(Dt, _t, ft.timeStamp)
        };
        l(Y, "pointerup", ft => gt(ft, !0)), l(Y, "pointercancel", ft => gt(ft, !1)), l(Y, "lostpointercapture", ft => {
            ft.target === Y && gt(ft, !1)
        }), l(Y, "pointerenter", ft => {
            ft.pointerType !== "mouse" || et.size > 0 || T2(Y, O === "attack" ? '<div class="sf-tip__title"><span>普通攻击</span></div><div>自动选择目标：优先射程内的敌方英雄，其次残血小兵、防御塔与野怪。按住可连续攻击。</div>' : a.tipHtml(O))
        }), l(Y, "pointerleave", ft => {
            ft.pointerType === "mouse" && Fp(Y) && zi()
        })
    }
    st("attack");
    for (const O of A3) st(O);
    let tt = null;
    const it = {
        x: 0,
        y: 0,
        known: !1
    };

    function D() {
        if (!tt) return null;
        const O = Cd(n.me, tt.slot),
            Y = it.known ? e.screenToGround(it.x, it.y) : null;
        if (!Y) return null;
        const gt = O.type === "target" ? e.pickUnit(it.x, it.y) : -1;
        return g$(n, O, Y, gt)
    }

    function Q() {
        if (!tt) return;
        const O = D(),
            Y = O ? O.indicator : U4(Cd(n.me, tt.slot));
        Y && (Y.pointer = !0), P(Y)
    }

    function $() {
        tt && (a.setDown(tt.slot, !1), tt = null, F("key"))
    }

    function ut(O, Y) {
        if (!n.inputBlocked()) {
            if (n.me.skills[O].level <= 0) {
                n.toast("技能尚未学会", "warn"), e.audio.ui("error");
                return
            }
            R !== null && R !== "key" || (tt && a.setDown(tt.slot, !1), tt = {
                slot: O,
                code: Y
            }, R = "key", a.setDown(O, !0), a.setAiming(O, !1), Q())
        }
    }

    function N() {
        $();
        for (const O of et.values()) O.btn === "attack" || O.state !== "aim" && O.state !== "info" || (window.clearTimeout(O.timer), F(O.id), O.state = "void")
    }

    function J() {
        if (!it.known) return null;
        const O = e.screenToGround(it.x, it.y);
        if (!O) return null;
        const Y = O.x - n.me.pos.x,
            gt = O.y - n.me.pos.y,
            ft = Math.hypot(Y, gt);
        return ft > .001 ? {
            x: Y / ft,
            y: gt / ft
        } : null
    }
    let Z = null,
        ot = -1;

    function j(O) {
        if (O < 0) return !1;
        const Y = n.unit(O);
        return !!Y && Y.alive && Y.team !== n.team
    }
    l(s, "pointerdown", O => d(O.pointerType), {
        capture: !0
    }), l(i, "pointerdown", O => {
        if (n.enabled) {
            if (h(O)) {
                if (O.pointerType === "mouse" && O.button !== 0) return;
                m === null && C(O) && (O.preventDefault(), T(O));
                return
            }
            if (O.preventDefault(), O.button === 2) {
                if (R !== null) {
                    N();
                    return
                }
                if (n.inputBlocked()) return;
                const Y = e.pickUnit(O.clientX, O.clientY);
                if (j(Y)) {
                    f({
                        type: "attack",
                        targetId: Y
                    }), z2(s, O.clientX, O.clientY, !0);
                    return
                }
                const gt = e.screenToGround(O.clientX, O.clientY);
                if (!gt) return;
                f({
                    type: "moveTo",
                    pos: gt
                }), z2(s, O.clientX, O.clientY, !1), Z = O.pointerId, ot = o();
                try {
                    i.setPointerCapture(O.pointerId)
                } catch {}
            } else if (O.button === 0) {
                if (n.inputBlocked()) return;
                const Y = e.pickUnit(O.clientX, O.clientY);
                j(Y) && (f({
                    type: "attack",
                    targetId: Y
                }), z2(s, O.clientX, O.clientY, !0))
            }
        }
    }), l(i, "pointermove", O => {
        if (O.pointerId === m) {
            E(O);
            return
        }
        if (O.pointerId === Z && !n.inputBlocked()) {
            const Y = o();
            if (Y - ot < w$) return;
            const gt = e.screenToGround(O.clientX, O.clientY);
            if (!gt) return;
            ot = Y, f({
                type: "moveTo",
                pos: gt
            })
        }
    });
    const at = O => {
        O.pointerId === m && A(), O.pointerId === Z && (Z = null)
    };
    l(i, "pointerup", at), l(i, "pointercancel", at), l(i, "lostpointercapture", at), c("pointermove", O => {
        O.pointerType === "mouse" && (it.x = O.clientX, it.y = O.clientY, it.known = !0, tt && Q())
    });

    function Rt(O, Y) {
        switch (O) {
            case "KeyW":
            case "ArrowUp":
                return u.up = Y, !0;
            case "KeyS":
            case "ArrowDown":
                return u.down = Y, !0;
            case "KeyA":
            case "ArrowLeft":
                return u.left = Y, !0;
            case "KeyD":
            case "ArrowRight":
                return u.right = Y, !0;
            default:
                return !1
        }
    }
    const kt = O => {
        const Y = O.target;
        return Y instanceof HTMLInputElement || Y instanceof HTMLTextAreaElement || Y instanceof HTMLSelectElement
    };
    c("keydown", O => {
        if (!n.enabled || Sf() || kt(O) || O.ctrlKey || O.metaKey || O.altKey) return;
        const Y = O.code;
        if (!t.forced && S$.has(Y) && t.setMode("kbm"), Rt(Y, !0)) {
            O.preventDefault(), b();
            return
        }
        switch (Y) {
            case "Space":
            case "KeyJ":
                if (O.preventDefault(), O.repeat) return;
                B.add(Y), a.setDown("attack", !0), q();
                break;
            case "KeyQ":
            case "KeyE":
            case "KeyR":
                if (O.repeat) return;
                ut(k$[Y], Y);
                break;
            case "KeyF": {
                if (O.repeat || n.inputBlocked()) return;
                const gt = J();
                L("flash", gt ? {
                    dir: gt
                } : null);
                break
            }
            case "KeyG":
                O.repeat || L("heal", null);
                break;
            case "KeyB":
                O.repeat || L("recall", null);
                break;
            case "Tab":
                O.preventDefault(), !O.repeat && !n.actions.isScoreboardPinned() && n.actions.setScoreboard(!0, !1);
                break;
            case "KeyP":
                O.repeat || (e.audio.ui("click"), n.actions.toggleShop());
                break;
            case "Escape":
                if (O.preventDefault(), O.repeat) return;
                R !== null ? N() : n.actions.isShopOpen() ? (e.audio.ui("back"), n.actions.setShop(!1)) : n.actions.isScoreboardPinned() ? n.actions.setScoreboard(!1, !1) : n.actions.openSettings();
                break
        }
    }), c("keyup", O => {
        const Y = O.code;
        if (Rt(Y, !1)) {
            b();
            return
        }
        if (Y === "Space" || Y === "KeyJ") B.delete(Y), !B.has("Space") && !B.has("KeyJ") && a.setDown("attack", !1);
        else if (tt && tt.code === Y) {
            const gt = tt.slot,
                ft = D();
            $(), Sf() || L(gt, ft)
        } else Y === "Tab" && (n.actions.isScoreboardPinned() || n.actions.setScoreboard(!1, !1))
    });

    function V() {
        u.up = u.down = u.left = u.right = !1;
        for (const Y of Array.from(et.values())) H(Y, !1);
        B.clear(), a.setDown("attack", !1), $(), F(R), Z = null;
        const O = m !== null;
        A(), O || b(), n.actions.isScoreboardPinned() || n.actions.setScoreboard(!1, !1)
    }
    c("blur", V);
    const U = () => {
        document.hidden && V()
    };
    document.addEventListener("visibilitychange", U), r.push(() => document.removeEventListener("visibilitychange", U)), l(s, "contextmenu", O => O.preventDefault()), l(s, "touchmove", O => {
        O.target instanceof Element && O.target.closest(".sf-scroll, input") || O.cancelable && O.preventDefault()
    }, {
        passive: !1
    });
    const ht = O => O.preventDefault();
    for (const O of ["gesturestart", "gesturechange", "gestureend"]) s.addEventListener(O, ht), r.push(() => s.removeEventListener(O, ht));
    l(s, "dblclick", O => {
        O.target instanceof Element && O.target.closest(".sf-hud__card") || O.preventDefault()
    }), l(s, "selectstart", O => O.preventDefault());
    let lt = n.inputBlocked();
    return {
        joystick: S,
        reset: V,
        isAiming: () => R !== null,
        cancelAim: N,
        update(O) {
            const Y = O.inputBlocked();
            if (Y !== lt && (lt = Y, Y && (N(), v = _ = 0)), !Y) {
                if (b(), B.size > 0 && o() - G >= _$ && q(), tt) Q();
                else if (typeof R == "number") {
                    const gt = et.get(R);
                    gt && nt(gt)
                }
            }
        },
        onMode() {
            m !== null && A()
        },
        dispose() {
            V();
            for (const O of r) O();
            r.length = 0, zi()
        }
    }
}
const R$ = Jn(`
.sf-hud__banner-wrap { position: absolute; left: 0; right: 0; top: calc(var(--hud-t) + max(54px, 64u)); z-index: 4; display: flex; justify-content: center; pointer-events: none; }
.sf-hud__banner {
  --tone: 92, 214, 247; --fs: max(14px, 17u); --face: 0px;
  position: relative; isolation: isolate; display: flex; align-items: center; justify-content: center; gap: 12u; min-width: min(300u, 80vw); max-width: 96vw; padding: 5u 64u 6u;
  animation: sf-hud-bn-in 0.4s var(--sf-ease-out) both;
}
.sf-hud__banner.is-ally { --tone: 77, 163, 255; }
.sf-hud__banner.is-foe { --tone: 255, 93, 93; }
.sf-hud__banner.is-out { animation: sf-hud-bn-out 0.22s var(--sf-ease-in) both; }
/* 底带：中间实、两端渐隐；上沿一道亮的星轨线，下沿一道淡的。
   底色留两成通透：镜头拉近后，英雄以北十来米的敌人正好在横幅后面，不能被盖死 */
.sf-hud__banner::before {
  content: ''; position: absolute; inset: 0; z-index: -1;
  background:
    linear-gradient(90deg, rgba(255, 231, 173, 0), rgba(255, 231, 173, 0.95) 28%, #fff4d6 50%, rgba(255, 231, 173, 0.95) 72%, rgba(255, 231, 173, 0)) left top / 100% 1.5px no-repeat,
    linear-gradient(90deg, rgba(255, 231, 173, 0), rgba(255, 231, 173, 0.6) 30%, rgba(255, 231, 173, 0.6) 70%, rgba(255, 231, 173, 0)) left bottom / 100% 1px no-repeat,
    linear-gradient(90deg, rgba(var(--tone), 0), rgba(var(--tone), 0.36) 20%, rgba(8, 13, 31, 0.8) 40%, rgba(8, 13, 31, 0.8) 60%, rgba(var(--tone), 0.36) 80%, rgba(var(--tone), 0));
}
/* 上沿正中的菱形星 */
.sf-hud__banner::after {
  content: ''; position: absolute; left: 50%; top: 0; width: 9u; height: 9u; margin: -4.5u 0 0 -4.5u; transform: rotate(45deg);
  background: linear-gradient(135deg, #fff4d6, #e0b160); box-shadow: 0 0 10u rgba(255, 214, 130, 0.9);
}
.sf-hud__banner-text { display: flex; flex-direction: column; align-items: center; min-width: 0; }
.sf-hud__banner-title {
  margin: 0; font-weight: 900; font-size: var(--fs); line-height: 1.22; letter-spacing: 0.22em; margin-right: -0.22em; white-space: nowrap;
  animation: sf-hud-bn-slam 0.5s var(--sf-ease-out) both;
}
/* 中立播报(开战/兵线/野怪现身)：青白色的星辉金属字 */
.sf-hud__banner.is-neutral .sf-hud__banner-title {
  background-image: linear-gradient(180deg, #ffffff 0%, #d9f8ff 30%, #7fdcf5 54%, #2b8fb8 62%, #a5ebff 82%, #f0fdff 100%);
  filter: drop-shadow(0 1u 0 rgba(6, 30, 48, 0.9)) drop-shadow(0 3u 8u rgba(0, 0, 0, 0.55));
}
.sf-hud__banner.is-foe .sf-hud__banner-title {
  background-image: linear-gradient(180deg, #fff3ee 0%, #ffc2b3 28%, #f25b50 54%, #9c1f2b 62%, #ff8d7a 82%, #ffe6dd 100%);
  filter: drop-shadow(0 1u 0 rgba(60, 6, 12, 0.9)) drop-shadow(0 3u 8u rgba(0, 0, 0, 0.55));
}
.sf-hud__banner-sub { display: flex; flex-wrap: wrap; align-items: center; justify-content: center; gap: 0 5u; margin-top: 1u; font-size: var(--sf-fs-sm); font-weight: 600; line-height: 1.35; color: var(--sf-c-text); text-align: center; text-shadow: var(--hud-shadow-text); }
/* 每一段自己不折行，放不下时整段换到下一行 */
.sf-hud__banner-sub > * { white-space: nowrap; }
.sf-hud__banner-sub .is-dim { color: var(--sf-c-text-2); font-weight: 600; }
.sf-hud__banner-sub .is-blue { color: #9ccfff; font-weight: 800; }
.sf-hud__banner-sub .is-red { color: #ff9c9c; font-weight: 800; }
.sf-hud__banner-sub .is-me { color: var(--sf-c-me); font-weight: 800; }
.sf-hud__banner-sub .is-gold { display: inline-flex; align-items: center; gap: 2u; color: var(--sf-c-gold-200); font-weight: 800; }
.sf-hud__banner-sub .sf-i { width: 1.1em; height: 1.1em; vertical-align: 0; }
.sf-hud__banner-face { position: absolute; top: 50%; display: grid; place-items: center; width: var(--face); height: var(--face); margin-top: calc(var(--face) / -2); }
.sf-hud__banner-face.is-l { left: 6u; animation: sf-hud-bn-face-l 0.45s var(--sf-ease-spring) both; }
.sf-hud__banner-face.is-r { right: 6u; animation: sf-hud-bn-face-r 0.45s var(--sf-ease-spring) 0.08s both; }
.sf-hud__banner-face .sf-hud__face { --sz: var(--face); box-shadow: 0 0 0 max(2px, 2.5u) var(--ring), 0 0 0 max(3px, 4u) rgba(8, 13, 31, 0.9), 0 0 14u rgba(var(--tone), 0.8); }
/* 被杀者头像上划一道 */
.sf-hud__banner-face.is-r.is-slain::after { content: ''; position: absolute; left: -8%; right: -8%; top: 50%; height: max(2px, 3u); margin-top: -1.5u; border-radius: 2u; transform: rotate(-38deg); background: linear-gradient(90deg, rgba(255, 255, 255, 0), #fff 30%, #ff8d8d 70%, rgba(255, 93, 93, 0)); box-shadow: 0 0 8u rgba(255, 93, 93, 0.9); }

/* ── 强度分级 ── */
.sf-hud__banner.is-t2 { --fs: min(max(17px, 23u), 6vw); --face: max(34px, 42u); padding: 6u 70u 7u; }
.sf-hud__banner.is-t3 { --fs: min(max(22px, 32u), 7.4vw); --face: max(42px, 54u); padding: 7u 84u 8u; min-width: min(380u, 90vw); }
.sf-hud__banner.is-t4 { --fs: min(max(27px, 42u), 7.6vw); --face: max(48px, 64u); padding: 8u 96u 10u; min-width: min(460u, 94vw); }
.sf-hud__banner.is-t4 .sf-hud__banner-title { letter-spacing: 0.3em; margin-right: -0.3em; }
.sf-hud__banner.is-noface { padding-left: 44u; padding-right: 44u; }
/* 3 级起：标题后面一轮放射光；4 级再加闪烁星点与标题扫光 */
.sf-hud__banner-rays {
  --r: max(110px, 190u); position: absolute; left: 50%; top: 50%; z-index: -2; width: calc(var(--r) * 2); height: calc(var(--r) * 2); margin: calc(var(--r) * -1) 0 0 calc(var(--r) * -1); border-radius: 50%; display: none;
  background: repeating-conic-gradient(from 0deg, rgba(255, 226, 160, 0.34) 0deg 4deg, rgba(255, 226, 160, 0) 4deg 12deg);
  -webkit-mask-image: radial-gradient(ellipse 100% 46% at center, #000 0, rgba(0, 0, 0, 0.55) 30%, transparent 70%); mask-image: radial-gradient(ellipse 100% 46% at center, #000 0, rgba(0, 0, 0, 0.55) 30%, transparent 70%);
  animation: sf-spin 40s linear infinite;
}
.sf-hud__banner.is-foe .sf-hud__banner-rays { background: repeating-conic-gradient(from 0deg, rgba(255, 130, 120, 0.3) 0deg 4deg, rgba(255, 130, 120, 0) 4deg 12deg); }
.sf-hud__banner.is-t3 .sf-hud__banner-rays, .sf-hud__banner.is-t4 .sf-hud__banner-rays { display: block; }
.sf-hud__banner.is-t4 .sf-hud__banner-rays { --r: max(150px, 260u); }
.sf-hud__banner-spark { position: absolute; z-index: -1; width: 16u; height: 16u; display: none; background: radial-gradient(circle, #fff 0, rgba(255, 244, 214, 0.9) 18%, rgba(255, 214, 130, 0) 62%); clip-path: polygon(50% 0, 58% 42%, 100% 50%, 58% 58%, 50% 100%, 42% 58%, 0 50%, 42% 42%); animation: sf-hud-bn-spark 1.1s ease-in-out infinite; }
.sf-hud__banner.is-t4 .sf-hud__banner-spark { display: block; }
.sf-hud__banner-spark:nth-child(2) { left: 20%; top: -12u; }
.sf-hud__banner-spark:nth-child(3) { right: 18%; top: -6u; animation-delay: 0.35s; width: 22u; height: 22u; }
.sf-hud__banner-spark:nth-child(4) { left: 30%; bottom: -10u; animation-delay: 0.6s; width: 12u; height: 12u; }
.sf-hud__banner-spark:nth-child(5) { right: 28%; bottom: -12u; animation-delay: 0.15s; }
.sf-hud__banner.is-t4::before { animation: sf-hud-bn-flash 0.6s ease-out both; }

@keyframes sf-hud-bn-in { from { opacity: 0; transform: scaleX(0.35); } to { opacity: 1; transform: none; } }
@keyframes sf-hud-bn-out { to { opacity: 0; transform: translateY(-10u) scale(0.97); } }
@keyframes sf-hud-bn-slam { 0% { opacity: 0; transform: scale(2.3); filter: brightness(3); } 60% { opacity: 1; transform: scale(0.96); } 100% { transform: none; } }
@keyframes sf-hud-bn-face-l { from { opacity: 0; transform: translateX(-40u) scale(0.6); } to { opacity: 1; transform: none; } }
@keyframes sf-hud-bn-face-r { from { opacity: 0; transform: translateX(40u) scale(0.6); } to { opacity: 1; transform: none; } }
@keyframes sf-hud-bn-spark { 0%, 100% { opacity: 0.2; transform: scale(0.5) rotate(0deg); } 50% { opacity: 1; transform: scale(1.15) rotate(45deg); } }
@keyframes sf-hud-bn-flash { 0% { filter: brightness(3.5); } 100% { filter: none; } }

@media (orientation: portrait) {
  .sf-hud__banner-wrap { top: calc(var(--hud-t) + var(--hud-mini) + max(58px, 68u)); }
  .sf-hud__banner.is-t2 { padding-left: 58u; padding-right: 58u; }
  .sf-hud__banner.is-t3 { padding-left: 70u; padding-right: 70u; }
  .sf-hud__banner.is-t4 { padding-left: 78u; padding-right: 78u; --fs: min(max(24px, 34u), 6.6vw); }
  .sf-hud__banner.is-t4 .sf-hud__banner-title { letter-spacing: 0.14em; margin-right: -0.14em; }
  /* 副行长的横幅(史诗野怪刷新)：屏幕窄，两侧留白收到只让开左边的图标，副行小一号——奖励说明一行、提示一行，不再折成三行 */
  .sf-hud__banner.is-wide { min-width: 96vw; padding-left: calc(var(--face) + 16u); padding-right: 12u; }
  .sf-hud__banner.is-wide .sf-hud__banner-sub { font-size: max(11px, 11.5u); gap: 0 4u; letter-spacing: -0.01em; }
}
/* 横屏手机(屏高不足 480px)：横幅正下方紧挨着玩家英雄头顶的血条(英雄脚在屏高约 46% 处)。各档压矮一号并上提，别盖到自己头上 */
@media (orientation: landscape) and (max-height: 480px) {
  .sf-hud__banner-wrap { top: calc(var(--hud-t) + 46px); }
  .sf-hud__banner.is-t2 { --fs: 15px; --face: 30px; padding-top: 3px; padding-bottom: 4px; }
  .sf-hud__banner.is-t3 { --fs: 18px; --face: 34px; padding-top: 3px; padding-bottom: 4px; }
  .sf-hud__banner.is-t4 { --fs: 21px; --face: 38px; padding-top: 4px; padding-bottom: 5px; }
}
`),
    C$ = {
        1: 1.6,
        2: 2,
        3: 2.4,
        4: 3
    },
    L$ = {
        1: 1,
        2: 1.25,
        3: 1.6,
        4: 2.1
    },
    I$ = 4,
    H2 = 2.4,
    H4 = 3.4,
    P$ = 4.2;

function D$() {
    Zn("sf-hud-banner", R$);
    const n = z("div", "sf-hud__banner-wrap");
    n.setAttribute("aria-live", "polite");
    const t = [];
    let e = null;
    const s = [];
    let i = null,
        a = null,
        o = null;
    const r = new Map,
        l = p => {
            p.type === "announce" && r.set(p, {
                epic: i,
                epicPos: a,
                tower: o
            }), s.push(p)
        },
        c = new Set;

    function f(p) {
        for (t.push(p); t.length > I$;) {
            let g = 0;
            for (let y = 1; y < t.length; y++) t[y].tier < t[g].tier && (g = y);
            t.splice(g, 1)
        }
    }

    function d(p, g) {
        const v = z("div", `sf-hud__banner is-t${p.tier} is-${p.tone}${p.left||p.right?"":" is-noface"}${p.wide?" is-wide":""}`, z("i", "sf-hud__banner-rays"), z("i", "sf-hud__banner-spark"), z("i", "sf-hud__banner-spark"), z("i", "sf-hud__banner-spark"), z("i", "sf-hud__banner-spark"), p.left ? z("span", "sf-hud__banner-face is-l", p.left) : null, z("div", "sf-hud__banner-text", z("div", "sf-hud__banner-title sf-metal", p.title), p.sub ? z("div", "sf-hud__banner-sub", ...p.sub) : null), p.right ? z("span", `sf-hud__banner-face is-r${p.slain?" is-slain":""}`, p.right) : null);
        n.appendChild(v), e = {
            el: v,
            tier: p.tier,
            shownAt: g,
            hideAt: g + Math.max(C$[p.tier], p.hold ?? 0),
            removeAt: 0
        }
    }
    const h = (p, g) => p.isPlayer ? z("span", "is-me", "你") : z("span", Dl(p.team, g.team), `${p.team===g.team?"我方":"敌方"}${p.name}`);

    function u(p, g, y) {
        const v = y.hero(p.victimId);
        if (!v) return null;
        const _ = y.hero(p.killerId),
            k = v.isPlayer || !!_?.isPlayer || p.assistIds.indexOf(y.state.playerId) >= 0;
        if (!g && (!k || v.isPlayer)) return null;
        const M = Na(y.host, v, y.team, "is-dead");
        if (!_) {
            const C = y.unit(p.killerId)?.kind,
                R = C === "tower" || C === "core" ? "防御塔" : C === "monster" ? "野怪" : C === "minion" ? "小兵" : "战场",
                I = Vt(C === "tower" || C === "core" ? "tower" : C === "monster" ? "monster" : "cs"),
                P = v.team === 0 ? 1 : 0;
            return {
                tier: 2,
                tone: v.team === y.team ? "foe" : "ally",
                title: "助攻",
                sub: [h(v, y), `被${R}击杀`],
                left: Rl(I, Dl(P, y.team)),
                right: M,
                slain: !0
            }
        }
        const S = _.team === y.team ? "ally" : "foe",
            b = g?.key ?? null;
        let w = b ? E2[b] ?? "击杀" : _.isPlayer ? "击杀" : "助攻",
            T = b ? p4[b] : 2,
            E;
        return b === "shutdown" ? E = [h(_, y), "终结了", h(v, y), "的连杀"] : b === "killing_spree" || b === "unstoppable" || b === "legendary" ? E = [h(_, y), `已连续击杀 ${p.streak} 人`] : E = [h(_, y), "击杀了", h(v, y)], b === "legendary" && p.streak > 7 && (w = `${w}·${p.streak}连杀`), _.isPlayer && T < 4 && b && (T = T + 1), _.isPlayer && p.bounty > 0 && E.push(z("span", "is-gold", _e(Vt("gold")), `+${Math.round(p.bounty)}`)), {
            tier: T,
            tone: S,
            title: w,
            sub: E,
            left: Na(y.host, _, y.team),
            right: M,
            slain: !0
        }
    }

    function m(p, g) {
        const y = p.team === g.team,
            v = p.team === 2 ? "neutral" : y ? "ally" : "foe",
            _ = p4[p.key],
            k = p.unitId !== void 0 ? g.hero(p.unitId) : void 0,
            M = {
                tier: _,
                tone: v,
                left: null,
                right: null,
                slain: !1
            },
            S = r.get(p),
            b = S ? S.epic : i,
            w = S ? S.epicPos : a,
            T = S ? S.tower : o;
        switch (p.key) {
            case "match_start":
                return {
                    ...M, title: "对战开始", sub: ["摧毁敌方水晶就赢"], hold: H2
                };
            case "minions_spawn":
                return {
                    ...M, title: "小兵出发", sub: ["跟着小兵去打架更安全"], hold: H2
                };
            case "super_minions":
                return {
                    ...M, title: y ? "我方超级兵出击" : "敌方超级兵出击", sub: [y ? "敌方高地塔已破，这一路的兵更强了" : "我方高地塔被破，注意回防"], hold: H2
                };
            case "epic_spawn": {
                const E = b ? rn[b].name : "史诗野怪",
                    A = [z("span", null, b && rn[b].reward || "打掉它，全队都有奖励")],
                    C = !!b && !c.has(b);
                return C && A.push(z("span", "is-dim", w ? `小地图${_3(w)} · 别一个人去` : "别一个人去")), b && c.add(b), {
                    ...M,
                    title: `${E}已刷新`,
                    sub: A,
                    left: Rl(Vt("monster")),
                    hold: C ? P$ : H4,
                    wide: !0
                }
            }
            case "epic_slain": {
                const E = b ? rn[b].name : "史诗野怪",
                    A = b ? zB(b, y) : y ? "全队获得奖励" : "敌方获得奖励",
                    C = y && k ? [h(k, g), "拿下", "·", A] : [A];
                return {
                    ...M,
                    title: y ? `我方击败${E}` : `敌方夺得${E}`,
                    sub: C,
                    left: k ? Na(g.host, k, g.team) : null,
                    right: Rl(Vt("monster"), "is-dead"),
                    slain: !0,
                    hold: H4
                }
            }
            case "tower_destroyed": {
                const E = T ? Pl(T.lane, T.tier) : "防御塔",
                    A = y ? k ? [h(k, g), "拆掉了这座塔"] : ["我方小兵拆掉了这座塔"] : ["被敌方拆掉了，注意防守"];
                return {
                    ...M,
                    title: y ? `敌方${E}告破` : `我方${E}失守`,
                    sub: A,
                    left: k ? Na(g.host, k, g.team) : null,
                    right: Rl(Vt("tower"), `${Dl(y?g.team===0?1:0:g.team,g.team)} is-dead`),
                    slain: !0
                }
            }
            case "ace":
                return {
                    ...M, title: "团灭", sub: [y ? "敌方全员阵亡，趁现在推塔！" : "我方全员阵亡，守住水晶！"]
                };
            case "victory":
            case "defeat":
                return {
                    ...M, title: y ? "敌方水晶已摧毁" : "我方水晶被摧毁", sub: [y ? "我方获胜" : "敌方获胜"]
                };
            default: {
                const E = E2[p.key];
                if (!E) return null;
                const A = p.victimId !== void 0 ? g.hero(p.victimId) : void 0;
                return {
                    ...M,
                    title: E,
                    sub: k && A ? [h(k, g), "击杀了", h(A, g)] : null,
                    left: k ? Na(g.host, k, g.team) : null,
                    right: A ? Na(g.host, A, g.team, "is-dead") : null,
                    slain: !!A
                }
            }
        }
    }

    function x(p) {
        if (s.length === 0) return;
        const g = new Set;
        for (let y = 0; y < s.length; y++) {
            const v = s[y];
            if (v.type === "heroKill") {
                let _ = null;
                for (let M = y + 1; M < s.length; M++) {
                    const S = s[M];
                    if (S.type === "announce" && !g.has(S) && S.key in E2 && S.unitId === v.killerId && S.victimId === v.victimId) {
                        _ = S;
                        break
                    }
                }
                _ && g.add(_);
                const k = u(v, _, p);
                k && f(k)
            } else if (!g.has(v)) {
                const _ = m(v, p);
                _ && f(_)
            }
        }
        s.length = 0, r.clear()
    }
    return {
        el: n,
        handleEvent(p) {
            p.type === "heroKill" || p.type === "announce" ? l(p) : p.type === "monsterSpawn" ? rn[p.monsterType].epic && (i = p.monsterType, a = p.pos) : p.type === "epicSlain" ? i = p.monsterType : p.type === "towerDestroyed" && (o = p)
        },
        afterEvents(p) {
            x(p)
        },
        demo(p, g) {
            l(p), x(g)
        },
        isShowing: () => e !== null || t.length > 0,
        update(p) {
            const g = p.now;
            e && (e.removeAt === 0 ? (g >= e.hideAt || t.length > 0 && g >= e.shownAt + L$[e.tier]) && (e.el.classList.add("is-out"), e.removeAt = g + .24) : g >= e.removeAt && (e.el.remove(), e = null)), !e && t.length > 0 && d(t.shift(), g)
        },
        dispose() {
            t.length = 0, s.length = 0, r.clear()
        }
    }
}
const z$ = Jn(`
.sf-hud {
  /* 不设 z-index：与宿主里别的界面(加载/结算)按 DOM 顺序叠放；isolation 让内部层级不外溢 */
  isolation: isolate; pointer-events: none; touch-action: none; overscroll-behavior: none;
  --hud-l: max(10u, var(--sf-safe-l)); --hud-r: max(10u, var(--sf-safe-r));
  --hud-t: max(8u, var(--sf-safe-t)); --hud-b: max(6u, var(--sf-safe-b));
  --hud-sk: clamp(46px, 14vmin, 92px);
  --hud-cw: calc(var(--hud-sk) * 3.72 + var(--hud-r));
  --hud-ch: calc(var(--hud-sk) * 3.6 + var(--hud-b));
  --hud-mini: 172u;
  --hud-plate: linear-gradient(180deg, rgba(20, 33, 72, 0.88), rgba(7, 12, 30, 0.92));
  --hud-shadow-text: 0 1px 2px rgba(2, 4, 12, 0.95), 0 0 6u rgba(2, 4, 12, 0.7);
}
.sf-hud--kbm { --hud-sk: clamp(44px, 60u, 132px); }
/* 可交互元素显式恢复点击；其余区域点穿到输入层/战场 */
.sf-hud button, .sf-hud [data-hud-hit], .sf-hud .sf-dialog-scrim { pointer-events: auto; }
.sf-hud [hidden] { display: none !important; }

/* 输入层：铺满全屏的透明面，接住战场上的鼠标/触摸（摇杆、点地移动、点选目标） */
.sf-hud__field { position: absolute; inset: 0; z-index: 1; pointer-events: auto; touch-action: none; cursor: default; }

/* 数值牌：右上 KDA/金币、商店按钮等共用的小底板 */
.sf-hud__chip {
  position: relative; display: inline-flex; align-items: center; gap: 6u; height: max(28px, 32u); padding: 0 11u; border-radius: 7u;
  background: var(--hud-plate); box-shadow: inset 0 0 0 1px rgba(232, 199, 122, 0.3), inset 0 1px 0 1px rgba(143, 233, 255, 0.1), 0 3u 10u rgba(2, 4, 12, 0.45);
  font-size: var(--sf-fs-sm); font-weight: 700; color: var(--sf-c-text); white-space: nowrap; line-height: 1;
}
.sf-hud__chip .sf-i { width: 1.15em; height: 1.15em; color: var(--sf-c-gold-300); vertical-align: 0; }

/* 键位角标（仅键鼠布局显示） */
.sf-hud__key {
  position: absolute; z-index: 3; display: none; place-items: center; min-width: max(17px, 19u); height: max(17px, 19u); padding: 0 4u; border-radius: 4u; pointer-events: none;
  font-family: var(--sf-font-num); font-weight: 800; font-size: max(10px, 11u); line-height: 1; color: var(--sf-c-gold-100); white-space: nowrap;
  background: linear-gradient(180deg, #2a3f7a, #111c3e); box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.22), inset 0 0 0 1px rgba(232, 199, 122, 0.55), 0 1px 3px rgba(0, 0, 0, 0.6);
}
.sf-hud--kbm .sf-hud__key { display: inline-grid; }

/* 圆头像：击杀播报、战况面板、阵亡面板共用 */
.sf-hud__face { --sz: 28u; display: block; flex: none; width: var(--sz); height: var(--sz); border-radius: 50%; box-shadow: 0 0 0 max(1.5px, 2u) var(--ring, rgba(232, 199, 122, 0.7)), 0 2u 6u rgba(0, 0, 0, 0.55); }
.sf-hud__face.is-blue { --ring: var(--sf-c-blue); }
.sf-hud__face.is-red { --ring: var(--sf-c-red); }
.sf-hud__face.is-me { --ring: var(--sf-c-me); }
.sf-hud__face.is-dead > img { filter: grayscale(1) brightness(0.6); }
.sf-hud__face--glyph { display: grid; place-items: center; background: radial-gradient(circle at 50% 30%, #2a3f7a, #0a1128); color: var(--ring, var(--sf-c-gold-200)); }
.sf-hud__face--glyph > .sf-i { width: 62%; height: 62%; }
`);

function N$() {
    Zn("sf-hud-base", z$)
}
const F$ = Jn(`
.sf-hud__garrow { position: absolute; left: 0; top: 0; z-index: 2; width: 0; height: 0; display: none; pointer-events: none; }
.sf-hud__garrow.is-on { display: block; }
/* 目标脚下的椭圆光圈(只在目标进了屏幕时显示) */
.sf-hud__garrow-ring { position: absolute; left: 0; top: 0; width: 0; height: 0; will-change: transform; }
.sf-hud__garrow-ring::before, .sf-hud__garrow-ring::after {
  content: ''; position: absolute; left: calc(var(--w) / -2); top: calc(var(--w) * -0.29); width: var(--w); height: calc(var(--w) * 0.58); border-radius: 50%;
  border: max(2px, 2.5u) solid #ffe7ad; box-shadow: 0 0 10u rgba(255, 214, 130, 0.8), inset 0 0 8u rgba(255, 214, 130, 0.5);
  animation: sf-hud-garrow-ring 1.4s ease-out infinite;
}
.sf-hud__garrow-ring { --w: max(72px, 104u); }
.sf-hud__garrow-ring::after { animation-delay: 0.7s; }
.sf-hud__garrow.is-edge .sf-hud__garrow-ring { display: none; }
/* 箭头本体：外层负责对位，中层负责朝向，内层沿朝向弹动 */
.sf-hud__garrow-mark { position: absolute; left: 0; top: 0; width: 0; height: 0; will-change: transform; }
.sf-hud__garrow-rot { position: absolute; left: 0; top: 0; width: 0; height: 0; }
/* 箭头要在亮的石板地、暗的草地上都看得清：饱和的金色实心 + 一圈深色描边(用两层同形裁切叠出来) + 外发光 */
.sf-hud__garrow-tip {
  --s: max(36px, 46u); position: absolute; left: calc(var(--s) * -1); top: calc(var(--s) / -2); width: var(--s); height: var(--s);
  filter: drop-shadow(0 2px 3px rgba(2, 4, 12, 0.7)) drop-shadow(0 0 8u rgba(255, 196, 64, 0.95));
  animation: sf-hud-garrow-bob 0.8s ease-in-out infinite;
}
.sf-hud__garrow-tip::before, .sf-hud__garrow-tip::after { content: ''; position: absolute; inset: 0; clip-path: polygon(0 30%, 44% 30%, 44% 4%, 100% 50%, 44% 96%, 44% 70%, 0 70%); }
.sf-hud__garrow-tip::before { background: #1c1204; }
.sf-hud__garrow-tip::after { inset: 9%; background: linear-gradient(90deg, #d8891a, #ffc93c 45%, #fff3b0); }
.sf-hud__garrow-label {
  position: absolute; left: 0; top: 0; transform: translate(-50%, -50%) translate(var(--lx, 0px), var(--ly, 0px)); display: flex; flex-direction: column; align-items: center; padding: 2u 9u; border-radius: 10u; white-space: nowrap;
  font-size: var(--sf-fs-xs); font-weight: 800; letter-spacing: 0.06em; line-height: 1.5; color: #2b1a04; background: linear-gradient(180deg, #fff4d6, #e0b160);
  box-shadow: 0 0 0 1px rgba(8, 13, 31, 0.85), 0 3u 8u rgba(2, 4, 12, 0.5);
}
/* 第二行：距离(只在贴边时有) */
.sf-hud__garrow-dist { font-family: var(--sf-font-num); font-weight: 800; line-height: 1.2; letter-spacing: 0.02em; opacity: 0.82; }
.sf-hud__garrow-dist:empty { display: none; }
@keyframes sf-hud-garrow-bob { 0%, 100% { transform: translateX(-28%); } 50% { transform: translateX(0); } }
@keyframes sf-hud-garrow-ring { 0% { transform: scale(0.55); opacity: 1; } 100% { transform: scale(1.15); opacity: 0; } }
@media (prefers-reduced-motion: reduce) { .sf-hud__garrow-tip, .sf-hud__garrow-ring::before, .sf-hud__garrow-ring::after { animation: none; } }
`),
    jp = {
        left: .2,
        right: .2,
        top: .22,
        bottom: .32
    },
    Ld = {
        x: .07,
        top: .14,
        bottom: .2,
        relax: .035
    },
    U$ = 8.5,
    qp = {
        h: 14,
        h2: 20
    },
    Xp = {
        halfW: 62,
        above: 46,
        height: 3.7
    },
    $2 = 12,
    O$ = .45;
