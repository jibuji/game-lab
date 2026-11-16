# Lane report: match state and simulation core (Starfall / 星陨战纪)

Source: `C:\Users\T14P\AppData\Local\Temp\xm-recon\main.pretty.js` (77826 lines).
Scope: session/sim core, entities, movement, combat math, buffs, economy, lifecycle, determinism.
Hero kits, items, bot policy details, rendering, audio, UI are other lanes; I only touch what the sim core needs.

## Overview

- The whole simulation is one class, `wq` ("the sim", lines 76529-76777), created by `Mq(config, opts)` (76779).
  The wrapper `Uq` (77073-77369) builds it, wires renderer/hud/audio/loop, and returns the session object
  `{config, world (the wq), state, renderer, hud, loop, stage, finished, setPause, disposeHud, halt, dispose}`.
  The debug app object `A = window.__moba` (77689-77724) exposes phase/world/state/renderer/hud/loop/config/session/matches/errors/restart.
- Fixed timestep 30 Hz: `kP = 30`, `xo = 1/30` (33398-33399). `state.tick` counts steps; `state.time = tick * xo`.
  There is NO separate world class and no render-step simulation: rendering interpolates with `alpha` between `prevPos` and `pos`.
- Loop class `Sq` (76807-76892) + accumulator `kq` (76782-76806): `stepDt = xo`, `maxFrameDt` 0.25 (1.0 in fast mode),
  `maxSteps` 6 per frame (30 in fast mode `speed>1`), `simBudgetMs` 80 (240 fast). `speed` multiplies frame dt
  (`advance(dt, speed)`). Gap > `gapResetSec` (5 s; infinity in fast mode) resets the accumulator.
- One step of `wq.step()` (76642-76682), in order:
  1. tick++, time = tick*xo; if `state.over` -> `freeze()` (pin all prevPos) and return.
  2. `scheduler.run(time)` (`Oj`, sorted task list, 75425-75453) - waves, delayed skill effects, respawns use it.
  3. `Fj` wave timer (75323), `CW` camp respawn (73729), `updateBlessing` (76748).
  4. ONE draw `i = rng.next()`: `a = i < .5` picks forward/backward unit iteration; `o = (i*4|0)%2===0` picks bot update order.
  5. `grid.rebuild(units)` (spatial hash `yq`, 76479-76525), `runBots(o)` (76736, think every ~0.2 s).
  6. Per unit (order from step 4): `hj` buff tick/expire (74718), then by kind: `Cj` hero (75223), `Uj` minion (75377),
     `zW` monster (73835), `jW` tower/core (74195). Break early if game over.
  7. `HW` projectiles (74130), `XV` areas (72776), `hW` separation (73404), `YW` fountain heal + laser (74252),
     every 6 ticks (`vq=6`, 0.2 s) `x6` vision (72429), then per-unit `qV` anim state (72699), `removeDead` (76757).
- Config: `{seed, playerHero, difficulty, autoPlay, autoBuy}`. Opts: `{noBots, noCamps, noWaves, botFactory, speed...}`.
- `state` object (76566-76596), all live references: `time, tick, config, map, units, heroes, projectiles, areas,
  teams[2] {kills, towersDestroyed, gold, blessingLeft}, camps[{campId, alive, respawnIn}], playerId, nextWaveIn, wave,
  over, winner` + `endTime` set at game over. Sim-only fields not in state: `grid, nav, rng, scheduler, lanes, towers,
  cores, camps (runtime), lastSeen, superAnnounced, cones, views, events, byId, nextId, firstBlood, frozen`.
- Events: `emit` pushes into `events` array (capped `bq = 5e4`, cleared when full); `drainEvents()` returns and clears.
  The loop batches events between frames and feeds renderer/hud/audio. Event types seen: announce, fx, gold, reject,
  itemBought, levelUp, death, heroKill, respawn, monsterSpawn, epicSlain, projectileSpawn/End/Hit, areaSpawn/End,
  damage, heal, waveSpawn, towerDestroyed, gameOver, attack.

## Key data shapes

### Unit base (factory `su`, 72871-72900)
```
id, team, pos{x,y}, prevPos{x,y}, facing, radius, alive, hp, mana,
stats (below), buffs[], shield, anim, animStart, animDur, targetId,
visible[2] (per team, own team always true), bushId (-1 none), invulnerable, lastHitTime
```

### Runtime movement/combat state `rt` (factory `nu`, 72825-72869)
```
navR = min(radius, 0.8), weight (separation mass: hero 2, minion 1, siege/super 2, monster 3, epic monster 0, tower/core 0),
sight (ui table), base (stats snapshot), atk {windup, dtype, visual, projSpeed, vsStructure, vsMinion},
stunned, rooted, silenced, untargetable, unstoppable, slowImmune, airborne, moveMode (0 idle /1 free dir /2 path),
dirX, dirY, path, pathIdx, goalX, goalY, pathTime, stuck, moved, pushX, pushY, dash,
atkCd, windupLeft, windupTarget, disarmUntil, lockUntil, act, actStart, actDur, actUntil, actMoveCancel,
hitHeroTime, hitHeroId, revealUntil, lastAttackerId, thinkAt, backdoor
```
`rt` and hero-only `h` are non-enumerable (`G0`, 71935) - they are excluded from structured clones/serialization (inferred intent).

### Stats object (`Um`, 72802-72823)
```
maxHp, maxMana, ad, ap, armor, mr, attackSpeed, moveSpeed, attackRange,
hpRegen, manaRegen, cdr, lifesteal, critChance, critDamage (default 2), armorPen, magicPen
```

### Hero (`KV`, 72903-72992; defs `Se` 3611-4278, `kr = ["panyue","chijin","xingli","fengling","yeque"]`)
Unit base + `kind:"hero"`, heroId, name, isPlayer, lane, level, xp, xpToNext, gold, goldEarned,
kills, deaths, assists, cs, streak, skills {s1,s2,ult,recall,heal,flash} each {level,cd,cdMax,cost},
items[6], respawnIn, dmgDealt, dmgTaken, dmgTower, inCombat, autoBuy, buffs (dup field), rt, h.
`h` = {def, index (0-9), spawn{x,y}, baseLevel, atkOrder, atkTargetId, atkExplicit, pendingCast, pendingUntil,
goldFrac, multiKill, lastKillTime, deathStreak, damagers (Map attackerId->time), lastCombatTime, hooks[],
cooldowns (Map), vars (Map), controller, nextThink}.
Base stats at level L (`f5`, 4337): `base.X + growth.X*(L-1)`, attackSpeed `base.attackSpeed*(1+growth.attackSpeedPct*(L-1))`,
hpRegen `+0.6*(L-1)`, manaRegen `+0.2*(L-1)`. Example panyue base: hp 3650, mana 440, ad 158, armor 120, mr 70,
attackSpeed 0.8, moveSpeed 5.6, attackRange 2.3, hpRegen 11, manaRegen 3.2; growth hp 330/mana 100/ad 9.5/armor 24/mr 9/as 1.5%/lvl.
Max level `eh = 15` (4277). Skill levels per hero level: `lm` (4279) - ult +1 at levels 4/8/12, otherwise alternating s1/s2, both cap 6.
Summoner spells `ea` (4311): recall channel 5 s cd 1; heal cd 60, 30% hp+mana over 5 s; flash cd 110, range 5.

### Minion (`ZV`, 72994; table `Y6` lines 1-69)
Unit base + kind:"minion", minionType (melee/ranged/siege/super), lane, rt, m {offset (lateral spawn slot), dir (+1 team0/-1 team1), goalX, goalY, helping, offLane}.
melee: hp 1100 +75/min, ad 58 +4/min, armor/mr 40, as 0.8, range 1.9, ms 4, r .5, gold 56, xp 95, towerMult .6.
ranged: hp 720 +45/min, ad 84 +6/min, armor/mr 20, as .75, range 6.5, ms 4, r .45, projectileSpeed 18, gold 45, xp 70.
siege: hp 2000 +140/min, ad 150 +10/min, armor/mr 80, as .5, range 8, ms 3.8, r .8, projSpeed 14, gold 104, xp 160, towerMult 1.6.
super: hp 4500 +300/min, ad 220 +14/min, armor/mr 120, as .85, range 2.3, ms 4, r .9, gold 118, xp 180, towerMult 1.2.
Minion scaling: `maxHp = (hp + hpPerMin*minutes) * ramp`, `ad` same; `ramp = 1 + max(0, time-660)/60 * 0.22` (after 11 min, `Qd.minionBoostPerMin`).

### Tower (`QV`, 73039; table `K6` 79-116; defs `a_` 37439, 3 tiers per lane per team)
kind:"tower", lane, tier (1/2/3). t1: hp 7200 ad 420 armor/mr 80, teamGold 120. t2: hp 8500 ad 480 armor/mr 110, teamGold 140.
t3 (highland): hp 12000 ad 540 armor/mr 140, teamGold 160. All: as 1, range 8.5, r 1.6, projSpeed 26, lastHitGold 100, windup 0.3.

### Core / crystal (`JV`, 73071; table `eo` 123-134)
kind:"core": hp 19000, ad 560, armor/mr 150, as 1, range 9, r 2.6, projSpeed 26, regen 40/s after 8 s without damage.

### Monsters (`tW` 73100; table `rn` 164-274; camps `$z` 37363-37413, `Hz` 37343)
kind:"monster", team 2, monsterType, campId, mon {home, state (0 idle/1 combat/2 returning), camp, specialAt, breath}.
Per-side camps (4 quadrants, mirrored): frost_golem OR ember_golem (lower half of each quadrant) hp 4200 +280/min ad 110 +7/min
armor 90 mr 60, gold 97 xp 138, firstSpawn 25 respawn 90; glimwing x2 hp 1250 +85/min ad 55 +4/min, gold 31 xp 45, first 25 respawn 55;
mossback hp 2200 +150/min ad 70 +5/min, gold 54 xp 77, first 25 respawn 55. River epics: abyss_drake hp 9000 +600/min ad 190 +12/min
armor 120 mr 100, gold 80 xp 120 epic:true, firstSpawn 120 respawn 150; star_colossus hp 16000 +900/min ad 260 +16/min
armor 160 mr 140, gold 120 xp 180 epic:true, firstSpawn 270 respawn 210.

### Projectile (`tS` 73980)
```
id, visual, team, ownerId, pos, prevPos, dir, speed, radius (default .25), targetId, traveled, maxRange,
homing, pierce, dead, filter, hitIds[], onHit, onEnd, basic, ad, dtype, vsStructure, vsMinion
```
Homing (basic attacks, `FW`): tracks target, hit when within speed*dt + radius*0.5. Directional (`my`): range-capped line,
optional pierce, hits sorted by distance along the swept segment, dedup via hitIds.

### Area (`Zo` 72725) and cone (`LW` 73741)
Area: id, visual, team, ownerId, pos, radius, age, duration, followUnitId, tickInterval, tickLeft, dead, endWithFollow, onTick, onEnd.
Cone (drake breath): dir, radius 7.5, angle PI/3, warn 0.9, duration 1.7, ticks 4, tickDamage ad*3/4.

### Lane path (`rf` 69999, `tV` 70075)
Polyline + cumulative length; `project` gives arc progress + lateral distance; `pointAt(s)` walks it.
Waypoints: mid = [(-43,43),(-36,36),(0,0),(36,-36),(43,-43)]; top = [(-52,42),(-52,-45),(-51,-49),(-49,-51),(-45,-52),(42,-52)];
bot = top mirrored through origin with axis swap (`I0`: (x,y)->(-y,-x)). Team 1 walks the same polylines reversed (dir -1).
Map (`u8`, 37494): bound 57.5, half 76, laneWidth 10, river diagonal [(-52,-52)..(52,52)] width 10.6, walls mirrored 4-way
(identity, (x,y)->(y,x), (x,y)->(-y,-x), compose). Bases (`i_` 37421): team 0 core (-47,47), fountain (-54,54) radius 4.5,
5 hero spawn points, minionSpawn per lane. Team 1 is the 4-way mirror.

## How It Works

### 1. Movement and spatial logic
- Movement modes (71928): 0 = stopped, 1 = free-direction with wall slide (`cW` 73245), 2 = path follow (`Yk` 73205).
- Pathing: nav `NV` (72001) builds a clearance field `zV` (71958) over a 0.5-unit grid spanning +-58 (`ss=58`),
  baked per wall set (cached in `m6`); A* with binary heap on that grid (`findPath`), bilinear `sample`.
  `Ph` (73184): straight line if `segmentFree`, else A*; partial paths extend pathTime by 1 s (re-path sooner).
- Chase-move `dy` (73259): re-path if goal moved > 0.6 units and last path > 0.25 s old, or path > 2 s old.
- Wall slide (73232): when blocked in free move, try perpendicular (pick side with more clearance, needs > 0.02 delta).
- Stuck: if frame progress < 35% of intended for 0.35 s, force re-path.
- Collision/separation `hW` (73404): pairs with `dist < (r1+r2)*0.85` push apart; push = 0.5 * overlap * weightShare
  (immovable weight-0 for towers/cores/epics); capped at 0.12 units/tick; applied via `nav.moveWithCollision`.
  Equal-position pairs jitter deterministically from ids (`id*2.399963` golden-angle).
- Dash/leap/forced-move (`Hm`/`fW`/`dW` 73316-73349, `py` 73362): timed, optional ignoreWalls, hit capsule test, onEnd reasons wall/hit/arrived.
- Minion lane logic `pS` (75339): every 0.25 s, project onto lane polyline; offLane if lateral > 4; goal = 3 units ahead
  along lane with fixed lateral offset (spawn slots `N6 = [-.9,.9,0,-1.7,1.7,.5]`); at lane end, target enemy core.
- Minion targeting (8-unit query): first any unit that attacked a hero within 2 s (`hitHeroTime`), then nearest minion,
  then hero (ignored if far off-lane > 9), then tower/core; keeps current target if within 11 units (`z6 = 8+3`).
- Tower targeting `WW` (74162): query radius max(range, 10); priority 1) hero that damaged a hero within 2 s (nearest),
  2) current in-range target, 3) nearest minion (siege/super win ties by construction p+0 vs p+1000), 4) nearest hero.
  `rt.backdoor = no allied minion within 10 units` -> 60% damage reduction on the tower (`yr.backdoorReduction`).
- Tower ramp on heroes: each consecutive tower hit on a hero adds `tower_focus` stack (+0.25 dmg per stack, cap +1.0, 3 s).
- Monster leash `zW` (73835): combat while unit within 9 units of camp center (target within 9+3); else return home,
  regen 25%/s while returning, 5%/s idle; retaliation: last attacker within 2.5 s can pull aggro.
- Vision `x6` (72429, every 0.2 s): unit visible to a team if within sight radius of any allied sighted unit;
  in-bush units need observer in the SAME bush or within `bushReveal` 2.2 (unless `revealUntil` from attacking).
  Sight radii `ui` (305): hero 13, minion 9, monster 0, tower 11, core 13. Attack reveals for 1.5 s.
  Bots get `lastSeen[team][heroIndex] {x,y,time}` snapshots.
- Spatial grid `yq` (76479): uniform hash, cell 4, 30x30 spanning -60..60, query padded by 2.6+1.2. Rebuilt 3x per tick.

### 2. Combat math
- Single pipeline `Bo(sim, attacker, target, amount, dtype, kind, slot, crit)` (74287-74358):
  1. Reject if over/dead/invulnerable/untargetable or amount <= 0.
  2. Attacker hero hooks `modifyDamageDealt`; team `star_blessing` buff multiplies by 1.15 (`yn.blessingDamage`).
  3. Target hero hooks `modifyDamageTaken`; structures: backdoor *0.6; after `Qd.start` 660 s, * (1 + (t-660)/60*0.2) (`Qd.structureVulnPerMin`).
  4. `dmg_reduction` buffs multiply (floor 0.2, `ej`).
  5. Mitigation `physical`: `amount * 600/(600 + max(0, armor*(1-attacker.armorPen)))`; `magic` same with mr/magicPen;
     `true` bypasses. Penetration caps at 0.8 (`M6`). (Same formula in estimate helpers `Ik` 69555, `fS` 74846.)
  6. Shields absorb first (`uj` 74745, drains weakest shield buff; `shield_break` fx); hp loss `p` clamped by hp.
  7. Bookkeeping: lastHitTime, lastAttackerId, dmgTaken/dmgDealt/dmgTower, `damagers` map for assists, in-combat timers,
     hitHeroTime (tower aggro + minion aggro), `damage` event; kill credit `nj` when hp <= 0.
  8. Hero hooks onDamageTaken / onSkillHit; attacker lifesteal on "basic" vs non-structure: heal `p * stats.lifesteal` (`gy` 74360).
- Basic attacks (`Gm` 74563 -> `ij` 74435): allowed when not stunned, no dash, no windup, `atkCd <= 0`, past lock/disarm.
  `atkCd = 1/attackSpeed`; windup = `min(1/attackSpeed, 0.7) * atk.windup` (heroes: def.basicAttack.windup ~0.3-0.4; minions/monsters 0.35).
  Target may drift 2 units during windup (`KW`). At windup end: melee applies `sS` directly; ranged spawns a homing
  projectile carrying ad/dtype/vsStructure/vsMinion, applying `aj` -> `sS` on hit.
- Hero attack damage `rj` (74495): hooks `modifyBasicAttack` (adds bonusPhysical/bonusMagic/bonusTrue, forceCrit/noCrit, mult);
  crit roll `sim.rng.next() < critChance` (never on structures); damage = `ad * mult * (crit ? critDamage : 1) + bonus`,
  then `Bo(...,"basic",crit)` plus the bonus components as separate "proc" hits. Ember (red buff) on non-structure hit:
  burn dot (14 + 3*level per tick of 0.5 s, 2 s) + 15% slow 1 s.
- Non-hero attacks `sS` (74535): vsStructure multiplies `atk.vsStructure` (minion towerMult), towers vs minion *1.4
  (`yr.minionMult`), towers vs hero ramp, minions vs minion *1 (atk.vsMinion).
- Skill damage estimate/apply `Pk`/`Nm` (69561-69585): `base + adRatio*ad + apRatio*ap + hpRatio*maxHp (+ missingRatio*missingHp)`,
  * nonHeroRatio vs non-heroes, * repeat-hit scaling, * yeque passive, * dmg_reduction, then `Ik` mitigation.
  `Dk` (69573): yeque passive bonus vs low-hp/monsters. (Full skill data belongs to the hero lane.)
- Cooldown/mana: skills tick down in `Cj` (75232); `cdr` caps 0.4 (`mW`); item/hook cooldowns use `h.cooldowns` map (`eq` 75709).
- Fountain (`YW` 74252): +12% maxHp and maxMana per second inside radius 4.5; every 0.5 s, enemies inside take
  20% maxHp TRUE damage ("env", ignores hooks except env-filter).

### 3. Buffs / status
- Buff record (`Wn` 74650): {id, sourceId, timeLeft, duration, stacks, value, key, maxStacks, startTime, tickInterval,
  tickLeft, onTick, onExpire, onRemove}. Merge rules by key (default key: "cc" for hard CC, `s<sourceId>` otherwise):
  with maxStacks>1: stacks += (capped), timeLeft refreshed; `merge:"replace"`: full refresh; otherwise keep the LONGER
  timeLeft and the BIGGER value. CC application is refused (`iS` 74571) on towers/cores, invulnerable, untargetable,
  unstoppable units, slow-immune units (for slow), and epic monsters (anything except slow).
- Flags recomputed by `Vf` (74598): stunned (stun or airborne), airborne, rooted, silenced, untargetable, unstoppable,
  slowImmune (chijin_spin), shield = sum of shield buffs, hero invulnerable while `respawn_guard` (2 s after respawn).
- Stun/airborne interrupt: dash canceled, windup canceled, pending cast dropped (`A6` 74645). Root blocks movement only.
- Buff ticking `hj` (74718): every unit each tick; onTick at `tickInterval`; expire -> splice, onExpire, recompute flags/stats.
- Stat aggregation `_o` (73480-73531) recomputed on buff/item/level change: slow = max slow value (capped 0.9 total,
  reduced by slowResist), haste adds movePct, attack_speed adds asPct (as cap 2.5, floor x0.2), items add flat stats,
  `frost_insight` gives cdr +0.2 and manaRegen +1.2% maxMana, `star_blessing` gives hpRegen +1% maxHp,
  blessed team minions get +40% hp/ad (`yn.blessingMinionBoost`). maxHp gains heal the delta; hp/mana clamp to max.
  Move speed floor 1.2 (`pW`). Hero base snapshot re-derived on level change.

### 4. Economy
- Table `va` (275-291): startGold 300, passiveGold 3.9/s, proximityGoldRatio 0.35, shareRadius 12,
  xpShare [1, .7, .52, .42, .36] (by number of sharers, capped at 5th), killGold 220 + 60/streak - 40/victim deathStreak,
  clamped [110, 520]; firstBloodBonus 100; assistRatio 0.8 (split across assists); assistWindow 10 s;
  killXp 140 + 28*victimLevel, multiplied by xpShare; multiKillWindow 10 s.
- `D0` (73536) credits gold (unit.gold, goldEarned, team.gold) and emits `gold` event with reason:
  "kill" | "assist" | "lasthit" | "passive" | "monster" | "tower".
- Passive gold: only after t >= 10 s, 3.9/s accumulated as fraction (`goldFrac`) in `Cj` (75228).
- Minion death `MW` (73670): killing HERO gets full gold + cs; other enemy heroes within 12 get 35% ("proximity");
  xp = minion xp * xpShare[n] to killer + proximates.
- Hero kill `wW` (73592): bounty formula above, first blood, shutdown flag (victim streak >= 3); assists from
  `damagers` within 10 s share 80% of bounty; xp = (140 + 28*victimLevel) * xpShare[killer+assists+proximates-in-12];
  announce keys: first_blood, double/triple/quadra/penta_kill, shutdown, killing_spree(3)/unstoppable(5)/legendary(7), ace.
- Monster death `NW` (73894): killer hero gets gold + cs, nearby allies share xp; frost_golem -> `frost_insight` 70 s;
  ember_golem -> `ember_might` 70 s; abyss_drake -> whole team +90 gold +160 xp each; star_colossus -> whole team
  +120 gold and team `blessingLeft = 80` (damage +15%, regen +1%maxHp/s, minions +40% hp/ad).
- Tower destroyed `qW` (74205): every hero of the destroying team gets teamGold (+100 extra to the last hitter);
  towersDestroyed++; invulnerability chain recomputed `nS` (74150).
- XP/levels: `nm` (73572) adds xp, loops level-ups (`bW` 73562: +20% of missing hp/mana, re-derive skill levels/costs).
  `Z6(level)` = `level >= 15 ? 0 : 160 + 60*(level-1)` - xp per level: 160, 220, 280, ... Level cap 15 (`eh`).

### 5. Respawn and the 10-minute rules
- Respawn time `wS(level, time)` (297): `min(60, 6 + level*1.5 + max(0, time-600)/20)` - base 6 s, +1.5 s per level,
  after the 10-minute mark +1 s per 20 s of match time, cap 60 s.
- Respawn (`Rj` 75205): at spawn point, full hp/mana, `respawn_guard` (invulnerable) for 2 s, `respawn` event.
- Pacing `Qd` (300): at 660 s (11 min) structures start taking +0.2/min ramping bonus damage and minions gain
  +0.22/min hp/ad ramp (see factories). These are the only late-match escalators in the sim.

### 6. Match lifecycle
- Constructor (76557): hero order = [playerHero, ...rest] for team 0, SAME five heroes mirrored for team 1
  (each team always fields all 5 heroes, one each; player is team 0 index 0). Towers/cores spawned and registered as
  nav obstacles. Invulnerability chain `nS`: t2 invulnerable while own t1 alive, t3 while t2 alive;
  CORE invulnerable while every lane still has its t3 (`r || (e=!0)` -> core vulnerable once ANY lane t3 falls).
- Start: emits `announce match_start`; first minion wave at 10 s (`v0.firstAt`), then every 30 s (`v0.interval`).
  Wave composition (`Nj` 75303): 2 melee + 1 ranged (+1 siege on waves divisible by 3); if the ENEMY t3 of that lane is
  destroyed, replace with a super minion (announced once per lane per team). Units spawn staggered 0.6 s via scheduler.
- Camps: `CW` (73729) spawns a camp's members when empty and time >= respawnAt (initial `firstSpawn`); on full clear,
  respawnAt = time + def.respawn. state.camps mirrors {campId, alive, respawnIn}.
- Victory: only core destruction (`XW` 74237): `state.over = true, winner = 1-team, endTime = time`,
  emits `gameOver {winner}` + `announce victory|defeat`. No surrender, no timeout - the crystal is the only win condition.
- After `over`, every step just freezes positions; the wrapper's frame hook waits 2600 ms (`Cq`, 77036) then resolves
  `finished` with `{kind:"finished", state, endTime}` (77236-77240). Quit path resolves `{kind:"quit"}`.
- Result screen `QH` (63268) reads state directly: `heroes` (heroId, isPlayer, team, level, kills/deaths/assists, cs,
  goldEarned, dmgDealt, dmgTaken, dmgTower, items[6]), `teams` (kills, towersDestroyed, gold), `winner`,
  `endTime ?? time`. No separate summary payload is built.
- Player commands `Aj` (75163): buy/sell/autoBuy anytime; move (dir), moveTo, stop, attack (targetId), cast - only alive.
  Invalid player actions emit `reject {unitId, reason}` (reasons: "full", "gold", "no_target").

### 7. Determinism and RNG
- RNG class `om` (75396): mulberry32-style with golden-ratio increment: `s += 1831565813`, mix via imul/xor shifts,
  output in [0,1). Methods next/range/int/chance/pick, `fork()` = new om from `(floor(next()*2^32) ^ 2654435769) >>> 0`.
- Stream 1: `sim.rng = new om(config.seed)` - drives per-tick update-order coin, crit rolls, and any helper using
  sim.rng (seeded determinism for combat outcomes).
- Stream 2: `new om((seed ^ 1540483477) >>> 0)` (76634) - one `fork()` per hero bot view (76635): bot aim jitter and
  bot decisions live on per-hero streams, isolated from sim RNG.
- Replay parity: same seed + same command sequence + same JS float math = identical sim. Ordering is fully specified:
  per-tick unit update order alternates forward/reverse from the RNG coin; grid iteration is reverse insertion order;
  separation pairs process only `l.id > a.id`; scheduler is stable (seq counter) for equal times.
- Caveat: bot think uses `view.rng` consumed at think time, which depends on think schedule (deterministic) but bot
  policy internals (AI lane) also read live state; any change there changes parity. Default seed `qq()` (77530) mixes
  Date.now and Math.random; `?seed=` URL param forces it (77390-77394, uint32).

## Gotchas

- `state.units/heroes/projectiles/areas` are LIVE references to sim arrays; `state.map` is the shared static map def.
  Copying state for a replay payload will include functions (config) and non-enumerable fields are dropped silently.
- `rt`/`h`/`m`/`mon` are non-enumerable (`G0`) - JSON.stringify(unit) drops movement/combat state. A serializer must
  handle them explicitly.
- Hero attack `vsStructure`/`vsMinion` are both 1 (only minions have towerMult; towers have minionMult 1.4 on minions).
- Crit is rolled per basic attack from `sim.rng` and never applies to structures; estimate fn `S1` uses average crit.
- The "10-minute" respawn scaling starts at 600 s but structure vulnerability / minion boost start at 660 s (`Qd.start`).
- Core is targetable only once ANY lane's t3 tower is destroyed - not all three.
- Team gold includes startGold at construction and all credited gold; team.gold is not reduced by spending.
- `emit` clears ALL events when the array reaches 50k - a real (if unlikely) event-loss edge under fast-forward.
- Minion "helping" aggro (attacker-of-hero priority) persists while the aggressor stays in range, with hysteresis
  (`helping` flag); heroes are ignored as targets when the minion is > 9 units off-lane.
- Monster epic units (drake/colossus) have weight 0 (no separation) and are immune to all CC except slow.
- Blessing (`star_colossus`) is team state `blessingLeft` (a timer), while per-hero it is the `star_blessing` buff kept
  refreshed in `Cj`; minion buff is a stats recalc, not a buff record.
- Towers keep attacking a fleeing hero only while that hero dealt hero damage within 2 s; otherwise they fall back to
  minions immediately (aggro is not sticky beyond that window).
- Fast-forward (`?speed=` up to 64, `Oq`) changes loop budgets only, not sim math; sim stays deterministic at any speed
  (inferred from code: speed only scales accumulated dt).

## Data-vs-Logic verdict list

DATA (literal tables, extract verbatim):
- `Y6` minion stats (lines 1-69), `v0` wave config (71-78), `K6` tower tiers (79-116), `yr` tower rules (117-122),
  `eo` core (123-134), `Xm` fountain (135-138), `yn` jungle/buff config (139-163), `rn` monster stats (164-274),
  `va` economy (275-291), `Qd` pacing (300-304), `ui` vision (305-313).
- `ea` summoner spells (4311-4335); hero defs `Se` base/growth/basicAttack (3611-4278, shared with hero lane);
  item stats `ln` (items lane).
- Map geometry 37304-37508: bound/half, lane waypoints (`Gz`), laneWidth, bases (core/fountain/spawns/minionSpawn),
  tower positions (`a_`), wall polys (`Oz`, 4-way mirrored), bushes (`Bz`, `n_`), camps (`Hz` + `$z` with firstSpawn/respawn).
- Numeric constants inline in logic worth capturing as data: tick rate 30 (33398), event cap 5e4, bot think 0.2 (76526-76528),
  minion/monster windup 0.35 (71944), attack-windup cap 0.7 (71945), separation consts (73159-73166, 73228-73230),
  query radii 8/7/2.5 (74766-74768), camp aggro consts (73695-73698), tower think 0.1 (74146), fountain tick 0.5 (74147),
  cdr cap 0.4 / pen cap 0.8 / as cap 2.5 / ms floor 1.2 / slow cap 0.9 (73447-73450, 73532), sell/upgrade ratio 0.6 (60483).

LOGIC (must re-express):
- `wq.step` pipeline and ordering (76642-76682); `kq`/`Sq` loop budgets (76782-76892); wrapper `Uq` (77073).
- Factories `KV/ZV/QV/JV/tW` (72903-73146) - the hp/adPerMin scaling and ramp formulas.
- Damage pipeline `Bo` + shield drain `uj` + mitigation (74287-74358, 74745); basic attack chain `Gm/ij/$m/rj/sS`
  (74417-74566); crit/lifesteal/ember rules.
- Buff system `Wn/Vf/hj/Va/uj/iS` (74567-74764) incl. merge/stack semantics and CC immunity matrix.
- Targeting: `dS/B3/Mj/kj` (74850-74922) hero priority classes; `pS` minion AI (75339); `WW` tower AI (74162);
  `zW` monster leash/breath (73592-73892 region); vision `x6` (72429).
- Movement: `NV` clearance field + A* (71958-72428), `rf/tV` lane projection (69999-70110), path/chase/slide/stuck
  (73168-73290), dash (73316-73397), separation `hW` (73404).
- Economy distribution `D0/MW/NW/wW/qW` (73536-73694, 73894-74235) with share windows and announce keys.
- Leveling `f5/lm/Z6/nm/bW` (4279-4290, 4337-4358, 293, 73562-73578); respawn `wS/Rj` (297, 75205).
- Lifecycle: waves `Fj/Nj/zj` (75287-75337), invuln chain `nS` (74150), core death `XW` (74237), fountain `YW` (74252),
  end-of-match resolve (77236-77240).
- RNG `om` + fork discipline (75396-75420) and seed derivation (76562, 76634).
