// GENERATED FILE — mechanical port of announcer: TTS texts MT + voice prefs kT + voice picker ST + speech TT + director key maps ET/AT/RT/CT/LT + monster voice idx hu/ag + announce priorities Zy + kill sets eM/IT + cone test PT (bundle 8882-9061).
// Source: recon/original/bundle.pretty.js parts 8882-9061
// (regenerate with: node tools/gen-audio.mjs). Minified identifiers are kept
// verbatim so the bundle text stays diffable; behavior parity is the goal.
// @ts-nocheck


export { MT };
export { kT };
export { ST };
export { TT };
export { ET };
export { AT };
export { RT };
export { CT };
export { LT };
export { hu };
export { ag };
export { Zy };
export { eM };
export { IT };
export { PT };

const MT = {
        first_blood: "First blood!",
        double_kill: "Double kill!",
        triple_kill: "Triple kill!",
        quadra_kill: "Quadra kill!",
        penta_kill: "Penta kill!",
        killing_spree: "Killing spree!",
        unstoppable: "Unstoppable!",
        legendary: "Legendary!",
        shutdown: "Shut down!",
        ace: "Ace!",
        victory: "Victory!",
        defeat: "Defeat."
    },
    kT = ["google uk english male", "daniel", "microsoft guy", "microsoft david", "microsoft ryan", "microsoft george", "alex", "aaron", "arthur", "fred", "male"];

function ST(n) {
    const t = n.filter(e => /^en([-_]|$)/i.test(e.lang));
    if (!t.length) return null;
    for (const e of kT) {
        const s = t.find(i => i.name.toLowerCase().includes(e));
        if (s) return s
    }
    return t.find(e => /en[-_](us|gb)/i.test(e.lang)) ?? t[0]
}
class TT {
    synth;
    make;
    setTimer;
    clearTimer;
    voice = null;
    volume = 1;
    timers = new Set;
    disposed = !1;
    constructor(t = {}) {
        const e = globalThis;
        this.synth = t.synth !== void 0 ? t.synth : e.speechSynthesis ?? null;
        const s = e.SpeechSynthesisUtterance;
        if (this.make = t.makeUtterance ?? (s ? i => new s(i) : null), this.setTimer = t.setTimer ?? ((i, a) => globalThis.setTimeout(i, a)), this.clearTimer = t.clearTimer ?? (i => globalThis.clearTimeout(i)), this.synth) {
            this.refreshVoice();
            try {
                this.synth.addEventListener?.("voiceschanged", this.refreshVoice)
            } catch {}
        }
    }
    get available() {
        return !this.disposed && this.synth !== null && this.make !== null
    }
    refreshVoice = () => {
        try {
            this.voice = this.synth ? ST(this.synth.getVoices()) : null
        } catch {
            this.voice = null
        }
    };
    setVolume(t) {
        this.volume = Math.max(0, Math.min(1, t))
    }
    say(t, e, s = 0) {
        const i = MT[t];
        if (!i || !this.available || this.volume <= .01) return !1;
        const a = () => {
            if (this.available) try {
                const o = this.make(i);
                o.lang = this.voice?.lang ?? "en-US", this.voice && (o.voice = this.voice), o.rate = .92, o.pitch = e ? .5 : .75, o.volume = this.volume, this.synth.cancel(), this.synth.speak(o)
            } catch {}
        };
        if (s <= .02) a();
        else {
            const o = this.setTimer(() => {
                this.timers.delete(o), a()
            }, s * 1e3);
            this.timers.add(o)
        }
        return !0
    }
    stop() {
        for (const t of this.timers) this.clearTimer(t);
        this.timers.clear();
        try {
            this.synth?.cancel()
        } catch {}
    }
    dispose() {
        if (!this.disposed) {
            this.stop();
            try {
                this.synth?.removeEventListener?.("voiceschanged", this.refreshVoice)
            } catch {}
            this.disposed = !0
        }
    }
}
const ET = {
        panyue: "atk_panyue_swing",
        chijin: "atk_chijin_swing",
        xingli: "atk_xingli_charge",
        fengling: "atk_fengling_draw",
        yeque: "atk_yeque_swing"
    },
    AT = {
        panyue: "atk_panyue_hit",
        chijin: "atk_chijin_hit",
        yeque: "atk_yeque_hit"
    },
    RT = {
        xingli_basic: "atk_xingli_launch",
        fengling_basic: "atk_fengling_launch",
        xingli_s1: "xingli_s1_fly",
        fengling_s1: "fengling_s1_fly",
        yeque_s2: "yeque_s2_fly",
        minion_ranged: "minion_ranged_launch",
        minion_siege: "minion_siege_launch",
        tower_bolt: "tower_launch",
        core_bolt: "tower_launch",
        monster_spit: "monster_spit_launch"
    },
    CT = {
        xingli_basic: "atk_xingli_hit",
        fengling_basic: "atk_fengling_hit",
        xingli_s1: "xingli_s1_hit",
        fengling_s1: "fengling_s1_hit",
        yeque_s2: "yeque_s2_hit",
        minion_ranged: "minion_ranged_hit",
        minion_siege: "minion_siege_hit",
        tower_bolt: "tower_hit",
        core_bolt: "tower_hit",
        monster_spit: "monster_spit_hit"
    },
    LT = {
        telegraph: "area_telegraph",
        panyue_s2_aura: "area_panyue_aura",
        panyue_ult_fissure: "area_panyue_fissure",
        chijin_ult_spin: "area_chijin_spin",
        xingli_s2_well: "area_xingli_well",
        xingli_ult_storm: "area_xingli_storm",
        fengling_ult_rain: "area_fengling_rain"
    },
    hu = {
        mossback: 0,
        frost_golem: 1,
        ember_golem: 2,
        abyss_drake: 3,
        star_colossus: 4,
        glimwing: 5
    },
    ag = n => n === "star_colossus" ? 1 : 0,
    Zy = {
        victory: 100,
        defeat: 100,
        ace: 90,
        penta_kill: 85,
        quadra_kill: 80,
        legendary: 78,
        triple_kill: 75,
        unstoppable: 72,
        double_kill: 70,
        first_blood: 68,
        shutdown: 60,
        killing_spree: 58,
        epic_slain: 50,
        tower_destroyed: 45,
        epic_spawn: 40,
        match_start: 35,
        super_minions: 30,
        minions_spawn: 20
    },
    eM = new Set(["first_blood", "double_kill", "triple_kill", "quadra_kill", "penta_kill", "killing_spree", "unstoppable", "legendary", "shutdown", "ace"]),
    IT = new Set([...eM, "tower_destroyed", "epic_slain", "super_minions"]);

function PT(n, t, e) {
    if (!e.dir || e.radius === void 0) return !1;
    const s = n.x - e.pos.x,
        i = n.y - e.pos.y,
        a = Math.hypot(s, i);
    if (a > e.radius + t) return !1;
    if (a <= t) return !0;
    const o = (e.angle ?? Math.PI / 3) / 2 + Math.asin(Math.min(1, t / a));
    return (s * e.dir.x + i * e.dir.y) / a >= Math.cos(Math.min(Math.PI, o))
}
