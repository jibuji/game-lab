// GENERATED FILE — mechanical port of tutorial coach logic: lessons I3 + steps V2 + lesson idx j4 + thresholds ai + key/bold markup kk/Z$ + dist hr + buff probe Q$ + q4 state machine (bundle 65902-66454).
// Source: recon/original/bundle.pretty.js lines 65902-66454
// (regenerate with: node tools/gen-hud.mjs). Minified identifiers are kept
// verbatim so the bundle text stays diffable; behavior parity is the goal.
// @ts-nocheck
import { heroes as Se, monsters as rn } from "../../data";
import { Pl } from "./icons";
import { L3, Mk, Q1, wk } from "./hintEngine";

export { I3 };
export { V2 };
export { j4 };
export { ai };
export { kk };
export { Z$ };
export { hr };
export { Q$ };
export { q4 };

const I3 = ["移动", "普攻补兵", "放技能", "回城与出装", "推塔", "获胜"],
    V2 = ["move", "go", "attack", "lasthit", "skill", "recall", "shop", "push", "win"],
    j4 = {
        move: 1,
        go: 1,
        attack: 2,
        lasthit: 2,
        skill: 3,
        recall: 4,
        shop: 4,
        push: 5,
        win: 6
    },
    ai = {
        startAt: 2,
        moveDist: 8,
        moveTimeout: 30,
        goDist: 12,
        goTimeout: 60,
        nearEnemy: 14,
        attackReach: 6,
        attackWait: 90,
        attackTimeout: 45,
        lastHits: 2,
        monsterKills: 1,
        lasthitTimeout: 60,
        skillTimeout: 40,
        recallHp: .4,
        recallHpHold: 1.5,
        recallHpOk: .6,
        recallAfter: 60,
        recallTimeout: 45,
        shopTimeout: 12,
        pushDist: 22,
        pushAt: 240,
        pushLinger: 20,
        pushTimeout: 40,
        winShow: 8,
        outroShow: 3,
        checkShow: .8,
        tipShow: 5,
        tipGap: 15
    };

function kk(n) {
    const t = [],
        e = /`([^`]+)`|\*\*([^*]+)\*\*/g;
    let s = 0;
    for (let i = e.exec(n); i; i = e.exec(n)) i.index > s && t.push({
        t: "text",
        s: n.slice(s, i.index)
    }), i[1] !== void 0 ? t.push({
        t: "key",
        s: i[1]
    }) : t.push({
        t: "bold",
        s: i[2]
    }), s = i.index + i[0].length;
    return s < n.length && t.push({
        t: "text",
        s: n.slice(s)
    }), t
}

function Z$(n) {
    return kk(n).map(t => t.s).join("")
}
const hr = (n, t) => {
    const e = n.x - t.x,
        s = n.y - t.y;
    return e * e + s * s
};

function Q$(n, t) {
    for (const e of n.buffs)
        if (e.id === t) return !0;
    return !1
}
class q4 {
    team;
    playerId;
    jungler;
    foeTowerIds = new Set;
    cur = "move";
    phase = "wait";
    tPhase = 0;
    done = {
        move: !1,
        go: !1,
        attack: !1,
        lasthit: !1,
        skill: !1,
        recall: !1,
        shop: !1,
        push: !1,
        win: !1
    };
    variant = "";
    target = null;
    targetLabel = "";
    targetId = -1;
    skipped = !1;
    lastTime;
    lastPos;
    moved = 0;
    attacked = !1;
    lastHits = 0;
    monsterKills = 0;
    casted = !1;
    recallDone = !1;
    leftFountain = !1;
    backAtFountain = !1;
    shopOpened = !1;
    autoBought = !1;
    sinceTowerHit = -1;
    sinceSkill = -1;
    lowHpFor = 0;
    scanAt = -1;
    enemyNear = !1;
    enemyInReach = !1;
    seenTips = new Set;
    pendingTips = [];
    activeTip = null;
    tipLeft = 0;
    lastTipEnd = -1 / 0;
    s2Level;
    ultLevel;
    view = {
        card: null,
        lesson: 1,
        lessonsDone: [!1, !1, !1, !1, !1, !1],
        highlight: null,
        arrow: null,
        minimap: null,
        finished: !1
    };
    constructor(t, e) {
        this.team = e.team, this.playerId = e.id, this.jungler = e.lane === "jungle", this.lastTime = t.time, this.lastPos = {
            x: e.pos.x,
            y: e.pos.y
        }, this.s2Level = e.skills.s2.level, this.ultLevel = e.skills.ult.level;
        for (const s of t.units) s.kind === "tower" && s.team !== e.team && this.foeTowerIds.add(s.id)
    }
    get finished() {
        return this.cur === "end"
    }
    skip() {
        this.skipped = !0, this.cur = "end", this.activeTip = null, this.pendingTips.length = 0
    }
    debug() {
        return {
            step: this.cur,
            phase: this.phase,
            variant: this.variant,
            t: this.tPhase,
            done: V2.filter(t => this.done[t]),
            tips: [...this.seenTips],
            tip: this.activeTip ? this.activeTip.id : null,
            skipped: this.skipped,
            moved: this.moved,
            lastHits: this.jungler ? this.monsterKills : this.lastHits
        }
    }
    onEvent(t, e) {
        const s = this.playerId;
        switch (t.type) {
            case "attack":
                t.unitId === s && (this.attacked = !0);
                break;
            case "gold":
                if (t.unitId !== s) break;
                t.reason === "lasthit" ? this.lastHits++ : t.reason === "monster" && this.monsterKills++;
                break;
            case "skillCast":
                t.unitId === s && (t.slot === "s1" || t.slot === "s2" || t.slot === "ult") && (this.casted = !0);
                break;
            case "fx":
                t.key === "recall_done" && t.unitId === s && (this.recallDone = !0);
                break;
            case "itemBought":
                t.unitId === s && t.auto === !0 && e.time > 5 && (this.autoBought = !0);
                break;
            case "damage":
                t.sourceId === s && this.sinceTowerHit < 0 && this.foeTowerIds.has(t.targetId) && (this.sinceTowerHit = 0);
                break
        }
    }
    update(t) {
        const {
            state: e,
            me: s
        } = t, i = ai, a = this.view;
        let o = e.time - this.lastTime;
        if (this.lastTime = e.time, o > 0 ? o > 5 && (o = 5) : o = 0, this.step() === "end") return this.hidden(!0);
        t.shopOpen && (this.shopOpened = !0);
        const r = Math.sqrt(hr(s.pos, this.lastPos));
        if (s.alive && r <= Math.max(2, s.stats.moveSpeed * o * 1.5 + .5) && (this.moved += r), this.lastPos.x = s.pos.x, this.lastPos.y = s.pos.y, e.over || !s.alive) return this.hidden(!1);
        const l = Q$(s, "fountain"),
            c = e.map.bases[this.team],
            f = c.fountainRadius + 4;
        hr(s.pos, c.fountain) > f * f ? (this.leftFountain = !0, this.backAtFountain = !1) : l && this.leftFountain && (this.backAtFountain = !0), this.sinceSkill >= 0 && (this.sinceSkill += o), this.sinceTowerHit >= 0 && (this.sinceTowerHit += o);
        const d = s.hp / Math.max(1, s.stats.maxHp);
        this.lowHpFor = d < i.recallHp && !s.inCombat && !l ? this.lowHpFor + o : 0, (e.time - this.scanAt >= .2 || e.time < this.scanAt) && (this.scanAt = e.time, this.scanNear(e, s), this.detectTips(t)), this.levelTips(t), this.activeTip && (this.tipLeft -= o, this.tipLeft <= 0 && (this.activeTip = null, this.lastTipEnd = e.time)), this.activeTip && this.phase !== "wait" || (this.tPhase += o);
        for (let m = 0; m < 16; m++) {
            const x = this.step();
            if (x === "end") return this.hidden(!0);
            if (x === "outro") {
                if (this.tPhase >= i.outroShow) {
                    this.cur = "end";
                    continue
                }
                break
            }
            if (this.phase === "wait") {
                if (x === "recall" && !this.done.shop && this.autoBought && !this.shopOpened) {
                    this.enter("shop", e, s);
                    continue
                }
                if (this.alreadyDone(x, s)) {
                    this.finish(x, e, s);
                    continue
                }
                if (this.trigger(x, e, s)) {
                    this.phase = "show", this.tPhase = 0;
                    continue
                }
                break
            }
            if (this.phase === "show") {
                if (this.completed(x, e, s)) {
                    if (x === "win") {
                        this.finish(x, e, s);
                        continue
                    }
                    this.phase = "check", this.tPhase = 0;
                    break
                }
                if (x === "recall" && this.variant === "low") {
                    if (d >= i.recallHpOk) {
                        this.sinceSkill >= i.recallAfter ? this.finish(x, e, s) : (this.phase = "wait", this.tPhase = 0, this.lowHpFor = 0);
                        continue
                    }
                    break
                }
                if (this.tPhase >= this.timeout(x)) {
                    this.finish(x, e, s);
                    continue
                }
                break
            }
            if (this.tPhase >= i.checkShow) {
                this.finish(x, e, s);
                continue
            }
            break
        }
        if (!this.activeTip && this.pendingTips.length > 0) {
            for (let x = this.pendingTips.length - 1; x >= 0; x--) this.pendingTips[x].expire >= e.time || (this.seenTips.delete(this.pendingTips[x].id), this.pendingTips.splice(x, 1));
            const m = this.cur === "outro" || this.phase !== "wait";
            if (e.time - this.lastTipEnd >= i.tipGap) {
                const x = this.pendingTips.findIndex(p => p.urgent || !m);
                x >= 0 && (this.activeTip = this.pendingTips[x], this.pendingTips.splice(x, 1), this.tipLeft = i.tipShow)
            }
        }
        const u = this.step();
        if (u === "end") return this.hidden(!0);
        a.finished = !1, a.lesson = u === "outro" ? 6 : j4[u], a.lessonsDone.fill(!0);
        for (const m of V2) this.done[m] || (a.lessonsDone[j4[m] - 1] = !1);
        return a.highlight = null, a.arrow = null, a.minimap = null, this.activeTip ? a.card = {
            kind: "tip",
            id: this.activeTip.id,
            lesson: a.lesson,
            title: "小贴士",
            text: this.activeTip.text,
            done: !1,
            warn: this.activeTip.warn
        } : u === "outro" ? a.card = {
            kind: "outro",
            id: "outro",
            lesson: 6,
            title: "引导结束",
            text: t.objectiveHints ? "引导结束，接下来看屏幕上方的目标提示。" : "引导结束，祝你旗开得胜！",
            done: !0,
            warn: !1
        } : this.phase === "wait" ? a.card = null : a.card = {
            kind: "step",
            id: u,
            lesson: a.lesson,
            title: I3[a.lesson - 1],
            text: this.text(u, t),
            done: this.phase === "check",
            warn: !1
        }, u !== "outro" && this.phase === "show" && (this.activeTip || (a.highlight = this.highlightOf(u, t.mode)), (u === "go" || u === "push") && this.target ? (a.arrow = {
            pos: this.target,
            label: this.targetLabel
        }, a.minimap = this.target) : u === "win" && (a.minimap = e.map.bases[this.team === 0 ? 1 : 0].core)), a
    }
    step() {
        return this.cur
    }
    hidden(t) {
        const e = this.view;
        return e.card = null, e.highlight = null, e.arrow = null, e.minimap = null, e.finished = t, t && e.lessonsDone.fill(!0), e
    }
    enter(t, e, s) {
        if (this.cur = t, this.phase = "wait", this.tPhase = 0, this.variant = "", this.target = null, this.targetLabel = "", this.targetId = -1, t === "go")
            if (this.jungler) {
                const i = Mk(e, s);
                i && (this.target = i.pos, this.targetLabel = rn[i.monsterType].name)
            } else s.lane !== "jungle" && (this.target = L3(e, this.team, s.lane), this.targetLabel = `我方${Pl(s.lane,1)}`)
    }
    finish(t, e, s) {
        this.done[t] = !0, t === "skill" && this.sinceSkill < 0 && (this.sinceSkill = 0);
        const i = V2.find(a => !this.done[a]);
        if (!i) {
            this.cur = "outro", this.phase = "show", this.tPhase = 0, this.target = null;
            return
        }
        this.enter(i, e, s)
    }
    alreadyDone(t, e) {
        const s = ai;
        switch (t) {
            case "move":
                return this.moved >= s.moveDist;
            case "go":
                return !this.target || hr(e.pos, this.target) < s.goDist * s.goDist;
            case "attack":
                return this.attacked;
            case "lasthit":
                return this.jungler ? this.monsterKills >= s.monsterKills : this.lastHits >= s.lastHits;
            case "skill":
                return this.casted;
            case "recall":
                return this.recallDone;
            case "shop":
                return this.shopOpened;
            case "push":
                return this.sinceTowerHit >= 0;
            default:
                return !1
        }
    }
    trigger(t, e, s) {
        const i = ai;
        switch (t) {
            case "move":
                return e.time >= i.startAt;
            case "attack":
                return this.enemyNear || this.tPhase >= i.attackWait;
            case "recall":
                return this.lowHpFor >= i.recallHpHold ? (this.variant = "low", !0) : this.sinceSkill >= i.recallAfter ? (this.variant = "timed", !0) : !1;
            case "push": {
                const a = this.findPushTower(e, s);
                if (a) return this.variant = "minions", this.setTower(a), !0;
                if (e.time >= i.pushAt) {
                    const o = this.frontTower(e, s);
                    return o && (this.variant = "late", this.setTower(o)), !0
                }
                return !1
            }
            default:
                return !0
        }
    }
    completed(t, e, s) {
        const i = ai;
        switch (t) {
            case "move":
                return this.moved >= i.moveDist;
            case "go":
                return !this.target || hr(s.pos, this.target) < i.goDist * i.goDist;
            case "attack":
                return this.attacked;
            case "lasthit":
                return this.jungler ? this.monsterKills >= i.monsterKills : this.lastHits >= i.lastHits;
            case "skill":
                return this.casted;
            case "recall":
                return this.recallDone || this.backAtFountain;
            case "shop":
                return this.shopOpened;
            case "push":
                return this.sinceTowerHit >= i.pushLinger || this.targetId >= 0 && !e.units.some(a => a.id === this.targetId && a.alive);
            case "win":
                return this.tPhase >= i.winShow;
            default:
                return !1
        }
    }
    timeout(t) {
        const e = ai;
        switch (t) {
            case "move":
                return e.moveTimeout;
            case "go":
                return e.goTimeout;
            case "attack":
                return e.attackTimeout;
            case "lasthit":
                return e.lasthitTimeout;
            case "skill":
                return e.skillTimeout;
            case "recall":
                return e.recallTimeout;
            case "shop":
                return e.shopTimeout;
            case "push":
                return e.pushTimeout;
            default:
                return e.winShow
        }
    }
    highlightOf(t, e) {
        switch (t) {
            case "move":
                return e === "touch" ? "joystick" : null;
            case "attack":
                return "attack";
            case "skill":
                return "s1";
            case "recall":
                return "recall";
            case "shop":
                return "shop";
            default:
                return null
        }
    }
    text(t, e) {
        const s = e.mode === "kbm",
            i = e.me;
        switch (t) {
            case "move":
                return s ? "按 `W` `A` `S` `D` 移动，或鼠标右键点地面。" : "拖动左下角的摇杆移动。";
            case "go":
                return this.jungler ? `你是打野：跟着箭头去**${this.targetLabel}**，打野怪升级。` : `跟着箭头去**${this.targetLabel}**，小兵马上就到。`;
            case "attack": {
                const a = this.jungler ? "野怪" : "敌方小兵";
                return this.enemyInReach ? s ? "按 `空格` 普攻，会自动打最合适的敌人。" : "按住右下角的大按钮普攻。" : s ? `走近${a}，再按 \`空格\` 普攻。` : `走近${a}，再按住右下角的大按钮普攻。`
            }
            case "lasthit":
                return this.jungler ? `把野怪打死，金币和经验都归你。(${Math.min(this.monsterKills,ai.monsterKills)}/${ai.monsterKills})` : `小兵快死时补上**最后一击**，金币全拿。(${Math.min(this.lastHits,ai.lastHits)}/${ai.lastHits})`;
            case "skill": {
                const a = Se[i.heroId].skills.s1.brief,
                    o = a ? `：${a}。` : "。";
                return s ? `按 \`Q\` 放一技能${o}按住能看到范围，松开施放。` : `轻点一技能${o}按住拖动可以自己瞄准。`
            }
            case "recall":
                return s ? "血少了就按 `B` 回城：原地站 5 秒，回泉水很快补满。" : "血少了就点「回城」：原地站 5 秒，回泉水很快补满。";
            case "shop":
                return i.autoBuy ? s ? "金币够了会**自动购买**推荐装备。想自己挑，按 `P` 打开商店。" : "金币够了会**自动购买**推荐装备。想自己挑，点小地图下面的商店。" : s ? "金币够了就按 `P` 打开商店，照着**推荐**页买下一件。" : "金币够了就点小地图下面的商店，照着**推荐**页买下一件。";
            case "push":
                return this.variant === "late" ? "塔会先打小兵：等小兵进塔再上去打，塔下没兵就退出来。" : "小兵进塔了！塔会先打小兵，趁现在打塔。塔下没兵就退出来。";
            default:
                return "一路打掉 **一塔 → 二塔 → 高地塔**，就能打水晶。水晶爆了就赢！"
        }
    }
    setTower(t) {
        this.target = {
            x: t.pos.x,
            y: t.pos.y
        }, this.targetId = t.id, this.targetLabel = t.kind === "tower" ? `敌方${Pl(t.lane,t.tier)}` : "敌方防御塔"
    }
    findPushTower(t, e) {
        const s = ai.pushDist * ai.pushDist;
        let i = null;
        for (const a of t.units)
            if (!(a.kind !== "tower" || !a.alive || a.team === this.team || a.invulnerable) && !(hr(a.pos, e.pos) > s)) {
                if (!i) {
                    i = [];
                    for (const o of t.units) o.kind === "minion" && o.alive && o.team === this.team && i.push(o)
                }
                if (Q1(a, i)) return a
            } return null
    }
    frontTower(t, e) {
        let s = null,
            i = 1 / 0;
        for (const a of t.units) {
            if (a.kind !== "tower" || !a.alive || a.team === this.team || a.invulnerable) continue;
            const o = e.lane !== "jungle" && a.lane === e.lane ? -1 : hr(a.pos, e.pos);
            o < i && (i = o, s = a)
        }
        return s
    }
    scanNear(t, e) {
        const s = ai.nearEnemy * ai.nearEnemy,
            i = e.stats.attackRange + ai.attackReach;
        this.enemyNear = !1, this.enemyInReach = !1;
        for (const a of t.units) {
            if (!a.alive || !(this.jungler ? a.kind === "monster" : a.kind === "minion" && a.team !== this.team && a.visible[this.team])) continue;
            const r = hr(a.pos, e.pos);
            if (r > s) continue;
            this.enemyNear = !0;
            const l = i + a.radius;
            if (r <= l * l) {
                this.enemyInReach = !0;
                return
            }
        }
    }
    queueTip(t, e, s, i, a = !1, o = !1) {
        this.seenTips.has(t) || (this.seenTips.add(t), this.pendingTips.push({
            id: t,
            text: e,
            warn: a,
            urgent: o,
            expire: s.time + i
        }))
    }
    levelTips(t) {
        const {
            me: e,
            state: s
        } = t, i = t.mode === "kbm", a = Se[e.heroId];
        if (e.skills.s2.level > 0 && this.s2Level === 0) {
            const o = a.skills.s2.brief;
            this.queueTip("tip_s2", `二技能解锁了${o?`：${o}`:""}。${i?"按 `E` 施放。":""}`, s, 40)
        }
        if (e.skills.ult.level > 0 && this.ultLevel === 0) {
            const o = a.skills.ult.brief;
            this.queueTip("tip_ult", `大招解锁了${o?`：${o}`:""}。${i?"按 `R` 施放。":""}`, s, 40)
        }
        this.s2Level = e.skills.s2.level, this.ultLevel = e.skills.ult.level
    }
    detectTips(t) {
        const {
            state: e,
            me: s
        } = t;
        if (!this.seenTips.has("tip_tower"))
            for (const i of s.buffs) {
                if (i.id !== "tower_focus") continue;
                const a = e.units.find(l => l.id === i.sourceId);
                if (!a) continue;
                const o = a.stats.attackRange + s.radius + wk.aggroPad[0];
                if (hr(a.pos, s.pos) > o * o) break;
                const r = [];
                for (const l of e.units) l.kind === "minion" && l.alive && l.team === this.team && r.push(l);
                Q1(a, r) || this.queueTip("tip_tower", "塔在打你！塔下没有小兵别硬冲，越打越疼。", e, 3, !0, !0);
                break
            }
        if (s.bushId >= 0 && this.queueTip("tip_bush", "草丛里敌人看不见你；出手会暴露 1.5 秒。", e, 4), !this.seenTips.has("tip_buff_blue") || !this.seenTips.has("tip_buff_red")) {
            const i = ai.nearEnemy * ai.nearEnemy;
            for (const a of e.units) {
                if (a.kind !== "monster" || !a.alive || a.monsterType !== "frost_golem" && a.monsterType !== "ember_golem" || hr(a.pos, s.pos) > i) continue;
                const o = rn[a.monsterType];
                this.queueTip(a.monsterType === "frost_golem" ? "tip_buff_blue" : "tip_buff_red", `**${o.name}**：${o.reward??"打掉它有增益"}。`, e, 25)
            }
        }
    }
}
