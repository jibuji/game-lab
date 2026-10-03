/** Grid probe: per-cell tier mix + mean V + mean S, so the mid-tier mass
 *  can be attributed to a REGION of the frame instead of guessed at. */
import { readFileSync } from 'node:fs';
import { decodePng } from './tools/lib/png.mjs';

const img = decodePng(readFileSync(process.argv[2]));
const { width: W, height: H, data } = img;
const CX = Number(process.argv[3] ?? 8);
const CY = Number(process.argv[4] ?? 5);

const cell = { n: 0, ground: 0, mid: 0, subject: 0, gap: 0, focus: 0, crushed: 0, v: 0, s: 0, l: 0 };
const cells = Array.from({ length: CX * CY }, () => ({ ...cell, n: 0, ground: 0, mid: 0, subject: 0, gap: 0, focus: 0, crushed: 0, v: 0, s: 0, l: 0 }));

for (let y = 0; y < H; y++) {
  const cy = Math.min(CY - 1, Math.floor((y / H) * CY));
  for (let x = 0; x < W; x++) {
    const i = y * W + x;
    const r = data[i * 4] / 255, g = data[i * 4 + 1] / 255, b = data[i * 4 + 2] / 255;
    const V = Math.max(r, g, b), L = 0.2126 * r + 0.7152 * g + 0.0722 * b;
    const mx = Math.max(r, g, b), mn = Math.min(r, g, b), d = mx - mn;
    const S = mx === 0 ? 0 : d / mx;
    const c = cells[cy * CX + Math.min(CX - 1, Math.floor((x / W) * CX))];
    c.n++; c.v += V; c.s += S; c.l += L;
    if (L < 0.126) c.crushed++;
    else if (V < 0.2) c.ground++;
    else if (V < 0.4) c.mid++;
    else if (V < 0.7) c.subject++;
    else if (V < 0.85) c.gap++;
    else c.focus++;
  }
}

console.log(`grid ${CX}x${CY}  (row 0 = top of frame, col 0 = left)`);
console.log('cell        ground  mid  subj  gap  focus  crush | meanV meanS meanL');
for (let cy = 0; cy < CY; cy++) {
  const row = [];
  for (let cx = 0; cx < CX; cx++) {
    const c = cells[cy * CX + cx];
    if (!c.n) continue;
    const p = (v) => ((v / c.n) * 100).toFixed(0).padStart(4);
    row.push(
      `r${cy}c${cx} ${p(c.ground)} ${p(c.mid)} ${p(c.subject)} ${p(c.gap)} ${p(c.focus)} ${p(c.crushed)} |` +
      ` ${(c.v / c.n).toFixed(3)} ${(c.s / c.n).toFixed(2)} ${(c.l / c.n).toFixed(3)}`
    );
  }
  console.log(row.join('\n'));
}

/* Totals + the two populations the contract cares about, by tier. */
const tot = { n: 0, ground: 0, mid: 0, subject: 0, gap: 0, focus: 0, crushed: 0, v: 0, s: 0 };
for (const c of cells) for (const k of Object.keys(tot)) tot[k] += c[k];
const pc = (v) => ((v / tot.n) * 100).toFixed(1).padStart(5) + '%';
console.log(`\nTOTAL  ground${pc(tot.ground)} mid${pc(tot.mid)} subj${pc(tot.subject)} gap${pc(tot.gap)} focus${pc(tot.focus)} crushed${pc(tot.crushed)}` +
  `  meanV ${(tot.v / tot.n).toFixed(3)} meanS ${(tot.s / tot.n).toFixed(3)}`);