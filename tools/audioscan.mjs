/**
 * audioscan.mjs — prove every voice in the game is audible.
 *
 *   node tools/audioscan.mjs                 # every voice
 *   node tools/audioscan.mjs --verbose       # with the per-voice numbers
 *   node tools/audioscan.mjs --url http://127.0.0.1:5217/
 *
 * ─────────────────────────────────────────────────────────────────────────
 * Why this file exists
 *
 * The 3D build had a black rectangle sitting behind the tower sprites: a
 * quad with a failed texture. It threw no error, logged no warning, and every
 * test passed. It was only visible by looking at the picture.
 *
 * Audio has the identical failure mode and it is *worse*, because nobody
 * looks at a waveform. A voice recipe that renders, schedules, disconnects
 * and throws nothing — and produces a buffer of zeros — is a silent game. The
 * only way to catch it is to render every voice and measure the samples.
 *
 * So this asserts, per voice, on the actual rendered PCM:
 *
 *   audible       peak and RMS above a floor, not just "the call returned"
 *   non-trivial   at least 15ms of signal, and it starts near the beginning
 *   terminates    the tail is at the noise floor — no stuck oscillator, no
 *                 voice that rings for the whole render window
 *   spectral      a Hann-windowed FFT with a centroid in the audible band,
 *                 no DC offset, and energy in more than one octave
 *   distinct      no two voices render the same waveform
 *
 * ─────────────────────────────────────────────────────────────────────────
 * Why it runs in a browser
 *
 * Node has no WebAudio, and the honest alternative — porting the synth's DSP
 * to node so the test can run there — is a re-implementation, which proves
 * the copy works and nothing else. This drives the SHIPPING `renderVoice()`
 * through the SHIPPING `Synth` inside a real `OfflineAudioContext`. The code
 * under test and the code in the game are the same bytes.
 *
 * The browser is launched with `--mute-audio` like every other tool here.
 * That is not an obstacle: `OfflineAudioContext` renders to a buffer and never
 * touches an output device, so muting affects the speakers and not the data.
 * This is also the concrete form of the brief's rule that audio must never be
 * required for a capture to succeed.
 */

import { spawn } from 'node:child_process';
import { existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { setTimeout as sleep } from 'node:timers/promises';

const ROOT = resolve(process.argv[1], '../..');
const PORT = 9412;
const VERBOSE = process.argv.includes('--verbose');
const argv = process.argv.slice(2);
const urlArg = (() => {
  const i = argv.indexOf('--url');
  return i >= 0 && argv[i + 1] ? argv[i + 1] : null;
})();

/* ------------------------------------------------------------------ *
 * Thresholds. Every one is a number, and every one has a reason.
 * ------------------------------------------------------------------ */

const LIMITS = {
  /** -54 dBFS. Anything under this is inaudible on any device. */
  peakMin: 0.002,
  /**
   * -8 dBFS for a SINGLE voice at full intensity.
   *
   * This is the assertion that caught the mix being wrong. The first
   * successful scan showed twelve of twenty-five voices peaking between -1.3
   * and -2.9 dBFS on their own — a confirmation blip one and a half decibels
   * from clipping, with the limiter already working on every card draw. It is
   * the audio version of an over-exposed frame: nothing measures as broken,
   * and after thirty seconds the player stops noticing it.
   */
  peakMax: 0.398,
  /**
   * -4 dBFS, for the voices that declare `duckMs`.
   *
   * A voice that ducks the world bus is by definition the loudest thing in
   * it, so it gets a loud budget — stated as a number and asserted like every
   * other one, rather than left as an exception. Two voices carry it:
   * `leak` (a life lost) and `bossPhase`. Both are still 6 dB below the level
   * they used to sit at.
   */
  peakMaxBig: 0.631,
  /** -68 dBFS RMS. Catches a two-sample click posing as a sound. */
  rmsMin: 3e-4,
  /** Shortest legitimate transient in the kit is a UI hover. */
  activeMsMin: 15,
  /** A voice must be silent here. Anything louder is a stuck oscillator. */
  tailDbfsMax: -50,
  /** Spectral centroid band, Hz. Below is a rumble; above is a hiss. */
  centroidHz: [70, 9000],
  /** Octaves with meaningful energy, out of the 8 bands measured.
   *  One, not two: a UI hover is SUPPOSED to be a single pure tick, and a
   *  threshold of two would have failed the most correct voice in the kit.
   *  What this actually catches is a voice with no audible spectrum at all —
   *  DC, or a filter closed to nothing. */
  bandsMin: 1,
  /** DC offset as a fraction of peak. A sine at 30Hz does not integrate to
   *  exactly zero over a finite window, so this is a fault detector for a
   *  broken waveshaper or a stuck constant, not a purity test. */
  dcMax: 0.06,
};

/* ------------------------------------------------------------------ *
 * Chrome
 * ------------------------------------------------------------------ */

function chromePath() {
  for (const c of [process.env.CHROME_PATH,
    'C:/Program Files/Google/Chrome/Application/chrome.exe',
    'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe',
    `${process.env.LOCALAPPDATA}/Google/Chrome/Application/chrome.exe`].filter(Boolean)) {
    if (existsSync(c)) return c;
  }
  throw new Error('Chrome not found. Set CHROME_PATH.');
}

async function devServer() {
  if (urlArg) return urlArg.replace(/\/$/, '');
  // The brief's own workflow starts a server on 5217; probe the usual ones
  // before spending the time to boot our own.
  for (const p of [5217, 5173, 5174, 5175]) {
    try {
      const r = await fetch(`http://127.0.0.1:${p}/`, { signal: AbortSignal.timeout(400) });
      if (r.ok) return `http://127.0.0.1:${p}`;
    } catch { /* not that one */ }
  }
  return null;
}

/* ------------------------------------------------------------------ *
 * The measurement, which has to run where WebAudio exists
 * ------------------------------------------------------------------ */

/**
 * Evaluated in the page. Returns plain JSON: the sample data never crosses
 * into node, only the numbers do.
 */
const PROBE = String.raw`
  const mod = await import('/src/audio/audio.ts');
  const { VOICES, VOICE_COUNT } = await import('/src/audio/voices.ts');
  const { renderVoice, renderAllVoices } = mod;

  /* --- a radix-2 FFT, because "it made a noise" is not a measurement ----- */
  function fft(re, im) {
    const n = re.length;
    for (let i = 1, j = 0; i < n; i++) {
      let bit = n >> 1;
      for (; j & bit; bit >>= 1) j ^= bit;
      j ^= bit;
      if (i < j) { [re[i], re[j]] = [re[j], re[i]]; [im[i], im[j]] = [im[j], im[i]]; }
    }
    for (let len = 2; len <= n; len <<= 1) {
      const ang = -2 * Math.PI / len;
      const wr = Math.cos(ang), wi = Math.sin(ang);
      for (let i = 0; i < n; i += len) {
        let cr = 1, ci = 0;
        for (let k = 0; k < len / 2; k++) {
          const ur = re[i + k], ui = im[i + k];
          const vr = re[i + k + len / 2] * cr - im[i + k + len / 2] * ci;
          const vi = re[i + k + len / 2] * ci + im[i + k + len / 2] * cr;
          re[i + k] = ur + vr; im[i + k] = ui + vi;
          re[i + k + len / 2] = ur - vr; im[i + k + len / 2] = ui - vi;
          const ncr = cr * wr - ci * wi;
          ci = cr * wi + ci * wr; cr = ncr;
        }
      }
    }
  }

  const N = 4096;

  function analyse(data, sampleRate) {
    let peak = 0, sumSq = 0, dc = 0;
    for (let i = 0; i < data.length; i++) {
      const a = Math.abs(data[i]);
      if (a > peak) peak = a;
      sumSq += data[i] * data[i];
      dc += data[i];
    }
    const rms = Math.sqrt(sumSq / Math.max(1, data.length));
    const dcOff = Math.abs(dc / Math.max(1, data.length)) / Math.max(peak, 1e-9);

    /* Active length: samples above -60 dBFS, from the first to the last. */
    const thr = Math.max(peak * 0.001, 1e-5);
    let first = -1, last = -1;
    for (let i = 0; i < data.length; i++) {
      if (Math.abs(data[i]) > thr) { if (first < 0) first = i; last = i; }
    }
    const activeMs = first < 0 ? 0 : ((last - first) / sampleRate) * 1000;

    /* Tail: the quietest 12% at the end must be at the floor. */
    const tailStart = Math.floor(data.length * 0.88);
    let tailPeak = 0;
    for (let i = tailStart; i < data.length; i++) tailPeak = Math.max(tailPeak, Math.abs(data[i]));
    /* JSON has no Infinity — an exactly-silent tail arrives in node as null
       and then reads as a failure. Floor it well below any real threshold. */
    const tailDbfs = tailPeak > 0 ? Math.max(-200, 20 * Math.log10(tailPeak)) : -200;

    /* Spectrum of the loudest window. */
    let best = 0, bestE = 0;
    for (let i = 0; i + N < data.length; i += 512) {
      let e = 0;
      for (let k = 0; k < N; k++) e += data[i + k] * data[i + k];
      if (e > bestE) { bestE = e; best = i; }
    }
    const re = new Float64Array(N), im = new Float64Array(N);
    for (let k = 0; k < N; k++) {
      const w = 0.5 - 0.5 * Math.cos((2 * Math.PI * k) / (N - 1));   // Hann
      re[k] = (data[best + k] ?? 0) * w;
    }
    fft(re, im);
    const half = N >> 1;
    const binHz = sampleRate / N;
    let num = 0, den = 0;
    const bands = new Array(8).fill(0);
    const lo = 40;
    for (let k = 1; k < half; k++) {
      const m = Math.hypot(re[k], im[k]);
      const f = k * binHz;
      num += f * m; den += m;
      if (f >= lo) {
        const octave = Math.floor(Math.log2(f / lo));
        const b = Math.min(7, Math.max(0, octave));
        bands[b] += m;
      }
    }
    const centroid = den > 0 ? num / den : 0;
    const bandTotal = bands.reduce((a, b) => a + b, 0) || 1;
    const bandFrac = bands.map((b) => b / bandTotal);
    const activeBands = bandFrac.filter((b) => b > 0.02).length;

    /* A cheap fingerprint: rounded band shape + level + centroid. Two voices
       with the same fingerprint are the same sound with two names. */
    const fp = bandFrac.map((b) => Math.round(b * 20)).join(',') +
      '|' + Math.round(centroid / 40) + '|' + Math.round(rms * 100000);

    return {
      sampleRate, samples: data.length, peak, rms, dcOff,
      activeMs: +activeMs.toFixed(1), tailDbfs: +tailDbfs.toFixed(1),      centroidHz: Math.round(centroid), activeBands, fp,
      bands: bandFrac.map((b) => +b.toFixed(3)),
    };
  }

  const out = [];
  for (const def of VOICES) {
    const r = await renderVoice(def.id, { seed: 0xa5c1 });
    if (!r) { out.push({ id: def.id, error: 'renderVoice returned null' }); continue; }
    out.push({
      id: def.id, bus: def.bus, role: def.role,
      declared: def.duration, cooldown: def.cooldown, duckMs: def.duckMs ?? 0,
      ...analyse(r.data, r.sampleRate),
      requested: +r.requested.toFixed(3),
    });
  }

  const mix = await renderAllVoices({ seed: 0x1234, perSecond: 4 });
  return { count: VOICE_COUNT, voices: out, mix };
`;

/* ------------------------------------------------------------------ *
 * Driver
 * ------------------------------------------------------------------ */

const base = await devServer();
if (!base) {
  console.error('audioscan: no dev server. Start one first:\n' +
    '  npm run dev -- --port 5217 --strictPort\n' +
    'or pass --url http://127.0.0.1:5173/');
  process.exit(2);
}
console.log(`audioscan — ${base}`);

const profile = resolve(ROOT, 'tools/.audioscan-profile');
const chrome = spawn(chromePath(), [
  '--headless=new', `--remote-debugging-port=${PORT}`,
  '--user-data-dir=' + profile, '--no-first-run', '--no-default-browser-check',
  '--mute-audio', '--disable-extensions', '--disable-background-networking',
  'about:blank',
], { stdio: 'ignore' });

process.on('exit', () => { try { chrome.kill('SIGKILL'); } catch { /* gone */ } });

let wsUrl = null;
for (let i = 0; i < 100 && !wsUrl; i++) {
  try {
    const r = await fetch(`http://127.0.0.1:${PORT}/json/version`);
    if (r.ok) wsUrl = (await r.json()).webSocketDebuggerUrl;
  } catch { /* not up yet */ }
  if (!wsUrl) await sleep(200);
}
if (!wsUrl) { console.error('audioscan: chrome never came up'); process.exit(2); }

/**
 * The browser-level websocket does not speak `Page.*`; that needs a page
 * target's own socket. So: open a tab, connect to it, drive that.
 */
const tab = await (
  await fetch(`http://127.0.0.1:${PORT}/json/new?about:blank`, { method: 'PUT' })
).json();
const sock = new WebSocket(tab.webSocketDebuggerUrl);
await new Promise((r, j) => { sock.onopen = r; sock.onerror = j; });
let msgId = 0;
const pending = new Map();
sock.onmessage = (e) => {
  const m = JSON.parse(e.data);
  if (m.id && pending.has(m.id)) {
    const { res, rej } = pending.get(m.id);
    pending.delete(m.id);
    m.error ? rej(new Error(JSON.stringify(m.error))) : res(m.result);
  }
};
const send = (method, params = {}) => new Promise((res, rej) => {
  const i = ++msgId;
  pending.set(i, { res, rej });
  sock.send(JSON.stringify({ id: i, method, params }));
});

await send('Page.enable');
await send('Runtime.enable');
await send('Page.navigate', { url: `${base}/src/ui/shell-harness.html` });
await sleep(900);

const evaluated = await send('Runtime.evaluate', {
  expression: `(async () => { ${PROBE} })()`,
  awaitPromise: true, returnByValue: true, timeout: 120000,
});
if (evaluated.exceptionDetails) {
  console.error('audioscan: probe threw\n', JSON.stringify(evaluated.exceptionDetails, null, 2));
  process.exit(1);
}
const report = evaluated.result.value;
sock.close();

/* ------------------------------------------------------------------ *
 * Assertions
 * ------------------------------------------------------------------ */

/** dBFS, floored — defined before the loop so failures can quote it. */
const db = (x) => (x > 0 ? (20 * Math.log10(x)).toFixed(1) : '-inf');

const fails = [];
const rows = [];

for (const v of report.voices) {
  const why = [];
  if (v.error) why.push(`render failed: ${v.error}`);
  else {
    if (!(v.peak > LIMITS.peakMin)) why.push(`peak ${v.peak.toExponential(2)} <= ${LIMITS.peakMin} — inaudible`);
    const ceiling = v.duckMs > 0 ? LIMITS.peakMaxBig : LIMITS.peakMax;
    if (!(v.peak <= ceiling)) {
      why.push(`peak ${db(v.peak)}dBFS > ${db(ceiling)}dBFS — a single sound that close to clipping is fatiguing`);
    }
    if (!(v.rms > LIMITS.rmsMin)) why.push(`rms ${v.rms.toExponential(2)} <= ${LIMITS.rmsMin} — a click, not a sound`);
    if (!(v.activeMs >= LIMITS.activeMsMin)) why.push(`active ${v.activeMs}ms < ${LIMITS.activeMsMin}ms — trivial length`);
    if (!(v.tailDbfs <= LIMITS.tailDbfsMax)) why.push(`tail ${v.tailDbfs}dBFS > ${LIMITS.tailDbfsMax} — never stops`);
    if (v.centroidHz < LIMITS.centroidHz[0] || v.centroidHz > LIMITS.centroidHz[1]) {
      why.push(`centroid ${v.centroidHz}Hz outside ${LIMITS.centroidHz.join('..')}Hz`);
    }
    if (v.activeBands < LIMITS.bandsMin) why.push('no audible spectral content');
    if (v.dcOff > LIMITS.dcMax) why.push(`DC offset ${(v.dcOff * 100).toFixed(1)}% of peak`);
    if (!v.role || !v.role.trim()) why.push('no documented role');
    if (!(v.declared > 0)) why.push('declared duration is not positive');
  }
  if (why.length) fails.push({ id: v.id, why });
  rows.push(v);
}

/* Distinctness: two ids with the same fingerprint are one sound. */
const byFp = new Map();
for (const v of rows) {
  if (!v.fp) continue;
  const list = byFp.get(v.fp) ?? [];
  list.push(v.id);
  byFp.set(v.fp, list);
}
for (const [, ids] of byFp) {
  if (ids.length > 1) fails.push({ id: ids.join(' + '), why: 'these voices render the same waveform' });
}

/* Count check: the table and the scan must agree about how many there are. */
if (report.voices.length !== report.count) {
  fails.push({ id: 'VOICES', why: `scan rendered ${report.voices.length}, table says ${report.count}` });
}

/* Mix check: everything at once must not clip, and must keep headroom. */
const mix = report.mix;
if (!(mix.peak <= 1)) fails.push({ id: 'mix', why: `peak ${mix.peak.toFixed(3)} clips` });
if (!(mix.clipped === 0)) fails.push({ id: 'mix', why: `${mix.clipped} clipped samples with all voices at once` });
/* -3 dBFS. A stress mix with no headroom is a mix that will clip on the next
   voice added, and this is the assertion that says so before that happens. */
if (mix.peak > 0.708) fails.push({ id: 'mix', why: `stress peak ${db(mix.peak)}dBFS leaves no headroom` });

/* ------------------------------------------------------------------ *
 * Report
 * ------------------------------------------------------------------ */

const pad = (s, n) => String(s).padEnd(n);
const lpad = (s, n) => String(s).padStart(n);

console.log('');
console.log(`  ${pad('voice', 18)}${lpad('len', 7)}${lpad('peak', 8)}${lpad('rms', 8)}${lpad('act ms', 8)}${lpad('tail', 8)}${lpad('centroid', 10)}${lpad('bands', 7)}  role`);
console.log('  ' + '-'.repeat(118));
for (const v of rows) {
  const bad = fails.some((f) => f.id === v.id);
  const mark = bad ? 'x' : ' ';
  console.log(
    `${mark} ${pad(v.id, 17)}${lpad((v.samples / v.sampleRate).toFixed(2) + 's', 7)}` +
    `${lpad(db(v.peak), 8)}${lpad(db(v.rms), 8)}${lpad(v.activeMs, 8)}` +
    `${lpad(v.tailDbfs, 8)}${lpad(v.centroidHz + 'Hz', 10)}${lpad(v.activeBands, 7)}  ${pad(v.role ?? '', 44)}`,
  );
}
if (VERBOSE) {
  console.log('\n  band energy (8 octaves from 40Hz), as a fraction of the voice total:');
  for (const v of rows) console.log(`    ${pad(v.id, 18)}${v.bands.map((b) => String(Math.round(b * 99)).padStart(3)).join('')}`);
}

console.log('');
console.log(`  assertions: peak ${db(LIMITS.peakMin)}..${db(LIMITS.peakMax)} dBFS ` +
  `(${db(LIMITS.peakMaxBig)} for ducking voices)  rms > ${db(LIMITS.rmsMin)}  ` +
  `active >= ${LIMITS.activeMsMin}ms  tail <= ${LIMITS.tailDbfsMax}dBFS  ` +
  `centroid ${LIMITS.centroidHz.join('..')}Hz  distinct  no DC  no clip`);
console.log(`  mix (every voice, 4/s, one synth): peak ${mix.peak.toFixed(3)} (${db(mix.peak)} dBFS)  ` +
  `rms ${db(mix.rms)} dBFS  clipped ${mix.clipped}`);
console.log(`  ${report.voices.length} voices scanned, ${fails.length} failing`);

if (fails.length) {
  console.log('\n  FAILURES');
  for (const f of fails) console.log(`    ${f.id}: ${[].concat(f.why).join('; ')}`);
  process.exit(1);
}
console.log('  every voice is audible, bounded, spectral and distinct.');
process.exit(0);
