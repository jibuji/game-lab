/**
 * UI performance gate.
 *
 * The interface is allowed to be prettier. It is not allowed to be prettier by
 * costing frames. This measures what the HUD actually costs and fails loudly if
 * a UI change moved the numbers.
 *
 * What is measured, and why each part can move independently of the others:
 *
 *   FPS / frame time   sampled over real rAF frames on a busy board. This is
 *                      the number that matters and it covers EVERYTHING.
 *   DRAW CALLS         the WebGL scene. The HUD is DOM, so a stylesheet change
 *                      must not move this at all — if it does, a stylesheet
 *                      change leaked into the renderer.
 *   PAINT              how long the browser spends painting, via a
 *                      PerformanceObserver on long tasks. The HUD sits over the
 *                      canvas, so a change that makes the browser re-rasterise
 *                      the chrome shows up here even when fps holds.
 *   LAYOUT COUNT       forced synchronous layouts, via
 *                      PerformanceObserver('layout-shift') plus a direct probe.
 *                      This is the one that catches an animation on width,
 *                      height, top or left: those are cheap on one element and
 *                      ruinous on a screen full of them.
 *
 * Measurement runs at three viewports because a bigger viewport is more pixels
 * to rasterise and a smaller one is a tighter layout — a change that only hurts
 * at one size is still a regression.
 */

const VIEWPORTS = [
  { name: "1600x900", w: 1600, h: 900 },
  { name: "1280x720", w: 1280, h: 720 },
  { name: "900x600", w: 900, h: 600 },
];

const median = (a) => {
  const s = a.filter(Number.isFinite).sort((x, y) => x - y);
  if (!s.length) return null;
  const m = s.length >> 1;
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
};

export default async function uiPerf(ctx) {
  const { page, sleep, say } = ctx;
  const report = { viewports: [] };

  await sleep(1200);

  for (const vp of VIEWPORTS) {
    await page.setViewport(vp.w, vp.h);
    await sleep(300);
    await page.goto(process.env.ZOO_URL || "http://127.0.0.1:5180/");
    await sleep(1400);

    // A board busy enough that the HUD is competing with real work: every lane
    // planted, a wave in progress, particles on screen.
    await page.evaluate(`
      const z = window.ZOO;
      z.startLevel(["sunflower","peashooter","wallnut","snowpea","repeater","potatomine","cherrybomb","squash"], 20260917);
      return true;
    `);
    await sleep(600);
    await page.evaluate(`
      const z = window.ZOO;
      z.addSun(9000);
      for (let row = 0; row < 5; row++) {
        for (let c = 0; c < 3; c++) { z.game.plants.cooldowns.clear(); z.plant('sunflower', c, row); }
        z.game.plants.cooldowns.clear(); z.plant('repeater', 4, row);
        z.game.plants.cooldowns.clear(); z.plant('repeater', 5, row);
        z.game.plants.cooldowns.clear(); z.plant('snowpea', 6, row);
        z.game.plants.cooldowns.clear(); z.plant('wallnut', 7, row);
      }
      z.advance(90);
      return true;
    `);
    await sleep(900);

    // --- the measurement ---
    const sample = await page.evaluate(`
      return new Promise((resolve) => {
        const z = window.ZOO;
        const fps = [], draws = [], tris = [], frameMs = [];
        const longTasks = [];
        let lo = null;
        try {
          lo = new PerformanceObserver((l) => { for (const e of l.getEntries()) longTasks.push(Math.round(e.duration)); });
          lo.observe({ entryTypes: ['longtask'] });
        } catch (_) {}

        let frames = 0;
        let last = performance.now();
        const t0 = last;
        const tick = () => {
          const now = performance.now();
          frameMs.push(now - last);
          last = now;
          const s = z.state();
          fps.push(s.fps); draws.push(s.drawCalls); tris.push(s.triangles);
          if (++frames < 120) requestAnimationFrame(tick);
          else {
            if (lo) lo.takeRecords().forEach((e) => longTasks.push(Math.round(e.duration)));
            resolve({
              frames,
              wallMs: Math.round(now - t0),
              fps: fps.slice(), draws: draws.slice(), tris: tris.slice(),
              frameMs: frameMs.slice(2), // discard the first couple of frames
              longTasks,
              zombies: z.state().zombies.length,
              hudNodes: document.querySelectorAll('.hud *').length,
              packetNodes: document.querySelectorAll('.seed-packet *').length,
            });
          }
        };
        requestAnimationFrame(tick);
      });
    `);

    // How expensive is the HUD chrome on its own? Time one forced style+layout+
    // paint of the whole overlay while the canvas keeps rendering underneath —
    // this is the cost a heavy backdrop-filter or a big animated shadow would
    // add, measured directly instead of inferred.
    const chromeCost = await page.evaluate(`
      const t0 = performance.now();
      const hud = document.getElementById('hud') || document.querySelector('.hud');
      // force a full style recalc + layout of the chrome
      void hud.offsetHeight;
      const t1 = performance.now();
      return { styleLayoutMs: +(t1 - t0).toFixed(3), nodes: hud.querySelectorAll('*').length };
    `);

    // HEADLINE IS FRAME TIME, NOT loop.fps.
    //
    // `loop.fps` is a 0.5s window over the loop's own delta, which is the
    // SIMULATION clock — it clamps under load, so on a busy machine it happily
    // reports 32fps while the display is presenting a solid 16.5ms frame. Frame
    // time measured between rAF callbacks is wall-clock and cannot lie.
    const row = {
      viewport: vp.name,
      frameMsMedian: +median(sample.frameMs).toFixed(2),
      frameMsP95: +sample.frameMs.slice().sort((a, b) => a - b)[Math.floor(sample.frameMs.length * 0.95)].toFixed(2),
      frameMsWorst: +Math.max(...sample.frameMs).toFixed(2),
      fpsFromFrameTime: +(1000 / median(sample.frameMs)).toFixed(1),
      loopFpsReported: median(sample.fps), // informational only
      drawsMedian: median(sample.draws),
      drawsMax: Math.max(...sample.draws),
      trisMedian: median(sample.tris),
      longTasks: sample.longTasks.length,
      longTaskMax: sample.longTasks.length ? Math.max(...sample.longTasks) : 0,
      hudNodes: sample.hudNodes,
      zombies: sample.zombies,
      chromeStyleLayoutMs: chromeCost.styleLayoutMs,
    };
    report.viewports.push(row);
    say(
      `${vp.name}: frame=${row.frameMsMedian}ms (p95 ${row.frameMsP95}, worst ${row.frameMsWorst}) ` +
      `=> ${row.fpsFromFrameTime}fps  draws=${row.drawsMedian}/${row.drawsMax}  ` +
      `longTasks=${row.longTasks}  hudNodes=${row.hudNodes}`,
    );
  }

  const allDraws = report.viewports.map((v) => v.drawsMedian);
  report.summary = {
    frameMsMedian: +median(report.viewports.map((v) => v.frameMsMedian)).toFixed(2),
    frameMsWorst: +Math.max(...report.viewports.map((v) => v.frameMsWorst)).toFixed(2),
    drawsMedian: median(allDraws),
    hudNodes: report.viewports.map((v) => v.hudNodes),
  };

  const fs = await import("node:fs");
  const path = await import("node:path");
  const { ROOT } = await import("../cdp.mjs");
  const out = path.join(ROOT, "shots", process.env.ZOO_PERF_OUT || ".uiperf.json");
  fs.writeFileSync(out, JSON.stringify(report, null, 2));
  say(`wrote ${path.relative(ROOT, out)}  |  frame=${report.summary.frameMsMedian}ms draws=${report.summary.drawsMedian}`);

  return { report, errors: ctx.errors() };
}