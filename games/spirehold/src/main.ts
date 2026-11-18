/**
 * Entry point: boots the game and exposes the capture harness on `window.__td`.
 *
 * The harness is how the visual review loop works — a deterministic way to put
 * the game into any interesting state and screenshot it, without a human at
 * the keyboard.
 */
import './style.css';
import * as THREE from 'three';
import { Stage } from './render/stage';
import { Ticker } from './core/tween';
import { ease, lerp } from './core/math';
import { makeLane, cellToWorld, type PathLane } from './game/board';
import { Combat, INTER_WAVE_SECONDS } from './game/combat';
import { RunController } from './game/run-controller';
import { startingDeck, CARD_MAP } from './game/cards';
import { OPENING_TOWERS, openingLoadout } from './game/loadout';
import { Rng } from './core/rng';
import { Hand } from './ui/card';
import { Hud } from './ui/hud';
import { ENEMIES, ENEMY_MAP, TOWERS, TOWER_MAP, RELIC_MAP, wavesForAct } from './game/content';
import { rollCardReward, rollRelicDrop } from './game/map';
import { L, M, SHAKE } from './design/tokens';
import type { CardInstance, CombatEvent, CombatState, RelicSpec, RunState, TowerSpec } from './game/types';
import { BuildBar } from './ui/build-bar';
import { RewardScreen } from './ui/reward';
import { TowerPopover } from './ui/tower-popover';
import { Battlefield } from './render/battlefield';
import { preloadSprites } from './render/sprites';
import { getLocale, onLocaleChange, setLocale, t, tc } from './i18n';
import { mountSeoCard } from './ui/seo-card';
import { SummaryScreen, statsFrom } from './ui/summary';
import { SettingsScreen } from './ui/settings';
import { defaultStorage, loadSettings } from './core/save';

const app = document.getElementById('app')!;

/* ---------------- dom scaffold ---------------- */

app.innerHTML = `
  <canvas id="stage"></canvas>
  <div id="ui"></div>
`;
const canvas = document.getElementById('stage') as HTMLCanvasElement;
const uiRoot = document.getElementById('ui') as HTMLDivElement;

// The content card below the game viewport ships zh in the HTML for crawlers;
// mount it here so the live locale — and later switches — rewrite it.
mountSeoCard();

/* ---------------- boot ---------------- */

let stage: Stage;
let battlefield: Battlefield;
let ticker = new Ticker();
let lane: PathLane;
let combat: Combat;
let run: RunState;
let controller: RunController;
let hand: Hand;
let hud: Hud;
let buildBar: BuildBar | null = null;
let towerPopover: TowerPopover | null = null;
let barObserver: ResizeObserver | null = null;

/**
 * The tower waiting to be placed, when the build bar has armed one. Null
 * outside placement mode.
 */
let placing: TowerSpec | null = null;

let simSpeed = 1;
let paused = false;
let endScreen: SummaryScreen | null = null;
let settingsScreen: SettingsScreen | null = null;
let rewardScreen: RewardScreen | null = null;
/** The sim is frozen while the reward draft is open — same contract as pause. */
let rewardOpen = false;
/** Whether the sim was running when Settings opened, so close restores it. */
let resumeAfterSettings = false;
let resizeWired = false;

/**
 * What a deeper act keeps from the run that ended. Lives, gold, deck and
 * relics persist; piles, towers and the lane itself do not — the next floor
 * is a new board with the same collection.
 */
interface CarryOver {
  lives: number;
  gold: number;
  goldEarned: number;
  deck: CardInstance[];
  relics: RelicSpec[];
}

function boot(seed = 12345, act = 1, carry?: CarryOver) {
  // An armed card belongs to the run that is ending; carrying it across a
  // restart would fire an old-run card at a new-run board.
  disarmTargeting();
  // Fresh clock per run: the old one's in-flight tweens are still bound to
  // the dead run's objects, and nothing retires them once the run is gone.
  ticker = new Ticker();
  lane = makeLane('serpentine', seed);

  // Debug switches so the render chain can be bisected without a rebuild.
  const q = new URLSearchParams(location.search);
  stage = new Stage({
    canvas,
    ao: !q.has('noao'),
    bloom: !q.has('nobloom'),
    grade: !q.has('nograde'),
    smaa: !q.has('nosmaa'),
  });
  // The settings screen reads the persisted scale; the stage has to match it
  // from the first frame, or a stored "High" renders at 1x until re-picked.
  stage.setRenderScale(loadSettings(defaultStorage()).resolutionScale);
  /* Camera framing.
   *
   * The board is the subject and it was filling 22.4% of a 1600x900 frame,
   * centred to within 2px, with 197px of dead band under the top bar and 219px
   * under the last row. Three numbers did that, and all three move together:
   *
   *  - pitch 0.92 rad (52.7 degrees) is close to plan view, so ten rows of
   *    cells only scaled 1.45x from far to near and the ground read as a flat
   *    top-down texture. At 0.80 the scale runs ~1.9x, which is what gives the
   *    board a near edge.
   *  - distance 26 left the board small in frame. 17.5 brings the row pitch up
   *    from 38..55px to roughly 45..85px.
   *  - yaw 0 made the composition perfectly bilaterally symmetric, so nothing in
   *    the frame pointed anywhere. A tenth of a turn reads the spawn-to-exit
   *    diagonal as a left-to-right action channel, and pushes the board's
   *    centre 6-9% of the frame width off the middle so it is composed rather
   *    than centred.
   */
  // The opening push-in.
  //
  // boot() used to snap the camera straight to its final pose, so the very first
  // frame was already the last frame: the battle view arrived rather than
  // playing. M.cameraPush exists for exactly this and had zero references.
  //
  // It is driven by the Ticker, not by wall clock, so it advances on the same
  // fixed step as the simulation and lands in the same place in every capture.
  stage.rig.setOrbit(0.20, 1.02, 27.5);
  stage.rig.setTarget(-0.5, 0, 0.4);
  stage.rig.snap();
  ticker.to(M.cameraPush, (k) => {
    // Pitch and distance move on different curves: the pitch leads, so the
    // board flattens into view first and the push-in reads as settling rather
    // than as a dolly.
    stage.rig.setOrbit(0.20, lerp(1.02, 0.80, Math.min(1, k * 1.35)), lerp(27.5, 17.5, k));
  }, { ease: ease.outCubic });

  const combatState: CombatState = {
    phase: 'idle',
    waveIndex: -1,
    waves: wavesForAct(act),
    enemies: new Map(),
    towers: new Map(),
    seed,
    elapsed: 0,
    interWaveTimer: 0,
  };

  combat = new Combat(combatState, { lane, enemySpecs: ENEMY_MAP });

  run = {
    seed,
    act,
    nodeId: null,
    lives: carry?.lives ?? 20,
    maxLives: 20,
    gold: carry?.gold ?? 260,
    goldEarned: carry?.goldEarned ?? 0,
    energy: 3,
    maxEnergy: 3,
    deck: [],
    drawPile: [],
    hand: [],
    discardPile: [],
    exhausted: [],
    relics: carry?.relics ?? [],
    combat: combatState,
    map: [],
    drawCount: 0,
    discardCount: 0,
    turn: 0,
    reshuffles: 0,
    cardsPlayed: [],
  };

  battlefield = new Battlefield(stage, lane, combat, run);
  battlefield.build();

  /* --- UI overlay: hand + HUD, sharing the world's post chain --- */
  hand = new Hand(window.innerWidth, window.innerHeight);
  hud = new Hud(window.innerWidth, window.innerHeight);
  const overlayScene = new THREE.Scene();
  overlayScene.add(hand.group, hud.barMesh, hud.orbMesh);
  stage.setOverlay(overlayScene, hand.cam);

  // The starting deck, so the first frame of a run already has a hand to look at
  // rather than an empty bar the player has to learn to trust.
  run.deck = carry?.deck ?? startingDeck();
  // shuffle() is in-place: deal from a copy so `run.deck` keeps its own array.
  run.drawPile = new Rng(seed ^ 0x1234).shuffle([...run.deck]);
  run.discardPile = [];
  // Deal the opening hand. StS opens with a hand already in it, and the reason
  // is not cosmetic: a player who has never seen a card pick itself up does not
  // know that cards are the thing you act with.
  run.hand = run.drawPile.splice(0, L.cardHandLimit);

  // The controller is what turns sim events into run state. Without it the bus
  // has no subscriber, lives never fall and bounties are never collected.
  // waves run on a continuous timer, so the cleared wave is the turn (issue #44).
  controller = new RunController({ run, combat, turnsOnWaveEnd: true });
  battlefield.attach(controller);

  // The build bar is the gold spender (issue #47): bounties had income with no
  // outlet, and the one tower that reaches flyers could never be fielded.
  settingsScreen?.destroy();
  settingsScreen = null;
  // A fresh run starts unpaused at x1: nothing about the clock is save state.
  paused = false;
  simSpeed = 1;
  buildBar?.destroy();
  placing = null;
  buildBar = new BuildBar(uiRoot, TOWERS, {
    onSelect: (id) => {
      const spec = TOWER_MAP.get(id);
      if (!spec || combat.finished || endScreen) return;
      // Clicking the armed entry again disarms it, so Esc is never the only way out.
      if (placing?.id === id) exitPlacement();
      else enterPlacement(spec);
    },
  });
  // The bar is DOM over the canvas: cards under it get no pointer events, so
  // the fan yields the span the bar occupies (issue #95).
  hand.setLeftObstacle(buildBarEdge());
  // The bar's width is content-driven and can change without a window resize —
  // a locale switch rewrites the tower names, and the webfont swap lands after
  // boot. Watch the box rather than guessing which events can resize it.
  barObserver?.disconnect();
  barObserver = new ResizeObserver(() => hand?.setLeftObstacle(buildBarEdge()));
  barObserver.observe(buildBar.root);

  // The tower popover is the upgrade/sell path (issue #113): the controller
  // ops existed with no UI caller, so a placed tower was permanent.
  towerPopover?.destroy();
  towerPopover = new TowerPopover(uiRoot, {
    onUpgrade: (id) => {
      if (!combat.state.towers.has(id) || !controller.upgradeTower(id)) return;
      buildBar?.update(run.gold);
      towerPopover?.update(run.gold);
    },
    onSell: (id) => {
      if (!battlefield.sellTower(id)) return;
      towerPopover?.hide();
      battlefield.showRange(null);
      buildBar?.update(run.gold);
    },
  });

  // The event bridge. Everything visible that happens because of a combat
  // event is wired here rather than inside the sim — the sim does not know
  // a muzzle flash exists, and it should not.
  //
  // This handled 4 of the sim's 16 events. The one that mattered most was
  // `shake`: combat.ts emits it specifically when an enemy lands a hit, and
  // with no case for it, taking damage was completely silent on screen.
  combat.bus.on('e', (ev) => {
    switch (ev.t) {
      // Upgrades re-announce `towerPlaced` after mutating the spec. Placement
      // emits before its node exists, so there this is a no-op; on an upgrade
      // it is what rebuilds the ring from the range the player paid for.
      case 'towerPlaced': battlefield.onTowerPlaced(ev.towerId); break;
      case 'towerFire': battlefield.pulseTower(ev.towerId); break;
      case 'damage':   battlefield.flashEnemy(ev.enemyId, ev.crit); break;
      case 'death':   battlefield.onDeath(ev.enemyId, ev.x, ev.z, ev.bounty); break;
      // Pixel semantics, because that is how the reference specifies it:
      // StS's screen shake is 3-6px and under 180ms. This used to pass 0.9
      // WORLD units to a rig that works in world units — about 51px of gaussian
      // quake over 400ms, which reads as a dropped frame, not as impact.
      case 'shake':    stage.shakePixels(ev.magnitude * 40, M.shakeHit); break;
      case 'leak':     stage.shakePixels(SHAKE.leakPx, M.shakeLeak); break;
      // The run is over — mount the summary instead of freezing the frame.
      case 'combatEnd': showEnd(ev.result); break;
      // A cleared wave pays out: freeze the inter-wave countdown behind the
      // draft so the pick is made at human speed, not inside 4 seconds.
      case 'waveEnd': openReward(ev.index); break;
      default: break;
    }
  });

  // Seed the opening towers so the capture scenes have something to look at.
  // The cells come from openingLoadout's coverage scan, not constants — a
  // hardcoded cell can land on the seed's own lane, and the refusal used to
  // be silent (issue #46).
  for (const p of openingLoadout(lane, (c, r) => combat.canPlace(c, r))) {
    battlefield.placeTower(p.spec.id, p.col, p.row, true);
  }
  if (combat.state.towers.size < OPENING_TOWERS.length) {
    console.warn(`[boot] opening loadout placed ${combat.state.towers.size}/${OPENING_TOWERS.length} towers`);
  }

  combat.beginWave(0);

  if (!resizeWired) {
    resizeWired = true;
    wireResize();
  }
}

/* ---------------- placement mode ---------------- */

/** The build bar's right edge in overlay px — the space the hand yields. */
function buildBarEdge(): number | null {
  if (!buildBar) return null;
  return buildBar.root.getBoundingClientRect().right - window.innerWidth / 2;
}

function enterPlacement(spec: TowerSpec): void {
  placing = spec;
  buildBar?.setActive(spec.id);
}

function exitPlacement(): void {
  if (!placing) return;
  placing = null;
  battlefield.clearPlacementPreview();
  buildBar?.setActive(null);
}

/**
 * The run ended — mount the summary screen over the frozen field.
 *
 * Wired on the bus rather than through `RunController`'s callbacks for the
 * same reason everything else visible is: one subscription, the whole story
 * in order.
 */
function showEnd(result: 'victory' | 'defeat'): void {
  if (endScreen) return;
  // A placement mode pointing at a frozen field is a dead control; drop it.
  exitPlacement();
  towerPopover?.hide();
  battlefield.showRange(null);
  const stats = statsFrom({
    stats: {
      kills: combat.kills,
      damage: controller.damageDealt,
      goldEarned: run.goldEarned,
      cardsPlayed: run.cardsPlayed.length,
      turnsTaken: run.turn,
      // The wave you die on was never cleared; victory cleared them all.
      wavesCleared: result === 'victory' ? combat.state.waves.length : Math.max(0, combat.state.waveIndex),
      leaks: combat.leaks,
      towersBuilt: combat.state.towers.size,
    },
    lives: run.lives,
    maxLives: run.maxLives,
  });
  const uses = new Map<string, number>();
  for (const c of run.cardsPlayed) uses.set(c.id, (uses.get(c.id) ?? 0) + 1);
  const endedSeed = run.seed;
  const endedAct = run.act;
  // Victory carries the collection downstairs; defeat is a fresh rematch on
  // the same seed — "same seed, new decisions" stays literal.
  const carry: CarryOver | undefined = result === 'victory'
    ? { lives: run.lives, gold: run.gold, goldEarned: run.goldEarned, deck: run.deck, relics: run.relics }
    : undefined;
  endScreen = new SummaryScreen(uiRoot, {
    outcome: result,
    floor: combat.state.waveIndex + 1,
    stats,
    relics: run.relics.map((r) => ({ id: r.id, name: tc(`relic.${r.id}.name`, r.name), rarity: r.rarity })),
    cards: [...uses].map(([id, count]) => ({
      name: tc(`card.${id}.name`, CARD_MAP.get(id)?.name ?? id),
      count,
    })),
    // Defeat is a rematch on the same seed — "Same seed, new decisions" is
    // literal. Victory descends into a fresh one, or it would be the same
    // run again.
    onContinue: () => restart(
      result === 'defeat' ? endedSeed : (Math.random() * 0x7fffffff) | 0,
      result === 'victory' ? endedAct + 1 : endedAct,
      carry,
    ),
  });
}

/**
 * Mount the settings screen over the field. The sim pauses while it is open —
 * tuning under fire is how a wave leaks — and resumes only if it was running
 * when the screen opened.
 */
function openSettings(): void {
  if (settingsScreen) return;
  const storage = defaultStorage();
  resumeAfterSettings = !paused;
  paused = true;
  settingsScreen = new SettingsScreen(uiRoot, {
    settings: loadSettings(storage),
    storage,
    audioUnavailable: true,   // the live page builds no AudioEngine yet
    onResolution: (s) => stage.setRenderScale(s),
    onClose: closeSettings,
  });
}

function closeSettings(): void {
  settingsScreen?.destroy();
  settingsScreen = null;
  paused = !resumeAfterSettings;
}

/**
 * Post-wave draft (issue #114): freeze the inter-wave countdown behind a
 * card pick so progression is a choice, not a timer. Relics drop every
 * third cleared wave, straight from the existing `map.ts` rosters.
 */
function openReward(waveIndex: number): void {
  if (rewardOpen || endScreen || waveIndex >= combat.state.waves.length - 1) return;
  rewardOpen = true;
  const offer = rollCardReward(run.seed + waveIndex * 131, run.deck.map((c) => c.spec.id), waveIndex + 1);
  let relic: RelicSpec | null = null;
  if ((waveIndex + 1) % 3 === 0) {
    const id = rollRelicDrop(run.seed + waveIndex * 977, run.relics.map((r) => r.id));
    const spec = id ? RELIC_MAP.get(id) : undefined;
    if (spec) {
      relic = spec;
      controller.addRelic(spec);
    }
  }
  rewardScreen = new RewardScreen(uiRoot, offer, relic, t('reward.waveCleared', { n: waveIndex + 1 }), {
    onPick: (i) => {
      const card = i >= 0 ? offer[i] : undefined;
      if (card) {
        run.deck.push(card);
        run.discardPile.push(card);
      }
      closeReward();
    },
  });
}

function closeReward(): void {
  rewardScreen?.destroy();
  rewardScreen = null;
  rewardOpen = false;
  // Fresh intermission after the pick — the countdown was frozen, not spent.
  combat.state.interWaveTimer = INTER_WAVE_SECONDS;
}

/** Tear the finished run down and boot a new one in place — no page reload. */
function restart(seed: number, act: number, carry?: CarryOver): void {
  settingsScreen?.destroy();
  settingsScreen = null;
  endScreen?.destroy();
  endScreen = null;
  closeReward();
  controller.dispose();
  battlefield.dispose();
  hud.dispose();
  hand.dispose();
  stage.dispose();
  boot(seed, act, carry);
}

function wireResize() {
  const onResize = () => {
    const w = window.innerWidth, h = window.innerHeight;
    stage.resize(w, h);
    uiRoot.style.width = `${w}px`;
    uiRoot.style.height = `${h}px`;
    hand?.resize(w, h);
    // The bar's screen rect is fixed; its overlay-space edge moves with width.
    hand?.setLeftObstacle(buildBarEdge());
  };
  window.addEventListener('resize', onResize);
  onResize();
}

/* ---------------- loop ---------------- */

let last = performance.now();
/**
 * Exponentially-smoothed frame time, in seconds. Averaged rather than
 * instantaneous because a single frame says nothing about whether the game is
 * hitting its budget — and because reading `last` against a module-scope
 * timestamp set at import, which is what this used to do, reports 0 forever.
 */
let smoothedFrame = 1 / 60;

/** Pointer in overlay space (origin centre, y up). Updated by the move handler. */
const pointer = { x: 0, y: 0, inside: false };

function frame(now: number) {
  const rawDt = Math.min(0.05, (now - last) / 1000);
  last = now;
  if (rawDt > 0) smoothedFrame += (rawDt - smoothedFrame) * 0.08;
  const elapsed = now / 1000;

  if (!paused && !rewardOpen) {
    const dt = rawDt * simSpeed;
    combat.update(dt);
    ticker.update(dt);
    battlefield.update(dt, ticker);
  }

  // --- UI overlay ---
  // The hand is not a view onto `run.hand` — it is a THREE.Group of card meshes
  // that only exists once something tells it what the hand IS. For a full
  // milestone `src/ui/hand.ts` (828 lines: the fan, the hover lift, the neighbour
  // shift, the draw-in) sat in the tree, correct and typechecked, with an empty
  // `run.hand` and no caller of `setHand`, so the most recognisable frame in the
  // genre rendered as an empty bar. Draw the opening hand here.
  hand.setHand(run.hand, run.energy, (c) => !paused && controller.canPlay(c), elapsed);
  hand.update(rawDt, elapsed, pointer.x, pointer.y);
  hud.update(run, combat.state.waveIndex + 1, combat.state.waves.length);
  // 'active' is the WAITING label: a wave in flight is not a moment the plate
  // can act on, and the label is what says so instead of a dead click.
  hud.setButtonState('endTurn', combat.finished ? 'disabled' : combat.canRush ? 'normal' : 'active');
  hud.setButtonState('pause', paused ? 'active' : 'normal');
  hud.setButtonState('x1', simSpeed === 1 ? 'active' : 'normal');
  hud.setButtonState('x2', simSpeed === 2 ? 'active' : 'normal');
  hud.setButtonState('x4', simSpeed === 4 ? 'active' : 'normal');
  // Affordability is the bar's only per-frame state, and the bar guards its
  // own DOM writes, so this is safe to call every frame.
  buildBar?.update(run.gold);
  towerPopover?.update(run.gold);

  stage.render(rawDt);
  requestAnimationFrame(frame);
}

/* ---------------- pointer ---------------- */

/**
 * Map a DOM event into the overlay's coordinate space.
 *
 * The overlay camera is orthographic with the origin at the centre of the
 * viewport and +y up, while DOM events are measured from the top-left with +y
 * down. Getting this wrong is the difference between a card that lifts when
 * hovered and a card that lifts when the mouse is somewhere else entirely.
 */
function toOverlay(e: PointerEvent): { x: number; y: number } {
  const w = window.innerWidth, h = window.innerHeight;
  return { x: e.clientX - w / 2, y: h / 2 - e.clientY };
}

const raycaster = new THREE.Raycaster();
const pointerNdc = new THREE.Vector2();

/** The buildable pad under the pointer, via the world camera. Null off-board. */
function padUnderPointer(e: PointerEvent): { c: number; r: number } | null {
  pointerNdc.set((e.clientX / window.innerWidth) * 2 - 1, -(e.clientY / window.innerHeight) * 2 + 1);
  raycaster.setFromCamera(pointerNdc, stage.camera);
  const hit = raycaster.intersectObjects(battlefield.padMeshes, false)[0];
  const cell = hit?.object.userData['cell'] as { c: number; r: number } | undefined;
  return cell ? { c: cell.c, r: cell.r } : null;
}

const enemyNdc = new THREE.Vector3();
/**
 * The alive enemy under the pointer, by screen distance. Enemy bodies are
 * camera-facing sprite groups, not raycastable pads, so picking projects each
 * world position to screen space and takes the nearest inside reach.
 */
function enemyUnderPointer(e: PointerEvent): string | undefined {
  let best: string | undefined;
  let bestD = 48;
  for (const en of combat.state.enemies.values()) {
    if (!en.alive) continue;
    enemyNdc.set(en.x, 0.9, en.z).project(stage.camera);
    const dx = (enemyNdc.x * 0.5 + 0.5) * window.innerWidth - e.clientX;
    const dy = (-enemyNdc.y * 0.5 + 0.5) * window.innerHeight - e.clientY;
    const d = Math.hypot(dx, dy);
    if (d < bestD) { bestD = d; best = en.id; }
  }
  return best;
}

const towerNdc = new THREE.Vector3();
/**
 * The tower under the pointer, by screen distance — the same projection pick
 * enemies use. Pads are NOT the tower hit region: the buildable plots are a
 * subset of `canPlace` cells, and the opening loadout (plus any pad-less
 * cell) puts towers where no pad mesh exists to raycast.
 */
function towerUnderPointer(e: PointerEvent): { id: string; c: number; r: number } | null {
  let best: { id: string; c: number; r: number } | null = null;
  let bestD = 56;
  for (const t of combat.state.towers.values()) {
    towerNdc.set(t.x, 0.9, t.z).project(stage.camera);
    const dx = (towerNdc.x * 0.5 + 0.5) * window.innerWidth - e.clientX;
    const dy = (-towerNdc.y * 0.5 + 0.5) * window.innerHeight - e.clientY;
    const d = Math.hypot(dx, dy);
    if (d < bestD) { bestD = d; best = { id: t.id, c: t.cellX, r: t.cellZ }; }
  }
  return best;
}

canvas.addEventListener('pointermove', (e) => {
  const p = toOverlay(e);
  pointer.x = p.x;
  pointer.y = p.y;
  pointer.inside = true;
  const hit = hand.hitTest(p.x, p.y);
  for (const v of hand.views) v.hovered = v === hit;
  if (placing) {
    const cell = padUnderPointer(e);
    if (cell) battlefield.setPlacementPreview(cell, placing.range, combat.canPlace(cell.c, cell.r));
    else battlefield.clearPlacementPreview();
  }
});

canvas.addEventListener('pointerleave', () => {
  pointer.inside = false;
  for (const v of hand.views) v.hovered = false;
});

canvas.addEventListener('pointerdown', (e) => {
  // The reward draft owns the board while it is open: a card click that
  // slips past the overlay must not resolve into the frozen run.
  if (rewardOpen) return;
  const p = toOverlay(e);
  // The chrome wins first: the lang switch lives in the top bar, and the
  // End Turn plate overlaps the icon row, so the bar's own hit order decides.
  const btn = hud.hitTest(p.x, p.y);
  if (btn === 'lang') {
    setLocale(getLocale() === 'zh' ? 'en' : 'zh');
    return;
  }
  if (btn === 'endTurn') {
    // rushWave's own guards make this a no-op unless the board is settled, so
    // a stray click mid-wave cannot skip anything that is still alive. While
    // paused the board is frozen for the player too — beginning the next wave
    // under the pause overlay is the same leak as a card resolving.
    if (!paused) controller.requestNextWave();
    return;
  }
  if (btn === 'pause') { paused = !paused; return; }
  if (btn === 'x1' || btn === 'x2' || btn === 'x4') {
    simSpeed = btn === 'x1' ? 1 : btn === 'x2' ? 2 : 4;
    return;
  }
  if (btn === 'settings') { openSettings(); return; }
  // Everything below mutates the run — tower placement, an armed card's target,
  // a card leaving the hand. The chrome above stays live so the player can
  // unpause; the board does not take orders while it is frozen.
  if (paused) return;
  // Placement mode wins over card targeting: the click that lands a tower
  // must never also play the card under the pointer.
  if (placing) {
    towerPopover?.hide();
    battlefield.showRange(null);
    if (e.button === 2) { exitPlacement(); return; }
    if (e.button !== 0) return;
    const cell = padUnderPointer(e);
    if (!cell || !combat.canPlace(cell.c, cell.r)) return;
    // Paid path. `placeTower` returns null before deducting when the cell has
    // been taken since the hover or the gold has moved, so a refusal keeps
    // the mode with nothing spent.
    const tower = battlefield.placeTower(placing.id, cell.c, cell.r);
    if (tower) exitPlacement();
    return;
  }
  // An armed single-target card resolves on the enemy under this click. Any
  // other click — empty board, another card, right button — cancels the arm
  // rather than firing blind; a spent card is not a mistake to undo.
  if (targeting) {
    towerPopover?.hide();
    battlefield.showRange(null);
    const card = targeting;
    targeting = undefined;
    canvas.style.cursor = '';
    if (e.button !== 0) return;
    const id = enemyUnderPointer(e);
    if (!id) return;
    if (controller.canPlay(card)) {
      hand.play(card);
      controller.playCard(card, id);
    } else {
      hand.reject(card);
    }
    return;
  }
  // A left-click on an occupied pad selects the tower: the popover carries
  // upgrade/sell, the range ring is the on-board read. Clicking the same
  // tower again, or empty board, dismisses.
  if (e.button === 0) {
    const t = towerUnderPointer(e);
    if (t) {
      const tower = combat.state.towers.get(t.id);
      if (tower && towerPopover?.selectedId === t.id) {
        towerPopover.hide();
        battlefield.showRange(null);
      } else if (tower) {
        battlefield.showRange(t.id);
        towerPopover?.show(tower, e.clientX, e.clientY, run.gold);
      }
      return;
    }
    towerPopover?.hide();
    battlefield.showRange(null);
  }
  const hit = hand.hitTest(p.x, p.y);
  if (!hit) return;
  if (!controller.canPlay(hit.card)) {
    // A rejected card shakes rather than plays. Silence here reads as a broken
    // input, and the player has no other way to tell "unaffordable" from
    // "the game ignored me".
    hand.reject(hit.card);
    return;
  }
  // Single-target cards arm on the click and wait for the enemy click; cards
  // that need no aim still fire straight from the fan.
  if (hit.card.spec.target === 'enemy') {
    targeting = hit.card;
    canvas.style.cursor = 'crosshair';
    return;
  }
  hand.play(hit.card);
  controller.playCard(hit.card);
});

canvas.addEventListener('contextmenu', (e) => e.preventDefault());

// Esc is the one hotkey placement and the settings screen get. Module scope,
// one listener: it only touches module-level state, so it survives restarts.
window.addEventListener('keydown', (e) => {
  if (e.key !== 'Escape') return;
  if (settingsScreen) closeSettings();
  else { exitPlacement(); disarmTargeting(); towerPopover?.hide(); battlefield.showRange(null); }
});

// Locale switch: the band captions, the pile labels and every card face are
// baked canvas text, so they cannot follow a variable — they rebuild here.
// Module scope, one subscription: `hud`/`hand` are replaced on every boot,
// and subscribing inside boot() would stack a duplicate listener per run.
onLocaleChange(() => {
  hud?.repaint();
  hand?.repaintFaces();
  // The bar's ResizeObserver re-measures the edge when the tower names resize it.
});

/**
 * The single-target card waiting for its enemy click. `target: 'enemy'` cards
 * arm on the fan click instead of firing — the board decides where they land.
 */
let targeting: CardInstance | undefined;

function disarmTargeting(): void {
  targeting = undefined;
  canvas.style.cursor = '';
}

/**
 * Boot, then load every sprite before the first frame.
 *
 * The art has to be in before the game starts rather than streamed in: a tower
 * that pops from a cylinder into a painting two seconds into the wave is the
 * single most obvious way to look unfinished. It costs a fraction of a second
 * of load time and it is invisible.
 */
async function start(): Promise<void> {
  boot();
  await preloadSprites();
  // Units created before the art landed have no map; rebuild them now that it
  // is here rather than leaving invisible towers on the board.
  battlefield.rebuildUnits();
  requestAnimationFrame(frame);
}

try {
  void start();
} catch (err) {
  (window as unknown as { __tdError: string }).__tdError = String(err);
  console.error('[boot] failed', err);
  uiRoot.innerHTML = `<pre style="color:#f66;padding:24px;font:12px monospace;white-space:pre-wrap">${
    String((err as Error)?.stack ?? err)
  }</pre>`;
}

/* ------------------------------------------------------------------ *
 * Capture harness — drives the game into specific states for screenshots.
 * ------------------------------------------------------------------ */

/**
 * Capture scenes.
 *
 * One scene per island of work, not one scene per "screenshot of the game".
 * A track that owns the terrain has to be able to put the terrain in the frame
 * with nothing else in it, or the blind sheet ends up judging five things at
 * once and the verdict is about none of them. `terrain`, `units`, `chrome` and
 * `vfx` each isolate one owner; `battle` and `full` are the integration frames.
 */
const SCENES = [
  'battle', 'wave-heavy', 'boss', 'ui-card', 'full',
  'terrain', 'units', 'chrome', 'vfx',
] as const;

declare global {
  interface Window {
    __td: {
      ready: boolean;
      scenes: string[];
      capture: (name: string) => Promise<void>;
      stats: () => Record<string, unknown>;
      /**
       * Hide the UI overlay. Terrain and unit tracks are judged on pixels the
       * chrome is covering, and a hand of cards across the bottom third of the
       * frame is most of what a material never gets to show.
       */
      chrome: (visible: boolean) => void;
      /** Put the camera somewhere specific, for the same reason. */
      rig: (o: { yaw?: number; pitch?: number; distance?: number; target?: [number, number, number] }) => void;
      probe: (x: number, y: number, w: number, h: number) => { r: number; g: number; b: number; max: number };
      debug: {
        stage: Stage;
        scene: import('three').Scene;
        /** The live sim, for probes that need to drive the run to an end
            state (emit a `leak`, read phase) without a five-minute soak. */
        combat: Combat;
        /**
         * The production pick path exposed for probes: which tower (if any)
         * sits under a client pixel. Scanning a grid with this finds a
         * tower's clickable spot without re-implementing the camera math.
         */
        towerAt: (clientX: number, clientY: number) => { id: string; c: number; r: number } | null;
      };
      /** Every visible drawable in the world, with the facts that matter. */
  dump: (filter?: string) => Record<string, unknown>[];
    };
    __tdError?: string;
  }
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** Advance the simulation by a fixed number of seconds, deterministically. */
async function simAdvance(seconds: number, step = 1 / 60) {
  const steps = Math.round(seconds / step);
  for (let i = 0; i < steps; i++) {
    combat.update(step);
    // The ticker has to advance on the same fixed step as the sim, or any
    // tween-driven choreography (the opening camera push, unit spawn pops) is
    // frozen during a capture and every screenshot is taken mid-move. A capture
    // harness that silently skips half the animation clock is not reproducible,
    // it is just repeatable-looking.
    ticker.update(step);
    battlefield.update(step, ticker);
  }
}

async function capture(name: string): Promise<void> {
  switch (name) {
    case 'battle': {
      // A calm moment: first wave mid-run, everything visible.
      combat.state.enemies.clear();
      combat.beginWave(0);
      await simAdvance(4.2);
      break;
    }
    case 'wave-heavy': {
      combat.state.enemies.clear();
      combat.beginWave(7);
      await simAdvance(9);
      break;
    }
    case 'boss': {
      combat.state.enemies.clear();
      combat.beginWave(8);
      await simAdvance(7);
      break;
    }
    case 'ui-card':
    case 'full': {
      combat.state.enemies.clear();
      combat.beginWave(0);
      await simAdvance(3.5);
      break;
    }
    /* --- isolated subjects ------------------------------------- */
    case 'terrain': {
      // Ground, road and buildable plots with no units on them and no chrome.
      combat.state.enemies.clear();
      combat.beginWave(0);
      await simAdvance(0.6);
      setChrome(false);
      stage.rig.setOrbit(0.20, 0.86, 21);
      stage.rig.setTarget(-0.5, 0, 0.4);
      break;
    }
    case 'units': {
      // Towers and enemies filling the frame at a distance where their own
      // construction is visible: silhouette, contour, contact shadow, scale.
      combat.state.enemies.clear();
      combat.beginWave(3);
      await simAdvance(6.5);
      setChrome(false);
      stage.rig.setOrbit(0.30, 0.72, 11.5);
      stage.rig.setTarget(2.2, 0.8, -1.4);
      break;
    }
    case 'chrome': {
      // The HUD alone. Pushed in and aimed low so the bar, the resource chips
      // and both piles are the subject rather than a strip along the top.
      // Long enough to carry wave 0 past its last leak (~18.2s of sim): the
      // board-clear gap is the one state where the End Turn plate reads
      // END TURN, and this scene is the only capture of that primary state —
      // every shorter scene runs mid-wave, where the plate shows WAITING.
      combat.state.enemies.clear();
      combat.beginWave(0);
      await simAdvance(21.0);
      setChrome(true);
      stage.rig.setOrbit(0.20, 0.80, 9.0);
      stage.rig.setTarget(-0.5, 0, 3.0);
      break;
    }
    case 'vfx': {
      // A shot in flight, a hit landing and a numeral in the air, all at once.
      // The muzzle crown decays in M.muzzleDecay and the numeral fades at
      // M.damageFadeAt, so the window for "all three visible" is narrow and has
      // to be found rather than waited for.
      combat.state.enemies.clear();
      combat.beginWave(6);
      await simAdvance(7.4);
      setChrome(false);
      break;
    }
    default:
      throw new Error(`unknown scene: ${name}`);
  }
  // Let the render loop present the frame, then pin the camera. The rig
  // smooths toward its target on wall-clock dt, so without this a capture
  // depends on how long the page happened to have been open.
  await sleep(120);
  stage.rig.snap();
  await sleep(30);
}

/** Show or hide the whole UI overlay (hand, top bar, energy orb). */
function setChrome(visible: boolean): void {
  const root = hand.group.parent;
  if (root) root.visible = visible;
  hand.group.visible = visible;
  hud.barMesh.visible = visible;
  hud.orbMesh.visible = visible;
}

(window as unknown as { __td: unknown }).__td = {
  ready: true,
  scenes: [...SCENES],
  capture,
  chrome: setChrome,
  rig: (o: { yaw?: number; pitch?: number; distance?: number; target?: [number, number, number] }) => {
    if (o.yaw !== undefined || o.pitch !== undefined || o.distance !== undefined) {
      const cur = stage.rig.getOrbit();
      stage.rig.setOrbit(o.yaw ?? cur.yaw, o.pitch ?? cur.pitch, o.distance ?? cur.distance);
    }
    if (o.target) stage.rig.setTarget(o.target[0], o.target[1], o.target[2]);
  },
  stats: () => ({
    enemies: combat.state.enemies.size,
    towers: combat.state.towers.size,
    wave: combat.state.waveIndex,
    phase: combat.state.phase,
    lives: run.lives,
    gold: run.gold,
    seed: run.seed,
    fps: Math.round(1 / Math.max(1e-3, smoothedFrame)),
    energy: run.energy,
    paused,
    simSpeed,
    hand: run.hand.length,
    draw: run.drawPile.length,
    discard: run.discardPile.length,
    deck: run.deck.length,
    relics: run.relics.map((r) => r.id),
  }),
  /** Ground-truth pixel readback, for diagnosing exposure without guessing. */
  probe: (x: number, y: number, w: number, h: number) => stage.probe(x, y, w, h),
  /**
   * Direct handles on the live scene, for the capture harness and for
   * bisecting "which object is that" questions at the console. Read-only in
   * spirit; nothing in the game reads it back.
   */
  debug: {
    // A getter, not a value: this object literal is built at module load and
    // `stage` does not exist until boot() runs.
    get stage(): Stage { return stage; },
    get scene(): THREE.Scene { return stage.scene; },
    get combat(): Combat { return combat; },
    get hand(): Hand { return hand; },
    get hud(): Hud { return hud; },
    // Getters, not values, for the same reason as `stage` above: this literal
    // is built at module load and neither exists until boot() runs.
    get battlefield(): Battlefield { return battlefield; },
    get controller(): RunController { return controller; },
    towerAt: (clientX: number, clientY: number) => {
      const t = towerUnderPointer({ clientX, clientY } as PointerEvent);
      return t ? { id: t.id, c: t.c, r: t.r } : null;
    },
  },
  /**
   * Walk the scene graph and report every visible drawable.
   *
   * The question "what is that black rectangle" is unanswerable from a
   * screenshot — it could be a sprite with no texture, a quad with a failed
   * canvas, or a shadow card. This answers it with the actual material state,
   * which is the difference between a five-minute fix and an hour of guessing.
   */
  dump: (filter = '') => {
    const out: Record<string, unknown>[] = [];
    // Both scenes matter: the overlay is rendered by the same composer, so a
    // broken card looks exactly like a broken world object in a screenshot.
    const overlayRoot = hand.group.parent;
    const roots: [string, THREE.Object3D][] = [
      ['world', stage.scene],
      ['overlay', overlayRoot ?? hand.group],
    ];
    for (const [layer, root] of roots) {
      root.traverse((o) => {
        const m = o as THREE.Mesh;
        const isSprite = (m as unknown as THREE.Sprite).isSprite === true;
        if (!m.isMesh && !isSprite) return;
        if (!o.visible) return;

        const mat = m.material as THREE.Material & {
          map?: THREE.Texture | null; color?: THREE.Color; opacity?: number;
        };
        const params = (m.geometry as THREE.BufferGeometry & { parameters?: Record<string, number> })
          ?.parameters;
        const w = params?.['width'] ?? params?.['radius'] ?? null;
        const h = params?.['height'] ?? params?.['radius'] ?? null;
        const p = new THREE.Vector3();
        o.getWorldPosition(p);
        const s = new THREE.Vector3();
        o.getWorldScale(s);

        const rec: Record<string, unknown> = {
          layer,
          kind: isSprite ? 'Sprite' : 'Mesh',
          geo: (m.geometry as THREE.BufferGeometry)?.type ?? '?',
          size: [w === null ? null : Math.round(Number(w) * 100) / 100,
                 h === null ? null : Math.round(Number(h) * 100) / 100],
          scale: [Math.round(s.x * 1000) / 1000, Math.round(s.y * 1000) / 1000, Math.round(s.z * 1000) / 1000],
          world: layer === 'overlay'
            ? [Math.round(p.x), Math.round(p.y), Math.round(p.z)]
            : [Math.round(p.x * 100) / 100, Math.round(p.y * 100) / 100, Math.round(p.z * 100) / 100],
          mat: mat?.type ?? null,
          map: mat?.map ? ((mat.map.image as { width?: number })?.width ?? 'tex') : null,
          color: mat?.color ? '#' + mat.color.getHexString() : null,
          opacity: mat?.opacity ?? null,
          transparent: mat?.transparent ?? null,
          renderOrder: o.renderOrder,
        };
        const key = JSON.stringify(rec).toLowerCase();
        if (!filter || key.includes(filter.toLowerCase())) out.push(rec);
      });
    }
    return out;
  },
  /** Deterministic assertions for tools/soak.mjs. See that file for the suite. */
  soak: {
    /**
     * Re-run the whole simulation headlessly from a seed and report totals.
     * Starts the first wave itself — a bare sandbox sits in `idle` and does
     * nothing, which looks exactly like a broken sim if you forget.
     */
    run: (seed: number, seconds: number) => {
      const w = freshRun(seed);
      const gold0 = w.run.gold;
      w.combat.beginWave(0);
      w.step(seconds);
      return {
        gold: w.run.gold, lives: w.run.lives, livesLost: 20 - w.run.lives,
        kills: countDead(w.combat), enemies: w.run.combat.enemies.size,
        towers: w.run.combat.towers.size, earned: w.run.gold - gold0,
      };
    },
    /** Same, but with a defending tower on the board from the start. */
    runDefended: (seed: number, seconds: number, towerId: string) => {
      const w = freshRun(seed);
      const spec = TOWER_MAP.get(towerId) ?? TOWERS[0]!;
      const cell = firstBuildableCell();
      if (!cell) return { error: 'no buildable cell' };
      w.controller.placeFree(spec, cell.c, cell.r);
      const gold0 = w.run.gold;
      w.combat.beginWave(0);
      w.step(seconds);
      return {
        placed: cell, gold: w.run.gold, earned: w.run.gold - gold0,
        lives: w.run.lives, kills: countDead(w.combat), towers: w.run.combat.towers.size,
        damage: [...w.run.combat.towers.values()].reduce((n, t) => n + t.damageDealt, 0),
      };
    },
    /**
     * Strip one enemy's armour and confirm every other enemy of the same type is
     * untouched. This is the regression that mattered: armour used to live on
     * the shared EnemySpec, so one Arcanist hit nerfed every Bulwark forever.
     */
    armourIsolation: () => {
      const w = freshRun(7);
      w.combat.beginWave(7);   // the Bulwark/Crusher waves actually carry armour
      w.step(4);
      const enemies = [...w.run.combat.enemies.values()].filter((e) => e.alive && e.armour > 0);
      if (enemies.length < 2) return { pass: false, detail: 'need 2 armoured enemies, got ' + enemies.length };
      const first = enemies[0]!, second = enemies[1]!;
      const before = second.armour;
      // Exactly what an Arcanist hit does.
      first.armour = Math.max(0, first.armour - 3);
      const specBefore = (ENEMY_MAP.get(first.spec.id)?.base.armour) ?? -1;
      return {
        pass: second.armour === before && specBefore === first.spec.base.armour,
        detail: `shredded ${first.id} to ${first.armour}; ${second.id} still ${second.armour}; ` +
                `spec armour unchanged at ${specBefore}`,
      };
    },
    /** Gold must go UP when things die. It only ever went down, before. */
    goldFlows: () => {
      const w = freshRun(11);
      w.run.gold = 500;
      const spec = TOWERS[1]!;
      const cell = firstBuildableCell();
      if (!cell) return { pass: false, detail: 'no buildable cell' };
      w.controller.placeFree(spec, cell.c, cell.r);
      w.combat.beginWave(0);
      w.step(20);
      return {
        pass: w.run.gold > 500,
        detail: `500 -> ${w.run.gold} after 20s with a ${spec.name} shooting`,
      };
    },
    /** A leak must cost a life. It used to emit an event nobody heard. */
    livesFlow: () => {
      const w = freshRun(13);
      w.combat.beginWave(0);
      // No towers: everything walks the whole path and leaks.
      w.step(90);
      return {
        pass: w.run.lives < w.run.maxLives,
        detail: `${w.run.maxLives} -> ${w.run.lives} lives on an undefended path`,
      };
    },
    /** Selling must refund 70% of everything sunk in. */
    sellRefund: () => {
      const w = freshRun(17);
      w.run.gold = 1000;
      const spec = TOWERS[0]!;
      const cell = firstBuildableCell();
      if (!cell) return { pass: false, detail: 'no buildable cell' };
      const t = w.controller.placeTower(spec, cell.c, cell.r);
      if (!t) return { pass: false, detail: `placement refused at ${cell.c},${cell.r}` };
      const afterBuy = w.run.gold;
      const sold = w.controller.sellTower(t.id);
      const refund = w.run.gold - afterBuy;
      const expect = Math.floor(spec.cost * 0.7);
      const gone = !w.run.combat.towers.has(t.id);
      return {
        pass: sold && gone && refund === expect,
        detail: `cost ${spec.cost} -> refund ${refund}, expected ${expect}; removed=${gone}`,
      };
    },
    /** Nothing may go NaN over a long unattended run. */
    longRun: (seconds: number) => {
      const w = freshRun(29);
      w.combat.beginWave(0);
      w.step(seconds);
      let bad = 0;
      for (const e of w.run.combat.enemies.values()) {
        if (!Number.isFinite(e.hp) || !Number.isFinite(e.x) || !Number.isFinite(e.z)) bad++;
      }
      for (const t of w.run.combat.towers.values()) {
        if (!Number.isFinite(t.x) || !Number.isFinite(t.damageDealt)) bad++;
      }
      if (!Number.isFinite(w.run.gold) || !Number.isFinite(w.run.lives)) bad++;
      return { pass: bad === 0, detail: `${bad} non-finite values after ${seconds}s` };
    },
    /** A run must reach an end state rather than looping waves forever. */
    terminates: () => {
      const w = freshRun(31);
      // Place along the lane rather than in the first buildable corner: a tower
      // in (0,0) covers nothing and the wave never gets decided.
      const cell = cellBesideLane();
      if (cell) w.controller.placeFree(TOWERS[1]!, cell.c, cell.r);
      w.combat.beginWave(0);
      const trace: string[] = [];
      let guard = 0;
      while (!w.combat.finished && guard < 60000) {
        w.tick(); guard++;
        if (guard % 600 === 0) {   // every 10s
          const live = [...w.run.combat.enemies.values()].filter((e) => e.alive);
          const d0 = live[0];
          trace.push(
            `${(guard / 60).toFixed(0)}s w=${w.run.combat.waveIndex} ${w.run.combat.phase} ` +
            `live=${live.length} queue=${w.combat.queueLength} ` +
            (d0 ? `${d0.spec.id} hp=${d0.hp.toFixed(0)}/${d0.maxHp} d=${d0.distance.toFixed(1)}/${w.lane.length.toFixed(1)} ` +
                 `pos=(${d0.x.toFixed(1)},${d0.z.toFixed(1)})` : ''));
        }
      }
      return {
        pass: w.run.combat.phase === 'defeat' || w.run.combat.phase === 'victory',
        detail: `phase=${w.run.combat.phase}, wave=${w.run.combat.waveIndex}, lives=${w.run.lives}, ` +
                `after ${(guard / 60).toFixed(0)}s\\n        ` + trace.slice(0, 8).join('\\n        '),
      };
    },
    /** Enemies must be reaped as they die — a leak here is a slow memory leak. */
    enemyBound: () => {
      const w = freshRun(37);
      w.combat.beginWave(0);
      let peak = 0;
      for (let i = 0; i < 3000; i++) { w.tick(); peak = Math.max(peak, w.run.combat.enemies.size); }
      return {
        pass: peak <= 200,
        detail: `peak live+dead enemies ${peak} over 50s`,
      };
    },
    /**
     * The turn loop has to run itself. Issue #44: `startTurn` had zero callers
     * in the live page — the opening hand was dealt once, the three starting
     * energy got spent, and every card after that was unplayable for the rest
     * of the run. The balance bot calls startTurn from harness.ts, which is why
     * every sim-phase check stayed green while the shipped page had no turn
     * cycle at all. That is also why this check drives the LIVE combat instead
     * of a freshRun sandbox: the defect is the missing wiring in THIS module,
     * and a sandbox builds its own controller, so it cannot see it no matter
     * what it asserts.
     */
    energyRefillsOnWaveEnd: () => {
      // Spend the hand the way the harness bot targets: first playable card to
      // the frontmost alive enemy (highest distance), until nothing is playable.
      const spendHand = (): void => {
        for (;;) {
          const card = run.hand.find((c) => controller.canPlay(c));
          if (!card) break;
          const frontmost = [...combat.state.enemies.values()]
            .filter((e) => e.alive)
            .sort((a, b) => b.distance - a.distance)[0];
          if (!controller.playCard(card, frontmost?.id)) break;
        }
      };
      spendHand();
      const energyBefore = run.energy;
      const turnBefore = run.turn;
      const waveBefore = combat.state.waveIndex;

      let waveEndSeen = false;
      // The bus is one channel carrying every combat event, so the handler
      // must test the discriminant: the first spawn of the wave would
      // otherwise end this wait one step after it started.
      const onWaveEnd = (ev: CombatEvent): void => { if (ev.t === 'waveEnd') waveEndSeen = true; };
      combat.bus.on('e', onWaveEnd);
      let steps = 0;
      try {
        while (!waveEndSeen && !combat.finished && steps < 120 * 60) {
          combat.update(1 / 60);
          steps++;
          // Spend only while the wave is still running: event handlers run
          // synchronously, so once waveEnd has fired the refill (when the turn
          // loop is wired) has already happened, and a card played after it
          // would drain the very energy being asserted on.
          if (!waveEndSeen && [...combat.state.enemies.values()].some((e) => e.alive)) spendHand();
        }
      } finally {
        combat.bus.off('e', onWaveEnd);
      }
      return {
        pass: waveEndSeen && run.energy === run.maxEnergy && run.turn > turnBefore,
        detail: `energy ${energyBefore} -> ${run.energy}/${run.maxEnergy}, turn ${turnBefore} -> ${run.turn}, ` +
                `wave ${waveBefore} -> ${combat.state.waveIndex}, waveEnd=${waveEndSeen}, ${steps} steps`,
      };
    },
    /**
     * The END TURN plate drives `controller.requestNextWave`, so this presses
     * it like a click: settle into a board-clear gap, press, and require the
     * summoned wave to report its own `waveEnd` — tracked by index, because a
     * later wave's `waveEnd` fires on schedule even when the rushed one is
     * swallowed (the armed-timer regression this guards, PR #51 review).
     */
    rushKeepsTurnLoop: () => {
      const endIndices: number[] = [];
      const onEnd = (ev: CombatEvent): void => { if (ev.t === 'waveEnd') endIndices.push(ev.index); };
      combat.bus.on('e', onEnd);
      let steps = 0;
      try {
        while (!combat.canRush && !combat.finished && steps < 120 * 60) { combat.update(1 / 60); steps++; }
        const turnBefore = run.turn;
        run.energy = 0;
        const pressed = controller.requestNextWave();
        const pressedWave = combat.state.waveIndex;
        while (!combat.finished && steps < 120 * 60 &&
               !endIndices.includes(pressedWave) && combat.state.waveIndex <= pressedWave) {
          combat.update(1 / 60);
          steps++;
        }
        const sawEnd = endIndices.includes(pressedWave);
        return {
          pass: pressed && sawEnd && run.energy === run.maxEnergy && run.turn > turnBefore,
          detail: `pressed=${pressed}, pressedWave=${pressedWave}, ends=[${endIndices.join(',')}], ` +
                  `waveIndex=${combat.state.waveIndex}, energy 0->${run.energy}/${run.maxEnergy}, ` +
                  `turn ${turnBefore}->${run.turn}, ${steps} steps`,
        };
      } finally {
        combat.bus.off('e', onEnd);
      }
    },
  },
};

/** An isolated run, so soak checks never disturb the live game. */
interface Sandbox {
  lane: PathLane;
  run: RunState;
  combat: Combat;
  controller: RunController;
  /** Advance exactly one 1/60s step. */
  tick(): void;
  /** Advance `seconds` of simulation in fixed steps. */
  step(seconds: number): void;
}

function freshRun(seed: number): Sandbox {
  const lane = makeLane('serpentine', seed);
  const state: CombatState = {
    phase: 'idle', waveIndex: -1, waves: wavesForAct(1),
    enemies: new Map(), towers: new Map(),
    seed, elapsed: 0, interWaveTimer: 0,
  };
  const c = new Combat(state, { lane, enemySpecs: ENEMY_MAP });
  const rs: RunState = {
    seed, act: 1, nodeId: null,
    lives: 20, maxLives: 20, gold: 260, goldEarned: 0,
    energy: 3, maxEnergy: 3,
    deck: [], drawPile: [], hand: [], discardPile: [], exhausted: [], relics: [],
    combat: state, map: [], drawCount: 0, discardCount: 0,
    turn: 0, reshuffles: 0, cardsPlayed: [],
  };
  const ctl = new RunController({ run: rs, combat: c });
  const tick = () => { c.update(1 / 60); };
  return {
    lane,
    run: rs, combat: c, controller: ctl, tick,
    step: (seconds) => {
      const n = Math.round(seconds * 60);
      for (let i = 0; i < n; i++) { c.update(1 / 60); if (c.finished) break; }
    },
  };
}

/**
 * Kills, asked of the sim that owns the number.
 *
 * This used to tally enemies in the map with `alive === false`, via
 * `RunState.combat` — which is the plain `CombatState`, not the `Combat` class.
 * That is not the same thing and the difference is invisible until you look for
 * it: a corpse is reaped CORPSE_LIFE (1.2 s) after it dies, so any tally read
 * out of the map has forgotten every kill older than 1.2 seconds. At a 30 s
 * sample it therefore reported `0 kills` against a run that had killed plenty,
 * and the suite read that as "towers cannot kill anything" — which is what kept
 * that bug alive for a milestone.
 *
 * The counter is `Combat.kills`, so it has to be asked of the `Combat`.
 */
function countDead(combat: Combat): number {
  return combat.kills;
}

/**
 * First cell the sim will accept a tower on. Hard-coding (3,3) is how the sell
 * test ended up asserting on a cell that sits on the lane.
 */
function firstBuildableCell(): { c: number; r: number } | null {
  const probe = freshRun(1);
  for (let r = 0; r < 10; r++) {
    for (let c = 0; c < 14; c++) {
      if (probe.combat.canPlace(c, r)) return { c, r };
    }
  }
  return null;
}

/**
 * A buildable cell that actually covers the path.
 *
 * "First buildable cell" is the top-left corner, which in a 14×10 board with a
 * serpentine lane is a long way from anything — a tower there fires at nothing
 * for the whole run and the wave is never decided either way.
 */
function cellBesideLane(): { c: number; r: number } | null {
  const probe = freshRun(1);
  let best: { c: number; r: number } | null = null;
  let bestD = Infinity;
  for (let r = 0; r < 10; r++) {
    for (let c = 0; c < 14; c++) {
      if (!probe.combat.canPlace(c, r)) continue;
      const w = cellToWorld(c, r);
      // Sample the lane and take the cell with the tightest approach.
      for (let i = 0; i < 24; i++) {
        const d = probe.lane.distanceTo(w.x, w.y);
        if (d < bestD) { bestD = d; best = { c, r }; }
      }
    }
  }
  return best;
}


// A tiny smoke test so obvious runtime failures surface immediately.
for (const e of ENEMIES) if (!ENEMY_MAP.get(e.id)) console.error('missing enemy', e.id);
for (const t of TOWERS) console.assert(t.range > 0, 'tower range', t.id);