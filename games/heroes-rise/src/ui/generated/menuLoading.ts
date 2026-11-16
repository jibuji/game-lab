// GENERATED FILE — mechanical port of loading screen: CSS jH + team card qH + loading XH (bundle 62949-63090).
// Source: recon/original/bundle.pretty.js lines 62949-63090
// (regenerate with: node tools/gen-hud.mjs). Minified identifiers are kept
// verbatim so the bundle text stays diffable; behavior parity is the goal.
// @ts-nocheck
import { heroes as Se } from "../../data";
import { AB, Hf, Jn, Zn, _e, z, za } from "./uiKit";
import { z0 } from "./skillText";
import { Ar, Ml, S3, Tf, Vt, Zh, hh, k3 } from "./icons";
import { ey } from "./hudData";
import { Kx } from "./menuBackdrop";
import { WH } from "./tips";

export { jH };
export { qH };
export { XH };

const jH = Jn(`
.sf-loading { display: grid; grid-template-rows: auto minmax(0, 1fr) auto; gap: 10u; padding: max(18u, var(--sf-safe-t)) max(36u, var(--sf-safe-r)) max(22u, var(--sf-safe-b)) max(36u, var(--sf-safe-l)); background: rgba(3, 6, 16, 0.5); }
.sf-loading__head { display: flex; flex-direction: column; align-items: center; gap: 3u; animation: sf-drop-in 0.6s var(--sf-ease-out) both; }
.sf-loading__head .sf-title { font-size: max(20px, 32u); letter-spacing: 0.4em; margin-right: -0.4em; }
.sf-loading__mode { display: flex; align-items: center; gap: 10u; font-size: var(--sf-fs-sm); letter-spacing: 0.24em; color: var(--sf-c-text-2); }
.sf-loading__mode i { width: 4px; height: 4px; transform: rotate(45deg); background: var(--sf-c-gold-300); }

.sf-loading__versus { display: grid; grid-template-columns: minmax(0, 1fr) auto minmax(0, 1fr); align-items: center; gap: 14u; min-height: 0; }
.sf-loading__team { display: flex; flex-direction: column; gap: 10u; min-width: 0; --team: var(--sf-c-blue); }
.sf-loading__team--red { --team: var(--sf-c-red); }
.sf-loading__team-name { display: flex; align-items: center; gap: 10u; margin: 0; font-weight: 800; font-size: var(--sf-fs-lg); letter-spacing: 0.24em; color: var(--team); text-shadow: 0 0 12u color-mix(in srgb, var(--team) 60%, transparent); }
.sf-loading__team-name small { font-weight: 500; font-size: var(--sf-fs-xs); letter-spacing: 0.12em; color: var(--sf-c-text-2); text-shadow: none; }
.sf-loading__team-name::after { content: ''; flex: 1; height: 1px; background: linear-gradient(90deg, var(--team), transparent); opacity: 0.7; }
.sf-loading__team--red .sf-loading__team-name { flex-direction: row-reverse; }
.sf-loading__team--red .sf-loading__team-name::after { background: linear-gradient(270deg, var(--team), transparent); }
.sf-loading__cards { display: grid; grid-template-columns: repeat(5, minmax(0, 1fr)); gap: max(5px, 10u); }

.sf-lcard {
  --hero: #8fe9ff;
  position: relative; aspect-ratio: 10 / 27; min-width: 0; border-radius: 7u; overflow: hidden; isolation: isolate;
  background: #0a1128; box-shadow: 0 0 0 1px rgba(8, 13, 31, 0.9), 0 0 0 max(1.5px, 2u) color-mix(in srgb, var(--team) 55%, #1c2f60), var(--sf-shadow-1);
  animation: sf-left-in 0.6s var(--sf-ease-out) both;
}
.sf-loading__team--red .sf-lcard { animation-name: sf-right-in; }
.sf-lcard__pic { position: absolute; inset: 0 0 24% 0; }
.sf-lcard__pic.sf-portrait > img { object-position: 50% 20%; }
.sf-lcard::before { content: ''; position: absolute; inset: 0; z-index: 1; background: linear-gradient(180deg, color-mix(in srgb, var(--team) 34%, transparent) 0, transparent 22%, transparent 46%, rgba(8, 13, 31, 0.94) 72%, #080d1f 100%); pointer-events: none; }
.sf-lcard::after { content: ''; position: absolute; left: 0; right: 0; top: 0; height: max(2px, 3u); z-index: 2; background: var(--team); box-shadow: 0 0 10u var(--team); }
.sf-lcard__tag { position: absolute; left: 50%; top: 7u; z-index: 3; transform: translateX(-50%); }
.sf-lcard__info { position: absolute; left: 0; right: 0; bottom: 0; z-index: 3; display: flex; flex-direction: column; align-items: center; gap: 2u; padding: 0 3u 9u; text-align: center; }
.sf-lcard__role { display: inline-flex; align-items: center; gap: 3u; height: max(18px, 22u); margin-bottom: 2u; padding: 0 7u 0 3u; border-radius: 99px; font-size: var(--sf-fs-xs); font-weight: 800; line-height: 1; letter-spacing: 0.08em; white-space: nowrap; color: #08101f; background: var(--role); box-shadow: 0 0 0 max(1.5px, 2u) #0a1128, 0 0 10u color-mix(in srgb, var(--role) 60%, transparent); }
.sf-lcard__role .sf-i { width: max(13px, 15u); height: max(13px, 15u); vertical-align: 0; }
.sf-lcard__name { font-weight: 800; font-size: max(13px, 19u); line-height: 1.2; letter-spacing: 0.12em; margin-right: -0.12em; color: var(--sf-c-text); white-space: nowrap; }
.sf-lcard__title { font-size: var(--sf-fs-xs); line-height: 1.3; color: var(--sf-c-text-3); white-space: nowrap; }
.sf-lcard__lane { display: inline-flex; align-items: center; gap: 3u; font-size: var(--sf-fs-xs); line-height: 1.3; color: var(--sf-c-text-2); white-space: nowrap; }
.sf-lcard__lane .sf-i { width: 1.15em; height: 1.15em; }
.sf-lcard.is-me { transform: translateY(-8u); box-shadow: 0 0 0 1px rgba(8, 13, 31, 0.9), 0 0 0 max(2px, 2.5u) var(--sf-c-gold-200), 0 0 26u rgba(255, 214, 130, 0.5), var(--sf-shadow-2); animation-name: sf-lcard-me; }
.sf-lcard.is-me::after { background: var(--sf-c-gold-200); box-shadow: 0 0 12u var(--sf-c-gold-200); }
.sf-lcard.is-me .sf-lcard__name { color: var(--sf-c-gold-100); }
@keyframes sf-lcard-me { from { opacity: 0; transform: translate(-28u, 0); } to { opacity: 1; transform: translateY(-8u); } }

.sf-loading__vs { position: relative; display: grid; place-items: center; width: max(64px, 108u); align-self: stretch; animation: sf-vs-in 0.7s 0.35s var(--sf-ease-spring) both; }
.sf-loading__vs::before, .sf-loading__vs::after { content: ''; position: absolute; left: 50%; width: 1px; height: 30%; background: linear-gradient(180deg, transparent, var(--sf-c-gold-300)); }
.sf-loading__vs::before { top: 6%; }
.sf-loading__vs::after { bottom: 6%; transform: scaleY(-1); }
.sf-loading__vs b { position: relative; font-family: var(--sf-font-num); font-weight: 900; font-style: italic; font-size: max(34px, 64u); line-height: 1; letter-spacing: 0.02em; padding: 0 0.12em; }
.sf-loading__vs span { position: absolute; width: max(70px, 128u); height: max(70px, 128u); border-radius: 50%; background: radial-gradient(circle, rgba(255, 214, 130, 0.38), rgba(255, 214, 130, 0) 68%); animation: sf-vs-pulse 2.4s ease-in-out infinite; }
@keyframes sf-vs-in { from { opacity: 0; transform: scale(2.2); } to { opacity: 1; transform: none; } }
@keyframes sf-vs-pulse { 0%, 100% { transform: scale(0.9); opacity: 0.7; } 50% { transform: scale(1.15); opacity: 1; } }

.sf-loading__foot { display: flex; flex-direction: column; align-items: center; gap: 10u; animation: sf-rise-in 0.6s 0.3s var(--sf-ease-out) both; }
.sf-loading__tip { display: block; min-height: 3em; margin: 0; max-width: 760u; font-size: var(--sf-fs-md); line-height: 1.5; color: var(--sf-c-text); text-align: center; text-shadow: 0 1px 4px rgba(0, 0, 0, 0.9); }
.sf-loading__tip .sf-i { margin-right: 0.4em; color: var(--sf-c-gold-300); }
.sf-loading__tip span { transition: opacity 0.35s linear; }
.sf-loading__tip.is-out span { opacity: 0; }
.sf-loading__bar { width: min(100%, 900u); display: grid; grid-template-columns: 1fr auto; gap: 6u 12u; align-items: baseline; }
.sf-loading__bar .sf-progress { grid-column: 1 / -1; }
/* 进度条不走缓动：加载的每一步都是同步的重活，两步之间主线程只让出一帧，缓动根本来不及播——百分比到了 100%，条还停在开头 */
.sf-loading__bar .sf-progress__fill, .sf-loading__bar .sf-progress__spark { transition: none; }
.sf-loading__label { font-size: var(--sf-fs-sm); letter-spacing: 0.1em; color: var(--sf-c-text-2); }
.sf-loading__pct { font-size: var(--sf-fs-lg); color: var(--sf-c-gold-200); }
.sf-loading-root.is-closing { animation: sf-fade-out 0.4s linear both; pointer-events: none; }

@media (max-height: 520px) and (orientation: landscape) {
  .sf-loading { gap: 6u; padding-top: max(8u, var(--sf-safe-t)); padding-bottom: max(10u, var(--sf-safe-b)); }
  .sf-loading__head { flex-direction: row; justify-content: center; gap: 18u; }
  .sf-loading__team { gap: 6u; }
  .sf-lcard { aspect-ratio: 10 / 19.5; }
  .sf-lcard__title { display: none; }
  .sf-lcard__info { padding-bottom: 6u; }
  .sf-loading__foot { gap: 5u; }
  .sf-loading__tip { min-height: 1.5em; font-size: var(--sf-fs-sm); }
}
@media (max-height: 520px) and (orientation: landscape) and (max-width: 780px) {
  .sf-loading { padding-left: max(16u, var(--sf-safe-l)); padding-right: max(16u, var(--sf-safe-r)); }
  .sf-loading__mode { letter-spacing: 0.08em; }
  .sf-loading__vs { width: 56px; }
  .sf-lcard { aspect-ratio: 10 / 18; }
  .sf-lcard__lane { display: none; }
  .sf-lcard__tag { top: 3px; }
  .sf-lcard__tag .sf-badge { height: 15px; padding: 0 4px; font-size: 10px; }
  .sf-lcard__role { height: 16px; padding: 0 5px 0 2px; font-size: 10px; letter-spacing: 0.02em; }
  .sf-lcard__role .sf-i { width: 12px; height: 12px; }
  .sf-lcard__name { font-size: 12px; letter-spacing: 0.04em; margin-right: 0; }
}
@media (orientation: portrait) {
  .sf-loading { padding-left: max(12u, var(--sf-safe-l)); padding-right: max(12u, var(--sf-safe-r)); }
  .sf-loading__versus { grid-template-columns: minmax(0, 1fr); grid-template-rows: auto auto auto; align-content: center; gap: 6u; }
  .sf-loading__vs { width: auto; height: max(52px, 76u); }
  .sf-loading__vs::before, .sf-loading__vs::after { left: auto; top: 50%; bottom: auto; width: 34%; height: 1px; }
  .sf-loading__vs::before { left: 4%; background: linear-gradient(90deg, transparent, var(--sf-c-gold-300)); }
  .sf-loading__vs::after { right: 4%; transform: none; background: linear-gradient(270deg, transparent, var(--sf-c-gold-300)); }
  .sf-lcard { aspect-ratio: 10 / 24; }
  .sf-lcard__title { display: none; }
  .sf-loading__team--red .sf-loading__team-name { flex-direction: row; }
  .sf-loading__team--red .sf-loading__team-name::after { background: linear-gradient(90deg, var(--team), transparent); }
  /* 顶部那行字窄屏放不下：收紧字距，整段整段地换行 */
  .sf-loading__mode { flex-wrap: wrap; justify-content: center; gap: 2u 8u; letter-spacing: 0.08em; white-space: nowrap; }
}
`);

function qH(n, t, e, s, i) {
    const a = Se[t],
        o = z("span", "sf-lcard__role", _e(Ar(a.role)), a.roleName),
        r = z("div", `sf-lcard${s?" is-me":""}`, Zh(n, t, "sf-lcard__pic"), z("span", "sf-lcard__tag", s ? za("你", "me") : za("AI", "mute")), z("span", "sf-lcard__info", o, z("span", "sf-lcard__name", a.name), z("span", "sf-lcard__title", a.title), z("span", "sf-lcard__lane", _e(k3(a.lane)), S3[a.lane])));
    return r.setAttribute("aria-label", `${z0(a)}，${a.title}`), r.style.setProperty("--hero", a.palette.glow), r.style.setProperty("--role", Tf[a.role]), r.style.animationDelay = `${.1+(e===0?i:4-i)*.07}s`, r
}

function XH(n, t, e) {
    Hf(), Zn("sf-menu-loading", jH);
    const s = y => z("section", `sf-loading__team sf-loading__team--${y===0?"blue":"red"}`, z("h3", "sf-loading__team-name", y === 0 ? "蓝色方" : "红色方", z("small", null, y === 0 ? "我方" : `敌方 · AI ${hh[t.difficulty].label}`)), z("div", "sf-loading__cards", ...Ml.map((v, _) => qH(e, v, y, y === 0 && v === t.heroId, _)))),
        i = z("span"),
        a = z("p", "sf-loading__tip", _e(Vt("info")), i),
        o = z("span", "sf-loading__label", "正在准备战场…"),
        r = z("span", "sf-loading__pct sf-num", "0%"),
        l = AB(),
        c = z("div", "sf-screen sf-loading", z("header", "sf-loading__head", z("h2", "sf-title sf-metal", "星陨高原"), z("p", "sf-loading__mode", "5v5 对战", z("i"), `你的英雄：${z0(t.heroId)}`, z("i"), `对手难度：${hh[t.difficulty].label}`)), z("div", "sf-loading__versus", s(0), z("div", "sf-loading__vs", z("span"), z("b", "sf-metal", "VS")), s(1)), z("footer", "sf-loading__foot", a, z("div", "sf-loading__bar", o, r, l.el))),
        f = z("div", "sf-root sf-loading-root", c),
        d = Kx(f, "menu");
    n.appendChild(f);
    const h = WH(ey());
    let u = (Ml.indexOf(t.heroId) * 5 + Math.floor(Math.random() * h.length)) % h.length;
    i.textContent = h[u];
    let m = 0;
    const x = window.setInterval(() => {
        a.classList.add("is-out"), m = window.setTimeout(() => {
            u = (u + 1) % h.length, i.textContent = h[u], a.classList.remove("is-out")
        }, 360)
    }, 4200);
    let p = !1,
        g = 0;
    return {
        setProgress(y, v) {
            p || (g = Math.max(g, Math.max(0, Math.min(1, y))), l.set(g), r.textContent = `${Math.round(g*100)}%`, v && (o.textContent = v))
        },
        close() {
            p || (p = !0, window.clearInterval(x), window.clearTimeout(m), f.classList.add("is-closing"), window.setTimeout(() => {
                d.dispose(), f.remove()
            }, 400))
        }
    }
}
