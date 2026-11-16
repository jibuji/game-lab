// GENERATED FILE — mechanical port of music tracks: menu chord/melody tables aT/oT/rT/I1 + track lT + battle tables Fy..dT/tc/hT/uT + perc grids $y..mT + track gT + victory xT/yT/vT + defeat bT/_T/wT + director Ky (bundle 8279-8881).
// Source: recon/original/bundle.pretty.js parts 8279-8881
// (regenerate with: node tools/gen-audio.mjs). Minified identifiers are kept
// verbatim so the bundle text stays diffable; behavior parity is the goal.
// @ts-nocheck
import { It } from "../patch";
import { cm, eT, fm, iT, nT, sT } from "../music";
import { $3, A0, J6, Lo, MS, My, Nl, Q6, Qi, SS, Sl, TS, Ym, en, kS, rm, tM, wy, zl } from "./instruments";

export { aT };
export { oT };
export { rT };
export { I1 };
export { lT };
export { Fy };
export { Uy };
export { Oy };
export { du };
export { By };
export { Hy };
export { cT };
export { fT };
export { dT };
export { tc };
export { hT };
export { uT };
export { $y };
export { Gy };
export { Vy };
export { Wy };
export { ig };
export { jy };
export { qy };
export { pT };
export { mT };
export { gT };
export { xT };
export { yT };
export { Xy };
export { vT };
export { bT };
export { _T };
export { Yy };
export { wT };
export { Ky };

const aT = [{
        bass: 41,
        pad: [57, 60, 64, 67]
    }, {
        bass: 41,
        pad: [55, 59, 62, 67]
    }, {
        bass: 40,
        pad: [55, 59, 62, 64]
    }, {
        bass: 45,
        pad: [55, 59, 60, 64]
    }, {
        bass: 41,
        pad: [57, 60, 64, 67]
    }, {
        bass: 43,
        pad: [55, 59, 62, 64]
    }, {
        bass: 45,
        pad: [55, 59, 60, 64]
    }, {
        bass: 40,
        pad: [55, 60, 62, 64]
    }, {
        bass: 38,
        pad: [53, 57, 60, 64]
    }, {
        bass: 40,
        pad: [55, 59, 62, 64]
    }, {
        bass: 41,
        pad: [57, 59, 60, 64]
    }, {
        bass: 43,
        pad: [59, 62, 64, 67]
    }, {
        bass: 38,
        pad: [53, 57, 60, 64]
    }, {
        bass: 40,
        pad: [55, 59, 62, 64]
    }, {
        bass: 41,
        pad: [57, 60, 64, 67]
    }, {
        bass: 43,
        pad: [55, 60, 62, 67]
    }],
    oT = [
        [0, 74, 2, .8],
        [2, 81, 3, .9],
        [5, 79, 1, .6],
        [6, 77, 2, .7],
        [8, 76, 2, .7],
        [10, 72, 2, .6],
        [12, 74, 4, .8],
        [16, 76, 2, .75],
        [18, 83, 3, .85],
        [21, 81, 1, .6],
        [22, 79, 2, .7],
        [24, 76, 2, .65],
        [26, 74, 2, .55],
        [28, 76, 4, .7],
        [32, 81, 2, .8],
        [34, 84, 3, .9],
        [37, 83, 1, .65],
        [38, 81, 2, .7],
        [40, 79, 3, .75],
        [43, 76, 1, .55],
        [44, 79, 4, .7],
        [48, 81, 6, .8],
        [54, 79, 2, .6],
        [56, 76, 8, .7],
        [64, 77, 3, .7],
        [67, 76, 1, .5],
        [68, 74, 4, .65],
        [72, 79, 3, .72],
        [75, 77, 1, .5],
        [76, 76, 4, .65],
        [80, 81, 3, .78],
        [83, 79, 1, .55],
        [84, 83, 4, .75],
        [88, 86, 4, .85],
        [92, 83, 2, .65],
        [94, 79, 2, .6],
        [96, 77, 3, .7],
        [99, 76, 1, .5],
        [100, 74, 2, .6],
        [102, 81, 2, .7],
        [104, 79, 6, .72],
        [110, 76, 2, .55],
        [112, 76, 2, .7],
        [114, 72, 2, .6],
        [116, 74, 4, .75],
        [120, 79, 4, .65],
        [124, 71, 2, .5],
        [126, 72, 2, .55]
    ],
    rT = cm(oT, 128),
    I1 = [
        [0, 1, 2, 3, 2, 1, 2, 3],
        [0, 2, 1, 3, 0, 2, 3, 1],
        [3, 2, 1, 0, 1, 2, 3, 2]
    ];
class lT extends fm {
    cPad = this.chan("cPad", .51, {
        rev: .4
    });
    cBass = this.chan("cBass", .24, {
        rev: .1
    });
    cBell = this.chan("cBell", 1, {
        rev: .55,
        dly: .4
    });
    cFlute = this.chan("cFlute", .64, {
        rev: .5,
        dly: .25,
        pan: .15
    });
    cArp = this.chan("cArp", 1.24, {
        rev: .35,
        dly: .35,
        pan: -.25
    });
    cStarL = this.chan("cStarL", 1.14, {
        rev: .7,
        dly: .3,
        pan: -.6
    });
    cStarR = this.chan("cStarR", 1.14, {
        rev: .7,
        dly: .3,
        pan: .6
    });
    constructor(t, e) {
        super(t, e, 60 / 66 * .75)
    }
    stepDur() {
        return 60 / 66 / 2
    }
    onStep(t, e, s) {
        const i = Math.floor(t / 128),
            a = t % 128,
            o = a >> 3,
            r = a & 7,
            l = aT[o],
            c = o === 15;
        if (r === 0) {
            const d = c ? s * 4 : s * 8;
            this.play(this.cPad, e, h => Nl(h, l.pad.map(It), 0, d, .9)), this.play(this.cBass, e, h => A0(h, It(l.bass), 0, s * 7, .7))
        }
        if (c && r === 4 && this.play(this.cPad, e, d => Nl(d, [55, 59, 62, 67].map(It), 0, s * 4, .9)), r === 4 && o % 2 === 1 && !c && this.play(this.cBass, e, d => A0(d, It(l.bass + 7), 0, s * 3, .4)), !(i % 4 === 2 && o < 4))
            for (const d of rT[a]) {
                const h = d[2] * s;
                i % 2 === 0 ? this.play(this.cBell, e, u => en(u, It(d[1]), 0, Math.max(1.6, h * 1.5), d[3])) : this.play(this.cFlute, e, u => J6(u, It(d[1] - 12), 0, h * .95, d[3]))
            }
        if (i > 0 || o >= 4) {
            const d = I1[(i + (o >> 2)) % I1.length],
                h = l.pad[d[r]] + 12,
                u = r % 2 === 0 ? .55 : .38;
            this.play(this.cArp, e, m => Q6(m, It(h), 0, .5, u))
        }
        if (this.rnd() < .17) {
            const d = l.pad[Math.floor(this.rnd() * l.pad.length)] + 24 + (this.rnd() < .3 ? 12 : 0),
                h = this.rnd() * s * .6,
                u = .15 + this.rnd() * .22;
            this.play(this.rnd() < .5 ? this.cStarL : this.cStarR, e, m => en(m, It(d), h, 1.3, u))
        }
    }
}
const Fy = {
        bass: 38,
        pad: [53, 57, 62, 64]
    },
    Uy = {
        bass: 36,
        pad: [52, 55, 60, 62]
    },
    Oy = {
        bass: 35,
        pad: [55, 57, 59, 62]
    },
    du = {
        bass: 33,
        pad: [55, 57, 60, 64]
    },
    By = {
        bass: 41,
        pad: [53, 57, 60, 64]
    },
    Hy = {
        bass: 43,
        pad: [55, 59, 62, 64]
    },
    cT = {
        bass: 33,
        pad: [57, 62, 64, 65]
    },
    fT = {
        bass: 33,
        pad: [57, 62, 64, 69]
    },
    dT = [Fy, Fy, Uy, Uy, Oy, Oy, du, du, By, Hy, du, du, By, Hy, cT, fT],
    tc = [2, 0, 2, 0, 2, 0, 2, 0, 1, 1, 2, 0, 1, 1, 1, 1],
    hT = [
        [0, 74, 4, .85],
        [4, 81, 6, .95],
        [10, 79, 2, .7],
        [12, 77, 4, .8],
        [16, 76, 4, .8],
        [20, 72, 4, .7],
        [24, 74, 8, .85],
        [32, 76, 4, .8],
        [36, 79, 6, .9],
        [42, 76, 2, .65],
        [44, 74, 4, .75],
        [48, 72, 4, .7],
        [52, 74, 4, .75],
        [56, 76, 8, .8],
        [64, 74, 4, .8],
        [68, 83, 6, .95],
        [74, 81, 2, .7],
        [76, 79, 4, .8],
        [80, 81, 4, .8],
        [84, 83, 4, .85],
        [88, 86, 8, .95],
        [96, 84, 6, .95],
        [102, 83, 2, .7],
        [104, 81, 4, .8],
        [108, 79, 4, .75],
        [112, 81, 6, .85],
        [118, 76, 2, .65],
        [120, 81, 8, .85],
        [128, 81, 3, .9],
        [131, 81, 3, .8],
        [134, 84, 2, .85],
        [136, 81, 4, .85],
        [140, 77, 4, .75],
        [144, 83, 3, .9],
        [147, 83, 3, .8],
        [150, 86, 2, .85],
        [152, 83, 4, .85],
        [156, 79, 4, .75],
        [160, 84, 3, .92],
        [163, 84, 3, .82],
        [166, 88, 2, .9],
        [168, 86, 4, .88],
        [172, 84, 4, .8],
        [176, 81, 8, .85],
        [188, 76, 2, .65],
        [190, 79, 2, .7],
        [192, 81, 3, .9],
        [195, 81, 3, .8],
        [198, 84, 2, .85],
        [200, 81, 4, .85],
        [204, 77, 4, .75],
        [208, 83, 3, .9],
        [211, 83, 3, .8],
        [214, 86, 2, .85],
        [216, 88, 4, .92],
        [220, 86, 4, .85],
        [224, 89, 6, 1],
        [230, 88, 2, .8],
        [232, 86, 4, .9],
        [236, 81, 4, .8],
        [240, 81, 4, .8],
        [244, 76, 4, .7],
        [248, 81, 8, .9]
    ],
    uT = cm(hT, 256),
    $y = [.8, 0, 0, 0, 0, 0, 0, 0, 0, 0, .5, 0, 0, 0, 0, 0],
    Gy = [0, 0, 0, 0, .6, 0, 0, 0, 0, 0, 0, 0, .6, 0, 0, .25],
    Vy = [.4, 0, .28, 0, .4, 0, .28, .14, .4, 0, .28, 0, .4, 0, .28, .14],
    Wy = [1, 0, 0, 0, 0, 0, .6, 0, .9, 0, .5, 0, 0, 0, 0, 0],
    ig = [0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 0, 0, 1, 0, 0, .3],
    jy = [1, 0, 0, .7, 0, 0, .8, 0, 1, 0, 0, .6, 0, 0, .75, 0],
    qy = [0, 0, .4, 0, 0, .4, 0, 0, 0, 0, .4, 0, .5, 0, 0, .45],
    pT = [.5, .2, .35, .2, .5, .2, .35, .25, .5, .2, .35, .2, .5, .2, .4, .3],
    mT = [0, 0, 12, 0, 0, 12, 0, 7];
class gT extends fm {
    lExplore = this.layer(1);
    lCombat = this.layer(0);
    I = 0;
    tension = 0;
    applied = -1;
    cPad = this.chan("cPad", .51, {
        rev: .35
    });
    eBass = this.chan("eBass", .21, {
        layer: this.lExplore
    });
    eArp = this.chan("eArp", 1.34, {
        layer: this.lExplore,
        rev: .3,
        dly: .35,
        pan: -.3
    });
    eBell = this.chan("eBell", 1.24, {
        layer: this.lExplore,
        rev: .5,
        dly: .35,
        pan: .2
    });
    eFlute = this.chan("eFlute", .6, {
        layer: this.lExplore,
        rev: .45,
        dly: .2,
        pan: .1
    });
    ePerc = this.chan("ePerc", .7, {
        layer: this.lExplore,
        rev: .15
    });
    cBass = this.chan("cBass", .35, {
        layer: this.lCombat
    });
    cDrum = this.chan("cDrum", .4, {
        layer: this.lCombat,
        rev: .16
    });
    cSnare = this.chan("cSnare", .7, {
        layer: this.lCombat,
        rev: .22,
        pan: -.1
    });
    cHat = this.chan("cHat", 1.8, {
        layer: this.lCombat,
        rev: .08,
        pan: .25
    });
    cStr = this.chan("cStr", 1.28, {
        layer: this.lCombat,
        rev: .25,
        pan: -.2
    });
    cBrass = this.chan("cBrass", .4, {
        layer: this.lCombat,
        rev: .35,
        dly: .12
    });
    cLow = this.chan("cLow", .37, {
        layer: this.lCombat,
        rev: .3
    });
    constructor(t, e) {
        super(t, e, 60 / 108 * .75)
    }
    mood(t, e) {
        this.I = t, this.tension = e, !(Math.abs(t - this.applied) < .01) && (this.applied = t, this.setLayer(this.lExplore, Math.cos(t * Math.PI / 2), .15), this.setLayer(this.lCombat, Math.sin(t * Math.PI / 2), .15))
    }
    stepDur() {
        return 60 / (108 * (1 + .07 * this.tension)) / 4
    }
    onStep(t, e, s) {
        const i = Math.floor(t / 256),
            a = t % 256,
            o = a >> 4,
            r = a & 15,
            l = o >> 3,
            c = dT[o],
            f = this.I > .04,
            d = this.I < .97,
            h = o === 7 || o === 15,
            u = () => (this.rnd() - .5) * .006;
        if (r === 0 && tc[o] > 0) {
            const y = s * 16 * tc[o];
            this.play(this.cPad, e, v => Nl(v, c.pad.map(It), 0, y, .85, 1 + this.I * .6))
        }
        const m = i % 4,
            x = m === 0 || m === 3 || (m === 1 ? l === 1 : l === 0),
            p = m === 3 && l === 1,
            g = x ? uT[a] : null;
        if (d) {
            if (r === 0 && tc[o] > 0) {
                const y = s * 16 * tc[o];
                this.play(this.eBass, e, v => A0(v, It(c.bass), 0, y * .85, .75))
            }
            if (r === 14 && (o === 15 || tc[o + 1] > 0) && this.play(this.eBass, e, y => A0(y, It(c.bass + 12), 0, s * 1.6, .45, .3)), (r & 1) === 0 && (i > 0 || o >= 2)) {
                const y = I1[(i + l) % I1.length],
                    v = c.pad[y[r >> 1]] + 12;
                this.play(this.eArp, e + u(), _ => Q6(_, It(v), 0, .32, (r & 3) === 0 ? .6 : .42))
            }
            if ($y[r] > 0 && this.play(this.ePerc, e, y => My(y, 0, $y[r] * .55)), Gy[r] > 0 && this.play(this.ePerc, e + u(), y => TS(y, 0, Gy[r])), Vy[r] > 0 && this.play(this.ePerc, e + u(), y => SS(y, 0, Vy[r] * (.85 + this.rnd() * .3))), g)
                for (const y of g) {
                    const v = y[2] * s;
                    m === 2 ? this.play(this.eFlute, e, _ => J6(_, It(y[1] - 12), 0, v * .92, y[3])) : this.play(this.eBell, e, _ => en(_, It(y[1]), 0, Math.max(.9, v * 1.4), y[3] * .9))
                }
        }
        if (f) {
            if ((r & 1) === 0) {
                const v = (c.bass < 36 ? c.bass + 12 : c.bass) + mT[r >> 1];
                this.play(this.cBass, e, _ => A0(_, It(v), 0, s * 1.5, (r & 3) === 0 ? .85 : .65, .8))
            }
            const y = h && r >= 12;
            if (Wy[r] > 0 && !y && this.play(this.cDrum, e, v => My(v, 0, Wy[r])), jy[r] > 0 && !y && this.play(this.cDrum, e + u(), v => Ym(v, 0, jy[r] * (.9 + this.rnd() * .15), 1)), qy[r] > 0 && !y && this.play(this.cDrum, e + u(), v => Ym(v, 0, qy[r], 1.5)), ig[r] > 0 && !y && this.play(this.cSnare, e, v => {
                    Sl(v, 0, ig[r]), ig[r] === 1 && MS(v, 0, .7)
                }), y && this.play(this.cDrum, e, v => Ym(v, 0, .5 + (r - 12) * .17, r % 2 ? 1.5 : 1.2)), this.play(this.cHat, e + u(), v => kS(v, 0, pT[r] * (.85 + this.rnd() * .3), r === 14 && (o & 1) === 1)), (r & 3) !== 1) {
                const v = r >> 2,
                    _ = c.pad[[0, 2, 1, 3][v]] + (v === 3 ? 12 : 0);
                this.play(this.cStr, e + u(), k => wy(k, It(_), 0, .14, (r & 3) === 0 ? .85 : .55))
            }
            if (r === 0 && tc[o] > 0 && this.play(this.cLow, e, v => {
                    Qi(v, It(c.bass + 12), 0, s * 6, .8, .7), Qi(v, It(c.bass + 19), 0, s * 6, .6, .7), Lo(v, It(c.bass), 0, .7)
                }), r === 0 && (o === 0 || o === 8) && this.play(this.cDrum, e, v => rm(v, 0, .55, 1.8)), h && r === 8 && this.play(this.cDrum, e, v => tM(v, 0, s * 8, .7)), g)
                for (const v of g) {
                    const _ = v[2] * s;
                    this.play(this.cBrass, e, k => {
                        Qi(k, It(v[1] - 12), 0, _ * .9, v[3]), p && Qi(k, It(iT(v[1]) - 12), 0, _ * .9, v[3] * .6)
                    })
                }
            if (this.tension > .25) {
                const v = (r & 2) === 0 ? 81 : 86,
                    _ = (.2 + .35 * this.tension) * ((r & 3) === 0 ? 1 : .7);
                this.play(this.cStr, e, k => wy(k, It(v), 0, .09, _))
            }
        }
    }
}
const xT = [
        [4, 74, 1, .9],
        [5, 74, 1, .85],
        [6, 81, 3, 1],
        [9, 79, 1, .8],
        [10, 78, 2, .9],
        [12, 76, 1, .85],
        [13, 78, 1, .85],
        [14, 79, 2, .9],
        [16, 81, 4, .95],
        [20, 83, 2, .95],
        [22, 81, 1, .85],
        [23, 83, 1, .9],
        [24, 85, 2, .95],
        [26, 86, 10, 1]
    ],
    yT = [
        [0, 38, [50, 57, 62, 66], 12],
        [12, 43, [55, 59, 62, 67], 4],
        [16, 45, [57, 61, 64, 69], 4],
        [20, 43, [55, 59, 62, 67], 4],
        [24, 45, [57, 61, 64, 69], 2],
        [26, 38, [50, 57, 62, 66, 69, 74], 12]
    ],
    Xy = 36;
class vT extends fm {
    cPad = this.chan("cPad", .41, {
        rev: .4
    });
    cBrass = this.chan("cBrass", .4, {
        rev: .4,
        dly: .12
    });
    cBell = this.chan("cBell", 1.16, {
        rev: .55,
        dly: .3
    });
    cBass = this.chan("cBass", .29);
    cDrum = this.chan("cDrum", .66, {
        rev: .2
    });
    mel = cm(xT, 40);
    constructor(t, e) {
        super(t, e, 60 / 132 * .75)
    }
    stepDur() {
        return 60 / 132 / 2
    }
    onStep(t, e, s) {
        if (t < Xy) {
            t < 4 && (this.play(this.cDrum, e, a => {
                Sl(a, 0, .35 + t * .12), Sl(a, s / 2, .4 + t * .12)
            }), t === 0 && this.play(this.cDrum, e, a => tM(a, 0, s * 4, .8)));
            for (const a of yT) {
                if (a[0] !== t) continue;
                const o = a[3] * s,
                    r = t === 26;
                this.play(this.cPad, e, l => {
                    Nl(l, a[2].map(It), 0, o, .9, 1.4), r && $3(l, [62, 66, 69, 74].map(It), 0, o, .55)
                }), this.play(this.cBass, e, l => A0(l, It(a[1]), 0, o * .9, .8, .4)), t > 0 && this.play(this.cDrum, e, l => Lo(l, It(a[1]), 0, r ? .8 : .6)), (t === 4 || r) && this.play(this.cDrum, e, l => rm(l, 0, r ? .8 : .5, r ? 2.6 : 1.5))
            }
            t >= 4 && t < 26 && (this.play(this.cDrum, e, a => Sl(a, 0, t % 2 === 0 ? .5 : .28)), t % 4 === 3 && this.play(this.cDrum, e, a => Sl(a, s / 2, .25)));
            for (const a of this.mel[t]) {
                const o = a[2] * s;
                this.play(this.cBrass, e, r => {
                    Qi(r, It(a[1]), 0, o * .92, a[3], 1.1), Qi(r, It(a[1] - 12), 0, o * .92, a[3] * .7, .9)
                }), this.play(this.cBell, e, r => en(r, It(a[1] + 12), 0, Math.max(.8, o), a[3] * .6))
            }
            t >= 27 && t <= 31 && this.play(this.cBell, e, a => en(a, It([78, 81, 86, 90, 93][t - 27]), 0, 1.6, .6));
            return
        }
        if ((t - Xy) % 16 === 0 && (this.play(this.cPad, e, a => Nl(a, [50, 57, 62, 66, 69, 76].map(It), 0, s * 17, .6, 1.1)), this.play(this.cBass, e, a => A0(a, It(38), 0, s * 14, .4))), this.rnd() < .22) {
            const a = [74, 76, 78, 81, 83, 86, 88, 90][Math.floor(this.rnd() * 8)],
                o = .18 + this.rnd() * .2;
            this.play(this.cBell, e, r => en(r, It(a), 0, 1.6, o))
        }
    }
}
const bT = [
        [1, 69, 3, .8],
        [4, 67, 2, .7],
        [6, 65, 2, .7],
        [8, 62, 3, .75],
        [11, 64, 1, .6],
        [12, 65, 4, .75],
        [16, 67, 3, .8],
        [19, 65, 1, .65],
        [20, 64, 4, .7],
        [24, 62, 8, .8]
    ],
    _T = [
        [0, 38, [50, 57, 62, 65], 8],
        [8, 34, [53, 58, 62, 65], 8],
        [16, 31, [55, 58, 62], 4],
        [20, 33, [57, 62, 64], 4],
        [24, 38, [50, 57, 62, 64, 65], 8]
    ],
    Yy = 32;
class wT extends fm {
    cPad = this.chan("cPad", .62, {
        rev: .45
    });
    cHorn = this.chan("cHorn", .63, {
        rev: .5,
        dly: .2
    });
    cBell = this.chan("cBell", 1.02, {
        rev: .6,
        dly: .3
    });
    cBass = this.chan("cBass", .21);
    cDrum = this.chan("cDrum", .55, {
        rev: .25
    });
    mel = cm(bT, 32);
    constructor(t, e) {
        super(t, e, 60 / 100 * 1.5)
    }
    stepDur() {
        return 60 / 100 / 2
    }
    onStep(t, e, s) {
        if (t < Yy) {
            for (const a of _T) {
                if (a[0] !== t) continue;
                const o = a[3] * s;
                this.play(this.cPad, e, r => Nl(r, a[2].map(It), 0, o, .9, .7)), this.play(this.cBass, e, r => A0(r, It(a[1]), 0, o * .9, .75)), this.play(this.cDrum, e, r => Lo(r, It(a[1] < 36 ? a[1] + 12 : a[1]), 0, t === 0 || t === 24 ? .8 : .5))
            }
            for (const a of this.mel[t]) {
                const o = a[2] * s;
                this.play(this.cHorn, e, r => {
                    zl(r, It(a[1]), 0, o * .95, a[3]), zl(r, It(a[1] - 12), 0, o * .95, a[3] * .5)
                })
            }(t === 24 || t === 28) && this.play(this.cBell, e, a => en(a, It(50), 0, 2.6, .7));
            return
        }
        const i = t - Yy;
        i % 16 === 0 && this.play(this.cPad, e, a => Nl(a, [38, 45, 50, 57, 64].map(It), 0, s * 17, .7, .6)), i % 32 === 8 && this.play(this.cBell, e, a => en(a, It(62), 0, 3, .3))
    }
}
class Ky {
    static solo = null;
    m;
    cur = null;
    name = "none";
    dying = [];
    I = 0;
    tension = 0;
    constructor(t) {
        this.m = t
    }
    get track() {
        return this.name
    }
    get channels() {
        return this.cur ? [...new Set(this.cur.chanNames)] : []
    }
    setTrack(t) {
        if (t === this.name) return;
        const e = this.m.now(),
            s = t === "victory" || t === "defeat";
        if (this.cur) {
            const o = s ? .12 : .45;
            this.cur.fade(0, o), this.cur.killAt = e + o * 6 + 2.5, this.dying.push(this.cur), this.cur = null
        }
        if (this.name = t, t === "none") return;
        const i = e + (s ? sT : nT),
            a = t === "menu" ? new lT(this.m, i) : t === "battle" ? new gT(this.m, i) : t === "victory" ? new vT(this.m, i) : new wT(this.m, i);
        a.mood(this.I, this.tension), a.fade(1, s ? .02 : .3), this.cur = a
    }
    setMood(t, e) {
        this.I = t, this.tension = e, this.cur?.mood(t, e)
    }
    tick(t = eT) {
        const e = this.m.now();
        this.cur?.schedule(e, t), this.dying.length && (this.dying = this.dying.filter(s => s.killAt > e ? !0 : (s.dispose(), !1)))
    }
    dispose() {
        this.cur?.dispose();
        for (const t of this.dying) t.dispose();
        this.cur = null, this.dying.length = 0, this.name = "none"
    }
}
