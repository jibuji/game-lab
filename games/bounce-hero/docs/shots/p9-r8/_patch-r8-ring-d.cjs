// P9-r8 · ring rule: tidy the decision block (drop a dead branch, keep one place that knows the shell).
const { rep, x, done } = require("./_patchlib.cjs");

rep(x(`    const eligible = [];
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
    }`),
    x(`    // A candidate that cannot be told from the chip it is drawn on is not eligible, whatever the road
    // says. (All three currently are: 74.0 / 21.8 / 87.5. The filter is here so the next candidate added
    // cannot quietly buy a safe rim that is an invisible one.)
    const eligible = [];
    for (let i = 0; i < RING_CANDIDATES.length; i++) if (CAND_PLATE_DE[i] >= RING_PLATE_MIN) eligible.push(i);
    if (!eligible.length) eligible.push(primary);
    let best = primary;
    let why = "r7-lightness";
    if (shellN < 12) {
      why = "shell-too-thin";            // under 12 shell pixels: not enough evidence to leave the R7 answer
    } else {
      const bestOf = eligible.reduce((a, b) => (shellMin[b] > shellMin[a] ? b : a));
      if (shellMin[primary] < RING_FLOOR) {
        // the lightness switch cannot be read here. Take the best eligible tier — but only leave the
        // current one when this is a real gain, so a chip that is merely mediocre does not oscillate.
        if (shellMin[cur] < RING_FLOOR || shellMin[bestOf] >= shellMin[cur] + RING_HYST) { best = bestOf; why = "fallback"; }
        else { best = cur; why = "fallback-held"; }
      } else if (bestOf !== cur && shellMin[cur] < RING_RETURN && shellMin[bestOf] >= shellMin[cur] + RING_HYST) {
        // and the way back: a control only returns to the lightness switch when that switch is safe
        // again, with the same dead band so the two tiers cannot trade the frame back and forth.
        best = bestOf; why = "return-to-best";
      }
    }`),
    "9 tidy the decision");

done();
