/**
 * title.ts — the first frame anyone sees.
 *
 * ─────────────────────────────────────────────────────────────────────────
 * What the reference is actually doing (reference/sts2-5.jpg)
 *
 * Read it as structure rather than as pixels, because we have no painted art
 * and cannot copy the pixels:
 *
 *  1. **A very dark field.** mean luminance 25.7/255; 79.5% of the frame sits
 *     below L=32. It is not "dark theme", it is a night interior with the
 *     lights out.
 *  2. **One large mass, off to one side.** The creature fills the left 55%
 *     and the type column sits clear of it. Nothing is centred except the
 *     type.
 *  3. **A deliberate negative space.** The right half is almost empty. That
 *     emptiness is the composition, not an unfinished area — which is why
 *     every strip, every word and every rule below is placed rather than laid
 *     out.
 *  4. **Three type sizes, wide apart.** Gold display serif, warm-white body,
 *     and nothing else competing. No third size at all in the reference.
 *  5. **Option rows are 45-degree cut strips**, teal-slate, with light edges
 *     top and bottom, and no radius anywhere.
 *
 * ─────────────────────────────────────────────────────────────────────────
 * Where this deliberately goes past the reference
 *
 * Three of the reference's own measured numbers are defects, and copying them
 * would be copying a bug:
 *
 *  - **48.1% of its saturated pixels sit in one 30-degree hue bucket.** One hue
 *    owning half the frame is the neon-lawn failure the law names. This
 *    screen splits its saturated mass between the cool ground family and a
 *    warm brass accent.
 *  - **14.8% of it reads as "void"** by the gate's proxy — dark pixels with no
 *    neighbouring structure. The reference's darks went to near-black. Ours
 *    keep hue all the way down (that is what the hue-preserving ground tokens
 *    are for), so the deep field has structure at L≈20 rather than at L≈3.
 *  - **The type column has no hierarchy above it.** Three sizes is a floor,
 *    not a target; this screen runs display / section / body / label / mono,
 *    a 6.9x spread, because a title screen is the one place a player forms
 *    their impression of the game's type.
 */

import { BAR, C, T } from '../design/tokens';
import { Shell, ShellStrips, type ShellOptions, escapeHtml } from './shell';
import type { SaveStore, SaveRun } from '../core/save';

export interface TitleActions {
  /** Start a fresh run. */
  onBegin: () => void;
  /** Resume a saved run. Only offered when a save exists. */
  onContinue?: (save: SaveRun) => void;
  onSettings: () => void;
  onHowToPlay?: () => void;
}

export interface TitleOptions extends ShellOptions {
  store?: SaveStore | null;
  actions: TitleActions;
  /** Recorded in the shell so a colour-blind / reduced-motion session opens
   *  the title already in the player's chosen mode. */
  settings?: { colourBlind?: boolean; reducedMotion?: boolean };
  build?: string;
}

/** The line under the title. Short on purpose: it is a subtitle, not a pitch. */
const SUBTITLE =
  'Nine floors. One way up.<br />Something is holding the door, and it knows your name.';

export class TitleScreen {
  readonly shell: Shell;
  private readonly strips: ShellStrips;
  private save: SaveRun | null = null;

  constructor(host: HTMLElement, opts: TitleOptions) {
    this.shell = new Shell(host, {
      ...opts,
      art: opts.art ?? 'title',
      /* The reference puts the type column at about two thirds across, clear
         of the mass. Centred, the strips sit straight across the keep and the
         frame stops having a subject and an object. */
      fieldOffset: opts.fieldOffset ?? 0.655,
      colourBlind: opts.colourBlind ?? opts.settings?.colourBlind ?? false,
      reducedMotion: opts.reducedMotion ?? opts.settings?.reducedMotion ?? false,
    });
    this.shell.chrome.configure({ name: 'Spirehold', build: opts.build ?? '' });

    /* --- type column --------------------------------------------- */
    this.shell.field.eyebrow('The Spire · Act One');
    this.shell.field.title('Spirehold');
    this.shell.field.hair();
    this.shell.field.subtitle(SUBTITLE);

    /* --- options -------------------------------------------------- */
    this.strips = new ShellStrips(this.shell.field.root);

    /* One read, one decision. `load()` never throws (see core/save.ts), so this
       is safe to do at construction: a corrupt save degrades to "no run in
       progress" rather than to a screen that will not boot. */
    const loaded = opts.store?.load();
    this.save = loaded && loaded.ok ? loaded.save : null;

    this.strips.add({
      key: 'Begin Run',
      note: 'Descend into the <b>Spire</b> and hold what you find.',
      hint: '↵',
      selected: true,
      onSelect: () => opts.actions.onBegin(),
    });

    if (this.save) {
      const s = this.save;
      const when = relativeTime(s.savedAt);
      this.strips.add({
        key: 'Continue',
        note:
          `<b>Act ${s.act}</b> · ${s.lives}/${s.maxLives} lives · <span class="kw-gold">${s.gold}</span> gold` +
          `<br />Saved ${when}.`,
        onSelect: () => opts.actions.onContinue?.(s),
      });
    } else if (opts.store && loaded && !loaded.ok) {
      // Nothing to continue, and the store exists: say so, rather than leaving
      // a player wondering whether they are missing something. The reason is
      // named because "corrupt" and "from a newer version" are different
      // problems and the player can only report one of them usefully.
      this.strips.add({
        key: 'Continue',
        note:
          loaded.reason === 'future'
            ? 'Saved by a <b>newer version</b> of the game.'
            : loaded.reason === 'corrupt'
              ? 'That save could not be read.'
              : 'No run in progress.',
        disabled: true,
      });
    }

    this.strips.add({
      key: 'Settings',
      note: 'Volume, motion, palette.',
      onSelect: () => opts.actions.onSettings(),
    });

    if (opts.actions.onHowToPlay) {
      this.strips.add({
        key: 'How to Play',
        note: 'Cards, relics, and what the hold wants from you.',
        onSelect: () => opts.actions.onHowToPlay?.(),
      });
    }

    /* --- footnote: the one line of body-size type under the column -- */
    this.footnote();
  }

  /**
   * A thin line of mono type under the column: build identity and the one
   * sentence of tone-setting the reference ends on. It is the smallest tier in
   * the frame and it is what stops the lower third from being empty space
   * with nothing in it.
   */
  private footnote(): void {
    const f = document.createElement('p');
    f.style.cssText =
      'margin:18px 0 0;font-family:var(--sh-f-mono);font-size:var(--sh-size-micro);' +
      'letter-spacing:0.24em;text-transform:uppercase;color:var(--sh-text-faint);';
    f.innerHTML = `<span style="color:${C.textFaint}">Version 0.0 · A card-and-tower defence</span>`;
    this.shell.field.add(f);
  }

  /** Used by the harness to drive the menu without a keyboard. */
  hover(index: number): void {
    const rows = this.strips.root.querySelectorAll<HTMLElement>('.sh-strip');
    rows[index]?.dispatchEvent(new PointerEvent('pointerenter'));
  }

  select(index: number): void {
    this.strips.root.querySelectorAll<HTMLElement>('.sh-strip')[index]?.click();
  }

  deny(index: number): void {
    const row = this.strips.root.querySelectorAll<HTMLElement>('.sh-strip')[index];
    if (row) this.strips.deny(row);
  }

  destroy(): void {
    this.shell.destroy();
  }
}

/* ------------------------------------------------------------------ *
 * Helpers
 * ------------------------------------------------------------------ */

/** "3 minutes ago", "yesterday", "3 days ago". Saves are read out loud. */
function relativeTime(ms: number): string {
  if (!ms || !Number.isFinite(ms)) return 'recently';
  const s = Math.max(0, (Date.now() - ms) / 1000);
  if (s < 90) return 'moments ago';
  const m = s / 60;
  if (m < 60) return `${Math.round(m)} minutes ago`;
  const h = m / 60;
  if (h < 24) return `${Math.round(h)} ${Math.round(h) === 1 ? 'hour' : 'hours'} ago`;
  const d = Math.round(h / 24);
  if (d <= 30) return `${d} ${d === 1 ? 'day' : 'days'} ago`;
  return new Date(ms).toLocaleDateString();
}

/** The palette the title screen runs on, for the report and the harness dump. */
export const TITLE_TOKENS = {
  display: T.banner.size,
  body: T.cardBody.size,
  accent: BAR.textGold,
  text: BAR.textBody,
  gold: C.gold,
} as const;

export { escapeHtml };
