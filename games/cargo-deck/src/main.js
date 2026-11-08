// 入口
// i18n 先于 game.js 求值：模块加载时即解析语言（localStorage > 浏览器 > en），
// 保证 HUD 首帧拿到的就是正确文案，不闪语言。
import { t } from './i18n/index.js';
import { Game } from './game.js';
import './seo-card.js';

const game = new Game();
game.init().catch((e) => {
  console.error(e);
  const el = document.getElementById('loadTxt');
  if (el) el.textContent = t('load.fail', { err: e && e.message ? e.message : e });
});
