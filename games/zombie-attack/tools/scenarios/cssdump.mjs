/**
 * Dump computed styles for every element on every screen.
 *
 * Proves a CSS refactor changed nothing: run it before and after, diff the two
 * JSON files. Rule-level comparison cannot answer the only question that
 * matters here — whether a cascade reordering made a DIFFERENT declaration win
 * — so this reads what the browser actually resolved.
 */

const SCREENS = [
  ["title", `window.ZOO.game.hud.showTitle(); return true;`],
  ["chooser", `window.ZOO.game.hud.showSeedChooser(); return true;`],
  ["help", `window.ZOO.game.hud.showHelp('title'); return true;`],
  ["pause", `window.ZOO.game.hud.showMenu(); return true;`],
  ["win", `window.ZOO.game.addScore(2480); window.ZOO.game.win(); return true;`],
  ["lose", `window.ZOO.game.director.enabled = false; window.ZOO.game.lose(); return true;`],
  ["hud", `window.ZOO.game.hud.closeScreen && window.ZOO.game.hud.closeScreen(); return true;`],
];

const DUMP = `
  const PROPS = [
    'color','background-color','background-image','background-position','background-size','background-repeat',
    'border-top-width','border-right-width','border-bottom-width','border-left-width',
    'border-top-color','border-right-color','border-bottom-color','border-left-color',
    'border-top-style','border-right-style','border-bottom-style','border-left-style',
    'border-top-left-radius','border-top-right-radius','border-bottom-left-radius','border-bottom-right-radius',
    'box-shadow','text-shadow','font-family','font-size','font-weight','font-style','line-height','letter-spacing',
    'text-align','text-transform','text-decoration-line','opacity','filter','backdrop-filter','mix-blend-mode',
    'padding-top','padding-right','padding-bottom','padding-left',
    'margin-top','margin-right','margin-bottom','margin-left',
    'display','position','top','right','bottom','left','width','height',
    'flex-direction','flex-wrap','align-items','justify-content','gap','grid-template-columns',
    'transform','transition','animation-name','overflow','z-index','-webkit-text-stroke-color','-webkit-text-stroke-width',
  ];
  const out = {};
  const els = document.querySelectorAll('body *');
  for (const el of els) {
    const cs = getComputedStyle(el);
    const sig = el.tagName + '#' + (el.id || '') + '.' + [...el.classList].sort().join('.');
    const o = {};
    for (const p of PROPS) o[p] = cs.getPropertyValue(p);
    out[sig] = o;
  }
  return out;
`;

export default async function cssdump(ctx) {
  const { page, sleep, say } = ctx;
  const fs = await import("node:fs");
  const outFile = process.env.ZOO_CSS_DUMP;
  if (!outFile) throw new Error("set ZOO_CSS_DUMP=<path>");
  const all = {};

  await sleep(1500);

  for (const [name, code] of SCREENS) {
    await page.evaluate(code);
    await sleep(700);
    // also exercise the packet states, since those are class-driven
    if (name === "hud") {
      await page.evaluate("window.ZOO.addSun(50); return true;");
      await sleep(250);
      await page.evaluate(`document.querySelector('.seed-packet[data-id="wallnut"]').click(); return true;`);
      await sleep(250);
    }
    all[name] = await page.evaluate(DUMP);
    say(`${name}: ${Object.keys(all[name]).length} elements`);
  }

  fs.writeFileSync(outFile, JSON.stringify(all, null, 1));
  say(`wrote ${outFile}`);
  return { errors: ctx.errors() };
}