/**
 * UI frame matrix — every screen, every state, three viewports.
 *
 * THE POINT OF THIS FILE IS COMPARABILITY. A bar frame and a candidate frame
 * are only worth putting side by side if they show the same content, so every
 * shot here is reached by the same deterministic path: fixed seed, fixed plant
 * layout, fixed wave, fixed scroll offsets, fixed viewport. Nothing is "taken
 * whenever it looked good".
 *
 * Output dir comes from ZOO_UI_OUT so the bar capture and every candidate
 * capture run this identical script:
 *   ZOO_UI_OUT=shots/bar    node tools/harness.mjs run tools/scenarios/uishots.mjs
 *   ZOO_UI_OUT=shots/cand-1 node tools/harness.mjs run tools/scenarios/uishots.mjs
 *
 * Naming: <slug>__<viewport>.png — so uibar.mjs can pair them by slug.
 */

import fs from "node:fs";
import path from "node:path";
import { ROOT } from "../cdp.mjs";

const OUT = path.resolve(ROOT, process.env.ZOO_UI_OUT || "shots/uiframes");
const ONLY = (process.env.ZOO_UI_ONLY || "").split(",").map((s) => s.trim()).filter(Boolean);

/** The three widths the UI has to survive. 900x600 exercises the media queries. */
const ALL_VIEWPORTS = [
  { name: "1600x900", w: 1600, h: 900 },
  { name: "1280x720", w: 1280, h: 720 },
  { name: "900x600", w: 900, h: 600 },
];
/**
 * ZOO_UI_VP narrows the matrix. A sub-agent looping on its own screens does not
 * need all three widths on every iteration — it needs them once, at the end.
 * Cutting to two takes a loop from minutes to seconds.
 */
const VIEWPORTS = (process.env.ZOO_UI_VP || "")
  .split(",").map((s) => s.trim()).filter(Boolean)
  .map((n) => ALL_VIEWPORTS.find((v) => v.name === n))
  .filter(Boolean);
const VIEWS = VIEWPORTS.length ? VIEWPORTS : ALL_VIEWPORTS;

/** Fixed seed layout, so the bank is always full and always the same 8 cards. */
const SEEDS = ["sunflower", "peashooter", "wallnut", "snowpea", "repeater", "potatomine", "cherrybomb", "squash"];

const wanted = (slug) => !ONLY.length || ONLY.includes(slug);
// Group names, because the capture walks a linear path: "hud" is six frames,
// "help" is four scroll stops, "chooser" is two states, "end" is two screens.
const GROUPS = { chooser: ["chooser", "chooser-full"], end: ["win", "lose"], hud: ["hud-normal","hud-selected","hud-tooltip","hud-cooling-poor","hud-board","hud-progress"], banner: ["banner-wave","banner-huge","banner-final"] };

export default async function uishots(ctx) {
  const { page, sleep, say } = ctx;
  const url = process.env.ZOO_URL || "http://127.0.0.1:5180/";
  fs.mkdirSync(OUT, { recursive: true });
  const saved = [];
  /**
   * Ground truth for the critic's void check, read off the live DOM at the
   * moment of the shutter rather than written out by hand. A judge that says
   * it sees six packets in a frame that has eight has misread the image, and
   * everything it says about the shadows is then suspect too.
   */
  const truth = {};

  const shotAs = async (slug, vp, expect = null) => {
    const f = path.join(OUT, `${slug}__${vp.name}.png`);
    await page.screenshot(f);
    saved.push(path.basename(f));
    const dom = await page.evaluate(`
      const q = (s) => document.querySelectorAll(s).length;
      // "Visible" has to mean visible to a camera, not laid out. A help card
      // scrolled below the fold still has a non-zero box, so width/height alone
      // reports 13 cards on a screen showing 5 — and a ground truth that lies
      // voids the rounds worth reading.
      const vis = (el) => {
        const b = el.getBoundingClientRect();
        if (b.width <= 1 || b.height <= 1) return false;
        if (b.bottom < 0 || b.right < 0 || b.top > innerHeight || b.left > innerWidth) return false;
        // clip against the scroll container that holds it, if any
        let p = el.parentElement;
        while (p && p !== document.body) {
          const cs = getComputedStyle(p);
          if (/(auto|scroll|hidden)/.test(cs.overflowY + cs.overflowX)) {
            const r = p.getBoundingClientRect();
            const over = Math.min(b.bottom, r.bottom) - Math.max(b.top, r.top);
            if (over < Math.min(b.height * 0.4, 8)) return false;
            break;
          }
          p = p.parentElement;
        }
        return true;
      };
      const vq = (s) => [...document.querySelectorAll(s)].filter(vis).length;
      const overlayUp = !!document.querySelector('.screen-layer.visible') || !!document.querySelector('.hud.menu-open');
      return {
        // a packet only counts as "in the top bar" if the top bar is actually up
        packets: overlayUp ? 0 : vq('.seed-packet'),
        attract: vq('.title-packets .tp'),
        // VISIBLE cards, not cards in the DOM: a judge counts what is on
        // screen, so a help page scrolled to the top has five of them showing
        // even though the page holds thirteen
        cards: overlayUp ? vq('.help-card') || vq('.chooser-packet') || vq('.stat-box') : 0,
        tooltip: !!document.querySelector('.seed-tooltip.visible'),
        progressbar: !overlayUp && !!document.querySelector('.progress-wrap'),
        cooling: overlayUp ? 0 : q('.seed-packet.cooling') + q('.seed-packet.poor'),
        overlayUp,
        overlay: (() => {
          const h = document.querySelector('.screen-layer.visible h1');
          return h ? h.textContent.trim().slice(0, 20) : null;
        })(),
      };
    `);
    // An explicit expectation always wins: the generic DOM read cannot tell a
    // help card from a stat box, and a wrong ground truth makes the void check
    // void the good rounds instead of the bad ones.
    truth[slug] = { ...dom, ...(expect || {}) };
  };

  const centre = (sel) =>
    page.evaluate(`
      const el = document.querySelector(${JSON.stringify(sel)});
      if (!el) return null;
      const b = el.getBoundingClientRect();
      return { x: b.left + b.width / 2, y: b.top + b.height / 2 };
    `);

  const clickSel = async (sel) => {
    const r = await centre(sel);
    if (!r) throw new Error(`uishots: missing ${sel}`);
    await page.click(r.x, r.y);
    await sleep(200);
  };

  const hoverSel = async (sel) => {
    const r = await centre(sel);
    if (!r) return;
    await page.mouseMove(r.x - 30, r.y - 50);
    await page.mouseMove(r.x, r.y);
    await sleep(340);
  };

  const park = async () => {
    const m = await page.evaluate("return { x: innerWidth / 2, y: innerHeight * 0.62 };");
    await page.mouseMove(m.x, m.y);
    await sleep(200);
  };

  /* ---------------------------------------------------------------- */
  for (const vp of VIEWS) {
    await page.setViewport(vp.w, vp.h);
    await sleep(350);
    await page.goto(url);
    await sleep(1600);

    /* ---- title ---- */
    if (wanted("title")) await shotAs("title", vp, { packets: 0, progressbar: false, cooling: 0 });

    /* ---- chooser, then the full-bag state ---- */
    await clickSel("#titleStart");
    await sleep(520);
    if (wanted("chooser")) await shotAs("chooser", vp, { packets: 0, progressbar: false, cooling: 0 });

    await clickSel('.chooser-packet[data-id="squash"]'); // deselect
    await clickSel('.chooser-packet[data-id="threepeater"]'); // back to 8
    await sleep(320);
    if (wanted("chooser")) await shotAs("chooser-full", vp, { packets: 0, progressbar: false, cooling: 0 });

    await clickSel('.chooser-packet[data-id="threepeater"]'); // drop it
    await clickSel('.chooser-packet[data-id="squash"]'); // restore squash
    await clickSel("#chooserStart");
    await sleep(900);

    /* ---- in-game HUD: every packet state ---- */
    await page.evaluate(`window.ZOO.startLevel(${JSON.stringify(SEEDS)}, 20260917); return true;`);
    await sleep(750);
    await page.evaluate("window.ZOO.addSun(50); return true;"); // 50: some affordable, some not
    await sleep(250);
    if (wanted("hud")) await shotAs("hud-normal", vp, { tooltip: false, progressbar: true, cooling: 3 });

    await clickSel('.seed-packet[data-id="wallnut"]');
    await sleep(260);
    if (wanted("hud")) await shotAs("hud-selected", vp, { tooltip: false, progressbar: true, cooling: 3 });

    await hoverSel('.seed-packet[data-id="peashooter"]');
    if (wanted("hud")) await shotAs("hud-tooltip", vp, { tooltip: true, progressbar: true, cooling: 3 });

    const cell = await ctx.cellToScreen(4, 2);
    await page.click(cell.x, cell.y); // plants the wallnut -> recharge sweep
    await sleep(320);
    // Planting already drops the selection (PvZ's own behaviour), so Escape
    // here opened the PAUSE MENU instead and quietly turned four gameplay
    // frames into four copies of the pause screen. Only send it when a
    // selection is genuinely still held.
    const held = await page.evaluate("return window.ZOO.game.input.selected;");
    if (held) await page.key("Escape");
    await sleep(160);
    await hoverSel('.seed-packet[data-id="snowpea"]');
    if (wanted("hud")) await shotAs("hud-cooling-poor", vp, { tooltip: true, progressbar: true, cooling: 4 });
    await park();

    /* ---- a real board mid-fight ---- */
    await page.evaluate(`
      const z = window.ZOO;
      z.addSun(6000);
      for (let row = 0; row < 5; row++) {
        for (let c = 0; c < 3; c++) { z.game.plants.cooldowns.clear(); z.plant('sunflower', c, row); }
        z.game.plants.cooldowns.clear(); z.plant('repeater', 4, row);
        z.game.plants.cooldowns.clear(); z.plant('snowpea', 5, row);
        z.game.plants.cooldowns.clear(); z.plant('wallnut', 6, row);
      }
      return true;
    `);
    await sleep(300);
    await page.evaluate("window.ZOO.advance(64); return true;");
    await sleep(650);
    if (wanted("hud")) await shotAs("hud-board", vp, { tooltip: false, progressbar: true, overlayUp: false, overlay: null });

    await page.evaluate("window.ZOO.advance(46); return true;");
    await sleep(550);
    if (wanted("hud")) await shotAs("hud-progress", vp, { tooltip: false, progressbar: true, overlayUp: false, overlay: null });

    /* ---- toast ---- */
    if (wanted("toast")) {
      await page.evaluate("window.ZOO.game.hud.toast('阳光不够'); return true;");
      await sleep(280);
      await shotAs("toast", vp, { tooltip: false, progressbar: true, overlayUp: false, overlay: null });
      await sleep(1900);
    }

    /* ---- wave banners: the loudest moment in the game ----
       Each kind is raised on its own so the frames compare banner against
       banner; the previous one is dismissed first or the two would stack. */
    if (wanted("banner") || wanted("banner-wave") || wanted("banner-huge") || wanted("banner-final")) {
      const raiseBanner = async (kind, text, sub, life) => {
        await page.evaluate(`
          const hud = window.ZOO.game.hud;
          hud.dismissTransient("banner");
          hud.banner(${JSON.stringify(text)}, ${JSON.stringify(kind)}, { sub: ${JSON.stringify(sub)}, life: ${life} });
          return true;
        `);
        await sleep(420);
      };
      if (wanted("banner-wave") || wanted("banner")) {
        await raiseBanner("wave", "第 6 波", "", 30);
        await shotAs("banner-wave", vp, { tooltip: false, progressbar: true, overlayUp: false, overlay: null });
      }
      if (wanted("banner-huge") || wanted("banner")) {
        await raiseBanner("huge", "一大波僵尸正在接近！", "打头的僵尸举着旗子，快把输出种下。", 30);
        await shotAs("banner-huge", vp, { tooltip: false, progressbar: true, overlayUp: false, overlay: null });
      }
      if (wanted("banner-final") || wanted("banner")) {
        await raiseBanner("final", "最后一波！", "残存的僵尸全都来了，守住草坪。", 30);
        await shotAs("banner-final", vp, { tooltip: false, progressbar: true, overlayUp: false, overlay: null });
      }
      await page.evaluate('window.ZOO.game.hud.dismissTransient("banner"); return true;');
      await sleep(400);
    }

    /* ---- help: four scroll stops, because a long page judged from one
           screenshot is how a long page ends up still ugly at the bottom ---- */
    if (wanted("help")) {
      await page.evaluate("window.ZOO.game.hud.showHelp('title'); return true;");
      await sleep(700);
      const h = await page.evaluate(`
        const s = document.querySelector('.help-scroll');
        return s ? { h: s.scrollHeight, c: s.clientHeight } : null;
      `);
      if (h) {
        const range = Math.max(0, h.h - h.c);
        for (const [slug, f] of [["help-top", 0], ["help-mid", 0.36], ["help-low", 0.7], ["help-bottom", 1]]) {
          await page.evaluate(`(() => { const s = document.querySelector('.help-scroll'); s.scrollTop = ${Math.round(range * f)}; return true; })()`);
          await sleep(340);
          await shotAs(slug, vp, { packets: 0, progressbar: false, cooling: 0 });
        }
      }
      await page.evaluate("window.ZOO.game.hud.closeScreen && window.ZOO.game.hud.closeScreen(); return true;");
      await sleep(350);
    }

    /* ---- pause ---- */
    if (wanted("pause")) {
      await page.evaluate("window.ZOO.game.hud.showMenu(); return true;");
      await sleep(600);
      await shotAs("pause", vp, { packets: 0, progressbar: false, cooling: 0 });
      await page.evaluate("window.ZOO.game.hud.closeScreen && window.ZOO.game.hud.closeScreen(); return true;");
      await sleep(300);
    }

    /* ---- end screens ---- */
    if (wanted("end")) {
      await page.evaluate("window.ZOO.game.addScore(2480); window.ZOO.game.win(); return true;");
      await sleep(1500);
      await shotAs("win", vp, { packets: 0, progressbar: false, cooling: 0 });
      await page.evaluate("window.ZOO.game.restart(); return true;");
      await sleep(600);
      await page.evaluate("window.ZOO.game.director.enabled = false; window.ZOO.game.lose(); return true;");
      await sleep(1500);
      await shotAs("lose", vp, { packets: 0, progressbar: false, cooling: 0 });
    }

    say(`${vp.name}: ${saved.length} frames so far`);
  }

  say(`TOTAL ${saved.length} frames -> ${path.relative(ROOT, OUT)}`);
  // A bar that captured the wrong screen is worse than no bar: it would make
  // every later comparison a comparison of two different things. Fail loudly
  // rather than quietly shipping it.
  const gameplay = ["hud-normal", "hud-selected", "hud-tooltip", "hud-cooling-poor", "hud-board", "hud-progress", "toast"];
  const bad = gameplay.filter((s) => truth[s] && truth[s].overlayUp);
  if (bad.length) throw new Error(`uishots: an overlay was up during ${bad.join(", ")} — those frames are the wrong screen`);
  // Written next to the frames, not per-run: the bar and the candidate show
  // the same states, so one file describes both and the critic can check
  // either against it.
  const tf = path.join(ROOT, "shots", ".uibar-truth.json");
  const prev = fs.existsSync(tf) ? JSON.parse(fs.readFileSync(tf, "utf8")) : {};
  fs.writeFileSync(tf, JSON.stringify({ ...prev, ...truth }, null, 2));
  say(`ground truth for ${Object.keys(truth).length} slugs -> shots/.uibar-truth.json`);

  return { saved, errors: ctx.errors() };
}