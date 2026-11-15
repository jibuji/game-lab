// GENERATED FILE — mechanical port of hero/minion/monster/tower/core/ruin model builders + pose libs + registry Gx (bundle 47269-57598).
// Source: recon/original/bundle.pretty.js lines 47269-57598
// (regenerate with: node tools/gen-art.mjs). Minified identifiers are kept
// verbatim so the bundle text stays diffable; behavior parity is the goal.
// @ts-nocheck
import { InstancedInterleavedBuffer as rx, Matrix4 as Ke, Quaternion as Ri, Vector3 as dt } from "three";
import { Yt } from "../palette";
import { jungleConfig as yn } from "../../data";
import { A8, Am, Ct, Di, Em, En, Fi, Fx, Gh, Gn, K, Kn, Mf, P0, Qn, Qo, Rm, S0, Tm, Un, Ux, Vh, Wa, Wh, Xe, Yo, bU, bt, fh, ge, he, hi, ho, jh, jl, ma, nf, pt, sw, ta, wf, zs } from "./rig";
import { Bl, Bx, Cm, Co, Js, Ko, Li, Ls, Ox, R8, Wd, Xh, Zi, _p, af, fw, kU, ne, qh, wp } from "./builder";

export { SU };
export { TU };
export { AU };
export { CU };
export { LU };
export { PU };
export { FU };
export { UU };
export { jU };
export { $U };
export { KU };
export { ZU };
export { QU };
export { JU };
export { lO };
export { fO };
export { pO };
export { yO };
export { MO };
export { CO };
export { Ec };
export { Xw };
export { Yw };
export { of };
export { Gx };
export { Zw };
export { qc };
export { Vx };
export { DO };
export { zO };
export { NO };
export { FO };
export { UO };
export { Qw };
export { Md };
export { IO };
export { PO };

function SU() {
    const n = Gh(kU),
        {
            rig: t,
            J: e,
            d: s
        } = n,
        i = new Ls,
        a = t.add("gripR", e.chest, 0, s.chestY, 0),
        o = t.add("aim", e.chest, 0, s.chestY, 0),
        r = t.add("gripL", e.chest, 0, s.chestY, 0),
        l = s.headY + .25,
        c = [
            [0, l + .33, -.01],
            [0, l + .45, -.04],
            [0, l + .56, -.08]
        ],
        f = t.addChain("pony", e.head, c.slice(0, 2));
    t.chain({
        joints: f,
        tip: [0, .11, -.04],
        stiffness: 9,
        drag: .86,
        gravity: 6,
        maxAngle: 50,
        wind: 1.6
    });
    const d = [
            [0, 1.4, -.16],
            [0, 1.17, -.29],
            [0, .93, -.35],
            [0, .7, -.38],
            [0, .48, -.39]
        ],
        h = t.addChain("scarf", e.chest, d.slice(0, 4));
    t.chain({
        joints: h,
        tip: [0, -.22, -.01],
        stiffness: 3.2,
        drag: .92,
        gravity: 8,
        maxAngle: 72,
        wind: 2.6,
        colliders: [{
            joint: e.chest,
            x: 0,
            y: 0,
            z: .02,
            r: .3
        }, {
            joint: e.hips,
            x: 0,
            y: 0,
            z: 0,
            r: .3
        }]
    });
    const u = [
            [.23, .96, .1],
            [.28, .76, .11],
            [.29, .56, .09],
            [.29, .38, .08]
        ],
        m = t.addChain("sash", e.hips, u.slice(0, 3));
    t.chain({
        joints: m,
        tip: [0, -.18, -.01],
        stiffness: 6,
        drag: .88,
        gravity: 10,
        maxAngle: 60,
        wind: 1
    });
    const x = [
            [0, .9, .2],
            [0, .7, .225],
            [0, .5, .23],
            [0, .34, .23]
        ],
        p = t.addChain("tab", e.hips, x.slice(0, 3));
    t.chain({
        joints: p,
        tip: [0, -.16, 0],
        stiffness: 8,
        drag: .86,
        gravity: 10,
        maxAngle: 50,
        wind: .8
    });
    const g = [
            [0, .9, -.19],
            [0, .68, -.23],
            [0, .46, -.24],
            [0, .3, -.24]
        ],
        y = t.addChain("tail", e.hips, g.slice(0, 3));
    t.chain({
        joints: y,
        tip: [0, -.16, 0],
        stiffness: 6,
        drag: .88,
        gravity: 10,
        maxAngle: 60,
        wind: 1
    });
    const v = [
            [-s.shoulderX, s.handY - .03, 1.1],
            [-s.shoulderX, s.handY - .17, 1.1],
            [-s.shoulderX, s.handY - .31, 1.1]
        ],
        _ = t.addChain("tassel", e.propR, v.slice(0, 2));
    t.chain({
        joints: _,
        tip: [0, -.14, 0],
        stiffness: 2.5,
        drag: .9,
        gravity: 14,
        maxAngle: 150,
        wind: 1.2
    }), i.sym(R => {
        const I = s.hipX;
        i.bone(R > 0 ? e.thighL : e.thighR).paint(ne.robeDark, {
            c2: ne.robe,
            ao: .88,
            ao2: 1,
            mat: K.cloth
        }), i.limb([I, s.hipY + .04, 0], [I, s.kneeY, 0], .15, .115, {
            seg: 8,
            bulge: .06
        })
    });
    for (const R of [1, -1]) {
        i.paint(ne.leatherDark, {
            c2: ne.leather,
            gloss: .25,
            mat: K.leather
        }), Ox(i, n, R, {
            top: .44,
            rTop: .128,
            rAnkle: .094,
            len: .26
        });
        const I = R > 0 ? e.shinL : e.shinR;
        i.bone(I).paint(ne.ironDark, {
            c2: ne.ironLight,
            gloss: .6,
            mat: K.metal
        }), i.sheet(3, 2, (P, F) => {
            const L = bt(40, 140, P) * wp,
                B = bt(.108, .138, F) + .012;
            return [R * s.hipX + Math.cos(L) * B, bt(.16, .45, F), Math.sin(L) * B]
        }), i.paint(ne.brass, {
            c2: ne.brassDark,
            gloss: 1,
            mat: K.metal
        }), i.lathe([
            [.428, .132, .132, R * s.hipX, 0],
            [.446, .14, .14, R * s.hipX, 0],
            [.464, .13, .13, R * s.hipX, 0]
        ], {
            seg: 8,
            cap0: !1,
            cap1: !1,
            crease: 30
        }), i.ball(R * s.hipX, s.kneeY + .03, .13, .04, .046, .026, 0)
    }
    const k = [
            [.76, .13, .12, 0, 0],
            [.83, .235, .19, 0, .005],
            [.92, .262, .225, 0, .026],
            [1.02, .268, .24, 0, .042],
            [1.12, .272, .225, 0, .026],
            [1.22, .285, .2, 0, .008],
            [1.33, .295, .19, 0, 0],
            [1.39, .2, .15, 0, 0],
            [1.44, .11, .105, 0, 0]
        ],
        M = R => {
            for (let P = 1; P < k.length; P++)
                if (R <= k[P][0]) {
                    const F = Math.max(0, (R - k[P - 1][0]) / (k[P][0] - k[P - 1][0]));
                    return [bt(k[P - 1][1], k[P][1], F), bt(k[P - 1][2], k[P][2], F), bt(k[P - 1][4], k[P][4], F)]
                } const I = k[k.length - 1];
            return [I[1], I[2], I[4]]
        },
        S = (R, I) => R.map((P, F) => [P, M(P)[0] + I[F], M(P)[1] + I[F], 0, M(P)[2]]);
    i.bind(Bl(n)).paint(ne.robeDark, {
        c2: ne.robe,
        ao: .88,
        ao2: 1,
        mat: K.cloth
    }), i.lathe(k, {
        seg: 12
    }), i.bone(e.neck).paint(ne.skin, {
        ao: .72,
        glow: .05,
        mat: K.skin
    }), i.lathe([
        [1.4, .092, .092],
        [1.54, .09, .092]
    ], {
        seg: 8,
        cap0: !1
    }), i.bind(Bl(n)).paint(ne.ironDark, {
        c2: ne.ironLight,
        gloss: .6,
        ao: .8,
        ao2: 1,
        mat: K.metal,
        pattern: En.scale,
        patternScale: 11,
        patternAmt: .22
    }), i.lathe(S([1.03, 1.06, 1.14, 1.24, 1.34, 1.385], [.012, .03, .026, .022, .022, .012]), {
        seg: 12,
        cap0: !1
    }), i.bone(e.chest), i.sym(() => {
        i.g(pt(.125, 1.25, M(1.25)[1] * .93 + .02, -6, 16, 0), () => {
            i.paint(ne.brassDark, {
                c2: ne.brass,
                gloss: 1,
                mat: K.metal
            }), i.g(pt(0, 0, 0, 90, 0, 0), () => i.lathe([
                [0, .1],
                [.018, .094],
                [.03, .07],
                [.036, .02]
            ], {
                seg: 10,
                cap0: !1
            })), i.paint(ne.brass, {
                c2: 16765562,
                gloss: 1,
                mat: K.metal
            }), i.g(pt(0, 0, .012, 90, 0, 0), () => i.torus(.098, .014, .012, 10, 3, {
                crease: 30
            }))
        })
    }), i.bone(e.spine).paint(ne.brass, {
        c2: ne.brassDark,
        gloss: 1,
        mat: K.metal
    }), i.g(pt(0, 1.07, M(1.07)[1] + M(1.07)[2] + .028, 6, 0, 0), () => {
        i.extrude([
            [-.1, .075],
            [0, .1],
            [.1, .075],
            [.115, 0],
            [.07, -.085],
            [0, -.11],
            [-.07, -.085],
            [-.115, 0]
        ], .04, .016), i.paint(ne.brassDark, {
            c2: ne.brass,
            gloss: 1,
            mat: K.metal
        }), i.sym(() => i.g(pt(.046, .03, .024, 0, 0, 16), () => i.box(0, 0, 0, .07, .024, .02))), i.ball(0, -.01, .026, .024, .04, .018, 0), i.sym(() => i.ball(.045, -.058, .022, .016, .022, .012, 0))
    }), i.bone(e.spine).paint(ne.leather, {
        c2: ne.leatherDark,
        gloss: .25,
        mat: K.leather
    }), i.lathe(S([.9, .915, 1, 1.015], [.022, .036, .036, .022]), {
        seg: 12
    }), i.bone(e.hips).paint(ne.redLight, {
        c2: ne.red,
        mat: K.cloth
    }), i.ball(.24, .965, .1, .06, .05, .052, 1), i.bind(Zi(m, u, e.hips)).paint(ne.red, {
        c2: ne.redDark,
        mat: K.cloth
    }), Js(i, u, {
        width: R => Fi(.05, .075, R),
        axis: [0, 0, 1],
        bow: [.02, 0, 0],
        nu: 2,
        nv: 5,
        tail: "point",
        tailLen: .1
    });
    const b = (R, I, P, F, L, B) => {
        i.bind(Zi(R, I, e.hips)).paint(16777215, {
            team: 1,
            mat: K.cloth
        });
        const G = I.map(q => [q[0], q[1], q[2] - Math.sign(L) * .006]);
        Js(i, G, {
            width: q => Fi(P, F, q) + .024,
            bow: [0, 0, L],
            nu: 2,
            nv: 5,
            tail: "swallow",
            tailLen: B + .03
        }), i.paint(ne.red, {
            c2: ne.redDark,
            mat: K.cloth
        }), Js(i, I, {
            width: q => Fi(P, F, q),
            bow: [0, 0, L],
            nu: 4,
            nv: 5,
            tail: "swallow",
            tailLen: B
        })
    };
    b(p, x, .14, .115, .035, .1), b(y, g, .17, .14, -.035, .11), i.sym(() => {
        i.bone(e.hips).paint(ne.ironDark, {
            c2: ne.ironLight,
            gloss: .6,
            ao: .78,
            ao2: 1,
            mat: K.metal,
            pattern: En.scale,
            patternScale: 11,
            patternAmt: .22
        }), i.sheet(4, 2, (R, I) => {
            const P = bt(-64, 64, R) * wp,
                F = bt(.262, .3, I);
            return [Math.cos(P) * F, bt(.92, .66, I) + (Math.round(R * 4) % 2 === 0 ? .014 * I : 0), Math.sin(P) * F * .82]
        }), i.paint(ne.brass, {
            c2: ne.brassDark,
            gloss: 1,
            mat: K.metal
        }), i.tube([-64, 0, 64].map(R => [Math.cos(R * wp) * .306, .662, Math.sin(R * wp) * .306 * .82, .014, .012]), {
            seg: 4,
            up: [0, 1, 0]
        })
    }), i.sym(R => {
        const I = s.shoulderX;
        i.bone(R > 0 ? e.armL : e.armR).paint(ne.red, {
            c2: ne.redDark,
            ao: .88,
            ao2: 1,
            mat: K.cloth
        }), i.limb([I, s.shoulderY + .04, 0], [I, s.elbowY - .02, 0], .112, .094, {
            seg: 8,
            bulge: .06
        }), i.paint(16777215, {
            team: 1,
            mat: K.cloth
        }), i.lathe([
            [s.elbowY + .07, .101, .101, I, 0],
            [s.elbowY + .085, .108, .108, I, 0],
            [s.elbowY + .115, .108, .108, I, 0],
            [s.elbowY + .13, .103, .103, I, 0]
        ], {
            seg: 8,
            cap0: !1,
            cap1: !1
        }), i.bone(R > 0 ? e.foreL : e.foreR).paint(ne.redDark, {
            c2: ne.red,
            mat: K.cloth
        }), i.ball(I, s.elbowY, 0, .096, .094, .096, 1), i.limb([I, s.elbowY, 0], [I, s.wristY + .16, 0], .092, .096, {
            seg: 8
        }), i.paint(ne.ironDark, {
            c2: ne.ironLight,
            gloss: .6,
            mat: K.metal
        }), i.lathe([
            [s.wristY - .01, .082, .082, I, 0],
            [s.wristY + .03, .098, .098, I, 0],
            [s.wristY + .18, .106, .106, I, 0],
            [s.wristY + .2, .09, .09, I, 0]
        ], {
            seg: 8
        }), i.paint(ne.brass, {
            c2: ne.brassDark,
            gloss: 1,
            mat: K.metal
        });
        for (const P of [s.wristY + .02, s.wristY + .165]) i.lathe([
            [P, .102, .102, I, 0],
            [P + .014, .112, .112, I, 0],
            [P + .028, .104, .104, I, 0]
        ], {
            seg: 8,
            cap0: !1,
            cap1: !1,
            crease: 30
        })
    }), i.paint(ne.skin, {
        glow: .05,
        ao: .9,
        mat: K.skin
    }), Ko(i, n, 1, .078), Ko(i, n, -1, .078);
    const w = (R, I, P, F, L, B, G) => {
        i.bone(R).paint(ne.ironDark, {
            c2: ne.ironLight,
            gloss: .6,
            ao: .8,
            ao2: 1,
            mat: K.metal
        }), i.g(pt(I, P, 0, 0, 0, G), () => {
            i.lathe([
                [-L * .34, F, B],
                [-L * .1, F * 1.02, B * 1.02],
                [L * .6, F * .72, B * .72],
                [L, F * .18, B * .18]
            ], {
                seg: 10,
                crease: 50
            }), i.paint(ne.brass, {
                c2: ne.brassDark,
                gloss: 1,
                mat: K.metal
            }), i.lathe([
                [-L * .42, F * .98, B * .98],
                [-L * .3, F * 1.05, B * 1.05],
                [-L * .16, F * 1.03, B * 1.03]
            ], {
                seg: 10,
                cap0: !1,
                cap1: !1,
                crease: 30
            })
        })
    };
    i.sym(R => {
        w(R > 0 ? e.armL : e.armR, .4, 1.3, .15, .085, .155, -44), w(R > 0 ? e.clavL : e.clavR, .355, 1.435, .2, .13, .19, -18)
    }), i.bone(e.chest).paint(ne.redDark, {
        c2: ne.red,
        ao: .9,
        mat: K.cloth
    }), i.lathe([
        [1.33, .3, .215],
        [1.37, .27, .2],
        [1.42, .19, .16],
        [1.47, .135, .13]
    ], {
        seg: 12,
        cap0: !1,
        cap1: !1,
        shape: R => 1 + .03 * Math.sin(R * 6)
    }), i.paint(ne.redLight, {
        c2: ne.red,
        mat: K.cloth
    }), i.g(pt(0, 1.47, .012, 12, 0, 0, 1, 1, .92), () => i.torus(.142, .052, .046, 10, 4)), i.ball(0, 1.425, .16, .048, .04, .036, 0, 180), i.sym(() => i.tube([
        [.02, 1.42, .165, .03, .012],
        [.07, 1.34, .19, .034, .012],
        [.08, 1.27, .2, .012, .008]
    ], {
        seg: 4,
        up: [1, 0, 0]
    })), i.bind(Zi(h, d, e.chest)).paint(ne.red, {
        c2: ne.redDark,
        mat: K.cloth
    });
    const T = R => Fi(.25, .37, Math.sin(R * Math.PI * .5)),
        E = [0, .25, .5, .75, .9].map(R => Li(d, R));
    Js(i, E, {
        width: R => T(R * .9),
        bow: [0, 0, -.07],
        wave: .22,
        nu: 6,
        nv: 8,
        tail: "flat"
    }), i.paint(16777215, {
        team: 1,
        mat: K.cloth
    }), Js(i, [Li(d, .9), Li(d, .95), Li(d, 1)], {
        width: R => T(.9 + R * .1),
        bow: [0, 0, -.07],
        nu: 6,
        nv: 2,
        tail: "flat"
    });
    const A = qh(i, n, ne.skin, 1, .25, 1.1);
    Xh(i, n, A, {
        iris: 3810322,
        irisGlow: .05,
        irisSize: .6,
        brow: ne.beard,
        browTilt: 5,
        browH: .03,
        browLen: 1.05,
        eyeW: .05,
        eyeH: .046,
        slant: 2,
        lash: .014,
        lip: 8140070,
        skin: ne.skin,
        nose: 1.3,
        ears: !0,
        mouthW: 1.75,
        smile: 1,
        open: .85,
        lite: !0
    }), Bx(i, n, A, {
        c: ne.beard,
        c2: ne.beardHi,
        spread: 1.5,
        thick: .075,
        drop: .06,
        tufts: 9,
        len: .075,
        tuftR: .058,
        puff: .15,
        mustache: .095,
        mustacheR: .017,
        curl: .034,
        gloss: 0
    });
    {
        const R = (P, F) => {
            const L = A.ring(P);
            return [A.cy + P, L[0] + F, L[1] + F, 0, L[2]]
        };
        i.bone(e.head).paint(ne.ironDark, {
            c2: ne.ironLight,
            gloss: .7,
            mat: K.metal
        }), i.lathe([R(.085, .07), R(.1, .045), R(.17, .04), R(.225, .045), [A.cy + .275, .13, .135, 0, -.016],
            [A.cy + .305, .05, .05, 0, -.018]
        ], {
            seg: 14,
            cap0: !1
        }), i.paint(ne.brass, {
            c2: ne.brassDark,
            gloss: 1,
            mat: K.metal
        }), i.lathe([R(.1, .05), R(.117, .062), R(.134, .047)], {
            seg: 14,
            cap0: !1,
            cap1: !1,
            crease: 30
        }), i.lathe([
            [A.cy + .295, .06],
            [A.cy + .32, .045],
            [A.cy + .345, .03]
        ], {
            seg: 8,
            cap0: !1
        }), i.ball(0, A.cy + .165, A.surf(0, A.cy + .165) + .045, .04, .04, .02, 0, 180), i.paint(ne.ironDark, {
            c2: ne.ironLight,
            gloss: .7,
            mat: K.metal
        });
        const I = A.ring(.05);
        i.sym(() => i.g(pt(I[0] + .04, A.cy + .03, I[2] - .03, -24, 96, 0), () => i.extrude([
            [-.1, .09],
            [.1, .09],
            [.11, -.03],
            [.04, -.13],
            [-.06, -.11],
            [-.11, -.01]
        ], .022, .009))), i.g(pt(0, A.cy + 0, I[2] - I[1] - .045, -20, 180, 0), () => i.extrude([
            [-.15, .1],
            [.15, .1],
            [.17, -.03],
            [.08, -.11],
            [-.08, -.11],
            [-.17, -.03]
        ], .022, .009))
    }
    i.bind(Zi(f, c, e.head)).paint(ne.redLight, {
        c2: ne.red,
        mat: K.fur
    });
    const C = A.cy + .34;
    i.ball(0, C + .035, -.015, .06, .05, .06, 1), af(i, [0, C + .03, -.015], [0, 1, -.2], .22, .06, {
        n: 3,
        seg: 5,
        curl: [0, -.1, -.25],
        tip: .35
    });
    for (let R = 0; R < 7; R++) {
        const I = R / 7 * Math.PI * 2 + .5;
        af(i, [Math.cos(I) * .03, C + .04, Math.sin(I) * .03 - .015], [Math.cos(I) * .9, .75, Math.sin(I) * .9 - .1], .24, .05, {
            n: 3,
            seg: 4,
            curl: [Math.cos(I) * .1, -1, Math.sin(I) * .1],
            up: [-Math.sin(I), 0, Math.cos(I)],
            tip: .3
        })
    }
    i.bone(e.propR), i.g(pt(-s.shoulderX, s.handY, 0), () => {
        i.paint(ne.shaft, {
            c2: 8010282,
            gloss: .35,
            mat: K.leather
        }), i.tube([
            [0, 0, Co.butt + .06, .027],
            [0, 0, .3, .029],
            [0, 0, 1.18, .031]
        ], {
            seg: 6
        }), i.paint(ne.leatherDark, {
            c2: ne.leather,
            gloss: .2,
            mat: K.leather
        }), i.tube([
            [0, 0, -.34, .033],
            [0, 0, .12, .034]
        ], {
            seg: 6,
            cap0: !1,
            cap1: !1
        }), i.paint(ne.brass, {
            c2: ne.brassDark,
            gloss: 1,
            mat: K.metal
        }), i.tube([
            [0, 0, Co.butt - .07, .006],
            [0, 0, Co.butt, .04],
            [0, 0, Co.butt + .08, .034]
        ], {
            seg: 6,
            crease: 30
        }), i.tube([
            [0, 0, 1.12, .036],
            [0, 0, 1.16, .05],
            [0, 0, 1.5, .05],
            [0, 0, 1.54, .036]
        ], {
            seg: 6,
            crease: 30
        }), i.paint(ne.steelDark, {
            c2: ne.steel,
            gloss: 1,
            mat: K.metal
        }), i.tube([
            [0, 0, 1.53, .012, .03],
            [0, 0, 1.6, .014, .05],
            [0, 0, 1.76, .002, .004]
        ], {
            seg: 4,
            up: [1, 0, 0],
            crease: 0
        }), i.tube([
            [0, .03, Co.head, .016, .085],
            [0, .14, Co.head, .014, .06],
            [0, .3, Co.head + .02, .002, .004]
        ], {
            seg: 4,
            up: [1, 0, 0],
            crease: 0
        });
        const R = Co.head,
            I = [
                [.13, .03],
                [.17, .17],
                [.3, .36],
                [.42, .45],
                [.38, .535],
                [.25, .6],
                [.085, .635],
                [-.085, .635],
                [-.25, .6],
                [-.38, .535],
                [-.42, .45],
                [-.3, .36],
                [-.17, .17],
                [-.13, .03]
            ].map(F => [R + F[0], F[1]]);
        i.paint(ne.steelDark, {
            c2: ne.steel,
            gloss: 1,
            mat: K.metal
        }), i.g(pt(0, 0, 0, 180, -90, 0), () => i.extrude(I, .062, .027)), i.paint(ne.edge, {
            c2: 16769184,
            glow: .14,
            gloss: 1,
            mat: K.metal,
            line: 0
        });
        const P = [];
        for (let F = 0; F <= 8; F++) {
            const L = F / 8,
                B = bt(-1, 1, L);
            P.push([0, -(.635 - .19 * B * B) - .004, R + B * .4, .012, .02 * (1 - .5 * B * B)])
        }
        i.tube(P, {
            seg: 4,
            up: [1, 0, 0],
            crease: 0
        });
        for (const F of [1, -1]) {
            i.paint(ne.brass, {
                c2: 16765562,
                gloss: 1,
                mat: K.metal,
                line: 0
            }), i.ball(F * .034, -.37, R, .016, .05, .05, 0, 180), i.paint(ne.brassDark, {
                c2: ne.brass,
                gloss: 1,
                mat: K.metal,
                line: 0
            });
            for (let L = 0; L < 6; L++) {
                const B = L / 6 * Math.PI * 2;
                i.ball(F * .03, -.37 + Math.cos(B) * .105, R + Math.sin(B) * .105, .008, .042, .042, 0, 180)
            }
        }
    }), i.bind(Zi(_, v, e.propR)).paint(ne.redLight, {
        c2: ne.red,
        mat: K.fur
    });
    for (let R = 0; R < 4; R++) {
        const I = R / 4 * Math.PI * 2 + .6;
        af(i, [-s.shoulderX + Math.cos(I) * .03, s.handY - .03, 1.1 + Math.sin(I) * .03], [Math.cos(I) * .25, -1, Math.sin(I) * .25], .3, .036, {
            n: 3,
            seg: 4,
            tip: .3
        })
    }
    return i.bakeGrounding(2.05), {
        h: n,
        b: i,
        extra: {
            gripR: a,
            aim: o,
            gripL: r
        }
    }
}
const dw = {
        stride: 2.75,
        stance: .4,
        lift: .26,
        bob: .06,
        drop: .07,
        lean: 14,
        sway: .05,
        twist: 12,
        width: .16,
        arm: 34,
        elbow: 56
    },
    al = {
        gripR: [-.17, .12, .32],
        aim: [-147, 40, -74],
        gripL: [0, -.24, 0]
    };

function TU(n) {
    const t = ge(n, null, {
            hipsPos: [0, -.05, 0],
            hips: [-2, -10, 0],
            spine: [-3, 4, 0],
            chest: [-3, 6, 0],
            neck: [2, 4, 0],
            head: [0, 4, 0],
            footL: [.2, .09, .1, 0, 18],
            footR: [-.22, .09, -.08, 0, -26],
            ...al
        }),
        e = ge(n, t, {
            hipsPos: [.02, -.06, -.06],
            hips: [-4, -24, 0],
            spine: [-6, -12, 0],
            chest: [-8, -18, 0],
            head: [4, 30, 0],
            gripR: [-.2, .2, .2],
            aim: [-150, 16, 0],
            gripL: [1, -.22, 0]
        }),
        s = ge(n, t, {
            hipsPos: [-.02, -.16, .14],
            hips: [12, 14, 0],
            spine: [10, 8, 0],
            chest: [10, 12, 0],
            head: [-12, -18, 0],
            footL: [.2, .09, .34, 0, 14],
            gripR: [.02, 0, .46],
            aim: [12, 4, 0],
            gripL: [1, -.22, 0]
        }),
        i = ge(n, s, {
            hips: [14, 20, 0],
            chest: [12, 16, 0],
            gripR: [.08, -.1, .4],
            aim: [28, 12, 0]
        }),
        a = zs([
            [0, t],
            [.21, e, he.out],
            [.35, s, he.in3],
            [.5, i, he.out],
            [1, t, he.io]
        ]),
        o = ge(n, e, {
            hipsPos: [.02, 0, -.1],
            spine: [-12, -14, 0],
            chest: [-14, -22, 0],
            gripR: [-.16, .3, .12],
            aim: [-168, 18, 0]
        }),
        r = ge(n, s, {
            hipsPos: [-.02, -.24, .18],
            hips: [18, 16, 0],
            spine: [14, 8, 0],
            gripR: [.02, -.16, .44],
            aim: [20, 4, 0]
        }),
        l = zs([
            [0, t],
            [.23, o, he.out],
            [.35, r, he.in3],
            [.56, r, he.lin],
            [1, t, he.io]
        ]),
        c = ge(n, t, {
            hipsPos: [-.02, -.14, -.04],
            hips: [6, 26, 0],
            spine: [6, 14, 0],
            chest: [6, 22, 0],
            head: [0, -34, 0],
            gripR: [-.02, -.2, .28],
            aim: [24, 150, -100],
            gripL: [1, -.2, 0]
        }),
        f = ge(n, t, {
            hipsPos: [.02, -.06, .12],
            hips: [-4, -22, 0],
            spine: [-6, -12, 0],
            chest: [-8, -20, 0],
            head: [6, 36, 0],
            footL: [.2, .09, .3, 0, 14],
            gripR: [-.12, .08, .42],
            aim: [-12, -8, -105],
            gripL: [1, -.2, 0]
        }),
        d = ge(n, f, {
            chest: [-12, -26, 0],
            gripR: [-.18, .2, .32],
            aim: [-46, -46, -105]
        }),
        h = ge(n, t, {
            hips: [-3, -16, 0],
            chest: [-6, -8, 0],
            head: [2, 14, 0],
            gripR: [-.24, .2, .33],
            aim: [-126, 82, -86],
            gripL: [.5, -.2, 0]
        }),
        u = zs([
            [0, t],
            [.2, c, he.out],
            [.35, f, he.in3],
            [.5, d, he.out],
            [.76, h, he.io],
            [1, t, he.io]
        ]),
        m = ge(n, t, {
            hipsPos: [.03, -.14, -.06],
            hips: [2, -34, 0],
            spine: [0, -18, 0],
            chest: [-2, -26, 0],
            head: [0, 56, 0],
            footR: [-.24, .09, -.16, 0, -40],
            gripR: [-.3, -.1, .16],
            aim: [4, -110, 90],
            gripL: [1, -.2, 0]
        }),
        x = ge(n, t, {
            hipsPos: [0, -.18, .16],
            hips: [8, 14, 0],
            spine: [6, 10, 0],
            chest: [6, 14, 0],
            head: [-6, -20, 0],
            footL: [.22, .09, .36, 0, 10],
            footR: [-.22, .11, -.26, 26, -30],
            gripR: [-.04, -.12, .44],
            aim: [8, 6, 90],
            gripL: [1, -.2, 0]
        }),
        p = ge(n, x, {
            hips: [8, 34, 0],
            spine: [6, 16, 0],
            chest: [6, 26, 0],
            head: [-6, -50, 0],
            gripR: [.14, -.12, .3],
            aim: [8, 104, 90]
        }),
        g = zs([
            [0, t],
            [.2, m, he.out],
            [.4, x, he.in],
            [.58, p, he.out],
            [.74, p, he.lin],
            [1, t, he.io]
        ]),
        y = ge(n, null, {
            gripR: [al.gripR[0], al.gripR[1] + .02, al.gripR[2]],
            aim: [al.aim[0] + 2, al.aim[1], al.aim[2]],
            gripL: [-1, 0, 0]
        }),
        v = ge(n, null, {
            hipsPos: [0, -.2, .1],
            hips: [36, -14, 0],
            spine: [10, 6, 0],
            chest: [6, 8, 0],
            neck: [-20, 0, 0],
            head: [-26, 4, 0],
            footL: [.14, .12, .5, -20, 0],
            footR: [-.14, .3, -.62, 60, 0],
            gripR: [-.06, -.06, .46],
            aim: [6, 2, 0],
            gripL: [1, -.22, 0]
        }),
        _ = ge(n, null, {
            hipsPos: [0, -.12, 0],
            hips: [0, 0, 0],
            spine: [-4, 0, 0],
            chest: [-8, 0, 0],
            head: [8, 0, 0],
            footL: [.22, .09, .06, 0, 20],
            footR: [-.22, .09, -.06, 0, -20],
            gripR: [-.08, .06, .5],
            aim: [10, 0, -90],
            gripL: [1, -.2, 0]
        }),
        k = ge(n, t, {
            hipsPos: [0, -.1, 0],
            hips: [4, 0, 0],
            spine: [4, 0, 0],
            chest: [4, 0, 0],
            head: [12, 0, 0],
            footL: [.2, .09, .04, 0, 14],
            footR: [-.2, .09, -.04, 0, -18],
            gripR: [-.06, -.02, .36],
            aim: [-96, 0, 90],
            gripL: [1, .36, 0]
        }),
        M = ge(n, t, {
            hipsPos: [0, -.16, 0],
            chest: [-10, -20, 0],
            gripR: [-.2, .12, .3],
            aim: [-60, -50, -90],
            gripL: [1, -.2, 0]
        }),
        S = zs([
            [0, t],
            [.55, M, he.out],
            [1, _, he.in]
        ]),
        b = Wh(n, t, {
            limp: {
                gripR: [-.3, -.26, .16],
                aim: [30, -20, 0],
                gripL: [-1, 0, 0]
            },
            lying: {
                armL: [-6, 0, 66],
                foreL: [-20, 0, 0],
                gripR: [-.42, 0, .1],
                aim: [-4, -70, 90],
                gripL: [-1, 0, 0]
            }
        });
    return {
        stance: t,
        tmp: jl(n),
        atkA: a,
        atkB: u,
        atkX: l,
        s1: g,
        carry: y,
        dash: v,
        spin: _,
        channel: k,
        ult: S,
        common: b
    }
}
const EU = [0, 0, 0],
    hw = [0, 0, 0, 1],
    Mp = new Float32Array(8);

function AU() {
    const {
        h: n,
        b: t,
        extra: e
    } = SU(), s = TU(n), i = n.J, a = n.rig, o = s.tmp, r = t.build(), l = e.gripR * 3, c = e.aim * 3, f = e.gripL * 3, d = (u, m, x = 0) => {
        if (P0(n, u, -1, i.chest, m[l], m[l + 1], m[l + 2], -.7, -.55, -.45), Tm(a, u, i.handR, EU, hw), Em(u, i.propR, hw, m[c], m[c + 1], m[c + 2]), x !== 0) {
            const g = u.q,
                y = i.propR * 4,
                v = g[y],
                _ = g[y + 1],
                k = g[y + 2],
                M = g[y + 3];
            u.pos(i.propR, 2 * (v * k + M * _) * -x, 2 * (_ * k - M * v) * -x, (1 - 2 * (v * v + _ * _)) * -x)
        }
        const p = m[f];
        if (!(p < -.5) && (P0(n, u, 1, i.hips, .262, .09, .07, 1, -.15, -.6), p > .01)) {
            const g = u.q;
            for (let y = 0; y < 4; y++) Mp[y] = g[i.armL * 4 + y], Mp[4 + y] = g[i.foreL * 4 + y];
            P0(n, u, 1, i.propR, 0, 0, m[f + 1], .7, -.6, -.25), p < .99 && (S0(g, i.armL * 4, Mp, 0, p), S0(g, i.foreL * 4, Mp, 4, p))
        }
    }, h = (u, m, x) => {
        const p = s.common;
        if (jh(n, u, m.anim === "leap" ? "airborne" : m.anim, m.t, m.p, m.time, p)) {
            d(u, (m.anim === "dead" ? p.tmp : m.anim === "stunned" ? p.stun : p.air).e), m.anim === "dead" && (x.glow = Math.max(.15, 1 - m.t * 1.2));
            return
        }
        switch (m.anim) {
            case "move": {
                Mf(n, u, m.stride, dw, () => {
                    const g = Math.cos(m.stride * Math.PI * 2);
                    u.add(i.chest, 0, 0, g * 3), u.add(i.head, 0, 0, -g * 2)
                }), nf(o, s.carry), o.e[c] += Math.sin(m.stride * Math.PI * 4) * 2.5, d(u, o.e);
                break
            }
            case "attack": {
                const g = Vh(m.p, m.windup),
                    y = (m.mode & 1) !== 0;
                ta(y ? s.atkX : m.variant % 2 === 0 ? s.atkA : s.atkB, g, o), Un(n, u, o), d(u, o.e), x.glow = 1 + (y ? 3.2 : 1.4) * ho(g, .36, .2);
                break
            }
            case "cast_s1": {
                ta(s.s1, m.p, o), Un(n, u, o), d(u, o.e), x.glow = 1 + 2.4 * ho(m.p, .42, .3);
                break
            }
            case "cast_s2":
            case "dash": {
                Un(n, u, s.dash), d(u, s.dash.e), x.glow = 2.4;
                break
            }
            case "cast_ult": {
                ta(s.ult, m.p, o), Un(n, u, o), d(u, o.e), x.glow = 1 + 1.6 * m.p;
                break
            }
            case "spin": {
                nf(o, s.spin), Un(n, u, o, () => {
                    const g = m.t,
                        y = g < .15 ? g * g / .3 * 2.4 : (g - .075) * 2.4;
                    u.rot(i.root, 0, -y * 360, 0), u.add(i.spine, 0, 0, 4 * Math.sin(g * 9))
                }), d(u, o.e), x.glow = 2.6;
                break
            }
            case "channel": {
                Un(n, u, s.channel, () => {
                    Yo(n, u, m.time, m.seed, .8)
                }), d(u, s.channel.e, .5), x.glow = 1 + .5 * (.5 + .5 * Math.sin(m.time * 5));
                break
            }
            default: {
                nf(o, s.stance);
                const g = (m.time * .28 + m.seed) % 1,
                    y = ho(g, .5, .06);
                o.e[l + 1] += y * .035, o.e[c] += y * 5 + Math.sin(m.time * 1.3) * 1.2, Un(n, u, o, () => {
                    Yo(n, u, m.time, m.seed, 1.2)
                }), d(u, o.e), x.glow = 1 + .12 * Math.sin(m.time * 3)
            }
        }
    };
    return {
        key: "hero:chijin",
        geometry: r,
        rig: n.rig,
        height: 2.3,
        radius: .64,
        scale: fw,
        stride: dw.stride * fw,
        triangles: t.triangleCount,
        attach: {
            head: {
                joint: i.head,
                x: 0,
                y: .25,
                z: 0
            },
            chest: {
                joint: i.chest,
                x: 0,
                y: .08,
                z: 0
            },
            handR: {
                joint: i.handR,
                x: 0,
                y: -.07,
                z: 0
            },
            handL: {
                joint: i.handL,
                x: 0,
                y: -.07,
                z: 0
            },
            weapon: {
                joint: i.propR,
                x: 0,
                y: -.4,
                z: Co.head
            },
            muzzle: {
                joint: i.propR,
                x: 0,
                y: -.4,
                z: Co.head
            }
        },
        blend: (u, m) => m === "attack" || m === "dash" || m === "cast_s2" ? .07 : m === "dead" ? .05 : u === "dash" || u === "spin" ? .18 : .13,
        animate: h
    }
}
const jt = {
        robe: 3108728,
        robeDark: 1919570,
        pants: 2832704,
        pantsDark: 1713451,
        wrap: 12168850,
        wrapDark: 8747874,
        leather: 9069112,
        leatherDark: 5914146,
        leatherLight: 11107660,
        iron: 5857643,
        ironLight: 9410723,
        brass: 13212229,
        brassDark: 9069862,
        skin: 14263678,
        hair: 2763310,
        hairHi: 6974064,
        cap: 1841952,
        capHi: 3815490,
        pheasant: 10515010,
        pheasantTip: 2759698,
        lining: 15327951,
        liningShade: 12564126,
        lacquer: 3811874,
        lacquerDark: 1905938,
        bone: 15260864,
        silk: 11547690,
        shaft: 13150304,
        head: 6975608,
        feather: 16052712,
        featherShade: 13223094,
        jade: 15134688
    },
    RU = {
        ...Am,
        hipX: .125,
        shoulderX: .31,
        clavX: .09,
        elbowY: 1.05,
        wristY: .76,
        handY: .67
    },
    uw = 1.2,
    pw = Math.PI / 180,
    Ra = {
        tip: .86,
        string: .2
    };

function CU() {
    const n = Gh(RU),
        {
            rig: t,
            J: e,
            d: s
        } = n,
        i = new Ls,
        a = s.shoulderX,
        o = s.handY,
        r = .95,
        l = t.add("bowUp", e.propL, a, o, .12),
        c = t.add("bowDn", e.propL, a, o, -.12),
        f = t.add("nock", e.propL, a, o + Ra.string, 0),
        d = t.add("arrow", f, a, o + Ra.string, 0),
        h = b => [
            [b * .13, 1.36, -.19],
            [b * .19, 1.14, -.28],
            [b * .22, .92, -.33],
            [b * .24, .7, -.36]
        ],
        u = t.addChain("capeL", e.chest, h(1).slice(0, 3)),
        m = t.addChain("capeR", e.chest, h(-1).slice(0, 3));
    for (const b of [u, m]) t.chain({
        joints: b,
        tip: [0, -.22, -.03],
        stiffness: 4,
        drag: .91,
        gravity: 8,
        maxAngle: 70,
        wind: 2.4,
        colliders: [{
            joint: e.hips,
            x: 0,
            y: -.02,
            z: 0,
            r: .26
        }, {
            joint: e.chest,
            x: 0,
            y: 0,
            z: 0,
            r: .22
        }]
    });
    const x = (b, w) => {
        const T = b >= 0 ? e.thighL : e.thighR;
        return w >= .9 ? [e.hips, e.hips, 1] : [e.hips, T, hi((w - .52) / .38)]
    };
    i.sym(b => {
        const w = s.hipX;
        i.bone(b > 0 ? e.thighL : e.thighR).paint(jt.pants, {
            c2: jt.pantsDark,
            ao: .88,
            ao2: 1,
            mat: K.cloth
        }), i.limb([w, s.hipY + .04, 0], [w, s.kneeY, 0], .112, .086, {
            seg: 8,
            bulge: .04
        })
    });
    for (const b of [1, -1]) {
        i.paint(jt.leatherDark, {
            c2: jt.leather,
            gloss: .25,
            mat: K.leather
        }), Ox(i, n, b, {
            top: .3,
            rTop: .088,
            rAnkle: .074,
            len: .23,
            toe: .02
        });
        const w = b > 0 ? e.shinL : e.shinR;
        i.bone(w).paint(jt.wrap, {
            c2: jt.wrapDark,
            mat: K.cloth
        }), i.lathe([
            [.28, .084, .084, b * s.hipX, 0],
            [.33, .088, .088, b * s.hipX, 0],
            [.43, .09, .09, b * s.hipX, 0],
            [.46, .084, .084, b * s.hipX, 0]
        ], {
            seg: 8
        }), i.paint(jt.leatherDark, {
            c2: jt.leather,
            mat: K.leather
        }), i.g(pt(b * s.hipX, .37, 0, 12, 0, 0), () => i.torus(.091, .008, .011, 8, 3, {
            crease: 30
        }))
    } {
        const b = [
                [.5, .2, .19, 0, 0],
                [.62, .195, .18, 0, 0],
                [.78, .18, .16, 0, 0],
                [.92, .17, .14, 0, 0]
            ],
            w = (T, E) => 1 + (E < 2 ? .03 * Math.sin(T * 6) : 0);
        i.bind(x).paint(jt.robe, {
            c2: jt.robeDark,
            ao: .9,
            ao2: 1,
            mat: K.cloth,
            by: (T, E) => (E - .5) / .4
        }), i.lathe(b, {
            seg: 14,
            cap0: !1,
            cap1: !1,
            shape: w
        }), i.paint(jt.robeDark, {
            c2: jt.pantsDark,
            mat: K.cloth
        }), i.lathe([
            [.49, .204, .194],
            [.5, .208, .198],
            [.55, .204, .192],
            [.56, .198, .186]
        ], {
            seg: 14,
            cap0: !1,
            cap1: !1,
            shape: T => 1 + .03 * Math.sin(T * 6)
        })
    }
    const p = [
            [.84, .17, .14],
            [.92, .172, .138],
            [1, .152, .118],
            [1.1, .172, .13],
            [1.21, .215, .152],
            [1.32, .22, .142],
            [1.385, .14, .108],
            [1.425, .072, .068]
        ],
        g = b => {
            for (let w = 1; w < p.length; w++)
                if (b <= p[w][0]) {
                    const T = Math.max(0, (b - p[w - 1][0]) / (p[w][0] - p[w - 1][0]));
                    return [bt(p[w - 1][1], p[w][1], T), bt(p[w - 1][2], p[w][2], T)]
                } return [p[p.length - 1][1], p[p.length - 1][2]]
        },
        y = (b, w) => b.map((T, E) => [T, g(T)[0] + w[E], g(T)[1] + w[E]]);
    i.bind(Bl(n)).paint(jt.robe, {
        c2: jt.robeDark,
        ao: .88,
        ao2: 1,
        mat: K.cloth
    }), i.lathe(p, {
        seg: 12
    }), i.bone(e.neck).paint(jt.skin, {
        ao: .75,
        glow: .05,
        mat: K.skin
    }), i.lathe([
        [1.4, .064, .064],
        [1.53, .062, .062]
    ], {
        seg: 8,
        cap0: !1
    }), i.bone(e.chest).paint(jt.robeDark, {
        c2: jt.pantsDark,
        mat: K.cloth
    }), i.tube([
        [.07, 1.445, .05, .026, .01],
        [.04, 1.39, .115, .028, .01],
        [-.02, 1.33, .135, .028, .01]
    ], {
        seg: 4,
        up: [1, .4, 0]
    }), i.tube([
        [-.07, 1.445, .05, .026, .01],
        [-.045, 1.4, .108, .026, .01]
    ], {
        seg: 4,
        up: [1, -.4, 0]
    }), i.bind(Bl(n)).paint(jt.leatherDark, {
        c2: jt.leatherLight,
        gloss: .25,
        ao: .82,
        ao2: 1,
        mat: K.leather,
        pattern: En.scale,
        patternScale: 13,
        patternAmt: .3
    }), i.lathe(y([1.03, 1.06, 1.15, 1.25, 1.33, 1.37], [.008, .024, .022, .02, .018, .008]), {
        seg: 12,
        cap0: !1,
        cap1: !1
    }), i.bone(e.chest).paint(jt.iron, {
        c2: jt.ironLight,
        gloss: .8,
        mat: K.metal,
        pattern: En.scale,
        patternScale: 16,
        patternAmt: .35
    }), i.sheet(4, 2, (b, w) => {
        const T = bt(58, 122, b) * pw,
            E = bt(1.3, 1.17, w),
            A = g(E);
        return [Math.cos(T) * (A[0] + .028), E + (Math.round(b * 4) % 2 ? .006 : 0), Math.sin(T) * (A[1] + .028)]
    }), i.paint(jt.leatherDark, {
        c2: jt.leather,
        gloss: .3,
        mat: K.leather
    }), i.tube([
        [.2, 1.37, .07, .03, .012],
        [.08, 1.26, .17, .032, .012],
        [-.08, 1.12, .165, .032, .012],
        [-.18, 1.04, .08, .03, .012]
    ], {
        seg: 4,
        up: [0, .6, .8]
    }), i.tube([
        [-.2, 1.37, .07, .03, .012],
        [-.08, 1.26, .17, .032, .012],
        [.08, 1.12, .165, .032, .012],
        [.18, 1.04, .08, .03, .012]
    ], {
        seg: 4,
        up: [0, .6, .8]
    }), i.paint(jt.brass, {
        c2: jt.brassDark,
        gloss: 1,
        mat: K.metal
    }), i.ball(0, 1.19, .182, .032, .032, .016, 0), i.bone(e.spine).paint(jt.leatherDark, {
        c2: jt.leather,
        gloss: .3,
        mat: K.leather
    }), i.lathe([
        [.93, .178, .146],
        [.945, .186, .152],
        [1, .168, .136],
        [1.015, .16, .13]
    ], {
        seg: 12
    }), i.paint(jt.brass, {
        c2: jt.brassDark,
        gloss: 1,
        mat: K.metal
    }), i.g(pt(0, .97, .15, 0, 0, 0), () => i.extrude([
        [-.05, .012],
        [.03, .022],
        [.055, 0],
        [.03, -.022],
        [-.05, -.012]
    ], .02, .006));
    const v = (b, w, T, E, A, C, R, I, P, F) => {
        i.bone(b).paint(I, {
            c2: P,
            gloss: F === K.metal ? .8 : .25,
            ao: .82,
            ao2: 1,
            mat: F,
            pattern: En.scale,
            patternScale: 14,
            patternAmt: .3
        }), i.g(pt(w, T, 0, 0, 0, R), () => {
            i.lathe([
                [-A * .34, E, C],
                [-A * .1, E * 1.02, C * 1.02],
                [A * .6, E * .72, C * .72],
                [A, E * .2, C * .2]
            ], {
                seg: 9,
                crease: 50
            })
        })
    };
    v(e.clavL, .33, 1.42, .15, .075, .15, -22, jt.leatherDark, jt.leatherLight, K.leather), v(e.armL, .37, 1.3, .12, .06, .125, -42, jt.iron, jt.ironLight, K.metal), i.bone(e.armL).paint(jt.brass, {
        c2: jt.brassDark,
        gloss: 1,
        mat: K.metal
    }), i.g(pt(.37, 1.3, 0, 0, 0, -42), () => i.lathe([
        [-.026, .118, .123],
        [-.016, .128, .133],
        [-.006, .122, .127]
    ], {
        seg: 9,
        cap0: !1,
        cap1: !1,
        crease: 30
    })), i.sym(b => {
        const w = s.shoulderX;
        i.bone(b > 0 ? e.armL : e.armR).paint(jt.robe, {
            c2: jt.robeDark,
            ao: .9,
            ao2: 1,
            mat: K.cloth
        }), i.ball(w, s.shoulderY, 0, .082, .08, .082, 1), i.limb([w, s.shoulderY, 0], [w, s.elbowY, 0], .076, .064, {
            seg: 8
        }), i.paint(16777215, {
            team: 1,
            mat: K.cloth
        }), Wd(i, w, s.elbowY + .1, 0, .07, .07, .012, .03, 8), i.bone(b > 0 ? e.foreL : e.foreR).paint(jt.robe, {
            c2: jt.robeDark,
            mat: K.cloth
        }), i.ball(w, s.elbowY, 0, .064, .064, .064, 1), i.limb([w, s.elbowY, 0], [w, s.wristY, 0], .06, .052, {
            seg: 8
        }), i.paint(jt.leather, {
            c2: jt.leatherDark,
            gloss: .25,
            mat: K.leather
        });
        const T = b > 0 ? .24 : .1;
        i.lathe([
            [s.wristY - .01, .058, .058, w, 0],
            [s.wristY + .02, .07, .07, w, 0],
            [s.wristY + T, .074, .074, w, 0],
            [s.wristY + T + .014, .062, .062, w, 0]
        ], {
            seg: 8
        }), b > 0 && (i.paint(jt.leatherDark, {
            c2: jt.leather,
            mat: K.leather
        }), Wd(i, w, s.wristY + .12, 0, .074, .074, .008, .012, 8))
    }), i.paint(jt.skin, {
        glow: .06,
        ao: .9,
        mat: K.skin
    }), Ko(i, n, 1, .056), Ko(i, n, -1, .056), i.bone(e.handR).paint(jt.jade, {
        c2: 13031104,
        gloss: .9,
        mat: K.crystal
    }), i.g(pt(-s.shoulderX + .012, s.handY + .02, .05, 70, 0, -20), () => i.torus(.017, .008, .008, 8, 3, {
        crease: 40
    })), i.bone(e.chest).paint(jt.robeDark, {
        c2: jt.robe,
        ao: .9,
        mat: K.cloth
    }), i.sheet(8, 2, (b, w) => {
        const T = bt(200, 340, b) * pw,
            A = [
                [1.45, .11, .1],
                [1.4, .25, .18],
                [1.33, .29, .22]
            ][Math.round(w * 2)];
        return [Math.cos(T) * A[1], A[0], Math.sin(T) * A[2] - .02]
    }), i.paint(jt.lining, {
        c2: jt.liningShade,
        mat: K.cloth
    }), i.g(pt(0, 1.455, -.02, 10, 0, 0, 1, 1, .9), () => i.torus(.105, .03, .028, 10, 4));
    for (const [b, w] of [
            [u, 1],
            [m, -1]
        ]) {
        const T = h(w),
            E = C => Fi(.13, .17, C);
        i.bind(Zi(b, T, e.chest)).paint(jt.robe, {
            c2: jt.robeDark,
            mat: K.cloth
        }), Js(i, T.map(C => [C[0], C[1], C[2] - .01]), {
            width: E,
            axis: [1, 0, w * .35],
            bow: [0, 0, -.03],
            nu: 3,
            nv: 6,
            tail: "flat",
            wave: .2
        }), i.paint(jt.lining, {
            c2: jt.liningShade,
            mat: K.cloth
        });
        const A = [0, .3, .6, .86].map(C => Li(T, C));
        Js(i, A.map(C => [C[0], C[1], C[2] + .006]), {
            width: C => E(C * .86),
            axis: [1, 0, w * .35],
            bow: [0, 0, -.03],
            nu: 3,
            nv: 5,
            tail: "flat"
        }), i.paint(16777215, {
            team: 1,
            mat: K.cloth
        }), Js(i, [Li(T, .86), Li(T, .93), Li(T, 1)].map(C => [C[0], C[1], C[2] + .006]), {
            width: C => E(.86 + C * .14),
            axis: [1, 0, w * .35],
            bow: [0, 0, -.03],
            nu: 3,
            nv: 2,
            tail: "flat"
        })
    }
    i.bone(e.hips), i.g(pt(-.25, .86, -.1, -32, 0, 26), () => {
        i.paint(jt.leatherDark, {
            c2: jt.leather,
            gloss: .3,
            mat: K.leather
        }), i.lathe([
            [-.34, .035, .03],
            [-.3, .06, .05],
            [.12, .078, .06],
            [.2, .085, .066]
        ], {
            seg: 8,
            cap1: !1
        }), i.paint(jt.brass, {
            c2: jt.brassDark,
            gloss: 1,
            mat: K.metal
        }), Wd(i, 0, .19, 0, .088, .068, .01, .016, 8), Wd(i, 0, -.2, 0, .072, .058, .008, .012, 8);
        for (let b = 0; b < 7; b++) {
            const w = bt(-.055, .055, b / 6),
                T = b % 2 ? .018 : -.016,
                E = .44 + b % 3 * .025;
            i.paint(jt.shaft, {
                c2: 10125376,
                mat: K.leather
            }), i.tube([
                [w, .1, T, .007],
                [w * 1.2, E, T, .007]
            ], {
                seg: 3
            }), i.paint(16777215, {
                team: 1,
                mat: K.cloth
            }), i.tube([
                [w * 1.2, E - .2, T, .011],
                [w * 1.2, E - .18, T, .011]
            ], {
                seg: 3
            }), i.paint(jt.feather, {
                c2: jt.featherShade,
                mat: K.fur,
                line: 0
            }), i.g(pt(w * 1.2, E - .07, T, 0, 60 + b * 20, 0), () => i.extrude([
                [-.04, -.1],
                [.04, -.1],
                [.045, .07],
                [0, .1],
                [-.045, .07]
            ], .006, 0))
        }
    }), i.g(pt(.2, .9, .02, 64, 0, -14), () => {
        i.paint(jt.lacquerDark, {
            c2: jt.lacquer,
            gloss: .6,
            mat: K.leather
        }), i.tube([
            [0, 0, -.04, .022, .012],
            [0, 0, .42, .024, .012],
            [0, -.01, .48, .012, .008]
        ], {
            seg: 4,
            up: [0, 1, 0]
        }), i.paint(jt.leatherDark, {
            mat: K.leather
        }), i.tube([
            [0, 0, -.06, .016],
            [0, 0, -.2, .016]
        ], {
            seg: 5
        }), i.paint(jt.iron, {
            c2: jt.ironLight,
            gloss: .8,
            mat: K.metal
        }), i.g(pt(0, 0, -.24, 90, 0, 0), () => i.torus(.035, .009, .009, 6, 3, {
            crease: 30
        }))
    });
    const _ = qh(i, n, jt.skin, r, .25, 1.04),
        k = _.cy;
    Xh(i, n, _, {
        iris: 2759700,
        irisGlow: .05,
        irisSize: .62,
        brow: jt.hair,
        browTilt: 14,
        browH: .022,
        browLen: 1.1,
        eyeW: .052,
        eyeH: .034,
        slant: 6,
        lash: .017,
        lip: 10115656,
        skin: jt.skin,
        nose: 1,
        ears: !0,
        mouthW: .95,
        smile: -.15,
        lite: !0
    }), Cm(i, n, _, {
        c: jt.hair,
        c2: jt.hairHi,
        thick: .024,
        gloss: .2,
        line: b => b < .85 ? .17 - .015 * Math.cos(b / .85 * Math.PI * .5) : b < 1.4 ? Fi(.16, -.06, (b - .85) / .55) : -.28
    }), Bx(i, n, _, {
        c: jt.hair,
        c2: jt.hairHi,
        spread: 0,
        tufts: 1,
        len: .075,
        tuftR: .026,
        puff: .1,
        mustache: .075,
        mustacheR: .012,
        curl: -.012,
        gloss: .1,
        tuftSeg: 4
    }), i.bone(e.head).paint(jt.hairHi, {
        c2: jt.hair,
        mat: K.fur
    }), i.sym(() => {
        const b = k + .02,
            w = _.ring(.02);
        i.tube([
            [w[0] * .95, b + .07, w[2] + w[1] * .26, .01, .022],
            [w[0] * .98, b - 0, w[2] + w[1] * .28, .01, .02],
            [w[0] * .92, b - .06, w[2] + w[1] * .32, .004, .008]
        ], {
            seg: 4,
            crease: 180,
            up: [0, 0, 1]
        })
    });
    {
        const b = (w, T) => {
            const E = _.ring(w * r);
            return [k + w * r, E[0] + T, E[1] + T, 0, E[2]]
        };
        i.paint(jt.cap, {
            c2: jt.capHi,
            gloss: .5,
            mat: K.leather
        }), i.lathe([b(.13, .012), b(.15, .016), b(.17, .014)], {
            seg: 14,
            cap0: !1,
            cap1: !1,
            crease: 40
        }), i.g(pt(0, k + .19, -.1, -24, 0, 0), () => {
            i.lathe([
                [-.06, .11, .11],
                [.04, .105, .11],
                [.11, .085, .095],
                [.15, .05, .06],
                [.165, .02, .02]
            ], {
                seg: 10,
                crease: 50
            })
        }), i.paint(jt.brass, {
            c2: jt.brassDark,
            gloss: 1,
            mat: K.metal
        }), i.sym(() => i.ball(.13, k + .22, -.06, .022, .022, .014, 0));
        for (const w of [1, -1]) {
            const A = I => {
                    const P = I * I;
                    return [w * (.075 + .6 * (.2 * I + .1 * P)), k + .26 + .6 * (.66 * I - .34 * P), -.13 - .6 * (.5 * I + .46 * P)]
                },
                C = I => .012 + .038 * Math.pow(Math.sin(Math.PI * .86 * Math.pow(I, .7)), .8) * (1 - .3 * I),
                R = [];
            for (let I = 0; I <= 8; I++) {
                const P = I / 8,
                    F = A(P);
                R.push([F[0], F[1], F[2], I === 8 ? .004 : C(P), .006])
            }
            i.paint(jt.pheasant, {
                c2: jt.pheasantTip,
                mat: K.fur,
                by: (I, P, F, L) => Math.min(1, (Math.round(L * 8) % 2 === 1 ? .7 : 0) + Math.max(0, L - .66) * 2.6)
            }), i.tube(R, {
                seg: 4,
                up: [w, 0, 0],
                crease: 180,
                cap0: !1
            }), i.paint(jt.bone, {
                c2: jt.pheasant,
                mat: K.fur,
                line: 0
            }), i.tube(R.slice(0, 8).map((I, P) => [I[0], I[1], I[2], .005 * (1 - P / 8 * .6), .011]), {
                seg: 4,
                up: [w, 0, 0],
                crease: 180,
                cap0: !1,
                cap1: !1
            }), i.paint(jt.brass, {
                c2: jt.brassDark,
                gloss: 1,
                mat: K.metal
            }), i.limb(A(-.06), A(.07), .02, .017, {
                seg: 4,
                cap0: !1
            })
        }
    }
    const M = b => -.04 + (Ra.string + .04) * (b * b * .7 + .3 * Math.pow(b, 4)),
        S = (b, w, T) => {
            const E = [];
            for (let A = 0; A <= 6; A++) {
                const C = bt(w, T, A / 6),
                    R = b * (.06 + C * (Ra.tip - .06));
                E.push([0, M(C), R, bt(.028, .016, C), bt(.036, .02, C)])
            }
            return E
        };
    return i.g(pt(a, o, 0), () => {
        i.bone(e.propL).paint(jt.silk, {
            c2: 6953492,
            gloss: .2,
            mat: K.cloth
        }), i.tube([
            [0, -.04, -.11, .026, .03],
            [0, -.045, 0, .03, .034],
            [0, -.04, .11, .026, .03]
        ], {
            seg: 6
        });
        for (const T of [1, -1]) {
            const E = T > 0 ? l : c;
            i.bind((C, R, I) => [E, e.propL, hi((Math.abs(I) - .1) / .14)]), i.paint(jt.lacquer, {
                c2: jt.lacquerDark,
                gloss: .6,
                mat: K.leather
            }), i.tube(S(T, 0, 1), {
                seg: 5,
                up: [1, 0, 0]
            }), i.bone(E).paint(jt.bone, {
                c2: 12562056,
                gloss: .9,
                mat: K.crystal
            });
            const A = T * Ra.tip;
            i.tube([
                [0, Ra.string, A - T * .03, .016, .02],
                [0, Ra.string - .015, A + T * .05, .014, .018],
                [0, Ra.string - .07, A + T * .12, .008, .01]
            ], {
                seg: 4,
                up: [1, 0, 0]
            }), i.paint(jt.bone, {
                c2: 11048044,
                gloss: .7,
                mat: K.crystal,
                line: 0
            }), i.tube(S(T, .25, .55).map(C => [C[0], C[1] + .012, C[2], C[3] * .6, C[4] * 1.04]), {
                seg: 3,
                up: [1, 0, 0]
            })
        }
        const b = (T, E, A) => [A >= 0 ? l : c, f, hi(Math.abs(A) / Ra.tip)];
        i.bind(b).paint(15919830, {
            line: 0,
            mat: K.cloth
        });
        const w = [];
        for (let T = 0; T <= 8; T++) w.push([0, Ra.string, bt(-.86, Ra.tip, T / 8), .005]);
        i.tube(w, {
            seg: 3,
            up: [1, 0, 0]
        }), i.bone(d).paint(jt.shaft, {
            c2: 10125376,
            mat: K.leather
        }), i.tube([
            [0, Ra.string, 0, .009],
            [0, -.78, 0, .009]
        ], {
            seg: 4
        }), i.paint(jt.head, {
            c2: 12113116,
            gloss: 1,
            glow: .18,
            mat: K.metal
        }), i.g(pt(0, -.78, 0, 180, 0, 0), () => i.crystal(.028, .12, 4, .75, .05)), i.paint(16777215, {
            team: 1,
            mat: K.cloth
        }), i.tube([
            [0, .02, 0, .012],
            [0, 0, 0, .012]
        ], {
            seg: 4
        }), i.paint(jt.feather, {
            c2: jt.featherShade,
            mat: K.fur,
            line: 0
        });
        for (let T = 0; T < 3; T++) i.g(pt(0, .11, 0, 0, T * 120, 0), () => i.extrude([
            [0, -.07],
            [.04, -.04],
            [.04, .05],
            [0, .07]
        ], .006, 0))
    }), i.bakeGrounding(2.05, .75, .9), {
        h: n,
        b: i,
        extra: {
            bowUp: l,
            bowDn: c,
            nock: f,
            arrow: d
        }
    }
}
const mw = {
    ...Rm,
    stride: 2.8,
    stance: .33,
    lift: .28,
    bob: .05,
    drop: .05,
    lean: 14,
    twist: 9,
    width: .12,
    arm: 0
};

function LU(n) {
    const t = ge(n, null, {
            hipsPos: [0, -.02, 0],
            hips: [0, -22, -2],
            spine: [0, 4, 1],
            chest: [-2, 4, 0],
            neck: [0, 8, 0],
            head: [-2, 10, 0],
            footL: [.14, .09, .12, 0, 0],
            footR: [-.15, .09, -.1, 0, -34],
            armL: [-6, 0, 22],
            foreL: [-30, 0, 0],
            propL: [-50, 0, -30],
            armR: [22, 0, -14],
            foreR: [-24, 0, 0]
        }),
        e = ge(n, null, {
            hipsPos: [0, -.08, 0],
            hips: [0, -48, 0],
            spine: [0, -16, 0],
            chest: [-2, -22, 0],
            neck: [0, 36, 0],
            head: [0, 44, 0],
            footL: [.1, .09, .32, 0, -24],
            footR: [-.12, .09, -.28, 0, -80],
            armL: [0, 6, 88],
            foreL: [0, 0, 0],
            propL: [0, 90, 0]
        }),
        s = ge(n, e, {
            hipsPos: [0, -.18, -.02],
            spine: [4, -16, 0],
            footL: [.12, .09, .4, 0, -24],
            footR: [-.14, .09, -.34, 0, -80]
        }),
        i = ge(n, e, {
            hipsPos: [0, -.12, -.04],
            spine: [0, -16, 12],
            chest: [-2, -22, 20],
            neck: [-10, 36, -8],
            head: [-24, 44, 0],
            armL: [0, 6, 104]
        }),
        a = ge(n, null, {
            armL: [-20, 0, 14],
            foreL: [-50, 0, 0],
            propL: [-30, 0, 20],
            armR: [0, 0, -12],
            foreR: [-70, 0, 0]
        }),
        o = ge(n, null, {
            hipsPos: [0, -.16, 0],
            hips: [34, 0, 0],
            spine: [22, 0, 0],
            chest: [16, 0, 0],
            head: [24, 0, 0],
            footL: [.12, .38, .16, 30, 0],
            footR: [-.12, .3, .02, 40, 0],
            armL: [-40, 0, 30],
            foreL: [-70, 0, 0],
            propL: [-20, 0, 30],
            armR: [-34, 0, -26],
            foreR: [-90, 0, 0]
        }),
        r = ge(n, null, {
            hipsPos: [0, -.04, 0],
            hips: [0, -10, 0],
            spine: [2, 2, 0],
            chest: [2, 4, 0],
            neck: [4, 0, 0],
            head: [10, 4, 0],
            footL: [.15, .09, .06, 0, 6],
            footR: [-.15, .09, -.04, 0, -16],
            armL: [-38, 0, 14],
            foreL: [-56, 0, 0],
            propL: [-34, 0, -8]
        }),
        l = Wh(n, t, {
            limp: {
                propL: [-30, 0, 20]
            },
            lying: {
                armL: [-6, 0, 70],
                propL: [20, 90, -20]
            }
        });
    return {
        stance: t,
        aim: e,
        aimLow: s,
        aimUp: i,
        tmp: jl(n),
        runArms: a,
        tuck: o,
        channel: r,
        common: l
    }
}
const kp = new Float32Array(8),
    IU = [0, 0, 0],
    gw = [0, 0, 0, 1],
    m2 = [-125, -48, 0];

function PU() {
    const {
        h: n,
        b: t,
        extra: e
    } = CU(), s = LU(n), i = n.J, a = s.tmp, o = t.build(), r = (c, f, d, h, u) => {
        const m = ma(f, 0, d * .42),
            x = ma(f, Math.min(.9, d + .3), 1),
            p = m * m * (3 - 2 * m) * (1 - x * x * (3 - 2 * x));
        A8(a, s.stance, u, p);
        const g = f < d;
        let y = 0;
        if (g) {
            const _ = ma(f, d * .3, d * .95);
            y = h * (1 - (1 - _) * (1 - _))
        } else {
            const _ = (f - d) / .12;
            y = _ < 1 ? -.035 * Math.sin(_ * Math.PI * 2.5) * (1 - _) : 0
        }
        Un(n, c, a), c.pos(e.nock, 0, y, 0);
        const v = y / .5 * 16;
        if (c.rot(e.bowUp, -v, 0, 0), c.rot(e.bowDn, v, 0, 0), c.scale(e.arrow, g && f > d * .2 ? Math.min(1, ma(f, d * .2, d * .3) * 1.2) : 0), p > .02)
            if (g) {
                const _ = ma(f, d * .1, d * .34),
                    k = c.q;
                for (let M = 0; M < 4; M++) kp[M] = k[i.armR * 4 + M], kp[4 + M] = k[i.foreR * 4 + M];
                P0(n, c, -1, e.nock, 0, .06, 0, -.3, .55, -1), _ < 1 && (S0(k, i.armR * 4, kp, 0, _), S0(k, i.foreR * 4, kp, 4, _))
            } else {
                const _ = ma(f, d, d + .16),
                    k = .5 + .35 * _;
                P0(n, c, -1, e.nock, .02, k * p + .06, .04 * _, -.3, .55, -1)
            } return g ? ma(f, d * .3, d) : Math.max(0, 1 - (f - d) / .15)
    }, l = (c, f, d) => {
        if (c.scale(e.arrow, 0), jh(n, c, f.anim === "leap" ? "airborne" : f.anim, f.t, f.p, f.time, s.common)) {
            f.anim === "dead" && (d.glow = Math.max(.15, 1 - f.t * 1.2));
            return
        }
        switch (f.anim) {
            case "move": {
                Mf(n, c, f.stride, mw, () => {
                    const h = s.runArms.e,
                        u = Math.cos(f.stride * Math.PI * 2);
                    c.rot(i.armL, h[i.armL * 3] + u * 6, 0, h[i.armL * 3 + 2]), c.rot(i.foreL, h[i.foreL * 3], 0, 0), c.rot(i.propL, h[i.propL * 3] + u * 3, 0, h[i.propL * 3 + 2]), c.rot(i.armR, h[i.armR * 3] - u * 34, 0, h[i.armR * 3 + 2]), c.rot(i.foreR, h[i.foreR * 3] - u * 14, 0, 0)
                });
                break
            }
            case "attack": {
                const h = r(c, Vh(f.p, f.windup), .35, .54, s.aim);
                d.glow = 1 + h * ((f.mode & 1) !== 0 ? 2.2 : .9);
                break
            }
            case "cast_s1": {
                const h = r(c, f.p, .4, .62, s.aimLow),
                    u = f.p > .4 ? Math.sin(ma(f.p, .4, .62) * Math.PI) : 0;
                c.add(i.propL, 0, 0, -u * 10), c.add(i.armL, 0, u * 6, 0), d.glow = 1 + h * 2.4;
                break
            }
            case "cast_ult": {
                const h = r(c, f.p, .4, .58, s.aimUp);
                d.glow = 1 + h * 2.6;
                break
            }
            case "cast_s2":
            case "dash": {
                Un(n, c, s.tuck, () => {
                    const h = f.anim === "dash" ? f.p : 0,
                        u = h * Math.PI * 2,
                        m = .7;
                    c.rot(i.root, 360 * h, 0, 0), c.pos(i.root, 0, m * (1 - Math.cos(u)) + .15 * Math.sin(h * Math.PI), -m * Math.sin(u))
                }), d.glow = 1.8;
                break
            }
            case "spin":
            case "channel": {
                Un(n, c, s.channel, () => Yo(n, c, f.time, f.seed, .6)), P0(n, c, -1, i.handL, -.02, .1, .05, -.6, -.4, .6), d.glow = 1 + .4 * (.5 + .5 * Math.sin(f.time * 5));
                break
            }
            default:
                Un(n, c, s.stance, () => {
                    Yo(n, c, f.time, f.seed), c.add(i.hips, 0, 0, Math.sin(f.time * .8 + f.seed * 4) * 1.2)
                }), Tm(n.rig, c, i.handL, IU, gw), Em(c, i.propL, gw, m2[0] + Math.sin(f.time * 1.1) * 2, m2[1], m2[2]), d.glow = 1 + .08 * Math.sin(f.time * 2.6)
        }
    };
    return {
        key: "hero:fengling",
        geometry: o,
        rig: n.rig,
        height: 2.06,
        radius: .58,
        scale: uw,
        stride: mw.stride * uw,
        triangles: t.triangleCount,
        attach: {
            head: {
                joint: i.head,
                x: 0,
                y: .25,
                z: 0
            },
            chest: {
                joint: i.chest,
                x: 0,
                y: .08,
                z: 0
            },
            handR: {
                joint: i.handR,
                x: 0,
                y: -.07,
                z: 0
            },
            handL: {
                joint: i.handL,
                x: 0,
                y: -.07,
                z: 0
            },
            weapon: {
                joint: i.propL,
                x: 0,
                y: -.2,
                z: 0
            },
            muzzle: {
                joint: i.propL,
                x: 0,
                y: -.5,
                z: 0
            }
        },
        blend: (c, f) => f === "attack" ? .06 : f === "dash" || f === "dead" ? .05 : .13,
        animate: l
    }
}
const de = {
        ironLight: 8161432,
        ironDark: 3423046,
        bronze: 14263361,
        bronzeDark: 9726250,
        lacquer: 1775645,
        lacquerHi: 3814464,
        red: 11022378,
        redDark: 7216924,
        cloth: 8015408,
        clothDark: 5518370,
        clothLight: 10119746,
        skirt: 9190186,
        skirtDark: 6038297,
        steel: 13226714,
        steelDark: 8161428,
        skin: 14263932,
        hair: 2235420,
        hairHi: 4010544,
        leather: 4994600,
        leatherDark: 2891544,
        amber: 16761690
    },
    DU = {
        ankleY: .11,
        kneeY: .42,
        hipY: .76,
        hipX: .19,
        pelvisY: .8,
        spineY: .98,
        chestY: 1.2,
        neckY: 1.54,
        headY: 1.56,
        clavX: .16,
        shoulderX: .47,
        shoulderY: 1.43,
        elbowY: 1.06,
        wristY: .73,
        handY: .61
    },
    xw = 1.33,
    m0 = Math.PI / 180,
    xd = {
        h: 1.45,
        w: .45
    };

function bc(n, t) {
    const e = t.a0 ?? 0,
        s = t.a1 ?? 360,
        i = t.n * 2,
        a = t.scallop ?? .016,
        o = t.groove ?? .012,
        r = t.lip ?? .014;
    n.sheet(i, 2, (l, c) => {
        const d = Math.round(l * i) % 2 === 0,
            h = (e + (s - e) * l) * m0,
            u = (d ? -o : 0) + (c > .4 ? r * (c > .9 ? 1 : .7) : 0),
            m = bt(t.top[0], t.bot[0], c) + u,
            x = bt(t.top[1], t.bot[1], c) + u,
            p = bt(t.yTop, t.yBot, c) + (c > .9 && d ? a : 0);
        return [(t.cx ?? 0) + Math.cos(h) * m, p, (t.cz ?? 0) + Math.sin(h) * x]
    }, t.double ?? !1, 34)
}

function zU() {
    const n = Gh(DU),
        {
            rig: t,
            J: e,
            d: s
        } = n,
        i = new Ls;
    i.crease = 36;
    const a = t.add("shield", e.foreL, s.shoulderX + .17, .9, .03),
        o = [
            [0, .86, .285],
            [0, .64, .31],
            [0, .44, .315],
            [0, .27, .315]
        ],
        r = t.addChain("tab", e.hips, o.slice(0, 3));
    t.chain({
        joints: r,
        tip: [0, -.17, 0],
        stiffness: 9,
        drag: .85,
        gravity: 10,
        maxAngle: 45
    });
    const l = [
            [0, .86, -.27],
            [0, .62, -.31],
            [0, .4, -.32],
            [0, .22, -.32]
        ],
        c = t.addChain("tail", e.hips, l.slice(0, 3));
    t.chain({
        joints: c,
        tip: [0, -.18, 0],
        stiffness: 8,
        drag: .86,
        gravity: 10,
        maxAngle: 50
    });
    const f = 1.12,
        d = s.headY + .25 * f,
        h = [
            [0, d + .2 * f, -.06],
            [0, d + .4 * f, -.2],
            [0, d + .58 * f, -.36]
        ],
        u = t.addChain("mane", e.head, h.slice(0, 2));
    t.chain({
        joints: u,
        tip: [0, .2, -.16],
        stiffness: 16,
        drag: .8,
        gravity: 3,
        maxAngle: 26,
        wind: .8
    }), i.sym(C => {
        const R = s.hipX;
        i.bone(C > 0 ? e.thighL : e.thighR).paint(de.clothDark, {
            c2: de.cloth,
            ao: .85,
            ao2: 1,
            mat: K.cloth
        }), i.limb([R, s.hipY + .06, 0], [R, s.kneeY - .02, 0], .19, .155, {
            seg: 7
        }), i.bone(C > 0 ? e.shinL : e.shinR).paint(de.leatherDark, {
            c2: de.leather,
            gloss: .2,
            mat: K.leather
        }), i.lathe([
            [s.ankleY - .01, .135, .145, R, 0],
            [.22, .156, .168, R, -.008],
            [.44, .158, .16, R, 0],
            [.47, .12, .12, R, 0]
        ], {
            seg: 8
        }), i.paint(de.clothLight, {
            c2: de.cloth,
            mat: K.cloth
        });
        for (const I of [.17, .29]) i.lathe([
            [I, .158, .168, R, -.006],
            [I + .035, .162, .171, R, -.006]
        ], {
            seg: 8,
            cap0: !1,
            cap1: !1
        });
        i.paint(de.bronze, {
            c2: de.bronzeDark,
            gloss: 1,
            mat: K.metal
        }), i.ball(R, .43, .15, .04, .045, .025, 0), i.bone(C > 0 ? e.footL : e.footR).paint(1906194, {
            c2: de.leatherDark,
            gloss: .25,
            mat: K.leather
        }), i.tube([
            [R, .07, -.17, .12, .07],
            [R, .09, -.02, .15, .09],
            [R, .08, .22, .16, .08],
            [R, .07, .35, .14, .055]
        ], {
            seg: 8,
            power: 3.2,
            up: [1, 0, 0]
        })
    });
    const m = [
            [.64, .2, .17],
            [.74, .33, .26],
            [.9, .345, .275],
            [1, .335, .272],
            [1.14, .385, .3],
            [1.3, .43, .325],
            [1.42, .415, .3],
            [1.5, .29, .23],
            [1.57, .15, .14]
        ],
        x = C => {
            for (let R = 1; R < m.length; R++)
                if (C <= m[R][0]) {
                    const I = hi((C - m[R - 1][0]) / (m[R][0] - m[R - 1][0]));
                    return [bt(m[R - 1][1], m[R][1], I), bt(m[R - 1][2], m[R][2], I)]
                } return [m[m.length - 1][1], m[m.length - 1][2]]
        },
        p = (C, R) => [C[0] + R, C[1] + R];
    i.bind(Bl(n)).paint(de.clothDark, {
        c2: de.cloth,
        ao: .85,
        ao2: 1,
        mat: K.cloth
    }), i.lathe(m, {
        seg: 12
    }), i.bone(e.chest).paint(de.clothLight, {
        c2: de.cloth,
        mat: K.cloth
    }), i.g(pt(0, 1.535, .01, 14, 0, 0, 1, 1, .92), () => i.torus(.17, .05, .04, 10, 4)), i.bone(e.neck).paint(de.skin, {
        ao: .72,
        glow: .05,
        mat: K.skin
    }), i.lathe([
        [1.5, .125, .125],
        [1.66, .118, .122]
    ], {
        seg: 9,
        cap0: !1
    }), [
        [1.475, 1.3, e.chest],
        [1.325, 1.165, e.chest],
        [1.185, 1.045, e.spine],
        [1.065, .94, e.spine]
    ].forEach(([C, R, I], P) => {
        if (i.bone(I).paint(de.ironDark, {
                c2: de.ironLight,
                gloss: .4,
                ao: .7,
                ao2: 1,
                mat: K.metal,
                pattern: En.scale,
                patternScale: 9,
                patternAmt: .25
            }), bc(i, {
                yTop: C,
                yBot: R,
                top: p(x(C), P === 0 ? .012 : .02),
                bot: p(x(R), .03),
                n: 8
            }), P > 0) {
            i.paint(de.red, {
                c2: de.redDark,
                mat: K.cloth
            });
            const F = p(x(C - .012), .034);
            i.lathe([
                [C - .026, F[0], F[1]],
                [C - .004, F[0], F[1]]
            ], {
                seg: 12,
                cap0: !1,
                cap1: !1
            })
        }
    }), i.bone(e.spine).paint(de.leather, {
        c2: de.leatherDark,
        gloss: .2,
        mat: K.leather
    });
    {
        const C = p(x(.89), .04),
            R = p(x(.99), .04);
        i.lathe([
            [.875, C[0] - .012, C[1] - .012],
            [.89, C[0], C[1]],
            [.99, R[0], R[1]],
            [1.005, R[0] - .012, R[1] - .012]
        ], {
            seg: 12
        })
    }
    i.paint(de.bronze, {
        c2: de.bronzeDark,
        gloss: 1,
        mat: K.metal
    }), i.g(pt(0, .94, x(.94)[1] + .045), () => {
        i.g(pt(0, 0, 0, 0, 0, 0), () => i.extrude([
            [-.085, .07],
            [.085, .07],
            [.1, 0],
            [.06, -.075],
            [-.06, -.075],
            [-.1, 0]
        ], .04, .016)), i.paint(de.bronzeDark, {
            c2: de.bronze,
            gloss: 1,
            mat: K.metal
        }), i.sym(() => i.g(pt(.042, .022, .024, 0, 0, 18), () => i.box(0, 0, 0, .06, .022, .02))), i.ball(0, -.012, .026, .02, .034, .016, 0), i.paint(de.bronze, {
            gloss: 1,
            mat: K.metal
        }), i.g(pt(0, -.085, .02, 90, 0, 0), () => i.torus(.042, .012, .012, 6, 3, {
            crease: 30
        }))
    });
    const y = (C, R, I, P, F, L) => {
        i.bind(Zi(C, R, e.hips)).paint(16777215, {
            team: 1,
            mat: K.cloth
        });
        const B = R.map(G => [G[0], G[1], G[2] - Math.sign(F) * .006]);
        Js(i, B, {
            width: G => Fi(I, P, G) + .026,
            bow: [0, 0, F],
            nu: 2,
            nv: 5,
            tail: "swallow",
            tailLen: L + .03
        }), i.paint(de.skirt, {
            c2: de.skirtDark,
            mat: K.cloth
        }), Js(i, R, {
            width: G => Fi(I, P, G),
            bow: [0, 0, F],
            nu: 4,
            nv: 5,
            tail: "swallow",
            tailLen: L
        })
    };
    y(r, o, .15, .125, .03, .1), y(c, l, .2, .165, -.03, .12), i.sym(() => {
        i.bone(e.hips).paint(de.ironDark, {
            c2: de.ironLight,
            gloss: .4,
            ao: .75,
            ao2: 1,
            mat: K.metal,
            pattern: En.scale,
            patternScale: 9,
            patternAmt: .25
        }), bc(i, {
            yTop: .9,
            yBot: .72,
            top: [.36, .29],
            bot: [.4, .32],
            a0: -62,
            a1: 62,
            n: 3
        }), bc(i, {
            yTop: .75,
            yBot: .56,
            top: [.375, .3],
            bot: [.42, .335],
            a0: -56,
            a1: 56,
            n: 3
        }), i.paint(de.bronze, {
            c2: de.bronzeDark,
            gloss: 1,
            mat: K.metal
        }), i.tube([-56, 0, 56].map(C => [Math.cos(C * m0) * .436, .558, Math.sin(C * m0) * .35, .016, .014]), {
            seg: 4,
            up: [0, 1, 0]
        })
    }), i.sym(C => {
        const R = s.shoulderX;
        i.bone(C > 0 ? e.armL : e.armR).paint(de.cloth, {
            c2: de.clothDark,
            ao: .85,
            ao2: 1,
            mat: K.cloth
        }), i.limb([R, s.shoulderY + .06, 0], [R, s.elbowY - .03, 0], .16, .14, {
            seg: 7
        }), i.bone(C > 0 ? e.foreL : e.foreR).paint(de.clothDark, {
            c2: de.cloth,
            mat: K.cloth
        }), i.lathe([
            [s.wristY + .19, .15, .15, R, 0],
            [s.wristY + .21, .153, .153, R, 0],
            [s.elbowY + .05, .14, .14, R, 0]
        ], {
            seg: 8
        }), i.paint(de.leather, {
            c2: de.leatherDark,
            gloss: .2,
            mat: K.leather
        }), i.lathe([
            [s.wristY - .005, .112, .112, R, 0],
            [s.wristY + .03, .128, .128, R, 0],
            [s.wristY + .2, .138, .138, R, 0]
        ], {
            seg: 8,
            cap1: !1
        }), i.paint(de.bronze, {
            c2: de.bronzeDark,
            gloss: 1,
            mat: K.metal
        });
        for (const I of [s.wristY + .02, s.wristY + .15]) i.lathe([
            [I, .136, .136, R, 0],
            [I + .016, .146, .146, R, 0],
            [I + .032, .14, .14, R, 0]
        ], {
            seg: 8,
            cap0: !1,
            cap1: !1,
            crease: 30
        })
    }), i.paint(de.skin, {
        glow: .05,
        ao: .9,
        mat: K.skin
    }), Ko(i, n, 1, .1), Ko(i, n, -1, .1), i.sym(C => {
        const R = C > 0 ? e.clavL : e.clavR,
            I = C > 0 ? e.armL : e.armR,
            P = s.shoulderX + .01,
            F = () => {
                i.paint(de.ironDark, {
                    c2: de.ironLight,
                    gloss: .4,
                    ao: .72,
                    ao2: 1,
                    mat: K.metal,
                    pattern: En.scale,
                    patternScale: 8,
                    patternAmt: .25
                })
            };
        i.bone(R), F(), i.g(pt(P - .03, 1.545, 0, 0, 0, -10), () => i.lathe([
            [0, .2, .215],
            [.065, .15, .16],
            [.1, .03, .03]
        ], {
            seg: 8,
            cap0: !1,
            crease: 60
        })), bc(i, {
            cx: P,
            yTop: 1.59,
            yBot: 1.455,
            top: [.15, .2],
            bot: [.255, .27],
            a0: -112,
            a1: 112,
            n: 3,
            lip: .018,
            double: !0
        }), i.bone(I), F(), bc(i, {
            cx: P,
            yTop: 1.49,
            yBot: 1.345,
            top: [.225, .245],
            bot: [.3, .295],
            a0: -106,
            a1: 106,
            n: 3,
            lip: .018
        }), bc(i, {
            cx: P,
            yTop: 1.38,
            yBot: 1.225,
            top: [.25, .26],
            bot: [.325, .31],
            a0: -100,
            a1: 100,
            n: 3,
            lip: .02
        }), i.paint(de.bronze, {
            c2: de.bronzeDark,
            gloss: 1,
            mat: K.metal
        }), i.tube([-100, -50, 0, 50, 100].map(L => [P + Math.cos(L * m0) * .342 * (L === 0 ? 1 : 1.03), 1.222, Math.sin(L * m0) * .327 * 1.03, .018, .015]), {
            seg: 4,
            up: [0, 1, 0]
        }), i.paint(16777215, {
            team: 1,
            mat: K.cloth
        }), i.sheet(6, 1, (L, B) => {
            const G = bt(-96, 96, L) * m0,
                q = bt(.325, .345, B);
            return [P + Math.cos(G) * q, bt(1.215, 1.13, B) + (Math.round(L * 6) % 2 === 0 ? 0 : -.012) * B, Math.sin(G) * q * .95]
        })
    });
    const v = qh(i, n, de.skin, f, .25, 1.1);
    Xh(i, n, v, {
        iris: 3021842,
        irisGlow: .04,
        irisSize: .5,
        brow: de.hair,
        browTilt: 22,
        browH: .034,
        browLen: 1.12,
        eyeW: .056,
        eyeH: .05,
        slant: 3,
        lash: .016,
        lip: 7090726,
        skin: de.skin,
        nose: 1.25,
        ears: !0,
        mouthW: 1.25,
        smile: -.7,
        open: .5,
        lite: !0
    }), Cm(i, n, v, {
        c: de.hair,
        c2: de.hairHi,
        thick: .03,
        gloss: 0,
        line: C => C < .9 ? .168 - .02 * Math.cos(C / .9 * Math.PI * .5) : C < 1.45 ? Fi(.168, -.06, (C - .9) / .55) : -.3
    }), Bx(i, n, v, {
        c: de.hair,
        c2: de.hairHi,
        spread: 1.5,
        thick: .07,
        drop: .1,
        tufts: 7,
        len: .2,
        tuftR: .078,
        puff: .75,
        mustache: .15,
        mustacheR: .028,
        curl: .06,
        gloss: 0,
        tuftSeg: 4
    });
    {
        const C = v.cy + .135 * f,
            R = v.ring(.135 * f);
        i.bone(e.head).paint(de.red, {
            c2: de.redDark,
            mat: K.cloth
        }), i.g(pt(0, C, R[2], -7, 0, 0, 1, 1, (R[1] + .03) / (R[0] + .03)), () => i.torus(R[0] + .028, .014, .03, 12, 4, {
            crease: 30
        })), i.ball(0, C + .02, R[2] - R[1] - .045, .04, .035, .03, 0), i.tube([
            [.03, C + .01, R[2] - R[1] - .05, .03, .008],
            [.07, C - .1, R[2] - R[1] - .09, .034, .008],
            [.08, C - .2, R[2] - R[1] - .1, .012, .006]
        ], {
            seg: 4,
            up: [1, 0, 0]
        }), i.tube([
            [-.03, C + .01, R[2] - R[1] - .05, .03, .008],
            [-.06, C - .08, R[2] - R[1] - .1, .034, .008],
            [-.1, C - .16, R[2] - R[1] - .12, .012, .006]
        ], {
            seg: 4,
            up: [1, 0, 0]
        })
    }
    i.bind(Zi(u, h, e.head)).paint(de.hair, {
        c2: de.hairHi,
        mat: K.fur
    });
    const _ = [0, v.cy + .2 * f, -.05],
        k = [
            [0, .75, .44, .125],
            [24, .3, .38, .11],
            [-24, .3, .38, .11],
            [52, .6, .3, .1],
            [-52, .6, .3, .1],
            [0, 1.7, .32, .11]
        ];
    for (const [C, R, I, P] of k) {
        const F = Math.sin(C * m0),
            L = Math.cos(C * m0);
        af(i, [_[0] + F * .1, _[1] - Math.abs(F) * .05, _[2] - R * .03], [F, L, -R], I, P, {
            curl: [F * .16, -.06, -.34],
            n: 3,
            seg: 5,
            flat: .62,
            up: [1, 0, 0],
            tip: .14
        })
    }
    i.bone(e.head).paint(de.hair, {
        c2: de.hairHi,
        mat: K.fur
    }), i.lathe([
        [_[1] - .06, .15, .14, 0, _[2] - .02],
        [_[1] + .03, .12, .11, 0, _[2] - .02],
        [_[1] + .08, .03, .03, 0, _[2] - .02]
    ], {
        seg: 8,
        cap0: !1,
        crease: 180
    }), i.bone(e.propR), i.g(pt(-s.shoulderX, s.handY, 0), () => {
        i.paint(de.leatherDark, {
            c2: de.redDark,
            gloss: .2,
            mat: K.leather
        }), i.tube([
            [0, 0, -.15, .027, .03],
            [0, 0, .07, .03, .033]
        ], {
            seg: 6
        }), i.paint(de.bronze, {
            c2: de.bronzeDark,
            gloss: 1,
            mat: K.metal
        }), i.g(pt(0, 0, -.165, 90, 0, 0), () => i.lathe([
            [-.014, .03],
            [0, .056],
            [.014, .03]
        ], {
            seg: 6,
            crease: 30
        })), i.g(pt(0, 0, .085), () => i.extrude([
            [0, .115],
            [.036, .014],
            [.036, -.014],
            [0, -.115],
            [-.036, -.014],
            [-.036, .014]
        ], .045, .012)), i.paint(de.steelDark, {
            c2: de.steel,
            gloss: 1,
            mat: K.metal
        }), i.tube([
            [0, 0, .1, .014, .05],
            [0, 0, .3, .014, .054],
            [0, 0, .82, .011, .046],
            [0, 0, .94, .007, .028],
            [0, 0, 1.02, .001, .002]
        ], {
            seg: 4,
            up: [1, 0, 0],
            crease: 0
        })
    });
    const M = [.15, .045, .085, .1, .08, .02, -.13],
        S = [-.045, -.03, -.012, 0, .012, .045, .14],
        b = (C, R) => {
            const I = hi(R) * (C.length - 1),
                P = Math.min(C.length - 2, Math.floor(I));
            return bt(C[P], C[P + 1], I - P)
        },
        w = -.24 - xd.h / 2 + .05,
        T = -.24 + xd.h / 2 - .15,
        E = (C, R, I = 0) => {
            const P = Math.abs(C * 2 - 1),
                F = xd.w * (.93 + .07 * Math.cos(R * Math.PI * 2)),
                L = (C * 2 - 1) * F,
                B = bt(w + b(S, P), T + b(M, P), R);
            return [L, B, -.11 * (L / xd.w) ** 2 + I]
        },
        A = (C, R, I) => [C * xd.w, R, -.11 * C * C + I];
    return i.bone(a), i.g(pt(s.shoulderX + .17, .9, .03, 0, 90, 90), () => {
        i.paint(de.lacquer, {
            c2: de.lacquerHi,
            gloss: .25,
            mat: K.leather
        }), i.sheet(8, 6, (I, P) => E(I, P, .02), !1), i.paint(de.leatherDark, {
            c2: de.leather,
            mat: K.leather,
            ao: .8
        }), i.sheet(8, 4, (I, P) => E(1 - I, P, -.012), !1);
        const C = [];
        for (let I = 0; I < 8; I++) C.push([...E(I / 8, 0, .004), .026, .026]);
        for (let I = 0; I < 4; I++) C.push([...E(1, I / 4, .004), .026, .026]);
        for (let I = 0; I < 8; I++) C.push([...E(1 - I / 8, 1, .004), .026, .026]);
        for (let I = 0; I < 4; I++) C.push([...E(0, 1 - I / 4, .004), .026, .026]);
        i.paint(de.red, {
            c2: de.redDark,
            gloss: .4,
            mat: K.leather
        }), i.tube(C, {
            seg: 4,
            closed: !0,
            up: [0, 0, 1],
            crease: 50
        }), i.paint(16777215, {
            team: 1,
            mat: K.cloth,
            line: 0
        }), i.sheet(1, 6, (I, P) => E(bt(.41, .59, I), bt(.05, .93, P), .03), !1), i.paint(12728878, {
            gloss: .3,
            mat: K.leather,
            line: 0
        });
        const R = (I, P, F) => {
            const L = [
                    [.2, .34],
                    [.52, .36],
                    [.76, .24],
                    [.78, .07],
                    [.6, -.01],
                    [.42, .05],
                    [.42, .17],
                    [.54, .2]
                ],
                B = L.length - 1;
            i.sheet(B, 1, (G, q) => {
                const et = (I * P > 0 ? G : 1 - G) * B,
                    ct = Math.min(B - 1, Math.floor(et)),
                    rt = et - ct,
                    mt = bt(L[ct][0], L[ct + 1][0], rt),
                    nt = bt(L[ct][1], L[ct + 1][1], rt),
                    H = L[ct + 1][0] - L[ct][0],
                    st = L[ct + 1][1] - L[ct][1],
                    tt = Math.hypot(H, st) || 1,
                    it = (q - .5) * .05 * (1 - et / B * .5);
                return A(I * (mt + -st / tt * it * 2.2), F + P * (nt + H / tt * it), .034)
            }, !1)
        };
        for (const I of [1, -1]) R(I, 1, -.24 + .07), R(I, -1, -.24 - .1);
        i.paint(de.bronze, {
            c2: de.amber,
            gloss: 1,
            glow: .1,
            glow2: .26,
            mat: K.metal,
            line: 1
        }), i.ball(0, -.24, .035, .115, .115, .075, 1), i.paint(de.bronzeDark, {
            c2: de.bronze,
            gloss: 1,
            mat: K.metal
        }), i.g(pt(0, -.24, .035, 90, 0, 0), () => i.torus(.15, .024, .02, 10, 3, {
            crease: 30
        }))
    }), i.bakeGrounding(2.1), {
        h: n,
        b: i,
        extra: {
            shield: a,
            mane: u
        }
    }
}
const y3 = {
        ...Rm,
        stride: 2.9,
        stance: .44,
        lift: .22,
        bob: .07,
        drop: .08,
        lean: 10,
        sway: .06,
        twist: 7,
        width: .22,
        arm: 0
    },
    NU = {
        ...y3,
        lean: 30,
        drop: .16,
        bob: .03,
        stance: .36,
        lift: .26
    };

function FU(n) {
    const t = ge(n, null, {
            hipsPos: [0, -.06, 0],
            hips: [3, 14, 0],
            spine: [3, -6, 0],
            chest: [2, -8, 0],
            head: [0, -4, 0],
            footL: [.27, .11, .14, 0, 16],
            footR: [-.29, .11, -.12, 0, -24],
            armL: [-26, 0, 20],
            foreL: [-80, -44, 0],
            armR: [-6, 0, -16],
            foreR: [-24, 0, 0],
            propR: [66, -12, 0]
        }),
        e = ge(n, t, {
            hipsPos: [0, -.14, .02],
            hips: [6, 18, 0],
            chest: [6, -10, 0],
            armL: [-50, 0, 8],
            foreL: [-84, -76, 0],
            armR: [-20, 0, -22],
            foreR: [-50, 0, 0],
            propR: [50, -20, 0]
        }),
        s = ge(n, t, {
            hipsPos: [.03, -.08, -.06],
            hips: [0, -12, 0],
            spine: [-2, -8, 0],
            chest: [-6, -12, 0],
            head: [0, 22, 0],
            armR: [-150, 0, -46],
            foreR: [-70, 0, 0],
            propR: [-10, -20, 0],
            armL: [-22, 0, 26]
        }),
        i = ge(n, t, {
            hipsPos: [-.03, -.15, .14],
            hips: [8, 14, 0],
            spine: [8, 8, 0],
            chest: [10, 12, 0],
            head: [-8, -24, 0],
            footL: [.27, .11, .3, 0, 16],
            armR: [-58, 44, -18],
            foreR: [-12, 0, 0],
            propR: [58, 26, 0],
            armL: [6, 0, 34],
            foreL: [-64, -36, 0]
        }),
        a = ge(n, i, {
            hips: [10, 20, 0],
            chest: [12, 16, 0],
            armR: [-28, 64, -10],
            foreR: [-20, 0, 0],
            propR: [84, 36, 0]
        }),
        o = zs([
            [0, t],
            [.22, s, he.out],
            [.35, i, he.in3],
            [.52, a, he.out],
            [1, t, he.io]
        ]),
        r = ge(n, t, {
            hipsPos: [0, -.1, -.04],
            hips: [0, 18, 0],
            chest: [-2, 8, 0],
            armL: [-10, 0, 40],
            foreL: [-92, -20, 0],
            armR: [-50, 60, -20],
            foreR: [-50, 0, 0],
            propR: [60, 50, 0]
        }),
        l = ge(n, t, {
            hipsPos: [.03, -.14, .14],
            hips: [8, -16, 0],
            spine: [6, -8, 0],
            chest: [6, -12, 0],
            head: [-6, 26, 0],
            footR: [-.29, .11, .1, 0, -10],
            armR: [-50, -46, -76],
            foreR: [-10, 0, 0],
            propR: [50, -30, 0],
            armL: [-46, 0, 34],
            foreL: [-70, -84, 0]
        }),
        c = zs([
            [0, t],
            [.22, r, he.out],
            [.35, l, he.in3],
            [.55, l, he.out],
            [1, t, he.io]
        ]),
        f = ge(n, t, {
            hipsPos: [0, 0, -.08],
            hips: [-10, 6, 0],
            spine: [-10, 0, 0],
            chest: [-14, 0, 0],
            head: [10, 0, 0],
            armL: [-150, 0, 16],
            foreL: [-50, -80, 0],
            armR: [-120, 0, -40],
            foreR: [-60, 0, 0],
            propR: [10, 0, 0]
        }),
        d = ge(n, t, {
            hipsPos: [0, -.24, .16],
            hips: [26, 6, 0],
            spine: [14, 0, 0],
            chest: [14, 0, 0],
            head: [-28, 0, 0],
            footL: [.3, .11, .32, 0, 12],
            footR: [-.3, .11, -.16, 10, -20],
            armL: [-58, 0, 6],
            foreL: [-66, -84, 0],
            shield: [0, 0, -18],
            armR: [-30, 0, -30],
            foreR: [-40, 0, 0],
            propR: [70, -20, 0]
        }),
        h = zs([
            [0, t],
            [.24, f, he.out],
            [.35, d, he.in3],
            [.62, d, he.lin],
            [1, t, he.io]
        ]),
        u = ge(n, t, {
            hipsPos: [0, .03, -.05],
            chest: [-12, 0, 0],
            head: [6, 0, 0],
            armL: [-62, 0, 26],
            foreL: [-96, -60, 0],
            armR: [-10, 0, -44],
            foreR: [-50, 0, 0]
        }),
        m = ge(n, e, {
            hipsPos: [0, -.26, .08],
            hips: [14, 12, 0],
            chest: [10, -6, 0],
            armL: [-44, 0, 4],
            foreL: [-86, -84, 0],
            neck: [-16, 0, 0],
            head: [-26, 0, 0],
            armR: [10, 0, -50],
            foreR: [-30, 0, 0],
            propR: [40, -30, 0]
        }),
        x = zs([
            [0, t],
            [.3, u, he.out],
            [.55, m, he.in3],
            [.8, m, he.lin],
            [1, e, he.io]
        ]),
        p = ge(n, t, {
            hipsPos: [0, -.28, 0],
            hips: [18, 0, 0],
            chest: [10, 0, 0],
            armR: [20, 0, -30],
            propR: [80, -10, 0]
        }),
        g = ge(n, null, {
            hips: [-16, 0, 0],
            spine: [-10, 0, 0],
            chest: [-12, 0, 0],
            head: [12, 0, 0],
            footL: [.24, .42, .12, 30, 10],
            footR: [-.24, .3, -.22, 50, -10],
            armR: [-150, 0, -70],
            foreR: [-30, 0, 0],
            propR: [-20, 0, 0],
            armL: [-120, 0, 60],
            foreL: [-60, -40, 0]
        }),
        y = ge(n, null, {
            hipsPos: [0, -.1, .1],
            hips: [32, 0, 0],
            spine: [14, 0, 0],
            chest: [14, 0, 0],
            head: [-32, 0, 0],
            footL: [.3, .2, .3, -10, 10],
            footR: [-.3, .2, -.24, 40, -16],
            armL: [-70, 0, 4],
            foreL: [-60, -84, 0],
            shield: [0, 0, -24],
            armR: [-40, 0, -60],
            foreR: [-30, 0, 0],
            propR: [40, -20, 0]
        }),
        v = ge(n, y, {
            hipsPos: [0, -.32, .16],
            footL: [.32, .11, .34, 0, 12],
            footR: [-.32, .11, -.18, 10, -20],
            armL: [-56, 0, 4],
            shield: [0, 0, -30]
        }),
        _ = zs([
            [0, p],
            [.3, g, he.out],
            [.62, g, he.lin],
            [.86, y, he.in],
            [1, v, he.in]
        ]),
        k = ge(n, null, {
            armL: [-28, 0, 18],
            foreL: [-76, -44, 0],
            armR: [0, 0, -18],
            foreR: [-40, 0, 0],
            propR: [50, -10, 0]
        }),
        M = ge(n, null, {
            armL: [-58, 0, 2],
            foreL: [-84, -62, 0],
            armR: [44, 0, -26],
            foreR: [-20, 0, 0],
            propR: [100, -10, 0],
            head: [-16, 0, 0]
        }),
        S = ge(n, t, {
            hipsPos: [0, -.2, 0],
            hips: [8, 0, 0],
            chest: [6, 0, 0],
            head: [12, 0, 0],
            armR: [-40, 30, -4],
            foreR: [-40, 0, 0],
            propR: [130, 0, 0],
            armL: [-6, 0, 24],
            foreL: [-46, -30, 0]
        }),
        b = Wh(n, t, {
            limp: {
                propR: [84, -8, 0],
                foreL: [-30, -30, 0]
            },
            lying: {
                armR: [-4, 0, -70],
                propR: [70, -10, 0],
                armL: [-6, 0, 56],
                foreL: [-20, -20, 0]
            },
            lieY: .3
        });
    return {
        stance: t,
        guard: e,
        tmp: jl(n),
        atkA: o,
        atkB: c,
        slam: h,
        s2: x,
        leap: _,
        runArms: k,
        charge: M,
        channel: S,
        common: b
    }
}

function UU() {
    const {
        h: n,
        b: t
    } = zU(), e = FU(n), s = n.J, i = e.tmp, a = t.build(), o = (r, l, c) => {
        if (jh(n, r, l.anim, l.t, l.p, l.time, e.common)) {
            l.anim === "dead" && (c.glow = Math.max(.12, 1 - l.t * 1.1));
            return
        }
        const f = (l.mode & 2) !== 0;
        switch (l.anim) {
            case "move": {
                Mf(n, r, l.stride, y3, () => {
                    const d = (f ? e.guard : e.runArms).e,
                        h = Math.cos(l.stride * Math.PI * 2);
                    r.rot(s.armL, d[s.armL * 3] + h * 5, 0, d[s.armL * 3 + 2]), r.rot(s.foreL, d[s.foreL * 3], d[s.foreL * 3 + 1], 0), r.rot(s.armR, d[s.armR * 3] - h * 12, 0, d[s.armR * 3 + 2]), r.rot(s.foreR, d[s.foreR * 3], 0, 0), r.rot(s.propR, e.runArms.e[s.propR * 3] - h * 5, e.runArms.e[s.propR * 3 + 1], 0)
                });
                break
            }
            case "attack": {
                const d = Vh(l.p, l.windup),
                    h = (l.mode & 1) !== 0 ? e.slam : l.variant % 2 === 0 ? e.atkA : e.atkB;
                ta(h, d, i), Un(n, r, i), c.glow = 1 + ((l.mode & 1) !== 0 ? 2.2 : 1.2) * ho(d, .36, .2);
                break
            }
            case "cast_s1":
            case "dash": {
                Mf(n, r, l.t * 3.4, NU, () => {
                    const d = e.charge.e;
                    for (const h of [s.armL, s.foreL, s.armR, s.foreR, s.propR]) r.rot(h, d[h * 3], d[h * 3 + 1], d[h * 3 + 2]);
                    r.add(s.head, d[s.head * 3], 0, 0)
                }), c.glow = 1.8;
                break
            }
            case "cast_s2": {
                ta(e.s2, l.p, i), Un(n, r, i), c.glow = 1 + 2 * ho(l.p, .55, .3);
                break
            }
            case "cast_ult":
            case "leap": {
                ta(e.leap, l.p, i), Un(n, r, i), c.glow = 1.6 + 1.6 * l.p;
                break
            }
            case "spin":
            case "channel": {
                Un(n, r, e.channel, () => Yo(n, r, l.time, l.seed, .8)), c.glow = 1 + .5 * (.5 + .5 * Math.sin(l.time * 5));
                break
            }
            default:
                Un(n, r, f ? e.guard : e.stance, () => {
                    Yo(n, r, l.time * .75, l.seed, 1.5), r.add(s.propR, Math.sin(l.time * 1.1) * 2, 0, 0)
                }), c.glow = (f ? 1.5 : 1) + .15 * Math.sin(l.time * 2.2)
        }
    };
    return {
        key: "hero:panyue",
        geometry: a,
        rig: n.rig,
        height: 2.3,
        radius: .66,
        scale: xw,
        stride: y3.stride * xw,
        triangles: t.triangleCount,
        attach: {
            head: {
                joint: s.head,
                x: 0,
                y: .28,
                z: 0
            },
            chest: {
                joint: s.chest,
                x: 0,
                y: .06,
                z: 0
            },
            handR: {
                joint: s.handR,
                x: 0,
                y: -.1,
                z: 0
            },
            handL: {
                joint: s.handL,
                x: 0,
                y: -.1,
                z: 0
            },
            weapon: {
                joint: s.propR,
                x: 0,
                y: 0,
                z: .95
            },
            muzzle: {
                joint: s.propR,
                x: 0,
                y: 0,
                z: .95
            }
        },
        blend: (r, l) => l === "attack" ? .09 : l === "dash" || l === "leap" ? .08 : l === "dead" ? .05 : r === "leap" ? .2 : .16,
        animate: o
    }
}
const ie = {
        cloak: 11150408,
        cloakDark: 7345975,
        cloakLight: 13124202,
        fur: 16447472,
        furShade: 13225949,
        robe: 15986144,
        robeShade: 13353910,
        hem: 14129824,
        trim: 3104124,
        trimDark: 2048088,
        skin: 16176578,
        hair: 1841698,
        hairHi: 3814472,
        gold: 15777888,
        goldDark: 11830834,
        lip: 13121610,
        wood: 14860426,
        woodShade: 13081954,
        woodDark: 12089658,
        woodDeep: 8145446,
        string: 16771512
    },
    OU = {
        ...Am,
        hipX: .105,
        shoulderX: .265,
        clavX: .08
    },
    yw = 1.16,
    vw = Math.PI / 180;

function BU() {
    const n = Gh(OU),
        {
            rig: t,
            J: e,
            d: s
        } = n,
        i = new Ls,
        a = [-.1, 1.02, .255],
        o = pt(a[0], a[1], a[2], -14, 8, -52, 1.14),
        r = o.elements,
        l = (R, I, P) => [r[0] * R + r[4] * I + r[8] * P, r[1] * R + r[5] * I + r[9] * P, r[2] * R + r[6] * I + r[10] * P],
        c = t.add("pipa", e.chest, a[0], a[1], a[2]),
        f = t.add("pipaPos", e.chest, 0, s.chestY, 0),
        d = t.add("pluck", e.chest, 0, s.chestY, 0),
        h = t.add("free", e.chest, 0, s.chestY, 0),
        u = .97,
        m = s.headY + .25 * u,
        x = [
            [0, m - .1, -.22],
            [0, 1.38, -.33],
            [0, 1.16, -.37],
            [0, .96, -.38]
        ],
        p = t.addChain("hair", e.head, x.slice(0, 3));
    t.chain({
        joints: p,
        tip: [0, -.2, -.01],
        stiffness: 7,
        drag: .88,
        gravity: 10,
        maxAngle: 50,
        wind: 1.2,
        colliders: [{
            joint: e.chest,
            x: 0,
            y: .05,
            z: -.04,
            r: .27
        }]
    });
    const g = R => [
            [R * .1, 1, .14],
            [R * .15, .78, .2],
            [R * .17, .54, .25],
            [R * .18, .32, .3]
        ],
        y = t.addChain("ribL", e.hips, g(1).slice(0, 3)),
        v = t.addChain("ribR", e.hips, g(-1).slice(0, 3));
    for (const R of [y, v]) t.chain({
        joints: R,
        tip: [0, -.22, .04],
        stiffness: 4,
        drag: .92,
        gravity: 7,
        maxAngle: 70,
        wind: 2.2
    });
    const _ = [
            [0, 1.3, -.05],
            [0, 1.03, -.15],
            [0, .76, -.23],
            [0, .5, -.28],
            [0, .26, -.31]
        ],
        k = t.addChain("cloak", e.chest, _.slice(0, 4));
    t.chain({
        joints: k,
        tip: [0, -.24, -.03],
        stiffness: 3.4,
        drag: .92,
        gravity: 8,
        maxAngle: 68,
        wind: 2.4,
        colliders: [{
            joint: e.hips,
            x: 0,
            y: -.12,
            z: .1,
            r: .36
        }, {
            joint: e.chest,
            x: 0,
            y: 0,
            z: .08,
            r: .3
        }]
    });
    const M = (R, I) => {
        const P = R >= 0,
            F = P ? e.thighL : e.thighR,
            L = P ? e.shinL : e.shinR;
        return I >= .9 ? [e.hips, e.hips, 1] : I >= .5 ? [e.hips, F, 1 - (.9 - I) / .4] : [F, L, 1 - hi((.5 - I) / .4) * .6]
    };
    i.sym(R => {
        i.bone(R > 0 ? e.footL : e.footR).paint(ie.cloakDark, {
            c2: ie.cloak,
            mat: K.cloth
        }), i.tube([
            [s.hipX, .05, -.07, .06, .045],
            [s.hipX, .06, .07, .07, .055],
            [s.hipX, .075, .21, .05, .036],
            [s.hipX, .12, .25, .03, .02]
        ], {
            seg: 6
        }), i.bone(R > 0 ? e.shinL : e.shinR).paint(ie.robeShade, {
            mat: K.cloth
        }), i.limb([s.hipX, s.kneeY, 0], [s.hipX, s.ankleY, 0], .07, .055, {
            seg: 5
        })
    });
    const S = [
            [.05, .46, .46],
            [.09, .445, .445],
            [.3, .365, .365],
            [.55, .28, .27],
            [.8, .215, .185],
            [.94, .19, .155],
            [1, .16, .125]
        ],
        b = (R, I) => 1 + (I < 4 ? .04 * (1 - I / 4) * Math.sin(R * 8) : 0);
    i.bind(M).paint(ie.hem, {
        c2: ie.robe,
        ao: .9,
        ao2: 1,
        mat: K.cloth,
        by: (R, I) => (I - .08) / .34
    }), i.lathe(S, {
        seg: 16,
        cap0: !1,
        cap1: !1,
        shape: b
    }), i.paint(ie.robeShade, {
        c2: ie.hem,
        glow: .06,
        mat: K.cloth,
        line: 0
    }), i.lathe([
        [.05, .02, .02],
        [.058, .452, .452]
    ], {
        seg: 16,
        cap1: !1
    }), i.paint(ie.hem, {
        c2: ie.robe,
        ao: .9,
        ao2: 1,
        mat: K.cloth
    });
    const w = R => {
        for (let I = 1; I < S.length; I++)
            if (R <= S[I][0]) return bt(S[I - 1][1], S[I][1], (R - S[I - 1][0]) / (S[I][0] - S[I - 1][0]));
        return .16
    };
    i.paint(ie.trimDark, {
        c2: ie.trim,
        mat: K.cloth
    }), i.lathe([
        [.04, .465, .465],
        [.05, .48, .48],
        [.105, .455, .455],
        [.11, .435, .435]
    ], {
        seg: 16,
        cap0: !1,
        cap1: !1,
        shape: R => 1 + .04 * Math.sin(R * 8)
    }), i.paint(ie.trim, {
        c2: ie.trimDark,
        mat: K.cloth,
        line: 0
    }), i.sheet(8, 1, (R, I) => {
        const P = bt(.97, .13, R) + (I - .5) * .07,
            F = bt(40, 200, R) * vw,
            L = w(P) * (1 + (P < .55 ? .04 * (1 - P / .55) * Math.sin(F * 8) : 0)) + .01;
        return [Math.cos(F) * L, P, Math.sin(F) * L * (P > .7 ? .86 : 1)]
    }, !1), i.bind(Bl(n)).paint(ie.robeShade, {
        c2: ie.robe,
        mat: K.cloth,
        gloss: .1
    }), i.lathe([
        [.86, .185, .15],
        [.95, .178, .14],
        [1.02, .145, .114],
        [1.12, .162, .13],
        [1.22, .195, .152],
        [1.32, .2, .138],
        [1.385, .13, .105],
        [1.425, .07, .066]
    ], {
        seg: 12
    }), i.bone(e.neck).paint(ie.skin, {
        ao: .78,
        glow: .05,
        mat: K.skin
    }), i.lathe([
        [1.4, .06, .06],
        [1.52, .058, .058]
    ], {
        seg: 8,
        cap0: !1
    }), i.bone(e.chest).paint(ie.trim, {
        c2: ie.trimDark,
        mat: K.cloth
    }), i.tube([
        [.075, 1.44, .05, .03, .01],
        [.045, 1.36, .128, .032, .01],
        [-.03, 1.25, .152, .032, .01],
        [-.11, 1.12, .128, .03, .01]
    ], {
        seg: 4,
        up: [1, .4, 0]
    }), i.tube([
        [-.075, 1.44, .05, .03, .01],
        [-.045, 1.37, .122, .03, .01],
        [0, 1.31, .14, .028, .01]
    ], {
        seg: 4,
        up: [1, -.4, 0]
    }), i.bone(e.spine).paint(ie.trim, {
        c2: ie.trimDark,
        mat: K.cloth
    }), i.lathe([
        [.965, .184, .148],
        [.985, .17, .134],
        [1.06, .153, .121],
        [1.075, .147, .117]
    ], {
        seg: 12
    }), i.paint(ie.gold, {
        c2: ie.goldDark,
        gloss: 1,
        mat: K.metal
    }), i.g(pt(0, 1.02, .132, 0, 0, 0), () => i.extrude([
        [0, .04],
        [.035, 0],
        [0, -.04],
        [-.035, 0]
    ], .018, .006));
    for (const [R, I] of [
            [y, 1],
            [v, -1]
        ]) {
        const P = g(I);
        i.bind(Zi(R, P, e.hips)).paint(16777215, {
            team: 1,
            mat: K.cloth
        }), Js(i, P, {
            width: F => bt(.038, .058, F),
            axis: [1, 0, 0],
            bow: [0, 0, .012],
            nu: 2,
            nv: 6,
            tail: "swallow",
            tailLen: .09,
            wave: .5
        })
    }
    i.sym(R => {
        const I = s.shoulderX;
        i.bone(R > 0 ? e.armL : e.armR).paint(ie.cloakLight, {
            c2: ie.cloak,
            mat: K.cloth
        }), i.limb([I, s.shoulderY + .03, 0], [I, s.elbowY + .03, 0], .096, .1, {
            seg: 8
        }), i.g(pt(I, 0, 0), () => _p(i, .1, .1, .028, .026, {
            c: ie.fur,
            c2: ie.furShade,
            tufts: 6,
            seg: 5,
            y: s.elbowY + .03
        })), i.bone(R > 0 ? e.foreL : e.foreR).paint(ie.robeShade, {
            c2: ie.robe,
            mat: K.cloth,
            gloss: .1
        }), i.lathe([
            [s.wristY - .04, .108, .108, I, 0],
            [s.wristY + .01, .104, .104, I, 0],
            [s.wristY + .14, .082, .082, I, 0],
            [s.elbowY + .03, .066, .066, I, 0]
        ], {
            seg: 10,
            cap0: !1
        }), i.paint(16777215, {
            team: 1,
            mat: K.cloth,
            ao: .8,
            line: 0
        }), i.lathe([
            [s.wristY - .008, .062, .064, I, 0],
            [s.wristY - .037, .103, .103, I, 0]
        ], {
            seg: 10,
            cap0: !1,
            cap1: !1
        }), i.paint(ie.robeShade, {
            c2: ie.robe,
            mat: K.cloth
        }), i.lathe([
            [s.wristY - .058, .03, .034, I, 0],
            [s.wristY - .058, .055, .06, I, 0],
            [s.wristY - .008, .062, .065, I, 0]
        ], {
            seg: 8,
            cap0: !1,
            cap1: !1
        }), i.paint(ie.trim, {
            c2: ie.trimDark,
            mat: K.cloth,
            line: 0
        }), i.lathe([
            [s.wristY - .062, .057, .062, I, 0],
            [s.wristY - .046, .059, .064, I, 0]
        ], {
            seg: 8,
            cap0: !1,
            cap1: !1
        }), i.paint(ie.trim, {
            c2: ie.trimDark,
            mat: K.cloth
        }), i.lathe([
            [s.wristY + 0, .108, .108, I, 0],
            [s.wristY + .04, .101, .101, I, 0]
        ], {
            seg: 10,
            cap0: !1,
            cap1: !1
        }), i.g(pt(I, 0, 0), () => _p(i, .108, .108, .03, .028, {
            c: ie.fur,
            c2: ie.furShade,
            tufts: 6,
            seg: 5,
            y: s.wristY - .04
        }))
    }), i.paint(ie.skin, {
        glow: .07,
        mat: K.skin
    }), Ko(i, n, 1, .05, !0), Ko(i, n, -1, .05, !0), i.bone(e.chest).paint(ie.cloakLight, {
        c2: ie.cloakDark,
        ao: .9,
        mat: K.cloth
    });
    {
        const R = [
            [1.475, .1, .1],
            [1.41, .29, .2],
            [1.31, .385, .27],
            [1.17, .415, .3]
        ];
        i.sheet(12, 3, (I, P) => {
            const F = bt(144, 396, I) * vw,
                L = R[Math.round(P * 3)],
                B = Math.pow(Math.abs(I * 2 - 1), 6);
            return [Math.cos(F) * L[1], L[0] - B * .07 * P, Math.sin(F) * L[2] - .015]
        })
    }
    i.bind(Zi(k, _, e.chest)).paint(ie.cloak, {
        c2: ie.cloakDark,
        mat: K.cloth
    });
    const T = R => Fi(.3, .44, Math.sin(R * Math.PI * .5)),
        E = [0, .22, .44, .66, .84].map(R => Li(_, R));
    Js(i, E, {
        width: R => T(R * .84),
        bow: [0, 0, -.19],
        wave: .16,
        nu: 6,
        nv: 8,
        tail: "flat"
    }), i.paint(16777215, {
        team: 1,
        mat: K.cloth
    }), Js(i, [Li(_, .84), Li(_, .9)], {
        width: R => T(.84 + R * .06),
        bow: [0, 0, -.19],
        nu: 6,
        nv: 1,
        tail: "flat"
    }), i.paint(ie.cloak, {
        c2: ie.cloakDark,
        mat: K.cloth
    }), Js(i, [Li(_, .9), Li(_, .97)], {
        width: R => T(.9 + R * .07),
        bow: [0, 0, -.19],
        nu: 6,
        nv: 1,
        tail: "flat"
    });
    {
        const R = Li(_, .985),
            I = T(1),
            P = [];
        for (let F = 0; F <= 8; F++) {
            const L = F / 8 * 2 - 1;
            P.push([R[0] + L * I, R[1], R[2] - .19 * (1 - L * L), .045, .04])
        }
        R8(i, P, {
            c: ie.fur,
            c2: ie.furShade,
            tufts: 9,
            seg: 5,
            up: [0, 1, 0]
        })
    }
    i.bone(e.chest), i.g(pt(0, 1.405, 0, 15, 0, 0), () => _p(i, .215, .195, .1, .085, {
        c: ie.fur,
        c2: ie.furShade,
        tufts: 9,
        amp: .2,
        lobes: 6,
        lobeAmp: .12,
        seg: 7
    }));
    const A = qh(i, n, ie.skin, u);
    Xh(i, n, A, {
        iris: 4860966,
        irisGlow: .12,
        brow: ie.hair,
        browTilt: 4,
        browH: .012,
        browLen: 1.08,
        eyeW: .05,
        eyeH: .046,
        slant: 5,
        lash: .015,
        lip: ie.lip,
        skin: ie.skin,
        nose: .55,
        mouthW: .85,
        smile: .35,
        lite: !0
    }), Cm(i, n, A, {
        c: ie.hair,
        c2: ie.hairHi,
        thick: .028,
        gloss: 0,
        line: R => R < .8 ? .15 - .045 * Math.sin(R / .8 * Math.PI * .5) : R < 1.3 ? Fi(.105, -.12, (R - .8) / .5) : -.3
    });
    const C = A.cy;
    i.bone(e.head).paint(ie.hair, {
        c2: ie.hairHi,
        mat: K.fur
    }), i.sym(() => i.tube([
        [.205, C + .07, .085, .034, .04],
        [.235, C - .1, .09, .036, .036],
        [.225, C - .3, .115, .028, .026],
        [.21, C - .44, .13, .008, .008]
    ], {
        seg: 5,
        crease: 180
    })), i.ball(0, C + .3 * u, -.04, .115, .1, .115, 1), i.ball(0, C + .4 * u, -.06, .075, .065, .075, 1), i.paint(ie.gold, {
        c2: ie.goldDark,
        gloss: 1,
        mat: K.metal
    }), i.g(pt(0, C + .355 * u, -.05, -8, 0, 0), () => i.torus(.078, .012, .014, 8, 3, {
        crease: 30
    })), i.tube([
        [.03, C + .33 * u, -.02, .006],
        [.2, C + .4 * u, .06, .006]
    ], {
        seg: 3
    }), i.g(pt(.2, C + .41 * u, .065, 0, 30, -30), () => i.extrude([
        [0, .05],
        [.03, .01],
        [.018, -.03],
        [-.018, -.03],
        [-.03, .01]
    ], .008, 0)), i.paint(ie.gold, {
        c2: 16770728,
        gloss: 1,
        glow: .12,
        mat: K.metal
    }), i.ball(.19, C + .335 * u, .075, .014, .018, .014, 0), i.ball(.215, C + .325 * u, .055, .012, .016, .012, 0), i.paint(ie.lip, {
        glow: .1,
        line: 0
    }), i.g(pt(0, C + .085 * u, A.surf(0, C + .085 * u) + .002, -12, 0, 0), () => i.extrude([
        [0, .022],
        [.012, .004],
        [.007, -.016],
        [-.007, -.016],
        [-.012, .004]
    ], .006, 0));
    {
        const R = A.ring(.17 * u);
        i.bone(e.head), i.g(pt(0, C + .168 * u, R[2], -9, 0, 0), () => _p(i, R[0] + .03, R[1] + .03, .052, .05, {
            c: ie.fur,
            c2: ie.furShade,
            tufts: 9,
            amp: .18,
            lobes: 5,
            seg: 6
        }))
    }
    return i.bind(Zi(p, x, e.head)).paint(ie.hair, {
        c2: ie.hairHi,
        mat: K.fur
    }), i.tube([
        [0, m - .06, -.2, .09, .05],
        [0, m - .2, -.27, .085, .05],
        [0, 1.36, -.335, .072, .045],
        [0, 1.16, -.37, .06, .04],
        [0, .98, -.38, .04, .03],
        [0, .8, -.385, .008, .008]
    ], {
        seg: 7,
        up: [1, 0, 0],
        crease: 180
    }), i.paint(ie.cloakLight, {
        c2: ie.cloak,
        mat: K.cloth
    }), i.tube([
        [0, 1.2, -.365, .066, .046],
        [0, 1.14, -.372, .064, .044]
    ], {
        seg: 7,
        up: [1, 0, 0],
        cap0: !1,
        cap1: !1
    }), i.bone(c), i.g(o, () => {
        i.paint(ie.woodDeep, {
            c2: ie.woodDark,
            gloss: .5,
            mat: K.leather
        }), i.lathe([
            [-.27, .03, .02, 0, -.01],
            [-.235, .115, .045, 0, -.012],
            [-.14, .165, .056, 0, -.016],
            [-.03, .172, .056, 0, -.016],
            [.08, .13, .048, 0, -.012],
            [.18, .066, .036, 0, -.006],
            [.25, .034, .028, 0, 0]
        ], {
            seg: 10,
            crease: 180
        }), i.tube([
            [0, .23, 0, .03, .026],
            [0, .5, .004, .024, .022]
        ], {
            seg: 6
        }), i.tube([
            [0, .49, .004, .026, .022],
            [0, .56, -.03, .03, .02],
            [0, .63, -.1, .028, .018],
            [0, .645, -.15, .02, .016],
            [0, .61, -.17, .008, .008]
        ], {
            seg: 5,
            crease: 180
        }), i.paint(ie.woodShade, {
            c2: ie.wood,
            gloss: .5,
            mat: K.leather
        });
        for (const [F, L, B] of [
                [.55, -.025, 1],
                [.59, -.062, -1],
                [.615, -.092, 1],
                [.635, -.125, -1]
            ]) i.tube([
            [B * .02, F, L, .012],
            [B * .085, F + .006, L, .016],
            [B * .1, F + .008, L, .01]
        ], {
            seg: 4
        });
        i.paint(ie.woodShade, {
            c2: ie.wood,
            gloss: .5,
            mat: K.leather
        });
        const R = [],
            I = [
                [-.262, .03],
                [-.228, .108],
                [-.14, .157],
                [-.03, .164],
                [.08, .122],
                [.18, .06],
                [.245, .03]
            ];
        for (const [F, L] of I) R.push([L, F]);
        for (let F = I.length - 1; F >= 0; F--) R.push([-I[F][1], I[F][0]]);
        i.g(pt(0, 0, .03), () => i.extrude(R, .024, .006)), i.paint(ie.cloak, {
            c2: ie.cloakLight,
            gloss: .5,
            mat: K.leather,
            line: 0
        }), i.g(pt(0, -.06, .044), () => i.extrude([
            [-.085, .05],
            [.085, .05],
            [.1, -.03],
            [.06, -.06],
            [-.06, -.06],
            [-.1, -.03]
        ], .006, 0)), i.paint(ie.gold, {
            c2: 16773312,
            gloss: 1,
            glow: .2,
            mat: K.metal,
            line: 0
        });
        const P = [];
        for (let F = 0; F <= 6; F++) {
            const L = Math.PI * (.15 + .7 * F / 6);
            P.push([Math.cos(L) * .05, -Math.sin(L) * .05 + .03])
        }
        for (let F = 6; F >= 0; F--) {
            const L = Math.PI * (.15 + .7 * F / 6);
            P.push([Math.cos(L) * .05, -Math.sin(L) * .026 + .036])
        }
        i.g(pt(0, -.075, .049), () => i.extrude(P, .005, 0)), i.paint(ie.woodDeep, {
            gloss: .5,
            mat: K.leather,
            line: 0
        }), i.box(0, -.17, .05, .1, .022, .018, .004), i.paint(ie.wood, {
            c2: 16773848,
            gloss: .4,
            mat: K.leather,
            line: 0
        });
        for (const F of [.12, .2, .28, .36, .44]) i.box(0, F, F < .22 ? .046 : .03, F < .22 ? .07 : .05, .012, .012);
        i.paint(ie.string, {
            c2: 16777215,
            glow: .35,
            gloss: 1,
            mat: K.metal,
            line: 0
        });
        for (const F of [-.027, -.009, .009, .027]) i.tube([
            [F, -.17, .062, .0055],
            [F * .9, .1, .056, .0055],
            [F * .7, .49, .036, .005]
        ], {
            seg: 3
        })
    }), i.bakeGrounding(2.05, .75, .9), {
        h: n,
        b: i,
        extra: {
            pipa: c,
            pipaPos: f,
            pluck: d,
            free: h,
            ax: [l(1, 0, 0), l(0, 1, 0), l(0, 0, 1)],
            handR: (() => {
                const R = l(-.09, -.02, .11);
                return [R[0] - .02, R[1] + .03, R[2] + .01]
            })(),
            handL: (() => {
                const R = l(0, .3, 0);
                return [R[0] + .03, R[1] - .06, R[2] + .02]
            })(),
            face: l(0, -.04, .07)
        }
    }
}
const bw = {
    ...Rm,
    stride: 2.1,
    stance: .42,
    lift: .14,
    bob: .028,
    drop: .03,
    lean: 11,
    twist: 4,
    sway: .02,
    width: .1,
    arm: 0
};

function HU(n) {
    const t = ge(n, null, {
            hipsPos: [0, -.01, 0],
            hips: [0, -10, 2],
            spine: [1, 4, -2],
            chest: [2, 4, 0],
            neck: [6, 2, 0],
            head: [8, 6, -3],
            footL: [.11, .09, .06, 0, 10],
            footR: [-.12, .09, -.05, 0, -16]
        }),
        e = ge(n, t, {
            hips: [0, -16, 2],
            chest: [-2, -4, 0],
            head: [2, 14, -2],
            pipa: [-8, 0, 4],
            pluck: [.02, .13, .07]
        }),
        s = ge(n, t, {
            hipsPos: [0, -.03, .04],
            hips: [2, -2, 0],
            chest: [6, 10, 0],
            head: [0, -6, 0],
            pipa: [14, 0, -4],
            pipaPos: [0, 0, .05],
            pluck: [-.03, -.14, .02]
        }),
        i = ge(n, s, {
            pluck: [-.1, -.2, .12]
        }),
        a = zs([
            [0, t],
            [.2, e, he.out],
            [.35, s, he.in3],
            [.5, i, he.out],
            [1, t, he.io]
        ]),
        o = ge(n, t, {
            hipsPos: [0, -.03, -.05],
            hips: [-2, -22, 0],
            spine: [-4, -6, 0],
            chest: [-6, -12, 0],
            head: [2, 30, 0],
            pipa: [-12, 0, 8],
            pluck: [.04, .06, 0]
        }),
        r = ge(n, t, {
            hipsPos: [0, -.07, .12],
            hips: [8, 6, 0],
            spine: [8, 6, 0],
            chest: [10, 12, 0],
            neck: [-8, 0, 0],
            head: [-10, -14, 0],
            footL: [.11, .09, .26, 0, 8],
            footR: [-.12, .1, -.14, 16, -20],
            pipa: [42, -8, -6],
            pipaPos: [.02, .05, .1],
            pluck: [-.16, -.06, .26]
        }),
        l = zs([
            [0, t],
            [.24, o, he.out],
            [.42, r, he.in3],
            [.72, r, he.lin],
            [1, t, he.io]
        ]),
        c = ge(n, t, {
            hipsPos: [0, -.03, .05],
            hips: [4, -4, 0],
            chest: [8, 6, 0],
            head: [-4, -4, 0],
            pipa: [20, 0, -6],
            pipaPos: [0, 0, .05],
            pluck: [-.18, .02, .24]
        }),
        f = ge(n, t, {
            hipsPos: [0, -.02, -.07],
            hips: [-6, -14, 0],
            spine: [-6, 0, 0],
            chest: [-8, -6, 0],
            neck: [-6, 0, 0],
            head: [-12, 10, 0],
            footR: [-.12, .09, -.16, 0, -20],
            pipa: [-16, 6, 16],
            pipaPos: [.02, .06, -.03],
            pluck: [.07, .1, -.01],
            free: [0, 0, -.1]
        }),
        d = zs([
            [0, t],
            [.3, c, he.out],
            [.5, f, he.in3],
            [.78, f, he.lin],
            [1, t, he.io]
        ]),
        h = ge(n, t, {
            hipsPos: [0, .03, -.02],
            hips: [-4, 0, 0],
            spine: [-6, 0, 0],
            chest: [-10, 0, 0],
            neck: [-12, 0, 0],
            head: [-20, 0, 0],
            footL: [.1, .11, .04, 14, 8],
            footR: [-.11, .11, -.04, 14, -12],
            pipa: [-10, 4, 12],
            pipaPos: [.03, .1, 0],
            pluck: [0, .02, .01]
        }),
        u = zs([
            [0, t],
            [.4, h, he.out],
            [1, h, he.lin]
        ]),
        m = ge(n, null, {
            pipa: [-6, 0, 4],
            pipaPos: [0, .02, -.01],
            head: [-4, 0, 0]
        }),
        x = ge(n, t, {
            hipsPos: [0, -.03, 0],
            chest: [6, 0, 0],
            neck: [10, 0, 0],
            head: [16, 0, 0],
            pipa: [-6, 0, 6],
            pluck: [.05, .02, -.02]
        }),
        p = Wh(n, t, {
            lying: {
                free: [1, 1, 0],
                pipaPos: [.5, -.1, -.02],
                pipa: [14, 0, 70],
                armL: [-6, 0, 60],
                foreL: [-24, 0, 0],
                armR: [-4, 0, -66],
                foreR: [-16, 0, 0]
            }
        });
    return {
        stance: t,
        tmp: jl(n),
        atk: a,
        s1: l,
        s2: d,
        ult: u,
        run: m,
        channel: x,
        common: p
    }
}
const a0 = new Float32Array(8);

function $U() {
    const {
        h: n,
        b: t,
        extra: e
    } = BU(), s = HU(n), i = n.J, a = s.tmp, o = t.build(), r = e.pipaPos * 3, l = e.pluck * 3, c = e.free * 3, [f, d, h] = e.ax, u = (x, p, g = 0) => {
        x.pos(e.pipa, p[r], p[r + 1], p[r + 2]);
        const y = x.q,
            v = 1 - hi(p[c + 1]);
        if (v > .01) {
            for (let M = 0; M < 4; M++) a0[M] = y[i.armL * 4 + M], a0[4 + M] = y[i.foreL * 4 + M];
            const k = p[c + 2];
            P0(n, x, 1, e.pipa, e.handL[0] + d[0] * k, e.handL[1] + d[1] * k, e.handL[2] + d[2] * k, .6, -.75, -.3), v < .99 && (S0(y, i.armL * 4, a0, 0, v), S0(y, i.foreL * 4, a0, 4, v))
        }
        const _ = 1 - hi(p[c]);
        if (_ > .01) {
            for (let b = 0; b < 4; b++) a0[b] = y[i.armR * 4 + b], a0[4 + b] = y[i.foreR * 4 + b];
            const k = p[l],
                M = p[l + 1] + g,
                S = p[l + 2];
            P0(n, x, -1, e.pipa, e.handR[0] + f[0] * k + d[0] * M + h[0] * S, e.handR[1] + f[1] * k + d[1] * M + h[1] * S, e.handR[2] + f[2] * k + d[2] * M + h[2] * S, -.75, -.55, -.25), _ < .99 && (S0(y, i.armR * 4, a0, 0, _), S0(y, i.foreR * 4, a0, 4, _))
        }
    }, m = (x, p, g) => {
        const y = s.common;
        if (jh(n, x, p.anim === "leap" ? "airborne" : p.anim, p.t, p.p, p.time, y)) {
            u(x, (p.anim === "dead" ? y.tmp : p.anim === "stunned" ? y.stun : y.air).e), p.anim === "dead" && (g.glow = Math.max(.1, 1 - p.t * 1.2));
            return
        }
        let v = 0,
            _ = 0;
        switch (p.anim) {
            case "move":
            case "dash": {
                const k = s.run.e;
                Mf(n, x, p.stride, bw, () => {
                    x.add(i.head, k[i.head * 3], 0, 0), x.rot(e.pipa, k[e.pipa * 3] + Math.sin(p.stride * Math.PI * 4) * 1.5, 0, k[e.pipa * 3 + 2])
                }), u(x, k);
                break
            }
            case "attack": {
                const k = Vh(p.p, p.windup);
                ta(s.atk, k, a), Un(n, x, a), u(x, a.e), v = ho(k, .36, .2) * .7;
                break
            }
            case "cast_s1": {
                ta(s.s1, p.p, a), Un(n, x, a), u(x, a.e), v = ho(p.p, .44, .34);
                break
            }
            case "cast_s2": {
                ta(s.s2, p.p, a), Un(n, x, a), u(x, a.e), v = ho(p.p, .5, .36);
                break
            }
            case "cast_ult":
            case "spin": {
                ta(s.ult, p.p, a);
                const k = Math.min(1, p.p * 3) * (1 - .6 * p.p);
                _ = Math.sin(p.t * 44) * .035 * k, Un(n, x, a, () => {
                    x.add(i.chest, 0, Math.sin(p.t * 44) * 1.2 * k, 0)
                }), u(x, a.e, _), v = Math.min(1, p.p * 3) * (.8 + .2 * Math.sin(p.t * 44));
                break
            }
            case "channel": {
                Un(n, x, s.channel, () => Yo(n, x, p.time, p.seed, .8)), u(x, s.channel.e), v = .2 + .1 * Math.sin(p.time * 4);
                break
            }
            default: {
                const k = (p.time * .36 + p.seed) % 1,
                    M = ho(k, .5, .07);
                _ = -M * .05, Un(n, x, s.stance, () => {
                    Yo(n, x, p.time, p.seed), x.add(i.head, M * 2, 0, 0), x.add(i.hips, 0, 0, Math.sin(p.time * .8 + p.seed * 4) * 1.2)
                }), u(x, s.stance.e, _), v = M * .3
            }
        }
        g.glow = 1 + v * 2.6 + .08 * Math.sin(p.time * 2.6)
    };
    return {
        key: "hero:xingli",
        geometry: o,
        rig: n.rig,
        height: 2.14,
        radius: .6,
        scale: yw,
        stride: bw.stride * yw,
        triangles: t.triangleCount,
        attach: {
            head: {
                joint: i.head,
                x: 0,
                y: .25,
                z: 0
            },
            chest: {
                joint: i.chest,
                x: 0,
                y: .08,
                z: 0
            },
            handR: {
                joint: i.handR,
                x: 0,
                y: -.07,
                z: 0
            },
            handL: {
                joint: i.handL,
                x: 0,
                y: -.07,
                z: 0
            },
            weapon: {
                joint: e.pipa,
                x: e.face[0],
                y: e.face[1],
                z: e.face[2]
            },
            muzzle: {
                joint: e.pipa,
                x: e.face[0],
                y: e.face[1],
                z: e.face[2]
            }
        },
        blend: (x, p) => p === "attack" ? .08 : p === "dead" ? .05 : p.startsWith("cast_") ? .07 : x.startsWith("cast_") ? .3 : .14,
        animate: m
    }
}
const me = {
        suit: 2367536,
        suitHi: 4865894,
        suitDark: 1578015,
        sash: 4864632,
        sashDark: 2892360,
        scarf: 15526110,
        scarfShade: 13222836,
        ink: 1709606,
        leather: 4075046,
        leatherLight: 6967360,
        bronze: 11043900,
        bronzeDark: 7230756,
        steel: 10470088,
        steelDark: 6191746,
        edge: 14218482,
        plain: 12106948,
        skin: 14857872,
        hair: 1578524,
        hairHi: 3814980,
        tube: 5909022,
        tubeDark: 3413519,
        silk: 15261638,
        silkShade: 12563092
    },
    GU = {
        ...Am,
        hipX: .11,
        shoulderX: .275,
        clavX: .08
    },
    _w = 1.17,
    io = 5,
    Sp = 1.05;

function VU() {
    const n = Gh(GU),
        {
            rig: t,
            J: e,
            d: s
        } = n,
        i = new Ls,
        a = .94,
        o = [
            [.05, 1.42, -.16],
            [.1, 1.32, -.42],
            [.12, 1.1, -.64],
            [.12, .84, -.78],
            [.1, .56, -.86],
            [.08, .28, -.9]
        ],
        r = t.addChain("scarf", e.chest, o.slice(0, 5));
    t.chain({
        joints: r,
        tip: [-.02, -.28, -.04],
        stiffness: 2.6,
        drag: .93,
        gravity: 5,
        maxAngle: 80,
        wind: 3.4,
        colliders: [{
            joint: e.chest,
            x: 0,
            y: 0,
            z: 0,
            r: .24
        }]
    });
    const l = [
            [-.07, 1.42, -.15],
            [-.14, 1.28, -.36],
            [-.17, 1.06, -.5],
            [-.18, .82, -.56]
        ],
        c = t.addChain("scarfB", e.chest, l.slice(0, 3));
    t.chain({
        joints: c,
        tip: [0, -.24, -.06],
        stiffness: 3.4,
        drag: .92,
        gravity: 6,
        maxAngle: 80,
        wind: 3,
        colliders: [{
            joint: e.chest,
            x: 0,
            y: 0,
            z: 0,
            r: .24
        }]
    });
    const f = [
            [-.17, .94, -.06],
            [-.24, .72, -.12],
            [-.27, .5, -.16],
            [-.28, .3, -.18]
        ],
        d = t.addChain("sash", e.hips, f.slice(0, 3));
    t.chain({
        joints: d,
        tip: [0, -.2, -.02],
        stiffness: 5,
        drag: .9,
        gravity: 9,
        maxAngle: 65,
        wind: 1.4
    });
    const h = t.add("furl", e.handL, s.shoulderX, s.handY, 0),
        u = b => [s.shoulderX, s.handY - .02 - b * Sp, .05 + .3 * Math.sin(b * Math.PI * .55)],
        m = Array.from({
            length: io + 1
        }, (b, w) => u(w / io)),
        x = m.slice(1).map((b, w) => t.add(`furl${w+1}`, h, b[0], b[1], b[2])),
        p = (b, w) => {
            const T = b >= 0 ? e.thighL : e.thighR;
            return w >= .92 ? [e.hips, e.hips, 1] : [e.hips, T, hi((w - .6) / .32)]
        };
    i.sym(b => {
        const w = s.hipX;
        i.bone(b > 0 ? e.thighL : e.thighR).paint(me.suit, {
            c2: me.suitDark,
            ao: .9,
            ao2: 1,
            mat: K.cloth
        }), i.limb([w, s.hipY + .04, 0], [w, s.kneeY, 0], .108, .082, {
            seg: 8,
            bulge: .04
        })
    });
    for (const b of [1, -1]) {
        i.paint(me.suitDark, {
            c2: me.leather,
            mat: K.leather,
            gloss: .15
        }), Ox(i, n, b, {
            top: .32,
            rTop: .082,
            rAnkle: .066,
            len: .22,
            toe: .01
        }), i.bone(b > 0 ? e.shinL : e.shinR).paint(me.suitHi, {
            c2: me.suit,
            mat: K.cloth
        });
        for (const w of [.32, .38, .44]) i.g(pt(b * s.hipX, w, 0, 14, 0, 0), () => i.torus(.084, .009, .014, 8, 3, {
            crease: 30
        }))
    }
    i.bind(p).paint(me.suit, {
        c2: me.suitDark,
        ao: .9,
        ao2: 1,
        mat: K.cloth,
        by: (b, w) => (w - .62) / .32
    }), i.lathe([
        [.62, .19, .17],
        [.72, .185, .162],
        [.84, .175, .145],
        [.94, .168, .136]
    ], {
        seg: 12,
        cap0: !1,
        cap1: !1,
        shape: (b, w) => 1 + (w < 2 ? .035 * Math.sin(b * 5) : 0)
    }), i.paint(me.suitHi, {
        c2: me.suit,
        mat: K.cloth
    }), i.lathe([
        [.61, .193, .173],
        [.62, .197, .177],
        [.66, .193, .173]
    ], {
        seg: 12,
        cap0: !1,
        cap1: !1,
        shape: b => 1 + .035 * Math.sin(b * 5)
    }), i.bind(Bl(n)).paint(me.suit, {
        c2: me.suitHi,
        ao: .88,
        ao2: 1,
        mat: K.cloth
    }), i.lathe([
        [.86, .172, .138],
        [.94, .168, .132],
        [1, .145, .112],
        [1.1, .165, .126],
        [1.21, .205, .146],
        [1.33, .215, .14],
        [1.39, .14, .108],
        [1.43, .072, .068]
    ], {
        seg: 12
    }), i.bone(e.neck).paint(me.skin, {
        ao: .75,
        glow: .05,
        mat: K.skin
    }), i.lathe([
        [1.4, .058, .058],
        [1.53, .056, .056]
    ], {
        seg: 8,
        cap0: !1
    }), i.bone(e.chest).paint(me.suitHi, {
        c2: me.suit,
        mat: K.cloth
    }), i.tube([
        [.07, 1.44, .05, .026, .01],
        [.04, 1.37, .118, .028, .01],
        [-.04, 1.26, .142, .028, .01],
        [-.11, 1.12, .122, .026, .01]
    ], {
        seg: 4,
        up: [1, .4, 0]
    }), i.tube([
        [-.07, 1.44, .05, .026, .01],
        [-.045, 1.38, .112, .026, .01],
        [0, 1.32, .13, .024, .01]
    ], {
        seg: 4,
        up: [1, -.4, 0]
    }), i.paint(me.leather, {
        c2: me.leatherLight,
        gloss: .3,
        mat: K.leather
    }), i.tube([
        [-.19, 1.39, .06, .028, .012],
        [-.07, 1.27, .15, .03, .012],
        [.08, 1.12, .14, .03, .012],
        [.16, 1.03, .07, .028, .012],
        [.17, 1, -.06, .028, .012]
    ], {
        seg: 4,
        up: [0, .6, .8]
    }), i.paint(me.bronze, {
        c2: me.bronzeDark,
        gloss: 1,
        mat: K.metal
    }), i.g(pt(-.07, 1.27, .158, 0, 0, 40), () => i.box(0, 0, 0, .04, .03, .014, .006)), i.bone(e.spine).paint(me.sash, {
        c2: me.sashDark,
        mat: K.cloth
    }), i.lathe([
        [.9, .18, .146],
        [.92, .186, .15],
        [1.02, .158, .124],
        [1.04, .15, .118]
    ], {
        seg: 12
    }), i.paint(16777215, {
        team: 1,
        mat: K.cloth
    }), i.lathe([
        [.955, .183, .148],
        [.965, .186, .151],
        [.985, .17, .138]
    ], {
        seg: 12,
        cap0: !1,
        cap1: !1
    }), i.bind(Zi(d, f, e.hips)).paint(me.sash, {
        c2: me.sashDark,
        mat: K.cloth
    }), Js(i, f, {
        width: b => bt(.05, .072, b),
        axis: [.3, 0, 1],
        bow: [-.015, 0, 0],
        nu: 2,
        nv: 6,
        tail: "swallow",
        tailLen: .1,
        wave: .4
    }), i.bone(e.hips);
    for (let b = 0; b < 3; b++) i.g(pt(-.06 + b * .06, .97, -.16, 0, 0, 180 + (b - 1) * 14), () => {
        i.paint(me.leather, {
            mat: K.leather
        }), i.tube([
            [0, -.02, 0, .012],
            [0, .06, 0, .012]
        ], {
            seg: 4
        }), i.paint(me.plain, {
            c2: me.steelDark,
            gloss: 1,
            mat: K.metal
        }), i.tube([
            [0, .06, 0, .004, .022],
            [0, .11, 0, .004, .02],
            [0, .17, 0, .002, .003]
        ], {
            seg: 4,
            up: [1, 0, 0],
            crease: 0
        })
    });
    i.sym(b => {
        const w = s.shoulderX;
        i.bone(b > 0 ? e.armL : e.armR).paint(me.suit, {
            c2: me.suitHi,
            ao: .9,
            ao2: 1,
            mat: K.cloth
        }), i.ball(w, s.shoulderY, 0, .078, .078, .078, 1), i.limb([w, s.shoulderY, 0], [w, s.elbowY, 0], .072, .06, {
            seg: 8
        }), i.bone(b > 0 ? e.foreL : e.foreR).paint(me.suit, {
            c2: me.suitHi,
            mat: K.cloth
        }), i.ball(w, s.elbowY, 0, .062, .062, .062, 1), i.limb([w, s.elbowY, 0], [w, s.wristY, 0], .058, .05, {
            seg: 8
        }), i.paint(me.leather, {
            c2: me.leatherLight,
            gloss: .3,
            mat: K.leather
        }), i.lathe([
            [s.wristY - .01, .058, .058, w, 0],
            [s.wristY + .02, .066, .066, w, 0],
            [s.wristY + .16, .07, .07, w, 0],
            [s.wristY + .175, .06, .06, w, 0]
        ], {
            seg: 8
        }), i.paint(16777215, {
            team: 1,
            mat: K.cloth
        }), Wd(i, w, s.wristY + .09, 0, .07, .07, .009, .022, 8)
    }), i.paint(me.skin, {
        glow: .06,
        ao: .9,
        mat: K.skin
    }), Ko(i, n, 1, .054), Ko(i, n, -1, .054), i.bone(e.chest), i.g(pt(0, 1.18, -.23, 0, 0, -52), () => {
        i.paint(me.tube, {
            c2: me.tubeDark,
            gloss: .55,
            mat: K.leather
        }), i.tube([
            [0, -.34, 0, .05],
            [0, .34, 0, .05]
        ], {
            seg: 8
        }), i.paint(me.bronze, {
            c2: me.bronzeDark,
            gloss: 1,
            mat: K.metal
        });
        for (const b of [-.34, .34]) i.tube([
            [0, b - .03, 0, .056],
            [0, b + .03, 0, .056]
        ], {
            seg: 8,
            crease: 30
        });
        i.tube([
            [0, .37, 0, .03],
            [0, .4, 0, .012]
        ], {
            seg: 6
        }), i.paint(16777215, {
            team: 1,
            mat: K.cloth
        });
        for (const b of [-.14, .14]) i.tube([
            [0, b - .012, 0, .054],
            [0, b + .012, 0, .054]
        ], {
            seg: 8,
            cap0: !1,
            cap1: !1
        })
    });
    const g = qh(i, n, me.skin, a, .25, .98),
        y = g.cy;
    Xh(i, n, g, {
        iris: 1971730,
        irisGlow: .04,
        irisSize: .6,
        brow: me.hair,
        browTilt: 16,
        browH: .02,
        browLen: 1.12,
        eyeW: .05,
        eyeH: .034,
        slant: 8,
        lash: .017,
        lip: 10117200,
        skin: me.skin,
        nose: .85,
        ears: !0,
        mouthW: .8,
        smile: -.2,
        lite: !0
    }), Cm(i, n, g, {
        c: me.hair,
        c2: me.hairHi,
        thick: .026,
        gloss: .3,
        line: b => b < .8 ? .15 : b < 1.35 ? bt(.15, -.08, (b - .8) / .55) : -.3
    }), i.bone(e.head).paint(me.hair, {
        c2: me.hairHi,
        gloss: .3,
        mat: K.fur
    }), i.ball(0, y + .2, -.17, .08, .075, .08, 1), i.ball(0, y + .25, -.21, .055, .05, .055, 1);
    for (const [b, w, T] of [
            [.12, .15, .03],
            [-.13, .12, -.03],
            [.19, .22, .01],
            [-.19, .2, -.01]
        ]) {
        const E = y + .15;
        af(i, [b, E, g.surf(b, E) - .01], [b * .3, -1, .3], w, .03, {
            curl: [T, .02, .08],
            n: 3,
            seg: 4,
            flat: .45,
            up: [1, 0, 0],
            tip: .15
        })
    }
    i.paint(me.scarf, {
        c2: me.scarfShade,
        mat: K.cloth
    }), i.g(pt(0, y + .2, -.15, 50, 0, 0), () => i.torus(.074, .016, .02, 10, 3)), i.tube([
        [.02, y + .19, -.24, .024, .006],
        [.05, y + .08, -.29, .03, .006],
        [.08, y - .04, -.3, .034, .005]
    ], {
        seg: 4,
        up: [1, 0, 0]
    }), i.tube([
        [-.02, y + .19, -.24, .024, .006],
        [-.06, y + .1, -.3, .03, .006],
        [-.11, y + .01, -.31, .034, .005]
    ], {
        seg: 4,
        up: [1, 0, 0]
    }), i.bone(e.chest).paint(me.scarf, {
        c2: me.scarfShade,
        mat: K.cloth
    }), i.g(pt(0, 1.455, 0, 8, 0, 0, 1, 1, .92), () => i.torus(.13, .05, .05, 12, 5));
    const v = b => (.1 + .06 * Math.sin(b * Math.PI * .7)) * (1 - .4 * Math.pow(b, 3)),
        _ = (b, w) => Math.pow(hi((1 - w) / .55), 1.3);
    i.bind(Zi(r, o, e.chest)).paint(me.scarf, {
        c2: me.ink,
        mat: K.cloth,
        by: _
    }), Js(i, o, {
        width: v,
        bow: [0, .03, 0],
        wave: .4,
        nu: 4,
        nv: 14,
        tail: "swallow",
        tailLen: .26
    }), i.bind(Zi(c, l, e.chest)).paint(me.scarf, {
        c2: me.ink,
        mat: K.cloth,
        by: (b, w) => _(b, w + .2)
    }), Js(i, l, {
        width: b => .08 * (1 - .4 * b),
        bow: [0, .02, 0],
        wave: .35,
        nu: 3,
        nv: 8,
        tail: "swallow",
        tailLen: .18
    });
    const k = (b, w, T, E, A) => {
        i.bone(b), i.g(pt(w, s.handY, 0), () => {
            i.paint(me.leather, {
                c2: me.suitDark,
                mat: K.leather
            }), i.tube([
                [0, 0, -.06, .02],
                [0, 0, .1, .019]
            ], {
                seg: 6
            }), i.paint(me.bronze, {
                c2: me.bronzeDark,
                gloss: 1,
                mat: K.metal
            }), i.tube([
                [0, 0, -.06, .026, .05],
                [0, 0, -.08, .026, .05]
            ], {
                seg: 6,
                crease: 30
            }), A ? i.g(pt(0, 0, .14, 0, 90, 0), () => i.torus(.036, .009, .01, 8, 3, {
                crease: 30
            })) : i.ball(0, 0, .115, .022, .022, .024, 0), i.paint(A ? me.steel : me.plain, {
                c2: me.steelDark,
                gloss: 1,
                mat: K.metal
            });
            const C = [];
            for (let R = 0; R <= 6; R++) {
                const I = R / 6,
                    P = E * .5 * Math.pow(Math.sin(Math.PI * (.22 + I * .78)), .7);
                C.push([0, 0, -.08 - I * T, .012 * (1 - I * .6), Math.max(.004, P)])
            }
            i.tube(C, {
                seg: 4,
                up: [0, 1, 0],
                crease: 0
            }), A && (i.paint(me.edge, {
                glow: .25,
                gloss: 1,
                mat: K.metal,
                line: 0
            }), i.tube(C.slice(1).map(R => [R[0], R[1] - R[4] * .92, R[2], .004, .006]), {
                seg: 3,
                up: [0, 1, 0],
                crease: 0
            }))
        })
    };
    k(e.propR, -s.shoulderX, .42, .09, !0), k(e.propL, s.shoulderX, .28, .06, !1), i.bone(h);
    const M = b => b <= 0 ? h : x[Math.min(io, b) - 1],
        S = (b, w) => {
            const T = hi((s.handY - .02 - w) / Sp) * io,
                E = Math.min(io - 1, Math.floor(T + 1e-4));
            return [M(E), M(E + 1), hi(1 - (T - E))]
        };
    return i.g(pt(s.shoulderX, s.handY - .02, 0), () => {
        i.paint(me.tube, {
            c2: me.tubeDark,
            gloss: .5,
            mat: K.leather
        }), i.tube([
            [-.22, 0, .03, .02],
            [.22, 0, .03, .02]
        ], {
            seg: 5
        });
        const b = (T, E, A = 0) => [bt(-.2, .2, T), -E * Sp, .05 + .3 * Math.sin(E * Math.PI * .55) + A];
        i.bind(S).paint(me.silk, {
            c2: me.silkShade,
            mat: K.cloth,
            by: (T, E) => hi((s.handY - .02 - E) / Sp)
        }), i.sheet(2, io, (T, E) => b(T, E)), i.paint(me.ink, {
            mat: K.cloth,
            line: 0
        });
        for (const [T, E] of [
                [.3, .06],
                [.55, .04]
            ]) {
            const A = [];
            for (let C = 0; C <= 6; C++) {
                const R = .1 + C / 6 * .8,
                    I = T - E * Math.abs(Math.sin(C * 1.7)),
                    P = b(R, I, .006);
                A.push([P[0], P[1], P[2], .006, .003])
            }
            i.tube(A, {
                seg: 3,
                up: [0, 0, 1]
            })
        }
        i.bone(x[io - 1]).paint(me.tube, {
            c2: me.tubeDark,
            gloss: .5,
            mat: K.leather
        });
        const w = b(.5, 1);
        i.tube([
            [-.21, w[1], w[2], .024],
            [.21, w[1], w[2], .024]
        ], {
            seg: 5
        }), i.paint(me.silkShade, {
            c2: me.silk,
            mat: K.cloth
        }), i.tube([
            [-.19, w[1], w[2], .034],
            [.19, w[1], w[2], .034]
        ], {
            seg: 6
        })
    }), i.bakeGrounding(2.05, .72, .88), {
        h: n,
        b: i,
        extra: {
            furl: h,
            furlRows: x,
            furlPts: m
        }
    }
}
const ww = {
    ...Rm,
    stride: 3,
    stance: .3,
    lift: .3,
    bob: .04,
    drop: .12,
    lean: 24,
    twist: 8,
    width: .1,
    arm: 0
};

function WU(n) {
    const t = ge(n, null, {
            hipsPos: [0, -.1, 0],
            hips: [6, -20, 0],
            spine: [5, 6, 0],
            chest: [4, 10, 0],
            neck: [-6, 0, 0],
            head: [-6, 8, 0],
            footL: [.17, .09, .16, 0, 14],
            footR: [-.19, .09, -.16, 6, -34],
            armL: [-14, 0, 14],
            foreL: [-40, -10, 0],
            propL: [10, 0, 0],
            armR: [-6, 0, -18],
            foreR: [-70, 30, 0],
            propR: [6, 0, 0]
        }),
        e = ge(n, t, {
            hips: [8, -40, 0],
            chest: [4, -14, 0],
            head: [-8, 46, 0],
            armR: [10, 0, -80],
            foreR: [-100, 0, 0],
            propR: [0, -40, 0]
        }),
        s = ge(n, t, {
            hipsPos: [0, -.17, .14],
            hips: [14, 16, 0],
            chest: [10, 30, 0],
            head: [-12, -40, 0],
            footL: [.17, .09, .34, 0, 14],
            armR: [-74, 60, -20],
            foreR: [-40, 0, 0],
            propR: [-30, 40, 0],
            armL: [20, 0, 36]
        }),
        i = zs([
            [0, t],
            [.18, e, he.out],
            [.35, s, he.in3],
            [.5, s, he.out],
            [1, t, he.io]
        ]),
        a = ge(n, t, {
            hips: [8, 14, 0],
            chest: [4, 24, 0],
            head: [-8, -30, 0],
            armL: [30, 0, 40],
            foreL: [-110, 0, 0],
            propL: [-60, 0, 0]
        }),
        o = ge(n, t, {
            hipsPos: [0, -.18, .16],
            hips: [16, -40, 0],
            chest: [10, -30, 0],
            head: [-14, 64, 0],
            footL: [.17, .09, .36, 0, 14],
            armL: [-84, -24, 10],
            foreL: [-8, 0, 0],
            propL: [-176, 0, 0],
            armR: [30, 0, -40]
        }),
        r = zs([
            [0, t],
            [.18, a, he.out],
            [.35, o, he.in3],
            [.5, o, he.out],
            [1, t, he.io]
        ]),
        l = ge(n, t, {
            hips: [8, -26, 0],
            chest: [4, -30, 0],
            head: [-8, 40, 0],
            armL: [40, -30, 30],
            foreL: [-90, 0, 0],
            propL: [30, 0, 0]
        }),
        c = ge(n, t, {
            hipsPos: [0, -.16, .1],
            hips: [12, 24, 0],
            chest: [8, 30, 0],
            head: [-10, -40, 0],
            armL: [-84, -50, 40],
            foreL: [-6, 0, 0],
            propL: [-30, 0, 0],
            armR: [20, 0, -40],
            foreR: [-80, 30, 0]
        }),
        f = zs([
            [0, t],
            [.3, l, he.out],
            [.5, c, he.in3],
            [1, c, he.lin]
        ]),
        d = ge(n, t, {
            hipsPos: [0, -.1, .04],
            hips: [6, -10, 0],
            chest: [4, -6, 0],
            head: [6, 6, 0],
            armL: [-80, 0, 10],
            foreL: [-10, 0, 0],
            propL: [0, 0, 0],
            armR: [-60, 0, -20],
            foreR: [-60, 20, 0],
            propR: [-40, 0, 0]
        }),
        h = ge(n, t, {
            hipsPos: [0, -.34, 0],
            hips: [24, 0, 0],
            spine: [14, 0, 0],
            chest: [10, 0, 0],
            head: [10, 0, 0],
            armL: [-30, 0, 50],
            foreL: [-100, -30, 0],
            armR: [-30, 0, -50],
            foreR: [-100, 30, 0]
        }),
        u = zs([
            [0, t],
            [.3, d, he.out],
            [.5, d, he.lin],
            [.75, h, he.io],
            [1, h, he.lin]
        ]),
        m = ge(n, null, {
            armL: [-34, 0, 18],
            foreL: [-30, 0, 0],
            propL: [10, 0, 0],
            armR: [10, 0, -16],
            foreR: [-90, 30, 0],
            propR: [10, 0, 0]
        }),
        x = ge(n, null, {
            hipsPos: [0, -.26, .12],
            hips: [48, -24, 0],
            spine: [10, 8, 0],
            chest: [6, 12, 0],
            neck: [-24, 0, 0],
            head: [-28, 6, 0],
            footL: [.11, .12, .48, -20, 0],
            footR: [-.11, .34, -.6, 70, 0],
            armR: [-110, 20, -16],
            foreR: [-10, 0, 0],
            propR: [-150, 0, 0],
            armL: [70, 0, 30],
            foreL: [-10, 0, 0],
            propL: [30, 0, 0]
        }),
        p = ge(n, t, {
            hipsPos: [0, -.04, 0],
            hips: [2, -10, 0],
            spine: [4, 0, 0],
            chest: [4, 4, 0],
            neck: [10, 0, 0],
            head: [18, 0, 0],
            armL: [-30, -30, 26],
            foreL: [-110, -10, 0],
            propL: [40, 0, 0],
            armR: [-30, 30, -26],
            foreR: [-110, 10, 0],
            propR: [40, 0, 0]
        }),
        g = Wh(n, t, {
            limp: {
                propL: [20, 0, 0],
                propR: [20, 0, 0]
            }
        });
    return {
        stance: t,
        tmp: jl(n),
        atkA: i,
        atkB: r,
        s2: f,
        vanish: u,
        runArms: m,
        dash: x,
        channel: p,
        common: g
    }
}

function jU() {
    const {
        h: n,
        b: t,
        extra: e
    } = VU(), s = WU(n), i = n.J, a = s.tmp, o = t.build(), r = (c, f) => {
        const d = e.furlPts,
            h = Math.min(io, Math.max(0, f * io)),
            u = Math.min(io - 1, Math.floor(h)),
            m = h - u,
            x = d[u][0] + (d[u + 1][0] - d[u][0]) * m,
            p = d[u][1] + (d[u + 1][1] - d[u][1]) * m,
            g = d[u][2] + (d[u + 1][2] - d[u][2]) * m;
        for (let y = 1; y <= io; y++) y <= h || c.pos(e.furlRows[y - 1], x - d[y][0], p - d[y][1], g - d[y][2])
    }, l = (c, f, d) => {
        if (c.scale(e.furl, 0), jh(n, c, f.anim === "leap" ? "airborne" : f.anim, f.t, f.p, f.time, s.common)) {
            f.anim === "dead" && (d.glow = Math.max(.1, 1 - f.t * 1.3));
            return
        }
        switch (f.anim) {
            case "move": {
                Mf(n, c, f.stride, ww, () => {
                    const h = s.runArms.e,
                        u = Math.cos(f.stride * Math.PI * 2);
                    for (const m of [i.armL, i.foreL, i.propL, i.armR, i.foreR, i.propR]) c.rot(m, h[m * 3], h[m * 3 + 1], h[m * 3 + 2]);
                    c.add(i.armL, u * 16, 0, 0), c.add(i.armR, -u * 5, 0, 0)
                });
                break
            }
            case "attack": {
                const h = Vh(f.p, f.windup);
                ta(f.variant % 2 === 0 ? s.atkA : s.atkB, h, a), Un(n, c, a), d.glow = 1 + 1.3 * ho(h, .36, .2);
                break
            }
            case "cast_s1":
            case "dash": {
                Un(n, c, s.dash), d.glow = 2.4;
                break
            }
            case "cast_s2": {
                ta(s.s2, f.p, a), Un(n, c, a), d.glow = 1 + 2 * ho(f.p, .45, .3);
                break
            }
            case "cast_ult": {
                ta(s.vanish, f.p, a), Un(n, c, a, () => c.rot(i.root, 0, -ma(f.p, .5, 1) * 120, 0)), c.scale(e.furl, Math.min(ma(f.p, .03, .09), 1 - ma(f.p, .76, .82)));
                const h = Math.min(ma(f.p, .07, .3), 1 - ma(f.p, .55, .77));
                r(c, h * (2 - h)), d.glow = 1 + 2.4 * f.p;
                break
            }
            case "spin":
            case "channel": {
                Un(n, c, s.channel, () => Yo(n, c, f.time, f.seed, .6)), d.glow = 1 + .4 * (.5 + .5 * Math.sin(f.time * 5));
                break
            }
            default:
                Un(n, c, s.stance, () => {
                    Yo(n, c, f.time * .9, f.seed, .6), c.move(i.hips, Math.sin(f.time * 1.1 + f.seed * 5) * .006, 0, 0)
                }), d.glow = 1 + .12 * Math.sin(f.time * 2.4)
        }
    };
    return {
        key: "hero:yeque",
        geometry: o,
        rig: n.rig,
        height: 2.06,
        radius: .58,
        scale: _w,
        stride: ww.stride * _w,
        triangles: t.triangleCount,
        attach: {
            head: {
                joint: i.head,
                x: 0,
                y: .25,
                z: 0
            },
            chest: {
                joint: i.chest,
                x: 0,
                y: .08,
                z: 0
            },
            handR: {
                joint: i.handR,
                x: 0,
                y: -.07,
                z: 0
            },
            handL: {
                joint: i.handL,
                x: 0,
                y: -.07,
                z: 0
            },
            weapon: {
                joint: i.propR,
                x: 0,
                y: 0,
                z: -.46
            },
            muzzle: {
                joint: i.propR,
                x: 0,
                y: 0,
                z: 0
            }
        },
        blend: (c, f) => f === "attack" || f === "dash" ? .06 : f === "dead" ? .05 : c === "dash" ? .14 : .12,
        animate: l
    }
}
const qU = Math.PI * 2;

function Lm(n) {
    const t = new Wa,
        e = t.add("root", -1, 0, 0, 0),
        s = t.add("pelvis", e, 0, n.pelvis[0], n.pelvis[1]),
        i = t.add("chest", s, 0, n.chest[0], n.chest[1]),
        a = [];
    n.neck.forEach((d, h) => a.push(t.add(`neck${h}`, h === 0 ? i : a[h - 1], 0, d[0], d[1])));
    const o = t.add("head", a.length ? a[a.length - 1] : i, 0, n.head[0], n.head[1]),
        r = n.jaw ? t.add("jaw", o, 0, n.jaw[0], n.jaw[1]) : -1,
        l = [];
    n.tail.forEach((d, h) => l.push(t.add(`tail${h}`, h === 0 ? s : l[h - 1], d[2] ?? 0, d[0], d[1])));
    const c = [],
        f = (d, h, u, m) => {
            const x = t.add(`${d}U`, m ? i : s, h[0][0] * u, h[0][1], h[0][2]),
                p = t.add(`${d}L`, x, h[1][0] * u, h[1][1], h[1][2]),
                g = t.add(`${d}F`, p, h[2][0] * u, h[2][1], h[2][2]);
            c.push({
                upper: x,
                lower: p,
                foot: g,
                side: u,
                front: m,
                bend: m ? n.bendFront : n.bendHind,
                rx: h[2][0] * u,
                ry: h[2][1],
                rz: h[2][2]
            })
        };
    return f("fl", n.front, 1, !0), f("fr", n.front, -1, !0), f("hl", n.hind, 1, !1), f("hr", n.hind, -1, !1), {
        rig: t,
        root: e,
        pelvis: s,
        chest: i,
        neck: a,
        head: o,
        jaw: r,
        tail: l,
        legs: c
    }
}
const Mw = [0, 0, 0, 1];

function Ds(n, t, e, s, i, a, o = 0) {
    const r = n.legs[e];
    Fx(n.rig, t, r.upper, r.lower, r.foot, s, i, a, r.side * .12, .1, r.bend, r.bend, Mw), Em(t, r.foot, Mw, o, 0, 0)
}

function _a(n, t, e = 0, s = 0, i = 15) {
    for (let a = 0; a < 4; a++) {
        if (!(i & 1 << a)) continue;
        const o = n.legs[a];
        Ds(n, t, a, o.rx + e, o.ry, o.rz + s)
    }
}

function XU(n, t, e, s, i, a = 0, o = 0) {
    const r = n.legs[e];
    t.rot(r.upper, s, 0, r.side * o), t.rot(r.lower, i, 0, 0), t.rot(r.foot, a, 0, 0)
}
const YU = {
    walk: {
        off: [0, .5, .75, .25],
        duty: .64
    },
    trot: {
        off: [0, .5, .5, 0],
        duty: .5
    },
    bound: {
        off: [0, .14, .56, .7],
        duty: .42
    }
};

function Im(n, t, e, s) {
    const i = YU[s.style],
        a = s.amount ?? 1,
        o = e * qU,
        r = (s.bob ?? 0) * a,
        l = (s.pitch ?? 0) * a;
    s.style === "bound" ? (t.move(n.pelvis, 0, r * Math.sin(o + 2.2), 0), t.add(n.pelvis, l * Math.sin(o + .5), 0, 0), t.add(n.chest, -l * 1.5 * Math.sin(o + 1), 0, 0)) : (t.move(n.pelvis, 0, -r * Math.cos(o * 2), 0), t.add(n.pelvis, l * Math.sin(o * 2 + .6), (s.sway ?? 0) * a * Math.sin(o), (s.roll ?? 0) * a * Math.sin(o)), t.add(n.chest, 0, -(s.sway ?? 0) * a * 1.6 * Math.sin(o), 0));
    for (let c = 0; c < 4; c++) {
        const f = n.legs[c];
        let d = e + i.off[c];
        d -= Math.floor(d);
        const h = s.stride * i.duty * a;
        let u, m = 0,
            x = 0;
        if (d < i.duty) u = h * (.5 - d / i.duty);
        else {
            const p = (d - i.duty) / (1 - i.duty),
                g = p * p * (3 - 2 * p);
            u = h * (g - .5), m = s.lift * a * Math.sin(Math.PI * p) * (1 - .35 * p), x = (s.curl ?? 30) * a * Math.sin(Math.PI * Math.min(1, p * 1.3))
        }
        Ds(n, t, c, f.rx, f.ry + m, f.rz + u, x)
    }
}

function V1(n, t, e, s = 52, i = .3) {
    t.add(n.pelvis, -s * e, 0, 0), t.move(n.pelvis, 0, -.08 * e, -i * e), _a(n, t, 0, 0, 12)
}

function Jo(n, t = .22) {
    if (n < 0 || n >= t) return 0;
    const e = n / t;
    return Math.min(1, e * 7) * (1 - e) * (1 - e)
}
const Qt = {
        stone: 8031408,
        stoneLight: 10004680,
        stoneDark: 5266554,
        iron: 4541794,
        brass: 13214810,
        cloth: 792624,
        wood: 6969932
    },
    kf = Math.PI * 2,
    As = {
        mat: K.rock,
        pattern: En.strata,
        patternScale: 6,
        patternAmt: .35,
        grain: .06
    },
    wa = {
        gloss: .6,
        mat: K.metal
    },
    ya = {
        gloss: .9,
        mat: K.metal
    },
    $o = {
        team: .82,
        mat: K.cloth,
        pattern: En.weave,
        patternScale: 12,
        patternAmt: .35
    },
    Ai = n => ({
        team: 1,
        glow: n,
        mat: K.crystal,
        line: 0
    });

function Hx(n) {
    const t = [];
    for (let e = 0; e < 16; e++) {
        const s = e / 16 * kf + Math.PI / 2,
            i = e % 2 === 0 ? n * (e % 4 === 0 ? 1 : .7) : n * .36;
        t.push([Math.cos(s) * i, Math.sin(s) * i])
    }
    return t
}

function C8(n, t, e) {
    const s = (i, a, o) => {
        n.g(pt(i, 0, 0), () => n.extrude([
            [0, -t * .7],
            [o, -t * .3],
            [o * .7, a * .3],
            [o * .2, a * .5],
            [0, a],
            [-o * .5, a * .4],
            [-o, -t * .3]
        ], e, 0))
    };
    s(0, t * 1.05, t * .36), s(-t * .55, t * .55, t * .27), s(t * .55, t * .6, t * .27)
}

function Pm(n) {
    return {
        slump: Kn(Ct(n, 0, .22)),
        burst: Kn(Ct(n, .22, .6)),
        fall: Ct(n, .3, .75)
    }
}

function Go(n, t, e, s, i, a, o, r, l) {
    n.move(t, i * e, .5 * Math.sin(Math.min(1, e) * Math.PI) * (1 - s) - o * s * s, a * e), n.add(t, r * e, 0, l * e)
}

function KU() {
    const n = new Wa,
        t = n.add("root", -1, 0, 0, 0),
        e = n.add("body", t, 0, .5, 0),
        s = n.add("head", e, 0, .92, .02),
        i = n.add("armL", e, .34, .8, 0),
        a = n.add("armR", e, -.34, .8, 0),
        o = n.add("legL", t, .15, .36, 0),
        r = n.add("legR", t, -.15, .36, 0),
        l = n.add("emblemB", i, .5, .56, .2),
        c = n.add("emblemR", i, .5, .56, .2),
        f = new Ls;
    f.crease = 38, f.sym(h => {
        f.bone(h > 0 ? o : r).paint(Qt.stoneDark, {
            c2: Qt.stone,
            ...As
        }), f.lathe([
            [.1, .1, .11, .15, 0],
            [.36, .115, .12, .15, 0],
            [.42, .09, .09, .15, 0]
        ], {
            seg: 6,
            phase: 30
        }), f.paint(Qt.iron, {
            ...wa
        }), f.lathe([
            [0, .13, .17, .15, .035],
            [.1, .125, .15, .15, .02],
            [.14, .1, .11, .15, 0]
        ], {
            seg: 6,
            phase: 30
        })
    }), f.bone(e).paint(Qt.stoneDark, {
        c2: Qt.stoneLight,
        ...As
    }), f.lathe([
        [.34, .2, .17],
        [.46, .26, .2],
        [.5, .25, .19]
    ], {
        seg: 6,
        phase: 30,
        power: 2.4
    }), f.lathe([
        [.53, .27, .2],
        [.7, .36, .26],
        [.88, .38, .27],
        [.96, .24, .2]
    ], {
        seg: 6,
        phase: 30,
        power: 2.4
    }), f.paint(16777215, Ai(.75)), f.lathe([
        [.49, .235, .18],
        [.54, .25, .19]
    ], {
        seg: 6,
        phase: 30,
        power: 2.4,
        cap0: !1,
        cap1: !1
    }), f.paint(Qt.cloth, {
        ...$o
    }), f.g(pt(0, .5, .205, 6, 0, 0), () => f.extrude([
        [-.13, 0],
        [.13, 0],
        [.12, -.26],
        [0, -.34],
        [-.12, -.26]
    ], .03, .008)), f.g(pt(0, .5, -.2, -6, 0, 0), () => f.extrude([
        [-.12, 0],
        [.12, 0],
        [.11, -.2],
        [-.11, -.2]
    ], .03, .008)), f.paint(Qt.brass, {
        ...ya
    }), f.g(pt(0, .74, .265, -10, 0, 45), () => f.box(0, 0, 0, .1, .1, .03, .012)), f.bone(s).paint(Qt.stone, {
        c2: Qt.stoneLight,
        ...As
    }), f.lathe([
        [.9, .15, .15, 0, .02],
        [.98, .21, .2, 0, .02],
        [1.16, .2, .19, 0, .02],
        [1.26, .1, .1, 0, 0]
    ], {
        seg: 6,
        phase: 90
    }), f.paint(Qt.iron, {
        ...wa
    }), f.g(pt(0, 1.07, .185, -4, 0, 0), () => f.extrude([
        [-.12, -.12],
        [.12, -.12],
        [.14, .06],
        [0, .14],
        [-.14, .06]
    ], .05, .015)), f.paint(16777215, Ai(.9)), f.box(0, 1.06, .216, .03, .17, .02), f.paint(Qt.cloth, {
        ...$o
    }), f.g(pt(0, 1.24, -.04), () => f.extrude([
        [-.025, 0],
        [.025, 0],
        [.04, .12],
        [0, .2],
        [-.04, .12]
    ], .22, .015)), f.bone(i).paint(Qt.stoneDark, {
        c2: Qt.stone,
        ...As
    }), f.ball(.36, .8, 0, .12, .12, .12, 0, 40), f.limb([.38, .8, 0], [.42, .5, .06], .085, .1, {
        seg: 6
    }), f.g(pt(.5, .56, .14, 0, 62, 0), () => {
        f.paint(Qt.iron, {
            ...wa
        }), f.extrude([
            [-.25, .26],
            [.25, .26],
            [.27, -.06],
            [0, -.38],
            [-.27, -.06]
        ], .06, .02), f.paint(Qt.cloth, {
            ...$o
        }), f.g(pt(0, 0, .034), () => f.extrude([
            [-.2, .21],
            [.2, .21],
            [.215, -.045],
            [0, -.3],
            [-.215, -.045]
        ], .02, .006)), f.paint(Qt.brass, {
            ...ya
        }), f.g(pt(0, .285, 0), () => f.box(0, 0, 0, .54, .05, .08, .015))
    }), f.bone(l).paint(Qt.brass, {
        ...ya
    }), f.g(pt(.5, .56, .14, 0, 62, 0), () => f.g(pt(0, 0, .05), () => f.extrude(Hx(.15), .03, 0))), f.bone(c).paint(Qt.brass, {
        ...ya
    }), f.g(pt(.5, .56, .14, 0, 62, 0), () => f.g(pt(0, 0, .05), () => C8(f, .15, .03))), f.bone(a).paint(Qt.stoneDark, {
        c2: Qt.stone,
        ...As
    }), f.ball(-.36, .8, 0, .12, .12, .12, 0, 40), f.limb([-.38, .8, 0], [-.4, .5, .04], .085, .1, {
        seg: 6
    }), f.g(pt(-.4, .46, .06), () => {
        f.paint(Qt.wood, {
            mat: K.leather,
            pattern: En.bark,
            patternScale: 10,
            patternAmt: .3
        }), f.tube([
            [0, 0, -.26, .026],
            [0, 0, .74, .024]
        ], {
            seg: 5
        }), f.paint(14673650, {
            c2: 16777215,
            gloss: 1,
            mat: K.metal
        }), f.tube([
            [0, 0, .7, .012, .04],
            [0, 0, .92, .004, .006]
        ], {
            seg: 4,
            crease: 0
        }), f.g(pt(0, 0, .6, 90, 0, 90), () => f.extrude([
            [-.03, 0],
            [.03, 0],
            [.035, .1],
            [.055, .17],
            [0, .36],
            [-.055, .17],
            [-.035, .1]
        ], .03, .012)), f.paint(Qt.brass, {
            ...ya
        }), f.tube([
            [0, 0, .54, .04],
            [0, 0, .62, .04]
        ], {
            seg: 6,
            crease: 30
        })
    }), f.bakeGrounding(1.3);
    const d = (h, u, m) => {
        const x = u.time * 2.4 + u.seed * 6;
        switch (h.scale(l, u.team === 1 ? .001 : 1), h.scale(c, u.team === 1 ? 1 : .001), u.anim) {
            case "dead": {
                const g = Pm(u.t);
                h.pos(e, 0, -.1 * g.slump - .3 * g.fall * g.fall, 0), h.rot(e, 14 * g.slump + 40 * g.burst, 0, 10 * g.burst), Go(h, s, g.burst, g.fall, .1, -.5, .7, -120, 40), Go(h, i, g.burst, g.fall, .5, .2, .5, 20, 80), Go(h, a, g.burst, g.fall, -.45, .3, .5, -40, -90), h.rot(o, -30 * g.burst, 0, 30 * g.burst), h.rot(r, 20 * g.burst, 0, -34 * g.burst), m.glow = Math.max(.02, 1 - g.slump * 1.2);
                break
            }
            case "move": {
                const g = u.stride * kf,
                    y = Math.sin(g);
                h.rot(o, y * 36, 0, 0), h.rot(r, -y * 36, 0, 0), h.pos(e, 0, Math.abs(Math.cos(g)) * .04, 0), h.rot(e, 9 + Math.cos(g * 2) * 2, -y * 7, 0), h.rot(s, -4 - Math.cos(g * 2 + .6) * 3, 0, 0), h.rot(a, -24 + Math.sin(g - .8) * 16, 0, -6), h.rot(i, -26 - y * 10, 0, 0);
                break
            }
            case "attack": {
                const g = Qo(u.p, u.windup),
                    y = Kn(Ct(g, 0, .26)),
                    v = Ct(g, .26, .36),
                    _ = Gn(Ct(g, .5, 1)),
                    k = y * (1 - v),
                    M = v * (1 - _),
                    S = Xe(g, .42, .1);
                h.rot(a, -130 * k - 74 * M + 14 * S, 0, -24 * k + 10 * M), h.rot(e, -12 * k + 18 * M, 30 * k - 22 * M, 0), h.pos(e, 0, .03 * k - .04 * M, -.06 * k + .14 * M), h.rot(o, 10 * k - 18 * M, 0, 0), h.rot(r, -6 * k + 12 * M, 0, 0), h.rot(i, -34 - 10 * k, 0, 0), h.rot(s, 6 * k - 6 * M, -14 * k + 8 * M, 0), m.glow = 1 + .3 * k + .7 * Xe(g, .36, .14);
                break
            }
            case "stunned": {
                h.rot(e, 8 + Math.sin(x * 2.2) * 6, 0, Math.cos(x * 2.2) * 8), h.rot(s, 14, Math.sin(x * 2.2) * 20, 0), h.rot(i, -10, 0, 20), h.rot(a, 10, 0, -20), m.glow = .6;
                break
            }
            case "airborne": {
                h.rot(t, -20 * Math.sin(u.p * Math.PI), 0, 0), h.rot(i, -60, 0, 70), h.rot(a, -60, 0, -70), h.rot(o, -30, 0, 14), h.rot(r, 20, 0, -14);
                break
            }
            default:
                h.pos(e, 0, Math.sin(x) * .012, 0), h.rot(s, 0, Math.sin(x * .4) * 8, 0), h.rot(i, -22 + Math.sin(x) * 2, 0, 0), h.rot(a, -8 + Math.sin(x + 1) * 3, 0, 0), m.glow = 1 + .12 * Math.sin(x * 1.3)
        }
        const p = Jo(u.hitT, .18);
        p > 0 && u.anim !== "dead" && (h.add(e, -10 * p, 0, 0), h.add(s, 12 * p, 0, 0))
    };
    return {
        key: "minion:melee",
        geometry: f.build(),
        rig: n,
        height: 1.42,
        radius: .5,
        scale: 1,
        stride: 1.5,
        triangles: f.triangleCount,
        deathDur: 1.1,
        outline: 1.2,
        attach: {
            chest: {
                joint: e,
                x: 0,
                y: .2,
                z: 0
            },
            head: {
                joint: s,
                x: 0,
                y: .2,
                z: 0
            },
            weapon: {
                joint: a,
                x: -.06,
                y: -.34,
                z: .9
            },
            muzzle: {
                joint: a,
                x: -.06,
                y: -.34,
                z: .9
            },
            handL: {
                joint: i,
                x: .16,
                y: -.24,
                z: .14
            },
            handR: {
                joint: a,
                x: -.06,
                y: -.34,
                z: .06
            }
        },
        blend: (h, u) => u === "attack" ? .07 : .12,
        animate: d
    }
}

function ZU() {
    const n = new Wa,
        t = n.add("root", -1, 0, 0, 0),
        e = n.add("body", t, 0, .52, 0),
        s = n.add("head", e, 0, 1.02, .02),
        i = n.add("flame", s, 0, 1.24, .02),
        a = n.add("armL", e, .27, .9, .02),
        o = n.add("armR", e, -.27, .9, .02),
        r = n.add("legL", t, .12, .4, 0),
        l = n.add("legR", t, -.12, .4, 0),
        c = new Ls;
    c.crease = 38, c.sym(d => {
        c.bone(d > 0 ? r : l).paint(Qt.stoneDark, {
            c2: Qt.stone,
            ...As
        }), c.lathe([
            [.08, .075, .08, .12, 0],
            [.4, .09, .09, .12, 0],
            [.46, .07, .07, .12, 0]
        ], {
            seg: 6,
            phase: 30
        }), c.paint(Qt.iron, {
            ...wa
        }), c.lathe([
            [0, .1, .14, .12, .03],
            [.08, .095, .12, .12, .015],
            [.11, .075, .08, .12, 0]
        ], {
            seg: 6,
            phase: 30
        })
    }), c.bone(e).paint(Qt.stoneDark, {
        c2: Qt.stoneLight,
        ...As
    }), c.lathe([
        [.4, .15, .13],
        [.56, .2, .16],
        [.8, .24, .18],
        [.98, .26, .19],
        [1.04, .14, .13]
    ], {
        seg: 6,
        phase: 30,
        power: 2.3
    }), c.paint(Qt.cloth, {
        ...$o
    }), c.g(pt(0, .92, .175, 8, 0, 0), () => c.extrude([
        [-.15, .06],
        [.15, .06],
        [.13, -.38],
        [0, -.52],
        [-.13, -.38]
    ], .03, .008)), c.g(pt(0, .92, -.17, -8, 0, 0), () => c.extrude([
        [-.15, .06],
        [.15, .06],
        [.12, -.4],
        [-.12, -.4]
    ], .03, .008)), c.lathe([
        [.92, .3, .23],
        [1, .27, .2],
        [1.045, .15, .14]
    ], {
        seg: 6,
        phase: 30,
        power: 2.3,
        cap0: !1
    }), c.paint(Qt.brass, {
        ...ya
    }), c.g(pt(0, .8, .2, 8, 0, 45), () => c.box(0, 0, 0, .07, .07, .03, .01)), c.paint(16777215, Ai(.7)), c.lathe([
        [.5, .165, .14],
        [.535, .185, .15]
    ], {
        seg: 6,
        phase: 30,
        power: 2.3,
        cap0: !1,
        cap1: !1
    }), c.bone(s).paint(Qt.iron, {
        ...wa
    }), c.lathe([
        [1.02, .07, .07, 0, .02],
        [1.08, .17, .17, 0, .02],
        [1.11, .17, .17, 0, .02]
    ], {
        seg: 8,
        phase: 22.5
    });
    for (let d = 0; d < 8; d++) {
        const h = d / 8 * kf + Math.PI / 8;
        c.box(Math.cos(h) * .15, 1.235, .02 + Math.sin(h) * .15, .024, .26, .024)
    }
    c.lathe([
        [1.36, .19, .19, 0, .02],
        [1.4, .2, .2, 0, .02],
        [1.5, .1, .1, 0, .02],
        [1.62, .015, .015, 0, .02]
    ], {
        seg: 8,
        phase: 22.5
    }), c.paint(Qt.brass, {
        ...ya
    }), c.ball(0, 1.64, .02, .03, .035, .03, 0), c.bone(i).paint(16777215, Ai(.95)), c.lathe([
        [1.115, .13, .13, 0, .02],
        [1.24, .145, .145, 0, .02],
        [1.355, .13, .13, 0, .02]
    ], {
        seg: 8,
        phase: 22.5
    }), c.sym(d => {
        c.bone(d > 0 ? a : o).paint(Qt.stoneDark, {
            c2: Qt.stone,
            ...As
        }), c.ball(.28, .9, .02, .085, .085, .085, 0, 40), c.limb([.3, .9, .02], [.33, .6, .06], .06, .07, {
            seg: 6
        }), c.paint(Qt.iron, {
            ...wa
        }), c.box(.33, .55, .07, .11, .11, .12, .03), c.paint(16777215, Ai(.6)), c.box(.33, .615, .065, .13, .025, .13)
    }), c.bakeGrounding(1.5, .78, .95);
    const f = (d, h, u) => {
        const m = h.time * 2 + h.seed * 6,
            x = 1 + .05 * Math.sin(m * 5.3) + .03 * Math.sin(m * 9.1);
        switch (d.scale(i, x), u.glow = .9 + .2 * Math.sin(m * 1.7), h.anim) {
            case "dead": {
                const g = Pm(h.t);
                d.pos(e, 0, -.1 * g.slump - .4 * g.fall * g.fall, 0), d.rot(e, 10 * g.slump + 50 * g.burst, 0, -14 * g.burst), Go(d, s, g.burst, g.fall, -.2, .5, .9, 150, -50), d.scale(i, Math.max(.001, 1 - g.slump)), Go(d, a, g.burst, g.fall, .4, .1, .6, 30, 80), Go(d, o, g.burst, g.fall, -.4, -.1, .6, -30, -80), d.rot(r, -24 * g.burst, 0, 30 * g.burst), d.rot(l, 16 * g.burst, 0, -30 * g.burst), u.glow = Math.max(.02, 1 - g.slump * 1.3);
                break
            }
            case "move": {
                const g = h.stride * kf,
                    y = Math.sin(g);
                d.rot(r, y * 32, 0, 0), d.rot(l, -y * 32, 0, 0), d.pos(e, 0, Math.abs(Math.cos(g)) * .035, 0), d.rot(e, 10, -y * 6, 0), d.rot(s, -6 + Math.sin(g * 2 - .9) * 6, 0, Math.sin(g - .6) * 5), d.rot(a, -y * 20 - 6, 0, 4), d.rot(o, y * 20 - 6, 0, -4);
                break
            }
            case "attack": {
                const g = Qo(h.p, h.windup),
                    y = Kn(Ct(g, 0, .27)),
                    v = Ct(g, .27, .36),
                    _ = Gn(Ct(g, .5, 1)),
                    k = y * (1 - v),
                    M = v * (1 - _);
                d.rot(e, -16 * k + 18 * M, 0, 0), d.pos(e, 0, .04 * k - .03 * M, -.05 * k + .08 * M), d.rot(s, -18 * k + 24 * M - 8 * Xe(g, .44, .1), 0, 0), d.rot(a, -100 * y * (1 - _) - 30 * M, 0, -26 * y * (1 - _)), d.rot(o, -100 * y * (1 - _) - 30 * M, 0, 26 * y * (1 - _)), d.scale(i, x * (1 + .5 * k - .25 * M)), u.glow = 1 + .7 * k + .8 * Xe(g, .36, .12);
                break
            }
            case "stunned": {
                d.rot(e, 10 + Math.sin(m * 2.4) * 6, 0, Math.cos(m * 2.4) * 10), d.rot(s, 0, Math.sin(m * 2.4) * 25, 14), u.glow = .5;
                break
            }
            case "airborne": {
                d.rot(t, -24 * Math.sin(h.p * Math.PI), 0, 12), d.rot(a, -80, 0, 50), d.rot(o, -40, 0, -30), d.rot(r, -26, 0, 10), d.rot(l, 18, 0, -10);
                break
            }
            default:
                d.pos(e, 0, Math.sin(m) * .014, 0), d.rot(s, Math.sin(m * .8) * 3, Math.sin(m * .45) * 10, 0), d.rot(a, -8 + Math.sin(m) * 3, 0, 3), d.rot(o, -8 - Math.sin(m) * 3, 0, -3)
        }
        const p = Jo(h.hitT, .18);
        p > 0 && h.anim !== "dead" && (d.add(e, -10 * p, 0, 0), d.add(s, 16 * p, 0, 8 * p))
    };
    return {
        key: "minion:ranged",
        geometry: c.build(),
        rig: n,
        height: 1.7,
        radius: .45,
        scale: 1,
        stride: 1.4,
        triangles: c.triangleCount,
        deathDur: 1.1,
        outline: 1.2,
        attach: {
            chest: {
                joint: e,
                x: 0,
                y: .25,
                z: 0
            },
            head: {
                joint: s,
                x: 0,
                y: .25,
                z: 0
            },
            weapon: {
                joint: i,
                x: 0,
                y: 0,
                z: .16
            },
            muzzle: {
                joint: i,
                x: 0,
                y: 0,
                z: .16
            },
            core: {
                joint: i,
                x: 0,
                y: 0,
                z: 0
            }
        },
        blend: (d, h) => h === "attack" ? .07 : .14,
        animate: f
    }
}

function QU() {
    const n = new Wa,
        t = n.add("root", -1, 0, 0, 0),
        e = n.add("body", t, 0, .74, 0),
        s = n.add("head", e, 0, .84, .66),
        i = n.add("mount", e, 0, 1.2, -.08),
        a = n.add("slide", i, 0, 1.36, -.08),
        o = n.add("bowL", i, .1, 1.36, .5),
        r = n.add("bowR", i, -.1, 1.36, .5),
        l = [
            [.42, .46],
            [-.42, .46],
            [.42, -.5],
            [-.42, -.5]
        ],
        c = l.map(([h, u], m) => n.add(`leg${m}`, e, h, .66, u)),
        f = new Ls;
    f.crease = 36, c.forEach((h, u) => {
        const [m, x] = l[u];
        f.bone(h).paint(Qt.stoneDark, {
            c2: Qt.stone,
            ...As
        }), f.lathe([
            [.12, .13, .15, m, x],
            [.4, .125, .135, m, x],
            [.74, .19, .21, m, x]
        ], {
            seg: 6,
            phase: 30,
            power: 2.3
        }), f.paint(Qt.iron, {
            ...wa
        }), f.lathe([
            [0, .17, .2, m, x + .02],
            [.12, .155, .175, m, x],
            [.15, .125, .135, m, x]
        ], {
            seg: 6,
            phase: 30
        }), f.paint(16777215, Ai(.6)), f.lathe([
            [.4, .13, .14, m, x],
            [.44, .135, .145, m, x]
        ], {
            seg: 6,
            phase: 30,
            power: 2.3,
            cap0: !1,
            cap1: !1
        })
    }), f.bone(e).paint(Qt.stoneDark, {
        c2: Qt.stoneLight,
        ...As
    }), f.tube([
        [0, .72, -.84, .3, .2],
        [0, .8, -.6, .52, .37],
        [0, .84, 0, .58, .43],
        [0, .82, .5, .5, .37],
        [0, .8, .74, .32, .26]
    ], {
        seg: 8,
        up: [1, 0, 0],
        power: 2.6
    }), f.paint(Qt.cloth, {
        ...$o
    }), f.sheet(6, 2, (h, u) => {
        const m = Math.PI * (.02 + .96 * h),
            x = -.46 + u * .8,
            p = h < .12 || h > .88 ? 1.06 : 1.03;
        return [Math.cos(m) * .6 * p, .84 + Math.sin(m) * .45 * p - (h < .1 || h > .9 ? .1 : 0), x]
    }, !0, 40), f.paint(Qt.brass, {
        ...ya
    }), f.sym(() => f.g(pt(.6, .74, -.06, 0, 90, 0), () => f.extrude(Hx(.11).filter((h, u) => u % 2 === 0), .03, .008))), f.bone(s).paint(Qt.stone, {
        c2: Qt.stoneLight,
        ...As
    }), f.tube([
        [0, .84, .62, .28, .24],
        [0, .8, .9, .26, .21],
        [0, .72, 1.1, .17, .13]
    ], {
        seg: 6,
        up: [1, 0, 0],
        power: 2.4
    }), f.paint(Qt.iron, {
        ...wa
    }), f.g(pt(0, .86, 1, -62, 0, 0), () => f.extrude([
        [-.17, -.1],
        [.17, -.1],
        [.2, .08],
        [0, .16],
        [-.2, .08]
    ], .05, .015)), f.paint(16777215, Ai(.9)), f.g(pt(0, .875, 1.03, -62, 0, 0), () => f.box(0, 0, 0, .24, .035, .03)), f.paint(Qt.stoneLight, {
        c2: 15133685,
        ...As
    }), f.sym(() => f.g(pt(.22, .96, .74, -40, 0, -34), () => f.crystal(.05, .22, 4, .7, .1))), f.bone(i).paint(Qt.iron, {
        ...wa
    }), f.lathe([
        [1.14, .3, .32, 0, -.08],
        [1.24, .24, .26, 0, -.08],
        [1.3, .14, .16, 0, -.08]
    ], {
        seg: 8
    }), f.paint(Qt.wood, {
        mat: K.leather,
        pattern: En.bark,
        patternScale: 8,
        patternAmt: .3
    }), f.box(0, 1.34, .06, .2, .12, 1.3, .03), f.paint(Qt.brass, {
        ...ya
    }), f.box(0, 1.36, .6, .26, .16, .14, .03), f.box(0, 1.36, -.5, .24, .16, .12, .03), f.sym(h => {
        f.bone(h > 0 ? o : r).paint(Qt.stoneLight, {
            c2: Qt.stone,
            gloss: .5,
            mat: K.leather
        }), f.tube([
            [.1, 1.36, .52, .045, .07],
            [.42, 1.38, .44, .04, .06],
            [.72, 1.4, .24, .03, .045],
            [.86, 1.4, .02, .016, .02]
        ], {
            seg: 5,
            up: [0, 1, 0]
        }), f.paint(Qt.cloth, {
            ...$o
        }), f.box(.5, 1.39, .42, .1, .1, .1, .02)
    }), f.bone(a).paint(Qt.wood, {
        mat: K.leather
    }), f.tube([
        [0, 1.44, -.4, .03],
        [0, 1.44, .7, .03]
    ], {
        seg: 5
    }), f.paint(Qt.cloth, {
        ...$o
    });
    for (const h of [0, 90]) f.g(pt(0, 1.44, -.36, 0, 0, h), () => f.extrude([
        [0, 0],
        [.09, -.06],
        [.09, .1],
        [0, .16]
    ], .012, 0));
    f.paint(16777215, Ai(.85)), f.g(pt(0, 1.44, .66, 90, 0, 0), () => f.crystal(.075, .42, 4, .7, .2, 1)), f.bakeGrounding(1.6);
    const d = (h, u, m) => {
        const x = u.time * 1.8 + u.seed * 6;
        let p = 1;
        switch (u.anim) {
            case "dead": {
                const y = Pm(u.t),
                    v = y.fall * y.fall;
                h.pos(e, 0, -.08 * y.slump - .38 * v, 0), h.rot(e, 6 * v, 0, 12 * v), c.forEach((_, k) => h.rot(_, (k < 2 ? -60 : 60) * v, 0, (k % 2 === 0 ? 46 : -46) * v)), Go(h, i, y.burst, y.fall, .3, -.3, .6, -30, 50), h.rot(s, 30 * v, 0, 0), p = 1 - y.burst, m.glow = Math.max(.02, 1 - y.slump * 1.3);
                break
            }
            case "move": {
                const y = u.stride * kf,
                    v = Math.sin(y);
                h.rot(c[0], v * 30, 0, 0), h.rot(c[3], v * 30, 0, 0), h.rot(c[1], -v * 30, 0, 0), h.rot(c[2], -v * 30, 0, 0), h.pos(e, 0, Math.abs(Math.cos(y)) * .04, 0), h.rot(e, Math.cos(y * 2) * 1.5, 0, v * 3), h.rot(s, Math.cos(y * 2) * 4 + 4, 0, 0), h.rot(i, Math.sin(y * 2 - .8) * 2.5, 0, -v * 2);
                break
            }
            case "attack": {
                const y = Qo(u.p, u.windup),
                    v = Kn(Ct(y, 0, .3)),
                    _ = Ct(y, .33, .38),
                    k = Ct(y, .42, 1),
                    M = _ * (1 - k) * (1 - k);
                h.rot(i, -12 * v * (1 - k) - 6 * M, 0, 0), h.rot(e, -5 * M + 3 * v * (1 - _), 0, 0), h.pos(e, 0, -.06 * v * (1 - _) - .03 * M, -.14 * M), c.forEach((S, b) => h.rot(S, (b < 2 ? 1 : -1) * 9 * M, 0, 0)), p = 1 + .3 * v * (1 - _) - 1.1 * _ * (1 - Gn(Ct(y, .6, .95))), h.scale(a, Math.max(.001, 1 - _ + Gn(Ct(y, .7, .95)))), h.pos(a, 0, 0, .5 * _ * (1 - Ct(y, .4, .5))), m.glow = 1 + .7 * v * (1 - _) + .8 * M;
                break
            }
            case "stunned": {
                h.rot(e, Math.sin(x * 2.6) * 4, 0, Math.cos(x * 2.6) * 6), h.rot(s, 14, Math.sin(x * 2.6) * 18, 0), m.glow = .6;
                break
            }
            case "airborne": {
                h.rot(t, -16 * Math.sin(u.p * Math.PI), 0, 8), c.forEach((y, v) => h.rot(y, v < 2 ? -40 : 40, 0, 0));
                break
            }
            default:
                h.pos(e, 0, Math.sin(x) * .015, 0), h.rot(s, Math.sin(x * .7) * 4, Math.sin(x * .33) * 12, 0), h.rot(i, Math.sin(x * .5) * 2, 0, 0), m.glow = 1 + .12 * Math.sin(x * 1.4)
        }
        h.rot(o, 0, 22 * (p - 1), 0), h.rot(r, 0, -22 * (p - 1), 0);
        const g = Jo(u.hitT, .18);
        g > 0 && u.anim !== "dead" && (h.add(e, 0, 0, 5 * g), h.add(s, 12 * g, 0, 0))
    };
    return {
        key: "minion:siege",
        geometry: f.build(),
        rig: n,
        height: 1.8,
        radius: .85,
        scale: 1,
        stride: 1.9,
        triangles: f.triangleCount,
        deathDur: 1.2,
        outline: 1.2,
        attach: {
            chest: {
                joint: e,
                x: 0,
                y: .1,
                z: 0
            },
            head: {
                joint: s,
                x: 0,
                y: .1,
                z: .2
            },
            weapon: {
                joint: i,
                x: 0,
                y: .24,
                z: 1.1
            },
            muzzle: {
                joint: i,
                x: 0,
                y: .24,
                z: 1.1
            }
        },
        blend: () => .14,
        animate: d
    }
}

function JU() {
    const n = new Wa,
        t = n.add("root", -1, 0, 0, 0),
        e = n.add("hips", t, 0, .8, 0),
        s = n.add("chest", e, 0, 1.22, 0),
        i = n.add("head", s, 0, 1.76, .05),
        a = n.add("armL", s, .58, 1.56, 0),
        o = n.add("armR", s, -.58, 1.56, 0),
        r = n.add("foreL", a, .64, 1.12, 0),
        l = n.add("foreR", o, -.64, 1.12, 0),
        c = n.add("maul", l, -.64, .76, .04),
        f = n.add("legL", e, .23, .76, 0),
        d = n.add("legR", e, -.23, .76, 0),
        h = n.add("flag0", s, .3, 2.56, -.36),
        u = n.add("flag1", h, .68, 2.52, -.36);
    n.chain({
        joints: [h, u],
        tip: [.36, -.03, 0],
        stiffness: 10,
        drag: .88,
        gravity: 4,
        maxAngle: 60,
        wind: 4
    });
    const m = n.add("emblemB", s, 0, 1.42, .42),
        x = n.add("emblemR", s, 0, 1.42, .42),
        p = new Ls;
    p.crease = 36, p.sym(y => {
        p.bone(y > 0 ? f : d).paint(Qt.stoneDark, {
            c2: Qt.stone,
            ...As
        }), p.lathe([
            [.14, .16, .18, .23, .01],
            [.46, .17, .18, .23, 0],
            [.8, .21, .2, .23, 0]
        ], {
            seg: 6,
            phase: 30,
            power: 2.3
        }), p.paint(Qt.iron, {
            ...wa
        }), p.lathe([
            [0, .21, .27, .23, .05],
            [.14, .19, .22, .23, .02],
            [.18, .16, .17, .23, 0]
        ], {
            seg: 6,
            phase: 30
        }), p.paint(16777215, Ai(.6)), p.lathe([
            [.46, .175, .185, .23, 0],
            [.5, .18, .19, .23, 0]
        ], {
            seg: 6,
            phase: 30,
            power: 2.3,
            cap0: !1,
            cap1: !1
        })
    }), p.bone(e).paint(Qt.stoneDark, {
        c2: Qt.stone,
        ...As
    }), p.lathe([
        [.66, .24, .2],
        [.8, .36, .28],
        [.98, .34, .27],
        [1.06, .3, .24]
    ], {
        seg: 8,
        power: 2.4,
        phase: 22.5
    }), p.paint(Qt.cloth, {
        ...$o
    }), p.g(pt(0, .84, .29, 6, 0, 0), () => p.extrude([
        [-.2, 0],
        [.2, 0],
        [.18, -.36],
        [0, -.48],
        [-.18, -.36]
    ], .035, .01)), p.g(pt(0, .84, -.28, -6, 0, 0), () => p.extrude([
        [-.2, 0],
        [.2, 0],
        [.17, -.34],
        [-.17, -.34]
    ], .035, .01)), p.sym(() => p.g(pt(.36, .84, 0, 0, 90, -8), () => p.extrude([
        [-.14, 0],
        [.14, 0],
        [.11, -.26],
        [-.11, -.26]
    ], .035, .01))), p.paint(16777215, Ai(.7)), p.lathe([
        [1.03, .31, .25],
        [1.08, .33, .265]
    ], {
        seg: 8,
        power: 2.4,
        phase: 22.5,
        cap0: !1,
        cap1: !1
    }), p.bone(s).paint(Qt.stone, {
        c2: Qt.stoneLight,
        ...As
    }), p.lathe([
        [1.06, .34, .27],
        [1.2, .52, .37],
        [1.46, .62, .41],
        [1.66, .56, .37],
        [1.76, .3, .26]
    ], {
        seg: 8,
        power: 2.4,
        phase: 22.5
    }), p.paint(Qt.iron, {
        ...wa
    }), p.g(pt(0, 1.42, .38, -6, 0, 0), () => p.extrude([
        [0, -.26],
        [.22, -.12],
        [.24, .16],
        [0, .26],
        [-.24, .16],
        [-.22, -.12]
    ], .07, .02)), p.bone(m).paint(16777215, Ai(.7)), p.g(pt(0, 1.42, .425, -6, 0, 0), () => p.extrude(Hx(.17), .03, 0)), p.bone(x).paint(16777215, Ai(.7)), p.g(pt(0, 1.42, .425, -6, 0, 0), () => C8(p, .16, .03)), p.bone(s).paint(Qt.wood, {
        mat: K.leather
    }), p.limb([.3, 1.5, -.34], [.3, 2.74, -.36], .03, .026, {
        seg: 5
    }), p.paint(Qt.brass, {
        ...ya
    }), p.g(pt(.3, 2.72, -.36), () => p.crystal(.05, .2, 4, .6, .3)), p.bind(y => y < .5 ? [h, h, 1] : [u, h, Math.min(1, (y - .5) / .3)]), p.paint(Qt.cloth, {
        ...$o
    }), p.sheet(4, 2, (y, v) => [.32 + y * .74, 2.68 - v * .54 * (1 - y * .35) - y * .1, -.36 + .04 * Math.sin(y * 6) * v]), p.bone(i).paint(Qt.stoneDark, {
        c2: Qt.stoneLight,
        ...As
    }), p.lathe([
        [1.72, .17, .18, 0, .05],
        [1.82, .23, .23, 0, .05],
        [1.98, .22, .22, 0, .04],
        [2.1, .1, .11, 0, .02]
    ], {
        seg: 6,
        phase: 90
    }), p.paint(Qt.iron, {
        ...wa
    }), p.g(pt(0, 1.9, .25, -4, 0, 0), () => p.extrude([
        [-.14, -.13],
        [.14, -.13],
        [.16, .07],
        [0, .16],
        [-.16, .07]
    ], .06, .018)), p.paint(16777215, Ai(.9)), p.box(0, 1.89, .288, .035, .2, .02), p.paint(Qt.brass, {
        ...ya
    }), p.sym(() => p.tube([
        [.2, 1.96, .04, .05, .05],
        [.34, 2.06, .02, .04, .04],
        [.38, 2.22, .02, .008, .008]
    ], {
        seg: 5
    })), p.sym(y => {
        const v = y > 0 ? a : o;
        p.bone(v).paint(Qt.stone, {
            c2: Qt.stoneLight,
            ...As
        }), p.g(pt(.66, 1.64, 0, 0, 0, -16), () => {
            p.lathe([
                [-.12, .3, .28],
                [0, .31, .29],
                [.13, .23, .21],
                [.19, .06, .06]
            ], {
                seg: 6,
                crease: 34,
                power: 2.4
            }), p.paint(Qt.brass, {
                ...ya
            }), p.lathe([
                [-.13, .315, .295],
                [-.07, .32, .3]
            ], {
                seg: 6,
                power: 2.4,
                cap0: !1,
                cap1: !1
            }), p.paint(Qt.cloth, {
                ...$o
            }), p.g(pt(.2, -.1, 0, 0, 90, 14), () => p.extrude([
                [-.2, 0],
                [.2, 0],
                [.16, -.24],
                [0, -.32],
                [-.16, -.24]
            ], .03, .008))
        }), p.paint(Qt.stoneDark, {
            c2: Qt.stone,
            ...As
        }), p.limb([.62, 1.54, 0], [.64, 1.14, 0], .15, .13, {
            seg: 6
        }), p.bone(y > 0 ? r : l).paint(Qt.stone, {
            c2: Qt.stoneLight,
            ...As
        }), p.ball(.64, 1.12, 0, .14, .14, .14, 0, 60), p.limb([.64, 1.12, 0], [.64, .8, 0], .13, .17, {
            seg: 6
        }), p.paint(Qt.iron, {
            ...wa
        }), p.box(.64, .7, .01, .25, .24, .27, .06), p.paint(16777215, Ai(.6)), p.box(.64, .835, 0, .3, .03, .3)
    }), p.bone(c), p.g(pt(-.64, .72, .04), () => {
        p.paint(Qt.wood, {
            mat: K.leather,
            pattern: En.bark,
            patternScale: 8,
            patternAmt: .3
        }), p.tube([
            [0, 0, -.5, .04],
            [0, 0, 1.06, .045]
        ], {
            seg: 6
        }), p.paint(Qt.stoneDark, {
            c2: Qt.stoneLight,
            ...As
        }), p.box(0, 0, 1.24, .46, .4, .44, .07), p.paint(Qt.brass, {
            ...ya
        }), p.box(0, 0, 1.24, .5, .14, .48, .03), p.tube([
            [0, 0, -.52, .06],
            [0, 0, -.44, .06]
        ], {
            seg: 6,
            crease: 30
        }), p.paint(16777215, Ai(.75)), p.sym(() => p.g(pt(.23, 0, 1.24, 0, 0, -90), () => p.crystal(.1, .16, 4, .9, .1)))
    }), p.bakeGrounding(2.2);
    const g = (y, v, _) => {
        const k = v.time * 1.6 + v.seed * 6;
        switch (y.scale(m, v.team === 1 ? .001 : 1), y.scale(x, v.team === 1 ? 1 : .001), y.rot(o, -20, 0, -10), y.rot(l, -100, 0, 0), y.rot(a, 6, 0, 10), y.rot(r, -20, 0, 0), v.anim) {
            case "dead": {
                const S = Pm(v.t * .85);
                y.pos(e, 0, -.14 * S.slump - .46 * S.fall * S.fall, 0), y.rot(e, 10 * S.slump + 30 * S.burst, 0, 8 * S.burst), y.rot(s, 20 * S.burst, 0, -10 * S.burst), Go(y, i, S.burst, S.fall, .2, .6, 1.4, 140, 30), Go(y, a, S.burst, S.fall, .6, 0, 1, 20, 90), Go(y, o, S.burst, S.fall, -.6, .2, 1, 40, -90), y.rot(l, -100 + 90 * S.burst, 0, 0), y.rot(f, -20 * S.burst, 0, 24 * S.burst), y.rot(d, 14 * S.burst, 0, -26 * S.burst), _.glow = Math.max(.02, 1 - S.slump * 1.3);
                break
            }
            case "move": {
                const S = v.stride * kf,
                    b = Math.sin(S);
                y.rot(f, b * 30, 0, 0), y.rot(d, -b * 30, 0, 0), y.pos(e, 0, Math.abs(Math.cos(S)) * .06 - .02, 0), y.rot(e, 7, -b * 6, b * 2), y.rot(s, 2 + Math.cos(S * 2) * 2, b * 8, 0), y.rot(a, 6 - b * 22, 0, 10), y.rot(c, Math.sin(S * 2 - 1) * 4, 0, 0);
                break
            }
            case "attack": {
                const S = Qo(v.p, v.windup),
                    b = Kn(Ct(S, 0, .26)),
                    w = Ct(S, .26, .36),
                    T = Gn(Ct(S, .55, 1)),
                    E = b * (1 - w),
                    A = w * (1 - T),
                    C = Xe(S, .42, .1);
                y.rot(o, -20 - 140 * E - 44 * A + 10 * C, 0, -10 - 10 * E), y.rot(l, -100 + 50 * E + 84 * A, 0, 0), y.rot(a, 6 - 120 * E - 40 * A, 0, 10 - 30 * E - 20 * A), y.rot(r, -20 - 60 * E, 0, 0), y.rot(c, -30 * E + 34 * A, 0, 0), y.rot(s, -14 * E + 24 * A, 14 * E - 10 * A, 0), y.rot(e, -4 * E + 10 * A, 0, 0), y.pos(e, 0, .05 * E - .12 * A, .14 * A), y.rot(f, 8 * E - 20 * A, 0, 0), y.rot(d, -6 * E + 14 * A, 0, 0), _.glow = 1 + .3 * E + .8 * Xe(S, .36, .16);
                break
            }
            case "stunned": {
                y.rot(e, 6 + Math.sin(k * 2.6) * 4, 0, Math.cos(k * 2.6) * 6), y.rot(i, 16, Math.sin(k * 2.6) * 20, 0), _.glow = .6;
                break
            }
            case "airborne": {
                y.rot(t, -18 * Math.sin(v.p * Math.PI), 0, 0), y.rot(f, -30, 0, 10), y.rot(d, 16, 0, -10), y.rot(a, -50, 0, 60);
                break
            }
            default:
                y.pos(e, 0, Math.sin(k) * .014, 0), y.rot(s, Math.sin(k) * 1.6, 0, 0), y.rot(i, 0, Math.sin(k * .4) * 9, 0), _.glow = 1 + .15 * Math.sin(k * 2)
        }
        const M = Jo(v.hitT, .18);
        M > 0 && v.anim !== "dead" && (y.add(s, -8 * M, 0, 0), y.add(i, 10 * M, 0, 0))
    };
    return {
        key: "minion:super",
        geometry: p.build(),
        rig: n,
        height: 2.5,
        radius: .9,
        scale: 1,
        stride: 2.4,
        triangles: p.triangleCount,
        deathDur: 1.3,
        outline: 1.3,
        attach: {
            chest: {
                joint: s,
                x: 0,
                y: .15,
                z: 0
            },
            head: {
                joint: i,
                x: 0,
                y: .2,
                z: 0
            },
            weapon: {
                joint: c,
                x: 0,
                y: 0,
                z: 1.3
            },
            muzzle: {
                joint: c,
                x: 0,
                y: 0,
                z: 1.3
            },
            handL: {
                joint: r,
                x: 0,
                y: -.4,
                z: 0
            },
            handR: {
                joint: l,
                x: 0,
                y: -.4,
                z: 0
            }
        },
        blend: (y, v) => v === "attack" ? .08 : .15,
        animate: g
    }
}
const tO = Math.PI * 2,
    eO = Math.PI / 180,
    kw = 9072208,
    yd = 5521455,
    Sw = 13482128,
    Tw = 15919832,
    nO = 6968898,
    sO = 9074266,
    Ew = 6265418,
    Aw = 10276698,
    iO = 14182458,
    Rw = 16773320,
    aO = 16767088,
    oO = 15260864,
    rO = (n, t) => {
        const e = Math.sin(n * 127.1 + t * 311.7) * 43758.5453;
        return e - Math.floor(e)
    };

function lO() {
    const n = Lm({
            pelvis: [.62, -.6],
            chest: [.6, .42],
            neck: [],
            head: [.64, .84],
            tail: [
                [.6, -1.06]
            ],
            front: [
                [.4, .56, .46],
                [.52, .32, .34],
                [.54, .08, .58]
            ],
            hind: [
                [.44, .56, -.6],
                [.56, .34, -.44],
                [.56, .08, -.72]
            ],
            bendFront: -1,
            bendHind: 1
        }),
        t = n.rig,
        e = t.add("shell", n.pelvis, 0, .9, -.1),
        s = t.add("flora", e, 0, 1.1, -.15),
        i = new Ls;
    i.crease = 60;
    const a = {
            mat: K.fur,
            pattern: En.fur,
            patternScale: 9,
            patternAmt: .45,
            grain: .08
        },
        o = (x, p, g, y, v, _) => Qn(0, -.8, _);
    n.legs.forEach(x => {
        const p = x.side,
            g = Di(t, [x.upper, x.lower, x.foot], .5);
        i.bind(g).paint(yd, {
            c2: 3812386,
            by: (_, k) => Qn(.5, .1, k),
            ...a
        }), x.front ? i.tube([
            [p * .4, .62, .46, .17, .2],
            [p * .5, .34, .36, .14, .15],
            [p * .54, .13, .54, .14, .16]
        ], {
            seg: 7,
            cap0: !1
        }) : i.tube([
            [p * .42, .64, -.6, .19, .25],
            [p * .55, .36, -.46, .15, .17],
            [p * .56, .13, -.68, .13, .15]
        ], {
            seg: 7,
            cap0: !1
        }), i.bone(x.foot).paint(3812386, {
            ...a
        });
        const y = x.front ? .19 : .15;
        i.ball(x.rx, .08, x.rz + .06, y, .09, x.front ? .22 : .19, 1);
        const v = x.front ? 4 : 3;
        for (let _ = 0; _ < v; _++) {
            const k = _ / (v - 1) - .5;
            i.paint(oO, {
                c2: 16775400,
                gloss: .6,
                mat: K.leather
            }), i.g(pt(x.rx + k * y * 1.5, .07, x.rz + .22 - Math.abs(k) * .06, 78, k * 26 * p, 0), () => i.crystal(x.front ? .036 : .026, x.front ? .24 : .13, 4, .8, .1))
        }
    });
    const r = [
            [0, .56, -1.08, .12, .12],
            [0, .6, -.88, .5, .4],
            [0, .62, -.42, .64, .47],
            [0, .6, .16, .56, .43],
            [0, .6, .6, .42, .37],
            [0, .63, .86, .31, .3]
        ],
        l = x => {
            let p = 0;
            for (; p < r.length - 2 && r[p + 1][2] < x;) p++;
            const g = Math.min(1, Math.max(0, (x - r[p][2]) / (r[p + 1][2] - r[p][2])));
            return [bt(r[p][1], r[p + 1][1], g), bt(r[p][3], r[p + 1][3], g), bt(r[p][4], r[p + 1][4], g)]
        },
        c = Di(t, [n.pelvis, n.chest], 1.2);
    i.bind(c).paint(kw, {
        c2: Sw,
        by: o,
        ...a
    }), i.tube(r, {
        seg: 10,
        up: [1, 0, 0]
    }), i.bone(n.tail[0]).paint(yd, {
        c2: Tw,
        ...a
    }), i.tube([
        [0, .58, -1.02, .11, .1],
        [0, .56, -1.22, .09, .08],
        [0, .6, -1.4, .02, .02]
    ], {
        seg: 6,
        up: [1, 0, 0]
    }), i.bone(e);
    for (let x = 0; x < 5; x++) {
        const p = .5 - x * .3,
            g = p - .4,
            y = (v, _, k, M) => (S, b) => {
                const w = bt(p, g, b),
                    [T, E, A] = l(w),
                    C = bt(v, _, S) * eO,
                    R = bt(k, M, b) + .025 * Math.sin(S * Math.PI),
                    I = 1 - .05 * (rO(Math.round(S * 6) + x * 7, 3) > .5 ? 1 : 0) * b;
                return [Math.cos(C) * (E + R) * I, T + Math.sin(C) * (A + R), w]
            };
        i.paint(x % 2 ? nO : sO, {
            c2: yd,
            by: (v, _, k, M) => M * M * .6,
            mat: K.rock,
            pattern: En.bark,
            patternScale: 7,
            patternAmt: .6,
            grain: .1
        }), i.sheet(6, 2, y(168, 12, .035, .13), !0, 50), i.paint(Ew, {
            c2: Aw,
            by: (v, _, k, M, S, b) => Qn(.6, 1, b),
            mat: K.cloth,
            grain: .12
        }), i.sheet(4, 2, y(128, 52, .055, .15), !1, 50)
    }
    i.bone(s);
    const f = (x, p, g, y, v) => {
        const [_, , k] = l(p), M = _ + k + .08, S = Math.cos(g), b = Math.sin(g), w = [];
        for (let T = 0; T <= 3; T++) {
            const E = T / 3,
                A = E * y,
                C = v * Math.sin(E * 2.2) * y;
            w.push([x + b * A, M + C, p + S * A, .15 * Math.sin(Math.min(1, E * 1.3 + .25) * Math.PI) + .01, .014])
        }
        i.paint(Ew, {
            c2: Aw,
            mat: K.cloth,
            pattern: En.vein,
            patternScale: 10,
            patternAmt: .4
        }), i.tube(w, {
            seg: 4,
            up: [S, 0, -b],
            cap0: !1
        })
    };
    f(.22, .2, .9, .5, .55), f(-.24, .24, -1, .46, .6), f(.36, -.3, 1.5, .54, .5), f(-.38, -.36, -1.7, .5, .52), f(.2, -.78, 2.6, .5, .5), f(-.16, -.8, -2.7, .46, .55);
    const d = (x, p, g, y, v) => {
        const [_, , k] = l(p), M = _ + k + .06;
        i.g(pt(x, M, p, v, 0, v * .6), () => {
            i.paint(Rw, {
                c2: 14207136,
                mat: K.cloth
            }), i.tube([
                [0, 0, 0, g * .3],
                [.01, y * .6, 0, g * .22],
                [0, y, 0, g * .26]
            ], {
                seg: 6
            }), i.paint(iO, {
                c2: 15764042,
                gloss: .35,
                mat: K.leather
            }), i.lathe([
                [y - g * .12, g * .96],
                [y, g],
                [y + g * .34, g * .74],
                [y + g * .56, g * .36],
                [y + g * .62, .01]
            ], {
                seg: 9,
                crease: 70
            }), i.paint(Rw, {
                glow: .12,
                mat: K.cloth,
                line: 0
            });
            for (let S = 0; S < 5; S++) {
                const b = S * 1.26 + .4,
                    w = g * (S === 0 ? 0 : .6);
                i.ball(Math.cos(b) * w, y + g * (S === 0 ? .6 : .36), Math.sin(b) * w, g * .17, g * .07, g * .17, 0)
            }
        })
    };
    d(.1, -.34, .3, .3, 6), d(-.24, .06, .17, .2, -10);
    const h = (x, p, g, y, v, _) => Qn(.19, .07, Math.abs(x)) * Qn(-.1, .5, _);
    i.bone(n.head).paint(yd, {
        c2: Tw,
        by: h,
        ...a
    }), i.tube([
        [0, .63, .74, .3, .29],
        [0, .65, .98, .31, .27],
        [0, .62, 1.2, .22, .19],
        [0, .58, 1.38, .14, .12],
        [0, .56, 1.48, .08, .07]
    ], {
        seg: 12,
        up: [1, 0, 0]
    }), i.paint(Sw, {
        ...a
    }), i.tube([
        [0, .5, .86, .24, .1],
        [0, .49, 1.18, .16, .08],
        [0, .5, 1.4, .08, .05]
    ], {
        seg: 6,
        up: [1, 0, 0]
    }), i.paint(1840658, {
        gloss: .6,
        mat: K.leather
    }), i.ball(0, .585, 1.5, .07, .055, .05, 1), i.sym(() => {
        i.paint(yd, {
            c2: kw,
            ...a
        }), i.ball(.26, .9, .86, .09, .09, .05, 0), i.paint(aO, {
            glow: .5,
            mat: K.crystal
        }), i.ball(.2, .72, 1.14, .04, .045, .03, 0)
    }), i.bakeGrounding(1.2, .72, .9);
    const u = 1.9,
        m = (x, p, g) => {
            const y = p.time * 1.3 + p.seed * 7,
                v = Math.sin(y * 2.2),
                _ = (p.mode & 2) !== 0;
            let k = !0;
            switch (x.pos(n.pelvis, 0, v * .012, 0), x.rot(s, v * 2.5, 0, Math.sin(y * 1.7) * 2.5), x.rot(n.tail[0], 0, Math.sin(y * 3.1) * 16, 0), p.anim) {
                case "dead": {
                    const S = p.t,
                        b = Gn(Ct(S, .02, .45)),
                        w = p.seed > .5 ? 1 : -1;
                    x.rot(n.root, 0, 0, w * 172 * b), x.pos(n.root, w * .3 * b, 1.24 * b + .25 * Math.sin(b * Math.PI), 0);
                    const T = (Xe(S, .62, .1) + Xe(S, .86, .1)) * (1 - Ct(S, 1, 1.1));
                    n.legs.forEach((E, A) => Ds(n, x, A, E.rx, E.ry + .16 * b - .14 * T * (A % 2 ? 1 : .6), E.rz + (E.front ? .14 : -.14) * T, 30 * b)), k = !1, x.rot(n.head, -16 * b, 0, w * 12 * b), x.scale(s, 1 - .5 * Ct(S, .7, 1.3)), g.glow = 1 - Ct(S, .5, 1);
                    break
                }
                case "move": {
                    const S = p.stride * tO;
                    x.rot(n.head, Math.sin(S * 2) * 4 + 4, 0, 0), Im(n, x, p.stride, {
                        style: "trot",
                        stride: u,
                        lift: .16,
                        bob: .03,
                        pitch: 2,
                        sway: 5,
                        roll: 3,
                        curl: 20
                    }), x.add(s, 0, 0, Math.sin(S * 2) * 4), k = !1;
                    break
                }
                case "attack": {
                    const S = Qo(p.p, p.windup),
                        b = Kn(Ct(S, 0, .27)),
                        w = Ct(S, .27, .36),
                        T = Gn(Ct(S, .5, 1)),
                        E = b * (1 - w),
                        A = w * (1 - T);
                    if (p.mode & 1) {
                        x.move(n.pelvis, 0, -.06 * A, .24 * A), x.add(n.pelvis, 8 * A, 0, 0), V1(n, x, E, 50, .16), x.add(n.head, 26 * E, 0, 0);
                        for (let C = 0; C < 2; C++) {
                            const R = n.legs[C];
                            Ds(n, x, C, R.rx + R.side * .08 * E, R.ry + .95 * E, R.rz - .1 * E + .2 * A, 40 * E)
                        }
                        _a(n, x, 0, 0, 12)
                    } else {
                        x.move(n.pelvis, 0, .08 * E - .05 * A, -.24 * E + .5 * A), x.add(n.pelvis, -10 * E + 8 * A, 0, 0), x.add(n.head, -14 * E + 12 * A, 0, 0), _a(n, x, 0, 0, 12);
                        for (let C = 0; C < 2; C++) {
                            const R = n.legs[C],
                                I = C === p.variant % 2 ? 1 : .8;
                            Ds(n, x, C, R.rx - R.side * .12 * A, R.ry + .42 * E * I + .14 * A * (1 - A), R.rz - .1 * E + .62 * A, 30 * E - 16 * A)
                        }
                    }
                    k = !1;
                    break
                }
                case "stunned": {
                    x.rot(n.head, 14, Math.sin(y * 4) * 20, Math.cos(y * 4) * 10), x.add(n.pelvis, 0, 0, Math.sin(y * 2) * 4);
                    break
                }
                case "airborne": {
                    x.rot(n.root, -18 * Math.sin(p.p * Math.PI), 0, 14), n.legs.forEach((S, b) => Ds(n, x, b, S.rx + S.side * .1, S.ry + .12, S.rz + (S.front ? .16 : -.16), 30)), k = !1;
                    break
                }
                default:
                    if (p.spawnT >= 0) {
                        const S = p.spawnT / 1,
                            b = Kn(Ct(S, 0, .25)),
                            w = Gn(Ct(S, .45, .9));
                        x.pos(n.root, 0, -1.25 + .5 * b + .75 * w, -.4 * (1 - w)), x.rot(n.root, -34 * (1 - w), 0, 0), x.rot(n.head, 20 * (1 - w), Math.sin(S * 22) * 24 * b * (1 - w), 0)
                    } else if (_) {
                        x.rot(e, -8, 0, 0), x.move(n.pelvis, 0, -.03, -.04), x.rot(n.head, 8, 0, 0);
                        const S = y * .8 % 1,
                            b = Xe(S, .3, .14) + Xe(S, .58, .14),
                            w = n.legs[0];
                        _a(n, x, 0, 0, 14), Ds(n, x, 0, w.rx, w.ry + .12 * b, w.rz + .1 - .2 * b, 20 * b), k = !1
                    } else {
                        const S = y / 5 % 1,
                            b = Gn(Ct(S, .6, .68)) * (1 - Gn(Ct(S, .86, .95)));
                        x.rot(n.head, 6 + Math.sin(y * 5) * 2 + 10 * b, Math.sin(y * .5) * 14 * (1 - b), Math.sin(y * 16) * 12 * b), x.add(n.chest, 4 * b, 0, 0)
                    }
            }
            const M = Jo(p.hitT);
            M > 0 && p.anim !== "dead" && (x.add(n.head, 16 * M, 0, (p.seed > .5 ? 1 : -1) * 10 * M), x.move(n.pelvis, 0, -.05 * M, -.05 * M), x.add(e, -6 * M, 0, 0)), k && _a(n, x)
        };
    return {
        key: "monster:mossback",
        geometry: i.build(),
        rig: t,
        height: 1.6,
        radius: 1,
        scale: 1,
        stride: u,
        triangles: i.triangleCount,
        deathDur: 1.4,
        spawnDur: 1,
        outline: 1.4,
        attach: {
            chest: {
                joint: n.chest,
                x: 0,
                y: .1,
                z: 0
            },
            head: {
                joint: n.head,
                x: 0,
                y: .1,
                z: .3
            },
            muzzle: {
                joint: n.head,
                x: 0,
                y: -.05,
                z: .66
            },
            weapon: {
                joint: n.legs[1].foot,
                x: 0,
                y: 0,
                z: .25
            },
            tail: {
                joint: n.tail[0],
                x: 0,
                y: 0,
                z: -.3
            }
        },
        blend: (x, p) => p === "attack" ? .08 : .16,
        animate: m
    }
}
const Cw = Math.PI * 2,
    Ca = 2898052,
    Lw = 5136568,
    o0 = 1712210,
    Iw = 8361676,
    Pw = 12110058,
    g2 = 3811978,
    _c = 9067775,
    Dw = 4186320,
    Tp = 10514687,
    wc = 14731519,
    vd = 13617384,
    bd = 6970010,
    Ep = 15789311,
    cO = 8384736,
    zw = 5909146,
    Nw = yn.breathWarn / (yn.breathWarn + yn.breathTime);

function x2(n, t) {
    const e = [],
        s = n.length,
        i = a => n[Math.max(0, Math.min(s - 1, a))];
    for (let a = 0; a < s - 1; a++) {
        const o = i(a - 1),
            r = i(a),
            l = i(a + 1),
            c = i(a + 2),
            f = a === s - 2 ? t + 1 : t;
        for (let d = 0; d < f; d++) {
            const h = d / t,
                u = h * h,
                m = u * h,
                x = [0, 0, 0, 0, 0];
            for (let p = 0; p < 5; p++) x[p] = .5 * (2 * r[p] + (-o[p] + l[p]) * h + (2 * o[p] - 5 * r[p] + 4 * l[p] - c[p]) * u + (-o[p] + 3 * r[p] - 3 * l[p] + c[p]) * m);
            e.push({
                p: [x[0], x[1], x[2]],
                t: [0, 0, 1],
                d: [0, 1, 0],
                rx: x[3],
                ry: x[4]
            })
        }
    }
    for (let a = 0; a < e.length; a++) {
        const o = e[Math.max(0, a - 1)].p,
            r = e[Math.min(e.length - 1, a + 1)].p,
            l = r[0] - o[0],
            c = r[1] - o[1],
            f = r[2] - o[2],
            d = Math.hypot(l, c, f) || 1;
        e[a].t = [l / d, c / d, f / d];
        const h = Math.hypot(f, c) || 1;
        e[a].d = [0, f / h, -c / h]
    }
    return e
}

function fO() {
    const n = Lm({
            pelvis: [1.75, -1.3],
            chest: [2.05, .9],
            neck: [
                [2.42, 1.55],
                [3.02, 2.24],
                [3.68, 2.06],
                [4.14, 2.22]
            ],
            head: [4.32, 2.58],
            jaw: [4.14, 2.63],
            tail: [
                [1.6, -2.1],
                [1.36, -2.9],
                [1.12, -3.7],
                [.92, -4.5],
                [.76, -5.25],
                [.66, -5.95]
            ],
            front: [
                [.85, 1.9, .95],
                [1.22, 1.05, .62],
                [1.28, .2, 1.15]
            ],
            hind: [
                [.8, 1.7, -1.35],
                [1.22, .95, -.92],
                [1.22, .2, -1.6]
            ],
            bendFront: -1,
            bendHind: 1
        }),
        t = n.rig,
        e = pt(0, 4.32, 2.58, 12, 0, 0, 1.1),
        s = (H, st, tt) => new dt(H, st, tt).applyMatrix4(e),
        i = (H, st, tt, it, D) => {
            const Q = s(tt, it, D);
            return t.add(H, st, Q.x, Q.y, Q.z)
        },
        a = i("crest", n.head, 0, .37, .4),
        o = i("vent", n.head, 0, -.13, 1),
        r = [1, -1].map(H => i(`frill${H}`, n.head, H * .36, .06, -.08)),
        l = [1, -1].map(H => {
            const st = [
                    [H * .15, -.26, 1.1],
                    [H * .22, -.6, 1.04],
                    [H * .27, -.9, .82]
                ],
                tt = [];
            st.forEach(($, ut) => tt.push(i(`whisker${H}_${ut}`, ut === 0 ? n.jaw : tt[ut - 1], $[0], $[1], $[2])));
            const it = s(H * .3, -1.06, .46),
                D = st[st.length - 1],
                Q = s(D[0], D[1], D[2]);
            return t.chain({
                joints: tt,
                tip: [it.x - Q.x, it.y - Q.y, it.z - Q.z],
                stiffness: 7,
                drag: .9,
                gravity: 9,
                maxAngle: 60,
                wind: 1.5
            }), {
                js: tt,
                tip: [it.x, it.y, it.z]
            }
        }),
        c = [.55, 2.7, .6],
        f = [1.7, 3.25, .05],
        d = [2.6, 3.5, 1],
        h = [
            [4.15, 3.4, 1.25],
            [4.3, 3.1, -.9],
            [3.2, 2.9, -2.5]
        ],
        u = [.62, 2.3, -1.9],
        m = [1, -1].map(H => {
            const st = t.add(`wingA${H}`, n.chest, H * c[0], c[1], c[2]),
                tt = t.add(`wingB${H}`, st, H * f[0], f[1], f[2]),
                it = t.add(`wingH${H}`, tt, H * d[0], d[1], d[2]),
                D = [0, 1, 2].map(Q => t.add(`wingF${Q}_${H}`, it, H * d[0], d[1], d[2]));
            return {
                a: st,
                f: tt,
                h: it,
                fingers: D
            }
        }),
        x = (H, st) => new dt(st[0] - H[0], st[1] - H[1], st[2] - H[2]).normalize(),
        p = (H, st) => {
            const tt = st.clone().addScaledVector(H, -st.dot(H)).normalize(),
                it = new dt().crossVectors(H, tt);
            return new Ri().setFromRotationMatrix(new Ke().makeBasis(H, tt, it))
        },
        g = new Ri().setFromUnitVectors(x(c, f), new dt(.2, .5, -.84).normalize()),
        y = new Ri().setFromUnitVectors(x(f, d), new dt(.26, -.26, .93).normalize()),
        v = [x(d, h[0]), x(d, h[1]), x(d, h[2])],
        _ = new dt().crossVectors(v[0], v[2]).normalize(),
        k = p(new dt(.02, -.3, -.95).normalize(), new dt(.8, .6, 0)).multiply(p(v[2], _).invert()),
        S = [g, g.clone().invert().multiply(y), y.clone().invert().multiply(k), new Ri().setFromAxisAngle(_, v[0].angleTo(v[2]) - .56), new Ri().setFromAxisAngle(_, v[1].angleTo(v[2]) - .26), new Ri].map(H => {
            const st = Math.min(1, Math.max(-1, H.w)),
                tt = 2 * Math.acos(st),
                it = Math.sqrt(Math.max(1e-9, 1 - st * st));
            return [H.x / it, H.y / it, H.z / it, tt]
        }),
        b = new Ls;
    b.crease = 62;
    const w = {
            mat: K.leather,
            gloss: .35,
            pattern: En.scale,
            patternScale: 4.5,
            patternAmt: .6,
            grain: .07
        },
        T = {
            mat: K.leather,
            gloss: .5
        },
        E = (H, st, tt, it, D, Q, $) => {
            const ut = H.length,
                N = (kt, V, U, ht, lt, O, Y) => Qn(.2, .9, -(lt * D[0] + O * D[1] + Y * D[2]));
            b.bind(st).paint(Ca, {
                c2: o0,
                by: N,
                ...w
            }), b.tube(H.map(kt => [kt.p[0], kt.p[1], kt.p[2], kt.rx, kt.ry]), {
                seg: it,
                up: [1, 0, 0],
                cap0: Q,
                cap1: $,
                crease: 62
            });
            const J = [],
                Z = [],
                ot = [],
                j = [];
            for (let kt = 0; kt < ut; kt++) {
                const V = H[kt],
                    U = kt / (ut - 1) * tt,
                    ht = U - Math.floor(U);
                J.push([V.p[0], V.p[1], V.p[2], V.rx, V.ry]), Z.push(.03 + .085 * ht), ot.push(ht), j.push(V);
                const lt = (kt + 1) / (ut - 1) * tt;
                if (kt < ut - 1 && Math.floor(lt) > Math.floor(U)) {
                    const O = H[kt + 1],
                        Y = .93;
                    J.push([bt(V.p[0], O.p[0], Y), bt(V.p[1], O.p[1], Y), bt(V.p[2], O.p[2], Y), bt(V.rx, O.rx, Y), bt(V.ry, O.ry, Y)]), Z.push(.03 + .085), ot.push(1), j.push(V)
                }
            }
            const at = J.length;
            b.bind(st).paint(Iw, {
                c2: Pw,
                by: (kt, V, U, ht) => Math.pow(ot[Math.min(at - 1, Math.round(ht * (at - 1)))], 3),
                ...T
            }), b.sheet(6, at - 1, (kt, V) => {
                const U = Math.min(at - 1, Math.round(V * (at - 1))),
                    ht = j[U],
                    lt = J[U],
                    O = (160 - 140 * kt) * Math.PI / 180,
                    gt = kt < .01 || kt > .99 ? .985 : 1.04 + Z[U],
                    ft = Math.cos(O) * lt[3] * gt,
                    _t = Math.sin(O) * lt[4] * gt;
                return [lt[0] + ft, lt[1] - ht.d[1] * _t, lt[2] - ht.d[2] * _t]
            }, !1, 46)
        },
        A = (H, st, tt, it) => {
            const D = [H.p[0] + H.d[0] * H.ry * .9, H.p[1] + H.d[1] * H.ry * .9, H.p[2] + H.d[2] * H.ry * .9],
                Q = new Ke().makeBasis(new dt(H.t[0], H.t[1], H.t[2]), new dt(H.d[0], H.d[1], H.d[2]), new dt(1, 0, 0));
            Q.setPosition(D[0], D[1], D[2]), b.bind(it).paint(Tp, {
                c2: wc,
                glow: .14,
                glow2: .55,
                gloss: .8,
                mat: K.crystal,
                line: 1
            }), b.g(Q, () => b.extrude([
                [tt * .5, -.06],
                [tt * .12, st * .55],
                [-tt * .42, st],
                [-tt * .3, st * .42],
                [-tt * .55, -.06]
            ], .07, .03))
        },
        C = (H, st, tt, it, D) => {
            const Q = Math.cos(st),
                $ = Math.sin(st),
                ut = new dt(Q, H.d[1] * $, H.d[2] * $).normalize(),
                N = [Q * H.rx * .99, H.p[1] + H.d[1] * $ * H.ry * .99, H.p[2] + H.d[2] * $ * H.ry * .99],
                J = new dt(-H.t[0], -H.t[1], -H.t[2]),
                Z = new dt().crossVectors(J, ut).normalize(),
                ot = new Ke().makeBasis(Z, J, ut);
            ot.setPosition(N[0], N[1], N[2]), b.bind(D).paint(fh(Ca, Lw, .55), {
                c2: Ca,
                gloss: .6,
                mat: K.leather
            }), b.g(ot, () => b.g(pt(0, 0, 0, -6, 0, 0), () => b.extrude([
                [0, -it * .35],
                [tt * .5, 0],
                [tt * .3, it * .5],
                [0, it * .68],
                [-tt * .3, it * .5],
                [-tt * .5, 0]
            ], .045, 0)))
        };
    n.legs.forEach(H => {
        const st = H.side,
            tt = Di(t, [H.upper, H.lower, H.foot], .5);
        b.bind(tt).paint(Ca, {
            c2: o0,
            by: (it, D) => Qn(1.2, .2, D),
            ...w
        }), H.front ? b.tube([
            [st * .78, 2.1, .98, .42, .56],
            [st * 1, 1.6, .84, .38, .46],
            [st * 1.2, 1.08, .64, .29, .33],
            [st * 1.25, .62, .84, .25, .27],
            [st * 1.28, .28, 1.1, .27, .32]
        ], {
            seg: 9,
            cap0: !1
        }) : b.tube([
            [st * .7, 1.95, -1.4, .46, .66],
            [st * 1, 1.45, -1.16, .42, .56],
            [st * 1.22, .98, -.94, .3, .36],
            [st * 1.22, .58, -1.3, .25, .28],
            [st * 1.22, .28, -1.56, .27, .32]
        ], {
            seg: 9,
            cap0: !1
        }), b.bone(H.upper).paint(Tp, {
            c2: wc,
            glow: .15,
            glow2: .6,
            gloss: .8,
            mat: K.crystal,
            line: 1
        }), b.g(pt(H.front ? st * 1.22 : st * 1.3, H.front ? 1.16 : 1.06, H.front ? .4 : -.72, H.front ? -50 : 40, 0, st * -24), () => b.crystal(.08, .5, 4, .75, .1)), b.bone(H.foot).paint(o0, {
            c2: Ca,
            ...w
        }), b.ball(H.rx, .2, H.rz + .08, .32, .2, .36, 1);
        for (let it = -1; it <= 1; it++) {
            const D = it * 24 * st;
            b.g(pt(H.rx + it * .17, .16, H.rz + .28, 0, D, 0), () => {
                b.paint(o0, {
                    c2: Ca,
                    ...w
                }), b.tube([
                    [0, .02, 0, .12, .11],
                    [0, .03, .26, .1, .09],
                    [0, -.02, .4, .07, .06]
                ], {
                    seg: 6,
                    up: [1, 0, 0]
                }), b.paint(Ep, {
                    c2: 16777215,
                    gloss: .8,
                    mat: K.leather
                }), b.tube([
                    [0, .02, .36, .06, .06],
                    [0, 0, .52, .04, .045],
                    [0, -.1, .64, .004, .004]
                ], {
                    seg: 5,
                    up: [1, 0, 0]
                })
            })
        }
    });
    const R = Di(t, [n.pelvis, n.chest], 1.2),
        I = x2([
            [0, 1.52, -2.25, .5, .48],
            [0, 1.68, -1.75, .8, .72],
            [0, 1.74, -1.25, .94, .86],
            [0, 1.7, -.45, .9, .82],
            [0, 1.8, .35, 1.02, .95],
            [0, 2.02, .98, .98, .98],
            [0, 2.26, 1.42, .78, .8]
        ], 3);
    E(I, R, 7, 14, [0, -1, 0], !1, !1);
    const P = [n.chest, ...n.neck, n.head],
        F = Di(t, P, .9),
        L = x2([
            [0, 2.16, 1.24, .8, .82],
            [0, 2.44, 1.6, .6, .64],
            [0, 3.02, 2.26, .43, .46],
            [0, 3.68, 2.06, .36, .38],
            [0, 4.14, 2.24, .32, .34],
            [0, 4.34, 2.52, .3, .31]
        ], 4);
    E(L, F, 10, 12, [0, -.5, .86], !1, !1);
    const B = [n.pelvis, ...n.tail],
        q = Di(t, B, .9, [0, .6, -7]),
        et = x2([
            [0, .62, -6.6, .07, .08],
            [0, .66, -5.95, .15, .17],
            [0, .76, -5.25, .22, .24],
            [0, .92, -4.5, .3, .32],
            [0, 1.12, -3.7, .4, .42],
            [0, 1.36, -2.9, .52, .52],
            [0, 1.56, -2.2, .62, .6]
        ], 3);
    E(et, q, 9, 10, [0, -1, 0], !0, !1), b.bind(q).paint(_c, {
        c2: wc,
        glow: .12,
        glow2: .5,
        gloss: .6,
        mat: K.crystal,
        line: 1,
        by: (H, st, tt) => Math.max(Qn(-6.1, -7.3, tt), Qn(.9, 1.5, st), Qn(.4, 0, st))
    }), b.g(pt(0, .66, -6.35, 0, -90, 0), () => b.extrude([
        [-.75, 0],
        [-.3, .42],
        [.25, .78],
        [.95, .6],
        [1.1, .05],
        [.9, -.5],
        [.25, -.62],
        [-.3, -.36]
    ], .07, .03)), b.paint(o0, {
        c2: _c,
        gloss: .5,
        mat: K.leather
    }), b.limb([0, .64, -6], [0, .68, -7.3], .075, .02, {
        seg: 5
    });
    const ct = (H, st, tt, it) => {
        st.forEach((D, Q) => {
            const $ = H[D];
            A($, it(Q / Math.max(1, st.length - 1)), .5 + $.ry * .5, tt)
        })
    };
    ct(L, [3, 6, 9, 12, 15, 18], F, H => bt(.7, .36, H)), ct(I, [15, 11, 7, 3], R, H => bt(.86, .6, H)), ct(et, [16, 13, 10, 7, 4], q, H => bt(.56, .24, H));
    for (const H of [1, -1]) {
        const st = tt => H > 0 ? tt : Math.PI - tt;
        for (let tt = 0; tt < 3; tt++) {
            for (let it = 0; it < 3; it++) C(I[13 + it + tt % 2], st(.62 + tt * .3 + it % 2 * .1), .42, .52, R);
            for (let it = 0; it < 3; it++) C(I[2 + it * 2 + tt % 2], st(.56 + tt * .32 + it % 2 * .1), .4, .5, R)
        }
        for (let tt = 0; tt < 4; tt++) C(et[17 - tt * 2], st(.6 + tt % 2 * .4), .3 - tt * .03, .42, q)
    }
    b.g(e, () => {
        b.bone(n.head).paint(Ca, {
            c2: Lw,
            by: (H, st, tt, it) => it * it,
            ...w
        }), b.tube([
            [0, .02, -.26, .3, .28],
            [0, .08, .16, .41, .31],
            [0, .06, .52, .38, .27],
            [0, .01, .92, .28, .2],
            [0, -.02, 1.24, .22, .155],
            [0, -.05, 1.44, .13, .09]
        ], {
            seg: 12,
            up: [1, 0, 0],
            shape: H => 1 - .42 * Qn(.2, .9, Math.sin(H))
        }), b.paint(bd, {
            c2: vd,
            gloss: .7,
            mat: K.leather
        });
        for (let H = 0; H < 3; H++) b.g(pt(0, .17 - H * .045, .78 + H * .2, -30, 0, 0), () => b.crystal(.045, .2 - H * .03, 4, .8, .1));
        b.paint(zw, {
            c2: 9067736,
            glow: .1,
            glow2: .3,
            mat: K.cloth,
            line: 0
        }), b.tube([
            [0, -.07, .1, .26, .03],
            [0, -.075, .9, .18, .03],
            [0, -.07, 1.3, .07, .02]
        ], {
            seg: 4,
            up: [1, 0, 0]
        }), b.sym(H => {
            b.paint(o0, {
                c2: Ca,
                gloss: .6,
                mat: K.leather
            }), b.g(pt(.3, .27, .36, 8, 14, -18), () => b.extrude([
                [-.16, -.02],
                [0, .07],
                [.12, .03],
                [.1, -.05],
                [-.14, -.07]
            ], .52, .03)), b.paint(cO, {
                glow: .95,
                mat: K.crystal
            }), b.g(pt(.375, .15, .4, 0, 72, 12), () => b.extrude([
                [-.12, 0],
                [-.02, .05],
                [.12, .02],
                [.02, -.045]
            ], .05, 0)), b.paint(659492, {
                mat: K.crystal,
                line: 0
            }), b.g(pt(.4, .152, .4, 0, 72, 12), () => b.box(0, 0, 0, .03, .085, .02));
            const st = (D, Q, $, ut, N) => {
                const J = fh(bd, vd, ut),
                    Z = fh(bd, vd, N);
                b.paint(J, {
                    c2: N >= 1 ? wc : Z,
                    glow: 0,
                    glow2: N >= 1 ? .5 : 0,
                    gloss: .75,
                    mat: K.leather,
                    line: 1
                }), b.tube(D.map((ot, j) => [ot[0], ot[1], ot[2], bt(Q, $, j / (D.length - 1))]), {
                    seg: 6,
                    crease: 30
                })
            };
            st([
                [.21, .24, -.06],
                [.36, .36, -.48],
                [.45, .4, -.9],
                [.5, .5, -1.2]
            ], .125, .07, 0, .6), st([
                [.5, .5, -1.2],
                [.52, .7, -1.44],
                [.5, .98, -1.56]
            ], .07, .006, .6, 1), st([
                [.5, .5, -1.2],
                [.6, .46, -1.48],
                [.73, .38, -1.72]
            ], .062, .006, .6, 1), st([
                [.36, -.06, .06],
                [.58, -.12, -.3],
                [.72, -.04, -.66]
            ], .085, .006, .2, 1), b.paint(Ep, {
                gloss: .7,
                mat: K.leather,
                line: 0
            });
            for (let D = 0; D < 5; D++) {
                const Q = .5 + D * .19,
                    $ = bt(.3, .12, D / 4);
                b.g(pt($, -.1, Q, 180, 0, 8), () => b.crystal(.035, D === 4 ? .24 : .13, 4, .9, .05))
            }
            b.bone(r[H > 0 ? 0 : 1]);
            const tt = [.36, .06, -.08],
                it = [
                    [.62, .46, -.5],
                    [.86, .12, -.64],
                    [.7, -.24, -.5]
                ];
            b.paint(o0, {
                c2: _c,
                gloss: .5,
                mat: K.leather
            });
            for (const D of it) b.limb(tt, D, .05, .012, {
                seg: 4
            });
            b.paint(g2, {
                c2: Dw,
                glow: .03,
                glow2: .4,
                mat: K.cloth,
                pattern: En.vein,
                patternScale: 8,
                patternAmt: .5,
                by: (D, Q, $, ut) => Math.pow(ut, 4)
            });
            for (let D = 0; D < 2; D++) b.sheet(1, 3, (Q, $) => {
                const ut = [bt(it[D][0], it[D + 1][0], Q), bt(it[D][1], it[D + 1][1], Q), bt(it[D][2], it[D + 1][2], Q)],
                    N = 1 - .2 * Math.sin(Q * Math.PI) * $;
                return [bt(tt[0], ut[0], $ * N), bt(tt[1], ut[1], $ * N), bt(tt[2], ut[2], $ * N)]
            });
            b.bone(n.head)
        }), b.paint(bd, {
            c2: vd,
            gloss: .7,
            mat: K.leather
        }), b.g(pt(0, .33, .4, -14, 0, 0), () => b.torus(.15, .035, .05, 8, 4, {
            crease: 30
        })), b.bone(a).paint(Tp, {
            c2: wc,
            glow: .4,
            glow2: .7,
            gloss: 1,
            mat: K.crystal,
            line: 0
        }), b.ball(0, .37, .4, .12, .12, .12, 1), b.bone(o).paint(15400959, {
            c2: 11832575,
            glow: 1,
            mat: K.crystal,
            line: 0
        }), b.ball(0, -.13, 1, .2, .17, .24, 1), b.bone(n.jaw).paint(Ca, {
            c2: Iw,
            by: (H, st, tt, it, D, Q) => Qn(-.1, -.8, Q),
            ...w
        }), b.tube([
            [0, -.17, -.1, .3, .12],
            [0, -.22, .45, .32, .12],
            [0, -.215, .92, .23, .095],
            [0, -.185, 1.24, .15, .07],
            [0, -.165, 1.38, .08, .05]
        ], {
            seg: 10,
            up: [1, 0, 0],
            shape: H => 1 - .4 * Qn(-.2, -.9, Math.sin(H))
        }), b.paint(zw, {
            c2: 9067736,
            glow: .1,
            glow2: .3,
            mat: K.cloth,
            line: 0
        }), b.tube([
            [0, -.165, .1, .24, .03],
            [0, -.165, .9, .16, .03],
            [0, -.15, 1.26, .07, .02]
        ], {
            seg: 4,
            up: [1, 0, 0]
        }), b.sym(() => {
            b.paint(Ep, {
                gloss: .7,
                mat: K.leather,
                line: 0
            });
            for (let H = 0; H < 4; H++) {
                const st = .58 + H * .2,
                    tt = bt(.26, .1, H / 3);
                b.g(pt(tt + .02, -.15, st, 0, 0, -8), () => b.crystal(.03, H === 3 ? .17 : .09, 4, .9, .05))
            }
            b.paint(bd, {
                c2: vd,
                gloss: .7,
                mat: K.leather
            }), b.g(pt(.26, -.25, .02, 140, 0, 24), () => b.crystal(.06, .34, 4, .8, .1))
        })
    }), l.forEach((H, st) => {
        const tt = st === 0 ? 1 : -1,
            it = [
                [tt * .15, -.26, 1.1],
                [tt * .22, -.6, 1.04],
                [tt * .27, -.9, .82],
                [tt * .3, -1.06, .46]
            ];
        b.bind(Di(t, H.js, .9, H.tip)).paint(Pw, {
            c2: Dw,
            glow: 0,
            glow2: .6,
            mat: K.leather,
            line: 1
        }), b.tube(it.map((D, Q) => {
            const $ = s(D[0], D[1], D[2]);
            return [$.x, $.y, $.z, bt(.034, .006, Q / 3)]
        }), {
            seg: 4
        })
    }), m.forEach((H, st) => {
        const tt = st === 0 ? 1 : -1,
            it = j => [j[0] * tt, j[1], j[2]],
            D = it(c),
            Q = it(f),
            $ = it(d),
            ut = h.map(it),
            N = it(u);
        b.bone(H.a).paint(Ca, {
            c2: o0,
            ...w
        }), b.limb(D, Q, .17, .11, {
            seg: 6,
            bulge: .2
        }), b.bone(H.f), b.limb(Q, $, .11, .08, {
            seg: 6,
            bulge: .12
        }), b.paint(Tp, {
            c2: wc,
            glow: .15,
            glow2: .6,
            gloss: .8,
            mat: K.crystal,
            line: 1
        }), b.limb(Q, [Q[0] + tt * .1, Q[1] + .3, Q[2] - .5], .08, .008, {
            seg: 4
        }), b.bone(H.h).paint(Ep, {
            c2: 16777215,
            gloss: .8,
            mat: K.leather
        }), b.limb($, [$[0] + tt * .12, $[1] + .12, $[2] + .5], .09, .006, {
            seg: 5
        }), b.paint(Ca, {
            ...w
        }), b.ball($[0], $[1], $[2], .11, .11, .11, 1), H.fingers.forEach((j, at) => {
            b.bone(j).paint(Ca, {
                c2: _c,
                gloss: .5,
                mat: K.leather
            }), b.limb($, ut[at], .06, .014, {
                seg: 5
            })
        });
        const J = 3.9,
            Z = (j, at, Rt) => {
                b.bind((kt, V, U, ht) => [j, at, 1 - ht]), b.paint(g2, {
                    c2: _c,
                    glow: .03,
                    glow2: .34,
                    mat: K.cloth,
                    pattern: En.vein,
                    patternScale: 3,
                    patternAmt: .6,
                    by: (kt, V, U) => Qn(.25, 1, Math.hypot(kt - $[0], V - $[1], U - $[2]) / J)
                }), b.sheet(5, 4, (kt, V) => Rt(kt, V))
            },
            ot = (j, at, Rt) => (kt, V) => {
                const U = [bt(j[0], at[0], V), bt(j[1], at[1], V), bt(j[2], at[2], V)],
                    ht = kt * (1 - (.17 * Math.sin(Math.PI * V) + .035 * Math.sin(Math.PI * V * 3)) * kt * kt);
                return [bt($[0], U[0], ht), bt($[1], U[1], ht) - Rt * Math.sin(Math.PI * V) * kt, bt($[2], U[2], ht)]
            };
        Z(H.fingers[0], H.fingers[1], ot(ut[0], ut[1], .14)), Z(H.fingers[1], H.fingers[2], ot(ut[1], ut[2], .16)), Z(H.fingers[2], n.chest, (j, at) => {
            const Rt = [bt($[0], ut[2][0], j), bt($[1], ut[2][1], j), bt($[2], ut[2][2], j)],
                kt = [bt(D[0], N[0], j), bt(D[1] - .12, N[1], j), bt(D[2] - .2, N[2], j)],
                V = 1 - .14 * Math.sin(Math.PI * at) * j * j;
            return [bt(Rt[0], kt[0], at), bt(Rt[1], kt[1], at) - .18 * Math.sin(Math.PI * at) * (.4 + .6 * j), bt(Rt[2], kt[2], at) * V + (1 - V) * .2]
        }), b.bind(j => [H.f, H.a, Qn(.9, 2.3, Math.abs(j))]), b.paint(g2, {
            c2: _c,
            glow: .02,
            glow2: .2,
            mat: K.cloth,
            pattern: En.vein,
            patternScale: 3,
            patternAmt: .6
        }), b.sheet(3, 2, (j, at) => {
            const Rt = [bt(D[0], $[0], j), bt(D[1], $[1], j) + .04, bt(D[2] + .05, $[2], j) - .2 * Math.sin(Math.PI * j)],
                kt = j < .5 ? [bt(D[0], Q[0], j * 2), bt(D[1], Q[1], j * 2), bt(D[2], Q[2], j * 2)] : [bt(Q[0], $[0], j * 2 - 1), bt(Q[1], $[1], j * 2 - 1), bt(Q[2], $[2], j * 2 - 1)];
            return [bt(Rt[0], kt[0], at), bt(Rt[1], kt[1], at), bt(Rt[2], kt[2], at)]
        })
    }), b.bakeGrounding(4.4, .72, .9);
    const rt = 4.2,
        mt = [8, 18, 30, 38, 40, 34],
        nt = (H, st, tt) => {
            const it = st.time + st.seed * 7,
                D = Math.sin(it * Cw / 3.2),
                Q = (st.mode & 2) !== 0,
                $ = st.hp < .5;
            let ut = 0,
                N = 0,
                J = 0,
                Z = 1,
                ot = 6,
                j = 4 + D * 2,
                at = .1 + .05 * D,
                Rt = 1 + .12 * D + (Q ? .35 : 0) + ($ ? .25 * Math.sin(it * 9) : 0),
                kt = 0,
                V = !0;
            const U = (O, Y, gt, ft, _t, Dt = 0) => {
                H.add(n.neck[0], O, Dt * .3, 0), H.add(n.neck[1], Y, Dt * .3, 0), H.add(n.neck[2], gt, Dt * .25, 0), H.add(n.neck[3], ft, Dt * .15, 0), H.add(n.head, _t, 0, 0)
            };
            switch (H.pos(n.pelvis, 0, -.12 + D * .03, 0), H.rot(n.chest, D * 1, 0, 0), H.rot(n.neck[0], D * 1.5, Math.sin(it * .45) * 7, 0), H.rot(n.neck[1], -D * 1.5, Math.sin(it * .45 + .7) * 8, 0), H.rot(n.neck[2], 0, Math.sin(it * .45 + 1.4) * 7, 0), H.rot(n.neck[3], D, Math.sin(it * .45 + 2.1) * 5, 0), H.rot(n.head, Math.sin(it * .8) * 3, Math.sin(it * .45 + 2.6) * 5, 0), H.rot(a, 0, it * 30, 0), st.anim) {
                case "dead": {
                    const O = st.t,
                        Y = Kn(Ct(O, 0, .3)) * (1 - Ct(O, .6, .9)),
                        gt = wf(Ct(O, .6, 1.5)),
                        ft = wf(Ct(O, 1.3, 1.95)),
                        _t = st.seed > .5 ? 1 : -1;
                    ut = .96 * Y + .3 * gt * (1 - Y), N = 26 * Y - 46 * gt, j = 4 + 40 * Y + 14 * ft, at = Y, U(-16 * Y + 30 * ft, -18 * Y + 36 * ft, -6 * Y + 30 * ft, -24 * Y + 16 * ft, -26 * Y - 10 * ft, 0), H.add(n.head, 0, 0, _t * -40 * ft), H.move(n.pelvis, 0, .1 * Y - .3 * gt, 0), H.rot(n.root, 0, 0, _t * (78 * gt + 3 * Xe(O, 1.62, .15))), H.pos(n.root, _t * .9 * gt, .72 * gt, 0), n.legs.forEach((Ot, Jt) => Ds(n, H, Jt, Ot.rx + Ot.side * .1 * gt, Ot.ry - .1 * gt, Ot.rz + (Ot.front ? -.3 : .3) * gt, 30 * gt)), V = !1, Z = 1 - .5 * gt, ot = 6 * (1 - gt);
                    const Dt = Ct(O, .58, .72);
                    H.scale(a, (1 + .8 * Xe(O, .6, .08)) * (1 - Dt));
                    const zt = Ct(O, 2, 3.1);
                    for (let Ot = 0; Ot < 6; Ot++) H.scale(n.tail[5 - Ot], 1 - .999 * Ct(zt, Ot * .07, Ot * .07 + .3));
                    tt.tint = .6 * Ct(O, 1.8, 2.8), tt.tintColor = 11571455, Rt = (1 + 1.2 * Xe(O, .62, .14)) * (1 - .85 * Ct(O, .8, 1.6)) + .9 * zt;
                    break
                }
                case "move": {
                    const O = st.stride * Cw;
                    U(14, 8, -6, -10, -4, Math.sin(O) * 6), Z = .12, ot = 16, Im(n, H, st.stride, {
                        style: "walk",
                        stride: rt,
                        lift: .4,
                        bob: .05,
                        pitch: 1.5,
                        sway: 4,
                        roll: 2.5,
                        curl: 20
                    }), V = !1;
                    break
                }
                case "attack": {
                    const O = Qo(st.p, st.windup),
                        Y = Kn(Ct(O, 0, .27)),
                        gt = Ct(O, .27, .36),
                        ft = Gn(Ct(O, .5, 1)),
                        _t = Y * (1 - gt),
                        Dt = gt * (1 - ft);
                    if (st.mode & 1) {
                        const zt = 34 * _t - 128 * Dt;
                        H.rot(n.root, 0, zt, 0), H.move(n.pelvis, 0, -.1 * (_t + Dt), 0), Z = 1 - .9 * Math.max(_t, Dt);
                        for (let Jt = 0; Jt < 6; Jt++) H.add(n.tail[Jt], 0, 16 * _t - 22 * Dt * (1 - Jt * .1), 0);
                        U(10 * Dt, 6 * Dt, 0, 0, 0, 40 * Dt - 20 * _t), ut = .45 * Dt, N = 10 * Dt, ot = 0;
                        const Ot = Math.max(_t, Dt);
                        n.legs.forEach((Jt, ue) => Ds(n, H, ue, Jt.rx, Jt.ry + .28 * Ot * Math.max(0, Math.sin(O * 40 + ue * 1.6)), Jt.rz, 0)), V = !1, Rt += .3 * _t + .8 * Xe(O, .38, .16)
                    } else U(-22 * _t + 34 * Dt, -26 * _t + 40 * Dt, 22 * _t + 16 * Dt, 20 * _t - 30 * Dt, 12 * _t - 22 * Dt, 0), H.move(n.pelvis, 0, .08 * _t - .14 * Dt, -.3 * _t + .55 * Dt), H.add(n.pelvis, -4 * _t + 6 * Dt, 0, 0), j = 4 + 34 * _t + 30 * gt * (1 - Ct(O, .36, .41)), at = _t + .4 * Dt, ut = .3 * _t + .14 * Dt, N = 14 * _t - 6 * Dt, Rt += .3 * _t + .8 * Xe(O, .36, .14);
                    break
                }
                case "cast_s1": {
                    const O = Ct(st.p, 0, Nw),
                        Y = Kn(Math.min(1, O * 1.6)),
                        gt = Ct(st.p, Nw, 1),
                        ft = Kn(Ct(gt, 0, .18)),
                        _t = Y * (1 - ft),
                        Dt = ft * bt(11, -11, Gn(gt));
                    U(-20 * _t + 14 * ft, -24 * _t + 20 * ft, -8 * _t + 8 * ft, 26 * _t - 20 * ft, 18 * _t - 12 * ft, Dt * 2.4), H.move(n.pelvis, 0, -.16 * Y + .06 * ft, .12 * _t - .32 * ft * (1 - .4 * gt)), H.add(n.pelvis, -5 * _t + 4 * ft, 0, 0), ut = Y, N = 28 * _t - 8 * ft + 4 * Math.sin(gt * 30) * ft, J = -24 * ft * (1 - gt * .5), j = 4 + 14 * O * (1 - ft) + 40 * ft, at = Y, Z = 1 - .75 * Y, kt = O * O * (1 - ft) + .55 * ft * (1 - Ct(gt, .85, 1)), Rt += .3 * O + .6 * O * O + .5 * ft;
                    break
                }
                case "stunned": {
                    U(26, 30, 16, 6, 10, Math.sin(it * 2.4) * 16), H.add(n.head, 0, 0, Math.sin(it * 2.4 + 1) * 14), N = -14, ut = .12, j = 14, Rt *= .7;
                    break
                }
                default:
                    if (st.spawnT >= 0) {
                        const O = st.spawnT,
                            Y = Kn(Ct(O, .9, 1.4)),
                            gt = Gn(Ct(O, 1.3, 1.9)),
                            ft = Kn(Ct(O, 1.6, 1.95)) * (1 - Gn(Ct(O, 2.15, 2.4)));
                        H.pos(n.root, 0, -4.6 + 2.4 * Y + 2.2 * gt, 0), H.add(n.pelvis, -22 * Y * (1 - gt), 0, 0), U(-10 * (1 - gt) - 12 * ft, -12 * (1 - gt) - 16 * ft, -8 * ft, -16 * ft, -14 * (1 - Y) - 22 * ft, 0), ut = ft, N = 24 * ft, j = 4 + 40 * ft, at = ft, Z = .3 + .7 * Gn(Ct(O, 1.9, 2.4)), Rt += .4 * Y * (1 - gt) + .7 * ft
                    } else if (Q) ut = .6, N = 8 + 3 * Math.sin(it * 3), H.move(n.pelvis, 0, -.12, 0), U(10, 12, 0, -6, 4, 0), j = 10 + 4 * Math.sin(it * 5), at = .8, Z = .7;
                    else {
                        const O = it / 10.5 % 1,
                            Y = Gn(Ct(O, .7, .76)) * (1 - Gn(Ct(O, .9, .97)));
                        U(-8 * Y, -10 * Y, -4 * Y, -12 * Y, -14 * Y, 0), ut = .45 * Y + .012 * (1 + Math.sin(it * 7)), N = 10 * Y, j = 4 + D * 2 + 26 * Y, at = .1 + .7 * Y, Rt += .5 * Y;
                        const gt = Xe(it / 4 % 1, .5, .07);
                        H.add(n.tail[4], -22 * gt, 0, 0), H.add(n.tail[5], -30 * gt, 0, 0)
                    }
            }
            const ht = Jo(st.hitT);
            if (ht > 0 && st.anim !== "dead") {
                const O = st.seed > .5 ? 1 : -1;
                H.add(n.neck[2], 4 * ht, O * 14 * ht, 0), H.add(n.head, 6 * ht, O * 12 * ht, O * 16 * ht), N += 9 * ht, ut += .06 * ht
            }
            for (let O = 0; O < 6; O++) H.add(n.tail[O], Math.sin(it * .9 - O * .6) * 2, mt[O] * Z + Math.sin(it * .8 - O * .7) * ot * (.4 + O * .2), 0);
            const lt = 1 - Math.min(1, Math.max(0, ut));
            m.forEach((O, Y) => {
                const gt = Y === 0 ? 1 : -1,
                    ft = [O.a, O.f, O.h, O.fingers[0], O.fingers[1], O.fingers[2]];
                for (let _t = 0; _t < 6; _t++) {
                    const Dt = S[_t],
                        zt = Dt[3] * lt * .5,
                        Ot = Math.sin(zt),
                        Jt = ft[_t] * 4;
                    H.q[Jt] = Dt[0] * Ot, H.q[Jt + 1] = Dt[1] * Ot * gt, H.q[Jt + 2] = Dt[2] * Ot * gt, H.q[Jt + 3] = Math.cos(zt)
                }
                H.pre(O.a, 0, gt * J, gt * N), H.add(O.f, 0, 0, gt * N * .3)
            }), H.rot(n.jaw, j, 0, 0), r.forEach((O, Y) => {
                const gt = Y === 0 ? 1 : -1;
                H.rot(O, 0, gt * (34 - 44 * at), gt * (-8 + 14 * at)), H.scale(O, .8 + .3 * at)
            }), H.scale(o, Math.max(.001, kt)), tt.glow = Math.max(.05, Rt), V && _a(n, H)
        };
    return {
        key: "monster:abyss_drake",
        geometry: b.build(),
        rig: t,
        height: 4.9,
        radius: 2.6,
        scale: 1,
        stride: rt,
        triangles: b.triangleCount,
        deathDur: 3.2,
        spawnDur: 2.4,
        outline: 1.8,
        attach: {
            chest: {
                joint: n.chest,
                x: 0,
                y: .1,
                z: .3
            },
            head: {
                joint: n.head,
                x: 0,
                y: .35,
                z: .3
            },
            muzzle: {
                joint: o,
                x: 0,
                y: 0,
                z: .45
            },
            weapon: {
                joint: o,
                x: 0,
                y: 0,
                z: .45
            },
            vent: {
                joint: o,
                x: 0,
                y: 0,
                z: .3
            },
            crest: {
                joint: a,
                x: 0,
                y: 0,
                z: 0
            },
            tail: {
                joint: n.tail[5],
                x: 0,
                y: 0,
                z: -.8
            },
            wingL: {
                joint: m[0].fingers[0],
                x: h[0][0] - d[0],
                y: h[0][1] - d[1],
                z: h[0][2] - d[2]
            },
            wingR: {
                joint: m[1].fingers[0],
                x: -(h[0][0] - d[0]),
                y: h[0][1] - d[1],
                z: h[0][2] - d[2]
            }
        },
        blend: (H, st) => st === "attack" ? .12 : st === "cast_s1" ? .18 : .3,
        animate: nt
    }
}
const Fw = Math.PI * 2,
    Uw = 2054758,
    y2 = 7334104,
    dO = 16767088,
    hO = 16747098,
    v2 = 15261896,
    Ow = 6969978,
    uO = 13172720,
    Bw = 1714746;

function pO() {
    const n = new Wa,
        t = n.add("root", -1, 0, 0, 0),
        e = n.add("body", t, 0, 1.15, .08),
        s = n.add("abd1", e, 0, 1.12, -.14),
        i = n.add("abd2", s, 0, 1.08, -.38),
        a = n.add("head", e, 0, 1.2, .3),
        o = [1, -1].map(g => n.add(`ant${g}`, a, g * .07, 1.3, .4)),
        r = [1, -1].map(g => n.add(`fw${g}`, e, g * .1, 1.22, .14)),
        l = [1, -1].map(g => n.add(`hw${g}`, e, g * .1, 1.18, -.04)),
        c = [1, -1].map(g => {
            const y = n.add(`tail${g}a`, l[g > 0 ? 0 : 1], g * .6, 1.14, -.84),
                v = n.add(`tail${g}b`, y, g * .66, 1.1, -1.14);
            return n.chain({
                joints: [y, v],
                tip: [g * .04, -.04, -.3],
                stiffness: 9,
                drag: .9,
                gravity: 4,
                maxAngle: 70,
                wind: 2
            }), [y, v]
        }),
        f = new Ls;
    f.crease = 60;
    const d = {
        mat: K.fur,
        pattern: En.fur,
        patternScale: 14,
        patternAmt: .5,
        grain: .06
    };
    f.bone(e).paint(v2, {
        c2: 16775396,
        by: (g, y, v, _, k, M) => Qn(-.2, .8, M),
        ...d
    }), f.ball(0, 1.16, .1, .17, .16, .23, 1), f.paint(16775396, {
        ...d
    }), f.g(pt(0, 1.19, .2, 90, 0, 0), () => f.lathe([
        [0, .15],
        [.07, .23],
        [.1, .11]
    ], {
        seg: 9,
        shape: g => 1 + .14 * Math.sin(g * 9)
    }));
    const h = Di(n, [e, s, i], .8, [0, 1.04, -.62]),
        u = (g, y, v) => Math.sin((v + .02) * 30) > .25 ? 1 : 0;
    f.bind(h).paint(v2, {
        c2: Ow,
        by: u,
        ...d
    }), f.tube([
        [0, 1.14, -.04, .17, .16],
        [0, 1.12, -.12, .165, .16],
        [0, 1.115, -.2, .16, .155],
        [0, 1.105, -.28, .15, .145],
        [0, 1.095, -.36, .135, .13],
        [0, 1.08, -.44, .115, .11],
        [0, 1.065, -.52, .085, .08],
        [0, 1.045, -.62, .02, .02]
    ], {
        seg: 8,
        up: [1, 0, 0],
        cap0: !1
    }), f.bone(e).paint(Ow, {
        mat: K.leather
    }), f.sym(() => {
        for (let g = 0; g < 3; g++) f.tube([
            [.1, 1.04, .2 - g * .12, .02],
            [.17, .92, .26 - g * .13, .014],
            [.13, .84, .3 - g * .1, .004]
        ], {
            seg: 3
        })
    }), f.bone(a).paint(v2, {
        ...d
    }), f.ball(0, 1.2, .34, .12, .115, .12, 1), f.sym(g => {
        f.paint(Bw, {
            c2: 3828362,
            gloss: 1,
            mat: K.crystal
        }), f.ball(.08, 1.215, .4, .048, .052, .045, 1), f.bone(o[g > 0 ? 0 : 1]).paint(uO, {
            c2: 15794168,
            glow: .15,
            glow2: .45,
            mat: K.cloth,
            line: 1
        }), f.tube([
            [.07, 1.3, .4, .012],
            [.16, 1.48, .56, .01],
            [.3, 1.56, .78, .004]
        ], {
            seg: 3
        }), f.sheet(4, 1, (y, v) => {
            const _ = [bt(.08, .3, y), bt(1.32, 1.56, Math.sin(y * 1.4)), bt(.42, .78, y)],
                k = .085 * Math.sin(Math.min(1, y * 1.15) * Math.PI) * (1 + .2 * Math.sin(y * 30));
            return [_[0] + (v - .5) * 2 * k * .8, _[1] + (v - .5) * 2 * k * .2, _[2] - (v - .5) * 2 * k * .5]
        }), f.bone(a)
    });
    const m = () => {
            f.paint(Uw, {
                c2: y2,
                glow: .03,
                glow2: .3,
                mat: K.cloth,
                pattern: En.vein,
                patternScale: 8,
                patternAmt: .6,
                by: (g, y, v, _) => Math.max(_ * _, Qn(.75, 1.3, Math.abs(g)))
            })
        },
        x = (g, y, v, _) => {
            f.paint(hO, {
                glow: .45,
                mat: K.crystal,
                line: 0
            }), f.g(pt(g, y, v), () => f.lathe([
                [-.012, _],
                [.012, _]
            ], {
                seg: 8
            })), f.paint(dO, {
                glow: .8,
                mat: K.crystal,
                line: 0
            }), f.g(pt(g, y, v), () => f.lathe([
                [-.02, _ * .6],
                [.02, _ * .6]
            ], {
                seg: 8
            })), f.paint(Bw, {
                mat: K.crystal,
                line: 0
            }), f.g(pt(g, y, v), () => f.lathe([
                [-.026, _ * .24],
                [.026, _ * .24]
            ], {
                seg: 6
            }))
        };
    f.sym(g => {
        const y = g > 0 ? 0 : 1;
        f.bone(r[y]), m(), f.sheet(5, 3, (v, _) => {
            const k = [bt(.1, 1.36, v), 1.22 + .1 * Math.sin(v * Math.PI) + .05 * v, bt(.2, .7, Math.pow(v, .7))],
                M = [bt(.1, 1.02, v), 1.2 + .03 * v, bt(.02, -.3, v) + .08 * Math.sin(v * Math.PI * 2.5) * v];
            return [bt(k[0], M[0], _), bt(k[1], M[1], _) - .04 * Math.sin(_ * Math.PI), bt(k[2], M[2], _)]
        }), f.paint(Uw, {
            c2: y2,
            mat: K.leather
        }), f.tube([
            [.1, 1.23, .2, .022],
            [.76, 1.33, .54, .016],
            [1.36, 1.275, .7, .005]
        ], {
            seg: 4
        }), x(.84, 1.275, .24, .15), f.bone(l[y]), m(), f.sheet(4, 3, (v, _) => {
            const k = [bt(.1, 1, v), 1.19 + .03 * v, bt(-.02, -.34, v)],
                M = [bt(.08, .6, v), 1.15, bt(-.2, -.86, Math.sin(v * Math.PI / 2))];
            return [bt(k[0], M[0], _) + .08 * Math.sin(_ * Math.PI) * v, bt(k[1], M[1], _) - .03 * Math.sin(_ * Math.PI), bt(k[2], M[2], _)]
        }), x(.6, 1.178, -.42, .11), f.bind(Di(n, c[y], .8, [g * .7, 1.06, -1.44])), f.paint(y2, {
            c2: 15269880,
            glow: .3,
            glow2: .6,
            mat: K.cloth,
            line: 1
        }), f.sheet(1, 4, (v, _) => {
            const k = .06 * (1 - _ * .75) + (_ > .8 ? .05 * (_ - .8) * 5 : 0);
            return [.6 + .1 * _ + (v - .5) * 2 * k, 1.14 - .08 * _, -.84 - .6 * _]
        })
    }), f.bakeGrounding(1.6, .85, 1);
    const p = (g, y, v) => {
        const _ = y.time + y.seed * 6.3,
            k = (y.mode & 2) !== 0;
        let M = k ? 7 : 4,
            S = 1,
            b = 0,
            w = Math.sin(_ * Fw / 1.6) * .12,
            T = 1 + .15 * Math.sin(_ * 3) + (k ? .3 : 0);
        switch (v.tint = .1, v.tintColor = y.seed > .5 ? 10479871 : 13172656, y.anim) {
            case "dead": {
                const I = y.t,
                    P = Gn(Ct(I, .05, .8));
                S = 1 - Ct(I, 0, .25), w *= S, b = -.25 * P, g.pos(t, Math.sin(P * 7) * .3 * (1 - P), -1.05 * P, 0), g.rot(t, 12 * Math.sin(P * 9) * (1 - P), P * 300, 18 * Math.sin(P * 8 + 1) * (1 - P)), g.rot(s, 14 * P, 0, 0), T = Math.max(.03, 1 - Ct(I, .5, 1)), v.tint = .1 + .4 * Ct(I, .6, 1.1), v.tintColor = 8949920;
                break
            }
            case "attack": {
                const I = Qo(y.p, y.windup),
                    P = Kn(Ct(I, 0, .3)),
                    F = Ct(I, .3, .38),
                    L = Gn(Ct(I, .5, 1)),
                    B = P * (1 - F),
                    G = F * (1 - L);
                g.rot(e, -26 * B + 18 * G, 0, 0), g.pos(t, 0, .14 * B, -.2 * B + .26 * G), S = 1 - .85 * Math.max(B, G), b = .75 * B - .5 * G, T += .4 * B + .8 * Xe(I, .36, .14);
                break
            }
            case "move": {
                g.rot(e, 20, 0, 0), M = 5.5;
                break
            }
            case "stunned": {
                g.rot(t, 0, 0, Math.sin(_ * 8) * 12), g.rot(a, 20, Math.sin(_ * 7) * 20, 0), w -= .3, S = .5;
                break
            }
            case "airborne": {
                g.rot(t, -30 * Math.sin(y.p * Math.PI), 0, 20), b = .4;
                break
            }
            default:
                if (y.spawnT >= 0) {
                    const I = y.spawnT / 1,
                        P = 1 - Kn(Ct(I, 0, .9)),
                        F = P * 5.5 + y.seed * 3;
                    g.pos(t, Math.sin(F) * 1.6 * P, 1.9 * P, Math.cos(F) * 1.6 * P - .8 * P), g.rot(t, 0, -F * 180 / Math.PI + 90 * P, -28 * P), M = 7, T += .6 * P
                } else g.rot(e, Math.sin(_ * .9) * 4, Math.sin(_ * .5) * 8, 0), g.rot(a, 0, Math.sin(_ * .7 + 1) * 14, 0)
        }
        const E = Jo(y.hitT, .3);
        E > 0 && y.anim !== "dead" && (g.move(t, 0, .1 * E, -.4 * E), g.add(t, -50 * E, 0, (y.seed > .5 ? 1 : -1) * 40 * E)), g.move(t, 0, w, 0);
        const A = _ * M * Fw,
            C = Math.sin(A) * S,
            R = Math.sin(A - .8) * S;
        for (let I = 0; I < 2; I++) {
            const P = I === 0 ? 1 : -1;
            g.rot(r[I], 0, P * -12 * b, P * (10 + C * 40 + b * 60)), g.rot(l[I], 0, P * 10 * b, P * (4 + R * 32 + b * 50)), g.rot(o[I], Math.sin(_ * 2.3 + I) * 8 - 10 * b, P * Math.sin(_ * 1.7 + I * 2) * 8, 0)
        }
        g.add(e, -C * 3, 0, 0), g.add(s, 6 + Math.sin(_ * 2.1) * 5 + C * 3, 0, 0), g.add(i, 8 + Math.sin(_ * 2.1 - .7) * 6, 0, 0), v.glow = T
    };
    return {
        key: "monster:glimwing",
        geometry: f.build(),
        rig: n,
        height: 1.9,
        radius: 1.05,
        scale: .86,
        stride: 1.5,
        triangles: f.triangleCount,
        deathDur: 1.2,
        spawnDur: 1,
        outline: 1.3,
        attach: {
            chest: {
                joint: e,
                x: 0,
                y: 0,
                z: 0
            },
            head: {
                joint: a,
                x: 0,
                y: .08,
                z: .1
            },
            muzzle: {
                joint: a,
                x: 0,
                y: -.04,
                z: .26
            },
            weapon: {
                joint: a,
                x: 0,
                y: -.04,
                z: .26
            },
            wingL: {
                joint: r[0],
                x: 1.2,
                y: .05,
                z: .5
            },
            wingR: {
                joint: r[1],
                x: -1.2,
                y: .05,
                z: .5
            },
            tail: {
                joint: i,
                x: 0,
                y: -.04,
                z: -.24
            }
        },
        blend: (g, y) => y === "attack" ? .08 : .14,
        animate: p
    }
}
const Ap = Math.PI * 2,
    dr = 8010282,
    b2 = 11035711,
    r0 = 5909026,
    Hw = 11565648,
    Rp = 2759968,
    Cp = 6964282,
    Mc = 16734748,
    _d = 16765562,
    mO = 15745562,
    $w = 16760912,
    Gw = 2759194,
    gO = 16734774,
    xO = 16756800,
    Lp = (n, t) => {
        const e = Math.sin(n * 127.1 + t * 311.7) * 43758.5453;
        return e - Math.floor(e)
    };

function yO() {
    const n = Lm({
            pelvis: [1.3, -1],
            chest: [1.42, .5],
            neck: [
                [1.6, 1.12]
            ],
            head: [1.66, 1.5],
            jaw: [1.52, 1.6],
            tail: [
                [1.42, -1.72]
            ],
            front: [
                [.7, 1.4, .62],
                [.8, .78, .48],
                [.82, .13, .7]
            ],
            hind: [
                [.6, 1.26, -1.05],
                [.68, .7, -.78],
                [.66, .13, -1.1]
            ],
            bendFront: -1,
            bendHind: 1
        }),
        t = n.rig,
        e = t.add("crater", n.chest, 0, 2.02, .1),
        s = t.add("core", e, 0, 2.12, .1),
        i = [0, 1, 2].map(v => t.add(`flame${v}`, e, 0, 2.16, .1)),
        a = [0, 1, 2, 3].map(v => t.add(`mane${v}`, n.chest, 0, 1.75, .95)),
        o = new Ls;
    o.crease = 62;
    const r = {
            mat: K.fur,
            pattern: En.fur,
            patternScale: 5,
            patternAmt: .5,
            grain: .08
        },
        l = (v, _, k, M, S, b) => Qn(.05, -.8, b),
        c = {
            gloss: .85,
            mat: K.rock,
            pattern: En.strata,
            patternScale: 5,
            patternAmt: .35
        };
    n.legs.forEach(v => {
        const _ = v.side,
            k = Di(t, [v.upper, v.lower, v.foot], .5);
        o.bind(k).paint(dr, {
            c2: r0,
            by: (b, w) => Qn(1.1, .2, w),
            ...r
        }), v.front ? o.tube([
            [_ * .66, 1.66, .6, .36, .5],
            [_ * .76, 1.2, .56, .33, .4],
            [_ * .8, .8, .5, .27, .31],
            [_ * .81, .46, .58, .25, .27],
            [_ * .82, .2, .68, .28, .32]
        ], {
            seg: 9,
            cap0: !1
        }) : o.tube([
            [_ * .52, 1.52, -1.08, .38, .56],
            [_ * .64, 1.06, -.94, .34, .46],
            [_ * .68, .72, -.82, .25, .3],
            [_ * .67, .42, -.98, .21, .24],
            [_ * .66, .2, -1.08, .24, .28]
        ], {
            seg: 9,
            cap0: !1
        });
        const M = v.rz + (v.front ? .12 : .1),
            S = v.front ? .31 : .26;
        o.bone(v.foot).paint(r0, {
            c2: dr,
            ...r
        }), o.ball(v.rx, .13, M, S, .15, v.front ? .4 : .36, 1);
        for (let b = 0; b < 4; b++) {
            const w = (b - 1.5) * S * .48;
            o.paint(Gw, {
                c2: gO,
                gloss: .9,
                glow: 0,
                glow2: .55,
                mat: K.rock,
                line: 1
            }), o.g(pt(v.rx + w, .12, M + (v.front ? .32 : .28) - Math.abs(b - 1.5) * .04, 76, (b - 1.5) * 9 * _, 0), () => o.crystal(v.front ? .055 : .045, v.front ? .3 : .22, 4, .75, .1))
        }
        if (v.front) {
            o.bone(v.lower);
            for (let b = 0; b < 2; b++) o.paint(Rp, {
                c2: Cp,
                ...c
            }), o.g(pt(v.rx + _ * .2, .66 - b * .24, .5 + b * .07, 6 + b * 8, _ * 78, _ * -6), () => o.extrude([
                [-.24, -.16],
                [.24, -.16],
                [.28, .06],
                [.08, .2],
                [-.2, .16]
            ], .1, .035));
            o.paint(Mc, {
                c2: _d,
                glow: .6,
                mat: K.crystal,
                pattern: En.lava,
                patternScale: 6,
                patternAmt: .7
            }), o.g(pt(v.rx + _ * .265, .56, .54, 10, _ * 78, 0), () => o.box(0, 0, 0, .36, .035, .03))
        }
    });
    const f = Di(t, [n.pelvis, n.chest], 1.2),
        d = [
            [0, 1.3, -1.78, .2, .24],
            [0, 1.32, -1.52, .6, .6],
            [0, 1.3, -1, .8, .72],
            [0, 1.26, -.32, .84, .7],
            [0, 1.34, .36, .98, .78],
            [0, 1.42, .92, .72, .64],
            [0, 1.52, 1.26, .5, .48]
        ];
    o.bind(f).paint(dr, {
        c2: Hw,
        by: l,
        ...r
    }), o.tube(d, {
        seg: 12,
        up: [1, 0, 0]
    }), o.paint(r0, {
        c2: dr,
        ...r
    }), o.ball(0, 1.74, .18, .8, .44, .78, 2);
    const h = (v, _, k = 1.02) => {
            let M = 0;
            for (; M < d.length - 2 && d[M + 1][2] < v;) M++;
            const S = Math.min(1, Math.max(0, (v - d[M][2]) / (d[M + 1][2] - d[M][2]))),
                b = bt(d[M][1], d[M + 1][1], S),
                w = bt(d[M][3], d[M + 1][3], S),
                T = bt(d[M][4], d[M + 1][4], S);
            return [Math.cos(_) * w * k, b + Math.sin(_) * T * k, v]
        },
        u = (v, _, k, M, S, b, w) => {
            const T = [];
            for (let E = 0; E <= S; E++) {
                const A = E / S,
                    C = E > 0 && E < S ? (Lp(E, w) - .5) * .22 : 0,
                    R = h(bt(v, k, A) + C, bt(_, M, A) + (E % 2 ? .07 : -.05), 1.015);
                T.push([R[0], R[1], R[2], b * (1 - A * .6), b * .5])
            }
            o.bind(f).paint(_d, {
                c2: Mc,
                glow: .75,
                glow2: .4,
                mat: K.crystal,
                pattern: En.lava,
                patternScale: 6,
                patternAmt: .7
            }), o.tube(T, {
                seg: 4,
                up: [0, 0, 1]
            })
        };
    for (const v of [1, -1]) {
        const _ = k => v > 0 ? k : Math.PI - k;
        u(.5, _(1), .95, _(.35), 4, .05, 1), u(0, _(.95), .1, _(.1), 4, .055, 2), u(-.4, _(1.2), -.95, _(.45), 4, .05, 3), u(-.9, _(1.4), -1.4, _(.9), 3, .04, 4)
    }
    const m = (v, _, k, M, S, b) => {
        o.tube([
            [v[0], v[1], v[2], b, b * .5],
            [v[0] + _ * S * .5, v[1] + k * S * .5 + .03, v[2] + M * S * .5, b * .8, b * .42],
            [v[0] + _ * S, v[1] + k * S, v[2] + M * S, .012, .012]
        ], {
            seg: 4,
            up: [1, 0, 0],
            cap0: !1
        })
    };
    o.bind(f).paint(r0, {
        c2: b2,
        ...r
    });
    for (let v = 0; v < 6; v++) m(h(-.45 - v * .22, Math.PI / 2 + (v % 2 ? .12 : -.12), .97), 0, .5, -.86, .34 - v * .025, .13);
    for (const v of [1, -1]) {
        const _ = k => v > 0 ? k : Math.PI - k;
        m(h(-1.25, _(.75), .97), v * .5, .2, -.84, .3, .12), m(h(-1.5, _(.3), .97), v * .55, -.1, -.83, .28, .11)
    }
    o.bone(n.tail[0]).paint(r0, {
        ...r
    }), o.ball(0, 1.4, -1.8, .16, .14, .14, 1), o.bone(e);
    for (let v = 0; v < 6; v++) {
        const _ = v / 6 * Ap + .26,
            k = .5,
            M = .62 + .2 * Lp(v, 11) + (v === 1 || v === 4 ? .14 : 0);
        o.paint(Rp, {
            c2: Cp,
            ...c
        }), o.g(pt(Math.sin(_) * k, 1.86, .1 + Math.cos(_) * k * .92, 0, _ * 180 / Math.PI, 0), () => o.g(pt(0, 0, 0, 24, 0, (Lp(v, 12) - .5) * 14), () => {
            o.extrude([
                [-.3, 0],
                [.3, 0],
                [.34, M * .5],
                [.14, M],
                [-.06, M * .9],
                [-.32, M * .55]
            ], .16, .05), o.paint(Mc, {
                c2: _d,
                glow: .55,
                mat: K.crystal
            }), o.g(pt(0, M * .34, -.085), () => o.box(0, 0, 0, .3, .05, .03)), o.paint(Rp, {
                c2: Cp,
                ...c
            })
        }))
    }
    o.bone(s).paint(_d, {
        c2: Mc,
        glow: .95,
        glow2: .7,
        mat: K.crystal,
        pattern: En.lava,
        patternScale: 5,
        patternAmt: .8
    }), o.lathe([
        [2.04, .5, .48, 0, .1],
        [2.14, .4, .38, 0, .1],
        [2.2, .2, .2, 0, .1],
        [2.22, .02, .02, 0, .1]
    ], {
        seg: 8,
        cap0: !1
    }), i.forEach((v, _) => {
        o.bone(v).paint(Mc, {
            c2: $w,
            glow: .8,
            glow2: .95,
            mat: K.crystal
        });
        const k = _ / 3 * Ap + .5,
            M = Math.sin(k) * .17,
            S = .1 + Math.cos(k) * .17,
            b = .5 + .16 * (_ % 2);
        o.tube([
            [M, 2.14, S, .13, .13],
            [M * 1.2, 2.14 + b * .4, S + .03, .1, .1],
            [M * .7, 2.14 + b * .75, S - .04, .05, .05],
            [M * .9, 2.14 + b, S, .008, .008]
        ], {
            seg: 5,
            cap0: !1
        })
    });
    const x = Di(t, [n.chest, n.neck[0], n.head], .9);
    o.bind(x).paint(dr, {
        c2: Hw,
        by: l,
        ...r
    }), o.tube([
        [0, 1.48, 1, .62, .58],
        [0, 1.58, 1.26, .5, .48],
        [0, 1.66, 1.5, .44, .42]
    ], {
        seg: 10,
        up: [1, 0, 0],
        cap0: !1
    }), o.bone(n.head).paint(dr, {
        c2: b2,
        by: (v, _, k) => Qn(1.75, 2.2, k),
        ...r
    }), o.tube([
        [0, 1.68, 1.36, .4, .38],
        [0, 1.74, 1.6, .45, .42],
        [0, 1.72, 1.82, .4, .34],
        [0, 1.64, 2.02, .26, .2],
        [0, 1.6, 2.2, .2, .15],
        [0, 1.58, 2.3, .13, .1]
    ], {
        seg: 10,
        up: [1, 0, 0]
    }), o.paint(Gw, {
        gloss: .6,
        mat: K.leather
    }), o.ball(0, 1.62, 2.33, .1, .07, .06, 1), o.paint(Rp, {
        c2: Cp,
        ...c
    }), o.g(pt(0, 2.1, 1.66, 74, 0, 0), () => o.extrude([
        [0, -.3],
        [.2, -.02],
        [.13, .2],
        [-.13, .2],
        [-.2, -.02]
    ], .08, .03)), o.sym(() => {
        o.paint(r0, {
            c2: dr,
            ...r
        }), o.ball(.36, 2.06, 1.5, .15, .15, .08, 1), o.paint(xO, {
            glow: .95,
            mat: K.crystal
        }), o.g(pt(.26, 1.88, 1.93, -10, 36, 22), () => o.extrude([
            [-.09, 0],
            [0, .035],
            [.09, .02],
            [.01, -.03]
        ], .05, 0)), o.paint(r0, {
            ...r
        }), o.g(pt(.27, 1.95, 1.9, -14, 34, 26), () => o.box(0, 0, 0, .24, .05, .08, .02)), o.paint(dr, {
            c2: b2,
            ...r
        }), o.tube([
            [.4, 1.64, 1.62, .1, .05],
            [.52, 1.56, 1.5, .08, .04],
            [.6, 1.46, 1.36, .012, .012]
        ], {
            seg: 4,
            up: [0, 0, 1],
            cap0: !1
        }), o.paint(16050384, {
            gloss: .6,
            mat: K.leather
        }), o.g(pt(.12, 1.52, 2.2, 180, 0, 0), () => o.crystal(.035, .14, 4, .9, .05))
    }), o.bone(n.jaw).paint(r0, {
        c2: dr,
        ...r
    }), o.tube([
        [0, 1.5, 1.56, .34, .14],
        [0, 1.46, 1.92, .24, .1],
        [0, 1.47, 2.22, .14, .07]
    ], {
        seg: 8,
        up: [1, 0, 0]
    }), o.paint(Mc, {
        c2: _d,
        glow: .75,
        mat: K.crystal
    }), o.tube([
        [0, 1.535, 1.66, .24, .03],
        [0, 1.5, 2.12, .11, .03]
    ], {
        seg: 4,
        up: [1, 0, 0]
    }), o.paint(16050384, {
        gloss: .6,
        mat: K.leather
    }), o.sym(() => o.g(pt(.1, 1.5, 2.14), () => o.crystal(.03, .12, 4, .9, .05)));
    const p = 10;
    for (let v = 0; v < p; v++) {
        const _ = bt(-.15, Math.PI + .15, v / (p - 1)),
            k = Math.cos(_),
            M = Math.sin(_),
            S = [k * .56, 1.5 + M * .52, 1.08],
            b = .62 + .3 * M + .14 * Lp(v, 21),
            w = [k * (.56 + b * .62), 1.5 + M * (.52 + b * .7) + .1, 1.08 - b * .62],
            T = [bt(S[0], w[0], .5) + k * .1, bt(S[1], w[1], .5) + .1, bt(S[2], w[2], .5) + .06];
        o.bone(a[v % 4]).paint(mO, {
            c2: $w,
            glow: .14,
            glow2: .42,
            mat: K.fur,
            line: 1
        }), o.tube([
            [S[0], S[1], S[2], .2, .09],
            [T[0], T[1], T[2], .16, .07],
            [w[0], w[1], w[2], .012, .012]
        ], {
            seg: 5,
            up: [-M, k, 0],
            cap0: !1
        })
    }
    o.bakeGrounding(2.6, .72, .9);
    const g = 3.6,
        y = (v, _, k) => {
            const M = _.time + _.seed * 7,
                S = Math.sin(M * 1.9),
                b = (_.mode & 2) !== 0;
            let w = 0,
                T = 1 + .18 * S,
                E = !0;
            switch (v.pos(n.pelvis, 0, S * .02 - .03, 0), v.rot(n.chest, S * 1.2, 0, 0), v.rot(n.neck[0], 10 - S * 1.5, 0, 0), v.rot(n.head, 6, 0, 0), v.rot(n.tail[0], 0, Math.sin(M * 3) * 10, 0), _.anim) {
                case "dead": {
                    const C = _.t,
                        R = Kn(Ct(C, 0, .35)) * (1 - wf(Ct(C, .55, .95))),
                        I = wf(Ct(C, .6, 1.25)),
                        P = Xe(Ct(C, 1.25, 1.6), .3, .3);
                    w = Math.max(R, .4 * I), v.move(n.pelvis, 0, -.62 * I + .05 * P, .5 * I), v.add(n.pelvis, 4 * I, 0, 5 * I), V1(n, v, R, 50, .35), v.add(n.chest, 6 * I, 0, 0), v.add(n.neck[0], 34 * R + 16 * I, 0, 0), v.add(n.head, -30 * R + 6 * I, 0, 12 * I);
                    for (let L = 0; L < 2; L++) {
                        const B = n.legs[L];
                        Ds(n, v, L, B.rx + B.side * .25 * (R + I), B.ry + 2.6 * R, B.rz - .5 * R + .75 * I, 40 * R - 20 * I)
                    }
                    for (let L = 2; L < 4; L++) {
                        const B = n.legs[L];
                        Ds(n, v, L, B.rx + B.side * .2 * I, B.ry, B.rz - .5 * I, 50 * I)
                    }
                    E = !1;
                    const F = Ct(C, .5, 1.1);
                    T = (1 + 1.2 * Xe(C, .3, .3)) * (1 - F), v.scale(s, 1 - .5 * F), i.forEach(L => v.scale(L, Math.max(0, (1 + 1.5 * Xe(C, .3, .28)) * (1 - Ct(C, .45, .8))))), a.forEach(L => v.scale(L, 1 - .75 * Ct(C, .6, 1.3))), v.add(e, 0, 0, 4 * P), k.tint = .55 * Ct(C, .7, 1.5), k.tintColor = 7827578;
                    break
                }
                case "move": {
                    const C = _.stride * Ap;
                    v.add(n.neck[0], 6 + Math.sin(C + 1.4) * 8, 0, 0), v.add(n.head, -Math.sin(C + 1) * 7, 0, 0), Im(n, v, _.stride, {
                        style: "bound",
                        stride: g,
                        lift: .5,
                        bob: .13,
                        pitch: 7,
                        curl: 36
                    }), E = !1, T += .2;
                    break
                }
                case "attack": {
                    const C = Qo(_.p, _.windup),
                        R = Kn(Ct(C, 0, .27)),
                        I = Ct(C, .27, .36),
                        P = Gn(Ct(C, .5, 1));
                    if (_.mode & 1) {
                        const F = R * (1 - I),
                            L = I * (1 - P);
                        v.move(n.pelvis, 0, -.14 * L, .3 * L), v.add(n.pelvis, 8 * L, 0, 0), V1(n, v, F, 56, .4), v.add(n.neck[0], 36 * F + 10 * L, 0, 0), v.add(n.head, -10 * F, 0, 0), w = F + .5 * L;
                        for (let B = 0; B < 2; B++) {
                            const G = n.legs[B];
                            Ds(n, v, B, G.rx + G.side * .2 * F, G.ry + 3.2 * F, G.rz - .55 * F + .3 * L, 30 * F)
                        }
                        _a(n, v, 0, 0, 12), E = !1, T += .4 * F + 1.1 * Xe(C, .37, .16), i.forEach(B => v.scale(B, 1 + 1.6 * Xe(C, .4, .2)))
                    } else {
                        const F = _.variant % 2 === 0 ? -1 : 1,
                            L = F > 0 ? 0 : 1,
                            B = R * (1 - I),
                            G = I * (1 - P);
                        v.move(n.pelvis, 0, .06 * B - .08 * G, -.16 * B + .4 * G), v.add(n.pelvis, -5 * B + 6 * G, 0, 0), v.add(n.chest, 0, F * (16 * B - 24 * G), F * (-6 * B + 8 * G)), v.add(n.neck[0], -8 * B + 10 * G, F * (-10 * B + 16 * G), 0), w = .5 * B + .8 * G;
                        const q = n.legs[L];
                        _a(n, v, 0, 0, 15 & ~(1 << L)), Ds(n, v, L, q.rx + F * (.35 * B - .75 * G), q.ry + 1 * B + .5 * G * (1 - G), q.rz - .25 * B + .95 * G, 30 * B - 20 * G), E = !1, T += .2 * B + .6 * Xe(C, .36, .14)
                    }
                    break
                }
                case "stunned": {
                    v.add(n.neck[0], 22, Math.sin(M * 5) * 14, 0), v.add(n.head, 10, 0, Math.sin(M * 5 + 1) * 16), v.add(n.pelvis, 0, 0, Math.sin(M * 2.5) * 3), T *= .6;
                    break
                }
                case "airborne": {
                    v.rot(n.root, -14 * Math.sin(_.p * Math.PI), 0, 8), n.legs.forEach((C, R) => Ds(n, v, R, C.rx + C.side * .2, C.ry + .3, C.rz + (C.front ? .3 : -.3), 30)), E = !1;
                    break
                }
                default:
                    if (_.spawnT >= 0) {
                        const C = _.spawnT / 1.2,
                            R = Kn(Ct(C, 0, .5)),
                            I = Xe(C, .55, .16),
                            P = Xe(C, .82, .18);
                        v.pos(n.root, Math.sin(C * 70) * .05 * I, -2.3 * (1 - R), 0), v.add(n.pelvis, -10 * (1 - R), 0, Math.sin(C * 60) * 5 * I), v.add(n.neck[0], -26 * P, 0, 0), v.add(n.head, -24 * P, 0, 0), w = P, T = .4 + .6 * R + .8 * P, i.forEach(F => v.scale(F, R * (1 + 1.2 * P)))
                    } else if (b) {
                        const C = M * .3 % 1,
                            R = Xe(C, .5, .12);
                        v.move(n.pelvis, 0, -.08, -.06), v.add(n.pelvis, 4, 0, 0), v.add(n.neck[0], 8 - 30 * R, Math.sin(M * 9) * 1.5, 0), v.add(n.head, -18 * R, 0, 0), w = .25 + .75 * R, T += .2 + .4 * R
                    } else {
                        const C = M / 6.5 % 1,
                            R = Math.floor(M / 6.5) % 2,
                            I = Gn(Ct(C, .6, .68)) * (1 - Gn(Ct(C, .88, .97)));
                        if (v.add(n.neck[0], 0, Math.sin(M * .33) * 9 * (1 - I), 0), v.add(n.head, Math.sin(M * .8) * 2, Math.sin(M * .33 + .6) * 10 * (1 - I), 0), R === 0) v.add(n.neck[0], -18 * I, 0, 0), v.add(n.head, -14 * I, 0, 8 * I), w = I, T += .3 * I;
                        else if (I > 0) {
                            const P = I * Math.max(0, Math.sin(C * Ap * 8)),
                                F = n.legs[0];
                            _a(n, v, 0, 0, 14), Ds(n, v, 0, F.rx, F.ry + .22 * P, F.rz + .3 - .4 * P, 20 * P), E = !1, v.add(n.neck[0], 14 * I, 10 * I, 0)
                        }
                    }
            }
            const A = Jo(_.hitT);
            if (A > 0 && _.anim !== "dead") {
                const C = _.seed > .5 ? 1 : -1;
                v.add(n.neck[0], 10 * A, C * 16 * A, 0), v.add(n.head, 8 * A, 0, C * 14 * A), v.move(n.pelvis, 0, -.06 * A, -.08 * A), T += .6 * A
            }
            v.rot(n.jaw, 4 + 30 * w, 0, 0), i.forEach((C, R) => {
                const I = .85 + .3 * Math.sin(M * 9 + R * 2.1) + .15 * Math.sin(M * 17 + R);
                v.scale(C, v.s[C] * I), v.rot(C, Math.sin(M * 6 + R * 1.7) * 10, M * 40 * (R % 2 ? 1 : -1), Math.cos(M * 5 + R) * 10)
            }), a.forEach((C, R) => {
                v.scale(C, v.s[C] * (1 + .06 * Math.sin(M * 7 + R * 1.6))), v.rot(C, Math.sin(M * 4.3 + R * 1.9) * 4 - (_.anim === "move" ? 8 : 0), 0, Math.sin(M * 5.1 + R * 2.3) * 3)
            }), v.scale(s, v.s[s] * (1 + .06 * S)), k.glow = Math.max(.03, T), E && _a(n, v)
        };
    return {
        key: "monster:ember_golem",
        geometry: o.build(),
        rig: t,
        height: 2.95,
        radius: 1.6,
        scale: 1,
        stride: g,
        triangles: o.triangleCount,
        deathDur: 2.2,
        spawnDur: 1.2,
        outline: 1.6,
        attach: {
            chest: {
                joint: n.chest,
                x: 0,
                y: 0,
                z: .2
            },
            head: {
                joint: n.head,
                x: 0,
                y: .2,
                z: .3
            },
            muzzle: {
                joint: n.head,
                x: 0,
                y: -.12,
                z: .8
            },
            weapon: {
                joint: n.legs[1].foot,
                x: 0,
                y: 0,
                z: .3
            },
            handL: {
                joint: n.legs[0].foot,
                x: 0,
                y: 0,
                z: .3
            },
            handR: {
                joint: n.legs[1].foot,
                x: 0,
                y: 0,
                z: .3
            },
            crest: {
                joint: e,
                x: 0,
                y: .3,
                z: 0
            },
            vent: {
                joint: e,
                x: 0,
                y: .55,
                z: 0
            },
            tail: {
                joint: n.tail[0],
                x: 0,
                y: 0,
                z: -.2
            }
        },
        blend: (v, _) => _ === "attack" ? .1 : .2,
        animate: y
    }
}
const Ip = Math.PI * 2,
    Vw = Math.PI / 180,
    l0 = 4475512,
    kc = 7897272,
    c0 = 2566988,
    vO = 9071178,
    $i = 16764768,
    Ja = 16773304,
    bO = 16774348,
    _O = 16756800,
    wO = 16776160,
    Sc = (n, t) => {
        const e = Math.sin(n * 127.1 + t * 311.7) * 43758.5453;
        return e - Math.floor(e)
    };

function MO() {
    const n = new Wa,
        t = n.add("root", -1, 0, 0, 0),
        e = 4,
        s = n.add("torso", t, 0, e, 0),
        i = n.add("core", s, 0, e, .1),
        a = [0, 1, 2].map(S => n.add(`ring${S}`, s, 0, e, .1)),
        o = n.add("head", s, 0, 5.5, .3),
        r = n.add("halo", s, 0, 5.35, -1),
        l = [1, -1].map(S => n.add(`shoulder${S}`, s, S * 2.05, 5.05, 0)),
        c = [0, 1, 2, 3].map(S => n.add(`plate${S}`, s, (S % 2 ? -1 : 1) * .9, e, S < 2 ? .75 : -.75)),
        f = [1, -1].map(S => n.add(`fist${S}`, t, S * 2.95, 2.9, .9)),
        d = [2.85, 2.4, 1.98, 1.6, 1.24, .9],
        h = [1.1, .9, .72, .56, .42, .28],
        u = d.map((S, b) => n.add(`waist${b}`, t, Math.cos(b * 2.4) * (.34 - b * .05), S, Math.sin(b * 2.4) * (.34 - b * .05))),
        m = new Ls;
    m.crease = 32;
    const x = {
            gloss: .55,
            mat: K.metal,
            pattern: En.meteor,
            patternScale: 3,
            patternAmt: .5,
            grain: .06
        },
        p = {
            gloss: 1,
            mat: K.metal
        },
        g = (S, b, w, T, E, A, C, R) => {
            m.paint($i, {
                c2: Ja,
                glow: .55,
                mat: K.crystal,
                line: 0
            }), m.g(pt(S, b, w, T, E, A), () => m.box(0, 0, 0, C, R, .07))
        },
        y = (S, b = .06) => {
            const w = [];
            for (let T = 0; T < 16; T++) {
                const E = T / 16 * Ip,
                    A = T % 2 === 0 ? S * (T % 4 === 0 ? 1 : .72) : S * .34;
                w.push([Math.cos(E) * A, Math.sin(E) * A])
            }
            m.extrude(w, b, 0)
        };
    u.forEach((S, b) => {
        const w = h[b],
            T = n.bx(S),
            E = n.bz(S);
        m.rough = .04, m.bone(S).paint(b % 2 ? l0 : c0, {
            c2: kc,
            ...x
        }), m.g(pt(T, d[b], E, Sc(b, 1) * 20 - 10, b * 57, Sc(b, 2) * 20 - 10), () => m.lathe([
            [-w * .62, w * .18],
            [-w * .3, w * .78],
            [w * .08, w],
            [w * .36, w * .8],
            [w * .52, w * .3]
        ], {
            seg: 6,
            phase: 15
        })), m.rough = 0, m.paint($i, {
            c2: Ja,
            glow: .5,
            mat: K.crystal,
            line: 0
        }), m.g(pt(T, d[b] + w * .1, E, 0, b * 57, 0), () => m.torus(w * 1, .035, .05, 6, 4, {
            crease: 30,
            phase: 0
        }))
    }), m.bone(u[5]).paint($i, {
        c2: Ja,
        glow: .3,
        glow2: .7,
        ...p,
        mat: K.crystal,
        line: 1
    }), m.g(pt(n.bx(u[5]), .92, n.bz(u[5]), 180, 0, 0), () => m.crystal(.12, .46, 4, .2, .75)), [
        [18, 78],
        [102, 162],
        [-78, -18],
        [-162, -102]
    ].forEach(([S, b], w) => {
        const T = F => bt(.86, 1.62, Math.pow((F - 2.95) / 2, 1.2)),
            A = 2.95 + (w < 2 ? .25 : 0),
            C = 4.95,
            R = (F, L, B) => {
                const G = T(L) - (B ? .34 : 0);
                return [Math.cos(F * Vw) * G, L, Math.sin(F * Vw) * G * .86 + .05]
            };
        m.rough = .03, m.bone(c[w]).paint(l0, {
            c2: kc,
            ...x
        }), m.sheet(4, 4, (F, L) => R(bt(b, S, F), bt(A, C, L), !1), !1, 30), m.paint(c0, {
            c2: vO,
            ...x
        }), m.sheet(3, 3, (F, L) => R(bt(S, b, F), bt(A, C, L), !0), !1, 30), m.paint(c0, {
            c2: l0,
            ...x
        }), m.sheet(1, 4, (F, L) => R(S, bt(A, C, L), F > .5), !0, 30), m.sheet(1, 4, (F, L) => R(b, bt(A, C, L), F < .5), !0, 30), m.sheet(4, 1, (F, L) => R(bt(S, b, F), C, L < .5), !0, 30), m.sheet(4, 1, (F, L) => R(bt(S, b, F), A, L > .5), !0, 30), m.rough = 0;
        const I = (S + b) / 2,
            P = R(I, 4, !1);
        g(P[0] * 1.03, 4, P[2] * 1.03, 0, 90 - I, 0, .09, 1.1), m.paint($i, {
            ...p
        }), m.sheet(4, 1, (F, L) => {
            const B = R(bt(b, S, F), bt(4.72, 4.9, L), !1);
            return [B[0] * 1.035, B[1], B[2] * 1.035]
        }, !1, 30)
    }), m.bone(i).paint(_O, {
        c2: bO,
        glow: .35,
        glow2: .6,
        gloss: 1,
        mat: K.crystal,
        line: 1
    }), m.ball(0, e, .1, .56, .62, .56, 0, 0), m.paint(Ja, {
        glow: .7,
        mat: K.crystal,
        line: 0
    });
    for (let S = 0; S < 6; S++) m.g(pt(0, e, .1, S === 5 ? 180 : 0, S * 90, S < 4 ? 90 : 0), () => m.g(pt(0, .4, 0), () => m.crystal(.12, .5, 4, .8, .1)));
    const _ = [1.5, 1.7, 1.9];
    a.forEach((S, b) => {
        const w = _[b];
        m.bone(S).paint($i, {
            c2: Ja,
            glow: .14,
            ...p,
            line: 1
        }), m.g(pt(0, e, .1), () => {
            m.torus(w, .075, .11, 32, 4, {
                crease: 30,
                phase: 45
            });
            for (let T = 0; T < 16; T++) {
                const E = T / 16 * Ip,
                    A = T % 4 === 0;
                m.paint(A ? Ja : $i, {
                    glow: A ? .7 : .14,
                    ...p,
                    mat: A ? K.crystal : K.metal,
                    line: 0
                }), m.g(pt(Math.cos(E) * (w - .1), 0, Math.sin(E) * (w - .1), 0, -(E * 180) / Math.PI, 0), () => m.box(0, 0, 0, A ? .3 : .14, A ? .16 : .2, A ? .16 : .06))
            }
        })
    }), l.forEach((S, b) => {
        const w = b === 0 ? 1 : -1;
        m.rough = .045, m.bone(S).paint(c0, {
            c2: kc,
            ...x
        }), m.g(pt(w * 2.05, 5.05, 0, 0, 0, w * -9), () => {
            m.lathe([
                [-.62, .3, .34],
                [-.3, .74, .7],
                [.2, .98, .9],
                [.42, .92, .84],
                [.52, .5, .5]
            ], {
                seg: 6,
                phase: 30,
                power: 2.6
            }), m.rough = 0, m.paint($i, {
                ...p
            }), m.lathe([
                [.18, 1, .92],
                [.3, 1, .92],
                [.31, .95, .87]
            ], {
                seg: 6,
                phase: 30,
                power: 2.6,
                cap0: !1,
                cap1: !1
            }), m.paint($i, {
                c2: Ja,
                glow: .2,
                glow2: .6,
                gloss: 1,
                mat: K.crystal,
                line: 1
            }), m.g(pt(w * .1, .42, 0, 0, 0, w * -8), () => m.crystal(.2, 1, 5, .55, .1)), m.g(pt(w * .5, .36, .14, 12, 0, w * -30), () => m.crystal(.14, .66, 5, .55, .1)), m.g(pt(w * .42, .36, -.2, -16, 0, w * -24), () => m.crystal(.13, .58, 5, .55, .1))
        }), g(w * 2, 5, .86, 0, 0, 0, .7, .08), g(w * 2, 4.8, .78, 0, 0, 0, .36, .06)
    }), m.rough = .04, m.bone(s).paint(c0, {
        c2: l0,
        ...x
    }), m.g(pt(0, 5.02, -.3), () => m.lathe([
        [-.34, .5, .36],
        [0, 1.3, .5],
        [.3, 1.26, .46],
        [.42, .6, .3]
    ], {
        seg: 6,
        power: 2.6
    })), m.rough = 0, m.bone(o), m.rough = .02, m.paint(c0, {
        c2: l0,
        ...x
    }), m.lathe([
        [5.3, .24, .26, 0, .16],
        [5.6, .44, .4, 0, .14],
        [6.1, .48, .42, 0, .1],
        [6.32, .3, .3, 0, .06]
    ], {
        seg: 6,
        phase: 90
    }), m.rough = 0, m.paint(l0, {
        c2: kc,
        ...x
    }), m.g(pt(0, 5.86, .5, -6, 0, 0), () => m.extrude([
        [0, -.66],
        [.34, -.36],
        [.48, .2],
        [.34, .52],
        [0, .62],
        [-.34, .52],
        [-.48, .2],
        [-.34, -.36]
    ], .16, .05)), m.paint($i, {
        ...p
    }), m.g(pt(0, 5.86, .56, -6, 0, 0), () => m.extrude([
        [0, -.7],
        [.06, -.6],
        [.06, -.46],
        [0, -.42],
        [-.06, -.46],
        [-.06, -.6]
    ], .08, .01)), m.paint(wO, {
        glow: .95,
        mat: K.crystal,
        line: 0
    }), m.sym(() => m.g(pt(.2, 5.82, .59, -6, 0, 12), () => m.box(0, 0, 0, .24, .06, .06, .015))), m.g(pt(0, 6.12, .585, -6, 0, 0), () => m.extrude([
        [0, .3],
        [.035, .05],
        [.13, 0],
        [.035, -.05],
        [0, -.26],
        [-.035, -.05],
        [-.13, 0],
        [-.035, .05]
    ], .06, 0));
    for (let S = 0; S < 5; S++) {
        const b = Math.PI * (.2 + .15 * S);
        m.paint($i, {
            c2: Ja,
            glow: .18,
            glow2: .6,
            gloss: 1,
            mat: K.crystal,
            line: 1
        }), m.g(pt(Math.cos(b) * .5, 6.06 + Math.sin(b) * .24, 0, -18, 0, 90 - b * 180 / Math.PI), () => m.crystal(.1, .56 + (S === 2 ? .4 : .14 * (S % 2)), 4, .8, .08))
    }
    m.bone(r).paint($i, {
        c2: Ja,
        glow: .3,
        ...p,
        line: 1
    }), m.g(pt(0, 5.35, -1, 90, 0, 0), () => {
        m.torus(1.5, .09, .05, 32, 4, {
            crease: 30
        }), m.torus(1.16, .04, .03, 24, 4, {
            crease: 30
        });
        for (let S = 0; S < 8; S++) {
            const b = S / 8 * Ip;
            m.paint(Ja, {
                c2: $i,
                glow: .7,
                glow2: .3,
                gloss: 1,
                mat: K.crystal,
                line: 1
            }), m.g(pt(Math.cos(b) * 1.5, 0, Math.sin(b) * 1.5, 0, -(b * 180) / Math.PI, 0), () => m.g(pt(.06, 0, 0, 0, 0, -90), () => m.crystal(.1, S % 2 ? .44 : .74, 4, .82, .12))), m.paint($i, {
                glow: .2,
                ...p,
                line: 0
            }), m.g(pt(Math.cos(b) * 1.33, 0, Math.sin(b) * 1.33, 0, -(b * 180) / Math.PI, 0), () => m.box(0, 0, 0, .34, .035, .05))
        }
    }), f.forEach((S, b) => {
        const w = b === 0 ? 1 : -1;
        m.bone(S), m.g(pt(w * 2.95, 2.9, .9), () => {
            m.rough = .045, m.paint(l0, {
                c2: c0,
                ...x
            }), m.lathe([
                [.5, .56, .52],
                [1, .46, .44],
                [1.5, .36, .36],
                [1.72, .16, .18]
            ], {
                seg: 6,
                phase: 15
            }), m.paint(c0, {
                c2: kc,
                ...x
            }), m.box(0, -.08, .06, 1.28, 1.14, 1.32, .26), m.rough = 0, m.paint(l0, {
                c2: kc,
                ...x
            });
            for (const T of [-.4, 0, .4]) m.box(T, -.52, .52, .34, .3, .4, .09);
            m.paint($i, {
                ...p
            }), m.g(pt(0, .52, .04), () => m.torus(.6, .07, .1, 8, 4, {
                crease: 30,
                phase: 22.5
            })), m.g(pt(0, 1.02, 0), () => m.torus(.47, .05, .07, 6, 4, {
                crease: 30
            })), m.paint(Ja, {
                glow: .7,
                mat: K.crystal,
                line: 0
            }), m.g(pt(0, -.02, .73), () => y(.34)), m.g(pt(w * .655, -.04, .06, 0, 90, 0), () => y(.24))
        })
    }), m.bakeGrounding(6.2, .72, .92);
    const k = (S, b, w, T, E, A) => {
            if (w <= 0) return;
            const C = Sc(T, 31) * Ip;
            S.move(b, Math.cos(C) * A * w, -(E - .3) * w, Math.sin(C) * A * w), S.add(b, (Sc(T, 32) * 160 - 80) * w, (Sc(T, 33) * 200 - 100) * w, (Sc(T, 34) * 160 - 80) * w)
        },
        M = (S, b, w) => {
            const T = b.time * .9 + b.seed * 6,
                E = Math.sin(T * 1.2),
                A = (b.mode & 2) !== 0;
            let C = 1;
            const R = A ? 2 : 1;
            let I = 1 + .16 * Math.sin(T * 2) + (A ? .35 : 0),
                P = 1;
            switch (S.pos(s, 0, E * .14, 0), S.rot(s, 3 + E * 1, Math.sin(T * .4) * 4, 0), S.rot(i, T * 30, T * 46, 0), S.scale(i, 1 + .05 * Math.sin(T * 3)), S.rot(o, Math.sin(T * .8) * 3, Math.sin(T * .35) * 9, 0), S.pos(o, 0, Math.sin(T * 1.2 + .6) * .06, 0), l.forEach((G, q) => {
                    S.pos(G, 0, Math.sin(T * 1.2 + 1 + q * 1.4) * .1, 0), S.rot(G, 0, 0, Math.sin(T * .9 + q * 2) * 3)
                }), c.forEach((G, q) => S.pos(G, 0, Math.sin(T * 1.2 + q * 1.1) * .05, 0)), f.forEach((G, q) => {
                    const et = q === 0 ? 1 : -1;
                    S.pos(G, et * Math.sin(T * .8 + q) * .08, Math.sin(T * 1.2 + 2 + q * 1.7) * .16, Math.cos(T * .7 + q) * .08), S.rot(G, -8 + Math.sin(T + q) * 4, et * -10, et * Math.sin(T * .9 + q * 2) * 4)
                }), u.forEach((G, q) => {
                    S.pos(G, Math.sin(T * .9 + q * 1.3) * .07, Math.sin(T * 1.2 - q * .7) * .1, Math.cos(T * .8 + q * 1.1) * .07), S.rot(G, 0, T * (12 + q * 8) * (q % 2 ? -1 : 1), 0)
                }), b.anim) {
                case "dead": {
                    const G = b.t;
                    a.forEach((ct, rt) => {
                        const mt = Kn(Ct(G, rt * .3, rt * .3 + .7)),
                            nt = rt * 2.1 + .6;
                        S.move(ct, Math.cos(nt) * 4.5 * mt, 1.2 * Math.sin(mt * Math.PI) - 2.4 * mt * mt, Math.sin(nt) * 4.5 * mt), S.scale(ct, 1 - Ct(G, rt * .3 + .45, rt * .3 + .8))
                    }), P = 0, C = 1 + 4 * Ct(G, 0, .6);
                    const q = (ct, rt, mt, nt, H) => {
                        const st = wf(Ct(G, nt, nt + .55));
                        k(S, ct, st, rt, mt, H), st >= 1 && S.move(ct, 0, .06 * Xe(G, nt + .62, .08), 0)
                    };
                    f.forEach((ct, rt) => q(ct, 40 + rt, 2.9, 1 + rt * .16, .6)), l.forEach((ct, rt) => q(ct, 50 + rt, 5.05, 1.6 + rt * .2, 1.3)), c.forEach((ct, rt) => q(ct, 60 + rt, 3.4, 1.7 + rt * .14, 1.5)), u.forEach((ct, rt) => q(ct, 70 + rt, d[rt], 1.5 + rt * .1, 1.1)), q(o, 80, 5.6, 2, .9), S.scale(r, 1 - Ct(G, .9, 1.5));
                    const et = Gn(Ct(G, 2.4, 3));
                    S.pos(i, 0, 1.6 * et, 0), S.scale(i, (1 + .25 * Math.sin(G * 40) * Ct(G, .6, 2.4) + .9 * Xe(G, 3.1, .2)) * (1 - Ct(G, 3.15, 3.4))), I = (1 + .5 * Math.sin(G * 34) * Ct(G, .5, 2.4)) * (1 - .6 * Ct(G, 1, 2.4)) + 1.6 * Xe(G, 3.1, .25), w.tint = .4 * Ct(G, 1.6, 2.6), w.tintColor = 6975110;
                    break
                }
                case "move": {
                    S.add(s, 10, 0, 0), f.forEach(G => S.move(G, 0, .1, -.5)), u.forEach((G, q) => S.move(G, 0, 0, -.16 * (q + 1)));
                    break
                }
                case "attack": {
                    const G = Qo(b.p, b.windup),
                        q = Kn(Ct(G, 0, .27)),
                        et = Ct(G, .27, .36),
                        ct = Gn(Ct(G, .55, 1)),
                        rt = q * (1 - et),
                        mt = et * (1 - ct);
                    b.variant % 2 === 0 ? (S.add(s, -4 * rt + 8 * mt, 22 * rt - 26 * mt, 0), S.move(f[1], .9 * rt - 1.5 * mt, 1.2 * rt - .2 * mt, -1.5 * rt + 2.6 * mt), S.add(f[1], -70 * rt - 86 * mt, 0, 0), S.move(f[0], 0, .3 * rt, .2 * rt - .4 * mt), S.add(o, 0, -10 * rt + 8 * mt, 0)) : (S.add(s, -16 * rt + 22 * mt, 0, 0), S.move(s, 0, .25 * rt - .35 * mt, .3 * mt), f.forEach((nt, H) => {
                        const st = H === 0 ? 1 : -1;
                        S.move(nt, -st * 1.5 * (rt + mt), 3.6 * rt - 1.7 * mt, -.6 * rt + 1.5 * mt), S.add(nt, -110 * rt + 24 * mt, 0, 0)
                    }), S.add(o, -18 * rt + 14 * mt, 0, 0)), S.scale(i, 1 + .4 * rt), C = 1 + 3 * rt, I += .25 * rt + .6 * Xe(G, .36, .14);
                    break
                }
                case "stunned": {
                    S.add(s, 10, 0, Math.sin(T * 5) * 5), S.add(o, 14, Math.sin(T * 5) * 18, 20), C = 0, a.forEach((G, q) => S.move(G, (q - 1) * .3, -.2 * q, 0)), I *= .7;
                    break
                }
                default:
                    if (b.spawnT >= 0) {
                        const G = b.spawnT,
                            q = (ct, rt, mt, nt, H) => {
                                const st = 1 - Gn(Ct(G, 1 + nt * .1, 1.9 + nt * .1));
                                k(S, ct, st, rt, mt, H), S.scale(ct, S.s[ct] * Math.min(1, Ct(G, .9, 1.1) + .001))
                            };
                        u.forEach((ct, rt) => q(ct, 70 + rt, d[rt], 5 - rt, 1.6)), c.forEach((ct, rt) => q(ct, 60 + rt, 3.4, 3 + rt, 2.2)), l.forEach((ct, rt) => q(ct, 50 + rt, 5.05, 5 + rt, 2.6)), f.forEach((ct, rt) => q(ct, 40 + rt, 2.9, 6 + rt, 1.2)), q(o, 80, 5.6, 7, 1.4);
                        const et = Kn(Ct(G, .9, 1.5));
                        S.pos(i, 0, -3.4 * (1 - et), 0), S.scale(i, Math.max(.001, et)), P = Kn(Ct(G, 2.2, 2.7)), S.scale(r, Math.max(.001, Kn(Ct(G, 2.4, 2.9)) * (1 + .25 * Xe(G, 2.8, .15)))), C = 1 + 5 * (1 - Ct(G, 2.2, 3)), I = .5 + .8 * Xe(G, 1.2, .4) + .9 * Xe(G, 2.7, .3) + .5 * Ct(G, 2.6, 3)
                    } else A ? (f.forEach((G, q) => {
                        const et = q === 0 ? 1 : -1;
                        S.move(G, -et * .9, 1.3, .7), S.add(G, -50, 0, 0)
                    }), S.add(s, 4, 0, 0)) : f.forEach((G, q) => S.add(G, Math.sin(T * .6 + q * Math.PI) * 14, 0, 0))
            }
            const F = Jo(b.hitT);
            F > 0 && b.anim !== "dead" && (c.forEach((G, q) => S.move(G, (q % 2 ? -1 : 1) * .16 * F, 0, (q < 2 ? 1 : -1) * .16 * F)), l.forEach((G, q) => S.move(G, (q === 0 ? 1 : -1) * .2 * F, .08 * F, 0)), S.add(o, -8 * F, 0, 0), S.scale(i, S.s[i] * (1 + .3 * F)), I += .5 * F);
            const L = [20, 33, -14],
                B = [16, 34, -27];
            a.forEach((G, q) => {
                S.rot(G, 0, b.time * L[q] * C + q * 70, 0), S.add(G, B[q], 0, 0), S.scale(G, S.s[G] * Math.max(.001, P))
            }), S.rot(r, 0, 0, b.time * 24 * R), w.glow = Math.max(.04, I)
        };
    return {
        key: "monster:star_colossus",
        geometry: m.build(),
        rig: n,
        height: 7,
        radius: 3,
        scale: 1,
        stride: 3,
        triangles: m.triangleCount,
        deathDur: 3.6,
        spawnDur: 3,
        outline: 1.8,
        attach: {
            chest: {
                joint: i,
                x: 0,
                y: 0,
                z: .3
            },
            core: {
                joint: i,
                x: 0,
                y: 0,
                z: 0
            },
            head: {
                joint: o,
                x: 0,
                y: .5,
                z: .2
            },
            weapon: {
                joint: f[1],
                x: 0,
                y: -.4,
                z: .5
            },
            handL: {
                joint: f[0],
                x: 0,
                y: -.2,
                z: .4
            },
            handR: {
                joint: f[1],
                x: 0,
                y: -.2,
                z: .4
            },
            muzzle: {
                joint: i,
                x: 0,
                y: 0,
                z: .6
            },
            crest: {
                joint: r,
                x: 0,
                y: 0,
                z: 0
            }
        },
        blend: () => .24,
        animate: M
    }
}
const wd = Math.PI * 2,
    Tc = 3559566,
    kO = 2505324,
    SO = 8363208,
    _2 = 9087188,
    w2 = 15266559,
    Ww = 11125990,
    TO = 3828392,
    Pp = 5816575,
    Dp = 14218495,
    EO = 10479359,
    jw = 1712696,
    AO = 13169919,
    RO = 8377599,
    M2 = (n, t) => {
        const e = Math.sin(n * 127.1 + t * 311.7) * 43758.5453;
        return e - Math.floor(e)
    };

function CO() {
    const n = Lm({
            pelvis: [1.8, -.95],
            chest: [1.8, .45],
            neck: [
                [2.1, .92],
                [2.5, 1.2]
            ],
            head: [2.85, 1.4],
            tail: [
                [1.98, -1.6]
            ],
            front: [
                [.38, 1.6, .6],
                [.38, .92, .68],
                [.38, .13, .6]
            ],
            hind: [
                [.42, 1.65, -1],
                [.42, .95, -1.36],
                [.42, .13, -1.2]
            ],
            bendFront: 1,
            bendHind: -1
        }),
        t = n.rig,
        e = t.add("earL", n.head, .17, 3.04, 1.34),
        s = t.add("earR", n.head, -.17, 3.04, 1.34),
        i = t.add("antlerL", n.head, .13, 3.06, 1.4),
        a = t.add("antlerR", n.head, -.13, 3.06, 1.4),
        o = t.add("crest", n.head, 0, 3.62, 1.12),
        r = new Ls;
    r.crease = 62;
    const l = {
            mat: K.fur,
            pattern: En.fur,
            patternScale: 7,
            patternAmt: .45,
            grain: .07
        },
        c = (b, w, T, E, A, C) => Qn(.1, -.8, C);
    n.legs.forEach(b => {
        const w = b.side,
            T = Di(t, [b.upper, b.lower, b.foot], .45);
        r.bind(T).paint(Tc, {
            c2: SO,
            by: (E, A) => Qn(.95, .3, A),
            ...l
        }), b.front ? r.tube([
            [w * .4, 1.86, .56, .2, .3],
            [w * .41, 1.5, .62, .17, .22],
            [w * .39, 1.16, .68, .115, .13],
            [w * .38, .92, .69, .1, .105],
            [w * .38, .6, .65, .07, .075],
            [w * .38, .3, .61, .066, .07],
            [w * .38, .2, .61, .088, .092]
        ], {
            seg: 7,
            cap0: !1
        }) : r.tube([
            [w * .36, 1.98, -.98, .27, .42],
            [w * .42, 1.6, -1.04, .24, .36],
            [w * .43, 1.25, -1.2, .15, .22],
            [w * .42, .95, -1.35, .1, .115],
            [w * .42, .6, -1.29, .07, .078],
            [w * .42, .3, -1.22, .066, .07],
            [w * .42, .2, -1.21, .088, .092]
        ], {
            seg: 7,
            cap0: !1
        }), r.bone(b.foot).paint(jw, {
            c2: 2897492,
            gloss: .5,
            mat: K.leather
        }), r.lathe([
            [0, .11, .145, b.rx, b.rz + .035],
            [.1, .105, .13, b.rx, b.rz + .025],
            [.21, .085, .09, b.rx, b.rz + .005]
        ], {
            seg: 6,
            crease: 30
        }), r.bone(b.lower).paint(Pp, {
            c2: Dp,
            glow: .12,
            glow2: .5,
            gloss: 1,
            mat: K.crystal,
            line: 1
        });
        for (let E = 0; E < 3; E++) {
            const A = (E - 1) * .9 + Math.PI;
            r.g(pt(b.rx + Math.sin(A) * .06, .32, b.rz + Math.cos(A) * .07, -28 * Math.cos(A), 0, 28 * Math.sin(A)), () => r.crystal(.045, .3 - Math.abs(E - 1) * .07, 4, .7, .12))
        }
    });
    const f = Di(t, [n.pelvis, n.chest], 1.2);
    r.bind(f).paint(Tc, {
        c2: _2,
        by: c,
        ...l
    }), r.tube([
        [0, 1.86, -1.66, .12, .16],
        [0, 1.84, -1.46, .36, .38],
        [0, 1.74, -1, .49, .48],
        [0, 1.72, -.35, .42, .39],
        [0, 1.66, .3, .5, .53],
        [0, 1.78, .72, .42, .47],
        [0, 1.95, .98, .3, .36]
    ], {
        seg: 12,
        up: [1, 0, 0]
    }), r.sym(() => {
        r.paint(RO, {
            c2: Dp,
            glow: .5,
            mat: K.crystal
        });
        const b = [
            [-.92, 1.86, .46, 34],
            [-.58, 1.82, .43, 22],
            [-.26, 1.78, .405, 10]
        ];
        for (const [w, T, E, A] of b) r.g(pt(E + .035, T, w, 0, 90, A), () => r.extrude([
            [-.2, 0],
            [-.04, .045],
            [.24, .01],
            [.02, -.045]
        ], .05, 0)), r.g(pt(E + .03, T - .16, w + .1, 0, 90, A - 46), () => r.extrude([
            [-.1, 0],
            [0, .03],
            [.14, 0],
            [0, -.03]
        ], .05, 0))
    });
    for (let b = 0; b < 7; b++) {
        const w = b / 6,
            T = bt(.52, -1.34, w),
            E = 2.2 + .03 * Math.sin(w * Math.PI) - .08 * w,
            A = bt(.42, .2, w) * (b % 2 ? .8 : 1);
        r.bind(f).paint(Pp, {
            c2: Dp,
            glow: .12,
            glow2: .55,
            gloss: 1,
            mat: K.crystal,
            line: 1
        }), r.g(pt(0, E - .08, T, -24 - M2(b, 1) * 14, 0, (M2(b, 2) - .5) * 22), () => r.crystal(.07 * (1 - w * .35), A, 5, .6, .15))
    }
    r.bone(n.tail[0]).paint(Tc, {
        c2: w2,
        by: c,
        ...l
    }), r.tube([
        [0, 1.96, -1.58, .1, .09],
        [0, 1.88, -1.8, .11, .07],
        [0, 1.72, -1.98, .02, .02]
    ], {
        seg: 6,
        up: [1, 0, 0]
    });
    const d = Di(t, [n.chest, n.neck[0], n.neck[1], n.head], .9);
    r.bind(d).paint(Tc, {
        c2: _2,
        by: c,
        ...l
    }), r.tube([
        [0, 1.86, .78, .34, .44],
        [0, 2.14, .99, .26, .33],
        [0, 2.48, 1.19, .2, .25],
        [0, 2.8, 1.36, .17, .2]
    ], {
        seg: 10,
        up: [1, 0, 0],
        cap0: !1
    });
    const h = [0, .81, .585],
        u = [0, -.585, h[1]],
        m = (b, w, T, E, A, C, R, I) => {
            r.bone(R);
            for (let P = 0; P < E; P++) {
                const F = I + P / E * wd,
                    L = Math.cos(F),
                    B = Math.sin(F),
                    G = 1 + .55 * Math.max(0, -B),
                    q = [b[0] + L * w * .86, b[1] + u[1] * B * T * .86, b[2] + u[2] * B * T * .86];
                let et = L * .62,
                    ct = u[1] * B * .62 - h[1] * .75 - .3,
                    rt = u[2] * B * .62 - h[2] * .75;
                const mt = Math.hypot(et, ct, rt);
                et /= mt, ct /= mt, rt /= mt;
                const nt = A * G * (.85 + .3 * M2(P, E)),
                    H = [q[0] + et * nt, q[1] + ct * nt, q[2] + rt * nt];
                r.paint(Ww, {
                    c2: w2,
                    ao: .8,
                    ao2: 1,
                    mat: K.fur,
                    pattern: En.fur,
                    patternScale: 8,
                    patternAmt: .35
                });
                const st = [bt(q[0], H[0], .45), bt(q[1], H[1], .45), bt(q[2], H[2], .45)];
                r.tube([
                    [q[0], q[1], q[2], C, C * .62],
                    [st[0], st[1], st[2], C * .9, C * .56],
                    [H[0], H[1], H[2], .014, .01]
                ], {
                    seg: 5,
                    up: [-B, u[1] * L, u[2] * L],
                    cap0: !1
                })
            }
        };
    m([0, 2.58, 1.25], .2, .25, 8, .34, .11, n.neck[1], .2), m([0, 2.32, 1.1], .27, .34, 9, .44, .14, n.neck[0], .55), m([0, 2.04, .9], .34, .44, 10, .52, .17, n.chest, .1);
    const x = 1.16,
        p = new Ke().makeTranslation(0, 2.85, 1.4).multiply(new Ke().makeScale(x, x, x)).multiply(new Ke().makeTranslation(0, -2.85, -1.4));
    r.g(p, () => {
        r.bone(n.head).paint(Tc, {
            c2: _2,
            by: (b, w, T, E, A, C) => Math.max(Qn(.1, -.8, C), Qn(1.85, 2.2, T) * .7),
            ...l
        }), r.tube([
            [0, 2.9, 1.24, .15, .16],
            [0, 2.93, 1.4, .2, .21],
            [0, 2.92, 1.6, .185, .19],
            [0, 2.84, 1.84, .13, .135],
            [0, 2.76, 2.06, .1, .1],
            [0, 2.71, 2.2, .075, .07]
        ], {
            seg: 9,
            up: [1, 0, 0]
        }), r.paint(w2, {
            mat: K.fur
        }), r.g(pt(0, 3.05, 1.62, 72, 0, 0), () => r.extrude([
            [-.035, -.16],
            [.035, -.16],
            [.07, .04],
            [0, .2],
            [-.07, .04]
        ], .07, .02)), r.paint(jw, {
            gloss: .6,
            mat: K.leather
        }), r.ball(0, 2.725, 2.235, .068, .055, .05, 1), r.sym(b => {
            r.paint(AO, {
                glow: .9,
                mat: K.crystal
            }), r.g(pt(.168, 2.99, 1.6, 0, 62, 18), () => r.extrude([
                [-.075, 0],
                [-.01, .036],
                [.075, .012],
                [.01, -.03]
            ], .04, 0)), r.paint(kO, {
                mat: K.fur
            }), r.g(pt(.165, 3.035, 1.58, 0, 60, 16), () => r.box(0, 0, 0, .19, .035, .05, .012)), r.bone(b > 0 ? e : s).paint(Tc, {
                c2: Ww,
                ...l
            }), r.limb([.17, 3.02, 1.34], [.5, 3.16, 1.14], .085, .012, {
                seg: 5,
                flat: .42,
                up: [0, .35, 1],
                bulge: .55
            }), r.bone(n.head)
        })
    });
    const g = b => b < .5 ? fh(TO, Pp, b / .5) : fh(Pp, Dp, (b - .5) / .5),
        y = b => bt(.06, .62, b * b),
        v = (b, w, T, E, A, C) => {
            r.paint(g(A), {
                c2: g(C),
                glow: y(A),
                glow2: y(C),
                gloss: 1,
                mat: K.crystal,
                line: 1
            }), r.limb(b, w, T, E, {
                seg: 6,
                crease: 0
            })
        },
        _ = [
            [.13, 3.04, 1.4],
            [.36, 3.3, 1.2],
            [.74, 3.42, .84],
            [1.14, 3.6, .56],
            [1.5, 3.52, .16],
            [1.64, 3.68, -.14]
        ],
        k = [
            [1, [
                [.44, 3.52, 1.46],
                [.4, 3.72, 1.62]
            ]],
            [2, [
                [.86, 3.72, .98],
                [.82, 3.94, 1.1]
            ]],
            [3, [
                [1.24, 3.86, .68],
                [1.34, 4.02, .62]
            ]],
            [4, [
                [1.7, 3.74, .3],
                [1.84, 3.82, .36]
            ]],
            [2, [
                [.66, 3.6, .58],
                [.6, 3.74, .42]
            ]]
        ];
    r.sym(b => {
        r.bone(b > 0 ? i : a);
        for (let w = 0; w < _.length - 1; w++) v(_[w], _[w + 1], bt(.1, .035, w / 4), bt(.085, .012, (w + 1) / 5), w / 5, (w + 1) / 5);
        for (const [w, T] of k) {
            const E = w / 5;
            v(_[w], T[0], .06, .04, E, E + .25), v(T[0], T[1], .042, .008, E + .25, Math.min(1, E + .55))
        }
    }), r.bone(o).paint(EO, {
        c2: 15793151,
        glow: .55,
        glow2: .85,
        gloss: 1,
        mat: K.crystal,
        line: 1
    }), r.g(pt(0, 3.62 - .3, 1.12), () => r.crystal(.17, .6, 6, .42, .42, 1));
    for (let b = 0; b < 3; b++) {
        const w = b / 3 * wd;
        r.g(pt(Math.cos(w) * .34, 3.6 + (b - 1) * .07, 1.12 + Math.sin(w) * .34, 0, 0, 0), () => r.g(pt(0, -.09, 0, 14, b * 50, 10), () => r.crystal(.045, .18, 4, .5, .5, 1)))
    }
    r.bakeGrounding(3.2, .72, .9);
    const M = 3.3,
        S = (b, w, T) => {
            const E = w.time + w.seed * 7,
                A = Math.sin(E * 1.5),
                C = (w.mode & 2) !== 0,
                R = (L, B) => {
                    b.add(n.neck[0], (B ? 40 : 52) * L, 0, 0), b.add(n.neck[1], (B ? 30 : 34) * L, 0, 0), b.add(n.head, (B ? 32 : -14) * L, 0, 0)
                };
            b.pos(n.pelvis, 0, A * .012, 0), b.rot(n.chest, A * .8, 0, 0), b.rot(o, 0, E * 40, 0), b.pos(o, 0, Math.sin(E * 1.3) * .05, 0);
            const I = Xe(E * .37 % 1, .5, .06);
            b.rot(e, 0, -26 * I, 14 * I), b.rot(s, 0, 20 * Xe((E * .29 + .4) % 1, .5, .07), 0), b.rot(n.tail[0], -18 * Xe(E * .23 % 1, .5, .1), Math.sin(E * 2.3) * 8, 0), T.glow = 1 + .1 * Math.sin(E * 2.1) + (C ? .3 : 0);
            let P = !0;
            switch (w.anim) {
                case "dead": {
                    const L = w.t,
                        B = Gn(Ct(L, 0, .5)),
                        G = wf(Ct(L, .5, 1.1)),
                        q = Ct(L, 1.1, 1.35),
                        et = w.seed > .5 ? 1 : -1;
                    b.pos(n.pelvis, 0, -.35 * B - .1 * G, .22 * B), b.rot(n.pelvis, 24 * B * (1 - G), 0, 0), b.rot(n.chest, 8 * B, 0, 0), R(.5 * B + .2 * G, !1), b.add(n.head, 0, 0, et * -30 * G), b.rot(n.root, 0, 0, et * (86 * G + 3 * Math.sin(q * Math.PI))), b.pos(n.root, et * .7 * G, .42 * G, 0), n.legs.forEach((mt, nt) => Ds(n, b, nt, mt.rx, mt.ry - .2 * G, mt.rz + (.22 + (mt.front ? -.3 : .3)) * G, 30 * G)), P = !1;
                    const ct = Ct(L, 1, 1.8);
                    b.scale(i, 1 - ct * (.999 - .04 * Math.sin(L * 40))), b.scale(a, 1 - Ct(L, 1.1, 1.8) * .999);
                    const rt = Ct(L, 1.2, 2);
                    b.pos(o, 0, .8 * Kn(rt), 0), b.scale(o, (1 + .5 * Xe(rt, .2, .2)) * (1 - Ct(L, 1.7, 2.1))), T.glow = (1 + .9 * Xe(L, 1.2, .3)) * (1 - .8 * Ct(L, 1.4, 2.1)), T.tint = .5 * Ct(L, 1.2, 2), T.tintColor = 9348296;
                    break
                }
                case "move": {
                    const L = w.stride * wd;
                    b.add(n.neck[0], 10 + Math.sin(L * 2 + .8) * 5, 0, 0), b.add(n.neck[1], -4 + Math.sin(L * 2 + .2) * 4, 0, 0), b.add(n.head, 4 - Math.sin(L * 2) * 5, 0, 0), Im(n, b, w.stride, {
                        style: "trot",
                        stride: M,
                        lift: .42,
                        bob: .07,
                        pitch: 2.5,
                        sway: 2,
                        roll: 1.5,
                        curl: 50
                    }), b.add(n.tail[0], -20, Math.sin(L) * 14, 0), P = !1;
                    break
                }
                case "attack": {
                    const L = Qo(w.p, w.windup),
                        B = Kn(Ct(L, 0, .27)),
                        G = Ct(L, .27, .36),
                        q = Gn(Ct(L, .5, 1));
                    if (w.variant % 2 === 0) {
                        const et = B * (1 - G),
                            ct = G * (1 - q);
                        b.move(n.pelvis, 0, -.14 * et - .05 * ct, -.3 * et + .62 * ct), b.add(n.pelvis, 6 * et - 5 * ct, 0, 0), R(.95 * et, !0), b.add(n.neck[0], -34 * ct, 0, 0), b.add(n.neck[1], -26 * ct, 0, 0), b.add(n.head, -30 * ct, 0, 0), T.glow += .4 * et + .8 * Xe(L, .36, .14)
                    } else {
                        const et = B * (1 - G),
                            ct = G * (1 - q);
                        b.move(n.pelvis, 0, -.1 * ct, .26 * ct), b.add(n.pelvis, 7 * ct, 0, 0), V1(n, b, et, 44, .35), b.add(n.neck[0], 22 * et + 16 * ct, 0, 0), b.add(n.head, 18 * et, 0, 0);
                        for (let rt = 0; rt < 2; rt++) {
                            const mt = n.legs[rt],
                                nt = rt === 0 ? et : Math.min(1, et * 1.15);
                            Ds(n, b, rt, mt.rx, mt.ry + 1.5 * nt, mt.rz - .2 * nt + .22 * ct, 60 * nt)
                        }
                        P = !1, T.glow += .3 * et + .9 * Xe(L, .36, .14)
                    }
                    break
                }
                case "stunned": {
                    R(.55, !1), b.add(n.neck[0], 0, Math.sin(E * 5) * 12, 0), b.add(n.head, 0, 0, Math.sin(E * 5 + 1) * 16), b.add(n.pelvis, 0, 0, Math.sin(E * 2.5) * 3);
                    break
                }
                case "airborne": {
                    b.rot(n.root, -16 * Math.sin(w.p * Math.PI), 0, 10);
                    for (let L = 0; L < 4; L++) XU(n, b, L, L < 2 ? -40 : 34, L < 2 ? 70 : -50, 20);
                    P = !1;
                    break
                }
                default:
                    if (w.spawnT >= 0) {
                        const L = w.spawnT / 1.2,
                            B = Gn(Ct(L, .15, .7)),
                            G = Xe(L, .84, .16);
                        R(1 - B, !1), b.add(n.neck[0], -16 * G, 0, 0), b.add(n.neck[1], -14 * G, 0, 0), b.add(n.head, -22 * G, 0, 0), b.move(n.pelvis, 0, -.1 * (1 - B), 0), T.tint = .85 * (1 - Ct(L, .1, .8)), T.tintColor = 10476799, T.glow = .3 + .7 * B + .7 * G
                    } else if (C) {
                        R(.7, !0), b.move(n.pelvis, 0, -.06, -.08);
                        const L = E * .9 % 1,
                            B = Xe(L, .3, .14) + Xe(L, .58, .14);
                        _a(n, b, 0, 0, 14);
                        const G = n.legs[0];
                        Ds(n, b, 0, G.rx, G.ry + .3 * B, G.rz + .1 - .3 * B * Math.sin(L * wd * 3.4), 40 * B), P = !1
                    } else {
                        const L = E / 7.5 % 1,
                            B = Math.floor(E / 7.5) % 2,
                            G = Gn(Ct(L, .62, .7)) * (1 - Gn(Ct(L, .9, .98)));
                        if (b.add(n.neck[0], Math.sin(E * .7) * 2, Math.sin(E * .31) * 10 * (1 - G), 0), b.add(n.head, Math.sin(E * .9) * 2.5, Math.sin(E * .31 + .7) * 12 * (1 - G), 0), B === 0) R(G * .92, !1), b.add(n.head, 0, Math.sin(E * 6) * 6 * G, 0);
                        else if (G > 0) {
                            R(G * .3, !0);
                            const q = G * Math.max(0, Math.sin(L * wd * 9));
                            _a(n, b, 0, 0, 13);
                            const et = n.legs[1];
                            Ds(n, b, 1, et.rx, et.ry + .26 * q, et.rz + .12 - .3 * q, 36 * q), P = !1
                        }
                    }
            }
            const F = Jo(w.hitT);
            if (F > 0 && w.anim !== "dead") {
                const L = w.seed > .5 ? 1 : -1;
                b.add(n.neck[0], -8 * F, L * 22 * F, 0), b.add(n.head, 0, L * 16 * F, L * 14 * F), b.move(n.pelvis, 0, -.05 * F, -.08 * F)
            }
            P && _a(n, b)
        };
    return {
        key: "monster:frost_golem",
        geometry: r.build(),
        rig: t,
        height: 3.95,
        radius: 1.5,
        scale: 1,
        stride: M,
        triangles: r.triangleCount,
        deathDur: 2.2,
        spawnDur: 1.2,
        outline: 1.6,
        attach: {
            chest: {
                joint: n.chest,
                x: 0,
                y: 0,
                z: .1
            },
            head: {
                joint: n.head,
                x: 0,
                y: .1,
                z: .3
            },
            muzzle: {
                joint: n.head,
                x: 0,
                y: -.12,
                z: .85
            },
            weapon: {
                joint: n.head,
                x: 0,
                y: .6,
                z: .5
            },
            crest: {
                joint: o,
                x: 0,
                y: 0,
                z: 0
            },
            tail: {
                joint: n.tail[0],
                x: 0,
                y: -.2,
                z: -.35
            }
        },
        blend: (b, w) => w === "attack" ? .1 : .2,
        animate: S
    }
}
const $x = [{
        stone: Yt.blue.stone,
        stoneDark: Yt.blue.stoneDark,
        stoneLight: 13226982,
        trim: Yt.blue.trim,
        crystal: 1468648,
        crystalMid: 3711231,
        crystalHot: 9228543,
        glowK: .85,
        spiky: !1
    }, {
        stone: Yt.red.stone,
        stoneDark: Yt.red.stoneDark,
        stoneLight: 8153712,
        trim: Yt.red.trim,
        crystal: 14039574,
        crystalMid: 15882790,
        crystalHot: 16747056,
        glowK: .35,
        spiky: !0
    }],
    LO = 16773296,
    jc = Math.PI * 2,
    rs = (n, t) => {
        const e = Math.sin(n * 127.1 + t * 311.7) * 43758.5453;
        return e - Math.floor(e)
    },
    qi = {
        mat: K.rock,
        pattern: En.strata,
        patternScale: 3,
        patternAmt: .3,
        grain: .05
    },
    xa = {
        gloss: 1,
        mat: K.metal
    },
    ao = {
        gloss: 1,
        mat: K.crystal,
        line: 1
    };

function L8(n, t, e) {
    n.paint(t.stoneDark, {
        c2: t.stone,
        ...qi
    }), n.lathe([
        [0, e],
        [.16, e],
        [.18, e * .97],
        [.18, e * .84],
        [.33, e * .84],
        [.35, e * .81]
    ], {
        seg: 8,
        phase: 22.5,
        crease: 30
    }), n.paint(t.trim, {
        ...xa
    }), n.lathe([
        [.14, e * 1.012],
        [.19, e * 1.012]
    ], {
        seg: 8,
        phase: 22.5,
        crease: 30,
        cap0: !1,
        cap1: !1
    })
}

function qw(n, t, e, s, i, a, o) {
    const r = [],
        l = [],
        c = (e - t) / s;
    for (let f = 0; f < s; f++) {
        const d = t + f * c,
            h = d + c;
        r.push([d, i(d) * (f % 2 ? .985 : 1)], [h - .05, i(h - .05) * (f % 2 ? .985 : 1)]), f < s - 1 && r.push([h - .05, i(h) - .045], [h, i(h) - .045]), l.push(d + c / 2)
    }
    n.lathe(r, {
        seg: 8,
        phase: 22.5,
        crease: 30,
        cap0: !1,
        cap1: a
    }), n.paint(o, {
        mat: K.rock,
        line: 0
    });
    for (let f = 0; f < s - 1; f++) {
        const d = t + (f + 1) * c;
        n.lathe([
            [d - .047, i(d) - .04],
            [d - .003, i(d) - .04]
        ], {
            seg: 8,
            phase: 22.5,
            crease: 30,
            cap0: !1,
            cap1: !1
        })
    }
    return l
}

function W1(n, t, e, s, i, a, o = 1.012) {
    const l = [];
    for (let c = 0; c <= 4; c++) {
        const f = c / 4,
            d = bt(s, i, f),
            h = e + (rs(c, a) - .5) * .5 * (c > 0 && c < 4 ? 1 : .2),
            u = t(d) * o;
        l.push([Math.cos(h) * u, d, Math.sin(h) * u, .035 * (1 - Math.abs(f - .5) * 1.3), .02])
    }
    n.tube(l, {
        seg: 3,
        cap0: !1,
        cap1: !1
    })
}

function Ec(n, t) {
    const e = $x[t],
        s = new Wa,
        i = s.add("root", -1, 0, 0, 0),
        a = n === 3 ? 1.15 : 1,
        o = 4.1 + n * .4,
        r = 2.5,
        l = o + 1.35,
        c = s.add("lower", i, 0, .35, 0),
        f = s.add("upper", c, 0, r, 0),
        d = s.add("core", i, 0, l, 0),
        h = Array.from({
            length: n
        }, (T, E) => s.add(`ring${E}`, i, 0, l - .15 + E * .2, 0)),
        u = s.add("tip", i, 0, l + 1.5, 0),
        m = s.add("alert", u, 0, l + 1.9, 0),
        x = [0, 1, 2, 3].map(T => s.add(`chunk${T}`, T < 2 ? c : f, 0, T < 2 ? 1.7 : 3.2, 0)),
        p = [0, 1, 2].map(T => s.add(`crack${T}`, T === 0 ? f : c, 0, T === 0 ? 3.2 : 1.6, 0)),
        g = n === 3 ? s.add("flag", f, 0, o - .5, 0) : -1,
        y = new Ls;
    y.crease = 30;
    const v = T => bt(.96, .62, (T - .35) / (o - .35)) * a;
    y.bone(i), L8(y, e, 1.58);
    for (let T = 0; T < 4; T++) {
        const E = T * Math.PI / 2 + Math.PI / 4,
            A = Math.cos(E) * 1.36,
            C = Math.sin(E) * 1.36;
        y.paint(e.stoneDark, {
            c2: e.stone,
            ...qi
        }), y.lathe([
            [.16, .13, .13, A, C],
            [.56, .09, .09, A, C],
            [.6, .13, .13, A, C]
        ], {
            seg: 6
        }), y.paint(e.crystal, {
            c2: e.crystalHot,
            glow: .5,
            glow2: .8,
            ...ao,
            line: 0
        }), y.g(pt(A, .6, C), () => y.crystal(.085, .3 + (n - 1) * .08, 4, .6, .25))
    }
    y.bone(c).paint(e.stoneDark, {
        c2: e.stone,
        by: (T, E) => (E - .35) / (r - .35),
        ...qi
    }), y.lathe([
        [.35, v(.35) * 1.16],
        [.5, v(.5) * 1.16],
        [.56, v(.56) * 1.04]
    ], {
        seg: 8,
        phase: 22.5,
        crease: 30,
        cap0: !1,
        cap1: !1
    });
    const _ = Ux(e.stoneDark, .62);
    qw(y, .56, r, 4, v, !0, _), y.bone(f).paint(e.stone, {
        c2: e.stoneLight,
        by: (T, E) => (E - r) / (o - r),
        ...qi
    }), qw(y, r, o - .3, 3 + (n > 1 ? 1 : 0), v, !1, _), y.paint(e.stone, {
        c2: e.stoneLight,
        by: (T, E) => (E - r) / (o - r),
        ...qi
    }), y.lathe([
        [o - .3, v(o - .3)],
        [o - .1, v(o) * 1.5],
        [o + .12, v(o) * 1.62],
        [o + .2, v(o) * 1.2]
    ], {
        seg: 8,
        phase: 22.5,
        cap0: !1
    }), y.paint(e.trim, {
        ...xa
    }), y.lathe([
        [o - .12, v(o) * 1.56],
        [o + .14, v(o) * 1.68],
        [o + .16, v(o) * 1.5]
    ], {
        seg: 8,
        phase: 22.5,
        cap0: !1,
        cap1: !1
    }), y.lathe([
        [r - .07, v(r) * 1.07],
        [r + .07, v(r) * 1.07]
    ], {
        seg: 8,
        phase: 22.5
    });
    for (let T = 0; T < 4; T++) {
        const E = T * Math.PI / 2;
        for (const [A, C, R] of [
                [c, 1.25, 2.2],
                [f, r + .3, o - .55]
            ]) {
            y.bone(A).paint(e.crystal, {
                c2: e.crystalHot,
                glow: .35,
                glow2: .6,
                ...ao,
                line: 0
            });
            const I = (C + R) / 2,
                P = (R - C) / 2;
            y.g(pt(Math.cos(E) * (v(I) * .925 + .015), I, Math.sin(E) * (v(I) * .925 + .015), 0, 90 - E * 180 / Math.PI, 0), () => y.g(pt(0, 0, 0, -(.34 * a / (o - .35)) * (180 / Math.PI), 0, 0), () => y.extrude([
                [-.06, -P],
                [.06, -P],
                [.09, 0],
                [.06, P],
                [0, P + .12],
                [-.06, P],
                [-.09, 0]
            ], .07, 0)))
        }
    }
    x.forEach((T, E) => {
        const A = E * Math.PI / 2 + Math.PI / 4,
            C = E < 2 ? 1.5 + E * .5 : r + .55 + (E - 2) * .6;
        y.bone(T).paint(e.stone, {
            c2: e.stoneLight,
            ...qi
        }), y.g(pt(Math.cos(A) * v(C) * .99, C, Math.sin(A) * v(C) * .99, 0, 90 - A * 180 / Math.PI, 0), () => {
            y.box(0, 0, 0, .5 * a, .6, .16, .05), y.paint(e.trim, {
                ...xa
            }), y.box(0, 0, .085, .1, .1, .03)
        })
    }), p.forEach((T, E) => {
        y.bone(T).paint(e.crystalHot, {
            c2: e.crystal,
            glow: .8,
            ...ao,
            line: 0
        });
        const A = E === 0 ? r + .2 : .7 + (E - 1) * .5,
            C = E === 0 ? o - .5 : r - .1;
        W1(y, v, .5 + E * 2.2, A, C, 3 + E), W1(y, v, 2.3 + E * 2.2, A + .3, C - .4, 9 + E)
    });
    const k = 1.9 + n * .2;
    for (let T = 0; T < 4; T++) {
        const E = T * Math.PI / 2 + Math.PI / 4;
        y.bone(f), y.g(pt(0, o + .1, 0, 0, -(E * 180) / Math.PI + 90, 0), () => {
            y.paint(e.stone, {
                c2: e.stoneLight,
                ...qi
            });
            const A = (e.spiky ? 1.22 : 1.1) * a;
            y.tube([
                [0, 0, .7 * a, .2, .16],
                [0, k * .3, A, .19, .14],
                [0, k * .62, A + .08, .15, .11],
                [0, k * .88, A - .2, .09, .07],
                [0, k, A - .52, .01, .01]
            ], {
                seg: 5,
                up: [1, 0, 0]
            }), y.paint(e.trim, {
                ...xa
            }), y.g(pt(0, k * .3, A + .02, 12, 0, 0), () => y.box(0, 0, 0, .44, .12, .34, .03)), e.spiky && (y.paint(e.stoneDark, {
                c2: e.stone,
                ...qi
            }), y.g(pt(0, k * .5, A + .18, 70, 0, 0), () => y.crystal(.09, .5, 4, .8, .1))), y.paint(e.crystal, {
                c2: e.crystalHot,
                glow: .35,
                ...ao
            }), y.g(pt(0, k * .62, A + .2, 60, 0, 0), () => y.crystal(.07, .24, 4, .6, .3))
        })
    }
    if (n >= 2 && (y.bone(f), y.sym(() => {
            y.paint(e.stone, {
                c2: e.stoneLight,
                ...qi
            }), y.g(pt(v(3.2) * .9, 3.2, 0), () => y.extrude([
                [0, -.9],
                [.46, -.3],
                [.78 + (n - 2) * .16, 1 + (n - 2) * .3],
                [.34, .56],
                [0, .8]
            ], .16, .05)), y.paint(e.trim, {
                ...xa
            }), y.g(pt(v(3.2) * .9 + .3, 3.3, 0), () => y.box(0, 0, 0, .08, .6, .2, .02)), y.paint(e.crystal, {
                c2: e.crystalHot,
                glow: .35,
                glow2: .6,
                ...ao
            }), y.g(pt(v(3.2) * .9 + .62 + (n - 2) * .14, 3.9 + (n - 2) * .3, 0, 0, 0, -22), () => y.crystal(.09, .5, 4, .7, .2))
        })), n === 3) {
        for (let T = 0; T < 4; T++) {
            const E = T * Math.PI / 2;
            y.bone(f).paint(e.trim, {
                ...xa
            }), y.g(pt(Math.cos(E) * v(o) * 1.5, o + .14, Math.sin(E) * v(o) * 1.5, 0, -(E * 180) / Math.PI, 0), () => y.g(pt(0, 0, 0, 0, 0, -24), () => y.crystal(.11, 1, 4, .8, .12)))
        }
        y.bone(g).paint(792624, {
            team: .85,
            mat: K.cloth,
            pattern: En.weave,
            patternScale: 8,
            patternAmt: .35
        });
        for (const T of [1, -1]) y.sheet(2, 3, (E, A) => [(E - .5) * .62 * (1 - A * .2), o - .5 - A * 1.5 + (A > .9 ? Math.abs(E - .5) * .3 : 0), T * (v(o - .5 - A * 1.5) * .93 + .06 + .05 * Math.sin(A * 3))]);
        y.bone(f).paint(e.trim, {
            ...xa
        });
        for (const T of [1, -1]) y.box(0, o - .47, T * (v(o - .5) * .93 + .07), .72, .07, .07, .02)
    }
    y.bone(d).paint(e.crystal, {
        c2: e.crystalMid,
        glow: .24 * e.glowK,
        glow2: .42 * e.glowK,
        ...ao,
        gloss: .8
    });
    const M = .5 + n * .05;
    y.g(pt(0, l - .85, 0), () => y.crystal(M, 1.7, 6, .5, .5, 1)), y.paint(e.crystalHot, {
        glow: .65 * e.glowK,
        mat: K.crystal,
        line: 0
    }), y.g(pt(0, l - .45, 0), () => y.crystal(M * .45, .9, 4, .5, .5, 1)), h.forEach((T, E) => {
        const A = 1.05 + E * .28;
        y.bone(T).paint(e.trim, {
            ...xa
        }), y.g(pt(0, l - .15 + E * .2, 0), () => {
            y.torus(A, .09, .035, 20, 4, {
                crease: 30
            }), y.paint(e.crystal, {
                c2: e.crystalHot,
                glow: .5,
                mat: K.crystal,
                line: 0
            });
            for (let C = 0; C < 4; C++) {
                const R = C * Math.PI / 2 + E * .6;
                y.g(pt(Math.cos(R) * A, 0, Math.sin(R) * A, 0, -(R * 180) / Math.PI, 0), () => y.box(0, 0, 0, .12, .09, .22))
            }
        })
    }), y.bone(u).paint(e.crystal, {
        c2: e.crystalHot,
        glow: .3,
        glow2: .6,
        ...ao
    }), y.g(pt(0, l + 1.2, 0), () => y.crystal(.16, 1 + n * .25, 4, .75, .15));
    const S = 2 + n;
    for (let T = 0; T < S; T++) {
        const E = T / S * jc;
        y.g(pt(Math.cos(E) * .58, l + 1.3 + T % 2 * .16, Math.sin(E) * .58), () => y.g(pt(0, -.14, 0, rs(T, 1) * 20 - 10, 0, rs(T, 2) * 20 - 10), () => y.crystal(.085, .3 + rs(T, 3) * .14, 4, .5, .4)))
    }
    y.bone(m).paint(LO, {
        c2: 16777215,
        glow: .95,
        mat: K.crystal,
        line: 0
    });
    for (let T = 0; T < 4; T++) {
        const E = T / 4 * jc + .4;
        y.g(pt(Math.cos(E) * .44, l + 1.9, Math.sin(E) * .44, 0, -(E * 180) / Math.PI, 0), () => y.g(pt(0, 0, 0, 0, 0, -90), () => y.crystal(.07, .36, 4, .8, .2)))
    }
    y.bakeGrounding(8, .75, .9);
    const b = l + 2.2 + n * .25,
        w = (T, E, A) => {
            const C = E.time + E.seed * 10,
                R = 1 - E.hp;
            x.forEach((G, q) => {
                const et = q < 2 ? .25 : q === 2 ? .5 : .75,
                    ct = Ct(R, et - .01 + q * .03, et + .05 + q * .03);
                ct > 0 && (T.scale(G, Math.max(.001, 1 - ct)), T.pos(G, 0, -ct * 1.2, 0))
            }), p.forEach((G, q) => T.scale(G, Math.max(.001, Ct(R, .25 * (q + 1) - .02, .25 * (q + 1) + .04))));
            const I = Ct(R, .45, .85),
                P = (E.mode & 2) !== 0;
            let F = 0,
                L = 1,
                B = 0;
            if (E.anim === "attack") {
                const G = E.windup;
                F = E.p < G ? E.p / G : Math.max(0, 1 - (E.p - G) / .25), B = Xe(E.p, G + .04, .09), L = 1 + 3 * F, E.p >= G ? A.glow = 1 + 1.6 * F : A.glow = 1 + 1 * F * F
            } else A.glow = 1 + .12 * Math.sin(C * 2);
            if (A.glow *= 1 - I * (.35 + .25 * Math.sin(C * 17) * Math.sin(C * 7.3)), T.pos(d, 0, Math.sin(C * 1.3) * .12 - I * .25, 0), T.rot(d, 0, C * 26 * L, I * 8 * Math.sin(C * 3)), T.scale(d, 1 + .25 * F + .03 * Math.sin(C * 2.6)), h.forEach((G, q) => {
                    const et = q % 2 === 0 ? 1 : -1;
                    T.rot(G, 16 + q * 14 + I * 16 * Math.sin(C * 2 + q), et * C * (34 + q * 12) * L, 10 - q * 16 + I * 12 * Math.cos(C * 1.7 + q) + R * 14), T.pos(G, 0, Math.sin(C * 1.1 + q * 2) * .08 - I * .2 * q, 0), T.scale(G, 1 + .08 * F + .28 * B)
                }), T.pos(u, 0, Math.sin(C * 1.3 + 1) * .14, 0), T.rot(u, 0, C * (P ? 160 : 50), 0), T.scale(m, P ? 1 + .2 * Math.sin(C * 12) : .001), T.rot(m, 0, P ? C * 220 : 0, 0), g >= 0 && T.rot(g, Math.sin(C * 1.4) * 1.5, 0, Math.sin(C * 1.1) * 2), E.deathT >= 0) {
                const G = E.deathT,
                    q = Ct(G, 0, .35),
                    et = Ct(G, .2, 1.3),
                    ct = Ct(G, .9, 2.2),
                    rt = E.seed > .5 ? 1 : -1;
                T.scale(d, Math.max(.001, (1 + q * .5) * (1 - Ct(G, .25, .45)))), h.forEach((nt, H) => {
                    const st = Ct(G, .1, .9);
                    T.scale(nt, Math.max(.001, (1 + st * .8) * (1 - Ct(G, .6, 1)))), T.pos(nt, rt * st * (.5 + H * .4), -st * st * 3.5, st * (H - .5) * .8), T.rot(nt, 16 + st * 120, 0, 10 + st * 80 * rt)
                }), T.pos(u, rt * et * 2, -et * et * (l + 1), 0), T.rot(u, 0, 0, -rt * et * 140), T.scale(u, Math.max(.001, 1 - Ct(G, 1, 1.5))), p.forEach(nt => T.scale(nt, 1));
                const mt = et * et;
                T.rot(f, 0, 0, -rt * mt * 84), T.pos(f, rt * mt * .3, -mt * .9 - ct * 1.2, 0), T.scale(f, Math.max(.001, 1 - ct)), T.pos(c, 0, -ct * 1.4, 0), T.scale(c, 1 - ct * .9), T.scale(i, 1 - Ct(G, 1.9, 2.4) * .999), T.rot(i, 0, 0, Math.sin(G * 50) * .6 * (1 - ct)), A.glow = (1 + 3 * Xe(G, .3, .2)) * (1 - Ct(G, .4, 1))
            }
        };
    return {
        key: `tower:${n}:${t}`,
        geometry: y.build(),
        rig: s,
        height: b,
        radius: 1.7,
        scale: 1,
        stride: 1,
        triangles: y.triangleCount,
        deathDur: 2.4,
        attach: {
            core: {
                joint: d,
                x: 0,
                y: 0,
                z: 0
            },
            muzzle: {
                joint: d,
                x: 0,
                y: 0,
                z: 0
            },
            chest: {
                joint: i,
                x: 0,
                y: 2.6,
                z: 0
            },
            head: {
                joint: u,
                x: 0,
                y: 1,
                z: 0
            }
        },
        blend: () => 0,
        animate: w
    }
}

function Xw(n) {
    const t = $x[n],
        e = new Wa,
        s = e.add("root", -1, 0, 0, 0),
        i = e.add("stump", s, 0, .35, 0),
        a = new Ls;
    a.crease = 28, a.bone(s).paint(1709588, {
        c2: 3813418,
        mat: K.rock,
        by: (o, r, l) => Math.hypot(o, l) / 2.9,
        line: 0
    }), a.lathe([
        [.04, 2.9],
        [.05, .02]
    ], {
        seg: 12,
        cap0: !1,
        cap1: !1,
        shape: o => .78 + .22 * Math.sin(o * 3 + 1) * Math.sin(o * 5)
    }), a.rough = .03, L8(a, t, 1.58), a.bone(i).paint(t.stoneDark, {
        c2: t.stone,
        ...qi
    }), a.lathe([
        [.35, .98],
        [1, .9],
        [1.5, .86]
    ], {
        seg: 8,
        phase: 22.5,
        cap1: !1,
        shape: (o, r) => r === 2 ? .75 + .3 * rs(Math.round(o * 3), 5) : 1
    }), a.lathe([
        [1.02, .02],
        [1.06, .84]
    ], {
        seg: 8,
        phase: 22.5,
        cap0: !1,
        cap1: !1
    });
    for (let o = 0; o < 4; o++) {
        const r = o * 1.7 + .3;
        a.g(pt(Math.cos(r) * .55, 1, Math.sin(r) * .55, rs(o, 1) * 30 - 15, o * 80, rs(o, 2) * 30 - 15), () => a.crystal(.22, .7 + rs(o, 3) * .6, 4, .5, .05))
    }
    a.bone(s);
    for (let o = 0; o < 11; o++) {
        const r = o * 2.4 + .5,
            l = 1.1 + rs(o, 7) * 1.5,
            c = .22 + rs(o, 8) * .4;
        a.paint(o % 3 === 0 ? t.stoneLight : t.stone, {
            c2: t.stoneDark,
            ...qi
        }), a.g(pt(Math.cos(r) * l, c * .35 + (l < 1.5 ? .3 : 0), Math.sin(r) * l, rs(o, 9) * 60, rs(o, 10) * 180, rs(o, 11) * 60), () => a.box(0, 0, 0, c * 1.4, c, c * 1.1, c * .2))
    }
    a.rough = 0;
    for (let o = 0; o < 5; o++) {
        const r = o * 1.26 + 1.1,
            l = .9 + rs(o, 13) * 1.3;
        a.paint(Ux(t.crystal, .55), {
            c2: t.crystal,
            glow: .12,
            ...ao
        }), a.g(pt(Math.cos(r) * l, .1 + (l < 1.5 ? .32 : 0), Math.sin(r) * l, 60 + rs(o, 14) * 40, o * 77, rs(o, 15) * 60), () => a.crystal(.14, .5 + rs(o, 16) * .5, 5, .5, .2))
    }
    for (let o = 0; o < 9; o++) {
        const r = o * 2.1 + .9,
            l = .5 + rs(o, 21) * 2;
        a.paint(16742956, {
            c2: 16765562,
            glow: .7,
            mat: K.crystal,
            line: 0
        }), a.ball(Math.cos(r) * l, .08 + (l < 1.5 ? .34 : 0), Math.sin(r) * l, .07, .035, .06, 0)
    }
    return a.paint(6969932, {
        mat: K.leather
    }), a.limb([1.05, .3, .5], [1.5, 1.9, .26], .04, .03, {
        seg: 5
    }), a.paint(792624, {
        team: .8,
        mat: K.cloth,
        pattern: En.weave,
        patternScale: 8,
        patternAmt: .35
    }), a.sheet(3, 2, (o, r) => {
        const l = r > .6 ? .16 * Math.abs(Math.sin(o * 9)) : 0;
        return [bt(1.5, 1.24, r) + o * .5, 1.9 - r * .9 - o * .2 + l * .3 - l * .5, .26 + bt(0, .14, r) + o * .18]
    }), a.bakeGrounding(2.4, .7, .85), {
        key: `ruin:${n}`,
        geometry: a.build(),
        rig: e,
        height: 2.2,
        radius: 2.9,
        scale: 1,
        stride: 1,
        triangles: a.triangleCount,
        attach: {},
        blend: () => 0,
        animate(o, r, l) {
            const c = r.p;
            o.scale(s, .3 + .7 * c), o.pos(s, 0, -.3 * (1 - c), 0), o.scale(i, .4 + .6 * c * c), l.glow = (.6 + .4 * Math.sin(r.time * 1.3 + r.seed * 6)) * (1 + 1.2 * Math.max(0, 1 - r.t / 12))
        }
    }
}

function Yw(n) {
    const t = $x[n],
        e = new Wa,
        s = e.add("root", -1, 0, 0, 0),
        i = 3.95,
        a = e.add("star", s, 0, i, 0),
        o = e.add("inner", a, 0, i, 0),
        r = e.add("ringA", s, 0, i, 0),
        l = e.add("ringB", s, 0, i, 0),
        c = e.add("orbit", s, 0, i, 0),
        f = [0, 1, 2].map(x => e.add(`crack${x}`, a, 0, i, 0)),
        d = [0, 1, 2, 3].map(x => e.add(`pylon${x}`, s, Math.cos(x * Math.PI / 2 + Math.PI / 4) * 2.2, .9, Math.sin(x * Math.PI / 2 + Math.PI / 4) * 2.2)),
        h = new Ls;
    h.crease = 30, h.bone(s).paint(Ux(t.stoneDark, .8), {
        c2: t.stone,
        ...qi
    }), h.lathe([
        [0, 2.78],
        [.28, 2.78],
        [.3, 2.72],
        [.3, 2.42],
        [.6, 2.42],
        [.62, 2.36],
        [.62, 2.02],
        [.92, 2.02],
        [.95, 1.92]
    ], {
        seg: 8,
        phase: 22.5
    }), h.paint(t.trim, {
        ...xa
    }), h.lathe([
        [.25, 2.81],
        [.32, 2.81],
        [.325, 2.46]
    ], {
        seg: 8,
        phase: 22.5,
        cap0: !1,
        cap1: !1
    }), h.lathe([
        [.57, 2.45],
        [.64, 2.45],
        [.645, 2.06]
    ], {
        seg: 8,
        phase: 22.5,
        cap0: !1,
        cap1: !1
    }), h.paint(t.crystal, {
        c2: t.crystalHot,
        glow: .4 * (.5 + .5 * t.glowK),
        mat: K.crystal,
        line: 0
    });
    for (let x = 0; x < 8; x++) {
        const p = x / 8 * jc;
        h.g(pt(Math.cos(p) * 1.5, .96, Math.sin(p) * 1.5, 0, -(p * 180) / Math.PI, 0), () => h.box(0, 0, 0, .76, .04, x % 2 ? .05 : .09))
    }
    h.lathe([
        [.95, 1],
        [.97, .94],
        [1.02, .5],
        [1.03, .02]
    ], {
        seg: 8,
        phase: 22.5,
        cap0: !1
    }), h.paint(t.trim, {
        ...xa
    }), h.g(pt(0, .97, 0), () => h.torus(1.08, .08, .05, 16, 4, {
        crease: 30
    })), d.forEach((x, p) => {
        const g = p * Math.PI / 2 + Math.PI / 4;
        h.bone(x), h.g(pt(Math.cos(g) * 2.2, .9, Math.sin(g) * 2.2, 0, -(g * 180) / Math.PI - 90, 0), () => {
            h.paint(t.stoneDark, {
                c2: t.stoneLight,
                ...qi
            }), h.tube([
                [0, -.3, 0, .42, .36],
                [0, .5, -.2, .39, .31],
                [0, .52, -.2, .35, .28],
                [0, 1.3, -.22, .32, .25],
                [0, 1.32, -.22, .29, .23],
                [0, 2.1, -.04, .25, .2],
                [0, 2.12, -.04, .22, .18],
                [0, 2.9, .42, .16, .14],
                [0, 3.42, .94, .04, .04]
            ], {
                seg: 6,
                up: [1, 0, 0],
                crease: 30
            }), h.paint(t.trim, {
                ...xa
            }), h.g(pt(0, .5, -.16, -8, 0, 0), () => h.box(0, 0, 0, .9, .14, .78)), h.g(pt(0, 2.1, -.04, 12, 0, 0), () => h.box(0, 0, 0, .58, .1, .48)), h.paint(t.crystal, {
                c2: t.crystalHot,
                glow: .4,
                mat: K.crystal,
                line: 0
            }), h.g(pt(0, 1.3, -.5, 0, 0, 0), () => h.box(0, 0, 0, .08, 1.1, .05)), t.spiky && (h.paint(t.stoneDark, {
                c2: t.stone,
                ...qi
            }), h.g(pt(0, 1.3, -.36, -70, 0, 0), () => h.crystal(.14, .8, 4, .8, .1)), h.g(pt(0, 2.3, -.2, -60, 0, 0), () => h.crystal(.1, .6, 4, .8, .1))), h.paint(t.crystal, {
                c2: t.crystalHot,
                glow: .35,
                ...ao
            }), h.g(pt(0, 3.3, .9, 40, 0, 0), () => h.crystal(.17, .66, 5, .6, .3))
        })
    }), h.bone(a).paint(t.crystal, {
        c2: t.crystalMid,
        glow: .16 * t.glowK,
        glow2: .32 * t.glowK,
        ...ao,
        gloss: .8
    }), h.g(pt(0, i - 1.8, 0), () => h.crystal(1.25, 3.6, 6, .5, .5, 1));
    for (let x = 0; x < 6; x++) {
        const p = x / 6 * jc;
        h.g(pt(0, i, 0, 0, -(p * 180) / Math.PI, 0), () => h.g(pt(.9, 0, 0, 0, 0, -90), () => h.crystal(.36, 1.5, 4, .8, .05)))
    }
    h.bone(o).paint(t.crystalHot, {
        glow: .5 * t.glowK,
        mat: K.crystal,
        line: 0
    }), h.g(pt(0, i - .85, 0), () => h.crystal(.56, 1.7, 4, .5, .5, 1));
    const u = x => 1.25 * (1 - Math.abs(x - i) / 1.85) * .98 + .06;
    f.forEach((x, p) => {
        h.bone(x).paint(16777215, {
            c2: t.crystalHot,
            glow: .95,
            mat: K.crystal,
            line: 0
        }), W1(h, u, .4 + p * 2.1, i - 1.1, i + 1, 30 + p, 1.03), W1(h, u, 1.5 + p * 2.1, i - .5, i + 1.3, 40 + p, 1.03)
    });
    for (const [x, p] of [
            [r, 2.3],
            [l, 2.68]
        ]) h.bone(x).paint(t.trim, {
        ...xa,
        glow: .08
    }), h.g(pt(0, i, 0), () => {
        h.torus(p, .09, .13, 32, 4, {
            crease: 30,
            phase: 45
        });
        for (let g = 0; g < 12; g++) {
            const y = g / 12 * jc,
                v = g % 3 === 0;
            v ? h.paint(t.crystal, {
                c2: t.crystalHot,
                glow: .55,
                mat: K.crystal,
                line: 0
            }) : h.paint(t.trim, {
                ...xa
            }), h.g(pt(Math.cos(y) * (p - .12), 0, Math.sin(y) * (p - .12), 0, -(y * 180) / Math.PI, 0), () => h.box(0, 0, 0, v ? .34 : .16, v ? .18 : .22, v ? .2 : .07))
        }
    });
    h.bone(c).paint(t.crystal, {
        c2: t.crystalHot,
        glow: .3,
        ...ao
    });
    for (let x = 0; x < 7; x++) {
        const p = x / 7 * jc,
            g = i + (rs(x, 3) - .5) * 2.6;
        h.g(pt(Math.cos(p) * 1.8, g, Math.sin(p) * 1.8, rs(x, 4) * 40 - 20, 0, rs(x, 5) * 40 - 20), () => h.g(pt(0, -.2, 0), () => h.crystal(.12, .44 + rs(x, 6) * .3, 4, .5, .4)))
    }
    h.bakeGrounding(6, .75, .9);
    const m = (x, p, g) => {
        const y = p.time + p.seed * 10,
            v = 1 - p.hp,
            _ = Ct(v, .5, .9),
            k = p.hp < .25 && p.deathT < 0;
        let M = 0;
        if (p.anim === "attack") {
            const b = p.windup;
            M = p.p < b ? p.p / b : Math.max(0, 1 - (p.p - b) / .25), g.glow = 1 + 1.2 * M
        } else g.glow = 1 + .14 * Math.sin(y * 1.8);
        g.glow *= 1 + .5 * v - _ * (.3 + .3 * Math.sin(y * 19) * Math.sin(y * 6.1)), k && (g.glow *= 1 + .5 * Math.max(0, Math.sin(y * 7))), f.forEach((b, w) => x.scale(b, Math.max(.001, Ct(v, .25 * (w + 1) - .02, .25 * (w + 1) + .04)))), x.pos(a, 0, Math.sin(y * .9) * .16, 0), x.rot(a, _ * 6 * Math.sin(y * 2.3), y * 14 * (1 + 2 * M), _ * 6 * Math.cos(y * 1.9)), x.scale(a, 1 + .1 * M + .02 * Math.sin(y * 2.2)), x.rot(o, y * 40, y * -60, 0), x.scale(o, 1 + .2 * Math.sin(y * 3) + .5 * M);
        const S = 1 + v * .8 * Math.sin(y * 3.1) + _ * .8 * Math.sin(y * 7.7);
        if (x.rot(r, 24 + _ * 18 * Math.sin(y * 1.4), y * 30 * S, 12 + _ * 16 * Math.cos(y)), x.rot(l, -30 + _ * 18 * Math.cos(y * 1.2), -y * 22 * S, -18 + v * 10 * Math.sin(y * .9)), x.rot(c, 0, -y * 18, 0), x.scale(c, 1 - _ * .3), p.deathT >= 0) {
            const b = p.deathT,
                w = Ct(b, 0, .6),
                T = Ct(b, .6, .9),
                E = Ct(b, .7, 2.2);
            x.scale(a, Math.max(.001, (1 + w * .45 + Math.sin(b * 60) * .03 * w) * (1 - T))), x.scale(o, (1 + w * 1.6) * (1 - T)), x.scale(r, Math.max(.001, (1 + T * 2.2) * (1 - Ct(b, 1, 1.5)))), x.scale(l, Math.max(.001, (1 + T * 2.8) * (1 - Ct(b, 1, 1.5)))), x.pos(r, 0, -E * 2.5, 0), x.pos(l, 0, -E * 2.8, 0), x.scale(c, Math.max(.001, (1 + T * 3) * (1 - Ct(b, .9, 1.4)))), d.forEach((A, C) => {
                const R = C * Math.PI / 2 + Math.PI / 4,
                    I = Kn(E) * E;
                x.rot(A, Math.sin(R) * I * 66 * (.8 + rs(C, 2) * .4), 0, -Math.cos(R) * I * 66 * (.8 + rs(C, 3) * .4)), x.pos(A, 0, -I * .3, 0)
            }), x.rot(s, 0, 0, Math.sin(b * 46) * .5 * (1 - E)), g.glow = (1 + 4 * w) * (1 - Ct(b, .75, 1.3)) + .05
        }
    };
    return {
        key: `core:${n}`,
        geometry: h.build(),
        rig: e,
        height: 6.9,
        radius: 2.9,
        scale: 1,
        stride: 1,
        triangles: h.triangleCount,
        attach: {
            core: {
                joint: a,
                x: 0,
                y: 0,
                z: 0
            },
            muzzle: {
                joint: a,
                x: 0,
                y: 0,
                z: 0
            },
            chest: {
                joint: s,
                x: 0,
                y: 3.2,
                z: 0
            },
            head: {
                joint: a,
                x: 0,
                y: 1.8,
                z: 0
            }
        },
        blend: () => 0,
        animate: m
    }
}
const IO = {
    "tower:1:0": () => Ec(1, 0),
    "tower:2:0": () => Ec(2, 0),
    "tower:3:0": () => Ec(3, 0),
    "tower:1:1": () => Ec(1, 1),
    "tower:2:1": () => Ec(2, 1),
    "tower:3:1": () => Ec(3, 1),
    "core:0": () => Yw(0),
    "core:1": () => Yw(1),
    "ruin:0": () => Xw(0),
    "ruin:1": () => Xw(1)
};

function PO() {
    return {
        anim: "idle",
        p: 0,
        t: 0,
        time: 0,
        stride: 0,
        speed: 0,
        variant: 0,
        seed: 0,
        hp: 1,
        windup: .35,
        mode: 0,
        deathT: -1,
        spawnT: -1,
        hitT: 99,
        team: 0
    }
}
class of {
    constructor(t, e = 0) {
        this.def = t, this.pose = new sw(t.rig.count), this.from = new sw(t.rig.count), this.skeleton = new bU(t.rig, e), this.input.seed = e
    }
    def;
    input = PO();
    output = {
        glow: 1,
        tint: 0,
        tintColor: 16777215
    };
    pose;
    skeleton;
    from;
    blendT = 0;
    blendDur = 0;
    lastAnim = null;
    lastKey = NaN;
    snap() {
        this.lastAnim = null, this.blendDur = 0, this.skeleton.resetChains()
    }
    update(t, e, s, i, a, o, r = 1) {
        const l = this.input,
            c = this.def;
        if (this.lastAnim !== null && (l.anim !== this.lastAnim || t !== this.lastKey) && (this.from.copy(this.pose), this.blendT = 0, this.blendDur = c.blend(this.lastAnim, l.anim)), this.lastAnim = l.anim, this.lastKey = t, this.output.glow = 1, this.output.tint = 0, this.pose.reset(), c.animate(this.pose, l, this.output), this.blendT < this.blendDur) {
            const f = this.blendT / this.blendDur;
            this.pose.blendFrom(this.from, f * f * (3 - 2 * f)), this.blendT += e
        }
        this.skeleton.solve(this.pose, s, i, a, o, r * c.scale), this.skeleton.simulate(this.pose, e, l.time)
    }
    settle() {
        this.skeleton.settle(this.pose, this.input.time)
    }
    attach(t, e) {
        const s = this.def.attach[t];
        return s ? (this.skeleton.point(s.joint, s.x, s.y, s.z, e), !0) : !1
    }
}
const Gx = {
        "hero:panyue": UU,
        "hero:chijin": AU,
        "hero:xingli": $U,
        "hero:fengling": PU,
        "hero:yeque": jU,
        "minion:melee": KU,
        "minion:ranged": ZU,
        "minion:siege": QU,
        "minion:super": JU,
        ...IO,
        "monster:mossback": lO,
        "monster:glimwing": pO,
        "monster:frost_golem": CO,
        "monster:ember_golem": yO,
        "monster:abyss_drake": fO,
        "monster:star_colossus": MO
    },
    Kw = new Map;

function Zw(n) {
    return n in Gx
}

function qc(n) {
    let t = Kw.get(n);
    if (!t) {
        const e = Gx[n];
        if (!e) throw new Error(`未知模型：${n}`);
        t = e(), Kw.set(n, t)
    }
    return t
}
const Vx = n => `hero:${n}`,
    DO = n => `minion:${n}`,
    zO = (n, t) => `tower:${n}:${t}`,
    NO = n => `core:${n}`,
    FO = n => `ruin:${n}`,
    UO = n => `monster:${n}`;

function Qw() {
    return Object.keys(Gx)
}
const Jw = new Map;

function Md(n, t) {
    const e = `fallback:${n.toFixed(2)}:${t.toFixed(2)}`;
    let s = Jw.get(e);
    if (s) return s;
    const i = new Wa,
        a = i.add("root", -1, 0, 0, 0),
        o = i.add("body", a, 0, t * .4, 0),
        r = new Ls,
        l = n * .8;
    return r.bone(o).paint(10133672, {
        c2: 13159636
    }), r.lathe([
        [0, l * .9],
        [t * .1, l],
        [t * .55, l * .85],
        [t * .8, l * .6],
        [t, l * .15]
    ], {
        seg: 8,
        crease: 30
    }), r.paint(16777215, {
        team: 1
    }), r.lathe([
        [t * .42, l * .95],
        [t * .5, l * .94],
        [t * .52, l * .8]
    ], {
        seg: 8,
        cap0: !1
    }), r.bakeGrounding(t), s = {
        key: e,
        geometry: r.build(),
        rig: i,
        height: t,
        radius: n,
        scale: 1,
        stride: 2,
        triangles: r.triangleCount,
        attach: {
            chest: {
                joint: o,
                x: 0,
                y: t * .2,
                z: 0
            }
        },
        blend: () => .12,
        animate(c, f) {
            if (f.anim === "dead") {
                const d = Math.min(1, f.t / .8);
                c.rot(a, -80 * d * d, 0, 0), c.scale(a, 1 - .5 * d)
            } else f.anim === "move" ? c.pos(o, 0, Math.abs(Math.sin(f.stride * Math.PI * 2)) * .12, 0) : f.anim === "attack" ? c.rot(o, 30 * Math.sin(Math.min(1, f.p / .5) * Math.PI), 0, 0) : c.pos(o, 0, Math.sin(f.time * 2 + f.seed * 6) * .02, 0)
        }
    }, Jw.set(e, s), s
}
