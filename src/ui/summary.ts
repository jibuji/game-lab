/**
 * summary.ts — victory and defeat.
 *
 * The screen a run ends on is the screen that decides whether the run felt
 * like it mattered. Three things have to be on it, in this order:
 *
 *   1. **What happened** — one line, in the display tier, gold for a win and
 *      the alert colour for a loss. Not "Victory". "THE SPIRE IS HELD".
 *   2. **What you took** — relics as hexagonal badges, which is the same shape
 *      the game uses everywhere a relic appears, so the row reads as a
 *      continuation of the interface rather than a list.
 *   3. **What you did** — the numbers. Six of them, biggest first, in the
 *      impact face, because a run summary that buries its own statistics is a
 *      run summary nobody reads.
 *
 * And under that, the card ledger: the distinct cards you actually spent the
 * run on, with counts. It is the only part of the screen that is genuinely
 * new information rather than a restatement of the HUD, which is why it gets
 * a two-column plate instead of a bare list.
 *
 * The art preset differs from the title's (`art: 'summary'`) — same keep, fewer
 * lamps, the gate shut, no warm halo. A victory screen lit from the gate would
 * be a lie about what just happened.
 */

import { BAR, C } from '../design/tokens';
import { Shell, ShellStrips, el, escapeHtml, type ShellOptions } from './shell';

export type Outcome = 'victory' | 'defeat';

export interface SummaryStat {
  key: string;
  value: string;
  /** Optional third line, e.g. "per wave". */
  sub?: string;
  /** `plain` for numbers that should not compete with the gold ones. */
  tone?: 'gold' | 'plain';
}

export interface SummaryCardUse {
  name: string;
  count: number;
}

export interface SummaryRelic {
  id: string;
  name: string;
  rarity?: 'starter' | 'common' | 'uncommon' | 'rare' | 'special' | 'boss';
}

export interface SummaryOptions extends ShellOptions {
  outcome: Outcome;
  /** Which floor the run ended on, for the stamp and the headline. */
  floor?: number;
  relics?: SummaryRelic[];
  stats?: SummaryStat[];
  cards?: SummaryCardUse[];
  onContinue: () => void;
  onAbandon?: () => void;
  build?: string;
}

const HEADLINE: Record<Outcome, string> = {
  victory: 'The Spire Is Held',
  defeat: 'Your Run Ends Here',
};

const SUBTITLE: Record<Outcome, string> = {
  victory:
    'The last door opens and the dark behind it goes quiet. <em>You are carrying it out.</em>',
  defeat: 'The hold takes what you brought and keeps the rest. <em>It always does.</em>',
};

export class SummaryScreen {
  readonly shell: Shell;

  constructor(host: HTMLElement, opts: SummaryOptions) {
    const outcome = opts.outcome;
    this.shell = new Shell(host, { ...opts, art: opts.art ?? 'summary', fieldOffset: 0.62 });
    this.shell.chrome.configure({
      name: 'Spirehold',
      stamp: ['Run Log', outcome === 'victory' ? `Floor ${opts.floor ?? 9} cleared` : `Fell on floor ${opts.floor ?? 9}`],
      build: opts.build ?? '',
    });

    /* --- headline -------------------------------------------------- */
    this.shell.field.eyebrow(outcome === 'victory' ? 'Victory' : 'Defeat');
    this.shell.field.title(HEADLINE[outcome], outcome === 'victory' ? 'gold' : 'bad');
    this.shell.field.hair();
    this.shell.field.subtitle(SUBTITLE[outcome]);

    /* --- the numbers ------------------------------------------------ */
    const stats = opts.stats ?? [];
    if (stats.length > 0) {
      const grid = el('div', 'sh-stats');
      for (const s of stats) {
        const cell = el('div', 'sh-stat');
        const v = el('div', 'sh-stat-value');
        v.textContent = s.value;
        if (s.tone === 'plain') v.dataset['tone'] = 'plain';
        cell.append(el('div', 'sh-stat-label', escapeHtml(s.key)), v);
        if (s.sub) cell.append(el('div', 'sh-stat-sub', escapeHtml(s.sub)));
        grid.append(cell);
      }
      this.shell.field.add(grid);
    }

    /* --- what you took --------------------------------------------- */
    const relics = opts.relics ?? [];
    if (relics.length > 0) {
      const row = el('div', 'sh-relics');
      for (const r of relics) {
        const b = el('div', 'sh-relic');
        if (r.rarity) b.dataset['rarity'] = r.rarity;
        b.append(el('span', 'sh-relic-hex'), el('span', 'sh-relic-name', escapeHtml(r.name)));
        b.title = r.id;
        row.append(b);
      }
      this.shell.field.add(row);
    }

    /* --- what you spent -------------------------------------------- */
    const cards = opts.cards ?? [];
    const ledger = el('div', 'sh-ledger');
    if (cards.length === 0) {
      ledger.append(el('div', 'sh-ledger-empty', 'No cards were played.'));
    } else {
      for (const c of cards.slice(0, 12)) {
        const row = el('div', 'sh-ledger-row');
        row.append(
          el('span', undefined, escapeHtml(c.name)),
          el('span', undefined, `×${c.count}`),
        );
        ledger.append(row);
      }
    }
    const plate = el('div', 'sh-plate');
    plate.append(ledger);
    this.shell.field.add(plate);

    /* --- options ----------------------------------------------------- */
    const strips = new ShellStrips(this.shell.field.root);
    strips.add({
      key: outcome === 'victory' ? 'Descend Further' : 'Try Again',
      note: outcome === 'victory'
        ? 'The floor below is darker and better paid.'
        : 'Same seed, new decisions.',
      hint: '↵',
      selected: true,
      onSelect: () => opts.onContinue(),
    });
    strips.add({
      key: 'Abandon Run',
      note: 'Back to the <b>title</b>. The log is kept until you overwrite it.',
      onSelect: () => opts.onAbandon?.(),
    });
  }

  destroy(): void {
    this.shell.destroy();
  }
}

/* ------------------------------------------------------------------ *
 * Building the numbers from a `SaveRun`
 * ------------------------------------------------------------------ */

/**
 * Derive the summary rows from a save.
 *
 * Kept here rather than in the sim so `src/game/` stays free of presentation,
 * and kept out of `title.ts` because the two screens share nothing but the
 * shell. This is the function integration calls when the run ends.
 */
export function statsFrom(save: {
  stats: {
    kills: number; damage: number; goldEarned: number;
    cardsPlayed: number; turnsTaken: number; wavesCleared: number;
    leaks: number; towersBuilt: number;
  };
  lives: number;
  maxLives: number;
}): SummaryStat[] {
  const s = save.stats;
  const perWave = s.wavesCleared > 0 ? Math.round(s.damage / s.wavesCleared) : 0;
  const perTurn = s.turnsTaken > 0 ? Math.round(s.cardsPlayed / s.turnsTaken) : 0;
  return [
    { key: 'Damage', value: format(s.damage), sub: s.wavesCleared ? `${format(perWave)} / wave` : undefined },
    { key: 'Kills', value: String(s.kills) },
    { key: 'Gold', value: format(s.goldEarned), tone: 'plain' },
    { key: 'Cards', value: String(s.cardsPlayed), sub: perTurn ? `${perTurn} / turn` : undefined },
    { key: 'Waves', value: String(s.wavesCleared) },
    {
      key: 'Lives Left',
      value: `${save.lives}/${save.maxLives}`,
      sub: s.leaks ? `${s.leaks} leaked` : 'clean run',
      tone: save.lives === save.maxLives ? 'gold' : 'plain',
    },
  ];
}

/** Thousands separators, monospace-aligned. Damage gets to be big. */
export function format(n: number): string {
  return Math.round(n).toLocaleString('en-US');
}

export { BAR, C };
