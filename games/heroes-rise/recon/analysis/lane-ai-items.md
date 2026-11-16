# Starfall (星陨战纪) — Bot AI, Items, Difficulty, Player Input

Source: `main.pretty.js` (77826 lines, minified identifiers). All line refs below are from that file.
Hero ids: panyue=樊哙(tank), chijin=程咬金(fighter), xingli=王昭君(mage), fengling=李广(marksman), yeque=荆轲(assassin).

## Overview

- One bot stack per team: a **team coach** (`yV`, L70816) assigns macro tasks; one **hero bot** (`TV`, L71251) per hero runs micro decisions on a think timer and issues the SAME command set the player sends (`move`, `moveTo`, `stop`, `attack`, `cast`, `buy`, `sell`, `autoBuy` — dispatcher `Aj` L75163).
- Bots do NOT get god view. Each hero gets a **view object** (`jV`, L72475) that filters the sim through fog of war (`visible[team]`), hides enemies not visible, exposes `lastSeen` ghost positions, and refuses targets it cannot perceive. Difficulty profiles come from `zk` (L69735); the "coach mirror" skill metadata `Oa` (L69296) is a data mirror of the hero skill table in AI-consumable semantics.
- Difficulty is per-team mapped by `WG(difficulty, team)` (L69830): `"easy"` → enemy team(1) gets `novice`, player team(0) gets `easy`; `"normal"`/`"hard"` → enemy team gets that level, player team gets `normal` (allies stay normal).
- Items: flat 17-item shop table `ln` (L60212), 6-slot inventory, one boots slot upgrade rule, sell = 60% refund (`Yh = .6`, L60483), autobuy follows per-hero build arrays in hero table `Se`.

## Bot architecture

### Wiring (sim construction, L76635)
```js
for (const c of this.heroes)
  this.views.set(c.id, new jV(this, c, WG(t.difficulty, c.team), l.fork())),
  !e.noBots && (!c.isPlayer || t.autoPlay) && this.setBotControl(c.id, !0);
```
- `jV(view)` gets the difficulty STRING (profile key) and its own rng fork (seeded `seed ^ 1540483477`).
- `setBotControl` (L76725) sets `hero.h.controller = (opts.botFactory ?? RV)(view)`; `RV` → `new TV(view)` (L71922). First think is staggered: `nextThink = max(.5,time) + index % 5 * .04`.
- `runBots` (L76736): each step, for each hero with a controller, if `time >= nextThink` → `nextThink = time + (controller.interval ?? .2)` and `controller.think(view)`. So the per-hero decision cadence is `prof.think` seconds (0.4 novice → 0.1 hard); default fallback `.2` (`_q`, L76528). Bots alternate direction each tick (`o` flag) for fairness.
- `noBots` opt and `autoPlay` (spectate/demo: even the player hero gets a bot) come from match config `{seed, playerHero, difficulty, autoPlay, autoBuy}` (L77103).
- Sim `command(unitId, cmd)` (L76683) only accepts hero units; commands run through the exact same validation as player commands.

### View layer `jV` (L72475) — what a bot "knows"
- `enemies()` returns only enemies with `visible[team] && !invulnerable && !untargetable`. Structures/monsters always visible.
- `scoreboard()` returns ALL heroes raw (pos/alive/hp/mana/level/cooldowns readable) — note: hp/mana/level are NOT fogged; only position visibility is.
- `lastSeen(id)` → per-team 10-slot `lastSeen` array (L66618: pos+time), written by visibility code.
- `hostileAreas()/hostileCones()/hostileProjectiles()` are filtered by `perceivesPoint` (ally vision radius `VV`).
- `skillReady(slot)` mirrors the sim's cast validation (level, cd, mana, stun/silence/root, per-skill `canCast`).
- `safePath(target)` (L72587) = nav path with avoidance zones cut around enemy structure attack ranges and enemy fountain; used by `TV.travel` (L71366) with re-path every 4 s or when goal moves >5.
- `command()` sends sim commands — bots never touch sim internals directly.

### Action executor `VG` (L69607)
- One action per think: `begin(view)` then `moveTo/moveDir/attack/castAt/castDir/castTarget/castSelf/halt`. `moveTo` respects attack windup, has stuck detection (same goal for 1.4 s + <0.35 movement twice → random 3-unit nudge to `nearestWalkable`).
- `forget()` clears goal.

### Team coach `yV` (L70816, cached per state+team via `vV` L71199)
- Update cadence `se.teamTick = .8` s (L69920). Fields: `phase ("lane"|"mid"|"late")`, per-lane state (front progress via lane polylines `tV`/`rf` L70075-70110, minion counts, tower tiers, threat), `pushLane`, `squadLane`, `epicCamp`, `focusId`.
- `observe()` (L70874): reads enemy hero `anim` names and maps them to skill slots via `pV` (L70786, e.g. panyue `dash→s1, leap→ult`) to track enemy cast times → `enemyReady(hero, slot, now)` (L70892) predicts enemy skill readiness using cooldown table × (1 − assumed CDR 0.1 (`xV`, L70815)). This is the bot's "does the enemy have their skill up" sensor.
- `refreshLanes` (L70913): front positions, threat accumulation (`threatHeroes*2 + min(threatMinions,6)*.35 + recent-struct-hit`), mass detection (`foeHeroes>=3` → massLane held `massMemory=25` s).
- `refreshPhase` (L70980): `lane→mid` at `laneEnd=270` s (or 70% of that after first tower); `mid→late` at `lateStart=570` s or 5 towers at 80%. `turtle` = aliveAllies <= aliveFoes−2 (play defensive).
- `choosePushLane` (L70990): score = towers-left*1.2 + (1−foeStruct hp%)*1.2, +0.6 mid bonus, front-progress, at-foe-struct bonus, inertia (+1.2 same lane), mass bonus (+3).
- `refreshSquad` (L71045): mid-phase group of jungle+mid to top/bot for `squadTime=50` s, rest `squadRest=35` s scaled by teamwork.
- `refreshEpic` (L71006): drake needs `drakeHeroes=2` nearby avg level `drakeLevel=5`; colossus `colossusHeroes=3` / level 8; requires non-turtle, time>=140, counts bots within 48 / players within 14 (it counts the player only if physically near); retries every 4 s, aborts after 50 s or 12 s cooldown on fail; contested logic uses enemy-nearby count and alive delta.
- `assign` (L71071): per-hero task from their `lane` (hero table field): jungle role → `jungle` task; late/outnumbered → `push` on pushLane; squad for jungle+mid in mid phase; else `lane`. Turtle → pushers become `defend` on the highest-threat lane; threat-based defense assignment with `defendHold=6` s; epic task = nearest healthy bots, `jungle` prioritized (−100 sort bias), abort if too few.

### Hero bot `TV` (L71251) — decision pipeline
`think()` (L71346), every `prof.think` seconds, in strict order:
1. `act.begin`, refresh cached senses (`sense`, L71401: foes within `senseRadius=15` after `reaction` delay, minions within 13, poker detection via `targetId === me.id`, structures within 22, dmgRate EMA, danger = weighted incoming threat/hp via `YG` + `enemyReady`).
2. `idle()` (L71573): novice/easy bots sometimes halt (`idleRate` chance, 0.7–2.5 s) unless in danger.
3. `dodge()` (L71582): move out of hostile telegraph areas (age >= reaction), cones (`JG` escape direction), linear projectiles; per-projectile dodge is a cached dice roll (`willDodge` = `prof.dodge` chance). Hard bots (dodge>=0.9) sidestep incoming zones.
4. `survive()` (L71634): leave enemy fountain (1.2), leave tower when tankless (L71648), flee state machine — flee triggers: `hpR < style.fleeHp` (+threat), `adv < advFlee(0.62)`, focused by hero & adv<advPressed(0.85), danger>=1. Escape skill use via `a6` (L70446, per-hero: shields/dashes/leap-ult as gap closers OUT). Flash-to-escape when hp very low and foe within 6.5 (`flee`, L71691). Counter-attack override: if flee target is killable and adv>=0.55 → `forceFightId`.
5. `finish()` (L71795): execute enemies below 30% hp via `sV` (L70342) per-hero kill math (`Nm` estimated damage incl. missing-hp scaling `Dk` for yeque).
6. `sustain()` (L71716): cast heal (hp<healHp=0.5, safe, not in combat); recall decision — recall if `hpR < style.recallHp` or mana-starved combos (L71735), canceled if `restore` buff active or heal available; fountain parking until hp>=0.92 && mana>=0.8 (`baseHpReady/baseManaReady`, L69900).
7. `combat()` (L71801): pick target (`pickTarget` L71775: distance, low hp, backline bonus `style.diveBackline` for mage/marksman, focus bonus, killable +2, structure-cover penalty −1.5), gate by advantage `adv >= advAllIn(1.18) * style.engage / prof.aggression` and kill window (`killWindow` L71518: rough TTK vs tower distance); commit/hold logic (`fightUntil`, trading fatigue L71829); tower-dive gate `diveOk` (L71759: needs `prof.dive`, kill estimate >= 1.15×target hp and survive 3 tower hits to >30% hp, adv>=0.9; or 2+ minion tankers with 500+ hp and adv>=1.8); then `fight()` (L71841): full combo `nV` (L70253) or poke `Uk` (L70372), flash-kill mood (`flashKill` chance, L71846), kiting for ranged (`kite` L71863, orbwalk vs melee threat).
8. `assist()` (L71889): join nearby allies' fights (16 in lane / 30 later) if teamwork mood passes and adv>=1.05 at their position; ban 3–6 s after failed assist.
9. `doTask()` (L71381): execute coach task —
   - `E1` lane/push/defend (L70563): hold anchor position along lane curve, last-hit selection `aV` (L70489 — future-damage model: own AD×armor mitigation + allied minion DPS over travel+windup+cooldown window, `lastHitError` noise, siege/super 600 hp slack), push (attack lowest-hp minion), wait for lasthit when unsafe (`S` gate), harass (`oV` L70532, mood = `prof.harass`), siege towers (`rV` L70551 — needs 2+ tankers, 450+ tank hp, no tower aggro, adv>=0.95), zoning against pokers.
   - `dV` jungle (L70709): camp choice `cV` (L70641 — skip epics, prefer side camps, −10/−12 bias toward frost/ember golem for their buff missing), gank evaluation `fV` (L70662: every 1 s, level>=2, hp>0.6 mana>0.3, target within 48, not near tower, not ganked same target 80 s / same lane 45 s, needs ally near, adv >= 1.25/aggression; score = adv×(1.4−hp%)), gank execution `l6` (L70688: cut off target between target and enemy fountain 4 units, chase max 24 s, lost-sight 3.5 s → predict via lastSeen), else clear camps with AOE `oy(...,jungle)`.
   - `hV` epic (L70748): travel, wait for team (hp threshold), AOE + attack lowest monster.
- **Autobuy**: `uV` (L70777) runs inside `think` (not the sim tick): if `gold >= xG` (cheapest item across all builds = 250) and `$f` returns an affordable next build item → send `buy` command. The SIM also auto-buys for autoBuy-enabled heroes every 15 ticks (`_j` L74839, called in hero tick Cj L75236, even while dead).

### "Coach mirror" `Oa` (L69296) — what it mirrors
`Oa` is a per-hero, per-slot (s1/s2/ult) metadata table describing each skill the way the AI reasons about it, built by `bi(hero, slot, overrides)` (L69228) which derives defaults from the real skill table `Se` (cast type → aim param/range/aoeRadius; `lock = castTime`), then overrides:
- `roles`: engage/chase/burst/poke/waveclear/defense/escape/zone/steroid/execute — the coach's vocabulary used in `nV`/`Uk`/`oy` selection.
- `damage`: type + scaling keys (`ad`/`ap`/`hp`/`missing` ratios, hits, interval, repeatRatio, nonHeroRatio) → estimated damage math `Pk`/`Nm` (L69561-69585) mirrors sim damage including armor/MR formula `600/(600+res*(1-pen))` (`Ik` L69555) and dmg_reduction floor 0.2 (`Lk` L69549).
- `cc`: kind/duration/value (knockup, slow, pull, stun), `mobility` (dash/leap/blink with distance/duration/wallBlocked/stopsAtHero/destination), `delay` (= castTime×0.4 `UG` L69213, plus explicit delays), `projectileSpeed`, `blockedByMinions`, `stopsAtFirstHero`, `hitsNonHeroes`, `dodgeable`, `selfBuffs`, `immunity`.
- `kr.flatMap(...)` at L69530 builds the flat skill list (result unused — likely debug relic).
- Relation to bots: `TV.threatReach` (L71450) uses `f6[heroId]` (L71228: each hero's mobility slot + reach: panyue s1/9, chijin s2/5.5, yeque s1/6.5, null for xingli/fengling) to know how far an enemy can suddenly hit; `nV`/`sV`/`Uk` read `Oa[heroId][slot].aoeRadius/delay` for aiming (`Zp` best-cluster aiming L70182); `t6` kill estimate (L69595) walks skills in `OG` combo order (L69531: panyue ult→s1→s2, chijin s2→ult→s1, xingli s2→ult→s1, fengling s1→ult→s2, yeque s2→s1→ult).

## Behavior policies (summary of constants, `se` L69875)
- Senses: `senseRadius 15`, minion aggro 8, `allyNear 10`, lane length 270.
- Advantage model `advantageAt` (L71476): effective hp (`Kp` L69932: (hp+shield)×(1+res×0.5/600)) and ready-skills count (`e6` L69941) for allies (falloff `qG` 10→18) vs visible foes (`XG` 11→18) + ghosts (unknown enemies weighted by `prof.awareness`, base 0.75 within 42 of enemy base) + tower/minion DPS over `fightHorizon 5` s. Returns 9 (no resistance) if nobody.
- `respect` state: danger >= 0.8 or adv < 0.7 → avoid threat range for 1.6 s.
- Trading: fatigue +0.05/s, fight-back threshold 0.95; press threshold 1.08; shaken after fleeing (×1.25 for 4 s).
- Lane positioning (`E1`): clamp between ownP+2.5 and mid lane; front-follow within ±12; stay out of tower range (`towerMargin 1.2`); give ground to pokers (poker reach +2.5); ranged hero keeps max(2.5, range−2.2) behind front; support (panyue) anchors 1.6 behind, finds carry `iV` (L70480).
- Recall interrupts: any damage, minion aggro, foe within 7 blocks recall (`recallNow` L71743).
- Jungle pathing: camps on own side only; gank after camp clear; `nextGankAt = 55 + rng(0..25)` initial.

## Difficulty deltas — `zk` (L69735), verbatim values

| field | novice | easy | normal | hard |
|---|---|---|---|---|
| think (s) | .4 | .3 | .16 | .1 |
| reaction (s) | .9 | .6 | .28 | .12 |
| aimError (rad or dist frac) | .3 | .2 | .09 | .03 |
| aimLead | 0 | 0 | .8 | 1 |
| dodge | .05 | .15 | .6 | .85 |
| lastHitError | .22 | .22 | .1 | .04 |
| lastHitSkip | .3 | .3 | .1 | 0 |
| aggression | .72 | .8 | 1 | 1.06 |
| harass | .1 | .2 | .55 | .75 |
| dive | false | false | true | true |
| comboGap (s between casts) | .9 | .6 | .22 | .08 |
| orbwalk (kite) | false | false | true | true |
| flashKill | 0 | 0 | .45 | .9 |
| escapeSense | .75 | .75 | 1 | 1.1 |
| focus (target-focus mood) | 0 | 0 | .6 | 1 |
| awareness (ghosts) | 0 | 0 | .4 | .7 |
| teamwork | .25 | .4 | .7 | 1 |
| idleRate (idle s per think-s) | .07 | .035 | 0 | 0 |
| idleMin/Max (s) | 1/2.5 | .7/1.8 | 0 | 0 |
| gankCooldown (s) | 100 | 70 | 34 | 30 |

- aimError usage: directional skills add rng(−1..1)×aimError radians to aim angle (`$s` L70162); positional skills jitter the point by up to distance×aimError (`Bc` L70168). aimLead = fraction of predicted lead time (`_s` L70153: position + velocity×min(1, travelTime)×aimLead; velocity zeroed if >12/s or CC'd).
- No stats handicap: all difficulties buy the same items, gain same gold; differences are purely decision/aim/mechanics (see table). `WG` also weakens ALLIES on easy (allies = `easy` profile even on normal; on hard allies stay `normal`).
- Player-facing labels `hh` (L61576): 简单/普通/困难 with descriptions.
- Difficulty chosen in menu, persisted to `localStorage["starfall.lastChoice.v1"]` with default hero chijin, difficulty easy (L62847).

## Player input map

### Keyboard/mouse (`A$` L64291, mode auto-set by last input device)
- Move: WASD + arrows; diagonal normalized (×SQRT1_2). Sends `move {dir}` at most every 0.08 s (`b$` L64255) or when direction turns >90° (`v$`).
- Space / J: hold to attack repeatedly (`attack` command re-sent every 0.15 s `_$`); sim auto-targets (`dS` L74863 priority: hero > low-hp minion execute/minion/monster/structure within range+0.75).
- Q/E/R: `k$` L64262 → s1/s2/ult. Press = show aim indicator following mouse (`ut` L64548), release = cast toward mouse (`L` L64393 sends `cast {slot, dir|pos|targetId}`). Esc/right-click cancels aiming.
- F flash: cast in direction of mouse cursor if on ground (L64691).
- G heal, B recall: self-cast (L64699/64702).
- Right click on ground: `moveTo` click-point walk (drag re-paths every 0.09 s); right click on enemy = attack target; right click during aim = cancel. Left click on enemy = attack target. Context menu suppressed.
- P shop toggle, Tab hold scoreboard (releases on keyup), Esc → cancel aim → close shop → unpin scoreboard → settings/pause.
- Blur/visibilitychange resets all inputs.

### Touch
- Left-bottom joystick zone drag = movement (knob radius = attack button width ×1.05 clamp).
- Skill buttons (`A3 = [s1,s2,ult,recall,heal,flash]` L63759): tap = quick-cast (smart aim via `bk` drag solver, L64432 nt); hold-drag = manual aim with cancel zone at button center ×1.2; release in cancel zone = abort; hold >= `_k` ms without move = info tooltip + default indicator. Attack button hold = continuous attack.
- Mobile how-to (L62599) matches this; desktop how-to (L62590) matches keyboard map. Shop: gold-sufficient auto-buys; manual via P or HUD shop button; "一键购买" bubble appears on the shop button when autoBuy off (L66352).

### Aim types (`Cd`/`jk` L72384): flash = direction (range 5), heal/recall = self. Skill indicator types: direction/cone/position/target/self (from `Se.cast`).

### Summoner spell data `ea` (L4311) — verbatim
- recall 回城: channel 5 s, cd 1; moving/attacking/taking damage cancels (buff `recall` with onExpire teleport `Bj` L75456; canceled by `vy` L74784 on any move/attack/cast).
- heal 疗伤: 5 s, restores 30% max HP + 30% max MP in ticks (tick interval `mS`), interrupted by hero/tower damage; cd 60.
- flash 闪现: instant blink 5 units in aim direction, crosses thin walls; cd 110.

## Item system

### Shop table `ln` (L60212–60481) — 17 items, verbatim
| id | name | cat | tier | cost | stats | passive |
|---|---|---|---|---|---|---|
| boots | 移速草鞋 | boots | 1 | 250 | moveSpeed .5 | — |
| boots_guard | 护甲铁靴 | boots | 2 | 710 | moveSpeed .6, armor 110 | — |
| boots_arcane | 减冷却布靴 | boots | 2 | 710 | moveSpeed .6, cdr .15 | — |
| boots_fury | 攻速皮靴 | boots | 2 | 710 | moveSpeed .6, attackSpeedPct .25 | — |
| starfall_blade | 收割斩马剑 | attack | 2 | 2100 | ad 110, cdr .1 | execute_bonus 收割: +15% dmg vs <50% hp (not structures) |
| sunchaser_bow | 攻速角弓 | attack | 2 | 1900 | attackSpeedPct .35, critChance .15, moveSpeed .25 | onhit_magic: +45 magic dmg per basic attack |
| blood_scythe | 吸血环首刀 | attack | 2 | 1800 | ad 85, lifesteal .2 | — |
| piercing_spear | 破甲长戟 | attack | 2 | 2000 | ad 75, armorPen .35 | — |
| phantom_edge | 暴击吴钩 | attack | 2 | 2150 | ad 60, critChance .3, critDamage .3 | — |
| astral_staff | 减冷却法杖 | magic | 2 | 2000 | ap 180, mana 300, cdr .1 | — |
| void_crown | 法穿玉冠 | magic | 2 | 2100 | ap 150, magicPen .35 | — |
| winter_scepter | 减速权杖 | magic | 2 | 2000 | ap 110, hp 800 | spell_slow: skill hits slow 20% for 1 s |
| sage_codex | 法强竹简 | magic | 2 | 2300 | ap 220, apPct .3 | — |
| guardian_plate | 护甲重铠 | defense | 2 | 1900 | hp 1000, armor 210 | cripple_aura: attacker attack speed −20% for 2 s |
| starweave_cloak | 魔抗狐裘 | defense | 2 | 1850 | hp 1000, mr 200 | spell_shield: <35% hp gain 600+60/level shield 4 s, cd 60 |
| undying_heart | 回血护心镜 | defense | 2 | 2000 | hp 2000 | regen_ooc: 2% max hp/s after 5 s out of combat |
| thorn_mail | 反伤钉盾 | defense | 2 | 1750 | hp 500, armor 170 | thorns: reflect 18% of basic-attack dmg as magic |

Each item: `{id, name, brief, category, tier, cost, stats, passive?, color}`.

### Passive hooks (`ql` registry L72370, impls L76439–76473)
`onhit_magic` (modifyBasicAttack bonusMagic), `thorns` (onDamageTaken kind==="basic" → gS magic), `spell_slow` (onSkillHit → slow), `regen_ooc` (onTick, needs 5 s since last hit), `cripple_aura` (onDamageTaken basic → attack-speed debuff `Wj`), `execute_bonus` (modifyDamageDealt ×1.15 below 50% hp, structures exempt via `Ss`), `spell_shield` (onDamageTaken <35% hp → shield `jj`). Hooks are rebuilt on buy/sell (`rS` L74788, dedup by passive id).

### Buy / sell / inventory
- Inventory = exactly 6 slots (`items: [null ×6]`, L72956).
- Buy `cS` (L74807): full price; boots rule — only ONE boots item; buying a tier-2 boots while holding tier-1 refunds `floor(old.cost × 0.6)` (`Yh = .6`), same-id buy rejected ("boots_same"/"full"); no-slot or no-gold → reject with reason codes (`PB` L60484: cooldown/mana/disabled/no_target/gold/full).
- Sell `bj` (L74833): refund `floor(cost × 0.6)`; selling an item that is on the hero's recommended build turns autoBuy OFF (L74836).
- Duplicate non-boots items ARE allowed (stacking = additive stats, no passive stacking — hooks dedup by passive id, L74796).
- Recompute `_o` (L73480): flat adds, then percent: maxHp (×hpPct), ad (×adPct), ap (×apPct), attackSpeed = base×(1+asPct) capped 2.5 (`uW` L73447), cdr cap 40% (`mW`), pen cap 80% (`M6`), crit cap 1, moveSpeed = (base+flat)×(1+haste)×(1−slow) floor 1.2. Cap refresh keeps hp/mana deltas.

### Recommended builds (`Se[hero].build`, L3732/3858/3990/4124/4252) — verbatim order
- panyue: boots, guardian_plate, boots_guard, starweave_cloak, undying_heart, thorn_mail, winter_scepter
- chijin: boots, blood_scythe, boots_guard, starfall_blade, guardian_plate, piercing_spear, starweave_cloak
- xingli: boots, astral_staff, boots_arcane, void_crown, sage_codex, winter_scepter, starweave_cloak
- fengling: boots, sunchaser_bow, boots_fury, phantom_edge, blood_scythe, piercing_spear, starfall_blade
- yeque: boots, starfall_blade, boots_arcane, piercing_spear, phantom_edge, blood_scythe, starweave_cloak
(First entry is the tier-1 boots placeholder; shop planner `Yd` L67349 renders todo/base/done rows with boots-upgrade stage tracking; `$f` L67301 picks the next unpurchased build item.)

### Gold economy `va` (L275) — verbatim
- startGold 300; passiveGold 3.9/s starting at t>=10 s (accumulator `goldFrac`, Cj L75228); income continues while dead.
- Minion rewards `Y6` (L1): melee 56g/95xp, ranged 45g/70xp, siege 104g/160xp, super (L53) 118g; last-hitter gets full gold (`MW` L73670), allies within shareRadius 12 get 35% (`proximityGoldRatio`); xp split by `xpShare [1,.7,.52,.42,.36]` by headcount.
- Hero kill `wW` (L73592): 220 + 60×victim streak − 40×victim deathStreak, clamp [110, 520]; +100 first blood; assists split 80% (`assistRatio`, window 10 s); xp = (140 + 28×victim level)×split.
- Towers `K6` (L79): tier1 7200hp/420ad/80res, tier2 8500/480/110, tier3 12000/540/140; teamGold 120/140/160 + lastHitGold 100 to destroyer (qW L74205); tower ramp `yr` (L117): +25%/hit cap +100%, backdoor 0.6, minionMult 1.4.
- Monsters `rn` (L120+): frost_golem 54g/77xp, ember_golem 31g/45xp (L67/84 region values at offsets), buffs (blue 97g/138xp frost_insight cdr+20% 70 s; red 97g/138xp ember_might burn+15% slow), abyss_drake (L139 region) 80g/120xp epic team reward, star_colossus 120g/180xp → star_blessing 80 s (+15% dmg, +1%/s regen, minions +40% hp/ad).
- Respawn `wS` (L298): min(60, 6 + level×1.5 + max(0, t−600)/20); level 15+ = 0 (no, Z6 at L293 gives max level 15 → 0 respawn formula used for xp curve: 160+60×(lvl−1) up to lvl 15).

## Player control surface extras
- Settings toggles (L61846): showFps, cameraShake, autoBuy (default per settings store; hint text "金币够了自动购买推荐出装的下一件，阵亡时也会买"), objectiveHints, tutorial.
- Tutorial state machine `q4` (L65980): steps V2 = [move, go, attack, lasthit, skill, recall, shop, push, win] with thresholds `ai` (L65915): move 8 units, 2 last-hits, recall at hp<40% hold 1.5 s, shop within 12 s of prompt, push at t=240 s, etc. Auto-disables after first completed match.
- autoPlay (L77766 menu param `n.auto`) = spectate/demo mode where the player hero is also bot-controlled (`!c.isPlayer || t.autoPlay`).

## Gotchas
1. Bots see enemy hp/mana/level/cooldowns unconditionally through `scoreboard()` (returns `sim.heroes` raw) — only POSITIONS are fogged. Porting a "fair" bot needs to re-fog these.
2. `WG` gives allies `normal` even on hard — an ally-buff to difficulty is a 1-line change there.
3. `enemyReady` assumes enemy CDR = 10% (`xV` L70815), not their real cdr stat.
4. `uV` bot autobuy in `think()` duplicates sim-side `_j` autobuy; both run (belt+braces). The sim one also buys while dead.
5. Boots upgrade refund (60% of tier-1) is inside `cS`, and the bot's `Gf` price mirrors it — keep both in sync.
6. Selling a build item silently flips autoBuy off (L74836) — player expectation trap.
7. Difficulty affects ONLY `zk` profile; the per-hero styles `jG` and team constants `se` are difficulty-independent.
8. Coach counts PLAYER heroes near epic camps within 14 units (bots 48) — a player far away doesn't block the call.
9. `label` strings on TV (e.g. "lane:lasthit", "gank", "flee", "dodge") are internal state tags, also surfaced in debug UI (`V2`/`M`? not user-facing).
10. Item `onhit_magic` bonus is added per basic attack even to structures? — `Ss(s)` guard excludes structures (same guard everywhere).
11. Minion "lastHitError" is applied to BOT's damage estimate only — the actual hit may miss the exact threshold by that margin; that's the designed last-hit handicap.
12. `kr.flatMap(...)` at L69530 builds and discards a list — dead code.

## Data-vs-Logic verdict

Extractable verbatim (pure data tables):
- `zk` difficulty profiles (L69735–69828) — DATA
- `jG` per-hero styles (L69833–69874) — DATA
- `se` team AI constants (L69875–69925) — DATA
- `OG` skill combo order (L69531) — DATA
- `f6` mobility slots + `d6` kill-slack (L71228–71250) — DATA
- `BG` zone visual→dodge-class map (L69538) — DATA
- `pV` anim→skill-slot map (L70786) — DATA
- `Oa` skill mirror (L69296–69529) — DATA (but its values call `ze/k1/E0` helpers reading `Se` — treat as derived-from-Se data; re-express as a generator)
- `ea` summoner spells (L4311) — DATA
- `ln` item table + builds + `Yh` + caps + `va`/`K6`/`Y6`/`rn`/`yn`/`Xm`/`yr`/`eo` economy tables (L60212, L79–291, hero table build fields) — DATA
- `k$` key map, `S$` key set, tutorial `ai` thresholds (L64262, L65915) — DATA

Logic to re-express (procedural):
- `yV` coach: lane scoring, phase/turtle/squad/epic/defense assignment (L70874–71196) — LOGIC
- `TV`: sense/advantage/danger/kill-window/combat gates/kite (L71346–71920) — LOGIC (heavily threshold-driven; tune via `se`/`zk`/`jG`, not the code shape)
- Per-hero casting: `nV`/`sV`/`Uk`/`oy`/`a6` (L70253–70469) — LOGIC with per-hero hardcoded ranges (port as per-hero scripts)
- Last-hit predictor `aV` (L70489) and waveclear `oy` — LOGIC (future-damage simulation)
- Gank logic `fV`/`l6` — LOGIC
- View/fog `jV`, safePath zones — LOGIC (sim API contract)
- Damage estimator `Pk/Nm/Ik/Lk/Dk` — LOGIC but exact mirror of sim formulas; port alongside sim math
- Input handlers `A$`/`st` — LOGIC (UI layer; only the key map and command payloads are data)
- Buy/sell/autobuy `cS/bj/_j/$f/Gf/q2/Yd` — LOGIC around DATA tables
