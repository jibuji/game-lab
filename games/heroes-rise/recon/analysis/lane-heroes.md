# Lane report: heroes and abilities (Starfall / 星陨战纪)

Source: `C:\Users\T14P\AppData\Local\Temp\xm-recon\main.pretty.js` (77826 lines). All line numbers refer to this file.
Scope: the 5 playable heroes, their 4 ability slots each, the cast framework, summoner buttons, and a data-vs-logic verdict.

## Overview

- Hero registry: `kr = ["panyue","chijin","xingli","fengling","yeque"]` at L3610. Data object `Se` L3612–4261.
- ID mapping (corrects the task brief's guesses):
  - `panyue` = 樊哙 (tank 坦克, bot lane, difficulty 1) — NOT 荆轲
  - `chijin` = 程咬金 (fighter 战士, top lane, difficulty 2)
  - `xingli` = 王昭君 (mage 法师, mid lane, difficulty 2)
  - `fengling` = 李广 (marksman 射手, bot lane, difficulty 2)
  - `yeque` = 荆轲 (assassin 刺客, jungle 打野, difficulty 3)
- Per-hero record shape (all 5 identical): `id, name, title, role, roleName, lane, difficulty, lore, tips, attackType, radius, base, growth, basicAttack, passive, skills {s1, s2, ult}, build, palette, look`.
- Skill record shape: `slot, name, brief, tags, desc (with {placeholder} tokens), maxLevel, cooldown[], manaCost[], cast {type, range?, width?, angle?, radius?}, values {...}, castTime`.
- Cast types used: `direction` (line skill, range+width), `cone` (sector, range+angle), `position` (ground AoE, range+radius), `target` (unit lock, range), `self` (radius).
- Levels: max hero level `eh = 15` (L4277). s1/s2 maxLevel 6, ult maxLevel 3. Per-rank arrays are indexed `level-1` (getter `Nh`, L4292).
- Skill points are NOT manual: `lm(level)` (L4279–4290) deterministically allocates — ult point at levels 4/8/12, otherwise s1/s2 alternate (s1 first, each capped 6). Applied by `vW` (L73550) on every level-up for players and bots alike. `manaCost` and `cdMax` re-derived per level.
- Stat derivation `f5` (L4337–4358): `stat = base + growth*(level-1)` for hp/mana/ad/armor/mr; `attackSpeed = base.attackSpeed * (1 + attackSpeedPct*(level-1))`; hpRegen +0.6/level, manaRegen +0.2/level; moveSpeed/attackRange flat; `critDamage` base 2; ap/cdr/lifesteal/crit start 0 (items add).
- Description strings interpolate via `US` (L4304): `{damage}` joins per-rank arrays with "/" (e.g. `220/275/330/385/440/495`), `{adRatio%}` prints `80%`. This matches the hero-select text in the task brief.
- Hero-select UI (stats list, radar, ability cards, per-rank cd/mana) renders from `Se` directly: L62383–62437; ability detail renderer `T` L62361; radar ratings table `hH` L61539–61577 (survive/damage/control/mobility/ease per hero, 0–10 floats).
- Tag label map `Br` L4267–4276 (dash 位移, control 控制, slow 减速, burst 爆发, dot 持续伤害, shield 护盾, heal 回复, buff 增益); slot labels `I2` L61975 (passive 被动, s1 一技能, s2 二技能, ult 大招); keys `MH` (Q/E/R); summoner order `SH = ["flash","heal","recall"]` L61986.

## Hero-by-hero

All "impl" ranges are the runtime handlers (`tu(heroId, {...})` hero hooks + `Oi(heroId, slot, {...})` skill handlers) registered L75740–76432. The passive lives in the `tu` hooks, not in a separate passive slot.

### 1. panyue 樊哙 — 鸿门闯帐 (tank, melee, radius 0.75) L3612–3740

Base (L3624): hp 3650, mana 440, ad 158, armor 120, mr 70, attackSpeed 0.80, moveSpeed 5.6, attackRange 2.3, hpRegen 11, manaRegen 3.2.
Growth (L3636): hp +330, mana +100, ad +9.5, armor +24, mr +9, attackSpeedPct +0.015/level. Basic attack windup 0.38 (L3645).

Passive 覆盾震地 (L3648–3658, impl L75745–75765): every 3rd basic attack deals bonus magic damage `4% of own maxHp` and slows 30% for 1 s. Stack buff `panyue_passive` maxStacks = hits-1 = 2, duration infinite; third hit consumes stack, emits fx `panyue_passive_hit`, applies slow.

s1 侧盾闯帐 (L3661–3683, impl L75766–75803) — dash + knockup.
- Shape: `direction`, range 7.5, width 2.2; dashSpeed 22; collision radius = width/2 = 1.1, hits enemy HEROES only, stops at first hero hit (`onHit: () => !0`).
- Impact (fires at dash end unless interrupted): circle radius 2.6 around caster, damage `[240,300,360,420,480,540]` + 60% AD, physical, knockup (`airborne` buff) 0.75 s.
- CD `[9,8.6,8.2,7.8,7.4,7]`, mana `[50,55,60,65,70,75]`. castTime 0.1 but `lockTime: 0` — control lock is the dash itself (7.5/22 ≈ 0.34 s).

s2 拥盾怒目 (L3684–3706, impl L75804–75841) — self shield + AoE slow.
- Shape: `self`, radius 4.5, instant.
- Shield `[300,390,480,570,660,750]` + 9% maxHp, 4 s (key `panyue_s2`, merge replace). Buff `panyue_bulwark` marks the aura; a follow zone `panyue_s2_aura` (radius 4.5) is removed when the shield buff is removed.
- AoE magic damage `[120,160,200,240,280,320]`, slow 35% for 2 s (key `panyue_s2`).
- CD `[11,10.6,10.2,9.8,9.4,9]`, mana `[60,65,70,75,80,85]`. castTime 0.2.

ult 跃盾砸阵 (L3707–3730, impl L75842–75901) — leap + big knockup + zone.
- Shape: `position`, range 9.5, radius 4.5; leap travel time 0.65 s (`leapTime`), telegraph zone shown at destination.
- Immunity: `unstoppable` buff for leapTime+0.1 s (L75884).
- On "arrived" landing: circle radius 4.5, damage `[400,600,800]` + 6% maxHp, physical, knockup 1 s. Then zone `panyue_ult_fissure` 3 s, tick 0.25 s, each tick slows 40% for 0.5 s (L75875: value = `slow` 0.4, duration hardcoded 0.5 s `iq`).
- CD `[50,45,40]`, mana `[100,110,120]`. castTime 0.65.

### 2. chijin 程咬金 — 混世魔王 (fighter, melee, radius 0.62) L3741–3866

Base (L3753): hp 3450, mana 430, ad 172, armor 104, mr 55, attackSpeed 0.90, moveSpeed 5.8, attackRange 2.3, hpRegen 9, manaRegen 3. (This is the "生命 3450 / 物攻 172 / 攻速 0.90 / 移速 5.8" hero in the brief.)
Growth (L3765): hp +310, mana +95, ad +12.5, armor +21, mr +8, attackSpeedPct +0.022. Windup 0.33.

Passive 越砍越勇 (L3777–3788, impl L75904–75930): casting s1/s2/ult grants buff `chijin_ember` for 4 s (`window`). Next basic attack: `+80 (+50% AD)` bonus physical (via `modifyBasicAttack` → `bonus` field, added to main hit before crit? — added as `_i.bonus`, applied after crit multiplier in `rj` L74505), heals 5% maxHp on hit, consumes buff, fx `chijin_passive_hit`. This is the "三板斧 combo": skill → empowered axe.
Extra hooks: `statMods` applies `chijin_blaze` AS bonus; `onTick` re-plays the "spin" anim during ult.

s1 拦腰一斧 (L3790–3811, impl L75931–75951) — cone burst + slow.
- Shape: `cone`, range 5.5, angle `110°` (stored as radians via `110 * Ry`, L3802). Sector hit test `$j` (L75553) includes unit bodies that partially overlap the cone (angle tolerance `asin(radius/dist)`).
- Damage `[220,275,330,385,440,495]` + 80% AD, physical, slow 30% for 1.5 s.
- Timing: castTime 0.25; actual damage fires 0.1 s after cast (`E0 = castTime * UG`, `UG = 0.4`, L69213/L72358? — UG at L69213, `E0` L69215; `B6 = E0("chijin","s1") = 0.1`).
- CD `[6.5,6.2,5.9,5.6,5.3,5]`, mana `[40,44,48,52,56,60]`. (The "冷却 6.5~5 秒, 消耗 40~60, 距离 5.5 米" in the brief = this skill.)

s2 半路杀出 (L3812–3834, impl L75952–75985) — dash + AS buff.
- Shape: `direction`, range 5.5, width 2, dashSpeed 24; dash collision radius 1.0, hits ALL enemies on path (heroes, minions, monsters), does NOT stop on hit.
- Damage `[150,190,230,270,310,350]` + 50% AD, physical, per enemy on path.
- Self buff `chijin_blaze`: attack speed `+40/44/48/52/56/60%` per rank (`asBonus` array), 4 s.
- CD `[10,9.5,9,8.5,8,7.5]`, mana `[50,54,58,62,66,70]`. castTime 0.05, lockTime 0.

ult 抡圆了砍 (L3835–3857, impl L75986–76031) — spin channel-while-moving.
- Shape: `self`, radius 4.2. Duration 3 s, tick 0.3 s → 10 ticks (count = `Math.round(duration/tick)` L75993, tick loop capped by `r >= a` L76017).
- Per tick: circle radius 4.2 around caster (zone `chijin_ult_spin` follows caster), damage `[100,150,200]` + 45% AD, physical. First tick at `firstTick = castTime` (0.1 s).
- During spin: removes existing `slow` buffs (`qj(t,e,["slow"])` L76001), gains slow immunity (`chijin_spin` is in the `cj` set → `Vf` sets `slowImmune`, L74567–74569), `dmg_reduction` buff 30%, and `disarmUntil = now + 3 s` (L76007 — cannot basic attack, CAN move; anim "spin").
- CD `[42,38,34]`, mana `[100,110,120]`. castTime 0.1, lockTime 0 (free to move immediately).

### 3. xingli 王昭君 — 落雁出塞 (mage, ranged 7.5, radius 0.58) L3867–3998

Base (L3879): hp 3100, mana 520, ad 150, armor 80, mr 50, attackSpeed 0.85, moveSpeed 5.5, attackRange 7.5, hpRegen 7, manaRegen 4.2.
Growth (L3891): hp +225, mana +125, ad +8, armor +14, mr +6, attackSpeedPct +0.01.
Basic attack is MAGIC damage with projectile `xingli_basic`, speed 24, windup 0.3 (L3899–3904).

Passive 余音三叠 (L3905–3917, impl L76037–76053): every skill hit adds a `xingli_mark` stack on the victim (5 s, max 3). On the 3rd stack: consume all stacks (`fj`), magic damage `6% of target maxHp` (capped 300 vs non-heroes, L76050–76051), stun 0.75 s, fx `xingli_passive_burst`. Hook is `onSkillHit`, fired from the damage pipeline `Bo` L74350–74355 (kind "skill" only), so ult waves and s1 pierce hits each add one stack.

s1 一弦穿云 (L3919–3939, impl L76054–76085) — piercing line projectile.
- Shape: `direction`, range 12, width 1.3 (projectile radius 0.65), speed 26, `pierce: true` (hits everything on the line).
- Damage `[280,350,420,490,560,630]` + 55% AP, magic, per target.
- Fires after delay 0.08 s (`E0("xingli","s1") = 0.2*0.4`). CD `[6.3,6,5.7,5.4,5.1,4.8]`, mana `[50,55,60,65,70,75]`.

s2 回环收弦 (L3940–3963, impl L76086–76118) — delayed AoE pull.
- Shape: `position`, range 9, radius 3.4. Telegraph + `xingli_s2_well` zone for 0.6 s (`delay`).
- Burst: damage `[260,325,390,455,520,585]` + 50% AP, magic; then each enemy pulled toward center (forced move, distance `pull` 1.6 m, speed 14, L75658 `Yj` → `dW` L73341) and slowed 45% for 2 s.
- CD `[11,10.6,10.2,9.8,9.4,9]`, mana `[70,75,80,85,90,95]`. castTime 0.25.

ult 雁落平沙 (L3964–3989, impl L76129–76178) — multi-wave AoE.
- Shape: `position`, range 11, radius 5.2. Telegraph 0.5 s (`delay`), then zone `xingli_ult_storm` 2.5 s (`duration`), wave interval `duration/waves = 0.5 s`.
- Waves: 5 (`waves`). First wave immediate after telegraph; `onTick` fires 4 more (counter `f`, capped at `waves`, L76162–76174).
- Per wave (helper `G6` L76129): damage `[160,230,300]` + 30% AP, magic, to all in radius 5.2 + slow 30% for 1 s; plus 3 decorative meteor VFX (`xingli_meteor`, visual radius 1.7 m) at random points inside the zone (`lq` L76120: uniform disc, max offset radius−0.85).
- Each wave goes through `zh` → `Bo(..., "skill")` → `onSkillHit` → one 余音 stack per wave.
- CD `[48,43,38]`, mana `[120,130,140]`. castTime 0.4; aim lead = delay+0.2.

### 4. fengling 李广 — 汉之飞将 (marksman, ranged 8.2, radius 0.58) L3999–4132

Base (L4011): hp 2900, mana 440, ad 168, armor 78, mr 50, attackSpeed 0.95, moveSpeed 5.5, attackRange 8.2, hpRegen 7, manaRegen 3.
Growth (L4023): hp +205, mana +100, ad +13, armor +14, mr +6, attackSpeedPct +0.03 (highest AS growth). Basic attack: physical projectile `fengling_basic`, speed 30, windup 0.28.

Passive 猿臂连射 (L4037–4050, impl L76182–76197): basic-attack HIT grants a `fengling_gale` stack (max 5, 3 s). Per stack +6% attack speed (`statMods`). At 5 stacks: +10% moveSpeed, and basic attacks get `+20 (+4 per hero level)` bonus physical damage (`modifyBasicAttack` → `bonus`).

s1 白羽没石 (L4052–4075, impl L76198–76229) — heavy line arrow.
- Shape: `direction`, range 14 (longest skill in the game), width 1.3, speed 32, projectile `pierce: true`.
- vs non-hero: damage × 0.6 (`minionRatio`), projectile continues. vs first enemy HERO: full damage `[280,350,420,490,560,630]` + 100% AD, physical, slow 30% for 1.5 s, projectile dies (onHit returns true).
- Fires after delay 0.12 s (castTime 0.3 × 0.4). CD `[8,7.6,7.2,6.8,6.4,6]`, mana `[50,55,60,65,70,75]`.

s2 飞将腾身 (L4076–4097, impl L76230–76258) — escape flip, no damage.
- Shape: `direction`, range 5, dashSpeed 26, `aim: "facing"` (no auto-aim: direction = current movement/facing vector, L74973 `Tj`).
- On landing: `haste` buff +20% moveSpeed for 2 s, plus `fengling_crit` buff 4 s (`critWindow`): next basic attack is a forced crit (`s.forceCrit` → crit multiplier 2.0, L76188/L74504).
- CD `[9,8.5,8,7.5,7,6.5]`, mana `[40,42,44,46,48,50]`. castTime 0.05, lockTime 0.

ult 箭锁阴山 (L4098–4122, impl L76259–76303) — arrow-rain zone.
- Shape: `position`, range 11.5, radius 5. Telegraph 0.5 s, then zone `fengling_ult_rain` 3 s, tick 0.5 s → 6 ticks (initial immediate call `d(h)` L76299 + 5 onTicks capped by `o = Math.round(3/0.5) = 6`).
- Per tick: `[95,140,185]` + 40% AD, physical, to all in radius 5 + slow 35% for 0.8 s.
- CD `[50,45,40]`, mana `[110,120,130]`. castTime 0.4.

### 5. yeque 荆轲 — 易水壮士 (assassin, melee 2.2, radius 0.58) L4133–4260

Base (L4145): hp 3050, mana 440, ad 178 (highest), armor 88, mr 52, attackSpeed 0.92, moveSpeed 6.0 (highest), attackRange 2.2, hpRegen 8, manaRegen 3.
Growth (L4157): hp +250, mana +100, ad +13.5, armor +16, mr +6.5, attackSpeedPct +0.022. Windup 0.3.

Passive 一去不还 (L4169–4180, impl L76308–76319):
- `modifyDamageDealt` hook: damage to any enemy (except towers/core) whose hp < 40% of maxHp is multiplied by 1.18 (`bonus`).
- vs monsters: damage × 1.25 (`monsterBonus`). Both multipliers stack.
- `onTakedown` hook (called on the killer AND every assister, see kill credit `wW` L73645–73648): sets s1 cd = 0 and s2 cd = 0 (`O6`), heals 8% maxHp, grants `yeque_shadow` buff 3 s (visual shadow under the hero, L36152; HUD shows its timer, L9616).

s1 风萧易水 (L4182–4203, impl L76320–76350) — piercing dash.
- Shape: `direction`, range 6.5, width 2, dashSpeed 30; collision radius 1.0, hits all enemies on path, does NOT stop.
- Damage `[200,255,310,365,420,475]` + 100% AD, physical per enemy hit.
- If at least one HERO was hit: refunds 40% of s1's cooldown (`tq(e,"s1",refund)` L76346 — reduces remaining cd by `cdMax*0.4`).
- CD `[7,6.7,6.4,6.1,5.8,5.5]`, mana `[40,44,48,52,56,60]`. castTime 0.05, lockTime 0.

s2 引匕一掷 (L4204–4229, impl L76351–76393) — 3-blade fan.
- Shape: 3 independent projectiles, spread 16° apart (`dir + (i-1)*16°`, L76372), range 9, width 1 (radius 0.5), speed 26, non-pierce — each blade stops on the FIRST enemy it touches (minions block, mirroring `blockedByMinions` in the coach table).
- Damage `[165,210,255,300,345,390]` + 65% AD, physical per blade; a target hit by k blades takes `1 + (k-1)*0.5` × damage (`repeatRatio` 0.5, tracked via a Set L76366).
- Slow 35% for 1.5 s per blade hit.
- Blades launch after 0.06 s (castTime 0.15 × 0.4). CD `[8,7.6,7.2,6.8,6.4,6]`, mana `[50,54,58,62,66,70]`.

ult 卷尽匕现 (L4230–4250, impl L76394–76432) — vanish + blink-behind execute.
- Shape: `target` (enemy hero only), range 8. Resolution: `hS` picks the aimed unit, or the lowest-HP enemy hero in range (L75015–75026, helper `a5`).
- On cast: fx `yeque_ult_vanish` (map scroll), caster becomes `untargetable` for 0.35 s (`vanish`).
- On buff expiry (L76411–76429): aborts silently if caster or target is dead/no longer valid; else blinks to `behindTarget` (angle = target.facing + π, distance = target.radius + caster.radius + 0.3, position snapped by `nav.nearestFree`), fx `yeque_ult_strike`.
- Strike damage: `[340,510,680]` + 120% AD + `20% of target's missing HP` (`missingRatio`), physical, single target.
- CD `[40,35,30]`, mana `[100,105,110]`. castTime 0.35.

## Cast framework (input → validation → state → VFX/audio)

1. Input layer (L64064–64760):
   - Keys: WASD/arrows move; Space or J = basic attack (hold to repeat); Q/E/R = s1/s2/ult (press shows aim indicator, release casts toward mouse ground point via `g$` L64183); F = flash; G = heal; B = recall; P shop; Tab scoreboard. How-to text at L62590 confirms.
   - Touch HUD: skill buttons `st()` (L64452) with drag-to-aim (`state "aim"`, cancel zone), release calls `L(slot, solution)`.
   - Aim solution `bk` (L64117) + `g$`: direction/cone → `{dir}`; position → `{pos}` clamped to `range` × drag magnitude; target → `{targetId}` picked by cone/arc heuristic `C3` (L64077) or picked unit; self → no payload.
   - `L` (L64393) checks `skills[slot].level > 0` and dispatches `{type:"cast", slot, dir?, pos?, targetId?}`.
2. Order handling: `Aj` (L75163) routes act events; `case "cast"` → `hS`. Casting cancels attack orders and recall (`vy`).
3. Validation `hS` (L75082–75157), in order: skill exists + alive → level>0 else reject `disabled` → cd>0 reject `cooldown` → stunned, or silenced (summoners exempt, `em` L72400), or rooted while skill `movement:true` → reject `disabled` → mana < cost reject `mana` → busy (before `lockUntil` or dashing) → store as `pendingCast` for 0.6 s (`mj` L74770) → per-skill `canCast` hook → aim resolution.
4. Aim resolution `Ej` (L74995): `self` → caster pos/facing; `target` → explicit targetId else lowest-HP enemy hero in range+0.5; `direction`/`cone` → explicit dir else aim-point dir else target-lead dir else nearest-enemy dir (`a5` L74941: nearest hero by lowest HP, else nearest other unit); `position` → explicit pos else target-lead position, clamped to range. Lead uses target velocity (`H3` L74929) plus skill-specific `aimLead` (usually castTime×0.4) and `aimSpeed` (projectile/dash speed) — this is shared by bots and by the player's soft auto-aim when no explicit aim is given.
5. Commit: deduct mana, `cd = cooldown[level-1] * (1 - cdr)` (summoners use flat `ea[slot].cooldown`, NO cdr), face the aim, set `lockUntil = time + (lockTime ?? castTime)`, play `cast` anim, emit `skillCast` event, run hero `onSkillCast` hooks (chijin ember), call the skill's `cast(ctx)`. Rejections emit `{type:"reject", reason}` to the owning client (`Do` L74776).
6. Skill ctx passed to `cast()`: `{sim, caster, slot, level, def, origin, dir, targetPos, target, spec, range, radius, width, angle, val(name)}` — `val` reads per-rank arrays via `Nh`.
7. Primitives available to skill `cast()` (all under sim):
   - `Hm` dash (L73316): straight line, `speed`, `distance`, optional `onHit` collision with `hitRadius`+`filter` (return true = stop), wall-blocked unless `ignoreWalls`, `onEnd(reason)`.
   - `fW` leap (L73328): linear interpolation start→end over fixed duration, ignores walls, `onEnd("arrived")`.
   - `hy` blink/teleport (L73287): `nav.nearestFree` snap (used by flash and yeque ult).
   - `dW` forced move (L73341): knockback/pull displacement (xingli s2 pull via `Yj` L75658, speed 14).
   - `my` projectile (L74037): linear flight, `speed/radius/range`, `pierce` flag, `filter`, `onHit` returns true to die; homing variant (`OW` L74076) used for basic attacks.
   - `Zo` zone (L72725): ground area with `radius`, `duration`, optional `follow` unit, `tickInterval` + `firstTick`, `onTick/onEnd`; used for telegraphs, auras, fissure, storm, rain, spin.
   - Queries: `Pr` circle (L75537, radius includes target body radius, sorted by distance) and `$j` sector (L75553). Enemy filter `ia` (L75530): excludes same team, untargetable (`cy`), towers/core unless `structures:true`, heroes-only option.
8. Buff/CC system: `Wn` (L74650) creates/merges buffs (`id`, `key`, `value`, `stacks`, `duration`, `tickInterval`, hooks onTick/onExpire/onRemove; merge modes: `replace`, longer-time wins, larger-value wins). CC ids: `stun`, `airborne` (knockup — also cancels dashes/casts), `root`, `silence`, `slow`, plus `haste`, `attack_speed`, `shield`, `untargetable`, `unstoppable`, `dmg_reduction`, `recall`, `restore`. `Vf` (L74598) recomputes runtime flags; `iS` (L74571) is the immunity table (epic monsters immune to all CC except slow; spinning chijin immune to slow via `cj` set). Shields absorb in `uj` (L74745): shortest-timeLeft shield first.
9. Damage interface: skill damage calls `zh` → `Bo` (L74287). Pipeline: `modifyDamageDealt` hero hooks (yeque passive) → team blessing → `modifyDamageTaken` → structure backdoor/ramp → `dmg_reduction` buffs multiply (floor exists) → mitigation `amount × 600/(600 + res×(1−pen))` for physical (armor) and magic (mr); `true` bypasses → shield absorb → hp loss → `damage` event → `onDamageTaken` hooks → for `kind:"skill"`, `onSkillHit` hooks (xingli passive) → lifesteal only on `kind:"basic"`. Skill damage never crits (crit flag only set by basic attacks).
10. Basic attacks: windup = min(1/attackSpeed, cap) × `basicAttack.windup` (L74435–74439); on completion ranged heroes fire a homing projectile (`FW` L74464) else instant hit; final math `rj` (L74495): `modifyBasicAttack` hooks build `{mult, bonus, bonusPhysical, bonusMagic, bonusTrue, forceCrit, noCrit}` → crit roll (`critChance`, ×`critDamage` 2.0) → `ad × mult × crit + bonus` as main hit + separate proc hits for bonusPhysical/bonusMagic/bonusTrue → red-buff `ember_might` burn+slow → `onBasicAttackHit` hooks (passive stacks/consumption).
11. VFX/audio flow: sim emits events (`skillCast`, `damage`, `heal`, `projectileSpawn/Hit/End`, `areaSpawn/End`, `fx`, `reject`). Sound synthesis programs are literal data: basic attacks L2063–2357 (`atk_*`), casts L4410–4605 (`cast_${heroId}_${slot}` resolved at L9333), fx L4608–5422 (`fx_*`, incl. `yeque_refresh` L5422), areas L5508–5721 (`area_*`); loudness mix table L5722+. Client only plays sounds for events it can see (fog-of-war check L9334).

## Summoner-like HUD buttons (通用技能)

Data table `ea` L4311–4335; implementations `ly()` L75464–75528; keys L64691–64704; shared cast shapes `jk` L72384 (flash = direction range 5).

- F 闪现 flash: instant blink up to 5 m toward aim, snapped by `nav.nearestFree` (can cross thin walls — nearestFree search). CD 110 s. No cost.
- G 疗伤 heal: `restore` buff 5 s, ticks every 0.5 s, restores total 30% maxHp + 30% maxMana. Interrupted only when damaged by an enemy HERO or STRUCTURE (checked in `Bo` L74342). CD 60 s.
- B 回城 recall: `recall` buff 5 s channel; on full channel teleports to spawn (`Bj` L75456). Interrupted by moving, attacking, casting, stun/knockup, or taking damage. CD 1 s (effectively none).
- All three occupy skill slots in the same `skills` map (`R6` L74765) and flow through the same `hS` pipeline; they never get CDR and cost no mana. The hero-select screen lists them with "通用技能 · 冷却 N 秒" (L62423).
- 空格/J attack button: no skill — issues an attack order; target auto-picked (lowest-HP hero in range first, else minions/towers/monsters, `a5`/`kj` L74909).

## Gotchas

1. ID naming: `panyue` is 樊哙; 荆轲 is `yeque`. Ability sound ids in the bundle follow these two ids (`cast_panyue_*`, `cast_yeque_*`).
2. `UG = 0.4` (L69213): delayed-damage helpers `E0(slot) = castTime × 0.4`. Used both as AI aim-lead and as the REAL damage delay (`Wm` scheduled task). Chijin s1 hits at 0.1 s, xingli s1 launch at 0.08 s, fengling s1 launch at 0.12 s, yeque s2 launch at 0.06 s after cast.
3. `Wm` scheduled damage is cancelled only if the caster dies — a stun during the delay does NOT cancel the damage (default `s=false`, L75674).
4. Dash skills set `lockTime: 0` — the hS cast lock is 0; the movement lock is the `rt.dash` state itself (hS refuses new casts while `o.dash !== null`, L75094). A pending cast is buffered 0.6 s and fires after the dash.
5. Sector test `$j` is forgiving: a unit counts as inside the cone if `acos(dot) ≤ angle/2 + asin(min(1, radius/dist))` — bodies straddling the edge are hit.
6. Xingli ult wave count: 1 immediate wave + onTicks capped at 5 total; a naive tick×duration reading would double-count.
7. Panyue ult AoE fires only on leap "arrived" — if the leap is interrupted (stun can't happen, he is unstoppable; but death can) nothing lands; the telegraph zone is then removed early.
8. Yeque ult is the only `target` cast; if the target dies during the 0.35 s vanish, the skill deals nothing but the CD was already paid.
9. Fengling s2 uses `aim: "facing"` — its direction comes from movement input or facing, never auto-aim; all other direction skills soft-auto-aim at enemies when the player gives no explicit direction.
10. Chijin ult: disarm for its own duration (no basic attacks), can move, immune to slow (both cleanse + immunity), damage ticks continue while moving; tick damage caps at `Math.round(duration/tick)`.
11. CDR applies only to hero skills; summoner CDs are flat. Mana regen/hp regen grow per level (+0.2/+0.6 per level).
12. Skill levels are auto-allocated (`lm`); there is no manual skill-point UI — rank arrays map to hero level, not to button presses.
13. `kr.flatMap(n => [Oa[n].s1, ...])` (L69530) is dead code — the coach mirror table `Oa` (L69281–69529) must be kept in sync manually if re-implemented.
14. Xingli's basic attack deals MAGIC damage (rare for a marksman-style hero); fengling's is physical.
15. Pull (`xingli_s2`) uses speed 14 m/s for 1.6 m — the pull value is a distance, not a duration.
16. Coach/AI tips text `GH` (L62937) restates several numbers in prose (1.5 s bush reveal, 5 s recall, ~30% last-hit gold share, xingli 3-stack stun, yeque 40% execute threshold) — a good cross-check.

## Data-vs-Logic verdict

Literal DATA (extractable verbatim as JSON, no code semantics needed):
1. `Se` hero table L3610–4261 — all base/growth stats, per-rank cooldown/mana/damage arrays, cast shapes, descriptions, tags, builds, palettes, lore. Fully self-contained.
2. `ea` summoner table L4311–4335 (channel/cd/ratios/range).
3. Slot/tag/label maps: `Br` L4267, `I2`/`MH`/`kH`/`SH` L61975–61987, `J8` summoner cast shapes L60584.
4. Radar ratings `hH` L61539–61577.
5. Skill priority orders `OG` L69532 and telegraph kinds `BG` L69538.
6. Audio recipes: `atk_*` L2063–2357, `cast_*` L4410–4605, `fx_*` L4608–5422, `area_*` L5508–5721, mix table L5722 — literal synth parameters, but they need the synth engine (At/Or/ja/Si helpers) to be usable.
7. UI strings (role briefs, difficulty stars, tips) scattered in the hero table + `GH` L62937.

LOGIC (must be re-expressed as code; numbers already live in `Se.values`):
1. Skill implementations L75745–76432 (per-hero `tu`/`Oi` handlers) — the real behavior: dash collision rules, delays, stack consumption, blink positioning, tick caps.
2. Cast pipeline `hS`/`Ej`/`Sj`/`Do` L74925–75157 + input layer L64064–64760.
3. Primitives: `Hm`/`fW`/`dW`/`hy`/`my`/`Zo`/`Pr`/`$j`/`ia` (L72725–75600).
4. Buff system `Wn`/`Vf`/`iS`/`uj` L74567–74764 and damage math `Bo`/`rj`/`sS` L74287–74561.
5. Level allocation `lm` L4279, stat derivation `f5` L4337, per-level cost/cd recompute `vW` L73550.
6. Coach mirror `Oa` + `bi` template L69228–69529 (derived from `Se` + literal roles/CC lists — semi-data, but expresses behavior contracts worth porting).
7. Knockup/pull/stun helpers (`yS`/`Gj`/`tr`/`Vj` L75595–75636) — thin wrappers over `Wn`, but the CC-to-buff mapping matters.

One hero fully worked out above (all five actually carry full numbers). Shape statement: every skill = `cast` (shape) + `values` (per-rank arrays or constants) + literal impl block; every passive = `values` constants + 2–4 hero hooks.
