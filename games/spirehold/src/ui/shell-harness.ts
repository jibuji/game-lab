/**
 * shell-harness.ts — a dev page that boots the shell screens on their own.
 *
 * `main.ts` is the game's entry point and it boots straight into a battle, so
 * there is no way to screenshot the title screen without editing it. This page
 * exists so the shell can be reviewed, gated and put into a blind sheet
 * against `reference/sts2-5.jpg` with no integration step in the way — the same
 * arrangement `card-harness.ts` makes for the card face.
 *
 *   node tools/capture.mjs --url "http://127.0.0.1:5217/src/ui/shell-harness.html" \
 *     --scene title,title-continue,summary-victory,summary-defeat,settings --out shots/shell
 *
 * `?scene=` picks the initial screen; `?w=`/`?h=` set the design height the
 * layout scales against (the CSS is proportional to `L.refH`, so this is how
 * a 1080p layout gets checked from a 900px capture).
 *
 * ─────────────────────────────────────────────────────────────────────────
 * Audio policy, restated because it is easy to get wrong
 *
 * Nothing on this page constructs an `AudioEngine`. No `AudioContext` is
 * created, nothing is armed, and no audio call sits on the path to the first
 * painted frame. Headless Chrome runs with `--mute-audio` and so does every
 * capture harness in this repo; a screen that failed to paint without audio
 * would be a screen that could never be reviewed. If a future screen needs
 * audio, it goes behind a user gesture and this page keeps working without it.
 */

import { loadSettings, makeStore, type StorageLike } from '../core/save';
import { TitleScreen } from './title';
import { SummaryScreen, statsFrom, type SummaryCardUse, type SummaryRelic } from './summary';
import { SettingsScreen } from './settings';
import { shellVars } from './shell';

type SceneName = 'title' | 'title-continue' | 'summary-victory' | 'summary-defeat' | 'settings';

const SCENES: SceneName[] = [
  'title', 'title-continue', 'summary-victory', 'summary-defeat', 'settings',
];

const app = document.getElementById('app')!;
const q = new URLSearchParams(location.search);
let current: { destroy(): void } | null = null;
/** Flipped once the first scene has painted. `tools/capture.mjs` polls it. */
let ready = false;

/* ------------------------------------------------------------------ *
 * Deterministic fixtures
 * ------------------------------------------------------------------ */

/** An in-memory store, so the harness never touches the developer's save. */
function memoryStorage(): StorageLike {
  const map = new Map<string, string>();
  return {
    getItem: (k) => map.get(k) ?? null,
    setItem: (k, v) => void map.set(k, v),
    removeItem: (k) => void map.delete(k),
  };
}

/** A believable finished run. Numbers are plausible, not maximal: a summary
 *  full of round millions reads as a debug screen. */
const RELICS: SummaryRelic[] = [
  { id: 'ember', name: 'Ember', rarity: 'starter' },
  { id: 'whetstone', name: 'Whetstone', rarity: 'common' },
  { id: 'lantern', name: 'Hollow Lantern', rarity: 'uncommon' },
  { id: 'ledger', name: 'Counterfeit Ledger', rarity: 'rare' },
];

const CARD_USE: SummaryCardUse[] = [
  { name: 'Ember Bolt', count: 22 },
  { name: 'Frostbind', count: 14 },
  { name: 'Sunder', count: 11 },
  { name: 'Quicken', count: 7 },
  { name: 'Bulwark Stance', count: 5 },
  { name: 'Siphon', count: 3 },
];

const STATS_VICTORY = statsFrom({
  lives: 17, maxLives: 20,
  stats: {
    kills: 214, damage: 18460, goldEarned: 1290, cardsPlayed: 62,
    turnsTaken: 41, wavesCleared: 9, leaks: 3, towersBuilt: 12,
  },
});

const STATS_DEFEAT = statsFrom({
  lives: 0, maxLives: 20,
  stats: {
    kills: 96, damage: 7320, goldEarned: 415, cardsPlayed: 38,
    turnsTaken: 27, wavesCleared: 5, leaks: 20, towersBuilt: 7,
  },
});

/* ------------------------------------------------------------------ *
 * Scenes
 * ------------------------------------------------------------------ */

function build(name: SceneName): void {
  current?.destroy();
  app.replaceChildren();
  const storage = memoryStorage();
  const settings = loadSettings(storage);

  switch (name) {
    case 'title':
    case 'title-continue': {
      const store = makeStore(storage);
      if (name === 'title-continue') {
        store.save({
          v: 3, savedAt: Date.now() - 1000 * 60 * 47, seed: 12345, act: 1,
          nodeId: 'n-4-2', lives: 14, maxLives: 20, gold: 340, energy: 2, maxEnergy: 3,
          turn: 27, reshuffles: 1, block: 0,
          deck: [], drawPile: [], hand: [], discardPile: [], exhausted: [],
          relics: RELICS.map((r) => r.id),
          stats: {
            kills: 71, damage: 6180, goldEarned: 520, cardsPlayed: 24,
            turnsTaken: 18, wavesCleared: 4, leaks: 6, towersBuilt: 5,
            startedAt: Date.now() - 1000 * 60 * 47, endedAt: null,
          },
          map: [],
          combat: null,
          outcome: 'active',
        });
      }
      current = new TitleScreen(app, {
        store,
        settings,
        colourBlind: settings.colourBlind,
        reducedMotion: settings.reducedMotion,
        height: app.clientHeight || window.innerHeight,
        build: 'build 0.0.0 · shell',
        actions: {
          onBegin: () => { /* harness: nothing to begin */ },
          onContinue: () => { /* harness */ },
          onSettings: () => mount('settings'),
          onHowToPlay: () => { /* harness */ },
        },
      });
      break;
    }
    case 'summary-victory':
      current = new SummaryScreen(app, {
        outcome: 'victory', floor: 9, relics: RELICS, stats: STATS_VICTORY, cards: CARD_USE,
        height: app.clientHeight || window.innerHeight,
        build: 'build 0.0.0 · shell',
        onContinue: () => { /* harness */ },
        onAbandon: () => mount('title'),
      });
      break;
    case 'summary-defeat':
      current = new SummaryScreen(app, {
        outcome: 'defeat', floor: 5, relics: RELICS.slice(0, 2), stats: STATS_DEFEAT, cards: CARD_USE.slice(0, 4),
        height: app.clientHeight || window.innerHeight,
        build: 'build 0.0.0 · shell',
        onContinue: () => { /* harness */ },
        onAbandon: () => mount('title'),
      });
      break;
    case 'settings':
      current = new SettingsScreen(app, {
        settings, storage, height: app.clientHeight || window.innerHeight,
        build: 'build 0.0.0 · shell',
        audioUnavailable: true,   // no AudioEngine is constructed on this page
        onClose: () => mount('title'),
      });
      break;
  }
  markReady();
}

function mount(name: string): void {
  if ((SCENES as string[]).includes(name)) build(name as SceneName);
}

/* ------------------------------------------------------------------ *
 * Capture interface — the shape tools/capture.mjs drives
 * ------------------------------------------------------------------ */
const sleep = (ms: number): Promise<void> => new Promise((r) => setTimeout(r, ms));
/** The entrance animation is the only thing that moves, so settle it. */
async function settle(): Promise<void> {
  await sleep(700);
  document.querySelectorAll<HTMLElement>('.sh-anim > *').forEach((n) => {
    n.style.opacity = '1';
    n.style.transform = 'none';
    n.style.animation = 'none';
  });
  // Fonts swap in after first paint and a re-layout on a capture looks like a
  // design change, not a font load. So: wait for them, then measure.
  try { await (document as Document & { fonts?: FontFaceSet }).fonts?.ready; } catch { /* older */ }
  await sleep(80);
}

build((q.get('scene') as SceneName) || 'title');

/**
 * `__td` is declared by `main.ts` for the game page. This page cannot
 * redeclare it — two `declare global` blocks for the same property are a
 * compile error, and the alternative (editing main.ts) is not on the table for
 * this track. So the shape is described locally and the object is installed
 * through a cast, exactly as main.ts installs its own.
 */
interface HarnessApi {
  ready: boolean;
  scenes: string[];
  capture: (name: string) => Promise<void>;
  stats: () => Record<string, unknown>;
}

function markReady(): void {
  ready = true;
}

(window as unknown as { __td: HarnessApi }).__td = {
  get ready() { return ready; },
  scenes: [...SCENES],
  capture: async (name: string) => {
    build((SCENES as string[]).includes(name) ? (name as SceneName) : 'title');
    await settle();
  },
  /**
   * Everything a reviewer would otherwise have to squint at.
   *
   * `vars` is the token palette actually applied to this screen. If a colour
   * ever leaks into `shell.css` as a literal, this is where it stops being
   * visible: the map comes from `shellVars()`, which reads `tokens.ts` and
   * nothing else.
   */
  stats: () => ({
    scene: q.get('scene') ?? 'title',
    title: document.querySelector('.sh-title')?.textContent ?? '',
    strips: [...document.querySelectorAll('.sh-strip')].map((s) => ({
      key: s.querySelector('.sh-strip-key')?.textContent ?? '',
      disabled: s.hasAttribute('disabled'),
      selected: s.getAttribute('data-selected') === '1',
    })),
    vars: shellVars({ height: window.innerHeight }),
    audio: 'not constructed on this page, by design',
  }),
};
