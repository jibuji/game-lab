// GENERATED FILE — mechanical port of tutorial coach UI: card CSS Sk + card view J$ + highlight targets tG + glow eG + objective CSS nG + pill sG + coach CSS iG + oG component (bundle 66455-66800).
// Source: recon/original/bundle.pretty.js lines 66455-66800
// (regenerate with: node tools/gen-hud.mjs). Minified identifiers are kept
// verbatim so the bundle text stays diffable; behavior parity is the goal.
// @ts-nocheck
import { Jn, Zn, _e, z } from "./uiKit";
import { Vt } from "./icons";
import { E3, Xc } from "./menuHowto";
import { B$, H$ } from "./coachArrow";
import { K$, X$, sy } from "./hintEngine";
import { I3, Z$, kk, q4 } from "./coachLogic";

export { Sk };
export { J$ };
export { tG };
export { eG };
export { nG };
export { sG };
export { iG };
export { X4 };
export { aG };
export { oG };

const Sk = Jn(`
/* ── 提示卡 ── */
.sf-hud__gcard {
  --edge: 232, 199, 122;
  display: none; width: 100%; box-sizing: border-box; padding: 6u 8u 7u 11u; border-radius: 10u; background: var(--hud-plate);
  box-shadow: inset 0 0 0 1px rgba(var(--edge), 0.55), inset 0 1px 0 1px rgba(143, 233, 255, 0.12), 0 6u 18u rgba(2, 4, 12, 0.5);
}
.sf-hud__gcard.is-on { display: block; }
.sf-hud__gcard.is-in { animation: sf-hud-gcard-in 0.26s var(--sf-ease-out) both; }
.sf-hud__gcard-head { display: flex; align-items: center; gap: 7u; min-height: max(22px, 24u); }
.sf-hud__gcard-badge {
  flex: none; display: inline-grid; place-items: center; min-width: max(30px, 34u); height: max(17px, 19u); padding: 0 5u; border-radius: 99px;
  font-family: var(--sf-font-num); font-weight: 800; font-size: max(10px, 11u); line-height: 1; letter-spacing: 0.04em; color: #06202c; background: linear-gradient(180deg, #c9f6ff, #5cd6f7);
}
.sf-hud__gcard-badge .sf-i { width: 1.2em; height: 1.2em; vertical-align: 0; }
.sf-hud__gcard-title { font-size: var(--sf-fs-sm); font-weight: 800; letter-spacing: 0.08em; line-height: 1.2; color: var(--sf-c-gold-200); white-space: nowrap; text-shadow: var(--hud-shadow-text); }
.sf-hud__gcard-dots { display: flex; align-items: center; gap: max(3px, 4u); margin-left: auto; }
.sf-hud__gcard-dots > i { width: max(6px, 7u); height: max(6px, 7u); border-radius: 50%; background: rgba(150, 178, 235, 0.22); box-shadow: inset 0 0 0 1px rgba(150, 178, 235, 0.55); }
.sf-hud__gcard-dots > i.is-done { background: #ffe7ad; box-shadow: 0 0 0 1px #6b4614, 0 0 5u rgba(255, 214, 130, 0.85); }
.sf-hud__gcard-dots > i.is-cur { background: #5cd6f7; box-shadow: 0 0 0 max(2px, 2u) rgba(92, 214, 247, 0.32); }
.sf-hud__gcard-skip {
  position: relative; flex: none; margin: 0 0 0 4u; padding: 0 10u; min-width: 64px; height: max(32px, 30u); border: 0; border-radius: 99px; cursor: pointer;
  font: inherit; font-size: var(--sf-fs-xs); font-weight: 700; line-height: 1; color: var(--sf-c-text-2); background: rgba(150, 178, 235, 0.16); box-shadow: inset 0 0 0 1px rgba(150, 178, 235, 0.3);
}
/* 手指的落点比按钮再大一圈(上下左右各外扩 8px)；卡片其余部分仍不拦截指针 */
.sf-hud__gcard-skip::after { content: ''; position: absolute; inset: -8px; }
@media (hover: hover) { .sf-hud__gcard-skip:hover { color: var(--sf-c-text); background: rgba(150, 178, 235, 0.28); } }
.sf-hud__gcard-skip:active { transform: scale(0.94); }
.sf-hud__gcard-body { margin-top: 3u; font-size: var(--sf-fs-sm); font-weight: 600; line-height: 1.55; color: var(--sf-c-text); text-shadow: var(--hud-shadow-text); }
.sf-hud__gcard-body b { color: var(--sf-c-gold-200); font-weight: 800; }
.sf-hud__gcard-body .sf-kbd { min-width: max(19px, 21u); height: max(19px, 21u); padding: 0 5u; margin: 0 1u; vertical-align: -0.28em; font-size: max(11px, 11.5u); color: var(--sf-c-gold-100); }
/* 做到了：徽标变绿打勾，卡片亮一下 */
.sf-hud__gcard.is-done { --edge: 111, 227, 161; animation: sf-hud-gcard-done 0.6s ease-out both; }
.sf-hud__gcard.is-done .sf-hud__gcard-badge { color: #052414; background: linear-gradient(180deg, #c8ffe0, #6fe3a1); }
.sf-hud__gcard.is-done .sf-hud__gcard-title { color: #b9f5d2; }
/* 小贴士 / 结束语 */
.sf-hud__gcard.is-tip { --edge: 92, 214, 247; }
.sf-hud__gcard.is-tip .sf-hud__gcard-title { color: var(--sf-c-cyan-300); }
.sf-hud__gcard.is-warn { --edge: 255, 184, 77; }
.sf-hud__gcard.is-warn .sf-hud__gcard-badge { color: #2b1a04; background: linear-gradient(180deg, #ffe2a6, #ffb84d); }
.sf-hud__gcard.is-warn .sf-hud__gcard-title { color: #ffd08a; }
.sf-hud__gcard.is-outro .sf-hud__gcard-skip { display: none; }
@keyframes sf-hud-gcard-in { from { opacity: 0; transform: translateY(-8u); } to { opacity: 1; transform: none; } }
@keyframes sf-hud-gcard-done { 0% { filter: brightness(1.9); } 100% { filter: none; } }

/* ── 控件光圈 ── */
.sf-hud__gglow { position: absolute; inset: -9%; z-index: 4; border-radius: 50%; pointer-events: none; box-shadow: 0 0 0 max(2px, 2.5u) #5cd6f7, 0 0 14u rgba(92, 214, 247, 0.85), inset 0 0 10u rgba(92, 214, 247, 0.4); }
.sf-hud__gglow::before, .sf-hud__gglow::after { content: ''; position: absolute; inset: 0; border-radius: 50%; box-shadow: 0 0 0 max(2px, 2u) rgba(143, 233, 255, 0.95); animation: sf-hud-gglow 1.2s ease-out infinite; }
.sf-hud__gglow::after { animation-delay: 0.6s; }
/* 摇杆空闲时是半透明的：被点名时提到全亮 */
.sf-hud__joy.is-guide-host { opacity: 1; }
@keyframes sf-hud-gglow { from { transform: scale(1); opacity: 0.95; } to { transform: scale(1.5); opacity: 0; } }
@media (prefers-reduced-motion: reduce) { .sf-hud__gglow::before, .sf-hud__gglow::after { animation: none; opacity: 0; } }
/* 竖屏 / 小屏：卡片内边距收一点 */
@media (max-width: 480px) { .sf-hud__gcard { padding: 5px 6px 6px 9px; } .sf-hud__gcard-head { gap: 6px; } }
/* 手机横屏(屏高不足 460px)：卡片正下方就是玩家英雄头顶的血条，再往北是正在交手的敌人，三行的卡片会把它们盖住。
   压成一行：徽标(第几课) + 正文 + 跳过；课名与进度点收起。正文短的一行放下，长的折成两行，都比原来矮一行 */
@media (orientation: landscape) and (max-height: 460px) {
  .sf-hud__gcard { padding: 4px 6px 4px 8px; }
  .sf-hud__gcard.is-on { display: grid; grid-template-columns: auto minmax(0, 1fr) auto; align-items: center; column-gap: 7px; }
  .sf-hud__gcard-head { display: contents; }
  .sf-hud__gcard-title, .sf-hud__gcard-dots { display: none; }
  .sf-hud__gcard-badge { grid-column: 1; grid-row: 1; align-self: center; }
  .sf-hud__gcard-body { grid-column: 2; grid-row: 1; margin-top: 0; line-height: 1.4; }
  .sf-hud__gcard-skip { grid-column: 3; grid-row: 1; align-self: center; height: 32px; margin: 0; }
}
`);

function J$(n) {
    Zn("sf-hud-guide", Sk);
    const t = z("span", "sf-hud__gcard-badge sf-num"),
        e = z("b", "sf-hud__gcard-title"),
        s = z("span", "sf-hud__gcard-dots"),
        i = [];
    for (let p = 0; p < I3.length; p++) {
        const g = z("i");
        i.push(g), s.appendChild(g)
    }
    s.setAttribute("aria-hidden", "true");
    const a = z("button", "sf-hud__gcard-skip", "跳过引导");
    a.type = "button", a.tabIndex = -1, a.dataset.sfSnd = "back", a.addEventListener("click", p => {
        p.stopPropagation(), n()
    });
    const o = z("div", "sf-hud__gcard-body"),
        r = z("div", "sf-hud__gcard", z("div", "sf-hud__gcard-head", t, e, s, a), o);
    r.setAttribute("role", "status"), r.setAttribute("aria-live", "polite");
    let l = !1,
        c = "",
        f = "",
        d = !1,
        h = "",
        u = "";

    function m(p) {
        o.textContent = "";
        for (const g of kk(p)) g.t === "key" ? o.appendChild(z("span", "sf-kbd", g.s)) : g.t === "bold" ? o.appendChild(z("b", null, g.s)) : o.appendChild(document.createTextNode(g.s));
        r.setAttribute("aria-label", Z$(p))
    }

    function x(p) {
        const g = p.done ? "check" : p.kind === "tip" ? "info" : `${p.lesson}/${I3.length}`;
        g !== h && (h = g, t.textContent = "", g === "check" ? t.appendChild(_e(Vt("check"))) : g === "info" ? t.appendChild(_e(Vt("info"))) : t.textContent = g)
    }
    return {
        el: r,
        visible: () => l,
        render(p) {
            const g = p.card;
            if (!g) return l && (l = !1, r.classList.remove("is-on", "is-in"), c = "", delete r.dataset.step), !1;
            let y = !1;
            (!l || g.id !== c) && (l = !0, c = g.id, r.className = `sf-hud__gcard is-on${g.kind==="tip"?" is-tip":""}${g.kind==="outro"?" is-outro":""}${g.warn?" is-warn":""}`, r.offsetWidth, r.classList.add("is-in"), r.dataset.step = g.id, r.dataset.kind = g.kind, e.textContent = g.title, f = "", d = !1, h = ""), g.text !== f && (f = g.text, m(g.text)), g.done !== d && (d = g.done, r.classList.toggle("is-done", g.done), y = g.done && g.kind === "step"), r.dataset.done = g.done ? "1" : "0", x(g);
            let _ = "";
            for (let k = 0; k < i.length; k++) _ += p.lessonsDone[k] ? "d" : k === p.lesson - 1 ? "c" : ".";
            if (_ !== u) {
                u = _;
                for (let k = 0; k < i.length; k++) i[k].className = _[k] === "d" ? "is-done" : _[k] === "c" ? "is-cur" : ""
            }
            return y
        }
    }
}
const tG = {
    joystick: ".sf-hud__joy-base",
    attack: '.sf-hud__sk[data-btn="attack"]',
    s1: '.sf-hud__sk[data-btn="s1"]',
    recall: '.sf-hud__sk[data-btn="recall"]',
    shop: ".sf-hud__shopbtn"
};

function eG(n) {
    Zn("sf-hud-guide", Sk);
    const t = z("i", "sf-hud__gglow");
    t.setAttribute("aria-hidden", "true");
    let e = null,
        s = null;

    function i() {
        s && (s.classList.remove("is-guide"), s.parentElement?.classList.remove("is-guide-host")), t.remove(), s = null
    }
    return {
        current: () => e,
        set(a) {
            if (a === e && (a === null || s && s.isConnected && t.parentElement === s) || (i(), e = a, !a)) return;
            const o = n.root.querySelector(tG[a]);
            o && (s = o, o.classList.add("is-guide"), o.parentElement?.classList.add("is-guide-host"), o.appendChild(t))
        },
        dispose() {
            i(), e = null
        }
    }
}
const nG = Jn(`
.sf-hud__obj {
  --tone: 143, 233, 255;
  display: none; align-items: center; gap: 6u; max-width: 100%; box-sizing: border-box; height: max(22px, 26u); padding: 0 12u 0 7u; border-radius: 99px;
  background: linear-gradient(180deg, rgba(20, 33, 72, 0.7), rgba(7, 12, 30, 0.74)); box-shadow: inset 0 0 0 1px rgba(var(--tone), 0.4), 0 3u 10u rgba(2, 4, 12, 0.4);
  font-size: var(--sf-fs-sm); line-height: 1; color: var(--sf-c-text); white-space: nowrap; pointer-events: none;
}
.sf-hud__obj.is-on { display: inline-flex; }
.sf-hud__obj.is-in { animation: sf-hud-obj-in 0.22s var(--sf-ease-out) both; }
.sf-hud__obj > .sf-i { flex: none; width: 1.2em; height: 1.2em; color: rgb(var(--tone)); vertical-align: 0; }
.sf-hud__obj-tag { flex: none; font-size: var(--sf-fs-xs); font-weight: 800; letter-spacing: 0.08em; color: rgb(var(--tone)); }
.sf-hud__obj-text { min-width: 0; overflow: hidden; text-overflow: ellipsis; font-weight: 600; letter-spacing: 0.02em; text-shadow: var(--hud-shadow-text); }
.sf-hud__obj.is-swap .sf-hud__obj-text { animation: sf-hud-obj-swap 0.2s linear both; }
.sf-hud__obj.is-warn { --tone: 255, 184, 77; box-shadow: inset 0 0 0 max(1px, 1.5u) rgba(var(--tone), 0.75), 0 0 12u rgba(255, 184, 77, 0.28), 0 3u 10u rgba(2, 4, 12, 0.4); }
.sf-hud__obj.is-warn .sf-hud__obj-text { color: #ffe9c4; }
.sf-hud__obj.is-go { --tone: 255, 231, 173; box-shadow: inset 0 0 0 1px rgba(var(--tone), 0.65), 0 3u 10u rgba(2, 4, 12, 0.4); }
.sf-hud__obj.is-go .sf-hud__obj-text { color: var(--sf-c-gold-100); }
@keyframes sf-hud-obj-in { from { opacity: 0; transform: translateY(-5u); } to { opacity: 1; transform: none; } }
@keyframes sf-hud-obj-swap { from { opacity: 0; } to { opacity: 1; } }
/* 窄屏放不下「当前目标」四个字：只留图标 */
@media (max-width: 460px) { .sf-hud__obj-tag { display: none; } .sf-hud__obj { padding: 0 10px 0 6px; } }
`);

function sG() {
    Zn("sf-hud-objective", nG);
    const n = z("span", "sf-hud__obj-text"),
        t = z("div", "sf-hud__obj", _e(Vt("target")), z("span", "sf-hud__obj-tag", "当前目标"), n);
    t.setAttribute("role", "status"), t.setAttribute("aria-live", "polite");
    let e = !1,
        s = "",
        i = "",
        a = "";
    return {
        el: t,
        visible: () => e,
        render(o) {
            if (!o) {
                e && (e = !1, t.classList.remove("is-on", "is-in", "is-swap"), s = "", delete t.dataset.key);
                return
            }
            e ? o.key !== s && (t.classList.remove("is-swap"), t.offsetWidth, t.classList.add("is-swap")) : (e = !0, t.classList.add("is-on"), t.offsetWidth, t.classList.add("is-in")), o.key !== s && (s = o.key, t.dataset.key = o.key), t.dataset.id !== o.id && (t.dataset.id = o.id), o.tone !== a && (a = o.tone, t.classList.toggle("is-warn", o.tone === "warn"), t.classList.toggle("is-go", o.tone === "go")), o.text !== i && (i = o.text, n.textContent = o.text)
        }
    }
}
const iG = Jn(`
.sf-hud__coach {
  position: absolute; left: 50%; top: calc(var(--hud-t) + 58u); z-index: 4; width: min(520u, 60vw); transform: translateX(-50%);
  display: flex; flex-direction: column; align-items: center; pointer-events: none; transition: opacity 0.2s linear;
}
/* 横幅出现：让位 */
.sf-hud__coach.is-yield { opacity: 0; }
.sf-hud__coach.is-yield button { pointer-events: none; }
.sf-hud.is-over .sf-hud__coach { display: none; }
/* 手机横屏(屏高不足 460px)：两侧让开小地图与右上角；贴紧比分条下沿(屏幕矮，指引位下面紧挨着玩家英雄的头顶) */
@media (orientation: landscape) and (max-height: 460px) {
  .sf-hud__coach { top: calc(var(--hud-t) + 50u); width: min(440px, calc(100vw - 2 * (var(--hud-mini) + 40u))); }
}
/* 竖屏：放在商店按钮那一行的正下方，左右各留 8px */
@media (orientation: portrait) {
  .sf-hud__coach { top: calc(var(--hud-t) + var(--hud-mini) + max(58px, 66u)); width: calc(100vw - 16px); }
}
`),
    X4 = 3,
    aG = 400;

function oG(n, t) {
    Zn("sf-hud-coach", iG);
    const {
        host: e
    } = n, s = n.state.config.autoPlay === !0, i = B$(n, () => l), a = eG(n), o = sG(), r = J$(() => {
        f && (f.skip(), w(), E3(e, "tutorial", !1), n.toast("已关闭新手引导，可在设置里重新打开", "info"))
    }), l = z("div", "sf-hud__coach", r.el, o.el);
    let c = Xc(e.getSettings(), "tutorial"),
        f = c && !s ? new q4(n.state, n.me) : null;
    const d = f !== null,
        h = {
            state: n.state,
            me: n.me,
            mode: n.mode,
            shopOpen: !1,
            objectiveHints: !0
        };
    let u = null,
        m = null;
    const x = H$(),
        p = new K$;
    let g = -1 / 0,
        y = null,
        v = 0;
    const _ = [];
    let k = !1,
        M = !1,
        S = null;

    function b() {
        f = new q4(n.state, n.me)
    }

    function w() {
        f = null, r.render({
            card: null,
            lesson: 1,
            lessonsDone: [],
            highlight: null,
            arrow: null,
            minimap: null,
            finished: !0
        }), a.set(null), i.set(null), m = null, u = null
    }
    return {
        els: [i.el, l],
        replacesTips: d,
        restartGuide() {
            s || (w(), b())
        },
        debug() {
            const T = f ? f.debug() : null,
                E = r.el;
            return {
                guideOn: f !== null,
                guide: T,
                card: r.visible() ? {
                    id: E.dataset.step ?? "",
                    kind: E.dataset.kind ?? "",
                    done: E.dataset.done === "1",
                    title: E.querySelector(".sf-hud__gcard-title")?.textContent ?? "",
                    text: E.getAttribute("aria-label") ?? ""
                } : null,
                highlight: a.current(),
                arrow: m ? {
                    x: m.pos.x,
                    y: m.pos.y,
                    label: m.label,
                    mode: i.mode()
                } : null,
                minimap: S ? {
                    x: S.x,
                    y: S.y
                } : null,
                objective: p.current,
                objectiveVisible: o.visible() && !k,
                yielding: k,
                log: _.slice()
            }
        },
        handleEvent(T, E) {
            f && f.onEvent(T, E.state)
        },
        onMode(T) {
            h.mode = T
        },
        update(T) {
            const E = T.state,
                A = T.me,
                C = e.getSettings(),
                R = Xc(C, "tutorial");
            R !== c && (c = R, R ? !s && !E.over && b() : w());
            let I = !1;
            if (f) {
                h.state = E, h.me = A, h.mode = T.mode, h.shopOpen = T.actions.isShopOpen(), h.objectiveHints = Xc(C, "objectiveHints");
                const G = f.update(h);
                G.finished ? (w(), E3(e, "tutorial", !1)) : (r.render(G) && e.audio.ui("confirm"), I = G.card !== null, a.set(G.highlight), i.set(G.arrow), m = G.arrow ? {
                    pos: G.arrow.pos,
                    label: G.arrow.label
                } : null, u = G.minimap)
            }
            if (i.update?.(T, 0), E.time - g >= sy.interval || E.time < g) {
                g = E.time;
                const G = X$(E, A, T.mode, x);
                if (o.visible() ? p.feed(G, E.time) : p.feedHidden(G, E.time)) {
                    const q = p.current;
                    q ? (_.length >= aG && _.shift(), _.push({
                        t: Math.round(E.time * 10) / 10,
                        id: q.id,
                        key: q.key,
                        tone: q.tone,
                        text: q.text
                    }), q.pos ? (y = {
                        x: q.pos.x,
                        y: q.pos.y
                    }, v = T.now + X4) : y = null) : y = null
                }
            }
            const F = Xc(C, "objectiveHints") && !I && A.alive && !E.over;
            o.render(F ? p.current : null);
            const L = t.banner.isShowing();
            L !== k && (k = L, l.classList.toggle("is-yield", L)), y && k && (v = T.now + X4), u && A.alive && !E.over ? S = u : y && F && !k && T.now < v ? S = y : S = null, t.minimap.setGuide(S);
            const B = I || o.visible();
            B !== M && (M = B, T.root.classList.toggle("is-coach", B))
        },
        dispose() {
            a.dispose(), i.dispose?.(), t.minimap.setGuide(null), n.root.classList.remove("is-coach"), f = null
        }
    }
}
