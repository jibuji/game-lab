#!/usr/bin/env node
// 计时赛幽灵存档和赛后星星的纯逻辑检查。不启动浏览器，也不碰 WebGL。
import { pathToFileURL } from 'url';
import { join, dirname } from 'path';
import { fileURLToPath } from 'url';
import { GhostStore, LapRecorder, poseAt, ghostDelta, isGhostRecord, SAMPLE_MS, STRIDE } from '../src/ghost.js';
import { evaluateStars, softTargetMs, perfectTarget, STAR_GOALS } from '../src/stars.js';
import { RACE_MODE, isRaceMode } from '../src/raceMode.js';
import { MODES } from '../src/maps.js';

const ROOT = dirname(fileURLToPath(import.meta.url));
const en = (await import(pathToFileURL(join(ROOT, '../src/i18n/locales/en.js')))).default;
const zh = (await import(pathToFileURL(join(ROOT, '../src/i18n/locales/zh.js')))).default;

let failed = 0;
const eq = (cond, msg) => {
  if (!cond) {
    failed++;
    console.error('FAIL', msg);
  }
};

const modeIds = MODES.map((m) => m.id);
eq(modeIds.join() === [RACE_MODE.speed, RACE_MODE.item, RACE_MODE.timeAttack].join(), 'modes');
eq(isRaceMode('speed') && isRaceMode('timeAttack') && !isRaceMode('nope'), 'isRaceMode');

for (const mode of Object.keys(STAR_GOALS)) {
  for (const g of STAR_GOALS[mode]) {
    const keys = typeof g.key === 'function'
      ? [g.key({ prevBestLapMs: 0 }), g.key({ prevBestLapMs: 5000 })]
      : [g.key];
    for (const k of keys) eq(k in en && k in zh, 'goal key ' + k);
  }
}

const mem = { ghosts: { bad: { version: 99 }, city: null } };
const saved = [];
const store = GhostStore.attach(mem, () => saved.push(JSON.parse(JSON.stringify(mem.ghosts))));
eq(store.get('bad') == null && store.get('city') == null, 'drop invalid ghosts');

const rec = new LapRecorder();
eq(rec.origin === 'grid', 'opens on the grid');
for (let i = 0; i <= 20; i++) {
  rec.tick(SAMPLE_MS / 1000, { x: i, y: 1, z: i * 2, h: i * 0.01, s: 20, d: i * 5 });
}
const lap = rec.close(2.05);
eq(lap && lap.origin === 'grid' && lap.lapMs === 2050, 'close grid lap');
eq(lap.samples.length % STRIDE === 0 && lap.samples.length >= STRIDE * 2, 'sample stride');
eq(rec.origin === 'line' && rec.samples.length === 0, 'next lap is a flying lap');
eq(store.tryLap('city', lap), 'save first pb');
eq(!store.tryLap('city', { ...lap, lapMs: 3000 }), 'slower lap ignored');
eq(store.get('city').bestLapMs === 2050 && store.get('city').bestRaceMs === 0, 'lap stored');
eq(store.tryRace('city', 9.5), 'save race');
eq(store.get('city').bestRaceMs === 9500, 'race ms');
eq(!store.tryRace('city', 12), 'slower race ignored');
const faster = { ...lap, lapMs: 1800, origin: 'line', samples: lap.samples.slice() };
eq(store.tryLap('city', faster), 'faster lap replaces samples');
eq(store.get('city').bestLapMs === 1800 && store.get('city').bestRaceMs === 9500 && store.get('city').origin === 'line', 'race pb kept');

const round = JSON.parse(JSON.stringify(mem.ghosts));
const again = GhostStore.attach({ ghosts: round }, () => {});
eq(isGhostRecord(again.get('city')) && again.get('city').samples.length === lap.samples.length, 'reload');

const pose0 = poseAt(again.get('city'), 0);
const pose1 = poseAt(again.get('city'), 1);
eq(pose0 && Math.abs(pose0.x) < 0.2 && Math.abs(pose0.s - 20) < 0.2, 'pose at start');
eq(pose1 && pose1.x > pose0.x && pose1.z > pose0.z, 'pose moves along the lap');
eq(poseAt(again.get('city'), 999) == null, 'pose ends');

const ghost = again.get('city');
const behind = ghostDelta(ghost, 1, pose1.d - 30, 20, 5000);
const ahead = ghostDelta(ghost, 1, pose1.d + 30, 20, 5000);
eq(behind > 0.5, 'positive delta when behind, got ' + behind);
eq(ahead < -0.5, 'negative delta when ahead, got ' + ahead);
eq(ghostDelta(ghost, 1, pose1.d + 400, 20, 5000) == null, 'hide a nonsense gap');

const heading = {
  version: 1,
  bestLapMs: 1000,
  bestRaceMs: 0,
  sampleMs: 100,
  origin: 'line',
  samples: [0, 0, 0, 3000, 0, 0, 0, 0, 0, -3000, 0, 0],
};
const mid = poseAt(heading, 0.05);
eq(mid && Math.abs(Math.abs(mid.h) - Math.PI) < 0.2, 'heading takes the short wrap, got ' + mid?.h);

const vs = { finished: true, place: 2, perfect: 2, small: 1, fills: 2, crash: 4, bestLapMs: 0, prevBestLapMs: 0, raceMs: 0, softMs: 1, perfectTarget: 2 };
eq(evaluateStars(RACE_MODE.speed, vs).stars === 3, 'speed 3 stars');
eq(evaluateStars(RACE_MODE.speed, { ...vs, place: 4, perfect: 1, fills: 0 }).stars === 0, 'speed 0');
const item = evaluateStars(RACE_MODE.item, { ...vs, perfect: 0, small: 3, crash: 1, place: 1 });
eq(item.stars === 3 && item.checks.map((c) => c.id).join() === 'place,style,calm', 'item goals');
eq(evaluateStars(RACE_MODE.item, { ...vs, finished: false, perfect: 0, small: 0, crash: 9 }).stars === 0, 'item dnf');

const soft = softTargetMs(2000, 2);
eq(soft === Math.round((2000 / 20) * 1000 * 2), 'soft target');
eq(perfectTarget(1) === 1 && perfectTarget(2) === 2 && perfectTarget(5) === 3, 'perfect target');
const ta = evaluateStars(RACE_MODE.timeAttack, {
  finished: true, place: 1, perfect: 1, small: 0, fills: 0, crash: 0,
  bestLapMs: 4000, prevBestLapMs: 0, raceMs: soft - 1, softMs: soft, perfectTarget: 1,
});
eq(ta.stars === 3 && ta.checks[1].key === 'star.pbFirst', 'first time attack is a pb');
const ta2 = evaluateStars(RACE_MODE.timeAttack, {
  finished: true, place: 1, perfect: 0, small: 0, fills: 0, crash: 0,
  bestLapMs: 5000, prevBestLapMs: 4000, raceMs: soft + 50, softMs: soft, perfectTarget: 2,
});
eq(ta2.stars === 0 && ta2.checks[1].key === 'star.pbBeat', 'missed all three time-attack goals');
eq(Object.keys(en).every((k) => k in zh), 'locale parity still holds for the keys we touch');

if (saved.length < 2) {
  failed++;
  console.error('FAIL persist count', saved.length);
}

if (failed) {
  console.error('meta-check FAIL — ' + failed);
  process.exit(1);
}
console.log('meta-check PASS');
