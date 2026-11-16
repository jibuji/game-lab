// GENERATED FILE — mechanical port of kill feed fG + minimap CSS dG/hG + camp marker tables W2/Y4/uG/j2/pG (bundle 66801-66938).
// Source: recon/original/bundle.pretty.js lines 66801-66938
// (regenerate with: node tools/gen-hud.mjs). Minified identifiers are kept
// verbatim so the bundle text stays diffable; behavior parity is the goal.
// @ts-nocheck
import { monsters as rn } from "../../data";
import { Jn, Qe, Zn, jx, z } from "./uiKit";
import { Pl, Vt } from "./icons";
import { Dl, Na, Rl } from "./hudA";

export { rG };
export { lG };
export { cG };
export { fG };
export { dG };
export { hG };
export { W2 };
export { Y4 };
export { uG };
export { j2 };
export { pG };

const rG = Jn(`
.sf-hud__feed { position: absolute; right: var(--hud-r); top: calc(var(--hud-t) + max(46px, 50u)); z-index: 3; display: flex; flex-direction: column; align-items: flex-end; gap: 5u; }
.sf-hud__kf {
  --tone: 77, 163, 255;
  position: relative; display: flex; align-items: center; gap: 6u; height: 34u; padding: 0 10u 0 30u; border-radius: 0 6u 6u 0;
  background: linear-gradient(90deg, rgba(var(--tone), 0), rgba(var(--tone), 0.3) 26%, rgba(var(--tone), 0.12) 70%), linear-gradient(90deg, rgba(9, 15, 36, 0), rgba(9, 15, 36, 0.88) 14%, rgba(9, 15, 36, 0.93));
  box-shadow: inset -3px 0 0 rgba(var(--tone), 0.95);
  animation: sf-hud-kf-in 0.32s var(--sf-ease-out) both;
}
.sf-hud__kf.is-foe { --tone: 255, 93, 93; }
.sf-hud__kf.is-me { box-shadow: inset -3px 0 0 var(--sf-c-me); }
.sf-hud__kf.is-me::after { content: ''; position: absolute; left: 22%; right: 0; top: 0; bottom: 0; border-radius: 0 6u 6u 0; pointer-events: none; box-shadow: inset 0 1px 0 rgba(183, 243, 107, 0.55), inset 0 -1px 0 rgba(183, 243, 107, 0.55); }
.sf-hud__kf.is-out { animation: sf-hud-kf-out 0.4s var(--sf-ease-in) both; }
.sf-hud__kf .sf-hud__face { --sz: 26u; }
.sf-hud__kf-assists { display: flex; align-items: center; margin-right: 2u; }
.sf-hud__kf-assists .sf-hud__face { --sz: 17u; margin-left: -4u; box-shadow: 0 0 0 1.5px var(--ring); }
.sf-hud__kf-assists .sf-hud__face:first-child { margin-left: 0; }
.sf-hud__kf-plus { font-size: var(--sf-fs-xs); font-weight: 800; color: var(--sf-c-text-2); margin: 0 1u 0 2u; }
.sf-hud__kf-ico { width: 15u; height: 15u; color: #fff; filter: drop-shadow(0 1px 1px rgba(0, 0, 0, 0.8)); }
.sf-hud__kf-ico > svg { display: block; width: 100%; height: 100%; }
.sf-hud__kf-text { font-size: var(--sf-fs-xs); font-weight: 700; color: var(--sf-c-text); letter-spacing: 0.04em; white-space: nowrap; text-shadow: var(--hud-shadow-text); }
@keyframes sf-hud-kf-in { from { opacity: 0; transform: translateX(40u); } to { opacity: 1; transform: none; } }
@keyframes sf-hud-kf-out { to { opacity: 0; transform: translateX(24u); } }
@media (orientation: portrait) {
  .sf-hud__feed { top: calc(var(--hud-t) + max(96px, 106u)); }
  /* 竖屏：顶部指引位(引导卡 / 当前目标)横贯整屏，就在击杀流第三条的位置——有指引时只留最新的两条 */
  .sf-hud.is-coach .sf-hud__kf:nth-last-child(n+3) { display: none; }
}
`),
    lG = 6.5,
    cG = 4;

function fG(n) {
    Zn("sf-hud-feed", rG);
    const t = z("div", "sf-hud__feed");
    t.setAttribute("aria-live", "polite");
    const e = [];

    function s(a) {
        for (t.appendChild(a), e.push({
                el: a,
                until: n.now + lG,
                leaving: !1
            }); e.length > cG;) e.shift()?.el.remove()
    }
    const i = a => {
        const o = z("span", "sf-hud__kf-ico");
        return o.innerHTML = Vt(a), o
    };
    return {
        el: t,
        update(a) {
            for (let o = e.length - 1; o >= 0; o--) {
                const r = e[o];
                !r.leaving && a.now >= r.until ? (r.leaving = !0, r.el.classList.add("is-out")) : r.leaving && a.now >= r.until + .42 && (r.el.remove(), e.splice(o, 1))
            }
        },
        handleEvent(a, o) {
            if (a.type === "heroKill") {
                const r = o.hero(a.victimId);
                if (!r) return;
                const l = o.hero(a.killerId),
                    c = l ?? o.unit(a.killerId),
                    f = l ? l.team : r.team === 0 ? 1 : 0,
                    d = r.isPlayer || !!l?.isPlayer || a.assistIds.indexOf(o.state.playerId) >= 0,
                    h = z("div", `sf-hud__kf ${f===o.team?"is-ally":"is-foe"}${d?" is-me":""}`),
                    u = a.assistIds.map(m => o.hero(m)).filter(m => !!m);
                if (u.length > 0) {
                    const m = z("span", "sf-hud__kf-assists");
                    for (const x of u.slice(0, 4)) m.appendChild(Na(o.host, x, o.team));
                    h.append(m, z("span", "sf-hud__kf-plus", "+"))
                }
                if (l) h.appendChild(Na(o.host, l, o.team));
                else {
                    const m = c?.kind,
                        x = Vt(m === "tower" || m === "core" ? "tower" : m === "monster" ? "monster" : "cs");
                    h.appendChild(Rl(x, Dl(f, o.team)))
                }
                h.append(i("kill"), Na(o.host, r, o.team, "is-dead")), s(h)
            } else if (a.type === "towerDestroyed") {
                const r = a.team !== o.team,
                    l = z("div", `sf-hud__kf ${r?"is-ally":"is-foe"}`);
                l.append(z("span", "sf-hud__kf-text", `${r?"我方摧毁":"敌方摧毁"}`), i("tower"), z("span", "sf-hud__kf-text", Pl(a.lane, a.tier)), Rl(Vt("tower"), `${Dl(a.team,o.team)} is-dead`)), s(l)
            } else if (a.type === "epicSlain") {
                const r = a.team === o.team,
                    l = z("div", `sf-hud__kf ${r?"is-ally":"is-foe"}`);
                l.append(z("span", "sf-hud__kf-text", `${r?"我方击败":"敌方击败"}`), i("monster"), z("span", "sf-hud__kf-text", rn[a.monsterType].name)), s(l)
            }
        },
        dispose() {
            e.length = 0
        }
    }
}
const dG = jx('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 16 16"><path d="M8 0Q8.8 7.2 16 8Q8.8 8.8 8 16Q7.2 8.8 0 8Q7.2 7.2 8 0Z" fill="#ffe7ad"/></svg>'),
    hG = Jn(`
.sf-hud__mini {
  position: absolute; left: var(--hud-l); top: var(--hud-t); z-index: 3; width: var(--hud-mini); height: var(--hud-mini); padding: max(2px, 3u); border-radius: 9u;
  background: linear-gradient(180deg, rgba(20, 33, 72, 0.94), rgba(7, 12, 30, 0.96)); box-shadow: 0 6u 18u rgba(2, 4, 12, 0.55);
  touch-action: none; cursor: crosshair;
}
/* 金色星轨描边：与面板同一手法，左上/右下两角最亮 */
.sf-hud__mini::before {
  content: ''; position: absolute; inset: 0; border-radius: inherit; padding: 1px; pointer-events: none;
  background: conic-gradient(from 315deg at 50% 50%, rgba(255, 231, 173, 0.95) 0deg, rgba(224, 177, 96, 0.4) 40deg, rgba(160, 180, 230, 0.22) 110deg,
    rgba(224, 177, 96, 0.36) 150deg, rgba(255, 231, 173, 0.85) 180deg, rgba(224, 177, 96, 0.36) 212deg, rgba(160, 180, 230, 0.22) 250deg, rgba(224, 177, 96, 0.4) 322deg, rgba(255, 231, 173, 0.95) 360deg);
  -webkit-mask: linear-gradient(#000 0 0) content-box, linear-gradient(#000 0 0); -webkit-mask-composite: xor;
  mask: linear-gradient(#000 0 0) content-box exclude, linear-gradient(#000 0 0);
}
.sf-hud__mini::after { content: ''; position: absolute; left: -6u; top: -6u; width: 14u; height: 14u; pointer-events: none; background-repeat: no-repeat; background-size: contain; }
.sf-hud__mini > canvas { display: block; width: 100%; height: 100%; border-radius: 6u; }
.sf-hud__mini.is-peek { box-shadow: 0 6u 18u rgba(2, 4, 12, 0.55), 0 0 0 1px rgba(143, 233, 255, 0.7), 0 0 14u rgba(92, 214, 247, 0.45); }
@media (orientation: portrait) { .sf-hud { --hud-mini: 136u; } }
`) + `.sf-hud__mini::after { background-image: ${dG}; }`,
    W2 = [Qe.blue, Qe.red],
    Y4 = {
        mossback: "#e2cf7a",
        glimwing: "#e2cf7a",
        frost_golem: "#4da3ff",
        ember_golem: "#ff5d5d",
        abyss_drake: "#c09bff",
        star_colossus: "#ffd76a"
    },
    uG = {
        mossback: "diamond",
        glimwing: "diamond",
        frost_golem: "dot",
        ember_golem: "dot",
        abyss_drake: "triangle",
        star_colossus: "diamond"
    },
    j2 = "255, 214, 130",
    pG = {
        kill: 1.8,
        alert: 2.4,
        tower: 2.6,
        epic: 2.6
    };
