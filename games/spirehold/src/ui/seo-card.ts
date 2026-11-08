/**
 * The content card at the end of index.html: the zh copy ships in the HTML so
 * a crawler that never runs script still reads the game. This module rewrites
 * those nodes to the live locale and follows switches — the DOM half of the
 * same job the HUD band does for its own baked text.
 *
 * Every key is quoted here as a literal so tools/i18n-check.mjs sees the
 * reference: `seo` was added to NAMESPACES for exactly this purpose.
 */
import { t, onLocaleChange } from '../i18n';

const TEXT: Array<[string, string]> = [
  ['seo-about', 'seo.about'],
  ['seo-h1', 'seo.h1'],
  ['seo-lead', 'seo.lead'],
  ['seo-pitch', 'seo.pitch'],
  ['seo-chip1', 'seo.chip1'],
  ['seo-chip2', 'seo.chip2'],
  ['seo-chip3', 'seo.chip3'],
  ['seo-chip4', 'seo.chip4'],
  ['seo-chip5', 'seo.chip5'],
  ['seo-hub', 'seo.hub'],
  ['seo-sib1', 'seo.sib1'],
  ['seo-sib2', 'seo.sib2'],
  ['seo-helph', 'seo.helph'],
  ['seo-help1', 'seo.help1'],
  ['seo-help2', 'seo.help2'],
  ['seo-help3', 'seo.help3'],
  ['seo-help4', 'seo.help4'],
  ['seo-help5', 'seo.help5'],
  ['seo-help6', 'seo.help6'],
  ['seo-playh', 'seo.playh'],
  ['seo-playb', 'seo.playb'],
  ['seo-playb2', 'seo.playb2'],
  ['seo-faqh', 'seo.faqh'],
  ['seo-faq1q', 'seo.faq1q'],
  ['seo-faq1a', 'seo.faq1a'],
  ['seo-faq2q', 'seo.faq2q'],
  ['seo-faq2a', 'seo.faq2a'],
  ['seo-faq3q', 'seo.faq3q'],
  ['seo-faq3a', 'seo.faq3a'],
];

export function applySeoCard(): void {
  for (const [id, key] of TEXT) {
    const el = document.getElementById(id);
    if (el) el.textContent = t(key);
  }
  // the section's aria-label is part of the copy too — swap it with the rest
  document.querySelector('.crawl-card')?.setAttribute('aria-label', t('seo.about'));
}

export function mountSeoCard(): void {
  applySeoCard();
  onLocaleChange(applySeoCard);
  const about = document.getElementById('seo-about');
  const card = document.querySelector<HTMLElement>('.crawl-card');
  if (!about || !card) return;
  const close = (): void => { card.classList.remove('open'); about.focus(); };
  about.addEventListener('click', () => {
    if (card.classList.contains('open')) { close(); return; }
    card.classList.add('open');
    if (!card.hasAttribute('tabindex')) card.tabIndex = -1;
    card.focus();
  });
  // Escape closes the overlay. Capture + stopPropagation keeps any game-level
  // key handling from firing behind it; closed, the listener intercepts nothing.
  window.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && card.classList.contains('open')) {
      e.stopPropagation();
      close();
    }
  }, true);
}
