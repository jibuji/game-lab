/**
 * build-bar.ts — the gold spender.
 *
 * Gold had income (bounties) and no outlet: the paid `placeTower` path
 * existed with no player-facing caller, which is how flyers ended up
 * unkillable — the Arcanist, the only tower that reaches them, could never
 * be fielded (issue #47). This bar is the smallest UI that closes that: one
 * entry per tower with its cost, disabled while unaffordable, and a
 * placement mode the main pointer handlers drive.
 *
 * It is DOM, not canvas-baked, because it is a panel rather than a game
 * surface — the same call the title/settings/summary screens made — and it
 * styles itself from the global tokens in `style.css` so the palette keeps
 * exactly one definition.
 */
import { t, tc, onLocaleChange } from '../i18n';
import type { TowerSpec } from '../game/types';

export interface BuildBarOptions {
  /** Tower chosen for placement. The caller owns the mode. */
  onSelect: (towerId: string) => void;
}

interface Entry {
  button: HTMLButtonElement;
  name: HTMLSpanElement;
  spec: TowerSpec;
}

export class BuildBar {
  readonly root: HTMLDivElement;
  private readonly entries: Entry[] = [];
  private readonly caption: HTMLDivElement;
  private readonly hint: HTMLDivElement;
  private readonly offLocale: () => void;

  /** Affordability bitmask from the previous update; DOM writes only on change. */
  private lastAffordable = -1;

  constructor(host: HTMLElement, towers: TowerSpec[], opts: BuildBarOptions) {
    this.root = document.createElement('div');
    this.root.className = 'build-bar';

    this.caption = document.createElement('div');
    this.caption.className = 'build-bar-caption';

    const row = document.createElement('div');
    row.className = 'build-entries';
    for (const spec of towers) {
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'build-entry';
      const name = document.createElement('span');
      name.className = 'build-entry-name';
      const cost = document.createElement('span');
      cost.className = 'build-entry-cost';
      cost.textContent = String(spec.cost);
      button.append(name, cost);
      button.addEventListener('click', () => opts.onSelect(spec.id));
      row.append(button);
      this.entries.push({ button, name, spec });
    }

    this.hint = document.createElement('div');
    this.hint.className = 'build-hint';

    this.root.append(this.caption, row, this.hint);
    host.append(this.root);
    this.repaint();

    this.offLocale = onLocaleChange(() => this.repaint());
  }

  /** Names go through the content roster's canonical English via `tc`. */
  repaint(): void {
    this.caption.textContent = t('hud.build');
    this.hint.textContent = t('hud.build.hint');
    for (const e of this.entries) {
      e.name.textContent = tc(`tower.${e.spec.id}.name`, e.spec.name);
    }
  }

  /**
   * Affordability, once per frame. Only the disabled flags are derived state;
   * costs are static and the names repaint on locale change.
   */
  update(gold: number): void {
    let mask = 0;
    for (let i = 0; i < this.entries.length; i++) {
      if (gold >= this.entries[i]!.spec.cost) mask |= 1 << i;
    }
    if (mask === this.lastAffordable) return;
    this.lastAffordable = mask;
    for (let i = 0; i < this.entries.length; i++) {
      this.entries[i]!.button.disabled = (mask & (1 << i)) === 0;
    }
  }

  /** Mark the entry currently awaiting placement, and show the hint line. */
  setActive(towerId: string | null): void {
    for (const e of this.entries) {
      if (towerId && e.spec.id === towerId) e.button.setAttribute('data-active', '1');
      else e.button.removeAttribute('data-active');
    }
    this.hint.setAttribute('data-show', towerId ? '1' : '0');
  }

  destroy(): void {
    this.offLocale();
    this.root.remove();
  }
}
