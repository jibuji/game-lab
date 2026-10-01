// p8-cloud.mjs — what does the sky's cloud sheet actually contain?
//
// Analytically the sky should be showing cumulus and is not. Before touching the shader, measure the one
// thing that decides it: the ALPHA histogram of the drawn-once cloud tile, and the composed coverage the
// shader would get from it. Also samples real framebuffer pixels down a vertical strip of the sky, so the
// verdict is about the picture and not about the maths.
const STATS = `(async () => {
  const T = await import('/runtime/builtins/texture.js');
  const t = T.cloudTexture();
  const c = t.image;
  const g = c.getContext('2d');
  const d = g.getImageData(0, 0, c.width, c.height).data;
  const hist = new Array(10).fill(0);
  let sum = 0, mx = 0;
  for (let i = 3; i < d.length; i += 4) {
    const a = d[i] / 255;
    hist[Math.min(9, Math.floor(a * 10))]++;
    sum += a; if (a > mx) mx = a;
  }
  const n = d.length / 4;
  // alpha by row band: row 0 is the zenith end after flipY, row H-1 the horizon end
  const bands = [];
  for (let b = 0; b < 8; b++) {
    let s = 0, c2 = 0;
    for (let y = Math.floor((b * c.height) / 8); y < Math.floor(((b + 1) * c.height) / 8); y++)
      for (let x = 0; x < c.width; x += 4) { s += d[(y * c.width + x) * 4 + 3]; c2++; }
    bands.push(+(s / c2 / 255).toFixed(3));
  }
  return { size: [c.width, c.height], meanAlpha: +(sum / n).toFixed(3), maxAlpha: +mx.toFixed(3),
    hist: hist.map((v) => +(100 * v / n).toFixed(1)), meanAlphaByRowBandTopToBottom: bands };
})()`;

// what the frame actually looks like: sample a vertical strip of sky pixels down the middle
const STRIP = `(() => {
  const R = window.__tankRally.renderer;
  const cv = R.renderer.domElement;
  const g = document.createElement('canvas');
  g.width = cv.width; g.height = cv.height;
  const c2 = g.getContext('2d');
  c2.drawImage(cv, 0, 0);
  const W = g.width, H = g.height;
  const rows = [];
  for (let i = 0; i < 12; i++) {
    const y = Math.floor((i * H) / 12);
    const d = c2.getImageData(Math.floor(W * 0.5), y, 1, 1).data;
    rows.push({ yPct: Math.round(100 * y / H), rgb: [d[0], d[1], d[2]] });
  }
  // and a horizontal strip near the top, where the sky is widest
  const top = [];
  for (let i = 0; i < 8; i++) {
    const x = Math.floor((i * W) / 8);
    const d = c2.getImageData(x, Math.floor(H * 0.06), 1, 1).data;
    top.push({ xPct: Math.round(100 * x / W), rgb: [d[0], d[1], d[2]] });
  }
  return { centreColumnTopToBottom: rows, topStrip: top, skyUniforms: {
    amount: R.skyUniforms.uCloudAmount.value,
    horizon: R.skyUniforms.uHorizon.value.getHexString(),
    mid: R.skyUniforms.uMid.value.getHexString(),
    zenith: R.skyUniforms.uZenith.value.getHexString() } };
})()`;

// hide the dome for a moment and measure what the sky costs the frame
const SKYCOST = `(async () => {
  const R = window.__tankRally.renderer;
  const meas = async () => {
    let n = 0; const t0 = performance.now();
    await new Promise((res) => { const f = () => { n++; if (performance.now() - t0 < 2500) requestAnimationFrame(f); else res(); }; requestAnimationFrame(f); });
    return +(n / ((performance.now() - t0) / 1000)).toFixed(1);
  };
  const withSky = await meas();
  R.skyDome.visible = false;
  const without = await meas();
  R.skyDome.visible = true;
  const back = await meas();
  return { withSky, without, back, costPct: +(100 * (without - withSky) / without).toFixed(1) };
})()`;

const out = [
  { do: "tap", key: "h" },
  { do: "wait", ms: 600 },
  { do: "eval", js: STATS },
  { do: "eval", js: STRIP },
  { do: "eval", js: SKYCOST },
];
console.log(JSON.stringify(out, null, 2));