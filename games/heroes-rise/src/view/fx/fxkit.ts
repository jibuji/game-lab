// GENERATED FILE — mechanical port of fx kit l8 + particles/ribbons/decals/glow/sprites + projectiles/areas/statuses/aim/ambience + $D table + cz (bundle 29406-36401).
// Source: recon/original/bundle.pretty.js lines 29406-36401
// (regenerate with: node tools/gen-art.mjs). Minified identifiers are kept
// verbatim so the bundle text stays diffable; behavior parity is the goal.
// @ts-nocheck
import { AddEquation as b0, BufferAttribute as On, BufferGeometry as Bn, ClampToEdgeWrapping as co, Color as Ut, ConeGeometry as mm, CustomBlending as Fh, CylinderGeometry as uf, DataTexture as zr, DoubleSide as fi, DynamicDrawUsage as Pi, Euler as sa, Float32BufferAttribute as Ae, GreaterDepth as ph, Group as Ji, IcosahedronGeometry as sx, InstancedBufferAttribute as Qs, InstancedBufferGeometry as Cf, InstancedInterleavedBuffer as rx, InstancedMesh as kM, InterleavedBuffer as MM, InterleavedBufferAttribute as No, LinearFilter as Ns, LinearMipmapLinearFilter as Fo, Matrix4 as Ke, Mesh as Sn, NoColorSpace as Ki, OctahedronGeometry as ix, OneFactor as Cr, OneMinusSrcAlphaFactor as mo, PlaneGeometry as Gl, Quaternion as Ri, RGBAFormat as Gs, ShaderMaterial as An, SphereGeometry as xm, UnsignedByteType as mi, Vector2 as Ee, Vector3 as dt } from "three";
import { Ke as ke, nn, un } from "../util";
import { heroes as Se, monsters as rn, vision as ui } from "../../data";
import { Vl, zf } from "../shaderKit";
import { Yt } from "../palette";
import { Qc } from "../shaderKit";

export { cz };
export { l8 };
export { Lt };
export { ws };
export { W };
export { Jr };
export { MP };
export { AP };
export { HP };
export { rz };
export { QD };
export { WD };
export { Qu };
export { Bb };
export { XM };
export { xo };
export { Xt };
export { $I };
export { $n };

const ji = 8,
    ih = 5,
    Xs = 128,
    Ft = {
        dot: 0,
        glow: 1,
        spark: 2,
        star: 3,
        smoke: 4,
        streak: 5,
        shard: 6,
        feather: 7,
        rune1: 8,
        rune2: 9,
        rune3: 10,
        ring: 11,
        flame: 12,
        leaf: 13,
        crescent: 14,
        hex: 15,
        diamond: 16,
        coin: 17,
        plus: 18,
        wisp: 19,
        arrow: 20,
        lock: 21,
        swirl: 22,
        burst: 23,
        bubble: 24,
        chevron: 25,
        ember: 26,
        frost: 27,
        smoke2: 28,
        bolt: 29,
        drop: 30,
        soft: 31,
        goose: 32,
        wave: 33,
        ink: 34,
        scale: 35,
        puff: 36,
        broadleaf: 37,
        splash: 38,
        star8: 39
    },
    Ve = n => n < 0 ? 0 : n > 1 ? 1 : n,
    Le = (n, t, e) => {
        const s = Ve((e - n) / (t - n));
        return s * s * (3 - 2 * s)
    },
    Ro = Math.PI * 2;

function yb(n) {
    return (t, e, s) => {
        const i = Math.hypot(t, e),
            a = un(t * 1.7 + 5.3, e * 1.7 + 2.1, 3, n) - .5,
            o = un(t * 4.1 + 1.3, e * 4.1 + 8.7, 2, n + 9) - .5,
            r = i + a * .7 + o * .22;
        s[0] = Le(.92, .28, r) * Le(1, .82, i), s[1] = Ve(.72 + e * .16 + a * .5 + o * .25), s[2] = 0
    }
}

function qu(n, t, e, s, i = Math.PI / 2) {
    n.beginPath();
    for (let a = 0; a < t * 2; a++) {
        const o = i + a * Math.PI / t,
            r = a % 2 === 0 ? e : s;
        a === 0 ? n.moveTo(Math.cos(o) * r, Math.sin(o) * r) : n.lineTo(Math.cos(o) * r, Math.sin(o) * r)
    }
    n.closePath()
}

function Oc(n, t, e) {
    n.lineCap = "round", n.lineJoin = "round", n.strokeStyle = "rgba(255,255,255,0.28)", n.lineWidth = t * 2.6, e(), n.stroke(), n.strokeStyle = "#fff", n.lineWidth = t, e(), n.stroke()
}

function $g(n) {
    return t => {
        const e = new ke(n);
        Oc(t, .15, () => {
            t.beginPath(), t.moveTo(0, -.62), t.lineTo(0, .62);
            const s = 2 + e.int(2);
            for (let i = 0; i < s; i++) {
                const a = e.range(-.5, .5),
                    o = e.chance(.5) ? 1 : -1,
                    r = e.range(.28, .5);
                t.moveTo(0, a), t.lineTo(o * r, a + e.range(-.3, .3)), e.chance(.5) && t.lineTo(o * r, a + e.range(-.45, .45))
            }
            e.chance(.7) && (t.moveTo(.42, .5), t.arc(0, .5, .42, 0, Math.PI * e.range(.5, 1)))
        }), t.fillStyle = "#fff";
        for (let s = 0; s < 2; s++) t.beginPath(), t.arc(e.range(-.5, .5), e.range(-.6, .6), .1, 0, Ro), t.fill()
    }
}
const vb = {
    [Ft.dot]: {
        pix: (n, t, e) => {
            const s = Math.hypot(n, t),
                i = Ve(1 - s);
            e[0] = i * i, e[1] = 1, e[2] = 0
        }
    },
    [Ft.glow]: {
        pix: (n, t, e) => {
            const s = n * n + t * t,
                i = Math.sqrt(s);
            e[0] = Ve(Math.exp(-s * 4.5) * .85 + Math.exp(-s * 30) * .5) * Le(1, .75, i), e[1] = 1, e[2] = Math.exp(-s * 34)
        }
    },
    [Ft.spark]: {
        pix: (n, t, e) => {
            const s = Math.abs(n),
                i = Math.abs(t),
                a = Math.exp(-t * t * 110) * Math.pow(Ve(1 - s), 1.8),
                o = Math.exp(-n * n * 110) * Math.pow(Ve(1 - i), 1.8),
                r = (n + t) * .7071,
                l = (n - t) * .7071,
                c = (Math.exp(-l * l * 200) * Math.pow(Ve(1 - Math.abs(r) * 2), 2) + Math.exp(-r * r * 200) * Math.pow(Ve(1 - Math.abs(l) * 2), 2)) * .7,
                f = Math.exp(-(n * n + t * t) * 11);
            e[0] = Ve(Math.max(a, o) + c + f * .9), e[1] = 1, e[2] = Ve(f * 1.2 + Math.max(a, o) * .5)
        }
    },
    [Ft.star]: {
        core: .25,
        path: (n, t) => {
            n.fillStyle = "#fff", n.shadowColor = "#fff", n.shadowBlur = 5, qu(n, 5, .9, .42), n.fill();
            const e = t.createRadialGradient(0, .1, 0, 0, 0, .95);
            e.addColorStop(0, "#fff"), e.addColorStop(1, "#b0b0b0"), t.fillStyle = e, t.fillRect(-1.2, -1.2, 2.4, 2.4)
        }
    },
    [Ft.smoke]: {
        pix: yb(11)
    },
    [Ft.smoke2]: {
        pix: yb(47)
    },
    [Ft.streak]: {
        pix: (n, t, e) => {
            const s = (n + 1) * .5,
                i = .1 + .42 * s * s,
                a = Math.exp(-(t * t) / (i * i)) * Le(-1, -.7, n) * Le(1, .72, n);
            e[0] = Ve(a * (.25 + .75 * s)), e[1] = 1, e[2] = Ve(a * s * s * .9)
        }
    },
    [Ft.shard]: {
        path: (n, t) => {
            const e = [
                    [-.55, -.5],
                    [.3, -.75],
                    [.8, -.1],
                    [.45, .62],
                    [-.3, .8],
                    [-.82, .15]
                ],
                s = (i, a) => {
                    i.beginPath(), a.forEach((o, r) => r === 0 ? i.moveTo(e[o][0], e[o][1]) : i.lineTo(e[o][0], e[o][1])), i.closePath(), i.fill()
                };
            n.fillStyle = "#fff", s(n, [0, 1, 2, 3, 4, 5]), t.fillStyle = "#8c8c8c", t.fillRect(-1.2, -1.2, 2.4, 2.4), t.fillStyle = "#ffffff", t.beginPath(), t.moveTo(-.3, .8), t.lineTo(.45, .62), t.lineTo(.05, .05), t.lineTo(-.82, .15), t.closePath(), t.fill(), t.fillStyle = "#5a5a5a", t.beginPath(), t.moveTo(-.55, -.5), t.lineTo(.3, -.75), t.lineTo(.05, .05), t.closePath(), t.fill()
        }
    },
    [Ft.feather]: {
        core: .15,
        path: (n, t) => {
            n.fillStyle = "#fff", n.beginPath(), n.moveTo(.92, 0), n.quadraticCurveTo(.35, .42, -.5, .26), n.lineTo(-.34, .08), n.lineTo(-.62, .02), n.lineTo(-.36, -.1), n.quadraticCurveTo(-.2, -.36, -.52, -.24), n.quadraticCurveTo(.35, -.42, .92, 0), n.closePath(), n.fill(), n.strokeStyle = "#fff", n.lineWidth = .08, n.beginPath(), n.moveTo(-.92, 0), n.lineTo(.8, 0), n.stroke();
            const e = t.createLinearGradient(-1, 0, 1, 0);
            e.addColorStop(0, "#9a9a9a"), e.addColorStop(1, "#ffffff"), t.fillStyle = e, t.fillRect(-1.2, -1.2, 2.4, 2.4), t.strokeStyle = "rgba(90,90,90,0.55)", t.lineWidth = .025;
            for (let s = -4; s <= 6; s++) {
                const i = s * .13;
                t.beginPath(), t.moveTo(i, 0), t.lineTo(i - .16, .4), t.moveTo(i, 0), t.lineTo(i - .16, -.4), t.stroke()
            }
            t.strokeStyle = "#fff", t.lineWidth = .04, t.beginPath(), t.moveTo(-.92, 0), t.lineTo(.8, 0), t.stroke()
        }
    },
    [Ft.rune1]: {
        core: .6,
        path: $g(3)
    },
    [Ft.rune2]: {
        core: .6,
        path: $g(18)
    },
    [Ft.rune3]: {
        core: .6,
        path: $g(77)
    },
    [Ft.ring]: {
        pix: (n, t, e) => {
            const s = Math.hypot(n, t),
                i = Math.abs(s - .76);
            e[0] = Ve(Le(.12, .04, i) + Math.exp(-i * i * 40) * .3) * Le(1, .93, s), e[1] = 1, e[2] = Le(.05, 0, i) * .6
        }
    },
    [Ft.flame]: {
        pix: (n, t, e) => {
            const s = Ve((t + .92) / 1.84),
                i = (un(n * 2.2 + 3.1, t * 2.6 + 1.7, 3, 5) - .5) * .5 * s,
                a = .6 * Math.sin(Math.PI * Math.pow(s, .55)) * (1 - s * .25) + .02,
                o = Math.abs(n + i),
                r = Le(a, a * .25, o) * Le(0, .06, s) * Le(1, .9, s);
            e[0] = r, e[1] = Ve(.55 + (1 - s) * .5), e[2] = Le(a * .55, 0, o) * Ve(1 - s * 1.5) * r
        }
    },
    [Ft.leaf]: {
        core: .1,
        path: (n, t) => {
            n.fillStyle = "#fff", n.beginPath(), n.moveTo(-.85, -.1), n.quadraticCurveTo(-.1, .62, .88, .12), n.quadraticCurveTo(0, -.18, -.85, -.1), n.closePath(), n.fill();
            const e = t.createLinearGradient(0, -.3, 0, .5);
            e.addColorStop(0, "#8a8a8a"), e.addColorStop(1, "#fff"), t.fillStyle = e, t.fillRect(-1.2, -1.2, 2.4, 2.4)
        }
    },
    [Ft.crescent]: {
        pix: (n, t, e) => {
            const s = Math.hypot(n, t),
                i = Math.hypot(n - .42, t),
                a = Le(.93, .86, s),
                o = Le(.8, .9, i),
                r = a * o;
            e[0] = r, e[1] = 1, e[2] = r * Le(.6, .9, s) * .8
        }
    },
    [Ft.hex]: {
        core: .4,
        path: n => {
            n.fillStyle = "rgba(255,255,255,0.16)", qu(n, 3, .86, .86, Math.PI / 2), n.fill(), Oc(n, .14, () => qu(n, 3, .78, .78, Math.PI / 2))
        }
    },
    [Ft.diamond]: {
        pix: (n, t, e) => {
            const s = Math.abs(n) / .5 + Math.abs(t) / .92,
                i = Le(1, .9, s);
            e[0] = i, e[1] = n < 0 ? t > 0 ? 1 : .62 : t > 0 ? .8 : .45, e[2] = Le(.5, 0, s) * .5
        }
    },
    [Ft.coin]: {
        path: (n, t) => {
            n.fillStyle = "#fff", n.beginPath(), n.arc(0, 0, .8, 0, Ro), n.fill(), t.fillStyle = "#c8c8c8", t.fillRect(-1.2, -1.2, 2.4, 2.4), t.fillStyle = "#8a8a8a", t.beginPath(), t.arc(0, 0, .6, 0, Ro), t.fill(), t.fillStyle = "#ffffff", qu(t, 4, .46, .17), t.fill(), t.strokeStyle = "#fff", t.lineWidth = .09, t.beginPath(), t.arc(0, 0, .7, Math.PI * .55, Math.PI * 1), t.stroke()
        }
    },
    [Ft.plus]: {
        core: .5,
        path: n => {
            n.fillStyle = "#fff", n.shadowColor = "#fff", n.shadowBlur = 8;
            const t = .22;
            n.fillRect(-t, -.78, t * 2, 1.56), n.fillRect(-.78, -t, 1.56, t * 2)
        }
    },
    [Ft.wisp]: {
        pix: (n, t, e) => {
            const s = .34 * Math.sin(t * 2.6 + .4),
                i = Math.pow(Ve(1 - Math.abs(t) / .92), .8),
                a = .07 + .2 * i * (.6 + .4 * un(t * 2 + 3, .5, 2, 21)),
                o = n - s;
            e[0] = Ve(Math.exp(-(o * o) / (a * a)) * i), e[1] = Ve(.7 + t * .25), e[2] = 0
        }
    },
    [Ft.arrow]: {
        core: .5,
        path: n => {
            n.strokeStyle = "#fff", n.fillStyle = "#fff", n.lineCap = "round", n.lineWidth = .17, n.beginPath(), n.moveTo(-.8, 0), n.lineTo(.5, 0), n.stroke(), n.beginPath(), n.moveTo(.94, 0), n.lineTo(.3, .36), n.lineTo(.46, 0), n.lineTo(.3, -.36), n.closePath(), n.fill(), n.lineWidth = .13, n.beginPath();
            for (const t of [-.72, -.48]) n.moveTo(t, 0), n.lineTo(t - .16, .3), n.moveTo(t, 0), n.lineTo(t - .16, -.3);
            n.stroke()
        }
    },
    [Ft.lock]: {
        core: .5,
        path: n => {
            Oc(n, .14, () => {
                n.beginPath();
                for (let t = 0; t < 4; t++) {
                    const e = t * Math.PI / 2 + Math.PI / 4;
                    n.moveTo(Math.cos(e - .5) * .66, Math.sin(e - .5) * .66), n.arc(0, 0, .66, e - .5, e + .5);
                    const s = t * Math.PI / 2;
                    n.moveTo(Math.cos(s) * .9, Math.sin(s) * .9), n.lineTo(Math.cos(s) * .5, Math.sin(s) * .5)
                }
            }), n.fillStyle = "#fff", n.beginPath(), n.arc(0, 0, .13, 0, Ro), n.fill()
        }
    },
    [Ft.swirl]: {
        pix: (n, t, e) => {
            const s = Math.hypot(n, t),
                a = (((Math.atan2(t, n) / Ro + .5) * 2 + s * 1.9) % 1 + 1) % 1,
                o = Le(.24, .02, Math.abs(a - .5)),
                r = Le(.06, .3, s) * Le(.96, .6, s);
            e[0] = Ve(o * r), e[1] = 1, e[2] = Ve(o * o * r * .5)
        }
    },
    [Ft.burst]: {
        pix: (n, t, e) => {
            const s = Math.hypot(n, t),
                i = Math.atan2(t, n),
                o = .55 + .4 * (Math.floor((i + Math.PI) / Ro * 12 + .5) % 12 * 7919 % 13 / 13),
                r = Math.pow(Math.abs(Math.cos(i * 6)), 26) * Le(o, o * .2, s),
                l = Math.exp(-s * s * 14);
            e[0] = Ve(r * .9 + l) * Le(1, .9, s), e[1] = 1, e[2] = Ve(l * 1.1 + r * .3)
        }
    },
    [Ft.bubble]: {
        pix: (n, t, e) => {
            const s = Math.hypot(n, t),
                i = Le(.11, .02, Math.abs(s - .78)),
                a = Le(.82, .3, s) * .12,
                o = Math.exp(-((n + .38) * (n + .38) + (t - .42) * (t - .42)) * 28) * .9;
            e[0] = Ve(i * .85 + a + o) * Le(1, .9, s), e[1] = 1, e[2] = o
        }
    },
    [Ft.chevron]: {
        core: .5,
        path: n => {
            Oc(n, .22, () => {
                n.beginPath(), n.moveTo(-.4, .62), n.lineTo(.42, 0), n.lineTo(-.4, -.62)
            })
        }
    },
    [Ft.ember]: {
        pix: (n, t, e) => {
            const s = Math.hypot(n, t),
                i = un(n * 2.4 + 9.1, t * 2.4 + 4.4, 2, 31) - .5,
                a = Le(.8, .25, s + i * .6);
            e[0] = a, e[1] = 1, e[2] = Le(.45, 0, s + i * .4)
        }
    },
    [Ft.frost]: {
        core: .5,
        path: n => {
            Oc(n, .11, () => {
                n.beginPath();
                for (let t = 0; t < 6; t++) {
                    const e = t * Math.PI / 3,
                        s = Math.cos(e),
                        i = Math.sin(e);
                    n.moveTo(0, 0), n.lineTo(s * .84, i * .84);
                    for (const a of [.46, .66])
                        for (const o of [-1, 1]) {
                            const r = e + o * .9;
                            n.moveTo(s * a, i * a), n.lineTo(s * a + Math.cos(r) * .2, i * a + Math.sin(r) * .2)
                        }
                }
            })
        }
    },
    [Ft.bolt]: {
        core: .6,
        path: n => {
            Oc(n, .17, () => {
                n.beginPath(), n.moveTo(.3, .86), n.lineTo(-.3, .12), n.lineTo(.18, .02), n.lineTo(-.34, -.86)
            })
        }
    },
    [Ft.drop]: {
        pix: (n, t, e) => {
            const s = Ve((t + .85) / 1.7),
                i = .52 * Math.sqrt(Ve(1 - s)) * Le(0, .22, s) + .01,
                a = Le(i, i * .6, Math.abs(n)) * Le(1, .92, s);
            e[0] = a, e[1] = Ve(.7 + (n < 0 ? .3 : 0) * Le(.3, .1, s)), e[2] = Math.exp(-((n + .14) * (n + .14) + (t + .4) * (t + .4)) * 40) * .8
        }
    },
    [Ft.soft]: {
        pix: (n, t, e) => {
            const s = n * n + t * t;
            e[0] = Math.exp(-s * 3.2) * Le(1, .7, Math.sqrt(s)), e[1] = 1, e[2] = 0
        }
    },
    [Ft.goose]: {
        core: .22,
        path: (n, t) => {
            n.fillStyle = "#fff";
            for (const s of [1, -1]) n.beginPath(), n.moveTo(.2, .1 * s), n.quadraticCurveTo(.34, .36 * s, .2, .56 * s), n.quadraticCurveTo(.08, .8 * s, -.26, .95 * s), n.quadraticCurveTo(-.1, .72 * s, -.16, .56 * s), n.quadraticCurveTo(-.26, .4 * s, -.2, .3 * s), n.quadraticCurveTo(-.3, .22 * s, -.28, .1 * s), n.closePath(), n.fill();
            n.beginPath(), n.ellipse(-.06, 0, .36, .15, 0, 0, Ro), n.fill(), n.beginPath(), n.moveTo(-.32, .1), n.lineTo(-.62, .11), n.lineTo(-.56, 0), n.lineTo(-.62, -.11), n.lineTo(-.32, -.1), n.closePath(), n.fill(), n.beginPath(), n.moveTo(.24, .1), n.quadraticCurveTo(.5, .045, .78, .04), n.quadraticCurveTo(.87, .085, .92, .03), n.lineTo(.98, 0), n.lineTo(.92, -.03), n.quadraticCurveTo(.87, -.085, .78, -.04), n.quadraticCurveTo(.5, -.045, .24, -.1), n.closePath(), n.fill();
            const e = t.createRadialGradient(0, 0, .1, 0, 0, 1);
            e.addColorStop(0, "#ffffff"), e.addColorStop(.5, "#e8e8e8"), e.addColorStop(1, "#808080"), t.fillStyle = e, t.fillRect(-1.2, -1.2, 2.4, 2.4), t.lineCap = "round";
            for (const s of [1, -1]) {
                t.strokeStyle = "rgba(60,60,60,0.55)", t.lineWidth = .035, t.beginPath(), t.moveTo(.2, .16 * s), t.quadraticCurveTo(-.05, .2 * s, -.28, .14 * s), t.stroke(), t.strokeStyle = "rgba(70,70,70,0.5)", t.lineWidth = .022;
                for (let i = 0; i < 4; i++) {
                    const a = i / 3;
                    t.beginPath(), t.moveTo(.08 - a * .12, (.42 + a * .2) * s), t.lineTo(-.18 - a * .06, (.44 + a * .4) * s), t.stroke()
                }
            }
        }
    },
    [Ft.wave]: {
        pix: (n, t, e) => {
            const s = (o, r, l, c) => {
                    const f = n - o,
                        d = Math.atan2(t, f);
                    if (Math.abs(d) >= l) return 0;
                    const h = Math.pow(Math.cos(d / l * Math.PI * .5), .7),
                        u = Math.abs(Math.hypot(f, t) - r) / (c * h + 1e-4);
                    return Le(1, .45, u) * h
                },
                i = s(-.55, 1.36, .66, .09),
                a = s(-.62, 1.06, .5, .06);
            e[0] = Ve(i + a * .55), e[1] = 1, e[2] = Ve(i * i * .7)
        }
    },
    [Ft.ink]: {
        pix: (n, t, e) => {
            const s = Math.hypot(n, t),
                i = Math.atan2(t, n),
                a = un(n * 2.3 + 1.7, t * 2.3 + 5.1, 3, 61) - .5;
            let o = .4 + a * .26 + .05 * Math.sin(i * 5 + 1.3),
                r = 0;
            for (let l = 0; l < 5; l++) {
                const c = l / 5 * Ro + Math.sin(l * 5.3) * .4 + .3,
                    f = .14 + .26 * (.5 + .5 * Math.sin(l * 3.1 + 1));
                let d = i - c;
                d = Math.atan2(Math.sin(d), Math.cos(d)), o += f * Math.exp(-d * d * 34);
                const h = .52 + f * .95,
                    u = .045 + .03 * Math.sin(l * 2.7 + .5);
                r = Math.max(r, Le(u, u * .6, Math.hypot(n - Math.cos(c) * h, t - Math.sin(c) * h)))
            }
            r = Math.max(r, Le(o, o - .08, s));
            for (let l = 0; l < 8; l++) {
                const c = l / 8 * Ro + Math.sin(l * 7.7) * .3 + .9,
                    f = .7 + .18 * Math.sin(l * 4.3 + 2),
                    d = .025 + .035 * (.5 + .5 * Math.sin(l * 6.1));
                r = Math.max(r, Le(d, d * .6, Math.hypot(n - Math.cos(c) * f, t - Math.sin(c) * f)))
            }
            e[0] = r * Le(1, .94, s), e[1] = Ve(.78 + a * .5), e[2] = 0
        }
    },
    [Ft.scale]: {
        pix: (n, t, e) => {
            const s = (n + 1) * .5,
                i = .62 * Math.pow(Math.sin(Math.PI * Math.min(1, s * 1.08)), .75) * (1 - .3 * s) + .001,
                a = Math.abs(t) / i,
                o = Le(1, .86, a) * Le(-.98, -.9, n) * Le(.99, .9, n);
            e[0] = o, e[1] = Ve(.55 + .45 * (1 - a) - .12 * s + .25 * Le(.8, .95, a)), e[2] = Ve(Math.exp(-a * a * 30) * Le(-.6, .2, n) * .55 + Le(.82, .95, a) * o * .3)
        }
    },
    [Ft.puff]: {
        pix: (n, t, e) => {
            const s = Math.hypot(n, t),
                i = un(n * 2.1 + 3.1, t * 2.1 + 7.7, 3, 91) - .5,
                a = un(n * 5.3 + 1.9, t * 5.3 + 4.4, 2, 23) - .5,
                o = s + i * .8 + a * .3,
                r = Math.atan2(t, n),
                l = .5 + .5 * Math.sin(r * 2 + s * 9 + i * 6);
            e[0] = Le(.95, .25, o) * Le(1, .85, s), e[1] = Ve(.62 + t * .12 + l * .3 + a * .3), e[2] = Ve(Math.exp(-s * s * 9) * .35)
        }
    },
    [Ft.broadleaf]: {
        pix: (n, t, e) => {
            const s = (n + .82) / 1.74,
                i = .46 * Math.pow(Ve(Math.sin(Math.PI * Ve(s))), .85) * (1 + .15 * (.5 - Math.abs(s - .55))) + .001,
                a = Le(1, .9, Math.abs(t) / i) * Le(-.86, -.8, n) * Le(.95, .9, n),
                o = Math.exp(-t * t * 900) * Le(-.98, -.92, n) * Le(-.74, -.8, n),
                r = Math.exp(-t * t * 600),
                l = Math.abs(((n * 2.6 - Math.abs(t) * 2.2) % 1 + 1) % 1 - .5),
                c = Le(.06, 0, l) * Le(.95, .4, Math.abs(t) / i);
            e[0] = Ve(Math.max(a, o)), e[1] = Ve(.82 + .18 * (t > 0 ? 1 : .6) - r * .35 - c * .22 - (1 - Math.abs(t) / i) * .05), e[2] = 0
        }
    },
    [Ft.splash]: {
        pix: (n, t, e) => {
            const s = Math.hypot(n, t),
                i = Math.atan2(t, n),
                a = .5 + .5 * Math.sin(i * 7 + 1.3) * Math.sin(i * 3 - .4),
                o = Math.exp(-((s - .62) * (s - .62)) * 600) * Le(.2, .55, a);
            let r = 0,
                l = 0;
            for (let c = 0; c < 15; c++) {
                const f = c / 15 * Ro + Math.sin(c * 7.31) * .18,
                    d = .76 + .12 * Math.sin(c * 3.7 + .5),
                    h = .055 + .04 * (.5 + .5 * Math.sin(c * 5.13)),
                    u = n - Math.cos(f) * d,
                    m = t - Math.sin(f) * d,
                    x = Math.hypot(u, m) / h;
                r = Math.max(r, Le(1, .75, x)), l = Math.max(l, Math.exp(-(u + h * .3) * (u + h * .3) / (h * h * .08) - (m - h * .3) * (m - h * .3) / (h * h * .08)))
            }
            e[0] = Ve(Math.max(o * .75, r)), e[1] = Ve(.8 + .2 * (t > 0 ? 1 : .7)), e[2] = Ve(l * .8 + o * .2)
        }
    },
    [Ft.star8]: {
        pix: (n, t, e) => {
            const s = Math.hypot(n, t);
            let i = 0;
            for (let o = 0; o < 8; o++) {
                const r = o * Math.PI / 4 + Math.PI / 2,
                    l = o % 2 === 0 ? .96 : .56,
                    c = Math.cos(r),
                    f = Math.sin(r),
                    d = n * c + t * f;
                if (d <= 0) continue;
                const h = Math.abs(-n * f + t * c),
                    u = .16 * Ve(1 - d / l) + .004;
                i = Math.max(i, Le(u, u * .35, h) * Le(l, l * .9, d))
            }
            const a = Math.exp(-s * s * 26);
            e[0] = Ve(i + a * .85), e[1] = 1, e[2] = Ve(a * 1.1 + i * .35 * Le(.5, 0, s))
        }
    }
};

function DI() {
    const n = ji * Xs,
        t = ih * Xs,
        e = u => {
            const m = document.createElement("canvas");
            m.width = n, m.height = t;
            const x = m.getContext("2d", {
                willReadFrequently: !0
            });
            if (!x) throw new Error("2D canvas 不可用");
            return x.fillStyle = u, x.fillRect(0, 0, n, t), [m, x]
        },
        [, s] = e("#000"),
        [, i] = e("#fff"),
        a = new Uint8Array(n * t * 4),
        o = new Float32Array(ji * ih),
        r = [],
        l = Xs / 2 * .86;
    for (let u = 0; u < ji * ih; u++) {
        const m = vb[u];
        if (!m) continue;
        const x = u % ji * Xs,
            p = Math.floor(u / ji) * Xs;
        if (m.path) {
            for (const g of [s, i]) g.save(), g.beginPath(), g.rect(x, p, Xs, Xs), g.clip(), g.setTransform(l, 0, 0, -l, x + Xs / 2, p + Xs / 2);
            m.path(s, i), s.restore(), i.restore(), o[u] = m.core ?? 0
        } else m.pix && r.push(u)
    }
    const c = s.getImageData(0, 0, n, t).data,
        f = i.getImageData(0, 0, n, t).data;
    for (let u = 0; u < t; u++)
        for (let m = 0; m < n; m++) {
            const x = (u * n + m) * 4,
                p = Math.floor(u / Xs) * ji + Math.floor(m / Xs),
                g = c[x];
            a[x] = g, a[x + 1] = f[x], a[x + 2] = Math.min(255, g * g / 255 * o[p]), a[x + 3] = 255
        }
    const d = new Float32Array(3);
    for (const u of r) {
        const m = vb[u].pix,
            x = u % ji * Xs,
            p = Math.floor(u / ji) * Xs;
        for (let g = 0; g < Xs; g++)
            for (let y = 0; y < Xs; y++) {
                const v = (y + .5 - Xs / 2) / l,
                    _ = -(g + .5 - Xs / 2) / l,
                    k = ((p + g) * n + x + y) * 4;
                if (Math.abs(v) >= 1 || Math.abs(_) >= 1) {
                    a[k] = 0, a[k + 1] = 255, a[k + 2] = 0, a[k + 3] = 255;
                    continue
                }
                m(v, _, d), a[k] = Ve(d[0]) * 255, a[k + 1] = Ve(d[1]) * 255, a[k + 2] = Ve(d[2]) * 255, a[k + 3] = 255
            }
    }
    const h = new zr(a, n, t, Gs, mi);
    return h.colorSpace = Ki, h.wrapS = h.wrapT = co, h.generateMipmaps = !0, h.minFilter = Fo, h.magFilter = Ns, h.anisotropy = 2, h.needsUpdate = !0, h.name = "fx.atlas", h
}
const gx = `
  #ifdef TONE_MAPPING
  // 遮挡部分(权重 1 - fxAdd)与叠加部分(权重 fxAdd)分别映射再合成。两部分不能先混色再统一乘系数：
  // 半叠加的粒子(0 < fxAdd < 1)那样算，覆盖率趋近 0 的外圈也会带着半份亮度，叠出一块边缘生硬的死白。
  gl_FragColor = vec4(fxC, 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
  vec3 fxOver = gl_FragColor.rgb * (fxA * (1.0 - fxAdd));
  gl_FragColor = vec4(kitAdditive(fxC * (fxA * fxAdd)), 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
  gl_FragColor = vec4(fxOver + gl_FragColor.rgb, fxA * (1.0 - fxAdd));
  #else
  // HDR 路径的软上限(§7.1)：亮度 2.0 以下原样，以上平滑压向 3.2——只有小核心能明显越过 bloom 阈值 1.35，
  // 几层亮光叠在同一处也不会冲成一大团白
  float fxM = max(fxC.r, max(fxC.g, fxC.b));
  if (fxM > 2.0) fxC *= (2.0 + (fxM - 2.0) / (1.0 + (fxM - 2.0) / 1.2)) / fxM;
  gl_FragColor = vec4(fxC * fxA, fxA * (1.0 - fxAdd));
  #endif
`;

function Bh(n) {
    n.transparent = !0, n.depthWrite = !1, n.blending = Fh, n.blendEquation = b0, n.blendSrc = Cr, n.blendDst = mo, n.blendSrcAlpha = Cr, n.blendDstAlpha = mo, n.premultipliedAlpha = !0
}
const Ea = 192,
    mr = 20,
    zI = 1e9,
    Xt = {
        ring: 0,
        glow: 1,
        cone: 2,
        cracks: 3,
        rune: 4,
        telegraph: 5,
        rect: 6,
        range: 7,
        lock: 8,
        swirl: 9,
        scorch: 10,
        star: 11,
        streak: 12,
        pointer: 13,
        zone: 14,
        sigil: 15,
        coneWarn: 16,
        ink: 17,
        scroll: 18,
        rings: 19,
        shieldMark: 20,
        moon: 21
    },
    bb = {
        low: .6,
        medium: .9,
        high: 1
    },
    NI = `
uniform float uNow;
uniform float uXray;
attribute vec4 aA;
attribute vec4 aB;
attribute vec4 aT;
attribute vec4 aC0;
attribute vec4 aC1;
varying vec2 vP;
varying vec4 vT;
varying vec4 vC0;
varying vec4 vC1;
varying vec4 vW;
varying vec2 vS;
void main() {
  float age = uNow - aT.x;
  float persist = step(1e8, aT.y);
  float t = persist > 0.5 ? 0.0 : age / aT.y;
  if (age < 0.0 || t >= 1.0 || aA.w <= 0.0 || aC0.a <= 0.0 || (uXray > 0.5 && aB.w < 0.5)) {
    gl_Position = vec4(0.0, 0.0, 2.0, 1.0);
    return;
  }
  vec2 q = position.xz;
  float c = cos(aB.x);
  float s = sin(aB.x);
  vec2 l = vec2(q.x, q.y * aB.y) * aA.w;
  vec3 wp = vec3(aA.x + l.x * c - l.y * s, aA.y, aA.z + l.x * s + l.y * c);
  vP = q;
  vT = vec4(t, aB.z, aT.z, aT.w);
  vC0 = aC0;
  vC1 = aC1;
  vW = vec4(wp.xz, aA.w, aA.w * aB.y);
  vS = vec2(fract(aT.x * 17.31 + aA.x * 0.371 + aA.z * 0.113), persist);
  gl_Position = projectionMatrix * viewMatrix * vec4(wp, 1.0);
}
`,
    FI = `
uniform float uNow;
uniform float uAlpha;
uniform float uFill;
uniform float uXray;
varying vec2 vP;
varying vec4 vT;
varying vec4 vC0;
varying vec4 vC1;
varying vec4 vW;
varying vec2 vS;
${Vl}
${zf}
const float TAU = 6.2831853;
const float PI = 3.14159265;

float band(float x, float w, float aa) {
  return 1.0 - smoothstep(w - aa, w + aa, abs(x));
}
vec2 rot2(vec2 p, float a) {
  float c = cos(a);
  float s = sin(a);
  return vec2(p.x * c - p.y * s, p.x * s + p.y * c);
}
// n 角星的有符号距离(Inigo Quilez)：m ∈ [2, n]，越小角越尖
float sdStar(vec2 p, float r, float n, float m) {
  float an = PI / n;
  float en = PI / m;
  vec2 acs = vec2(cos(an), sin(an));
  vec2 ecs = vec2(cos(en), sin(en));
  float bn = mod(atan(p.x, p.y), 2.0 * an) - an;
  p = length(p) * vec2(cos(bn), abs(sin(bn)));
  p -= r * acs;
  p += ecs * clamp(-dot(p, ecs), 0.0, r * acs.y / ecs.y);
  return length(p) * sign(p.x);
}
// Voronoi：返回 (到最近特征点的距离, F2 - F1)。后者在细胞边界处为 0，用来画龟裂
vec2 voronoi(vec2 p) {
  vec2 n = floor(p);
  vec2 f = fract(p);
  float f1 = 8.0;
  float f2 = 8.0;
  for (int j = -1; j <= 1; j++) {
    for (int i = -1; i <= 1; i++) {
      vec2 g = vec2(float(i), float(j));
      vec2 rr = g + hash22(n + g) - f;
      float d = dot(rr, rr);
      if (d < f1) {
        f2 = f1;
        f1 = d;
      } else if (d < f2) {
        f2 = d;
      }
    }
  }
  f1 = sqrt(f1);
  return vec2(f1, sqrt(f2) - f1);
}
// 一圈符文：圆环切成 n 格，每格用哈希画几道短划
float runes(float r, float a, float r0, float w, float n, float seed) {
  float fr = (r - r0) / w;
  if (abs(fr) > 1.0) return 0.0;
  float cell = floor(a / TAU * n);
  float fa = fract(a / TAU * n) - 0.5;
  float h = hash12(vec2(cell, seed));
  float h2 = hash12(vec2(cell + 31.0, seed));
  float g = (1.0 - smoothstep(0.07, 0.13, abs(fa - (h - 0.5) * 0.4))) * step(abs(fr), 0.8);
  g = max(g, (1.0 - smoothstep(0.1, 0.2, abs(fr - (h2 - 0.5) * 1.2))) * step(abs(fa), 0.3) * step(0.35, h));
  g = max(g, (1.0 - smoothstep(0.1, 0.2, abs(fr + (h - 0.5)))) * step(abs(fa + 0.1), 0.22) * step(0.5, h2));
  return g * step(abs(fa), 0.4);
}

void main() {
  float t = vT.x;
  float type = vT.y;
  float p0 = vT.z;
  float p1 = vT.w;
  float persist = vS.y;
  float seed = vS.x;
  vec2 p = vP;
  vec2 wp = vW.xy;
  float r = length(p);
  float ang = atan(p.y, p.x);
  float aa = fwidth(r) * 1.2 + 1e-4;
  float now = uNow;
  // 四个输出量：
  //   fil = A 色「色块」的覆盖率(普通混合：先盖住地面再显色，亮地面上颜色才饱和)
  //   e   = A 色发光线条(叠加，可溢出 bloom)，hot = 线条里的白热部分
  //   cov = B 色深色底衬的覆盖率(线条两侧的暗晕、焦痕)
  float fil = 0.0;
  float e = 0.0;
  float hot = 0.0;
  float cov = 0.0;
  float disc = 1.0 - smoothstep(1.0 - aa * 2.0, 1.0, r);

  if (type < 0.5) {
    // ── 冲击环 ──
    float k = 1.0 - (1.0 - t) * (1.0 - t) * (1.0 - t);
    float rr = mix(p0, p1, k);
    float dir = p1 >= p0 ? 1.0 : -1.0;
    float d = (r - rr) * dir;
    float w = mix(0.26, 0.1, t);
    float front = 1.0 - smoothstep(-aa, aa, d);
    float trail = smoothstep(-w, 0.0, d);
    float body = front * trail * trail;
    float rim = band(d + 0.014, 0.014, aa);
    float halo = band(d + 0.014, 0.07, 0.035);
    float fade = 1.0 - smoothstep(0.3, 1.0, t);
    fil = body * 0.55 * fade;
    e = rim * 1.4 * fade;
    hot = rim * 0.4 * fade;
    cov = halo * 0.85 * fade;
  } else if (type < 1.5) {
    // ── 柔光斑 ──
    float g = pow(max(0.0, 1.0 - r), max(p0, 0.5));
    float f = persist > 0.5 ? 1.0 : smoothstep(0.0, 0.08, t) * (1.0 - t) * (1.0 - t);
    fil = g * f * 0.5;
    cov = g * f;
  } else if (type < 2.5) {
    // ── 扇形 ──
    float da = (abs(ang) - p0) * max(r, 0.05);
    float inside = (1.0 - smoothstep(-aa, aa, da)) * disc;
    if (p1 < 0.5) {
      // 刀气从顶点扫向外缘，随后由噪声从内向外烧尽
      float front = min(1.0, t * 3.4);
      float swept = 1.0 - smoothstep(front - 0.03, front + 0.02, r);
      float lead = band(r - front + 0.03, 0.05, 0.03) * (1.0 - smoothstep(0.3, 0.45, t));
      float n = fbm(wp * 1.25 + vec2(seed * 7.0, -now * 0.5));
      float burn = smoothstep(t * 1.3 - 0.2, t * 1.3 + 0.25, n * 0.8 + r * 0.45);
      float fill = (0.3 + 0.7 * r * r) * swept * burn * (1.0 - p1 * 2.0);
      float edge = max(band(da + 0.012, 0.014, aa), band(r - 0.975, 0.02, aa)) * swept;
      float fade = 1.0 - smoothstep(0.6, 1.0, t);
      fil = fill * 0.5 * inside * fade;
      e = (lead * 1.4 + edge * 1.3 * (0.35 + 0.65 * burn) + fill * 0.25) * inside * fade;
      hot = (lead * 0.6 + edge * 0.25 * burn) * inside * fade;
      cov = (edge * 0.7 + swept * 0.35) * inside * fade;
    } else {
      float edge = max(band(da + 0.012, 0.012, aa), band(r - 0.98, 0.016, aa));
      float flow = band(fract(r * 3.0 - now * 0.9) - 0.5, 0.05, 0.05) * 0.5 * smoothstep(0.15, 0.45, r);
      float apex = smoothstep(0.03, 0.22, r);
      fil = (0.2 + 0.3 * r * r) * inside * apex;
      e = (edge * 1.25 + flow) * inside * apex;
      hot = edge * 0.15 * inside * apex;
      cov = (0.25 + edge * 0.5) * inside * apex;
    }
  } else if (type < 3.5) {
    // ── 地裂：龟裂的碎块(Voronoi 边) + 几条放射的锯齿主裂缝，由中心向外迅速蔓延，结束时噪声溶解 ──
    float grow = min(1.0, t * 6.0 + 0.12);
    vec2 q = wp * 0.8 + seed * 13.0;
    q += (vec2(vnoise(wp * 1.7 + seed * 3.0), vnoise(wp * 1.7 + seed * 3.0 + 9.1)) - 0.5) * 0.45;
    vec2 vo = voronoi(q);
    float n1 = vnoise(wp * 2.1 + seed * 5.0);
    float n2 = vnoise(wp * 2.1 + seed * 5.0 + vec2(5.2, 1.3));
    // 中心粗、外缘细；越往外碎块越稀
    float w = mix(0.1, 0.02, smoothstep(0.0, 0.9, r));
    float sparse = 1.0 - smoothstep(0.45, 1.0, r + (n1 - 0.5) * 0.5);
    float lineA = (1.0 - smoothstep(w * 0.4, w, vo.y)) * sparse;
    float wideA = (1.0 - smoothstep(w, w * 2.8, vo.y)) * sparse;
    float kk = 2.0 + floor(seed * 2.99);
    float jag = (vnoise(vec2(r * 8.0, seed * 7.0)) - 0.5) * 0.55 + (vnoise(vec2(r * 21.0, seed * 3.0)) - 0.5) * 0.22;
    float sp = abs(sin((ang + jag + seed * 6.0) * kk));
    float hw = mix(0.04, 0.007, r) * kk / max(r, 0.06);
    float lineB = 1.0 - smoothstep(hw * 0.5, hw, sp);
    float wideB = 1.0 - smoothstep(hw, hw * 2.8, sp);
    float crack = max(lineA, lineB);
    float mask = (1.0 - smoothstep(grow - 0.3, grow, r)) * (1.0 - smoothstep(0.84, 1.0, r + (n1 - 0.5) * 0.25));
    float gone = 1.0 - smoothstep(0.72, 1.0, t + (n2 - 0.5) * 0.3);
    float heat = 1.0 - t;
    heat = 0.3 + heat * heat * 1.5 + p1;
    float flicker = 0.85 + 0.15 * sin(now * 7.0 + n1 * 30.0);
    e = crack * mask * heat * gone * flicker;
    hot = crack * mask * (1.0 - smoothstep(0.0, 0.2, t)) * 0.9;
    cov = (max(wideA, wideB) * 0.6 + (1.0 - r) * 0.15) * mask * gone;
  } else if (type < 4.5) {
    // ── 符文阵 ──
    float n = max(3.0, p0);
    float appear = persist > 0.5 ? 1.0 : smoothstep(0.0, 0.1, t) * (1.0 - smoothstep(0.65, 1.0, t));
    float grow = 1.0 - min(1.0, t * 5.0);
    float sc = persist > 0.5 ? 1.0 : 1.0 - 0.3 * grow * grow;
    vec2 ps = p / sc;
    float rs = r / sc;
    float spin = now * p1;
    float st = sdStar(rot2(ps, spin), 0.6, n, 2.0 + n * 0.1);
    float st2 = sdStar(rot2(ps, -spin * 0.7 + PI / n), 0.36, n, 2.6);
    float ln = band(rs - 0.945, 0.024, aa) + band(rs - 0.855, 0.008, aa) * 0.8 + band(rs - 0.64, 0.008, aa) * 0.7;
    ln += runes(rs, ang + PI - spin * 0.5, 0.75, 0.065, floor(n * 3.0 + 0.5), seed * 9.0) * 0.9;
    ln += (1.0 - smoothstep(0.008, 0.008 + aa * 1.5, abs(st))) * 0.95;
    ln += (1.0 - smoothstep(0.006, 0.006 + aa * 1.5, abs(st2))) * 0.6;
    float inside = 1.0 - smoothstep(0.975, 1.0, rs);
    fil = ((1.0 - rs) * 0.06 + (1.0 - smoothstep(-0.02, 0.0, st)) * 0.07 + 0.02) * appear * inside;
    e = ln * appear * inside;
    hot = ln * 0.2 * appear * inside;
    cov = (min(ln, 1.0) * 0.75 + 0.06) * appear * inside;
  } else if (type < 5.5) {
    // ── 预警圈：亮边 + 由内向外的倒计时填充 ──
    float prog = clamp(p0, 0.0, 1.0);
    float urgent = smoothstep(0.65, 1.0, prog);
    float pulse = 0.7 + 0.3 * sin(now * 14.0);
    float edge = band(r - 0.962, 0.03, aa);
    float inner = 1.0 - smoothstep(prog - aa, prog + aa, r);
    float lead = band(r - prog + 0.012, 0.016, aa) * step(0.03, prog) * (1.0 - step(0.985, prog));
    // §7.1：边线实(0.9)、填充淡(0.18~0.28)，倒计时由内向外推进，快到点时边线加速闪。
    // 只有一道外沿边线：不画刻度；推进的前沿只留一条很淡的线(读成填充的边，不是第二道环)——几个预警圈叠在一起时圈里的人还看得清
    fil = (0.07 + inner * (0.12 + 0.05 * r + 0.06 * urgent * pulse)) * disc;
    e = (edge * (1.1 + 0.45 * pulse * urgent) + lead * 0.32) * disc;
    hot = (edge * 0.18 + lead * 0.08) * disc;
    cov = (0.1 + edge * 0.6) * disc;
  } else if (type < 6.5) {
    // ── 方向条：箭身 + 箭头 + 向前流动的尖纹 ──
    float L = vW.z;
    float W = vW.w;
    float px = p.x * L;
    float py = abs(p.y) * W;
    float hl = min(W * 1.5, L * 0.6);
    float bw = W * 0.62;
    float x0 = L - hl;
    float dBody = max(py - bw, max(px - x0, -(px + L)));
    float dHead = max((py - W * (L - px) / hl) * (hl / sqrt(hl * hl + W * W)), x0 - px);
    float d = min(dBody, dHead);
    float aw = fwidth(d) * 1.2 + 1e-4;
    float inside = 1.0 - smoothstep(-aw, aw, d);
    float edge = band(d + 0.06, 0.04, aw);
    float along = (px + L) / (2.0 * L);
    float chev = band(fract((px - py * 0.9) * 0.5 - now * 1.5) - 0.5, 0.09, 0.07) * 0.5;
    float start = smoothstep(0.0, min(1.4, L * 0.5), px + L);
    fil = (0.2 + 0.3 * along * along) * inside * start;
    e = (edge * 1.2 + chev) * inside * start;
    hot = edge * 0.12 * inside * start;
    cov = (0.25 + edge * 0.5) * inside * start;
  } else if (type < 7.5) {
    // ── 细圈(射程 / 塔的攻击范围) ──
    float th = max(p0, 0.004);
    float ln = band(r - (1.0 - th * 1.5), th, aa);
    float dash = p1 > 0.5 ? 1.0 - smoothstep(0.3, 0.34, abs(fract(ang / TAU * p1 + now * 0.03) - 0.5)) : 1.0;
    float halo = smoothstep(0.72, 1.0, r) * disc;
    fil = halo * 0.16;
    e = ln * dash;
    hot = ln * dash * 0.1;
    cov = band(r - (1.0 - th * 1.5), th * 3.0, aa * 2.0) * dash * 0.7 + halo * 0.12;
  } else if (type < 8.5) {
    // ── 锁定圈 ──
    float a2 = ang + now * 1.6;
    float seg = abs(fract(a2 / TAU * 4.0) - 0.5);
    float pulse = 0.82 + 0.18 * sin(now * 6.0);
    float brack = band(r - 0.88, 0.065, aa) * (1.0 - smoothstep(0.2, 0.24, seg));
    float tw = clamp((r - 0.52) / 0.26, 0.0, 1.0) * 0.1;
    float tri = (1.0 - smoothstep(tw - 0.012, tw + 0.012, seg)) * step(0.52, r) * (1.0 - smoothstep(0.78 - aa, 0.78 + aa, r));
    float inner = band(r - 0.6, 0.012, aa) * 0.5;
    fil = (brack + tri) * 0.8 * pulse;
    e = (brack * 0.6 + tri * 0.5 + inner) * pulse;
    hot = brack * 0.2;
    cov = (band(r - 0.88, 0.11, aa) * (1.0 - smoothstep(0.22, 0.27, seg)) + tri) * 0.6;
  } else if (type < 9.5) {
    // ── 旋涡 ──
    float arms = max(1.0, p0);
    float appear = persist > 0.5 ? 1.0 : smoothstep(0.0, 0.15, t) * (1.0 - smoothstep(0.55, 1.0, t));
    float dirS = p1 >= 0.0 ? 1.0 : -1.0;
    float s = fract(ang / TAU * arms + r * p1 - now * 0.9 * dirS);
    float nz = fbm(vec2(ang * 2.0 + now * dirS, r * 5.0 - now * 1.3) + seed * 5.0);
    float arm = s * s * (1.0 - smoothstep(0.9, 1.0, s));
    float env = smoothstep(0.06, 0.35, r) * (1.0 - smoothstep(0.72, 1.0, r));
    fil = arm * env * (0.14 + 0.18 * nz) * appear;
    e = arm * arm * arm * env * 0.75 * appear;
    hot = arm * arm * arm * arm * env * 0.25 * appear;
    cov = arm * env * 0.22 * appear;
  } else if (type < 10.5) {
    // ── 焦痕 ──
    float n = fbm(wp * 1.7 + seed * 9.0);
    float blob = 1.0 - smoothstep(0.42, 0.95, r + (n - 0.5) * 0.6);
    float f = smoothstep(0.0, 0.04, t) * (1.0 - smoothstep(0.5, 1.0, t));
    cov = blob * 0.5 * f;
    if (p0 > 0.5) {
      // 湿痕上的细碎光点：哈希格子里的小亮点，各自明灭
      vec2 gq = wp * 5.0 + seed * 11.0;
      vec2 gi = floor(gq);
      vec2 gf = fract(gq) - 0.5 - (hash22(gi) - 0.5) * 0.6;
      float hs = hash12(gi + 7.0);
      float spk = (1.0 - smoothstep(0.03, 0.09, length(gf))) * step(0.55, hs);
      e = spk * blob * (1.0 - smoothstep(0.2, 1.0, t)) * (0.5 + 0.5 * sin(now * 6.0 + hs * 40.0)) * 1.6;
      hot = e * 0.3;
    } else {
      float vein = 1.0 - smoothstep(0.0, 0.07, abs(vnoise(wp * 3.1 + seed * 5.0) - vnoise(wp * 3.1 + seed * 5.0 + 3.7)));
      e = vein * blob * (1.0 - smoothstep(0.0, 0.65, t)) * (0.6 + 0.4 * sin(now * 5.0 + n * 20.0));
    }
  } else if (type < 11.5) {
    // ── 星印 ──
    float n = max(3.0, p0);
    float pop = 1.0 - pow(1.0 - min(1.0, t * 5.0), 3.0);
    float sc = persist > 0.5 ? 1.0 : mix(0.25, 1.0, pop);
    float st = sdStar(p / sc, 0.9, n, p1 > 0.0 ? p1 : 2.6) * sc;
    float outline = 1.0 - smoothstep(0.014, 0.014 + aa * 1.5, abs(st));
    float fill = 1.0 - smoothstep(-0.015, 0.0, st);
    float fade = persist > 0.5 ? 1.0 : 1.0 - smoothstep(0.25, 1.0, t);
    fil = fill * (0.35 + 0.4 * (1.0 - t)) * fade;
    e = outline * 1.3 * fade;
    hot = outline * 0.3 * fade;
    cov = (fill * 0.4 + outline * 0.5) * fade;
  } else if (type < 12.5) {
    // ── 斩痕 / 流光 ──
    float x = p.x;
    float taper = sqrt(max(0.0, 1.0 - x * x));
    float w = max(0.03, taper);
    float prof = exp(-(p.y * p.y) / (w * w) * 4.5);
    float sweep = p1 > 0.0 ? 1.0 - smoothstep(-0.2, 0.1, x + 1.0 - 2.3 * min(1.0, t * p1)) : 1.0;
    float n = p0 > 0.0 ? mix(1.0, fbm(vec2(x * vW.z * 1.4 - now * 2.2, p.y * 2.0) + seed * 5.0) * 1.7, p0) : 1.0;
    float fade = (1.0 - t) * (1.0 - t);
    fil = min(1.0, prof * taper * sweep * n) * fade * 0.85;
    e = pow(prof, 5.0) * taper * sweep * fade * 1.1;
    hot = pow(prof, 9.0) * taper * sweep * fade * 0.7;
    cov = pow(prof, 0.6) * taper * sweep * fade * 0.6;
  } else if (type < 13.5) {
    // ── 脚下指向环 ──
    float ring = band(r - 0.6, 0.022, aa);
    float ty = abs(p.y);
    float tri = (1.0 - smoothstep(-aa, aa, ty - (0.99 - p.x) * 0.62)) * smoothstep(0.7 - aa, 0.7 + aa, p.x);
    float breath = 0.85 + 0.15 * sin(now * 3.0);
    fil = tri * 0.8 * breath;
    e = (ring * 0.9 + tri * 0.5) * breath;
    hot = tri * 0.2;
    cov = (band(r - 0.6, 0.05, aa) + tri) * 0.45;
  } else if (type < 14.5) {
    // ── 持续区域边界 ──
    // 只有一道外沿边线(不再有内圈刻度环)。p0 > 0：边线断成 p0 段短划；p0 < 0：边线按 -p0 个波起伏成弧形(音波)
    float wav = p0 < -0.5 ? 0.014 * sin(ang * (-p0) + now * 1.6) : 0.0;
    float gapK = p0 > 0.5 ? 1.0 - smoothstep(0.26, 0.3, abs(fract(ang / TAU * p0 + now * 0.05) - 0.5)) : 1.0;
    float edge = band(r - 0.972 - wav, 0.022, aa) * gapK;
    float falloff = exp(-(1.0 - r) * 6.0) * disc;
    float pulse = 1.0 + 0.2 * sin(now * 4.0 + p1);
    // 沿边流动的亮段：静止的环读成「贴图」，流动的环才读成「正在生效」
    float flow = 0.75 + 0.25 * band(fract(ang / TAU * 3.0 - now * 0.35) - 0.5, 0.18, 0.12);
    fil = (falloff * 0.12 + 0.03) * disc;
    e = edge * 1.15 * pulse * flow;
    hot = edge * 0.15 * flow;
    cov = band(r - 0.972, 0.06, 0.03) * 0.7 + 0.05 * disc;
  } else if (type < 15.5) {
    // ── 纹章细环：外圈一条细带上的纹样，中心留空 ──
    float pat = floor(p0 + 0.5);
    float unfold = persist > 0.5 ? 1.0 : 1.0 - pow(1.0 - min(1.0, t * 3.0), 3.0);
    float sc = mix(clamp(p1, 0.05, 1.0), 1.0, unfold);
    vec2 ps = p / sc;
    float rs = r / sc;
    float fade = persist > 0.5 ? 1.0 : 1.0 - smoothstep(0.55, 1.0, t);
    float inside = 1.0 - smoothstep(0.985, 1.0, rs);
    float ln = band(rs - 0.955, 0.024, aa) + band(rs - 0.79, 0.013, aa) * 0.8;
    float motif = 0.0;
    if (pat < 0.5) {
      // 六角霜纹：六边形外框 + 每角一枚小冰晶(三道短划)
      float a6 = mod(ang + PI / 6.0, PI / 3.0) - PI / 6.0;
      float hexR = 0.88 * cos(PI / 6.0) / cos(a6);
      motif = band(rs - hexR, 0.016, aa);
      vec2 q = vec2(rs * cos(a6), rs * sin(a6)) - vec2(0.88, 0.0);
      float cr = length(q);
      float spokes = band(abs(sin(atan(q.y, q.x) * 3.0)), 0.22, 0.08) * (1.0 - smoothstep(0.08, 0.11, cr));
      motif = max(motif, spokes + (1.0 - smoothstep(0.02, 0.035, cr)));
    } else if (pat < 1.5) {
      // 三焰纹：三枚向外的火舌，火舌之间是短弧
      float a3 = mod(ang + PI / 3.0, 2.0 * PI / 3.0) - PI / 3.0;
      float x = rs - 0.8;
      float flame = band(a3 * (0.9 + x * 1.6), 0.1 * (1.0 - smoothstep(0.0, 0.2, x)) + 0.006, 0.02) * step(-0.05, x) * (1.0 - smoothstep(0.18, 0.21, x));
      motif = max(flame, band(rs - 0.88, 0.014, aa) * smoothstep(0.35, 0.55, abs(a3)));
    } else if (pat < 2.5) {
      // 八芒星轨：八枚尖角站在轨道上，长短相间；每 2 秒一道向外的细脉冲
      float a8 = mod(ang + PI / 8.0, PI / 4.0) - PI / 8.0;
      float k8 = mod(floor((ang + PI / 8.0) / (PI / 4.0)), 2.0);
      float len = k8 > 0.5 ? 0.09 : 0.15;
      float x = rs - 0.88;
      motif = band(a8 * 6.0, 0.09 * (1.0 - smoothstep(0.0, len, abs(x))) + 0.005, 0.03) * (1.0 - smoothstep(len - 0.01, len, abs(x)));
      float pr = fract(now * 0.5 + seed);
      float pulseR = mix(0.82, 1.0, pr);
      ln += band(rs - pulseR, 0.008, aa) * (1.0 - pr) * 0.9;
    } else {
      // 龙鳞纹：两排错开的圆头鳞片
      float row = rs > 0.88 ? 1.0 : 0.0;
      float n = 22.0;
      float u = ang / TAU * n + row * 0.5;
      float fu = fract(u) - 0.5;
      float y = (rs - mix(0.83, 0.92, row)) / 0.06;
      float sd = length(vec2(fu * 1.3, y + fu * fu * 1.4)) - 0.48;
      motif = band(sd, 0.08, 0.05) * step(abs(y), 1.3);
    }
    ln += motif;
    fil = (motif * 0.15 + band(rs - 0.875, 0.085, 0.04) * 0.1) * fade * inside;
    e = ln * fade * inside;
    hot = ln * 0.18 * fade * inside;
    cov = (min(ln, 1.0) * 0.55) * fade * inside;
  } else if (type < 16.5) {
    // ── 扇形预警：A 色画实线边与刻度，B 色是由顶点向外推进的淡填充 ──
    float da = (abs(ang) - p0) * max(r, 0.05);
    float inside = (1.0 - smoothstep(-aa, aa, da)) * disc;
    // p1 < 0：一次性贴花按自身寿命推进(预警时长 = 贴花寿命)
    float prog = p1 < 0.0 ? t : clamp(p1, 0.0, 1.0);
    float urgent = smoothstep(0.7, 1.0, prog);
    float pulse = 0.75 + 0.25 * sin(now * 16.0);
    float edge = max(band(da + 0.014, 0.014, aa), band(r - 0.975, 0.018, aa));
    float lead = band(r - prog + 0.012, 0.014, aa) * step(0.03, prog) * (1.0 - step(0.985, prog));
    float ticks = band(fract(r * 6.0) - 0.5, 0.03, 0.03) * band(abs(ang) - p0 + 0.05, 0.03, 0.02);
    float inner = 1.0 - smoothstep(prog - aa, prog + aa, r);
    float apex = smoothstep(0.02, 0.12, r);
    e = (edge * (1.05 + 0.5 * pulse * urgent) + lead * 0.8 + ticks * 0.5) * inside * apex;
    hot = (edge * 0.15 + lead * 0.2) * inside * apex;
    cov = (0.05 + inner * (0.18 + 0.08 * urgent * pulse)) * inside * apex;
  } else if (type < 17.5) {
    // ── 墨迹笔触：起笔一顿(略粗) → 行笔 → 收笔渐细出锋；越到笔尾飞白越多。墨是遮挡层(B 色)，A 色只是中线上一闪而过的寒光 ──
    float u = p.x * 0.5 + 0.5;
    float wid = (0.7 + 0.22 * exp(-u * u * 40.0) + 0.07 * sin(u * 9.0 + seed * 20.0)) * (1.0 - smoothstep(0.5, 1.0, u) * 0.88);
    wid *= smoothstep(0.0, 0.03, u);
    float edgeN = fbm(vec2(p.x * vW.z * 1.3 + seed * 17.0, p.y * 3.0 + seed * 3.0)) - 0.5;
    float d = abs(p.y) - wid * (1.0 + edgeN * 0.4);
    float body = 1.0 - smoothstep(-0.07, 0.02, d);
    float dry = fbm(vec2(p.x * vW.z * 0.9 + seed * 5.0, p.y * vW.w * 26.0 + seed * 9.0));
    float th = 0.8 - 0.34 * u - 0.14 * abs(p.y) / max(wid, 0.05);
    float gaps = smoothstep(th, th + 0.18, dry);
    float sweep = p0 > 0.0 ? 1.0 - smoothstep(-0.08, 0.03, u - min(1.0, t * p0) * 1.12) : 1.0;
    float fade = 1.0 - smoothstep(0.5, 1.0, t + (dry - 0.5) * 0.3);
    cov = body * (1.0 - gaps * 0.9) * sweep * fade;
    float line = exp(-p.y * p.y * 260.0) * sweep * (1.0 - smoothstep(0.0, 0.3, t)) * smoothstep(0.0, 0.08, u) * (1.0 - smoothstep(0.82, 1.0, u));
    e = line * p1;
    hot = line * p1 * 0.5;
  } else if (type < 18.5) {
    // ── 帛卷：帛面(B 色)由近及远铺开，前沿是一根卷轴；卷面上是 A 色(墨)的边线与几道山水细纹。寿命末尾由噪声溶解 ──
    float u = p.x * 0.5 + 0.5;
    float front = min(1.0, t / max(p0, 0.01));
    // 帛不是一把尺子：中线沿长度方向缓缓摆两道弯(四边形比帛宽 1.8 倍，留出摆动的余地)，两端收回到正中
    float sway = 0.3 * sin(u * 5.4 + seed * 6.0) * smoothstep(0.0, 0.14, u) * smoothstep(1.0, 0.88, u);
    float py = (p.y - sway) * 1.8;
    float wz = vW.z;
    float ay = abs(py);
    // 帛边不是直线：两个频率叠出来的起伏(软的织物铺在地上)
    float wob = 0.83 + 0.05 * sin(u * wz * 2.6 + seed * 20.0) + 0.025 * sin(u * wz * 7.3 + seed * 31.0);
    // 近端不是一刀齐的直边：按噪声撕出毛边，再压一根轴头(与前沿那根卷轴成对)——整条读成「手卷」而不是一块木板
    float tear = vnoise(vec2(py * 5.0 + seed * 9.0, seed * 3.0)) * 0.035 / max(wz, 0.3);
    float nearCut = smoothstep(0.0, 0.012, u - tear);
    float farCut = 1.0 - smoothstep(front - 0.006, front + 0.006, u);
    float cloth = (1.0 - smoothstep(wob - 0.07, wob, ay)) * nearCut * farCut;
    float du = 0.07 / max(wz, 0.3);
    float roll = (1.0 - smoothstep(du * 0.55, du, abs(u - front + du * 0.4))) * (1.0 - smoothstep(0.93, 1.0, ay)) * step(0.02, front);
    float rod = (1.0 - smoothstep(du * 0.4, du * 0.75, abs(u - du * 0.55))) * (1.0 - smoothstep(0.93, 1.0, ay));
    float border = band(ay - (wob - 0.13), 0.028, 0.03) * 0.35;
    // 帛边外侧一圈淡墨的投影：帛铺在浅色石板上，靠它托出轮廓
    float shade = (1.0 - smoothstep(wob, 1.0, ay)) * smoothstep(wob - 0.05, wob, ay) * nearCut * farCut;
    float xs = u * wz * 2.0;
    // 帛面向两侧边缘略微压暗(A 色是墨，压多了整条帛会发灰：只留一点)
    float aged = smoothstep(wob - 0.4, wob - 0.03, ay) * 0.09;
    // 卷面的舆图：一道蜿蜒的河、疏密不等的山形折线、零星的墨点(城邑)
    float river = band(py - 0.3 * sin(xs * 1.5 + p1) - 0.1 * sin(xs * 3.7 + p1 * 2.3), 0.05, 0.05);
    float peak = abs(fract(xs * 0.55 + p1 * 0.3) - 0.5) * 2.0;
    float hills = band(py + 0.38 - peak * 0.22, 0.04, 0.04) * step(0.25, fract(xs * 0.275 + 0.13));
    float peak2 = abs(fract(xs * 0.9 + p1 * 0.7 + 0.31) - 0.5) * 2.0;
    float hills2 = band(py - 0.46 + peak2 * 0.16, 0.035, 0.035) * step(0.45, fract(xs * 0.3 + 0.61));
    float dots = smoothstep(0.8, 0.86, vnoise(vec2(xs * 3.1 + p1, py * 4.3 + seed * 11.0)));
    float dis = vnoise(wp * 3.0 + seed * 7.0);
    float fade = 1.0 - smoothstep(0.62, 1.0, t + (dis - 0.5) * 0.35);
    cov = cloth * 0.92 * fade;
    float inked = (river * 0.6 + hills * 0.55 + hills2 * 0.45 + dots * 0.5) * (1.0 - smoothstep(0.5, 0.66, ay));
    fil = max(max(max(max(border * 0.8, inked), aged) * cloth, max(roll, rod) * 0.9), shade * 0.5) * fade;
  } else if (type < 19.5) {
    // ── 音波环：若干道同心细环，带一点细微的颤动 ──
    float n = clamp(floor(p0 + 0.5), 1.0, 5.0);
    float lw = max(0.011, 0.028 / max(vW.z, 0.1));
    float ln = 0.0;
    float hal = 0.0;
    for (int i = 0; i < 5; i++) {
      float fi = float(i);
      if (fi >= n) break;
      float rr;
      float br;
      if (persist > 0.5) {
        if (p1 > 1.5) {
          float ph = fract(now * 0.22 + fi / n + seed);
          rr = mix(0.14, 0.97, ph);
          br = smoothstep(0.0, 0.2, ph) * (1.0 - smoothstep(0.6, 1.0, ph)) * 0.6;
        } else {
          rr = 0.965 - fi * 0.2;
          br = 0.16 + 0.84 * smoothstep(fi / n, (fi + 0.6) / n, p1);
        }
      } else {
        float stg = p1 >= 0.0 ? (p1 > 0.0 ? p1 : 0.16) : -p1;
        float tt = clamp((t - fi * stg) / max(1.0 - (n - 1.0) * stg, 0.05), 0.0, 1.0);
        float k = 1.0 - (1.0 - tt) * (1.0 - tt) * (1.0 - tt);
        rr = p1 >= 0.0 ? mix(0.1, 0.975, k) : mix(0.975, 0.08, k);
        br = step(0.001, tt) * (1.0 - smoothstep(0.45, 1.0, tt));
      }
      float dd = r - rr + lw * 0.5 * sin(ang * 22.0 + now * 26.0 + fi * 2.1);
      ln += band(dd, lw, aa) * br;
      hal += band(dd, lw * 4.5, lw * 2.5) * br;
    }
    e = ln * 1.2 * disc;
    hot = ln * 0.25 * disc;
    cov = hal * 0.5 * disc;
    fil = hal * 0.06 * disc;
  } else if (type < 20.5) {
    // ── 盾印：与樊哙漆盾同形的贴地轮廓(上缘两道圆弧、中间起尖；下缘两角上收；两侧微收腰) ──
    float pop = 1.0 - pow(1.0 - min(1.0, t * 7.0), 3.0);
    float sc = persist > 0.5 ? 1.0 : mix(1.22, 1.0, pop);
    vec2 q = p / sc;
    float ym = q.x / 1.72 + 0.5;
    float sa = abs(q.y) / 0.533;
    float hwm = 0.93 + 0.07 * cos(ym * TAU);
    float topm = 0.897 + (0.1 - 0.75 * (sa - 0.45) * (sa - 0.45) + 0.2 * exp(-sa * sa * 90.0)) / 1.45;
    float botm = 0.031 + (-0.045 + 0.185 * sa * sa * sa) / 1.45;
    float d = max((sa - hwm) * 0.533, max(ym - topm, botm - ym) * 1.72);
    float ad = fwidth(d) * 1.2 + 1e-4;
    float inside = 1.0 - smoothstep(-ad, ad, d);
    float outline = band(d + 0.045, 0.042, ad);
    float inner = band(d + 0.16, 0.014, ad);
    float bq = length(q);
    float boss = band(bq - 0.15, 0.016, ad) + (1.0 - smoothstep(0.05, 0.07, bq));
    float stripe = band(abs(q.y) - 0.085, 0.011, ad) * inside * step(0.19, bq) * (1.0 - smoothstep(-0.2, -0.12, d));
    float heat = persist > 0.5 ? 0.0 : 1.0 - smoothstep(0.0, 0.25, t);
    float fade = persist > 0.5 ? 1.0 : 1.0 - smoothstep(0.5, 1.0, t + (vnoise(wp * 2.0 + seed * 7.0) - 0.5) * 0.3);
    float ln = outline + inner * 0.6 + (boss + stripe * 0.7) * p0;
    e = ln * (0.75 + p1 + heat * 0.8) * fade;
    hot = outline * heat * 0.8 * fade;
    fil = inside * (0.08 + heat * 0.25) * fade;
    cov = (inside * 0.32 + outline * 0.6) * fade;
  } else {
    // ── 圆月：月盘 + 月缘亮线 + 月晕 ──
    float mr = p0 > 0.0 ? p0 : 0.72;
    float appear = persist > 0.5 ? 1.0 : smoothstep(0.0, 0.12, t) * (1.0 - smoothstep(0.6, 1.0, t));
    float discM = 1.0 - smoothstep(mr - 0.05, mr, r);
    float mare = fbm(p * 2.6 + seed * 9.0);
    float body = discM * (0.6 + 0.4 * smoothstep(0.35, 0.7, mare)) * (0.8 + 0.2 * (1.0 - r / mr));
    float limb = band(r - (mr - 0.03), 0.02, aa);
    float halo = band(r - 0.95, 0.012, aa) * p1 + exp(-(r - mr) * 9.0) * step(mr, r) * 0.22 * disc;
    fil = body * 0.78 * appear;
    e = (limb * 0.55 + halo * 0.6 + body * 0.2) * appear;
    hot = limb * 0.1 * appear;
    cov = discM * 0.15 * appear;
  }

  float alpha = vC0.a * uAlpha;
  float m = max(vC0.r, max(vC0.g, vC0.b));
  vec3 hue = vC0.rgb / max(m, 1e-3);
  // 被挡住的部分(透视通道)只补画线条：站在预警圈里的单位身上不再蒙一层色块
  if (uXray > 0.5) {
    fil = 0.0;
    cov *= 0.0;
  }
  fil *= uFill;
  cov *= mix(1.0, uFill, 0.6);
  // 发光线条(叠加)。§7.1：线条与边缘 ≤1.6，超过的部分平滑压回
  vec3 em = (vC0.rgb * (e + hot * 0.6) + vec3(hot * m * 0.25)) * alpha;
  float emM = max(em.r, max(em.g, em.b));
  if (emM > 1.2) em *= (1.2 + (emM - 1.2) / (1.0 + (emM - 1.2) / 0.45)) / emM;
  // 色块：亮度取 A 色亮度的一部分(大面积 ≤0.9)，保持色相饱和
  float cf = clamp(fil, 0.0, 0.92) * min(alpha, 1.0) * step(1e-3, m);
  vec3 fillCol = hue * min(m * 0.55, 0.9);
  // 底衬：参数 0 = 不要底衬；其余按 0.25 + 1.3k 放大。带一点 A 色色相，深色不发灰
  float cd = vC1.a > 0.0 ? clamp(cov * (0.25 + vC1.a * 1.3), 0.0, 0.95) * min(alpha, 1.0) : 0.0;
  vec3 dark = vC1.rgb + hue * 0.12 * step(1e-3, m);
  // 先铺底衬，再在上面盖色块
  vec3 baseCol = dark * cd * (1.0 - cf) + fillCol * cf;
  float c = 1.0 - (1.0 - cd) * (1.0 - cf);
  if (c + em.r + em.g + em.b < 0.004) discard;
  #ifdef TONE_MAPPING
  // 直出屏幕(low 档)：底色与发光分别映射后再合成，半透明边缘不出亮边
  gl_FragColor = vec4(baseCol / max(c, 1e-3), 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
  vec3 baseMapped = gl_FragColor.rgb;
  gl_FragColor = vec4(kitAdditive(em), 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
  gl_FragColor = vec4(baseMapped * c + gl_FragColor.rgb, c);
  #else
  gl_FragColor = vec4(baseCol + em, c);
  #endif
}
`;
class UI {
    slot = 0;
    sys;
    constructor(t) {
        this.sys = t
    }
    o() {
        return this.sys.dirty = !0, this.slot * mr
    }
    at(t, e) {
        const s = this.sys.data,
            i = this.o();
        return s[i] = t, s[i + 2] = e, this
    }
    y(t) {
        return this.sys.data[this.o() + 1] = t, this
    }
    radius(t) {
        return this.sys.data[this.o() + 3] = t, this
    }
    rot(t, e = 1) {
        const s = this.sys.data,
            i = this.o();
        return s[i + 4] = t, s[i + 5] = e, this
    }
    params(t, e = 0) {
        const s = this.sys.data,
            i = this.o();
        return s[i + 10] = t, s[i + 11] = e, this
    }
    color(t, e = 1, s = 1) {
        const i = this.sys.data,
            a = this.o();
        return i[a + 12] = t.r * e, i[a + 13] = t.g * e, i[a + 14] = t.b * e, this.sys.baseAlpha[this.slot] = s, i[a + 15] = s * this.sys.vis[this.slot], this
    }
    alpha(t) {
        return this.sys.baseAlpha[this.slot] = t, this.sys.data[this.o() + 15] = t * this.sys.vis[this.slot], this
    }
    under(t, e) {
        const s = this.sys.data,
            i = this.o();
        return s[i + 16] = t.r, s[i + 17] = t.g, s[i + 18] = t.b, s[i + 19] = e, this
    }
    xray(t = !0) {
        return this.sys.data[this.o() + 7] = t ? 1 : 0, this
    }
    delay(t) {
        const e = this.o();
        return this.sys.data[e + 8] += t, this.sys.expire[this.slot] += t, this
    }
    follow(t) {
        return this.sys.followId[this.slot] = t, this
    }
    id() {
        return this.slot
    }
}
class OI {
    mesh;
    xrayMesh;
    now = 0;
    resolve = null;
    data = new Float32Array(Ea * mr);
    expire = new Float64Array(Ea);
    followId = new Int32Array(Ea).fill(-1);
    baseAlpha = new Float32Array(Ea);
    vis = new Float32Array(Ea).fill(1);
    dirty = !1;
    used = new Uint8Array(Ea);
    mode = new Uint8Array(Ea);
    fadeRate = new Float32Array(Ea);
    hi = 0;
    pen;
    buffer;
    geo;
    mat;
    xrayMat;
    tmp = new dt;
    xrayCount = 0;
    fill = {
        value: 1
    };
    constructor() {
        this.pen = new UI(this);
        const t = new Cf;
        t.setAttribute("position", new On(new Float32Array([-1, 0, -1, 1, 0, -1, 1, 0, 1, -1, 0, 1]), 3)), t.setIndex([0, 3, 2, 0, 2, 1]);
        const e = new rx(this.data, mr, 1);
        e.setUsage(Pi), ["aA", "aB", "aT", "aC0", "aC1"].forEach((a, o) => t.setAttribute(a, new No(e, 4, o * 4))), t.instanceCount = 0, this.geo = t, this.buffer = e;
        const s = {
                value: 0
            },
            i = a => {
                const o = new An({
                    uniforms: {
                        uNow: s,
                        uXray: {
                            value: a ? 1 : 0
                        },
                        uAlpha: {
                            value: a ? .5 : 1
                        },
                        uFill: this.fill
                    },
                    vertexShader: NI,
                    fragmentShader: FI,
                    polygonOffset: !0,
                    polygonOffsetFactor: -3,
                    polygonOffsetUnits: -3
                });
                return Bh(o), a && (o.depthFunc = ph), o
            };
        this.mat = i(!1), this.xrayMat = i(!0), this.mesh = new Sn(t, this.mat), this.mesh.name = "fx.decals", this.mesh.frustumCulled = !1, this.mesh.renderOrder = 5, this.xrayMesh = new Sn(t, this.xrayMat), this.xrayMesh.name = "fx.decals.xray", this.xrayMesh.frustumCulled = !1, this.xrayMesh.renderOrder = 5.5, this.mesh.visible = !1, this.xrayMesh.visible = !1
    }
    alloc(t, e) {
        let s = 0;
        for (; s < Ea && this.used[s];) s++;
        if (s >= Ea) {
            let o = -1,
                r = 1 / 0;
            for (let l = 0; l < Ea; l++) this.mode[l] === 0 && this.expire[l] < r && (r = this.expire[l], o = l);
            s = o < 0 ? 0 : o
        }
        this.used[s] = 1, s >= this.hi && (this.hi = s + 1);
        const i = this.data,
            a = s * mr;
        return i.fill(0, a, a + mr), i[a + 1] = .06, i[a + 5] = 1, i[a + 6] = t, i[a + 8] = this.now, i[a + 9] = e, i[a + 12] = i[a + 13] = i[a + 14] = 1, i[a + 15] = 1, this.baseAlpha[s] = 1, this.vis[s] = 1, this.followId[s] = -1, this.mode[s] = 0, this.expire[s] = this.now + e, this.dirty = !0, s
    }
    add(t, e, s, i, a) {
        const o = this.alloc(t, a),
            r = o * mr;
        return this.data[r] = e, this.data[r + 2] = s, this.data[r + 3] = i, this.pen.slot = o, this.pen
    }
    hold(t, e = .12) {
        const s = this.alloc(t, zI);
        return this.mode[s] = 1, this.vis[s] = e > 0 ? 0 : 1, this.fadeRate[s] = e > 0 ? 1 / e : 0, this.data[s * mr + 15] = 0, s
    }
    at(t) {
        return this.pen.slot = t, this.pen
    }
    release(t, e = .18) {
        if (!(t < 0 || !this.used[t] || this.mode[t] === 0)) {
            if (e <= 0) {
                this.free(t);
                return
            }
            this.mode[t] = 2, this.fadeRate[t] = 1 / e
        }
    }
    free(t) {
        this.used[t] = 0, this.mode[t] = 0, this.followId[t] = -1;
        const e = t * mr;
        this.data[e + 3] = 0, this.data[e + 7] = 0, this.dirty = !0
    }
    flush(t) {
        this.mat.uniforms.uNow.value = this.now;
        const e = this.data;
        let s = 0,
            i = 0;
        for (let a = 0; a < this.hi; a++) {
            if (!this.used[a]) continue;
            const o = a * mr,
                r = this.mode[a];
            if (r === 0) {
                if (this.now >= this.expire[a]) {
                    this.free(a);
                    continue
                }
            } else {
                const c = r === 1 ? 1 : 0;
                let f = this.vis[a];
                if (f !== c) {
                    const d = this.fadeRate[a] > 0 ? this.fadeRate[a] * t : 1;
                    f = c > f ? Math.min(1, f + d) : Math.max(0, f - d), this.vis[a] = f, e[o + 15] = this.baseAlpha[a] * f, this.dirty = !0
                }
                if (r === 2 && f <= 0) {
                    this.free(a);
                    continue
                }
            }
            const l = this.followId[a];
            l >= 0 && this.resolve && this.resolve(l, this.tmp) && (e[o] = this.tmp.x, e[o + 2] = this.tmp.z, this.dirty = !0), e[o + 7] > .5 && i++, s = a + 1
        }
        this.hi = s, this.xrayCount = i, this.geo.instanceCount = s, this.mesh.visible = s > 0, this.xrayMesh.visible = i > 0, this.dirty && (this.buffer.updateRanges.length = 0, this.buffer.needsUpdate = !0, this.dirty = !1)
    }
    setFill(t) {
        this.fill.value = t
    }
    get activeCount() {
        let t = 0;
        for (let e = 0; e < this.hi; e++) t += this.used[e];
        return t
    }
    get xrayActive() {
        return this.xrayCount
    }
    clear() {
        for (let t = 0; t < Ea; t++) this.used[t] && this.free(t);
        this.hi = 0
    }
    dispose() {
        this.geo.dispose(), this.mat.dispose(), this.xrayMat.dispose()
    }
}

function BI(n, t = !1) {
    const e = n[0].index !== null,
        s = new Set(Object.keys(n[0].attributes)),
        i = new Set(Object.keys(n[0].morphAttributes)),
        a = {},
        o = {},
        r = n[0].morphTargetsRelative,
        l = new Bn;
    let c = 0;
    for (let f = 0; f < n.length; ++f) {
        const d = n[f];
        let h = 0;
        if (e !== (d.index !== null)) return console.error("THREE.BufferGeometryUtils: .mergeGeometries() failed with geometry at index " + f + ". All geometries must have compatible attributes; make sure index attribute exists among all geometries, or in none of them."), null;
        for (const u in d.attributes) {
            if (!s.has(u)) return console.error("THREE.BufferGeometryUtils: .mergeGeometries() failed with geometry at index " + f + '. All geometries must have compatible attributes; make sure "' + u + '" attribute exists among all geometries, or in none of them.'), null;
            a[u] === void 0 && (a[u] = []), a[u].push(d.attributes[u]), h++
        }
        if (h !== s.size) return console.error("THREE.BufferGeometryUtils: .mergeGeometries() failed with geometry at index " + f + ". Make sure all geometries have the same number of attributes."), null;
        if (r !== d.morphTargetsRelative) return console.error("THREE.BufferGeometryUtils: .mergeGeometries() failed with geometry at index " + f + ". .morphTargetsRelative must be consistent throughout all geometries."), null;
        for (const u in d.morphAttributes) {
            if (!i.has(u)) return console.error("THREE.BufferGeometryUtils: .mergeGeometries() failed with geometry at index " + f + ".  .morphAttributes must be consistent throughout all geometries."), null;
            o[u] === void 0 && (o[u] = []), o[u].push(d.morphAttributes[u])
        }
        if (t) {
            let u;
            if (e) u = d.index.count;
            else if (d.attributes.position !== void 0) u = d.attributes.position.count;
            else return console.error("THREE.BufferGeometryUtils: .mergeGeometries() failed with geometry at index " + f + ". The geometry must have either an index or a position attribute"), null;
            l.addGroup(c, u, f), c += u
        }
    }
    if (e) {
        let f = 0;
        const d = [];
        for (let h = 0; h < n.length; ++h) {
            const u = n[h].index;
            for (let m = 0; m < u.count; ++m) d.push(u.getX(m) + f);
            f += n[h].attributes.position.count
        }
        l.setIndex(d)
    }
    for (const f in a) {
        const d = _b(a[f]);
        if (!d) return console.error("THREE.BufferGeometryUtils: .mergeGeometries() failed while trying to merge the " + f + " attribute."), null;
        l.setAttribute(f, d)
    }
    for (const f in o) {
        const d = o[f][0].length;
        if (d === 0) break;
        l.morphAttributes = l.morphAttributes || {}, l.morphAttributes[f] = [];
        for (let h = 0; h < d; ++h) {
            const u = [];
            for (let x = 0; x < o[f].length; ++x) u.push(o[f][x][h]);
            const m = _b(u);
            if (!m) return console.error("THREE.BufferGeometryUtils: .mergeGeometries() failed while trying to merge the " + f + " morphAttribute."), null;
            l.morphAttributes[f].push(m)
        }
    }
    return l
}

function _b(n) {
    let t, e, s, i = -1,
        a = 0;
    for (let c = 0; c < n.length; ++c) {
        const f = n[c];
        if (t === void 0 && (t = f.array.constructor), t !== f.array.constructor) return console.error("THREE.BufferGeometryUtils: .mergeAttributes() failed. BufferAttribute.array must be of consistent array types across matching attributes."), null;
        if (e === void 0 && (e = f.itemSize), e !== f.itemSize) return console.error("THREE.BufferGeometryUtils: .mergeAttributes() failed. BufferAttribute.itemSize must be consistent across matching attributes."), null;
        if (s === void 0 && (s = f.normalized), s !== f.normalized) return console.error("THREE.BufferGeometryUtils: .mergeAttributes() failed. BufferAttribute.normalized must be consistent across matching attributes."), null;
        if (i === -1 && (i = f.gpuType), i !== f.gpuType) return console.error("THREE.BufferGeometryUtils: .mergeAttributes() failed. BufferAttribute.gpuType must be consistent across matching attributes."), null;
        a += f.count * e
    }
    const o = new t(a),
        r = new On(o, e, s);
    let l = 0;
    for (let c = 0; c < n.length; ++c) {
        const f = n[c];
        if (f.isInterleavedBufferAttribute) {
            const d = l / e;
            for (let h = 0, u = f.count; h < u; h++)
                for (let m = 0; m < e; m++) {
                    const x = f.getComponent(h, m);
                    r.setComponent(h + d, m, x)
                }
        } else o.set(f.array, l);
        l += f.count * e
    }
    return i !== void 0 && (r.gpuType = i), r
}
const oe = Math.PI * 2,
    HI = n => n < 0 ? 0 : n > 1 ? 1 : n,
    $I = (n, t, e) => {
        const s = HI((e - n) / (t - n));
        return s * s * (3 - 2 * s)
    },
    wb = (n, t = 1.70158) => {
        const e = n - 1;
        return 1 + e * e * ((t + 1) * e + t)
    };
class XM {
    s;
    constructor(t = 49734321) {
        this.s = t >>> 0 || 1
    }
    seed(t) {
        this.s = t >>> 0 || 1
    }
    next() {
        let t = this.s;
        return t ^= t << 13, t >>>= 0, t ^= t >>> 17, t ^= t << 5, t >>>= 0, this.s = t, t / 4294967296
    }
    range(t, e) {
        return t + (e - t) * this.next()
    }
    signed() {
        return this.next() * 2 - 1
    }
    int(t) {
        return Math.floor(this.next() * t)
    }
    chance(t) {
        return this.next() < t
    }
}
const Lt = n => new Ut(n),
    ws = {
        panyue: {
            glow: Lt(16749080),
            hot: Lt(16761934),
            deep: Lt(14243850),
            accent: Lt(15906650),
            dark: Lt(3023384)
        },
        chijin: {
            glow: Lt(16734750),
            hot: Lt(16756280),
            deep: Lt(13377042),
            accent: Lt(16749608),
            dark: Lt(2494478)
        },
        xingli: {
            glow: Lt(9225471),
            hot: Lt(15923455),
            deep: Lt(3820188),
            accent: Lt(16767370),
            dark: Lt(1317436)
        },
        fengling: {
            glow: Lt(3072150),
            hot: Lt(8320702),
            deep: Lt(2070128),
            accent: Lt(15320170),
            dark: Lt(930856)
        },
        yeque: {
            glow: Lt(9067760),
            hot: Lt(15266047),
            deep: Lt(3811960),
            accent: Lt(12577250),
            dark: Lt(920086)
        }
    },
    W = {
        white: Lt(16777215),
        warm: Lt(16764784),
        spark: Lt(16757810),
        sparkDeep: Lt(16732688),
        magic: Lt(6079743),
        magicDeep: Lt(3824895),
        crit: Lt(16765498),
        critDeep: Lt(16730640),
        heal: Lt(8257440),
        healDeep: Lt(3133552),
        gold: Lt(16765002),
        goldDeep: Lt(15768096),
        goldHot: Lt(16769658),
        dust: Lt(12101256),
        dustDark: Lt(8022614),
        rock: Lt(9076854),
        smoke: Lt(4867664),
        smokeDark: Lt(2499628),
        ember: Lt(16742972),
        frost: Lt(9428223),
        frostDeep: Lt(5217535),
        shadow: Lt(1182752),
        red: Lt(16728112),
        redDeep: Lt(11540504),
        blue: Lt(4890879),
        blueDeep: Lt(2121952),
        green: Lt(10354554),
        poison: Lt(12120160),
        poisonDeep: Lt(5216812),
        black: Lt(0),
        greenDeep: Lt(2058796),
        amber: Lt(16761418),
        violet: Lt(10514687),
        violetHot: Lt(14731519),
        violetDeep: Lt(2758232),
        abyssCyan: Lt(8384736),
        frostHot: Lt(14218495),
        emberHot: Lt(16765562),
        spore: Lt(14215328),
        moth: Lt(9433312),
        earth: Lt(10124376),
        earthDark: Lt(6179382),
        bronze: Lt(14723144),
        stringGold: Lt(16769696),
        plume: Lt(16513780),
        sand: Lt(14206106),
        sandDark: Lt(11048050),
        grass: Lt(11059296),
        grassDark: Lt(7309882),
        stone: Lt(13683908),
        stoneDark: Lt(9078400),
        silk: Lt(15787724),
        silkDark: Lt(12101246),
        cinnabar: Lt(13120042),
        ink: Lt(920086)
    },
    Mb = [{
        glow: Lt(Yt.blue.glow),
        hot: Lt(9226495),
        deep: Lt(Yt.blue.dark)
    }, {
        glow: Lt(Yt.red.glow),
        hot: Lt(16752752),
        deep: Lt(Yt.red.dark)
    }, {
        glow: Lt(Yt.neutral.glow),
        hot: Lt(16769162),
        deep: Lt(Yt.neutral.dark)
    }];

function Fa(n) {
    return Mb[n] ?? Mb[2]
}
const qe = {
        pillar: 0,
        sphere: 1,
        slash: 2,
        diamond: 3,
        arrow: 4,
        cone: 6,
        hoop: 7,
        spike: 8,
        rock: 9,
        breath: 10,
        dagger: 11,
        shield: 12
    },
    Gg = new Set([qe.spike, qe.rock]),
    sn = {
        plain: 0,
        rim: 1,
        core: 2,
        pillar: 3,
        slash: 4,
        hex: 5,
        vortex: 6,
        solid: 7,
        hoop: 8,
        breath: 9,
        plate: 10
    },
    kb = {
        0: 48,
        1: 96,
        2: 64,
        3: 96,
        4: 48,
        5: 24,
        6: 32,
        7: 64,
        8: 96,
        9: 64,
        10: 4,
        11: 24,
        12: 24
    },
    GI = 420,
    VI = `
attribute vec4 aTint;
attribute vec4 aFxp;
varying vec2 vUv;
varying vec3 vNormal;
varying vec3 vView;
varying vec3 vObj;
varying vec3 vColor;
varying vec4 vTint;
varying vec4 vFxp;
void main() {
  if (aTint.a <= 0.0) {
    gl_Position = vec4(0.0, 0.0, 2.0, 1.0);
    return;
  }
  vUv = uv;
  vObj = position;
  vColor = color;
  vTint = aTint;
  vFxp = aFxp;
  mat3 m = mat3(instanceMatrix);
  // 非均匀缩放下的法线：按各轴缩放平方修正
  vec3 s2 = vec3(dot(m[0], m[0]), dot(m[1], m[1]), dot(m[2], m[2]));
  vNormal = normalize(mat3(viewMatrix) * (m * (normal / max(s2, vec3(1e-8)))));
  vec4 mv = viewMatrix * (instanceMatrix * vec4(position, 1.0));
  vView = -mv.xyz;
  gl_Position = projectionMatrix * mv;
}
`,
    WI = `
uniform float uNow;
varying vec2 vUv;
varying vec3 vNormal;
varying vec3 vView;
varying vec3 vObj;
varying vec3 vColor;
varying vec4 vTint;
varying vec4 vFxp;
${Vl}
${zf}
const float PI = 3.14159265;
float hexEdge(vec2 p) {
  const vec2 s = vec2(1.0, 1.7320508);
  vec2 a = mod(p, s) - s * 0.5;
  vec2 b = mod(p - s * 0.5, s) - s * 0.5;
  vec2 g = abs(dot(a, a) < dot(b, b) ? a : b);
  float d = max(dot(g, s * 0.5), g.x);
  return smoothstep(0.4, 0.485, d);
}
void main() {
  float mode = floor(vFxp.x + 0.001);
  float fxAdd = clamp((vFxp.x - mode) / 0.9, 0.0, 1.0);
  float seed = vFxp.y;
  float pr = vFxp.z;
  float k = vFxp.w;
  vec3 N = normalize(vNormal);
  vec3 V = normalize(vView);
  float ndv = abs(dot(N, V));
  vec3 c = vTint.rgb * vColor;
  float a = vTint.a;
  float hot = 0.0;
  if (mode < 0.5) {
  } else if (mode < 1.5) {
    a *= min(1.0, pow(1.0 - ndv, k) * 2.2 + 0.08);
  } else if (mode < 2.5) {
    float f = pow(ndv, k);
    a *= f;
    hot = f * f * f * 0.6;
  } else if (mode < 3.5) {
    float n = fbm(vec2(vUv.x * 18.0 + seed * 31.0, vUv.y * 2.5 - uNow * 1.8));
    float fall = pow(max(0.0, 1.0 - vUv.y), k);
    a *= min(1.0, fall * (0.55 + 0.9 * n) * (0.45 + 0.55 * ndv) * 2.2) * smoothstep(0.0, 0.03, vUv.y);
    hot = fall * fall * fall * 0.3;
  } else if (mode < 4.5) {
    float v = vUv.y;
    float u = vUv.x;
    float prof = pow(v, 1.5) * (1.0 - smoothstep(0.94, 1.0, v));
    // k = 可见弧长占整段弧的比例(1 = 全弧 2.5 弧度)：按技能的扇形角裁剪
    float uu = clamp((u - 0.5) / max(k, 0.05) + 0.5, 0.0, 1.0);
    float ends = pow(max(0.0, sin(uu * PI)), 0.6);
    u = uu;
    float sw = 1.0;
    if (pr >= 0.0) {
      float h = pr * 1.8;
      sw = (1.0 - smoothstep(h - 0.06, h, u)) * smoothstep(h - 1.0, h - 0.25, u);
    }
    a *= prof * ends * sw * 1.9;
    hot = pow(v, 7.0) * ends * sw * 1.2;
  } else if (mode < 5.5) {
    vec3 d = normalize(vObj);
    vec2 hp = vec2(atan(d.z, d.x) * 2.6, asin(clamp(d.y, -1.0, 1.0)) * 3.6);
    float rim = pow(1.0 - ndv, 2.4);
    float pulse = 0.5 + 0.5 * sin(uNow * 3.0 - d.y * 5.0 + seed * 6.0);
    float cell = hexEdge(hp * 1.5);
    a *= min(1.0, rim * 1.35 + cell * (0.3 + 0.3 * pulse) * (0.5 + 0.5 * rim) + 0.07);
    hot = rim * rim * 0.3;
  } else if (mode < 6.5) {
    float n = fbm(vec2(vUv.x * 5.0 + vUv.y * k - uNow * 1.6, vUv.y * 3.0 - uNow * 2.2) + seed * 9.0);
    float th = mix(0.2, 1.0, pr);
    float body = smoothstep(th - 0.12, th + 0.18, n + (1.0 - vUv.y) * 0.5);
    a *= min(1.0, body * smoothstep(0.0, 0.08, vUv.y) * pow(max(0.0, 1.0 - vUv.y), 0.5) * (0.55 + 0.45 * ndv) * 1.4);
    hot = body * (1.0 - vUv.y) * 0.25;
  } else if (mode < 7.5) {
    float l = 0.55 + 0.45 * max(0.0, dot(N, normalize(vec3(-0.3, 0.8, 0.5))));
    c = c * l + vTint.rgb * pow(1.0 - ndv, 2.5) * 0.45;
  } else if (mode < 8.5) {
    float prof = sin(vUv.y * PI);
    a *= min(1.0, prof * prof * 2.0);
    hot = pow(prof, 6.0) * 0.5;
  } else if (mode > 9.5) {
    // 盾影：uv.x 横跨盾面、uv.y 沿长轴，四条边就是 0 / 1；包边亮、盾面淡，中央一枚盾鼻
    float ex = abs(vUv.x * 2.0 - 1.0);
    float ey = abs(vUv.y * 2.0 - 1.0);
    float rim = max(smoothstep(0.7, 0.8, ex), smoothstep(0.85, 0.9, ey));
    float inner = max(1.0 - smoothstep(0.0, 0.06, abs(ex - 0.5)), 1.0 - smoothstep(0.0, 0.035, abs(ey - 0.7))) * step(ex, 0.56) * step(ey, 0.74);
    float bd = length(vec2((vUv.x - 0.5) * 0.62, vUv.y - 0.5));
    float boss = (1.0 - smoothstep(0.0, 0.028, abs(bd - 0.1))) + (1.0 - smoothstep(0.035, 0.055, bd));
    float sheen = pr >= 0.0 ? (1.0 - smoothstep(0.0, 0.16, abs(vUv.y + ex * 0.25 - mix(-0.25, 1.35, pr)))) : 0.0;
    float fill = k * (0.6 + 0.4 * max(ex, ey)) + sheen * 0.3;
    float line = min(1.0, rim + inner * 0.55 + boss * 0.85);
    a *= min(1.0, line + fill);
    // 盾面比包边暗一档：线是亮铜色，面是半透明的深铜；最外沿再压一道深色的轮廓线，亮地面上才托得住
    c *= mix(0.45, 1.0, min(1.0, line + sheen));
    float outl = max(smoothstep(0.93, 0.975, ex), smoothstep(0.965, 0.99, ey));
    c *= 1.0 - outl * 0.85;
    hot = (rim * 0.5 + boss * 0.35 + sheen * 0.4) * (1.0 - outl);
  } else {
    // 吐息：两层反向滚动的噪声沿锥体流出；越往外越稀、边缘被侵蚀，收尾时整体由根部向外溶解
    float u = vUv.x;
    float w = vUv.y;
    float t1 = uNow * k;
    float n1 = fbm(vec2(u * 3.2 - t1, w * 7.0 + seed * 13.0));
    float n2 = fbm(vec2(u * 6.5 - t1 * 1.6 + 3.1, w * 13.0 - t1 * 0.4 + seed * 5.0));
    float n = n1 * 0.65 + n2 * 0.5;
    float th = mix(0.3, 0.85, u) + pr * 0.9 * (1.0 - u * 0.3);
    float body = smoothstep(th - 0.1, th + 0.14, n + (1.0 - u) * 0.3);
    // 丝缕：沿流动方向拉长的细纹，让气流有方向感
    float wisp = 0.4 + 0.6 * smoothstep(0.3, 0.7, fbm(vec2(u * 1.5 - t1 * 1.3, w * 22.0 + seed * 3.0)));
    float ends = smoothstep(0.0, 0.06, u) * (1.0 - smoothstep(0.75, 1.0, u + (n2 - 0.5) * 0.3));
    a *= min(1.0, body * wisp * ends * (0.25 + 0.75 * ndv) * 1.25);
    // 根部青白，向外过渡到本色
    float root = 1.0 - smoothstep(0.0, 0.45, u);
    float m0 = max(c.r, max(c.g, c.b));
    c = mix(c, vec3(0.82, 1.0, 1.0) * m0 * 1.25, root * 0.85);
    hot = root * root * body * 0.6;
  }
  float fxA = min(1.0, a);
  if (fxA < 0.004) discard;
  vec3 fxC = c * (1.0 + hot * 0.7) + vec3(hot * 0.3 * max(c.r, max(c.g, c.b)));
  // §7.1 亮度上限：大面积的壳 / 柱 / 罩 / 漩涡 / 吐息主体 ≤0.9(白热部分放宽到 1.6)，线状的斩弧 / 环箍 / 盾影 ≤1.6，
  // 小弹体与实体交给输出段的全局上限(3.2)
  float capL = (mode > 0.5 && mode < 1.5) || (mode > 2.5 && mode < 3.5) || (mode > 4.5 && mode < 6.5) || (mode > 8.5 && mode < 9.5) ? 0.9 + 0.7 * min(1.0, hot * 2.0) : (mode > 3.5 && mode < 4.5) || (mode > 7.5 && mode < 8.5) || mode > 9.5 ? 1.6 : 8.0;
  float capM = max(fxC.r, max(fxC.g, fxC.b));
  float capK = capL * 0.7;
  if (capM > capK) fxC *= (capK + (capM - capK) / (1.0 + (capM - capK) / (capL - capK))) / capM;
  ${gx}
}
`;
class Sb {
    alive = !1;
    shape = 0;
    mode = 0;
    t0 = 0;
    life = 1;
    manual = !1;
    x = 0;
    y = 0;
    z = 0;
    vx = 0;
    vy = 0;
    vz = 0;
    gravity = 0;
    sx0 = 1;
    sy0 = 1;
    sz0 = 1;
    sx1 = 1;
    sy1 = 1;
    sz1 = 1;
    ease = 1;
    rx = 0;
    ry = 0;
    rz = 0;
    wx = 0;
    wy = 0;
    wz = 0;
    r = 1;
    g = 1;
    b = 1;
    a = 1;
    fadeIn = .08;
    fadeOut = .4;
    add = 1;
    k = 2;
    progress = -1;
    seed = 0;
    followId = -1;
    at(t, e, s) {
        return this.x = t, this.y = e, this.z = s, this
    }
    vel(t, e, s, i = 0) {
        return this.vx = t, this.vy = e, this.vz = s, this.gravity = i, this
    }
    scale(t, e = t) {
        return this.sx0 = this.sy0 = this.sz0 = t, this.sx1 = this.sy1 = this.sz1 = e, this
    }
    scale3(t, e, s, i = t, a = e, o = s) {
        return this.sx0 = t, this.sy0 = e, this.sz0 = s, this.sx1 = i, this.sy1 = a, this.sz1 = o, this
    }
    rot(t, e, s) {
        return this.rx = t, this.ry = e, this.rz = s, this
    }
    spin(t, e, s) {
        return this.wx = t, this.wy = e, this.wz = s, this
    }
    color(t, e = 1, s = 1) {
        return this.r = t.r * e, this.g = t.g * e, this.b = t.b * e, this.a = s, this
    }
    fade(t, e) {
        return this.fadeIn = t, this.fadeOut = e, this
    }
    opt(t, e, s = this.ease) {
        return this.add = t, this.k = e, this.ease = s, this
    }
    follow(t) {
        return this.followId = t, this
    }
    delay(t) {
        return this.t0 += t, this
    }
}

function Ll(n, t) {
    const e = n.getAttribute("position"),
        s = new Float32Array(e.count * 3);
    for (let i = 0; i < e.count; i++) s.set(t(e.getX(i), e.getY(i), e.getZ(i), i), i * 3);
    n.setAttribute("color", new On(s, 3))
}

function Il(n) {
    return Ll(n, () => [1, 1, 1]), n
}

function jI() {
    const e = [],
        s = [],
        i = [],
        a = [];
    for (let r = 0; r <= 28; r++) {
        const l = r / 28,
            c = (l - .5) * 2.5,
            f = .36 * Math.pow(Math.sin(Math.PI * l), .7) + .01;
        for (const [d, h] of [
                [1 - f, 0],
                [1, 1]
            ]) e.push(Math.cos(c) * d, 0, Math.sin(c) * d), s.push(l, h), i.push(0, 1, 0);
        if (r < 28) {
            const d = r * 2;
            a.push(d, d + 2, d + 1, d + 1, d + 2, d + 3)
        }
    }
    const o = new Bn;
    return o.setAttribute("position", new Ae(e, 3)), o.setAttribute("uv", new Ae(s, 2)), o.setAttribute("normal", new Ae(i, 3)), o.setIndex(a), Il(o)
}

function qI() {
    const t = [],
        e = [],
        s = [],
        i = [];
    for (let o = 0; o <= 40; o++) {
        const r = o / 40 * Math.PI * 2;
        for (const [l, c] of [
                [.72, 0],
                [1, 1]
            ]) t.push(Math.cos(r) * l, 0, Math.sin(r) * l), e.push(o / 40, c), s.push(0, 1, 0);
        if (o < 40) {
            const l = o * 2;
            i.push(l, l + 2, l + 1, l + 1, l + 2, l + 3)
        }
    }
    const a = new Bn;
    return a.setAttribute("position", new Ae(t, 3)), a.setAttribute("uv", new Ae(e, 2)), a.setAttribute("normal", new Ae(s, 3)), a.setIndex(i), Il(a)
}

function XI() {
    const n = [],
        t = new uf(.03, .03, 1.45, 6, 1).toNonIndexed();
    t.rotateZ(-Math.PI / 2), t.translate(-.05, 0, 0), Ll(t, () => [.82, .76, .62]), n.push(t);
    const e = new mm(.11, .4, 6, 1).toNonIndexed();
    e.rotateZ(-Math.PI / 2), e.translate(.86, 0, 0), Ll(e, () => [1.5, 1.5, 1.5]), n.push(e);
    for (let i = 0; i < 3; i++) {
        const a = new Bn;
        a.setAttribute("position", new Ae([-.78, .03, 0, -.42, .03, 0, -.86, .19, 0, -.78, .03, 0, -.86, .19, 0, -.42, .03, 0], 3)), a.setAttribute("normal", new Ae([0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, -1, 0, 0, -1, 0, 0, -1], 3)), a.setAttribute("uv", new Ae(new Array(12).fill(0), 2)), a.rotateX(i * Math.PI * 2 / 3), Ll(a, () => [1.1, 1.1, 1.1]), n.push(a)
    }
    const s = BI(n, !1);
    for (const i of n) i.dispose();
    return s
}

function YI() {
    const n = [],
        t = [],
        e = [],
        s = [],
        i = (o, r, l, c) => {
            for (const f of [1, -1]) {
                const d = f === 1 ? [o, l, r] : [o, r, l];
                for (const h of d) n.push(h[0], f * .03, h[1]), t.push(0, f, 0), e.push(0, 0), s.push(c, c, c)
            }
        };
    for (let o = 0; o < 3; o++) {
        const r = o * Math.PI * 2 / 3,
            l = (f, d) => [Math.cos(r + d) * f, Math.sin(r + d) * f],
            c = [0, 0];
        i(c, l(.34, -.55), l(.62, .05), .75), i(c, l(.62, .05), l(.3, .6), .6), i(l(.34, -.55), l(1, .42), l(.62, .05), 1.5), i(l(.62, .05), l(1, .42), l(.72, .5), 1)
    }
    const a = new Bn;
    return a.setAttribute("position", new Ae(n, 3)), a.setAttribute("normal", new Ae(t, 3)), a.setAttribute("uv", new Ae(e, 2)), a.setAttribute("color", new Ae(s, 3)), a
}

function KI() {
    const e = [],
        s = [],
        i = [],
        a = [];
    for (let r = 0; r <= 10; r++) {
        const l = r / 10,
            c = l,
            f = .07 + .93 * Math.pow(l, .8);
        for (let d = 0; d <= 20; d++) {
            const h = d / 20,
                u = h * Math.PI * 2,
                m = Math.cos(u),
                x = Math.sin(u);
            e.push(c, m * f * .8, x * f);
            const p = new dt(-.6, m, x).normalize();
            if (i.push(p.x, p.y, p.z), s.push(l, h), r < 10 && d < 20) {
                const g = r * 21 + d;
                a.push(g, g + 20 + 1, g + 1, g + 1, g + 20 + 1, g + 20 + 2)
            }
        }
    }
    const o = new Bn;
    return o.setAttribute("position", new Ae(e, 3)), o.setAttribute("uv", new Ae(s, 2)), o.setAttribute("normal", new Ae(i, 3)), o.setIndex(a), Il(o)
}

function ZI(n) {
    const t = [],
        e = [];
    for (const [i, a, o, r] of n) {
        t.push(...i, ...a, ...o);
        for (let l = 0; l < 3; l++) e.push(r, r, r * 1.04)
    }
    const s = new Bn;
    return s.setAttribute("position", new Ae(t, 3)), s.setAttribute("uv", new Ae(new Array(t.length / 3 * 2).fill(0), 2)), s.setAttribute("color", new Ae(e, 3)), s.computeVertexNormals(), s
}

function QI() {
    const t = [
            [0, .07],
            [.08, .105],
            [.3, .125],
            [.6, .1],
            [.85, .055],
            [1, 0]
        ],
        e = [];
    for (let i = 0; i < t.length - 1; i++) {
        const [a, o] = t[i], [r, l] = t[i + 1], c = .036 * (1 - a * .8), f = .036 * (1 - r * .8);
        for (const d of [1, -1])
            for (const h of [1, -1]) {
                const u = [a + -.3, d * c, 0],
                    m = [r + -.3, d * f, 0],
                    x = [a + -.3, 0, h * o],
                    p = [r + -.3, 0, h * l],
                    g = d > 0 ? h > 0 ? 1.55 : 1.15 : h > 0 ? .95 : .75;
                d * h > 0 ? e.push([u, x, m, g], [m, x, p, g]) : e.push([u, m, x, g], [m, p, x, g])
            }
    }
    const s = (i, a, o, r, l) => {
        const c = f => [(f & 1 ? a : i) + -.3, f & 2 ? o : -o, f & 4 ? r : -r];
        for (const [f, d, h, u, m] of [
                [0, 1, 3, 2, .8],
                [4, 6, 7, 5, 1],
                [0, 4, 5, 1, .6],
                [2, 3, 7, 6, 1.2],
                [0, 2, 6, 4, .7],
                [1, 5, 7, 3, .9]
            ]) e.push([c(f), c(d), c(h), l * m], [c(f), c(h), c(u), l * m])
    };
    return s(-.045, .02, .032, .16, .62), s(-.42, -.045, .034, .04, .2), s(-.5, -.42, .05, .07, .55), ZI(e)
}
const JI = [.15, .045, .085, .1, .08, .02, -.13],
    tP = [-.045, -.03, -.012, 0, .012, .045, .14];

function Tb(n, t) {
    const e = Math.min(1, Math.max(0, t)) * (n.length - 1),
        s = Math.min(n.length - 2, Math.floor(e));
    return (n[s] + (n[s + 1] - n[s]) * (e - s)) / 1.45
}

function eP() {
    const s = [],
        i = [],
        a = [],
        o = [];
    for (let l = 0; l <= 8; l++) {
        const c = l / 8;
        for (let f = 0; f <= 12; f++) {
            const d = f / 12,
                h = Math.abs(d * 2 - 1),
                u = .31 * (.93 + .07 * Math.cos(c * Math.PI * 2)),
                m = (d * 2 - 1) * u,
                x = .031 + Tb(tP, h),
                p = .897 + Tb(JI, h),
                g = x + (p - x) * c;
            if (s.push(-.075 * (m / .31) * (m / .31), g, m), i.push(d, c), a.push(1, 0, 0), f < 12 && l < 8) {
                const y = l * 13 + f;
                o.push(y, y + 1, y + 12 + 1, y + 1, y + 12 + 2, y + 12 + 1)
            }
        }
    }
    const r = new Bn;
    return r.setAttribute("position", new Ae(s, 3)), r.setAttribute("uv", new Ae(i, 2)), r.setAttribute("normal", new Ae(a, 3)), r.setIndex(o), Il(r)
}

function YM(n, t) {
    const e = n.getAttribute("position"),
        s = new Uint8Array(e.count * 4);
    for (let i = 0; i < e.count; i++) s[i * 4 + 1] = Math.max(0, Math.min(1, t(e.getX(i), e.getY(i), e.getZ(i)))) * 255, s[i * 4 + 3] = 255;
    n.setAttribute("aFx", new On(s, 4, !0))
}

function nP() {
    const n = new mm(.5, 1, 5, 2);
    n.translate(0, .5, 0);
    const t = n.getAttribute("position");
    for (let s = 0; s < t.count; s++) {
        const i = t.getY(s);
        if (i > .02 && i < .98) {
            const a = Math.round(t.getX(s) * 100),
                o = Math.round(t.getZ(s) * 100);
            t.setX(s, t.getX(s) * (.8 + .5 * nn(a, o, 5))), t.setZ(s, t.getZ(s) * (.8 + .5 * nn(a, o, 9)))
        }
    }
    const e = n.toNonIndexed();
    return n.dispose(), e.computeVertexNormals(), Ll(e, (s, i) => {
        const a = Math.max(0, (i - .5) / .5);
        return [.15 + .85 * a, .125 + .42 * a, .11 - .02 * a]
    }), YM(e, (s, i) => Math.max(0, (i - .55) / .45) * .55), e
}

function sP() {
    const n = new ke(31),
        t = new sx(1, 0),
        e = new Map,
        s = t.getAttribute("position");
    for (let i = 0; i < s.count; i++) {
        const a = `${s.getX(i).toFixed(3)},${s.getY(i).toFixed(3)},${s.getZ(i).toFixed(3)}`;
        let o = e.get(a);
        if (!o) {
            const r = n.range(.62, 1.12);
            o = [s.getX(i) * r, s.getY(i) * r * .82, s.getZ(i) * r], e.set(a, o)
        }
        s.setXYZ(i, o[0], o[1], o[2])
    }
    return t.computeVertexNormals(), Ll(t, (i, a, o, r) => {
        const l = .14 + .05 * ((r / 3 | 0) % 3) + a * .03;
        return [l * 1.04, l, l * .94]
    }), YM(t, () => 0), t
}

function iP() {
    const n = new ix(1, 0);
    return n.scale(1, .36, .36), n.computeVertexNormals(), Ll(n, t => {
        const e = .75 + .5 * Math.max(0, t);
        return [e, e, e]
    }), n
}
const Eb = new Ri,
    Ab = new sa(0, 0, 0, "YZX"),
    gc = new dt,
    Rb = new dt,
    Cb = new Ke,
    Lb = new Ut;
class aP {
    group = new Ji;
    now = 0;
    resolve = null;
    meshes = [];
    tint = [];
    fxp = [];
    counts = [];
    pool = [];
    free = [];
    live = [];
    mat;
    litMat;
    seedN = 0;
    dummy = new Sb;
    constructor() {
        this.group.name = "fx.meshes", this.mat = new An({
            uniforms: {
                uNow: {
                    value: 0
                }
            },
            vertexShader: VI,
            fragmentShader: WI,
            vertexColors: !0,
            side: fi
        }), Bh(this.mat), this.litMat = Qc({
            vertexColors: !0,
            flat: !0,
            steps: 2,
            rim: .35,
            glowBoost: 3.2
        });
        const t = new uf(1, 1, 1, 24, 1, !0);
        t.translate(0, .5, 0);
        const e = new uf(1, .28, 1, 24, 5, !0);
        e.translate(0, .5, 0), [Il(t), Il(new xm(1, 24, 16)), jI(), iP(), XI(), YI(), Il(e), qI(), nP(), sP(), KI(), QI(), eP()].forEach((i, a) => {
            const o = kb[a],
                r = Gg.has(a),
                l = new kM(i, r ? this.litMat : this.mat, o);
            l.instanceMatrix.setUsage(Pi), l.frustumCulled = !1, l.count = 0, l.visible = !1;
            const c = new Qs(new Float32Array(o * 4), 4),
                f = new Qs(new Float32Array(o * 4), 4);
            c.setUsage(Pi), f.setUsage(Pi), r ? (l.castShadow = !0, l.receiveShadow = !0, l.setColorAt(0, Lb.setRGB(1, 1, 1)), l.instanceColor.setUsage(Pi), l.name = "fx.lit" + a) : (i.setAttribute("aTint", c), i.setAttribute("aFxp", f), l.renderOrder = 7, l.name = "fx.glow" + a), this.meshes.push(l), this.tint.push(c), this.fxp.push(f), this.counts.push(0), this.group.add(l)
        });
        for (let i = 0; i < GI; i++) {
            const a = new Sb;
            this.pool.push(a), this.free.push(a)
        }
    }
    take(t, e, s, i) {
        const a = this.free.pop();
        return a ? (a.alive = !0, a.shape = t, a.mode = e, a.t0 = this.now, a.life = s, a.manual = i, a.x = a.y = a.z = 0, a.vx = a.vy = a.vz = 0, a.gravity = 0, a.sx0 = a.sy0 = a.sz0 = a.sx1 = a.sy1 = a.sz1 = 1, a.ease = 1, a.rx = a.ry = a.rz = 0, a.wx = a.wy = a.wz = 0, a.r = a.g = a.b = 1, a.a = 1, a.fadeIn = .08, a.fadeOut = .4, a.add = 1, a.k = 2, a.progress = -1, a.seed = this.seedN = (this.seedN + .6180339) % 1, a.followId = -1, this.live.push(a), a) : this.dummy
    }
    spawn(t, e, s) {
        return this.take(t, e, s, !1)
    }
    hold(t, e) {
        return this.take(t, e, 1, !0)
    }
    release(t) {
        t && (t.alive = !1)
    }
    flush() {
        this.mat.uniforms.uNow.value = this.now;
        const t = this.counts;
        for (let i = 0; i < t.length; i++) t[i] = 0;
        const e = this.live;
        let s = 0;
        for (let i = 0; i < e.length; i++) {
            const a = e[i],
                o = this.now - a.t0,
                r = a.manual ? 0 : o / a.life;
            if (!a.alive || r >= 1) {
                a.alive = !1, this.free.push(a);
                continue
            }
            if (e[s++] = a, o < 0) continue;
            const l = a.shape,
                c = t[l];
            if (c >= kb[l]) continue;
            let f = r,
                d = 0;
            if (a.ease === 1) f = 1 - (1 - r) * (1 - r);
            else if (a.ease === 2) f = wb(Math.min(1, r * 2.2));
            else if (a.ease === 3) f = r * r;
            else if (a.ease === 4) {
                f = wb(Math.min(1, r * 4));
                const v = (r - .65) / .35;
                v > 0 && (d = v * v)
            }
            const h = a.sx0 + (a.sx1 - a.sx0) * f,
                u = a.sy0 + (a.sy1 - a.sy0) * f,
                m = a.sz0 + (a.sz1 - a.sz0) * f;
            let x = a.x + a.vx * o,
                p = a.y + a.vy * o - .5 * a.gravity * o * o,
                g = a.z + a.vz * o;
            a.followId >= 0 && this.resolve && this.resolve(a.followId, gc) && (x += gc.x, p += gc.y, g += gc.z), d > 0 && (p -= u * d * 1.05), Ab.set(a.rx + a.wx * o, a.ry + a.wy * o, a.rz + a.wz * o), Eb.setFromEuler(Ab), gc.set(x, p, g), Rb.set(h, u, m), Cb.compose(gc, Eb, Rb);
            const y = this.meshes[l];
            if (y.setMatrixAt(c, Cb), Gg.has(l)) y.setColorAt(c, Lb.setRGB(a.r, a.g, a.b));
            else {
                let v = a.a;
                if (!a.manual && (a.fadeIn > 0 && r < a.fadeIn && (v *= r / a.fadeIn), r > a.fadeOut)) {
                    const S = 1 - (r - a.fadeOut) / (1 - a.fadeOut);
                    v *= S * S
                }
                const _ = this.tint[l].array,
                    k = this.fxp[l].array,
                    M = c * 4;
                _[M] = a.r, _[M + 1] = a.g, _[M + 2] = a.b, _[M + 3] = v, k[M] = a.mode + Math.min(1, Math.max(0, a.add)) * .9, k[M + 1] = a.seed, k[M + 2] = a.progress >= 0 ? a.progress : a.progress <= -2 ? -1 : r, k[M + 3] = a.k
            }
            t[l] = c + 1
        }
        e.length = s;
        for (let i = 0; i < t.length; i++) {
            const a = this.meshes[i],
                o = t[i];
            a.count = o, a.visible = o > 0, o !== 0 && (a.instanceMatrix.needsUpdate = !0, Gg.has(i) ? a.instanceColor && (a.instanceColor.needsUpdate = !0) : (this.tint[i].needsUpdate = !0, this.fxp[i].needsUpdate = !0))
        }
    }
    get activeShapes() {
        let t = 0;
        for (const e of this.counts) e > 0 && t++;
        return t
    }
    clear() {
        for (const t of this.live) t.alive = !1
    }
    dispose() {
        for (const t of this.meshes) t.geometry.dispose(), t.dispose();
        this.mat.dispose(), this.litMat.dispose()
    }
}
const So = 28,
    Xu = 6144,
    pa = {
        billboard: 0,
        stretch: 1,
        flat: 2
    };

function $e(n) {
    const t = n.intensity ?? 1;
    return {
        sprite: n.sprite,
        sprite2: n.sprite2 ?? n.sprite,
        add: n.add ?? 1,
        c0: new Ut(n.color ?? 16777215),
        c1: new Ut(n.color2 ?? n.color ?? 16777215),
        i0: t,
        i1: n.intensity2 ?? t,
        a0: n.alpha ?? 1,
        a1: n.alpha2 ?? n.alpha ?? 1,
        fadeIn: n.fadeIn ?? .06,
        fadeOut: n.fadeOut ?? .45,
        gravity: n.gravity ?? 0,
        drag: n.drag ?? 0,
        orient: n.orient ?? pa.billboard,
        stretch: n.stretch ?? 0,
        spin: n.spin ?? 0,
        rot: n.rot ?? NaN,
        vary: n.vary ?? 0,
        scale: n.scale ?? 1,
        pull: n.pull ?? 0
    }
}
const oP = `
uniform float uNow;
uniform vec2 uAtlas;
attribute vec4 aP;
attribute vec4 aV;
attribute vec4 aM;
attribute vec4 aS;
attribute vec4 aC0;
attribute vec4 aC1;
attribute vec4 aX;
varying vec2 vUv;
varying vec4 vColor;
varying vec2 vMix;
void main() {
  float age = uNow - aP.w;
  float life = aV.w;
  float t = life > 0.0 ? age / life : 2.0;
  if (age < 0.0 || t >= 1.0) {
    gl_Position = vec4(0.0, 0.0, 2.0, 1.0);
    return;
  }
  float motion = step(3.5, aS.w);
  float orient = aS.w - motion * 4.0;
  vec3 pos;
  vec3 vel;
  float rot;
  if (motion < 0.5) {
    // 弹道：线性阻尼 + 重力(有阻尼时趋向终端速度)
    float k = aM.y;
    float g = aM.x;
    if (k > 0.001) {
      float e = exp(-k * age);
      float f = (1.0 - e) / k;
      pos = aP.xyz + aV.xyz * f;
      vel = aV.xyz * e;
      pos.y -= g * (age - f) / k;
      vel.y -= g * (1.0 - e) / k;
    } else {
      pos = aP.xyz + aV.xyz * age;
      vel = aV.xyz;
      pos.y -= 0.5 * g * age * age;
      vel.y -= g * age;
    }
    // 受重力的碎屑落到地面就停住
    if (g > 0.0) pos.y = max(pos.y, 0.05);
    rot = aM.z + aM.w * age;
  } else {
    // 环绕：半径 r0→r1，角度 θ0 + ω·age，竖直匀速(可带重力)
    float r = mix(aV.x, aV.z, t);
    float th = aM.z + aM.w * age;
    float cs = cos(th);
    float sn = sin(th);
    pos = aP.xyz + vec3(cs * r, aV.y * age - 0.5 * aM.x * age * age, sn * r);
    vel = vec3(-sn * r * aM.w + cs * (aV.z - aV.x) / life, aV.y - aM.x * age, cs * r * aM.w + sn * (aV.z - aV.x) / life);
    rot = -th;
  }
  float grow = 1.0 - (1.0 - t) * (1.0 - t);
  float size = mix(aS.x, aS.y, grow);
  float alpha = mix(aC0.a, aC1.a, t) * smoothstep(0.0, max(aX.z, 1e-4), t) * (1.0 - smoothstep(aX.w, 1.0, t));
  vec3 color = mix(aC0.rgb, aC1.rgb, t);
  vec2 corner = position.xy;
  vec4 mv;
  if (orient < 0.5) {
    float cr = cos(rot);
    float sr = sin(rot);
    mv = viewMatrix * vec4(pos, 1.0);
    mv.xy += vec2(corner.x * cr - corner.y * sr, corner.x * sr + corner.y * cr) * size;
    // 朝相机拉近半个身位(+ 样式指定的额外量)：贴近地面的公告板下半截不会被地面裁掉
    mv.z += size * 0.5 + aS.z;
  } else if (orient < 1.5) {
    mv = viewMatrix * vec4(pos, 1.0);
    vec3 vv = (viewMatrix * vec4(vel, 0.0)).xyz;
    float sp = length(vv.xy);
    vec2 d = sp > 1e-4 ? vv.xy / sp : vec2(1.0, 0.0);
    float len = size + aS.z * length(vel);
    mv.xy += d * (corner.x * len) + vec2(-d.y, d.x) * (corner.y * size);
    mv.z += size * 0.5;
  } else {
    float cr = cos(rot);
    float sr = sin(rot);
    vec2 q = vec2(corner.x * cr - corner.y * sr, corner.x * sr + corner.y * cr) * size;
    mv = viewMatrix * vec4(pos + vec3(q.x, 0.0, q.y), 1.0);
  }
  gl_Position = projectionMatrix * mv;
  float cell = aX.x;
  float cx = mod(cell, ${ji}.0);
  float cy = floor(cell / ${ji}.0);
  vUv = (vec2(cx, cy) + vec2(corner.x + 0.5, 0.5 - corner.y)) * uAtlas;
  vColor = vec4(color, alpha);
  vMix = vec2(aX.y, max(color.r, max(color.g, color.b)) * 0.85);
}
`,
    KM = `
uniform sampler2D tAtlas;
varying vec2 vUv;
varying vec4 vColor;
varying vec2 vMix;
${zf}
void main() {
  vec4 tx = texture2D(tAtlas, vUv);
  float fxA = min(1.0, tx.r * vColor.a);
  if (fxA < 0.004) discard;
  float fxAdd = vMix.x;
  // 亮核主要是把本色提亮，只掺一点白：大量粒子叠在一起时颜色不至于被冲成纯白
  vec3 fxC = vColor.rgb * (tx.g + tx.b * 0.6) + vec3(tx.b * vMix.y * 0.3);
  ${gx}
}
`;
class rP {
    mesh;
    now = 0;
    spawned = 0;
    data;
    buffer;
    geo;
    mat;
    cap;
    cursor = 0;
    dirtyStart = 0;
    dirtyCount = 0;
    rangeA = {
        start: 0,
        count: 0
    };
    rangeB = {
        start: 0,
        count: 0
    };
    rnd = new XM(5370206);
    aliveUntil = 0;
    st = $e({
        sprite: 0
    });
    r0 = 1;
    g0 = 1;
    b0 = 1;
    r1 = 1;
    g1 = 1;
    b1 = 1;
    constructor(t, e) {
        this.cap = Math.min(Xu, e), this.data = new Float32Array(Xu * So);
        const s = new Gl(1, 1),
            i = new Cf;
        i.setIndex(s.getIndex()), i.setAttribute("position", s.getAttribute("position"));
        const a = new rx(this.data, So, 1);
        a.setUsage(Pi), a.onUpload(() => {
            this.dirtyCount = 0
        }), ["aP", "aV", "aM", "aS", "aC0", "aC1", "aX"].forEach((r, l) => i.setAttribute(r, new No(a, 4, l * 4))), i.instanceCount = this.cap, this.buffer = a, this.geo = i, this.mat = new An({
            uniforms: {
                uNow: {
                    value: 0
                },
                uAtlas: {
                    value: new Ee(1 / ji, 1 / ih)
                },
                tAtlas: {
                    value: t
                }
            },
            vertexShader: oP,
            fragmentShader: KM,
            depthTest: !0
        }), Bh(this.mat), this.mesh = new Sn(i, this.mat), this.mesh.name = "fx.particles", this.mesh.frustumCulled = !1, this.mesh.renderOrder = 9
    }
    setCapacity(t) {
        this.cap = Math.max(256, Math.min(Xu, t)), this.cursor >= this.cap && (this.cursor = 0), this.geo.instanceCount = this.cap
    }
    get capacity() {
        return this.cap
    }
    use(t) {
        return this.st = t, this.r0 = t.c0.r * t.i0, this.g0 = t.c0.g * t.i0, this.b0 = t.c0.b * t.i0, this.r1 = t.c1.r * t.i1, this.g1 = t.c1.g * t.i1, this.b1 = t.c1.b * t.i1, this
    }
    tint(t, e = t) {
        const s = this.st;
        return this.r0 = t.r * s.i0, this.g0 = t.g * s.i0, this.b0 = t.b * s.i0, this.r1 = e.r * s.i1, this.g1 = e.g * s.i1, this.b1 = e.b * s.i1, this
    }
    write(t, e, s, i, a, o, r) {
        const l = this.st,
            c = this.data,
            f = this.cursor,
            d = f * So,
            h = l.vary > 0 ? 1 - l.vary * this.rnd.next() : 1;
        return c[d + 3] = this.now + r, c[d + 7] = i, this.now + r + i > this.aliveUntil && (this.aliveUntil = this.now + r + i), c[d + 8] = l.gravity, c[d + 9] = l.drag, c[d + 10] = e, c[d + 11] = s, c[d + 12] = a * l.scale, c[d + 13] = o * l.scale, c[d + 14] = l.orient === pa.stretch ? l.stretch : l.pull, c[d + 15] = t, c[d + 16] = this.r0 * h, c[d + 17] = this.g0 * h, c[d + 18] = this.b0 * h, c[d + 19] = l.a0, c[d + 20] = this.r1 * h, c[d + 21] = this.g1 * h, c[d + 22] = this.b1 * h, c[d + 23] = l.a1, c[d + 24] = l.sprite2 !== l.sprite && this.rnd.next() < .5 ? l.sprite2 : l.sprite, c[d + 25] = l.add, c[d + 26] = l.fadeIn, c[d + 27] = l.fadeOut, this.dirtyCount === 0 && (this.dirtyStart = f), this.dirtyCount < this.cap && this.dirtyCount++, this.cursor = f + 1 >= this.cap ? 0 : f + 1, this.spawned++, d
    }
    spawn(t, e, s, i, a, o, r, l, c, f = 0) {
        const d = this.st,
            h = Number.isNaN(d.rot) ? this.rnd.next() * 6.2831853 : d.rot,
            u = d.spin !== 0 ? d.spin * this.rnd.signed() : 0,
            m = this.write(d.orient, h, u, r, l, c, f),
            x = this.data;
        x[m] = t, x[m + 1] = e, x[m + 2] = s, x[m + 4] = i, x[m + 5] = a, x[m + 6] = o
    }
    orbit(t, e, s, i, a, o, r, l, c, f, d, h = 0) {
        const u = this.write(this.st.orient + 4, o, r, c, f, d, h),
            m = this.data;
        m[u] = t, m[u + 1] = e, m[u + 2] = s, m[u + 4] = i, m[u + 5] = l, m[u + 6] = a
    }
    flush() {
        this.mat.uniforms.uNow.value = this.now, this.mesh.visible = this.now < this.aliveUntil;
        const t = this.dirtyCount;
        if (t === 0) return;
        const e = this.buffer;
        if (e.updateRanges.length = 0, t < this.cap) {
            const s = this.dirtyStart + t;
            s <= this.cap ? (this.rangeA.start = this.dirtyStart * So, this.rangeA.count = t * So, e.updateRanges.push(this.rangeA)) : (this.rangeA.start = this.dirtyStart * So, this.rangeA.count = (this.cap - this.dirtyStart) * So, this.rangeB.start = 0, this.rangeB.count = (s - this.cap) * So, e.updateRanges.push(this.rangeA, this.rangeB))
        }
        e.needsUpdate = !0
    }
    liveCount() {
        const t = this.data;
        let e = 0;
        for (let s = 0; s < this.cap; s++) {
            const i = s * So,
                a = this.now - t[i + 3];
            a >= 0 && a < t[i + 7] && e++
        }
        return e
    }
    clear() {
        const t = this.data;
        for (let e = 0; e < Xu; e++) t[e * So + 7] = 0;
        this.cursor = 0, this.dirtyStart = 0, this.dirtyCount = this.cap, this.aliveUntil = 0
    }
    dispose() {
        this.geo.dispose(), this.mat.dispose()
    }
}
const Yu = 56,
    os = 16,
    Ka = 16;

function wi(n) {
    const t = n.intensity ?? 1;
    return {
        width: n.width,
        life: n.life,
        c0: new Ut(n.color),
        c1: new Ut(n.color2 ?? n.color),
        i0: t,
        i1: n.intensity2 ?? t,
        add: n.add ?? 1,
        taper: n.taper ?? 0,
        noise: n.noise ?? 0,
        flat: n.flat ? 1 : 0,
        core: n.core ?? .5,
        alpha: n.alpha ?? 1,
        step: n.step ?? .25
    }
}
class lP {
    active = !1;
    emitting = !1;
    once = !1;
    stale = !1;
    gen = 0;
    style = wi({
        width: .1,
        life: .1,
        color: 16777215
    });
    c0 = new Ut;
    c1 = new Ut;
    widthScale = 1;
    px = new Float32Array(os);
    py = new Float32Array(os);
    pz = new Float32Array(os);
    birth = new Float32Array(os);
    head = -1;
    count = 0;
    hx = 0;
    hy = 0;
    hz = 0;
    endTime = 0
}
const cP = `
attribute vec3 aTan;
attribute vec4 aRib;
attribute vec4 aCol;
attribute vec2 aFx;
varying vec4 vCol;
varying vec4 vRib;
varying vec2 vFx;
void main() {
  float side = uv.x;
  float hw = aRib.x;
  vec4 mv = viewMatrix * vec4(position, 1.0);
  if (aRib.w > 0.5) {
    vec2 t = aTan.xz;
    float l = length(t);
    t = l > 1e-5 ? t / l : vec2(1.0, 0.0);
    mv = viewMatrix * vec4(position + vec3(-t.y, 0.0, t.x) * (side * hw), 1.0);
  } else {
    vec3 tv = (viewMatrix * vec4(aTan, 0.0)).xyz;
    vec3 nv = cross(tv, mv.xyz);
    float l = length(nv);
    nv = l > 1e-6 ? nv / l : vec3(0.0, 1.0, 0.0);
    mv.xyz += nv * (side * hw);
  }
  gl_Position = projectionMatrix * mv;
  vCol = aCol;
  vRib = vec4(side, aRib.y, aRib.z, uv.y);
  vFx = aFx;
}
`,
    fP = `
uniform float uNow;
varying vec4 vCol;
varying vec4 vRib;
varying vec2 vFx;
${Vl}
${zf}
void main() {
  float v = vRib.x;
  float prof = max(0.0, 1.0 - v * v);
  float a = prof * sqrt(prof);
  if (vFx.x > 0.0) {
    // 噪声顺着带子向尾部流动，把边缘侵蚀成火舌/烟缕
    float n = fbm(vec2(vRib.y * 5.0 + vRib.w * 3.0 - uNow * 2.6, v * 1.6 + vRib.w * 7.0));
    a *= mix(1.0, smoothstep(0.25, 0.75, n + prof * 0.45 - vRib.y * 0.35), vFx.x);
  }
  float fxA = min(1.0, a * vRib.z);
  if (fxA < 0.004) discard;
  float fxAdd = vCol.a;
  float m = max(vCol.r, max(vCol.g, vCol.b));
  float core = vFx.y * prof * prof * prof;
  vec3 fxC = vCol.rgb * (1.0 + core * 0.6) + vec3(m * core * 0.3);
  ${gx}
}
`;
class dP {
    mesh;
    now = 0;
    ribbons = [];
    data;
    buffer;
    geo;
    mat;
    range = {
        start: 0,
        count: 0
    };
    lastHi = 0;
    constructor() {
        const t = Yu * os * 2;
        this.data = new Float32Array(t * Ka);
        for (let o = 0; o < Yu; o++) this.ribbons.push(new lP);
        const e = new Bn,
            s = new MM(this.data, Ka);
        s.setUsage(Pi), e.setAttribute("position", new No(s, 3, 0)), e.setAttribute("aTan", new No(s, 3, 3)), e.setAttribute("aRib", new No(s, 4, 6)), e.setAttribute("aCol", new No(s, 4, 10)), e.setAttribute("aFx", new No(s, 2, 14));
        const i = new Float32Array(t * 2),
            a = [];
        for (let o = 0; o < Yu; o++) {
            const r = o * .6180339 % 1;
            for (let l = 0; l < os; l++) {
                const c = (o * os + l) * 2;
                i[c * 2] = -1, i[c * 2 + 1] = r, i[c * 2 + 2] = 1, i[c * 2 + 3] = r, l < os - 1 && a.push(c, c + 1, c + 2, c + 1, c + 3, c + 2)
            }
        }
        e.setAttribute("uv", new On(i, 2)), e.setIndex(a), e.setDrawRange(0, 0), this.geo = e, this.buffer = s, this.mat = new An({
            uniforms: {
                uNow: {
                    value: 0
                }
            },
            vertexShader: cP,
            fragmentShader: fP,
            side: fi
        }), Bh(this.mat), this.mesh = new Sn(e, this.mat), this.mesh.name = "fx.ribbons", this.mesh.frustumCulled = !1, this.mesh.renderOrder = 8
    }
    alloc() {
        for (const t of this.ribbons)
            if (!t.active) return t.active = !0, t.stale = !1, t.once = !1, t.emitting = !0, t.count = 0, t.head = -1, t.widthScale = 1, t.gen = t.gen + 1 & 65535, t;
        return null
    }
    pushPoint(t, e, s, i, a) {
        t.head = (t.head + 1) % os, t.px[t.head] = e, t.py[t.head] = s, t.pz[t.head] = i, t.birth[t.head] = a, t.count < os - 1 && t.count++
    }
    start(t, e, s, i, a, o) {
        const r = this.alloc();
        return r ? (r.style = t, r.c0.copy(a ?? t.c0), r.c1.copy(o ?? a ?? t.c1), r.hx = e, r.hy = s, r.hz = i, this.pushPoint(r, e, s, i, this.now), this.ribbons.indexOf(r) | r.gen << 8) : -1
    }
    get(t) {
        if (t < 0) return null;
        const e = this.ribbons[t & 255];
        return e && e.active && e.gen === t >> 8 ? e : null
    }
    move(t, e, s, i) {
        const a = this.get(t);
        if (!a || !a.emitting) return;
        a.hx = e, a.hy = s, a.hz = i;
        const o = a.head,
            r = e - a.px[o],
            l = s - a.py[o],
            c = i - a.pz[o],
            f = a.style;
        (r * r + l * l + c * c > f.step * f.step || this.now - a.birth[o] > f.life / (os - 3)) && this.pushPoint(a, e, s, i, this.now)
    }
    setWidth(t, e) {
        const s = this.get(t);
        s && (s.widthScale = e)
    }
    end(t) {
        const e = this.get(t);
        !e || !e.emitting || (e.emitting = !1, e.endTime = this.now, this.pushPoint(e, e.hx, e.hy, e.hz, this.now))
    }
    trace(t, e, s, i, a, o, r, l, c, f, d = 0) {
        const h = this.alloc();
        if (!h) return;
        h.style = t, h.c0.copy(c ?? t.c0), h.c1.copy(f ?? c ?? t.c1);
        const u = os - 2;
        for (let m = 0; m <= u; m++) {
            const x = m / u;
            this.pushPoint(h, e + (a - e) * x, s + (o - s) * x + Math.sin(x * Math.PI) * d, i + (r - i) * x, this.now + l * x)
        }
        h.count = os - 1, h.hx = a, h.hy = o, h.hz = r, h.emitting = !1, h.endTime = this.now
    }
    line(t, e, s, i, a, o, r, l, c = 1) {
        const f = this.alloc();
        if (!f) return;
        f.style = t, f.c0.copy(l ?? t.c0), f.c1.copy(l ?? t.c1), f.once = !0, f.widthScale = c;
        const d = 6;
        for (let h = 0; h <= d; h++) {
            const u = h / d;
            this.pushPoint(f, e + (a - e) * u, s + (o - s) * u, i + (r - i) * u, this.now)
        }
        f.hx = a, f.hy = o, f.hz = r, f.emitting = !1
    }
    flush() {
        this.mat.uniforms.uNow.value = this.now;
        const t = this.now,
            e = this.data;
        let s = 0;
        for (let a = 0; a < Yu; a++) {
            const o = this.ribbons[a],
                r = a * os * 2 * Ka;
            if (!o.active) {
                o.stale && (e.fill(0, r, r + os * 2 * Ka), o.stale = !1, s = a + 1);
                continue
            }
            s = a + 1;
            const l = o.style,
                c = l.life;
            let f = 0,
                d = 0,
                h = 0,
                u = 0,
                m = !1;
            const x = o.count + (o.emitting ? 1 : 0);
            for (let p = 0; p < os; p++) {
                let g, y, v, _;
                if (p < x) {
                    if (o.emitting && p === 0) g = o.hx, y = o.hy, v = o.hz, _ = 0;
                    else {
                        const M = (o.head - (o.emitting ? p - 1 : p) + os * 2) % os;
                        g = o.px[M], y = o.py[M], v = o.pz[M], _ = o.once ? p / (x - 1) : (t - o.birth[M]) / c
                    }
                    _ < 1 && (m = !0), d = g, h = y, u = v
                } else g = d, y = h, v = u, _ = 2;
                const k = r + f * 2 * Ka;
                e[k] = g, e[k + 1] = y, e[k + 2] = v, e[k + 7] = _, f++
            }
            if (o.once) {
                for (let p = 0; p < os; p++) {
                    const g = r + p * 2 * Ka,
                        y = e[g + 7],
                        v = y <= 1 ? 1 : 0,
                        _ = v * Math.min(1, Math.min(y, 1 - y) * 5 + .25);
                    this.writePoint(g, o, l, p, l.width * .5 * _, v * l.alpha * o.widthScale, 0, y)
                }
                o.active = !1, o.stale = !0;
                continue
            }
            if (!m && !o.emitting) {
                o.active = !1, e.fill(0, r, r + os * 2 * Ka);
                continue
            }
            for (let p = 0; p < os; p++) {
                const g = r + p * 2 * Ka,
                    y = e[g + 7];
                if (y >= 1) {
                    this.writePoint(g, o, l, p, 0, 0, 1, 1);
                    continue
                }
                const v = y < 0 ? 0 : y,
                    _ = l.width * .5 * o.widthScale * (1 + (l.taper - 1) * v),
                    k = y < 0 ? 0 : l.alpha * (1 - v) * (1 - v * v);
                this.writePoint(g, o, l, p, _, k, v, v)
            }
        }
        const i = Math.max(s, this.lastHi);
        this.lastHi = s, this.geo.setDrawRange(0, s * (os - 1) * 6), i > 0 && (this.range.start = 0, this.range.count = i * os * 2 * Ka, this.buffer.updateRanges.length = 0, this.buffer.updateRanges.push(this.range), this.buffer.needsUpdate = !0), this.mesh.visible = s > 0
    }
    writePoint(t, e, s, i, a, o, r, l) {
        const c = this.data,
            f = 2 * Ka,
            d = i > 0 ? t - f : t,
            h = i < os - 1 ? t + f : t;
        let u = c[d] - c[h],
            m = c[d + 1] - c[h + 1],
            x = c[d + 2] - c[h + 2];
        u * u + m * m + x * x < 1e-10 && (i > 0 ? (u = c[d + 3], m = c[d + 4], x = c[d + 5]) : u = 1);
        const p = (e.c0.r + (e.c1.r - e.c0.r) * r) * (s.i0 + (s.i1 - s.i0) * r),
            g = (e.c0.g + (e.c1.g - e.c0.g) * r) * (s.i0 + (s.i1 - s.i0) * r),
            y = (e.c0.b + (e.c1.b - e.c0.b) * r) * (s.i0 + (s.i1 - s.i0) * r),
            v = c[t],
            _ = c[t + 1],
            k = c[t + 2];
        for (let M = 0; M < 2; M++) {
            const S = t + M * Ka;
            c[S] = v, c[S + 1] = _, c[S + 2] = k, c[S + 3] = u, c[S + 4] = m, c[S + 5] = x, c[S + 6] = a, c[S + 7] = l, c[S + 8] = o, c[S + 9] = s.flat, c[S + 10] = p, c[S + 11] = g, c[S + 12] = y, c[S + 13] = s.add, c[S + 14] = s.noise, c[S + 15] = s.core
        }
    }
    clear() {
        for (const t of this.ribbons) t.active && (t.stale = !0), t.active = !1
    }
    dispose() {
        this.geo.dispose(), this.mat.dispose()
    }
}
const Mt = {
        spark: $e({
            scale: 2.2,
            sprite: Ft.streak,
            orient: pa.stretch,
            add: .45,
            color: 16760896,
            color2: 16734736,
            intensity: 1.7,
            intensity2: 1.1,
            gravity: 13,
            drag: 3.2,
            stretch: .045,
            fadeIn: .01,
            fadeOut: .35
        }),
        streak: $e({
            scale: 2.5,
            sprite: Ft.streak,
            orient: pa.stretch,
            color: 16777215,
            intensity: 1.8,
            intensity2: 1,
            drag: 2.2,
            stretch: .05,
            fadeIn: .02,
            fadeOut: .35,
            add: .5
        }),
        glint: $e({
            pull: .3,
            scale: 1.4,
            sprite: Ft.spark,
            add: .55,
            color: 16777215,
            intensity: 1.7,
            intensity2: 1.1,
            drag: 2.4,
            spin: 2.5,
            fadeIn: .15,
            fadeOut: .35
        }),
        flash: $e({
            sprite: Ft.glow,
            add: .55,
            color: 16777215,
            intensity: 1.05,
            intensity2: .65,
            alpha: .9,
            fadeIn: .02,
            fadeOut: .1
        }),
        burst: $e({
            sprite: Ft.burst,
            add: .6,
            color: 16777215,
            intensity: 1.25,
            intensity2: .8,
            fadeIn: .02,
            fadeOut: .15,
            spin: .8
        }),
        dust: $e({
            sprite: Ft.smoke,
            sprite2: Ft.smoke2,
            add: 0,
            color: 12890772,
            color2: 10785394,
            alpha: .62,
            alpha2: .28,
            drag: 2.8,
            gravity: -.5,
            spin: .9,
            fadeIn: .08,
            fadeOut: .3,
            vary: .22
        }),
        smoke: $e({
            sprite: Ft.smoke,
            sprite2: Ft.smoke2,
            add: 0,
            color: 5920096,
            color2: 2762800,
            alpha: .7,
            alpha2: .3,
            drag: 1.6,
            gravity: -1.1,
            spin: .7,
            fadeIn: .1,
            fadeOut: .35,
            vary: .25
        }),
        debris: $e({
            scale: 1.2,
            sprite: Ft.shard,
            add: 0,
            color: 10720902,
            color2: 8221030,
            gravity: 22,
            drag: .5,
            spin: 10,
            fadeIn: .01,
            fadeOut: .78,
            vary: .35
        }),
        shard: $e({
            scale: 1.3,
            sprite: Ft.diamond,
            add: .35,
            color: 16777215,
            intensity: 1.8,
            intensity2: 1,
            gravity: 14,
            drag: 1.2,
            spin: 9,
            fadeIn: .01,
            fadeOut: .6,
            vary: .2
        }),
        ember: $e({
            pull: .35,
            scale: 1.6,
            sprite: Ft.ember,
            add: .55,
            color: 16756800,
            color2: 16728080,
            intensity: 1.7,
            intensity2: 1,
            gravity: -2.4,
            drag: 1.4,
            fadeIn: .05,
            fadeOut: .4,
            vary: .3
        }),
        flame: $e({
            pull: .45,
            scale: 1.15,
            sprite: Ft.flame,
            add: .2,
            color: 16756272,
            color2: 14691344,
            intensity: 1.3,
            intensity2: .9,
            gravity: -4.5,
            drag: 1.6,
            rot: 0,
            fadeIn: .1,
            fadeOut: .5,
            vary: .2
        }),
        star: $e({
            pull: .3,
            scale: 1.25,
            sprite: Ft.star,
            add: .4,
            color: 16777215,
            intensity: 1.7,
            intensity2: 1.1,
            drag: 2.2,
            spin: 3,
            fadeIn: .08,
            fadeOut: .45
        }),
        feather: $e({
            scale: 1.3,
            sprite: Ft.feather,
            add: .22,
            color: 16777215,
            color2: 13631464,
            intensity: 1.15,
            gravity: 2.4,
            drag: 2.6,
            spin: 4,
            fadeIn: .05,
            fadeOut: .6
        }),
        leaf: $e({
            scale: 1.35,
            sprite: Ft.leaf,
            add: .2,
            color: 12124120,
            color2: 6283432,
            intensity: 1.4,
            gravity: .8,
            drag: 2.2,
            spin: 6,
            fadeIn: .06,
            fadeOut: .5
        }),
        wisp: $e({
            pull: .5,
            sprite: Ft.wisp,
            sprite2: Ft.smoke,
            add: .12,
            color: 5913256,
            color2: 1708080,
            alpha: .8,
            alpha2: .3,
            gravity: -1.8,
            drag: 1.8,
            spin: 1.2,
            fadeIn: .1,
            fadeOut: .35,
            vary: .2
        }),
        coin: $e({
            scale: 1.5,
            sprite: Ft.coin,
            add: .2,
            color: 16767072,
            color2: 16760880,
            intensity: 1.5,
            gravity: 14,
            drag: 0,
            spin: 5,
            fadeIn: .02,
            fadeOut: .85
        }),
        ringB: $e({
            sprite: Ft.ring,
            add: .5,
            color: 16777215,
            intensity: 2,
            intensity2: 1,
            fadeIn: .03,
            fadeOut: .25
        }),
        plus: $e({
            pull: .4,
            scale: 1.5,
            sprite: Ft.plus,
            add: .35,
            color: 11075520,
            color2: 3727488,
            intensity: 2,
            intensity2: 1.2,
            gravity: -1.2,
            drag: 1.2,
            rot: 0,
            fadeIn: .12,
            fadeOut: .5
        }),
        hex: $e({
            scale: 1.3,
            sprite: Ft.hex,
            add: .4,
            color: 15267583,
            color2: 9423103,
            intensity: 2,
            intensity2: 1.2,
            gravity: 6,
            drag: 1.6,
            spin: 5,
            fadeIn: .02,
            fadeOut: .5
        }),
        rune: $e({
            pull: .3,
            scale: 1.4,
            sprite: Ft.rune1,
            sprite2: Ft.rune2,
            add: .45,
            color: 16777215,
            intensity: 2.1,
            intensity2: 1.2,
            gravity: -.8,
            drag: 1.5,
            rot: 0,
            fadeIn: .15,
            fadeOut: .55
        }),
        ripple: $e({
            sprite: Ft.ring,
            orient: pa.flat,
            add: .5,
            color: 16777215,
            intensity: 1.6,
            intensity2: .8,
            fadeIn: .05,
            fadeOut: .3
        }),
        drop: $e({
            scale: 1.3,
            sprite: Ft.drop,
            add: .3,
            color: 13168752,
            color2: 6269484,
            intensity: 1.4,
            gravity: 16,
            drag: .8,
            rot: 0,
            fadeIn: .02,
            fadeOut: .7
        }),
        frost: $e({
            pull: .3,
            scale: 1.4,
            sprite: Ft.frost,
            add: .45,
            color: 15268095,
            color2: 8376575,
            intensity: 2,
            intensity2: 1.1,
            gravity: .6,
            drag: 2,
            spin: 2,
            fadeIn: .12,
            fadeOut: .5
        }),
        crescent: $e({
            sprite: Ft.crescent,
            add: .4,
            color: 16777215,
            intensity: 1.6,
            intensity2: .9,
            fadeIn: .03,
            fadeOut: .2
        }),
        arrow: $e({
            scale: 1.4,
            sprite: Ft.arrow,
            orient: pa.stretch,
            add: .35,
            color: 16056312,
            color2: 10354648,
            intensity: 1.9,
            stretch: .012,
            fadeIn: .04,
            fadeOut: .92
        }),
        bubble: $e({
            sprite: Ft.bubble,
            add: .5,
            color: 16777215,
            intensity: 1.5,
            gravity: -1.5,
            drag: 1.5,
            fadeIn: .15,
            fadeOut: .6
        }),
        bolt: $e({
            sprite: Ft.bolt,
            add: .3,
            pull: .5,
            color: 16765002,
            intensity: 1.4,
            drag: 4,
            fadeIn: .02,
            fadeOut: .3
        }),
        hitFlash: $e({
            sprite: Ft.glow,
            add: .7,
            pull: .6,
            color: 16777215,
            intensity: 2.2,
            intensity2: 1.2,
            fadeIn: 0,
            fadeOut: .25
        }),
        chip: $e({
            scale: 1.6,
            sprite: Ft.streak,
            orient: pa.stretch,
            add: .6,
            color: 16771248,
            color2: 16742944,
            intensity: 2,
            intensity2: 1,
            gravity: 9,
            drag: 5,
            stretch: .03,
            fadeIn: 0,
            fadeOut: .3
        }),
        scale: $e({
            scale: 1.2,
            sprite: Ft.scale,
            add: .4,
            color: 13150463,
            color2: 6965976,
            intensity: 1.5,
            intensity2: .9,
            gravity: 1.5,
            drag: 2.2,
            spin: 6,
            fadeIn: .05,
            fadeOut: .55
        }),
        puff: $e({
            sprite: Ft.puff,
            sprite2: Ft.smoke2,
            add: .3,
            color: 12099839,
            color2: 3811962,
            intensity: 1.2,
            intensity2: .7,
            alpha: .75,
            alpha2: .25,
            drag: 2.6,
            gravity: -.6,
            spin: 1.4,
            fadeIn: .06,
            fadeOut: .35,
            vary: .2
        }),
        broadleaf: $e({
            scale: 1.1,
            sprite: Ft.broadleaf,
            add: 0,
            color: 9417818,
            color2: 6261306,
            gravity: 2.2,
            drag: 3,
            spin: 7,
            fadeIn: .03,
            fadeOut: .6,
            vary: .25
        }),
        splash: $e({
            sprite: Ft.splash,
            orient: pa.flat,
            add: .35,
            color: 15925243,
            color2: 12578800,
            intensity: 1.05,
            intensity2: .7,
            alpha: .9,
            alpha2: .4,
            fadeIn: .04,
            fadeOut: .35
        }),
        droplet: $e({
            scale: 1.1,
            sprite: Ft.drop,
            add: .3,
            color: 15400955,
            color2: 10477800,
            intensity: 1.15,
            gravity: 14,
            drag: .6,
            rot: 0,
            fadeIn: .02,
            fadeOut: .6
        }),
        star8: $e({
            pull: .3,
            scale: 1.3,
            sprite: Ft.star8,
            add: .5,
            color: 16773304,
            color2: 16764768,
            intensity: 1.8,
            intensity2: 1.1,
            drag: 1.8,
            spin: 1.5,
            fadeIn: .08,
            fadeOut: .5
        }),
        goose: $e({
            sprite: Ft.goose,
            orient: pa.stretch,
            stretch: 0,
            add: .4,
            color: 15923455,
            color2: 10276095,
            intensity: 1.75,
            intensity2: 1,
            fadeIn: .06,
            fadeOut: .55
        }),
        gooseShade: $e({
            sprite: Ft.goose,
            orient: pa.stretch,
            stretch: 0,
            add: 0,
            color: 1713240,
            alpha: .6,
            alpha2: .2,
            fadeIn: .06,
            fadeOut: .5
        }),
        wave: $e({
            sprite: Ft.wave,
            orient: pa.stretch,
            stretch: 0,
            add: .5,
            color: 15923455,
            color2: 9225471,
            intensity: 1.8,
            intensity2: 1,
            drag: 3,
            fadeIn: .04,
            fadeOut: .35
        }),
        mote: $e({
            pull: .3,
            sprite: Ft.dot,
            add: .65,
            color: 16773320,
            color2: 16762976,
            intensity: 2.2,
            intensity2: 1.1,
            drag: 2.2,
            fadeIn: .1,
            fadeOut: .4
        }),
        string: $e({
            sprite: Ft.streak,
            orient: pa.stretch,
            add: .6,
            color: 16773832,
            color2: 16762976,
            intensity: 2.1,
            intensity2: 1.1,
            drag: .6,
            stretch: .05,
            fadeIn: 0,
            fadeOut: .45
        }),
        ink: $e({
            sprite: Ft.ink,
            add: 0,
            color: 920086,
            color2: 1840168,
            alpha: .94,
            alpha2: .45,
            drag: 3.2,
            gravity: 1.2,
            spin: .7,
            fadeIn: .03,
            fadeOut: .45,
            vary: .1
        }),
        inkFlat: $e({
            sprite: Ft.ink,
            orient: pa.flat,
            add: 0,
            color: 920086,
            color2: 1840168,
            alpha: .88,
            alpha2: .6,
            fadeIn: .02,
            fadeOut: .55
        }),
        inkDot: $e({
            sprite: Ft.ember,
            add: 0,
            color: 920086,
            color2: 1840168,
            alpha: .95,
            alpha2: .7,
            gravity: 12,
            drag: 1.2,
            fadeIn: .01,
            fadeOut: .7
        }),
        inkRise: $e({
            pull: .3,
            sprite: Ft.ember,
            add: 0,
            color: 1445922,
            color2: 2366004,
            alpha: .85,
            alpha2: .3,
            gravity: -1.4,
            drag: 1.6,
            fadeIn: .12,
            fadeOut: .45
        }),
        silk: $e({
            sprite: Ft.shard,
            add: 0,
            color: 15919828,
            color2: 13615776,
            gravity: 2.4,
            drag: 2.8,
            spin: 5,
            fadeIn: .03,
            fadeOut: .6,
            vary: .12
        }),
        grass: $e({
            sprite: Ft.leaf,
            add: 0,
            color: 11059296,
            color2: 7309882,
            gravity: 8,
            drag: 2.6,
            spin: 10,
            fadeIn: .02,
            fadeOut: .65,
            vary: .25
        }),
        plume: $e({
            scale: 1.25,
            sprite: Ft.feather,
            add: .12,
            color: 16777215,
            color2: 15790838,
            intensity: 1.15,
            gravity: 1.5,
            drag: 2.8,
            spin: 3.2,
            fadeIn: .05,
            fadeOut: .6
        })
    },
    $n = {
        dust: wi({
            width: 1.3,
            life: .5,
            color: 12890772,
            color2: 10127984,
            add: 0,
            noise: .85,
            taper: 1.5,
            core: 0,
            alpha: .55,
            step: .35
        }),
        energy: wi({
            width: .5,
            life: .25,
            color: 16777215,
            intensity: 1.5,
            intensity2: .9,
            add: .3,
            taper: .1,
            core: .4,
            step: .2
        }),
        thin: wi({
            width: .16,
            life: .12,
            color: 16777215,
            intensity: 1.9,
            intensity2: 1,
            add: .5,
            taper: 0,
            core: .6,
            step: .2
        }),
        bolt: wi({
            width: .62,
            life: .13,
            color: 16777215,
            intensity: 1.7,
            intensity2: 1,
            add: .35,
            taper: .2,
            core: .75,
            step: .15
        }),
        dusty: wi({
            width: .42,
            life: .16,
            color: 13172720,
            color2: 3123360,
            intensity: 1.3,
            intensity2: .7,
            add: .3,
            noise: .6,
            taper: .4,
            core: .3,
            step: .18
        }),
        fire: wi({
            width: 1.5,
            life: .5,
            color: 16742934,
            color2: 13114380,
            intensity: 1.35,
            intensity2: .9,
            add: .2,
            noise: .9,
            taper: .5,
            core: .2,
            step: .3
        }),
        wind: wi({
            width: .6,
            life: .4,
            color: 8057538,
            color2: 2082948,
            intensity: 1.2,
            intensity2: .8,
            add: .3,
            noise: .7,
            taper: .2,
            core: .2,
            alpha: .75,
            step: .25
        }),
        shadow: wi({
            width: 1.3,
            life: .45,
            color: 9067775,
            color2: 1708080,
            intensity: 1.3,
            intensity2: .6,
            add: .35,
            noise: .8,
            taper: .6,
            core: .25,
            alpha: .9,
            step: .3
        }),
        smoke: wi({
            width: .6,
            life: .6,
            color: 9078416,
            color2: 4867664,
            add: 0,
            noise: .9,
            taper: 1.6,
            core: 0,
            alpha: .5,
            step: .3
        }),
        ink: wi({
            width: 1.15,
            life: .5,
            color: 1182748,
            color2: 657424,
            add: 0,
            noise: .8,
            taper: .85,
            core: 0,
            alpha: .94,
            step: .3
        }),
        string: wi({
            width: .12,
            life: .14,
            color: 16773832,
            color2: 16762976,
            intensity: 2.1,
            intensity2: 1.1,
            add: .55,
            taper: .5,
            core: .75,
            step: .2
        }),
        white: wi({
            width: .2,
            life: .2,
            color: 16777215,
            color2: 14086884,
            intensity: 1.8,
            intensity2: .9,
            add: .45,
            taper: .05,
            core: .7,
            step: .25
        }),
        warn: wi({
            width: .13,
            life: 1,
            color: 16726568,
            intensity: 1.6,
            add: .45,
            noise: .25,
            core: .7
        }),
        link: wi({
            width: .14,
            life: 1,
            color: 16777215,
            intensity: 1.5,
            add: .45,
            noise: .2,
            core: .5
        })
    },
    hP = .6,
    uP = .55,
    pP = .55,
    mP = .65,
    ZM = .6;

function H0(n, t, e, s, i, a, o = W.spark, r = W.sparkDeep, l = 0, c = 0, f = 0, d = .4, h = .14) {
    const u = n.particles.use(Mt.spark).tint(o, r),
        m = n.rnd,
        x = n.n(i);
    for (let p = 0; p < x; p++) {
        const g = m.next() * oe,
            y = m.range(.1, 1),
            v = Math.sqrt(1 - y * y * .6),
            _ = a * m.range(.45, 1);
        u.spawn(t, e, s, (Math.cos(g) * v * (1 - f) + l * f * m.range(.6, 1.3)) * _, y * _ * .9, (Math.sin(g) * v * (1 - f) + c * f * m.range(.6, 1.3)) * _, d * m.range(.6, 1.2), h * m.range(.7, 1.3), h * .4)
    }
}

function jo(n, t, e, s, i, a, o, r = o, l = .6, c = .34) {
    const f = n.particles.use(Mt.glint).tint(o === W.white ? r : o, r),
        d = n.rnd,
        h = n.n(i);
    for (let u = 0; u < h; u++) {
        const m = d.next() * oe,
            x = d.range(-.3, 1),
            p = Math.sqrt(Math.max(0, 1 - x * x)),
            g = a * d.range(.35, 1);
        f.spawn(t, e, s, Math.cos(m) * p * g, x * g, Math.sin(m) * p * g, l * d.range(.6, 1.2), c * d.range(.6, 1.3), c * .2, d.range(0, .06))
    }
}

function L0(n, t, e, s, i, a, o = .22, r = !1) {
    n.particles.use(Mt.flash).tint(a).spawn(t, e, s, 0, 0, 0, o, i * .55, i), r && n.particles.use(Mt.burst).tint(a).spawn(t, e, s, 0, 0, 0, o * .9, i * .7, i * 1.5)
}

function Ha(n, t, e, s, i, a, o = W.dust, r = W.dustDark, l = 1.1, c = .8) {
    const f = n.particles.use(Mt.dust).tint(o, r),
        d = n.rnd,
        h = n.n(s),
        u = d.next() * oe;
    for (let m = 0; m < h; m++) {
        const x = u + m / h * oe + d.range(-.2, .2),
            p = Math.cos(x),
            g = Math.sin(x),
            y = a * d.range(.7, 1.15);
        f.spawn(t + p * i, d.range(.15, .4), e + g * i, p * y, d.range(.2, 1.2), g * y, c * d.range(.7, 1.2), l * d.range(.5, .8), l * d.range(1.2, 1.8))
    }
}

function Ni(n, t, e, s, i, a, o, r = W.dust, l = W.dustDark, c = .7) {
    const f = n.particles.use(Mt.dust).tint(r, l),
        d = n.rnd,
        h = n.n(i);
    for (let u = 0; u < h; u++) {
        const m = d.next() * oe,
            x = Math.sqrt(d.next()) * a;
        f.spawn(t + Math.cos(m) * x, e + d.range(0, .4), s + Math.sin(m) * x, Math.cos(m) * d.range(.3, 1.4), d.range(.4, 1.6), Math.sin(m) * d.range(.3, 1.4), c * d.range(.7, 1.2), o * d.range(.5, .8), o * d.range(1.1, 1.7))
    }
}

function F0(n, t, e, s, i, a, o = .3, r = W.rock, l = W.dustDark, c = .3) {
    const f = n.particles.use(Mt.debris).tint(r, l),
        d = n.rnd,
        h = n.n(s);
    for (let u = 0; u < h; u++) {
        const m = d.next() * oe,
            x = i * d.range(.3, 1),
            p = o * Math.sqrt(d.next()),
            g = c * d.range(.5, 1.4);
        f.spawn(t + Math.cos(m) * p, .2, e + Math.sin(m) * p, Math.cos(m) * x, a * d.range(.5, 1.2), Math.sin(m) * x, d.range(.7, 1.2), g, g * .8)
    }
}

function U0(n, t, e, s, i, a, o, r, l = r, c = .26) {
    const f = n.particles.use(Mt.shard).tint(r, l),
        d = n.rnd,
        h = n.n(i);
    for (let u = 0; u < h; u++) {
        const m = d.next() * oe,
            x = a * d.range(.3, 1),
            p = c * d.range(.5, 1.3);
        f.spawn(t, e, s, Math.cos(m) * x, o * d.range(.3, 1.2), Math.sin(m) * x, d.range(.6, 1.1), p, p * .5)
    }
}

function gf(n, t, e, s, i, a, o, r = W.spark, l = W.ember, c = 1, f = .16) {
    const d = n.particles.use(Mt.ember).tint(r, l),
        h = n.rnd,
        u = n.n(i);
    for (let m = 0; m < u; m++) {
        const x = h.next() * oe,
            p = Math.sqrt(h.next()) * a;
        d.spawn(t + Math.cos(x) * p, e + h.range(0, .5), s + Math.sin(x) * p, Math.cos(x) * o * h.range(.2, 1), o * h.range(.4, 1.4), Math.sin(x) * o * h.range(.2, 1), c * h.range(.5, 1.2), f * h.range(.6, 1.4), f * .3, h.range(0, .15))
    }
}
const le = {
        flashBasic: .09,
        flashSkill: .14,
        flashBig: .2,
        chipLife: .25,
        chipCone: Math.PI / 3,
        shakeSkill: .12,
        shakeEpic: .4,
        lightMax: 8,
        lightDur: .35
    },
    _r = {
        enemy: {
            edge: W.red,
            under: W.redDeep
        },
        ally: {
            edge: W.blue,
            under: W.blueDeep
        },
        mine: {
            edge: W.green,
            under: W.greenDeep
        },
        monster: {
            edge: W.amber,
            under: W.violetDeep
        }
    };

function vs(n, t, e, s, i, a, o, r, l, c, f = le.flashBasic, d = 9) {
    n.particles.use(Mt.hitFlash).tint(W.white, a).spawn(t, e, s, 0, 0, 0, f, i * .7, i);
    const h = n.particles.use(Mt.chip).tint(a, o),
        u = n.rnd,
        m = n.n(c),
        x = r === 0 && l === 0 ? u.next() * oe : Math.atan2(l, r),
        p = r === 0 && l === 0 ? Math.PI : le.chipCone * .5;
    for (let g = 0; g < m; g++) {
        const y = x + u.signed() * p,
            v = d * u.range(.55, 1.1);
        h.spawn(t, e, s, Math.cos(y) * v, u.range(-.2, .9) * v * .45, Math.sin(y) * v, le.chipLife * u.range(.6, 1.15), .13 * u.range(.7, 1.2), .04, f * .4)
    }
}

function bn(n, t, e, s, i, a, o = 1.6, r = .15, l = .35, c = 0) {
    const f = n.decals.add(Xt.ring, t, e, s, i).params(r, 1).color(a, o).under(W.shadow, Math.min(1, l * 1.8 + .1));
    c > 0 && f.delay(c)
}

function xx(n, t, e, s, i, a = W.black, o = W.shadow, r = .8) {
    n.decals.add(Xt.scorch, t, e, s, i).color(a, 1.6).under(o, r)
}

function Hh(n, t, e, s, i, a, o, r, l = 1.6, c = .9) {
    return n.glow.spawn(qe.sphere, sn.rim, o).at(t, e, s).scale(i, a).color(r, l * hP, c).fade(.05, .25).opt(.3, 2.6, 1)
}

function gP(n, t, e, s, i, a, o, r, l = 2, c = 1) {
    return n.glow.spawn(qe.sphere, sn.core, o).at(t, e, s).scale(i, a).color(r, l * uP, c).fade(.05, .2).opt(.5, 2.2, 1)
}

function Lr(n, t, e, s, i, a, o, r = 1.8, l = .9, c = .05) {
    return n.glow.spawn(qe.pillar, sn.pillar, a).at(t, c, e).scale3(s * .6, i * .5, s * .6, s, i, s).color(o, r * pP, l).fade(.08, .35).opt(.25, 1.15, 1)
}

function wm(n, t, e, s, i, a, o, r, l, c = 1.8, f = .9) {
    return n.glow.spawn(qe.hoop, sn.hoop, r).at(t, e, s).vel(0, o, 0).scale(i, a).color(l, c * mP, f).fade(.1, .45).opt(.3, 2, 1)
}
const U1 = 2.5;

function qo(n, t, e, s, i, a, o, r, l = 2.2, c = 0, f = !0, d = 1) {
    const h = n.glow.spawn(qe.slash, sn.slash, o).at(t, e, s).scale(a * .92, a).rot(c, -i, 0).color(r, l * ZM, d).fade(.02, .5).opt(.2, 1, 1);
    return f || (h.progress = -2), h
}

function yx(n, t, e, s, i, a, o, r = W.white) {
    const l = n.rnd,
        c = Math.max(1, Math.round(s * (.5 + .5 * n.density)));
    for (let f = 0; f < c; f++) {
        const d = l.next() * oe,
            h = i * l.range(.4, 1),
            u = a * l.range(.6, 1.1),
            m = 20,
            x = 2 * u / m,
            p = o * l.range(.5, 1.2),
            g = n.glow.spawn(qe.rock, sn.plain, x).at(t + Math.cos(d) * .4, .1, e + Math.sin(d) * .4).vel(Math.cos(d) * h, u, Math.sin(d) * h, m).scale(p, p * .7).color(r, 1);
        g.ease = 3, g.rot(l.next() * 3, l.next() * 6, l.next() * 3).spin(l.range(-7, 7), l.range(-5, 5), l.range(-7, 7))
    }
}

function vx(n, t, e, s, i, a, o, r, l = 1.6, c = .9, f = .16, d = 0, h = 0) {
    return n.glow.spawn(qe.shield, sn.plate, o).at(t, e, s).scale(a * .72, a).rot(0, -(i + d), h).color(r, l * ZM, c).fade(.06, .45).opt(.25, f, 2)
}

function QM(n, t, e, s, i, a, o, r, l, c, f = 0, d = !1, h = 2.3, u, m = h * 1.15) {
    const x = d ? f + Math.PI : f,
        p = qo(n, t, e, s, i, a, o, r, h, x, !1, .9).fade(.2, .45);
    p.scale(a * .85, a).k = c / U1;
    const g = qo(n, t, e, s, i, a * 1.02, o * .55, l, m, x, !0).fade(.02, .6);
    return g.scale(a * .88, a * 1.02).k = c / U1, u && u.push(p, g), p
}

function bx(n, t, e, s, i, a, o = 3, r = 1.6, l = !1, c = .16, f = 0) {
    const d = n.decals.add(Xt.rings, t, e, s, i).params(o, l ? -c : c).color(a, r).under(W.shadow, .3);
    f > 0 && d.delay(f)
}

function Of(n, t, e, s, i, a, o = .3, r = .3) {
    F0(n, t, e, s, i, a, o, W.earth, W.earthDark, r)
}

function O1(n, t, e, s, i, a, o, r, l = 0, c = 0, f = 0) {
    H0(n, t, e, s, i, a, o, r, l, c, f, .28, .11)
}

function Mm(n, t, e, s, i, a, o = 0, r = 0, l = 0) {
    const c = n.particles.use(Mt.plume),
        f = n.rnd,
        d = n.n(i);
    for (let h = 0; h < d; h++) {
        const u = f.next() * oe,
            m = a * f.range(.4, 1);
        c.spawn(t, e + f.signed() * .3, s, Math.cos(u) * m + o, f.range(.6, 2.4), Math.sin(u) * m + r, f.range(.9, 1.4), .42, .34, l + f.next() * .05)
    }
}

function B1(n, t, e, s, i, a, o, r, l, c = 1, f = 0) {
    n.particles.use(Mt.gooseShade).spawn(t, e, s, i, a, o, r, l * 1.1, l * 1.1 * c, f), n.particles.use(Mt.goose).spawn(t, e, s, i, a, o, r, l, l * c, f)
}

function km(n, t, e, s, i, a, o, r = 2.2, l = 0) {
    const c = n.particles.use(Mt.grass),
        f = n.rnd,
        d = n.n(s);
    for (let h = 0; h < d; h++) {
        const u = f.range(.16, .3);
        c.spawn(t + f.signed() * i, .12, e + f.signed() * i, a * f.range(.5, 1.1) + f.signed() * .8, r * f.range(.5, 1.2), o * f.range(.5, 1.1) + f.signed() * .8, f.range(.4, .7), u, u * .8, l + f.next() * .04)
    }
}

function Sh(n, t, e, s, i, a, o = 0, r = 0, l = Math.PI, c = 0, f = null) {
    const d = n.particles.use(Mt.inkDot);
    f && d.tint(f);
    const h = n.rnd,
        u = n.n(i),
        m = o === 0 && r === 0 ? h.next() * oe : Math.atan2(r, o);
    for (let x = 0; x < u; x++) {
        const p = m + h.signed() * l,
            g = a * h.range(.4, 1),
            y = h.range(.08, .2);
        d.spawn(t, e, s, Math.cos(p) * g, h.range(.2, 1) * g * .5, Math.sin(p) * g, h.range(.35, .6), y, y * .7, c + h.next() * .04)
    }
}

function Th(n, t, e, s, i, a = !0, o = 0) {
    n.particles.use(Mt.ink).spawn(t, e, s, 0, .4, 0, .42, i * .6, i, o), a && n.particles.use(Mt.inkFlat).spawn(t + n.rnd.signed() * .2, .07, s + n.rnd.signed() * .2, 0, 0, 0, 1.1, i * .5, i * .9, o + .03)
}

function JM(n, t, e, s, i, a, o, r = 0, l = W.black, c = 0, f = .75) {
    const d = s - t,
        h = i - e,
        u = Math.hypot(d, h) * .5 || .01;
    n.decals.add(Xt.ink, (t + s) * .5, (e + i) * .5, u, o).rot(Math.atan2(h, d), a * .5 / u).params(r > 0 ? 1 / r : 0, c).color(l, 1.6).under(W.ink, f)
}
const xP = Lt(2799871),
    yP = Lt(7330047),
    vP = Lt(402490),
    Ib = Lt(16730682),
    bP = Lt(3803656),
    _P = .1,
    wP = {
        direction: [-1, Xt.rect, -1],
        cone: [-1, Xt.cone, -1],
        position: [Xt.range, Xt.zone, Xt.glow],
        target: [Xt.range, -1, Xt.lock],
        self: [-1, Xt.zone, Xt.glow]
    };
class MP {
    k;
    aim = null;
    kind = null;
    slots = [-1, -1, -1];
    constructor(t) {
        this.k = t
    }
    set(t) {
        this.aim = t
    }
    release() {
        const t = this.k.decals;
        for (let e = 0; e < 3; e++) this.slots[e] >= 0 && t.release(this.slots[e], .1), this.slots[e] = -1;
        this.kind = null
    }
    ensure(t) {
        if (this.kind === t) return;
        this.release(), this.kind = t;
        const e = wP[t];
        for (let s = 0; s < 3; s++) e[s] >= 0 && (this.slots[s] = this.k.decals.hold(e[s], .08))
    }
    style(t, e, s, i, a, o) {
        this.k.decals.at(t).y(_P).color(e, i, a).under(s, o).xray()
    }
    update(t) {
        const e = this.k,
            s = this.aim,
            i = t.state;
        if (!s || !e.anchor(i.playerId) || !e.a.unit || !e.a.unit.alive) {
            this.kind && this.release();
            return
        }
        const a = e.a.x,
            o = e.a.z;
        this.ensure(s.kind);
        const r = e.decals,
            l = s.cancel === !0,
            c = l ? Ib : xP,
            f = l ? Ib : yP,
            d = l ? bP : vP,
            [h, u, m] = this.slots;
        switch (s.kind) {
            case "direction": {
                const x = Math.hypot(s.dir.x, s.dir.y) || 1,
                    p = s.dir.x / x,
                    g = s.dir.y / x,
                    y = s.range / 2;
                this.style(u, c, d, 1.25, .9, .55), r.at(u).at(a + p * y, o + g * y).radius(y).rot(Math.atan2(g, p), Math.max(.3, s.width / 2) / y);
                break
            }
            case "cone": {
                this.style(u, c, d, 1.25, .9, .55), r.at(u).at(a, o).radius(s.range).rot(Math.atan2(s.dir.y, s.dir.x)).params(s.angle / 2, 1);
                break
            }
            case "position": {
                let x = s.pos.x - a,
                    p = s.pos.y - o;
                const g = Math.hypot(x, p);
                g > s.range && g > 0 && (x *= s.range / g, p *= s.range / g), this.style(h, c, d, 1.1, .75, .35), r.at(h).at(a, o).radius(s.range).params(.008, 0), this.style(u, f, d, 1.25, .95, .5), r.at(u).at(a + x, o + p).radius(Math.max(.6, s.radius)).params(16, 0), this.style(m, c, W.black, .5, .8, 0), r.at(m).at(a + x, o + p).radius(Math.max(.6, s.radius)).params(.7);
                break
            }
            case "target": {
                this.style(h, c, d, 1.3, .75, .35), r.at(h).at(a, o).radius(s.range).params(.008, 0);
                const x = e.a.y + e.a.height * .45;
                e.anchor(s.targetId) && e.a.visible ? (this.style(m, f, d, 1.4, 1, .5), r.at(m).at(e.a.x, e.a.z).radius(e.a.radius + .75), e.ribbons.line($n.link, a, x, o, e.a.x, e.a.y + e.a.height * .45, e.a.z, c, 1)) : r.at(m).alpha(0);
                break
            }
            case "self": {
                const x = s.radius > 0 ? s.radius : 1.4;
                this.style(u, f, d, 1.25, .95, .5), r.at(u).at(a, o).radius(x).params(s.radius > 0 ? 16 : 0, 0), this.style(m, c, W.black, .45, .8, 0), r.at(m).at(a, o).radius(x).params(.6);
                break
            }
        }
    }
    reset() {
        this.aim = null, this.release()
    }
}
const kP = 30,
    xo = 1 / kP,
    SP = Lt(16726568);

function Gd(n, t, e, s = .12) {
    const i = n.decals.hold(e, s);
    return t.slots.push(i), i
}

function ad(n, t, e, s, i) {
    const a = t.hostile ? _r.enemy : t.mine ? _r.mine : _r.ally,
        o = Gd(n, t, Xt.zone);
    return n.decals.at(o).params(e, s).color(t.hostile ? SP : a.edge, t.hostile ? 1.7 : 1.4, t.hostile ? .95 : .85).under(i, .12), o
}

function od(n, t, e) {
    for (let s = 0; s < t.slots.length; s++) n.decals.at(t.slots[s]).at(t.x, t.z).radius(t.radius * (e ? e(s) : 1))
}

function xc(n, t, e, s) {
    t.acc += e * s * n.density;
    const i = Math.floor(t.acc);
    return t.acc -= i, i
}
const yc = ws.panyue,
    rd = ws.chijin,
    Zr = ws.xingli,
    Ku = ws.fengling,
    TP = Lt(16760928),
    EP = Lt(15249520),
    Pb = {
        telegraph: {
            create(n, t) {
                const e = t.team === 2 ? _r.monster : t.hostile ? _r.enemy : t.mine ? _r.mine : _r.ally,
                    s = Gd(n, t, Xt.telegraph, .06),
                    i = t.hostile || t.team === 2;
                n.decals.at(s).y(.09).color(e.edge, i ? 1.7 : 1.4, i ? .95 : .8).under(e.under, .6).xray()
            },
            update(n, t) {
                n.decals.at(t.slots[0]).at(t.x, t.z).radius(t.radius).params(t.t)
            }
        },
        panyue_s2_aura: {
            create(n, t) {
                ad(n, t, 0, 0, yc.dark);
                for (let e = 0; e < 3; e++) {
                    const s = n.glow.hold(qe.shield, sn.plate);
                    s.color(yc.hot, 1.15, 0), s.add = .25, s.k = .16, t.meshes.push(s)
                }
            },
            update(n, t, e) {
                od(n, t);
                const s = t.meshes.length,
                    i = Math.min(1, t.age * 5),
                    a = Math.max(0, Math.min(1, (t.duration - t.age) * 4));
                for (let o = 0; o < s; o++) {
                    const r = t.phase + t.age * 1.1 + o * oe / s,
                        l = t.meshes[o];
                    l.at(t.x + Math.cos(r) * 2.05, .08, t.z + Math.sin(r) * 2.05).scale(1.75 * i).rot(0, -r, .05), l.a = .85 * a, l.progress = (t.age * .62 + o / s) % 1
                }
                for (let o = xc(n, t, e, 6); o > 0; o--) {
                    const r = n.rnd.next() * oe,
                        l = t.radius * n.rnd.range(.55, 1);
                    n.particles.use(Mt.dust).spawn(t.x + Math.cos(r) * l, .15, t.z + Math.sin(r) * l, -Math.cos(r) * 1.4, .4, -Math.sin(r) * 1.4, .7, .5, .9)
                }
            },
            end(n, t) {
                bn(n, t.x, t.z, t.radius * .5, .35, yc.glow, 1.1, .5, .2), Ha(n, t.x, t.z, 5, 1.4, 2.5, W.dust, W.dustDark, 1, .6)
            }
        },
        panyue_ult_fissure: {
            create(n, t) {
                ad(n, t, 0, 1, yc.dark)
            },
            update(n, t, e) {
                od(n, t);
                for (let s = xc(n, t, e, 12); s > 0; s--) {
                    const i = n.rnd,
                        a = i.next() * oe,
                        o = t.radius * Math.sqrt(i.next()) * .95,
                        r = t.x + Math.cos(a) * o,
                        l = t.z + Math.sin(a) * o,
                        c = i.next();
                    if (c < .55) n.particles.use(Mt.dust).spawn(r, .1, l, 0, i.range(.5, 1.2), 0, .9, .5, 1.2);
                    else if (c < .88) {
                        const f = i.range(.12, .22);
                        n.particles.use(Mt.debris).tint(W.earth, W.earthDark).spawn(r, .1, l, i.signed() * .6, i.range(2.2, 4), i.signed() * .6, .6, f, f * .8)
                    } else n.particles.use(Mt.ember).tint(yc.hot, yc.deep).spawn(r, .1, l, i.signed() * .3, i.range(.8, 1.8), i.signed() * .3, i.range(.5, .8), .13, .04)
                }
            }
        },
        chijin_ult_spin: {
            create(n, t) {
                ad(n, t, 0, 2, rd.dark);
                const e = n.glow.hold(qe.cone, sn.vortex);
                e.color(EP, .9, 0), e.add = .3, e.k = 4, e.progress = .3, t.meshes.push(e);
                for (let s = 0; s < 2; s++) {
                    const i = n.glow.hold(qe.slash, sn.slash);
                    i.color(s === 0 ? rd.glow : rd.accent, 1.25, 0), i.add = .2, i.k = .62, i.progress = -2, t.meshes.push(i)
                }
            },
            update(n, t, e) {
                od(n, t);
                const s = Math.min(1, t.age * 4),
                    i = Math.max(0, Math.min(1, (t.duration - t.age) * 3)),
                    a = t.radius * .55 * s,
                    o = t.meshes[0];
                o.at(t.x, .05, t.z).scale3(a, 2.1 * s, a).rot(0, t.age * 7, 0), o.a = (n.lowQ ? .2 : .4) * i;
                for (let r = 1; r < t.meshes.length; r++) {
                    const l = t.meshes[r],
                        c = t.radius * .94 * (.4 + .6 * s);
                    l.at(t.x, .85 + (r - 1) * .45, t.z).scale(c).rot(r === 1 ? .1 : -.1, t.phase + t.age * 12 + r * Math.PI, 0), l.a = .55 * i
                }
                for (let r = xc(n, t, e, 22); r > 0; r--) {
                    const l = n.rnd,
                        c = l.next() * oe;
                    l.chance(.6) ? n.particles.use(Mt.dust).tint(W.sand, W.dustDark).orbit(t.x, l.range(.15, .6), t.z, t.radius * l.range(.45, .7), t.radius * l.range(.9, 1.05), c, -5, l.range(.3, 1), l.range(.4, .6), .5, 1) : n.particles.use(Mt.spark).tint(TP, rd.deep).orbit(t.x, l.range(.4, 1.4), t.z, t.radius * l.range(.7, .9), t.radius * l.range(.95, 1.1), c, -9, l.range(.5, 2), l.range(.16, .24), .1, .03)
                }
            },
            end(n, t) {
                bn(n, t.x, t.z, t.radius, .4, rd.glow, 1.3, .5, .25), Ha(n, t.x, t.z, 8, t.radius * .5, 3, W.sand, W.dustDark, 1.1, .6)
            }
        },
        xingli_s2_well: {
            create(n, t) {
                const e = Gd(n, t, Xt.swirl, .08);
                n.decals.at(e).params(2, -3).color(Zr.glow, 1.2, .55).under(Zr.dark, .14);
                const s = n.glow.hold(qe.hoop, sn.hoop);
                s.color(Zr.glow, 1.2, .85), s.add = .3, t.meshes.push(s)
            },
            update(n, t, e) {
                const s = 1 - .72 * t.t * t.t;
                n.decals.at(t.slots[0]).at(t.x, t.z).radius(t.radius);
                const i = t.meshes[0];
                i.at(t.x, .7 + t.t * .6, t.z).scale(t.radius * s), i.rot(0, t.age * 3, 0);
                for (let a = 0; a < 4; a++) {
                    const o = t.phase + t.age * (4 + t.t * 6) + a * oe / 4,
                        r = t.x + Math.cos(o) * t.radius * s,
                        l = t.z + Math.sin(o) * t.radius * s;
                    n.sprites.draw(Ft.glow, r, .75 + t.t * .6, l, .62, 0, Zr.accent, 2.1, 1, .7)
                }
                for (let a = xc(n, t, e, 26); a > 0; a--) {
                    const o = n.rnd;
                    n.particles.use(Mt.mote).orbit(t.x, o.range(.1, .9), t.z, t.radius * o.range(.7, 1.05), t.radius * .15, o.next() * oe, 5, .6, .3, .2, .06)
                }
            }
        },
        xingli_ult_storm: {
            create(n, t) {
                ad(n, t, -9, 0, Zr.dark);
                const e = Gd(n, t, Xt.moon, .3);
                n.decals.at(e).params(.74, .6).color(Zr.hot, 1, .4).under(Zr.dark, .1)
            },
            update(n, t, e) {
                od(n, t, s => s === 1 ? .5 : 1);
                for (let s = xc(n, t, e, 7); s > 0; s--) {
                    const i = n.rnd,
                        a = i.next() * oe,
                        o = t.radius * Math.sqrt(i.next()) * .9,
                        r = t.x + Math.cos(a) * o,
                        l = t.z + Math.sin(a) * o;
                    if (i.chance(.5)) {
                        const c = i.range(.5, .65);
                        B1(n, r + 3.2, 4.6, l - 2.4, -6.4 / c, -3.4 / c, 4.8 / c, c, .9, 1.05)
                    } else n.particles.use(Mt.plume).spawn(r, i.range(1.5, 3), l, i.signed() * .5, -.4, i.signed() * .5, i.range(.9, 1.3), .34, .28)
                }
            },
            end(n, t) {
                bn(n, t.x, t.z, t.radius, .5, Zr.glow, 1.1, .85, .2)
            }
        },
        fengling_ult_rain: {
            create(n, t) {
                ad(n, t, 30, 0, Ku.dark);
                const e = Gd(n, t, Xt.glow, .25);
                n.decals.at(e).params(.6).color(W.black, 0, .32).under(Ku.dark, .05)
            },
            update(n, t, e) {
                od(n, t);
                for (let s = xc(n, t, e, 10); s > 0; s--) {
                    const i = n.rnd,
                        a = i.next() * oe,
                        o = t.radius * Math.sqrt(i.next()) * .95,
                        r = t.x + Math.cos(a) * o,
                        l = t.z + Math.sin(a) * o,
                        c = i.range(.16, .22);
                    n.particles.use(Mt.arrow).tint(W.plume, Ku.hot).spawn(r + 1.4, 10, l + .9, -1.4 / c, -10 / c, -.9 / c, c, .5, .45), n.particles.use(Mt.dust).spawn(r, .12, l, 0, i.range(.4, .9), 0, .32, .26, .6, c)
                }
            },
            end(n, t) {
                bn(n, t.x, t.z, t.radius, .5, Ku.glow, 1, .85, .2)
            }
        },
        fountain_zone: {
            create() {},
            update() {}
        }
    };
class AP {
    views = new Map;
    list = [];
    k;
    stamp = 0;
    phaseN = 0;
    constructor(t) {
        this.k = t
    }
    release(t, e) {
        const s = this.k;
        e && t.def.end && t.def.end(s, t);
        for (const i of t.slots) s.decals.release(i, .2);
        for (const i of t.meshes) s.glow.release(i);
        t.slots.length = 0, t.meshes.length = 0
    }
    update(t) {
        const e = this.k,
            s = ++this.stamp;
        for (const a of t.state.areas) {
            let o = this.views.get(a.id);
            o || (o = this.make(a, t), this.views.set(a.id, o), this.list.push(o), o.def.create(e, o)), o.seen = s, this.sync(o, a, t), o.def.update(e, o, t.dt)
        }
        const i = this.list;
        for (let a = i.length - 1; a >= 0; a--) {
            const o = i[a];
            o.seen !== s && (this.release(o, o.age >= o.duration - .12), this.views.delete(o.id), i[a] = i[i.length - 1], i.pop())
        }
    }
    make(t, e) {
        return this.phaseN = (this.phaseN + 2.399) % oe, {
            id: t.id,
            def: Pb[t.visual] ?? Pb.fountain_zone,
            seen: 0,
            x: t.pos.x,
            z: t.pos.y,
            radius: t.radius,
            team: t.team,
            ownerId: t.ownerId,
            hostile: t.team !== e.playerTeam,
            mine: t.ownerId === e.state.playerId,
            age: t.age,
            t: 0,
            duration: t.duration,
            slots: [],
            edge: -1,
            meshes: [],
            acc: 0,
            phase: this.phaseN
        }
    }
    sync(t, e, s) {
        const i = this.k;
        t.radius = e.radius, t.duration = e.duration, t.age = Math.max(0, e.age - (1 - s.alpha) * xo), t.t = e.duration > 0 ? Math.min(1, t.age / e.duration) : 1, e.followUnitId >= 0 && i.anchor(e.followUnitId) ? (t.x = i.a.x, t.z = i.a.z) : (t.x = e.pos.x, t.z = e.pos.y)
    }
    get count() {
        return this.views.size
    }
    reset() {
        for (const t of this.list) this.release(t, !1);
        this.list.length = 0, this.views.clear()
    }
}
const a3 = new WeakMap;

function RP(n, t, e, s, i) {
    let a = a3.get(n);
    a || (a = [], a3.set(n, a));
    for (let o = a.length - 1; o >= 0; o--) n.now - a[o].t > 2 && a.splice(o, 1);
    a.push({
        type: t,
        x: e,
        y: s,
        z: i,
        t: n.now
    })
}

function CP(n, t, e, s) {
    const i = a3.get(n);
    if (!i) return null;
    for (let a = i.length - 1; a >= 0; a--) {
        const o = i[a];
        if (!(n.now - o.t > 1 || s && o.type !== s) && Math.hypot(o.x - t, o.z - e) < 14) return o
    }
    return null
}
const Nn = new dt,
    Db = new Ut(8405247),
    Q0 = new dt;

function o3(n, t, e, s, i) {
    return n.anchors.attach?.(t, "vent", i) || n.anchors.attach?.(t, "muzzle", i) ? !0 : n.anchor(t) ? (i.set(n.a.x + e * (n.a.radius * 1.3 + .6), n.a.y + n.a.height * .5, n.a.z + s * (n.a.radius * 1.3 + .6)), !0) : !1
}
const LP = (n, t) => {
        const e = t.dir ?? {
                x: 1,
                y: 0
            },
            s = Math.hypot(e.x, e.y) || 1,
            i = e.x / s,
            a = e.y / s,
            o = t.radius ?? 7.5,
            r = (t.angle ?? Math.PI / 3) * .5,
            l = Math.max(.2, t.value ?? .9),
            c = Math.atan2(a, i),
            f = t.unitId ?? -1;
        if (f < 0 || !n.anchor(f)) {
            n.decals.add(Xt.coneWarn, t.pos.x, t.pos.y, o, l + .12).y(.09).rot(c).params(r, -1).color(_r.monster.edge, 1.6, .95).under(Db, .7).xray();
            return
        }
        const d = n.decals.hold(Xt.coneWarn, .06);
        n.decals.at(d).at(t.pos.x, t.pos.y).radius(o).y(.09).rot(c).params(r, 0).color(_r.monster.edge, 1.6, .95).under(Db, .7).xray(), n.track(f, l + .12, (m, x) => {
            n.decals.at(d).params(r, x)
        }, () => n.decals.release(d, .12));
        const h = n.glow.hold(qe.sphere, sn.core);
        h.color(W.violetHot, 1.25, 0), h.add = .55, h.k = 1.4;
        let u = 0;
        n.track(f, l, (m, x, p) => {
            if (!o3(n, f, i, a, Nn)) return;
            const g = .12 + .36 * x * x;
            h.at(Nn.x, Nn.y, Nn.z).scale(g), h.a = .25 + .5 * x, u += p * (14 + 30 * x) * n.density;
            const y = n.particles.use(Mt.glint).tint(W.violetHot, W.abyssCyan);
            for (; u >= 1;) u -= 1, y.orbit(Nn.x, Nn.y + n.rnd.range(-.6, .4), Nn.z, n.rnd.range(1.4, 2.2), .05, n.rnd.next() * oe, n.rnd.range(3, 6), n.rnd.range(-.2, .6), .35, .26, .08)
        }, () => n.glow.release(h))
    },
    r3 = new WeakMap,
    IP = (n, t, e) => {
        const s = t.dir ?? {
                x: 1,
                y: 0
            },
            i = Math.hypot(s.x, s.y) || 1,
            a = s.x / i,
            o = s.y / i,
            r = t.radius ?? 7.5,
            l = (t.angle ?? Math.PI / 3) * .5,
            c = Math.max(.2, t.value ?? .8),
            f = t.unitId ?? -1,
            d = t.pos.x,
            h = t.pos.y;
        let u = r3.get(n);
        u || (u = new Map, r3.set(n, u)), u.set(f, n.now + c + .15);
        const m = Math.atan2(o, a),
            x = n.glow.hold(qe.breath, sn.breath);
        x.color(W.violet, 1.05, 0), x.add = .4, x.k = 2.6, x.progress = 0;
        const p = c + .25;
        let g = 0,
            y = 0,
            v = 0;
        const _ = n.rnd,
            k = (M, S) => {
                const b = M * p,
                    w = m + (-.17 + .34 * Math.min(1, b / c)),
                    T = Math.cos(w),
                    E = Math.sin(w);
                o3(n, f, T, E, Nn) || Nn.set(d + T * 2, 2.2, h + E * 2);
                const A = (Nn.x - d) * T + (Nn.z - h) * E,
                    C = Math.max(3, r - A + .4),
                    R = Math.tan(l) * r * .92,
                    I = -Math.atan2(Math.max(0, Nn.y - .9), C),
                    P = Math.min(1, b / .12);
                if (x.at(Nn.x, Nn.y, Nn.z).scale3(C * (.35 + .65 * P), R * .36 * P, R * P).rot(0, -w, I), x.a = Math.min(1, b / .08) * .6, x.progress = b > c ? Math.min(1, (b - c) / .25) : 0, !(b > c)) {
                    for (n.sprites.draw(Ft.glow, Nn.x, Nn.y, Nn.z, 1.15 * P, 0, W.abyssCyan, 1.2, .75, .6), n.sprites.draw(Ft.glow, Nn.x + T * .25, Nn.y - .05, Nn.z + E * .25, .55 * P, 0, W.violetHot, 2.6, 1, .85), g += S * 40 * n.density; g >= 1;) {
                        g -= 1;
                        const F = w + _.signed() * l * .85,
                            L = _.range(7, 12),
                            B = Math.cos(F),
                            G = Math.sin(F);
                        _.chance(.42) ? n.particles.use(Mt.puff).spawn(Nn.x + B * .4, Nn.y - .1, Nn.z + G * .4, B * L, -_.range(1.2, 2.4), G * L, _.range(.5, .75), .8, _.range(2.2, 3.2)) : n.particles.use(Mt.streak).tint(W.violetHot, W.abyssCyan).spawn(Nn.x, Nn.y, Nn.z, B * L * 1.7, -_.range(1, 3), G * L * 1.7, _.range(.26, .42), .24, .07)
                    }
                    for (v += S * 10; v >= 1;) {
                        v -= 1;
                        const F = w + _.signed() * l * .7,
                            L = A + 1,
                            B = (r - L) * _.range(.4, .62),
                            G = L + B * .5 + _.next() * Math.max(0, r - L - B);
                        n.decals.add(Xt.streak, d + Math.cos(F) * G, h + Math.sin(F) * G, B * .5, .34).rot(F, .1).params(.6, 3.2).color(W.violetHot, 1.45, .8).under(W.violetDeep, .18)
                    }
                    for (y += S * 16; y >= 1;) {
                        y -= 1;
                        const F = w + _.signed() * l * .8,
                            L = _.range(A + 1.2, r * .95);
                        n.decals.add(Xt.scorch, d + Math.cos(F) * L, h + Math.sin(F) * L, _.range(.9, 1.5), 1.5 + (c - b)).params(1).color(W.abyssCyan, 1.4).under(W.violetDeep, .8)
                    }
                }
            };
        if (f >= 0 && n.anchor(f)) n.track(f, p, (M, S, b) => k(S, b), () => n.glow.release(x));
        else {
            n.glow.release(x);
            return
        }
        o3(n, f, a, o, Q0) && (vs(n, Q0.x, Q0.y, Q0.z, 1.8, W.violetHot, W.violet, a, o, 6, le.flashSkill, 9), n.light(Q0.x, Q0.z, Q0.y, W.violet, 2.2, 5.5, le.lightDur)), n.shake(.12, d, h)
    };

function PP(n, t, e) {
    const i = r3.get(n)?.get(t);
    if (i === void 0 || n.now > i || !n.anchor(e)) return;
    const a = n.a.x,
        o = n.a.z,
        r = n.a.y + n.a.height * .5,
        l = n.rnd,
        c = n.particles.use(Mt.puff);
    for (let f = 0; f < n.n(3); f++) c.spawn(a + l.signed() * .3, r + l.signed() * .3, o + l.signed() * .3, l.signed() * 1.6, l.range(.4, 1.4), l.signed() * 1.6, l.range(.45, .65), .7, 1.7);
    jo(n, a, r, o, 3, 2.5, W.violetHot, W.violet, .4, .26), n.anchors.flashTint?.(e, W.violet, .5, .3)
}
const DP = (n, t) => {
    const e = t.pos.x,
        s = t.pos.y,
        i = n.anchors.unit(t.unitId ?? -1),
        a = i && i.kind === "monster" ? i.monsterType : null,
        o = i ? i.radius : .9,
        r = t.unitId ?? -1,
        l = n.rnd,
        c = n.anchor(r) ? n.a.height : 2;
    switch (RP(n, a ?? "mossback", e, c * .6, s), a) {
        case "frost_golem": {
            Ni(n, e, .2, s, 4, o, 1.6, W.frostHot, W.frostDeep, .9), n.after(1, () => {
                const f = n.particles.use(Mt.frost);
                for (let d = 0; d < n.n(14); d++) f.spawn(e + l.signed() * o, l.range(.6, 2.2), s + l.signed() * o, l.signed() * 2.5, l.range(.5, 2.5), l.signed() * 2.5, l.range(.7, 1.1), .34, .12, l.range(0, .7));
                U0(n, e, 1.4, s, 10, 4, 4, W.frostHot, W.frost, .22)
            }), n.after(1.6, () => {
                vs(n, e, 1.2, s, 1.6, W.frostHot, W.frost, 0, 0, 4, le.flashSkill, 3), n.decals.add(Xt.sigil, e, s, o + .8, .8).params(0, .6).color(W.frost, 1.3, .9).under(W.shadow, .2)
            });
            break
        }
        case "ember_golem": {
            const f = n.particles.use(Mt.flame);
            for (let d = 0; d < n.n(10); d++) f.spawn(e + l.signed() * .4, l.range(2.2, 3), s + l.signed() * .4, l.signed() * 1.2, l.range(3, 6), l.signed() * 1.2, l.range(.35, .6), 1, .5, l.range(0, .35));
            gf(n, e, 2.4, s, 16, .6, 3, W.emberHot, W.ember, 1.3, .18), n.after(1.3, () => {
                Ni(n, e, .3, s, 4, o, 1.8, W.smoke, W.smokeDark, 1.3), gf(n, e, .8, s, 8, o, 1.2, W.emberHot, W.ember, 1.2, .14), F0(n, e, s, 5, 2.5, 4, o * .5, W.smokeDark, W.smoke, .24)
            }), n.after(1, () => n.decals.add(Xt.scorch, e, s, o + .6, 2.4).color(W.ember, 1.3).under(W.shadow, .7));
            break
        }
        case "mossback": {
            Ni(n, e, .2, s, 3, o, 1.2, W.dust, W.dustDark, .8), n.after(.6, () => {
                const f = n.particles.use(Mt.glint).tint(W.spore, W.poisonDeep);
                for (let h = 0; h < n.n(14); h++) f.spawn(e + l.signed() * .6, l.range(.6, 1.2), s + l.signed() * .6, l.signed() * .8, l.range(.4, 1.2), l.signed() * .8, l.range(1, 1.6), .26, .1, l.range(0, .4));
                const d = n.particles.use(Mt.broadleaf);
                for (let h = 0; h < n.n(4); h++) d.spawn(e, .9, s, l.signed() * 2, l.range(1.5, 3), l.signed() * 2, l.range(.8, 1.1), .3, .26)
            });
            break
        }
        case "glimwing": {
            n.after(.7, () => {
                const f = n.particles.use(Mt.scale).tint(W.moth, W.magicDeep);
                for (let d = 0; d < n.n(10); d++) f.spawn(e + l.signed() * .7, l.range(.2, .6), s + l.signed() * .7, l.signed() * .8, l.range(.6, 1.6), l.signed() * .8, l.range(.8, 1.2), .2, .08);
                jo(n, e, .5, s, 6, 1.4, W.moth, W.magicDeep, .9, .22)
            });
            break
        }
        case "abyss_drake": {
            n.after(.6, () => {
                const f = n.anchors.attach?.(r, "crest", Nn),
                    d = f ? Nn.x : e,
                    h = f ? Nn.y : 4,
                    u = f ? Nn.z : s;
                vs(n, d, h, u, 2.6, W.violetHot, W.violet, 0, 0, 10, le.flashBig, 8), U0(n, d, h, u, 10, 6, 5, W.violetHot, W.violet, .26), n.light(d, u, h, W.violet, 6, 10, le.lightDur)
            }), n.after(1.7, () => {
                tf(n, e + l.signed() * 1.5, s + l.signed() * 1.5, 2.2, 14), n.shake(.2, e, s)
            }), n.after(2, () => {
                const f = n.particles.use(Mt.scale).tint(W.violetHot, W.abyssCyan);
                for (let d = 0; d < n.n(26); d++) f.orbit(e + l.signed() * 2.5, l.range(.3, 1.6), s + l.signed() * 2.5, l.range(.1, .6), l.range(.2, .8), l.next() * oe, l.range(1, 3), l.range(1.5, 3), l.range(1, 1.4), .22, .08, l.range(0, 1));
                jo(n, e, 1.5, s, 10, 2.5, W.abyssCyan, W.violet, 1.2, .3)
            });
            break
        }
        case "star_colossus": {
            for (let f = 0; f < 3; f++) n.after(f * .3, () => {
                const d = l.next() * oe;
                n.glow.spawn(qe.hoop, sn.hoop, .9).at(e, 4.2, s).vel(Math.cos(d) * 6, 4, Math.sin(d) * 6, 9).scale(2.2, 1.6).rot(l.next(), l.next() * 3, l.next()).spin(3, 2, 4).color(W.gold, 1.4, .9).fade(.02, .6).opt(.4, 2, 1), H0(n, e, 4.2, s, 6, 7, W.goldHot, W.gold)
            });
            n.after(1.1, () => {
                tf(n, e - 2, s + 1, 2.4, 16), tf(n, e + 2, s - 1, 2.4, 16), n.shake(.3, e, s)
            }), n.after(2.6, () => {
                n.glow.spawn(qe.sphere, sn.core, .9).at(e, 3, s).vel(0, 6, 0).scale(.6, 1.2).color(W.goldHot, 1.8, 1).fade(.05, .5).opt(.7, 1.4, 1), n.after(.8, () => {
                    vs(n, e, 7.5, s, 3, W.goldHot, W.gold, 0, 0, 10, le.flashBig, 10);
                    const f = n.particles.use(Mt.star8);
                    for (let d = 0; d < n.n(28); d++) {
                        const h = l.next() * oe,
                            u = Math.sqrt(l.next()) * 6;
                        f.spawn(e + Math.cos(h) * u, l.range(6, 9), s + Math.sin(h) * u, l.signed() * .6, -l.range(2.5, 4.5), l.signed() * .6, l.range(1.4, 2), .36, .14, l.range(0, .6))
                    }
                })
            });
            break
        }
        default:
            Ni(n, e, .3, s, 5, o, 1.3, W.dust, W.dustDark, 1);
            break
    }
};

function tf(n, t, e, s, i) {
    const a = n.rnd;
    n.particles.use(Mt.splash).spawn(t, .02, e, 0, 0, 0, .55, s * .4, s * 1.6);
    const o = n.particles.use(Mt.droplet);
    for (let r = 0; r < n.n(i); r++) {
        const l = a.next() * oe,
            c = a.range(1, 3) * s * .6;
        o.spawn(t + Math.cos(l) * s * .25, .1, e + Math.sin(l) * s * .25, Math.cos(l) * c, a.range(3, 6) * Math.sqrt(s), Math.sin(l) * c, a.range(.5, .8), .16, .1)
    }
}

function zP(n, t, e, s) {
    const i = n.rnd;
    switch (s) {
        case "frost_golem": {
            n.decals.add(Xt.sigil, t, e, 3.2, 1.4).params(0, .3).color(W.frost, 1.4, .95).under(W.shadow, .25);
            const a = n.particles.use(Mt.puff).tint(W.frostHot, W.frost);
            for (let r = 0; r < n.n(10); r++) {
                const l = i.next() * oe;
                a.spawn(t + Math.cos(l) * 1.2, .4, e + Math.sin(l) * 1.2, Math.cos(l) * 1.2, i.range(.2, .8), Math.sin(l) * 1.2, i.range(1, 1.4), 1.2, 3, i.range(0, .3))
            }
            const o = n.particles.use(Mt.frost);
            for (let r = 0; r < n.n(12); r++) o.orbit(t, .2, e, 2.4, .8, i.next() * oe, 2, i.range(.8, 2.2), i.range(.8, 1.2), .3, .1, i.range(0, .4));
            break
        }
        case "ember_golem": {
            n.decals.add(Xt.cracks, t, e, 3, 1.6).params(0, .6).color(W.ember, 1.5).under(W.shadow, .7), F0(n, t, e, 12, 3, 7, 1.2, W.smokeDark, W.smoke, .32), gf(n, t, .3, e, 12, 1.4, 2.4, W.emberHot, W.ember, 1, .16), Ni(n, t, .3, e, 5, 1.2, 1.8, W.dust, W.smoke, 1);
            break
        }
        case "mossback": {
            F0(n, t, e, 8, 2.2, 4, .5, W.dust, W.dustDark, .24), Ni(n, t, .2, e, 4, .5, 1.4, W.dust, W.dustDark, .9);
            break
        }
        case "glimwing": {
            const a = n.particles.use(Mt.glint).tint(W.amber, W.moth);
            for (let o = 0; o < n.n(16); o++) a.orbit(t, 3.5 - o * .15, e, 1.6 - o * .06, .2, o * .7, 3, -1.5, .9, .3, .08, o * .05);
            break
        }
        case "abyss_drake": {
            n.decals.add(Xt.swirl, t, e, 5.5, 1.3).params(4, -2.5).color(W.abyssCyan, 1.3, .9).under(W.violetDeep, .6), n.after(1, () => {
                tf(n, t, e, 3.2, 26), n.glow.spawn(qe.pillar, sn.pillar, .7).at(t, 0, e).scale3(1.6, 2, 1.6, 2.4, 7, 2.4).color(W.abyssCyan, 1, .6).fade(.05, .4).opt(.25, 1.2, 1), bn(n, t, e, 6, .6, W.abyssCyan, 1.4, .15, .3)
            }), n.after(1.8, () => n.shake(.3, t, e));
            break
        }
        case "star_colossus": {
            n.decals.add(Xt.telegraph, t, e, 4, 1.05).y(.09).color(W.gold, 1.5, .9).under(W.violetDeep, .4).params(.5);
            const a = t + 6,
                o = e - 4,
                r = n.ribbons.start($n.fire, a, 22, o, W.goldHot, W.gold),
                l = n.glow.hold(qe.sphere, sn.core);
            l.color(W.goldHot, 1.8, 1), l.add = .8, l.k = 1.3, l.scale(.8);
            let c = 0;
            const f = () => {
                c += n.dt;
                const d = Math.min(1, c / 1),
                    h = a + (t - a) * d,
                    u = 22 * (1 - d * d),
                    m = o + (e - o) * d;
                if (l.at(h, u, m), r >= 0 && n.ribbons.move(r, h, u, m), d < 1) n.after(0, f);
                else {
                    n.glow.release(l), n.ribbons.end(r), vs(n, t, 1, e, 4, W.goldHot, W.gold, 0, 0, 14, le.flashBig, 12), Hh(n, t, .5, e, 1, 6, .5, W.gold, 1.4, .7), tf(n, t, e, 3.6, 30);
                    const x = n.particles.use(Mt.puff).tint(W.white, W.frost);
                    for (let p = 0; p < n.n(10); p++) x.spawn(t + i.signed() * 2, .4, e + i.signed() * 2, i.signed() * 1.5, i.range(1.5, 3), i.signed() * 1.5, i.range(1.2, 1.8), 1.6, 3.6, i.range(0, .3));
                    n.light(t, e, 3, W.gold, le.lightMax, 14, le.lightDur), n.shake(le.shakeEpic, t, e)
                }
            };
            n.after(0, f);
            break
        }
        default:
            Ha(n, t, e, 6, .4, 2.5, W.dust, W.dustDark, 1.1, .9)
    }
}

function NP(n, t, e, s, i, a, o, r, l) {
    const c = n.ribbons.start($n.energy, e, s, i, o, r);
    c >= 0 && n.ribbons.setWidth(c, 1.4);
    const f = n.rnd.signed() * 2.5;
    n.track(t, a, (d, h) => {
        const u = h * h * (3 - 2 * h),
            m = d.x,
            x = d.z,
            p = d.y + d.height * .55,
            g = -(x - i),
            y = m - e,
            v = Math.hypot(g, y) || 1,
            _ = Math.sin(h * Math.PI) * f,
            k = e + (m - e) * u + g / v * _,
            M = i + (x - i) * u + y / v * _,
            S = s + (p - s) * u + Math.sin(h * Math.PI) * 3;
        c >= 0 && n.ribbons.move(c, k, S, M), n.rnd.next() < .5 && n.particles.use(Mt.glint).tint(o, r).spawn(k, S, M, 0, .3, 0, .35, .28, .06)
    }, () => {
        n.ribbons.end(c), l()
    })
}

function FP(n, t, e, s, i, a) {
    const o = Fa(s);
    if (i === "abyss_drake") {
        Lr(n, t, e, .5, 7, .9, W.violet, 1.3, .6), bn(n, t, e, 6, .8, W.abyssCyan, 1.4, .1, .25), n.light(t, e, 3, W.violet, 6, 12, le.lightDur);
        let r = 0;
        for (const l of a.heroes) {
            if (l.team !== s || !l.alive || n.focusDist(l.pos.x, l.pos.y) > 46) continue;
            const c = l.id;
            n.after(.15 + r * .08, () => NP(n, c, t, 3, e, .8, W.violetHot, W.abyssCyan, () => {
                if (!n.anchor(c)) return;
                const f = n.a.radius;
                n.decals.add(Xt.sigil, n.a.x, n.a.z, f * 2.1 + .5, 1.2).params(3, .3).color(W.violet, 1.6, 1).under(W.violetDeep, .35).follow(c), vs(n, n.a.x, n.a.y + n.a.height * .5, n.a.z, 1.6, W.violetHot, W.violet, 0, 0, 4, le.flashSkill, 4), n.anchors.flashRim?.(c, 1.5);
                const d = n.particles.use(Mt.coin),
                    h = n.particles.use(Mt.glint).tint(W.goldHot, W.abyssCyan);
                for (let u = 0; u < n.n(8); u++) {
                    const m = n.rnd.next() * oe,
                        x = f + n.rnd.range(.1, .6);
                    (u % 2 === 0 ? d : h).orbit(n.a.x, n.a.y + .2, n.a.z, x, x * .6, m, 2.5, n.rnd.range(1.5, 2.6), n.rnd.range(.8, 1.1), .26, .14, u * .06)
                }
            })), r++
        }
        return
    }
    Lr(n, t, e, .7, 9, 1, W.gold, 1.3, .6), bn(n, t, e, 9, .9, o.glow, 1.4, .08, .25), n.light(t, e, 4, W.gold, le.lightMax, 16, le.lightDur);
    for (const r of a.heroes) {
        if (r.team !== s || !r.alive || n.focusDist(r.pos.x, r.pos.y) > 46) continue;
        const l = r.id;
        n.after(.3 + n.rnd.next() * .3, () => {
            if (!n.anchor(l)) return;
            const c = n.a.x,
                f = n.a.z,
                d = n.a.radius;
            n.decals.add(Xt.star, c, f, d * 2.1 + .6, 1.2).params(8, 2.2).color(W.gold, 1.5, .95).under(W.shadow, .25).follow(l), n.decals.add(Xt.sigil, c, f, d * 2.1 + .4, 1).params(2, .4).color(W.gold, 1.5, 1).under(W.shadow, .3).follow(l);
            const h = n.particles.use(Mt.star8);
            for (let u = 0; u < n.n(10); u++) h.spawn(c + n.rnd.signed() * 1.2, n.rnd.range(4, 6), f + n.rnd.signed() * 1.2, 0, -n.rnd.range(3.5, 5), 0, n.rnd.range(.7, 1), .32, .16, u * .05)
        })
    }
}
const UP = {
        monster_slain: DP,
        drake_breath_warn: LP,
        drake_breath: IP
    },
    OP = 28,
    BP = 1.2;
class HP {
    k;
    states = new Map;
    stamp = 0;
    constructor(t) {
        this.k = t
    }
    update(t) {
        const e = this.k,
            s = e.ctx.terrain,
            i = ++this.stamp,
            a = t.playerTeam;
        for (const o of t.state.units) {
            if (!o.alive || o.kind !== "hero" && o.kind !== "monster" && o.kind !== "minion" || o.team !== a && o.team !== 2 && !o.visible[a] || e.focusDist(o.pos.x, o.pos.y) > OP) continue;
            let r = this.states.get(o.id);
            if (r || (r = {
                    ripple: 0,
                    bush: o.bushId,
                    anim: o.anim,
                    seen: i
                }, this.states.set(o.id, r)), r.seen = i, !e.anchor(o.id)) continue;
            const l = e.a.x,
                c = e.a.z,
                f = e.a.radius,
                d = Math.abs(o.pos.x - o.prevPos.x) + Math.abs(o.pos.y - o.prevPos.y) > .001,
                h = s.inWater(l, c),
                u = f >= BP || o.kind === "hero" && o.heroId === "panyue";
            if (r.anim !== o.anim && ((r.anim === "dash" || r.anim === "leap" || r.anim === "airborne") && o.anim !== "dash" && o.anim !== "leap" && (h ? tf(e, l, c, Math.max(1.2, f * 2), u ? 16 : 9) : u && Ha(e, l, c, 8, f * .6, 2.6, W.dust, W.dustDark, 1 + f * .3, .7)), r.anim = o.anim), h && e.now >= r.ripple) {
                const m = f * 2.2 + .6;
                if (e.particles.use(Mt.ripple).tint(W.white, W.frost).spawn(l, s.waterLevel + .03, c, 0, 0, 0, d ? .7 : 1.1, m * .5, m * (d ? 1.6 : 1.3)), d && (o.anim === "dash" || u)) {
                    const x = e.particles.use(Mt.droplet);
                    for (let p = 0; p < e.n(3); p++) {
                        const g = e.rnd.next() * oe;
                        x.spawn(l + Math.cos(g) * f, s.waterLevel + .1, c + Math.sin(g) * f, Math.cos(g) * 1.5, e.rnd.range(2, 3.5), Math.sin(g) * 1.5, .45, .12, .08)
                    }
                }
                r.ripple = e.now + (d ? o.anim === "dash" ? .12 : .25 : 1.2)
            }
            if (o.kind === "hero" && r.bush !== o.bushId) {
                const m = l,
                    x = c,
                    p = e.particles.use(Mt.broadleaf);
                for (let g = 0; g < e.n(6); g++) {
                    const y = e.rnd.next() * oe;
                    p.spawn(m + Math.cos(y) * f * .8, e.rnd.range(.4, 1.1), x + Math.sin(y) * f * .8, Math.cos(y) * e.rnd.range(1, 2.4), e.rnd.range(1.5, 3), Math.sin(y) * e.rnd.range(1, 2.4), e.rnd.range(.6, .9), .26, .2)
                }
                r.bush = o.bushId
            }
        }
        if ((i & 31) === 0)
            for (const [o, r] of this.states) i - r.seen > 60 && this.states.delete(o)
    }
    reset() {
        this.states.clear()
    }
}

function $0(n, t, e = .5, s = 1) {
    return n.anchor(t) ? n.a.y + n.a.height * e : s
}

function bo(n, t) {
    return n.unitId === t.playerId || n.targetId === t.playerId
}

function t8(n) {
    return n.cast.type === "self" ? n.cast.radius : n.cast.range
}

function _x(n) {
    return n.cast.type === "direction" ? n.cast.width : 1
}

function Nr(n, t) {
    const e = n.values[t];
    return typeof e == "number" ? e : e ? e[0] : 0
}
const cs = ws.chijin,
    zb = Se.chijin.skills.s2,
    $P = Se.chijin.skills.ult,
    ba = Lt(16760928),
    e8 = 1.45,
    n8 = 2.6;

function wx(n, t, e, s, i, a, o, r, l, c, f) {
    return QM(n, t, e, s, i, a, o, cs.glow, ba, r, l, c, e8, f, n8)
}

function s8(n, t, e, s, i, a, o, r, l, c) {
    const f = qo(n, t, e, s, i, a, o, cs.glow, e8, l, !1, .8);
    f.k = r / U1;
    const d = qo(n, t, e + .04, s, i, a * 1.03, o * .7, ba, n8 * .8, l, !1, .7);
    d.k = r / U1, c.push(f, d)
}

function GP(n, t, e, s, i, a, o, r) {
    const l = n.rnd,
        c = n.n(r),
        f = Math.sign(a - i) || 1;
    for (let d = 0; d < c; d++) {
        const h = (d + l.next()) / c,
            u = i + (a - i) * h,
            m = s * l.range(.7, .98),
            x = t + Math.cos(u) * m,
            p = e + Math.sin(u) * m,
            g = -Math.sin(u) * f,
            y = Math.cos(u) * f,
            v = h * o;
        n.particles.use(Mt.dust).spawn(x, .2, p, g * 2.2 + Math.cos(u) * 1.2, l.range(.6, 1.6), y * 2.2 + Math.sin(u) * 1.2, l.range(.45, .7), .6, 1.3, v), d % 2 === 0 && n.particles.use(Mt.spark).tint(ba, cs.deep).spawn(x, l.range(.3, .9), p, g * l.range(5, 9), l.range(1, 3.5), y * l.range(5, 9), .26, .11, .04, v)
    }
}
const VP = (n, t, e) => {
        const s = t.pos.x,
            i = t.pos.y,
            a = $0(n, t.targetId, .5, 1);
        let o = 0;
        n.anchor(t.unitId) && (o = Math.atan2(i - n.a.z, s - n.a.x));
        const r = Math.cos(o),
            l = Math.sin(o);
        wx(n, s - r * 1.75, a + .35, i - l * 1.75 + .55, o, 2, .26, 2.1, Math.PI / 2 - .45, !1), vs(n, s, a, i, 1.7, ba, cs.deep, r, l, 9, le.flashSkill, 10), O1(n, s, a - .2, i, 8, 8, ba, cs.deep, r, l, .5), n.decals.add(Xt.streak, s + r * .4, i + l * .4, 1.3, .5).rot(o, .16).params(0, 0).color(cs.glow, 1.6).under(cs.dark, .6), bn(n, s, i, 1.3, .26, cs.glow, 1.3, .25, .25), bo(t, e) && n.shake(.1, s, i)
    },
    WP = (n, t, e) => {
        const s = t.pos.x,
            i = t.pos.y,
            a = t.dir?.x ?? 1,
            o = t.dir?.y ?? 0,
            r = Math.atan2(o, a),
            l = t.radius ?? 5.5,
            c = t.angle ?? 1.92,
            f = c / 2,
            d = n.rnd;
        n.decals.add(Xt.cone, s, i, l, .6).rot(r).params(f, .35).color(cs.glow, 1.8).under(cs.dark, .4), wx(n, s, 1, i, r, l, .34, c, .06, !0), GP(n, s, i, l, r + f, r - f, .13, 14);
        const h = n.particles.use(Mt.streak).tint(W.white, cs.hot),
            u = n.n(6);
        for (let m = 0; m < u; m++) {
            const x = d.next(),
                p = r + f - c * x,
                g = l * d.range(.55, .9);
            h.spawn(s + Math.cos(p) * g, d.range(.6, 1.5), i + Math.sin(p) * g, Math.sin(p) * 11, d.signed() * .6, -Math.cos(p) * 11, .14, .1, .03, x * .12)
        }
        n.particles.use(Mt.hitFlash).tint(W.white, ba).spawn(s + a * 1.1, 1.1, i + o * 1.1, 0, 0, 0, le.flashSkill, 1, 1.7), n.light(s + a * l * .5, i + o * l * .5, 1.5, cs.glow, 7, l * 1.6, .3), n.shake(bo(t, e) ? le.shakeSkill : .06, s, i)
    },
    jP = (n, t, e) => {
        const s = t.from ?? t.pos,
            i = t.to ?? t.pos;
        let a = i.x - s.x,
            o = i.y - s.y;
        const r = Math.hypot(a, o) || .01;
        a /= r, o /= r;
        const l = Math.atan2(o, a),
            c = r / Nr(zb, "dashSpeed"),
            f = t.unitId ?? -1,
            d = n.rnd,
            h = n.particles.use(Mt.dust);
        for (let u = 0; u < n.n(5); u++) h.spawn(s.x + d.signed() * .4, d.range(.1, .5), s.y + d.signed() * .4, -a * d.range(2, 5) + d.signed(), d.range(.4, 1.6), -o * d.range(2, 5) + d.signed(), d.range(.45, .75), .6, 1.4);
        n.decals.add(Xt.streak, (s.x + i.x) / 2, (s.y + i.y) / 2, r / 2 + .4, .6).rot(l, _x(zb) * .4 / (r / 2 + .4)).params(.6, .6 / c).color(cs.glow, 1.5, .85).under(cs.dark, .45), n.anchor(f) && (n.trail(f, $n.dust, c + .05, .45), n.trail(f, $n.energy, c + .06, 1.2, ba, cs.deep));
        for (let u = 0; u < 3; u++) {
            const m = .28 + u * .26,
                x = s.x + a * r * m,
                p = s.y + o * r * m,
                g = [];
            wx(n, x - a * .7, 1.05, p - o * .7, l, 1.35, .3, 1.9, (u % 2 === 0 ? 1 : -1) * 1.05, u % 2 === 1, g);
            for (const y of g) y.delay(m * c);
            O1(n, x, .9, p, 2, 6, ba, cs.deep, a, o, .6)
        }
        n.after(c, () => {
            n.particles.use(Mt.hitFlash).tint(W.white, ba).spawn(i.x, 1, i.y, 0, 0, 0, le.flashBasic, .9, 1.4), O1(n, i.x, .8, i.y, 5, 7, ba, cs.deep, a, o, .5);
            const u = n.particles.use(Mt.dust);
            for (let m = 0; m < n.n(3); m++) u.spawn(i.x + d.signed() * .3, .2, i.y + d.signed() * .3, a * d.range(1, 3), d.range(.4, 1.2), o * d.range(1, 3), .5, .6, 1.3)
        }), t.unitId === e.playerId && n.shake(.08, s.x, s.y)
    },
    qP = (n, t, e) => {
        const s = t.pos.x,
            i = t.pos.y,
            a = t8($P),
            o = t.unitId ?? -1,
            r = n.anchor(o),
            l = n.rnd;
        bn(n, s, i, a, .42, cs.glow, 1.9, .12, .4), Ha(n, s, i, 12, .8, 6.5, W.dust, W.dustDark, 1.3, .7);
        const c = n.particles.use(Mt.streak).tint(W.white, cs.hot),
            f = n.n(12);
        for (let h = 0; h < f; h++) c.orbit(s, l.range(.3, 1.6), i, a * l.range(.15, .3), a * l.range(.8, 1.05), l.next() * oe, -8, l.range(0, 1), l.range(.26, .36), .14, .04);
        const d = r && n.a.unit ? n.a.unit.facing : 0;
        for (let h = 0; h < 2; h++) {
            const u = [];
            s8(n, r ? 0 : s, 1 + h * .3, r ? 0 : i, d + h * Math.PI, a * .75, .4, 1.9, h === 0 ? .1 : -.1, u);
            for (const m of u) m.spin(0, 13, 0).scale(a * .35, a * .95).fade(.1, .5), r && m.follow(o)
        }
        n.particles.use(Mt.hitFlash).tint(W.white, ba).spawn(s, 1.2, i, 0, 0, 0, le.flashBig, 1.6, 2.6), O1(n, s, 1, i, 10, 9, ba, cs.deep), n.light(s, i, 1.8, cs.glow, le.lightMax, 10, .35), n.shake(bo(t, e) ? .3 : .15, s, i)
    },
    XP = (n, t) => {
        const e = t.pos.x,
            s = t.pos.y,
            i = t.radius ?? 4.2,
            a = n.rnd,
            o = t.unitId ?? -1,
            r = n.anchor(o),
            l = n.decals.add(Xt.ring, e, s, i, .3).params(.55, 1).color(cs.glow, 1.2, .7).under(cs.dark, .2);
        r && l.follow(o);
        const c = a.next() * oe;
        for (let h = 0; h < 2; h++) {
            const u = [];
            s8(n, r ? 0 : e, .95 + h * .4, r ? 0 : s, c + h * Math.PI, i * .97, .32, 2, h === 0 ? .1 : -.1, u);
            for (const m of u) m.spin(0, 15, 0).fade(.12, .45), r && m.follow(o)
        }
        const f = n.particles.use(Mt.spark).tint(ba, cs.deep),
            d = n.n(8);
        for (let h = 0; h < d; h++) {
            const u = a.next() * oe,
                m = i * a.range(.8, 1);
            f.spawn(e + Math.cos(u) * m, a.range(.5, 1.5), s + Math.sin(u) * m, Math.sin(u) * a.range(6, 10), a.range(.5, 3), -Math.cos(u) * a.range(6, 10), a.range(.2, .3), .12, .04)
        }
    },
    YP = {
        chijin_passive_hit: VP,
        chijin_s1_slash: WP,
        chijin_s2_dash: jP,
        chijin_ult_start: qP,
        chijin_ult_tick: XP
    },
    di = ws.fengling,
    KP = Se.fengling.skills.s2;

function i8(n, t, e, s, i, a, o = 0) {
    const r = qo(n, t - Math.cos(i) * a * .8, e, s - Math.sin(i) * a * .8 + .3, i, a, .16, di.hot, 2.2, Math.PI / 2, !1, .95);
    r.rot(Math.PI / 2 - .35, -i, o).scale(a * .92, a * 1.06).fade(.02, .35), r.k = .5
}
const ZP = (n, t) => {
        const e = t.dir?.x ?? 1,
            s = t.dir?.y ?? 0,
            i = Math.atan2(s, e),
            a = t.pos.x + e * .8,
            o = t.pos.y + s * .8,
            r = 1.4,
            l = n.rnd;
        n.particles.use(Mt.hitFlash).tint(W.white, di.hot).spawn(a, r, o, 0, 0, 0, le.flashBasic, .7, 1.2), i8(n, a, r, o, i, 1), n.glow.spawn(qe.hoop, sn.hoop, .22).at(a + e * .3, r, o + s * .3).vel(e * 12, 0, s * 12).rot(0, -i, -Math.PI / 2).scale(.15, .75).color(W.white, 1.5, .85).fade(.1, .35);
        const c = n.particles.use(Mt.streak).tint(W.white, di.hot);
        for (let f = 0; f < 3; f++) c.spawn(a + l.signed() * .12, r + l.signed() * .15, o + l.signed() * .12, e * l.range(20, 28), 0, s * l.range(20, 28), l.range(.12, .18), .1, .03, f * .015);
        for (const f of [1, -1]) km(n, t.pos.x + e * .6, t.pos.y + s * .6, 4, .3, e * 1.5 - s * f * 3.2, s * 1.5 + e * f * 3.2);
        n.decals.add(Xt.streak, a + e * 2.2, o + s * 2.2, 2.6, .3).rot(i, .1).params(0, 6).color(W.white, 1.1, .7).under(W.black, 0)
    },
    QP = (n, t) => {
        const e = t.from ?? t.pos,
            s = t.to ?? t.pos;
        let i = s.x - e.x,
            a = s.y - e.y;
        const o = Math.hypot(i, a) || .01;
        i /= o, a /= o;
        const r = Math.atan2(a, i),
            l = o / Nr(KP, "dashSpeed"),
            c = t.unitId ?? -1;
        Ni(n, e.x, .2, e.y, 4, .35, .95, W.dust, W.dustDark, .5), km(n, e.x, e.y, 5, .35, -i * 2, -a * 2, 2.6), n.decals.add(Xt.streak, (e.x + s.x) / 2, (e.y + s.y) / 2, o / 2 + .3, .4).rot(r, .32 / (o / 2 + .3)).params(.2, .4 / l).color(di.glow, 1.2, .75).under(W.black, 0), n.anchor(c) && (n.trail(c, $n.white, l + .05, .55, W.white, di.glow), n.trail(c, $n.thin, l + .05, 1.25, di.hot, di.glow)), n.after(l, () => {
            Ni(n, s.x, .15, s.y, 2, .3, .8, W.dust, W.dustDark, .4), Mm(n, s.x, 1.2, s.y, 2, 1.4, -i * 1.5, -a * 1.5)
        })
    },
    JP = (n, t) => {
        const e = t.pos.x,
            s = t.pos.y,
            i = n.rnd,
            a = n.anchor(t.unitId) && n.a.unit ? n.a.unit.facing : 0,
            o = n.particles.use(Mt.arrow).tint(W.plume, di.hot),
            r = n.n(12);
        for (let l = 0; l < r; l++) o.spawn(e + i.signed() * .4, 1.8 + i.next() * .5, s + i.signed() * .4, i.signed() * 2.2, i.range(26, 36), i.signed() * 2.2, i.range(.28, .36), .5, .4, i.next() * .16);
        Lr(n, e, s, .24, 9, .4, di.glow, 1.5, .5), i8(n, e + Math.cos(a) * .5, 1.7, s + Math.sin(a) * .5, a, 1.05, .9), bn(n, e, s, 1.8, .34, di.glow, 1.2, .2, .2), Mm(n, e, 1.5, s, 5, 2.6), km(n, e, s, 5, .6, 0, 0, 3), n.particles.use(Mt.hitFlash).tint(W.white, di.hot).spawn(e, 2.1, s, 0, 0, 0, le.flashSkill, .9, 1.5), n.light(e, s, 2, di.glow, 5, 7, .3)
    },
    tD = (n, t) => {
        const e = t.pos.x,
            s = t.pos.y,
            i = t.radius ?? 5,
            a = n.rnd;
        let o = -1.6,
            r = -1.1;
        if (n.anchor(t.unitId)) {
            const d = e - n.a.x,
                h = s - n.a.z,
                u = Math.hypot(d, h);
            u > .5 && (o = d / u * 2.6, r = h / u * 2.6)
        }
        const l = 10,
            c = n.particles,
            f = n.n(16);
        for (let d = 0; d < f; d++) {
            const h = a.next() * oe,
                u = Math.sqrt(a.next()) * i * .96,
                m = e + Math.cos(h) * u,
                x = s + Math.sin(h) * u,
                p = a.range(.15, .2),
                g = a.next() * .3;
            c.use(Mt.arrow).tint(W.plume, di.hot).spawn(m - o, l, x - r, o / p, -l / p, r / p, p, .56, .5, g), c.use(Mt.dust).spawn(m, .12, x, o * .25, a.range(.5, 1.1), r * .25, .35, .3, .7, g + p), d % 3 === 0 ? km(n, m, x, 1, .1, o * .6, r * .6, 2.4, g + p) : c.use(Mt.chip).tint(W.white, di.glow).spawn(m, .15, x, a.signed() * 2.5, a.range(2, 4.5), a.signed() * 2.5, .18, .1, .03, g + p)
        }
        n.decals.add(Xt.ring, e, s, i, .4).params(.82, 1).color(di.glow, 1.1, .8).under(di.dark, .2)
    },
    eD = {
        fengling_s1_cast: ZP,
        fengling_s2_dash: QP,
        fengling_ult_cast: JP,
        fengling_ult_tick: tD
    };

function Mx(n, t, e, s, i) {
    if (i.x = 0, i.z = 0, !n.anchor(t.unitId)) return;
    const a = e - n.a.x,
        o = s - n.a.z,
        r = Math.hypot(a, o);
    r < .001 || (i.x = a / r, i.z = o / r)
}
const Ei = {
    x: 0,
    z: 0
};

function kx(n, t, e, s, i) {
    const a = n.anchors.unit(t.unitId ?? -1);
    if (!(!a || a.kind !== "hero")) {
        for (const o of a.buffs)
            if (o.id === "ember_might") {
                H0(n, e, s, i, 4, 5, W.emberHot, W.ember, Ei.x, Ei.z, .4, .35, .12);
                return
            }
    }
}
const nD = (n, t) => {
        const e = t.pos.x,
            s = t.pos.y,
            i = $0(n, t.targetId, .5, 1),
            a = n.a.unit !== null && (n.a.unit.kind === "hero" || n.a.unit.kind === "monster");
        Mx(n, t, e, s, Ei), vs(n, e, i, s, a ? 1.25 : .9, W.warm, W.sparkDeep, Ei.x, Ei.z, a ? 7 : 4, le.flashBasic, 9), bn(n, e, s, a ? 1.05 : .75, .22, W.spark, 1.3, .3, .2), a && n.particles.use(Mt.crescent).tint(W.warm, W.sparkDeep).spawn(e, i, s, 0, 0, 0, .12, .8, 1.5), kx(n, t, e, i, s)
    },
    sD = (n, t) => {
        const e = t.pos.x,
            s = t.pos.y,
            i = $0(n, t.targetId, .5, 1),
            a = n.a.unit !== null && (n.a.unit.kind === "hero" || n.a.unit.kind === "monster");
        Mx(n, t, e, s, Ei), vs(n, e, i, s, a ? 1.25 : .9, W.magic, W.magicDeep, Ei.x, Ei.z, a ? 5 : 3, le.flashBasic, 7), bn(n, e, s, a ? 1.05 : .75, .24, W.magic, 1.3, .3, .2), jo(n, e, i, s, a ? 4 : 2, 3, W.magic, W.magicDeep, .35, .28), kx(n, t, e, i, s)
    },
    iD = (n, t, e) => {
        const s = t.pos.x,
            i = t.pos.y,
            a = $0(n, t.targetId, .5, 1);
        Mx(n, t, s, i, Ei);
        const o = Ei.x === 0 && Ei.z === 0 ? 1 : Ei.x,
            r = Ei.x === 0 && Ei.z === 0 ? 0 : Ei.z;
        vs(n, s, a, i, 2, W.crit, W.critDeep, o, r, 12, le.flashBig, 12), n.particles.use(Mt.streak).tint(W.white, W.crit).spawn(s - o * .9, a + .7, i - r * .9, o * 26, -16, r * 26, .1, .42, .12), n.particles.use(Mt.crescent).tint(W.crit, W.critDeep).spawn(s, a, i, 0, 0, 0, .2, 1.4, 2.8), bn(n, s, i, 1.5, .3, W.critDeep, 1.5, .2, .35), kx(n, t, s, a, i), bo(t, e) && (n.shake(le.shakeSkill, s, i), n.light(s, i, a, W.crit, 4, 5, .2))
    },
    aD = (n, t, e) => {
        const s = t.pos.x,
            i = t.pos.y,
            a = $0(n, t.targetId, .45, 1),
            o = Fa(t.team);
        vs(n, s, a, i, 1.7, o.hot, o.glow, 0, 0, 8, le.flashSkill, 8), U0(n, s, a, i, 4, 5, 4, o.hot, o.glow, .2), bn(n, s, i, 1.25, .3, o.glow, 1.5, .2, .3), F0(n, s, i, 4, 3.5, 4, .3, W.rock, W.dustDark, .2), Ni(n, s, .2, i, 2, .3, .9, W.dust, W.dustDark, .5), t.targetId === e.playerId && (n.shake(.1, s, i), n.light(s, i, a, o.glow, 5, 5, .25))
    },
    oD = (n, t) => {
        const e = t.unitId ?? -1,
            s = n.anchor(e),
            i = s ? n.a.x : t.pos.x,
            a = s ? n.a.z : t.pos.y,
            o = s ? n.a.y : 0,
            r = s ? n.a.radius : .6,
            l = n.decals.add(Xt.glow, i, a, 1.5 + r, .8).params(1.4).color(W.heal, 1).under(W.black, 0),
            c = n.decals.add(Xt.ring, i, a, 1.3 + r, .45).params(.25, 1).color(W.healDeep, 1.4).under(W.shadow, .2),
            f = wm(n, s ? 0 : i, (s ? 0 : o) + .25, s ? 0 : a, r + .55, r + .25, 2.4, .6, W.heal, 1.5, .85);
        s && (l.follow(e), c.follow(e), f.follow(e));
        const d = n.particles.use(Mt.plus),
            h = n.rnd,
            u = n.n(7);
        for (let m = 0; m < u; m++) {
            const x = h.next() * oe,
                p = h.range(.4, r + .5);
            d.spawn(i + Math.cos(x) * p, o + h.range(.3, 1.1), a + Math.sin(x) * p, 0, h.range(1.2, 2), 0, h.range(.55, .8), .28, .4, h.range(0, .2))
        }
        jo(n, i, o + 1, a, 4, 1.6, W.heal, W.healDeep, .6, .26)
    },
    rD = (n, t) => {
        const e = t.pos.x,
            s = t.pos.y,
            i = $0(n, t.unitId, .5, 1.1),
            a = (n.a.unit ? n.a.radius : .6) + .7;
        vs(n, e, i, s, 1.6, W.frost, W.frostDeep, 0, 0, 6, le.flashSkill, 6), Hh(n, e, i, s, a, a * 1.5, .22, W.frost, 1.4, .8);
        const o = n.particles.use(Mt.hex),
            r = n.rnd,
            l = n.n(8);
        for (let c = 0; c < l; c++) {
            const f = r.next() * oe,
                d = r.range(-.2, .9),
                h = Math.sqrt(1 - d * d * .8),
                u = r.range(3, 6.5);
            o.spawn(e + Math.cos(f) * h * a * .8, i + d * a * .8, s + Math.sin(f) * h * a * .8, Math.cos(f) * h * u, d * u + 1.5, Math.sin(f) * h * u, r.range(.4, .65), .36, .2)
        }
        U0(n, e, i, s, 6, 6, 4, W.white, W.frost, .2)
    };

function Sx(n, t, e, s, i, a, o) {
    const r = s >= 0 ? 0 : t,
        l = s >= 0 ? 0 : e,
        c = n.glow.spawn(qe.pillar, sn.pillar, .5).at(r, .05, l).scale3(.75, o * .6, .75, .12, o, .12).color(i, 1.1, .55).fade(.06, .4).opt(.3, .9, 1),
        f = n.glow.spawn(qe.pillar, sn.pillar, .42).at(r, .05, l).scale3(.22, o * .8, .22, .05, o * 1.1, .05).color(a, 1.6, .85).fade(.04, .45).opt(.45, .7, 1);
    s >= 0 && (c.follow(s), f.follow(s))
}
const lD = (n, t, e) => {
        const s = t.unitId ?? -1,
            i = n.anchor(s),
            a = i ? n.a.x : t.pos.x,
            o = i ? n.a.z : t.pos.y,
            r = i ? s : -1,
            l = n.decals.add(Xt.rune, a, o, 1.6, .9).params(5, 1.4).color(W.gold, 1.5, .95).under(W.shadow, .25);
        i && l.follow(s), Sx(n, a, o, r, W.gold, W.goldHot, 6.5);
        for (let h = 0; h < 2; h++) {
            const u = wm(n, i ? 0 : a, .2, i ? 0 : o, .95 - h * .12, .6, 3.6, .55, W.goldHot, 1.5, .85).delay(h * .12);
            i && u.follow(s)
        }
        const c = n.particles.use(Mt.star).tint(W.goldHot, W.gold),
            f = n.rnd,
            d = n.n(9);
        for (let h = 0; h < d; h++) c.orbit(a, f.range(.1, .6), o, f.range(.6, 1), f.range(.25, .6), f.next() * oe, f.range(2, 5), f.range(2.2, 3.8), f.range(.6, .9), .26, .1, f.range(0, .25));
        n.light(a, o, 2, W.gold, s === e.playerId ? 6 : 3.5, 6, le.lightDur)
    },
    cD = (n, t, e) => {
        const s = t.pos.x,
            i = t.pos.y,
            a = t.unitId === e.playerId,
            o = Fa(t.team),
            r = a ? W.green : o.glow;
        Sx(n, s, i, -1, r, o.hot, 9), n.decals.add(Xt.rune, s, i, 1.6, 1.1).params(6, -.9).color(r, 1.5, .95).under(W.shadow, .25), bn(n, s, i, 2.2, .45, r, 1.4, .15, .25);
        const l = n.particles.use(Mt.streak).tint(o.hot, r),
            c = n.rnd,
            f = n.n(10);
        for (let d = 0; d < f; d++) {
            const h = c.next() * oe,
                u = c.range(.2, .9);
            l.spawn(s + Math.cos(h) * u, c.range(5, 8), i + Math.sin(h) * u, 0, -c.range(10, 14), 0, c.range(.35, .5), .12, .06, c.range(0, .3))
        }
        jo(n, s, 1.2, i, 7, 2.6, W.white, r, .7, .3), n.light(s, i, 2.5, r, a ? 6 : 4, 7, le.lightDur), a && n.shake(.1, s, i)
    },
    fD = (n, t) => {
        const e = t.pos.x,
            s = t.pos.y;
        bn(n, e, s, 1.5, .35, W.blue, 1.4, 1, .2);
        const i = n.particles.use(Mt.glint).tint(W.white, W.blue),
            a = n.rnd,
            o = n.n(8);
        for (let r = 0; r < o; r++) i.orbit(e, a.range(.1, .4), s, a.range(1.2, 1.6), .45, a.next() * oe, a.range(4, 7), a.range(1, 2.2), a.range(.45, .7), .26, .1, a.range(0, .15))
    },
    dD = (n, t) => {
        const e = t.pos.x,
            s = t.pos.y;
        Sx(n, e, s, -1, W.blue, W.frost, 8), n.decals.add(Xt.star, e, s, 1.5, .55).params(6, 2.6).color(W.frost, 1.5, .95).under(W.shadow, .2), bn(n, e, s, 2, .4, W.blue, 1.4, .15, .2), jo(n, e, 1.2, s, 9, 3.6, W.white, W.blue, .6, .3), n.light(e, s, 2, W.blue, 5, 6, le.lightDur)
    },
    hD = (n, t, e) => {
        const s = t.from ?? t.pos,
            i = t.to ?? t.pos;
        let a = i.x - s.x,
            o = i.y - s.y;
        const r = Math.hypot(a, o) || 1;
        a /= r, o /= r;
        const l = 1.1;
        vs(n, s.x, l, s.y, 1.5, W.goldHot, W.gold, -a, -o, 4, le.flashSkill, 5), n.decals.add(Xt.ring, s.x, s.y, 1.3, .3).params(1, .15).color(W.gold, 1.4).under(W.shadow, .2);
        const c = n.particles.use(Mt.streak).tint(W.white, W.gold),
            f = n.rnd,
            d = n.n(8);
        for (let h = 0; h < d; h++) {
            const u = f.range(10, 22);
            c.spawn(s.x + f.signed() * .45, l + f.signed() * .6, s.y + f.signed() * .45, a * u + f.signed() * 1.5, f.signed() * 1.2, o * u + f.signed() * 1.5, f.range(.12, .22), .14, .05)
        }
        n.ribbons.trace($n.energy, s.x, l, s.y, i.x, l, i.y, .07, W.goldHot, W.gold), n.decals.add(Xt.streak, (s.x + i.x) / 2, (s.y + i.y) / 2, r / 2, .28).rot(Math.atan2(o, a), .45 / r).params(0, 9).color(W.gold, 1.3).under(W.black, 0), n.after(.06, () => {
            vs(n, i.x, l, i.y, 1.9, W.goldHot, W.gold, a, o, 6, le.flashSkill, 6), bn(n, i.x, i.y, 1.6, .32, W.gold, 1.5, .15, .25), jo(n, i.x, l, i.y, 6, 3.6, W.white, W.gold, .45, .28), n.light(i.x, i.y, 1.5, W.gold, 4, 6, .25)
        }), t.unitId === e.playerId && n.shake(.08, i.x, i.y)
    },
    uD = (n, t) => {
        const e = t.pos.x,
            s = t.pos.y,
            i = t.value ?? 30,
            a = n.rnd,
            o = n.particles;
        L0(n, e, .8, s, .8, W.gold, .12);
        const r = Math.min(8, Math.max(3, Math.round(2 + i / 24))),
            l = n.anchor(t.unitId),
            c = l ? n.a.x : e,
            f = l ? n.a.z : s,
            d = l ? n.a.y + n.a.height * .5 : .3,
            h = Mt.coin.gravity;
        o.use(Mt.coin);
        for (let u = 0; u < r; u++) {
            const m = e + a.signed() * .4,
                x = s + a.signed() * .4,
                p = .6 + a.next() * .5,
                g = (l ? .5 : .6) + u * .035 + a.next() * .08,
                y = l ? 0 : a.signed() * 1.4,
                v = l ? 0 : a.signed() * 1.4;
            o.spawn(m, p, x, (c + y - m) / g, (d - p) / g + .5 * h * g, (f + v - x) / g, g, .3, .24, u * .025)
        }
        if (l) {
            o.use(Mt.glint).tint(W.goldHot, W.gold);
            for (let u = 0; u < 2; u++) o.spawn(c + a.signed() * .3, d + a.signed() * .3, f + a.signed() * .3, a.signed(), 1 + a.next(), a.signed(), .35, .36, .1, .5 + u * .07)
        }
    };

function a8(n, t, e, s, i, a, o) {
    L0(n, t, e, s, 1.6 * o, i, .14, !0), H0(n, t, e, s, 6, 8, i, a, 0, 0, 0, .4, .14), F0(n, t, s, 4, 4, 7, .4, W.rock, W.dustDark, .26), Ni(n, t, e, s, 3, .6, 1.5 * o, W.smoke, W.smokeDark, 1)
}

function o8(n, t, e, s, i, a, o, r) {
    yx(n, t, e, Math.round(s * .35), a, i, .5), F0(n, t, e, s, a * 1.2, i * 1.1, 1.1, W.rock, W.dustDark, .34), U0(n, t, 2.5, e, Math.round(s * .6), a, i * .9, o, r, .3)
}
const pD = (n, t) => {
        const e = t.pos.x,
            s = t.pos.y,
            i = Fa(t.team),
            a = n.rnd;
        L0(n, e, 3, s, 4.5, i.hot, .2, !0), Hh(n, e, 1.5, s, 1, 5, .38, i.glow, 1.4, .7), Lr(n, e, s, 1.2, 7, .5, i.glow, 1.3, .6), bn(n, e, s, 6.5, .6, i.glow, 1.6, .1, .4), n.light(e, s, 3.5, i.glow, le.lightMax, 16, le.lightDur), n.shake(.45, e, s), o8(n, e, s, 26, 12, 7.5, i.hot, i.glow), Ha(n, e, s, 14, 1.4, 6, W.dust, W.dustDark, 2.2, 1.5), Ni(n, e, .8, s, 8, 1.8, 2.4, W.dust, W.smoke, 1.6), n.decals.add(Xt.cracks, e, s, 4.6, 4).params(0, .1).color(i.glow, 1.3).under(W.shadow, .9), xx(n, e, s, 4.3, 5, i.glow);
        for (let l = 0; l < 3; l++) {
            const c = a.next() * oe,
                f = a.range(.8, 2.4),
                d = a.range(1, 4);
            n.after(.2 + l * .22 + a.next() * .1, () => a8(n, e + Math.cos(c) * f, d, s + Math.sin(c) * f, i.hot, i.glow, .8))
        }
        const o = n.particles.use(Mt.smoke),
            r = n.n(14);
        for (let l = 0; l < r; l++) o.spawn(e + a.signed() * 1.3, a.range(.4, 1.5), s + a.signed() * 1.3, a.signed() * .5, a.range(1.6, 3.2), a.signed() * .5, a.range(1.3, 2), 1.5, 3.4, .2 + a.next() * 2);
        gf(n, e, .5, s, 18, 2, 1.6, i.hot, i.glow, 2, .18)
    },
    mD = (n, t) => {
        const e = t.pos.x,
            s = t.pos.y,
            i = Fa(t.team),
            a = n.rnd;
        n.decals.add(Xt.ring, e, s, 9, .5).params(1, .08).color(i.hot, 1.6).under(W.shadow, .3), gP(n, e, 4, s, 4.5, .6, .5, i.hot, 2).opt(1, 1.2, 3);
        const o = n.particles.use(Mt.glint).tint(i.hot, i.glow),
            r = n.n(22);
        for (let l = 0; l < r; l++) o.orbit(e, a.range(1, 6), s, a.range(5, 8), .4, a.next() * oe, a.range(3, 6), a.range(-1, 1), .5, .45, .18, a.range(0, .1));
        n.light(e, s, 4, i.hot, 6, 12, le.lightDur), n.shake(.25, e, s), n.after(.5, () => {
            L0(n, e, 4, s, 8, i.hot, .22, !0), Hh(n, e, 2, s, 1.5, 10, .55, i.glow, 1.5, .7), Lr(n, e, s, 1.8, 11, .85, i.glow, 1.4, .6), Lr(n, e, s, .6, 12, .6, i.hot, 1.8, .8), bn(n, e, s, 10, .7, i.glow, 1.8, .08, .45), bn(n, e, s, 14, .9, i.hot, 1.3, .15, .3, .16), o8(n, e, s, 40, 15, 10, i.hot, i.glow), Ha(n, e, s, 22, 2.4, 9, W.dust, W.dustDark, 3, 1.9), n.decals.add(Xt.rune, e, s, 7.5, 3).params(8, .5).color(i.glow, 1.5).under(W.shadow, .35), n.decals.add(Xt.cracks, e, s, 9, 4).params(0, .2).color(i.glow, 1.5).under(W.shadow, .9), xx(n, e, s, 7.5, 4, i.glow), n.light(e, s, 5, i.glow, le.lightMax, 22, le.lightDur), n.shake(.5, e, s);
            for (let h = 0; h < 7; h++) {
                const u = a.next() * oe,
                    m = a.range(2, 7),
                    x = a.range(.8, 4.5);
                n.after(.2 + h * .27 + a.next() * .1, () => {
                    a8(n, e + Math.cos(u) * m, x, s + Math.sin(u) * m, i.hot, i.glow, 1.1), bn(n, e + Math.cos(u) * m, s + Math.sin(u) * m, 2.2, .35, i.glow, 1.3, .2, .2), n.shake(.15, e, s)
                })
            }
            const l = n.particles.use(Mt.glint).tint(i.hot, i.glow),
                c = n.n(36);
            for (let h = 0; h < c; h++) {
                const u = a.next() * oe,
                    m = Math.sqrt(a.next()) * 9;
                l.spawn(e + Math.cos(u) * m, a.range(5, 11), s + Math.sin(u) * m, a.signed() * .6, -a.range(1.5, 3.5), a.signed() * .6, a.range(1.2, 2), .38, .12, .4 + a.next() * 2.4)
            }
            const f = n.particles.use(Mt.smoke),
                d = n.n(22);
            for (let h = 0; h < d; h++) f.spawn(e + a.signed() * 3, a.range(.4, 2), s + a.signed() * 3, a.signed() * .7, a.range(1.8, 3.6), a.signed() * .7, a.range(1.6, 2.4), 2.2, 4.4, .3 + a.next() * 2.6);
            gf(n, e, .6, s, 26, 4, 2.2, i.hot, i.glow, 2.4, .22)
        })
    },
    gD = (n, t) => {
        const e = t.unitId ?? -1,
            s = n.anchor(e),
            i = s ? n.a.x : t.pos.x,
            a = s ? n.a.z : t.pos.y,
            o = s ? n.a.radius : .6;
        let r = 2;
        const l = n.a.unit;
        if (s && l)
            for (const u of l.buffs) u.duration - u.timeLeft > .5 || (u.id === "frost_insight" ? r = 0 : u.id === "ember_might" && (r = 1));
        const c = r === 0 ? W.frostDeep : r === 1 ? W.ember : W.gold,
            f = r === 0 ? W.frostHot : r === 1 ? W.emberHot : W.goldHot,
            d = () => {
                const u = n.anchor(e),
                    m = u ? n.a.x : i,
                    x = u ? n.a.z : a,
                    p = u ? n.a.y + n.a.height * .5 : 1,
                    g = n.decals.add(Xt.sigil, m, x, o * (r === 0 ? 1.6 : r === 1 ? 1.85 : 2.1) + .35, .9).params(r === 2 ? 2 : r, .35).rot(0).color(c, 1.6, 1).under(W.shadow, .3),
                    y = n.glow.spawn(qe.pillar, sn.pillar, .5).at(u ? 0 : m, .05, u ? 0 : x).scale3(.4, 2.2, .4, .12, 3, .12).color(f, 1.3, .75).fade(.05, .4).opt(.35, .8, 1);
                if (u && (g.follow(e), y.follow(e)), vs(n, m, p, x, 1.4, f, c, 0, 0, 5, le.flashSkill, 4), r === 0) {
                    const v = n.particles.use(Mt.frost);
                    for (let _ = 0; _ < n.n(8); _++) v.orbit(m, .2, x, o + .4, o + .9, _ / 8 * oe, 3, n.rnd.range(.6, 1.6), .8, .26, .12, n.rnd.range(0, .15))
                } else r === 1 ? gf(n, m, .4, x, 10, o + .3, 2, f, c, .9, .16) : jo(n, m, p, x, 8, 3, W.white, c, .7, .3);
                n.light(m, x, 1.8, c, 4, 6, .3)
            },
            h = CP(n, i, a, r === 0 ? "frost_golem" : r === 1 ? "ember_golem" : null);
        if (h && s) {
            const u = n.glow.hold(qe.sphere, sn.core);
            u.color(f, 1.6, .95), u.add = .6, u.k = 1.6, u.scale(.35);
            const m = h.x,
                x = h.z,
                p = h.y,
                g = n.ribbons.start($n.energy, m, p, x, f, c);
            n.track(e, .6, (y, v) => {
                const _ = v * v * (3 - 2 * v),
                    k = m + (y.x - m) * _,
                    M = x + (y.z - x) * _,
                    S = p + (y.y + y.height * .5 - p) * _ + Math.sin(v * Math.PI) * 1.6;
                u.at(k, S, M), g >= 0 && n.ribbons.move(g, k, S, M)
            }, () => {
                n.glow.release(u), n.ribbons.end(g), d()
            })
        } else d()
    },
    xD = {
        hit_physical: nD,
        hit_magic: sD,
        hit_crit: iD,
        hit_tower: aD,
        heal: oD,
        shield_break: rD,
        level_up: lD,
        respawn: cD,
        recall_start: fD,
        recall_done: dD,
        flash: hD,
        gold_gain: uD,
        tower_destroyed: pD,
        core_destroyed: mD,
        buff_gain: gD
    };

function yD(n, t, e, s, i) {
    const a = Fa(s);
    vs(n, t, 1.2, e, 2, a.hot, a.glow, 0, 0, 6, le.flashBig, 5), Hh(n, t, 1.1, e, .5, 2.4, .3, a.glow, 1.4, .7), bn(n, t, e, 2.6, .5, a.glow, 1.5, .1, .3), Lr(n, t, e, .35, 3.8, .6, a.glow, 1.3, .6), U0(n, t, 1.2, e, 8, 5, 6, a.hot, a.glow, .24);
    const o = n.particles.use(Mt.glint).tint(a.hot, a.glow),
        r = n.rnd,
        l = n.n(12);
    for (let c = 0; c < l; c++) o.orbit(t, r.range(.3, 1.6), e, r.range(.2, .9), r.range(.05, .4), r.next() * oe, r.range(2, 5), r.range(2, 4.5), r.range(.9, 1.4), .32, .1, r.range(0, .4));
    xx(n, t, e, 1.6, 2.5), n.light(t, e, 1.6, a.glow, i ? 6 : 4, 7, le.lightDur), n.shake(i ? .3 : .15, t, e)
}

function vD(n, t, e, s) {
    const i = Fa(s);
    L0(n, t, .7, e, .8, i.hot, .1), U0(n, t, .7, e, 3, 4, 4, i.hot, i.glow, .16), F0(n, t, e, 3, 2.5, 4, .3, W.rock, W.dustDark, .2), Ni(n, t, .2, e, 2, .3, .9, W.dust, W.dustDark, .55)
}

function bD(n, t, e, s, i, a, o, r, l) {
    const c = (l % 2 === 0 ? 1 : -1) * .45,
        f = qo(n, t, e, s, i, r, .14, a, 2.2, c, !0, .95);
    f.k = .7, n.particles.use(Mt.streak).tint(a, o);
    const d = n.rnd,
        h = 2 + (d.next() < .5 ? 1 : 0),
        u = l % 2 === 0 ? 1 : -1;
    for (let m = 0; m < h; m++) {
        const x = i + u * (.5 - m * .45) + d.signed() * .12,
            p = -Math.sin(x) * u,
            g = Math.cos(x) * u;
        n.particles.spawn(t + Math.cos(x) * r * .85, e + d.signed() * .25, s + Math.sin(x) * r * .85, p * 9, d.signed() * .6, g * 9, .12, .09, .03)
    }
}
const He = ws.panyue,
    m1 = Se.panyue.skills.s1,
    r8 = Se.panyue.skills.ult;

function Tx(n, t, e = 0) {
    return n.anchor(t) && n.a.unit ? n.a.unit.facing : e
}

function l3(n, t, e, s, i, a, o, r, l = 4, c = 0) {
    for (let f = 0; f < s; f++) {
        const d = r + f * oe / s,
            h = Math.cos(d),
            u = Math.sin(d),
            m = qo(n, t + h * (i - a * .7), .25, e + u * (i - a * .7), d, a, o, f % 2 === 0 ? He.hot : He.glow, 2, 0, !1, .9);
        m.rot(0, -d, .5).vel(h * l, .6, u * l).scale(a * .7, a * 1.15).fade(.05, .35), m.k = .62, c > 0 && m.delay(c)
    }
}
const _D = (n, t, e) => {
        const s = t.pos.x,
            i = t.pos.y;
        let a = 1,
            o = 0;
        if (n.anchor(t.unitId)) {
            const c = Math.hypot(s - n.a.x, i - n.a.z) || 1;
            a = (s - n.a.x) / c, o = (i - n.a.z) / c
        }
        const r = Math.atan2(o, a);
        n.decals.add(Xt.cracks, s, i, 1.5, 1.1).params(0, .2).color(He.glow, 1.5).under(W.shadow, .8), n.decals.add(Xt.shieldMark, s - a * .25, i - o * .25, 1.15, .7).rot(r, .72).params(.6, .3).color(He.hot, 1.8).under(W.shadow, .6);
        const l = qo(n, s - a * 1.15, .18, i - o * 1.15, r, 1.9, .2, He.hot, 2.3, 0, !1);
        l.scale(1.3, 2.1).k = .55, bn(n, s, i, 1.9, .28, He.glow, 1.4, .3, .25), vs(n, s, .5, i, 1.3, He.hot, He.deep, a, o, 6, le.flashSkill, 8), H0(n, s, .3, i, 5, 6, W.bronze, He.deep, a, o, .4, .3, .11), Ha(n, s, i, 5, .4, 3, W.dust, W.dustDark, .9, .5), Of(n, s, i, 4, 3.5, 5, .3, .22), n.shake(bo(t, e) ? le.shakeSkill : .06, s, i), n.light(s, i, 1, He.glow, 4, 5, .25)
    },
    wD = (n, t) => {
        const e = t.pos.x,
            s = t.pos.y,
            i = t.dir?.x ?? 1,
            a = t.dir?.y ?? 0,
            o = Math.atan2(a, i),
            r = t8(m1),
            l = r / Nr(m1, "dashSpeed"),
            c = n.rnd,
            f = n.particles.use(Mt.dust),
            d = n.n(7);
        for (let x = 0; x < d; x++) {
            const p = c.range(3, 7);
            f.spawn(e + c.signed() * .5, c.range(.1, .6), s + c.signed() * .5, -i * p + c.signed() * 1.5, c.range(.5, 2), -a * p + c.signed() * 1.5, c.range(.5, .9), .7, 1.6)
        }
        Of(n, e, s, 4, 3.5, 4.5, .4, .24), n.decals.add(Xt.streak, e + i * r * .5, s + a * r * .5, r * .5, .55).rot(o, _x(m1) * .5 / (r * .5)).params(.5, 1 / (l / .55)).color(He.glow, 1.2, .8).under(He.dark, .4);
        const h = t.unitId ?? -1;
        if (!n.anchor(h)) return;
        n.trail(h, $n.dust, l + .05, .5), n.trail(h, $n.energy, l + .05, 1.2, He.hot, He.deep), vx(n, i * .95, .05, a * .95, o, 2.5, l + .1, He.hot, 1.9, .95, .2, .44, .1).follow(h).fade(.12, .75);
        for (let x = 0; x < 2; x++) {
            const p = qo(n, i * (.55 - x * .35), 1.3 - x * .9, a * (.55 - x * .35), o, 1.9 + x * .5, l + .1, x === 0 ? He.hot : He.glow, x === 0 ? 2.2 : 1.5, 0, !1, .95).follow(h);
            p.scale(1.4 + x * .4, 1.9 + x * .5).fade(.15, .7).k = .66
        }
        let m = 0;
        n.track(h, l, (x, p, g) => {
            for (m += g; m > .04;) {
                m -= .04, n.particles.use(Mt.dust).spawn(x.x + c.signed() * .5, .25, x.z + c.signed() * .5, -i * 2 + c.signed(), c.range(.4, 1.4), -a * 2 + c.signed(), c.range(.4, .7), .7, 1.5);
                const y = c.chance(.5) ? 1 : -1;
                n.particles.use(Mt.streak).tint(He.hot, He.glow).spawn(x.x + i * .9 - a * y * .7, c.range(.4, 2), x.z + a * .9 + i * y * .7, -i * 9 - a * y * 2, c.signed() * .5, -a * 9 + i * y * 2, .16, .1, .03)
            }
        })
    },
    MD = (n, t, e) => {
        const s = t.pos.x,
            i = t.pos.y,
            a = t.radius ?? Nr(m1, "impactRadius"),
            o = n.rnd,
            r = Tx(n, t.unitId, o.next() * oe),
            l = Math.cos(r),
            c = Math.sin(r);
        vs(n, s + l * .9, 1, i + c * .9, 2.2, He.hot, He.deep, l, c, 8, le.flashSkill, 10), vx(n, s + l * 1, .05, i + c * 1, r, 2.9, .26, He.hot, 2.3, 1, .3, 0, .06).vel(l * 2.5, 0, c * 2.5).fade(.04, .3);
        const f = qo(n, s - l * .3, 1, i - c * .3, r, a * .95, .26, He.hot, 2.3, 0, !1);
        f.scale(a * .55, a * .98).vel(l * 3, 0, c * 3).fade(.04, .35).k = .7, bn(n, s, i, a, .4, He.glow, 1.9, .15, .4), n.decals.add(Xt.cracks, s, i, a * .95, 1.4).params(0, .25).color(He.glow, 1.7).under(W.shadow, .85), l3(n, s, i, 4, a * .72, 1.25, .3, r + Math.PI / 4, 5), Ha(n, s, i, 10, a * .5, 5, W.dust, W.dustDark, 1.4, .85), Of(n, s, i, 10, 5.5, 7.5, a * .4), H0(n, s + l * .9, .8, i + c * .9, 6, 8, W.bronze, He.deep, l, c, .5, .3, .12), n.light(s, i, 1.5, He.glow, le.lightMax, 8, .35), n.shake(bo(t, e) ? le.shakeSkill : .07, s, i)
    },
    kD = (n, t, e) => {
        const s = t.pos.x,
            i = t.pos.y,
            a = t.radius ?? 4.5,
            o = n.rnd,
            r = t.unitId ?? -1,
            l = n.anchor(r),
            c = l ? n.a.height : 2.4,
            f = Tx(n, r, 0);
        for (let u = 0; u < 5; u++) {
            const m = f + u * oe / 5,
                x = vx(n, (l ? 0 : s) + Math.cos(m) * 1.3, .05, (l ? 0 : i) + Math.sin(m) * 1.3, m, 2.3, .5, u === 0 ? He.hot : He.accent, 1.8, .9, .18).delay(u * .015);
            x.vel(Math.cos(m) * .9, 0, Math.sin(m) * .9), l && x.follow(r)
        }
        bn(n, s, i, a, .48, He.glow, 1.8, .25, .4), bn(n, s, i, a, .52, He.hot, 1, .1, .2, .12);
        const d = n.particles.use(Mt.streak).tint(W.white, He.hot),
            h = n.n(6);
        for (let u = 0; u < h; u++) {
            const m = o.next() * oe,
                x = o.range(.15, .55);
            d.spawn(s + Math.cos(m) * x, c * .92 + o.range(0, .3), i + Math.sin(m) * x, Math.cos(m) * 1.6, o.range(6, 10), Math.sin(m) * 1.6, o.range(.18, .26), .13, .04, o.next() * .06)
        }
        n.particles.use(Mt.hitFlash).tint(W.white, He.hot).spawn(s, c * .6, i, 0, 0, 0, le.flashSkill, 1.2, 2), Ha(n, s, i, 10, 1.2, 4.2, W.dust, W.dustDark, 1.2, .75), Of(n, s, i, 5, 4, 5.5, 1.1, .24), n.light(s, i, 1.6, He.glow, 6, 8, .35), n.shake(bo(t, e) ? le.shakeSkill : .06, s, i)
    },
    SD = (n, t, e) => {
        const s = t.from ?? t.pos,
            i = s.x,
            a = s.y,
            o = t.unitId ?? -1,
            r = Nr(r8, "leapTime");
        n.particles.use(Mt.hitFlash).tint(W.white, He.hot).spawn(i, .5, a, 0, 0, 0, le.flashSkill, 1.2, 1.9), bn(n, i, a, 2.5, .36, He.glow, 1.5, .15, .35), n.decals.add(Xt.cracks, i, a, 2, 1.1).params(0, .15).color(He.glow, 1.5).under(W.shadow, .85), Ha(n, i, a, 11, .5, 5.2, W.dust, W.dustDark, 1.4, .85), Of(n, i, a, 6, 4.5, 8, .5), yx(n, i, a, 2, 3.5, 6.5, .28), n.anchor(o) && (n.trail(o, $n.energy, r, 1.3, He.hot, He.deep), n.trail(o, $n.dust, r * .55, .4)), n.shake(t.unitId === e.playerId ? .15 : .08, i, a)
    },
    TD = (n, t, e) => {
        const s = t.pos.x,
            i = t.pos.y,
            a = t.radius ?? 4.5,
            o = n.rnd,
            r = Tx(n, t.unitId, o.next() * oe);
        n.particles.use(Mt.hitFlash).tint(He.hot, He.glow).spawn(s, .8, i, 0, 0, 0, le.flashBig, a * .4, a * .7), n.particles.use(Mt.burst).tint(He.hot).spawn(s, .8, i, 0, 0, 0, .18, a * .5, a * 1.1), n.decals.add(Xt.shieldMark, s, i, a * .6, 1.9).rot(r, .72).params(1, .55).color(He.hot, 2).under(W.shadow, .85), bn(n, s, i, a * .5, .34, He.hot, 1.7, .15, .3), bn(n, s, i, a * .78, .42, He.glow, 1.8, .2, .35, .06), bn(n, s, i, a, .5, He.glow, 2.1, .3, .45, .12), l3(n, s, i, 6, a * .55, 1.7, .34, o.next() * oe, 7), l3(n, s, i, 6, a * .9, 1.5, .3, o.next() * oe, 5, .1), n.decals.add(Xt.cracks, s, i, a * 1.04, Nr(r8, "zoneDur") + .4).params(0, .1).color(He.glow, 1.25).under(W.shadow, .9), yx(n, s, i, 4, 7, 9.5, .42), Of(n, s, i, 22, 8.5, 11, a * .5, .34), Ha(n, s, i, 16, a * .55, 6.5, W.dust, W.dustDark, 2.1, 1.2), Ni(n, s, .5, i, 6, a * .35, 2, W.dust, W.dustDark, 1), H0(n, s, .5, i, 8, 9, W.bronze, He.deep, 0, 0, 0, .4, .14), n.light(s, i, 2.2, He.glow, le.lightMax, 14, .35), n.shake(bo(t, e) ? .45 : .3, s, i)
    },
    ED = {
        panyue_passive_hit: _D,
        panyue_s1_dash: wD,
        panyue_s1_impact: MD,
        panyue_s2_cast: kD,
        panyue_ult_leap: SD,
        panyue_ult_land: TD
    },
    Pn = ws.xingli,
    ld = {
        x: 2.3,
        y: 7.6,
        z: -1.7,
        time: .11
    };

function Ex(n, t, e, s, i, a, o = .55) {
    const r = n.particles.use(Mt.mote),
        l = n.rnd,
        c = n.n(i);
    for (let f = 0; f < c; f++) {
        const d = l.next() * oe,
            h = l.range(-.2, 1),
            u = Math.sqrt(Math.max(0, 1 - h * h)),
            m = a * l.range(.35, 1);
        r.spawn(t, e, s, Math.cos(d) * u * m, h * m, Math.sin(d) * u * m, o * l.range(.6, 1.2), .22 * l.range(.7, 1.3), .05, l.range(0, .05))
    }
}
const AD = (n, t, e) => {
        const s = t.pos.x,
            i = t.pos.y,
            a = $0(n, t.targetId, .55, 1.1);
        bx(n, s, i, 2.3, .6, Pn.glow, 3, 1.8, !1, .2), n.ribbons.trace($n.string, s, 5.2, i, s, .1, i, .06, W.stringGold, Pn.accent), n.glow.spawn(qe.pillar, sn.pillar, .42).at(s, .05, i).scale3(.09, 4.6, .09, .05, 5.2, .05).color(Pn.accent, 1.5, .9).fade(.05, .4).opt(.4, .5, 1), n.particles.use(Mt.hitFlash).tint(W.white, Pn.glow).spawn(s, a, i, 0, 0, 0, le.flashSkill, 1.3, 2.1);
        const o = n.particles.use(Mt.ringB).tint(Pn.hot, Pn.glow);
        o.spawn(s, a, i, 0, 0, 0, .3, .6, 2.4), o.spawn(s, a, i, 0, 0, 0, .34, .4, 1.8, .08), Ex(n, s, a, i, 10, 4.2), n.light(s, i, a, Pn.glow, 6, 7, .3), n.shake(bo(t, e) ? le.shakeSkill : .06, s, i)
    },
    RD = (n, t) => {
        const e = t.dir?.x ?? 1,
            s = t.dir?.y ?? 0,
            i = Math.atan2(s, e),
            a = t.pos.x + e * .8,
            o = t.pos.y + s * .8,
            r = 1.45;
        n.particles.use(Mt.hitFlash).tint(W.white, Pn.glow).spawn(a, r, o, 0, 0, 0, le.flashBasic, .8, 1.3), n.glow.spawn(qe.hoop, sn.hoop, .26).at(a, r, o).vel(e * 8, 0, s * 8).rot(0, -i, -Math.PI / 2).scale(.22, 1.05).color(Pn.glow, 1.8, .9).fade(.1, .4);
        const l = n.particles.use(Mt.wave).tint(Pn.hot, Pn.glow);
        l.spawn(a, r, o, e * 9, 0, s * 9, .24, .9, 1.7), l.spawn(a, r, o, e * 6, 0, s * 6, .28, .7, 1.4, .05);
        const c = n.particles.use(Mt.string);
        for (let f = 0; f < 4; f++) {
            const d = (f - 1.5) * .17;
            c.spawn(a - s * d - e * .3, r + (f - 1.5) * .05, o + e * d - s * .3, e * 17, 0, s * 17, .15, .07, .03, f * .012)
        }
        n.decals.add(Xt.streak, a + e * 1.5, o + s * 1.5, 1.9, .26).rot(i, .14).params(0, 6).color(Pn.accent, 1.2, .8).under(W.black, 0)
    },
    CD = (n, t, e) => {
        const s = t.pos.x,
            i = t.pos.y,
            a = t.radius ?? 3.4,
            o = n.rnd;
        n.decals.add(Xt.ring, s, i, a, .26).params(1, .08).color(Pn.glow, 1.9).under(Pn.dark, .35);
        const r = n.particles.use(Mt.string),
            l = o.next() * oe;
        for (let c = 0; c < 8; c++) {
            const f = l + c * oe / 8,
                d = a * .92 / .1;
            r.spawn(s + Math.cos(f) * a, .55, i + Math.sin(f) * a, -Math.cos(f) * d, 0, -Math.sin(f) * d, .1, .07, .03, c * .004)
        }
        n.after(.1, () => {
            n.particles.use(Mt.hitFlash).tint(W.white, Pn.glow).spawn(s, .9, i, 0, 0, 0, le.flashSkill, a * .5, a * .85), wm(n, s, .7, i, a * .2, a * .98, .6, .3, Pn.hot, 1.9, .9), bn(n, s, i, a, .4, Pn.glow, 1.6, .12, .25), bx(n, s, i, a * .72, .45, Pn.accent, 2, 1.3, !1, .2, .04), Lr(n, s, i, .22, 5.5, .32, Pn.hot, 1.6, .6), Mm(n, s, 1.1, i, 3, 2.4), Ex(n, s, 1, i, 10, 5), n.light(s, i, 1.8, Pn.glow, le.lightMax, a * 2.4, .35), n.shake(bo(t, e) ? le.shakeSkill : .06, s, i)
        })
    },
    LD = (n, t) => {
        const e = t.unitId ?? -1,
            s = n.anchor(e),
            i = s ? n.a.x : t.pos.x,
            a = s ? n.a.z : t.pos.y,
            o = s && n.a.unit ? n.a.unit.facing : 0,
            r = Math.cos(o),
            l = Math.sin(o),
            c = n.decals.add(Xt.moon, i, a, 2.1, 1.1).params(.7, 1).color(Pn.hot, 1.5).under(Pn.dark, .35);
        s && c.follow(e);
        const f = Lr(n, s ? 0 : i, s ? 0 : a, .18, 9, .6, Pn.hot, 1.5, .55);
        s && f.follow(e);
        for (let h = 0; h < 2; h++) {
            const u = wm(n, s ? 0 : i, .3, s ? 0 : a, 1.2 - h * .3, .55, 5, .55, Pn.glow, 1.8, .85).delay(h * .12);
            s && u.follow(e)
        }
        const d = n.lowQ ? 3 : 5;
        for (let h = 0; h < d; h++) {
            const u = Math.ceil(h / 2),
                m = h === 0 ? 0 : h % 2 === 1 ? 1 : -1,
                x = i - r * (1.6 + u * .9) - l * m * u * .8,
                p = a - l * (1.6 + u * .9) + r * m * u * .8;
            B1(n, x, 3.3 + u * .12, p, r * 12, -1.3, l * 12, .62, 1, 1.05, .05 + u * .03)
        }
        Ex(n, i, 1.4, a, 8, 2.6, .7), n.particles.use(Mt.hitFlash).tint(W.white, Pn.glow).spawn(i, 1.6, a, 0, 0, 0, le.flashSkill, 1, 1.7), n.light(i, a, 2.2, Pn.glow, 6, 8, .35)
    },
    ID = (n, t) => {
        const e = t.pos.x,
            s = t.pos.y,
            i = t.radius ?? 1.7,
            a = n.rnd,
            o = ld.x + a.signed() * .5,
            r = ld.z + a.signed() * .5,
            l = ld.time,
            c = -o / l,
            f = -7.1 / l,
            d = -r / l;
        B1(n, e + o, ld.y, s + r, c, f, d, l, 2.05, 1.08);
        const h = Math.hypot(o, r) || 1,
            u = -r / h * .72,
            m = o / h * .72;
        for (const x of [1, -1]) n.ribbons.trace($n.thin, e + o * .28 + u * x, ld.y * .28 + .4, s + r * .28 + m * x, e + u * x, .55, s + m * x, l * .28, Pn.hot, Pn.glow);
        n.after(l, () => {
            n.particles.use(Mt.hitFlash).tint(W.white, Pn.glow).spawn(e, .5, s, 0, 0, 0, le.flashSkill, i * .7, i * 1.2), B1(n, e, .6, s, c * .012, f * .012, d * .012, .32, 2, 1.3), bn(n, e, s, i, .36, Pn.glow, 1.8, .15, .3), bx(n, e, s, i * .62, .42, Pn.accent, 1, 1.5, !1, .16, .03), Ni(n, e, .15, s, 2, .4, 1, W.sand, W.sandDark, .5), Mm(n, e, .9, s, 3, 1.6), n.light(e, s, 1.2, Pn.glow, 4, 6, .25), n.shake(.08, e, s)
        })
    },
    PD = {
        xingli_passive_burst: AD,
        xingli_s1_cast: RD,
        xingli_s2_burst: CD,
        xingli_ult_cast: LD,
        xingli_meteor: ID
    },
    Ci = ws.yeque,
    Nb = Se.yeque.skills.s1,
    DD = Se.yeque.skills.s2,
    zD = Se.yeque.skills.ult,
    Vg = {
        max: 8,
        width: .8,
        unroll: .3
    },
    ND = Lt(13483912),
    FD = (n, t, e) => {
        const s = t.from ?? t.pos,
            i = t.to ?? t.pos;
        let a = i.x - s.x,
            o = i.y - s.y;
        const r = Math.hypot(a, o) || .01;
        a /= r, o /= r;
        const l = r / Nr(Nb, "dashSpeed"),
            c = n.rnd;
        n.ribbons.trace($n.ink, s.x, .95, s.y, i.x, .95, i.y, l), n.ribbons.trace($n.thin, s.x, 1.05, s.y, i.x, 1.05, i.y, l, Ci.hot, Ci.accent), JM(n, s.x - a * .5, s.y - o * .5, i.x + a * .7, i.y + o * .7, _x(Nb) * .62, 1.3, l / 1.3, Ci.hot, 1.4, .8), Th(n, s.x, .7, s.y, 1.1);
        const f = n.n(10),
            d = n.particles.use(Mt.inkDot);
        for (let u = 0; u < f; u++) {
            const m = c.next(),
                x = c.chance(.5) ? 1 : -1,
                p = c.range(1.5, 4.5),
                g = c.range(.09, .2);
            d.spawn(s.x + a * r * m, c.range(.5, 1.2), s.y + o * r * m, -o * x * p + a * 2, c.range(.5, 2.5), a * x * p + o * 2, c.range(.35, .55), g, g * .7, m * l)
        }
        const h = n.particles.use(Mt.streak).tint(Ci.hot, Ci.accent);
        for (let u = 0; u < 3; u++) {
            const m = c.range(.1, .7),
                x = (u - 1) * .55;
            h.spawn(s.x + a * r * m - o * x, c.range(.5, 1.5), s.y + o * r * m + a * x, a * 13, 0, o * 13, .18, .08, .02, m * l)
        }
        n.after(l, () => {
            n.particles.use(Mt.hitFlash).tint(W.white, Ci.hot).spawn(i.x, 1, i.y, 0, 0, 0, le.flashBasic, .7, 1.2), Sh(n, i.x, .8, i.y, 5, 5, a, o, .6)
        }), t.unitId === e.playerId && n.shake(.08, s.x, s.y)
    },
    UD = (n, t) => {
        const e = t.dir?.x ?? 1,
            s = t.dir?.y ?? 0,
            i = Math.atan2(s, e),
            a = t.pos.x + e * .7,
            o = t.pos.y + s * .7,
            r = 1.2,
            l = Nr(DD, "spread"),
            c = n.particles.use(Mt.streak).tint(W.white, Ci.accent);
        for (let f = -1; f <= 1; f++) {
            const d = i + f * l;
            c.spawn(a, r, o, Math.cos(d) * 22, 0, Math.sin(d) * 22, .13, .09, .02), c.spawn(a, r, o, Math.cos(d) * 14, 0, Math.sin(d) * 14, .11, .07, .02, .02)
        }
        n.particles.use(Mt.hitFlash).tint(W.white, Ci.hot).spawn(a, r, o, 0, 0, 0, le.flashBasic, .6, 1), Sh(n, a, r, o, 7, 7, e, s, l * 1.6), Th(n, t.pos.x + e * .3, .9, t.pos.y + s * .3, .7, !1)
    },
    OD = (n, t) => {
        const e = t.pos.x,
            s = t.pos.y,
            i = n.rnd;
        let a = 1,
            o = 0,
            r = 3;
        if (n.anchor(t.unitId) && n.a.unit && (a = Math.cos(n.a.unit.facing), o = Math.sin(n.a.unit.facing)), n.anchor(t.targetId)) {
            const d = n.a.x - e,
                h = n.a.z - s,
                u = Math.hypot(d, h);
            u > .3 && (a = d / u, o = h / u, r = Math.min(Vg.max, u))
        }
        const l = Nr(zD, "vanish"),
            c = l + .45,
            f = r / 2;
        n.decals.add(Xt.scroll, e + a * f, s + o * f, f, c).rot(Math.atan2(o, a), Vg.width * .5 * 1.8 / f).params(Math.min(Vg.unroll, l) / c, i.next() * oe).color(W.ink, 1).under(ND, n.ctx.terrain.inWater(e + a * f, s + o * f) ? .42 : .52), n.glow.spawn(qe.cone, sn.vortex, .38).at(e, .05, s).scale3(.85, 1.7, .85, .3, 2.1, .3).color(W.ink, 1, .95).fade(.04, .35).opt(0, 5, 1).spin(0, 11, 0), Th(n, e, 1.1, s, 1.7), Th(n, e + i.signed() * .3, .6, s + i.signed() * .3, 1.2, !0, .05), Sh(n, e, 1, s, 10, 4.5), n.decals.add(Xt.scorch, e, s, 1.35, 1.5).color(W.black, 0).under(W.ink, .95), n.particles.use(Mt.hitFlash).tint(W.white, Ci.hot).spawn(e, 1.1, s, 0, 0, 0, le.flashBasic, .6, 1)
    },
    BD = (n, t, e) => {
        const s = t.pos.x,
            i = t.pos.y,
            a = t.from ?? t.pos,
            o = t.to ?? t.pos,
            r = $0(n, t.targetId, .5, 1.1),
            l = n.rnd;
        let c = s - o.x,
            f = i - o.y;
        const d = Math.hypot(c, f) || 1;
        c /= d, f /= d;
        const h = Math.atan2(f, c);
        n.ribbons.trace($n.thin, a.x, 1.05, a.y, o.x, 1.05, o.y, .05, W.white, Ci.accent), QM(n, s - c * 1.7, r - .1, i - f * 1.7 + .5, h, 2.1, .24, Ci.hot, W.white, 1.25, -Math.PI / 2 + .4, !1, 2.6);
        const u = n.particles.use(Mt.streak).tint(W.white, Ci.accent);
        u.spawn(s, r - .6, i, c * 1.5, 16, f * 1.5, .14, .11, .03, .03), u.spawn(s + c * .15, r - .3, i + f * .15, c * 1.5, 11, f * 1.5, .12, .08, .02, .05), vs(n, s, r, i, 2.1, Ci.hot, Ci.accent, c, f, 9, le.flashBig, 11);
        for (let x = 0; x < 5; x++) {
            const p = h + (x - 2) * .62 + l.signed() * .18,
                g = l.range(1.1, 1.9) * (x === 2 ? 1.3 : 1);
            JM(n, s + Math.cos(p) * (.3 + g), i + Math.sin(p) * (.3 + g), s + Math.cos(p) * .2, i + Math.sin(p) * .2, l.range(.55, .8), 1.5, 0)
        }
        Th(n, s, r, i, 1.9), Sh(n, s, r, i, 10, 7, c, f, 1.3), Sh(n, s, r, i, 5, 5, c, f, 1, .02, W.cinnabar);
        const m = n.particles.use(Mt.silk);
        for (let x = 0; x < n.n(5); x++) {
            const p = l.range(.16, .3);
            m.spawn(o.x + l.signed() * .6, l.range(1.2, 2.2), o.y + l.signed() * .6, l.signed() * 1.4, l.range(.4, 1.8), l.signed() * 1.4, l.range(.8, 1.2), p, p * .9, l.next() * .1)
        }
        n.decals.add(Xt.scorch, s, i, 1.25, 2.2).color(W.black, 0).under(W.ink, .9), n.light(s, i, r, Ci.hot, le.lightMax, 8, .3), n.shake(bo(t, e) ? .4 : .25, s, i)
    },
    HD = {
        yeque_s1_dash: FD,
        yeque_s2_cast: UD,
        yeque_ult_vanish: OD,
        yeque_ult_strike: BD
    },
    $D = {
        ...xD,
        ...UP,
        ...ED,
        ...YP,
        ...PD,
        ...eD,
        ...HD
    };

function GD() {
    return {
        x: 0,
        y: 0,
        z: 0,
        height: 2,
        radius: .6,
        visible: !1,
        opacity: 1,
        unit: null
    }
}

function VD(n) {
    switch (n.kind) {
        case "hero":
            return ui.hero;
        case "minion":
            return ui.minion;
        case "tower":
            return ui.tower;
        case "core":
            return ui.core;
        default:
            return 0
    }
}

function WD(n, t) {
    const e = new Map;
    let s = new Float32Array(192),
        i = 0,
        a = n.frame,
        o;
    const r = {
        x: 0,
        y: 0,
        z: 0,
        height: 2,
        opacity: 1
    };
    return {
        begin(l) {
            a = l, o = n.getModule("units"), e.clear(), i = 0;
            const c = l.playerTeam;
            for (const f of l.state.units) {
                if (e.set(f.id, f), f.team !== c || !f.alive) continue;
                const d = VD(f);
                if (!(d <= 0)) {
                    if (i * 3 + 3 > s.length) {
                        const h = new Float32Array(s.length * 2);
                        h.set(s), s = h
                    }
                    s[i * 3] = f.pos.x, s[i * 3 + 1] = f.pos.y, s[i * 3 + 2] = d * d, i++
                }
            }
        },
        get(l, c) {
            const f = e.get(l);
            if (!f) return !1;
            const d = f.team === a.playerTeam || f.visible[a.playerTeam];
            if (c.radius = f.radius, c.unit = f, o?.getInfo && o.getInfo(l, r)) return c.x = r.x, c.y = r.y, c.z = r.z, c.height = r.height, c.opacity = r.opacity, c.visible = f.alive && (d || r.opacity > .02), !0;
            if (!n.unitQuery.getPosition(l, t)) {
                const h = a.alpha;
                t.set(f.prevPos.x + (f.pos.x - f.prevPos.x) * h, 0, f.prevPos.y + (f.pos.y - f.prevPos.y) * h)
            }
            return c.x = t.x, c.y = t.y, c.z = t.z, c.height = n.unitQuery.getHeight(l), c.opacity = 1, c.visible = f.alive && d, !0
        },
        unit(l) {
            return e.get(l)
        },
        pointVisible(l, c) {
            for (let f = 0; f < i; f++) {
                const d = s[f * 3] - l,
                    h = s[f * 3 + 1] - c;
                if (d * d + h * h <= s[f * 3 + 2]) return !0
            }
            return !1
        },
        attach(l, c, f) {
            const d = o ?? n.getModule("units");
            return d?.getAttach ? d.getAttach(l, c, f) : !1
        },
        flashTint(l, c, f, d) {
            (o ?? n.getModule("units"))?.flashTint?.(l, c, f, d)
        },
        flashRim(l, c) {
            (o ?? n.getModule("units"))?.flashRim?.(l, c)
        }
    }
}
const Fb = 512,
    jD = 31,
    qD = new Ut(789016),
    Zu = 12,
    XD = `
uniform vec2 uAtlas;
attribute vec4 aP;
attribute vec4 aC;
attribute vec4 aX;
varying vec2 vUv;
varying vec4 vColor;
varying vec2 vMix;
void main() {
  vec2 corner = position.xy;
  float cr = cos(aX.y);
  float sr = sin(aX.y);
  vec4 mv = viewMatrix * vec4(aP.xyz, 1.0);
  mv.xy += vec2(corner.x * cr - corner.y * sr, corner.x * sr + corner.y * cr) * aP.w;
  // 稍微朝相机拉近一点：贴在模型表面的图标不被模型吃掉
  mv.z += aX.w;
  gl_Position = projectionMatrix * mv;
  float cx = mod(aX.x, ${ji}.0);
  float cy = floor(aX.x / ${ji}.0);
  vUv = (vec2(cx, cy) + vec2(corner.x + 0.5, 0.5 - corner.y)) * uAtlas;
  vColor = aC;
  vMix = vec2(aX.z, max(aC.r, max(aC.g, aC.b)) * 0.85);
}
`;
class YD {
    mesh;
    data = new Float32Array(Fb * Zu);
    buffer;
    geo;
    mat;
    n = 0;
    range = {
        start: 0,
        count: 0
    };
    constructor(t) {
        const e = new Gl(1, 1),
            s = new Cf;
        s.setIndex(e.getIndex()), s.setAttribute("position", e.getAttribute("position"));
        const i = new rx(this.data, Zu, 1);
        i.setUsage(Pi), ["aP", "aC", "aX"].forEach((a, o) => s.setAttribute(a, new No(i, 4, o * 4))), s.instanceCount = 0, this.geo = s, this.buffer = i, this.mat = new An({
            uniforms: {
                uAtlas: {
                    value: new Ee(1 / ji, 1 / ih)
                },
                tAtlas: {
                    value: t
                }
            },
            vertexShader: XD,
            fragmentShader: KM
        }), Bh(this.mat), this.mesh = new Sn(s, this.mat), this.mesh.name = "fx.sprites", this.mesh.frustumCulled = !1, this.mesh.renderOrder = 10, this.mesh.visible = !1
    }
    begin() {
        this.n = 0
    }
    draw(t, e, s, i, a, o, r, l, c, f, d = 0) {
        if (this.n >= Fb || c <= 0) return;
        const h = this.data,
            u = this.n++ * Zu;
        h[u] = e, h[u + 1] = s, h[u + 2] = i, h[u + 3] = a, h[u + 4] = r.r * l, h[u + 5] = r.g * l, h[u + 6] = r.b * l, h[u + 7] = c, h[u + 8] = t, h[u + 9] = o, h[u + 10] = f, h[u + 11] = d
    }
    icon(t, e, s, i, a, o, r, l, c, f, d = 0) {
        this.draw(jD, e, s, i, a * 1.9, 0, qD, 1, .6 * c, 0, d - .02), this.draw(t, e, s, i, a, o, r, l, c, f, d)
    }
    flush() {
        const t = this.n;
        this.geo.instanceCount = t, this.mesh.visible = t > 0, t !== 0 && (this.range.start = 0, this.range.count = t * Zu, this.buffer.updateRanges.length = 0, this.buffer.updateRanges.push(this.range), this.buffer.needsUpdate = !0)
    }
    get count() {
        return this.n
    }
    dispose() {
        this.geo.dispose(), this.mat.dispose()
    }
}
const Qu = {
        low: {
            cap: 2048,
            scale: .45
        },
        medium: {
            cap: 4096,
            scale: .7
        },
        high: {
            cap: 6144,
            scale: 1
        }
    },
    Wg = new dt;
class l8 {
    ctx;
    atlas;
    particles;
    ribbons;
    decals;
    glow;
    sprites;
    rnd = new XM(2654435769);
    a = GD();
    anchors;
    now = 0;
    dt = 0;
    density = 1;
    hooks = [];
    onClear = [];
    timers = [];
    trackers = [];
    tmp = new dt;
    constructor(t) {
        this.ctx = t, this.atlas = DI();
        const e = Qu[t.settings.name] ?? Qu.high;
        this.density = e.scale, this.particles = new rP(this.atlas, e.cap), this.ribbons = new dP, this.decals = new OI, this.decals.setFill(bb[t.settings.name] ?? 1), this.glow = new aP, this.sprites = new YD(this.atlas), this.anchors = WD(t, new dt), this.lowQ = t.settings.name === "low";
        const s = (i, a) => this.anchors.get(i, this.a) ? (a.set(this.a.x, this.a.y, this.a.z), !0) : !1;
        this.decals.resolve = s, this.glow.resolve = s, t.layers.fx.add(this.decals.mesh, this.decals.xrayMesh, this.glow.group, this.ribbons.mesh, this.particles.mesh, this.sprites.mesh)
    }
    setQuality(t) {
        const e = Qu[t.name] ?? Qu.high;
        this.density = e.scale, this.particles.setCapacity(e.cap), this.decals.setFill(bb[t.name] ?? 1), this.lowQ = t.name === "low"
    }
    lowQ = !1;
    n(t) {
        const e = t * this.density,
            s = Math.floor(e);
        return Math.max(1, s + (this.rnd.next() < e - s ? 1 : 0))
    }
    after(t, e) {
        this.timers.push({
            at: this.now + t,
            fn: e
        })
    }
    track(t, e, s, i) {
        this.trackers.push({
            unitId: t,
            t0: this.now,
            dur: e,
            fn: s,
            end: i ?? null
        })
    }
    trail(t, e, s, i, a, o, r = 0, l = 0, c = 0) {
        if (!this.anchors.get(t, this.a)) return;
        const f = -c * r,
            d = l * r,
            h = this.ribbons.start(e, this.a.x + f, this.a.y + i, this.a.z + d, a, o);
        h < 0 || this.track(t, s, u => this.ribbons.move(h, u.x + f, u.y + i, u.z + d), () => this.ribbons.end(h))
    }
    anchor(t) {
        return t !== void 0 && t >= 0 && this.anchors.get(t, this.a) ? !0 : (this.a.unit = null, !1)
    }
    light(t, e, s, i, a, o, r) {
        this.ctx.lights.pulse(t, e, s, i, a, o, r)
    }
    focusDist(t, e) {
        return this.ctx.rig.getFocus(Wg), Math.hypot(t - Wg.x, e - Wg.z)
    }
    shake(t, e, s) {
        const i = this.focusDist(e, s),
            a = i <= 12 ? 1 : i >= 32 ? 0 : 1 - (i - 12) / 20;
        a > 0 && this.ctx.rig.shake(t * a)
    }
    begin(t) {
        const e = t.dt;
        this.dt = e, this.now += e;
        const s = this.now;
        this.particles.now = s, this.ribbons.now = s, this.decals.now = s, this.glow.now = s, this.anchors.begin(t), this.sprites.begin();
        const i = this.timers;
        if (i.length > 0) {
            let o = 0;
            const r = i.length;
            for (let l = 0; l < r; l++) {
                const c = i[l];
                c.at <= s ? c.fn() : i[o++] = c
            }
            for (let l = r; l < i.length; l++) i[o++] = i[l];
            i.length = o
        }
        const a = this.trackers;
        if (a.length > 0) {
            let o = 0;
            const r = a.length;
            for (let l = 0; l < r; l++) {
                const c = a[l],
                    f = c.dur > 0 ? (s - c.t0) / c.dur : 1,
                    d = this.anchors.get(c.unitId, this.a);
                d && c.fn(this.a, f > 1 ? 1 : f, e), !d || f >= 1 ? c.end?.() : a[o++] = c
            }
            for (let l = r; l < a.length; l++) a[o++] = a[l];
            a.length = o
        }
    }
    flush(t) {
        for (const e of this.hooks) e(t);
        this.particles.flush(), this.ribbons.flush(), this.decals.flush(this.dt), this.glow.flush(), this.sprites.flush()
    }
    clear() {
        for (const t of this.trackers) t.end?.();
        this.trackers.length = 0, this.timers.length = 0, this.particles.clear(), this.ribbons.clear(), this.decals.clear(), this.glow.clear();
        for (const t of this.onClear) t()
    }
    get v() {
        return this.tmp
    }
    dispose() {
        this.ctx.layers.fx.remove(this.decals.mesh, this.decals.xrayMesh, this.glow.group, this.ribbons.mesh, this.particles.mesh, this.sprites.mesh), this.particles.dispose(), this.ribbons.dispose(), this.decals.dispose(), this.glow.dispose(), this.sprites.dispose(), this.atlas.dispose(), this.timers.length = 0, this.trackers.length = 0, this.hooks.length = 0, this.onClear.length = 0
    }
}
const jg = () => {},
    KD = {
        glow: W.moth,
        hot: Lt(16773312),
        deep: Lt(2062962)
    };

function To(n) {
    return {
        mode: sn.core,
        intensity: 1.8,
        add: .6,
        k: 1,
        roll: 0,
        yawSpin: 0,
        ribbon: $n.energy,
        ribbonWidth: 1,
        halo: 0,
        rate: 0,
        arc: 0,
        ground: 0,
        progress: -1,
        echo: 0,
        echoGap: .5,
        emit: jg,
        hit: jg,
        end: jg,
        ...n
    }
}
const Ub = {
        ...ws.xingli,
        tail: W.stringGold,
        tail2: ws.xingli.accent
    },
    ZD = {
        ...ws.yeque,
        tail: ws.yeque.hot,
        tail2: ws.yeque.deep
    },
    Ob = {
        ...ws.fengling,
        tail: W.white,
        tail2: ws.fengling.hot
    };

function Ju(n, t, e, s, i, a, o, r = 0) {
    n.particles.use(Mt.ringB).tint(t.hot, t.glow).spawn(e, s, i, 0, 0, 0, o, a * .3, a, r)
}
const Bb = {
    xingli_basic: To({
        shape: qe.slash,
        mode: sn.slash,
        scale: [.62, .62, .62],
        colors: () => Ub,
        intensity: 2.3,
        add: .45,
        k: .62,
        progress: -2,
        ribbon: $n.string,
        ribbonWidth: .9,
        halo: .55,
        hit(n, t, e, s, i) {
            n.particles.use(Mt.hitFlash).tint(W.white, t.glow).spawn(e, s, i, 0, 0, 0, le.flashBasic, .5, .85), Ju(n, t, e, s, i, 1.25, .24)
        }
    }),
    xingli_s1: To({
        shape: qe.slash,
        mode: sn.slash,
        scale: [1.12, 1.12, 1.12],
        colors: () => Ub,
        intensity: 2.4,
        add: .35,
        k: .66,
        progress: -2,
        echo: 2,
        echoGap: .56,
        ribbon: $n.string,
        ribbonWidth: 1.5,
        halo: 1.1,
        rate: 30,
        ground: 1.1,
        emit(n, t, e, s, i, a, o) {
            const r = n.rnd,
                l = r.chance(.5) ? 1 : -1,
                c = r.range(4.5, 7.5);
            n.particles.use(Mt.string).spawn(e - a * r.range(.3, 1.4), s + r.signed() * .08, i - o * r.range(.3, 1.4), -o * l * c, 0, a * l * c, .12, .05, .02)
        },
        hit(n, t, e, s, i, a) {
            n.particles.use(Mt.hitFlash).tint(W.white, t.glow).spawn(e, s, i, 0, 0, 0, le.flashSkill, .9, 1.5), Ju(n, t, e, s, i, 2, .28), Ju(n, t, e, s, i, 1.4, .3, .07), n.decals.add(Xt.rings, e, i, 1.3, .38).params(2, .22).color(t.glow, 1.5).under(W.shadow, .25);
            const o = n.particles.use(Mt.mote);
            for (let r = 0; r < n.n(4); r++) o.spawn(e, s, i, n.rnd.signed() * 3, n.rnd.range(.5, 3), n.rnd.signed() * 3, .4, .2, .05);
            a && n.shake(.08, e, i)
        },
        end(n, t, e, s, i) {
            Ju(n, t, e, s, i, 1.8, .32);
            const a = n.particles.use(Mt.mote);
            for (let o = 0; o < n.n(6); o++) a.spawn(e, s, i, n.rnd.signed() * 2.5, n.rnd.range(-.5, 2), n.rnd.signed() * 2.5, .5, .2, .05)
        }
    }),
    fengling_basic: To({
        shape: qe.arrow,
        mode: sn.solid,
        scale: [1.15, 1.15, 1.15],
        colors: () => Ob,
        intensity: 1.3,
        add: .2,
        ribbon: $n.thin,
        ribbonWidth: .9,
        halo: .45,
        hit(n, t, e, s, i, a, o, r) {
            vs(n, e, s, i, .75, W.white, t.glow, o, r, 3, le.flashBasic, 6), n.particles.use(Mt.plume).spawn(e, s, i, n.rnd.signed() * 2 - o, 2, n.rnd.signed() * 2 - r, .7, .34, .28)
        }
    }),
    fengling_s1: To({
        shape: qe.arrow,
        mode: sn.solid,
        scale: [2, 2, 2],
        colors: () => Ob,
        intensity: 1.45,
        add: .25,
        roll: 4,
        ribbon: $n.white,
        ribbonWidth: 1.25,
        halo: 1,
        rate: 16,
        emit(n, t, e, s, i, a, o) {
            const r = n.rnd,
                l = r.range(.14, .26);
            n.particles.use(Mt.grass).spawn(e + r.signed() * .3, .1, i + r.signed() * .3, a * r.range(2, 5) + r.signed() * 1.5, r.range(1.2, 2.6), o * r.range(2, 5) + r.signed() * 1.5, r.range(.35, .55), l, l * .8)
        },
        hit(n, t, e, s, i, a, o, r) {
            vs(n, e, s, i, 1.6, W.white, t.glow, o, r, 6, le.flashSkill, 9), bn(n, e, i, 1.5, .3, t.glow, 1.4, .2, .25);
            const l = n.particles.use(Mt.debris).tint(W.stone, W.stoneDark);
            for (let d = 0; d < n.n(12); d++) {
                const h = Math.atan2(r, o) + n.rnd.signed() * 1,
                    u = n.rnd.range(3, 8.5),
                    m = n.rnd.range(.18, .4);
                l.spawn(e, s, i, Math.cos(h) * u, n.rnd.range(2, 6.5), Math.sin(h) * u, n.rnd.range(.55, .9), m, m * .8)
            }
            const c = n.particles.use(Mt.dust).tint(W.stone, W.stoneDark);
            for (let d = 0; d < n.n(3); d++) c.spawn(e, s, i, o * n.rnd.range(1, 3) + n.rnd.signed(), n.rnd.range(.3, 1.2), r * n.rnd.range(1, 3) + n.rnd.signed(), .5, .6, 1.4);
            const f = n.particles.use(Mt.plume);
            for (let d = 0; d < n.n(3); d++) f.spawn(e, s, i, n.rnd.signed() * 3 - o * 2, n.rnd.range(1, 3.5), n.rnd.signed() * 3 - r * 2, .9, .4, .32);
            a && n.shake(le.shakeSkill, e, i)
        },
        end(n, t, e, s, i, a, o, r) {
            if (!r) return;
            n.glow.spawn(qe.arrow, sn.solid, .7).at(e + a * .2, .42, i + o * .2).scale(1.7).rot(0, -Math.atan2(o, a), -.62).color(t.hot, 1.3, 1).fade(0, .7).opt(.2, 1, 0), n.particles.use(Mt.dust).spawn(e + a * .6, .12, i + o * .6, a, .8, o, .4, .4, .9);
            const l = .2;
            n.particles.use(Mt.grass).spawn(e + a * .6, .12, i + o * .6, a * 2, 2.2, o * 2, .5, l, l * .8)
        }
    }),
    yeque_s2: To({
        shape: qe.dagger,
        mode: sn.solid,
        scale: [.86, .86, .86],
        colors: () => ZD,
        intensity: 1.55,
        add: .2,
        roll: 3,
        ribbon: $n.thin,
        ribbonWidth: .85,
        halo: .5,
        rate: 14,
        emit(n, t, e, s, i, a, o) {
            const r = n.rnd,
                l = r.range(.06, .13);
            n.particles.use(Mt.inkDot).spawn(e - a * .5, s, i - o * .5, -a * 1.5 + r.signed(), r.range(0, .8), -o * 1.5 + r.signed(), .3, l, l * .6)
        },
        hit(n, t, e, s, i, a) {
            n.particles.use(Mt.hitFlash).tint(W.white, t.hot).spawn(e, s, i, 0, 0, 0, le.flashBasic, .6, 1), n.particles.use(Mt.glint).tint(t.hot, t.hot).spawn(e, s, i, 0, 0, 0, .14, .7, 1.5), n.particles.use(Mt.ink).spawn(e, s, i, 0, .3, 0, .36, .5, .95, .02);
            const o = n.particles.use(Mt.inkDot);
            for (let r = 0; r < n.n(5); r++) {
                const l = n.rnd.range(.07, .16);
                o.spawn(e, s, i, n.rnd.signed() * 4, n.rnd.range(.5, 3), n.rnd.signed() * 4, .4, l, l * .7)
            }
            a && n.shake(.06, e, i)
        },
        end(n, t, e, s, i, a, o, r) {
            r && (n.glow.spawn(qe.dagger, sn.solid, .55).at(e + a * .15, .3, i + o * .15).scale(.86).rot(.4, -Math.atan2(o, a), -.7).color(t.hot, 1.5, 1).fade(0, .6).opt(.2, 1, 0), n.particles.use(Mt.inkFlat).spawn(e + a * .4, .07, i + o * .4, 0, 0, 0, .7, .4, .7))
        }
    }),
    minion_ranged: To({
        shape: qe.sphere,
        scale: [.17, .17, .17],
        colors: Fa,
        intensity: 1.6,
        ribbon: $n.thin,
        ribbonWidth: .75,
        halo: .6,
        hit(n, t, e, s, i) {
            vs(n, e, s, i, .6, t.hot, t.glow, 0, 0, 2, le.flashBasic, 4)
        }
    }),
    minion_siege: To({
        shape: qe.sphere,
        scale: [.34, .34, .34],
        colors: Fa,
        intensity: 2.4,
        ribbon: $n.smoke,
        ribbonWidth: 1,
        halo: 1.3,
        rate: 18,
        arc: 1,
        emit(n, t, e, s, i) {
            n.particles.use(Mt.ember).tint(t.hot, t.glow).spawn(e, s, i, n.rnd.signed(), n.rnd.signed(), n.rnd.signed(), .4, .14, .04)
        },
        hit(n, t, e, s, i) {
            L0(n, e, s, i, 1.7, t.hot, .2, !0), bn(n, e, i, 1.4, .32, t.glow, 1.4, .2, .3), H0(n, e, s, i, 6, 7, t.hot, t.glow, 0, 0, 0, .35, .13), U0(n, e, s, i, 3, 4, 4, t.hot, t.glow, .18), Ni(n, e, .3, i, 3, .4, 1.2, W.dust, W.dustDark, .6)
        }
    }),
    tower_bolt: To({
        shape: qe.diamond,
        scale: [1.1, .72, .72],
        colors: Fa,
        intensity: 2.4,
        add: .45,
        k: 1.4,
        roll: 10,
        ribbon: $n.bolt,
        ribbonWidth: 1.3,
        halo: 1.7,
        rate: 22,
        emit(n, t, e, s, i) {
            n.particles.use(Mt.glint).tint(t.hot, t.glow).spawn(e, s, i, n.rnd.signed() * 1.2, n.rnd.signed() * 1.2, n.rnd.signed() * 1.2, .22, .26, .05)
        },
        hit(n, t, e, s, i) {
            L0(n, e, s, i, 1.1, t.hot, le.flashBasic)
        }
    }),
    core_bolt: To({
        shape: qe.diamond,
        scale: [1.35, .9, .9],
        colors: Fa,
        intensity: 2.6,
        add: .45,
        k: 1.4,
        roll: 10,
        ribbon: $n.bolt,
        ribbonWidth: 1.8,
        halo: 2.3,
        rate: 30,
        emit(n, t, e, s, i) {
            n.particles.use(Mt.glint).tint(t.hot, t.glow).spawn(e, s, i, n.rnd.signed() * 2, n.rnd.signed() * 2, n.rnd.signed() * 2, .35, .36, .06)
        },
        hit(n, t, e, s, i) {
            L0(n, e, s, i, 1.9, t.hot, .16, !0)
        }
    }),
    monster_spit: To({
        shape: qe.sphere,
        scale: [.24, .22, .22],
        colors: () => KD,
        mode: sn.core,
        intensity: 1.7,
        add: .5,
        k: 1.2,
        ribbon: $n.dusty,
        ribbonWidth: 1,
        halo: .9,
        rate: 26,
        emit(n, t, e, s, i) {
            const a = n.rnd;
            a.chance(.6) ? n.particles.use(Mt.puff).tint(t.glow, t.deep).spawn(e, s, i, a.signed() * .5, a.range(-.2, .3), a.signed() * .5, .35, .3, .6) : n.particles.use(Mt.glint).tint(t.hot, t.glow).spawn(e, s, i, a.signed() * .8, a.range(-.6, .2), a.signed() * .8, .45, .2, .05)
        },
        hit(n, t, e, s, i) {
            vs(n, e, s, i, 1, t.hot, t.glow, 0, 0, 3, le.flashBasic, 4);
            const a = n.particles.use(Mt.puff).tint(t.glow, t.deep);
            for (let o = 0; o < n.n(4); o++) a.spawn(e, s, i, n.rnd.signed() * 1.6, n.rnd.range(.2, 1), n.rnd.signed() * 1.6, .5, .4, 1.1);
            jo(n, e, s, i, 4, 2.2, t.hot, t.glow, .5, .22)
        }
    })
};
class QD {
    views = new Map;
    list = [];
    k;
    stamp = 0;
    constructor(t) {
        this.k = t
    }
    create(t) {
        const e = this.k,
            s = Bb[t.visual],
            i = s.colors(t.team),
            a = t.pos.x - t.dir.x * t.traveled,
            o = t.pos.y - t.dir.y * t.traveled;
        let r = 1.3;
        if (e.anchor(t.ownerId)) {
            const f = e.a.unit,
                d = f !== null && (f.kind === "tower" || f.kind === "core");
            r = d ? e.a.height * .82 : Math.min(e.a.height * .6, 2.2), e.anchors.attach?.(t.ownerId, d ? "core" : "muzzle", e.v) && (r = e.v.y)
        }
        const l = e.glow.hold(s.shape, s.mode);
        l.color(s.mode === sn.solid ? i.hot : i.glow, s.intensity, 0), l.add = s.add, l.k = s.k, l.progress = s.progress;
        const c = [];
        for (let f = 0; f < s.echo; f++) {
            const d = e.glow.hold(s.shape, s.mode);
            d.color(f === 0 ? i.glow : i.deep, s.intensity * (f === 0 ? .75 : 1.1), 0), d.add = s.add, d.k = s.k, d.progress = s.progress, c.push(d)
        }
        return {
            id: t.id,
            def: s,
            colors: i,
            team: t.team,
            seen: 0,
            mesh: l,
            ribbon: -1,
            decal: -1,
            sx: a,
            sz: o,
            h0: r,
            x: a,
            y: r,
            z: o,
            acc: 0,
            age: 0,
            shown: !1,
            dx: t.dir.x,
            dz: t.dir.y,
            echoes: c,
            hitAt: -1
        }
    }
    release(t) {
        const e = this.k;
        e.glow.release(t.mesh);
        for (const s of t.echoes) e.glow.release(s);
        e.ribbons.end(t.ribbon), t.decal >= 0 && e.decals.release(t.decal, .15)
    }
    update(t) {
        const e = this.k,
            s = ++this.stamp,
            i = t.alpha,
            a = t.dt;
        for (const r of t.state.projectiles) {
            let l = this.views.get(r.id);
            l || (l = this.create(r), this.views.set(r.id, l), this.list.push(l)), l.seen = s, l.age += a;
            const c = l.def,
                f = r.prevPos.x + (r.pos.x - r.prevPos.x) * i,
                d = r.prevPos.y + (r.pos.y - r.prevPos.y) * i;
            let h = 1.25;
            if (r.targetId >= 0) {
                let k = f,
                    M = d,
                    S = 1;
                e.anchor(r.targetId) && (k = e.a.x, M = e.a.z, S = e.a.y + Math.min(e.a.height * .5, 3.2));
                const b = Math.hypot(f - l.sx, d - l.sz),
                    w = Math.hypot(k - f, M - d),
                    T = b + w > .01 ? b / (b + w) : 1;
                h = l.h0 + (S - l.h0) * T, c.arc > 0 && (h += 4 * T * (1 - T) * (1.6 + (b + w) * .16) * c.arc)
            }
            let u = r.team === t.playerTeam || e.anchors.pointVisible(f, d);
            !u && e.anchor(r.ownerId) && (u = e.a.visible);
            let m = f - l.x,
                x = h - l.y,
                p = d - l.z;
            const g = Math.hypot(m, x, p);
            g < 1e-4 || l.age <= a ? (m = r.dir.x, x = 0, p = r.dir.y) : (m /= g, x /= g, p /= g);
            const y = l.mesh;
            y.at(f, h, d), y.a = u ? 1 : 0;
            const v = Math.min(1, l.age * 12 + .3);
            y.scale3(c.scale[0] * v, c.scale[1] * v, c.scale[2] * v), c.yawSpin !== 0 ? y.rot(.25, l.age * c.yawSpin, 0) : y.rot(l.age * c.roll, -Math.atan2(p, m), Math.atan2(x, Math.hypot(m, p)));
            for (let k = 0; k < l.echoes.length; k++) {
                const M = l.echoes[k],
                    S = Math.min(c.echoGap * (k + 1), Math.hypot(f - l.sx, d - l.sz)),
                    b = v * (1 - .14 * (k + 1));
                M.at(f - m * S, h - x * S, d - p * S).scale3(c.scale[0] * b, c.scale[1] * b, c.scale[2] * b).rot(y.rx, y.ry, y.rz), M.a = u && S > c.echoGap * (k + .5) ? .85 - k * .25 : 0
            }
            const _ = Math.hypot(m, p);
            if (_ > 1e-4 && (l.dx = m / _, l.dz = p / _), u) {
                if (c.ribbon && (l.ribbon < 0 ? (l.ribbon = e.ribbons.start(c.ribbon, f, h, d, l.colors.tail ?? l.colors.glow, l.colors.tail2 ?? l.colors.deep), e.ribbons.setWidth(l.ribbon, c.ribbonWidth)) : e.ribbons.move(l.ribbon, f, h, d)), c.halo > 0 && e.sprites.draw(Ft.glow, f, h, d, c.halo * (.9 + .1 * Math.sin(l.age * 40)), 0, l.colors.glow, 1.25, .8, .5), c.ground > 0 && (l.decal < 0 && (l.decal = e.decals.hold(Xt.glow, .08)), e.decals.at(l.decal).at(f, d).radius(c.ground).params(1.5).color(l.colors.glow, .9, .8).under(W.black, 0)), c.rate > 0)
                    for (l.acc += a * c.rate * e.density; l.acc >= 1;) l.acc -= 1, c.emit(e, l.colors, f, h, d, m, p)
            } else l.ribbon >= 0 && (e.ribbons.end(l.ribbon), l.ribbon = -1);
            l.x = f, l.y = h, l.z = d, l.shown = u
        }
        const o = this.list;
        for (let r = o.length - 1; r >= 0; r--) {
            const l = o[r];
            l.seen !== s && (this.release(l), this.views.delete(l.id), o[r] = o[o.length - 1], o.pop())
        }
    }
    handle(t, e, s) {
        const i = this.k,
            a = this.views.get(t.id),
            o = Bb[t.visual],
            r = t.pos.x,
            l = t.pos.y;
        if (!o) return;
        const c = a ? a.colors : o.colors(2);
        let f = a ? a.y : 1.2;
        if (!a?.shown && !i.anchors.pointVisible(r, l)) return;
        const d = a ? a.dx : 1,
            h = a ? a.dz : 0;
        t.type === "projectileHit" ? (i.anchor(t.targetId) && (f = i.a.y + Math.min(i.a.height * .5, 3.2)), a && (a.hitAt = i.now), o.hit(i, c, r, f, l, t.targetId === e || a !== void 0 && a.team === s && i.a.unit !== null && i.a.unit.kind === "hero", d, h)) : o.end(i, c, r, f, l, d, h, !a || a.hitAt < 0 || i.now - a.hitAt > .08)
    }
    get count() {
        return this.views.size
    }
    reset() {
        for (const t of this.list) this.release(t);
        this.list.length = 0, this.views.clear()
    }
}
const Qr = Lt(16765002),
    Vd = Lt(16762910),
    qg = Lt(16773808),
    Xg = ws.panyue,
    JD = Lt(5816575),
    tz = Lt(2780400),
    Yg = Lt(10791150),
    Hb = Lt(5001126),
    ez = Lt(11065599),
    nz = Lt(16760928),
    Kg = Lt(16738858),
    Zg = Lt(16760944),
    tp = Lt(5813503),
    Qg = Lt(5828744),
    sz = Lt(2080864),
    iz = ws.yeque,
    J0 = ws.fengling,
    Jg = ws.chijin,
    t2 = ws.xingli,
    $b = Lt(16726568),
    e2 = Lt(16760928),
    Gb = 1.22;

function Vb(n, t) {
    const e = (n - t) / .22;
    return e <= 0 || e >= 1 ? 0 : Math.sin(e * Math.PI)
}

function oi(n, t, e, s) {
    t.acc += e * s * n.density;
    const i = Math.floor(t.acc);
    return t.acc -= i, i
}

function Ks(n, t, e, s = .15) {
    const i = n.decals.hold(e, s);
    return t.slots.push(i), i
}
const n2 = {
    frost: 1.6,
    ember: 1.85,
    star: 2.1
};

function c8(n, t) {
    return Math.max(n.radius * t, .75 + (t - 1.3) * .9) + .15
}

function f8(n, t) {
    return t.timeLeft < 5 && Number.isFinite(t.timeLeft) ? .55 + .45 * Math.cos(n.age * 9) : 1
}

function Wb(n, t, e, s, i, a) {
    return {
        create(o, r) {
            const l = Ks(o, r, Xt.sigil, .3);
            o.decals.at(l).y(.065).params(n, 1).color(t, 1.7, .85).under(W.shadow, .3)
        },
        update(o, r, l, c, f) {
            const d = f8(r, c),
                h = c8(l, s);
            o.decals.at(r.slots[0]).at(l.x, l.z).radius(h).rot(r.age * i).alpha(.85 * d);
            const u = r.phase + r.age * 2 * Math.sign(i),
                m = l.radius + .5;
            if (o.sprites.icon(a, l.x + Math.cos(u) * m, l.y + l.height * .42 + Math.sin(r.age * 3) * .1, l.z + Math.sin(u) * m, .46, 0, e, 1.2, .85 * d, .25, .2), n === 0)
                for (let x = oi(o, r, f, 1.6); x > 0; x--) {
                    const p = o.rnd.next() * oe;
                    o.particles.use(Mt.puff).tint(W.frostHot, W.frost).spawn(l.x + Math.cos(p) * h * .8, l.y + .15, l.z + Math.sin(p) * h * .8, Math.cos(p) * .3, .05, Math.sin(p) * .3, 1.2, .6, 1.4)
                } else
                    for (let x = oi(o, r, f, 3); x > 0; x--) {
                        const p = o.rnd.next() * oe;
                        o.particles.use(Mt.ember).tint(e, t).spawn(l.x + Math.cos(p) * h * .85, l.y + .15, l.z + Math.sin(p) * h * .85, 0, o.rnd.range(.8, 1.6), 0, .8, .12, .04)
                    }
        }
    }
}
const d8 = {
        stun: {
            create(n, t, e) {
                const s = e.y + e.height * .9,
                    i = n.particles.use(Mt.bolt).tint(Vd, Qr);
                for (let a = 0; a < 4; a++) {
                    const o = a * oe / 4 + .6;
                    i.spawn(e.x + Math.cos(o) * .5, s + .2, e.z + Math.sin(o) * .3, Math.cos(o) * 2.5, 1.5, Math.sin(o) * 1.5, .3, .5, .8)
                }
                n.particles.use(Mt.flash).tint(Vd).spawn(e.x, s, e.z, 0, 0, 0, .2, .8, 1.6)
            },
            update(n, t, e, s, i) {
                const a = e.y + e.height * .9,
                    o = .5 + e.radius * .45;
                for (let r = 0; r < 3; r++) {
                    const l = t.age * 5.2 + r * oe / 3,
                        c = Math.sin(l) < 0 ? .75 : 1;
                    n.sprites.icon(Ft.star, e.x + Math.cos(l) * o, a + Math.sin(l) * .14, e.z + Math.sin(l) * o * .5, .62 * c, l * 1.3, Vd, 1.25, c, .15, .6)
                }
                for (let r = oi(n, t, i, 5); r > 0; r--) n.particles.use(Mt.glint).tint(qg, Qr).spawn(e.x + n.rnd.signed() * o, a, e.z + n.rnd.signed() * o * .5, 0, .5, 0, .4, .26, .06)
            }
        },
        airborne: {
            create(n, t) {
                const e = Ks(n, t, Xt.glow, .05);
                n.decals.at(e).params(1.2).color(W.black, 0, .9).under(W.shadow, .7)
            },
            update(n, t, e, s, i) {
                n.decals.at(t.slots[0]).at(e.x, e.z).radius(e.radius + .7);
                for (let a = oi(n, t, i, 16); a > 0; a--) {
                    const o = n.rnd.next() * oe;
                    n.particles.use(Mt.streak).tint(W.white, W.dust).spawn(e.x + Math.cos(o) * e.radius, .2, e.z + Math.sin(o) * e.radius, 0, n.rnd.range(4, 8), 0, .25, .1, .04)
                }
            }
        },
        root: {
            create(n, t, e) {
                const s = Ks(n, t, Xt.range, .1);
                n.decals.at(s).params(.05, 8).color(Xg.glow, 1.8, .95).under(W.shadow, .45);
                for (let i = 0; i < 4; i++) {
                    const a = n.glow.hold(qe.spike, sn.plain);
                    a.color(W.white, 1), t.meshes.push(a)
                }
                n.particles.use(Mt.dust);
                for (let i = 0; i < 4; i++) n.particles.spawn(e.x + n.rnd.signed() * .5, .2, e.z + n.rnd.signed() * .5, n.rnd.signed(), 1, n.rnd.signed(), .5, .5, 1.1)
            },
            update(n, t, e) {
                n.decals.at(t.slots[0]).at(e.x, e.z).radius(e.radius + .6);
                const s = Math.min(1, t.age * 7);
                for (let i = 0; i < t.meshes.length; i++) {
                    const a = t.phase + i * oe / t.meshes.length,
                        o = e.radius + .25;
                    t.meshes[i].at(e.x + Math.cos(a) * o, -.03, e.z + Math.sin(a) * o).scale3(.42, (.85 + i % 2 * .3) * s, .42).rot(0, -a, .38)
                }
            },
            end(n, t) {
                for (const e of t.meshes) {
                    n.particles.use(Mt.debris);
                    for (let s = 0; s < 2; s++) n.particles.spawn(e.x, .5, e.z, n.rnd.signed() * 2, n.rnd.range(1, 3), n.rnd.signed() * 2, .6, .2, .16)
                }
            }
        },
        slow: {
            create(n, t) {
                const e = Ks(n, t, Xt.swirl, .15);
                n.decals.at(e).params(3, 2.4).color(Yg, .9, .7).under(Hb, .18);
                const s = Ks(n, t, Xt.range, .15);
                n.decals.at(s).params(.05, 12).color(Yg, 1.25, .75).under(W.shadow, .2)
            },
            update(n, t, e, s, i) {
                const a = Math.min(1, .5 + s.value),
                    o = e.radius + .4 + s.value * .5;
                n.decals.at(t.slots[0]).at(e.x, e.z).radius(o).alpha(.45 + .3 * a), n.decals.at(t.slots[1]).at(e.x, e.z).radius(o);
                for (let r = oi(n, t, i, 5 + 6 * a); r > 0; r--) {
                    const l = n.rnd.next() * oe;
                    n.particles.use(Mt.streak).tint(Yg, Hb).spawn(e.x + Math.cos(l) * o * .75, e.y + n.rnd.range(.5, 1), e.z + Math.sin(l) * o * .75, 0, -1.5, 0, .4, .16, .05)
                }
            }
        },
        shield: {
            create(n, t, e, s) {
                const i = n.glow.hold(qe.sphere, sn.hex),
                    a = n.anchors.unit(s.sourceId),
                    o = a !== void 0 && a.kind === "hero" && a.heroId === "panyue";
                i.color(o ? nz : ez, 1.25, 0), i.add = .4, t.meshes.push(i)
            },
            update(n, t, e, s) {
                const i = t.meshes[0],
                    a = Math.min(1, t.age * 8),
                    o = s.timeLeft < .8 ? .6 + .4 * Math.sin(t.age * 22) : 1,
                    r = (e.radius + .75) * (.6 + .4 * a);
                i.at(e.x, e.y + e.height * .46, e.z).scale3(r, Math.max(r, e.height * .56), r), i.rot(0, t.age * .5, 0), i.a = .85 * a * o
            }
        },
        haste: {
            create(n, t) {
                const e = Ks(n, t, Xt.swirl, .2);
                n.decals.at(e).params(3, -1.8).color(J0.glow, .9, .4).under(J0.deep, .06)
            },
            update(n, t, e, s, i) {
                const a = e.unit;
                if (!a) return;
                const o = (a.pos.x - a.prevPos.x) / xo,
                    r = (a.pos.y - a.prevPos.y) / xo,
                    l = Math.hypot(o, r);
                n.decals.at(t.slots[0]).at(e.x, e.z).radius(e.radius + .6).alpha(l > .5 ? .2 : .42);
                for (let c = oi(n, t, i, l > .5 ? 26 : 16); c > 0; c--) {
                    const f = n.rnd,
                        d = f.signed() * (e.radius + .35),
                        h = f.signed() * (e.radius + .35);
                    l > .5 ? n.particles.use(Mt.streak).tint(J0.glow, J0.deep).spawn(e.x + d - o / l * .4, e.y + f.range(.2, 1.6), e.z + h - r / l * .4, -o * .7, f.signed() * .3, -r * .7, .34, .2, .07) : n.particles.use(Mt.streak).tint(W.white, J0.glow).orbit(e.x, e.y + f.range(.15, .75), e.z, e.radius + .3, e.radius + .6, f.next() * oe, 8, f.range(.3, 1), .44, .24, .07)
                }
            }
        },
        burn: {
            update(n, t, e, s, i) {
                for (let a = oi(n, t, i, 18); a > 0; a--) {
                    const o = n.rnd,
                        r = e.x + o.signed() * e.radius * .8,
                        l = e.z + o.signed() * e.radius * .8,
                        c = e.y + o.range(.2, e.height * .7);
                    o.chance(.7) ? n.particles.use(Mt.flame).spawn(r, c, l, 0, o.range(1, 2.2), 0, o.range(.35, .55), .95, .4) : n.particles.use(Mt.ember).tint(Zg, Kg).spawn(r, c, l, o.signed() * .5, o.range(1, 2.5), o.signed() * .5, .6, .13, .04)
                }
            }
        },
        untargetable: {
            create(n, t) {
                const e = Ks(n, t, Xt.glow, .1);
                n.decals.at(e).params(1.2).color(W.black, 0, .9).under(W.ink, .75)
            },
            update(n, t, e, s, i) {
                n.decals.at(t.slots[0]).at(e.x, e.z).radius(e.radius + .8);
                for (let a = oi(n, t, i, 20); a > 0; a--) {
                    const o = n.rnd,
                        r = o.next() * oe,
                        l = e.radius * o.range(.5, 1.2),
                        c = o.range(.1, .22);
                    n.particles.use(Mt.inkRise).spawn(e.x + Math.cos(r) * l, e.y + o.range(.1, 1.5), e.z + Math.sin(r) * l, o.signed() * .4, o.range(.4, 1.2), o.signed() * .4, .5, c, c * 1.6)
                }
            }
        },
        unstoppable: {
            create(n, t) {
                const e = Ks(n, t, Xt.range, .1);
                n.decals.at(e).params(.05, 12).color(Qr, 1.6, .9).under(W.shadow, .3)
            },
            update(n, t, e, s, i) {
                n.decals.at(t.slots[0]).at(e.x, e.z).radius(e.radius + .7);
                for (let a = oi(n, t, i, 22); a > 0; a--) {
                    const o = n.rnd.next() * oe,
                        r = e.radius + .35;
                    n.particles.use(Mt.streak).tint(qg, Qr).spawn(e.x + Math.cos(o) * r, e.y + .1, e.z + Math.sin(o) * r, 0, n.rnd.range(3.5, 6.5), 0, .4, .14, .05)
                }
            }
        },
        recall: {
            create(n, t) {
                const e = Ks(n, t, Xt.rune, .3);
                n.decals.at(e).params(6, 1.6).color(tp, 1.7, .9).under(W.shadow, .3);
                const s = n.glow.hold(qe.pillar, sn.pillar);
                s.color(tp, 1.1, 0), s.add = .3, s.k = 1.2, t.meshes.push(s)
            },
            update(n, t, e, s, i) {
                const a = s.duration > 0 ? 1 - s.timeLeft / s.duration : 0,
                    o = 1.9 - .9 * a;
                n.decals.at(t.slots[0]).at(e.x, e.z).radius(o + .2);
                const r = t.meshes[0];
                r.at(e.x, .05, e.z).scale3(o * .62, 3 + 5 * a, o * .62), r.a = .2 + .65 * a;
                for (let l = oi(n, t, i, 2.4 + a * 2); l > 0; l--) {
                    n.glow.spawn(qe.hoop, sn.hoop, .9).at(e.x, .15, e.z).vel(0, 2.6 + a * 2, 0).scale(o, o * .6).color(tp, 1.2, .9).fade(.15, .5).opt(.3, 2, 1);
                    for (let c = 0; c < 3; c++) n.particles.use(Mt.glint).tint(W.white, tp).orbit(e.x, .1, e.z, o, o * .4, n.rnd.next() * oe, 5, n.rnd.range(2, 4), .8, .3, .08)
                }
            }
        },
        restore: {
            create(n, t) {
                const e = Ks(n, t, Xt.glow, .2);
                n.decals.at(e).params(1.3).color(Qg, 1.1, .85).under(W.black, 0)
            },
            update(n, t, e, s, i) {
                n.decals.at(t.slots[0]).at(e.x, e.z).radius(e.radius + .9), (Math.floor(t.age / .7) !== Math.floor((t.age - i) / .7) || t.age <= i) && n.glow.spawn(qe.hoop, sn.hoop, .8).at(e.x, e.y + .2, e.z).vel(0, 2.2, 0).scale(e.radius + .5, e.radius + .25).color(Qg, 1, .9).fade(.15, .5).opt(.3, 2, 1);
                for (let o = oi(n, t, i, 16); o > 0; o--) {
                    const r = n.rnd,
                        l = r.next() * oe,
                        c = r.range(.5, e.radius + .6);
                    r.chance(.3) ? n.particles.use(Mt.plus).spawn(e.x + Math.cos(l) * c, e.y + r.range(.3, 1), e.z + Math.sin(l) * c, 0, r.range(1, 1.8), 0, .8, .26, .4) : n.particles.use(Mt.glint).tint(Qg, sz).spawn(e.x + Math.cos(l) * c, e.y + r.range(.1, .8), e.z + Math.sin(l) * c, 0, r.range(1.2, 2.4), 0, .8, .34, .08)
                }
            }
        },
        fountain: {
            update(n, t, e, s, i) {
                const a = Fa(e.unit ? e.unit.team : 2);
                for (let o = oi(n, t, i, 8); o > 0; o--) {
                    const r = n.rnd.next() * oe;
                    n.particles.use(Mt.glint).tint(a.glow, a.deep).spawn(e.x + Math.cos(r) * (e.radius + .3), e.y + .1, e.z + Math.sin(r) * (e.radius + .3), 0, n.rnd.range(1, 2.2), 0, .9, .32, .08)
                }
            }
        },
        respawn_guard: {
            create(n, t) {
                const e = n.glow.hold(qe.sphere, sn.rim);
                e.color(Qr, 1.2, 0), e.add = .4, e.k = 2.6, t.meshes.push(e);
                const s = Ks(n, t, Xt.range, .1);
                n.decals.at(s).params(.04, 0).color(Qr, 1.7, .9).under(W.shadow, .25)
            },
            update(n, t, e, s, i) {
                const a = t.meshes[0],
                    o = 1 + .05 * Math.sin(t.age * 6),
                    r = (e.radius + .85) * o;
                a.at(e.x, e.y + e.height * .46, e.z).scale3(r, Math.max(r, e.height * .58), r), a.a = .75, n.decals.at(t.slots[0]).at(e.x, e.z).radius(e.radius + .9);
                for (let l = oi(n, t, i, 6); l > 0; l--) {
                    const c = n.rnd.next() * oe;
                    n.particles.use(Mt.glint).tint(qg, Qr).spawn(e.x + Math.cos(c) * r, e.y + n.rnd.range(.2, 1.8), e.z + Math.sin(c) * r, 0, .8, 0, .6, .26, .06)
                }
            }
        },
        frost_insight: Wb(0, tz, JD, n2.frost, .35, Ft.frost),
        ember_might: Wb(1, Kg, Zg, n2.ember, -.45, Ft.flame),
        star_blessing: {
            create(n, t) {
                const e = Ks(n, t, Xt.sigil, .3);
                n.decals.at(e).y(.068).params(2, 1).color(Qr, 1.5, .75).under(W.shadow, .25)
            },
            update(n, t, e, s) {
                const i = f8(t, s);
                n.decals.at(t.slots[0]).at(e.x, e.z).radius(c8(e, n2.star)).rot(t.age * .25).alpha(.75 * i);
                const a = n.lowQ ? 1 : 3,
                    o = e.radius + .55;
                for (let r = 0; r < a; r++) {
                    const l = t.phase + t.age * 1.7 + r * oe / 3,
                        c = e.y + e.height * (.45 + .18 * Math.sin(l + .6));
                    n.sprites.icon(Ft.star8, e.x + Math.cos(l) * o, c, e.z + Math.sin(l) * o, .42, t.age * .8, Vd, 1.3, .95 * i, .15, .2)
                }
            }
        },
        xingli_mark: {
            create(n, t) {
                const e = Ks(n, t, Xt.rings, .15);
                n.decals.at(e).y(.07).params(1, 1).color(t2.hot, 1.6, .9).under(t2.dark, .3)
            },
            update(n, t, e, s) {
                const i = Math.max(1, Math.min(3, s.stacks));
                n.decals.at(t.slots[0]).at(e.x, e.z).radius(e.radius * Gb).params(i, 1).alpha(i >= 3 ? 1 : .8);
                const a = Math.min(1, t.age * 8),
                    o = e.radius + .5;
                for (let r = 0; r < i; r++) {
                    const l = t.phase + t.age * 2.6 + r * oe / 3,
                        c = .42 * (r === i - 1 ? .6 + .4 * a : 1),
                        f = e.y + e.height * .55 + Math.sin(t.age * 3.2 + r * 2.1) * .12;
                    n.sprites.icon(Ft.glow, e.x + Math.cos(l) * o, f, e.z + Math.sin(l) * o, c * 1.5, 0, t2.accent, 1.9, 1, .5, .2)
                }
            }
        },
        tower_focus: {
            create(n, t) {
                const e = Ks(n, t, Xt.lock, .1);
                n.decals.at(e).y(.075).color($b, 1.8, .95).under(W.shadow, .45)
            },
            update(n, t, e, s) {
                const i = Math.min(5, Math.max(1, s.stacks));
                n.decals.at(t.slots[0]).at(e.x, e.z).radius(e.radius + .55 + .06 * i).alpha(.7 + .3 * Math.abs(Math.sin(t.age * (3 + i))));
                const a = e.radius + .5;
                for (let o = 0; o < i; o++) {
                    const r = t.phase - t.age * 3 + o * oe / i;
                    n.sprites.icon(Ft.diamond, e.x + Math.cos(r) * a, e.y + .4, e.z + Math.sin(r) * a, .4, 0, $b, 1.3, 1, .2, .2)
                }
            }
        },
        panyue_passive: {
            update(n, t, e, s) {
                if (s.stacks < 2) return;
                const i = e.unit,
                    a = i ? i.facing : 0;
                let o = e.x + Math.cos(a) * .55 + Math.sin(a) * .38,
                    r = e.y + e.height * .42,
                    l = e.z + Math.sin(a) * .55 - Math.cos(a) * .38;
                i && n.anchors.attach?.(i.id, "handL", n.v) && (o = n.v.x + Math.cos(a) * .12, r = n.v.y - .12, l = n.v.z + Math.sin(a) * .12);
                const c = .62 + .14 * Math.sin(t.age * 9);
                n.sprites.icon(Ft.glow, o, r, l, c * 1.25, 0, Xg.hot, 1.9, .95, .6, .45), n.sprites.draw(Ft.spark, o, r, l, c * 1.15, t.age * 1.5, Xg.hot, 1.6, .9, .7, .46)
            }
        },
        chijin_ember: {
            update(n, t, e, s, i) {
                const a = e.unit,
                    o = a ? a.facing : 0;
                let r = e.x - Math.sin(o) * .45,
                    l = e.y + e.height * .95,
                    c = e.z + Math.cos(o) * .45;
                a && n.anchors.attach?.(a.id, "weapon", n.v) && (r = n.v.x, l = n.v.y, c = n.v.z);
                const f = .7 + .16 * Math.sin(t.age * 11);
                n.sprites.icon(Ft.glow, r, l, c, f * 1.2, 0, e2, 2, .95, .6, .4), n.sprites.draw(Ft.spark, r, l, c, f, t.age * 2.2, e2, 1.7, .9, .7, .41);
                for (let d = oi(n, t, i, 7); d > 0; d--) {
                    const h = n.rnd;
                    n.particles.use(Mt.spark).tint(e2, Kg).spawn(r + h.signed() * .15, l + h.signed() * .15, c + h.signed() * .15, h.signed() * 1.6, h.range(.5, 2.5), h.signed() * 1.6, .3, .1, .03)
                }
            }
        },
        chijin_blaze: {
            create(n, t) {
                const e = Ks(n, t, Xt.swirl, .15);
                n.decals.at(e).y(.07).params(3, -2.4).color(Jg.glow, 1.7, .9).under(Jg.dark, .5)
            },
            update(n, t, e, s, i) {
                n.decals.at(t.slots[0]).at(e.x, e.z).radius(e.radius + .8);
                for (let a = oi(n, t, i, 18); a > 0; a--) {
                    const o = n.rnd,
                        r = o.next() * oe,
                        l = e.radius + o.range(.1, .4);
                    o.chance(.4) ? n.particles.use(Mt.dust).spawn(e.x + Math.cos(r) * l, e.y + .15, e.z + Math.sin(r) * l, Math.sin(r) * 1.6, o.range(.3, .9), -Math.cos(r) * 1.6, .5, .5, 1.1) : n.particles.use(Mt.streak).tint(Zg, Jg.deep).orbit(e.x, e.y + o.range(.15, .8), e.z, l, l + .35, r, -11, o.range(.2, .8), o.range(.26, .36), .36, .16)
                }
            }
        },
        fengling_gale: {
            create(n, t) {
                const e = Ks(n, t, Xt.range, .2);
                n.decals.at(e).y(.07).params(.035, 0).color(J0.accent, 1.6, 0).under(W.shadow, .25)
            },
            update(n, t, e, s) {
                const i = Math.max(1, Math.min(5, s.stacks)),
                    a = i >= 5;
                n.decals.at(t.slots[0]).at(e.x, e.z).radius(e.radius * Gb).alpha(a ? .9 : 0);
                const o = e.radius + .5;
                for (let r = 0; r < i; r++) {
                    const l = t.phase + t.age * (a ? 5.5 : 3.2) + r * oe / i;
                    n.sprites.icon(Ft.feather, e.x + Math.cos(l) * o, e.y + e.height * .42 + Math.sin(l * 2 + r) * .1, e.z + Math.sin(l) * o, .52, -l - Math.PI / 2, W.plume, a ? 1.35 : 1.15, .95, .15, .2)
                }
            }
        },
        fengling_crit: {
            update(n, t, e) {
                const s = e.unit,
                    i = s ? s.facing : 0;
                let a = e.x + Math.cos(i) * .7,
                    o = e.y + e.height * .6,
                    r = e.z + Math.sin(i) * .7;
                s && n.anchors.attach?.(s.id, "muzzle", n.v) && (a = n.v.x + Math.cos(i) * .2, o = n.v.y, r = n.v.z + Math.sin(i) * .2);
                const l = .6 + .15 * Math.sin(t.age * 10);
                n.sprites.icon(Ft.spark, a, o, r, l * 1.3, t.age * 3, J0.accent, 1.6, 1, .5, .3)
            }
        },
        yeque_shadow: {
            create(n, t) {
                const e = Ks(n, t, Xt.glow, .2);
                n.decals.at(e).params(1.3).color(W.black, 0, .8).under(W.ink, .55)
            },
            update(n, t, e, s, i) {
                n.decals.at(t.slots[0]).at(e.x, e.z).radius(e.radius + .75);
                const a = Math.max(Vb(t.age, .1), Vb(t.age, .5)),
                    o = e.unit;
                if (a > 0 && o) {
                    const r = o.facing;
                    let l = e.x + Math.cos(r) * .4 - Math.sin(r) * .35,
                        c = e.y + e.height * .5,
                        f = e.z + Math.sin(r) * .4 + Math.cos(r) * .35;
                    n.anchors.attach?.(o.id, "weapon", n.v) && (l = n.v.x, c = n.v.y, f = n.v.z), n.sprites.draw(Ft.spark, l, c, f, .4 + a * .55, .4, iz.hot, 2.1, a, .75, .45)
                }
                for (let r = oi(n, t, i, 6); r > 0; r--) {
                    const l = n.rnd,
                        c = l.range(.08, .16);
                    n.particles.use(Mt.inkRise).spawn(e.x + l.signed() * e.radius, e.y + l.range(.1, .6), e.z + l.signed() * e.radius, 0, l.range(.5, 1.1), 0, .6, c, c * 1.3)
                }
            }
        }
    },
    az = Object.keys(d8),
    oz = new Map(az.map((n, t) => [n, t]));
class rz {
    views = new Map;
    list = [];
    k;
    stamp = 0;
    phaseN = 0;
    constructor(t) {
        this.k = t
    }
    release(t) {
        const e = this.k;
        t.def.end?.(e, t);
        for (const s of t.slots) e.decals.release(s, .2);
        for (const s of t.meshes) e.glow.release(s);
        t.slots.length = 0, t.meshes.length = 0
    }
    update(t) {
        const e = this.k,
            s = ++this.stamp,
            i = t.dt;
        for (const o of t.state.units) {
            if (o.buffs.length === 0 || !o.alive || o.team !== t.playerTeam && !o.visible[t.playerTeam]) continue;
            let r = !1;
            for (const l of o.buffs) {
                const c = oz.get(l.id);
                if (c === void 0) continue;
                const f = o.id * 64 + c;
                let d = this.views.get(f);
                if (d && d.seen === s) continue;
                if (!r) {
                    if (!e.anchors.get(o.id, e.a)) break;
                    r = !0
                }
                const h = lz(o.buffs, l.id);
                d || (this.phaseN = (this.phaseN + 2.399) % oe, d = {
                    key: f,
                    def: d8[l.id],
                    seen: s,
                    slots: [],
                    meshes: [],
                    acc: 0,
                    age: 0,
                    phase: this.phaseN
                }, this.views.set(f, d), this.list.push(d), d.def.create?.(e, d, e.a, h)), d.seen = s, d.age += i, d.def.update(e, d, e.a, h, i)
            }
        }
        this.blessedMinions(t);
        const a = this.list;
        for (let o = a.length - 1; o >= 0; o--) {
            const r = a[o];
            r.seen !== s && (this.release(r), this.views.delete(r.key), a[o] = a[a.length - 1], a.pop())
        }
    }
    blessedMinions(t) {
        const e = this.k,
            s = t.state.teams;
        if (!(s[0].blessingLeft > 0) && !(s[1].blessingLeft > 0)) return;
        const i = t.playerTeam;
        for (const a of t.state.units) {
            if (a.kind !== "minion" || !a.alive || a.team !== 0 && a.team !== 1) continue;
            const o = s[a.team].blessingLeft;
            if (!(o > 0) || a.team !== i && !a.visible[i] || e.focusDist(a.pos.x, a.pos.y) > 30 || !e.anchors.get(a.id, e.a)) continue;
            const r = o < 5 ? .55 + .45 * Math.cos(e.now * 9) : 1;
            e.sprites.icon(Ft.star8, e.a.x, e.a.y + e.a.height + .35 + Math.sin(e.now * 3 + a.id) * .06, e.a.z, .36, e.now * .8, Vd, 1.25, .9 * r, .15, .1)
        }
    }
    get count() {
        return this.views.size
    }
    reset() {
        for (const t of this.list) this.release(t);
        this.list.length = 0, this.views.clear()
    }
}

function lz(n, t) {
    let e = null;
    for (const s of n) s.id === t && (!e || s.value > e.value || s.value === e.value && s.stacks > e.stacks) && (e = s);
    return e
}
const Jr = 46;

function cz(n) {
    const t = new l8(n),
        e = new QD(t),
        s = new AP(t),
        i = new rz(t),
        a = new MP(t),
        o = {
            state: n.frame.state,
            playerId: n.frame.state.playerId,
            playerTeam: n.frame.playerTeam
        },
        r = new HP(t),
        l = {
            particlesSpawned: 0,
            particleCapacity: 0,
            decals: 0,
            projectiles: 0,
            areas: 0,
            statuses: 0,
            drawCalls: 0,
            particlesLive: 0
        },
        c = new Map;
    let f = !1,
        d = 0;
    const h = y => {
            if (!f && d === 0) return;
            let v = !1;
            for (const M of y.state.heroes) M.id === y.state.playerId && (v = !M.alive);
            const _ = f && v ? .82 : 0;
            if (d === _) return;
            const k = y.dt * (_ > d ? 1.6 : 3);
            d = Math.abs(_ - d) <= k ? _ : d + Math.sign(_ - d) * k, n.grade.desaturate = d
        },
        u = y => {
            o.state = y, o.playerId = y.playerId;
            let v = 0;
            for (const _ of y.heroes) _.id === y.playerId && (v = _.team);
            o.playerTeam = v
        },
        m = y => {
            if (y.targetId !== void 0 && y.key.startsWith("hit_") && t.anchor(y.targetId)) {
                const v = t.a.unit;
                if (v && v.team !== o.playerTeam && v.team !== 2 && v.id !== o.playerId && !v.visible[o.playerTeam]) return !1
            }
            return y.team === o.playerTeam || t.anchor(y.unitId) && t.a.visible || t.anchor(y.targetId) && t.a.visible || t.anchors.pointVisible(y.pos.x, y.pos.y) ? !0 : y.to !== void 0 && t.anchors.pointVisible(y.to.x, y.to.y)
        },
        x = y => {
            const v = $D[y.key];
            v && v(t, y, o)
        },
        p = (y, v) => {
            switch (y.type) {
                case "fx":
                    if (t.focusDist(y.pos.x, y.pos.y) > Jr && !(y.to && t.focusDist(y.to.x, y.to.y) <= Jr) || !m(y)) return;
                    x(y);
                    break;
                case "projectileHit":
                case "projectileEnd":
                    if (t.focusDist(y.pos.x, y.pos.y) > Jr) return;
                    e.handle(y, o.playerId, o.playerTeam);
                    break;
                case "attack": {
                    if (!t.anchor(y.unitId) || !t.a.visible) return;
                    const _ = t.a.unit;
                    if (!_ || _.kind !== "hero" || Se[_.heroId].attackType !== "melee" || t.focusDist(t.a.x, t.a.z) > Jr) return;
                    const k = ws[_.heroId],
                        M = _.id,
                        S = (c.get(M) ?? 0) + 1;
                    c.set(M, S);
                    const b = Math.max(.03, (_.animDur > 0 ? _.animDur : .5) * Se[_.heroId].basicAttack.windup - .05);
                    t.after(b, () => {
                        if (!t.anchor(M) || !t.a.unit || !t.a.unit.alive || t.a.unit.anim !== "attack") return;
                        const w = t.a.unit.facing;
                        bD(t, t.a.x + Math.cos(w) * .3, t.a.y + t.a.height * .5, t.a.z + Math.sin(w) * .3, w, k.glow, k.deep, _.stats.attackRange * .72 + .3, S)
                    });
                    break
                }
                case "death": {
                    if (t.focusDist(y.pos.x, y.pos.y) > Jr || y.team !== o.playerTeam && !t.anchors.pointVisible(y.pos.x, y.pos.y)) return;
                    y.kind === "hero" ? yD(t, y.pos.x, y.pos.y, y.team, y.unitId === o.playerId || y.killerId === o.playerId) : y.kind === "minion" && vD(t, y.pos.x, y.pos.y, y.team);
                    break
                }
                case "monsterSpawn":
                    if (v.time < 1 || t.focusDist(y.pos.x, y.pos.y) > Jr) return;
                    zP(t, y.pos.x, y.pos.y, y.monsterType);
                    break;
                case "epicSlain":
                    if (t.focusDist(y.pos.x, y.pos.y) > Jr + (rn[y.monsterType].epic ? 20 : 0)) return;
                    FP(t, y.pos.x, y.pos.y, y.team, y.monsterType, v);
                    break;
                case "damage":
                    if (y.dtype === "magic" && t.focusDist(y.pos.x, y.pos.y) <= Jr) {
                        const _ = t.anchors.unit(y.sourceId);
                        _ && _.kind === "monster" && _.monsterType === "abyss_drake" && PP(t, y.sourceId, y.targetId)
                    }
                    break
            }
        },
        g = () => {
            let y = 0;
            return n.layers.fx.traverse(v => {
                const _ = v;
                _.isMesh && _.visible && (!_.parent || _.parent.visible) && y++
            }), y
        };
    return {
        name: "fx",
        kit: t,
        update(y) {
            u(y.state), t.begin(y), e.update(y), s.update(y), i.update(y), r.update(y), a.update(y), h(y), t.flush(y)
        },
        handleEvents(y, v) {
            u(v);
            for (const _ of y) p(_, v)
        },
        setAim(y) {
            a.set(y)
        },
        setQuality(y) {
            t.setQuality(y)
        },
        setAnchors(y) {
            t.anchors = y
        },
        setDeathGrade(y) {
            f = y
        },
        playFx(y, v) {
            u(v), x(y)
        },
        reset() {
            e.reset(), s.reset(), i.reset(), r.reset(), a.reset(), c.clear(), t.clear()
        },
        getStats() {
            return l.particlesSpawned = t.particles.spawned, l.particleCapacity = t.particles.capacity, l.decals = t.decals.activeCount, l.projectiles = e.count, l.areas = s.count, l.statuses = i.count, l.drawCalls = g(), l.particlesLive = t.particles.liveCount(), l
        },
        dispose() {
            d > 0 && (n.grade.desaturate = 0), e.reset(), s.reset(), i.reset(), a.reset(), t.dispose()
        }
    }
}
