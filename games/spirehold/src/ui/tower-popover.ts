/**
 * tower-popover.ts — the upgrade/sell surface for a placed tower.
 *
 * `upgradeTower` and `sellTower` shipped with the controller and authored
 * upgrade tables but had no player-facing caller (issue #113): a placed
 * tower was permanent for the run, which stranded most of the gold income.
 * This popover is the smallest UI that closes it — click a tower, get its
 * level, its next tier's price, and a sell refund.
 *
 * DOM rather than canvas for the same reason the build bar is: it is a
 * panel, not a game surface, and it borrows the global tokens in
 * `style.css` so the palette keeps one definition.
 */
import { t, tc } from '../i18n';
import type { CombatTower } from '../game/types';

export interface TowerPopoverOptions {
  onUpgrade: (towerId: string) => void;
  onSell: (towerId: string) => void;
}

/** Locale key for a tower's display name/desc at a given level (1-based). */
function tierKey(towerId: string, field: 'name' | 'desc', level: number): string {
  const tier = level <= 1 ? '' : `.u${level - 1}`;
  return `tower.${towerId}${tier}.${field}`;
}

function tierFallback(spec: { id: string; name: string; description: string }, field: 'name' | 'desc', level: number): string {
  if (level <= 1 || field === 'desc') {
    // After an upgrade `spec.description` already carries the tier text;
    // before one it is the base text.
    return field === 'name' ? spec.name : spec.description;
  }
  return spec.name;
}

export class TowerPopover {
  readonly root: HTMLDivElement;
  private readonly opts: TowerPopoverOptions;
  private tower: CombatTower | null = null;
  private anchorX = 0;
  private anchorY = 0;
  private paintedGold = -1;
  private paintedLevel = -1;
  private readonly nameEl: HTMLDivElement;
  private readonly metaEl: HTMLDivElement;
  private readonly descEl: HTMLDivElement;
  private readonly upgradeBtn: HTMLButtonElement;
  private readonly sellBtn: HTMLButtonElement;

  constructor(host: HTMLElement, opts: TowerPopoverOptions) {
    this.opts = opts;
    this.root = document.createElement('div');
    this.root.className = 'tower-popover';
    this.root.style.display = 'none';

    this.nameEl = document.createElement('div');
    this.nameEl.className = 'tower-pop-name';
    this.metaEl = document.createElement('div');
    this.metaEl.className = 'tower-pop-meta';
    this.descEl = document.createElement('div');
    this.descEl.className = 'tower-pop-desc';

    const row = document.createElement('div');
    row.className = 'tower-pop-actions';

    this.upgradeBtn = document.createElement('button');
    this.upgradeBtn.type = 'button';
    this.upgradeBtn.className = 'tower-pop-upgrade';
    this.upgradeBtn.addEventListener('click', () => {
      if (this.tower) this.opts.onUpgrade(this.tower.id);
    });

    this.sellBtn = document.createElement('button');
    this.sellBtn.type = 'button';
    this.sellBtn.className = 'tower-pop-sell';
    this.sellBtn.addEventListener('click', () => {
      if (this.tower) this.opts.onSell(this.tower.id);
    });

    row.append(this.upgradeBtn, this.sellBtn);
    this.root.append(this.nameEl, this.metaEl, this.descEl, row);
    host.append(this.root);
  }

  get open(): boolean {
    return this.tower !== null;
  }

  get selectedId(): string | null {
    return this.tower?.id ?? null;
  }

  /** Show (or re-anchor) the popover for a tower at a client point. */
  show(tower: CombatTower, clientX: number, clientY: number, gold: number): void {
    this.tower = tower;
    this.anchorX = clientX;
    this.anchorY = clientY;
    this.paint(gold);
  }

  /** Re-render after gold or tower state moved, keeping the anchor. */
  update(gold: number): void {
    // Called every frame from the HUD sync; DOM writes only on real change.
    if (this.tower && (gold !== this.paintedGold || this.tower.level !== this.paintedLevel)) {
      this.paint(gold);
    }
  }

  private paint(gold: number): void {
    const tower = this.tower!;
    this.paintedGold = gold;
    this.paintedLevel = tower.level;
    const spec = tower.spec;
    const level = tower.level;

    this.nameEl.textContent = tc(tierKey(spec.id, 'name', level), tierFallback(spec, 'name', level));
    this.metaEl.textContent = t('tower.pop.level', { n: level });
    this.descEl.textContent = tc(tierKey(spec.id, 'desc', level), tierFallback(spec, 'desc', level));

    const next = spec.upgrades?.[level - 1];
    if (next) {
      const nextName = tc(`tower.${spec.id}.u${level}.name`, next.name);
      this.upgradeBtn.textContent = `${t('tower.pop.upgrade')} · ${nextName} (${next.cost})`;
      this.upgradeBtn.disabled = gold < next.cost;
      this.upgradeBtn.style.display = '';
    } else {
      this.upgradeBtn.textContent = t('tower.pop.maxed');
      this.upgradeBtn.disabled = true;
      this.upgradeBtn.style.display = '';
    }
    const refund = Math.floor(tower.invested * 0.7);
    this.sellBtn.textContent = `${t('tower.pop.sell')} +${refund}`;

    this.root.style.display = '';
    // Keep the panel on screen: it is anchored at the click but clamped into
    // the viewport, biased up-left so it does not cover the tower it edits.
    const w = this.root.offsetWidth, h = this.root.offsetHeight;
    const x = Math.min(Math.max(8, this.anchorX - w - 12), window.innerWidth - w - 8);
    const y = Math.min(Math.max(8, this.anchorY - h - 12), window.innerHeight - h - 8);
    this.root.style.left = `${x}px`;
    this.root.style.top = `${y}px`;
  }

  hide(): void {
    this.tower = null;
    this.paintedGold = -1;
    this.paintedLevel = -1;
    this.root.style.display = 'none';
  }

  destroy(): void {
    this.root.remove();
  }
}
