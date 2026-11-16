// GENERATED FILE — mechanical port of overlay module Nz + text cache fz + numeric atlas dz + hp bars yz + floaters Ez + marks Dz (bundle 36402-37303).
// Source: recon/original/bundle.pretty.js lines 36402-37303
// (regenerate with: node tools/gen-art.mjs). Minified identifiers are kept
// verbatim so the bundle text stays diffable; behavior parity is the goal.
// @ts-nocheck
import { Matrix4 as Ke, Vector3 as dt } from "three";
import { Yt } from "./palette";
import { monsters as rn } from "../data";
import { tr } from "../i18n/index.js";
import { $I, $n, Lt, W, Xt, l8 } from "./fx/fxkit";

export { Nz };

const jb = '"PingFang SC","HarmonyOS Sans SC","Microsoft YaHei",sans-serif',
    c3 = '"Trebuchet MS","Arial Black","Helvetica Neue",Arial,sans-serif';

function Eh(n, t, e) {
    const s = document.createElement("canvas");
    s.width = Math.max(1, Math.ceil(n * e)), s.height = Math.max(1, Math.ceil(t * e));
    const i = s.getContext("2d");
    if (!i) throw new Error("2D canvas 不可用");
    return i.scale(e, e), [s, i]
}
class fz {
    map = new Map;
    dpr;
    gen = 0;
    constructor(t) {
        this.dpr = t
    }
    setDpr(t) {
        t !== this.dpr && (this.dpr = t, this.map.clear(), this.gen++)
    }
    get dprKey() {
        return this.gen * 16777216
    }
    get(t, e, s, i, a = 700, o = jb) {
        const r = `${t}|${e}|${s}|${i}|${a}|${o===jb?0:1}`;
        let l = this.map.get(r);
        if (l) return l;
        this.map.size > 400 && this.map.clear();
        const c = `${a} ${e}px ${o}`,
            [f, d] = Eh(4, 4, 1);
        d.font = c;
        const h = Math.ceil(d.measureText(t).width);
        f.width = 0;
        const u = Math.ceil(e * .22) + 2,
            m = h + u * 2,
            x = Math.ceil(e * 1.3) + u,
            [p, g] = Eh(m, x, this.dpr);
        return g.font = c, g.textAlign = "center", g.textBaseline = "middle", g.lineJoin = "round", g.lineWidth = Math.max(2, e * .24), g.strokeStyle = i, g.strokeText(t, m / 2, x / 2 + .5), g.fillStyle = s, g.fillText(t, m / 2, x / 2 + .5), l = {
            canvas: p,
            w: m,
            h: x
        }, this.map.set(r, l), l
    }
}
const t0 = "0123456789+-!";
class dz {
    canvas;
    cell;
    height;
    advance = [];
    dpr;
    constructor(t, e) {
        this.dpr = e;
        const s = `${t.italic?"italic ":""}900 ${t.size}px ${c3}`,
            i = Math.ceil(t.size * .2) + 2,
            [a, o] = Eh(4, 4, 1);
        o.font = s;
        let r = 0;
        for (const d of t0) {
            const h = o.measureText(d).width;
            this.advance.push(h * .92), h > r && (r = h)
        }
        a.width = 0, this.cell = Math.ceil(r) + i * 2, this.height = Math.ceil(t.size * 1.25) + i;
        const [l, c] = Eh(this.cell * t0.length, this.height, e);
        c.font = s, c.textAlign = "center", c.textBaseline = "middle", c.lineJoin = "round";
        const f = c.createLinearGradient(0, this.height * .15, 0, this.height * .85);
        f.addColorStop(0, t.top), f.addColorStop(1, t.bottom);
        for (let d = 0; d < t0.length; d++) {
            const h = d * this.cell + this.cell / 2,
                u = this.height / 2 + .5;
            c.lineWidth = Math.max(3, t.size * .26), c.strokeStyle = "rgba(8,10,20,0.9)", c.strokeText(t0[d], h, u + 1), c.lineWidth = Math.max(2, t.size * .14), c.strokeStyle = t.stroke, c.strokeText(t0[d], h, u), c.fillStyle = f, c.fillText(t0[d], h, u)
        }
        this.canvas = l
    }
    measure(t) {
        let e = 0;
        for (let s = 0; s < t.length; s++) {
            const i = t0.indexOf(t[s]);
            i >= 0 && (e += this.advance[i])
        }
        return e
    }
    draw(t, e, s, i, a) {
        const o = this.measure(e) * a;
        let r = s - o / 2;
        const l = this.dpr,
            c = this.height * a,
            f = this.cell * a;
        for (let d = 0; d < e.length; d++) {
            const h = t0.indexOf(e[d]);
            if (h < 0) continue;
            const u = this.advance[h] * a;
            t.drawImage(this.canvas, h * this.cell * l, 0, this.cell * l, this.height * l, r + u / 2 - f / 2, i - c / 2, f, c), r += u
        }
    }
}
const qb = 16;

function Xb(n, t, e, s, i, a, o = -Math.PI / 2) {
    n.beginPath();
    for (let r = 0; r < s * 2; r++) {
        const l = o + r * Math.PI / s,
            c = r % 2 === 0 ? i : a;
        r === 0 ? n.moveTo(t + Math.cos(l) * c, e + Math.sin(l) * c) : n.lineTo(t + Math.cos(l) * c, e + Math.sin(l) * c)
    }
    n.closePath()
}
const hz = {
    stun(n) {
        n.fillStyle = "#ffd84a", n.strokeStyle = "#5a3a00", n.lineWidth = 1.2, Xb(n, 8, 8.4, 5, 7, 3.1), n.fill(), n.stroke()
    },
    airborne(n) {
        n.fillStyle = "#dff3ff", n.strokeStyle = "#1c3a66", n.lineWidth = 1.2, n.beginPath(), n.moveTo(8, 1.5), n.lineTo(14, 8), n.lineTo(10.4, 8), n.lineTo(10.4, 14.5), n.lineTo(5.6, 14.5), n.lineTo(5.6, 8), n.lineTo(2, 8), n.closePath(), n.fill(), n.stroke()
    },
    root(n) {
        n.strokeStyle = "#4a3410", n.lineWidth = 1.1;
        for (const [t, e, s] of [
                [4, 8, "#c89a4a"],
                [8, 12, "#ffcf70"],
                [12, 7, "#c89a4a"]
            ]) n.fillStyle = s, n.beginPath(), n.moveTo(t - 2.6, 14.5), n.lineTo(t, 14.5 - e), n.lineTo(t + 2.6, 14.5), n.closePath(), n.fill(), n.stroke()
    },
    silence(n) {
        n.strokeStyle = "#d8b4ff", n.lineWidth = 2, n.beginPath(), n.arc(8, 8, 5.6, 0, Math.PI * 2), n.moveTo(4.2, 4.2), n.lineTo(11.8, 11.8), n.stroke()
    },
    slow(n) {
        n.strokeStyle = "#b4b8ff", n.lineWidth = 2.1, n.lineCap = "round", n.lineJoin = "round", n.beginPath();
        for (const t of [3.4, 8.2]) n.moveTo(3.2, t), n.lineTo(8, t + 4.4), n.lineTo(12.8, t);
        n.stroke()
    },
    burn(n) {
        n.fillStyle = "#ff7a2a", n.strokeStyle = "#6a1a00", n.lineWidth = 1.1, n.beginPath(), n.moveTo(8, 1.5), n.quadraticCurveTo(14.5, 8, 11.5, 13), n.quadraticCurveTo(8, 16, 4.5, 13), n.quadraticCurveTo(1.8, 8.5, 6, 5.5), n.quadraticCurveTo(6.5, 8, 8, 8), n.quadraticCurveTo(9.5, 5, 8, 1.5), n.fill(), n.stroke(), n.fillStyle = "#ffd86a", n.beginPath(), n.ellipse(8, 11.5, 2.2, 2.8, 0, 0, Math.PI * 2), n.fill()
    },
    mark(n) {
        n.lineCap = "round", n.strokeStyle = "#4a3200", n.lineWidth = 4.6, n.beginPath(), n.arc(.5, 8, 9, -.82, .82), n.stroke(), n.strokeStyle = "#ffd98a", n.lineWidth = 2.6, n.beginPath(), n.arc(.5, 8, 9, -.82, .82), n.stroke(), n.strokeStyle = "#fff6da", n.lineWidth = 1, n.beginPath(), n.arc(.5, 8, 9.3, -.5, .5), n.stroke()
    },
    focus(n) {
        n.strokeStyle = "#ff4a38", n.lineWidth = 1.8, n.beginPath(), n.arc(8, 8, 5, 0, Math.PI * 2), n.moveTo(8, .8), n.lineTo(8, 4.6), n.moveTo(8, 11.4), n.lineTo(8, 15.2), n.moveTo(.8, 8), n.lineTo(4.6, 8), n.moveTo(11.4, 8), n.lineTo(15.2, 8), n.stroke(), n.fillStyle = "#ff4a38", n.beginPath(), n.arc(8, 8, 1.5, 0, Math.PI * 2), n.fill()
    },
    gale(n) {
        n.lineCap = "round", n.lineJoin = "round";
        const t = () => {
            n.beginPath(), n.moveTo(2.6, 13.4), n.lineTo(11.2, 4.8), n.stroke(), n.beginPath(), n.moveTo(14.2, 1.8), n.lineTo(13.2, 7.2), n.lineTo(8.8, 2.8), n.closePath(), n.fill(), n.stroke(), n.beginPath(), n.moveTo(2.6, 13.4), n.lineTo(2.4, 10), n.moveTo(2.6, 13.4), n.lineTo(6, 13.6), n.moveTo(4.6, 11.4), n.lineTo(4.4, 8.2), n.moveTo(4.6, 11.4), n.lineTo(7.8, 11.6), n.stroke()
        };
        n.strokeStyle = "#0f4a3a", n.fillStyle = "#0f4a3a", n.lineWidth = 3.2, t(), n.strokeStyle = "#f4fff8", n.fillStyle = "#9dffd8", n.lineWidth = 1.4, t()
    },
    ghost(n) {
        n.fillStyle = "rgba(190,150,255,0.9)", n.strokeStyle = "#2a1460", n.lineWidth = 1.1, n.beginPath(), n.arc(8, 7, 5.2, Math.PI, 0), n.lineTo(13.2, 14), n.lineTo(10.6, 12), n.lineTo(8, 14), n.lineTo(5.4, 12), n.lineTo(2.8, 14), n.closePath(), n.fill(), n.stroke()
    },
    lock(n) {
        n.strokeStyle = "#e8e2cc", n.fillStyle = "#e8e2cc", n.lineWidth = 1.8, n.beginPath(), n.arc(8, 6.2, 3.2, Math.PI, 0), n.stroke(), n.fillRect(3.6, 6.6, 8.8, 7.4)
    },
    coin(n) {
        n.fillStyle = "#ffd84a", n.strokeStyle = "#7a4a00", n.lineWidth = 1.3, n.beginPath(), n.arc(8, 8, 6.2, 0, Math.PI * 2), n.fill(), n.stroke(), n.fillStyle = "#fff4b8", Xb(n, 8, 8, 4, 3.8, 1.5), n.fill()
    }
};
class uz {
    map = new Map;
    dpr;
    constructor(t) {
        this.dpr = t
    }
    setDpr(t) {
        t !== this.dpr && (this.dpr = t, this.map.clear())
    }
    draw(t, e, s, i, a) {
        let o = this.map.get(e);
        if (!o) {
            const r = this.dpr * 2,
                [l, c] = Eh(qb, qb, r);
            hz[e](c), o = l, this.map.set(e, o)
        }
        t.drawImage(o, s - a / 2, i - a / 2, a, a)
    }
}
const lr = {
        self: {
            fill: "#58d83e",
            name: "#c4ff9a"
        },
        ally: {
            fill: "#3f9cf6",
            name: "#a8d6ff"
        },
        enemy: {
            fill: "#f0483a",
            name: "#ff9c8c"
        },
        neutral: {
            fill: "#f0a630",
            name: "#ffe2a0"
        }
    },
    s2 = "rgba(8,12,24,0.86)",
    Yb = "#ffe6b0",
    pz = "#f4f8ff",
    mz = "#4aa8ff",
    Kb = "rgba(6,10,20,0.72)",
    gz = "#8a8f9c",
    Zb = ["stun", "airborne", "root", "silence"];

function xz(n) {
    const t = n.indexOf(" · ");
    return t > 0 ? n.slice(0, t) : n
}
class yz {
    avoid = null;
    defaults = [{
        left: 0,
        top: 0,
        right: 0,
        bottom: 0
    }, {
        left: 0,
        top: 0,
        right: 0,
        bottom: 0
    }];
    states = new Map;
    stamp = 0;
    text;
    icons;
    a = {
        x: 0,
        y: 0,
        z: 0,
        height: 2,
        radius: .6,
        visible: !1,
        opacity: 1,
        unit: null
    };
    p = {
        x: 0,
        y: 0
    };
    foot = {
        x: 0,
        y: 0
    };
    order = [];
    heroSlots = [];
    slotPool = [];
    constructor(t, e) {
        this.text = t, this.icons = e
    }
    stateOf(t) {
        let e = this.states.get(t.id);
        return e || (e = {
            trail: t.hp,
            hold: 0,
            lastHp: t.hp,
            flash: 0,
            seen: 0,
            name: null,
            nameKey: -1,
            lv: null,
            lvKey: -1
        }, this.states.set(t.id, e)), e
    }
    advance(t, e, s) {
        t.hp < e.lastHp - .5 ? (e.hold = .32, e.flash = .14) : t.hp > e.trail && (e.trail = t.hp), e.lastHp = t.hp, e.flash > 0 && (e.flash -= s), e.trail > t.hp && (e.hold > 0 ? e.hold -= s : e.trail = Math.max(t.hp, e.trail - t.stats.maxHp * .9 * s - (e.trail - t.hp) * 4 * s))
    }
    draw(t, e, s, i, a, o, r) {
        const l = ++this.stamp,
            c = e.dt,
            f = e.state,
            d = this.order;
        d.length = 0;
        for (const p of f.units) p.kind === "minion" && d.push(p);
        for (const p of f.units) p.kind === "monster" && d.push(p);
        for (const p of f.units)(p.kind === "tower" || p.kind === "core") && d.push(p);
        for (const p of f.units) p.kind === "hero" && p.id !== f.playerId && d.push(p);
        for (const p of f.units) p.id === f.playerId && d.push(p);
        const h = this.a,
            u = this.p,
            m = this.heroSlots;
        m.length = 0;
        let x = this.avoid;
        if (!x) {
            x = this.defaults;
            const p = x[0],
                g = x[1];
            p.left = a / 2 - 190 * r, p.right = a / 2 + 190 * r, p.bottom = 52 * r, g.left = a / 2 - 170 * r, g.right = a / 2 + 170 * r, g.top = 58 * r, g.bottom = 98 * r
        }
        for (const p of d) {
            if (!p.alive) continue;
            const g = this.stateOf(p);
            if (g.seen = l, this.advance(p, g, c), !s.get(p.id, h) || !h.visible || !i(h.x, h.y + h.height + .22, h.z, u) || u.x < -70 || u.x > a + 70 || u.y > o + 60) continue;
            const y = p.kind === "tower" || p.kind === "core",
                v = p.kind === "monster" && rn[p.monsterType].epic,
                _ = y || v;
            if (u.y < -30 && (!_ || !i(h.x, h.y + (y ? 2.4 : 1.2), h.z, this.foot) || this.foot.y < 30 * r)) continue;
            const k = Math.round(u.x);
            let M = Math.max((y ? 20 : 16) * r, u.y);
            if (_ && u.y < 150 * r) {
                const b = (p.kind === "core" ? 64 : v ? 52 : 54) * r,
                    w = (v ? 34 : 14) * r;
                for (let T = 0; T < 3; T++) {
                    let E = !1;
                    for (const A of x) k + b <= A.left || k - b >= A.right || M - w >= A.bottom || M <= A.top || (M = A.bottom + w + 4 * r, E = !0);
                    if (!E) break
                }
            }
            const S = h.opacity >= .4 ? 1 : h.opacity / .4;
            if (!(S <= .02)) switch (t.globalAlpha = S, p.kind) {
                case "hero": {
                    const b = this.slotPool[m.length] ?? (this.slotPool[m.length] = {
                        u: p,
                        bs: g,
                        x: 0,
                        y: 0,
                        fade: 1,
                        self: !1
                    });
                    b.u = p, b.bs = g, b.x = k, b.y = M, b.fade = S, b.self = p.id === f.playerId, m.push(b);
                    break
                }
                case "minion":
                    p.hp < p.stats.maxHp - .5 && this.simple(t, p, g, k, M, 34 * r, 4 * r, p.team === e.playerTeam ? lr.ally.fill : lr.enemy.fill, !1);
                    break;
                case "monster": {
                    if (!v && p.hp >= p.stats.maxHp - .5) break;
                    const b = (v ? 96 : 40 + p.radius * 24) * r;
                    if (this.simple(t, p, g, k, M, b, (v ? 8 : 5) * r, lr.neutral.fill, v), v) {
                        const w = this.text.get(tr(rn[p.monsterType].name), Math.round(12 * r), lr.neutral.name, "rgba(10,8,2,0.9)");
                        t.drawImage(w.canvas, k - w.w / 2, M - 10 * r - w.h, w.w, w.h)
                    }
                    break
                }
                case "tower":
                case "core": {
                    const b = p.team === e.playerTeam,
                        w = (p.kind === "core" ? 128 : 100) * r,
                        T = (p.kind === "core" ? 9 : 8) * r;
                    this.simple(t, p, g, k, M, w, T, p.invulnerable ? gz : b ? lr.ally.fill : lr.enemy.fill, !0), p.invulnerable && this.icons.draw(t, "lock", k - w / 2 - 9 * r, M - T / 2, 13 * r);
                    break
                }
            }
        }
        this.declutter(m, r);
        for (const p of m) t.globalAlpha = p.fade, this.hero(t, p.u, p.bs, p.x, p.y, r, e);
        if (t.globalAlpha = 1, (l & 63) === 0)
            for (const [p, g] of this.states) g.seen < l - 60 && this.states.delete(p)
    }
    declutter(t, e) {
        if (t.length < 2) return;
        const s = 104 * e,
            i = 31 * e;
        t.sort((a, o) => a.self ? -1 : o.self ? 1 : o.y - a.y);
        for (let a = 1; a < t.length; a++) {
            const o = t[a],
                r = o.y;
            for (let l = 0; l < 4; l++) {
                let c = !1;
                for (let f = 0; f < a; f++) {
                    const d = t[f];
                    if (Math.abs(d.x - o.x) >= s || Math.abs(d.y - o.y) >= i) continue;
                    const h = d.y - i;
                    r - h > i * 2.1 || (o.y = h, c = !0)
                }
                if (!c) break
            }
        }
        t.sort((a, o) => a.self ? 1 : o.self ? -1 : 0)
    }
    simple(t, e, s, i, a, o, r, l, c) {
        const f = Math.round(i - o / 2),
            d = Math.round(a - r),
            h = e.stats.maxHp;
        t.fillStyle = s2, t.fillRect(f - 1, d - 1, o + 2, r + 2);
        const u = o * Math.max(0, e.hp) / h;
        if (s.trail > e.hp && (t.fillStyle = Yb, t.fillRect(f + u, d, o * (s.trail - e.hp) / h, r)), t.fillStyle = l, t.fillRect(f, d, u, r), t.fillStyle = "rgba(255,255,255,0.24)", t.fillRect(f, d, u, r * .4), c) {
            t.fillStyle = Kb;
            const m = h > 9e3 ? 2e3 : 1e3;
            for (let x = m; x < h; x += m) t.fillRect(f + Math.round(o * x / h), d, 1, r * .6)
        }
        s.flash > 0 && (t.fillStyle = `rgba(255,255,255,${Math.min(.75,s.flash*6)})`, t.fillRect(f, d, u, r))
    }
    hero(t, e, s, i, a, o, r) {
        const l = e.id === r.state.playerId,
            c = l ? lr.self : e.team === r.playerTeam ? lr.ally : lr.enemy,
            f = l ? 1.08 : 1,
            d = Math.round(92 * o * f),
            h = Math.round(9 * o * f),
            u = Math.max(2, Math.round(3 * o)),
            m = 8.5 * o * f,
            x = Math.round(i - d / 2 + m * .5),
            p = Math.round(a - h - u - 1),
            g = e.stats.maxHp,
            y = Math.max(g, e.hp + e.shield);
        t.fillStyle = s2, t.fillRect(x - 2, p - 2, d + 4, h + u + 5);
        const v = d * Math.max(0, e.hp) / y,
            _ = d * e.shield / y;
        s.trail > e.hp && (t.fillStyle = Yb, t.fillRect(x + v + _, p, Math.min(d - v - _, d * (s.trail - e.hp) / y), h)), t.fillStyle = c.fill, t.fillRect(x, p, v, h), _ > 0 && (t.fillStyle = pz, t.fillRect(x + v, p, _, h)), t.fillStyle = "rgba(255,255,255,0.26)", t.fillRect(x, p, v + _, h * .42), t.fillStyle = Kb;
        for (let R = 1e3; R < y; R += 1e3) {
            const I = R % 5e3 === 0;
            t.fillRect(x + Math.round(d * R / y) - (I ? 1 : 0), p, I ? 2 : 1, I ? h : h * .8)
        }
        s.flash > 0 && (t.fillStyle = `rgba(255,255,255,${Math.min(.8,s.flash*6)})`, t.fillRect(x, p, v, h)), e.stats.maxMana > 0 && (t.fillStyle = "rgba(20,34,60,0.9)", t.fillRect(x, p + h + 1, d, u), t.fillStyle = mz, t.fillRect(x, p + h + 1, d * Math.max(0, e.mana) / e.stats.maxMana, u));
        const k = x - m * .9,
            M = p + (h + u) / 2;
        t.beginPath(), t.arc(k, M, m, 0, Math.PI * 2), t.fillStyle = "#0c1428", t.fill(), t.lineWidth = Math.max(1, 1.4 * o), t.strokeStyle = l ? "#d8ff7a" : "#f0c860", t.stroke();
        const S = this.text.dprKey,
            b = e.level * 4096 + Math.round(o * f * 100) + S;
        (!s.lv || s.lvKey !== b) && (s.lv = this.text.get(String(e.level), Math.round(10.5 * o * f), "#ffffff", "rgba(8,12,24,0.9)", 800, c3), s.lvKey = b);
        const w = s.lv;
        t.drawImage(w.canvas, k - w.w / 2, M - w.h / 2, w.w, w.h);
        const T = (l ? 1 : e.team === r.playerTeam ? 2 : 3) * 4096 + Math.round(o * f * 100) + S;
        (!s.name || s.nameKey !== T) && (s.name = this.text.get(xz(tr(e.name)), Math.round((l ? 12 : 11) * o * f), c.name, "rgba(6,10,20,0.92)", l ? 800 : 600), s.nameKey = T);
        const E = s.name,
            A = p - 3 * o - E.h,
            C = t.globalAlpha;
        t.globalAlpha = C * (l ? 1 : .85), t.drawImage(E.canvas, i - E.w / 2, A, E.w, E.h), t.globalAlpha = C, this.statusRow(t, e.buffs, i, A - 7 * o, o)
    }
    statusRow(t, e, s, i, a) {
        if (e.length === 0) return;
        const o = vz;
        o.length = 0;
        let r = null,
            l = 0,
            c = 0,
            f = 0;
        for (const p of e) switch (p.id) {
            case "stun":
            case "airborne":
            case "root":
            case "silence":
                o.includes(p.id) || o.push(p.id), (!r || Zb.indexOf(p.id) < Zb.indexOf(r.id) || p.id === r.id && p.timeLeft > r.timeLeft) && (r = p);
                break;
            case "slow":
            case "burn":
                o.includes(p.id) || o.push(p.id);
                break;
            case "untargetable":
                o.includes("ghost") || o.push("ghost");
                break;
            case "xingli_mark":
                l = Math.max(l, p.stacks);
                break;
            case "tower_focus":
                c = Math.max(c, p.stacks);
                break;
            case "fengling_gale":
                f = Math.max(f, p.stacks);
                break
        }
        const d = 15 * a,
            h = 2 * a,
            u = o.length + Math.min(3, l) + (c > 0 ? 1 : 0) + (f > 0 ? 1 : 0);
        if (u === 0) return;
        let m = s - ((d + h) * u - h) / 2 + d / 2;
        const x = i - d / 2;
        for (const p of o) this.icons.draw(t, p, m, x, d), m += d + h;
        for (let p = 0; p < Math.min(3, l); p++) this.icons.draw(t, "mark", m, x, d), m += d + h;
        if (c > 0 && (this.icons.draw(t, "focus", m, x, d), this.stackNum(t, c, m, x, a, "#ff8a78"), m += d + h), f > 0 && (this.icons.draw(t, "gale", m, x, d), this.stackNum(t, f, m, x, a, "#c8ffe8")), r && r.duration > 0 && Number.isFinite(r.duration)) {
            const p = 44 * a,
                g = Math.max(2, 3 * a),
                y = Math.round(s - p / 2),
                v = Math.round(i - d - 5 * a);
            t.fillStyle = s2, t.fillRect(y - 1, v - 1, p + 2, g + 2), t.fillStyle = "#ffd84a", t.fillRect(y, v, p * Math.max(0, Math.min(1, r.timeLeft / r.duration)), g)
        }
    }
    stackNum(t, e, s, i, a, o) {
        const r = this.text.get(String(e), Math.round(10 * a), o, "rgba(6,10,20,0.95)", 800, c3);
        t.drawImage(r.canvas, s + 2 * a, i + 1 * a, r.w, r.h)
    }
    reset() {
        this.states.clear()
    }
}
const vz = [],
    Al = {
        physical: 0,
        magic: 1,
        true: 2,
        crit: 3,
        heal: 4,
        gold: 5
    },
    bz = [{
        size: 21,
        top: "#fff6e0",
        bottom: "#ffb45a",
        stroke: "#8a3a08"
    }, {
        size: 21,
        top: "#eafcff",
        bottom: "#6fd0ff",
        stroke: "#134a94"
    }, {
        size: 21,
        top: "#ffffff",
        bottom: "#dfe4f0",
        stroke: "#4a5068"
    }, {
        size: 31,
        top: "#fff8b0",
        bottom: "#ff9a1e",
        stroke: "#9a2400",
        italic: !0
    }, {
        size: 20,
        top: "#e6ffe0",
        bottom: "#5fe87a",
        stroke: "#0f6a2c"
    }, {
        size: 19,
        top: "#fff6b8",
        bottom: "#ffc02a",
        stroke: "#7a4a00"
    }],
    Qb = [
        [0, 0],
        [16, -4],
        [-14, -6],
        [24, -2],
        [-22, -4],
        [8, -8],
        [-8, -8],
        [0, -10]
    ],
    Jb = 21,
    _z = 72,
    wz = .3,
    Mz = .75,
    kz = 8,
    Sz = 2,
    Tz = n => {
        const t = n - 1;
        return 1 + t * t * (2.9 * t + 1.9)
    };
class Ez {
    pool = [];
    strips = [];
    dpr = 1;
    stagger = new Map;
    heals = new Map;
    now = 0;
    a = {
        x: 0,
        y: 0,
        z: 0,
        height: 2,
        radius: .6,
        visible: !1,
        opacity: 1,
        unit: null
    };
    p = {
        x: 0,
        y: 0
    };
    text;
    icons;
    team = 0;
    constructor(t, e, s) {
        this.text = t, this.icons = e;
        for (let i = 0; i < _z; i++) this.pool.push({
            live: !1,
            style: 0,
            text: "",
            sprite: null,
            wx: 0,
            wy: 0,
            wz: 0,
            ox: 0,
            oy: 0,
            dir: 1,
            t: 0,
            life: 1,
            scale: 1,
            alpha: 1,
            crit: !1,
            coin: !1,
            src: -1,
            dst: -1,
            amount: 0,
            last: 0,
            prio: 2,
            lift: 0,
            liftNow: 0
        });
        this.setDpr(s)
    }
    setDpr(t) {
        t === this.dpr && this.strips.length > 0 || (this.dpr = t, this.strips = bz.map(e => new dz(e, t)))
    }
    take() {
        let t = this.pool[0];
        for (const e of this.pool) {
            if (!e.live) return e;
            e.t / e.life > t.t / t.life && (t = e)
        }
        return t
    }
    spawn(t, e, s, i, a, o, r, l, c) {
        const f = this.a;
        let d = 1.8,
            h = s,
            u = i;
        e.get(t, f) && (h = f.x, u = f.z, d = f.y + Math.min(f.height * .62, 3.4));
        let m = this.stagger.get(t);
        m || (m = {
            t: -9,
            n: 0
        }, this.stagger.set(t, m)), m.n = this.now - m.t < .8 ? m.n + 1 : 0, m.t = this.now;
        const x = Qb[m.n % Qb.length];
        if (m.n > 0)
            for (const g of this.pool) g.live && g.dst === t && g.t < g.life * .85 && (g.lift += c ? Jb * 1.4 : Jb);
        const p = this.take();
        return p.live = !0, p.style = a, p.text = o, p.sprite = null, p.wx = h, p.wy = d, p.wz = u, p.ox = x[0] + 30, p.oy = x[1], p.dir = m.n % 2 === 0 ? 1 : -1, p.t = 0, p.life = c ? 1.15 : .95, p.scale = r, p.alpha = l, p.crit = c, p.coin = !1, p.src = -1, p.dst = t, p.amount = 0, p.last = 0, p.prio = 2, p.lift = 0, p.liftNow = 0, p
    }
    mergeable(t, e, s, i) {
        for (const a of this.pool)
            if (!(!a.live || a.src !== t || a.dst !== e || a.style !== s) && (a.t < wz || a.t < Mz && Math.abs(a.last - i) < 1)) return a;
        return null
    }
    minorFull(t) {
        let e = 0,
            s = 0;
        for (const i of this.pool) !i.live || i.prio !== 1 || (e++, i.dst === t && s++);
        return e >= kz || s >= Sz
    }
    hidden(t, e) {
        return t !== void 0 && t.id !== e && t.team !== this.team && t.team !== 2 && !t.visible[this.team]
    }
    handle(t, e, s, i) {
        const a = e.playerId;
        this.team = i === 1 ? 1 : 0;
        for (const o of t) switch (o.type) {
            case "damage": {
                if (o.amount < 1) break;
                const r = o.sourceId === a || o.targetId === a,
                    l = s.unit(o.targetId);
                if (this.hidden(l, a) || !r && (l === void 0 || l.kind !== "hero")) break;
                const c = o.crit ? Al.crit : Az(o.dtype),
                    f = this.mergeable(o.sourceId, o.targetId, c, o.amount);
                if (f) {
                    f.amount += o.amount, f.last = o.amount;
                    const u = Math.round(f.amount);
                    f.text = o.crit ? `${u}!` : String(u), f.t = Math.min(f.t, .04);
                    break
                }
                if (!r && this.minorFull(o.targetId)) break;
                const d = Math.round(o.amount),
                    h = this.spawn(o.targetId, s, o.pos.x, o.pos.y, c, o.crit ? `${d}!` : String(d), r ? 1 : .7, r ? 1 : .72, o.crit);
                h && (h.src = o.sourceId, h.amount = o.amount, h.last = o.amount, h.prio = r ? 2 : 1, o.targetId === a && o.sourceId !== a && (h.ox -= 60, h.dir = -1));
                break
            }
            case "heal": {
                const r = this.heals.get(o.targetId);
                r ? r.sum += o.amount : this.heals.set(o.targetId, {
                    sum: o.amount,
                    t: this.now
                });
                break
            }
            case "gold": {
                if (o.unitId !== a || o.amount < 1) break;
                const r = this.spawn(a, s, o.pos.x, o.pos.y, Al.gold, `+${Math.round(o.amount)}`, o.reason === "passive" ? .8 : 1, 1, !1);
                r && (r.coin = !0, r.life = 1.2, r.oy -= 26);
                break
            }
            case "levelUp": {
                if (this.hidden(s.unit(o.unitId), a)) break;
                const r = this.spawn(o.unitId, s, 0, 0, Al.gold, "", 1, 1, !1);
                // slice 8: the only canvas-baked UI string; tr() keeps it zh at
                // home and swaps "Level up Lv.N" when the locale is en. The
                // sprite cache keys on the final string, so both bake fine.
                r && (r.sprite = this.text.get(tr("升级 Lv.{1}", o.level), 17, "#ffe58a", "rgba(60,34,0,0.95)", 800), r.life = 1.5, r.oy -= 34);
                break
            }
        }
    }
    draw(t, e, s, i, a, o, r, l) {
        if (this.now += e, this.heals.size > 0)
            for (const [d, h] of this.heals) {
                if (this.now - h.t < .45) continue;
                this.heals.delete(d);
                const u = i.unit(d);
                if (h.sum >= 15 && u && (d === s.playerId || u.kind === "hero") && !this.hidden(u, s.playerId)) {
                    const m = this.spawn(d, i, u.pos.x, u.pos.y, Al.heal, `+${Math.round(h.sum)}`, d === s.playerId ? 1 : .8, 1, !1);
                    m && (m.ox -= 58, m.oy -= 14, m.dir = -1)
                }
            }
        this.stagger.size > 256 && this.stagger.clear();
        const c = this.p,
            f = Math.min(1, e * 14);
        for (const d of this.pool) d.live && (d.t += e, d.liftNow += (d.lift - d.liftNow) * f, d.t >= d.life && (d.live = !1));
        for (let d = 1; d <= 2; d++) this.drawPass(t, d, a, o, r, l, c);
        t.globalAlpha = 1
    }
    drawPass(t, e, s, i, a, o, r) {
        for (const l of this.pool) {
            if (!l.live || e === 1 != (l.prio === 1)) continue;
            const c = l.t / l.life;
            if (!s(l.wx, l.wy, l.wz, r) || r.x < -80 || r.x > i + 80 || r.y < -80 || r.y > a + 80) continue;
            const f = 1 - (1 - c) * (1 - c),
                d = r.x + (l.ox + l.dir * 16 * c) * o,
                h = r.y + (l.oy - 18 - 40 * f - l.liftNow) * o,
                u = l.crit ? 2 - 1 * Tz(Math.min(1, l.t / .26)) : 1.4 - .4 * Math.min(1, l.t / .12),
                m = l.scale * u * o,
                x = l.alpha * (c < .62 ? 1 : 1 - (c - .62) / .38);
            if (t.globalAlpha = x, l.sprite) {
                const p = l.sprite.w * m,
                    g = l.sprite.h * m;
                t.drawImage(l.sprite.canvas, d - p / 2, h - g / 2, p, g)
            } else {
                const p = this.strips[l.style];
                if (l.coin) {
                    const g = p.measure(l.text) * m;
                    this.icons.draw(t, "coin", d - g / 2 - 9 * m, h, 15 * m)
                }
                p.draw(t, l.text, d, h, m)
            }
        }
    }
    reset() {
        for (const t of this.pool) t.live = !1;
        this.stagger.clear(), this.heals.clear()
    }
}

function Az(n) {
    return n === "magic" ? Al.magic : n === "true" ? Al.true : Al.physical
}
const Rz = Lt(Yt.player.main),
    Cz = Lt(16730682),
    Lz = Lt(16762954),
    Iz = Lt(16753210),
    i2 = Lt(16725542),
    t_ = Lt(3803142),
    a2 = 6,
    Pz = 2;
class Dz {
    k;
    pointer = -1;
    lock = -1;
    warn = -1;
    towers = [];
    facing = 0;
    stamp = 0;
    enabled = !0;
    constructor(t) {
        this.k = t
    }
    drop(t) {
        this[t] >= 0 && (this.k.decals.release(this[t], .15), this[t] = -1)
    }
    update(t) {
        const e = this.k,
            s = e.decals,
            i = t.state,
            a = ++this.stamp,
            o = this.enabled && e.anchor(i.playerId) && e.a.unit && e.a.unit.alive ? e.a.unit : null;
        if (!o) {
            this.drop("pointer"), this.drop("lock"), this.drop("warn");
            for (const v of this.towers) s.release(v.slot, .15);
            this.towers.length = 0;
            return
        }
        const r = e.a.x,
            l = e.a.y,
            c = e.a.z,
            f = e.a.radius,
            d = e.a.height;
        let h = o.facing - this.facing;
        h = Math.atan2(Math.sin(h), Math.cos(h)), this.facing += h * Math.min(1, t.dt * 16), this.pointer < 0 && (this.pointer = s.hold(Xt.pointer, .2), this.facing = o.facing), s.at(this.pointer).at(r, c).y(.07).radius(f + .95).rot(this.facing).color(Rz, 1.5, .9).under(W.shadow, .35);
        let u = !1;
        if (o.targetId >= 0 && e.anchor(o.targetId) && e.a.visible) {
            const v = e.a.unit;
            v && v.team !== o.team && (this.lock < 0 && (this.lock = s.hold(Xt.lock, .1)), s.at(this.lock).at(e.a.x, e.a.z).y(.08).radius(e.a.radius + .7).color(v.team === 2 ? Lz : Cz, 1.9, .95).under(W.shadow, .4), u = !0)
        }
        u || this.drop("lock");
        let m = null,
            x = null,
            p = 1 / 0,
            g = 1 / 0;
        for (const v of i.units) {
            if (v.kind !== "tower" && v.kind !== "core" || !v.alive || v.team === o.team) continue;
            const _ = Math.hypot(v.pos.x - o.pos.x, v.pos.y - o.pos.y);
            _ >= v.stats.attackRange + a2 || (_ < p ? (x = m, g = p, m = v, p = _) : _ < g && (x = v, g = _))
        }
        let y = !1;
        for (let v = 0; v < Pz; v++) {
            const _ = v === 0 ? m : x;
            if (!_) break;
            const k = v === 0 ? p : g,
                M = _.stats.attackRange;
            let S = null;
            for (const C of this.towers) C.id === _.id && (S = C);
            S || (S = {
                id: _.id,
                slot: s.hold(Xt.range, .25),
                seen: a
            }, this.towers.push(S)), S.seen = a;
            const b = _.targetId === i.playerId,
                w = k <= M + f,
                T = $I(M + a2, M + a2 - 3, k),
                E = b || w ? i2 : Iz,
                A = b ? .8 + .2 * Math.sin(e.now * 12) : 1;
            if (s.at(S.slot).at(_.pos.x, _.pos.y).y(.08).radius(M).params(b ? .016 : w ? .013 : .011, b ? 0 : 40).color(E, b ? 2.2 : w ? 1.8 : 1.6, T * A * (w ? 1 : .9)).under(t_, b ? .5 : .3), b && e.anchor(_.id)) {
                y = !0;
                let C = e.a.x,
                    R = e.a.y + e.a.height * .82,
                    I = e.a.z;
                e.anchors.attach?.(_.id, "core", e.v) && (C = e.v.x, R = e.v.y, I = e.v.z);
                const P = e.now % .3 / .3;
                e.ribbons.line($n.warn, C, R, I, r, l + d * .5, c, i2, .3 + .7 * (1 - P) * (1 - P))
            }
        }
        for (let v = this.towers.length - 1; v >= 0; v--) this.towers[v].seen !== a && (s.release(this.towers[v].slot, .25), this.towers.splice(v, 1));
        y ? (this.warn < 0 && (this.warn = s.hold(Xt.glow, .1)), s.at(this.warn).at(r, c).y(.065).radius(f + 1.5).params(1.2).color(i2, 1.2, .55 + .35 * Math.sin(e.now * 12)).under(t_, .5)) : this.drop("warn")
    }
    reset() {
        this.pointer = -1, this.lock = -1, this.warn = -1, this.towers.length = 0
    }
    dispose() {
        this.drop("pointer"), this.drop("lock"), this.drop("warn");
        for (const t of this.towers) this.k.decals.release(t.slot, 0);
        this.towers.length = 0
    }
}
const zz = 2;

function Nz(n) {
    const t = document.createElement("canvas");
    t.style.cssText = "position:absolute;left:0;top:0;width:100%;height:100%;pointer-events:none;", n.overlayRoot.appendChild(t);
    const e = t.getContext("2d");
    if (!e) throw new Error("2D canvas 不可用");
    let s = 1,
        i = 1,
        a = 1;
    const o = new fz(1),
        r = new uz(1),
        l = new yz(o, r),
        c = new Ez(o, r, 1),
        f = {
            bars: !0,
            floaters: !0,
            marks: !0
        },
        d = n.getModule("fx")?.kit,
        h = d ? null : new l8(n),
        u = d ?? h,
        m = new Dz(u),
        x = k => m.update(k);
    u.hooks.push(x);
    const p = () => m.reset();
    u.onClear.push(p);
    const g = () => u.anchors,
        y = () => {
            i = Math.max(1, n.viewport.width), a = Math.max(1, n.viewport.height), s = Math.min(zz, Math.max(1, window.devicePixelRatio || 1));
            const k = Math.round(i * s),
                M = Math.round(a * s);
            t.width !== k && (t.width = k), t.height !== M && (t.height = M), o.setDpr(s), r.setDpr(s), c.setDpr(s)
        };
    y();
    const v = new Ke,
        _ = (k, M, S, b) => {
            const w = v.elements,
                T = w[3] * k + w[7] * M + w[11] * S + w[15];
            return T <= .05 ? !1 : (b.x = ((w[0] * k + w[4] * M + w[8] * S + w[12]) / T * .5 + .5) * i, b.y = (.5 - (w[1] * k + w[5] * M + w[9] * S + w[13]) / T * .5) * a, !0)
        };
    return {
        name: "overlay",
        update(k) {
            h && (h.begin(k), h.flush(k)), (i !== n.viewport.width || a !== n.viewport.height) && y();
            const M = n.camera;
            v.multiplyMatrices(M.projectionMatrix, M.matrixWorldInverse), e.setTransform(s, 0, 0, s, 0, 0), e.clearRect(0, 0, i, a);
            const S = Math.min(1.4, Math.max(.7, Math.min(i / 1280, a / 720)));
            f.bars && l.draw(e, k, g(), _, i, a, S), f.floaters && c.draw(e, k.dt, k.state, g(), _, i, a, S)
        },
        handleEvents(k, M) {
            f.floaters && c.handle(k, M, g(), n.frame.playerTeam)
        },
        resize: y,
        setVisible(k, M) {
            f[k] = M, k === "marks" && (m.enabled = M)
        },
        reset() {
            l.reset(), c.reset(), m.reset()
        },
        setAvoid(k) {
            if (!k) {
                l.avoid = null;
                return
            }
            const M = n.container.getBoundingClientRect();
            l.avoid = k.map(S => ({
                left: S.left - M.left,
                top: S.top - M.top,
                right: S.right - M.left,
                bottom: S.bottom - M.top
            }))
        },
        dispose() {
            const k = u.hooks.indexOf(x);
            k >= 0 && u.hooks.splice(k, 1);
            const M = u.onClear.indexOf(p);
            M >= 0 && u.onClear.splice(M, 1), m.dispose(), h?.dispose(), t.remove()
        }
    }
}
