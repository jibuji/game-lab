// The content card at the end of index.html: the zh copy ships in the markup
// so a crawler that never runs script still reads the game, and main.js's
// applyStaticText re-stamps the live locale through data-i18n attributes.
// This module only owns the open/close behaviour — no strings, no imports.
//
// The About button lives in the #lang pill (z 90, above the open card's
// z 80), so a second press is a working close control on a phone that has
// no Escape key. The Escape listener runs in capture and stops propagation
// while the overlay is open, so the game's own Escape (pause) never fires
// behind it; closed, it intercepts nothing.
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
