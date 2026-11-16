// GENERATED FILE — mechanical port of music instrument helpers: horn Qi/zl + bell en + arp Q6 + pad Nl + bass A0 + flute J6 + strum wy + shimmer $3 + kick My + boom Ym + snare Sl/MS + hat kS + ride SS + tick TS + roll rm + swell tM + timp Lo (bundle 315-859).
// Source: recon/original/bundle.pretty.js parts 315-859
// (regenerate with: node tools/gen-audio.mjs). Minified identifiers are kept
// verbatim so the bundle text stays diffable; behavior parity is the goal.
// @ts-nocheck


export { Qi };
export { zl };
export { en };
export { Q6 };
export { Nl };
export { A0 };
export { J6 };
export { wy };
export { $3 };
export { My };
export { Ym };
export { Sl };
export { MS };
export { kS };
export { SS };
export { TS };
export { rm };
export { tM };
export { Lo };

function Qi(n, t, e, s, i, a = 1, o) {
    const r = n.filt("lowpass", 420, 1.1, o),
        l = 2500 * a * (.55 + .45 * i);
    n.ramp(r.frequency, [
        [e, 420],
        [e + .045, l],
        [e + .22, l * .62],
        [e + Math.max(.3, s + .1), l * .45]
    ]);
    const c = Math.max(0, s - .06);
    n.osc({
        w: "softsaw",
        f: t,
        det: -7,
        t: e,
        a: .022,
        h: c,
        d: .16,
        g: .2 * i,
        to: r
    }), n.osc({
        w: "softsaw",
        f: t,
        det: 8,
        t: e + .003,
        a: .03,
        h: c,
        d: .16,
        g: .2 * i,
        to: r
    }), n.osc({
        w: "softsq",
        f: t / 2,
        t: e,
        a: .03,
        h: c,
        d: .14,
        g: .07 * i,
        to: r
    })
}

function zl(n, t, e, s, i, a) {
    const o = n.filt("lowpass", 380, .9, a),
        r = 2100 * (.6 + .4 * i);
    n.ramp(o.frequency, [
        [e, 380],
        [e + .09, r],
        [e + Math.max(.3, s + .15), r * .6]
    ]);
    const l = Math.max(0, s - .1);
    n.osc({
        w: "softsaw",
        f: t,
        det: -5,
        t: e,
        a: .06,
        h: l,
        d: .22,
        g: .2 * i,
        vib: 7,
        vr: 5,
        vd: .25,
        to: o
    }), n.osc({
        w: "reed",
        f: t,
        det: 6,
        t: e,
        a: .07,
        h: l,
        d: .22,
        g: .12 * i,
        to: o
    })
}

function en(n, t, e, s, i, a) {
    n.fm({
        f: t,
        ratio: 3.01,
        idx: .5 + 2.2 * i,
        idx1: .04,
        idt: Math.min(.35, s),
        t: e,
        a: .002,
        d: s,
        g: .2 * i,
        to: a
    }), n.osc({
        f: t * 2,
        t: e,
        a: .002,
        d: s * .4,
        g: .045 * i,
        to: a
    }), n.osc({
        f: t * 4.2,
        t: e,
        a: .001,
        d: .04,
        g: .03 * i,
        to: a
    })
}

function Q6(n, t, e, s, i, a) {
    const o = Math.max(.2, s),
        r = n.filt("lowpass", 400, 2.2, a);
    n.ramp(r.frequency, [
        [e, 800 + 4200 * i],
        [e + .16, 720],
        [e + o + .05, 380]
    ]), n.osc({
        w: "softsaw",
        f: t,
        t: e,
        a: .004,
        d: o,
        g: .22 * i,
        to: r
    }), n.osc({
        w: "triangle",
        f: t * 2,
        t: e,
        a: .004,
        d: o * .5,
        g: .06 * i,
        to: r
    })
}

function Nl(n, t, e, s, i, a = 1, o) {
    const r = n.filt("lowpass", 500, .6, o);
    n.ramp(r.frequency, [
        [e, 600 * a],
        [e + s * .4, 2300 * a],
        [e + s + 1.3, 900 * a]
    ]);
    const l = n.pan(-.55, r),
        c = n.pan(.55, r),
        f = Math.min(1, s * .35),
        d = Math.max(0, s - f);
    for (let h = 0; h < t.length; h++) {
        const u = .085 * i / (1 + h * .12),
            m = e + h * .007;
        n.osc({
            w: "softsaw",
            f: t[h],
            det: -9,
            t: m,
            a: f,
            h: d,
            d: 1.4,
            g: u,
            to: l
        }), n.osc({
            w: "softsaw",
            f: t[h],
            det: 9,
            t: m + .011,
            a: f * 1.1,
            h: d,
            d: 1.4,
            g: u,
            to: c
        })
    }
    n.osc({
        f: t[0] / 2,
        t: e,
        a: f,
        h: d,
        d: 1.2,
        g: .03 * i,
        to: r
    })
}

function A0(n, t, e, s, i, a = 0, o) {
    const r = n.filt("lowpass", 300, 1.2, o),
        l = 380 + 800 * a + 300 * i;
    n.ramp(r.frequency, [
        [e, l],
        [e + .12, 280 + 160 * a],
        [e + s + .3, 220]
    ]), n.osc({
        f: t,
        t: e,
        a: .008,
        h: s * .8,
        d: .14 + s * .2,
        g: .22 * i,
        to: o
    }), n.osc({
        w: "softsaw",
        f: t,
        t: e,
        a: .006,
        h: s * .7,
        d: .12 + s * .2,
        g: .26 * i,
        to: r
    })
}

function J6(n, t, e, s, i, a) {
    n.osc({
        w: "glass",
        f: t,
        t: e,
        a: .05,
        h: Math.max(0, s - .1),
        d: .2,
        g: .2 * i,
        vib: 9,
        vr: 5.2,
        vd: .2,
        to: a
    }), n.osc({
        w: "triangle",
        f: t * 2,
        t: e,
        a: .07,
        h: Math.max(0, s - .12),
        d: .15,
        g: .03 * i,
        to: a
    }), n.noise({
        flt: "bandpass",
        fc: t * 2,
        q: 1.5,
        t: e,
        a: .03,
        d: .12,
        g: .035 * i,
        to: a
    })
}

function wy(n, t, e, s, i, a) {
    const o = n.filt("lowpass", 2200 + 1600 * i, .7, a);
    n.osc({
        w: "softsaw",
        f: t,
        det: -10,
        t: e,
        a: .006,
        h: s * .3,
        d: s,
        g: .13 * i,
        to: o
    }), n.osc({
        w: "softsaw",
        f: t,
        det: 11,
        t: e,
        a: .008,
        h: s * .3,
        d: s,
        g: .13 * i,
        to: o
    }), n.noise({
        flt: "bandpass",
        fc: 2600,
        q: 1,
        t: e,
        a: .002,
        d: .025,
        g: .03 * i,
        to: a
    })
}

function $3(n, t, e, s, i, a) {
    const o = n.gain(1.6, a),
        r = n.ctx.createGain();
    r.connect(n.filt("bandpass", 720, 2.2, o)), r.connect(n.filt("bandpass", 1150, 2.6, o)), r.connect(n.filt("bandpass", 2700, 3, n.gain(.4, o)));
    const l = Math.min(.5, s * .4),
        c = Math.max(0, s - l);
    for (let f = 0; f < t.length; f++) {
        const d = t[f],
            h = e + f * .009;
        n.osc({
            w: "softsaw",
            f: d,
            det: -8,
            t: h,
            a: l,
            h: c,
            d: .7,
            g: .16 * i,
            vib: 10,
            vr: 5,
            vd: .3,
            to: r
        }), n.osc({
            w: "softsaw",
            f: d,
            det: 9,
            t: h + .004,
            a: l,
            h: c,
            d: .7,
            g: .16 * i,
            to: r
        })
    }
}

function My(n, t, e, s) {
    n.osc({
        f: 150,
        f1: 46,
        ft: .09,
        t,
        a: .001,
        d: .26,
        g: .9 * e,
        to: s
    }), n.noise({
        flt: "highpass",
        fc: 1800,
        t,
        a: .001,
        d: .012,
        g: .18 * e,
        to: s
    })
}

function Ym(n, t, e, s = 1, i) {
    n.osc({
        f: 118 * s,
        f1: 58 * s,
        ft: .14,
        t,
        a: .002,
        d: .5,
        g: .6 * e,
        to: i
    }), n.osc({
        w: "triangle",
        f: 236 * s,
        f1: 100 * s,
        ft: .1,
        t,
        a: .002,
        d: .2,
        g: .35 * e,
        to: i
    }), n.noise({
        k: "pink",
        flt: "lowpass",
        fc: 1400,
        fc1: 300,
        t,
        a: .001,
        d: .07,
        g: .3 * e,
        to: i
    })
}

function Sl(n, t, e, s) {
    n.noise({
        flt: "bandpass",
        fc: 2100,
        q: .6,
        t,
        a: .001,
        d: .15,
        g: .45 * e,
        to: s
    }), n.osc({
        w: "triangle",
        f: 210,
        f1: 150,
        t,
        a: .001,
        d: .08,
        g: .35 * e,
        to: s
    })
}

function MS(n, t, e, s) {
    n.noise({
        flt: "bandpass",
        fc: 1300,
        q: 1.1,
        t,
        a: .001,
        d: .02,
        g: .3 * e,
        to: s
    }), n.noise({
        flt: "bandpass",
        fc: 1300,
        q: 1.1,
        t: t + .011,
        a: .001,
        d: .02,
        g: .3 * e,
        to: s
    }), n.noise({
        flt: "bandpass",
        fc: 1300,
        q: 1.1,
        t: t + .023,
        a: .001,
        d: .13,
        g: .3 * e,
        to: s
    })
}

function kS(n, t, e, s = !1, i) {
    n.noise({
        flt: "highpass",
        fc: 7200,
        t,
        a: .001,
        d: s ? .22 : .05,
        g: .7 * e,
        to: i
    })
}

function SS(n, t, e, s) {
    n.noise({
        flt: "bandpass",
        fc: 5600,
        q: 1.4,
        t,
        a: .012,
        d: .05,
        g: .5 * e,
        to: s
    })
}

function TS(n, t, e, s) {
    n.osc({
        f: 1650,
        t,
        a: .001,
        d: .022,
        g: .3 * e,
        to: s
    }), n.osc({
        w: "triangle",
        f: 430,
        t,
        a: .001,
        d: .035,
        g: .3 * e,
        to: s
    }), n.noise({
        flt: "highpass",
        fc: 3e3,
        t,
        a: .001,
        d: .008,
        g: .15 * e,
        to: s
    })
}

function rm(n, t, e, s = 1.6, i) {
    n.noise({
        flt: "highpass",
        fc: 4200,
        t,
        a: .002,
        d: s,
        g: .3 * e,
        to: i
    }), n.noise({
        flt: "bandpass",
        fc: 8200,
        q: 2,
        t,
        a: .002,
        d: s * .6,
        g: .18 * e,
        to: i
    }), n.ring(3100, [1, 1.34, 1.72, 2.31], {
        t,
        a: .002,
        d: s * .5,
        g: .02 * e,
        to: i
    })
}

function tM(n, t, e, s, i) {
    n.noise({
        flt: "highpass",
        fc: 2500,
        fc1: 7e3,
        t,
        a: e,
        d: .08,
        g: .22 * s,
        to: i
    })
}

function Lo(n, t, e, s, i) {
    n.osc({
        f: t * 1.12,
        f1: t,
        ft: .06,
        t: e,
        a: .002,
        d: .9,
        g: .75 * s,
        to: i
    }), n.osc({
        f: t * 1.5,
        t: e,
        a: .002,
        d: .4,
        g: .2 * s,
        to: i
    }), n.osc({
        f: t * 2,
        t: e,
        a: .002,
        d: .25,
        g: .1 * s,
        to: i
    }), n.noise({
        k: "pink",
        flt: "lowpass",
        fc: 900,
        fc1: 200,
        t: e,
        a: .001,
        d: .06,
        g: .4 * s,
        to: i
    })
}
