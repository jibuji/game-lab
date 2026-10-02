/**
 * i18n scenario — proves the localisation layer works in the REAL game, not just
 * in the dictionary files.
 *
 * tools/i18n-check.mjs proves every key exists in both languages. That is
 * necessary and it is not sufficient: it would happily pass while the HUD still
 * rendered English because nobody wired `t()` into the template. So this walks
 * the actual flow and asserts what the player would SEE:
 *
 *   · boot detection        — ?lang=zh, ?lang=en, and the detection RULE over
 *                             synthetic tag lists (a headless Chrome always
 *                             reports en-US, so the rule is otherwise untestable)
 *   · every screen          — title, seed chooser, in-game HUD
 *   · live switching        — click the control, the OPEN screen changes, and it
 *                             changes to the right language, not a rebuild that
 *                             quietly kept the old one
 *   · persistence           — an explicit choice survives a reload
 *   · in-world text         — impact words are drawn into a canvas, so they need
 *                             their own assertion; they are the one part of the UI
 *                             a DOM query cannot see at all
 *   · refusal toasts        — those strings come from the game systems, so a
 *                             green HUD proves nothing about them
 */

const CJK = /[一-鿿]/;
let checks = 0;
const failures = [];

function ok(cond, label, detail) {
  checks++;
  if (!cond) failures.push(`${label}${detail !== undefined ? ` — ${JSON.stringify(detail)}` : ""}`);
}

/** Centre of a selector, as a page.click() argument pair. */
async function clickSel(page, sel, sleep) {
  const r = await page.evaluate(`
    const el = document.querySelector(${JSON.stringify(sel)});
    if (!el) return null;
    const b = el.getBoundingClientRect();
    return { x: b.left + b.width / 2, y: b.top + b.height / 2 };
  `);
  if (!r) throw new Error(`i18n scenario: no element ${sel}`);
  await page.click(r.x, r.y);
  await sleep(300);
}

async function phase(name, fn) {
  const before = failures.length;
  await fn();
  const added = failures.length - before;
  console.log(`  ${added ? "FAIL" : "ok  "}  ${name}${added ? ` (${added})` : ""}`);
}

export default async function i18n(ctx) {
  const { page, shot, run, advance, sleep, say, errors } = ctx;
  const origin = await run("return location.origin;");
  const NAV = async (q = "") => {
    await page.goto(origin + "/" + q, { timeoutMs: 30000 });
    for (let i = 0; i < 120; i++) {
      const ready = await page.evaluate("return !!(window.ZOO && window.ZOO.strings && window.ZOO_I18N);").catch(() => false);
      if (ready) break;
      await sleep(120);
    }
    await sleep(350);
  };

  const strings = () => run("return window.ZOO.strings();");
  const heading = () =>
    page.evaluate("const h = document.querySelector('#screenLayer h1'); return h ? h.textContent.trim() : null;");

  await phase("boot: ?lang=zh resolves to Chinese", async () => {
    await NAV("?lang=zh");
    const s = await strings();
    ok(s.locale === "zh", "locale is zh", s.locale);
    ok(s.docLang === "zh-CN", "document.lang is zh-CN", s.docLang);
    ok(CJK.test(String(s.shovel)), "shovel label is Chinese", s.shovel);
    ok(s.packets.filter(Boolean).every((n) => CJK.test(n)), "seed packets are Chinese", s.packets);
    const h = await heading();
    ok(h && CJK.test(h), "title screen heading is Chinese", h);
    await shot("i18n-01-title-zh.png");
  });

  await phase("boot: ?lang=en resolves to English", async () => {
    await NAV("?lang=en");
    const s = await strings();
    ok(s.locale === "en", "locale is en", s.locale);
    ok(s.docLang === "en", "document.lang is en", s.docLang);
    ok(s.shovel === "SHOVEL", "shovel label is English", s.shovel);
    ok(s.packets.filter(Boolean).every((n) => !CJK.test(n)), "seed packets are English", s.packets);
    await shot("i18n-02-title-en.png");
  });

  await phase("detection rule: zh* -> zh, anything else -> en", async () => {
    const cases = [
      [["zh-CN", "en-US"], "zh"], // user's first choice, even with English behind it
      [["zh"], "zh"],
      [["zh-TW"], "zh"], // Traditional tag still lands on Simplified
      [["zh-Hant-HK"], "zh"],
      [["en-GB"], "en"],
      [["en-GB", "zh-CN"], "en"], // first PREFERENCE wins, not "any Chinese anywhere"
      [["ja-JP"], "en"],
      [["fr-CA"], "en"],
      [[], "en"], // no signal at all
    ];
    for (const [tags, want] of cases) {
      const got = await page.evaluate(`return window.ZOO_I18N.detectLocale(${JSON.stringify(tags)});`);
      ok(got === want, `detectLocale([${tags.join(", ")}]) === ${want}`, got);
    }
  });

  await phase("seed chooser renders in Chinese", async () => {
    await NAV("?lang=zh");
    await clickSel(page, "#titleStart", sleep);
    const h = await heading();
    ok(h && CJK.test(h), "chooser heading is Chinese", h);
    const names = await page.evaluate(
      "return [...document.querySelectorAll('.cp-name')].map(e => e.textContent.trim());",
    );
    ok(names.length >= 8, "chooser lists the plants", names.length);
    ok(names.every((n) => CJK.test(n)), "every chooser name is Chinese", names);
    ok(
      names.includes("向日葵") && names.includes("高坚果"),
      "official PvZ names, not literal translations of the English",
      names,
    );
    const buttons = await page.evaluate(
      "return [...document.querySelectorAll('#screenLayer button')].map(b => b.textContent.trim());",
    );
    ok(buttons.some((b) => b === "开始关卡"), "chooser buttons are Chinese", buttons);
    ok(buttons.some((b) => b === "随机"), "randomise button is Chinese", buttons);
    await shot("i18n-03-chooser-zh.png");
  });

  await phase("live switch rebuilds the OPEN screen", async () => {
    await clickSel(page, '.lang-opt[data-locale="en"]', sleep);
    const s = await strings();
    ok(s.locale === "en", "locale switched to en", s.locale);
    ok((await heading()) === "CHOOSE YOUR SEEDS", "the chooser itself re-rendered in English", await heading());
    const names = await page.evaluate(
      "return [...document.querySelectorAll('.cp-name')].map(e => e.textContent.trim());",
    );
    ok(names.every((n) => !CJK.test(n)), "chooser names switched too", names.slice(0, 3));
    await shot("i18n-04-chooser-en-after-switch.png");

    await clickSel(page, '.lang-opt[data-locale="zh"]', sleep);
    ok((await strings()).locale === "zh", "switched back to zh");
    ok(CJK.test(String(await heading())), "and back again", await heading());
  });

  await phase("in-game HUD is Chinese", async () => {
    await NAV("?lang=zh");
    await clickSel(page, "#titleStart", sleep);
    await clickSel(page, "#chooserStart", sleep);
    await sleep(400);
    const s = await strings();
    ok(s.locale === "zh", "still zh after starting a level", s.locale);
    ok(/第\s*1\s*关/.test(String(s.progress)), "progress label is Chinese", s.progress);
    ok(s.packets.filter(Boolean).every((n) => CJK.test(n)), "in-game packets are Chinese", s.packets);
    ok(s.screenHeading === null, "no screen is covering the lawn", s.screenHeading);
    await shot("i18n-05-ingame-zh.png");
  });

  await phase("seed tooltip: translated AND fully substituted", async () => {
    // The tooltip is the one place a blurb is rendered outside the help page, and
    // it is the one that broke when blurbs gained {placeholder} numbers: with no
    // params it would have shown a literal "每 {interval} 秒结出 {sun} 阳光" to
    // the player. Hover it for real and read what is actually on screen.
    const at = await page.evaluate(`
      const el = document.querySelector('.seed-packet[data-id="sunflower"]');
      if (!el) return null;
      const r = el.getBoundingClientRect();
      return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
    `);
    ok(!!at, "the sunflower packet is in the bank", at);
    await page.mouseMove(at.x - 60, at.y - 40);
    await page.mouseMove(at.x, at.y);
    await sleep(320);
    const tip = await page.evaluate(`
      const e = document.querySelector('.seed-tooltip.visible .tip-blurb');
      return e ? e.textContent.trim() : null;
    `);
    ok(!!tip, "tooltip is open", tip);
    ok(CJK.test(String(tip)), "tooltip blurb is Chinese", tip);
    ok(!/\{[a-z]+\}/i.test(String(tip)), "no unreplaced placeholder leaked into the tooltip", tip);
    const truth = await run(`
      const c = window.ZOO.catalog().plants.find(p => p.id === 'sunflower');
      return { cost: c.cost };
    `);
    // 19s interval and 25 sun come from config, so quote the config, not a literal.
    ok(/19/.test(String(tip)) && /25/.test(String(tip)), "the blurb quotes the real configured numbers", tip);
    ok(!new RegExp(String(truth.cost)).test(String(tip)), "and does not confuse cost with sun value", tip);
  });

  await phase("help page: content is translated and comes from config", async () => {
    // Opened from the PAUSE menu, because that is the harder round trip and the
    // one that can strand a player.
    await run("window.ZOO.game.hud.showMenu(); return true;");
    await sleep(250);
    await clickSel(page, "#helpBtn", sleep);
    const h = await heading();
    ok(h === "玩法说明", "help heading is Chinese", h);

    const body = await page.evaluate(
      "const s = document.querySelector('.help-scroll'); return s ? s.textContent.replace(/\\s+/g,' ') : null;",
    );
    ok(!!body, "the help body exists", body && body.slice(0, 40));

    // Every plant in the catalogue gets a card — a roster that silently drops
    // the newest plant is the classic way an almanac goes wrong.
    const cardNames = await page.evaluate(
      "return [...document.querySelectorAll('.hc-name')].map(e => e.textContent.trim());",
    );
    ok(cardNames.length === 13, "all 13 plants have a card", cardNames.length);
    ok(cardNames.every((n) => CJK.test(n)), "every plant card name is Chinese", cardNames);

    const zombieNames = await page.evaluate(
      "return [...document.querySelectorAll('.hz-name')].map(e => e.textContent.trim());",
    );
    ok(zombieNames.length === 7, "all 7 zombies are listed", zombieNames.length);
    ok(zombieNames.some((n) => n.includes("橄榄球僵尸")), "zombies use the official Chinese names", zombieNames);

    // NUMBERS MUST COME FROM config, not from prose that a retune invalidates.
    const cfg = await page.evaluate(`
      const g = window.ZOO;
      return { waves: g.game.director.totalWaves, dps: 100, three: g.catalog().plants.find(p=>p.id==='threepeater').cost };
    `);
    ok(body.includes(String(cfg.waves)), "wave count matches the director", cfg.waves);
    ok(body.includes(String(cfg.dps)), "bite damage is quoted correctly", cfg.dps);
    ok(body.includes(String(cfg.three)), "threepeater cost matches config", cfg.three);
    // The speed multiplier is DERIVED (football / basic); 0.51 / 0.2135 = 2.4.
    ok(/2\.4/.test(body), "football speed is quoted as a derived multiplier, not raw units", body.match(/[\d.]+倍/g));
    await shot("i18n-09-help-zh.png");
  });

  await phase("help page: the bottom of the page is reachable and translated", async () => {
    const at = await page.evaluate(`
      const s = document.querySelector('.help-scroll');
      s.scrollTop = s.scrollHeight;
      return { top: s.scrollTop, max: s.scrollHeight - s.clientHeight };
    `);
    await sleep(220);
    ok(at.top > 0 && Math.abs(at.top - at.max) < 4, "scrolled all the way to the end", at);
    const tail = await page.evaluate(
      "const s = document.querySelector('.help-scroll'); return s.textContent.replace(/\\s+/g,' ');",
    );
    ok(/小推车/.test(tail), "lawnmower rules are present", null);
    ok(/开局/.test(tail), "opening advice is present", null);
    await shot("i18n-11-help-zh-bottom.png");
  });

  /**
   * NUMERIC PARITY BETWEEN LOCALES.
   *
   * This exists because of a real bug: the newspaper zombie's line rendered
   * "以 倍速度狂奔" — an empty `{speed}` slot — because its BASE speed equals the
   * baseline, so the helper that computes the multiplier returned nothing. The
   * sentence still "translated", the page still looked translated, and nothing
   * failed: the translation was correct and the DATA feeding it was not.
   *
   * So: every number the English page shows, the Chinese page must show too,
   * and no extras. Costs, cooldowns, wave count, damage and the derived speed
   * multiples are all config-derived, so this should hold exactly — and if it
   * ever stops holding, a retune or a copy edit has drifted them apart.
   */
  await phase("help page: both locales show the SAME numbers", async () => {
    const nums = () =>
      page.evaluate(`
        const s = document.querySelector('.help-scroll');
        // "3x3" and "3×3" are the same dimension written with different glyphs,
        // and the raw token count differs (two 3s vs one). Collapse them first,
        // or the check fails on typography instead of on data.
        const flat = (s ? s.textContent : '').replace(/(\\d)\\s*[x×]\\s*(\\d)/g, '$1x$2');
        return flat.match(/\\d+(?:\\.\\d+)?/g) || [];
      `);
    const zhNums = (await nums()).slice().sort();
    await clickSel(page, '.lang-opt[data-locale="en"]', sleep);
    const enNums = (await nums()).slice().sort();
    await clickSel(page, '.lang-opt[data-locale="zh"]', sleep);

    const zhSet = zhNums.join(",");
    const enSet = enNums.join(",");
    ok(zhSet === enSet, "identical number multiset in zh and en", {
      onlyZh: zhNums.filter((n) => !enNums.includes(n)),
      onlyEn: enNums.filter((n) => !zhNums.includes(n)),
      zhCount: zhNums.length,
      enCount: enNums.length,
    });
    const tail = await page.evaluate(
      "const s = document.querySelector('.help-scroll'); return s.textContent.replace(/\\s+/g,' ');",
    );
    ok(!/以\s*倍速度/.test(tail), "no zombie line has an empty multiplier slot", tail.match(/.{6}倍速度.{4}/));
    ok(/2\.\d\s*倍/.test(tail), "the derived multiplier actually rendered", tail.match(/[\d.]+ ?倍/g));
  });

  await phase("help page: it scrolls, and Back is never inside the scroller", async () => {
    const m = await page.evaluate(`
      const s = document.querySelector('.help-scroll');
      const b = document.getElementById('helpBack');
      return {
        scrollable: s.scrollHeight > s.clientHeight + 4,
        clipped: s.scrollHeight > s.clientHeight,
        backInside: !!(b && s.contains(b)),
        backVisible: !!(b && b.getBoundingClientRect().height > 0),
      };
    `);
    ok(m.scrollable, "the help body actually scrolls (it is too long to fit)", m);
    ok(!m.backInside, "Back lives outside the scroll region, so it cannot scroll away", m);
    ok(m.backVisible, "Back is on screen", m);
  });

  await phase("help page: live language switch", async () => {
    await clickSel(page, '.lang-opt[data-locale="en"]', sleep);
    ok((await heading()) === "HOW TO PLAY", "help heading switched to English", await heading());
    const cardNames = await page.evaluate(
      "return [...document.querySelectorAll('.hc-name')].map(e => e.textContent.trim());",
    );
    ok(cardNames.includes("Threepeater") && cardNames.includes("Tall-nut"), "plant cards switched too", cardNames.slice(0, 3));
    await shot("i18n-10-help-en.png");
    await clickSel(page, '.lang-opt[data-locale="zh"]', sleep);
    ok((await heading()) === "玩法说明", "and switched back");
  });

  await phase("help page: Back returns to the pause menu it came from", async () => {
    await clickSel(page, "#helpBack", sleep);
    const h = await heading();
    ok(h === "已暂停", "we are back on the pause menu, not the title screen", h);
    const paused = await run("return window.ZOO.game.loop.paused;");
    ok(paused === true, "and the game is still paused, as the pause menu requires", paused);
  });

  await phase("wave start updates the label and the banner, in Chinese", async () => {
    // startWave() rather than advance(16): the first wave's timing is the
    // director's business, and a test that has to guess when it begins fails for
    // a reason that has nothing to do with localisation.
    await run("window.ZOO.startWave(); return true;");
    // The banner lives 1.8s of GAME time, and banners expire on game time by
    // contract — so read it inside that window or it is legitimately gone.
    await advance(0.3);
    await sleep(160);
    const banner = await page.evaluate(
      "const b = document.querySelector('.banner'); return b ? b.textContent.trim() : null;",
    );
    ok(banner && CJK.test(banner), "wave banner is Chinese", banner);
    ok(/波/.test(String(banner)), "and it says the word for wave", banner);

    await advance(2);
    await sleep(160);
    const s = await strings();
    ok(
      /第\s*1\s*\/\s*12\s*波/.test(String(s.progress)),
      "progress label tracks the wave, in Chinese",
      s.progress,
    );
  });

  await phase("refusal toast is translated (it comes from the game systems)", async () => {
    await run(`
      const g = window.ZOO.game;
      g.sun = 0;
      g.input.refuse({ col: 3, row: 2 }, 'peashooter');
      return true;
    `);
    await sleep(200);
    const toast = await page.evaluate("const e = document.querySelector('.toast'); return e ? e.textContent.trim() : null;");
    ok(toast && CJK.test(toast), "refusal toast is Chinese", toast);
    ok(!/Peashooter/.test(String(toast)), "toast names the plant in Chinese, not English", toast);
    await shot("i18n-06-toast-zh.png");
  });

  /**
   * Photograph an impact word reliably.
   *
   * Two traps, both of which produced a screenshot with no word on it and read
   * like a localisation failure:
   *
   *   · the sprite lives 0.92s while the loop runs in REAL time, so firing and
   *     then capturing is a race this machine does not always win. Fixed by
   *     stepping the fixed timestep to mid-pop and PAUSING before capturing.
   *   · KABOOM has a 1.2s per-word COOLDOWN by contract, and the previous phase
   *     had just fired one. So clear the cooldown first — the suppression was
   *     the game working correctly, and the empty frame was the bug in the test.
   */
  const shootWord = async (name, row = 2) => {
    await run("window.ZOO.resume(); return true;");
    await advance(1.5); // clear the per-word cooldown
    await run(`
      const g = window.ZOO.game;
      g.fx.word('KABOOM', g.grid.cellCenterX(4), g.grid.cellCenterZ(${row}), { row: ${row} });
      return true;
    `);
    await advance(0.42); // mid-pop: scaled up, still fully opaque
    await run("window.ZOO.pause(); return true;");
    await shot(name);
    await run("window.ZOO.resume(); return true;");
    await sleep(60);
  };

  await phase("impact words are localised on the canvas", async () => {
    // Fire and read in ONE round trip — see shootWord for why the timing here
    // cannot tolerate a sleep between the two steps.
    const id = await run(`
      const g = window.ZOO.game;
      g.fx.word('KABOOM', g.grid.cellCenterX(4), g.grid.cellCenterZ(2), { row: 2 });
      const w = g.fx.words.items.find(i => i.active);
      return w ? w.id : null;
    `);
    ok(id === "KABOOM", "the sprite reports the stable KEY, not the rendered string", id);
    await shootWord("i18n-07-impact-word-zh.png");
  });

  await phase("switching mid-level re-bakes the impact words", async () => {
    await run("window.ZOO.setLocale('en'); return true;");
    await sleep(250);
    const packets = (await strings()).packets;
    ok(packets.filter(Boolean).every((n) => !CJK.test(n)), "in-game packets switched to English", packets);
    await shootWord("i18n-08-impact-word-en.png");
    await run("window.ZOO.setLocale('zh'); return true;");
    await sleep(250);
    const back = (await strings()).packets;
    ok(back.filter(Boolean).every((n) => CJK.test(n)), "in-game packets came back to Chinese", back);
  });

  await phase("no missing keys were ever hit", async () => {
    const s = await strings();
    ok(s.missing.length === 0, "missingKeys is empty", s.missing);
  });

  /**
   * Sweep the WHOLE hud subtree for an unsubstituted `{placeholder}`.
   *
   * `t()` deliberately renders an unknown placeholder back as `{name}` rather
   * than as an empty string, which is right for a typo (it is visible) and wrong
   * for a param the caller forgot to pass (it ships to a player). Neither shows
   * up in a key-coverage check, so this is the only thing that sees it.
   */
  await phase("no {placeholder} leaked into any rendered text", async () => {
    const leaks = await page.evaluate(`
      const root = document.getElementById('hud');
      const hits = [];
      const walk = (n) => {
        if (n.nodeType === 3) {
          if (/\\{\\w+\\}/.test(n.nodeValue)) hits.push(n.nodeValue.trim().slice(0, 70));
          return;
        }
        for (const c of n.childNodes) walk(c);
      };
      if (root) walk(root);
      return hits;
    `);
    ok(leaks.length === 0, "the HUD contains no unsubstituted placeholder", leaks);
  });

  await phase("an explicit choice survives a reload with no ?lang", async () => {
    await NAV("?lang=zh");
    await NAV("");
    const s = await strings();
    ok(s.locale === "zh", "stored choice survived the reload", s.locale);
    const stored = await page.evaluate("return localStorage.getItem('zoo.locale');");
    ok(stored === "zh", "the choice is persisted under zoo.locale", stored);
  });

  await phase("console stayed clean", async () => {
    const errs = errors();
    ok(errs.length === 0, "no page errors", errs.slice(0, 3));
  });

  say(`checks run: ${checks}`);
  if (failures.length) {
    console.log(`\nFAILED: ${failures.length}/${checks}`);
    for (const f of failures) console.log(`  · ${f}`);
    return;
  }
  console.log(`\n${checks}/${checks} assertions PASS`);
}
