# Lane report: view / audio / UI / app shell (Starfall, main.pretty.js)

All line refs are `main.pretty.js` unless prefixed `index.html`. Identifiers are minified names as found.
Sim-lane facts (wq/Mq/Uq loop, 30 Hz, hero ids) are assumed from the other lanes and reused.

## Overview

- Game code = 1..9638 and 28960..77826. Vendored three.js r180 = ~9639..28950 (`G3="180"` at 9639).
- The view is a module pipeline: 4 modules `[terrain, unit-views, fx, overlay]` (`U8` at 58842) built against a
  shared render context. Menu/HUD are DOM layers injected around the WebGL canvas.
- Audio is fully procedural (WebAudio graph + 139 recipes) plus a speechSynthesis announcer (en).
- Everything is literal-data heavy: CSS blocks (26 `Jn(` template literals), SVG icon builders, color palette
  `Yt` (25924), audio recipes, music chord/melody tables, hero copy in `Se` (3611).
- `window.__moba` debug handle exposed at 77724 (app shell).

## View layer

### Render engine `RI` (class at 28705, render loop at 28953-28966)

- Renderer: `new WebGLRenderer({antialias:true, alpha:false, stencil:false, depth:true, powerPreference:"high-performance"})`
  (`SI` 28654). Renderer cached across sessions for context-loss reuse (`kh` global + `TI` fence sync, 28670-28690).
- Setup: `outputColorSpace = SRGB`, ACES tone mapping (`rL`), shadowMap type VSM? (constant `P1`; `pcf` option `V3`),
  clear color = env fog. Scene fog `Fog(fogColor, 42, 520)` (debug views: 600/3000).
- Camera: rig class `WL` (27482-27651). Base: pitch 46 deg (`p1`), fov 32 deg (`Bu`), distance 27.5 (`ab`),
  near 2 far 900. Narrow/portrait aspect interpolates fov up to 44 (`PL`) and pitch to 54 (`LL`), plus "tall"
  extra distance and pointer-look-ahead lead. Modes: follow (player), `setPeek` (minimap drag camera),
  `setTopView` (fov 30, pitch 89.9, `topHalf` 76), `setOverride` (debug/spectate), `setReach` (aim reach pan),
  `setTallFocus` (monster-proximity zoom-out), trauma-based camera shake (sin sum, decays 2.4/s, disabled by
  `cameraShake` setting). Bounds clamped to map +-57.5 by default, re-set from `state.map.bound`.
- GPU timer `XL` (27682): EXT_disjoint_timer_query_webgl2, segments shadow/scene/post, gated by URL
  `?gpuTimings=1` (`YL` 27778), logs Chinese "[moba] GPU ms/帧 ..." every 60 frames.
- Lights `sI` (27804): 1 directional "sun" (color env.sun, intensity 3.1, pos from normalized dir
  `as=(-0.66,1,0.36)`, shadow bias -5e-4, normalBias .06) + hemisphere (env.sky / env.bounce * ground 2).
  Quality scales shadow map size, radius, count of point lights.
- Light tint `iI` (27902): a 1x1 texture (`tLightTint`) bound around every render; used for team-of-view tinting.
- Post pipeline `bI` (28484): composer [renderPass -> bloomPass -> finalPass(grade)]. MSAA render target
  (`samples` per quality). Grade params at construction (28758): exposure .98, bloomStrength, saturation,
  vibrance, contrast, pivot, vignette .2, shadow/highlight tint, haze, desaturate (death), dim.
- Adaptive resolution (28967-28971): if avg frame > 1/26 s for 1.5 s windows, 3 consecutive slow windows ->
  resScale *= .85 (floor .6), resize; disabled under `navigator.webdriver`.
- Death tint: `setDeathTint` (28824) -> grade.desaturate/.dim, CSS `grayscale()` fallback filter when post off.
- Prewarm: full-scene `prewarm()` and staged generator `prewarmStages()` (28850-28952) that compiles programs,
  drives shader readiness, per-material variant renders, and shadow-map warmup with 10 ms time slices.
- Stats: fps (0.5 s window), drawCalls, triangles, gpu timings.
- `screenToGround` (28978): raycast onto y=0 plane, returns {x,y} ground coords. `worldToScreen` (28991):
  manual MVP transform, returns {x,y,visible}.
- Quality auto-detect `MI` (28625): GPU string probe `wI` (28612, WEBGL_debug_renderer_info), SwiftShader/llvmpipe
  -> low; mobile UA/coarse pointer + Adreno 3xx-5xx/Mali-4/T8xx/PowerVR or <=3 GB RAM -> low/medium; Intel
  non-Arc -> medium; else high.

### Quality table `xb` (28534-28610) — what each level changes

low: dprCap 1, no shadows, no post/bloom/grade, 0 point lights, foliage .5, groundDetail 0, motes .4,
props .5, sceneryRank 1, waterDetail 0, unitPatterns off, atmos 0, haze 0.
medium: dprCap 1.5, shadows 1024 pcfsoft, post+MSAA 2, bloom .4 (4 levels), grade on, 2 point lights,
foliage .75, groundDetail 1, motes .7, props .75, sceneryRank 2, waterDetail 1, atmos 1, haze .05.
high: dprCap 2, shadows 2048 pcf (radius 2), post+MSAA 4, bloom .55 (5 levels), 4 point lights, foliage 1,
groundDetail 2, motes 1, props 1, sceneryRank 3, waterDetail 2, atmos 2, haze .06.
HDR check `_I` (28531): EXT_color_buffer_float required else post/bloom/grade/msaa are stripped from effective
settings (`effective` 28774). Changing quality calls `applyQuality` (28784): shadow map, lights, fx kit caps,
grade bloom/haze, post build/teardown, and marks all scene materials needsUpdate.

### View module list and assembly (`qM` 29078, `PI` 29046)

- `qM(container, state, opts)` creates `RI`, an overlay div (absolute, pointer-events none), three scene layers
  `Ji` groups: terrain/units/fx (29084-29088), a frame record {state, alpha, dt, time, frame, playerTeam},
  `unitQuery` (getPosition/getHeight by unit id; heights per kind at `LI` 29009: hero 2.5, super/siege minion 2,
  minion 1.5, tower 8, core 7, monster 1.2+radius*1.6), aim-camera coupling (`w` pointer reach, `E` tall focus),
  and the `update(dt, alpha, ...)` entry `P` that updates every module then renders.
- `PI` is the staged builder: modules may expose `staged: generator fn` yielding progress 0..1; loader shows
  progress and yields to the event loop between steps (`Jc` 29024: MessageChannel when hidden, else rAF+50 ms).
- Modules (58742): `mU` terrain (staged generator `nw` 45009), `lB` unit-views (57983), `cz` fx (36260),
  `Nz` overlay (37225). Sync variant `II`/`yB`, async `PI`/`vB`. Battle wrapper `Uq` (77073) uses the async one
  with progress labels ("集结双方英雄…", "铺展星陨高原…", "点亮星辉与光影…", "布置战斗界面…").

### Terrain module `mU`/`nw` (45009-45301)

Reads sim map geometry (`state.map`: lanes top/mid/bot, river + riverWidth, walls polygons, bushes polygons,
bases (fountain, area, core), camps, bound) — geometry data at 37304-37508 per sim lane.
Steps (each yields progress): splat texture (768px, aniso) -> noise -> ground mesh `GF` (vertex-colored,
tri-planar, grass texture top layer) + water mesh `dU` -> cliffs from `map.walls` polygons (mesh builder
`$N` with niches, per-8 walls yield) -> border ring -> props: camps/bases builders (`_F`, `pF`), curbs,
scatter (grass tufts) -> scenery mesh -> bush reveal system (`PF`, per-unit pushers into reveal texture,
player reveals 3.4 radius; `lU` light tint bushes) -> glow decals + water ripples + AO blobs (towers r2.6,
cores r4.2) as decal atlas `TF` -> atmos (dust motes, fireflies by river, bush sparkles) `sN` -> misc.
Returns `terrain.heightAt/inWater/waterLevel` back into ctx (`n.terrain`).
Materials: `Qc({...})` custom toon-ish shader with ramp [x,y,z] steps, rim, wind, kicker, shadeTint from
`Yt.env.shadeRock`; ground has grass texture top + noise detail on medium+.
Camera ground-skip: `Q` = sky/void mesh shown when the camera ray escapes map bounds (debug/top views).

### Character models

- Builder class `Ls` (46230-47300): procedural mesh builder. State: paint(color,{c2,gloss,glow,team,ao,pattern,
  mat:cloth|leather|metal|crystal}), matrix stack, `sym()` mirror. Primitives: `lathe`, `tube`, `ball`, `box`,
  `crystal`, `extrude`, `sheet`, `torus`, `limb`, `bakeGrounding` (AO blob baked into vertex colors), `build()`
  -> {geometry with position/normal/color/fx/skin attrs + outline line buffer}. ~296 primitive call sites.
- Skeleton `Wa` (45310): named joints, bind/local positions, chains, `id(name)` lookup.
- Model registry `Gx` (57499): keys `hero:<id>` x5 (UU panyue 50348, AU chijin 48235, $U xingli ~47500s,
  PU fengling 49222, jU yeque 52212), `minion:melee|ranged|siege|super` (KU 52508, ZU 52778, QU 52984, JU 53207),
  towers `tower:<tier>:<team>` `Ec` (56754), cores `Yw` (57198), ruins `Xw` (57093), monsters x6
  (lO mossback 53543, fO abyss_drake 53957, pO glimwing 54791, yO ember_golem 55097, MO star_colossus 55663,
  CO frost_golem 56142). Fallback chibi `Md` (57544) for unknown keys.
- Each model def: {key, geometry, rig, height, radius, scale, stride, triangles, attach{head,chest,handR,handL,
  weapon,muzzle...}, blend(from,to)->dur, animate(pose, input, output)}.
- Hero animation: pose-library function (e.g. `FU` for panyue) holds stance/runArms/guard/atkA/atkB/slam/
  charge/leap/channel poses; `animate` switches on input.anim: idle|move|attack|cast_s1|cast_s2|cast_ult|leap|
  dash|spin|channel|dead; glow output pulses during attacks; variant parity flips atkA/atkB; passive slam
  via mode bit 1. Animator `of` (57536) blends poses (smoothstep), drives skeleton solve + chain simulate.
- Unit-views module `lB` (57983): per model key one GPU-skinned instanced batcher `ux(geometry, jointCount,
  maxInstances)` (instances: heroes 2, minions 24/12, towers 3, monsters 4 — `oB` 57957). Per unit: cached
  puppet (`of` + seed), team tint look `sh()`, selection/shield/decal buffers (`GO` 320-slot decal mesh,
  `jO`), outline draw-range trick per instance (`B` sets onBeforeRender drawRange for outline/xray passes,
  `eB` outline widths by quality). Player-marker ring, recall ring, blessing ring, shield bubble.
  Culled by distance (`Jr` focus radius); dead state -> `anim:"dead"` with dying timer.
- Portraits (menus/HUD/minimap) are NOT svg: `N8` (58785) renders the actual 3D model into an offscreen
  288px WebGL canvas (dedicated renderer, stage `I8(false)`, per-hero pose params `fB` 58503, camera framed
  on head via `attach("head")`), then composites onto 192px card via `l4` (58655: gradient bg, glow radial,
  diagonal lines, bottom shade) -> dataURL PNG, cached in `j1` Map, generated on idle callback (`F8`).
  Fallback (WebGL fail): `D8` (58654) canvas silhouette (ellipse body + accent head + first name char).
  `createHeroPreview` = `gB` (58684): live rotating 3D preview on a real canvas (hero select stage),
  fallback `mB` (2D canvas silhouette) when WebGL fails.

### VFX (`cz` fx module 36260-37225, kit `l8` 35213)

- Kit `l8`: particle system `rP` (capacity 2048/4096/6144 by quality `Qu` 35198, density scale .45/.7/1),
  ribbons `dP`, decals `OI` (fill ratio by quality `bb`), additive glow `aP` (held meshes per projectile/area),
  sprites `YD` (icon particles), unit anchors `WD` (id -> position/height/unit/visible resolution),
  timers, trackers (follow a unit), `n(count)` density-scaled spawn helper, `after(t, fn)` delayed calls.
- Subsystems in `cz`: `QD` projectiles (visual defs `Bb`: shape, mode, colors(team), intensity, echo count,
  ribbon trail; muzzle anchor heights; tower/core shots from attach point), `AP` areas (def table with
  create/update/end per visual; telegraphs, auras, zones), `rz` buffs/statuses (buff id -> view `oz`),
  `HP` ambience (water ripples, dust on dash-land, drake breath fire), `MP` aim preview (3 decal slots for
  position/direction/self/target aim kinds `wP`).
- Event consumption: `handleEvents(events, state)` (36368): filters by focus distance `Jr` and team visibility
  (`m` visibility gate: own team always, else unit/target anchor visible or point visible), then dispatch:
  `fx` events -> handler table `$D` keyed `fx_<key>`; projectileHit/End -> `QD.handle`; attack -> scheduled
  swing glow after windup for melee heroes; death -> hero/minion death bursts (`yD`, `vD`); monsterSpawn ->
  spawn ring `zP`; epicSlain -> big burst `FP`; damage (abyss drake magic) -> breath fire `PP`.
  `playFx` used for one-off; `setAim` feeds `MP`; death grade: player death desaturates scene to .82.
- `getStats()`: particlesSpawned, capacity, decals, projectiles, areas, statuses, drawCalls, particlesLive.

### Overlay canvas2D module `Nz` (37225-37304)

- Full-screen 2D canvas appended to `overlayRoot` (pointer-events none), DPR-aware.
- Text cache `fz` (canvas-rendered stroked text, cache 400), numeric font atlas `dz` (fixed charset
  "0123456789+-!" in italic 900 condensed font for damage numbers), bars `yz` (hp bars over units),
  floaters `Ez` (damage/gold/xp numbers rising), marks `Dz` (status marks above units).
- Update driven by fx-kit hooks (`u.hooks.push`, `onClear`).
- Toggles by settings flags: {bars, floaters, marks}.

### Minimap `mG` (66940-67545)

- Canvas2D, 172u square, two canvases: static terrain bg `r` (drawn once per resize at `A`): dark green radial
  ground, river polyline (blue, 2 strokes), 3 lanes (tan, 2 strokes), base areas + fountains (team blue/red),
  bushes (green polys), walls (dark polys with light stroke), vignette.
- Per-frame `mt`: draw bg -> camps (`B`: dot/triangle/diamond shapes per monster type `uG`, epic rings,
  respawn progress arc + countdown text sprites via `R` cache) -> minion dots (team colors, visibility gate
  `visible[team]`) -> structures (`G`: cores as diamonds 6.4u, towers squares 3.3u) -> camera frustum quad
  `et` (4 screenToGround corners) -> enemy heroes then ally heroes (circular portrait sprites `I` from
  portrait data URL, ring color team, player pulse + facing arrow `q`) -> peek ping line `rt` (dash-animated
  to target unit) -> pings `ct` (kill X / alert !, 3 expanding rings, lifetime `pG`).
- Interaction: right-click -> moveTo command; hold -> `setCameraPeek` (camera pans toward minimap point);
  release returns. `setGuide(target)` draws tutorial guide (coach module). Keyboard-less; `data-hud-hit`.
- Map data read: `state.map.{lanes,river,riverWidth,bases,bushes,walls,camps,bound}`, `state.camps` for
  respawn state, `state.units` for positions/visibility, `hero.facing` for player arrow.

## HUD surfaces (DOM builders, all under `sf-root sf-hud`)

Root builder at ~68930: `z("div","sf-root sf-hud")` + `sf-hud__field` + 15 components; mode class
`sf-hud--touch|sf-hud--kbm` (`A$` input auto-detects pointer type). Components (name -> builder -> lines):

- minimap `mG` 66940 (see above)
- topbar `DG` 68840: blue/red team kill plates, tower counts, clock (mm:ss), next-wave countdown chip,
  KDA+CS chip, gold chip, scoreboard button [Tab], pause/settings button [Esc]. Titles/tooltips are UI copy.
- feed `fG` 66833: kill/tower/dragon ticker list (top-left under minimap).
- banner `D$` 64898: big center announcements (victory/ace/epic slain...), aria-live polite.
- coach `oG` 66671: tutorial system. `q4` state machine (objectives, tips, `minimap.setGuide`), objective
  hints (B$), tip cards (eG), skip button ("已关闭新手引导，可在设置里重新打开"), yield flag ("is-yield").
  Tutorial enabled by settings.tutorial and not autoPlay.
- status `IG` 68571: bottom-left hero HUD: portrait (Zh), respawn countdown overlay, name+role badge,
  level, passive icon button, HP bar (fill/shield/trail/ticks/gloss + text), MP bar, XP bar, item slots x6,
  shop gold, stats tooltip (hover/click on `data-hud-hit` elements; full stat table with CDR cap note).
- skills `p$` 63954: 7 buttons order [recall, heal, flash, s1, s2, ult, attack]. Each: SVG face (`cH` -> hero
  skill icon `Ia`/summoner icon `K1`), cooldown radial (`--cd`), seconds text, mana/ban/lock marks, level
  pips (maxLevel per skill), tag chip (control/dash...), key label (`N2`: Q/E/R/F/G/B/Space per `z4`/`ea`),
  aim state (`is-aim`), cancel zone ("取消" ring when dragging aim), tooltips with cooldown/mana/desc
  (`h$` desc templating). Buff gates: stun/airborne -> forbid, silence -> forbid, recall/restore -> is-active.
- input `A$` 64291: unified pointer/keyboard input -> commands. Touch joystick (`sf-hud__joy`), WASD/arrow
  keys, right-click move/attack, skill press/hold/aim drag, `data-btn` mapping, mode switch on pointerType.
  Emits commands through `host.command` and aim through `host.setAim`/`screenToGround`.
- shop `AG` 67944: shop button [P], quick-buy row ("推荐 · 可购买"), auto-buy indicator, tab bar `wG` (shop
  categories `u4`), item grid (`Po` item icons = SVG), buy/sell via `n.actions`, gold check (`M1`), toasts
  ("已购买 X", block reasons `Rk`).
- scoreboard `bG` 67545: Tab-hold panel ("松开 Tab 关闭"), per-team hero rows with KDA/CS/gold/items,
  close button. Pin state via `setScoreboard(open, pinned)`.
- death `e$` 63574: grayscale backdrop (backdrop-filter w/ CSS filter fallback on `dimTarget`), "你已阵亡",
  respawn countdown ring, killer line (portrait + "敌方 X Lv.Y" or tower/core/monster/minion names),
  assists, low-HP vignette overlay, death tip ("阵亡期间金币照涨...").
- toasts `i$` 63632: transient messages (warn/info/good icons, dedupe by text).
- channel `a$` 63672: recall/other channel bar overlay.
- fps `o$` 63690: fps chip (settings.showFps).
- tips `l$` 63714: rotating gameplay tips (first 8 s), sourced from `GH`/`VH` pools (62937).
- Settings panel `ny` 61950 -> dialog `X8` (59736) + form `wH` (61801): quality segmented control (低/中/高
  + description `E4`), master/sfx/music volume sliders, showFps toggle, cameraShake toggle, autoBuy toggle
  (match mode; "卖了推荐装，本局已关闭" note), tutorial replay button, controls-help dialog `zH`, footer
  with version link. Same panel used in menu mode.
- CSS: injected per component via `Zn(name, css)` (58964) — 26 template literals: base `wB` 58974 (tokens +
  root), `TB` 59430 (theme vars), per-surface blocks (61664..68911). Fonts: PingFang/HarmonyOS/YaHei for zh,
  Trebuchet/Arial Black (`c3`) for numbers, "DIN Alternate"/Roboto Condensed on minimap.
- i18n note: ALL HUD/menu copy is hardcoded Simplified Chinese strings inside the builders (no locale table
  in the bundle). Icons are SVG strings. The site wrapper (game-lab repo) has its own i18n layer for the
  page shell, not for these strings.

## Menu flow (`I` loop 77744-77794, entry `Xq` 77534)

- Entry `Xq`: reads URL+hash params `Hq`, gets/appends `#app` div, sets up perf sampler `y0(240)`, error list
  (50 cap, ResizeObserver-loop filtered), session state {phase a: boot|menu|loading|battle|result|unsupported,
  world/state/renderer/hud/loop/config getters, audio, perf, settings, params, matches, errors, restart}.
- `F()` boot (77801): WebGL2 check `Rq` (76958) -> on fail: page-level error "无法启动星陨战纪" with 3-item
  fix list + "重新检测" button. Else start `I(n.skipMenu ? "direct" : "title")`, inject theme CSS `s1()`,
  idle-prewarm portrait of "chijin".
- `I(start)` infinite phase loop (token `l` + AbortController guard against stale runs):
  - "direct": {heroId: params.hero ?? "chijin", difficulty: params.difficulty ?? "normal"} (demo mode).
  - else phase "menu": `await $H(app, menuHost, {start, signal})` (62874): mounts `sf-menu-root` over an
    animated canvas2D backdrop `Kx` (59982: sky gradient, star arcs, meteors, ridges, motes; palettes
    menu/victory/defeat `d4` 59890) with title screen `BH` (62796: logo emblem SVG `FH`, name split chars,
    tagline "坠星召来历代英杰 · 5v5 对决", buttons 开始对战 / 新手引导 checkbox / 操作说明 / 设置, footer
    "1 名玩家 + 9 名 AI / 全部美术与音效均为程序化生成 / v0.1", Enter/Space to start) <-> hero select `RH`
    (62251: roster cards with portraits + role icons + difficulty stars, 3D preview canvas stage with rings,
    difficulty picker `hh` (easy/normal/hard labels+desc), skill detail tabs passive/s1/s2/ult, start button).
    Choice persisted in localStorage `starfall.lastChoice.v1` (`HH`/`I4` 62853). `start:"select"` skips title.
    Music set to "menu".
  - battle: `await Uq(C, choice, {seed: params.seed ?? qq(), autoPlay: params.auto, speed: params.speed,
    fastLoad}, guard)` (77073): builds sim `Mq(config)`, loading screen `XH` (63057: two team card rows with
    portraits/roles/lanes, VS badge, rotating tips `WH` (mixed `GH` + control-mode hints), progress bar with
    % + labels), staged view build + prewarm with progress, portraits prewarmed (`pH` + 30 s timeout), then
    HUD + loop start; returns session `{config, world, state, renderer, hud, loop, stage, finished}`.
  - `await session.finished` (loop lane resolves): kind "quit" -> dispose, phase menu ("title").
  - result: disposeHud, if tutorial && !autoPlay -> updateSettings({tutorial:false}); result screen `QH`
    (63268): win/lose banner (胜利/失败 + rays), team summary (kills, duration, towers), per-hero rows
    (portrait, level, KDA, CS, gold, dmg dealt/taken bars, tower dmg, 6 item slots, score, MVP/败方最佳
    badges), victory/defeat backdrop palette; returns "again" | "title" after await R(650 ms) gap.
  - "again" -> "select", else "title".
- menuHost `E` (77682): {getSettings, updateSettings, audio: DT director, portrait: cached xB dataURL,
  createHeroPreview: gB}.
- Settings model: defaults `dk` (61740): quality high, master .8, sfx .9, music .5, showFps false,
  cameraShake true, autoBuy true, tutorial true, objectiveHints true. Persisted as JSON in localStorage
  `starfall.settings.v1` (`hk`), merged over defaults (`yH` 61755), URL params override (`$q` 77498 keeps
  `saved` vs `current` and notifies subscribers). updateSettings -> DT.setVolumes + subscriber fan-out.
- Error handling `g` (77592): window error + unhandledrejection -> detail string (`o5`), runtime error dialog
  "出了点状况" with 重新开始 / 继续 (hidden if loop already dead); init failure -> page "启动失败" +
  重新载入. Loop errors -> fatal variant. `restart` `p` (77572): dispose session, abort, clear app, re-enter
  title (page reload if boot never completed).

## Audio engine

### Kit `RS` (884-993) — shared DSP assets

- ctor(ctx, seed=5370206). Deterministic PRNG `rnd()` (imul-based), `reseed(u32)`. canPan via StereoPanner.
- `noise(color)` -> 2.5 s mono AudioBuffer, colors "white"|"pink"|"brown": LCG per color (seeds 19088743 /
  38177486 / 20281789); pink = Paul Kellet filter; brown = leaky integrator; crossfade first 20 ms; RMS
  normalized to ES=.5; cached per color.
- `curve(amount)` -> WaveShaper tanh curve (1024, cached per 0.1 step).
- `wave(shape)` -> PeriodicWave, 40 partials (cached): "softsaw" alternating 1/l^1.45; "softsq" odd
  1/l^1.35; "glass" o=[0,1,.3,.09,.04,.015]; "reed" r=[0,1,.12,.55,.08,.3,.05,.14,.03,.06]; "string"
  sin(l*.13*pi)/l^1.2; default sin(l*.29*pi)/l^.85 alternating 1/.5. Native "sine|square|sawtooth|triangle"
  set osc.type directly (`setWave` L1).
- `impulse(dur, decay)` -> 2 ch reverb IR (2.4 s, 2), noise + early taps (L [.011,.019,.027,.041,.057],
  R [.013,.021,.031,.037,.061]), RMS normalized.

### Patch builder `L1` (994-1136) — THE primitive API a port must reproduce

Construct: `new L1(kit, outGainNode, t0)`. Fields: `pm` pitch multiplier (play() sets jittered pitch),
`dur` seconds (scaled durations), `tail`, `end` (computed stop time; `finish()` adds tail).
Helpers: `rnd()`, `rr(a,b)` random range. `env(param, {g=1, a=.002, h=0, d, lin?}, t)` -> attack/hold/decay;
default decay uses setTargetAtTime(d/5) + 6.7% cutoff ramp; returns end time.

- `osc({w, f, f1?, ft?, det?, a, h?, d, g, lin?, to?, t?, vib?, vr?, vd?})`: oscillator, wave by `w` (native
  names or kit.wave shapes), optional exponential freq ramp f->f1 over ft (default total dur), detune cents,
  optional vibrato LFO (freq vr=5.5, depth vib cents, delay vd=.12, ramp .15). Connects to `to` or patch out.
- `fm({...,ratio, idx, idx1?, idt?})`: osc() + modulator osc at f*ratio with idx*carrier-freq gain envelope
  (idx -> idx1 over idt), wired to carrier frequency param.
- `noise({k="white", rate?, flt?, fc=1000, fc1?, fct?, q=.8, ..., to?})`: looping BufferSource (random start
  offset), optional BiquadFilter (type flt: lowpass|bandpass|highpass; freq fc->fc1 over fct), gain
  compensated by `AS(color, flt, fc, q)` (872-883: per-type bandwidth loudness correction, cap 8).
- `ring(baseFreq, ratios[], {d, g, ...osc opts})`: bank of oscillators at baseFreq*ratio[i], decay/gain
  divided by (1+i*.45)/(1+i*.7).
- `scatter(count, t0, spread, fn(t, i))`: random sub-event placement.
- `filt(type, freq, Q=.8, dest?)`, `gain(v, dest?)`, `drive(amount, dest?)` (tanh shaper),
  `pan(v, dest?)` (StereoPanner, gain fallback), `lfo(dest, freq, depth, at, dur, f1?)`,
  `ramp(param, [[t,v]...], expGlide=true)` (exponential between positive pairs), `echo(delay, fb, mix, tail,
  dest?)` (feedback delay send), `sub(mix, fn(subPatch))` (bus with own gain), `finish()`.
- Frequency clamp `Ur` (861): 16..19000 Hz. Note freq `It(midi) = 440*2^((m-69)/12)` (860).

### Mixer `Ny` (8006-8155)

Graph: master gain -> destination. Compressor chain (threshold -9, knee 6, ratio 8, attack .003, release .2
`Kf`) -> post gain 1.13 (`JS`) -> soft-clip shaper `tT` (4097, .72 knee) * .5 -> master. Buses: sfxBus,
uiBus -> chain; musicIn -> musicLp (lowpass 20k, tone control) -> musicDuck -> musicVol -> chain; convolver
reverb (kit.impulse) fed by sfxRev / musicRev sends.
`play(key, {when?, gain?, lp?, pan?, pitch?, v?, dur?, prio?})`: recipe `r1[key]` (139 entries, 7982);
per-key per-group throttle (`gap`), polyphony cap per key (`poly`), global voice cap ZS=28 with priority
stealing (`steal` 8098); applies `VS` loudness map (5721: per-recipe gain, e.g. atk hits ~.5-1.2);
returns voice handle {stop(v), set(vol, pan)}. `note(dest, t)` -> bare L1 for music. `sweep()` GCs dead
voices/nodes every 60 ms (DT.pump). `setVolumes(master, sfx, music)` (Jl clamp), `fadeMaster`, `duck(v, for)`,
`setMusicTone(freq)` (dead-player music lowpass 700 Hz), stats {played, throttled, capped, stolen,
peakVoices}.

### Recipe table (139 entries, `At` wrapper 1138)

`At(cat, label, fn, overrides)` -> {fn, label, cat, bus:"sfx", loud:-20, rev:.12, gap:.045, poly:3, prio:1,
jitter:.03, len:.6, range:26, ...}. Groups (line ranges):
- zS 1425: ann_epic_spawn/victory/defeat (announcement stingers, cat 播报).
- FS 2062: 12 hero basic-attack sounds (atk_<hero>_swing/hit...; swing/hit pairs; xingli/fengling have
  charge+launch for projectiles).
- GS 4409: cast_* (18: cast_<hero>_<slot> for s1/s2/ult + cast_recall/heal/flash, cat 技能施放).
- XS 6016: fx_* (25: fx_panyue_s1_dash, fx_chijin_ult_tick, fx_xingli_meteor, fx_drake_breath...), plus
  system/status sounds inside same block (cat 技能特效/状态与系统): fx_heal, fx_shield_break, fx_level_up,
  fx_respawn, fx_recall_start/done, fx_flash, fx_gold_gain, fx_tower_destroyed, fx_core_destroyed,
  fx_monster_slain, fx_drake_breath_warn/breath, fx_buff_gain, player_hurt(_heavy), skill_hit, heartbeat,
  death_hero_ally/enemy, death_player, death_minion(_big), death_monster, epic_roar, epic_fall, kill_player/
  ally/enemy, levelup_player, respawn_player, coin(_big), buy, reject, recall_channel.
- YS 7767: ui_click/hover/confirm/back/select/buy/error/ready/countdown (cat 界面).
- minion/monster/tower/generic-hit recipes live in FS tail (2399-3600): minion_swing/melee_hit/ranged_launch/
  ranged_hit/siege_launch/siege_hit/super_hit, monster_swing/hit/spit_launch/spit_hit/epic_hit/monster_spawn,
  tower_charge/launch/hit/hit_player, fx_hit_physical/magic/crit/tower (cat 通用命中/防御塔/小兵与野怪),
  projectile fly/hit (xingli_s1, fengling_s1, yeque_s2, proj_fizzle — cat 技能弹道), area beds
  (area_telegraph/_enemy, area_panyue_aura/fissure, area_chijin_spin, area_xingli_well/storm,
  area_fengling_rain — cat 区域铺底).
- Loudness map `VS` 5721-5795 (per-key gain). Music instrument helpers before the table: Qi (horn 296),
  zl (horn), en (bell), Lo (timp), Sl (snare), rm (roll), tM (boom), Nl (pad chord), A0 (bass), Q6 (arp),
  J6 (flute), $3 (shimmer), Ey/Qm/Ay (fixed notes 2059-2061).

### Music system

- Track base `fm` (8187-8278): per-track channels `chan(name, gain, {pan?, rev?, dly?, layer?})`, layers
  `layer(1)` with dry/wet/dly sends, ping-pong delay (1.5 s max, .4 fb, 2600 lowpass, +-0.65 pan),
  scheduler `schedule(now, horizon)` steps `stepDur()` calling `onStep(step, t, dur)`, `mood(I, tension)`,
  `fade(v, s)`, dispose. All tracks use kit PRNG, so seeds must match for identical output.
- Tracks: `lT` menu 8384 (66 BPM, 8th-note steps, 128-step loop, chord table aT (16 chords, bass/pad midi),
  bell/flute melody table oT 8328 grouped by `cm(oT,128)`, arp patterns I1, random star sparkles);
  `gT` battle 8560 (explore+combat LAYERS crossfaded by mood: `mood(I)` sets explore cos, combat sin;
  channels eBass/eArp/eBell/eFlute/ePerc vs cBass/cDrum; tables ig/jy/qy/pT/mT); `vT` victory 8724
  (132 BPM, 36-step fanfare intro xT/yT then loop); `wT` defeat 8797 (100 BPM, 32-step intro bT/_T).
- Director `Ky` (8839-8881): setTrack("menu"|"battle"|"victory"|"defeat"|"none") crossfades (battle fade
  .45 s, result fade .12 s), dying tracks kept for tails, `tick(0.3)` pumps schedule, `setMood(I, tension)`.

### Game audio director `DT` (9099-9631) — sim events -> sound

- Lifecycle: `zT()` factory (9636). unlock() on first gesture (pointerdown/touchend/keydown, `Qy` 9632):
  creates AudioContext (latencyHint interactive), mixer Ny, music Ky, pump interval 60 ms; resume on
  visibilitychange (fadeMaster 0 + suspend when hidden).
- Spatialization: listener = player hero pos (`lx/ly`). `locate(pos, range, floor)` (9240): distance falloff
  pow 1.6 beyond 3 units, pan = dx/13 clamped * .85, distance lowpass: 17k * 0.13^((d-8)/18) beyond 8 units.
  `at(key, pos, gain, {pitch, v, dur, prio, floor})` = locate + mixer.play.
- `handleEvents(events, state)` (9261) event switch:
  attack -> per-kind swing sounds (hero ids ET, melee minions, tower/core charge, non-projectile monsters);
  damage -> player hurt (ratio of maxHp: >=.1 heavy), skill_hit on hero-skill damage by player,
  per-source hit sounds (AT map physical only; minion/super/monster variants, epic_hit);
  heal -> fx_heal if >= 4% maxHp; skillCast -> cast_<heroId>_<slot> or cast_recall/heal/flash (priority 3
  for player); fx -> onFx (9483): fx_<key> with dedupe vs towerHits/goldGain/hitProj, special-cases
  tower_destroyed/core_destroyed (floor gain) and drake_breath_warn/breath (single sustained voice with
  cone test `PT` for "in the breath" volume);
  projectileSpawn -> RT map launch sounds (owner visibility; xingli basic uses strum() — ascending strum
  index per 3 s window); projectileHit -> CT map (tower_hit_player variant); projectileEnd -> proj_fizzle;
  areaSpawn -> LT map beds with dur, loop voices tracked in areaVoices (updated by trackAreas 9621 with
  moving pan/gain); areaEnd -> stop; death -> death_player/death_hero_ally/death_hero_enemy/death_minion(_big)/
  death_monster + drake breath stop; heroKill -> kill_player/kill_ally/kill_enemy (skipped when kill
  announce queued); levelUp/respawn/gold (coin variants by reason)/itemBought/monsterSpawn (epic_roar w/
  floor .3 vs monster_spawn)/epicSlain (epic_fall)/announce (queued)/reject/gameOver -> victory|defeat music.
- Announcer: announces sorted by priority table `Zy` (victory 100 ... minions_spawn 20), max 2, min spacing
  via annFreeAt; enemy-team events ("team 1") flagged (pitched-down v=1 variant + TTS pitch .5); plays
  `ann_<key>` stinger then TTS `TT` (8907): speechSynthesis, en voice preference list kT, rate .92,
  text table `MT` ("First blood!" ... "Defeat.").
- Mood: `update(state, dt)` (9574): intensity from nearby visible enemy heroes (+.15 each, capped 1),
  inCombat flag, recent damage (2.5 s), heat decay exp(-dt/3); tension from match time (after 420 s ramps
  to .5), cores vulnerable (.65) and core HP damage up to 1; music.setMood drives battle layer crossfade;
  dead player -> music lowpass 700 Hz (toneDead). Player beds (9604): heartbeat when hp<25% (interval
  .95-.25*r), yeque shadow refresh chime, recall channel loop voice while recall buff active.
- UI: `ui(kind)` -> ui_<kind> on uiBus. Volumes from settings {master, sfx, music}; TTS volume master*sfx.
- `attachOffline(ctx, clock)` for headless/preview use. `debug` sub-object: play/stats/override.

## App shell + STRIP list (index.html)

- Line 12-15: `/moba` slash-redirect snippet. KEEP (or fold into host page).
- Lines 16-55: boot CSS + inline boot placeholder `#boot` (9505-9533): animated SVG star logo, name, bar,
  tip "正在载入…", noscript. KEEP (it is the only thing shown before the bundle runs).
- Line 56 - ~9504: the ENTIRE game bundle as one inline `<script type="module" crossorigin>` (equals
  main.js). The app shell sets `window.__mobaBooted = true` at 76953 (main.pretty.js) which the watchdog reads.
- Watchdog inline script (index.html 9535-9552; duplicated in extras.js): window error -> "启动失败：…" in
  boot tip (red), 15 s timer -> "载入时间比预期长…" if not booted. KEEP.
- nomodule script (9553-9556): "当前浏览器版本过旧…" boot error. KEEP.
- STRIP: `sf-community-style` CSS block (index.html 9557-9736) + `sf-community-plugin` script (9737-10431):
  comments widget (/api/comments, /api/admin/comments/, /api/track, vercount UV counter
  events.vercount.one, sanwan.ai counters, nickname store starfall.nickname.v1, stats cache v1,
  bot/host checks). Calls window.__moba.audio.ui for its own buttons — removing it does not affect the game.
- STRIP: final stats beacon (index.html 10432): hidden img `/stats?p=<path>`.
- Version string: "v0.1" only in title-screen footer copy (62853 area) — no runtime version constant.
- WebGL2 gate `Rq` + unsupported page "无法启动星陨战纪" (77803) live in the bundle, not the HTML.

## Gotchas

1. Minimap and HUD assume `host.screenToGround`/`host.setCameraPeek` from the view wrapper; the camera peek
   flow goes minimap pointer -> rig.setPeek -> rig.update. Keep the coupling when refactoring input.
2. `PI` staging depends on generator yields for progress; a port can simplify to `II` (sync) but must still
   call each module's `prewarm()` before the first render, else shader compile hitches.
3. Portraits are 3D renders, not SVG: they need the model builder + a small WebGL stage. The SVG system is
   only UI icons (items, skills, roles, lanes, UI glyphs) + logo emblem + boot mark. A pure-SVG portrait
   fallback exists (`D8`) but is only used when WebGL init fails; it is crude (silhouette + name char).
4. `Ny.play` mutates global voice state with priority stealing; port must keep `VS` loudness map and group
   throttle (`group ?? key`) or the mix will double up.
5. Music determinism: all randomness flows through `RS.rnd` seeded 5370206 and reseeded with Date.now() in
   production (`mixer.kit.reseed(Date.now())` 9152) — recipe outputs vary per session; offline attach uses
   a fixed clock instead.
6. Quality `low` strips post AND grade; grade fields (desaturate/dim) then go through CSS filter fallback
   (applyDeathTint 28828) — two code paths must stay consistent.
7. `Rq` checks webgl2 only; `_I` separately strips bloom/grade when float render targets are missing.
   Old Intel GPUs intentionally fall to `medium` (MI 28638).
8. Audio recipes are positional/curvy — dozens use `ramp`, `echo`, `sub`, `fm`; a faithful port should
   transcribe recipe functions, not re-synthesize by description.
9. The fx kit's `anchors` resolve unit ids to world positions each frame; VFX created from events that
   reference dead/hidden units must go through the same visibility gates (`m` in cz) or ghosts will show.
10. `handleEvents` and `update` both call `refreshUnits`; the units map has a 900-refresh old-map fallback
    (`unitsOld`) for events referencing units despawned mid-batch.
11. HUD update loop calls each component's `update(frame)` every frame; text churn is minimized via bound
    setters (`Vn`, `vo`, `br`, `is`) — a DOM port should keep the same setter pattern to avoid layout thrash.
12. Skills UI keys are data (`N2`, `z4`, `ea`, `A3`); recall/heal/flash are summoner slots, not hero skills,
    and their icons come from a separate table (`YB`).

## Data vs Logic verdict

LITERAL DATA (copy as-is):
- Color palette `Yt` (25924-26021) + menu backdrop palettes `d4` (59890+).
- Quality tables `xb` (28534), fx capacity `Qu` (35198), decal fills `bb`, outline widths `eB`.
- Hero meta `Se` (3611-~5750): names/titles/lore/tips/stats/skills/copy (zh strings, big).
- Audio recipe table (139 recipe fns + `At` defaults + `VS` loudness map). The fns are DATA-like: they
  encode the sound design; port verbatim.
- Music tables: aT/oT/I1/ig/jy/qy/pT/mT (8279-8560), vT xT/yT (8724 region), wT bT/_T (8797 region),
  Ey/Qm/Ay (2059), note/freq helpers `It`.
- SVG icon builders + path data: item icons `tH` (60770-61050), hero skill icons `$B/GB/VB/jB/qB`
  (~60823-61050), summoner icons `YB` (61055-61058), role/lane icons `aH`/`oH` (61329/61343), generic UI
  glyph paths `Zx`, logo emblem `FH`, boot mark svg, portrait pose params `fB` (58503), preview poses `cB`
  (58480).
- CSS: 26 `Jn()` blocks (58974-68911) + index.html boot CSS + community CSS (strip).
- UI copy: every zh string in HUD/menu builders; tips pools `GH`/`VH` (62937); announcement TTS texts `MT`
  (8882); recipe cat/labels; error page lines.
- Minimap style constants (colors, sizes hardcoded in `mG`).
- Map geometry consumption shapes (lanes/river/walls/bushes/bases/camps) — the data itself is in sim lane.

LOGIC (port behavior, not bytes):
- `L1`/`RS`/`Ny`/`Ky`/`fm`/`DT` engine code; `RI`/`WL`/`sI`/`bI`/`XL` engine code; module glue `qM`/`PI`;
  terrain builders `nw`+helpers; model builders `Ls`+`Gx` fns (these are logic+data mix: geometry numbers
  are data, construction is logic); fx kit + subsystems; overlay module; minimap render; all HUD component
  builders; menu flow `$H`/`BH`/`RH`/`XH`/`QH`; settings store; `Hq`/`Bq` param parser; `Rq`/`MI` probes;
  error dialogs; watchdog copy.
