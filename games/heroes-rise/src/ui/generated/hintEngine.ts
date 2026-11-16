// GENERATED FILE — mechanical port of objective hint engine: thresholds wk + dist Wi/Id + lane helpers qd/G$/$4/Q1/G4/j$/q$/Rc/Mk/L3/Yp + hint selector X$ + switcher sy/V4/W4/Y$/K$ (bundle 65374-65901).
// Source: recon/original/bundle.pretty.js lines 65374-65901
// (regenerate with: node tools/gen-hud.mjs). Minified identifiers are kept
// verbatim so the bundle text stays diffable; behavior parity is the goal.
// @ts-nocheck
import { monsters as rn } from "../../data";
import { Pl, _3, v1 } from "./icons";

export { G2 };
export { $$ };
export { wk };
export { Wi };
export { Id };
export { Pd };
export { qd };
export { Xd };
export { G$ };
export { $4 };
export { V$ };
export { W$ };
export { Q1 };
export { G4 };
export { j$ };
export { q$ };
export { Rc };
export { Mk };
export { L3 };
export { Yp };
export { X$ };
export { sy };
export { V4 };
export { W4 };
export { Y$ };
export { K$ };

const G2 = 270,
    $$ = 570,
    wk = {
        retreatHp: [.3, .36],
        defendRecent: 3,
        defendRadius: 10,
        pushNowDist: [20, 24],
        aggroPad: [1, 2.5],
        epicFresh: 8,
        epicMates: [14, 20],
        epicHurt: .97,
        epicHelpLinger: 6,
        epicNear: [18, 22],
        epicSoon: 15,
        groupDist: [25, 20],
        groupSwitch: 3,
        groupForget: 12,
        backDist: [16, 12],
        farmDist: [14, 17],
        farmUntil: 150,
        farmLinger: 8,
        fountainHp: .85
    },
    Wi = (n, t) => {
        const e = n.x - t.x,
            s = n.y - t.y;
        return e * e + s * s
    },
    Id = (n, t) => Math.sqrt(Wi(n, t));

function Pd(n, t) {
    for (const e of n.buffs)
        if (e.id === t) return !0;
    return !1
}

function qd(n, t) {
    let e = 1 / 0;
    for (let s = 0; s + 1 < t.length; s++) {
        const i = t[s],
            a = t[s + 1],
            o = a.x - i.x,
            r = a.y - i.y,
            l = o * o + r * r;
        let c = l > 0 ? ((n.x - i.x) * o + (n.y - i.y) * r) / l : 0;
        c = c < 0 ? 0 : c > 1 ? 1 : c;
        const f = i.x + o * c - n.x,
            d = i.y + r * c - n.y,
            h = f * f + d * d;
        h < e && (e = h)
    }
    return Math.sqrt(e)
}
const Xd = ["top", "mid", "bot"];

function G$(n, t) {
    let e = "mid",
        s = 1 / 0;
    for (const i of Xd) {
        const a = qd(t, n.map.lanes[i]);
        a < s && (s = a, e = i)
    }
    return e
}

function $4(n) {
    const t = rn[n.monsterType];
    return t.alias || t.epic ? t.name : "小野怪"
}
const V$ = {
    foeTowers: [],
    myTowers: [],
    foeCore: null,
    myCore: null,
    myMinions: [],
    foeMinions: []
};

function W$(n, t) {
    const e = V$;
    e.foeTowers.length = 0, e.myTowers.length = 0, e.myMinions.length = 0, e.foeMinions.length = 0, e.foeCore = null, e.myCore = null;
    const s = t.team;
    for (const i of n.units) i.alive && (i.kind === "tower" ? (i.team === s ? e.myTowers : e.foeTowers).push(i) : i.kind === "core" ? i.team === s ? e.myCore = i : e.foeCore = i : i.kind === "minion" && (i.team === s ? e.myMinions.push(i) : i.visible[s] && e.foeMinions.push(i)));
    return e
}

function Q1(n, t, e = 0) {
    const s = n.stats.attackRange + e,
        i = s * s;
    for (const a of t)
        if (Wi(a.pos, n.pos) <= i) return !0;
    return !1
}
const G4 = n => `push_lane:${n.lane}:${n.tier}`;

function j$(n, t, e) {
    const s = t.stats.attackRange + n.radius + e;
    return Wi(t.pos, n.pos) <= s * s
}

function q$(n, t, e, s, i) {
    let a = !1;
    for (const r of n.units) r.kind !== "monster" || r.campId !== e.id || !r.alive || !r.visible[t.team] || r.hp < r.stats.maxHp * i && (a = !0);
    if (!a) return !1;
    const o = s * s;
    for (const r of n.heroes)
        if (r.team === t.team && r.id !== t.id && r.alive && Wi(r.pos, e.pos) <= o) return !0;
    return !1
}

function Rc(n, t) {
    let e = null;
    for (const s of n.foeTowers) s.lane === t && (!e || s.tier < e.tier) && (e = s);
    return e
}

function Mk(n, t) {
    let e = null,
        s = 1 / 0;
    for (const i of n.map.camps) {
        if (i.side !== t.team || i.monsterType !== "frost_golem" && i.monsterType !== "ember_golem") continue;
        const a = Wi(i.pos, t.pos);
        a < s && (s = a, e = i)
    }
    return e
}

function L3(n, t, e, s = 1) {
    for (const i of n.map.towers)
        if (i.team === t && i.lane === e && i.tier === s) return i.pos;
    return null
}
const Yp = (n, t) => {
    const e = n.camps[t];
    return e && e.campId === t ? e : n.camps.find(s => s.campId === t)
};

function X$(n, t, e, s) {
    const i = wk,
        a = n.time,
        o = n.map;
    for (const c of o.camps) {
        if (!rn[c.monsterType].epic) continue;
        const f = Yp(n, c.id);
        f && f.alive ? s.epicSince.has(c.id) || s.epicSince.set(c.id, a) : (s.epicSince.delete(c.id), s.epicHelpAt.delete(c.id))
    }
    const r = l();
    return s.lastId === "epic_soon" && r && r.id !== "epic_soon" && r.priority > 3.5 && s.lastKey.startsWith("epic_soon:") && s.epicSoonOff.add(Number(s.lastKey.slice(10))), s.lastId = r ? r.id : null, s.lastKey = r ? r.key : "", r;

    function l() {
        if (!t.alive || n.over) return null;
        const c = s.lastId,
            f = W$(n, t),
            d = t.team,
            h = d === 0 ? 1 : 0,
            u = t.hp / Math.max(1, t.stats.maxHp);
        if (u < i.retreatHp[c === "retreat" ? 1 : 0] && !Pd(t, "fountain") && !Pd(t, "recall")) return {
            id: "retreat",
            priority: 1,
            key: "retreat",
            tone: "warn",
            text: e === "kbm" ? "血量危险：先后撤，按 B 回城" : "血量危险：先后撤，点「回城」"
        };
        if (Pd(t, "tower_focus")) {
            let p = null,
                g = 1 / 0;
            for (const y of f.foeTowers) {
                const v = Wi(y.pos, t.pos);
                v < g && (g = v, p = y)
            }
            if (f.foeCore && Wi(f.foeCore.pos, t.pos) < g && (p = f.foeCore), p && j$(t, p, i.aggroPad[c === "tower_aggro" ? 1 : 0]) && !Q1(p, f.myMinions)) return {
                id: "tower_aggro",
                priority: 2,
                key: "tower_aggro",
                tone: "warn",
                text: "塔在打你，塔下没有小兵，先退出来"
            }
        } {
            let p = null;
            const g = v => {
                if (p || a - v.lastHitTime >= i.defendRecent) return;
                const _ = i.defendRadius * i.defendRadius;
                for (const k of n.heroes)
                    if (!(k.team === d || !k.alive || !k.visible[d]) && Wi(k.pos, v.pos) <= _) {
                        p = v;
                        return
                    }
            };
            f.myCore && g(f.myCore);
            for (const v of f.myTowers) v.tier === 3 && g(v);
            const y = p;
            if (y) return y.kind === "core" ? {
                id: "defend",
                priority: 3,
                key: "defend:core",
                tone: "warn",
                text: "敌人在打我方水晶，快回防！",
                pos: y.pos
            } : {
                id: "defend",
                priority: 3,
                key: `defend:${y.lane}`,
                tone: "warn",
                text: `敌人在拆我方${Pl(y.lane,3)}，回防！`,
                pos: y.pos
            }
        }
        if (Pd(t, "recall")) return {
            id: "heal_up",
            priority: 3.5,
            key: "heal_up",
            tone: "info",
            text: "回城中：原地别动，回泉水补满再出发"
        };
        if (Pd(t, "fountain") && u < i.fountainHp) return {
            id: "heal_up",
            priority: 3.5,
            key: "heal_up",
            tone: "info",
            text: "在泉水里补满状态再出发"
        };
        if (f.foeCore && !f.foeCore.invulnerable) {
            let p = null,
                g = 1 / 0;
            for (const v of Xd) {
                if (f.foeTowers.some(M => M.lane === v && M.tier === 3)) continue;
                const _ = L3(n, h, v, 3),
                    k = _ ? Wi(_, t.pos) : 1 / 0;
                (k < g || p === null) && (g = k, p = v)
            }
            if (c === "end_it" && s.lastKey.startsWith("end_it:")) {
                const v = s.lastKey.slice(7);
                Xd.indexOf(v) >= 0 && !f.foeTowers.some(_ => _.lane === v && _.tier === 3) && (p = v)
            }
            const y = p ? `敌方${v1[p]}高地已破` : "敌方高地已破";
            return {
                id: "end_it",
                priority: 4,
                key: `end_it:${p??""}`,
                tone: "go",
                text: `${y}：跟着小兵去打水晶！`,
                pos: f.foeCore.pos
            }
        } {
            let p = 0;
            for (const g of n.heroes) g.team !== d && g.alive && p++;
            if (p <= 1) return {
                id: "numbers",
                priority: 6,
                key: "numbers",
                tone: "go",
                text: "敌方大部分阵亡，抓紧推塔！"
            }
        } {
            const p = i.pushNowDist[c === "push_now" ? 1 : 0],
                g = c === "push_now" ? 2 : 0;
            for (const y of f.foeTowers)
                if (!(y.invulnerable || Wi(y.pos, t.pos) > p * p) && Q1(y, f.myMinions, g)) return s.pushLane = y.lane, {
                    id: "push_now",
                    priority: 5,
                    key: G4(y),
                    tone: "go",
                    text: "小兵进塔了，快打塔！",
                    pos: y.pos
                }
        } {
            let p = null,
                g = !1,
                y = 1 / 0;
            for (const v of o.camps) {
                const _ = s.epicSince.get(v.id);
                if (_ === void 0) continue;
                const k = Id(v.pos, t.pos),
                    M = c === "epic_up" && s.lastKey === `epic_up:${v.id}:help`;
                let S = q$(n, t, v, i.epicMates[M ? 1 : 0], M ? 1 : i.epicHurt);
                S ? s.epicHelpAt.set(v.id, a) : M && a - (s.epicHelpAt.get(v.id) ?? -1 / 0) <= i.epicHelpLinger && (S = !0);
                const b = i.epicNear[c === "epic_up" && s.lastKey === `epic_up:${v.id}` ? 1 : 0],
                    w = !s.epicTold.has(v.id) && a - _ < i.epicFresh;
                !w && a - _ >= i.epicFresh && s.epicTold.add(v.id), !(!S && !w && k > b) && (S && !g || S === g && k < y) && (y = k, p = v, g = S)
            }
            if (p) {
                const v = rn[p.monsterType].name,
                    _ = _3(p.pos);
                return g ? {
                    id: "epic_up",
                    priority: 7,
                    key: `epic_up:${p.id}:help`,
                    tone: "go",
                    text: `队友在打${v}(${_})，过去帮忙`,
                    pos: p.pos
                } : {
                    id: "epic_up",
                    priority: 7,
                    key: `epic_up:${p.id}`,
                    tone: "info",
                    text: `${v}已刷新(${_})：一个人打不过，等队友去了再跟上`
                }
            }
        } {
            let p = null,
                g = 1 / 0;
            for (const y of o.camps) {
                if (!rn[y.monsterType].epic) continue;
                const v = Yp(n, y.id);
                if (!v || v.alive || v.respawnIn <= 0 || v.respawnIn > i.epicSoon) {
                    s.epicSoonOff.delete(y.id);
                    continue
                }
                s.epicSoonOff.has(y.id) || v.respawnIn < g && (g = v.respawnIn, p = y)
            }
            if (p) return {
                id: "epic_soon",
                priority: 8,
                key: `epic_soon:${p.id}`,
                tone: "info",
                text: `${rn[p.monsterType].name} ${Math.ceil(g)} 秒后刷新(${_3(p.pos)})`,
                pos: p.pos
            }
        }
        const m = t.lane === "jungle",
            x = t.lane === "jungle" ? "mid" : t.lane;
        if (n.wave === 0) {
            const p = Math.max(1, Math.ceil(n.nextWaveIn));
            if (m) {
                const y = Mk(n, t);
                if (y) return {
                    id: "spawn_wait",
                    priority: 9,
                    key: "spawn_wait",
                    tone: "info",
                    text: `小兵 ${p} 秒后出发，你是打野：先去${rn[y.monsterType].name}那儿等着`,
                    pos: y.pos
                }
            }
            const g = L3(n, d, x);
            return {
                id: "spawn_wait",
                priority: 9,
                key: "spawn_wait",
                tone: "info",
                text: `小兵 ${p} 秒后出发，先去${Pl(x,1)}等着`,
                pos: g ?? void 0
            }
        }
        if (m && a < G2) {
            let p = null,
                g = 1 / 0,
                y = null,
                v = 1 / 0;
            for (const _ of o.camps) {
                if (_.side !== d) continue;
                const k = Yp(n, _.id);
                if (k) {
                    if (k.alive) {
                        const M = Id(_.pos, t.pos) - (s.lastKey === `jungle:${_.id}` ? 6 : 0);
                        M < g && (g = M, p = _)
                    } else if (k.respawnIn > 0 && k.respawnIn <= 30 && rn[_.monsterType].alias) {
                        const M = Id(_.pos, t.pos) - (s.lastKey === `jungle_wait:${_.id}` ? 6 : 0);
                        M < v && (v = M, y = _)
                    }
                }
            }
            if (p) return {
                id: "jungle",
                priority: 10,
                key: `jungle:${p.id}`,
                tone: "info",
                text: `打野怪升级：去打${$4(p)}`,
                pos: p.pos
            };
            if (y) {
                const _ = Yp(n, y.id);
                return {
                    id: "jungle",
                    priority: 10,
                    key: `jungle_wait:${y.id}`,
                    tone: "info",
                    text: `野怪 ${Math.max(1,Math.ceil(_?_.respawnIn:1))} 秒后刷新，先去${$4(y)}营地等着`,
                    pos: y.pos
                }
            }
        }
        if (a >= $$) {
            let p = null,
                g = null,
                y = 1 / 0,
                v = 1 / 0;
            for (const _ of n.heroes) {
                if (_.team !== d || _.id === t.id || !_.alive) continue;
                const k = Wi(_.pos, t.pos);
                k < y ? (g = p, v = y, p = _, y = k) : k < v && (g = _, v = k)
            }
            if (p && g) {
                const _ = {
                    x: (p.pos.x + g.pos.x) / 2,
                    y: (p.pos.y + g.pos.y) / 2
                };
                if (Id(_, t.pos) > i.groupDist[c === "group" ? 1 : 0]) {
                    let k = G$(n, _);
                    const M = s.groupLane !== null && a - s.groupAt <= i.groupForget ? s.groupLane : null;
                    return M !== null && M !== k ? qd(_, o.lanes[M]) - qd(_, o.lanes[k]) < 6 ? (k = M, s.groupCand = null) : (s.groupCand !== k && (s.groupCand = k, s.groupCandSince = a), a - s.groupCandSince < i.groupSwitch ? k = M : s.groupCand = null) : s.groupCand = null, s.groupLane = k, s.groupAt = a, Rc(f, k) && (s.pushLane = k), {
                        id: "group",
                        priority: 11,
                        key: `group:${k}`,
                        tone: "info",
                        text: `队友在${v1[k]}集合，过去一起推`,
                        pos: _
                    }
                }
            }
        }
        if (a < G2 && !m && qd(t.pos, o.lanes[x]) > i.backDist[c === "back_to_lane" ? 1 : 0]) {
            const g = o.bases[h].core;
            let y = null,
                v = 1 / 0;
            for (const _ of f.myMinions) {
                if (_.lane !== x) continue;
                const k = Wi(_.pos, g);
                k < v && (v = k, y = _.pos)
            }
            if (!y)
                for (const _ of f.myTowers) {
                    if (_.lane !== x) continue;
                    const k = Wi(_.pos, g);
                    k < v && (v = k, y = _.pos)
                }
            return {
                id: "back_to_lane",
                priority: 12,
                key: "back_to_lane",
                tone: "info",
                text: `回到${v1[x]}，跟着小兵打`,
                pos: y ?? void 0
            }
        }
        if (a < i.farmUntil) {
            const p = i.farmDist[c === "lane_farm" ? 1 : 0];
            for (const g of f.foeMinions)
                if (Wi(g.pos, t.pos) <= p * p) {
                    s.farmSeenAt = a;
                    break
                } if (a - s.farmSeenAt <= (c === "lane_farm" ? i.farmLinger : 0)) return {
                id: "lane_farm",
                priority: 13,
                key: "lane_farm",
                tone: "info",
                text: "补兵赚钱：给小兵最后一击"
            }
        } {
            let p = null;
            if (a < G2 && Rc(f, x)) p = x;
            else {
                const y = s.pushLane && Rc(f, s.pushLane) ? s.pushLane : null;
                let v = 10;
                for (const _ of Xd) {
                    if (!Rc(f, _)) continue;
                    const k = qd(t.pos, o.lanes[_]) - (_ === y ? 4 : 0);
                    k < v && (v = k, p = _)
                }
                if (p || (p = y), !p) {
                    v = 1 / 0;
                    for (const _ of Xd) {
                        const k = Rc(f, _);
                        if (!k) continue;
                        const M = Id(k.pos, t.pos) - (_ === x ? 20 : 0);
                        M < v && (v = M, p = _)
                    }
                }
            }
            const g = p ? Rc(f, p) : null;
            return p && g ? (s.pushLane = p, {
                id: "push_lane",
                priority: 14,
                key: G4(g),
                tone: "info",
                text: `跟着小兵，推掉敌方${Pl(p,g.tier)}`,
                pos: g.pos
            }) : {
                id: "push_lane",
                priority: 14,
                key: "push_lane:core",
                tone: "info",
                text: "跟着小兵，去打敌方水晶",
                pos: o.bases[h].core
            }
        }
    }
}
const sy = {
        interval: .5,
        confirm: 1,
        minHold: 4,
        warnLinger: 1.5,
        groupHold: 8
    },
    V4 = n => n.priority <= 3,
    W4 = n => n.id === "push_lane" || n.id === "push_now";

function Y$(n, t) {
    const e = sy;
    return n.id === "group" && W4(t) || W4(n) && t.id === "group" ? e.groupHold : e.minHold
}
class K$ {
    current = null;
    since = -1 / 0;
    pendingKey = "";
    pendingSince = 0;
    warnGoneAt = -1;
    reset() {
        this.current = null, this.since = -1 / 0, this.pendingKey = "", this.warnGoneAt = -1
    }
    feed(t, e) {
        const s = sy,
            i = this.current;
        if (!t) {
            const a = i !== null;
            return this.reset(), a
        }
        return i ? t.key === i.key ? (this.current = t, this.pendingKey = "", this.warnGoneAt = -1, !1) : V4(t) ? this.adopt(t, e) : V4(i) ? (this.warnGoneAt < 0 && (this.warnGoneAt = e), e - this.warnGoneAt >= s.warnLinger - 1e-6 ? this.adopt(t, e) : !1) : (this.pendingKey !== t.key && (this.pendingKey = t.key, this.pendingSince = e), e - this.pendingSince >= s.confirm - 1e-6 && e - this.since >= Y$(i, t) - 1e-6 ? this.adopt(t, e) : !1) : this.adopt(t, e)
    }
    feedHidden(t, e) {
        const s = this.current;
        return !t || !s || t.key === s.key ? this.feed(t, e) : this.adopt(t, e)
    }
    adopt(t, e) {
        return this.current = t, this.since = e, this.pendingKey = "", this.warnGoneAt = -1, !0
    }
}
