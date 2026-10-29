/**
 * Static DOM wiring. Every user-visible string in index.template.html carries
 * a data-i18n attribute; this module rewrites them all. On a locale switch the
 * whole set is re-applied - the template is small, and patching node by node
 * is how strings get missed. The static Chinese text inside those elements is
 * only a pre-boot default: the script sits at the end of <body>, so applyDom
 * runs before first paint.
 *
 * Attributes:
 *   data-i18n="key"        -> textContent
 *   data-i18n-html="key"   -> innerHTML (strings with <kbd>/<br/> markup)
 *   data-i18n-title="key"  -> title tooltip
 *   data-i18n-aria="key"   -> aria-label
 */

import { t, getLocale, onLocaleChange } from './index.js';

export function applyDom() {
  document.querySelectorAll('[data-i18n]').forEach((el) => {
    el.textContent = t(el.dataset.i18n);
  });
  document.querySelectorAll('[data-i18n-html]').forEach((el) => {
    el.innerHTML = t(el.dataset.i18nHtml);
  });
  document.querySelectorAll('[data-i18n-title]').forEach((el) => {
    el.title = t(el.dataset.i18nTitle);
  });
  document.querySelectorAll('[data-i18n-aria]').forEach((el) => {
    el.setAttribute('aria-label', t(el.dataset.i18nAria));
  });
  // language toggle: highlight the active side
  document.querySelectorAll('.lang [data-l]').forEach((s) => {
    s.classList.toggle('on', s.dataset.l === getLocale());
  });
}

applyDom();
onLocaleChange(applyDom);
