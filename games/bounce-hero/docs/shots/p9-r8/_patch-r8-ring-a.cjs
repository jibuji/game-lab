// P9-r8 · ring rule: the third tier. Run once; see docs/logs/P9-r8.md.
const { rep, x, done } = require("./_patchlib.cjs");

// ---- 1 · the header sentence: the rule is no longer a two-value switch --------------------
rep(x(`   So: ONE token, TWO values, and the pixels choose. Every container is var(--ring); ringSample()
   below reads the band just outside each control and switches on its mean L*.`),
    x(`   So: ONE token, THREE values, and the pixels choose. Every container is var(--ring); ringSample()
   below reads the band just outside each control and decides which value the pixels can live with.`),
    "1 header");

// ---- 2 · R7's rejected third candidate becomes R8's, with the reason the pixels gave -------
rep(x(`      A third candidate at L* ~57 was also built and rejected on sight: it scores ~30 on the footer, but
       a pale periwinkle rim on a navy chip and a green one reads washed out, and no margin is worth that. */`),
    x(`
   P9-R8 · THE THIRD CANDIDATE, and why it is gold and not a mid grey.
   R7 closed with two chips it could not fix: on the boss frame the HP chip's rim read dE 9.31 (2208) and
   9.66 (390), against a purple warning strip and a zebra crossing at the same time. R7's own note is the
   right one — no single 2px colour lives there: on the same pixels the light candidate scored 3.3 and the
   dark one 5.5. R7 built a third candidate, a pale periwinkle at L* 57, and REJECTED IT ON SIGHT because
   it read washed out. So the open question was never "add a mid tone", it was "what KIND of mid tone", and
   the pixels answer it. The band under the chips is not two poles, it is an unsaturated grey/teal
   CONTINUUM: L* 3.8..93.9 across four real bands and 169k pixels (docs/shots/p9-r8/band-*.json). A
   candidate in the MIDDLE of that continuum in LIGHTNESS has a crossing at its own lightness somewhere,
   always. Measured on the shell the acceptance is actually written in, at almost identical lightness:
       #7d88a8  L* 56.9  C* 18.5   worst  4.3   <- neutral: the worst possible seat on that continuum
       #b0b6c4  L* 74.0  C*  7.8   worst  4.5   <- neutral again, the same result
       #c9973a  L* 65.6  C* 55.0   worst 58.0   <- chromatic
       #c08a2e  L* 61.3  C* 55.9   worst 59.8   <- chromatic, darker, and the one shipped
   CHROMA is the lever, not lightness — which is also why R7's candidate read washed out AND scored badly
   at the same time. Those were not two independent problems; they were the same one. #c08a2e is the run's
   own gold family (--gold #ffc21a, the coin, the crown, the level chip), it measures dE 87.5 against its
   own plate so the rim still reads AS a rim, and it is the only tier that clears the boss crossing.
   It is the FALLBACK tier and not a replacement: ringSample() keeps R7's two candidates as the answer and
   only reaches for gold when neither of them is readable on the band in front of it (RING_FLOOR below). */`),
    "2 third-candidate note");
done();
