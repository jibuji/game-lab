// 比赛模式。菜单、开局和结算都从这里取值，避免散落的字符串比较。
export const RACE_MODE = {
  speed: 'speed',
  item: 'item',
  timeAttack: 'timeAttack',
};

export const RACE_MODES = [RACE_MODE.speed, RACE_MODE.item, RACE_MODE.timeAttack];

export function isRaceMode(id) {
  return RACE_MODES.includes(id);
}

export function isTimeAttack(mode) {
  return mode === RACE_MODE.timeAttack;
}
