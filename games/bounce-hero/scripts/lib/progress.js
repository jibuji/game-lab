// the polish board: one row per piece, updated every wave (mirrors docs/progress.md)
export const WAVE = 0;
export const PIECES = [
  { name: "瞄准+轨迹", round: 3, verdict: "负", note: "虚线加粗到0.14×0.35米、间距0.5米，每段带深色半透明底边；首次反弹圆环管径翻倍、亮度翻倍并加深色描边，在浅色棋盘上清晰可读" },
  { name: "弹球物理", round: 2, verdict: "待评", note: "子步进防穿透不变；弹头换成实心白色长彗尾+暖光外套+闪粒，浅色地板上清晰可见" },
  { name: "怪物网格+下移", round: 2, verdict: "待评", note: "首回合只有3只怪；新行2只起、随回合加宽到6只；血量每回合+1000（980/1980/2980…第7回合6980）" },
  { name: "打击反馈", round: 2, verdict: "待评", note: "伤害数字改为大号粗体深色描边弹出，同一怪物连击数字向上叠起；暴击紫红更大，燃烧橙、火箭金" },
  { name: "金币+连击 UI", round: 2, verdict: "待评", note: "去掉顶栏调试“进度”标签；金币计数器随每枚飞入的金币逐步累加跳动，不再提前跳到总数" },
  { name: "技能卡+数值", round: 3, verdict: "负", note: "血量每回合+1000（980/1980/2980…第7回合约7680）；新增机器人射击参数robotShot=4%最大生命，每次下移每只蓝机器人射一发，待game.js接入后英雄从第2-3回合开始掉血" },
  { name: "英雄+血量", round: 2, verdict: "待评", note: "受伤红色大描边数字、治疗绿色+数字，配红闪震屏/绿光柱光环" },
  { name: "场景美术+镜头", round: 1, verdict: "待评", note: "亮蓝棋盘、机械糖果柱、条纹路障+商店背景、胖英雄与方块怪、花坛路灯，镜头下移露出斑马线" },
  { name: "音效", round: 2, verdict: "待评", note: "全部动作有声保持，击中随连击升调，限频防止叠爆" },
  { name: "结束+复活", round: 2, verdict: "待评", note: "复活/结算卡保持手机 304px 宽、避开右侧栏；打磨面板只对编辑者显示，玩家界面无调试元素" },
];
