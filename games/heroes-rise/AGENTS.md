# heroes-rise agent memory

Port of the sanwan.ai web MOBA 星陨战纪 Starfall into game-lab. Ships as 英雄崛起 / Heroes Rise (rebrand 2026-11-16; world nouns like 星陨高原/Starfall Plateau unchanged). Read
`design.md` first — it fixes the layer rules, the parity harness, and the
slice order. Key facts that are not in the code:

- `recon/original/` is the untracked ground truth (original single-file game +
  beautified bundle). The extraction tools in `tools/` must run only against
  it, and data files under `src/data/` carry generated headers.
- The original's own test rig (URL params + `window.__moba.state`) is the
  parity surface. Never test against screenshots when state diffs will do.
- Sim is pure TS: no DOM, no three, no audio imports in `src/sim/`. The view
  consumes sim events. This keeps the headless runner (`npm run sim`) and the
  parity diff possible.
- Headless software-GL chromium can fail to create a WebGL context when the
  renderer passes `powerPreference`. Measured 2026-11-27: it failed only
  for the full Chrome 131 that puppeteer keeps; the Playwright 1200/1255
  builds and the headless shells created the context. The CDP probe patches
  getContext in the TEST environment only. Real users' GPUs are unaffected;
  do not "fix" the game for the harness.
- Slices land one at a time, each gated by `npm run parity` (or the slice's
  own check). Never stack two slices' logic before measuring the first.
- i18n (slice 8) is an OVERLAY, not a key-rewire: the generated UI writes zh
  verbatim, so zh is canonical and `src/i18n/index.js` swaps text zh→en in the
  DOM (exact + `{1}`-template patterns). Never wire generated strings through
  `t()` — add zh/en pairs to `locales/{zh,en}.js` instead. Data copy lives in
  `src/i18n/generated-copy.js`; regenerate with `node tools/gen-i18n.mjs`
  after touching `src/data` (en side: `tools/copy-en.json`). `npm run i18n`
  fails on any uncovered zh literal — the generated files are user-visible,
  so their literals ARE in scope. The only canvas-baked string (level-up
  floater) goes through `tr()` in `src/view/overlayGen.ts`.
