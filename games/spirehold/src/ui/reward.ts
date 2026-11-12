/**
 * reward.ts — the post-wave draft.
 *
 * The run's progression loop was unwired: waves ended and the next one
 * started with nothing in between, so the card/relic rosters in `map.ts`
 * and `content.ts` were unreachable from the live page (issue #114). This
 * panel is the smallest slice that closes it — after each cleared wave the
 * sim freezes and the player picks one of three cards, with a relic drop
 * shown alongside every third wave.
 *
 * DOM rather than canvas for the same reason the build bar is: it is a
 * panel over a frozen field, not a game surface, and it borrows the global
 * tokens in `style.css`.
 */
import { t, tc } from '../i18n';
import type { CardInstance, RelicSpec } from '../game/types';

export interface RewardOptions {
  /** Index into `cards`, or -1 for skip. */
  onPick: (index: number) => void;
}

export class RewardScreen {
  readonly root: HTMLDivElement;
  private readonly opts: RewardOptions;

  constructor(host: HTMLElement, cards: CardInstance[], relic: RelicSpec | null, waveLabel: string, opts: RewardOptions) {
    this.opts = opts;
    this.root = document.createElement('div');
    this.root.className = 'reward-overlay';

    const panel = document.createElement('div');
    panel.className = 'reward-panel';

    const title = document.createElement('div');
    title.className = 'reward-title';
    title.textContent = waveLabel;
    panel.append(title);

    const sub = document.createElement('div');
    sub.className = 'reward-sub';
    sub.textContent = t('reward.choose');
    panel.append(sub);

    if (relic) {
      const relicRow = document.createElement('div');
      relicRow.className = 'reward-relic';
      const relicName = document.createElement('span');
      relicName.className = 'reward-relic-name';
      relicName.textContent = tc(`relic.${relic.id}.name`, relic.name);
      const relicText = document.createElement('span');
      relicText.className = 'reward-relic-text';
      relicText.textContent = tc(`relic.${relic.id}.text`, relic.text);
      relicRow.append(relicName, relicText);
      panel.append(relicRow);
    }

    const row = document.createElement('div');
    row.className = 'reward-cards';
    cards.forEach((card, i) => {
      const spec = card.spec;
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'reward-card';
      const cost = document.createElement('span');
      cost.className = 'reward-card-cost';
      cost.textContent = String(card.cost);
      const name = document.createElement('span');
      name.className = 'reward-card-name';
      name.textContent = tc(`card.${spec.id}.name`, spec.name);
      const text = document.createElement('span');
      text.className = 'reward-card-text';
      text.textContent = tc(`card.${spec.id}.text`, spec.text);
      b.append(cost, name, text);
      b.addEventListener('click', () => this.opts.onPick(i));
      row.append(b);
    });
    panel.append(row);

    const skip = document.createElement('button');
    skip.type = 'button';
    skip.className = 'reward-skip';
    skip.textContent = t('reward.skip');
    skip.addEventListener('click', () => this.opts.onPick(-1));
    panel.append(skip);

    this.root.append(panel);
    host.append(this.root);
  }

  destroy(): void {
    this.root.remove();
  }
}
