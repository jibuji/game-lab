/**
 * First-paint copy for the crawlable shell in index.html.
 *
 * The Chinese strings ship in the HTML so a crawler that does not run script
 * still reads them. This module only rewrites those nodes when the player’s
 * locale is not the default, and it closes the shell when they press start.
 * Key names are literals so tools/i18n-check.mjs can see every one.
 */
import { onLocaleChange, t } from "../i18n/index.js";

const TEXT = [
  ["seo-h1", "seo.h1"],
  ["seo-lead", "seo.lead"],
  ["seo-pitch", "seo.pitch"],
  ["seo-chip1", "seo.chip1"],
  ["seo-chip2", "seo.chip2"],
  ["seo-chip3", "seo.chip3"],
  ["seo-chip4", "seo.chip4"],
  ["seo-chip5", "seo.chip5"],
  ["seo-start", "seo.start"],
  ["seo-hub", "seo.hub"],
  ["seo-pelican", "seo.pelican"],
  ["seo-drift", "seo.drift"],
  ["seo-helph", "seo.helph"],
  ["seo-help1", "seo.help1"],
  ["seo-help2", "seo.help2"],
  ["seo-help3", "seo.help3"],
  ["seo-help4", "seo.help4"],
  ["seo-help5", "seo.help5"],
  ["seo-playh", "seo.playh"],
  ["seo-playb", "seo.playb"],
  ["seo-playb2", "seo.playb2"],
  ["seo-featureh", "seo.featureh"],
  ["seo-feature", "seo.feature"],
  ["seo-faqh", "seo.faqh"],
  ["seo-faq1q", "seo.faq1q"],
  ["seo-faq1a", "seo.faq1a"],
  ["seo-faq2q", "seo.faq2q"],
  ["seo-faq2a", "seo.faq2a"],
  ["seo-faq3q", "seo.faq3q"],
  ["seo-faq3a", "seo.faq3a"],
  ["seo-faq4q", "seo.faq4q"],
  ["seo-faq4a", "seo.faq4a"],
  ["seo-faq5q", "seo.faq5q"],
  ["seo-faq5a", "seo.faq5a"],
];

function applyCrawlCopy() {
  for (const [id, key] of TEXT) {
    const el = document.getElementById(id);
    if (el) el.textContent = t(key);
  }
}

export function mountCrawlShell() {
  applyCrawlCopy();
  onLocaleChange(applyCrawlCopy);
  const start = document.getElementById("seo-start");
  if (!start) return;
  start.addEventListener("click", () => {
    document.documentElement.classList.add("started");
    const stage = document.getElementById("stage");
    if (stage) {
      if (!stage.hasAttribute("tabindex")) stage.tabIndex = -1;
      stage.focus();
    }
  });
}
