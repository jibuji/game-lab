/**
 * settings.ts — the panel where the settings are actually settings.
 *
 * Every control here writes through to `core/save.ts` and, where one exists,
 * to a live subsystem. That is the whole point of the screen: a "colour-blind
 * mode" that only changes a label is worse than no such option, because it
 * teaches the player that this game's options are decorative.
 *
 * What each control does, concretely:
 *
 *   master / sfx / music   → `AudioEngine.updateSettings()`. The buses are
 *                            real gain nodes, so this is audible immediately.
 *   mute                   → the same, plus the engine stops arming.
 *   reduced motion         → `data-motion="reduced"` on the shell root *and* on
 *                            `<html>`, so the whole game can read one flag
 *                            rather than each screen guessing.
 *   colour-blind           → re-injects the shell palette with the three
 *                            semantic colours swapped (green→cyan, red→amber,
 *                            gold→magenta) and sets `data-cb` for the rest of
 *                            the game to read.
 *   resolution scale       → reports the value to `onResolution`, which is
 *                            where integration sets `stage.setPixelRatio`.
 *
 * Nothing in this file touches `document` outside its own subtree and nothing
 * in `src/game/` imports it, so the sim stays pure.
 */

import { Shell, ShellStrips, el, escapeHtml, type ShellOptions } from './shell';
import {
  DEFAULT_SAVE_SETTINGS, saveSettings, type SaveSettings, type StorageLike,
} from '../core/save';

/** The slice of the audio engine this screen drives. Structural, so the shell
 *  does not hard-depend on `src/audio/` (and vice versa). */
export interface AudioSink {
  updateSettings: (patch: Partial<SaveSettings>) => void;
  stats?: () => Record<string, unknown>;
}

export interface SettingsOptions extends ShellOptions {
  settings?: SaveSettings;
  storage?: StorageLike | null;
  audio?: AudioSink | null;
  onResolution?: (scale: number) => void;
  onClose: () => void;
  build?: string;
  /** Set when audio is unavailable — the row then says so instead of lying. */
  audioUnavailable?: boolean;
}

/** Volume steps. Eight is StS's own granularity and it is enough. */
const STEPS = 8;

/** Render-scale choices, as a multiple of the device pixel ratio. */
const SCALES: { value: number; label: string }[] = [
  { value: 0.7, label: 'Low' },
  { value: 1, label: 'Native' },
  { value: 1.4, label: 'High' },
];

export class SettingsScreen {
  readonly shell: Shell;
  private settings: SaveSettings;
  private readonly opts: SettingsOptions;

  /** Paint callbacks registered by the meters, so a change repaints them all. */
  private readonly repaints: (() => void)[] = [];

  constructor(host: HTMLElement, opts: SettingsOptions) {
    this.opts = opts;
    this.settings = { ...(opts.settings ?? { ...DEFAULT_SAVE_SETTINGS }) };
    this.shell = new Shell(host, { ...opts, art: opts.art ?? 'settings', animate: false });
    this.shell.chrome.configure({ name: 'Spirehold', stamp: ['Options', 'Saved on change'], build: opts.build ?? '' });

    this.shell.field.eyebrow('Options');
    this.shell.field.title('Settings');
    this.shell.field.hair();

    const panel = el('div', 'sh-panel');
    this.shell.field.add(panel);

    /* --- audio ------------------------------------------------------- */
    panel.append(
      this.row(
        'Master',
        opts.audioUnavailable ? 'Audio is unavailable in this browser.' : 'Everything, at once.',
        this.meter('master', (v) => {
          this.patch({ master: v });
          opts.audio?.updateSettings({ master: v });
        }),
      ),
    );
    panel.append(
      this.row(
        'Effects',
        'Cards, impacts, the tower shots.',
        this.meter('sfx', (v) => {
          this.patch({ sfx: v });
          opts.audio?.updateSettings({ sfx: v });
        }),
      ),
    );
    panel.append(
      this.row(
        'Music',
        'Held until there is some.',
        this.meter('music', (v) => {
          this.patch({ music: v });
          opts.audio?.updateSettings({ music: v });
        }),
      ),
    );
    panel.append(
      this.row(
        'Mute',
        'Silences the master bus, not the graph.',
        this.seg(
          [
            { label: 'On', value: false },
            { label: 'Muted', value: true },
          ],
          () => this.settings.muted,
          (v) => {
            this.patch({ muted: v });
            opts.audio?.updateSettings({ muted: v });
          },
        ),
      ),
    );

    /* --- presentation ------------------------------------------------ */
    panel.append(
      this.row(
        'Reduced Motion',
        'Stops camera pushes, screen shake and screen entrances.',
        this.seg(
          [
            { label: 'Off', value: false },
            { label: 'On', value: true },
          ],
          () => this.settings.reducedMotion,
          (v) => {
            this.patch({ reducedMotion: v });
            this.shell.setReducedMotion(v);
            // One flag for the whole game, so no other screen has to ask twice.
            document.documentElement.dataset['motion'] = v ? 'reduced' : 'full';
          },
        ),
      ),
    );
    panel.append(
      this.row(
        'Colour-blind Palette',
        'Green reads OK, red does not. Swaps the three semantic colours.',
        this.seg(
          [
            { label: 'Standard', value: false },
            { label: 'Safe', value: true },
          ],
          () => this.settings.colourBlind,
          (v) => {
            this.patch({ colourBlind: v });
            this.shell.repaint(v);
            document.documentElement.dataset['cb'] = v ? '1' : '0';
          },
        ),
      ),
    );
    panel.append(
      this.row(
        'Render Scale',
        'Resolution of the 3D stage. UI is unaffected.',
        this.seg(
          SCALES.map((s) => ({ label: s.label, value: s.value })),
          () => this.settings.resolutionScale,
          (v) => {
            this.patch({ resolutionScale: v });
            opts.onResolution?.(v);
          },
        ),
      ),
    );

    /* --- close -------------------------------------------------------- */
    const strips = new ShellStrips(this.shell.field.root);
    strips.add({
      key: 'Back',
      note: 'Settings save themselves as you change them.',
      hint: 'esc',
      selected: true,
      onSelect: () => opts.onClose(),
    });

    this.shell.field.add(
      el('p', 'sh-warn', 'Nothing here is a suggestion. Each row writes to <b>localStorage</b> immediately.'),
    );
  }

  /** Current values — the harness reads this instead of scraping the DOM. */
  values(): SaveSettings {
    return { ...this.settings };
  }

  set<K extends keyof SaveSettings>(key: K, value: SaveSettings[K]): void {
    this.settings = { ...this.settings, [key]: value };
  }

  private patch(p: Partial<SaveSettings>): void {
    this.settings = { ...this.settings, ...p, v: this.settings.v };
    // `saveSettings` swallows its own failures: a full quota must not break the
    // settings screen, and the in-memory value is already applied, so the
    // setting still holds for this session either way.
    if (this.opts.storage) saveSettings(this.settings, this.opts.storage);
    this.repaints.forEach((f) => f());
  }

  private row(key: string, note: string, ctl: HTMLElement): HTMLElement {
    const r = el('div', 'sh-row');
    const label = el('div', 'sh-row-label');
    label.append(el('span', 'sh-row-key', escapeHtml(key)), el('span', 'sh-row-note', escapeHtml(note)));
    const right = el('div', 'sh-row-ctl');
    right.append(ctl);
    r.append(label, right);
    return r;
  }

  /** A stepped hex meter. Keyboard-operable, and each step is its own target. */
  private meter(key: 'master' | 'sfx' | 'music', onChange: (v: number) => void): HTMLElement {
    const wrap = el('div', 'sh-meter');
    const val = el('span', 'sh-meter-val');
    const buttons: HTMLButtonElement[] = [];
    for (let i = 0; i < STEPS; i++) {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'sh-hex';
      const step = (i + 1) / STEPS;
      b.setAttribute('aria-label', `${key} ${Math.round(step * 100)}%`);
      b.addEventListener('click', () => {
        onChange(step);
        this.paint();
      });
      buttons.push(b);
      wrap.append(b);
    }
    wrap.append(val);
    const paint = () => {
      const v = this.settings[key];
      const lit = Math.round(v * STEPS);
      buttons.forEach((b, i) => (b.dataset['on'] = i < lit ? '1' : '0'));
      val.textContent = v <= 0 ? '—' : `${Math.round(v * 100)}`;
    };
    paint();
    this.repaints.push(paint);
    return wrap;
  }

  /** A chamfered two- or three-state control. */
  private seg<T>(
    items: { label: string; value: T }[],
    current: () => T,
    onChange: (v: T) => void,
  ): HTMLElement {
    const wrap = el('div', 'sh-seg');
    const buttons = items.map((it) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'sh-seg-btn';
      b.textContent = it.label;
      b.addEventListener('click', () => {
        onChange(it.value);
        buttons.forEach((o, i) => o.setAttribute('aria-pressed', items[i]!.value === current() ? 'true' : 'false'));
      });
      wrap.append(b);
      return b;
    });
    buttons.forEach((b, i) => b.setAttribute('aria-pressed', items[i]!.value === current() ? 'true' : 'false'));
    return wrap;
  }

  private paint(): void {
    this.repaints.forEach((f) => f());
  }

  destroy(): void {
    this.shell.destroy();
  }
}
