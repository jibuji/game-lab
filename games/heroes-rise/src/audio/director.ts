// Game audio director DT (9062-9631): sim events -> sounds. unlock() on the
// first gesture creates the AudioContext (latencyHint interactive), the Ny
// mixer, the Ky music director and a 60 ms pump; the listener is the player
// hero; locate() does distance falloff pow 1.6 beyond 3 units, pan dx/13
// clamped * .85 and the distance lowpass 17k*0.13^((d-8)/18) beyond 8 units.
// handleEvents dispatches attack/damage/skillCast/fx/projectile/area/death/
// kill/level/gold/announce/gameOver onto recipes; update() computes mood
// (intensity from visible enemy heroes, tension from match time and core
// state) and drives the player beds (heartbeat, yeque refresh, recall loop).
// The announcer (TT) adds pitched stingers + en TTS with the Zy priorities.
import { monsters as rn } from "../data";
import { Ny, type VoiceHandle } from "./mixer";
import type { Recipe } from "./patch";
import { Ky } from "./generated/musicTracks";
import { TT, ET, AT, RT, CT, LT, hu, ag, Zy, eM, IT, PT } from "./generated/announcer";
import { r1 } from "./generated/recipes";

// String-keyed views over the generated lookup tables (hero/monster/visual
// keys arrive from sim events as plain strings).
const r1t = r1 as unknown as Record<string, Recipe>;
const ETt = ET as unknown as Record<string, string>;
const ATt = AT as unknown as Record<string, string>;
const RTt = RT as unknown as Record<string, string>;
const CTt = CT as unknown as Record<string, string>;
const LTt = LT as unknown as Record<string, string>;
const hut = hu as unknown as Record<string, number>;
const Zyt = Zy as unknown as Record<string, number>;

// Gesture list (Qy 9632) + silent catch helper (uu 9634).
const Qy = ["pointerdown", "touchend", "keydown"];
function uu(): void {}

// Sight radii (bundle 305-313, `ui`): the posSeen fallback heuristic uses the
// per-kind vision radii of team-0 units.
const ui = { hero: 13, minion: 9, monster: 0, tower: 11, core: 13 };

type Ev = { type: string } & Record<string, any>;

interface UnitLike {
  id: number;
  kind: string;
  team: number;
  alive: boolean;
  pos: { x: number; y: number };
  visible: boolean[];
  radius: number;
  hp: number;
  invulnerable: boolean;
  lastHitTime: number;
  stats: { maxHp: number };
  buffs: { id: string; timeLeft: number }[];
  heroId?: string;
  minionType?: string;
  monsterType?: string;
  inCombat?: boolean;
}

export type AudioState = StateLike;

interface StateLike {
  time: number;
  over: boolean;
  config: { seed: number; playerHero: string };
  playerId: number;
  units: UnitLike[];
  heroes: UnitLike[];
  areas: { id: number; team: number; pos: { x: number; y: number } }[];
}

export interface Volumes {
  master: number;
  sfx: number;
  music: number;
}

export class DT {
  ctx: AudioContext | null = null;
  mixer: Ny | null = null;
  music: Ky | null = null;
  vols: Volumes = { master: 0.8, sfx: 0.9, music: 0.5 };
  wantTrack = "none";
  hidden = false;
  disposed = false;
  voice = new TT();
  timer = 0;
  lastTime = -1;
  lastSeed = -1;
  lastHero = "";
  units = new Map<number, UnitLike>();
  unitsOld = new Map<number, UnitLike>();
  refreshCount = 0;
  cores: UnitLike[] = [];
  projOwner = new Map<number, number>();
  hitProj = new Set<number>();
  towerHits = new Set<number>();
  areaVoices = new Map<number, { h: VoiceHandle; key: string; gain: number }>();
  breathVoice: { h: VoiceHandle; unitId: number } | null = null;
  strums = new Map<number, { i: number; t: number }>();
  shadowLeft = 0;
  sight: number[] = [];
  sightReady = false;
  lx = 0;
  ly = 0;
  spGain = 1;
  spPan = 0;
  spLp = 0;
  annFreeAt = 0;
  heat = 0;
  intensity = 0;
  tension = 0;
  ovI: number | null = null;
  ovT: number | null = null;
  toneDead = false;
  hbTimer = 0;
  recallVoice: VoiceHandle | null = null;
  frame = 0;
  debug = {
    play: (key: string, opts?: Record<string, unknown>): VoiceHandle | null =>
      this.mixer?.play(key, opts as never) ?? null,
    stats: (): Record<string, unknown> => ({
      state: this.ctx?.state ?? "none",
      time: this.ctx?.currentTime ?? 0,
      voices: this.mixer?.voiceCount ?? 0,
      notes: this.mixer?.noteCount ?? 0,
      played: this.mixer?.stats.played ?? 0,
      throttled: this.mixer?.stats.throttled ?? 0,
      capped: this.mixer?.stats.capped ?? 0,
      stolen: this.mixer?.stats.stolen ?? 0,
      peakVoices: this.mixer?.stats.peakVoices ?? 0,
      intensity: this.ovI ?? this.intensity,
      tension: this.ovT ?? this.tension,
      track: this.music?.track ?? this.wantTrack,
    }),
    override: (i: number | null, t: number | null): void => {
      this.ovI = i;
      this.ovT = t;
    },
  };

  constructor() {
    if (typeof document < "u") document.addEventListener("visibilitychange", this.onVisibility);
    if (typeof window < "u") for (const t of Qy) window.addEventListener(t, this.onGesture, { capture: true, passive: true });
  }

  unlock(): void {
    if (this.disposed || typeof window > "u") return;
    if (!this.ctx) {
      const w = window as unknown as { AudioContext?: typeof AudioContext; webkitAudioContext?: typeof AudioContext };
      const AC = w.AudioContext ?? w.webkitAudioContext;
      if (!AC) return;
      try {
        this.ctx = new AC({ latencyHint: "interactive" });
      } catch {
        try {
          this.ctx = new AC();
        } catch {
          return;
        }
      }
      this.mixer = new Ny(this.ctx);
      this.mixer.kit.reseed(Date.now());
      this.music = new Ky(this.mixer);
      this.mixer.setVolumes(this.vols.master, this.vols.sfx, this.vols.music);
      if (this.wantTrack !== "none") this.music.setTrack(this.wantTrack);
      this.timer = window.setInterval(this.pump, 60);
    }
    if (this.ctx.state !== "running" && !this.hidden) this.ctx.resume().catch(uu);
  }

  pump = (): void => {
    if (!this.mixer || !this.music || this.ctx?.state !== "running") return;
    this.mixer.sweep();
    this.music.tick();
  };

  onGesture = (): void => {
    if (!this.ctx || this.ctx.state !== "running") this.unlock();
  };

  get live(): boolean {
    return this.mixer !== null && !this.hidden && (this.ctx === null || this.ctx.state === "running");
  }

  removeGestureListeners(): void {
    if (typeof window > "u") return;
    for (const t of Qy) window.removeEventListener(t, this.onGesture, { capture: true });
  }

  onVisibility = (): void => {
    this.hidden = document.hidden;
    if (this.hidden) this.voice.stop();
    const ctx = this.ctx;
    const mixer = this.mixer;
    if (!ctx || !mixer) return;
    if (this.hidden) {
      mixer.fadeMaster(0, 0.015);
      window.setTimeout(() => {
        if (this.hidden && ctx.state === "running") ctx.suspend().catch(uu);
      }, 90);
    } else ctx.resume().then(() => mixer.fadeMaster(this.vols.master, 0.08)).catch(uu);
  };

  setVolumes(v: Volumes): void {
    this.vols = { master: v.master, sfx: v.sfx, music: v.music };
    this.voice.setVolume(v.master * v.sfx);
    if (this.mixer && !this.hidden) this.mixer.setVolumes(v.master, v.sfx, v.music);
    else if (this.mixer) this.mixer.setVolumes(0, v.sfx, v.music);
  }

  setMusic(t: string): void {
    this.wantTrack = t;
    if (t !== "battle") this.leaveBattle();
    this.music?.setTrack(t);
  }

  leaveBattle(): void {
    if (this.toneDead) {
      this.toneDead = false;
      this.mixer?.setMusicTone(2e4);
    }
    this.areaVoices.forEach((v) => v.h.stop(0.2));
    this.areaVoices.clear();
    this.breathVoice?.h.stop(0.2);
    this.breathVoice = null;
    this.recallVoice?.stop(0.1);
    this.recallVoice = null;
    this.hbTimer = 0;
    this.heat = 0;
    this.shadowLeft = 0;
  }

  // attachOffline: headless/preview path — fixed clock, no scheduling
  // surprises (no gesture unlock, no pump interval needed).
  attachOffline(ctx: BaseAudioContext, clock: () => number): Ny {
    this.mixer = new Ny(ctx, { clock });
    this.music = new Ky(this.mixer);
    this.mixer.setVolumes(this.vols.master, this.vols.sfx, this.vols.music);
    if (this.wantTrack !== "none") this.music.setTrack(this.wantTrack);
    return this.mixer;
  }

  ui(t: string): void {
    if (this.live) this.mixer?.play(`ui_${t}`);
  }

  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    if (typeof document < "u") document.removeEventListener("visibilitychange", this.onVisibility);
    this.removeGestureListeners();
    if (this.timer) window.clearInterval(this.timer);
    this.voice.dispose();
    this.music?.dispose();
    this.mixer?.dispose();
    if (this.ctx && this.ctx.state !== "closed") this.ctx.close().catch(uu);
    this.music = null;
    this.mixer = null;
    this.ctx = null;
    this.resetMatch();
  }

  resetMatch(): void {
    this.units.clear();
    this.unitsOld.clear();
    this.cores.length = 0;
    this.projOwner.clear();
    this.areaVoices.forEach((v) => v.h.stop(0.2));
    this.areaVoices.clear();
    this.breathVoice?.h.stop(0.2);
    this.breathVoice = null;
    this.strums.clear();
    this.shadowLeft = 0;
    this.recallVoice?.stop(0.1);
    this.recallVoice = null;
    this.heat = 0;
    this.annFreeAt = 0;
    this.hbTimer = 0;
  }

  refreshUnits(t: StateLike): void {
    const config = t.config;
    if (t.time + 1 < this.lastTime || config.seed !== this.lastSeed || config.playerHero !== this.lastHero) {
      this.resetMatch();
      this.lastSeed = config.seed;
      this.lastHero = config.playerHero;
    }
    this.lastTime = t.time;
    if (++this.refreshCount > 900) {
      this.refreshCount = 0;
      this.unitsOld = this.units;
      this.units = new Map();
    }
    this.cores.length = 0;
    for (const u of t.units) {
      this.units.set(u.id, u);
      if (u.kind === "core") this.cores.push(u);
    }
  }

  unit(id: number): UnitLike | undefined {
    return this.units.get(id) ?? this.unitsOld.get(id);
  }

  player(t: StateLike): UnitLike | undefined {
    const p = this.unit(t.playerId);
    return p && p.kind === "hero" ? p : undefined;
  }

  seen(t: UnitLike): boolean {
    return t.team === 0 || t.visible[0];
  }

  posSeen(t: StateLike, e: { x: number; y: number }): boolean {
    const s = this.sight;
    if (!this.sightReady) {
      s.length = 0;
      for (const u of t.units) {
        if (u.team !== 0 || !u.alive) continue;
        const r = u.kind === "hero" ? ui.hero : u.kind === "minion" ? ui.minion : u.kind === "tower" ? ui.tower : ui.core;
        s.push(u.pos.x, u.pos.y, r * r);
      }
      this.sightReady = true;
    }
    for (let i = 0; i < s.length; i += 3) {
      const dx = e.x - s[i];
      const dy = e.y - s[i + 1];
      if (dx * dx + dy * dy <= s[i + 2]) return true;
    }
    return false;
  }

  locate(t: { x: number; y: number }, e: number, s: number): boolean {
    const dx = t.x - this.lx;
    const dy = t.y - this.ly;
    const d = Math.hypot(dx, dy);
    if (d > e && s <= 0) return false;
    const near = 3;
    const fall = d <= near ? 1 : Math.max(0, 1 - (d - near) / (e - near));
    this.spGain = Math.max(s, Math.pow(fall, 1.6));
    this.spPan = Math.max(-1, Math.min(1, dx / 13)) * 0.85;
    this.spLp = d > 8 ? 17e3 * Math.pow(0.13, Math.min(1, (d - 8) / 18)) : 0;
    return this.spGain > 0.004;
  }

  at(key: string, pos: { x: number; y: number }, gain: number, i?: { pitch?: number; v?: number; dur?: number; prio?: number; floor?: number }): VoiceHandle | null {
    const mixer = this.mixer;
    if (!mixer || !this.locate(pos, r1t[key].range, i?.floor ?? 0)) return null;
    return mixer.play(key, {
      gain: gain * this.spGain,
      pan: this.spPan,
      lp: this.spLp,
      pitch: i?.pitch,
      v: i?.v,
      dur: i?.dur,
      prio: i?.prio,
    });
  }

  handleEvents(t: Ev[], e: StateLike): void {
    const mixer = this.mixer;
    if (!mixer || !this.live || t.length === 0) return;
    this.refreshUnits(e);
    this.sightReady = false;
    const pid = e.playerId;
    const me = this.player(e);
    if (me) {
      this.lx = me.pos.x;
      this.ly = me.pos.y;
    }
    let killQueued = false;
    let goldTick = false;
    this.hitProj.clear();
    this.towerHits.clear();
    for (const c of t)
      if (c.type === "announce") {
        if (eM.has(c.key)) killQueued = true;
      } else if (c.type === "gold") {
        if (c.unitId === pid && c.reason !== "passive") goldTick = true;
      } else if (c.type === "projectileHit") {
        this.hitProj.add(c.id);
        if (c.visual === "tower_bolt" || c.visual === "core_bolt") this.towerHits.add(c.targetId);
      }
    let queued: { key: string; team: number }[] | null = null;
    for (const c of t)
      switch (c.type) {
        case "attack": {
          const u = this.unit(c.unitId);
          if (!u || !this.seen(u)) break;
          const mine = c.unitId === pid;
          const hitMe = c.targetId === pid;
          if (u.kind === "hero") this.at(ETt[u.heroId!], u.pos, mine ? 1 : 0.6, { prio: mine ? 2 : 1 });
          else if (u.kind === "minion") {
            if (u.minionType === "melee" || u.minionType === "super")
              this.at("minion_swing", u.pos, hitMe ? 0.8 : 0.45, { pitch: u.minionType === "super" ? 0.7 : 1 });
          } else if (u.kind === "tower" || u.kind === "core")
            this.at("tower_charge", u.pos, hitMe ? 1 : 0.6, { pitch: u.kind === "core" ? 0.8 : 1, prio: hitMe ? 2 : 1 });
          else if (rn[u.monsterType!].projectileSpeed === 0) this.at("monster_swing", u.pos, 0.7, { v: hut[u.monsterType!] });
          break;
        }
        case "damage": {
          const hurtMe = c.targetId === pid;
          const mine = c.sourceId === pid;
          const src = this.unit(c.sourceId);
          const tgt = this.unit(c.targetId);
          const srcHidden = tgt !== undefined && !hurtMe && !this.seen(tgt);
          if (hurtMe || (mine && !srcHidden)) this.noteCombat(hurtMe ? src : tgt);
          if (hurtMe && me && c.amount > 0) {
            const frac = c.amount / Math.max(1, me.stats.maxHp);
            if (frac >= 0.1) mixer.play("player_hurt_heavy", { gain: Math.min(1, 0.7 + frac * 1.5) });
            else if (frac >= 0.008)
              mixer.play("player_hurt", { gain: Math.min(1, 0.55 + frac * 4), v: Math.min(1, frac * 10) });
          }
          if (c.skill) {
            if (mine && tgt && tgt.kind === "hero" && !srcHidden) mixer.play("skill_hit");
            break;
          }
          if (!src || srcHidden || (!hurtMe && !mine && !tgt && !this.posSeen(e, c.pos))) break;
          const tgtHero = tgt !== undefined && tgt.kind === "hero";
          if (src.kind === "hero") {
            const hit = ATt[src.heroId!];
            if (hit && c.dtype === "physical")
              this.at(hit, c.pos, mine ? 1 : hurtMe ? 0.9 : 0.6, { prio: mine || hurtMe ? 2 : 1 });
          } else if (src.kind === "minion") {
            if (src.minionType === "melee") this.at("minion_melee_hit", c.pos, hurtMe ? 0.75 : tgtHero ? 0.5 : 0.3);
            else if (src.minionType === "super") this.at("super_hit", c.pos, hurtMe ? 0.85 : tgtHero ? 0.6 : 0.4);
          } else if (src.kind === "monster" && rn[src.monsterType!].projectileSpeed === 0) {
            if (rn[src.monsterType!].epic)
              this.at("epic_hit", c.pos, hurtMe ? 1 : 0.8, { v: ag(src.monsterType!) });
            else this.at("monster_hit", c.pos, hurtMe ? 0.9 : 0.65, { v: hut[src.monsterType!] });
          }
          break;
        }
        case "heal":
          if (c.targetId === pid && me && c.amount >= me.stats.maxHp * 0.04) mixer.play("fx_heal", { gain: 0.8 });
          break;
        case "skillCast": {
          const mine = c.unitId === pid;
          const u = this.unit(c.unitId);
          if (!mine && !(u ? this.seen(u) : this.posSeen(e, c.pos))) break;
          const key =
            c.slot === "recall" || c.slot === "heal" || c.slot === "flash" ? `cast_${c.slot}` : `cast_${c.heroId}_${c.slot}`;
          this.at(key, c.pos, mine ? 1 : 0.7, { prio: mine ? 3 : 2 });
          break;
        }
        case "fx":
          this.onFx(c, e, pid, me, goldTick);
          break;
        case "projectileSpawn": {
          if (this.projOwner.size > 600) this.projOwner.clear();
          this.projOwner.set(c.id, c.ownerId);
          const mine = c.ownerId === pid;
          const u = this.unit(c.ownerId);
          if (!mine && !(u ? this.seen(u) : this.posSeen(e, c.pos))) break;
          const hero = u !== undefined && u.kind === "hero";
          const gain = mine ? 1 : hero ? 0.65 : c.visual === "tower_bolt" || c.visual === "core_bolt" ? 0.7 : c.visual === "minion_siege" ? 0.5 : 0.38;
          const v = c.visual === "xingli_basic" ? this.strum(c.ownerId, e.time) : undefined;
          this.at(RTt[c.visual], c.pos, gain, { pitch: c.visual === "core_bolt" ? 0.8 : 1, prio: mine ? 2 : undefined, v });
          break;
        }
        case "projectileHit": {
          const hitMe = c.targetId === pid;
          const mine = this.projOwner.get(c.id) === pid;
          const tgt = this.unit(c.targetId);
          if (!hitMe && (tgt ? !this.seen(tgt) : !mine && !this.posSeen(e, c.pos))) break;
          const tower = c.visual === "tower_bolt" || c.visual === "core_bolt";
          const key = tower && hitMe ? "tower_hit_player" : CTt[c.visual];
          const splash = c.visual === "minion_ranged" || c.visual === "minion_siege" || c.visual === "monster_spit";
          const tgtHero = tgt !== undefined && tgt.kind === "hero";
          const gain = hitMe || mine ? 1 : splash ? (tgtHero ? 0.5 : 0.32) : tower ? 0.65 : 0.6;
          const v = c.visual === "fengling_s1" && tgtHero ? 1 : 0;
          this.at(key, c.pos, gain, { pitch: c.visual === "core_bolt" ? 0.8 : 1, prio: hitMe || mine ? 2 : undefined, v });
          break;
        }
        case "projectileEnd": {
          this.projOwner.delete(c.id);
          if (
            (c.visual === "xingli_s1" || c.visual === "fengling_s1" || c.visual === "yeque_s2") &&
            !this.hitProj.has(c.id) &&
            this.posSeen(e, c.pos)
          )
            this.at("proj_fizzle", c.pos, 0.7, { v: c.visual === "yeque_s2" ? 1 : 0 });
          break;
        }
        case "areaSpawn": {
          let key: string | undefined = LTt[c.visual];
          if (!key) break;
          let team = 2;
          for (const a of e.areas)
            if (a.id === c.id) {
              team = a.team;
              break;
            }
          const telegraph = c.visual === "telegraph";
          if (telegraph && team !== 0) key = "area_telegraph_enemy";
          if (!telegraph && team !== 0 && !this.posSeen(e, c.pos)) break;
          const gain = team === 0 ? 0.9 : 1;
          const h = this.at(key, c.pos, gain, { dur: c.duration });
          if (h && c.duration > 0.8) this.areaVoices.set(c.id, { h, key, gain });
          break;
        }
        case "areaEnd": {
          const v = this.areaVoices.get(c.id);
          if (v) {
            v.h.stop(0.25);
            this.areaVoices.delete(c.id);
          }
          break;
        }
        case "death": {
          if (c.kind === "hero") {
            if (c.unitId === pid) {
              mixer.play("death_player");
              this.recallVoice?.stop(0.1);
              this.recallVoice = null;
            } else if (c.team === 0) this.at("death_hero_ally", c.pos, 0.9);
            else if (c.killerId === pid || this.posSeen(e, c.pos))
              this.at("death_hero_enemy", c.pos, c.killerId === pid ? 1 : 0.8, { prio: c.killerId === pid ? 3 : 2 });
          } else if (c.kind === "minion") {
            if (c.killerId !== pid && !this.posSeen(e, c.pos)) break;
            const u = this.unit(c.unitId);
            const big = u !== undefined && u.kind === "minion" && (u.minionType === "siege" || u.minionType === "super");
            this.at(big ? "death_minion_big" : "death_minion", c.pos, c.killerId === pid ? 0.9 : 0.45);
          } else if (c.kind === "monster") {
            const u = this.unit(c.unitId);
            if (u && u.kind === "monster" && !rn[u.monsterType!].epic)
              this.at("death_monster", c.pos, 0.8, { v: hut[u.monsterType!] });
            if (this.breathVoice && this.breathVoice.unitId === c.unitId) {
              this.breathVoice.h.stop(0.15);
              this.breathVoice = null;
            }
          }
          break;
        }
        case "heroKill": {
          if (killQueued) break;
          if (c.killerId === pid) mixer.play("kill_player");
          else if (c.victimId !== pid) {
            const victim = this.unit(c.victimId);
            const killer = this.unit(c.killerId);
            const ally = victim ? victim.team === 1 : killer !== undefined && killer.team === 0;
            mixer.play(ally ? "kill_ally" : "kill_enemy");
          }
          break;
        }
        case "levelUp":
          if (c.unitId === pid) mixer.play("levelup_player");
          break;
        case "respawn":
          if (c.unitId === pid) mixer.play("respawn_player");
          break;
        case "gold": {
          if (c.unitId !== pid) break;
          if (c.reason === "lasthit" || c.reason === "monster") mixer.play("coin", { v: Math.min(1, c.amount / 120) });
          else if (c.reason === "kill") mixer.play("coin_big");
          else if (c.reason === "assist" || c.reason === "tower") mixer.play("coin_big", { gain: 0.7 });
          break;
        }
        case "itemBought":
          if (c.unitId === pid) mixer.play("buy", c.auto ? { gain: 0.6 } : undefined);
          break;
        case "monsterSpawn":
          if (rn[c.monsterType].epic) this.at("epic_roar", c.pos, 1, { v: ag(c.monsterType), floor: 0.3 });
          else if (this.posSeen(e, c.pos)) this.at("monster_spawn", c.pos, 0.8, { v: hut[c.monsterType] });
          break;
        case "epicSlain":
          this.at("epic_fall", c.pos, 1, { v: ag(c.monsterType), floor: 0.3 });
          break;
        case "announce":
          (queued ??= []).push({ key: c.key, team: c.team });
          break;
        case "reject":
          if (c.unitId === pid) mixer.play("reject");
          break;
        case "gameOver": {
          this.recallVoice?.stop(0.1);
          this.recallVoice = null;
          if (this.music?.track === "battle") this.setMusic(c.winner === 0 ? "victory" : "defeat");
          break;
        }
      }
    if (queued) this.playAnnounces(queued);
  }

  onFx(t: Ev, e: StateLike, s: number, i: UnitLike | undefined, a: boolean): void {
    const key = `fx_${t.key}`;
    const mine = t.unitId === s || t.targetId === s;
    switch (t.key) {
      case "level_up":
      case "respawn":
        if (t.unitId === s || (t.unitId === undefined && i && Math.hypot(t.pos.x - i.pos.x, t.pos.y - i.pos.y) < 1)) return;
        break;
      case "gold_gain":
        if (t.unitId === s || (t.unitId === undefined && a)) return;
        break;
      case "hit_tower":
        if (t.targetId !== undefined && this.towerHits.has(t.targetId)) return;
        break;
      case "hit_physical":
      case "hit_magic":
        if (t.unitId === undefined && t.targetId !== s) return;
        break;
      case "tower_destroyed":
      case "core_destroyed":
        this.at(key, t.pos, 1, { floor: t.key === "core_destroyed" ? 0.6 : 0 });
        return;
      case "drake_breath_warn":
      case "drake_breath":
        this.onBreath(t, e, s, i);
        return;
    }
    if (!mine && t.team !== 0) {
      const u = t.unitId !== undefined ? this.unit(t.unitId) : undefined;
      if (!(u ? this.seen(u) : this.posSeen(e, t.pos))) return;
    }
    if (t.targetId !== undefined && t.targetId !== s) {
      const u = this.unit(t.targetId);
      if (u && !this.seen(u)) return;
    }
    const hitish = t.key === "hit_physical" || t.key === "hit_magic" || t.key === "hit_tower";
    const gain = hitish ? (mine ? 0.8 : 0.45) : mine ? 1 : 0.75;
    this.at(key, t.pos, gain, { prio: mine && !hitish ? 3 : undefined });
  }

  onBreath(t: Ev, e: StateLike, s: number, i: UnitLike | undefined): void {
    const u = t.unitId !== undefined ? this.unit(t.unitId) : undefined;
    if (!(u ? this.seen(u) : this.posSeen(e, t.pos))) return;
    const warn = t.key === "drake_breath_warn";
    const inCone = t.targetId === s || (i !== undefined && i.alive && PT(i.pos, i.radius, t));
    this.breathVoice?.h.stop(0.08);
    const dur = Math.min(1.6, Math.max(0.3, t.value ?? (warn ? 0.9 : 0.8)));
    const h = this.at(`fx_${t.key}`, t.pos, inCone ? 1 : 0.7, { dur, prio: inCone ? 3 : 2 });
    this.breathVoice = h && t.unitId !== undefined ? { h, unitId: t.unitId } : null;
  }

  strum(t: number, e: number): number {
    const s = this.strums.get(t);
    if (!s || e - s.t > 3 || e < s.t) {
      this.strums.set(t, { i: 0, t: e });
      return 0;
    }
    s.i++;
    s.t = e;
    return s.i;
  }

  playAnnounces(t: { key: string; team: number }[]): void {
    const mixer = this.mixer;
    if (!mixer) return;
    t.sort((a, b) => Zyt[b.key] - Zyt[a.key]);
    const at = mixer.now();
    let wait = Math.max(0, this.annFreeAt - at);
    let said = false;
    for (let i = 0; i < t.length && i < 2 && !(wait > 2.4); i++) {
      const a = t[i];
      const key = `ann_${a.key}`;
      const enemy = a.team === 1 && IT.has(a.key);
      if (!mixer.play(key, { v: enemy ? 1 : 0, when: wait })) continue;
      if (!said) said = this.voice.say(a.key, enemy, wait + 0.12);
      const len = r1t[key].len * 0.75;
      if (a.key !== "victory" && a.key !== "defeat") mixer.duck(0.5, wait + len);
      wait += len;
      this.annFreeAt = at + wait;
    }
  }

  noteCombat(t: UnitLike | undefined): void {
    if (!t) return;
    const big = t.kind === "hero" || t.kind === "tower" || t.kind === "core" || (t.kind === "monster" && rn[t.monsterType!].epic);
    this.heat = Math.max(this.heat, big ? 1 : 0.3);
  }

  update(t: StateLike | null, dt: number): void {
    const mixer = this.mixer;
    const music = this.music;
    if (!mixer || !music || !this.live) return;
    mixer.sweep();
    const step = Math.min(0.25, Math.max(0, dt));
    let targetI = 0;
    let targetT = 0;
    let dead = false;
    if (t && !t.over) {
      this.refreshUnits(t);
      const me = this.player(t);
      if (me)
        if ((this.lx = me.pos.x), (this.ly = me.pos.y), me.alive) {
          let near = 0;
          // Visible enemy heroes within 14 units (count gates on team 1).
          for (const h of t.heroes)
            if (h.team === 1 && h.alive && h.visible[0] && Math.hypot(h.pos.x - me.pos.x, h.pos.y - me.pos.y) < 14) near++;
          if (near > 0) targetI = Math.min(1, 0.55 + 0.15 * near);
          if (me.inCombat) targetI = Math.max(targetI, 0.85);
          if (t.time - me.lastHitTime < 2.5) targetI = Math.max(targetI, 0.45);
          targetI = Math.max(targetI, this.heat);
          this.tickPlayerBeds(mixer, me, step);
        } else {
          dead = true;
          targetI = 0.1;
        }
      targetT = Math.max(0, Math.min(0.5, (t.time - 420) / 400));
      for (const core of this.cores) {
        if (!core.alive) continue;
        if (!core.invulnerable) targetT = Math.max(targetT, 0.65);
        const hpFrac = core.hp / Math.max(1, core.stats.maxHp);
        if (hpFrac < 0.6) targetT = Math.max(targetT, 0.65 + ((0.6 - hpFrac) / 0.6) * 0.35);
      }
      if ((++this.frame & 3) === 0) this.trackAreas(t);
    }
    this.heat *= Math.exp(-step / 3);
    const iTau = targetI > this.intensity ? 0.7 : 4;
    this.intensity += (targetI - this.intensity) * (1 - Math.exp(-step / iTau));
    this.tension += (targetT - this.tension) * (1 - Math.exp(-step / 3));
    music.setMood(this.ovI ?? this.intensity, this.ovT ?? this.tension);
    if (dead !== this.toneDead) {
      this.toneDead = dead;
      mixer.setMusicTone(dead ? 700 : 2e4);
    }
    music.tick();
  }

  tickPlayerBeds(mixer: Ny, me: UnitLike, dt: number): void {
    const hpFrac = me.hp / Math.max(1, me.stats.maxHp);
    if (hpFrac < 0.25 && me.hp > 0) {
      this.hbTimer -= dt;
      if (this.hbTimer <= 0) {
        const r = 1 - hpFrac / 0.25;
        mixer.play("heartbeat", { gain: 0.6 + 0.4 * r });
        this.hbTimer = 0.95 - 0.25 * r;
      }
    } else this.hbTimer = 0;
    let recall = 0;
    let shadow = 0;
    for (const b of me.buffs) {
      if (b.id === "recall") recall = b.timeLeft;
      else if (b.id === "yeque_shadow") shadow = b.timeLeft;
    }
    if (shadow > this.shadowLeft + 0.2) mixer.play("yeque_refresh");
    this.shadowLeft = shadow;
    if (recall > 0.3 && !this.recallVoice) this.recallVoice = mixer.play("recall_channel", { dur: Math.max(1, recall) });
    else if (recall <= 0 && this.recallVoice) {
      this.recallVoice.stop(0.12);
      this.recallVoice = null;
    }
  }

  trackAreas(t: StateLike): void {
    if (this.areaVoices.size === 0) return;
    this.areaVoices.forEach((v, id) => {
      let found = false;
      for (const a of t.areas)
        if (a.id === id) {
          found = true;
          if (this.locate(a.pos, r1t[v.key].range + 4, 0)) v.h.set(v.gain * this.spGain, this.spPan);
          else v.h.set(0, 0);
          break;
        }
      if (!found) {
        v.h.stop(0.25);
        this.areaVoices.delete(id);
      }
    });
  }
}

// zT (9636): director factory.
export function zT(): DT {
  return new DT();
}
