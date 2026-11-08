import { wrapAngle } from './util.js';

// 最佳单圈幽灵。记在设置档 feiche3d.v1 的 ghosts[mapId] 里，和菜单选项同一个 key，
// 旧存档没有这块时当成空表，不另开 key。
//
// 一条记录：
//   { version, bestLapMs, bestRaceMs, sampleMs, origin, samples }
// samples 是定长整数，每 SAMPLE_MS 一帧，6 个数：
//   x,y,z 分米，航向毫弧度，速度厘米/秒，沿赛道距离分米。
// origin = 'grid' 从发车格起表（第 1 圈，含起步），'line' 从计时线起表（之后的整圈）。

export const GHOST_VERSION = 1;
export const SAMPLE_MS = 100;
export const STRIDE = 6;
const MAX_SAMPLES = 3600;
const DM = 10;

export function isGhostRecord(rec) {
  if (!rec || typeof rec !== 'object') return false;
  if (rec.version !== GHOST_VERSION) return false;
  if (!(rec.bestLapMs > 0) || !Number.isFinite(rec.bestLapMs)) return false;
  const race = rec.bestRaceMs ?? 0;
  if (!Number.isFinite(race) || race < 0) return false;
  if (!(rec.sampleMs > 0) || rec.sampleMs > 1000 || !Number.isFinite(rec.sampleMs)) return false;
  if (rec.origin !== 'grid' && rec.origin !== 'line') return false;
  if (!Array.isArray(rec.samples)) return false;
  const n = rec.samples.length;
  if (n < STRIDE * 2 || n % STRIDE !== 0 || n / STRIDE > MAX_SAMPLES) return false;
  for (let i = 0; i < n; i++) {
    const v = rec.samples[i];
    if (!Number.isInteger(v) || Math.abs(v) > 1e7) return false;
  }
  return true;
}

export class GhostStore {
  constructor(book, persist) {
    this.book = book;
    this.persist = persist || (() => {});
  }

  // 挂到 settings.ghosts 上。坏记录丢掉，其余原样留着。
  static attach(settings, persist) {
    const book = settings.ghosts;
    for (const id of Object.keys(book)) {
      const rec = book[id];
      if (!isGhostRecord(rec)) {
        delete book[id];
        continue;
      }
      if (rec.bestRaceMs == null) rec.bestRaceMs = 0;
    }
    return new GhostStore(book, persist);
  }

  get(mapId) {
    const rec = this.book[mapId];
    return isGhostRecord(rec) ? rec : null;
  }

  // 这一圈比该图已存的最佳单圈更快时，换掉样本。完赛纪录原样保留。
  tryLap(mapId, lap) {
    if (!mapId || !lap || !(lap.lapMs > 0) || !Array.isArray(lap.samples)) return false;
    if (lap.samples.length < STRIDE * 2 || lap.samples.length % STRIDE !== 0) return false;
    if (lap.origin !== 'grid' && lap.origin !== 'line') return false;
    const prev = this.get(mapId);
    if (prev && prev.bestLapMs <= lap.lapMs) return false;
    const next = {
      version: GHOST_VERSION,
      bestLapMs: Math.round(lap.lapMs),
      bestRaceMs: prev ? prev.bestRaceMs : 0,
      sampleMs: SAMPLE_MS,
      origin: lap.origin,
      samples: lap.samples.slice(),
    };
    if (!isGhostRecord(next)) return false;
    this.book[mapId] = next;
    this.persist();
    return true;
  }

  // 完赛总时间。没有单圈样本时不单独建档（结算一定先经过 tryLap）。
  tryRace(mapId, raceSec) {
    const rec = this.get(mapId);
    const ms = Math.round(raceSec * 1000);
    if (!rec || !(ms > 0)) return false;
    if (rec.bestRaceMs > 0 && rec.bestRaceMs <= ms) return false;
    rec.bestRaceMs = ms;
    this.persist();
    return true;
  }
}

export class LapRecorder {
  constructor() {
    this.begin('grid');
  }

  begin(origin) {
    this.origin = origin === 'line' ? 'line' : 'grid';
    this.samples = [];
    this.accMs = 0;
    this.started = false;
  }

  tick(dt, pose) {
    if (!this.started) {
      this._push(pose);
      this.started = true;
    }
    this.accMs += dt * 1000;
    while (this.accMs >= SAMPLE_MS && this.samples.length / STRIDE < MAX_SAMPLES) {
      this.accMs -= SAMPLE_MS;
      this._push(pose);
    }
  }

  // 收当前圈。下一圈从计时线起算。样本不够（没真正跑起来）则丢弃。
  close(lapSec) {
    const lapMs = Math.round(lapSec * 1000);
    const ok = lapMs > 0 && this.samples.length >= STRIDE * 2;
    const out = ok
      ? { lapMs, samples: this.samples.slice(), origin: this.origin, sampleMs: SAMPLE_MS }
      : null;
    this.begin('line');
    return out;
  }

  _push(pose) {
    this.samples.push(
      Math.round(pose.x * DM),
      Math.round(pose.y * DM),
      Math.round(pose.z * DM),
      Math.round(wrapAngle(pose.h) * 1000),
      Math.round(pose.s * 100),
      Math.round(pose.d * DM),
    );
  }
}

function readSample(samples, i) {
  const o = i * STRIDE;
  return {
    x: samples[o] / DM,
    y: samples[o + 1] / DM,
    z: samples[o + 2] / DM,
    h: samples[o + 3] / 1000,
    s: samples[o + 4] / 100,
    d: samples[o + 5] / DM,
  };
}

// 回放到 t 秒。超出最后一帧则返回 null（幽灵跑完这一圈）。
export function poseAt(rec, tSec) {
  if (!isGhostRecord(rec) || !(tSec >= 0)) return null;
  const n = rec.samples.length / STRIDE;
  const maxT = ((n - 1) * rec.sampleMs) / 1000;
  if (tSec > maxT) return null;
  const f = tSec / (rec.sampleMs / 1000);
  const i0 = Math.min(n - 1, Math.floor(f));
  const i1 = Math.min(n - 1, i0 + 1);
  const u = f - i0;
  const a = readSample(rec.samples, i0);
  const b = readSample(rec.samples, i1);
  const dh = wrapAngle(b.h - a.h);
  const dd = b.d - a.d;
  return {
    x: a.x + (b.x - a.x) * u,
    y: a.y + (b.y - a.y) * u,
    z: a.z + (b.z - a.z) * u,
    h: a.h + dh * u,
    s: a.s + (b.s - a.s) * u,
    d: Math.abs(dd) > 40 ? a.d : a.d + dd * u,
  };
}

// 与幽灵的时间差（秒）。正数 = 玩家更慢。距离差过大时不显示，避免起跑线错位闪一下大红字。
export function ghostDelta(rec, tSec, playerD, playerS, length) {
  if (!(length > 0) || tSec == null) return null;
  const pose = poseAt(rec, tSec);
  if (!pose) return null;
  const d0 = rec.samples[5] / DM;
  const gp = ((pose.d - d0) % length + length) % length;
  const pp = ((playerD - d0) % length + length) % length;
  let gap = pp - gp;
  if (gap > length / 2) gap -= length;
  if (gap < -length / 2) gap += length;
  if (Math.abs(gap) > 150) return null;
  const spd = Math.max(12, Math.abs(playerS) || 0, Math.abs(pose.s) || 0);
  const delta = -gap / spd;
  if (!Number.isFinite(delta) || Math.abs(delta) > 30) return null;
  return delta;
}
