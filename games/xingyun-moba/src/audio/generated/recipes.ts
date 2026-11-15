// GENERATED FILE — mechanical port of recipe table: ratio banks i1..pl + announce melody renderer IS/DS/yi + stingers zS + hero attacks FS (2062-3608) + casts GS + loudness map VS + note consts + fx/status/system XS + ui recipes YS + merged registry r1 + KS lookup (bundle 1155-3608, 4359-7987, 7990-7992).
// Source: recon/original/bundle.pretty.js parts 1155-3608, 4359-7988, 7990-7992
// (regenerate with: node tools/gen-audio.mjs). Minified identifiers are kept
// verbatim so the bundle text stays diffable; behavior parity is the goal.
// @ts-nocheck
import { At, It } from "../patch";
import { heroes as Se, jungleConfig as yn } from "../../data";
import { $3, Lo, Qi, Sl, en, rm, zl } from "./instruments";

export { i1 };
export { CS };
export { Tl };
export { ga };
export { pl };
export { LS };
export { ky };
export { IS };
export { PS };
export { a1 };
export { DS };
export { yi };
export { zS };
export { Sy };
export { Jd };
export { Or };
export { ja };
export { Ty };
export { Hc };
export { Ti };
export { Si };
export { Zm };
export { NS };
export { W0 };
export { Od };
export { c5 };
export { th };
export { El };
export { Fc };
export { Ey };
export { Qm };
export { Ay };
export { FS };
export { Ly };
export { ml };
export { OS };
export { o1 };
export { BS };
export { Bd };
export { Xf };
export { Iy };
export { lu };
export { p0 };
export { Uc };
export { gl };
export { d5 };
export { HS };
export { $S };
export { Jm };
export { tg };
export { eg };
export { Py };
export { Os };
export { ns };
export { Hr };
export { Hi };
export { GS };
export { VS };
export { WS };
export { Kl };
export { jS };
export { Zl };
export { Dy };
export { $r };
export { ng };
export { ko };
export { Yf };
export { er };
export { Ql };
export { cu };
export { sg };
export { qS };
export { xn };
export { zy };
export { fu };
export { XS };
export { nr };
export { YS };
export { r1 };
export { KS };

const i1 = [1, 2.31, 3.87, 5.2],
    CS = [1, 1.48, 2.36, 3.2],
    Tl = [1, 1.34, 1.87, 2.6],
    ga = [1, 1.5, 2.5, 3.76],
    pl = [1, 2.01, 3.03, 4.2],
    LS = 62;

function ky(n) {
    const t = (n % 12 + 12) % 12;
    return t === 2 || t === 4 || t === 9 || t === 11 ? n - 1 : n
}

function IS(n, t, e) {
    const s = 60 / t.bpm,
        i = LS + (e ? -5 : 0),
        a = t.mel.length;
    let o = 0;
    for (let r = 0; r < a; r++) {
        const l = t.mel[r],
            c = e ? ky(t.mel[t.noFlip ? r : a - 1 - r][1]) : l[1],
            f = It(i + c),
            d = l[0] * s,
            h = l[2] * s;
        o = Math.max(o, d + h), t.inst === "horn" ? zl(n, f, d, h, l[3]) : Qi(n, f, d, h, l[3], e ? .85 : 1), e ? Qi(n, f / 2, d, h, l[3] * .35, .8) : (t.oct && Qi(n, f * 2, d, h, l[3] * .45, 1.1), t.bells && en(n, f * 2, d, Math.max(.4, h), l[3] * .5))
    }
    for (const r of t.timp ?? []) Lo(n, It(i - 24), r * s, e ? .55 : .6);
    if (t.cym !== void 0 && (e ? n.noise({
            k: "pink",
            flt: "lowpass",
            fc: 1800,
            fc1: 300,
            t: t.cym * s,
            a: .004,
            d: 1,
            g: .35
        }) : rm(n, t.cym * s, .6, 1.4)), t.chord) {
        const [r, l, c] = t.chord, f = l.map(d => It(i + (e ? ky(d) : d)));
        $3(n, f, r * s, c * s, e ? .35 : .5), o = Math.max(o, (r + c) * s)
    }
    if (t.sparkle && !e) {
        const r = t.mel[a - 1],
            l = i + r[1] + 12;
        [0, 7, 12, 16, 19].forEach((c, f) => en(n, It(l + c), r[0] * s + .05 + f * .05, .7, .3))
    }
    if (e) {
        const r = n.filt("lowpass", 520, 1);
        n.osc({
            w: "softsaw",
            f: It(i - 12),
            a: .05,
            h: o * .6,
            d: .6,
            g: .12,
            to: r
        }), n.osc({
            w: "softsaw",
            f: It(i - 6),
            a: .05,
            h: o * .6,
            d: .6,
            g: .09,
            to: r
        })
    }
}
const PS = [{
        label: "己方",
        v: 0
    }, {
        label: "敌方",
        v: 1
    }],
    a1 = {
        bus: "ui",
        loud: -15,
        gap: .4,
        poly: 1,
        prio: 3,
        jitter: 0,
        rev: .26
    },
    DS = {
        match_start: {
            bpm: 120,
            mel: [
                [0, 0, 1, .8],
                [1, 7, 1, .85],
                [2, 12, 2.5, 1]
            ],
            oct: !0,
            timp: [0, 1, 2],
            cym: 2,
            chord: [2, [-12, 0, 7, 14], 2.5]
        },
        minions_spawn: {
            bpm: 140,
            inst: "horn",
            mel: [
                [0, 7, .5, .75],
                [.5, 7, .5, .75],
                [1, 12, 1.6, .95]
            ],
            timp: [1]
        },
        first_blood: {
            bpm: 150,
            mel: [
                [0, 0, .5, .9],
                [.5, 7, .5, .95],
                [1, 12, 2, 1]
            ],
            oct: !0,
            timp: [0, 1],
            cym: 1,
            chord: [1, [0, 7, 12, 15], 2]
        },
        double_kill: {
            bpm: 150,
            mel: [
                [0, 7, .5, .9],
                [.5, 12, 1.6, 1]
            ],
            bells: !0,
            timp: [.5]
        },
        triple_kill: {
            bpm: 150,
            mel: [
                [0, 7, .5, .9],
                [.5, 12, .5, .95],
                [1, 15, 1.6, 1]
            ],
            bells: !0,
            timp: [1],
            cym: 1
        },
        quadra_kill: {
            bpm: 150,
            mel: [
                [0, 7, .5, .9],
                [.5, 12, .5, .92],
                [1, 15, .5, .96],
                [1.5, 19, 2, 1]
            ],
            oct: !0,
            bells: !0,
            timp: [0, 1.5],
            cym: 1.5,
            chord: [1.5, [0, 7, 12, 15], 2]
        },
        penta_kill: {
            bpm: 150,
            mel: [
                [0, 7, .5, .9],
                [.5, 12, .5, .92],
                [1, 15, .5, .95],
                [1.5, 19, .5, .98],
                [2, 24, 3.2, 1]
            ],
            oct: !0,
            bells: !0,
            timp: [0, 1, 2],
            cym: 2,
            chord: [2, [0, 4, 7, 12, 16], 3.2],
            sparkle: !0
        },
        killing_spree: {
            bpm: 160,
            mel: [
                [0, 12, .5, .8],
                [.5, 12, .5, .8],
                [1, 15, 1.3, .95]
            ],
            timp: [1]
        },
        unstoppable: {
            bpm: 160,
            mel: [
                [0, 12, .5, .85],
                [.5, 12, .5, .85],
                [1, 12, .5, .9],
                [1.5, 17, 1.8, 1]
            ],
            oct: !0,
            timp: [0, 1.5],
            cym: 1.5
        },
        legendary: {
            bpm: 160,
            mel: [
                [0, 12, .5, .85],
                [.5, 15, .5, .9],
                [1, 19, .5, .93],
                [1.5, 22, .5, .96],
                [2, 24, 3, 1]
            ],
            oct: !0,
            bells: !0,
            timp: [0, .5, 1, 1.5, 2],
            cym: 2,
            chord: [2, [0, 7, 12, 16, 19], 3],
            sparkle: !0
        },
        shutdown: {
            bpm: 150,
            mel: [
                [0, 19, .5, 1],
                [.5, 12, 1.6, .95]
            ],
            timp: [.5],
            noFlip: !0
        },
        ace: {
            bpm: 120,
            mel: [
                [0, 0, .75, 1],
                [1, 0, .4, .9],
                [1.5, 3, .4, .95],
                [2, 7, 3, 1]
            ],
            oct: !0,
            timp: [0, 1, 1.5, 2],
            cym: 2,
            chord: [2, [-12, 0, 7, 12, 15], 3],
            sparkle: !0
        },
        tower_destroyed: {
            bpm: 120,
            inst: "horn",
            mel: [
                [0, 0, 1, .85],
                [1, 7, 2.2, .95]
            ],
            timp: [0, 1]
        },
        epic_slain: {
            bpm: 150,
            mel: [
                [0, 0, .5, .9],
                [.5, 5, .5, .92],
                [1, 7, .5, .95],
                [1.5, 12, 2.2, 1]
            ],
            oct: !0,
            timp: [0, 1.5],
            cym: 1.5,
            chord: [1.5, [0, 7, 12, 16], 2.2],
            sparkle: !0
        },
        super_minions: {
            bpm: 132,
            inst: "horn",
            mel: [
                [0, 0, .5, .8],
                [.5, 0, .5, .8],
                [1, 3, .5, .85],
                [1.5, 5, 1.6, .95]
            ],
            timp: [0, 1.5]
        }
    },
    yi = (n, t, e, s, i, a) => At("播报", t, (o, r) => {
        const l = i && r > .5;
        IS(o, DS[n], l), a?.(o, l)
    }, {
        ...a1,
        len: e,
        loud: s,
        variants: i ? PS : void 0
    }),
    zS = {
        ann_match_start: yi("match_start", "战斗开始", 2.8, -14, !1, n => {
            Sl(n, .5 - .11, .4), Sl(n, .5 - .055, .5)
        }),
        ann_minions_spawn: yi("minions_spawn", "小兵出击", 1.5, -19, !1),
        ann_first_blood: yi("first_blood", "首杀", 1.9, -14, !0, (n, t) => {
            t || n.ring(2600, [1, 1.48, 2.36], {
                a: .001,
                d: .5,
                g: .07
            }), n.noise({
                flt: "bandpass",
                fc: 3e3,
                fc1: 6e3,
                q: 2,
                a: .01,
                d: .1,
                g: .2
            })
        }),
        ann_double_kill: yi("double_kill", "双杀", 1.3, -16, !0),
        ann_triple_kill: yi("triple_kill", "三杀", 1.5, -15, !0),
        ann_quadra_kill: yi("quadra_kill", "四杀", 2, -14, !0),
        ann_penta_kill: yi("penta_kill", "五杀", 3, -12, !0),
        ann_killing_spree: yi("killing_spree", "连杀 3", 1.3, -17, !0),
        ann_unstoppable: yi("unstoppable", "连杀 5", 1.6, -15, !0),
        ann_legendary: yi("legendary", "连杀 7+", 2.6, -13, !0),
        ann_shutdown: yi("shutdown", "终结", 1.4, -16, !0, n => {
            n.noise({
                flt: "bandpass",
                fc: 5e3,
                fc1: 1200,
                q: 1.5,
                a: .004,
                d: .14,
                g: .4
            })
        }),
        ann_ace: yi("ace", "团灭", 3.2, -12, !0),
        ann_tower_destroyed: yi("tower_destroyed", "摧毁防御塔", 2.2, -17, !0, n => {
            n.noise({
                k: "brown",
                flt: "lowpass",
                fc: 300,
                a: .05,
                d: .9,
                g: .2
            })
        }),
        ann_epic_spawn: At("播报", "史诗野怪出现", n => {
            const t = n.filt("lowpass", 300, 1);
            n.ramp(t.frequency, [
                [0, 300],
                [.9, 2200],
                [2, 500]
            ]), [38, 50, 57, 63].forEach((e, s) => {
                n.osc({
                    w: "softsaw",
                    f: It(e),
                    det: s * 5 - 8,
                    a: .8,
                    h: .2,
                    d: .9,
                    g: .22,
                    to: t
                })
            }), Lo(n, It(38), 0, .7), Lo(n, It(38), .85, .85), n.noise({
                k: "brown",
                flt: "lowpass",
                fc: 200,
                a: .6,
                h: .3,
                d: .9,
                g: .25
            }), zl(n, It(62), .85, .9, .8), zl(n, It(63), .85, .9, .5), Qi(n, It(50), .85, .9, .9, .8), Qi(n, It(56), .85, .9, .7, .8)
        }, {
            ...a1,
            len: 2.4,
            loud: -15
        }),
        ann_epic_slain: yi("epic_slain", "史诗野怪被击杀", 2.2, -14, !0),
        ann_super_minions: yi("super_minions", "超级兵出击", 1.7, -17, !0),
        ann_victory: At("播报", "胜利(冲击音)", n => {
            Lo(n, It(38), 0, .9), Lo(n, It(45), .12, .6), rm(n, 0, .8, 2.2), [50, 57, 62, 66, 69, 74].forEach((t, e) => Qi(n, It(t), e * .007, 1.2, .8 - e * .05, 1.1)), $3(n, [It(62), It(66), It(69), It(74)], .01, 1.4, .5), [74, 78, 81, 86, 90].forEach((t, e) => en(n, It(t), .08 + e * .06, 1, .45))
        }, {
            ...a1,
            len: 2.6,
            loud: -12
        }),
        ann_defeat: At("播报", "失败(冲击音)", n => {
            Lo(n, It(38), 0, 1), Lo(n, It(33), .5, .7), n.noise({
                k: "pink",
                flt: "lowpass",
                fc: 2400,
                fc1: 200,
                a: .004,
                d: 1.8,
                g: .5
            }), [38, 45, 50, 53, 57].forEach((e, s) => Qi(n, It(e), s * .009, 1.5, .8 - s * .05, .75));
            const t = n.filt("lowpass", 900, 1);
            n.osc({
                w: "softsaw",
                f: It(69),
                f1: It(62),
                ft: 1.4,
                a: .1,
                h: .6,
                d: .9,
                g: .18,
                to: t
            }), n.osc({
                w: "softsaw",
                f: It(65),
                f1: It(57),
                ft: 1.4,
                a: .1,
                h: .6,
                d: .9,
                g: .14,
                to: t
            })
        }, {
            ...a1,
            len: 2.8,
            loud: -13
        })
    },
    Sy = [1, 1.52, 2.27, 3.05],
    Jd = [1, 2.76, 5.4];

function Or(n, t, e, s = 1, i = .42, a) {
    n.osc({
        f: 128 * s,
        f1: 56 * s,
        ft: .13,
        t,
        a: .002,
        d: i,
        g: e * .8,
        to: a
    }), n.osc({
        w: "triangle",
        f: 250 * s,
        f1: 110 * s,
        ft: .08,
        t,
        a: .002,
        d: i * .4,
        g: e * .4,
        to: a
    }), n.noise({
        k: "pink",
        flt: "lowpass",
        fc: 1500,
        fc1: 320,
        t,
        a: .001,
        d: .06,
        g: e * .35,
        to: a
    })
}

function ja(n, t, e, s, i, a) {
    n.osc({
        w: "triangle",
        f: 210,
        f1: 120,
        ft: .05,
        t: e,
        a: .001,
        d: .09,
        g: i * .55,
        to: a
    }), n.noise({
        k: "pink",
        flt: "bandpass",
        fc: 520,
        q: 1.4,
        t: e,
        a: .001,
        d: .045,
        g: i * .6,
        to: a
    });
    for (let o = 0; o < Sy.length; o++) {
        const r = t * Sy[o],
            l = i * .45 / (1 + o * .6),
            c = s / (1 + o * .4);
        n.osc({
            f: r,
            t: e,
            a: .002,
            d: c,
            g: l,
            to: a
        }), o < 2 && n.osc({
            f: r * 1.013,
            t: e,
            a: .004,
            d: c * .9,
            g: l * .6,
            to: a
        })
    }
    n.osc({
        f: t * 5.3,
        t: e,
        a: .001,
        d: Math.min(.2, s * .3),
        g: i * .12,
        to: a
    }), n.noise({
        flt: "bandpass",
        fc: Math.min(4200, t * 4.2),
        q: 3,
        t: e,
        a: .001,
        d: .03,
        g: i * .3,
        to: a
    })
}

function Ty(n, t, e, s, i = 135, a) {
    const o = n.gain(1.5, a),
        r = n.ctx.createGain();
    r.connect(n.filt("bandpass", 700, 3, o)), r.connect(n.filt("bandpass", 1150, 3.5, o)), r.connect(n.filt("bandpass", 2600, 3, n.gain(.35, o))), n.osc({
        w: "sawtooth",
        f: i * 1.18,
        f1: i * .8,
        ft: e,
        t,
        a: .02,
        h: e * .3,
        d: e * .7,
        g: s,
        vib: 60,
        vr: 31,
        vd: 0,
        to: r
    }), n.noise({
        k: "pink",
        t,
        a: .015,
        h: e * .2,
        d: e * .8,
        g: s * .5,
        to: r
    })
}

function Hc(n, t, e, s, i = .2, a) {
    n.osc({
        w: "triangle",
        f: 190,
        f1: 75,
        ft: .07,
        t: e,
        a: .001,
        d: .12,
        g: s * .35,
        to: a
    }), n.noise({
        flt: "bandpass",
        fc: 2100,
        q: .9,
        t: e,
        a: .001,
        d: .035,
        g: s * .6,
        to: a
    });
    for (let o = 0; o < Jd.length; o++) n.osc({
        f: t * Jd[o],
        t: e,
        a: .001,
        d: i / (1 + o * .5),
        g: s * .55 / (1 + o * .5),
        to: a
    });
    n.osc({
        w: "triangle",
        f: t * 1.47,
        t: e,
        a: .001,
        d: i * .5,
        g: s * .2,
        to: a
    })
}

function Ti(n, t, e, s, i, a, o, r = 1.2, l = "white", c) {
    const f = n.filt("bandpass", i, r, c);
    n.ramp(f.frequency, [
        [t, i],
        [t + e * .45, a],
        [t + e, o]
    ]), n.noise({
        k: l,
        t,
        a: e * .4,
        d: e * .6,
        g: s * 2.4,
        to: f
    })
}

function Si(n, t, e, s, i, a, o) {
    const r = n.filt("lowpass", 2e3, 1.3, o),
        l = Math.min(9e3, t * 7 + 1500);
    if (n.ramp(r.frequency, [
            [e, l],
            [e + .045, Math.max(1500, t * 3.5)],
            [e + Math.max(.1, s), Math.max(800, t * 1.6)]
        ]), a === void 0) n.osc({
        w: "string",
        f: t * 1.014,
        f1: t,
        ft: .035,
        t: e,
        a: .001,
        d: s,
        g: i * 1.5,
        to: r
    });
    else {
        const c = Math.min(.12, s * .3);
        n.osc({
            w: "string",
            f: t,
            f1: a,
            ft: c,
            t: e,
            a: .001,
            h: c * .6,
            d: s,
            g: i * 1.5,
            to: r
        })
    }
    n.osc({
        w: "string",
        f: (a ?? t) * 2.003,
        t: e + .002,
        a: .001,
        d: s * .4,
        g: i * .25,
        to: r
    }), n.noise({
        flt: "bandpass",
        fc: 3400,
        q: 1.1,
        t: e,
        a: .001,
        d: .011,
        g: i * .6,
        to: o
    }), n.osc({
        w: "triangle",
        f: 330,
        f1: 250,
        t: e,
        a: .001,
        d: .04,
        g: i * .25,
        to: o
    })
}

function Zm(n, t, e, s, i, a, o) {
    n.osc({
        w: "string",
        f: t,
        t: e,
        a: .001,
        d: s,
        g: i * 1.5,
        to: o
    }), a && n.noise({
        flt: "bandpass",
        fc: 3400,
        q: 1.1,
        t: e,
        a: .001,
        d: .008,
        g: i * .4,
        to: o
    })
}

function NS(n, t, e, s) {
    const i = n.filt("bandpass", 1250, 2.2, s);
    n.osc({
        w: "reed",
        f: 500,
        f1: 430,
        t,
        a: .015,
        h: .05,
        d: .07,
        g: e,
        to: i
    }), n.osc({
        w: "reed",
        f: 610,
        f1: 470,
        t: t + .15,
        a: .02,
        h: .08,
        d: .14,
        g: e * 1.1,
        to: i
    })
}

function W0(n, t, e, s, i, a) {
    const o = n.filt("lowpass", 3e3, .9, a);
    n.ramp(o.frequency, [
        [e, Math.min(12e3, t * 12)],
        [e + .03, Math.max(1800, t * 4)],
        [e + Math.max(.08, s), Math.max(900, t * 2)]
    ]), n.osc({
        w: "zhu",
        f: t,
        det: -6,
        t: e,
        a: .001,
        d: s,
        g: i * 1,
        to: o
    }), n.osc({
        w: "zhu",
        f: t,
        det: 7,
        t: e + .003,
        a: .001,
        d: s * .85,
        g: i * .75,
        to: o
    }), n.noise({
        flt: "bandpass",
        fc: 2600,
        q: 2,
        t: e,
        a: .001,
        d: .008,
        g: i * .5,
        to: a
    }), n.osc({
        f: 1250,
        f1: 800,
        t: e,
        a: .001,
        d: .012,
        g: i * .15,
        to: a
    })
}

function Od(n, t, e, s, i, a) {
    const o = n.filt("lowpass", 2600, 1.2, a);
    n.ramp(o.frequency, [
        [e, 2600],
        [e + s * .8, 420]
    ]), n.osc({
        w: "triangle",
        f: t * 1.16,
        f1: t,
        ft: .045,
        t: e,
        a: .001,
        d: s,
        g: i * .7,
        to: o
    }), n.osc({
        w: "softsaw",
        f: t * 2.32,
        f1: t * 2,
        ft: .045,
        t: e,
        a: .001,
        d: s * .5,
        g: i * .3,
        to: o
    }), n.noise({
        flt: "bandpass",
        fc: 1900,
        q: 1.6,
        t: e,
        a: .001,
        d: .012,
        g: i * .45,
        to: a
    })
}

function c5(n, t, e, s, i) {
    const a = n.filt("bandpass", 600, 5, i);
    n.ramp(a.frequency, [
        [t, 600],
        [t + e, 1100]
    ]);
    const o = n.gain(.5, a);
    n.lfo(o.gain, 34, .5, t, e, 52), n.osc({
        w: "sawtooth",
        f: 92,
        f1: 150,
        ft: e,
        t,
        a: e * .5,
        d: e * .5,
        g: s * 4,
        to: o
    }), n.noise({
        k: "pink",
        t,
        a: e * .5,
        d: e * .5,
        g: s * 1.6,
        to: o
    })
}

function th(n, t, e, s = 1, i) {
    n.osc({
        f: 520 * s,
        f1: 300 * s,
        t,
        a: .001,
        d: .045,
        g: e * .7,
        to: i
    }), n.osc({
        w: "triangle",
        f: 1040 * s,
        f1: 600 * s,
        t,
        a: .001,
        d: .02,
        g: e * .3,
        to: i
    }), n.noise({
        flt: "bandpass",
        fc: 1700 * s,
        q: 1.8,
        t,
        a: .001,
        d: .016,
        g: e * .5,
        to: i
    }), n.osc({
        f: 180 * s,
        f1: 120 * s,
        t,
        a: .001,
        d: .05,
        g: e * .25,
        to: i
    })
}

function El(n, t, e, s, i, a, o) {
    const r = Math.min(.03, e * .3);
    n.noise({
        flt: "bandpass",
        fc: i,
        fc1: a,
        q: 7,
        t,
        a: r,
        d: e,
        g: s,
        to: o
    }), n.osc({
        f: i * .98,
        f1: a * .98,
        t,
        a: r,
        d: e * .9,
        g: s * .07,
        to: o
    })
}

function Fc(n, t, e, s, i, a, o, r, l) {
    const c = n.drive(3, n.filt("lowpass", 3e3, .6, l)),
        f = n.filt("lowpass", o, 2.2, c);
    n.ramp(f.frequency, [
        [t, o],
        [t + e * .3, r],
        [t + e, o]
    ]), n.osc({
        w: "sawtooth",
        f: i,
        f1: a,
        ft: e,
        t,
        a: e * .12,
        h: e * .45,
        d: e * .45,
        g: s * .55,
        vib: 80,
        vr: 27,
        vd: 0,
        to: f
    }), n.osc({
        w: "sawtooth",
        f: i * 1.49,
        f1: a * 1.45,
        ft: e,
        t,
        a: e * .15,
        h: e * .4,
        d: e * .4,
        g: s * .3,
        vib: 60,
        vr: 37,
        vd: 0,
        to: f
    }), n.noise({
        k: "pink",
        flt: "bandpass",
        fc: r * .8,
        fc1: o,
        q: 1.5,
        t,
        a: e * .15,
        h: e * .35,
        d: e * .5,
        g: s * .5,
        to: l
    })
}
const Ey = [76, 79, 81, 83, 86, 83, 81, 79].map(It),
    Qm = It(88),
    Ay = It(95),
    FS = {
        atk_panyue_swing: At("英雄普攻", "樊哙·挥剑带盾", n => {
            Ti(n, 0, .22, .4, 260, 1300, 500, 1.3, "pink"), n.noise({
                k: "brown",
                flt: "lowpass",
                fc: 260,
                a: .08,
                d: .14,
                g: .5
            }), n.ring(1100, [1, 2.76], {
                t: .06,
                a: .001,
                d: .04,
                g: .05
            })
        }, {
            loud: -27,
            len: .4,
            gap: .12,
            rev: .06
        }),
        atk_panyue_hit: At("英雄普攻", "樊哙·剑盾命中", n => {
            const t = n.drive(2.5);
            n.osc({
                f: 118,
                f1: 40,
                ft: .1,
                a: .002,
                d: .28,
                g: .55,
                to: t
            }), n.osc({
                w: "triangle",
                f: 260,
                f1: 120,
                ft: .06,
                a: .001,
                d: .12,
                g: .5,
                to: t
            }), n.noise({
                flt: "highpass",
                fc: 2800,
                a: .001,
                d: .012,
                g: .3
            }), n.noise({
                flt: "bandpass",
                fc: 1300,
                q: .8,
                a: .001,
                d: .08,
                g: .6,
                to: t
            }), n.noise({
                k: "pink",
                flt: "bandpass",
                fc: 520,
                q: 1.4,
                a: .001,
                d: .05,
                g: .7
            }), n.ring(620, [1, 1.52, 2.27], {
                a: .002,
                d: .24,
                g: .3
            })
        }, {
            loud: -16,
            len: .55,
            gap: .08,
            rev: .14
        }),
        atk_chijin_swing: At("英雄普攻", "程咬金·抡斧", n => {
            Ti(n, 0, .24, .5, 300, 1500, 480, 1.2), n.osc({
                f: 92,
                f1: 70,
                a: .06,
                d: .14,
                g: .2
            })
        }, {
            loud: -27,
            len: .35,
            gap: .1,
            rev: .06
        }),
        atk_chijin_hit: At("英雄普攻", "程咬金·斧劈命中", n => {
            const t = n.drive(2);
            n.osc({
                w: "triangle",
                f: 170,
                f1: 60,
                a: .002,
                d: .14,
                g: .4,
                to: t
            }), n.noise({
                flt: "bandpass",
                fc: 1800,
                q: .9,
                a: .001,
                d: .05,
                g: .6,
                to: t
            }), Hc(n, 430, 0, .9, .22), n.noise({
                flt: "highpass",
                fc: 4500,
                a: .001,
                d: .01,
                g: .3
            }), n.noise({
                k: "pink",
                flt: "bandpass",
                fc: 1e3,
                fc1: 450,
                q: .8,
                a: .01,
                d: .14,
                g: .25
            })
        }, {
            loud: -17,
            len: .45,
            gap: .07
        }),
        atk_xingli_charge: At("英雄普攻", "王昭君·按弦", n => {
            n.noise({
                flt: "bandpass",
                fc: 2600,
                fc1: 3800,
                q: 3,
                a: .04,
                d: .08,
                g: .3
            }), n.osc({
                w: "string",
                f: Qm,
                a: .03,
                d: .1,
                g: .2
            })
        }, {
            loud: -30,
            len: .3,
            gap: .12,
            jitter: 0
        }),
        atk_xingli_launch: At("英雄普攻", "王昭君·扫弦出手", (n, t) => {
            const e = Ey[Math.max(0, Math.round(t)) % Ey.length];
            Si(n, e, 0, .28, 1), n.noise({
                flt: "bandpass",
                fc: 2200,
                fc1: 4200,
                q: 2,
                a: .01,
                d: .1,
                g: .18
            }), n.osc({
                f: 300,
                f1: 170,
                a: .002,
                d: .06,
                g: .2
            })
        }, {
            loud: -21,
            len: .4,
            gap: .07,
            rev: .18,
            jitter: 0,
            variants: [{
                label: "乐句第 1 音",
                v: 0
            }, {
                label: "乐句第 5 音",
                v: 4
            }]
        }),
        atk_xingli_hit: At("英雄普攻", "王昭君·音波命中", n => {
            n.osc({
                w: "string",
                f: Qm,
                a: .001,
                d: .3,
                g: .8
            }), n.osc({
                f: Ay,
                t: .01,
                a: .001,
                d: .22,
                g: .14
            }), n.noise({
                flt: "bandpass",
                fc: 4200,
                q: 1,
                a: .001,
                d: .05,
                g: .4
            }), n.osc({
                f: 240,
                f1: 130,
                a: .002,
                d: .08,
                g: .3
            })
        }, {
            loud: -18,
            len: .5,
            gap: .07,
            rev: .22,
            jitter: 0
        }),
        atk_fengling_draw: At("英雄普攻", "李广·引弓", n => {
            c5(n, 0, .14, .6)
        }, {
            loud: -31,
            len: .3,
            gap: .12,
            rev: .05
        }),
        atk_fengling_launch: At("英雄普攻", "李广·放箭", n => {
            Od(n, 196, 0, .2, 1), El(n, .008, .16, .5, 3600, 2e3), n.noise({
                flt: "highpass",
                fc: 2500,
                a: .001,
                d: .008,
                g: .3
            })
        }, {
            loud: -20,
            len: .4,
            gap: .07,
            rev: .1
        }),
        atk_fengling_hit: At("英雄普攻", "李广·箭矢命中", n => {
            const t = n.drive(2);
            th(n, 0, 1.1, 1, t), n.noise({
                k: "pink",
                flt: "lowpass",
                fc: 700,
                a: .003,
                d: .07,
                g: .3,
                to: t
            }), n.osc({
                w: "triangle",
                f: 188,
                a: .004,
                d: .14,
                g: .16,
                vib: 90,
                vr: 38,
                vd: 0
            })
        }, {
            loud: -18,
            len: .3,
            gap: .07
        }),
        atk_yeque_swing: At("英雄普攻", "荆轲·匕首划刺", n => {
            n.noise({
                flt: "bandpass",
                fc: 1500,
                fc1: 4200,
                fct: .05,
                q: 4,
                a: .015,
                d: .045,
                g: .8
            }), n.noise({
                flt: "bandpass",
                fc: 1800,
                fc1: 4800,
                fct: .05,
                q: 4,
                t: .07,
                a: .015,
                d: .045,
                g: .65
            }), n.noise({
                k: "pink",
                flt: "bandpass",
                fc: 500,
                q: 1.5,
                a: .02,
                d: .1,
                g: .12
            })
        }, {
            loud: -27,
            len: .3,
            gap: .1,
            rev: .06
        }),
        atk_yeque_hit: At("英雄普攻", "荆轲·匕首命中", n => {
            const t = n.drive(2);
            n.noise({
                flt: "highpass",
                fc: 3600,
                a: .001,
                d: .02,
                g: .5
            }), n.ring(3100, Tl, {
                a: .001,
                d: .15,
                g: .14
            }), n.osc({
                w: "triangle",
                f: 280,
                f1: 100,
                a: .001,
                d: .065,
                g: .4,
                to: t
            }), n.noise({
                flt: "bandpass",
                fc: 3200,
                q: 2,
                a: .001,
                d: .04,
                g: .4,
                to: t
            }), n.noise({
                k: "pink",
                flt: "bandpass",
                fc: 700,
                q: 1,
                a: .008,
                d: .12,
                g: .18
            })
        }, {
            loud: -17,
            len: .35,
            gap: .06
        }),
        minion_swing: At("小兵与野怪", "小兵·挥击", n => {
            n.noise({
                flt: "bandpass",
                fc: 900,
                fc1: 2200,
                q: 2,
                a: .03,
                d: .06,
                g: .5
            })
        }, {
            loud: -34,
            len: .2,
            gap: .16,
            poly: 2,
            prio: 0,
            rev: .04,
            jitter: .08
        }),
        minion_melee_hit: At("小兵与野怪", "近战兵·命中", n => {
            n.ring(880, [1, 2.4, 3.9], {
                a: .001,
                d: .07,
                g: .14
            }), n.noise({
                flt: "bandpass",
                fc: 2200,
                q: 1.2,
                a: .001,
                d: .03,
                g: .4
            }), n.osc({
                f: 180,
                f1: 105,
                a: .001,
                d: .055,
                g: .4
            })
        }, {
            loud: -26,
            len: .2,
            gap: .11,
            poly: 3,
            prio: 0,
            jitter: .1,
            rev: .06
        }),
        minion_ranged_launch: At("小兵与野怪", "远程兵·能量弹出手", n => {
            n.osc({
                f: 1150,
                f1: 500,
                a: .002,
                d: .09,
                g: .4
            }), n.osc({
                w: "triangle",
                f: 2300,
                f1: 1e3,
                a: .002,
                d: .06,
                g: .12
            }), n.noise({
                flt: "highpass",
                fc: 5e3,
                a: .001,
                d: .02,
                g: .1
            })
        }, {
            loud: -29,
            len: .2,
            gap: .12,
            poly: 2,
            prio: 0,
            jitter: .08,
            rev: .08
        }),
        minion_ranged_hit: At("小兵与野怪", "远程兵·能量弹命中", n => {
            n.noise({
                flt: "bandpass",
                fc: 3e3,
                q: 2,
                a: .001,
                d: .04,
                g: .5
            }), n.osc({
                f: 520,
                f1: 300,
                a: .001,
                d: .05,
                g: .3
            })
        }, {
            loud: -28,
            len: .2,
            gap: .11,
            poly: 2,
            prio: 0,
            jitter: .1,
            rev: .08
        }),
        minion_siege_launch: At("小兵与野怪", "攻城兵·开炮", n => {
            n.osc({
                f: 165,
                f1: 50,
                a: .002,
                d: .22,
                g: .7
            }), n.osc({
                w: "triangle",
                f: 330,
                f1: 110,
                a: .001,
                d: .1,
                g: .4
            }), n.noise({
                k: "pink",
                flt: "bandpass",
                fc: 600,
                q: .7,
                a: .002,
                d: .13,
                g: .5
            }), n.noise({
                flt: "highpass",
                fc: 2e3,
                a: .001,
                d: .03,
                g: .25
            })
        }, {
            loud: -22,
            len: .4,
            gap: .15,
            poly: 2,
            rev: .12
        }),
        minion_siege_hit: At("小兵与野怪", "攻城兵·炮弹爆炸", n => {
            n.noise({
                k: "pink",
                flt: "lowpass",
                fc: 2200,
                fc1: 300,
                a: .002,
                d: .32,
                g: .8
            }), n.osc({
                f: 92,
                f1: 40,
                a: .002,
                d: .26,
                g: .6
            }), n.noise({
                flt: "bandpass",
                fc: 1800,
                q: .7,
                a: .001,
                d: .05,
                g: .6
            })
        }, {
            loud: -20,
            len: .5,
            gap: .15,
            poly: 2,
            rev: .16
        }),
        super_hit: At("小兵与野怪", "超级兵·重击", n => {
            n.ring(520, i1, {
                a: .001,
                d: .16,
                g: .14
            }), n.noise({
                flt: "bandpass",
                fc: 1600,
                q: 1,
                a: .001,
                d: .05,
                g: .5
            }), n.osc({
                f: 140,
                f1: 60,
                a: .001,
                d: .14,
                g: .8
            })
        }, {
            loud: -21,
            len: .35,
            gap: .12,
            poly: 2,
            jitter: .06
        }),
        monster_swing: At("小兵与野怪", "野怪·出手", (n, t) => {
            t < .5 ? n.sub(.41, e => {
                Fc(e, 0, .16, .6, 150, 105, 500, 1300), e.noise({
                    flt: "bandpass",
                    fc: 900,
                    fc1: 2400,
                    q: 2,
                    t: .03,
                    a: .03,
                    d: .07,
                    g: .5
                })
            }) : t < 1.5 ? n.sub(1, e => {
                Ti(e, 0, .2, .4, 500, 2200, 900, 1.2), e.noise({
                    k: "pink",
                    flt: "bandpass",
                    fc: 420,
                    q: 1.5,
                    a: .02,
                    d: .09,
                    g: .5
                }), e.ring(3300, ga, {
                    t: .05,
                    a: .001,
                    d: .12,
                    g: .06
                })
            }) : t < 2.5 ? n.sub(.52, e => {
                Fc(e, 0, .24, .7, 92, 66, 380, 1e3), Ti(e, .02, .2, .3, 200, 900, 400, 1, "pink")
            }) : t < 3.5 ? n.sub(.36, e => {
                e.noise({
                    flt: "bandpass",
                    fc: 1200,
                    fc1: 3200,
                    q: 2.5,
                    a: .1,
                    d: .1,
                    g: .7
                }), Fc(e, 0, .26, .6, 70, 52, 300, 800)
            }) : n.sub(.77, e => {
                Ti(e, 0, .3, .5, 110, 520, 200, .9, "brown"), e.osc({
                    w: "softsaw",
                    f: 55,
                    f1: 82,
                    a: .12,
                    d: .16,
                    g: .3,
                    to: e.filt("lowpass", 300, 1)
                }), e.ring(310, i1, {
                    t: .02,
                    a: .02,
                    d: .2,
                    g: .06
                })
            })
        }, {
            loud: -27,
            len: .4,
            gap: .14,
            poly: 2,
            jitter: .08,
            variants: [{
                label: "苔背獾",
                v: 0
            }, {
                label: "霜晶巨鹿",
                v: 1
            }, {
                label: "炽焰巨熊",
                v: 2
            }, {
                label: "河道巨龙",
                v: 3
            }, {
                label: "星陨巨灵",
                v: 4
            }]
        }),
        monster_hit: At("小兵与野怪", "野怪·命中", (n, t) => {
            t < .5 ? n.sub(.7, e => {
                e.noise({
                    flt: "bandpass",
                    fc: 1600,
                    q: 1,
                    a: .001,
                    d: .06,
                    g: .6
                }), e.noise({
                    flt: "bandpass",
                    fc: 2600,
                    q: 2,
                    t: .02,
                    a: .001,
                    d: .04,
                    g: .4
                }), e.osc({
                    f: 145,
                    f1: 60,
                    a: .002,
                    d: .12,
                    g: .5
                })
            }) : t < 1.5 ? n.sub(1, e => {
                e.osc({
                    f: 150,
                    f1: 60,
                    a: .002,
                    d: .14,
                    g: .45
                }), e.noise({
                    flt: "bandpass",
                    fc: 2400,
                    q: 1.2,
                    a: .001,
                    d: .04,
                    g: .6
                }), e.scatter(4, .01, .14, s => e.ring(e.rr(2600, 5200), ga, {
                    t: s,
                    a: .001,
                    d: e.rr(.05, .12),
                    g: .07
                }))
            }) : n.sub(.44, e => {
                const s = e.drive(2);
                e.osc({
                    f: 120,
                    f1: 44,
                    a: .002,
                    d: .2,
                    g: .55,
                    to: s
                }), e.noise({
                    k: "pink",
                    flt: "lowpass",
                    fc: 1500,
                    fc1: 300,
                    a: .002,
                    d: .14,
                    g: .6,
                    to: s
                }), e.noise({
                    flt: "bandpass",
                    fc: 1400,
                    q: .8,
                    a: .001,
                    d: .06,
                    g: .7
                }), e.scatter(4, .02, .16, i => e.noise({
                    flt: "highpass",
                    fc: e.rr(3e3, 6e3),
                    t: i,
                    a: .001,
                    d: .012,
                    g: .2
                }))
            })
        }, {
            loud: -21,
            len: .35,
            gap: .1,
            poly: 2,
            jitter: .08,
            variants: [{
                label: "苔背獾",
                v: 0
            }, {
                label: "霜晶巨鹿",
                v: 1
            }, {
                label: "炽焰巨熊",
                v: 2
            }]
        }),
        monster_spit_launch: At("小兵与野怪", "荧翅蛾·抖出磷粉", n => {
            const t = n.gain(.6);
            n.lfo(t.gain, 28, .4, 0, .2), n.noise({
                flt: "bandpass",
                fc: 700,
                fc1: 1500,
                q: 1.5,
                a: .02,
                d: .12,
                g: .8,
                to: t
            }), n.noise({
                flt: "bandpass",
                fc: 2600,
                fc1: 4200,
                q: 2,
                t: .03,
                a: .01,
                d: .06,
                g: .35
            }), n.osc({
                f: 1700,
                f1: 2300,
                t: .03,
                a: .005,
                d: .07,
                g: .06
            })
        }, {
            loud: -26,
            len: .25,
            gap: .12,
            poly: 2,
            jitter: .08
        }),
        monster_spit_hit: At("小兵与野怪", "荧翅蛾·磷粉命中", n => {
            n.noise({
                k: "pink",
                flt: "lowpass",
                fc: 2600,
                fc1: 500,
                a: .001,
                d: .11,
                g: .7
            }), n.osc({
                f: 300,
                f1: 130,
                a: .001,
                d: .07,
                g: .35
            }), n.osc({
                f: 2400,
                t: .01,
                a: .001,
                d: .05,
                g: .06
            }), n.osc({
                f: 3200,
                t: .04,
                a: .001,
                d: .05,
                g: .05
            })
        }, {
            loud: -24,
            len: .25,
            gap: .1,
            poly: 2,
            jitter: .08
        }),
        epic_hit: At("小兵与野怪", "史诗野怪·重击", (n, t) => {
            t < .5 ? n.sub(1, e => {
                const s = e.drive(2.5, e.gain(.55));
                e.osc({
                    f: 80,
                    f1: 30,
                    a: .003,
                    d: .5,
                    g: .8,
                    to: s
                }), e.osc({
                    w: "triangle",
                    f: 230,
                    f1: 70,
                    a: .002,
                    d: .18,
                    g: .5,
                    to: s
                }), e.noise({
                    flt: "bandpass",
                    fc: 2200,
                    q: 1.2,
                    a: .001,
                    d: .03,
                    g: .9
                }), e.noise({
                    k: "pink",
                    flt: "bandpass",
                    fc: 900,
                    q: .8,
                    a: .002,
                    d: .14,
                    g: 1
                }), e.noise({
                    k: "pink",
                    flt: "lowpass",
                    fc: 1500,
                    fc1: 220,
                    a: .003,
                    d: .36,
                    g: .6,
                    to: s
                }), e.noise({
                    flt: "bandpass",
                    fc: 3e3,
                    fc1: 1500,
                    q: .9,
                    t: .03,
                    a: .02,
                    d: .3,
                    g: .35
                })
            }) : n.sub(.85, e => {
                const s = e.drive(2.5, e.gain(.55));
                e.osc({
                    f: 66,
                    f1: 26,
                    a: .003,
                    d: .6,
                    g: .8,
                    to: s
                }), e.osc({
                    w: "triangle",
                    f: 200,
                    f1: 60,
                    a: .002,
                    d: .22,
                    g: .5,
                    to: s
                }), e.noise({
                    k: "pink",
                    flt: "lowpass",
                    fc: 1300,
                    fc1: 180,
                    a: .003,
                    d: .45,
                    g: .7,
                    to: s
                }), e.noise({
                    flt: "bandpass",
                    fc: 1200,
                    q: .7,
                    a: .001,
                    d: .07,
                    g: .8
                }), e.noise({
                    k: "pink",
                    flt: "bandpass",
                    fc: 700,
                    q: .8,
                    a: .002,
                    d: .16,
                    g: 1
                }), e.ring(330, i1, {
                    a: .002,
                    d: .4,
                    g: .25
                }), e.scatter(4, .06, .3, i => e.noise({
                    flt: "bandpass",
                    fc: e.rr(350, 1100),
                    q: 2,
                    t: i,
                    a: .001,
                    d: e.rr(.04, .09),
                    g: e.rr(.2, .35)
                }))
            })
        }, {
            loud: -15,
            len: .8,
            gap: .15,
            poly: 2,
            rev: .22,
            variants: [{
                label: "河道巨龙",
                v: 0
            }, {
                label: "星陨巨灵",
                v: 1
            }]
        }),
        monster_spawn: At("小兵与野怪", "野怪·刷新", (n, t) => {
            t < .5 ? n.sub(.89, e => {
                e.scatter(5, 0, .4, s => e.noise({
                    k: "pink",
                    flt: "bandpass",
                    fc: e.rr(500, 1300),
                    q: 1.5,
                    t: s,
                    a: .004,
                    d: e.rr(.04, .08),
                    g: e.rr(.3, .6)
                })), [.5, .66].forEach(s => e.noise({
                    flt: "bandpass",
                    fc: 1700,
                    q: 3,
                    t: s,
                    a: .02,
                    d: .05,
                    g: .3
                })), Fc(e, .78, .18, .4, 170, 120, 500, 1200)
            }) : t < 1.5 ? n.sub(1, e => {
                e.scatter(8, 0, .5, i => e.ring(e.rr(2400, 5600), ga, {
                    t: i,
                    a: .001,
                    d: e.rr(.05, .14),
                    g: .06
                })), e.noise({
                    flt: "highpass",
                    fc: 5e3,
                    a: .3,
                    d: .4,
                    g: .05
                });
                const s = e.filt("bandpass", 900, 2.5);
                e.osc({
                    w: "reed",
                    f: 233,
                    f1: 349,
                    ft: .35,
                    t: .5,
                    a: .1,
                    h: .3,
                    d: .35,
                    g: .5,
                    vib: 25,
                    vr: 6,
                    vd: .2,
                    to: s
                }), e.osc({
                    w: "softsaw",
                    f: 233,
                    f1: 349,
                    ft: .35,
                    t: .5,
                    a: .12,
                    h: .28,
                    d: .3,
                    g: .2,
                    to: s
                })
            }) : t < 2.5 ? n.sub(.55, e => {
                e.scatter(6, 0, .45, s => e.noise({
                    flt: "bandpass",
                    fc: e.rr(300, 1e3),
                    q: 2,
                    t: s,
                    a: .001,
                    d: e.rr(.05, .1),
                    g: e.rr(.3, .5)
                })), e.noise({
                    k: "brown",
                    flt: "lowpass",
                    fc: 260,
                    a: .2,
                    d: .4,
                    g: .6
                }), Fc(e, .5, .6, .9, 105, 70, 350, 1300)
            }) : n.sub(.64, e => {
                const s = e.gain(.6);
                e.lfo(s.gain, 9, .4, 0, .9, 14), e.noise({
                    flt: "bandpass",
                    fc: 900,
                    fc1: 1600,
                    q: 1.5,
                    a: .5,
                    d: .3,
                    g: .7,
                    to: s
                }), [.3, .5, .66].forEach((i, a) => e.osc({
                    f: 2100 + a * 350,
                    t: i,
                    a: .004,
                    d: .1,
                    g: .05
                }))
            })
        }, {
            loud: -25,
            len: 1.2,
            gap: .3,
            poly: 2,
            prio: 0,
            jitter: .04,
            rev: .2,
            range: 22,
            variants: [{
                label: "苔背獾",
                v: 0
            }, {
                label: "霜晶巨鹿",
                v: 1
            }, {
                label: "炽焰巨熊",
                v: 2
            }, {
                label: "荧翅蛾",
                v: 5
            }]
        }),
        tower_charge: At("防御塔", "防御塔·核心蓄光", n => {
            const t = n.filt("lowpass", 900, 1);
            n.osc({
                w: "softsaw",
                f: 110,
                f1: 220,
                a: .24,
                d: .08,
                g: .5,
                to: t
            }), n.osc({
                f: 660,
                f1: 990,
                a: .24,
                d: .06,
                g: .15
            }), n.noise({
                flt: "bandpass",
                fc: 1500,
                fc1: 4e3,
                q: 3,
                a: .24,
                d: .05,
                g: .1
            })
        }, {
            loud: -29,
            len: .4,
            gap: .2,
            poly: 2,
            rev: .1
        }),
        tower_launch: At("防御塔", "防御塔·光弹出膛", n => {
            n.fm({
                f: 520,
                f1: 180,
                ft: .25,
                ratio: 1.5,
                idx: 4,
                idx1: .5,
                a: .002,
                d: .3,
                g: .6
            }), n.noise({
                flt: "bandpass",
                fc: 1200,
                fc1: 400,
                q: 1.2,
                a: .002,
                d: .2,
                g: .4
            }), n.osc({
                f: 82,
                a: .002,
                d: .16,
                g: .5
            }), n.ring(1760, ga, {
                a: .002,
                d: .26,
                g: .06
            })
        }, {
            loud: -20,
            len: .5,
            gap: .12,
            poly: 3,
            rev: .18
        }),
        tower_hit: At("防御塔", "防御塔·光弹命中", n => {
            n.noise({
                k: "pink",
                flt: "lowpass",
                fc: 3e3,
                fc1: 300,
                a: .001,
                d: .2,
                g: .8
            }), n.osc({
                f: 150,
                f1: 50,
                a: .002,
                d: .2,
                g: .5
            }), n.fm({
                f: 660,
                f1: 220,
                ratio: 1.5,
                idx: 3,
                idx1: .3,
                a: .002,
                d: .14,
                g: .3
            }), n.ring(880, ga, {
                a: .001,
                d: .2,
                g: .16
            }), n.noise({
                flt: "highpass",
                fc: 3500,
                a: .001,
                d: .012,
                g: .4
            })
        }, {
            loud: -19,
            len: .45,
            gap: .1,
            poly: 3,
            group: "towerhit",
            rev: .18
        }),
        tower_hit_player: At("防御塔", "防御塔·命中玩家(加重)", n => {
            const t = n.drive(3);
            n.osc({
                f: 64,
                f1: 30,
                a: .003,
                d: .42,
                g: .8,
                to: t
            }), n.noise({
                k: "pink",
                flt: "lowpass",
                fc: 3200,
                fc1: 250,
                a: .001,
                d: .26,
                g: .9,
                to: t
            }), n.osc({
                w: "triangle",
                f: 200,
                f1: 60,
                a: .002,
                d: .2,
                g: .5
            }), n.fm({
                f: 660,
                f1: 180,
                ratio: 1.5,
                idx: 4,
                idx1: .3,
                a: .002,
                d: .2,
                g: .4
            }), n.ring(880, ga, {
                a: .001,
                d: .3,
                g: .16
            });
            const e = n.filt("lowpass", 1800, 1);
            n.osc({
                w: "softsq",
                f: 740,
                a: .003,
                d: .14,
                g: .22,
                to: e
            }), n.osc({
                w: "softsq",
                f: 698,
                a: .003,
                d: .16,
                g: .22,
                to: e
            })
        }, {
            loud: -14,
            len: .7,
            gap: .12,
            poly: 2,
            prio: 3,
            group: "towerhit",
            rev: .2
        }),
        fx_hit_physical: At("通用命中", "物理命中火花", n => {
            n.noise({
                flt: "highpass",
                fc: 3500,
                a: .001,
                d: .03,
                g: .5
            }), n.ring(2600, [1, 1.5], {
                a: .001,
                d: .05,
                g: .07
            }), n.osc({
                f: 220,
                f1: 120,
                a: .001,
                d: .04,
                g: .35
            })
        }, {
            loud: -27,
            len: .2,
            gap: .09,
            poly: 3,
            prio: 0,
            jitter: .1,
            rev: .06
        }),
        fx_hit_magic: At("通用命中", "法术命中星屑", n => {
            n.fm({
                f: 1900,
                ratio: 2.7,
                idx: 1.5,
                idx1: .1,
                a: .001,
                d: .14,
                g: .3
            }), n.noise({
                flt: "bandpass",
                fc: 6e3,
                q: 1.5,
                a: .001,
                d: .06,
                g: .3
            }), n.osc({
                f: 400,
                f1: 250,
                a: .001,
                d: .05,
                g: .25
            })
        }, {
            loud: -27,
            len: .25,
            gap: .09,
            poly: 3,
            prio: 0,
            jitter: .1,
            rev: .14
        }),
        fx_hit_crit: At("通用命中", "暴击重击", n => {
            const t = n.drive(3);
            n.osc({
                w: "triangle",
                f: 200,
                f1: 60,
                a: .002,
                d: .2,
                g: .6,
                to: t
            }), n.noise({
                flt: "bandpass",
                fc: 2e3,
                q: .7,
                a: .001,
                d: .07,
                g: .8,
                to: t
            }), n.noise({
                flt: "bandpass",
                fc: 5200,
                q: 2,
                a: .002,
                d: .1,
                g: .3
            }), n.ring(1800, CS, {
                a: .001,
                d: .32,
                g: .22
            }), n.osc({
                f: 1200,
                f1: 3200,
                a: .004,
                d: .09,
                g: .16
            })
        }, {
            loud: -16,
            len: .5,
            gap: .09,
            poly: 2,
            prio: 2,
            rev: .2
        }),
        fx_hit_tower: At("通用命中", "塔弹命中碎光", n => {
            n.noise({
                flt: "bandpass",
                fc: 2500,
                q: 1,
                a: .001,
                d: .05,
                g: .6
            }), n.ring(1320, ga, {
                a: .001,
                d: .16,
                g: .1
            }), n.osc({
                f: 170,
                f1: 70,
                a: .002,
                d: .12,
                g: .6
            })
        }, {
            loud: -23,
            len: .35,
            gap: .1,
            poly: 2,
            group: "towerhit",
            rev: .16
        }),
        xingli_s1_fly: At("技能弹道", "一弦穿云·飞行", n => {
            const t = n.filt("lowpass", 4200, 1);
            n.osc({
                w: "string",
                f: It(76),
                a: .03,
                d: .42,
                g: .7,
                vib: 35,
                vr: 13,
                vd: 0,
                to: t
            }), n.osc({
                w: "string",
                f: It(83),
                a: .04,
                d: .36,
                g: .35,
                vib: 35,
                vr: 13,
                vd: 0,
                to: t
            }), n.noise({
                flt: "bandpass",
                fc: 1400,
                fc1: 3600,
                q: 2,
                a: .04,
                d: .42,
                g: .4
            })
        }, {
            loud: -26,
            len: .6,
            gap: .1,
            poly: 2,
            rev: .2,
            jitter: 0
        }),
        xingli_s1_hit: At("技能弹道", "一弦穿云·贯穿命中", n => {
            Si(n, Qm, 0, .36, .9), Si(n, Ay, .02, .3, .5), n.noise({
                flt: "bandpass",
                fc: 4e3,
                q: .8,
                a: .001,
                d: .08,
                g: .5
            }), n.osc({
                f: 210,
                f1: 80,
                a: .002,
                d: .14,
                g: .45
            })
        }, {
            loud: -17,
            len: .6,
            gap: .07,
            rev: .24,
            jitter: 0
        }),
        fengling_s1_fly: At("技能弹道", "白羽没石·破空", n => {
            El(n, 0, .42, .9, 3e3, 1900), n.noise({
                k: "pink",
                flt: "bandpass",
                fc: 700,
                q: .8,
                a: .03,
                d: .3,
                g: .3
            })
        }, {
            loud: -26,
            len: .55,
            gap: .1,
            poly: 2,
            rev: .12
        }),
        fengling_s1_hit: At("技能弹道", "白羽没石·命中", (n, t) => {
            const e = n.drive(2, n.gain(.7));
            th(n, 0, 1.1, .85, e), n.osc({
                f: 230,
                f1: 110,
                a: .001,
                d: .1,
                g: .3,
                to: e
            }), n.osc({
                w: "triangle",
                f: 430,
                f1: 300,
                a: .001,
                d: .12,
                g: .5
            }), n.osc({
                w: "triangle",
                f: 172,
                a: .004,
                d: .18,
                g: .2,
                vib: 90,
                vr: 38,
                vd: 0
            }), t > .5 && (n.noise({
                flt: "highpass",
                fc: 1800,
                t: .004,
                a: .001,
                d: .02,
                g: .6
            }), n.noise({
                flt: "bandpass",
                fc: 950,
                q: 1.2,
                t: .008,
                a: .001,
                d: .05,
                g: .55
            }), n.scatter(5, .03, .22, s => n.noise({
                flt: "bandpass",
                fc: n.rr(1400, 3600),
                q: 3,
                t: s,
                a: .001,
                d: n.rr(.012, .03),
                g: n.rr(.2, .4)
            })))
        }, {
            loud: -17,
            len: .45,
            gap: .07,
            rev: .16,
            variants: [{
                label: "钉入",
                v: 0
            }, {
                label: "命中英雄(石裂)",
                v: 1
            }]
        }),
        yeque_s2_fly: At("技能弹道", "引匕一掷·飞行", n => {
            El(n, 0, .36, .7, 3600, 3e3), n.osc({
                f: 5200,
                a: .02,
                d: .3,
                g: .02
            })
        }, {
            loud: -27,
            len: .5,
            gap: .1,
            poly: 2,
            rev: .1
        }),
        yeque_s2_hit: At("技能弹道", "引匕一掷·命中", n => {
            n.ring(3300, Tl, {
                a: .001,
                d: .22,
                g: .22
            }), n.noise({
                flt: "highpass",
                fc: 4500,
                a: .001,
                d: .01,
                g: .5
            });
            const t = n.drive(2);
            n.osc({
                w: "triangle",
                f: 250,
                f1: 95,
                a: .001,
                d: .08,
                g: .4,
                to: t
            }), n.noise({
                k: "pink",
                flt: "bandpass",
                fc: 700,
                q: .8,
                a: .005,
                d: .1,
                g: .2
            })
        }, {
            loud: -18,
            len: .4,
            gap: .06,
            rev: .14
        }),
        proj_fizzle: At("技能弹道", "弹道落空", (n, t) => {
            t > .5 ? n.sub(.85, e => {
                th(e, 0, .8, 1.2), e.ring(2900, Tl, {
                    t: .004,
                    a: .001,
                    d: .12,
                    g: .07
                })
            }) : n.sub(1, e => {
                e.noise({
                    flt: "highpass",
                    fc: 3e3,
                    a: .01,
                    d: .12,
                    g: .4
                }), e.osc({
                    f: 900,
                    f1: 500,
                    a: .005,
                    d: .1,
                    g: .2
                })
            })
        }, {
            loud: -33,
            len: .25,
            gap: .1,
            poly: 2,
            prio: 0,
            rev: .14,
            variants: [{
                label: "消散",
                v: 0
            }, {
                label: "匕首钉地",
                v: 1
            }]
        })
    };

const Ly = It(57),
    ml = It(62),
    OS = It(64),
    o1 = It(69),
    BS = It(71),
    Bd = It(74),
    Xf = It(76),
    Iy = It(79),
    lu = It(81),
    p0 = It(83),
    Uc = It(86),
    gl = It(88),
    d5 = It(91),
    HS = It(95),
    $S = [ml, o1, Bd];

function Jm(n, t) {
    for (let e = 0; e < t; e++) Hc(n, $S[e], e * .105, .8 + e * .1, e === t - 1 ? .32 : .2)
}
const tg = [p0, Uc, gl, d5],
    eg = Se.chijin.skills.ult.values.tick,
    Py = typeof eg == "number" && eg > .05 ? eg : .3,
    Os = {
        loud: -21,
        len: .5,
        gap: .1,
        poly: 2,
        prio: 2,
        jitter: .01,
        rev: .16
    },
    ns = {
        loud: -16,
        len: .7,
        gap: .08,
        poly: 3,
        prio: 2,
        rev: .18
    },
    Hr = {
        loud: -24,
        gap: .2,
        poly: 2,
        prio: 1,
        jitter: .02,
        rev: .16
    },
    Hi = {
        jitter: 0
    },
    GS = {
        cast_panyue_s1: At("技能施放", "樊哙·侧盾闯帐", n => {
            Or(n, 0, .6, 1.15), ja(n, ml, .005, .26, .9), ja(n, o1, .1, .36, 1)
        }, Os),
        cast_panyue_s2: At("技能施放", "樊哙·拥盾怒目", n => {
            Or(n, 0, .55, 1.1), ja(n, ml, .005, .24, .8), Or(n, .12, .6, .82, .5), ja(n, Ly, .125, .5, 1)
        }, Os),
        cast_panyue_ult: At("技能施放", "樊哙·跃盾砸阵", n => {
            Or(n, 0, .5, .9, .3), Or(n, .09, .55, 1.1, .3), Or(n, .18, .65, 1.35, .5), ja(n, Ly, .005, .2, .5), ja(n, ml, .185, .6, 1.1), n.noise({
                k: "brown",
                flt: "lowpass",
                fc: 260,
                a: .3,
                d: .3,
                g: .5
            })
        }, {
            ...Os,
            len: .9,
            loud: -18
        }),
        cast_chijin_s1: At("技能施放", "程咬金·拦腰一斧(一声)", n => {
            Jm(n, 1), Ti(n, 0, .14, .25, 600, 2200, 900)
        }, Os),
        cast_chijin_s2: At("技能施放", "程咬金·半路杀出(两声)", n => {
            Jm(n, 2)
        }, Os),
        cast_chijin_ult: At("技能施放", "程咬金·抡圆了砍(三声)", n => {
            Jm(n, 3), Ti(n, .05, .5, .4, 400, 1700, 900, .9, "pink")
        }, {
            ...Os,
            len: .9,
            loud: -18
        }),
        cast_xingli_s1: At("技能施放", "王昭君·一弦穿云", n => {
            Si(n, gl, 0, .16, .8), Si(n, HS, .045, .28, 1)
        }, {
            ...Os,
            ...Hi,
            rev: .26
        }),
        cast_xingli_s2: At("技能施放", "王昭君·回环收弦", n => {
            Si(n, lu, 0, .6, 1, p0), Si(n, Xf, .16, .4, .5)
        }, {
            ...Os,
            ...Hi,
            len: .7,
            rev: .26
        }),
        cast_xingli_ult: At("技能施放", "王昭君·雁落平沙", n => {
            [Xf, p0, gl, d5].forEach((t, e) => Si(n, t, e * .07, e === 3 ? .7 : .3, .7 + e * .1)), n.noise({
                flt: "highpass",
                fc: 6e3,
                a: .25,
                d: .5,
                g: .05
            })
        }, {
            ...Os,
            ...Hi,
            len: 1.1,
            loud: -18,
            rev: .3
        }),
        cast_fengling_s1: At("技能施放", "李广·白羽没石", n => {
            c5(n, 0, .26, 1), n.osc({
                w: "triangle",
                f: 98,
                f1: 147,
                a: .2,
                d: .08,
                g: .1
            })
        }, Os),
        cast_fengling_s2: At("技能施放", "李广·飞将腾身", n => {
            Od(n, ml, 0, .1, .6), Od(n, It(67), .05, .18, .8)
        }, Os),
        cast_fengling_ult: At("技能施放", "李广·箭锁阴山", n => {
            Or(n, 0, .6, 1.3, .3), Or(n, .14, .7, 1.3, .36), c5(n, .05, .36, 1.3)
        }, {
            ...Os,
            len: .9,
            loud: -18
        }),
        cast_yeque_s1: At("技能施放", "荆轲·风萧易水", n => {
            W0(n, Bd, 0, .32, 1), n.osc({
                f: 73.4,
                f1: 55,
                a: .01,
                d: .26,
                g: .25
            }), n.noise({
                flt: "bandpass",
                fc: 900,
                fc1: 2200,
                q: 4,
                a: .05,
                d: .2,
                g: .2
            })
        }, {
            ...Os,
            ...Hi
        }),
        cast_yeque_s2: At("技能施放", "荆轲·引匕一掷", n => {
            W0(n, o1, 0, .22, .8), n.noise({
                flt: "bandpass",
                fc: 2200,
                fc1: 6800,
                q: 4,
                t: .01,
                a: .03,
                d: .07,
                g: .5
            }), n.ring(3300, Tl, {
                t: .05,
                a: .001,
                d: .2,
                g: .14
            })
        }, {
            ...Os,
            ...Hi
        }),
        cast_yeque_ult: At("技能施放", "荆轲·卷尽匕现", n => {
            W0(n, Bd, 0, .22, .8), W0(n, It(68), .13, .5, 1), n.osc({
                f: 62,
                f1: 40,
                t: .02,
                a: .004,
                d: .24,
                g: .4
            }), n.noise({
                flt: "bandpass",
                fc: 1200,
                fc1: 500,
                q: 4,
                a: .05,
                d: .35,
                g: .2
            })
        }, {
            ...Os,
            ...Hi,
            len: .8,
            loud: -18
        }),
        cast_recall: At("技能施放", "回城·启动", n => {
            en(n, lu, 0, .4, .8), en(n, Uc, .09, .6, .9)
        }, {
            ...Os,
            loud: -25,
            rev: .25
        }),
        cast_heal: At("技能施放", "疗伤·启动", n => {
            n.osc({
                w: "glass",
                f: It(72),
                a: .02,
                d: .3,
                g: .5
            }), n.osc({
                w: "glass",
                f: Iy,
                t: .09,
                a: .02,
                d: .45,
                g: .5
            }), n.osc({
                f: It(84),
                t: .09,
                a: .02,
                d: .3,
                g: .12
            })
        }, {
            ...Os,
            loud: -24,
            rev: .25
        }),
        cast_flash: At("技能施放", "闪现·启动", n => {
            n.osc({
                f: 2400,
                f1: 4800,
                a: .001,
                d: .04,
                g: .4
            }), n.noise({
                flt: "highpass",
                fc: 6e3,
                a: .001,
                d: .025,
                g: .3
            })
        }, {
            ...Os,
            loud: -26,
            len: .2
        }),
        fx_panyue_passive_hit: At("技能特效", "樊哙·覆盾震地", n => {
            const t = n.drive(2);
            n.osc({
                f: 100,
                f1: 36,
                ft: .14,
                a: .003,
                d: .46,
                g: .5,
                to: t
            }), n.noise({
                k: "pink",
                flt: "lowpass",
                fc: 900,
                fc1: 220,
                a: .003,
                d: .34,
                g: .5,
                to: t
            }), ja(n, 247, 0, .75, 1), n.noise({
                flt: "bandpass",
                fc: 1500,
                q: .8,
                a: .001,
                d: .045,
                g: .7
            }), n.scatter(3, .05, .2, e => n.noise({
                k: "pink",
                flt: "bandpass",
                fc: n.rr(300, 800),
                q: 2,
                t: e,
                a: .001,
                d: .05,
                g: .25
            }))
        }, {
            ...ns,
            loud: -15
        }),
        fx_panyue_s1_dash: At("技能特效", "樊哙·闯帐起步", n => {
            [0, .1, .19].forEach((t, e) => {
                n.osc({
                    f: 120 - e * 8,
                    f1: 50,
                    t,
                    a: .002,
                    d: .1,
                    g: .75 - e * .12
                }), n.noise({
                    k: "pink",
                    flt: "lowpass",
                    fc: 700,
                    t,
                    a: .001,
                    d: .04,
                    g: .4
                })
            }), Ti(n, 0, .34, .6, 200, 950, 420, .9, "brown"), n.scatter(4, .02, .26, t => n.ring(n.rr(900, 1500), Jd, {
                t,
                a: .001,
                d: .035,
                g: .05
            }))
        }, {
            ...ns,
            loud: -19,
            len: .5
        }),
        fx_panyue_s1_impact: At("技能特效", "樊哙·侧盾撞击", n => {
            const t = n.drive(2.5);
            n.osc({
                f: 108,
                f1: 34,
                ft: .15,
                a: .003,
                d: .5,
                g: .6,
                to: t
            }), n.osc({
                w: "triangle",
                f: 250,
                f1: 85,
                ft: .1,
                a: .002,
                d: .2,
                g: .4,
                to: t
            }), n.noise({
                k: "pink",
                flt: "lowpass",
                fc: 2400,
                fc1: 220,
                a: .002,
                d: .3,
                g: .8,
                to: t
            }), n.noise({
                flt: "highpass",
                fc: 2600,
                a: .001,
                d: .014,
                g: .5
            }), ja(n, 294, 0, .7, 1.1), n.scatter(4, .08, .3, e => n.osc({
                f: n.rr(90, 150),
                f1: 50,
                t: e,
                a: .002,
                d: .08,
                g: n.rr(.2, .35)
            })), n.ring(1150, Jd, {
                t: .04,
                a: .001,
                d: .12,
                g: .06
            })
        }, {
            ...ns,
            loud: -13,
            len: .9,
            rev: .24
        }),
        fx_panyue_s2_cast: At("技能特效", "樊哙·拥盾一喝", n => {
            n.osc({
                f: 128,
                f1: 55,
                a: .002,
                d: .2,
                g: .6
            }), n.noise({
                k: "pink",
                flt: "lowpass",
                fc: 800,
                a: .001,
                d: .06,
                g: .5
            }), ja(n, 262, 0, .9, .9), Ty(n, .04, .3, .9), n.osc({
                f: 440,
                f1: 660,
                t: .1,
                a: .12,
                d: .5,
                g: .1
            })
        }, {
            ...ns,
            loud: -16,
            len: 1
        }),
        fx_panyue_ult_leap: At("技能特效", "樊哙·腾跃", n => {
            n.osc({
                f: 115,
                f1: 55,
                a: .002,
                d: .12,
                g: .7
            }), Ti(n, 0, .45, .5, 240, 1700, 900, 1, "pink"), Ty(n, 0, .22, .45, 150), n.scatter(3, .02, .2, t => n.ring(n.rr(800, 1300), Jd, {
                t,
                a: .001,
                d: .05,
                g: .05
            }))
        }, {
            ...ns,
            loud: -19,
            len: .6
        }),
        fx_panyue_ult_land: At("技能特效", "樊哙·砸地(大鼓 + 盾震)", n => {
            const t = n.drive(3, n.gain(.8));
            n.osc({
                f: 76,
                f1: 25,
                ft: .5,
                a: .004,
                d: 1.5,
                g: .75,
                to: t
            }), n.osc({
                f: 150,
                f1: 48,
                ft: .2,
                a: .003,
                d: .5,
                g: .35,
                to: t
            }), n.osc({
                f: 56,
                f1: 30,
                ft: .4,
                t: .07,
                a: .006,
                d: 1.1,
                g: .3,
                to: t
            }), n.noise({
                k: "pink",
                flt: "lowpass",
                fc: 1800,
                fc1: 160,
                a: .004,
                d: 1.2,
                g: .9,
                to: t
            }), n.noise({
                k: "pink",
                flt: "bandpass",
                fc: 700,
                q: .7,
                a: .01,
                d: .5,
                g: .6
            }), n.noise({
                flt: "bandpass",
                fc: 1200,
                q: .5,
                a: .001,
                d: .09,
                g: 1
            }), n.noise({
                flt: "highpass",
                fc: 3e3,
                a: .001,
                d: .02,
                g: .5
            }), ja(n, 262, 0, 1.6, .8), ja(n, 392, .02, 1.1, .45), [.1, .24, .4].forEach((e, s) => n.noise({
                k: "pink",
                flt: "bandpass",
                fc: 900 - s * 190,
                q: .9,
                t: e,
                a: .03,
                d: .3,
                g: .6 - s * .1
            })), n.scatter(9, .15, 1.1, e => n.osc({
                f: n.rr(80, 160),
                f1: 50,
                t: e,
                a: .002,
                d: n.rr(.05, .1),
                g: n.rr(.12, .3) * (1.4 - e)
            }))
        }, {
            ...ns,
            loud: -11,
            len: 2.3,
            gap: .2,
            poly: 2,
            prio: 3,
            rev: .3
        }),
        fx_chijin_passive_hit: At("技能特效", "程咬金·重斧(带回血音)", n => {
            const t = n.drive(2.5);
            n.osc({
                f: 150,
                f1: 48,
                ft: .1,
                a: .002,
                d: .28,
                g: .5,
                to: t
            }), n.noise({
                flt: "bandpass",
                fc: 1700,
                q: .8,
                a: .001,
                d: .06,
                g: .7,
                to: t
            }), Hc(n, 392, 0, 1, .34), n.scatter(4, .02, .18, e => n.noise({
                flt: "highpass",
                fc: n.rr(3500, 6500),
                t: e,
                a: .001,
                d: .01,
                g: .18
            })), [Iy, It(84), gl].forEach((e, s) => n.osc({
                w: "glass",
                f: e,
                t: .09 + s * .05,
                a: .004,
                d: .14,
                g: .16
            }))
        }, {
            ...ns,
            loud: -16
        }),
        fx_chijin_s1_slash: At("技能特效", "程咬金·拦腰斧弧", n => {
            Ti(n, 0, .3, .5, 350, 2600, 600, 1.1), n.noise({
                k: "pink",
                flt: "bandpass",
                fc: 1200,
                fc1: 450,
                q: .6,
                t: .05,
                a: .05,
                d: .36,
                g: .6
            }), n.osc({
                f: 105,
                f1: 55,
                a: .004,
                d: .22,
                g: .4
            }), Hc(n, 520, .09, .5, .22), n.scatter(5, .1, .3, t => n.noise({
                flt: "highpass",
                fc: n.rr(3e3, 6500),
                t,
                a: .001,
                d: .012,
                g: n.rr(.1, .22)
            }))
        }, {
            ...ns,
            loud: -15,
            len: .8
        }),
        fx_chijin_s2_dash: At("技能特效", "程咬金·半路杀出", n => {
            Ti(n, 0, .3, .55, 450, 3e3, 800, 1.1), [0, .09, .18].forEach(t => n.osc({
                f: 130,
                f1: 55,
                t,
                a: .002,
                d: .08,
                g: .5
            })), n.noise({
                k: "pink",
                flt: "lowpass",
                fc: 1800,
                a: .02,
                d: .28,
                g: .4
            }), n.noise({
                flt: "bandpass",
                fc: 2600,
                fc1: 3400,
                q: 6,
                t: .04,
                a: .04,
                d: .2,
                g: .3
            })
        }, {
            ...ns,
            loud: -18,
            len: .6
        }),
        fx_chijin_ult_start: At("技能特效", "程咬金·抡斧起手", n => {
            Ti(n, 0, .55, .55, 300, 1600, 1e3, .9, "pink"), Hc(n, 294, 0, .5, .4), Hc(n, 440, .07, .4, .35), n.osc({
                f: 62,
                f1: 115,
                a: .2,
                d: .3,
                g: .4
            }), n.noise({
                k: "brown",
                flt: "bandpass",
                fc: 300,
                q: .8,
                a: .2,
                d: .3,
                g: .4
            })
        }, {
            ...ns,
            loud: -15,
            len: .9
        }),
        fx_chijin_ult_tick: At("技能特效", "程咬金·斧环一圈", n => {
            Ti(n, 0, .27, .7, 500, 2300, 650, 1.2, "pink"), n.osc({
                f: 88,
                f1: 66,
                a: .03,
                d: .19,
                g: .5
            }), n.osc({
                f: 1620,
                a: .02,
                d: .1,
                g: .04
            }), n.scatter(2, .04, .16, t => n.noise({
                flt: "highpass",
                fc: n.rr(3e3, 6e3),
                t,
                a: .001,
                d: .012,
                g: .2
            }))
        }, {
            ...ns,
            loud: -17,
            len: .45,
            gap: .12,
            poly: 3,
            jitter: .06
        }),
        fx_xingli_passive_burst: At("技能特效", "王昭君·余音三叠", n => {
            [Xf, p0, gl].forEach((t, e) => Si(n, t, e * .045, .5, .8)), [Xf, p0, gl, d5].forEach(t => {
                n.osc({
                    f: t,
                    t: .1,
                    a: .12,
                    d: .6,
                    g: .12
                }), n.osc({
                    f: t * 1.006,
                    t: .1,
                    a: .14,
                    d: .55,
                    g: .08
                })
            }), n.osc({
                w: "triangle",
                f: 260,
                f1: 90,
                t: .1,
                a: .003,
                d: .26,
                g: .5
            }), n.noise({
                flt: "bandpass",
                fc: 4200,
                q: .7,
                t: .1,
                a: .001,
                d: .1,
                g: .4
            })
        }, {
            ...ns,
            ...Hi,
            loud: -15,
            len: .9,
            rev: .28
        }),
        fx_xingli_s1_cast: At("技能特效", "王昭君·一弦穿云出手", n => {
            Si(n, p0, 0, .3, 1.1), Si(n, gl, .004, .26, .7);
            const t = n.gain(1);
            n.lfo(t.gain, 70, .5, 0, .3), n.noise({
                flt: "bandpass",
                fc: 1800,
                fc1: 6500,
                fct: .16,
                q: 1.4,
                a: .012,
                d: .2,
                g: .6,
                to: t
            }), n.osc({
                f: 150,
                f1: 70,
                a: .003,
                d: .12,
                g: .35
            })
        }, {
            ...ns,
            ...Hi,
            loud: -16,
            len: .6,
            rev: .24
        }),
        fx_xingli_s2_burst: At("技能特效", "王昭君·回环收拨", n => {
            n.noise({
                flt: "bandpass",
                fc: 3200,
                fc1: 400,
                fct: .12,
                q: 1.5,
                a: .1,
                d: .04,
                g: .8
            }), [lu, Xf, Bd, o1].forEach((t, e) => Si(n, t, .12 + e * .02, .62 - e * .05, .9)), n.osc({
                f: 124,
                f1: 40,
                t: .12,
                a: .003,
                d: .5,
                g: .55
            }), n.noise({
                k: "pink",
                flt: "lowpass",
                fc: 2200,
                fc1: 260,
                t: .12,
                a: .002,
                d: .28,
                g: .5
            })
        }, {
            ...ns,
            ...Hi,
            loud: -14,
            len: 1.1,
            rev: .28
        }),
        fx_xingli_ult_cast: At("技能特效", "王昭君·起曲引雁", n => {
            const t = n.filt("lowpass", 5200, .8),
                e = 13;
            for (let s = 0; s < e; s++) Zm(n, s % 4 === 3 ? Uc : p0, .03 + s * .062, .2, .25 + .6 * Math.sin(Math.PI * s / e), s % 2 === 0, t);
            Si(n, OS, 0, .9, .7), Si(n, BS, .05, .8, .5), n.osc({
                f: 82.4,
                a: .3,
                d: .42,
                g: .15
            }), NS(n, .5, .22)
        }, {
            ...ns,
            ...Hi,
            loud: -16,
            len: 1.2,
            rev: .3
        }),
        fx_xingli_meteor: At("技能特效", "王昭君·落雁", n => {
            const t = tg[Math.floor(n.rnd() * tg.length) % tg.length];
            Si(n, t, 0, .42, 1, t * .667), n.noise({
                flt: "bandpass",
                fc: 3600,
                fc1: 1200,
                fct: .11,
                q: 2,
                a: .07,
                d: .04,
                g: .3
            }), n.osc({
                f: 150,
                f1: 48,
                ft: .14,
                t: .11,
                a: .003,
                d: .4,
                g: .5
            }), n.noise({
                k: "pink",
                flt: "lowpass",
                fc: 2600,
                fc1: 300,
                t: .11,
                a: .002,
                d: .26,
                g: .45
            }), n.noise({
                flt: "highpass",
                fc: 4500,
                t: .13,
                a: .03,
                d: .35,
                g: .12
            })
        }, {
            ...ns,
            ...Hi,
            loud: -15,
            len: .8,
            gap: .09,
            poly: 4,
            rev: .26
        }),
        fx_fengling_s1_cast: At("技能特效", "李广·白羽没石出手", n => {
            Od(n, 123, 0, .34, 1.1), n.osc({
                f: 120,
                f1: 58,
                a: .003,
                d: .14,
                g: .25
            }), El(n, .01, .3, .45, 4200, 1900), n.noise({
                flt: "bandpass",
                fc: 2400,
                fc1: 900,
                q: 1.5,
                t: .01,
                a: .015,
                d: .22,
                g: .35
            })
        }, {
            ...ns,
            loud: -16,
            len: .6
        }),
        fx_fengling_s2_dash: At("技能特效", "李广·飞将腾身(落地上弦)", n => {
            Ti(n, 0, .22, .4, 700, 2400, 1100, .9), n.noise({
                k: "pink",
                flt: "lowpass",
                fc: 500,
                t: .19,
                a: .004,
                d: .06,
                g: .5
            }), n.osc({
                f: 110,
                f1: 60,
                t: .19,
                a: .002,
                d: .07,
                g: .4
            }), n.osc({
                f: 1900,
                f1: 1300,
                t: .3,
                a: .001,
                d: .012,
                g: .5
            }), n.noise({
                flt: "bandpass",
                fc: 3200,
                q: 2.5,
                t: .3,
                a: .001,
                d: .008,
                g: .6
            }), n.osc({
                w: "triangle",
                f: 520,
                f1: 420,
                t: .302,
                a: .001,
                d: .03,
                g: .35
            })
        }, {
            ...ns,
            loud: -20,
            len: .5
        }),
        fx_fengling_ult_cast: At("技能特效", "李广·仰射(三弦齐发)", n => {
            [0, .075, .15].forEach((t, e) => Od(n, 150 + e * 14, t, .2, .8)), [.02, .06, .1, .15, .19].forEach((t, e) => El(n, t, .36, .3, 1500 + e * 260, 3400 + e * 380)), n.noise({
                flt: "bandpass",
                fc: 1e3,
                fc1: 4800,
                fct: .4,
                q: 1.2,
                a: .16,
                d: .26,
                g: .5
            })
        }, {
            ...ns,
            loud: -17,
            len: .7
        }),
        fx_fengling_ult_tick: At("技能特效", "李广·箭雨落地", n => {
            n.scatter(9, 0, .28, t => th(n, t, n.rr(.4, .8), n.rr(.8, 1.3))), n.scatter(3, 0, .14, t => El(n, t, .08, .25, n.rr(3200, 4200), 1800)), n.noise({
                k: "pink",
                flt: "bandpass",
                fc: 600,
                q: .8,
                a: .03,
                d: .22,
                g: .3
            })
        }, {
            ...ns,
            loud: -17,
            len: .55,
            gap: .2,
            poly: 3,
            jitter: .06
        }),
        fx_yeque_s1_dash: At("技能特效", "荆轲·风萧易水", n => {
            Ti(n, 0, .17, .7, 700, 5200, 1600, 2), n.noise({
                k: "pink",
                flt: "bandpass",
                fc: 400,
                fc1: 1500,
                fct: .12,
                q: 1.2,
                a: .02,
                d: .14,
                g: .5
            }), n.ring(2900, Tl, {
                t: .05,
                a: .001,
                d: .18,
                g: .1
            }), n.osc({
                f: 98,
                f1: 52,
                a: .004,
                d: .16,
                g: .35
            }), n.noise({
                flt: "bandpass",
                fc: 700,
                fc1: 1500,
                fct: .5,
                q: 5,
                t: .08,
                a: .15,
                d: .4,
                g: .16
            })
        }, {
            ...ns,
            loud: -17,
            len: .7
        }),
        fx_yeque_s2_cast: At("技能特效", "荆轲·掷匕", n => {
            [0, .035, .07].forEach((t, e) => n.noise({
                flt: "bandpass",
                fc: 2800 + e * 300,
                fc1: 5600 + e * 400,
                q: 3,
                t,
                a: .004,
                d: .045,
                g: .7
            })), n.ring(3500, Tl, {
                a: .001,
                d: .14,
                g: .06
            }), n.noise({
                k: "pink",
                flt: "lowpass",
                fc: 600,
                a: .006,
                d: .1,
                g: .35
            })
        }, {
            ...ns,
            loud: -19,
            len: .4
        }),
        fx_yeque_ult_vanish: At("技能特效", "荆轲·图卷展开", n => {
            const t = n.gain(1);
            n.lfo(t.gain, 38, .45, 0, .45), n.noise({
                flt: "bandpass",
                fc: 1400,
                fc1: 4600,
                fct: .3,
                q: 1.2,
                a: .05,
                d: .3,
                g: .8,
                to: t
            }), n.noise({
                flt: "highpass",
                fc: 5500,
                a: .06,
                d: .26,
                g: .1,
                to: t
            }), W0(n, ml, .02, .4, .5), n.osc({
                f: 92,
                f1: 45,
                a: .004,
                d: .24,
                g: .5
            })
        }, {
            ...ns,
            loud: -18,
            len: .6,
            rev: .24
        }),
        fx_yeque_ult_strike: At("技能特效", "荆轲·卷尽匕现", n => {
            const e = n.drive(3, n.gain(.6));
            n.noise({
                flt: "highpass",
                fc: 3200,
                t: .045,
                a: .001,
                d: .04,
                g: 1.1
            }), n.noise({
                flt: "bandpass",
                fc: 5200,
                q: 1.5,
                t: .045,
                a: .001,
                d: .06,
                g: .6
            }), n.noise({
                flt: "bandpass",
                fc: 2600,
                fc1: 7e3,
                q: 2,
                t: .045,
                a: .004,
                d: .1,
                g: .5
            }), n.ring(2500, Tl, {
                t: .045,
                a: .001,
                d: .45,
                g: .2
            }), n.osc({
                f: 110,
                f1: 36,
                ft: .13,
                t: .045 + .01,
                a: .003,
                d: .42,
                g: .4,
                to: e
            }), n.noise({
                k: "pink",
                flt: "lowpass",
                fc: 1400,
                fc1: 300,
                t: .045 + .01,
                a: .001,
                d: .07,
                g: .3,
                to: e
            }), W0(n, ml, .045 + .02, .5, .6), W0(n, It(56), .045 + .03, .5, .5)
        }, {
            ...ns,
            loud: -13,
            len: .9,
            prio: 3,
            rev: .24
        }),
        yeque_refresh: At("技能特效", "荆轲·得手(技能刷新)", n => {
            n.osc({
                f: Uc,
                a: .001,
                d: .6,
                g: .4
            }), n.osc({
                f: Uc * 1.5,
                t: .004,
                a: .001,
                d: .4,
                g: .14
            }), n.osc({
                w: "zhu",
                f: Bd,
                a: .001,
                d: .12,
                g: .12
            }), n.noise({
                flt: "bandpass",
                fc: 2600,
                q: 2,
                a: .001,
                d: .008,
                g: .3
            })
        }, {
            ...ns,
            ...Hi,
            bus: "ui",
            loud: -24,
            len: .7,
            gap: .3,
            poly: 1,
            rev: .26
        }),
        area_telegraph: At("区域铺底", "预警圈(己方)", n => {
            n.osc({
                f: 587,
                a: .01,
                d: .14,
                g: .4
            }), n.osc({
                f: 880,
                t: .07,
                a: .01,
                d: .16,
                g: .3
            })
        }, {
            ...Hr,
            loud: -32,
            len: .4,
            prio: 0
        }),
        area_telegraph_enemy: At("区域铺底", "预警圈(敌方)", n => {
            const t = Math.min(1.2, Math.max(.3, n.dur)),
                e = n.filt("lowpass", 900, 1);
            n.osc({
                w: "softsq",
                f: 311,
                a: .01,
                d: .28,
                g: .4,
                to: e
            }), n.osc({
                w: "softsq",
                f: 294,
                a: .01,
                d: .3,
                g: .4,
                to: e
            }), n.osc({
                f: 200,
                f1: 420,
                ft: t,
                a: t * .9,
                d: .06,
                g: .25
            })
        }, {
            ...Hr,
            loud: -26,
            len: .6,
            prio: 2
        }),
        area_panyue_aura: At("区域铺底", "拥盾怒目·盾影", n => {
            const t = n.dur,
                e = Math.max(.1, t - .8),
                s = n.gain(1);
            n.lfo(s.gain, 2.2, .3, 0, t + .5), [147, 148.6, 223.5, 225.7, 334].forEach((i, a) => n.osc({
                f: i,
                a: .25,
                h: e,
                d: .6,
                g: a < 4 ? .22 : .1,
                to: s
            })), n.noise({
                k: "brown",
                flt: "lowpass",
                fc: 240,
                a: .2,
                h: e,
                d: .6,
                g: .4,
                to: s
            }), n.noise({
                k: "pink",
                flt: "bandpass",
                fc: 420,
                q: 1,
                a: .2,
                h: e,
                d: .6,
                g: .3,
                to: s
            })
        }, {
            ...Hr,
            loud: -30,
            len: 4
        }),
        area_panyue_fissure: At("区域铺底", "跃盾砸阵·震裂的地面", n => {
            const t = n.dur,
                e = Math.max(.1, t - .7),
                s = n.gain(1);
            n.lfo(s.gain, 3.1, .25, 0, t + .7), n.noise({
                k: "brown",
                flt: "lowpass",
                fc: 190,
                a: .12,
                h: e,
                d: .6,
                g: .7,
                to: s
            }), n.noise({
                k: "pink",
                flt: "bandpass",
                fc: 450,
                q: .9,
                a: .12,
                h: e,
                d: .6,
                g: .4,
                to: s
            }), n.scatter(Math.round(t * 3), .1, Math.max(.2, t - .3), i => {
                n.osc({
                    f: n.rr(90, 170),
                    f1: 55,
                    t: i,
                    a: .002,
                    d: n.rr(.04, .08),
                    g: n.rr(.2, .4)
                }), n.noise({
                    k: "pink",
                    flt: "bandpass",
                    fc: n.rr(400, 1100),
                    q: 2,
                    t: i,
                    a: .001,
                    d: .04,
                    g: n.rr(.15, .3)
                })
            })
        }, {
            ...Hr,
            loud: -24,
            len: 3
        }),
        area_chijin_spin: At("区域铺底", "抡圆了砍·呼啸", n => {
            const t = n.dur,
                e = Math.max(.1, t - .45),
                s = 1 / Py,
                i = Py * .75,
                a = n.gain(.55);
            n.lfo(a.gain, s, .45, i, t + .3);
            const o = n.filt("bandpass", 800, 1.1, a);
            n.lfo(o.frequency, s, 380, i, t + .3), n.noise({
                k: "pink",
                a: .15,
                h: e,
                d: .3,
                g: 2.4,
                to: o
            }), n.osc({
                w: "softsaw",
                f: 73,
                a: .2,
                h: e,
                d: .3,
                g: .2,
                to: n.filt("lowpass", 240, .7, a)
            }), n.noise({
                k: "brown",
                flt: "bandpass",
                fc: 300,
                q: .8,
                a: .3,
                h: e,
                d: .3,
                g: .3,
                to: a
            }), n.scatter(Math.round(t * 3), .05, Math.max(.2, t - .2), r => {
                n.noise({
                    flt: "highpass",
                    fc: n.rr(3e3, 6e3),
                    t: r,
                    a: .001,
                    d: .01,
                    g: n.rr(.06, .14)
                })
            })
        }, {
            ...Hr,
            loud: -22,
            len: 3
        }),
        area_xingli_well: At("区域铺底", "回环收弦·蓄势", n => {
            const t = Math.max(.25, n.dur),
                e = n.filt("lowpass", 1500, 1);
            n.ramp(e.frequency, [
                [0, 1500],
                [t, 6e3]
            ]);
            const s = Math.max(4, Math.round(t * 14));
            for (let i = 0; i < s; i++) {
                const a = i / s;
                Zm(n, lu, t * Math.pow(a, .7), .14, .3 + .7 * a, i % 2 === 0, e)
            }
            n.noise({
                flt: "bandpass",
                fc: 300,
                fc1: 2400,
                fct: t,
                q: 2,
                a: t * .92,
                d: .05,
                g: .4
            })
        }, {
            ...Hr,
            ...Hi,
            loud: -25,
            len: .6
        }),
        area_xingli_storm: At("区域铺底", "雁落平沙·轮指", n => {
            const t = n.dur,
                e = Math.max(.1, t - .8),
                s = n.gain(1),
                i = n.filt("lowpass", 5200, .8, s),
                a = 13.5,
                o = Math.round(t * a);
            for (let r = 0; r < o; r++) {
                const l = .05 + r / a + n.rr(-.006, .006),
                    c = .35 + .65 * Math.pow(Math.sin(Math.PI * l / 1.25), 2),
                    f = Math.min(1, Math.max(.15, (t - l) / .5));
                Zm(n, r % 8 === 7 ? Uc : p0, l, .16, .5 * c * f, r % 2 === 0, i)
            }
            n.noise({
                flt: "highpass",
                fc: 5500,
                a: .3,
                h: e,
                d: .6,
                g: .05,
                to: s
            }), n.osc({
                f: 82.4,
                a: .3,
                h: e,
                d: .5,
                g: .08,
                to: s
            })
        }, {
            ...Hr,
            ...Hi,
            loud: -27,
            len: 3,
            rev: .3
        }),
        area_fengling_rain: At("区域铺底", "箭锁阴山·箭阵", n => {
            const t = n.dur;
            n.scatter(Math.round(t * 7), .05, Math.max(.2, t - .15), e => th(n, e, n.rr(.25, .55), n.rr(.75, 1.35))), n.scatter(Math.round(t * 1.6), .1, Math.max(.2, t - .4), e => El(n, e, .16, .2, n.rr(3e3, 4400), 1700)), n.noise({
                k: "pink",
                flt: "bandpass",
                fc: 500,
                q: .7,
                a: .2,
                h: Math.max(.1, t - .6),
                d: .4,
                g: .25
            })
        }, {
            ...Hr,
            loud: -25,
            len: 3
        })
    },
    VS = {
        atk_panyue_swing: .57,
        atk_panyue_hit: .797,
        atk_chijin_swing: .517,
        atk_chijin_hit: .694,
        atk_xingli_charge: .503,
        atk_xingli_launch: .391,
        atk_xingli_hit: 1.002,
        atk_fengling_draw: .478,
        atk_fengling_launch: .703,
        atk_fengling_hit: 1.021,
        atk_yeque_swing: .446,
        atk_yeque_hit: 1.239,
        minion_swing: .266,
        minion_melee_hit: 1.111,
        minion_ranged_launch: .458,
        minion_ranged_hit: .791,
        minion_siege_launch: .944,
        minion_siege_hit: .773,
        super_hit: 1.106,
        monster_swing: .517,
        monster_hit: 1.638,
        monster_spit_launch: .512,
        monster_spit_hit: .848,
        epic_hit: .777,
        monster_spawn: .435,
        tower_charge: .319,
        tower_launch: .469,
        tower_hit: .809,
        tower_hit_player: .602,
        fx_hit_physical: 1.281,
        fx_hit_magic: .585,
        fx_hit_crit: .824,
        fx_hit_tower: 1.048,
        xingli_s1_fly: .327,
        xingli_s1_hit: .547,
        fengling_s1_fly: .171,
        fengling_s1_hit: .795,
        yeque_s2_fly: .27,
        yeque_s2_hit: 1.289,
        proj_fizzle: .357,
        cast_panyue_s1: .539,
        cast_panyue_s2: .597,
        cast_panyue_ult: .679,
        cast_chijin_s1: .713,
        cast_chijin_s2: .554,
        cast_chijin_ult: .543,
        cast_xingli_s1: .374,
        cast_xingli_s2: .234,
        cast_xingli_ult: .423,
        cast_fengling_s1: .846,
        cast_fengling_s2: 1.019,
        cast_fengling_ult: .824,
        cast_yeque_s1: .75,
        cast_yeque_s2: .813,
        cast_yeque_ult: .85,
        cast_recall: .701,
        cast_heal: .35,
        cast_flash: .843,
        fx_panyue_passive_hit: .677,
        fx_panyue_s1_dash: .799,
        fx_panyue_s1_impact: .604,
        fx_panyue_s2_cast: .799,
        fx_panyue_ult_leap: .85,
        fx_panyue_ult_land: .555,
        fx_chijin_passive_hit: .581,
        fx_chijin_s1_slash: 1.028,
        fx_chijin_s2_dash: .831,
        fx_chijin_ult_start: 1.034,
        fx_chijin_ult_tick: .849,
        fx_xingli_passive_burst: .592,
        fx_xingli_s1_cast: .49,
        fx_xingli_s2_burst: .47,
        fx_xingli_ult_cast: .759,
        fx_xingli_meteor: .451,
        fx_fengling_s1_cast: 1.008,
        fx_fengling_s2_dash: 1.082,
        fx_fengling_ult_cast: .807,
        fx_fengling_ult_tick: 1.394,
        fx_yeque_s1_dash: .995,
        fx_yeque_s2_cast: 1.273,
        fx_yeque_ult_vanish: .652,
        fx_yeque_ult_strike: .96,
        yeque_refresh: .402,
        area_telegraph: .33,
        area_telegraph_enemy: .487,
        area_panyue_aura: .162,
        area_panyue_fissure: .33,
        area_chijin_spin: .269,
        area_xingli_well: .227,
        area_xingli_storm: .435,
        area_fengling_rain: .669,
        fx_heal: .756,
        fx_shield_break: 1.042,
        fx_level_up: .728,
        fx_respawn: .603,
        fx_recall_start: .765,
        fx_recall_done: .447,
        fx_flash: 1.351,
        fx_gold_gain: .432,
        fx_tower_destroyed: .592,
        fx_core_destroyed: .483,
        fx_monster_slain: 1.019,
        fx_drake_breath_warn: .276,
        fx_drake_breath: .543,
        fx_buff_gain: .953,
        player_hurt: 1.17,
        player_hurt_heavy: .701,
        skill_hit: .457,
        heartbeat: 1.133,
        death_hero_ally: .725,
        death_hero_enemy: .975,
        death_player: .485,
        death_minion: .413,
        death_minion_big: .67,
        death_monster: .832,
        epic_roar: .474,
        epic_fall: .517,
        kill_player: .752,
        kill_ally: 1.022,
        kill_enemy: .757,
        levelup_player: 1.205,
        respawn_player: .806,
        coin: .79,
        coin_big: 1.126,
        buy: 1.42,
        reject: .933,
        recall_channel: .333,
        ann_match_start: .897,
        ann_minions_spawn: .814,
        ann_first_blood: .78,
        ann_double_kill: .827,
        ann_triple_kill: .778,
        ann_quadra_kill: .789,
        ann_penta_kill: .797,
        ann_killing_spree: .684,
        ann_unstoppable: .715,
        ann_legendary: .767,
        ann_shutdown: .765,
        ann_ace: .941,
        ann_tower_destroyed: 1.268,
        ann_epic_spawn: .61,
        ann_epic_slain: .909,
        ann_super_minions: 1.227,
        ann_victory: .595,
        ann_defeat: .611,
        ui_click: .885,
        ui_hover: .327,
        ui_confirm: 1.235,
        ui_back: 1.271,
        ui_select: .755,
        ui_buy: 1.414,
        ui_error: 1.03,
        ui_ready: .95,
        ui_countdown: .828
    },
    WS = It(57),
    Kl = It(62),
    jS = It(65),
    Zl = It(69),
    Dy = It(72),
    $r = It(74),
    ng = It(79),
    ko = It(81),
    Yf = It(84),
    er = It(86),
    Ql = It(88),
    cu = It(91),
    sg = It(93),
    qS = It(96),
    xn = {
        loud: -19,
        len: .8,
        gap: .1,
        poly: 2,
        prio: 2,
        jitter: .01,
        rev: .2
    };

function zy(n, t, e, s, i = 1) {
    const a = n.drive(4, n.filt("lowpass", 3200, .6)),
        o = n.filt("lowpass", 300, 2.4, a);
    n.ramp(o.frequency, [
        [t, 300],
        [t + e * .22, 1900],
        [t + e * .7, 1200],
        [t + e, 300]
    ]), n.osc({
        w: "sawtooth",
        f: 82 * i,
        f1: 58 * i,
        ft: e,
        t,
        a: e * .12,
        h: e * .5,
        d: e * .4,
        g: s * .55,
        vib: 90,
        vr: 29,
        vd: 0,
        to: o
    }), n.osc({
        w: "sawtooth",
        f: 123 * i,
        f1: 80 * i,
        ft: e,
        t,
        a: e * .15,
        h: e * .45,
        d: e * .4,
        g: s * .4,
        vib: 70,
        vr: 37,
        vd: 0,
        to: o
    }), n.osc({
        w: "softsaw",
        f: 520 * i,
        f1: 330 * i,
        ft: e,
        t: t + e * .08,
        a: e * .15,
        h: e * .35,
        d: e * .4,
        g: s * .22,
        vib: 40,
        vr: 9,
        vd: 0,
        to: n.filt("bandpass", 1400, 1.6)
    }), n.noise({
        k: "brown",
        flt: "bandpass",
        fc: 340,
        fc1: 180,
        q: 1.4,
        t,
        a: e * .14,
        h: e * .45,
        d: e * .5,
        g: s * .8
    }), n.noise({
        flt: "bandpass",
        fc: 2600,
        q: 3,
        t,
        a: e * .2,
        h: e * .35,
        d: e * .45,
        g: s * .14
    }), n.osc({
        f: 46,
        t,
        a: e * .2,
        h: e * .35,
        d: e * .6,
        g: s * .4
    })
}

function fu(n, t, e) {
    n.osc({
        f: 84,
        f1: 30,
        ft: .3,
        t,
        a: .004,
        d: .7,
        g: e * .8
    }), n.noise({
        k: "pink",
        flt: "lowpass",
        fc: 3e3,
        fc1: 400,
        t,
        a: .004,
        d: .6,
        g: e * .8
    }), n.noise({
        flt: "highpass",
        fc: 3500,
        t: t + .02,
        a: .02,
        d: .5,
        g: e * .28
    }), n.scatter(6, t + .1, .6, s => n.noise({
        flt: "bandpass",
        fc: n.rr(1800, 4500),
        q: 3,
        t: s,
        a: .002,
        d: n.rr(.02, .05),
        g: e * n.rr(.1, .25)
    }))
}
const XS = {
        fx_heal: At("状态与系统", "治疗", n => {
            [Yf, Ql, cu].forEach((t, e) => n.fm({
                f: t,
                ratio: 2,
                idx: 1.2,
                idx1: .05,
                t: e * .07,
                a: .004,
                d: .42,
                g: .2
            })), n.osc({
                w: "glass",
                f: Dy,
                a: .1,
                d: .5,
                g: .14
            }), n.osc({
                w: "glass",
                f: ng,
                t: .05,
                a: .12,
                d: .5,
                g: .1
            }), n.noise({
                flt: "highpass",
                fc: 6e3,
                a: .15,
                d: .3,
                g: .04
            })
        }, {
            ...xn,
            loud: -24,
            gap: .4,
            group: "heal",
            rev: .26
        }),
        fx_shield_break: At("状态与系统", "护盾破碎", n => {
            n.noise({
                flt: "highpass",
                fc: 2500,
                a: .001,
                d: .26,
                g: .6
            }), n.osc({
                f: 300,
                f1: 90,
                a: .001,
                d: .08,
                g: .6
            }), n.scatter(9, 0, .22, t => n.ring(n.rr(2e3, 6e3), ga, {
                t,
                a: .001,
                d: n.rr(.05, .14),
                g: .07
            })), n.fm({
                f: 1245,
                f1: 830,
                ratio: 1.41,
                idx: 2,
                idx1: .1,
                a: .001,
                d: .3,
                g: .14
            })
        }, {
            ...xn,
            loud: -19,
            len: .6,
            jitter: .04
        }),
        fx_level_up: At("状态与系统", "升级(他人)", n => {
            [ng, Yf, Ql, cu].forEach((t, e) => en(n, t, e * .055, .5, .7)), n.noise({
                flt: "bandpass",
                fc: 800,
                fc1: 6e3,
                q: 1.2,
                a: .24,
                d: .1,
                g: .2
            }), n.osc({
                f: 196,
                a: .1,
                d: .4,
                g: .2
            })
        }, {
            ...xn,
            loud: -24,
            gap: .2,
            rev: .26
        }),
        fx_respawn: At("状态与系统", "复活(他人)", n => {
            n.osc({
                f: 110,
                f1: 220,
                a: .3,
                d: .4,
                g: .4
            }), n.noise({
                flt: "bandpass",
                fc: 400,
                fc1: 4200,
                q: 1.2,
                a: .34,
                d: .14,
                g: .3
            }), [$r, ko, er].forEach((t, e) => en(n, t, .34 + e * .03, .9, .6))
        }, {
            ...xn,
            loud: -23,
            len: 1.4,
            rev: .28
        }),
        fx_recall_start: At("状态与系统", "回城引导开始", n => {
            n.osc({
                w: "glass",
                f: 293.7,
                f1: 330,
                a: .2,
                d: .5,
                g: .3
            }), en(n, ko, .05, .5, .6), n.noise({
                flt: "bandpass",
                fc: 2e3,
                q: 2,
                a: .2,
                d: .3,
                g: .06
            })
        }, {
            ...xn,
            loud: -26,
            rev: .26
        }),
        fx_recall_done: At("状态与系统", "回城传送完成", n => {
            n.noise({
                flt: "bandpass",
                fc: 500,
                fc1: 6500,
                fct: .18,
                q: 1.5,
                a: .16,
                d: .05,
                g: .7
            }), n.osc({
                f: 300,
                f1: 1800,
                ft: .18,
                a: .15,
                d: .04,
                g: .2
            }), en(n, er, .19, .7, .8), en(n, sg, .2, .6, .6), n.osc({
                f: 125,
                f1: 60,
                t: .19,
                a: .003,
                d: .2,
                g: .6
            }), n.noise({
                flt: "highpass",
                fc: 5e3,
                t: .19,
                a: .005,
                d: .4,
                g: .1
            })
        }, {
            ...xn,
            loud: -19,
            len: 1,
            rev: .28
        }),
        fx_flash: At("状态与系统", "闪现", n => {
            n.noise({
                flt: "bandpass",
                fc: 1500,
                fc1: 9e3,
                fct: .07,
                q: 1.5,
                a: .01,
                d: .07,
                g: .8
            }), n.osc({
                f: 700,
                f1: 2800,
                ft: .07,
                a: .005,
                d: .07,
                g: .3
            });
            const t = n.echo(.09, .3, .35, .4);
            n.osc({
                f: 1800,
                f1: 900,
                t: .08,
                a: .002,
                d: .08,
                g: .4,
                to: t
            }), n.fm({
                f: 2637,
                ratio: 3.01,
                idx: 1.5,
                idx1: .05,
                t: .08,
                a: .001,
                d: .26,
                g: .18,
                to: t
            }), n.osc({
                f: 160,
                f1: 70,
                t: .08,
                a: .002,
                d: .1,
                g: .4
            })
        }, {
            ...xn,
            loud: -18,
            len: .8,
            jitter: .03
        }),
        fx_gold_gain: At("状态与系统", "金币掉落(他人)", n => {
            n.noise({
                flt: "highpass",
                fc: 6e3,
                a: .001,
                d: .005,
                g: .2
            }), n.ring(2400, pl, {
                a: .001,
                d: .13,
                g: .2
            })
        }, {
            ...xn,
            loud: -32,
            len: .25,
            gap: .12,
            prio: 0,
            jitter: .06,
            rev: .1
        }),
        fx_tower_destroyed: At("状态与系统", "防御塔倒塌", n => {
            const t = n.drive(3);
            n.osc({
                f: 82,
                f1: 28,
                ft: .4,
                a: .004,
                d: 1.3,
                g: .8,
                to: t
            }), n.osc({
                w: "triangle",
                f: 240,
                f1: 60,
                ft: .3,
                a: .003,
                d: .45,
                g: .45,
                to: t
            }), n.noise({
                k: "pink",
                flt: "lowpass",
                fc: 1600,
                fc1: 150,
                a: .004,
                d: 1.5,
                g: .9,
                to: t
            }), n.noise({
                flt: "bandpass",
                fc: 1800,
                q: .6,
                a: .001,
                d: .13,
                g: .8,
                to: t
            }), n.scatter(14, .02, .7, e => n.ring(n.rr(1500, 5e3), ga, {
                t: e,
                a: .001,
                d: n.rr(.08, .25),
                g: .1
            })), n.noise({
                k: "brown",
                flt: "lowpass",
                fc: 320,
                t: .15,
                a: .25,
                h: .5,
                d: .9,
                g: .6
            }), n.scatter(12, .2, 1.4, e => {
                n.noise({
                    flt: "bandpass",
                    fc: n.rr(300, 1200),
                    q: 2,
                    t: e,
                    a: .001,
                    d: n.rr(.05, .14),
                    g: n.rr(.2, .45)
                })
            }), n.fm({
                f: 880,
                f1: 110,
                ft: .9,
                ratio: 1.5,
                idx: 3,
                idx1: .3,
                a: .01,
                d: 1,
                g: .14
            })
        }, {
            ...xn,
            loud: -12,
            len: 2.6,
            gap: .3,
            prio: 3,
            range: 46,
            rev: .32
        }),
        fx_core_destroyed: At("状态与系统", "水晶爆炸", n => {
            n.fm({
                f: 200,
                f1: 2200,
                ft: .6,
                ratio: 1.5,
                idx: 4,
                a: .5,
                d: .12,
                g: .3
            }), n.noise({
                flt: "bandpass",
                fc: 600,
                fc1: 6e3,
                fct: .6,
                q: 2,
                a: .55,
                d: .06,
                g: .5
            }), n.scatter(6, 0, .5, s => n.ring(n.rr(2e3, 5e3), ga, {
                t: s,
                a: .001,
                d: .1,
                g: .06
            }));
            const t = .62,
                e = n.drive(3.5);
            n.osc({
                f: 64,
                f1: 22,
                ft: .7,
                t,
                a: .004,
                d: 2.4,
                g: .85,
                to: e
            }), n.osc({
                f: 96,
                f1: 30,
                ft: .5,
                t: t + .08,
                a: .006,
                d: 1.6,
                g: .5,
                to: e
            }), n.osc({
                w: "triangle",
                f: 260,
                f1: 55,
                ft: .4,
                t,
                a: .003,
                d: .6,
                g: .45,
                to: e
            }), n.noise({
                k: "pink",
                flt: "lowpass",
                fc: 2400,
                fc1: 120,
                t,
                a: .004,
                d: 2.2,
                g: 1,
                to: e
            }), n.noise({
                flt: "bandpass",
                fc: 1500,
                q: .5,
                t,
                a: .001,
                d: .16,
                g: .9
            }), n.scatter(26, t + .02, 1.6, s => n.ring(n.rr(1200, 5200), ga, {
                t: s,
                a: .001,
                d: n.rr(.1, .35),
                g: .09
            })), n.scatter(14, t + .2, 2, s => {
                n.noise({
                    flt: "bandpass",
                    fc: n.rr(250, 1100),
                    q: 2,
                    t: s,
                    a: .001,
                    d: n.rr(.06, .16),
                    g: n.rr(.15, .3)
                })
            }), n.fm({
                f: 1760,
                f1: 55,
                ft: 2.2,
                ratio: 1.5,
                idx: 3,
                idx1: .2,
                t,
                a: .01,
                d: 2.4,
                g: .12
            }), n.osc({
                f: 36.7,
                t: t + .3,
                a: .4,
                h: .6,
                d: 1.6,
                g: .5
            })
        }, {
            ...xn,
            loud: -10,
            len: 4.2,
            gap: 1,
            poly: 1,
            prio: 3,
            range: 400,
            rev: .36
        }),
        fx_monster_slain: At("状态与系统", "野怪倒地", n => {
            n.osc({
                w: "triangle",
                f: 140,
                f1: 45,
                a: .003,
                d: .32,
                g: .7
            }), n.noise({
                k: "pink",
                flt: "lowpass",
                fc: 900,
                fc1: 250,
                a: .003,
                d: .28,
                g: .6
            }), n.noise({
                k: "pink",
                flt: "bandpass",
                fc: 1400,
                q: .8,
                t: .03,
                a: .03,
                d: .3,
                g: .35
            })
        }, {
            ...xn,
            loud: -20,
            len: .6,
            jitter: .05
        }),
        fx_drake_breath_warn: At("状态与系统", "河道巨龙·吐息预警(蓄息)", n => {
            const t = Math.min(1.6, Math.max(.4, n.dur));
            n.noise({
                flt: "bandpass",
                fc: 350,
                fc1: 2200,
                fct: t,
                q: 1.6,
                a: t * .95,
                d: .06,
                g: .7
            }), n.noise({
                flt: "highpass",
                fc: 4500,
                a: t * .95,
                d: .05,
                g: .08
            });
            const e = n.drive(3, n.filt("lowpass", 2400, .6)),
                s = n.filt("lowpass", 260, 2, e);
            n.ramp(s.frequency, [
                [0, 260],
                [t, 1100]
            ]), n.osc({
                w: "sawtooth",
                f: 58,
                f1: 104,
                ft: t,
                a: t * .9,
                d: .1,
                g: .4,
                vib: 80,
                vr: 26,
                vd: 0,
                to: s
            }), n.osc({
                w: "sawtooth",
                f: 87,
                f1: 156,
                ft: t,
                a: t * .9,
                d: .1,
                g: .25,
                vib: 60,
                vr: 35,
                vd: 0,
                to: s
            }), [0, 3, 7, 10, 14].forEach((a, o) => n.fm({
                f: It(62 + a),
                ratio: 2.4,
                idx: 1.6,
                idx1: .1,
                t: t * (.12 + o * .17),
                a: .004,
                d: .22,
                g: .09 + o * .02
            }));
            const i = n.gain(.6);
            n.lfo(i.gain, 9, .4, 0, t + .1, 22), n.osc({
                w: "softsq",
                f: 311,
                f1: 622,
                ft: t,
                a: t * .92,
                d: .06,
                g: .7,
                to: n.filt("lowpass", 2600, 1, i)
            }), n.osc({
                f: 933,
                f1: 1866,
                ft: t,
                a: t * .95,
                d: .05,
                g: .2,
                to: i
            })
        }, {
            ...xn,
            loud: -18,
            len: .95,
            gap: .5,
            poly: 1,
            range: 34,
            rev: .26
        }),
        fx_drake_breath: At("状态与系统", "河道巨龙·吐息喷吐", n => {
            const t = Math.min(1.6, Math.max(.3, n.dur)),
                e = Math.max(.05, t - .12),
                s = n.gain(.75);
            n.lfo(s.gain, 23, .25, 0, t + .5);
            const i = n.filt("bandpass", 1500, .7, s);
            n.ramp(i.frequency, [
                [0, 2400],
                [.12, 1500],
                [t, 800]
            ]), n.noise({
                a: .03,
                h: e,
                d: .35,
                g: 2.6,
                to: i
            }), n.noise({
                k: "pink",
                flt: "lowpass",
                fc: 520,
                fc1: 200,
                a: .04,
                h: e,
                d: .4,
                g: .4,
                to: s
            }), n.noise({
                flt: "bandpass",
                fc: 5200,
                q: 2.5,
                a: .05,
                h: e,
                d: .3,
                g: .25,
                to: s
            });
            const a = n.drive(3, n.filt("lowpass", 1800, .6, n.gain(.4)));
            n.osc({
                w: "sawtooth",
                f: 74,
                f1: 52,
                ft: t,
                a: .03,
                h: e,
                d: .3,
                g: .35,
                vib: 90,
                vr: 31,
                vd: 0,
                to: n.filt("lowpass", 700, 1.5, a)
            }), n.osc({
                f: 62,
                f1: 40,
                a: .05,
                h: e * .8,
                d: .5,
                g: .15
            }), n.noise({
                flt: "bandpass",
                fc: 1100,
                q: .6,
                a: .004,
                d: .1,
                g: .5
            });
            const o = Math.max(1, Math.round(yn.breathTicks));
            for (let r = 1; r < o; r++) n.noise({
                k: "pink",
                flt: "bandpass",
                fc: 700,
                q: 1,
                t: t * r / o,
                a: .01,
                d: .12,
                g: .4
            });
            n.noise({
                flt: "highpass",
                fc: 3800,
                t,
                a: .08,
                d: .45,
                g: .07
            })
        }, {
            ...xn,
            loud: -14,
            len: 1.3,
            gap: .5,
            poly: 1,
            prio: 3,
            range: 34,
            rev: .3
        }),
        fx_buff_gain: At("状态与系统", "获得野区增益", n => {
            const t = n.filt("lowpass", 800, 1);
            n.ramp(t.frequency, [
                [0, 800],
                [.3, 3200],
                [.8, 1e3]
            ]), [Kl, Zl, $r].forEach((e, s) => n.osc({
                w: "softsaw",
                f: e,
                det: s * 6 - 6,
                a: .15,
                d: .6,
                g: .22,
                to: t
            })), n.noise({
                flt: "bandpass",
                fc: 600,
                fc1: 5200,
                q: 1.2,
                a: .25,
                d: .1,
                g: .3
            }), en(n, er, .26, .7, .7), en(n, sg, .33, .7, .6), n.osc({
                f: 73.4,
                a: .15,
                d: .5,
                g: .4
            })
        }, {
            ...xn,
            loud: -18,
            len: 1.2,
            rev: .28
        }),
        player_hurt: At("状态与系统", "玩家受击", (n, t) => {
            n.osc({
                f: 180,
                f1: 70,
                a: .002,
                d: .09 + t * .05,
                g: .8
            }), n.noise({
                flt: "bandpass",
                fc: 900,
                q: 1,
                a: .002,
                d: .07,
                g: .5
            }), n.noise({
                flt: "highpass",
                fc: 3e3,
                a: .001,
                d: .012,
                g: .2 + t * .3
            })
        }, {
            ...xn,
            bus: "ui",
            loud: -22,
            len: .3,
            gap: .1,
            group: "hurt",
            jitter: .06,
            rev: .05
        }),
        player_hurt_heavy: At("状态与系统", "玩家受重击", n => {
            const t = n.drive(3);
            n.osc({
                w: "triangle",
                f: 190,
                f1: 55,
                a: .002,
                d: .3,
                g: .8,
                to: t
            }), n.noise({
                flt: "bandpass",
                fc: 1100,
                q: .8,
                a: .001,
                d: .1,
                g: .9,
                to: t
            }), n.noise({
                k: "pink",
                flt: "lowpass",
                fc: 500,
                a: .01,
                d: .25,
                g: .4
            }), n.osc({
                f: 2400,
                a: .01,
                d: .4,
                g: .025
            })
        }, {
            ...xn,
            bus: "ui",
            loud: -17,
            len: .6,
            gap: .12,
            group: "hurt",
            prio: 3,
            jitter: .04,
            rev: .08
        }),
        skill_hit: At("状态与系统", "技能命中确认", n => {
            n.fm({
                f: 1320,
                ratio: 2,
                idx: 1,
                idx1: .05,
                a: .001,
                d: .11,
                g: .4
            }), n.noise({
                flt: "highpass",
                fc: 5e3,
                a: .001,
                d: .012,
                g: .25
            }), n.osc({
                f: 660,
                a: .001,
                d: .05,
                g: .15
            })
        }, {
            ...xn,
            bus: "ui",
            loud: -27,
            len: .25,
            gap: .08,
            jitter: .04,
            rev: .08
        }),
        heartbeat: At("状态与系统", "濒死心跳", n => {
            n.osc({
                w: "triangle",
                f: 120,
                f1: 70,
                a: .006,
                d: .12,
                g: 1
            }), n.osc({
                f: 240,
                f1: 140,
                a: .004,
                d: .06,
                g: .4
            }), n.noise({
                k: "pink",
                flt: "bandpass",
                fc: 400,
                q: 2,
                a: .003,
                d: .04,
                g: .5
            }), n.osc({
                w: "triangle",
                f: 105,
                f1: 62,
                t: .24,
                a: .006,
                d: .14,
                g: .7
            }), n.osc({
                f: 210,
                f1: 124,
                t: .24,
                a: .004,
                d: .06,
                g: .28
            }), n.noise({
                k: "pink",
                flt: "bandpass",
                fc: 350,
                q: 2,
                t: .24,
                a: .003,
                d: .04,
                g: .3
            })
        }, {
            ...xn,
            bus: "ui",
            loud: -22,
            len: .6,
            gap: .5,
            poly: 1,
            rev: 0
        }),
        death_hero_ally: At("状态与系统", "友方英雄阵亡", n => {
            const t = n.filt("lowpass", 1e3, .9);
            n.osc({
                w: "softsaw",
                f: Zl,
                a: .01,
                h: .12,
                d: .25,
                g: .3,
                to: t
            }), n.osc({
                w: "softsaw",
                f: Kl,
                t: .2,
                a: .01,
                h: .2,
                d: .6,
                g: .34,
                to: t
            }), n.osc({
                w: "softsaw",
                f: jS,
                t: .2,
                a: .01,
                h: .2,
                d: .6,
                g: .18,
                to: t
            }), n.noise({
                flt: "bandpass",
                fc: 3e3,
                fc1: 300,
                q: 1,
                a: .02,
                d: .6,
                g: .3
            }), n.osc({
                f: 110,
                f1: 45,
                a: .003,
                d: .3,
                g: .7
            })
        }, {
            ...xn,
            loud: -18,
            len: 1.2,
            rev: .26
        }),
        death_hero_enemy: At("状态与系统", "敌方英雄阵亡", n => {
            n.noise({
                k: "pink",
                flt: "lowpass",
                fc: 4200,
                fc1: 500,
                a: .002,
                d: .32,
                g: .8
            }), n.osc({
                w: "triangle",
                f: 180,
                f1: 60,
                a: .002,
                d: .22,
                g: .5
            }), [Ql, Yf, ko].forEach((t, e) => en(n, t, .03 + e * .06, .4, .95)), n.noise({
                flt: "highpass",
                fc: 6e3,
                t: .05,
                a: .02,
                d: .4,
                g: .07
            })
        }, {
            ...xn,
            loud: -17,
            len: .9,
            rev: .24
        }),
        death_player: At("状态与系统", "玩家阵亡", n => {
            const t = n.drive(2);
            n.osc({
                f: 72,
                f1: 28,
                ft: .4,
                a: .004,
                d: 1.1,
                g: 1,
                to: t
            });
            const e = n.filt("lowpass", 1400, 1);
            n.ramp(e.frequency, [
                [0, 1400],
                [1, 200]
            ]), n.osc({
                w: "softsaw",
                f: Zl,
                f1: 110,
                ft: .95,
                a: .02,
                h: .3,
                d: .7,
                g: .4,
                to: e
            }), n.osc({
                w: "softsaw",
                f: Kl,
                f1: 73.4,
                ft: .95,
                a: .02,
                h: .3,
                d: .7,
                g: .3,
                to: e
            }), n.noise({
                flt: "bandpass",
                fc: 3200,
                fc1: 200,
                fct: .9,
                q: 1.2,
                a: .03,
                d: .9,
                g: .5
            }), n.fm({
                f: Kl,
                ratio: 3.5,
                idx: 2,
                idx1: .05,
                idt: .4,
                t: .5,
                a: .004,
                d: 1.5,
                g: .2
            }), n.fm({
                f: WS,
                ratio: 3.5,
                idx: 2,
                idx1: .05,
                idt: .4,
                t: .52,
                a: .004,
                d: 1.5,
                g: .16
            })
        }, {
            ...xn,
            bus: "ui",
            loud: -14,
            len: 2.2,
            prio: 3,
            rev: .3
        }),
        death_minion: At("状态与系统", "小兵阵亡", n => {
            n.noise({
                flt: "bandpass",
                fc: 1300,
                fc1: 400,
                q: 1,
                a: .002,
                d: .13,
                g: .6
            }), n.osc({
                f: 240,
                f1: 90,
                a: .002,
                d: .1,
                g: .5
            }), n.scatter(3, .02, .12, t => n.ring(n.rr(900, 1800), [1, 2.4], {
                t,
                a: .001,
                d: .04,
                g: .08
            }))
        }, {
            ...xn,
            loud: -26,
            len: .35,
            gap: .09,
            poly: 3,
            prio: 0,
            jitter: .1,
            rev: .08
        }),
        death_minion_big: At("状态与系统", "攻城兵/超级兵阵亡", n => {
            n.noise({
                k: "pink",
                flt: "lowpass",
                fc: 1500,
                fc1: 250,
                a: .002,
                d: .3,
                g: .8
            }), n.osc({
                f: 130,
                f1: 48,
                a: .002,
                d: .26,
                g: .8
            }), n.scatter(5, .02, .25, t => n.ring(n.rr(400, 900), i1, {
                t,
                a: .001,
                d: .09,
                g: .1
            }))
        }, {
            ...xn,
            loud: -22,
            len: .6,
            gap: .1,
            prio: 1,
            jitter: .06
        }),
        death_monster: At("状态与系统", "野怪·倒下", (n, t) => {
            t < .5 ? n.sub(1, e => {
                const s = e.filt("lowpass", 1500, 1.5);
                e.osc({
                    w: "sawtooth",
                    f: 330,
                    f1: 110,
                    ft: .3,
                    a: .01,
                    d: .32,
                    g: .5,
                    vib: 50,
                    vr: 19,
                    vd: 0,
                    to: s
                }), e.noise({
                    k: "pink",
                    flt: "bandpass",
                    fc: 900,
                    fc1: 400,
                    q: 1,
                    a: .01,
                    d: .3,
                    g: .4
                }), e.osc({
                    f: 110,
                    f1: 50,
                    t: .22,
                    a: .003,
                    d: .2,
                    g: .7
                })
            }) : t < 1.5 ? n.sub(.86, e => {
                const s = e.filt("bandpass", 850, 2.2);
                e.osc({
                    w: "reed",
                    f: 330,
                    f1: 165,
                    ft: .5,
                    a: .03,
                    h: .15,
                    d: .4,
                    g: .5,
                    vib: 30,
                    vr: 7,
                    vd: .1,
                    to: s
                }), e.osc({
                    w: "softsaw",
                    f: 330,
                    f1: 165,
                    ft: .5,
                    a: .04,
                    h: .12,
                    d: .36,
                    g: .2,
                    to: s
                }), e.osc({
                    f: 100,
                    f1: 44,
                    t: .3,
                    a: .003,
                    d: .26,
                    g: .7
                }), e.scatter(9, .32, .4, i => e.ring(e.rr(2200, 5600), ga, {
                    t: i,
                    a: .001,
                    d: e.rr(.05, .16),
                    g: .07
                }))
            }) : t < 2.5 ? n.sub(.51, e => {
                Fc(e, 0, .5, .8, 120, 62, 400, 1300);
                const s = e.drive(2);
                e.osc({
                    f: 92,
                    f1: 34,
                    t: .42,
                    a: .003,
                    d: .4,
                    g: .8,
                    to: s
                }), e.noise({
                    k: "pink",
                    flt: "lowpass",
                    fc: 1200,
                    fc1: 250,
                    t: .42,
                    a: .003,
                    d: .3,
                    g: .6,
                    to: s
                }), e.noise({
                    flt: "highpass",
                    fc: 3200,
                    fc1: 1500,
                    t: .45,
                    a: .03,
                    d: .45,
                    g: .12
                })
            }) : n.sub(.75, e => {
                const s = e.gain(.6);
                e.lfo(s.gain, 18, .4, 0, .45, 5), e.noise({
                    flt: "bandpass",
                    fc: 1400,
                    fc1: 600,
                    q: 1.5,
                    a: .02,
                    d: .4,
                    g: .7,
                    to: s
                }), e.osc({
                    f: 2300,
                    f1: 900,
                    ft: .35,
                    a: .01,
                    d: .35,
                    g: .06
                }), e.noise({
                    k: "pink",
                    flt: "lowpass",
                    fc: 2200,
                    fc1: 600,
                    t: .3,
                    a: .01,
                    d: .16,
                    g: .4
                })
            })
        }, {
            ...xn,
            loud: -21,
            len: .8,
            jitter: .06,
            variants: [{
                label: "苔背獾",
                v: 0
            }, {
                label: "霜晶巨鹿",
                v: 1
            }, {
                label: "炽焰巨熊",
                v: 2
            }, {
                label: "荧翅蛾",
                v: 5
            }]
        }),
        epic_roar: At("状态与系统", "史诗野怪现身", (n, t) => {
            t < .5 ? n.sub(.89, e => {
                const s = e.gain(.6);
                e.lfo(s.gain, 2.5, .35, 0, 1.1, 7), e.noise({
                    k: "pink",
                    flt: "bandpass",
                    fc: 500,
                    fc1: 1500,
                    fct: 1,
                    q: 1.2,
                    a: .9,
                    d: .12,
                    g: .9,
                    to: s
                }), e.noise({
                    k: "brown",
                    flt: "lowpass",
                    fc: 200,
                    a: .8,
                    d: .3,
                    g: .5
                }), fu(e, 1, 1), zy(e, 1.55, 1.1, 1)
            }) : n.sub(1, e => {
                e.osc({
                    f: 2200,
                    f1: 240,
                    ft: .95,
                    a: .5,
                    d: .5,
                    g: .12
                }), e.noise({
                    flt: "bandpass",
                    fc: 5e3,
                    fc1: 700,
                    fct: .95,
                    q: 2,
                    a: .85,
                    d: .1,
                    g: .5
                });
                const s = 1,
                    i = e.drive(3);
                e.osc({
                    f: 70,
                    f1: 24,
                    ft: .5,
                    t: s,
                    a: .004,
                    d: 1.4,
                    g: .9,
                    to: i
                }), e.noise({
                    k: "pink",
                    flt: "lowpass",
                    fc: 2200,
                    fc1: 160,
                    t: s,
                    a: .004,
                    d: 1.1,
                    g: .9,
                    to: i
                }), e.noise({
                    flt: "highpass",
                    fc: 3e3,
                    t: s + .03,
                    a: .05,
                    d: .9,
                    g: .2
                });
                for (let a = 0; a < 9; a++) {
                    const o = s + .25 + 1.3 * Math.pow(a / 9, .75);
                    e.noise({
                        flt: "bandpass",
                        fc: 400 + a * 70,
                        q: 2.2,
                        t: o,
                        a: .001,
                        d: .06,
                        g: .35
                    }), e.osc({
                        f: 120 + a * 9,
                        f1: 70,
                        t: o,
                        a: .002,
                        d: .07,
                        g: .3
                    })
                } [Kl, Zl, $r, ko, Ql].forEach((a, o) => e.fm({
                    f: a,
                    ratio: 1.41,
                    idx: 1.8,
                    idx1: .3,
                    t: s + 1.5 + o * .05,
                    a: .3,
                    h: .3,
                    d: .9,
                    g: .09
                })), e.osc({
                    f: 36.7,
                    t: s + 1.4,
                    a: .4,
                    h: .3,
                    d: 1,
                    g: .4
                })
            })
        }, {
            ...xn,
            loud: -14,
            len: 3.6,
            gap: 1,
            poly: 1,
            prio: 3,
            range: 400,
            rev: .34,
            variants: [{
                label: "河道巨龙",
                v: 0
            }, {
                label: "星陨巨灵",
                v: 1
            }]
        }),
        epic_fall: At("状态与系统", "史诗野怪倒下", (n, t) => {
            t < .5 ? n.sub(.85, e => {
                zy(e, 0, .75, .9, 1.25), e.noise({
                    flt: "highpass",
                    fc: 4e3,
                    t: .6,
                    a: .001,
                    d: .03,
                    g: .4
                }), e.scatter(7, .6, .25, i => e.ring(e.rr(2200, 5200), ga, {
                    t: i,
                    a: .001,
                    d: e.rr(.08, .2),
                    g: .1
                }));
                const s = e.drive(2.5);
                e.osc({
                    f: 64,
                    f1: 24,
                    ft: .5,
                    t: 1.25,
                    a: .004,
                    d: 1.2,
                    g: .8,
                    to: s
                }), e.noise({
                    k: "pink",
                    flt: "lowpass",
                    fc: 1500,
                    fc1: 140,
                    t: 1.25,
                    a: .004,
                    d: .9,
                    g: .8,
                    to: s
                }), fu(e, 1.8, .7), e.noise({
                    flt: "bandpass",
                    fc: 2500,
                    fc1: 7e3,
                    fct: 1.1,
                    q: 2,
                    t: 2,
                    a: .5,
                    d: .6,
                    g: .1
                }), [$r, ko, er, sg].forEach((i, a) => en(e, i, 2 + a * .12, .9, .5))
            }) : n.sub(1, e => {
                [0, .34, .68].forEach((a, o) => {
                    e.fm({
                        f: 660 - o * 110,
                        f1: 180,
                        ft: .5,
                        ratio: 1.41,
                        idx: 3,
                        idx1: .4,
                        t: a,
                        a: .002,
                        d: .5,
                        g: .3
                    }), e.noise({
                        flt: "bandpass",
                        fc: 2600,
                        q: 1.5,
                        t: a,
                        a: .001,
                        d: .03,
                        g: .5
                    })
                }), fu(e, 1, .8), fu(e, 1.3, .7);
                const s = e.drive(2.5);
                e.osc({
                    f: 58,
                    f1: 24,
                    ft: .6,
                    t: 1.6,
                    a: .01,
                    d: 1.3,
                    g: .8,
                    to: s
                }), e.noise({
                    k: "pink",
                    flt: "lowpass",
                    fc: 1300,
                    fc1: 140,
                    t: 1.6,
                    a: .05,
                    d: 1,
                    g: .8,
                    to: s
                }), e.scatter(10, 1.6, .9, a => e.noise({
                    flt: "bandpass",
                    fc: e.rr(300, 1100),
                    q: 2,
                    t: a,
                    a: .001,
                    d: e.rr(.05, .12),
                    g: e.rr(.15, .3)
                })), e.osc({
                    f: 300,
                    f1: 1800,
                    ft: .4,
                    t: 2.2,
                    a: .35,
                    d: .08,
                    g: .2
                }), [$r, ko, er].forEach(a => en(e, a, 2.6, 1, .6));
                const i = [86, 88, 91, 93, 96, 98].map(It);
                e.scatter(12, 2.6, .9, (a, o) => en(e, i[o % i.length], a, .6, .4))
            })
        }, {
            ...xn,
            loud: -13,
            len: 3.6,
            gap: 1,
            poly: 1,
            prio: 3,
            range: 400,
            rev: .32,
            variants: [{
                label: "河道巨龙",
                v: 0
            }, {
                label: "星陨巨灵",
                v: 1
            }]
        }),
        kill_player: At("状态与系统", "玩家完成击杀", n => {
            [$r, ko, er].forEach((t, e) => {
                Qi(n, t, e * .05, e === 2 ? .3 : .06, .9), en(n, t * 2, e * .05, .4, .5)
            }), n.noise({
                flt: "highpass",
                fc: 6e3,
                t: .1,
                a: .01,
                d: .4,
                g: .06
            })
        }, {
            ...xn,
            bus: "ui",
            loud: -17,
            len: .8,
            rev: .24
        }),
        kill_ally: At("状态与系统", "友方完成击杀", n => {
            en(n, ko, 0, .3, .6), en(n, er, .08, .5, .7)
        }, {
            ...xn,
            bus: "ui",
            loud: -25,
            len: .7,
            rev: .24
        }),
        kill_enemy: At("状态与系统", "敌方完成击杀", n => {
            zl(n, $r, 0, .1, .8), zl(n, Zl, .11, .3, .9), n.osc({
                f: 110,
                f1: 73,
                a: .01,
                d: .4,
                g: .2
            })
        }, {
            ...xn,
            bus: "ui",
            loud: -24,
            len: .7,
            rev: .24
        }),
        levelup_player: At("状态与系统", "玩家升级", n => {
            [ng, Yf, Ql, cu].forEach((e, s) => {
                en(n, e, s * .06, .6, .8), en(n, e / 2, s * .06, .4, .4)
            }), [Yf, Ql, cu, qS].forEach(e => en(n, e, .26, 1, .5));
            const t = n.filt("lowpass", 600, .8);
            n.ramp(t.frequency, [
                [0, 600],
                [.3, 2400],
                [1, 800]
            ]), [It(60), It(67), Dy].forEach((e, s) => n.osc({
                w: "softsaw",
                f: e,
                det: s * 7 - 7,
                a: .25,
                h: .1,
                d: .6,
                g: .14,
                to: t
            })), n.noise({
                flt: "bandpass",
                fc: 800,
                fc1: 7e3,
                q: 1.2,
                a: .26,
                d: .12,
                g: .18
            }), n.osc({
                f: 130.8,
                a: .1,
                d: .5,
                g: .3
            })
        }, {
            ...xn,
            bus: "ui",
            loud: -16,
            len: 1.5,
            rev: .3
        }),
        respawn_player: At("状态与系统", "玩家复活", n => {
            n.osc({
                f: 73.4,
                f1: 146.8,
                a: .35,
                d: .5,
                g: .6
            }), n.noise({
                flt: "bandpass",
                fc: 300,
                fc1: 5e3,
                q: 1.2,
                a: .4,
                d: .16,
                g: .4
            }), [$r, ko, er, It(90)].forEach((e, s) => en(n, e, .4 + s * .035, 1.1, .7));
            const t = n.filt("lowpass", 1800, .8);
            [Kl, Zl].forEach(e => n.osc({
                w: "softsaw",
                f: e,
                t: .38,
                a: .05,
                h: .2,
                d: .7,
                g: .16,
                to: t
            }))
        }, {
            ...xn,
            bus: "ui",
            loud: -17,
            len: 1.7,
            rev: .3
        }),
        coin: At("状态与系统", "补兵金币", (n, t) => {
            const e = 1 + t * .25;
            n.noise({
                flt: "highpass",
                fc: 6e3,
                a: .001,
                d: .006,
                g: .3
            }), n.ring(1976 * e, pl, {
                a: .001,
                d: .2,
                g: .28
            }), n.ring(2637 * e, pl, {
                t: .055,
                a: .001,
                d: .34,
                g: .3
            })
        }, {
            ...xn,
            bus: "ui",
            loud: -20,
            len: .5,
            gap: .07,
            poly: 3,
            group: "coin",
            jitter: .02,
            rev: .14
        }),
        coin_big: At("状态与系统", "大额金币", n => {
            n.osc({
                f: 180,
                f1: 90,
                a: .002,
                d: .1,
                g: .3
            }), n.scatter(7, 0, .3, (t, e) => n.ring(1760 * (1 + e * .09), pl, {
                t,
                a: .001,
                d: n.rr(.15, .3),
                g: .16
            })), n.ring(3520, pl, {
                t: .32,
                a: .001,
                d: .45,
                g: .2
            }), n.noise({
                flt: "highpass",
                fc: 7e3,
                a: .02,
                d: .35,
                g: .06
            })
        }, {
            ...xn,
            bus: "ui",
            loud: -19,
            len: .9,
            gap: .2,
            rev: .16
        }),
        buy: At("状态与系统", "购买装备", n => {
            [0, .045, .09].forEach((t, e) => n.ring(2637 / (1 + e * .12), pl, {
                t,
                a: .001,
                d: .12,
                g: .18
            })), n.osc({
                f: 200,
                f1: 120,
                t: .1,
                a: .002,
                d: .08,
                g: .4
            }), en(n, ko, .14, .4, .8), en(n, er, .22, .6, .9)
        }, {
            ...xn,
            bus: "ui",
            loud: -19,
            len: .9,
            gap: .25,
            group: "buy",
            rev: .18
        }),
        reject: At("状态与系统", "操作被拒绝", n => {
            const t = n.filt("lowpass", 1100, 1);
            n.osc({
                w: "softsq",
                f: 247,
                a: .004,
                d: .07,
                g: .5,
                to: t
            }), n.osc({
                w: "softsq",
                f: 233,
                t: .09,
                a: .004,
                d: .1,
                g: .5,
                to: t
            })
        }, {
            ...xn,
            bus: "ui",
            loud: -26,
            len: .3,
            gap: .25,
            group: "error",
            rev: .04
        }),
        recall_channel: At("状态与系统", "回城引导(持续)", n => {
            const t = Math.max(1, n.dur),
                e = n.gain(1);
            n.lfo(e.gain, 3, .3, 0, t + .3, 9);
            const s = n.filt("lowpass", 500, 1.2, e);
            n.ramp(s.frequency, [
                [0, 500],
                [t, 2600]
            ]), n.osc({
                w: "softsaw",
                f: 146.8,
                f1: 220,
                ft: t,
                a: t * .95,
                d: .15,
                g: .5,
                to: s
            }), n.osc({
                w: "softsaw",
                f: 220.5,
                f1: 330,
                ft: t,
                a: t * .95,
                d: .15,
                g: .35,
                to: s
            }), n.noise({
                flt: "bandpass",
                fc: 1200,
                fc1: 5e3,
                fct: t,
                q: 2,
                a: t * .95,
                d: .15,
                g: .14,
                to: e
            });
            const i = [74, 76, 79, 81, 84, 86, 88, 91, 93, 96],
                a = Math.min(i.length, Math.floor(t / .5));
            for (let o = 0; o < a; o++) n.fm({
                f: It(i[o + i.length - a]),
                ratio: 3.01,
                idx: 1.5,
                idx1: .05,
                t: o * .5 + .25,
                a: .002,
                d: .4,
                g: .08 + o * .012
            })
        }, {
            ...xn,
            bus: "ui",
            loud: -24,
            len: 5,
            gap: .5,
            poly: 1,
            rev: .24
        })
    },
    nr = {
        bus: "ui",
        loud: -25,
        len: .3,
        gap: .03,
        poly: 2,
        prio: 2,
        jitter: 0,
        rev: .08
    },
    YS = {
        ui_click: At("界面", "点击", n => {
            n.osc({
                f: 1250,
                f1: 800,
                a: .001,
                d: .035,
                g: .5
            }), n.noise({
                flt: "highpass",
                fc: 4e3,
                a: .001,
                d: .005,
                g: .3
            }), n.osc({
                w: "triangle",
                f: 400,
                a: .001,
                d: .03,
                g: .2
            })
        }, {
            ...nr,
            len: .15
        }),
        ui_hover: At("界面", "悬停", n => {
            n.osc({
                f: 2200,
                a: .002,
                d: .018,
                g: .4
            }), n.osc({
                f: 3300,
                a: .002,
                d: .012,
                g: .12
            })
        }, {
            ...nr,
            loud: -36,
            len: .1,
            gap: .05,
            prio: 0,
            rev: .04
        }),
        ui_confirm: At("界面", "确认", n => {
            en(n, It(86), 0, .3, .8), en(n, It(93), .065, .45, .9), n.osc({
                f: 220,
                f1: 147,
                a: .002,
                d: .06,
                g: .2
            })
        }, {
            ...nr,
            loud: -22,
            len: .6,
            gap: .08,
            rev: .16
        }),
        ui_back: At("界面", "返回", n => {
            en(n, It(81), 0, .2, .7), en(n, It(76), .06, .3, .6), n.noise({
                flt: "bandpass",
                fc: 2400,
                fc1: 900,
                q: 2,
                a: .01,
                d: .08,
                g: .08
            })
        }, {
            ...nr,
            loud: -25,
            len: .45,
            gap: .08,
            rev: .12
        }),
        ui_select: At("界面", "选中", n => {
            n.osc({
                w: "triangle",
                f: 1320,
                a: .002,
                d: .16,
                g: .4
            }), en(n, It(88), 0, .3, .7), n.noise({
                flt: "bandpass",
                fc: 1500,
                fc1: 5e3,
                q: 2,
                a: .02,
                d: .06,
                g: .1
            }), n.osc({
                f: 147,
                a: .002,
                d: .08,
                g: .3
            })
        }, {
            ...nr,
            loud: -22,
            len: .45,
            gap: .06,
            rev: .16
        }),
        ui_buy: At("界面", "购买", n => {
            [0, .045, .09].forEach((t, e) => n.ring(2637 / (1 + e * .12), pl, {
                t,
                a: .001,
                d: .12,
                g: .18
            })), n.osc({
                f: 200,
                f1: 120,
                t: .1,
                a: .002,
                d: .08,
                g: .4
            }), en(n, It(81), .14, .4, .8), en(n, It(86), .22, .6, .9)
        }, {
            ...nr,
            loud: -19,
            len: .9,
            gap: .25,
            group: "buy",
            rev: .18
        }),
        ui_error: At("界面", "错误", n => {
            const t = n.filt("lowpass", 1e3, 1);
            n.osc({
                w: "softsq",
                f: 220,
                a: .004,
                d: .07,
                g: .6,
                to: t
            }), n.osc({
                w: "softsq",
                f: 207.6,
                t: .1,
                a: .004,
                d: .12,
                g: .6,
                to: t
            }), n.noise({
                flt: "bandpass",
                fc: 500,
                q: 1,
                a: .002,
                d: .03,
                g: .15
            })
        }, {
            ...nr,
            loud: -24,
            len: .35,
            gap: .25,
            group: "error",
            rev: .04
        }),
        ui_ready: At("界面", "就绪", n => {
            [74, 81, 86, 90].forEach((e, s) => en(n, It(e), s * .05, .7, .8));
            const t = n.filt("lowpass", 2200, .8);
            [62, 69].forEach(e => n.osc({
                w: "softsaw",
                f: It(e),
                t: .15,
                a: .04,
                h: .1,
                d: .5,
                g: .14,
                to: t
            })), n.noise({
                flt: "highpass",
                fc: 6e3,
                t: .12,
                a: .02,
                d: .4,
                g: .05
            })
        }, {
            ...nr,
            loud: -19,
            len: 1.1,
            gap: .2,
            rev: .26
        }),
        ui_countdown: At("界面", "倒计时", n => {
            n.osc({
                f: 880,
                a: .001,
                d: .07,
                g: .6
            }), n.osc({
                w: "triangle",
                f: 1760,
                a: .001,
                d: .03,
                g: .2
            }), n.noise({
                flt: "bandpass",
                fc: 2500,
                q: 2,
                a: .001,
                d: .012,
                g: .2
            })
        }, {
            ...nr,
            loud: -22,
            len: .25,
            gap: .2,
            rev: .14
        })
    },
    r1 = {
        ...FS,
        ...GS,
        ...XS,
        ...zS,
        ...YS
    };
function KS(n) {
    return VS[n] ?? 1
}
