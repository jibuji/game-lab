// GENERATED FILE — mechanical port of guide arrow B$ (world pin + screen-edge marker) + objective hint state H$ (bundle 65226-65373).
// Source: recon/original/bundle.pretty.js lines 65226-65373
// (regenerate with: node tools/gen-hud.mjs). Minified identifiers are kept
// verbatim so the bundle text stays diffable; behavior parity is the goal.
// @ts-nocheck
import { Zn, z } from "./uiKit";
import { $2, F$, Ld, O$, U$, Xp, is, jp, qp, vo } from "./hudA";

export { B$ };
export { H$ };

function B$(n, t) {
    Zn("sf-hud-garrow", F$);
    const e = z("i", "sf-hud__garrow-ring"),
        s = z("i", "sf-hud__garrow-tip"),
        i = z("i", "sf-hud__garrow-rot", s),
        a = z("span"),
        o = z("span", "sf-hud__garrow-dist"),
        r = z("span", "sf-hud__garrow-label", a, o),
        l = z("div", "sf-hud__garrow-mark", i, r),
        c = z("div", "sf-hud__garrow", e, l);
    c.setAttribute("aria-hidden", "true");
    const f = is(c, "is-on"),
        d = is(c, "is-edge"),
        h = vo(a),
        u = vo(o);
    let m = 12;
    const x = R => R.length * m * 1.06 / 2 + 11;
    let p = null,
        g = !1,
        y = !1,
        v = {
            left: 0,
            top: 0,
            w: 0,
            h: 0
        },
        _ = !0;
    const k = () => {
        _ = !0
    };
    window.addEventListener("resize", k);
    let M = NaN,
        S = NaN,
        b = NaN;
    const w = {
        x: 0,
        y: 0
    };
    let T = 0,
        E = $2,
        A = 1;

    function C(R) {
        if (!p) return;
        if (_ || v.w === 0) {
            const Q = n.root.getBoundingClientRect();
            if (v = {
                    left: Q.left,
                    top: Q.top,
                    w: Q.width,
                    h: Q.height
                }, _ = !1, m = parseFloat(getComputedStyle(r).fontSize) || 12, E = $2, v.w === 0) return
        }
        if (++E >= $2) {
            E = 0;
            const Q = t?.();
            let $ = 0;
            if (Q) {
                const ut = Q.getBoundingClientRect().top;
                for (const N of Array.from(Q.children)) N instanceof HTMLElement && N.offsetHeight > 0 && ($ = Math.max($, ut + N.offsetTop + N.offsetHeight))
            }
            T = $ > 0 ? $ - v.top : 0
        }
        const {
            host: I
        } = R, P = v.w, F = v.h, L = Math.max(36, 46 * Math.min(3.2, Math.max(.78, Math.min(P / 1280, F / 720)))), B = I.worldToScreen(p.pos, 0), G = B.x - v.left, q = B.y - v.top, et = g ? 0 : Ld.relax, ct = B.visible && G >= P * (Ld.x - et) && G <= P * (1 - Ld.x + et) && q >= F * (Ld.top - et) && q <= F * (1 - Ld.bottom + et);
        g = !ct, d(g);
        let rt, mt, nt, H, st;
        if (ct) {
            e.style.transform = `translate3d(${G.toFixed(1)}px, ${q.toFixed(1)}px, 0)`;
            const Q = I.worldToScreen(p.pos, U$);
            rt = Q.x - v.left, mt = Math.max(F * .16, Q.y - v.top, Math.min(T + L + 8 + 2 * qp.h + 4, q - 4)), nt = 90, H = 0, st = -(L + 8 + qp.h), h(p.label), u("")
        } else {
            const Q = R.me.pos;
            let $ = p.pos.x - Q.x,
                ut = p.pos.y - Q.y;
            const N = Math.hypot($, ut),
                J = N > .001 ? 1 / N : 0;
            $ *= J, ut *= J;
            const Z = I.worldToScreen(Q, 0);
            w.x = Q.x + $ * 4, w.y = Q.y + ut * 4;
            const ot = I.worldToScreen(w, 0);
            let j = ot.x - Z.x,
                at = ot.y - Z.y;
            const Rt = Math.hypot(j, at);
            Rt < .001 ? (j = $, at = ut) : (j /= Rt, at /= Rt), j === 0 && at === 0 && (at = -1);
            const kt = P * jp.left,
                V = P * (1 - jp.right),
                U = Math.min(F * O$, Math.max(F * jp.top, T + 8)),
                ht = F * (1 - jp.bottom),
                lt = (kt + V) / 2,
                O = (U + ht) / 2,
                Y = j !== 0 ? (j > 0 ? V - lt : kt - lt) / j : 1 / 0,
                gt = at !== 0 ? (at > 0 ? ht - O : U - O) / at : 1 / 0,
                ft = Math.min(Y, gt);
            rt = lt + j * ft, mt = O + at * ft;
            const _t = x(p.label),
                Dt = L + 8 + Math.abs(j) * _t + Math.abs(at) * qp.h2;
            if (H = -j * Dt, st = -at * Dt, gt <= Y && at < 0) {
                const zt = I.worldToScreen(Q, Xp.height),
                    Ot = zt.x - v.left,
                    Jt = zt.y - v.top - Xp.above,
                    ue = mt + st + qp.h2,
                    Kt = Xp.halfW + L * .5 + 6,
                    Ie = Xp.halfW + _t + 6;
                Jt < ue + 4 && (Math.abs(rt - Ot) < Kt || Math.abs(rt + H - Ot) < Ie) && (j > .1 ? A = 1 : j < -.1 && (A = -1), rt = Ot + A * Math.max(Kt, Ie - A * H), rt = Math.min(P - _t - 8 - H, Math.max(_t + 8 - H, rt)))
            }
            nt = Math.atan2(at, j) * 180 / Math.PI, h(p.label), u(`${Math.max(1,Math.round(N))} 米`)
        }
        l.style.transform = `translate3d(${rt.toFixed(1)}px, ${mt.toFixed(1)}px, 0)`;
        const tt = Math.round(nt);
        tt !== M && (M = tt, i.style.transform = `rotate(${tt}deg)`);
        const it = Math.round(H),
            D = Math.round(st);
        (it !== S || D !== b) && (S = it, b = D, r.style.setProperty("--lx", `${it}px`), r.style.setProperty("--ly", `${D}px`))
    }
    return {
        el: c,
        set(R) {
            p = R, R || (y = !1, f(!1))
        },
        mode: () => y ? g ? "edge" : "screen" : null,
        update(R) {
            const I = !!p && R.me.alive && !R.state.over;
            I && C(R), y = I && v.w > 0, f(y)
        },
        dispose() {
            window.removeEventListener("resize", k), p = null
        }
    }
}

function H$() {
    return {
        epicSince: new Map,
        epicTold: new Set,
        epicHelpAt: new Map,
        epicSoonOff: new Set,
        lastId: null,
        lastKey: "",
        pushLane: null,
        farmSeenAt: -1 / 0,
        groupLane: null,
        groupAt: -1 / 0,
        groupCand: null,
        groupCandSince: 0
    }
}
