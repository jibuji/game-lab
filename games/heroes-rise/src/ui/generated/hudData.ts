// GENERATED FILE — mechanical port of skill-tag CSS mH/Jx/lk/ty/ck + item tooltip CSS gH/fk + input mode detect ey + settings model dk/hk/yH/vH + settings form wH/panel ny + slot/key maps I2/MH/kH/SH (bundle 61664-61987).
// Source: recon/original/bundle.pretty.js lines 61664-61987
// (regenerate with: node tools/gen-hud.mjs). Minified identifiers are kept
// verbatim so the bundle text stays diffable; behavior parity is the goal.
// @ts-nocheck
import { $8, EB, G8, Hf, Jn, V8, Wx, X8, Zn, _e, j8, po, z } from "./uiKit";
import { Vt, ek, ks, w3 } from "./icons";

export { mH };
export { Jx };
export { lk };
export { ty };
export { ck };
export { gH };
export { fk };
export { ey };
export { dk };
export { hk };
export { L2 };
export { xH };
export { yH };
export { vH };
export { bH };
export { E4 };
export { _H };
export { wH };
export { ny };
export { I2 };
export { MH };
export { kH };
export { SH };

const mH = Jn(`
.sf-heroname { white-space: nowrap; }
.sf-heroname__role { font-size: 0.72em; font-weight: 600; letter-spacing: 0.04em; color: var(--role, var(--sf-c-text-2)); -webkit-text-fill-color: var(--role, var(--sf-c-text-2)); }
/* 技能类型标签：胶囊形，文字用标签色，底色为标签色 14% 不透明度，1px 同色 45% 描边。颜色只是辅助，文字永远在 */
.sf-stags { display: inline-flex; flex-wrap: wrap; align-items: center; gap: 4u 5u; vertical-align: middle; }
.sf-stag {
  --tag: 243, 207, 133;
  display: inline-flex; align-items: center; flex: none; height: 1.7em; padding: 0 0.62em; border-radius: 99px; font-size: var(--sf-fs-xs); font-weight: 700; line-height: 1; letter-spacing: 0.06em; white-space: nowrap;
  color: rgb(var(--tag)); background: rgba(var(--tag), 0.14); box-shadow: inset 0 0 0 1px rgba(var(--tag), 0.45);
}
/* 「大招」：金色实底、深色字；「被动」：青色描边、不铺底 */
.sf-stag.is-ult { color: #2b1a04; background: var(--sf-grad-gold); box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.6); }
.sf-stag.is-passive { --tag: 143, 233, 255; background: none; }
`);

function Jx() {
    Zn("sf-skill-tags", mH)
}

function lk(n) {
    const t = parseInt(n.slice(1), 16);
    return `${t>>16&255}, ${t>>8&255}, ${t&255}`
}

function ty(n, t) {
    let e = n === "ult" ? '<span class="sf-stag is-ult">大招</span>' : n === "passive" ? '<span class="sf-stag is-passive">被动</span>' : "";
    for (const s of t ?? []) {
        const i = w3[s];
        e += `<span class="sf-stag" style="--tag:${lk(i.color)}">${i.name}</span>`
    }
    return e ? `<span class="sf-stags">${e}</span>` : ""
}

function ck(n, t) {
    if (n === "ult") return {
        text: "大招",
        color: "#ffe7ad"
    };
    if (n === "passive") return {
        text: "被动",
        color: "#8fe9ff"
    };
    const e = t?.[0];
    return e ? {
        text: w3[e].short,
        color: w3[e].color
    } : null
}
const gH = Jn(`
.sf-tip__brief { margin-top: 2u; font-size: var(--sf-fs-sm); font-weight: 600; line-height: 1.45; color: var(--sf-c-text); }
.sf-tip__statgrid { display: grid; grid-template-columns: auto auto; justify-content: space-between; gap: 1u 18u; margin-top: 6u; padding-top: 6u; box-shadow: inset 0 1px 0 var(--sf-c-line); }
.sf-tip__statgrid > span { color: var(--sf-c-text-2); }
.sf-tip__statgrid > b { color: var(--sf-c-cyan-300); font-weight: 700; text-align: right; }
.sf-tip__note { margin-top: 6u; font-size: var(--sf-fs-xs); color: var(--sf-c-text-3); }
`);

function fk(n, t) {
    Zn("sf-hud-itemtip", gH);
    const e = n.brief ? `<div class="sf-tip__brief">${ks(n.brief)}</div>` : "",
        s = ek(n.stats).map(r => `<span>${ks(r.label)}</span><b class="sf-num">${ks(r.value)}</b>`).join(""),
        i = s ? `<div class="sf-tip__statgrid">${s}</div>` : "",
        a = n.passive ? `<div class="sf-tip__passive"><b>被动 · ${ks(n.passive.name)}</b>　${ks(n.passive.desc)}</div>` : "";
    return `<div class="sf-tip__title"><span>${ks(n.name)}</span><span class="sf-tip__meta sf-num">${n.cost} 金币</span></div>${e}${i}${a}`
}

function ey() {
    if (typeof window > "u") return "kbm";
    const n = "ontouchstart" in window || typeof navigator < "u" && navigator.maxTouchPoints > 0;
    let t = !1;
    try {
        t = window.matchMedia("(pointer: coarse)").matches
    } catch {
        t = !1
    }
    return n && t ? "touch" : "kbm"
}
const dk = {
        quality: "high",
        masterVolume: .8,
        sfxVolume: .9,
        musicVolume: .5,
        showFps: !1,
        cameraShake: !0,
        autoBuy: !0,
        tutorial: !0,
        objectiveHints: !0
    },
    hk = "starfall.settings.v1",
    L2 = (n, t) => typeof n == "number" && Number.isFinite(n) ? Math.max(0, Math.min(1, n)) : t,
    xH = n => n === "low" || n === "medium" || n === "high";

function yH(n) {
    const t = {
            ...dk,
            ...n
        },
        e = $8(hk);
    return e && typeof e == "object" && (xH(e.quality) && (t.quality = e.quality), t.masterVolume = L2(e.masterVolume, t.masterVolume), t.sfxVolume = L2(e.sfxVolume, t.sfxVolume), t.musicVolume = L2(e.musicVolume, t.musicVolume), typeof e.showFps == "boolean" && (t.showFps = e.showFps), typeof e.cameraShake == "boolean" && (t.cameraShake = e.cameraShake), typeof e.autoBuy == "boolean" && (t.autoBuy = e.autoBuy), typeof e.tutorial == "boolean" && (t.tutorial = e.tutorial), typeof e.objectiveHints == "boolean" && (t.objectiveHints = e.objectiveHints)), t
}

function vH(n) {
    Wx(hk, JSON.stringify(n))
}
const bH = 700,
    E4 = {
        low: "关闭阴影与后期特效，帧率最高，适合低端设备或省电。",
        medium: "中等精度阴影与轻量泛光，画面与流畅度均衡。",
        high: "高精度阴影、泛光、调色与抗锯齿，画面最佳。"
    },
    _H = Jn(`
.sf-settings { display: grid; grid-template-columns: repeat(auto-fit, minmax(min(100%, max(250px, 300u)), 1fr)); gap: 16u 36u; }
.sf-settings__group { display: flex; flex-direction: column; gap: 2u; min-width: 0; }
.sf-settings__group > .sf-heading { margin-bottom: 6u; }
.sf-settings .sf-field { grid-template-columns: minmax(max(92px, 104u), max-content) 1fr; }
.sf-settings__row { cursor: pointer; border-radius: 6u; }
.sf-settings__quality { margin-top: 2u; }
/* 带说明小字的开关行：说明紧贴在行下面 */
.sf-settings__row.has-hint { min-height: max(34px, 38u); }
.sf-settings__row.has-hint + .sf-field__hint { margin: -1u 0 8u; }
.sf-settings .sf-field__hint.is-warn { color: var(--sf-c-amber); }
/* 「重看」：做成带描边的小按钮(原来是贴在开关左边的一行灰色小字，像说明文字，手机上也不好点) */
.sf-settings__replay {
  flex: none; display: inline-grid; place-items: center; min-width: max(44px, 48u); min-height: max(32px, 34u); padding: 0 11u; border-radius: 99px;
  font-size: var(--sf-fs-sm); font-weight: 700; line-height: 1; color: var(--sf-c-text); white-space: nowrap; text-decoration: none;
  background: rgba(150, 178, 235, 0.12); box-shadow: inset 0 0 0 1px rgba(150, 178, 235, 0.55);
}
@media (hover: hover) { .sf-settings__replay:hover { color: var(--sf-c-text); background: rgba(150, 178, 235, 0.24); } }
.sf-settings__replay:active { transform: scale(0.95); }
.sf-settings__foot { display: flex; align-items: center; gap: 12u; width: 100%; }
.sf-settings__foot > .sf-link { margin-right: auto; }
.sf-dialog--settings .sf-dialog__foot { padding-top: 12u; padding-bottom: 14u; }
@media (orientation: portrait) {
  .sf-settings__foot { flex-wrap: wrap; justify-content: flex-end; }
  .sf-settings__foot > .sf-link { flex-basis: 100%; justify-content: flex-start; }
}
`);

function wH(n) {
    Hf(), Zn("sf-settings", _H);
    const t = n.mode ?? "menu",
        e = w => `${Math.round(w*100)}`,
        s = z("p", "sf-field__hint"),
        i = V8({
            options: [{
                value: "low",
                label: "低"
            }, {
                value: "medium",
                label: "中"
            }, {
                value: "high",
                label: "高"
            }],
            value: n.get().quality,
            label: "画质",
            onChange: w => {
                n.update({
                    quality: w
                }), s.textContent = E4[w]
            }
        });
    let a = 0;
    const o = () => {
            window.clearTimeout(a), a = 0
        },
        r = (w, T, E, A, C) => {
            const R = j8({
                    value: n.get()[E],
                    label: w,
                    onChange: P => {
                        E === "tutorial" && o(), n.update({
                            [E]: P
                        }), E === "autoBuy" && u()
                    }
                }),
                I = z("div", `sf-field sf-settings__row${A?" has-hint":""}`, z("span", "sf-field__label", _e(T), w), z("span", "sf-field__ctl", C, R.el));
            return I.dataset.sfSnd = "click", I.addEventListener("click", () => R.flip()), {
                row: I,
                toggle: R,
                hint: A ? z("p", "sf-field__hint", A) : null
            }
        },
        l = r("显示帧率", Vt("fps"), "showFps"),
        c = r("镜头震动", Vt("shake"), "cameraShake"),
        f = t === "match" ? z("button", "sf-link sf-settings__replay", "重看") : null,
        d = "金币够了自动购买推荐出装的下一件，阵亡时也会买。",
        h = r("自动出装", Vt("shop"), "autoBuy", d);

    function u() {
        if (!h.hint) return;
        const w = n.autoBuyNote?.() ?? null;
        h.hint.textContent = w ?? d, h.hint.classList.toggle("is-warn", w !== null)
    }
    const m = r("当前目标提示", Vt("target"), "objectiveHints", "在屏幕上方提示现在该做什么。"),
        x = r("新手引导", Vt("info"), "tutorial", "开局一步步教操作；打完一局后自动关闭。", f);
    f && (f.type = "button", f.dataset.sfSnd = "confirm", f.setAttribute("aria-label", "从第一步重看新手引导"), f.addEventListener("click", w => {
        w.stopPropagation(), o();
        const T = () => {
            a = 0, n.update({
                tutorial: !0
            })
        };
        n.get().tutorial ? n.onReplayTutorial ? n.onReplayTutorial() : (n.update({
            tutorial: !1
        }), a = window.setTimeout(T, bH)) : T(), x.toggle.set(!0), f.textContent = "已从头开始", window.setTimeout(() => {
            f.textContent = "重看"
        }, 1600)
    }));
    const p = (w, T, E) => {
            const A = z("span", "sf-field__val sf-num", e(n.get()[E])),
                C = EB({
                    value: n.get()[E],
                    label: w,
                    onInput: I => {
                        A.textContent = e(I), n.update({
                            [E]: I
                        })
                    },
                    onCommit: () => {
                        E !== "musicVolume" && n.audio?.ui("select")
                    }
                });
            return {
                row: z("div", "sf-field", z("span", "sf-field__label", _e(T), w), z("span", "sf-field__ctl", C.el, A)),
                slider: C,
                val: A
            }
        },
        g = p("主音量", Vt("volume"), "masterVolume"),
        y = p("音效", Vt("sfx"), "sfxVolume"),
        v = p("音乐", Vt("music"), "musicVolume"),
        _ = z("div", "sf-settings", z("section", "sf-settings__group sf-settings__group--assist", z("h3", "sf-heading", "对战辅助"), h.row, h.hint, m.row, m.hint, x.row, x.hint), z("section", "sf-settings__group", z("h3", "sf-heading", "画面"), z("div", "sf-field", z("span", "sf-field__label", _e(Vt("quality")), "画质"), z("span", "sf-field__ctl sf-settings__quality", i.el)), s, l.row, c.row), z("section", "sf-settings__group", z("h3", "sf-heading", "声音"), g.row, y.row, v.row)),
        k = () => {
            const w = n.get();
            i.set(w.quality), s.textContent = E4[w.quality], l.toggle.set(w.showFps), c.toggle.set(w.cameraShake), h.toggle.set(w.autoBuy), u(), m.toggle.set(w.objectiveHints), x.toggle.set(w.tutorial || a !== 0), g.slider.set(w.masterVolume), g.val.textContent = e(w.masterVolume), y.slider.set(w.sfxVolume), y.val.textContent = e(w.sfxVolume), v.slider.set(w.musicVolume), v.val.textContent = e(w.musicVolume)
        };
    k();
    const M = z("button", "sf-link", _e(Vt("again")), "恢复默认");
    M.type = "button", M.dataset.sfSnd = "click", M.addEventListener("click", () => {
        const {
            quality: w,
            tutorial: T,
            ...E
        } = dk;
        n.update(E), k()
    });
    const S = z("div", "sf-settings__foot", M);
    let b = 0;
    if (t === "match") {
        const w = po({
                label: "返回主菜单",
                icon: Vt("home"),
                variant: "ghost",
                sound: "back"
            }),
            T = w.querySelector(".sf-btn__label");
        let E = !1;
        w.addEventListener("click", () => {
            if (E) {
                window.clearTimeout(b), n.onQuit?.();
                return
            }
            E = !0, w.classList.remove("sf-btn--ghost"), w.classList.add("sf-btn--danger"), T.textContent = "再点一次确认退出", b = window.setTimeout(() => {
                E = !1, w.classList.add("sf-btn--ghost"), w.classList.remove("sf-btn--danger"), T.textContent = "返回主菜单"
            }, 3e3)
        }), S.append(w, po({
            label: "继续游戏",
            icon: Vt("play"),
            variant: "primary",
            sound: "confirm",
            onClick: () => n.onResume?.()
        }))
    } else S.append(po({
        label: "完成",
        variant: "primary",
        sound: "confirm",
        onClick: () => n.onResume?.()
    }));
    return {
        el: _,
        footer: S,
        refresh: k,
        dispose: () => window.clearTimeout(b)
    }
}

function ny(n, t) {
    const e = {
            dialog: null
        },
        s = wH({
            ...t,
            onResume: () => {
                e.dialog?.close(), t.onResume?.()
            },
            onQuit: () => {
                e.dialog?.close(), t.onQuit?.()
            }
        }),
        i = X8(n, {
            title: t.title ?? (t.mode === "match" ? "游戏暂停" : "设置"),
            content: s.el,
            footer: s.footer,
            width: G8(780),
            cls: "sf-dialog--settings",
            onClose: () => {
                s.dispose(), t.onClose?.()
            }
        });
    return e.dialog = i, i
}
const I2 = {
        passive: "被动",
        s1: "一技能",
        s2: "二技能",
        ult: "大招"
    },
    MH = {
        s1: "Q",
        s2: "E",
        ult: "R"
    },
    kH = ["passive", "s1", "s2", "ult"],
    SH = ["flash", "heal", "recall"];

