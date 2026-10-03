// P9-r8 · the decision itself. Run once; see docs/logs/P9-r8.md.
const { rep, x, done } = require("./_patchlib.cjs");

// ---- 6 · per-pixel: keep the worst dE per candidate on the SHELL, not just the mean L* ----------
rep(x(`          const k = (j * w + i) * 4;
          const L = lstarOf(px[k], px[k + 1], px[k + 2]);
          sum += L; n++;
          if (L < lo) lo = L;
          if (L > hi) hi = L;`),
    x(`          const k = (j * w + i) * 4;
          const L = lstarOf(px[k], px[k + 1], px[k + 2]);
          sum += L; n++;
          if (L < lo) lo = L;
          if (L > hi) hi = L;
          // P9-r8 · the worst crossing per candidate, on the SHELL only. Three dE76 per pixel every
          // 400ms over a ~24k-pixel band is a rounding error next to the frame; what it buys is the ability
          // to ask "can this rim be read HERE" instead of only "is this band light or dark".
          if (cssD < RING_SHELL) {
            const P = labOf(px[k], px[k + 1], px[k + 2]);
            for (let ci = 0; ci < CAND_LAB.length; ci++) { const v = de76(CAND_LAB[ci], P); if (v < shellMin[ci]) shellMin[ci] = v; }
            shellN++;
          }`),
    "6 per-pixel dE");

// ---- 6b · declare shellMin / candLab before the rect loop ----------------------------------------
rep(x(`    let sum = 0, n = 0, lo = 1e9, hi = -1e9;
    for (const rc of rects) {`),
    x(`    let sum = 0, n = 0, lo = 1e9, hi = -1e9;
    // per-candidate worst crossing on the shell, and the candidate's own separation from the plate
    const shellMin = CAND_SHELL_INIT.slice();
    let shellN = 0, cssD = 0;
    for (const rc of rects) {`),
    "6b shell accumulators");

// ---- 6c · set cssD from the signed distance ------------------------------------------------------
rep(x(`          if (sdRound(cx, cy, rc.x + rc.w / 2, rc.y + rc.h / 2, rc.w / 2, rc.h / 2, rc.rad) < RING_IN) continue;`),
    x(`          cssD = sdRound(cx, cy, rc.x + rc.w / 2, rc.y + rc.h / 2, rc.w / 2, rc.h / 2, rc.rad);
          if (cssD < RING_IN) continue;`),
    "6c cssD");

// ---- 7 · THE DECISION ---------------------------------------------------------------------------
rep(x(`    if (n < 40) { ringState.skipped++; continue; }   // too little to decide on: hold the current value
    const meanL = sum / n;
    // Hysteresis, not a raw comparison: a chip standing near the switch (the scrim puts the top bar at
    // L* 51 and the road at 88, so neither is near it today) would otherwise flip on every slow drift of
    // the world. 4 L* is ~1/20 of the distance between the two bands.
    const cur = ringState.picked[g.name] ?? 0;
    const best = cur === 0 ? (meanL >= RING_SWITCH + RING_HYST ? 1 : 0) : (meanL <= RING_SWITCH - RING_HYST ? 0 : 1);
    if (best !== cur) {
      ringState.picked[g.name] = best;
      for (const sel of g.apply) for (const el of document.querySelectorAll("#hud " + sel)) el.style.setProperty("--ring", RING_CANDIDATES[best].css);
    }
    stats[g.name] = { controls: rects.length, bandPx: n, meanL: +meanL.toFixed(1), minL: +lo.toFixed(1), maxL: +hi.toFixed(1),
      ring: RING_CANDIDATES[best].name, switched: best !== cur };`),
    x(`    if (n < 40) { ringState.skipped++; continue; }   // too little to decide on: hold the current value
    const meanL = sum / n;
    // Hysteresis, not a raw comparison: a chip standing near the switch (the scrim puts the top bar at
    // L* 51 and the road at 88, so neither is near it today) would otherwise flip on every slow drift of
    // the world. 4 L* is ~1/20 of the distance between the two bands.
    const cur = ringState.picked[g.name] ?? 0;
    // R7's rule, untouched: the two-value lightness switch. This is the answer wherever it is readable.
    const primary = cur === 0 ? (meanL >= RING_SWITCH + RING_HYST ? 1 : 0) : (meanL <= RING_SWITCH - RING_HYST ? 0 : 1);
    // P9-r8 · the fallback. R7 left the boss HP chip at dE 9.31 / 9.66 and said no single 2px colour
    // lives on that band. The third candidate is only consulted when the lightness switch has produced a
    // rim that cannot be read — i.e. when the band holds both ends at once, which is a different question
    // from "is this band light or dark" and cannot be answered by it. Everywhere R7's pick clears
    // RING_FLOOR, this is a no-op and the frame is bit-identical to R7.
    const eligible = [];
    for (let i = 0; i < RING_CANDIDATES.length; i++) if (CAND_PLATE_DE[i] >= RING_PLATE_MIN) eligible.push(i);
    if (!eligible.length) eligible.push(primary);
    const bestOf = eligible.reduce((a, b) => (shellMin[b] > shellMin[a] ? b : a));
    const primaryShell = shellN >= 12 ? shellMin[primary] : Infinity;   // too thin a shell to judge on
    let best = primary;
    let why = "r7-lightness";
    if (primaryShell < RING_FLOOR) {
      // the lightness switch cannot be read here. Take the best eligible tier — but only leave the
      // current one when this is a real gain, so a chip that is merely mediocre does not oscillate.
      if (shellN < 12) { why = "shell-too-thin"; }
      else if (shellMin[cur] < RING_FLOOR || shellMin[bestOf] >= shellMin[cur] + RING_HYST) { best = bestOf; why = "fallback"; }
      else { best = cur; why = "fallback-held"; }
    } else if (shellN >= 12 && shellMin[cur] < RING_RETURN && bestOf !== cur && shellMin[bestOf] >= shellMin[cur] + RING_HYST) {
      // and the way back: a control only returns to the lightness switch when that switch is safe again,
      // with the same dead band so the two tiers cannot trade the frame back and forth.
      best = bestOf; why = "return-to-best";
    }
    if (best !== cur) {
      ringState.picked[g.name] = best;
      for (const sel of g.apply) for (const el of document.querySelectorAll("#hud " + sel)) el.style.setProperty("--ring", RING_CANDIDATES[best].css);
    }
    stats[g.name] = { controls: rects.length, bandPx: n, shellPx: shellN, meanL: +meanL.toFixed(1), minL: +lo.toFixed(1), maxL: +hi.toFixed(1),
      ring: RING_CANDIDATES[best].name, why, switched: best !== cur,
      shellDE: RING_CANDIDATES.map((c, i) => ({ name: c.name, plateDE: +CAND_PLATE_DE[i].toFixed(1), worst: shellN >= 12 ? +shellMin[i].toFixed(1) : null })) };`),
    "7 the decision");

// ---- 8 · the precomputed candidate tables -------------------------------------------------------
// Placed AFTER labOf/de76 on purpose: these are const bindings evaluated at module load and labOf is
// declared further down, so putting them earlier is a TDZ ReferenceError on the very first frame — the
// same kind of blank page a stray backtick causes.
rep(x(`const de76 = (A, B) => Math.hypot(A[0] - B[0], A[1] - B[1], A[2] - B[2]);`),
    x(`const de76 = (A, B) => Math.hypot(A[0] - B[0], A[1] - B[1], A[2] - B[2]);

// Precomputed once: the candidates in Lab, and each one's distance to --plate. That distance is why the
// fallback cannot pick a rim that is invisible ON THE CHIP while being clear of the road: a rim has to
// read against the surface it is drawn on too. Measured: #2e3370 is 21.8 from the plate, #0b1030 was 8.7
// and R7 called that "the ring is gone".
const CAND_LAB = RING_CANDIDATES.map((c) => labOf(c.rgb[0], c.rgb[1], c.rgb[2]));
const CAND_PLATE_DE = CAND_LAB.map((L) => de76(L, labOf(29, 35, 64)));   // --plate #1d2340
const CAND_SHELL_INIT = CAND_LAB.map(() => 1e9);`),
    "8 candidate tables");

done();
