// GENERATED FILE — mechanical port of hero select: select CSS TH + range fmt A4 + emphasized text R4 + item tooltip uk + recommended build EH + radar AH + hero select RH (bundle 61988-62505; TH/A4 continue the const chain hudData was cut at).
// Source: recon/original/bundle.pretty.js lines 61988-62505
// (regenerate with: node tools/gen-hud.mjs). Minified identifiers are kept
// verbatim so the bundle text stays diffable; behavior parity is the goal.
// @ts-nocheck
import { heroes as Se, items as ln, summoners as ea } from "../../data";
import { Jn, M0, Sf, T0, V8, Xx, Zn, _e, po, ro, z, za } from "./uiKit";
import { US } from "./skillText";
import { Ad, Ar, Ia, K1, Ml, Po, Qx, S3, T4, Tf, Vt, X1, Y1, Zh, dH, fH, hH, hh, k3, ks, uH } from "./icons";
import { I2, Jx, MH, SH, ck, ey, fk, kH, ny, ty } from "./hudData";

export { TH };
export { A4 };
export { R4 };
export { uk };
export { EH };
export { AH };
export { RH };

const     TH = Jn(`
.sf-select { display: flex; flex-direction: column; padding: max(8u, var(--sf-safe-t)) max(20u, var(--sf-safe-r)) max(14u, var(--sf-safe-b)) max(20u, var(--sf-safe-l)); --hero: #8fe9ff; }
.sf-select__top { display: flex; align-items: center; gap: 14u; flex: none; height: max(44px, 58u); }
.sf-select__top .sf-title { flex: none; font-size: max(19px, 30u); white-space: nowrap; }
.sf-select__lead { min-width: 0; margin: 0 0 0 4u; padding-left: 14u; font-size: var(--sf-fs-sm); letter-spacing: 0.1em; color: var(--sf-c-text-2); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; box-shadow: inset 1px 0 0 var(--sf-c-line-strong); }
.sf-select__top-right { margin-left: auto; flex: none; display: flex; align-items: center; gap: 14u; }
.sf-select__hint { display: flex; align-items: center; gap: 6u; font-size: var(--sf-fs-xs); color: var(--sf-c-text-3); letter-spacing: 0.08em; white-space: nowrap; }
.sf-select__main {
  flex: 1; min-height: 0; display: grid; gap: 12u 18u;
  grid-template-columns: clamp(150px, 268u, 30vw) minmax(0, 1fr) clamp(272px, 424u, 38vw);
  grid-template-rows: minmax(0, 1fr) auto;
  grid-template-areas: 'roster stage detail' 'roster go detail';
}

/* ── 英雄卡 ── */
.sf-select__roster { grid-area: roster; display: flex; flex-direction: column; gap: max(5px, 9u); min-height: 0; }
.sf-hcard {
  --hero: #8fe9ff;
  position: relative; flex: 1 1 0; min-height: 0; max-height: 122u; display: flex; align-items: center; gap: 12u; padding: 0 12u 0 9u; margin: 0; border: 0; cursor: pointer; text-align: left;
  color: var(--sf-c-text); border-radius: 9u; overflow: hidden;
  background: linear-gradient(90deg, rgba(20, 34, 72, 0.82), rgba(10, 17, 40, 0.72));
  box-shadow: inset 0 0 0 1px var(--sf-c-line-strong);
  transition: transform var(--sf-t-mid) var(--sf-ease-out), box-shadow var(--sf-t-mid) linear, background var(--sf-t-mid) linear;
  animation: sf-left-in 0.5s var(--sf-ease-out) both;
}
.sf-hcard::before { content: ''; position: absolute; left: 0; top: 0; bottom: 0; width: 3u; background: var(--hero); opacity: 0.5; transition: opacity var(--sf-t-mid) linear, width var(--sf-t-mid) var(--sf-ease-out); }
.sf-hcard::after { content: ''; position: absolute; inset: 0; background: linear-gradient(90deg, color-mix(in srgb, var(--hero) 30%, transparent), transparent 70%); opacity: 0; transition: opacity var(--sf-t-mid) linear; pointer-events: none; }
.sf-hcard > * { position: relative; z-index: 1; }
@media (hover: hover) { .sf-hcard:hover { transform: translateX(3u); box-shadow: inset 0 0 0 1px color-mix(in srgb, var(--hero) 60%, transparent); } .sf-hcard:hover::after { opacity: 0.5; } }
.sf-hcard:active { transform: scale(0.985); }
.sf-hcard.is-active { transform: translateX(6u); box-shadow: inset 0 0 0 max(1px, 1.5u) var(--sf-c-gold-200), 0 0 18u color-mix(in srgb, var(--hero) 45%, transparent), var(--sf-shadow-1); }
.sf-hcard.is-active::before { opacity: 1; width: 5u; box-shadow: 0 0 10u var(--hero); }
.sf-hcard.is-active::after { opacity: 1; }
.sf-hcard__pic { height: min(84u, 76%); width: auto; aspect-ratio: 1; border-radius: 8u; box-shadow: 0 0 0 1px rgba(8, 13, 31, 0.9), 0 0 0 max(2px, 2u) color-mix(in srgb, var(--hero) 55%, #5a6a90); }
.sf-hcard__pic-wrap { position: relative; flex: none; height: 100%; display: flex; align-items: center; }
.sf-hcard__role { position: absolute; right: -7u; bottom: 10%; display: grid; place-items: center; width: max(18px, 24u); height: max(18px, 24u); border-radius: 50%; color: #08101f; background: var(--role); box-shadow: 0 0 0 max(1.5px, 2u) #0a1128; }
.sf-hcard__role .sf-i { width: 62%; height: 62%; }
.sf-hcard__info { flex: 1; min-width: 0; display: flex; flex-direction: column; gap: 5u; }
.sf-hcard__name { font-weight: 800; font-size: max(15px, 22u); line-height: 1.15; letter-spacing: 0.1em; white-space: nowrap; }
.sf-hcard__name .sf-heroname__role { font-size: 0.62em; font-weight: 700; letter-spacing: 0.06em; }
.sf-hcard__title { font-size: var(--sf-fs-xs); line-height: 1.2; letter-spacing: 0.22em; color: var(--sf-c-text-3); white-space: nowrap; }
.sf-hcard.is-active .sf-hcard__name { color: var(--sf-c-gold-100); }
.sf-hcard.is-active .sf-hcard__title { color: var(--sf-c-text-2); }
.sf-hcard__meta { display: flex; align-items: center; flex-wrap: wrap; gap: 3u 10u; font-size: var(--sf-fs-xs); color: var(--sf-c-text-2); line-height: 1.2; white-space: nowrap; }
.sf-hcard__meta > span { display: inline-flex; align-items: center; gap: 4u; }
.sf-hcard__meta .sf-i { width: 1.2em; height: 1.2em; }
.sf-hcard__meta .sf-stars { font-size: var(--sf-fs-xs); }

/* ── 立绘舞台 ── */
.sf-select__stage { grid-area: stage; position: relative; min-height: 0; min-width: 0; }
.sf-select__glow { position: absolute; left: 8%; right: 8%; bottom: 2%; height: 34%; border-radius: 50%; background: radial-gradient(ellipse at center, color-mix(in srgb, var(--hero) 46%, transparent), transparent 68%); filter: blur(6u); opacity: 0.8; transition: background 0.4s linear; pointer-events: none; }
/* 立绘背后的星轨环（立绘画布透明时可见）：只做 transform 动画 */
.sf-select__rings { position: absolute; inset: 0 0 6% 0; display: grid; place-items: center; pointer-events: none; }
.sf-select__ring { grid-area: 1 / 1; height: min(82%, 96vw); aspect-ratio: 1; border-radius: 50%; opacity: 0.6;
  background: conic-gradient(from 0deg, color-mix(in srgb, var(--hero) 80%, transparent) 0deg, transparent 70deg, transparent 180deg, color-mix(in srgb, var(--hero) 55%, transparent) 200deg, transparent 290deg, color-mix(in srgb, var(--hero) 80%, transparent) 360deg);
  -webkit-mask: radial-gradient(closest-side, transparent calc(100% - 2px), #000 calc(100% - 1.5px)); mask: radial-gradient(closest-side, transparent calc(100% - 2px), #000 calc(100% - 1.5px));
  animation: sf-spin 48s linear infinite; }
.sf-select__ring--in { height: min(62%, 72vw); opacity: 0.4; animation-duration: 36s; animation-direction: reverse; }
/* 画布蒙版三层相交：四角的椭圆渐隐 + 左右两边、底边的线性渐隐。椭圆那层在边的中段几乎不透明，
   长兵器(程咬金的斧、樊哙的盾)伸出画布时会被边缘一刀切断；加上线性渐隐后是渐渐淡出 */
.sf-select__canvas {
  position: absolute; inset: 0; width: 100%; height: 100%; display: block; touch-action: none;
  -webkit-mask-image: linear-gradient(90deg, transparent 0, #000 9%, #000 91%, transparent 100%), linear-gradient(180deg, #000 0, #000 93%, transparent 100%), radial-gradient(ellipse 72% 78% at 50% 50%, #000 62%, transparent 100%);
  mask-image: linear-gradient(90deg, transparent 0, #000 9%, #000 91%, transparent 100%), linear-gradient(180deg, #000 0, #000 93%, transparent 100%), radial-gradient(ellipse 72% 78% at 50% 50%, #000 62%, transparent 100%);
  -webkit-mask-composite: source-in; mask-composite: intersect;
}
.sf-select__plate { position: absolute; left: 0; top: 4u; right: 0; display: flex; flex-direction: column; align-items: flex-start; gap: 4u; pointer-events: none; }
.sf-select__plate.is-swap { animation: sf-plate-in 0.45s var(--sf-ease-out) both; }
@keyframes sf-plate-in { from { opacity: 0; transform: translateX(-16u); } to { opacity: 1; transform: none; } }
.sf-select__name { display: flex; align-items: baseline; margin: 0; font-weight: 900; font-size: max(30px, 62u); line-height: 1.05; letter-spacing: 0.12em; white-space: nowrap; }
/* 「 · 坦克」：约 0.5em、职业色，带职业图标 */
.sf-select__name-role { display: inline-flex; align-items: center; gap: 0.18em; margin-left: 0.1em; font-size: 0.5em; font-weight: 800; letter-spacing: 0.1em; color: var(--role); text-shadow: 0 1px 4px rgba(0, 0, 0, 0.8); }
.sf-select__name-role .sf-i { width: 1em; height: 1em; vertical-align: 0; }
.sf-select__name-role::before { content: '·'; margin-right: 0.1em; color: var(--sf-c-text-3); }
.sf-select__sub { display: flex; align-items: center; gap: 10u; font-size: var(--sf-fs-md); letter-spacing: 0.3em; color: var(--sf-c-text); text-shadow: 0 1px 4px rgba(0, 0, 0, 0.9); }
.sf-select__sub::before { content: ''; width: 26u; height: 2px; background: linear-gradient(90deg, var(--hero), transparent); }
.sf-select__nav { position: absolute; top: 50%; transform: translateY(-50%); }
.sf-select__nav--prev { left: 0; }
.sf-select__nav--next { right: 0; }
.sf-select__nav .sf-iconbtn { border-radius: 50%; }

/* ── 难度 + 开始 ── */
.sf-select__go { grid-area: go; display: flex; align-items: stretch; gap: 14u; padding: 10u 12u; border-radius: var(--sf-r-md); background: linear-gradient(180deg, rgba(20, 34, 72, 0.78), rgba(8, 14, 34, 0.86)); box-shadow: inset 0 0 0 1px var(--sf-c-line-strong), inset 0 1px 0 rgba(143, 233, 255, 0.12); }
.sf-select__diff { flex: 1; min-width: 0; display: flex; flex-direction: column; justify-content: center; gap: 5u; }
.sf-select__diff-head { display: flex; align-items: center; gap: 10u; }
.sf-select__diff-head .sf-heading { flex: none; }
.sf-select__diff-head .sf-heading::after { display: none; }
.sf-select__diff-head .sf-seg { flex: 1; max-width: 300u; }
.sf-select__diff-head .sf-seg__opt { padding: 0 6u; }
.sf-select__diff-desc { margin: 0; min-height: 1.5em; font-size: var(--sf-fs-xs); line-height: 1.5; color: var(--sf-c-text-2); }
.sf-select__go .sf-btn--lg { flex: none; align-self: center; padding: 0 30u; }

/* ── 详情 ── */
.sf-select__detail { grid-area: detail; display: flex; flex-direction: column; min-height: 0; min-width: 0; animation: sf-right-in 0.5s 0.1s var(--sf-ease-out) both; }
.sf-select__detail-body { flex: 1; min-height: 0; display: flex; flex-direction: column; gap: 10u; padding: 14u 18u 14u; }
.sf-select__detail-body > * { flex: none; }
.sf-select__detail-body.is-swap > * { animation: sf-rise-in 0.4s var(--sf-ease-out) both; }
.sf-select__detail-body.is-swap > *:nth-child(2) { animation-delay: 0.04s; }
.sf-select__detail-body.is-swap > *:nth-child(3) { animation-delay: 0.08s; }
.sf-select__detail-body.is-swap > *:nth-child(4) { animation-delay: 0.12s; }
.sf-select__detail-body.is-swap > *:nth-child(n + 5) { animation-delay: 0.16s; }
.sf-select__tags { display: flex; flex-wrap: wrap; align-items: center; gap: 6u; }
.sf-select__tags .sf-stars { margin-left: 2u; }
.sf-select__lore { margin: 0; padding-left: 10u; font-size: var(--sf-fs-sm); line-height: 1.65; color: var(--sf-c-text-2); box-shadow: inset max(2px, 2u) 0 0 color-mix(in srgb, var(--hero) 70%, transparent); }
/* 职业一句大白话：详情的第一句话 */
.sf-select__rolebrief { margin: 0; font-size: var(--sf-fs-md); font-weight: 700; line-height: 1.45; color: var(--sf-c-text); }
.sf-select__rolebrief b { color: var(--role); font-weight: 800; }
.sf-select__tips { margin: 0; display: flex; gap: 8u; padding: 7u 10u; font-size: var(--sf-fs-sm); line-height: 1.6; color: var(--sf-c-text); }
.sf-select__tips .sf-i { flex: none; margin-top: 0.2em; color: var(--sf-c-gold-300); }
.sf-select__abil { display: flex; flex-wrap: wrap; align-items: center; justify-content: center; gap: 4u 14u; }
.sf-radar { width: max(140px, 158u); margin: -4u 0 -6u; }
.sf-radar svg { display: block; width: 100%; height: auto; overflow: visible; }
.sf-radar text { font-family: var(--sf-font); font-size: 12.5px; font-weight: 600; fill: var(--sf-c-text-2); }
.sf-statlist { flex: 1 1 max(126px, 160u); min-width: 0; display: grid; grid-template-columns: 1fr 1fr; gap: 3u 10u; margin: 0; }
.sf-statlist div { display: flex; align-items: baseline; justify-content: space-between; gap: 6u; padding-bottom: 2u; font-size: var(--sf-fs-xs); box-shadow: inset 0 -1px 0 var(--sf-c-line); white-space: nowrap; }
.sf-statlist dt { color: var(--sf-c-text-3); }
.sf-statlist dd { margin: 0; font-size: var(--sf-fs-sm); color: var(--sf-c-text); }
.sf-skills { display: flex; flex-wrap: wrap; align-items: flex-start; gap: 8u 10u; }
.sf-skills__sum { margin-left: auto; display: flex; align-items: center; gap: max(4px, 6u); height: max(42px, 54u); padding-left: 10u; box-shadow: inset 1px 0 0 var(--sf-c-line-strong); }
.sf-skills__sum .sf-slot { --sf-slot: max(26px, 32u); cursor: help; box-shadow: 0 0 0 1px rgba(8, 13, 31, 0.95), 0 0 0 max(1.5px, 2u) rgba(150, 178, 235, 0.5); }
.sf-skill { display: flex; flex-direction: column; align-items: center; gap: 5u; padding: 0; margin: 0; border: 0; background: none; cursor: pointer; color: var(--sf-c-text-3); font-size: var(--sf-fs-xs); letter-spacing: 0.06em; }
.sf-skill .sf-slot { --sf-slot: max(42px, 54u); transition: transform var(--sf-t-fast) var(--sf-ease-out), box-shadow var(--sf-t-fast) linear; }
.sf-skill[data-slot='passive'] .sf-slot { border-radius: 50%; }
@media (hover: hover) { .sf-skill:hover .sf-slot { transform: translateY(-2u); filter: brightness(1.12); } }
.sf-skill:active .sf-slot { transform: scale(0.94); }
.sf-skill.is-active { color: var(--sf-c-gold-200); }
.sf-skill.is-active .sf-slot { box-shadow: 0 0 0 1px rgba(8, 13, 31, 0.95), 0 0 0 max(2px, 2.5u) var(--sf-c-gold-100), 0 0 16u color-mix(in srgb, var(--hero) 80%, transparent); }
.sf-skill__tag { font-weight: 700; }
.sf-skilldesc { padding: 9u 12u 10u; min-height: 6.6em; }
.sf-skilldesc__head { display: flex; align-items: center; flex-wrap: wrap; gap: 4u 8u; margin-bottom: 5u; }
.sf-skilldesc__name { font-weight: 800; font-size: var(--sf-fs-lg); color: var(--sf-c-gold-100); letter-spacing: 0.1em; margin-right: 2u; }
.sf-skilldesc__slot { margin-left: auto; font-size: var(--sf-fs-xs); color: var(--sf-c-text-3); letter-spacing: 0.08em; white-space: nowrap; }
.sf-skilldesc__tags { display: flex; flex-wrap: wrap; align-items: center; gap: 4u 8u; }
.sf-skilldesc__cast { font-size: var(--sf-fs-xs); color: var(--sf-c-text-3); letter-spacing: 0.06em; }
/* 一句大白话：比正文大一号、主文字色，排在数值与详细描述前面 */
.sf-skilldesc__brief { margin: 5u 0 0; font-size: var(--sf-fs-md); font-weight: 700; line-height: 1.5; color: var(--sf-c-text); }
.sf-skilldesc__meta { display: flex; flex-wrap: wrap; gap: 4u 6u; margin: 7u 0 5u; padding-top: 7u; box-shadow: inset 0 1px 0 var(--sf-c-line); }
.sf-skilldesc__text { margin: 0; font-size: var(--sf-fs-sm); line-height: 1.7; color: var(--sf-c-text-2); }
.sf-skilldesc__text b { font-family: var(--sf-font-num); font-weight: 700; color: var(--sf-c-gold-200); }
.sf-skilldesc__text i { font-style: normal; font-weight: 600; white-space: nowrap; }
.sf-skilldesc__text i[data-k='ad'] { color: #ffa066; }
.sf-skilldesc__text i[data-k='ap'] { color: #9cb4ff; }
.sf-skilldesc__text i[data-k='hp'] { color: #7fe6a0; }
.sf-build { display: flex; flex-wrap: wrap; align-items: center; gap: max(5px, 8u); }
.sf-build .sf-slot { --sf-slot: max(38px, 46u); cursor: help; }
.sf-build__cost { margin-left: auto; display: inline-flex; align-items: center; gap: 4u; font-size: var(--sf-fs-sm); color: var(--sf-c-gold-200); white-space: nowrap; }

/* ── 矮屏（横屏手机） ── */
@media (max-height: 520px) and (orientation: landscape) {
  .sf-select { padding-top: max(4u, var(--sf-safe-t)); padding-bottom: max(8u, var(--sf-safe-b)); }
  .sf-select__main { gap: 8u 12u; }
  .sf-hcard { gap: 9u; padding: 0 8u 0 7u; }
  .sf-hcard__info { gap: 3u; }
  .sf-hcard__title { display: none; }
  .sf-select__lead { display: none; }
  .sf-select__name { font-size: max(26px, 46u); }
  .sf-select__main { grid-template-columns: clamp(150px, 232u, 26vw) minmax(0, 1fr) clamp(272px, 400u, 37vw); }
  .sf-select__go { display: grid; grid-template-columns: minmax(0, 1fr) auto; grid-template-areas: 'seg btn' 'desc desc'; align-items: center; gap: 5u 9u; padding: 7u 9u 6u; }
  .sf-select__diff, .sf-select__diff-head { display: contents; }
  .sf-select__diff-head .sf-heading { display: none; }
  .sf-select__diff-head .sf-seg { grid-area: seg; max-width: none; }
  .sf-select__diff-desc { grid-area: desc; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .sf-select__diff-desc::before { content: '对手难度 · '; color: var(--sf-c-gold-300); }
  .sf-select__go .sf-btn--lg { grid-area: btn; --sf-btn-h: max(40px, 50u); padding: 0 18u; font-size: max(15px, 20u); letter-spacing: 0.14em; }
  .sf-select__detail-body { padding: 12u 14u; gap: 10u; }
  .sf-select__hint { display: none; }
  /* 详情栏窄：技能图标与通用技能收小一点，四个技能 + 三个通用技能排在同一行 */
  .sf-skills { gap: 6px 6px; }
  .sf-skill .sf-slot { --sf-slot: 40px; }
  .sf-skills__sum { gap: 3px; height: 40px; padding-left: 7px; }
  .sf-skills__sum .sf-slot { --sf-slot: 22px; }
}

/* ── 小横屏（如 667×375）：英雄卡只留头像与名字，给立绘和详情腾地方 ── */
@media (max-height: 520px) and (orientation: landscape) and (max-width: 780px) {
  .sf-select__main { grid-template-columns: max(60px, 78u) minmax(0, 1fr) clamp(250px, 39vw, 300px); }
  .sf-select__roster { gap: 4px; }
  .sf-hcard { flex-direction: column; justify-content: center; gap: 1px; padding: 2px; text-align: center; }
  .sf-hcard__pic-wrap { height: auto; flex: 0 1 auto; min-height: 0; }
  .sf-hcard__pic { height: max(30px, 38u); }
  .sf-hcard__role { display: none; }
  .sf-hcard__info { flex: none; align-items: center; }
  .sf-hcard__name { font-size: var(--sf-fs-sm); letter-spacing: 0.04em; }
  .sf-hcard__name .sf-heroname__role { display: none; }
  .sf-hcard__meta { display: none; }
  .sf-select__go .sf-seg__opt { padding: 0 2u; letter-spacing: 0.02em; }
  .sf-select__go .sf-btn--lg { padding: 0 12u; letter-spacing: 0.06em; }
  .sf-select__nav .sf-iconbtn { width: 36px; height: 36px; }
}

/* ── 竖屏：纵向堆叠 ── */
@media (orientation: portrait) {
  .sf-select { padding-left: max(12u, var(--sf-safe-l)); padding-right: max(12u, var(--sf-safe-r)); }
  .sf-select__hint { display: none; }
  .sf-select__main {
    grid-template-columns: minmax(0, 1fr); gap: 10u;
    grid-template-rows: auto minmax(120px, 30fr) minmax(0, 44fr) auto;
    grid-template-areas: 'roster' 'stage' 'detail' 'go';
  }
  .sf-select__roster { flex-direction: row; gap: max(5px, 8u); }
  .sf-hcard { flex-direction: column; justify-content: center; max-height: none; gap: 5u; padding: 8u 2u 7u; text-align: center; animation-name: sf-drop-in; }
  .sf-hcard::before { left: 0; right: 0; top: auto; bottom: 0; width: auto; height: 3u; }
  .sf-hcard.is-active::before { width: auto; height: 4u; }
  .sf-hcard::after { background: linear-gradient(0deg, color-mix(in srgb, var(--hero) 30%, transparent), transparent 80%); }
  .sf-hcard.is-active, .sf-hcard:hover { transform: translateY(-3u); }
  .sf-hcard__pic-wrap { height: auto; }
  .sf-hcard__pic { width: max(44px, 58u); height: auto; }
  .sf-hcard__role { right: -5u; bottom: -3u; }
  .sf-hcard__info { flex: none; align-items: center; gap: 0; }
  .sf-hcard__name { font-size: var(--sf-fs-md); }
  /* 竖屏的卡片窄：只写名字，职业看头像右下角的职业徽标 */
  .sf-hcard__name .sf-heroname__role, .sf-hcard__title, .sf-hcard__meta { display: none; }
  .sf-select__lead { display: none; }
  .sf-select__name { font-size: max(28px, 48u); }
  .sf-select__nav { top: auto; bottom: 2u; transform: none; }
  .sf-select__go { flex-direction: column; gap: 9u; padding: 10u; }
  .sf-select__diff-head .sf-seg { max-width: none; }
  .sf-select__go .sf-btn--lg { align-self: stretch; }
  .sf-select__detail-body { padding: 12u 12u; gap: 10u; }
}
`),
    A4 = n => {
        const t = n[0],
            e = n[n.length - 1];
        return t === e ? String(t) : `${t}~${e}`
    };

function R4(n) {
    return ks(n).replace(/\(\+[^)]*\)|\d+(?:\.\d+)?%?(?:\/\d+(?:\.\d+)?%?)*/g, t => t.startsWith("(") ? `<i data-k="${t.includes("物攻")?"ad":t.includes("法强")?"ap":"hp"}">${t}</i>` : `<b>${t.replace(/\//g,"/<wbr>")}</b>`)
}

function uk(n) {
    return fk(n)
}

function EH(n) {
    const t = n.build.some(e => ln[e].category === "boots" && ln[e].tier === 2);
    return n.build.filter(e => !(t && e === "boots")).slice(0, 6)
}

function AH(n) {
    const t = hH[n],
        e = Se[n].palette.glow,
        s = 88,
        i = 82,
        a = 54,
        o = (d, h) => {
            const u = (-90 + d * 72) * (Math.PI / 180);
            return [Math.round((s + Math.cos(u) * a * h) * 10) / 10, Math.round((i + Math.sin(u) * a * h) * 10) / 10]
        },
        r = d => Ad.map((h, u) => o(u, d).join(",")).join(" "),
        l = Ad.map((d, h) => o(h, Math.max(.12, t[d] / 10)).join(",")).join(" "),
        c = Ad.map((d, h) => {
            const [u, m] = o(h, 1.25), x = Math.abs(u - s) < 6 ? "middle" : u > s ? "start" : "end";
            return `<text x="${u+(x==="start"?-8:x==="end"?8:0)}" y="${m+4.5}" text-anchor="${x}">${fH[d]}</text>`
        }).join(""),
        f = Ad.map((d, h) => {
            const [u, m] = o(h, Math.max(.12, t[d] / 10));
            return `<circle cx="${u}" cy="${m}" r="2.6" fill="#fff"/>`
        }).join("");
    return `<svg viewBox="0 0 176 160" role="img" aria-label="能力雷达图"><polygon points="${r(1)}" fill="rgba(4,8,22,.55)" stroke="rgba(150,178,235,.4)" stroke-width="1"/><polygon points="${r(.66)}" fill="none" stroke="rgba(150,178,235,.2)" stroke-width="1"/><polygon points="${r(.33)}" fill="none" stroke="rgba(150,178,235,.2)" stroke-width="1"/>` + Ad.map((d, h) => `<line x1="${s}" y1="${i}" x2="${o(h,1)[0]}" y2="${o(h,1)[1]}" stroke="rgba(150,178,235,.2)" stroke-width="1"/>`).join("") + `<polygon points="${l}" fill="${e}" fill-opacity=".34" stroke="${e}" stroke-width="2" stroke-linejoin="round"/>` + f + c + "</svg>"
}

function RH(n) {
    Zn("sf-menu-select", TH), Jx();
    const {
        host: t
    } = n;
    let e = n.initial.heroId,
        s = n.initial.difficulty,
        i = "s1",
        a = null,
        o = !1;
    const r = [],
        l = z("div", "sf-screen sf-select"),
        c = z("header", "sf-select__top", T0({
            icon: Vt("back"),
            label: "返回标题",
            sound: "back",
            onClick: () => n.onBack()
        }), z("h2", "sf-title sf-metal", "选择英雄"), z("p", "sf-select__lead", "星陨高原的坠星之力，召来了不同时代的英杰。"), z("div", "sf-select__top-right", z("span", "sf-select__hint", z("span", "sf-kbd", "←"), z("span", "sf-kbd", "→"), "切换英雄", z("span", "sf-kbd", "Enter"), "开始"), T0({
            icon: Vt("settings"),
            label: "设置",
            onClick: () => ny(n.root, {
                get: () => t.getSettings(),
                update: q => t.updateSettings(q),
                audio: t.audio,
                mode: "menu"
            })
        }))),
        f = z("div", "sf-select__roster");
    f.setAttribute("role", "listbox"), f.setAttribute("aria-label", "英雄列表");
    const d = new Map;
    Ml.forEach((q, et) => {
        const ct = Se[q],
            rt = z("span", "sf-hcard__role", _e(Ar(ct.role))),
            mt = z("button", "sf-hcard", z("span", "sf-hcard__pic-wrap", Zh(t, q, "sf-hcard__pic"), rt), z("span", "sf-hcard__info", z("span", "sf-hcard__name", Qx(q)), z("span", "sf-hcard__title", ct.title), z("span", "sf-hcard__meta", z("span", null, _e(k3(ct.lane)), S3[ct.lane]), z("span", null, "难度", T4(ct.difficulty)))));
        mt.type = "button", mt.setAttribute("role", "option"), mt.dataset.hero = q, mt.dataset.sfSnd = "select", mt.style.setProperty("--hero", ct.palette.glow), mt.style.setProperty("--role", Tf[ct.role]), mt.style.animationDelay = `${.06*et}s`, mt.addEventListener("click", () => M(q)), d.set(q, mt), f.appendChild(mt)
    });
    const h = z("canvas", "sf-select__canvas"),
        u = z("div", "sf-select__plate"),
        m = z("div", "sf-select__stage", z("div", "sf-select__glow"), z("div", "sf-select__rings", z("div", "sf-select__ring"), z("div", "sf-select__ring sf-select__ring--in")), h, u, z("div", "sf-select__nav sf-select__nav--prev", T0({
            icon: Vt("chevron_left"),
            label: "上一位英雄",
            sound: "select",
            onClick: () => k(-1)
        })), z("div", "sf-select__nav sf-select__nav--next", T0({
            icon: Vt("chevron_right"),
            label: "下一位英雄",
            sound: "select",
            onClick: () => k(1)
        }))),
        x = z("p", "sf-select__diff-desc"),
        p = V8({
            options: uH.map(q => ({
                value: q,
                label: hh[q].label
            })),
            value: s,
            label: "对手难度",
            onChange: q => {
                s = q, x.textContent = hh[q].desc, n.onChange?.({
                    heroId: e,
                    difficulty: s
                })
            }
        });
    x.textContent = hh[s].desc;
    const g = po({
            label: "开始对战",
            variant: "primary",
            size: "lg",
            pulse: !0,
            sound: "ready",
            onClick: () => S()
        }),
        y = z("div", "sf-select__go", z("div", "sf-select__diff", z("div", "sf-select__diff-head", z("h3", "sf-heading", "对手难度"), p.el), x), g),
        v = z("div", "sf-select__detail-body sf-scroll"),
        _ = z("aside", "sf-select__detail sf-panel", v);
    l.append(c, z("div", "sf-select__main", f, m, y, _));

    function k(q) {
        const et = Ml.indexOf(e);
        M(Ml[(et + q + Ml.length) % Ml.length])
    }

    function M(q) {
        if (q !== e) {
            e = q, i = "s1", E(!0);
            try {
                a?.setHero(q)
            } catch {}
            n.onChange?.({
                heroId: e,
                difficulty: s
            })
        }
    }

    function S() {
        o || (o = !0, g.disabled = !0, n.onConfirm({
            heroId: e,
            difficulty: s
        }))
    }

    function b(q) {
        try {
            a?.play(q === "passive" ? "attack" : q === "s1" ? "cast_s1" : q === "s2" ? "cast_s2" : "cast_ult")
        } catch {}
    }
    const w = ey() === "kbm";

    function T(q, et) {
        const ct = z("div", "sf-skilldesc sf-inset"),
            rt = z("div", "sf-skilldesc__head"),
            mt = z("div", "sf-skilldesc__tags"),
            nt = z("p", "sf-skilldesc__text"),
            H = et === "passive" ? null : q.skills[et],
            st = H ?? q.passive;
        if (rt.append(z("span", "sf-skilldesc__name", st.name)), H && et !== "passive" && w && rt.append(z("span", "sf-kbd", MH[et])), rt.append(z("span", "sf-skilldesc__slot", I2[et])), mt.innerHTML = ty(et, st.tags), H && mt.append(z("span", "sf-skilldesc__cast", X1(H.cast))), ct.append(rt, mt), st.brief && ct.append(z("p", "sf-skilldesc__brief", st.brief)), H) {
            const tt = Y1(H.cast);
            ct.append(z("div", "sf-skilldesc__meta", za(`冷却 ${A4(H.cooldown)} 秒`, "cyan", Vt("clock")), za(`消耗 ${A4(H.manaCost)}`, "blue", Vt("mana")), tt ? za(tt, "mute") : null)), nt.innerHTML = R4(US(H))
        } else ct.append(z("div", "sf-skilldesc__meta")), nt.innerHTML = R4(q.passive.desc);
        return ct.append(nt), ct
    }

    function E(q) {
        const et = Se[e];
        l.style.setProperty("--hero", et.palette.glow), l.style.setProperty("--role", Tf[et.role]), d.forEach((ot, j) => {
            const at = j === e;
            ot.classList.toggle("is-active", at), ot.setAttribute("aria-selected", String(at))
        }), u.textContent = "", u.append(z("h3", "sf-select__name", z("span", "sf-metal", et.name), z("small", "sf-select__name-role", _e(Ar(et.role)), et.roleName)), z("span", "sf-select__sub", et.title));
        for (const ot of r.splice(0)) ot();
        v.textContent = "", v.scrollTop = 0;
        const ct = z("div", "sf-select__tags", za(et.roleName, "gold", Ar(et.role)), za(S3[et.lane], "cyan", k3(et.lane)), za(et.attackType === "melee" ? "近战" : "远程", "mute"), z("span", "sf-dim", "难度"), T4(et.difficulty)),
            rt = z("p", "sf-select__rolebrief", z("b", null, `${et.roleName}：`), dH[et.role]),
            mt = z("p", "sf-select__tips sf-inset", _e(Vt("info")), z("span", null, et.tips)),
            nt = z("div", "sf-radar");
        nt.innerHTML = AH(e);
        const H = et.base,
            st = [
                ["生命", String(H.hp)],
                ["法力", String(H.mana)],
                ["物攻", String(H.ad)],
                ["攻速", H.attackSpeed.toFixed(2)],
                ["护甲", String(H.armor)],
                ["魔抗", String(H.mr)],
                ["移速", H.moveSpeed.toFixed(1)],
                ["射程", H.attackRange.toFixed(1)]
            ],
            tt = z("dl", "sf-statlist", ...st.map(([ot, j]) => z("div", null, z("dt", null, ot), z("dd", "sf-num", j)))),
            it = z("div", "sf-skills"),
            D = z("div"),
            Q = new Map,
            $ = ot => {
                i = ot, Q.forEach((j, at) => j.classList.toggle("is-active", at === ot)), D.textContent = "", D.appendChild(T(et, ot))
            };
        for (const ot of kH) {
            const j = ck(ot, ot === "passive" ? et.passive.tags : et.skills[ot].tags),
                at = z("span", "sf-skill__tag", j ? j.text : I2[ot]);
            j && (at.style.color = j.color);
            const Rt = z("button", "sf-skill", ro(Ia(e, ot)), at);
            Rt.type = "button", Rt.dataset.slot = ot, Rt.dataset.sfSnd = "click", Rt.setAttribute("aria-label", `${I2[ot]}：${ot==="passive"?et.passive.name:et.skills[ot].name}`), Rt.addEventListener("click", () => {
                $(ot), b(ot)
            }), Q.set(ot, Rt), it.appendChild(Rt)
        }
        $(i);
        const ut = z("div", "sf-skills__sum");
        for (const ot of SH) {
            const j = ea[ot],
                at = ro(K1(ot), {
                    round: !0,
                    label: j.name
                });
            at.tabIndex = 0, r.push(M0(at, () => `<div class="sf-tip__title"><span>${j.name}</span><span class="sf-tip__meta sf-num">通用技能 · 冷却 ${j.cooldown} 秒</span></div><div style="font-weight:700;color:var(--sf-c-text)">${ks(j.brief)}</div><div>${ks(j.desc)}</div>`)), ut.appendChild(at)
        }
        it.appendChild(ut);
        const N = EH(et),
            J = z("div", "sf-build");
        let Z = 0;
        for (const ot of N) {
            const j = ln[ot];
            Z += j.cost;
            const at = ro(Po(ot), {
                label: j.name
            });
            at.tabIndex = 0, r.push(M0(at, () => uk(j))), J.appendChild(at)
        }
        if (J.appendChild(z("span", "sf-build__cost sf-num", _e(Vt("gold")), String(Z))), v.append(ct, rt, mt, z("h4", "sf-heading", "技能"), it, D, z("h4", "sf-heading", "能力"), z("div", "sf-select__abil", nt, tt), z("h4", "sf-heading", "推荐出装"), J, z("h4", "sf-heading", "人物"), z("p", "sf-select__lore", et.lore)), q)
            for (const ot of [u, v]) ot.classList.remove("is-swap"), ot.offsetWidth, ot.classList.add("is-swap")
    }
    const A = q => {
        if (Sf() || o) return;
        const et = document.activeElement instanceof HTMLElement ? document.activeElement.tagName : "";
        switch (q.key) {
            case "ArrowLeft":
            case "ArrowUp":
                if (et === "INPUT") return;
                q.preventDefault(), t.audio.ui("select"), k(-1);
                break;
            case "ArrowRight":
            case "ArrowDown":
                if (et === "INPUT") return;
                q.preventDefault(), t.audio.ui("select"), k(1);
                break;
            case "Enter":
                if (Xx(l) && !document.activeElement.classList.contains("sf-hcard") || q.repeat) return;
                q.preventDefault(), t.audio.ui("ready"), S();
                break;
            case "Escape":
                q.preventDefault(), t.audio.ui("back"), n.onBack();
                break
        }
    };
    window.addEventListener("keydown", A);
    const C = typeof ResizeObserver < "u" ? new ResizeObserver(() => a?.resize()) : null,
        R = () => a?.resize();
    let I = 0;
    const P = () => {
            if (!h.isConnected || h.clientWidth === 0) {
                I = requestAnimationFrame(P);
                return
            }
            try {
                a = t.createHeroPreview(h, e), a.resize()
            } catch {
                a = null
            }
            C?.observe(m), window.addEventListener("resize", R)
        },
        F = window.setTimeout(() => {
            I = requestAnimationFrame(P)
        }, 280);
    let L = null;
    const B = q => {
            q.pointerType !== "mouse" && q.target === h && (L = q.clientX)
        },
        G = q => {
            if (L === null) return;
            const et = q.clientX - L;
            L = null, Math.abs(et) > 48 && (t.audio.ui("select"), k(et < 0 ? 1 : -1))
        };
    return m.addEventListener("pointerdown", B), m.addEventListener("pointerup", G), m.addEventListener("pointercancel", () => L = null), E(!1), {
        el: l,
        freeze: () => {
            o = !0
        },
        dispose: () => {
            window.clearTimeout(F), cancelAnimationFrame(I), window.removeEventListener("keydown", A), window.removeEventListener("resize", R), C?.disconnect();
            for (const q of r.splice(0)) q();
            try {
                a?.dispose()
            } catch {}
            a = null
        }
    }
}
