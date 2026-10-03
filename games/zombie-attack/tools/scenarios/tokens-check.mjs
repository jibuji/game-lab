/**
 * Prove the token layer actually reaches the browser, and that the split
 * stylesheet resolves. A token that parses but never computes is worth nothing.
 */

export default async function tokensCheck(ctx) {
  const { page, sleep, say } = ctx;
  await sleep(1200);
  await page.evaluate("window.ZOO.startLevel(null, 20260917); return true;");
  await sleep(600);

  const out = await page.evaluate(`
    const cs = getComputedStyle(document.documentElement);
    const body = getComputedStyle(document.body);
    const tok = (n) => cs.getPropertyValue(n).trim();
    const pkt = document.querySelector('.seed-packet');
    const bank = document.querySelector('.seed-bank');
    const btn = document.querySelector('.tool-btn');
    return {
      tokens: {
        woodPanel: tok('--wood-panel'), woodChrome: tok('--wood-chrome'),
        woodCard: tok('--wood-card'), woodWell: tok('--wood-well'),
        inkPrimary: tok('--ink-primary'), inkSecondary: tok('--ink-secondary'),
        tBody: tok('--t-body'), tHero: tok('--t-hero'),
        rPanel: tok('--r-panel'), elev1: tok('--elev-1'),
        grainSet: tok('--grain').startsWith('url('),
        lit: tok('--lit').startsWith('inset'),
      },
      // proof the imported files actually applied, not just parsed
      applied: {
        // hud.css reached the page: the packet exists and is sized
        packetW: pkt ? pkt.getBoundingClientRect().width : null,
        bankShadow: bank ? getComputedStyle(bank).boxShadow.slice(0, 60) : null,
        toolBtnRadius: btn ? getComputedStyle(btn).borderTopLeftRadius : null,
      },
      sheets: [...document.styleSheets].map((s) => {
        try { return { href: (s.href || 'inline').split('/').slice(-1)[0], rules: s.cssRules.length }; }
        catch (e) { return { href: (s.href || 'inline').split('/').slice(-1)[0], rules: 'BLOCKED' }; }
      }),
      fontSize: body.fontSize,
    };
  `);

  say(`tokens resolved: ${Object.entries(out.tokens).filter(([, v]) => v && v !== false).length}/${Object.keys(out.tokens).length}`);
  for (const [k, v] of Object.entries(out.tokens)) say(`   ${k.padEnd(13)} ${String(v).slice(0, 46)}`);
  say(`stylesheet rules: ${out.sheets.map((s) => `${s.href}:${s.rules}`).join("  ")}`);
  say(`applied: packetW=${out.applied.packetW}  toolBtnRadius=${out.applied.toolBtnRadius}`);
  say(`root font-size: ${out.fontSize}`);

  const missing = Object.entries(out.tokens).filter(([, v]) => !v || v === false).map(([k]) => k);
  if (missing.length) throw new Error(`tokens did not resolve: ${missing.join(", ")}`);
  return { out, errors: ctx.errors() };
}