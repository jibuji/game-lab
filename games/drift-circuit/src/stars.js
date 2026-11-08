import { formatTime } from './util.js';
import { RACE_MODE } from './raceMode.js';

// 赛后 0–3 星。每条目标读本局已经记下的统计，不另开生涯。
// evaluate(mode, stats) → { stars, checks: [{ id, ok, key, params }] }
//
// stats:
//   finished, place, perfect, small, fills, crash,
//   bestLapMs, prevBestLapMs, raceMs, softMs, perfectTarget

export const SOFT_MPS = 20;

// 宽松完赛线：按赛道长度 / 20 m/s（约 72 km/h）× 圈数。能跑完且没有大段逆行就能拿到。
export function softTargetMs(trackLength, laps) {
  const length = Number(trackLength);
  const n = Math.max(1, laps | 0);
  if (!(length > 0)) return 0;
  return Math.round((length / SOFT_MPS) * 1000 * n);
}

// 计时赛完美小喷：1 圈要 1 个，2 圈要 2 个，更长封顶 3 个。
export function perfectTarget(laps) {
  const n = laps | 0;
  if (n <= 1) return 1;
  if (n === 2) return 2;
  return 3;
}

function goal(id, key, test, params) {
  return { id, key, test, params };
}

const place = goal('place', 'star.place', (s) => s.finished && s.place <= 3);
const perfectN = (n) => goal('perfect', 'star.perfect', (s) => s.perfect >= n, () => ({ n }));

export const STAR_GOALS = {
  [RACE_MODE.speed]: [
    place,
    perfectN(2),
    goal('fills', 'star.fills', (s) => s.fills >= 2, () => ({ n: 2 })),
  ],
  [RACE_MODE.item]: [
    place,
    goal('style', 'star.style', (s) => s.perfect >= 1 || s.small >= 3, () => ({ p: 1, n: 3 })),
    goal('calm', 'star.calm', (s) => s.finished && s.crash <= 3, () => ({ n: 3 })),
  ],
  [RACE_MODE.timeAttack]: [
    goal('soft', 'star.soft', (s) => s.finished && s.softMs > 0 && s.raceMs > 0 && s.raceMs <= s.softMs, (s) => ({ time: formatTime(s.softMs / 1000) })),
    goal(
      'pb',
      (s) => (s.prevBestLapMs > 0 ? 'star.pbBeat' : 'star.pbFirst'),
      (s) => s.bestLapMs > 0 && (s.prevBestLapMs <= 0 || s.bestLapMs < s.prevBestLapMs),
      (s) => ({ time: formatTime(s.prevBestLapMs / 1000) }),
    ),
    goal('perfect', 'star.perfect', (s) => s.perfect >= (s.perfectTarget || 1), (s) => ({ n: s.perfectTarget || 1 })),
  ],
};

export function evaluateStars(mode, stats) {
  const defs = STAR_GOALS[mode] || STAR_GOALS[RACE_MODE.speed];
  const s = stats || {};
  const checks = defs.map((g) => ({
    id: g.id,
    ok: !!g.test(s),
    key: typeof g.key === 'function' ? g.key(s) : g.key,
    params: g.params ? g.params(s) : undefined,
  }));
  let stars = 0;
  for (const c of checks) if (c.ok) stars++;
  return { stars, checks };
}
