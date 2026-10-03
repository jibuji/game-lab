#!/usr/bin/env node
// Where is the PAINTED barrel tip inside the gun card art?
//
// This is the number r2 got wrong. game.js places the line's first dash on `muzzle()` = a point computed
// from `gunTip()` = "GUN_TIP metres along the barrel from his hands", which assumes the art's visible barrel
// reaches the card's TOP EDGE. It does not. This script measures the art itself: the topmost row that still
// carries opaque pixels, and the barrel's horizontal centre there.
//
// Usage: node docs/shots/p1-r3/_tools/gunart.mjs
import { readPng } from "./png.mjs";
import { fileURLToPath } from "node:url";
import { dirname, resolve } from "node:path";

const HERE = dirname(fileURLToPath(import.meta.url));
const ART = resolve(HERE, "../../../../local/public/cdn/value.e612f29bc6f7a7612bb957e1c5e024f530815cce6c3c0900a19f74fe6d2a7959.png");

const A_MIN = +(process.argv[2] || 32); // alpha considered "painted"
const img = readPng(ART);
const { w, h } = img;

// alpha occupancy per row / per column
const rows = [];
for (let y = 0; y < h; y++) {
  let n = 0, lo = -1, hi = -1, sum = 0, wt = 0;
  for (let x = 0; x < w; x++) {
    const a = img.data[(y * w + x) * 4 + 3];
    if (a >= A_MIN) { n++; sum += x; wt += a; if (lo < 0) lo = x; hi = x; }
  }
  rows.push({ y, n, lo, hi, cx: n ? sum / n : null, wcx: wt ? sum / wt : null });
}
const occ = rows.filter((r) => r.n > 0);
const top = occ[0], bot = occ[occ.length - 1];
const cols = [];
for (let x = 0; x < w; x++) {
  let n = 0;
  for (let y = 0; y < h; y++) if (img.data[(y * w + x) * 4 + 3] >= A_MIN) n++;
  cols.push({ x, n });
}
const cocc = cols.filter((c) => c.n > 0);

// The barrel is the narrow top part. Walk down from the top and report the first 18 painted rows.
const head = occ.slice(0, 18);
// widest row = the stock/body; used to sanity-check that we are looking at a vertical weapon
const widest = occ.reduce((a, b) => (b.n > a.n ? b : a), occ[0]);

// GUN geometry as game.js declares it
const GUN_L = 2.7, GUN_W = 2.4, GUN_BACK = 0.42, HANDS_Y = 1.45;
const GUN_TIP = GUN_L - GUN_BACK, GUN_C = GUN_TIP - GUN_L / 2;
const fracTop = top.y / h; // fraction of card height that is empty above the painted tip

console.log(JSON.stringify({
  art: { w, h, aspect: +(w / h).toFixed(4), paintedRows: occ.length, firstRow: top.y, lastRow: bot.y, firstCol: cocc[0].x, lastCol: cocc[cocc.length - 1].x, widestRow: { y: widest.y, n: widest.n } },
  head: head.map((r) => ({ y: r.y, n: r.n, lo: r.lo, hi: r.hi, cx: r.cx && +r.cx.toFixed(2) })),
  game: { GUN_L, GUN_W, GUN_BACK, GUN_TIP, GUN_C, HANDS_Y },
  // metres of empty card above the painted tip
  emptyAboveTip_m: +(fracTop * GUN_L).toFixed(4),
  // where the painted tip sits along the barrel, measured from his hands (card centre is GUN_C from the hands)
  paintedTipFromHands_m: +(GUN_C + GUN_L / 2 - fracTop * GUN_L).toFixed(4),
  paintedTipFromHands_inFrame: +(GUN_C + GUN_L / 2 - fracTop * GUN_L) + " vs gunTip's GUN_TIP=" + GUN_TIP,
}, null, 1));
