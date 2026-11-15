// GENERATED FILE — mechanical port of menu backdrop: palettes d4 (menu/victory/defeat) + PRNG h4 + ridge noise LB + animated canvas2D backdrop Kx (bundle 59889-60211).
// Source: recon/original/bundle.pretty.js lines 59889-60211
// (regenerate with: node tools/gen-hud.mjs). Minified identifiers are kept
// verbatim so the bundle text stays diffable; behavior parity is the goal.
// @ts-nocheck


export { d4 };
export { h4 };
export { LB };
export { Kx };

const d4 = {
    menu: {
        sky: [
            [0, "#02040d"],
            [.34, "#060d2a"],
            [.62, "#0d2152"],
            [.8, "#1a4a82"],
            [1, "#27719a"]
        ],
        horizon: "#3aa0c8",
        horizonGlow: "rgba(92, 214, 247, 0.34)",
        beam: "255, 226, 160",
        ridge: ["#16346a", "#0c1d45", "#050a1c"],
        rim: "rgba(160, 220, 255, 0.5)",
        star: "225, 238, 255",
        meteor: "201, 246, 255",
        meteorRate: .42,
        mote: "255, 226, 160",
        moteDir: 1
    },
    victory: {
        sky: [
            [0, "#050410"],
            [.34, "#0e1034"],
            [.62, "#262258"],
            [.8, "#70502e"],
            [1, "#c98d3c"]
        ],
        horizon: "#ffd98a",
        horizonGlow: "rgba(255, 214, 130, 0.42)",
        beam: "255, 240, 200",
        ridge: ["#3c3260", "#1a1838", "#07060f"],
        rim: "rgba(255, 226, 160, 0.6)",
        star: "255, 244, 214",
        meteor: "255, 231, 173",
        meteorRate: .9,
        mote: "255, 231, 173",
        moteDir: 1
    },
    defeat: {
        sky: [
            [0, "#030409"],
            [.34, "#090c18"],
            [.62, "#141a2c"],
            [.8, "#2a2636"],
            [1, "#4a2c34"]
        ],
        horizon: "#8a4a52",
        horizonGlow: "rgba(182, 60, 70, 0.26)",
        beam: "190, 120, 130",
        ridge: ["#1c2234", "#10131f", "#05060b"],
        rim: "rgba(170, 130, 150, 0.35)",
        star: "170, 180, 205",
        meteor: "170, 180, 205",
        meteorRate: 0,
        mote: "150, 150, 165",
        moteDir: -1
    }
};

function h4(n) {
    let t = n >>> 0;
    return () => {
        t = t + 1831565813 >>> 0;
        let e = t;
        return e = Math.imul(e ^ e >>> 15, e | 1), e ^= e + Math.imul(e ^ e >>> 7, e | 61), ((e ^ e >>> 14) >>> 0) / 4294967296
    }
}

function LB(n, t, e) {
    let s = 2;
    for (; s + 1 < t;) s *= 2;
    const i = new Array(s + 1).fill(0);
    i[0] = n(), i[s] = n();
    let a = .9;
    for (let c = s; c > 1; c /= 2) {
        const f = c / 2;
        for (let d = f; d < s; d += c) i[d] = (i[d - f] + i[d + f]) / 2 + (n() - .5) * a;
        a *= e
    }
    let o = 1 / 0,
        r = -1 / 0;
    for (const c of i) o = Math.min(o, c), r = Math.max(r, c);
    const l = [];
    for (let c = 0; c < t; c++) {
        const f = c / (t - 1) * s,
            d = Math.min(s - 1, Math.floor(f)),
            h = i[d] + (i[d + 1] - i[d]) * (f - d);
        l.push((h - o) / (r - o || 1))
    }
    return l
}

function Kx(n, t = "menu") {
    const e = document.createElement("canvas");
    e.className = "sf-backdrop", e.style.cssText = "position:absolute;inset:0;width:100%;height:100%;display:block;z-index:0;pointer-events:none;", n.insertBefore(e, n.firstChild);
    const s = e.getContext("2d", {
            alpha: !1
        }),
        i = document.createElement("canvas"),
        a = i.getContext("2d", {
            alpha: !1
        }),
        o = document.createElement("canvas"),
        r = o.getContext("2d");
    let l = t,
        c = 0,
        f = 0,
        d = 1,
        h = 0,
        u = 0,
        m = [],
        x = [];
    const p = [];
    let g = 0,
        y = 0,
        v = 0,
        _ = .6,
        k = !1;

    function M() {
        if (!a || !r) return;
        const A = d4[l],
            C = h4(20260511);
        i.width = o.width = e.width, i.height = o.height = e.height, a.setTransform(d, 0, 0, d, 0, 0), r.setTransform(d, 0, 0, d, 0, 0), r.clearRect(0, 0, c, f);
        const R = a.createLinearGradient(0, 0, 0, h);
        for (const [nt, H] of A.sky) R.addColorStop(nt, H);
        a.fillStyle = R, a.fillRect(0, 0, c, f), a.save(), a.translate(c * .5, h * .4), a.rotate(-.42);
        const I = a.createLinearGradient(0, -f * .2, 0, f * .2);
        I.addColorStop(0, `rgba(${A.star}, 0)`), I.addColorStop(.5, `rgba(${A.star}, 0.075)`), I.addColorStop(1, `rgba(${A.star}, 0)`), a.fillStyle = I, a.fillRect(-c, -f * .2, c * 2, f * .4), a.restore();
        const P = c * .24,
            F = -f * .12;
        a.lineCap = "round";
        for (let nt = 0; nt < 26; nt++) {
            const H = f * (.3 + C() * .95),
                st = .15 + C() * 1.5,
                tt = .1 + C() * .22;
            a.strokeStyle = `rgba(${A.star}, ${.035+C()*.075})`, a.lineWidth = .6 + C() * .8, a.beginPath(), a.arc(P, F, H, st, st + tt), a.stroke()
        }
        const L = Math.max(c * .62, f * .75),
            B = a.createRadialGradient(u, h, 0, u, h, L);
        B.addColorStop(0, A.horizonGlow), B.addColorStop(1, "rgba(0, 0, 0, 0)"), a.fillStyle = B, a.fillRect(0, 0, c, f);
        const G = [{
                base: .015,
                amp: .2,
                rough: .56,
                top: A.ridge[0],
                bottom: A.horizon,
                rim: 1,
                mist: .2
            }, {
                base: .075,
                amp: .15,
                rough: .52,
                top: A.ridge[1],
                bottom: A.ridge[0],
                rim: .5,
                mist: .12
            }, {
                base: .16,
                amp: .11,
                rough: .6,
                top: A.ridge[2],
                bottom: A.ridge[2],
                rim: .18,
                mist: 0
            }],
            q = Math.max(96, Math.ceil(c / 2.5)),
            et = Math.min(f, c * 1.15);
        G.forEach((nt, H) => {
            const st = LB(C, q, nt.rough),
                tt = D => {
                    const Q = H === 2 ? D * 7 % 5 * .0016 * f : 0;
                    return h + f * nt.base - st[D] ** 1.25 * et * nt.amp - Q
                };
            r.beginPath(), r.moveTo(0, f);
            for (let D = 0; D < q; D++) r.lineTo(D / (q - 1) * c, tt(D));
            r.lineTo(c, f), r.closePath();
            const it = r.createLinearGradient(0, h - et * nt.amp, 0, h + f * (nt.base + .1));
            it.addColorStop(0, nt.top), it.addColorStop(1, nt.bottom), r.fillStyle = it, r.fill(), r.lineWidth = 1.3, r.strokeStyle = A.rim;
            for (let D = 1; D < q; D++) {
                const Q = D / (q - 1) * c,
                    $ = Math.max(0, 1 - Math.abs(Q - u) / (c * .5));
                $ <= .02 || (r.globalAlpha = $ * $ * nt.rim, r.beginPath(), r.moveTo((D - 1) / (q - 1) * c, tt(D - 1)), r.lineTo(Q, tt(D)), r.stroke())
            }
            if (r.globalAlpha = 1, nt.mist > 0) {
                const D = h + f * (nt.base + .02),
                    Q = r.createLinearGradient(0, D - f * .07, 0, D + f * .06);
                Q.addColorStop(0, "rgba(0, 0, 0, 0)"), Q.addColorStop(.6, A.horizonGlow.replace(/[\d.]+\)$/, `${nt.mist})`)), Q.addColorStop(1, "rgba(0, 0, 0, 0)"), r.fillStyle = Q, r.fillRect(0, D - f * .07, c, f * .13)
            }
        });
        const ct = (nt, H, st) => {
            const tt = f - H;
            r.fillStyle = "#03050c", r.beginPath(), r.moveTo(nt - st, f), r.lineTo(nt - st * .55, tt + H * .22), r.lineTo(nt, tt), r.lineTo(nt + st * .55, tt + H * .22), r.lineTo(nt + st, f), r.closePath(), r.fill();
            const it = tt - H * .07,
                D = r.createRadialGradient(nt, it, 0, nt, it, H * .2);
            D.addColorStop(0, `rgba(${A.beam}, 0.9)`), D.addColorStop(.18, `rgba(${A.beam}, 0.32)`), D.addColorStop(1, `rgba(${A.beam}, 0)`), r.fillStyle = D, r.fillRect(nt - H * .25, it - H * .25, H * .5, H * .5);
            const Q = Math.max(3, H * .03);
            r.fillStyle = `rgb(${A.beam})`, r.beginPath(), r.moveTo(nt, it - Q * 1.6), r.lineTo(nt + Q, it), r.lineTo(nt, it + Q * 1.6), r.lineTo(nt - Q, it), r.closePath(), r.fill()
        };
        ct(c * .055, f * .42, Math.max(14, c * .022)), ct(c * .955, f * .33, Math.max(12, c * .018));
        const rt = r.createLinearGradient(0, h, 0, f);
        rt.addColorStop(0, "rgba(3, 5, 12, 0)"), rt.addColorStop(1, "rgba(3, 5, 12, 0.8)"), r.fillStyle = rt, r.fillRect(0, h, c, f - h);
        const mt = r.createRadialGradient(c / 2, f * .45, Math.min(c, f) * .35, c / 2, f * .45, Math.hypot(c, f) * .62);
        mt.addColorStop(0, "rgba(0, 0, 0, 0)"), mt.addColorStop(1, "rgba(0, 0, 0, 0.55)"), r.fillStyle = mt, r.fillRect(0, 0, c, f)
    }

    function S() {
        const A = Math.max(1, n.clientWidth),
            C = Math.max(1, n.clientHeight);
        if (A === c && C === f) return;
        c = A, f = C, d = Math.min(window.devicePixelRatio || 1, c * f > 16e5 ? 1 : 1.5), e.width = Math.round(c * d), e.height = Math.round(f * d), h = f * (c >= f ? .74 : .8), u = c * .79;
        const R = h4(7),
            I = Math.round(Math.min(260, Math.max(90, c * f / 5200)));
        m = [];
        for (let F = 0; F < I; F++) {
            const L = R() ** 1.5 * h * .96,
                B = R() > .94;
            m.push({
                x: R() * c,
                y: L,
                r: B ? 1.3 + R() * .9 : .45 + R() * .8,
                phase: R() * Math.PI * 2,
                speed: .6 + R() * 2.2,
                base: .35 + R() * .5,
                glint: B
            })
        }
        x = [];
        const P = Math.round(Math.min(46, Math.max(18, c / 34)));
        for (let F = 0; F < P; F++) x.push({
            x: R() * c,
            y: R() * f,
            r: .6 + R() * 1.5,
            speed: 6 + R() * 16,
            drift: 4 + R() * 10,
            phase: R() * Math.PI * 2
        });
        M(), w(0)
    }

    function b() {
        const A = Math.random() > .25,
            C = Math.max(c, f) * (.55 + Math.random() * .45),
            R = (A ? Math.PI * .8 : Math.PI * .22) + (Math.random() - .5) * .25;
        p.push({
            x: A ? c * (.35 + Math.random() * .7) : c * Math.random() * .5,
            y: -20 + Math.random() * h * .3,
            vx: Math.cos(R) * C,
            vy: Math.sin(R) * C,
            life: 0,
            max: .55 + Math.random() * .6,
            len: Math.max(c, f) * (.1 + Math.random() * .12),
            w: 1.1 + Math.random() * 1.6
        })
    }

    function w(A) {
        if (!s) return;
        const C = d4[l];
        s.setTransform(1, 0, 0, 1, 0, 0), s.drawImage(i, 0, 0), s.setTransform(d, 0, 0, d, 0, 0);
        for (const et of m) {
            const ct = et.base * (.62 + .38 * Math.sin(v * et.speed + et.phase));
            if (s.fillStyle = `rgba(${C.star}, ${ct.toFixed(3)})`, et.glint) {
                const rt = et.r * (3.2 + 1.2 * Math.sin(v * et.speed * .7 + et.phase));
                s.fillRect(et.x - rt, et.y - .4, rt * 2, .8), s.fillRect(et.x - .4, et.y - rt, .8, rt * 2)
            }
            s.beginPath(), s.arc(et.x, et.y, et.r, 0, Math.PI * 2), s.fill()
        }
        const R = .8 + .2 * Math.sin(v * .9),
            I = h * .06,
            P = h + f * .04,
            F = Math.max(22, Math.min(c, f) * .045),
            L = s.createLinearGradient(0, I, 0, h);
        L.addColorStop(0, `rgba(${C.beam}, 0)`), L.addColorStop(.75, `rgba(${C.beam}, ${(.1*R).toFixed(3)})`), L.addColorStop(1, `rgba(${C.beam}, ${(.3*R).toFixed(3)})`), s.fillStyle = L, s.beginPath(), s.moveTo(u - F * .22, I), s.lineTo(u + F * .22, I), s.lineTo(u + F, P), s.lineTo(u - F, P), s.closePath(), s.fill();
        const B = s.createLinearGradient(0, I, 0, h);
        B.addColorStop(0, `rgba(${C.beam}, 0)`), B.addColorStop(1, `rgba(${C.beam}, ${(.85*R).toFixed(3)})`), s.fillStyle = B, s.fillRect(u - 1, I, 2, P - I);
        const G = Math.min(c, f) * .26 * R,
            q = s.createRadialGradient(u, h, 0, u, h, G);
        q.addColorStop(0, `rgba(${C.beam}, 0.62)`), q.addColorStop(.3, `rgba(${C.beam}, 0.2)`), q.addColorStop(1, `rgba(${C.beam}, 0)`), s.fillStyle = q, s.fillRect(u - G, h - G, G * 2, G * 2), C.meteorRate > 0 && (_ -= A, _ <= 0 && (b(), _ = (.5 + Math.random()) / C.meteorRate)), s.lineCap = "round";
        for (let et = p.length - 1; et >= 0; et--) {
            const ct = p[et];
            ct.life += A, ct.x += ct.vx * A, ct.y += ct.vy * A;
            const rt = ct.life / ct.max;
            if (rt >= 1 || ct.y > h + f * .06) {
                p.splice(et, 1);
                continue
            }
            const mt = Math.sin(Math.PI * Math.min(1, rt * 1.15)) ** .7,
                nt = Math.hypot(ct.vx, ct.vy),
                H = ct.x - ct.vx / nt * ct.len,
                st = ct.y - ct.vy / nt * ct.len,
                tt = s.createLinearGradient(ct.x, ct.y, H, st);
            tt.addColorStop(0, `rgba(255, 255, 255, ${mt.toFixed(3)})`), tt.addColorStop(.25, `rgba(${C.meteor}, ${(mt*.6).toFixed(3)})`), tt.addColorStop(1, `rgba(${C.meteor}, 0)`), s.strokeStyle = tt, s.lineWidth = ct.w, s.beginPath(), s.moveTo(ct.x, ct.y), s.lineTo(H, st), s.stroke(), s.fillStyle = `rgba(255, 255, 255, ${mt.toFixed(3)})`, s.beginPath(), s.arc(ct.x, ct.y, ct.w * 1.1, 0, Math.PI * 2), s.fill()
        }
        s.setTransform(1, 0, 0, 1, 0, 0), s.drawImage(o, 0, 0), s.setTransform(d, 0, 0, d, 0, 0);
        for (const et of x) {
            et.y -= et.speed * A * C.moteDir, et.x += Math.sin(v * .6 + et.phase) * et.drift * A, et.y < -6 && (et.y = f + 6), et.y > f + 6 && (et.y = -6);
            const rt = (.12 + .4 * (et.y / f)) * (.6 + .4 * Math.sin(v * 1.7 + et.phase));
            s.fillStyle = `rgba(${C.mote}, ${rt.toFixed(3)})`, s.beginPath(), s.arc(et.x, et.y, et.r, 0, Math.PI * 2), s.fill()
        }
    }

    function T(A) {
        if (k) return;
        g = requestAnimationFrame(T);
        const C = A - y;
        if (C < 31) return;
        y = A;
        const R = Math.min(.1, C / 1e3);
        v += R, w(R)
    }
    const E = typeof ResizeObserver < "u" ? new ResizeObserver(S) : null;
    return E?.observe(n), window.addEventListener("resize", S), S(), g = requestAnimationFrame(T), {
        el: e,
        setMood: A => {
            A !== l && (l = A, p.length = 0, M())
        },
        dispose: () => {
            k = !0, cancelAnimationFrame(g), E?.disconnect(), window.removeEventListener("resize", S), e.remove()
        }
    }
}
