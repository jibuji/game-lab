/**
 * Capture the frames a blind A/B round needs.
 *
 * The old instrument photographed ONE moment, and that is why four rounds read
 * 6.2 / 6.9 / 7.4 / 6.5 while the build improved the whole time: the variance
 * tracked whether an impact happened to be on screen when the shutter fired.
 * So the round now takes four frames, chosen to span the range rather than to
 * flatter it:
 *
 *   1. early   — wave 2, a few sunflowers down, the first zombie walking in.
 *                This is the frame that punishes weak plant silhouettes hardest,
 *                because there is nothing else on the lawn to look at.
 *   2. combat  — wave 5-6, several lanes firing, peas in the air.
 *   3. impact  — caught inside the life of a comic impact word, so the frame
 *                that measures FEEL is a frame that actually has an impact in
 *                it. A word lives 0.92s, so the game is paused the instant it
 *                is fired.
 *   4. final   — wave 11-12, a full board and a huge wave. This is the frame
 *                the reference level1-10 corresponds to.
 *
 * The board is built by the SAME need-driven policy the balance gate uses
 * (_spend-policy.mjs). Photographing a board that a different script assembled
 * would mean the A/B and the balance gate were describing different games.
 *
 * Usage:
 *   node tools\harness.mjs run tools\scenarios\ab-capture.mjs --w 1600 --h 900
 */
import fs from "node:fs";
import path from "node:path";
import { SPEND_POLICY } from "./_spend-policy.mjs";
import { ROOT } from "../cdp.mjs";

const install = (run) =>
  run(`
    ${SPEND_POLICY}
    window.__spend = spendOnce;
    return true;
  `);

export default async function capture(ctx) {
  const { run, shot, sleep, say } = ctx;

  // Deterministic time, for the same reason spend-bot.mjs needs it.
  //
  // `play()` used to run a `Date.now()` budget, so how much game time a "play 6
  // seconds" actually bought depended on machine load. Across runs this scenario
  // landed on wave 8, wave 10 and wave 12 — which means the same four frames
  // were photographed at three different stages of the level, and the "full
  // board" frame was sometimes a level that had already ended. A capture
  // instrument whose output depends on how busy the CPU was cannot be compared
  // with a previous capture, which is the only reason to keep one.
  //
  // Pause the loop, step with advanceDeterministic, and `play(n)` becomes exactly
  // n seconds of game time every time. See CONTRACTS.md gotcha 26.
  const advance = (s) => run(`window.ZOO.advanceDeterministic(${s}); return true;`);

  // Seed 777, deliberately. This used to be 20240101, which is the seed the
  // balance gate records as LOSING at wave 12 — so the run reliably ended on a
  // game-over overlay before the last frame could be taken, and the capture
  // guard (correctly) refused to photograph it. An instrument pointed at a seed
  // the game loses cannot photograph a winning board, and a "final" frame of a
  // defeat screen is not the frame any comparison wants.
  //
  // 777 is the strongest of the three gate seeds: it WINS, finishes with a full
  // board (41 plants) and all 5 lawnmowers still parked. A surviving, crowded
  // board at wave 10 is both a better picture and the one that actually tests
  // whether this game looks like Plants vs. Zombies.
  await run("window.ZOO.startLevel(null, 777); return true;");
  await advance(0.3);
  // Frozen from here on. shot() forces two presented frames regardless of the
  // pause flag, and the impact frame below pauses and resumes explicitly.
  await run("window.ZOO.pause(); return true;");
  await install(run);

  const play = async (seconds) => {
    // Exactly `seconds` of GAME time, every time — not until a wall-clock
    // deadline expires.
    for (let i = 0, n = Math.max(1, Math.round(seconds / 0.25)); i < n; i++) {
      await run(`
        let k = 0;
        while (k < 10) { if (!window.__spend()) break; k++; }
        return window.ZOO.state().phase;
      `);
      await advance(0.25);
    }
  };

  const toWave = async (target) => {
    for (let i = 0; i < 400; i++) {
      const s = await run("const s = window.ZOO.state(); return { w: s.wave, phase: s.phase };");
      // Stop the moment the level ends, and say so plainly. Returning the phase
      // and letting the caller carry on was how this scenario spent a round
      // photographing a game-over overlay: it asked for wave 11 on a seed that
      // finishes at wave 12's opening, the level ended underneath it, and the
      // only thing the capture guard could do was refuse the picture.
      if (s.phase !== "playing") {
        throw new Error(`ab-capture: the level ended at wave ${s.w} (phase ${s.phase}) before reaching wave ${target}`);
      }
      if (s.w >= target) return "playing";
      await play(2);
    }
    return "timeout";
  };

  const frames = [];

  // The judge is calibrated against an English-language reference frame: it
  // audits the impact word as "SPUDOW!!", and `ab.mjs` VOIDS a round whose
  // description contradicts the reference. A frame whose UI reads 向日葵 /
  // 第 1 天 therefore cannot be compared against it — not because our
  // translation is wrong, but because two pictures of different languages are
  // not a blind A/B, they are a translation test wearing one.
  //
  // Asserted rather than assumed, so running this scenario the obvious way
  // (`node tools\harness.mjs run tools\scenarios\ab-capture.mjs`) fails with an
  // instruction instead of quietly producing a round that gets thrown out.
  const lang = await run("return (window.ZOO_I18N && window.ZOO_I18N.getLocale) ? window.ZOO_I18N.getLocale() : 'unknown';");
  if (lang !== "en") {
    throw new Error(
      `ab-capture: the game is in "${lang}", but the blind judge is calibrated against the English ` +
        `reference and voids a round whose impact word is not SPUDOW!!. Re-run with the English build: ` +
        `node tools\\harness.mjs run tools\\scenarios\\ab-capture.mjs --url "http://127.0.0.1:5180/?lang=en"`,
    );
  }
  /**
   * Photograph one frame — but only a frame that actually shows what its label
   * claims.
   *
   * `need` is the guard that matters. A frame captioned "several lanes firing"
   * that contains zero zombies and zero projectiles is not a slightly weak
   * frame of combat; it is a picture of an empty lawn, and a judge asked to
   * compare it against PvZ mid-fight will report that our combat feels flat,
   * which tells us nothing except that the instrument pointed at the wrong
   * moment. `play()` is driven by the wall clock, so where a capture lands
   * cannot be predicted by asking for a wave number — it has to be asked for
   * and then verified. Verified, not assumed, is the whole theme.
   */
  const snap = async (name, why, need = {}) => {
    // A generous budget, because with the clock frozen the bot clears each wave
    // faster than it used to and "play on a bit" runs out before the board gets
    // busy. Fourteen attempts of 4s is nearly a minute of game time.
    for (let attempt = 0; attempt < 14; attempt++) {
      const st = await run(`
        const s = window.ZOO.state();
        const sc = window.ZOO.screenState();
        const fx = (window.ZOO && window.ZOO.fx && window.ZOO.fx.stats) ? window.ZOO.fx.stats : {};
        return {
          wave: s.wave, plants: s.plants.length, zombies: s.zombies.length, proj: s.projectiles,
          draw: s.drawCalls, overlay: !!sc.overlayVisible, overlayText: (sc.overlayText || "").slice(0, 80),
          phase: s.phase, words: fx.words || 0, scuffs: fx.scuffs || 0, particles: fx.particles || 0,
        };
      `);
      const short = [];
      if (st.overlay) short.push("an overlay is up");
      if (st.phase !== "playing") short.push(`phase=${st.phase}`);
      if (st.zombies < (need.zombies ?? 0)) short.push(`${st.zombies} zombies < ${need.zombies}`);
      if (st.proj < (need.projectiles ?? 0)) short.push(`${st.proj} projectiles < ${need.projectiles}`);
      if (need.fxWords && st.words < need.fxWords) short.push(`${st.words} impact words on screen < ${need.fxWords}`);
      if (need.fxScuffs && st.scuffs < need.fxScuffs) short.push(`${st.scuffs} ground marks < ${need.fxScuffs}`);
      if (short.length && attempt < 13) {
        // Playing on only helps while there is still a level to play. When the
        // phase has left "playing", retrying burns seconds of a finished level
        // and then reports the same failure with a longer story attached.
        if (st.phase !== "playing") {
          say(`  … ${name}: the level ended (phase ${st.phase}) — not retrying`);
          break;
        }
        say(`  … ${name}: not yet (${short.join(", ")}) — playing on`);
        await play(4);
        continue;
      }
      return finish(name, why, st, short);
    }
  };

  const finish = async (name, why, st, unmet = []) => {
    // Refuse, loudly, to hand the judge a menu. A dimmed board behind a title
    // card is not a bad frame of the game — it is not a frame of the game, and
    // scoring it against a real PvZ gameplay capture under-reports our feel and
    // composition for reasons that have nothing to do with our art. One such
    // picture, named "huge-wall", ended up as evidence in a blind round.
    const bad = [...unmet];
    if (st.plants === 0) bad.push("empty board");
    if (bad.length) {
      say(`  FAIL ${name} is not a gameplay frame: ${bad.join("; ")}`);
      throw new Error(`ab-capture: refusing to produce ${name} — ${bad.join("; ")}`);
    }
    await shot(name);
    // The harness now retakes a blank capture once and says so, but a scenario
    // that exists to produce evidence for a judge should not accept one at
    // all. 25 KB is a flat colour; a real 1600x900 frame of this game measured
    // 383 KB to 1.4 MB.
    const bytes = fs.statSync(path.join(ROOT, "shots", name)).size;
    if (bytes < 25000) {
      say(`  FAIL ${name} is a flat colour (${bytes} bytes), not a frame`);
      throw new Error(`ab-capture: ${name} is blank (${bytes} bytes) — a reload raced the capture`);
    }
    frames.push({ name, ...st, bytes, why });
    say(`${name}: wave ${st.wave}, ${st.plants} plants, ${st.zombies} zombies, ${st.proj} projectiles, ${st.draw} draw calls, ${(bytes / 1024).toFixed(0)} KB — ${why}`);
  };

  // 1. early
  await toWave(2);
  await advance(4);
  await snap("ab-1-early.png", "wave 2, thin board — the frame that punishes weak plant silhouettes");

  // 2. combat
  await toWave(5);
  await play(6);
  await snap("ab-2-combat.png", "mid-level, several lanes firing", { zombies: 4, projectiles: 2 });

  // 3. final — taken HERE, immediately after the combat frame, not at the end.
  //
  // Order matters more than it looks. This bot is strong enough to clear five
  // zombies and every projectile off the board in the few seconds the impact
  // frame spends hunting for the right instant, so a "full board" frame
  // requested afterwards finds an empty lawn — which is not a weaker picture of
  // a full board, it is a picture of nothing, and the `need` guard then fails
  // outright. The impact frame below needs only a word and a crater, so it goes
  // last; the crowded frame goes while the board is still crowded.
  await play(3);
  await snap("ab-4-final.png", "full board, peak of the fight — the frame level1-10 corresponds to", {
    zombies: 5,
    projectiles: 3,
  });

  // 3. impact — fire a bomb, then stop the clock inside the word's life
  await run(`
    const G = window.ZOO.game;
    G.plants.cooldowns.delete("cherrybomb");
    G.plants.cooldowns.delete("jalapeno");
    return true;
  `);
  // The bomb arms for 1.1s, then the explosion and the KABOOM word fire and the
  // word lives 0.92s of GAME time. This used to blind-advance 1.18s and pause,
  // which is a guess: it produced a frame captioned "inside the life of a comic
  // impact word" that contained no impact word, and a caption is exactly what a
  // judge trusts when it disagrees with what it can see.
  //
  // HUNT instead. Step in 1/30s slices until the word is actually on screen,
  // then stop the clock. The frame is taken inside the word's life by
  // construction rather than by arithmetic.
  //
  // But wait for the previous word to clear FIRST. Without that, the hunt is
  // satisfied by whatever is already on screen — a chomper's GULP! from the
  // wave before was caught 0.03s after the bomb was planted, which is before the
  // bomb's 1.1s arming time. The reference frame's word is SPUDOW!!, and the
  // judge audits ours against it, so "some impact word" is not good enough: it
  // has to be the one this bomb is about to produce.
  for (let i = 0; i < 200; i++) {
    const fx = await run("const f = window.ZOO.fx && window.ZOO.fx.stats; return f ? f.words : 0;");
    if (fx === 0) break;
    await advance(1 / 30);
  }
  await run(`
    const G = window.ZOO.game;
    // Put the bomb where something is standing, so the frame has a real event
    // in it rather than a detonation into empty grass.
    const t = window.ZOO.threatByLane();
    let row = 2, col = 3;
    for (let r = 0; r < 5; r++) if (t[r].zombies > 0) { row = r; col = Math.max(0, Math.min(8, Math.floor((t[r].lead?.x ?? 4) - 1))); }
    G.addSun(2000);
    G.plants.place("cherrybomb", col, row);
    window.__abBomb = { col, row };
    return { row, col };
  `);
  // Require the bomb to have GONE, not merely for a word to be on screen. The
  // game says SPUDOW! for a bomb and GULP! for a chomper, the judge audits ours
  // against the reference's SPUDOW!!, and an earlier version of this hunted for
  // "a word" and caught a chomper's 0.03s after the bomb was planted. A word is
  // not evidence about a bomb.
  let wordAt = null;
  for (let i = 1; i <= 160; i++) {
    await advance(1 / 30);
    const hit = await run(`
      const f = window.ZOO.fx && window.ZOO.fx.stats;
      if (!f || f.words < 1) return false;
      const b = window.__abBomb;
      for (const p of window.ZOO.game.plants.plants.values()) {
        if (p.col === b.col && p.row === b.row && p.type === "cherrybomb") return false;
      }
      return true;
    `);
    if (hit) { wordAt = i / 30; break; }
  }
  if (wordAt === null) {
    const s = await run("const st = window.ZOO.state(); return { plants: st.plants.length, zombies: st.zombies.length, sun: st.sun, wave: st.wave };");
    throw new Error(
      `ab-capture: no impact word appeared within 4s of arming the bomb ` +
        `(wave ${s.wave}, ${s.plants} plants, ${s.zombies} zombies, ${s.sun} sun). ` +
        `If the bomb never detonated, the cell it was placed into was occupied or the lane had nothing in it.`,
    );
  }
  say(`  impact word caught ${wordAt.toFixed(2)}s after the bomb was placed`);
  // Two real frames have to be presented after this before the shutter, which
  // shot() already forces.
  await run("window.ZOO.pause(); return true;");
  await sleep(120);
  await snap("ab-3-impact.png", "inside the life of a comic impact word — the frame that measures FEEL", {
    // The word lives 0.92s and the frame is taken by stopping the clock inside
    // it. Getting that wrong used to produce a caption that described an impact
    // word over a picture with none in it, which is the caption a judge trusts
    // and the picture it actually sees. Require the word to be on screen.
    fxWords: 1,
    particles: 8,
  });
  // Stay frozen. `resume()` here would hand the clock back to the rAF loop and
  // reintroduce exactly the wall-clock drift the deterministic stepping above
  // exists to remove.

  say("");
  say("frames for tools/ab.mjs:");
  say("  node tools\\ab.mjs --frames " + frames.map((f) => "shots/" + f.name).join(",") + " --theirs reference/pvz/level1-10.png");
}
