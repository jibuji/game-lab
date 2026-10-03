// P9-r8 · item 3: the focus functions themselves.
const { rep, x, done } = require("./_patchlib.cjs");

rep(x(`let lastSend = 0, down = false, skew = 0, declinedFor = -1;`),
    x(`let lastSend = 0, down = false, skew = 0, declinedFor = -1;

// P9-r8 · focus retention across the whole-HUD rewrite. See the note at the queueMicrotask in render() for
// why this is a microtask and not a rAF. Two functions, no state beyond one string, and the only thing
// they touch is .focus({preventScroll:true}) — preventScroll because the HUD is rebuilt while the page is
// scrolled to the hero plate on a phone, and a plain focus() would yank the viewport out from under a
// player who is reading the menu.
let focusKey = null;
function captureFocus() {
  const a = document.activeElement;
  if (!a || a === document.body || a === document.documentElement) return;
  const k = a.dataset && a.dataset.k;
  if (k) focusKey = k;
}
function restoreFocus() {
  if (!focusKey) return;
  // keys are literal strings written by mbtn() below, so this only has to survive quotes
  const el = document.querySelector('#hud [data-k="' + focusKey.replace(/["\\\\]/g, "") + '"]');
  if (!el) { focusKey = null; return; }            // that control is gone (menu closed): stop trying
  if (el === document.activeElement) return;
  el.focus({ preventScroll: true });
}`),
    "B2 focus functions");

done();
