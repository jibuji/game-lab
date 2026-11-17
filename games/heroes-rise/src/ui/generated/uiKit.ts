// GENERATED FILE — mechanical port of DOM kit: storage H8/Wx/$8 + CSS unit helpers Jn/_B/bB + injector Zn + svg url jx + theme wB/MB/kB/Qe/SB/TB + element builders z..za + sound qx + tooltip M0/T2/zi + dialog X8 + theme applier Hf (bundle 58896-59888).
// Source: recon/original/bundle.pretty.js lines 58896-59888
// (regenerate with: node tools/gen-hud.mjs). Minified identifiers are kept
// verbatim so the bundle text stays diffable; behavior parity is the goal.
// @ts-nocheck


export { O8 };
export { B8 };
export { H8 };
export { Wx };
export { $8 };
export { Jn };
export { bB };
export { _B };
export { G8 };
export { Zn };
export { jx };
export { S2 };
export { wB };
export { MB };
export { kB };
export { Qe };
export { SB };
export { TB };
export { z };
export { b3 };
export { _e };
export { ro };
export { po };
export { T0 };
export { V8 };
export { W8 };
export { EB };
export { j8 };
export { AB };
export { za };
export { RB };
export { qx };
export { CB };
export { q1 };
export { Sf };
export { q8 };
export { Xx };
export { Yx };
export { X8 };
export { ms };
export { lo };
export { Ih };
export { f4 };
export { Y8 };
export { K8 };
export { Z8 };
export { w0 };
export { Q8 };
export { M0 };
export { zi };
export { T2 };
export { Fp };
export { Hf };

const O8 = new Map;

function B8() {
    try {
        return globalThis.localStorage ?? null
    } catch {
        return null
    }
}

function H8(n) {
    const t = O8.get(n);
    if (t !== void 0) return t;
    try {
        return B8()?.getItem(n) ?? null
    } catch {
        return null
    }
}

function Wx(n, t) {
    O8.set(n, t);
    try {
        B8()?.setItem(n, t)
    } catch {}
}

function $8(n) {
    const t = H8(n);
    if (t === null || t === "") return null;
    try {
        return JSON.parse(t)
    } catch {
        return null
    }
}

function Jn(n) {
    return _B(n).replace(/(^|[\s(,:])(-?(?:\d+\.?\d*|\.\d+))u(?![\w%])/g, (t, e, s) => `${e}calc(var(--sf-u) * ${s})`)
}

function bB(n) {
    let t = "",
        e = 0;
    for (;;) {
        const s = n.indexOf("color-mix(", e);
        if (s < 0) return t + n.slice(e);
        t += n.slice(e, s);
        let i = 0,
            a = s + 9;
        const o = [];
        for (; a < n.length; a++) {
            const l = n[a];
            if (l === "(") i++;
            else if (l === ")") {
                if (i--, i === 0) break
            } else l === "," && i === 1 && o.push(a)
        }
        const r = o.length >= 2 ? n.slice(o[0] + 1, o[1]).trim().replace(/\s+[\d.]+%$/, "") : "currentColor";
        t += r, e = a + 1
    }
}

function _B(n) {
    return n.replace(/([;{]\s*)([\w-]+)(\s*:\s*)([^;{}]*color-mix\([^;{}]*)/g, (t, e, s, i, a) => `${e}${s}${i}${bB(a)}; ${s}${i}${a}`)
}
const G8 = n => `calc(var(--sf-u) * ${n})`;

function Zn(n, t) {
    if (typeof document > "u" || document.getElementById(n)) return;
    const e = document.createElement("style");
    e.id = n, e.textContent = t, document.head.appendChild(e)
}

function jx(n) {
    return `url("data:image/svg+xml,${encodeURIComponent(n).replace(/'/g,"%27").replace(/"/g,"%22")}")`
}
const S2 = n => jx(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 16 16"><path d="M8 0Q8.8 7.2 16 8Q8.8 8.8 8 16Q7.2 8.8 0 8Q7.2 7.2 8 0Z" fill="${n}"/></svg>`),
    wB = Jn(`
/* ───────────── 根容器 ───────────── */
.sf-root {
  position: absolute; inset: 0; overflow: hidden;
  font-family: var(--sf-font); font-size: var(--sf-fs-md); line-height: 1.5; color: var(--sf-c-text);
  -webkit-font-smoothing: antialiased; -moz-osx-font-smoothing: grayscale;
  -webkit-text-size-adjust: 100%; text-size-adjust: 100%;
  -webkit-user-select: none; user-select: none; -webkit-tap-highlight-color: transparent;
  -webkit-touch-callout: none;
}
.sf-root *, .sf-root *::before, .sf-root *::after { box-sizing: border-box; }
.sf-root button, .sf-root input { font-family: inherit; }
.sf-root button { -webkit-tap-highlight-color: transparent; touch-action: manipulation; }
.sf-root :focus { outline: none; }
.sf-root :focus-visible { outline: 2px solid var(--sf-c-cyan-300); outline-offset: 2px; }
.sf-root img { -webkit-user-drag: none; }

.sf-num { font-family: var(--sf-font-num); font-variant-numeric: tabular-nums; letter-spacing: 0.02em; }
.sf-dim { color: var(--sf-c-text-3); }
.sf-gold { color: var(--sf-c-gold-200); }
.sf-cyan { color: var(--sf-c-cyan-300); }
.sf-hidden { display: none !important; }

/* 内联 SVG 图标 */
.sf-ico { display: block; width: 100%; height: 100%; }
.sf-i { display: inline-block; width: 1.25em; height: 1.25em; flex: none; vertical-align: -0.24em; }
.sf-i > svg { display: block; width: 100%; height: 100%; }

/* ───────────── 滚动区 ───────────── */
.sf-scroll {
  overflow: hidden auto; overscroll-behavior: contain; -webkit-overflow-scrolling: touch; touch-action: pan-y;
  scrollbar-width: thin; scrollbar-color: rgba(224, 177, 96, 0.45) transparent;
}
.sf-scroll::-webkit-scrollbar { width: max(4px, 5u); height: max(4px, 5u); }
.sf-scroll::-webkit-scrollbar-thumb { background: rgba(224, 177, 96, 0.45); border-radius: 99px; }
.sf-scroll::-webkit-scrollbar-track { background: transparent; }

/* ───────────── 面板 ───────────── */
.sf-panel {
  position: relative; border-radius: var(--sf-r-md);
  background: var(--sf-bg-panel);
  box-shadow: var(--sf-shadow-2), inset 0 1px 0 rgba(143, 233, 255, 0.14);
}
/* 金色星轨描边：左上、右下两角最亮，沿边缘渐隐 */
.sf-panel::before {
  content: ''; position: absolute; inset: 0; border-radius: inherit; padding: 1px; pointer-events: none;
  background: conic-gradient(from 315deg at 50% 50%,
    rgba(255, 231, 173, 0.95) 0deg, rgba(224, 177, 96, 0.34) 38deg, rgba(160, 180, 230, 0.16) 110deg,
    rgba(224, 177, 96, 0.3) 150deg, rgba(255, 231, 173, 0.8) 180deg, rgba(224, 177, 96, 0.3) 212deg,
    rgba(160, 180, 230, 0.16) 250deg, rgba(224, 177, 96, 0.34) 322deg, rgba(255, 231, 173, 0.95) 360deg);
  -webkit-mask: linear-gradient(#000 0 0) content-box, linear-gradient(#000 0 0);
  -webkit-mask-composite: xor;
  mask: linear-gradient(#000 0 0) content-box exclude, linear-gradient(#000 0 0);
}
/* 角上的四芒星 + 顶边一道青色高光 */
.sf-panel::after {
  content: ''; position: absolute; inset: -7u; pointer-events: none;
  background-repeat: no-repeat;
  background-position: left 1u top 1u, right 3u bottom 3u, center top calc(7u + 1px);
  background-size: 15u 15u, 10u 10u, 56% 1px;
}
.sf-panel--plain::after { display: none; }
.sf-panel--flat { box-shadow: inset 0 1px 0 rgba(143, 233, 255, 0.1); }
/* 内嵌小面板：更暗、无装饰，用于面板里的分组 */
.sf-inset {
  border-radius: var(--sf-r-sm); background: var(--sf-bg-inset);
  box-shadow: inset 0 0 0 1px var(--sf-c-line);
}

/* ───────────── 标题字 ───────────── */
.sf-metal {
  background: var(--sf-grad-gold-text); -webkit-background-clip: text; background-clip: text;
  color: transparent; -webkit-text-fill-color: transparent;
  filter: drop-shadow(0 1u 0 rgba(70, 40, 8, 0.9)) drop-shadow(0 3u 8u rgba(0, 0, 0, 0.55));
}
.sf-metal--steel { background-image: var(--sf-grad-steel-text); filter: drop-shadow(0 1u 0 rgba(10, 16, 40, 0.9)) drop-shadow(0 3u 8u rgba(0, 0, 0, 0.55)); }
.sf-title { margin: 0; font-weight: 800; font-size: var(--sf-fs-2xl); line-height: 1.15; letter-spacing: 0.16em; }
.sf-subtitle { margin: 0; font-weight: 700; font-size: var(--sf-fs-xl); line-height: 1.2; letter-spacing: 0.1em; }

/* 分节小标题：菱形 + 渐隐星轨线 */
.sf-heading {
  display: flex; align-items: center; gap: 8u; margin: 0;
  font-weight: 700; font-size: var(--sf-fs-sm); line-height: 1.2; letter-spacing: 0.2em; color: var(--sf-c-gold-300);
}
.sf-heading::before {
  content: ''; flex: none; width: max(5px, 6u); height: max(5px, 6u); transform: rotate(45deg);
  background: var(--sf-grad-gold); box-shadow: 0 0 6u rgba(255, 214, 130, 0.7);
}
.sf-heading::after { content: ''; flex: 1; height: 1px; background: linear-gradient(90deg, var(--sf-c-gold-line), rgba(232, 199, 122, 0)); }

.sf-divider { height: 1px; border: 0; margin: 0; background: linear-gradient(90deg, rgba(150, 178, 235, 0), var(--sf-c-line-strong) 20%, var(--sf-c-line-strong) 80%, rgba(150, 178, 235, 0)); }

/* ───────────── 按钮 ───────────── */
.sf-btn {
  --sf-btn-h: max(40px, 46u); --sf-btn-cut: var(--sf-cut);
  --sf-btn-edge: linear-gradient(180deg, rgba(255, 231, 173, 0.95), rgba(192, 140, 60, 0.5));
  --sf-btn-fill: linear-gradient(180deg, #20356c, #0d1836 70%, #0a1128);
  position: relative; isolation: isolate; display: inline-flex; align-items: center; justify-content: center; gap: 8u;
  min-height: var(--sf-btn-h); min-width: var(--sf-btn-h); padding: 0 24u; margin: 0; border: 0; background: none;
  color: var(--sf-c-gold-200); font-weight: 700; font-size: var(--sf-fs-lg); line-height: 1; letter-spacing: 0.14em;
  white-space: nowrap; cursor: pointer;
  transition: transform var(--sf-t-fast) var(--sf-ease-out), filter var(--sf-t-fast) linear;
}
.sf-btn::before, .sf-btn::after {
  content: ''; position: absolute; z-index: -1; pointer-events: none;
  clip-path: polygon(var(--sf-btn-cut) 0, 100% 0, 100% calc(100% - var(--sf-btn-cut)), calc(100% - var(--sf-btn-cut)) 100%, 0 100%, 0 var(--sf-btn-cut));
}
.sf-btn::before { inset: 0; background: var(--sf-btn-edge); }
.sf-btn::after {
  inset: 1px;
  background:
    linear-gradient(105deg, rgba(255, 255, 255, 0) 42%, rgba(255, 255, 255, 0.5) 50%, rgba(255, 255, 255, 0) 58%) no-repeat 160% 0 / 250% 100%,
    linear-gradient(180deg, rgba(255, 255, 255, 0.16), rgba(255, 255, 255, 0) 46%),
    var(--sf-btn-fill);
  transition: background-position 0s;
}
.sf-btn > * { position: relative; }
.sf-btn .sf-i { width: 1.2em; height: 1.2em; margin-left: -0.1em; }
@media (hover: hover) {
  .sf-btn:hover { filter: brightness(1.14) drop-shadow(0 0 8u rgba(255, 214, 130, 0.35)); }
  .sf-btn:hover::after { background-position: -60% 0, 0 0, 0 0; transition: background-position 0.55s var(--sf-ease-out); }
}
.sf-btn:active { transform: translateY(1.5u) scale(0.985); filter: brightness(0.88); }
.sf-btn:disabled, .sf-btn.is-disabled { filter: grayscale(0.9) brightness(0.72); opacity: 0.6; pointer-events: none; cursor: default; }

.sf-btn--primary {
  --sf-btn-edge: linear-gradient(180deg, #fffbe9, #7a5220);
  --sf-btn-fill: var(--sf-grad-gold);
  color: #2b1a04; text-shadow: 0 1px 0 rgba(255, 255, 255, 0.4);
}
@media (hover: hover) { .sf-btn--primary:hover { filter: brightness(1.08) drop-shadow(0 0 12u rgba(255, 214, 130, 0.6)); } }
.sf-btn--ghost {
  --sf-btn-edge: linear-gradient(180deg, rgba(150, 178, 235, 0.5), rgba(150, 178, 235, 0.22));
  --sf-btn-fill: linear-gradient(180deg, rgba(22, 36, 76, 0.92), rgba(10, 17, 40, 0.92));
  color: var(--sf-c-text-2);
}
.sf-btn--danger {
  --sf-btn-edge: linear-gradient(180deg, #ffc3b5, #6e1820);
  --sf-btn-fill: linear-gradient(180deg, #f27262, #c23b40 55%, #8f2331);
  color: #fff5f0; text-shadow: 0 1px 0 rgba(80, 10, 16, 0.6);
}
.sf-btn--sm { --sf-btn-h: max(36px, 36u); --sf-btn-cut: 6u; padding: 0 14u; font-size: var(--sf-fs-sm); letter-spacing: 0.08em; }
.sf-btn--lg { --sf-btn-h: max(48px, 60u); --sf-btn-cut: 13u; padding: 0 40u; font-size: max(17px, 23u); font-weight: 800; letter-spacing: 0.28em; }
.sf-btn--block { display: flex; width: 100%; }
/* 主按钮呼吸光：用于每屏唯一的主行动。只动 opacity（合成层动画），不逐帧重算滤镜 */
.sf-btn__glow {
  position: absolute; inset: -12u -16u; z-index: -2; pointer-events: none; border-radius: 50%;
  background: radial-gradient(closest-side, rgba(255, 214, 130, 0.75), rgba(255, 214, 130, 0.28) 55%, rgba(255, 214, 130, 0));
  animation: sf-btn-pulse 2.4s ease-in-out infinite;
}
@keyframes sf-btn-pulse { 0%, 100% { opacity: 0.25; } 50% { opacity: 1; } }

/* 图标按钮 */
.sf-iconbtn {
  position: relative; display: inline-grid; place-items: center; flex: none;
  width: var(--sf-hit); height: var(--sf-hit); padding: 0; margin: 0; cursor: pointer;
  border: 0; border-radius: 9u; color: var(--sf-c-gold-200);
  background: linear-gradient(180deg, rgba(32, 53, 108, 0.9), rgba(10, 17, 40, 0.92));
  box-shadow: inset 0 0 0 1px var(--sf-c-gold-line), inset 0 1px 0 1px rgba(143, 233, 255, 0.12), var(--sf-shadow-1);
  transition: transform var(--sf-t-fast) var(--sf-ease-out), filter var(--sf-t-fast) linear, color var(--sf-t-fast) linear;
}
.sf-iconbtn > .sf-i { width: 52%; height: 52%; }
@media (hover: hover) { .sf-iconbtn:hover { filter: brightness(1.25); color: var(--sf-c-gold-100); } }
.sf-iconbtn:active { transform: scale(0.94); filter: brightness(0.88); }
.sf-iconbtn:disabled { opacity: 0.45; pointer-events: none; }
.sf-iconbtn--quiet { background: none; box-shadow: none; color: var(--sf-c-text-2); }

/* 文字链接式按钮 */
.sf-link {
  display: inline-flex; align-items: center; gap: 6u; min-height: max(32px, 32u); padding: 0 6u; margin: 0; border: 0; background: none; cursor: pointer;
  color: var(--sf-c-text-3); font-size: var(--sf-fs-sm); letter-spacing: 0.06em;
  transition: color var(--sf-t-fast) linear;
}
@media (hover: hover) { .sf-link:hover { color: var(--sf-c-cyan-300); } }
.sf-link:active { color: var(--sf-c-cyan-200); }

/* ───────────── 分段选择 ───────────── */
.sf-seg {
  display: inline-grid; grid-auto-flow: column; grid-auto-columns: 1fr; gap: 3u; padding: 3u;
  border-radius: 8u; background: var(--sf-bg-inset); box-shadow: inset 0 0 0 1px var(--sf-c-line-strong);
}
.sf-seg--block { display: grid; width: 100%; }
.sf-seg__opt {
  position: relative; min-height: max(34px, 36u); padding: 0 16u; margin: 0; border: 0; border-radius: 6u; cursor: pointer;
  background: transparent; color: var(--sf-c-text-3); font-weight: 700; font-size: var(--sf-fs-md); letter-spacing: 0.1em; white-space: nowrap;
  transition: color var(--sf-t-fast) linear, background var(--sf-t-fast) linear;
}
@media (hover: hover) { .sf-seg__opt:hover { color: var(--sf-c-text); background: var(--sf-bg-raise); } }
.sf-seg__opt.is-active {
  color: #2b1a04; background: var(--sf-grad-gold); text-shadow: 0 1px 0 rgba(255, 255, 255, 0.35);
  box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.65), inset 0 0 0 1px rgba(122, 82, 32, 0.6), 0 2u 10u rgba(255, 200, 100, 0.28);
}

/* ───────────── 标签页 ───────────── */
.sf-tabs { display: flex; gap: 2u; box-shadow: inset 0 -1px 0 var(--sf-c-line-strong); }
.sf-tab {
  position: relative; display: inline-flex; align-items: center; justify-content: center; gap: 6u;
  min-height: var(--sf-hit); padding: 0 18u; margin: 0; border: 0; background: none; cursor: pointer;
  color: var(--sf-c-text-3); font-weight: 700; font-size: var(--sf-fs-md); letter-spacing: 0.12em; white-space: nowrap;
  transition: color var(--sf-t-fast) linear;
}
@media (hover: hover) { .sf-tab:hover { color: var(--sf-c-text); } }
.sf-tab::after {
  content: ''; position: absolute; left: 10u; right: 10u; bottom: 0; height: 2px; opacity: 0; transform: scaleX(0.3);
  background: linear-gradient(90deg, rgba(243, 207, 133, 0), var(--sf-c-gold-200), rgba(243, 207, 133, 0));
  transition: opacity var(--sf-t-mid) linear, transform var(--sf-t-mid) var(--sf-ease-out);
}
.sf-tab::before {
  content: ''; position: absolute; left: 50%; bottom: -3u; width: 7u; height: 7u; margin-left: -3.5u; opacity: 0;
  transform: rotate(45deg) scale(0.4); background: var(--sf-c-gold-200); box-shadow: 0 0 8u rgba(255, 214, 130, 0.9);
  transition: opacity var(--sf-t-mid) linear, transform var(--sf-t-mid) var(--sf-ease-spring);
}
.sf-tab.is-active { color: var(--sf-c-gold-200); }
.sf-tab.is-active::after { opacity: 1; transform: none; }
.sf-tab.is-active::before { opacity: 1; transform: rotate(45deg); }

/* ───────────── 滑块 ───────────── */
.sf-slider {
  --sf-fill: 50%; --sf-sl-track: max(5px, 6u); --sf-sl-thumb: max(20px, 22u);
  -webkit-appearance: none; appearance: none; display: block; width: 100%; height: max(36px, 40u); margin: 0; padding: 0;
  background: transparent; cursor: pointer; touch-action: pan-y;
}
.sf-slider::-webkit-slider-runnable-track {
  height: var(--sf-sl-track); border-radius: 99px;
  background: linear-gradient(90deg, var(--sf-c-cyan-600), var(--sf-c-cyan-300)) no-repeat 0 0 / var(--sf-fill) 100%, rgba(4, 8, 22, 0.7);
  box-shadow: 0 0 0 1px var(--sf-c-line-strong);
}
.sf-slider::-webkit-slider-thumb {
  -webkit-appearance: none; appearance: none; width: var(--sf-sl-thumb); height: var(--sf-sl-thumb);
  margin-top: calc((var(--sf-sl-track) - var(--sf-sl-thumb)) / 2); border: 0; border-radius: 50%;
  background: radial-gradient(circle at 36% 30%, #fffbe9, #f3cf85 46%, #a8742c);
  box-shadow: 0 0 0 2px rgba(8, 14, 34, 0.95), 0 0 0 3px var(--sf-c-gold-400), 0 2u 6u rgba(0, 0, 0, 0.55);
  transition: transform var(--sf-t-fast) var(--sf-ease-out);
}
.sf-slider:active::-webkit-slider-thumb { transform: scale(1.14); }
.sf-slider::-moz-range-track { height: var(--sf-sl-track); border-radius: 99px; background: rgba(4, 8, 22, 0.7); box-shadow: 0 0 0 1px var(--sf-c-line-strong); }
.sf-slider::-moz-range-progress { height: var(--sf-sl-track); border-radius: 99px; background: linear-gradient(90deg, var(--sf-c-cyan-600), var(--sf-c-cyan-300)); }
.sf-slider::-moz-range-thumb {
  width: var(--sf-sl-thumb); height: var(--sf-sl-thumb); border: 0; border-radius: 50%;
  background: radial-gradient(circle at 36% 30%, #fffbe9, #f3cf85 46%, #a8742c);
  box-shadow: 0 0 0 2px rgba(8, 14, 34, 0.95), 0 0 0 3px var(--sf-c-gold-400), 0 2u 6u rgba(0, 0, 0, 0.55);
}

/* ───────────── 开关 ───────────── */
.sf-toggle {
  --sf-tg-h: max(26px, 28u); --sf-tg-w: max(48px, 52u);
  position: relative; flex: none; width: var(--sf-tg-w); height: var(--sf-tg-h); padding: 0; margin: 0; border: 0; border-radius: 99px; cursor: pointer;
  background: rgba(4, 8, 22, 0.7); box-shadow: inset 0 0 0 1px var(--sf-c-line-strong);
  transition: background var(--sf-t-mid) linear, box-shadow var(--sf-t-mid) linear;
}
.sf-toggle::after {
  content: ''; position: absolute; top: 3px; left: 3px; width: calc(var(--sf-tg-h) - 6px); height: calc(var(--sf-tg-h) - 6px); border-radius: 50%;
  background: radial-gradient(circle at 36% 30%, #c5d3ee, #7f8fb4 55%, #44517a);
  box-shadow: 0 1u 4u rgba(0, 0, 0, 0.5);
  transition: transform var(--sf-t-mid) var(--sf-ease-spring), background var(--sf-t-mid) linear;
}
.sf-toggle[aria-checked='true'] {
  background: linear-gradient(90deg, #14506e, var(--sf-c-cyan-500));
  box-shadow: inset 0 0 0 1px var(--sf-c-cyan-300), 0 0 10u rgba(92, 214, 247, 0.35);
}
.sf-toggle[aria-checked='true']::after {
  transform: translateX(calc(var(--sf-tg-w) - var(--sf-tg-h)));
  background: radial-gradient(circle at 36% 30%, #fffbe9, #f3cf85 46%, #a8742c);
}

/* ───────────── 徽标 ───────────── */
.sf-badge {
  --sf-bd: 224, 177, 96;
  display: inline-flex; align-items: center; gap: 4u; flex: none; height: max(18px, 20u); padding: 0 7u; border-radius: 3u;
  font-weight: 700; font-size: var(--sf-fs-xs); line-height: 1; letter-spacing: 0.08em; white-space: nowrap;
  color: rgb(var(--sf-bd)); background: rgba(var(--sf-bd), 0.14); box-shadow: inset 0 0 0 1px rgba(var(--sf-bd), 0.5);
}
.sf-badge .sf-i { width: 1.1em; height: 1.1em; }
.sf-badge--cyan { --sf-bd: 143, 233, 255; }
.sf-badge--blue { --sf-bd: 110, 180, 255; }
.sf-badge--red { --sf-bd: 255, 120, 120; }
.sf-badge--green { --sf-bd: 111, 227, 161; }
.sf-badge--violet { --sf-bd: 190, 160, 255; }
.sf-badge--mute { --sf-bd: 150, 165, 200; }
.sf-badge--solid { color: #2b1a04; background: var(--sf-grad-gold); box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.6), 0 0 8u rgba(255, 214, 130, 0.4); }
.sf-badge--me { color: #14240a; background: linear-gradient(180deg, #e2ffb0, #9bdc4c); box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.6), 0 0 8u rgba(183, 243, 107, 0.45); }

/* ───────────── 进度条 ───────────── */
.sf-progress {
  --sf-p: 0;
  position: relative; height: max(8px, 10u); border-radius: 99px; background: rgba(4, 8, 22, 0.7);
  box-shadow: inset 0 0 0 1px var(--sf-c-line-strong), 0 0 0 3u rgba(8, 13, 31, 0.5);
}
.sf-progress__fill {
  position: absolute; left: 1px; top: 1px; bottom: 1px; width: calc((100% - 2px) * var(--sf-p)); min-width: max(6px, 8u); border-radius: inherit; overflow: hidden;
  background: linear-gradient(90deg, #1c84b0, #5cd6f7 60%, #fff4d6);
  box-shadow: 0 0 12u rgba(92, 214, 247, 0.55);
  transition: width 0.4s var(--sf-ease-out);
}
.sf-progress__fill::after {
  content: ''; position: absolute; inset: 0;
  background: linear-gradient(100deg, rgba(255, 255, 255, 0) 30%, rgba(255, 255, 255, 0.65) 50%, rgba(255, 255, 255, 0) 70%) 0 0 / 60% 100% no-repeat;
  animation: sf-shimmer 1.6s linear infinite;
}
.sf-progress__spark {
  position: absolute; top: 50%; left: calc((100% - 2px) * var(--sf-p)); width: 26u; height: 26u; margin: -13u 0 0 -13u; pointer-events: none;
  background-repeat: no-repeat; background-position: center; background-size: contain;
  filter: drop-shadow(0 0 6u rgba(255, 244, 214, 0.9));
  transition: left 0.4s var(--sf-ease-out); animation: sf-twinkle 1.2s ease-in-out infinite;
}

/* ───────────── 图标槽 / 头像框 ───────────── */
.sf-slot {
  --sf-slot: 48u;
  position: relative; display: inline-block; flex: none; width: var(--sf-slot); height: var(--sf-slot); padding: 0; margin: 0; border: 0;
  border-radius: 16%; overflow: hidden; background: #0a1128;
  box-shadow: 0 0 0 1px rgba(8, 13, 31, 0.95), 0 0 0 max(2px, 2u) rgba(224, 177, 96, 0.55), 0 3u 8u rgba(0, 0, 0, 0.5);
}
.sf-slot > svg, .sf-slot > img { display: block; width: 100%; height: 100%; object-fit: cover; }
.sf-slot::after {
  content: ''; position: absolute; inset: 0; border-radius: inherit; pointer-events: none;
  box-shadow: inset 0 0 0 1px rgba(255, 255, 255, 0.16), inset 0 -8u 12u rgba(0, 0, 0, 0.28);
}
.sf-slot--round { border-radius: 50%; }
.sf-slot--plain { box-shadow: 0 0 0 1px rgba(150, 178, 235, 0.3); }
.sf-slot--empty { background: rgba(4, 8, 22, 0.6); box-shadow: inset 0 0 0 1px var(--sf-c-line-strong); }
.sf-slot--empty::after { box-shadow: none; }
.sf-slot--cyan { box-shadow: 0 0 0 1px rgba(8, 13, 31, 0.95), 0 0 0 max(2px, 2u) rgba(92, 214, 247, 0.7), 0 3u 8u rgba(0, 0, 0, 0.5); }
button.sf-slot { cursor: pointer; transition: transform var(--sf-t-fast) var(--sf-ease-out), box-shadow var(--sf-t-fast) linear, filter var(--sf-t-fast) linear; }
@media (hover: hover) { button.sf-slot:hover { filter: brightness(1.15); } }
button.sf-slot:active { transform: scale(0.94); }
.sf-slot.is-active { box-shadow: 0 0 0 1px rgba(8, 13, 31, 0.95), 0 0 0 max(2px, 2.5u) var(--sf-c-gold-100), 0 0 16u rgba(255, 214, 130, 0.75); }

/* ───────────── 英雄头像 / 星级 ───────────── */
.sf-portrait {
  position: relative; display: block; flex: none; overflow: hidden;
  background: radial-gradient(circle at 50% 30%, var(--sf-hero-a, #28407c), var(--sf-hero-b, #0a1128) 92%);
}
.sf-portrait > img { position: absolute; inset: 0; width: 100%; height: 100%; object-fit: cover; opacity: 0; transition: opacity 0.3s linear; }
.sf-portrait.is-loaded > img { opacity: 1; }
.sf-portrait__fallback { position: absolute; left: 50%; top: 50%; width: 54%; height: 54%; transform: translate(-50%, -50%); color: var(--sf-hero-c, #c9f6ff); opacity: 0.92; transition: opacity 0.3s linear; }
.sf-portrait.is-loaded > .sf-portrait__fallback { opacity: 0; }
.sf-stars { display: inline-flex; gap: 1u; color: var(--sf-c-text-4); vertical-align: middle; }
.sf-stars .sf-i { width: 1.05em; height: 1.05em; vertical-align: 0; }
.sf-stars .is-on { color: var(--sf-c-gold-300); filter: drop-shadow(0 0 3u rgba(255, 214, 130, 0.6)); }

/* ───────────── 键帽 ───────────── */
.sf-kbd {
  display: inline-grid; place-items: center; flex: none; min-width: max(22px, 24u); height: max(22px, 24u); padding: 0 6u; border-radius: 5u;
  font-family: var(--sf-font-num); font-weight: 700; font-size: var(--sf-fs-xs); line-height: 1; color: var(--sf-c-text); white-space: nowrap;
  background: linear-gradient(180deg, #2a3f7a, #16244c); box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.22), inset 0 0 0 1px rgba(150, 178, 235, 0.35), 0 2u 0 #070c1c;
}

/* ───────────── 对话框 ───────────── */
.sf-dialog-scrim {
  position: absolute; inset: 0; z-index: var(--sf-z-dialog); display: grid; place-items: center;
  padding: max(12u, var(--sf-safe-t)) max(12u, var(--sf-safe-r)) max(12u, var(--sf-safe-b)) max(12u, var(--sf-safe-l));
  background: radial-gradient(ellipse at center, rgba(8, 14, 34, 0.7), rgba(3, 6, 16, 0.9));
  animation: sf-fade-in 0.2s linear both;
}
.sf-dialog-scrim.is-leaving { animation: sf-fade-out 0.18s linear both; pointer-events: none; }
.sf-dialog {
  --sf-dialog-w: 560u;
  display: flex; flex-direction: column; width: min(100%, max(300px, var(--sf-dialog-w))); max-height: 100%; min-height: 0;
  animation: sf-pop-in 0.3s var(--sf-ease-out) both;
}
.sf-root .sf-dialog:focus, .sf-root .sf-dialog:focus-visible { outline: none; }
.sf-dialog-scrim.is-leaving .sf-dialog { animation: sf-pop-out 0.18s var(--sf-ease-in) both; }
.sf-dialog__head { display: flex; align-items: center; gap: 12u; flex: none; padding: 12u 12u 10u 24u; box-shadow: inset 0 -1px 0 var(--sf-c-line); }
.sf-dialog__title { flex: 1; margin: 0; font-weight: 800; font-size: var(--sf-fs-xl); line-height: 1.3; letter-spacing: 0.2em; }
.sf-dialog__body { flex: 1; min-height: 0; padding: 16u 24u 20u; }
.sf-dialog__foot { display: flex; flex-wrap: wrap; justify-content: flex-end; gap: 12u; flex: none; padding: 14u 24u 18u; box-shadow: inset 0 1px 0 var(--sf-c-line); }

/* ───────────── 提示浮层 ───────────── */
.sf-tip {
  position: fixed; left: 0; top: 0; z-index: var(--sf-z-tooltip); width: max-content; max-width: min(max(230px, 300u), calc(100vw - 16px));
  padding: 10u 13u 11u; border-radius: 7u; pointer-events: none;
  font-family: var(--sf-font); font-size: var(--sf-fs-sm); line-height: 1.55; color: var(--sf-c-text-2); text-align: left; white-space: normal;
  background: linear-gradient(180deg, #16254f, #0a1128);
  box-shadow: 0 0 0 1px var(--sf-c-gold-line), inset 0 1px 0 rgba(143, 233, 255, 0.16), var(--sf-shadow-2);
  opacity: 0; transform: translateY(4u) scale(0.98); transition: opacity 0.12s linear, transform 0.16s var(--sf-ease-out);
}
.sf-tip, .sf-tip * { box-sizing: border-box; }
.sf-tip.is-open { opacity: 1; transform: none; }
.sf-tip__title { display: flex; align-items: baseline; justify-content: space-between; gap: 14u; font-weight: 700; font-size: var(--sf-fs-md); color: var(--sf-c-gold-200); letter-spacing: 0.06em; }
.sf-tip__meta { font-weight: 600; font-size: var(--sf-fs-xs); color: var(--sf-c-text-3); letter-spacing: 0.04em; white-space: nowrap; }
.sf-tip__stats { margin-top: 4u; color: var(--sf-c-cyan-300); }
.sf-tip__passive { margin-top: 6u; padding-top: 6u; box-shadow: inset 0 1px 0 var(--sf-c-line); }
.sf-tip__passive b { color: var(--sf-c-amber); font-weight: 700; }

/* ───────────── 表单行（设置面板等） ───────────── */
.sf-field { display: grid; grid-template-columns: minmax(84u, auto) 1fr; align-items: center; column-gap: 16u; min-height: var(--sf-hit); }
.sf-field__label { display: flex; align-items: center; gap: 8u; font-weight: 600; font-size: var(--sf-fs-md); color: var(--sf-c-text); letter-spacing: 0.08em; white-space: nowrap; }
.sf-field__label .sf-i { color: var(--sf-c-gold-300); }
.sf-field__ctl { display: flex; align-items: center; justify-content: flex-end; gap: 12u; min-width: 0; }
.sf-field__hint { grid-column: 1 / -1; margin: -2u 0 6u; font-size: var(--sf-fs-xs); color: var(--sf-c-text-3); line-height: 1.5; }
.sf-field__val { flex: none; width: 3.2em; text-align: right; font-size: var(--sf-fs-md); color: var(--sf-c-gold-200); }
button.sf-field { width: 100%; padding: 0; margin: 0; border: 0; background: none; color: inherit; text-align: left; cursor: pointer; }

/* ───────────── 通用动效 ───────────── */
@keyframes sf-fade-in { from { opacity: 0; } to { opacity: 1; } }
@keyframes sf-fade-out { from { opacity: 1; } to { opacity: 0; } }
@keyframes sf-pop-in { from { opacity: 0; transform: translateY(14u) scale(0.96); } to { opacity: 1; transform: none; } }
@keyframes sf-pop-out { from { opacity: 1; transform: none; } to { opacity: 0; transform: translateY(8u) scale(0.97); } }
@keyframes sf-rise-in { from { opacity: 0; transform: translateY(18u); } to { opacity: 1; transform: none; } }
@keyframes sf-drop-in { from { opacity: 0; transform: translateY(-18u); } to { opacity: 1; transform: none; } }
@keyframes sf-left-in { from { opacity: 0; transform: translateX(-28u); } to { opacity: 1; transform: none; } }
@keyframes sf-right-in { from { opacity: 0; transform: translateX(28u); } to { opacity: 1; transform: none; } }
@keyframes sf-shimmer { from { background-position: -80% 0; } to { background-position: 240% 0; } }
@keyframes sf-twinkle { 0%, 100% { opacity: 1; transform: scale(1) rotate(0deg); } 50% { opacity: 0.7; transform: scale(0.78) rotate(45deg); } }
@keyframes sf-spin { to { transform: rotate(360deg); } }

/* 整屏界面的进出场 */
.sf-screen { position: absolute; inset: 0; z-index: var(--sf-z-screen); animation: sf-screen-in 0.42s var(--sf-ease-out) both; }
.sf-screen.is-leaving { animation: sf-screen-out 0.26s var(--sf-ease-in) both; pointer-events: none; }
@keyframes sf-screen-in { from { opacity: 0; transform: scale(1.025); } to { opacity: 1; transform: none; } }
@keyframes sf-screen-out { from { opacity: 1; transform: none; } to { opacity: 0; transform: scale(0.985); } }

@media (prefers-reduced-motion: reduce) {
  .sf-root *, .sf-root *::before, .sf-root *::after { animation-duration: 0.01s !important; animation-iteration-count: 1 !important; transition-duration: 0.01s !important; }
}
`),
    MB = `
.sf-panel::after { background-image: ${S2("#ffe7ad")}, ${S2("#f3cf85")}, linear-gradient(90deg, rgba(143,233,255,0), rgba(143,233,255,0.6), rgba(143,233,255,0)); }
.sf-progress__spark { background-image: ${S2("#fff4d6")}; }
`,
    kB = wB + MB,
    Qe = {
        void: "#050814",
        abyss: "#080d1f",
        navy900: "#0a1128",
        navy800: "#0e1836",
        navy700: "#142248",
        navy600: "#1c2f60",
        navy500: "#28407c",
        gold100: "#fff4d6",
        gold200: "#ffe7ad",
        gold300: "#f3cf85",
        gold400: "#e0b160",
        gold500: "#c08c3c",
        gold600: "#8d6226",
        gold700: "#5a3e18",
        cyan200: "#c9f6ff",
        cyan300: "#8fe9ff",
        cyan400: "#5cd6f7",
        cyan500: "#2fb4e0",
        cyan600: "#1c84b0",
        text: "#eaf0ff",
        text2: "#b3c1e0",
        text3: "#7f8fb4",
        text4: "#56648a",
        blue: "#4da3ff",
        blueDeep: "#1e5fc4",
        red: "#ff5d5d",
        redDeep: "#b62a35",
        green: "#6fe3a1",
        amber: "#ffb84d",
        violet: "#b48cff",
        me: "#b7f36b"
    },
    SB = '"PingFang SC","HarmonyOS Sans SC","Microsoft YaHei",sans-serif',
    TB = Jn(`
:root {
  /* ── 缩放基准：横屏 1280×720 为 1u = 1px；下限保证小屏手机上控件不至于过小，上限覆盖 4K ── */
  --sf-u: clamp(0.78px, min(calc(100vw / 1280), calc(100vh / 720)), 3.2px);

  /* ── 颜色 ── */
  --sf-c-void: ${Qe.void};
  --sf-c-abyss: ${Qe.abyss};
  --sf-c-navy-900: ${Qe.navy900};
  --sf-c-navy-800: ${Qe.navy800};
  --sf-c-navy-700: ${Qe.navy700};
  --sf-c-navy-600: ${Qe.navy600};
  --sf-c-navy-500: ${Qe.navy500};
  --sf-c-gold-100: ${Qe.gold100};
  --sf-c-gold-200: ${Qe.gold200};
  --sf-c-gold-300: ${Qe.gold300};
  --sf-c-gold-400: ${Qe.gold400};
  --sf-c-gold-500: ${Qe.gold500};
  --sf-c-gold-600: ${Qe.gold600};
  --sf-c-gold-700: ${Qe.gold700};
  --sf-c-cyan-200: ${Qe.cyan200};
  --sf-c-cyan-300: ${Qe.cyan300};
  --sf-c-cyan-400: ${Qe.cyan400};
  --sf-c-cyan-500: ${Qe.cyan500};
  --sf-c-cyan-600: ${Qe.cyan600};
  --sf-c-text: ${Qe.text};
  --sf-c-text-2: ${Qe.text2};
  --sf-c-text-3: ${Qe.text3};
  --sf-c-text-4: ${Qe.text4};
  --sf-c-blue: ${Qe.blue};
  --sf-c-blue-deep: ${Qe.blueDeep};
  --sf-c-red: ${Qe.red};
  --sf-c-red-deep: ${Qe.redDeep};
  --sf-c-green: ${Qe.green};
  --sf-c-amber: ${Qe.amber};
  --sf-c-violet: ${Qe.violet};
  /* 玩家自己：金绿色（与渲染层脚下光环一致） */
  --sf-c-me: ${Qe.me};
  --sf-c-line: rgba(150, 178, 235, 0.16);
  --sf-c-line-strong: rgba(150, 178, 235, 0.3);
  --sf-c-gold-line: rgba(232, 199, 122, 0.42);
  --sf-c-scrim: rgba(3, 6, 16, 0.72);

  /* 面板底色（深海军蓝半透明） */
  --sf-bg-panel: linear-gradient(180deg, rgba(40, 64, 124, 0.2), rgba(40, 64, 124, 0) 30%), linear-gradient(180deg, rgba(15, 26, 60, 0.9), rgba(8, 14, 34, 0.94));
  --sf-bg-inset: rgba(4, 8, 22, 0.55);
  --sf-bg-raise: rgba(60, 92, 170, 0.14);
  --sf-bg-raise-2: rgba(86, 124, 210, 0.22);

  /* 金属渐变 */
  --sf-grad-gold: linear-gradient(180deg, #fff6d8 0%, #f9dc98 26%, #e2ae55 60%, #b17a2c 100%);
  --sf-grad-gold-text: linear-gradient(180deg, #fffbe9 0%, #ffe9b3 30%, #e7b55b 52%, #a8742c 60%, #f2cf86 80%, #fff3cf 100%);
  --sf-grad-steel-text: linear-gradient(180deg, #f4f8ff 0%, #c5d3ee 34%, #8496bd 54%, #56648a 62%, #a9b9d9 82%, #e3ebfb 100%);
  --sf-grad-cyan: linear-gradient(90deg, #1c84b0, #5cd6f7 60%, #c9f6ff);

  /* ── 字体 ── */
  --sf-font: ${SB};
  --sf-font-num: "DIN Alternate", "Bahnschrift", "Roboto Condensed", "HarmonyOS Sans SC", "PingFang SC", "Microsoft YaHei", sans-serif;
  /* 字号：按 u 缩放，但有像素下限（手机上正文不小于 12px） */
  --sf-fs-xs: max(11px, 11u);
  --sf-fs-sm: max(12px, 13u);
  --sf-fs-md: max(13px, 15u);
  --sf-fs-lg: max(14px, 18u);
  --sf-fs-xl: max(17px, 24u);
  --sf-fs-2xl: max(22px, 34u);
  --sf-fs-3xl: max(30px, 52u);

  /* ── 间距 ── */
  --sf-sp-1: 4u;
  --sf-sp-2: 8u;
  --sf-sp-3: 12u;
  --sf-sp-4: 16u;
  --sf-sp-5: 24u;
  --sf-sp-6: 32u;
  --sf-sp-7: 48u;

  /* ── 圆角 ── */
  --sf-r-xs: 3u;
  --sf-r-sm: 6u;
  --sf-r-md: 10u;
  --sf-r-lg: 16u;
  /* 切角按钮的切角大小 */
  --sf-cut: 9u;

  /* ── 阴影 / 辉光 ── */
  --sf-shadow-1: 0 4u 12u rgba(2, 4, 12, 0.45);
  --sf-shadow-2: 0 14u 40u rgba(2, 4, 12, 0.6);
  --sf-glow-gold: 0 0 14u rgba(255, 214, 130, 0.45);
  --sf-glow-cyan: 0 0 14u rgba(92, 214, 247, 0.5);

  /* ── 动效 ── */
  --sf-ease-out: cubic-bezier(0.2, 0.8, 0.2, 1);
  --sf-ease-in: cubic-bezier(0.6, 0, 0.8, 0.2);
  --sf-ease-spring: cubic-bezier(0.3, 1.5, 0.5, 1);
  --sf-t-fast: 0.12s;
  --sf-t-mid: 0.24s;
  --sf-t-slow: 0.5s;

  /* ── 触控目标下限 ── */
  --sf-hit: max(40px, 44u);

  /* ── 安全区 ── */
  --sf-safe-t: env(safe-area-inset-top, 0px);
  --sf-safe-r: env(safe-area-inset-right, 0px);
  --sf-safe-b: env(safe-area-inset-bottom, 0px);
  --sf-safe-l: env(safe-area-inset-left, 0px);

  /* ── 层级 ── */
  --sf-z-screen: 10;
  --sf-z-dialog: 100;
  --sf-z-tooltip: 200;
}
/* 移动浏览器地址栏伸缩时 vh 不准，优先用动态视口高度 */
@supports (height: 1dvh) {
  :root { --sf-u: clamp(0.78px, min(calc(100vw / 1280), calc(100dvh / 720)), 3.2px); }
}
/* 竖屏以 480×860 为基准 */
@media (orientation: portrait) {
  :root { --sf-u: clamp(0.78px, min(calc(100vw / 480), calc(100vh / 860)), 3.2px); }
}
@supports (height: 1dvh) {
  @media (orientation: portrait) {
    :root { --sf-u: clamp(0.78px, min(calc(100vw / 480), calc(100dvh / 860)), 3.2px); }
  }
}
`);

function z(n, t, ...e) {
    const s = document.createElement(n);
    return t && (s.className = t), b3(s, ...e), s
}

function b3(n, ...t) {
    for (const e of t) e == null || e === !1 || n.appendChild(typeof e == "string" || typeof e == "number" ? document.createTextNode(String(e)) : e)
}

function _e(n, t) {
    const e = document.createElement("span");
    return e.className = t ? `sf-i ${t}` : "sf-i", e.innerHTML = n, e
}

function ro(n, t = {}) {
    const e = document.createElement(t.button ? "button" : "span");
    return e.className = `sf-slot${t.round?" sf-slot--round":""}${n===null?" sf-slot--empty":""}${t.cls?` ${t.cls}`:""}`, t.size && e.style.setProperty("--sf-slot", t.size), t.label && e.setAttribute("aria-label", t.label), t.button && (e.type = "button"), n && (e.innerHTML = n), e
}

function po(n) {
    const t = n.variant ?? "secondary",
        e = z("button", `sf-btn${t!=="secondary"?` sf-btn--${t}`:""}${n.size&&n.size!=="md"?` sf-btn--${n.size}`:""}${n.block?" sf-btn--block":""}${n.pulse?" sf-btn--pulse":""}${n.cls?` ${n.cls}`:""}`);
    return e.type = "button", e.dataset.sfSnd = n.sound ?? "click", n.pulse && e.appendChild(z("i", "sf-btn__glow")), n.icon && e.appendChild(_e(n.icon)), e.appendChild(z("span", "sf-btn__label", n.label)), n.onClick && e.addEventListener("click", n.onClick), e
}

function T0(n) {
    const t = z("button", `sf-iconbtn${n.quiet?" sf-iconbtn--quiet":""}${n.cls?` ${n.cls}`:""}`, _e(n.icon));
    return t.type = "button", t.setAttribute("aria-label", n.label), t.title = n.label, t.dataset.sfSnd = n.sound ?? "click", n.onClick && t.addEventListener("click", n.onClick), t
}

function V8(n) {
    let t = n.value;
    const e = z("div", `sf-seg${n.block?" sf-seg--block":""}`);
    e.setAttribute("role", "radiogroup"), n.label && e.setAttribute("aria-label", n.label);
    const s = n.options.map(a => {
        const o = z("button", "sf-seg__opt", a.label);
        return o.type = "button", o.setAttribute("role", "radio"), o.dataset.sfSnd = "select", o.addEventListener("click", () => {
            t !== a.value && (i(a.value), n.onChange(a.value))
        }), e.appendChild(o), o
    });

    function i(a) {
        t = a, n.options.forEach((o, r) => {
            const l = o.value === a;
            s[r].classList.toggle("is-active", l), s[r].setAttribute("aria-checked", String(l))
        })
    }
    return i(t), {
        el: e,
        get: () => t,
        set: i
    }
}

function W8(n) {
    let t = n.value;
    const e = z("div", "sf-tabs");
    e.setAttribute("role", "tablist");
    const s = n.tabs.map(a => {
        const o = z("button", "sf-tab", a.icon ? _e(a.icon) : null, a.label);
        return o.type = "button", o.setAttribute("role", "tab"), o.dataset.sfSnd = "select", o.addEventListener("click", () => {
            t !== a.id && (i(a.id), n.onChange(a.id))
        }), e.appendChild(o), o
    });

    function i(a) {
        t = a, n.tabs.forEach((o, r) => {
            const l = o.id === a;
            s[r].classList.toggle("is-active", l), s[r].setAttribute("aria-selected", String(l))
        })
    }
    return i(t), {
        el: e,
        get: () => t,
        set: i
    }
}

function EB(n) {
    const t = n.min ?? 0,
        e = n.max ?? 1,
        s = z("input", "sf-slider");
    s.type = "range", s.min = String(t), s.max = String(e), s.step = String(n.step ?? .01), n.label && s.setAttribute("aria-label", n.label);
    const i = () => {
        const a = Number(s.value);
        s.style.setProperty("--sf-fill", `${(a-t)/(e-t||1)*100}%`)
    };
    return s.value = String(n.value), i(), s.addEventListener("input", () => {
        i(), n.onInput(Number(s.value))
    }), s.addEventListener("change", () => n.onCommit?.(Number(s.value))), {
        el: s,
        get: () => Number(s.value),
        set: a => {
            s.value = String(a), i()
        }
    }
}

function j8(n) {
    let t = n.value;
    const e = z("button", "sf-toggle");
    e.type = "button", e.setAttribute("role", "switch"), n.label && e.setAttribute("aria-label", n.label), e.dataset.sfSnd = "click";
    const s = a => {
            t = a, e.setAttribute("aria-checked", String(a))
        },
        i = () => {
            s(!t), n.onChange(t)
        };
    return e.addEventListener("click", a => {
        a.stopPropagation(), i()
    }), s(t), {
        el: e,
        get: () => t,
        set: s,
        flip: i
    }
}

function AB() {
    const n = z("div", "sf-progress", z("div", "sf-progress__fill"), z("div", "sf-progress__spark"));
    return n.setAttribute("role", "progressbar"), n.setAttribute("aria-valuemin", "0"), n.setAttribute("aria-valuemax", "100"), {
        el: n,
        set: t => {
            const e = Math.max(0, Math.min(1, t));
            n.style.setProperty("--sf-p", String(e)), n.setAttribute("aria-valuenow", String(Math.round(e * 100)))
        }
    }
}

function za(n, t = "gold", e) {
    return z("span", `sf-badge${t!=="gold"?` sf-badge--${t}`:""}`, e ? _e(e) : null, n)
}
const RB = new Set(["click", "hover", "confirm", "back", "select", "buy", "error", "ready", "countdown"]);

function qx(n, t) {
    let e = null;
    const s = r => r instanceof Element ? r.closest("[data-sf-snd]") : null,
        i = () => t.unlock(),
        a = r => {
            if (r.pointerType !== "mouse") return;
            const l = s(r.target);
            l !== e && (e = l, l && !l.disabled && t.ui("hover"))
        },
        o = r => {
            const l = s(r.target);
            if (!l || l.disabled) return;
            const c = l.dataset.sfSnd ?? "";
            RB.has(c) && t.ui(c)
        };
    return n.addEventListener("pointerdown", i, !0), window.addEventListener("keydown", i, !0), n.addEventListener("pointerover", a), n.addEventListener("click", o, !0), () => {
        n.removeEventListener("pointerdown", i, !0), window.removeEventListener("keydown", i, !0), n.removeEventListener("pointerover", a), n.removeEventListener("click", o, !0)
    }
}
const CB = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round"><path d="M6 6l12 12M18 6L6 18"/></svg>',
    q1 = new Set;

function Sf() {
    for (const n of q1)
        if (n.scrim.isConnected) return !0;
    return !1
}

function q8(n) {
    for (const t of Array.from(q1)) n && t.scrim.isConnected && !n.contains(t.scrim) || (t.close(), t.scrim.remove())
}

function Xx(n) {
    const t = document.activeElement;
    return !(t instanceof HTMLButtonElement) || n && !n.contains(t) ? !1 : Yx(t)
}

function Yx(n) {
    try {
        return n.matches(":focus-visible")
    } catch {
        return !0
    }
}

function X8(n, t) {
    const e = t.closable !== !1;
    let s = !1;
    const i = document.activeElement instanceof HTMLElement ? document.activeElement : null,
        a = i && Yx(i) ? i : null,
        o = z("h2", "sf-dialog__title sf-metal", t.title),
        r = e ? z("button", "sf-iconbtn sf-iconbtn--quiet", _e(CB)) : null;
    r && (r.type = "button", r.setAttribute("aria-label", "关闭"), r.dataset.sfSnd = "back");
    const l = z("div", "sf-dialog__body sf-scroll");
    b3(l, ...Array.isArray(t.content) ? t.content : [t.content]);
    const c = t.footer ? z("div", "sf-dialog__foot") : null;
    c && b3(c, ...Array.isArray(t.footer) ? t.footer : [t.footer]);
    const f = z("div", `sf-dialog sf-panel${t.cls?` ${t.cls}`:""}`, z("div", "sf-dialog__head", o, r), l, c);
    f.setAttribute("role", "dialog"), f.setAttribute("aria-modal", "true"), f.setAttribute("aria-label", t.title), f.tabIndex = -1, t.width && f.style.setProperty("--sf-dialog-w", t.width);
    const d = z("div", "sf-dialog-scrim", f),
        h = {
            scrim: d,
            close: () => u()
        },
        u = () => {
            s || (s = !0, q1.delete(h), window.removeEventListener("keydown", m, !0), document.removeEventListener("focusin", x), d.classList.add("is-leaving"), window.setTimeout(() => d.remove(), 180), a && a.isConnected ? a.focus({
                preventScroll: !0
            }) : document.activeElement instanceof HTMLElement && d.contains(document.activeElement) && document.activeElement.blur(), t.onClose?.())
        },
        m = p => {
            if (!d.isConnected) {
                u();
                return
            }
            p.key !== "Escape" || !e || (p.stopPropagation(), p.preventDefault(), u())
        },
        x = p => {
            if (s || !d.isConnected || !(p.target instanceof Node) || d.contains(p.target)) return;
            let y = null;
            for (const n of q1) n.scrim.isConnected && (y = n);
            y === h && f.focus({
                preventScroll: !0
            })
        };
    return d.addEventListener("pointerdown", p => {
        p.target === d && e && u()
    }), r?.addEventListener("click", u), window.addEventListener("keydown", m, !0), document.addEventListener("focusin", x), n.appendChild(d), q1.add(h), f.focus({
        preventScroll: !0
    }), {
        el: d,
        body: l,
        close: u
    }
}
let ms = null,
    lo = null,
    Ih = 0,
    f4 = !1,
    Y8 = NaN,
    K8 = NaN;
if (typeof window < "u") {
    const n = t => {
        t.pointerType === "mouse" && (Y8 = t.clientX, K8 = t.clientY)
    };
    window.addEventListener("pointermove", n, {
        capture: !0,
        passive: !0
    }), window.addEventListener("pointerdown", n, {
        capture: !0,
        passive: !0
    })
}

function Z8() {
    f4 || (f4 = !0, document.addEventListener("pointerdown", n => {
        lo && n.target instanceof Node && !lo.contains(n.target) && w0()
    }, !0))
}

function w0() {
    window.clearTimeout(Ih), lo = null, ms && ms.classList.remove("is-open")
}

function Q8(n, t) {
    if (!n.isConnected) return;
    const e = n.closest(".sf-root") ?? document.body;
    ms || (ms = document.createElement("div"), ms.className = "sf-tip", ms.setAttribute("role", "tooltip")), ms.parentElement !== e && e.appendChild(ms), ms.textContent = "", typeof t == "string" ? ms.innerHTML = t : ms.appendChild(t), lo = n, ms.style.transform = "none", ms.style.left = "0px", ms.style.top = "0px";
    const s = n.getBoundingClientRect(),
        i = ms.offsetWidth,
        a = ms.offsetHeight,
        o = 8,
        r = window.innerWidth,
        l = window.innerHeight;
    let c = s.left + s.width / 2 - i / 2;
    c = Math.max(8, Math.min(r - i - 8, c));
    let f = s.top - a - o;
    f < 8 && (f = Math.min(l - a - 8, s.bottom + o)), ms.style.left = `${Math.round(c)}px`, ms.style.top = `${Math.round(Math.max(8,f))}px`, ms.style.transform = "", ms.offsetWidth, ms.classList.add("is-open")
}

function M0(n, t, e = {}) {
    const s = e.touch ?? "tap";
    let i = 0,
        a = 0,
        o = 0,
        r = !1;
    const l = () => Q8(n, t()),
        c = y => {
            y.pointerType === "mouse" && (y.clientX === Y8 && y.clientY === K8 ? r = !0 : l())
        },
        f = y => {
            r = !1, y.pointerType === "mouse" && lo === n && w0()
        },
        d = () => {
            window.clearTimeout(Ih), Ih = window.setTimeout(() => {
                lo === n && w0()
            }, 4200)
        },
        h = y => {
            y.pointerType !== "mouse" && (a = y.clientX, o = y.clientY, window.clearTimeout(i), s === "longpress" && (i = window.setTimeout(() => {
                l(), d()
            }, 350)))
        },
        u = y => {
            if (y.pointerType === "mouse") {
                r && (r = !1, l());
                return
            }
            Math.hypot(y.clientX - a, y.clientY - o) > 10 && window.clearTimeout(i)
        },
        m = y => {
            y.pointerType !== "mouse" && (window.clearTimeout(i), s === "tap" && Math.hypot(y.clientX - a, y.clientY - o) <= 10 && (lo === n ? w0() : (l(), d())))
        },
        x = () => window.clearTimeout(i),
        p = () => {
            Yx(n) && l()
        },
        g = () => {
            lo === n && w0()
        };
    return Z8(), n.addEventListener("pointerenter", c), n.addEventListener("pointerleave", f), n.addEventListener("pointerdown", h), n.addEventListener("pointermove", u), n.addEventListener("pointerup", m), n.addEventListener("pointercancel", x), n.addEventListener("focus", p), n.addEventListener("blur", g), () => {
        window.clearTimeout(i), lo === n && w0(), n.removeEventListener("pointerenter", c), n.removeEventListener("pointerleave", f), n.removeEventListener("pointerdown", h), n.removeEventListener("pointermove", u), n.removeEventListener("pointerup", m), n.removeEventListener("pointercancel", x), n.removeEventListener("focus", p), n.removeEventListener("blur", g)
    }
}

function zi() {
    w0()
}

function T2(n, t, e = 0) {
    Z8(), window.clearTimeout(Ih), Q8(n, t), e > 0 && (Ih = window.setTimeout(() => {
        lo === n && w0()
    }, e))
}

function Fp(n) {
    return lo === n && !!ms && ms.classList.contains("is-open")
}

function Hf() {
    Zn("sf-theme-tokens", TB), Zn("sf-theme-components", kB)
}
