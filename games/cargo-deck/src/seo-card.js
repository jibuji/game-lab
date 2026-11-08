// 内容卡（src/index.html 末尾）：zh 默认文案直接进 HTML 给爬虫读，本模块按当前
// 语言重写这些节点，并跟随语言切换。每个键都以 t('seo.…') 字面量出现——
// tools/i18n-check.mjs 只认 t('…') 调用形状，写成数据表会被判成死键。
import { t, onLocaleChange } from './i18n/index.js';

function set(id, text) {
  const el = document.getElementById(id);
  if (el) el.textContent = text;
}

export function applySeoCard() {
  set('seo-about', t('seo.about'));
  set('seo-h1', t('seo.h1'));
  set('seo-lead', t('seo.lead'));
  set('seo-pitch', t('seo.pitch'));
  set('seo-chip1', t('seo.chip1'));
  set('seo-chip2', t('seo.chip2'));
  set('seo-chip3', t('seo.chip3'));
  set('seo-chip4', t('seo.chip4'));
  set('seo-chip5', t('seo.chip5'));
  set('seo-hub', t('seo.hub'));
  set('seo-sib1', t('seo.sib1'));
  set('seo-sib2', t('seo.sib2'));
  set('seo-helph', t('seo.helph'));
  set('seo-help1', t('seo.help1'));
  set('seo-help2', t('seo.help2'));
  set('seo-help3', t('seo.help3'));
  set('seo-help4', t('seo.help4'));
  set('seo-help5', t('seo.help5'));
  set('seo-help6', t('seo.help6'));
  set('seo-playh', t('seo.playh'));
  set('seo-playb', t('seo.playb'));
  set('seo-playb2', t('seo.playb2'));
  set('seo-faqh', t('seo.faqh'));
  set('seo-faq1q', t('seo.faq1q'));
  set('seo-faq1a', t('seo.faq1a'));
  set('seo-faq2q', t('seo.faq2q'));
  set('seo-faq2a', t('seo.faq2a'));
  set('seo-faq3q', t('seo.faq3q'));
  set('seo-faq3a', t('seo.faq3a'));
  // the section's aria-label is part of the copy too — swap it with the rest
  document.querySelector('.crawl-card')?.setAttribute('aria-label', t('seo.about'));
}

applySeoCard();
onLocaleChange(applySeoCard);

// The About button (next to the game-lab chip) opens the card as a fullscreen
// scroll layer; Escape closes it. The Escape listener runs in capture and stops
// propagation while the overlay is open, so the game's own key handling never
// sees keys then; closed, it intercepts nothing.
const about = document.getElementById('seo-about');
const card = document.querySelector('.crawl-card');
if (about && card) {
  const close = () => { card.classList.remove('open'); about.focus(); };
  about.addEventListener('click', () => {
    if (card.classList.contains('open')) { close(); return; }
    card.classList.add('open');
    if (!card.hasAttribute('tabindex')) card.tabIndex = -1;
    card.focus();
  });
  window.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && card.classList.contains('open')) {
      e.stopPropagation();
      close();
    }
  }, true);
}
