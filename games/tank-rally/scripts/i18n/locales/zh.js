/**
 * 简体中文 — military-racing tone, short lines. Same key set as en.js (the
 * check tool enforces it), same {placeholders}, and no value may be a copy
 * of the English. Keyboard names (W S, SHIFT, ESC) and the KM/H unit stay
 * Latin on purpose: they name physical keys and a unit, not prose.
 */
export default {
  "meta.lang": "zh-CN",
  "meta.name": "Chinese",
  "meta.native": "简体中文",
  "meta.title": "坦克拉力",

  /* waiting room */
  "wait.racers": "等待车手加入…",
  "wait.tanks": "坦克出场中…",

  /* top-left: position, lap, standings board */
  "hud.pos": "名次",
  "hud.lap": "圈数",
  "board.p": "名",
  "board.racer": "车手",

  /* the clock */
  "time.race": "比赛用时",
  "time.over": "比赛结束",
  "time.lap": "单圈用时",
  "time.best": "最佳 {t}",

  /* speed plate */
  "speed.kmh": "KM/H",
  "speed.turbo": "涡轮",

  /* item slot */
  "item.slot": "道具",
  "item.empty": "空",
  "item.full": "槽已满 · 快用",
  "item.tooSoon": "太快了",
  "item.rolling": "还在转 · {s}秒",

  /* banners and warnings */
  "warn.homing": "⚠ 导弹来袭",
  "warn.smoke": "烟雾 · 无法瞄准",
  "warn.rescue": "冲出赛道 — 已重置",
  "warn.wrongWay": "方向反了！",
  "hit.shell": "被炮弹命中",
  "hit.homing": "被导弹命中",
  "hit.mine": "压到地雷！",
  "hit.oil": "碾上油污！",
  "hit.generic": "被命中",
  "hit.by": "来自 {name}",
  "land.homing": "导弹命中！",
  "land.hit": "命中！",

  /* countdown and lap banners */
  "cd.go": "冲！",
  "cd.ready": "预备",
  "banner.finalLap": "最后一圈！",

  /* the finish */
  "fin.win": "你赢了！",
  "fin.winsIn": "{name} 已夺冠 · 冲线倒计时",

  /* warm-up for late arrivals */
  "warm.title": "热身圈",
  "warm.sub": "你将在下一场加入",

  /* the desktop control hint under the countdown */
  "hint.keys": "W/S 或 ↑↓ 行驶 · A/D 或 ←→ 转向 · 点击瞄准开炮 · E 道具 · SHIFT 涡轮 · R 重置",

  /* the results sheet */
  "res.title": "第 {no} 场 · 结算",
  "res.again": "再来一场",
  "res.you": "你",
  "res.win": "胜",
  "res.lapOf": "第 {n}/{total} 圈",
  "res.ahead": "前车",
  "res.behind": "后车",
  "res.nobodyAhead": "无人 — 你在领跑",
  "res.nobodyBehind": "无人 — 你在垫底",
  "gap.fin": "已完赛",
  "res.wins": "{name} 夺冠",
  "res.youWon": "你赢了",
  "res.finishedOf": "你在 {total} 台中获得第 {pos} 名",
  "res.th.pos": "名次",
  "res.th.racer": "车手",
  "res.th.time": "用时",
  "res.th.gap": "差距",
  "res.th.best": "最佳单圈",
  "res.next": "下一场",
  "res.crossing": "车群仍在冲线",
  "res.auto": "不操作的话，下一场会自动开始",
  "quit.short": "退出",
  "quit.race": "退出比赛",

  /* the how-to-play card */
  "help.title": "玩法说明",
  "help.ok": "知道了",
  "help.pitch":
    "共 {laps} 圈，<b>最先冲线者获胜</b>。穿过 <b>? 箱</b>拿道具——你打不毁对手，只能拖慢他们。",
  "help.controls": "操作",
  "help.items": "道具",
  "help.rules": "规则",

  /* desktop control rows — the kbd names stay English in both locales */
  "help.c.drive": "油门 / 刹车与倒车",
  "help.c.steer": "转向",
  "help.c.fire": "炮口指哪打哪",
  "help.c.item": "使用道具 — 箱子还在转时按了无效",
  "help.c.turbo": "涡轮 — 是预算，不是按钮",
  "help.c.reset": "卡住了？把你放回身边的路面",
  "help.c.help": "开关这张卡片",
  "help.c.quit": "退出本场 — 全员回位，下一场自动开始",

  /* touch control rows */
  "help.k.stick": "摇杆",
  "help.k.fire": "开火",
  "help.k.item": "道具",
  "help.k.turbo": "涡轮",
  "help.k.reset": "重置",
  "help.t.stick": "左摇杆驾驶与转向",
  "help.t.fire": "点按向前开炮 · 按住拖动瞄准",
  "help.t.item": "使用箱子给的道具",
  "help.t.turbo": "是预算不是按钮 — 见规则",
  "help.t.reset": "回到身边的路面",
  "help.t.card": "随时打开这张卡片",
  "help.t.quit": "退出比赛",

  /* the rules */
  "help.r.turbo":
    "<b>涡轮是预算，不是按钮。</b>满条可喷 {s} 秒；耗尽后需 {f} 秒回满。",
  "help.r.oneItem":
    "<b>身上只能带一件道具。</b>再吃一个 ? 箱不会替换它。不用就浪费——槽位会闪一下「槽已满」，然后看起来跟平时一样。它不一样。",
  "help.r.behind":
    "<b>在队伍后方时，地雷和油污会落在前方领跑者的路上</b>，而不是你身后。领跑时则落在身后。",
  "help.r.rescue":
    "<b>两种救援，两条规则。</b>按 <span class=\"q\">R</span> 以 {half} m/s 把你放回身边的路面。出中线 {edge} 米外停滞 {stuck} 秒、或 {offM} 米外 {off} 秒，裁判就会把你捞回。按 <span class=\"q\">R</span> 立刻生效；裁判的落点最多比你开到过的最远处再往前约 12 米。",
  "help.r.gully":
    "<b>东侧冲沟短 42 米，约省 2.5 秒。</b>窄、松、赌一把——不是能一直依赖的捷径。",
  "help.r.cannon":
    "<b>炮弹 {r} 秒装填</b>，只会打转、熄火、撞推。没人会被摧毁；人人都能完赛。",

  /* the items, keyed by the ids items.yml and scripts/lib/items.js use */
  "item.boost.name": "涡轮加速",
  "item.boost.short": "涡轮",
  "item.boost.desc": "向前猛推一把——排位越靠后推得越久",
  "item.shell.name": "追踪炮弹",
  "item.shell.short": "导弹",
  "item.shell.desc": "追踪前车；第 5、6 位时追领跑者",
  "item.mine.name": "地雷",
  "item.mine.short": "地雷",
  "item.mine.desc": "落在你身后——掉到第 5、6 位时会落到领跑者的路上",
  "item.oil.name": "油污",
  "item.oil.short": "油污",
  "item.oil.desc": "碾上就打转——掉到第 5、6 位时落在领跑者的路上",
  "item.shield.name": "护盾",
  "item.shield.short": "护盾",
  "item.shield.desc": "最多撑 7 秒，挡一下就破",
  "item.smoke.name": "烟雾弹",
  "item.smoke.short": "烟雾",
  "item.smoke.desc": "在你身后 9 米处停留 9 秒；驶离后致盲 1.3 秒",

  /* the bots' callsigns, from race.yml */
  "racer.ironside.name": "铁壁",
  "racer.rusty.name": "锈壳",
  "racer.bulldog.name": "斗牛犬",
  "racer.majortom.name": "汤姆少校",
  "racer.kettle.name": "水壶",
  "racer.sgtboom.name": "爆破中士",
  "racer.panzy.name": "紫罗兰",
  "racer.gravel.name": "碎石",

  /* boot screen (runtime/main.js) */
  "boot.loading": "正在加载世界数据…",
  "boot.failed": "启动失败：{msg}\n\n完整错误见浏览器控制台。",
  /* ------------------------------------------------------------------
   * crawlable content card (index.html, end of body).
   * The zh copy ships statically in the HTML for crawlers; runtime/main.js
   * rewrites the nodes from these keys when the live locale is not zh.
   * Key literals are quoted in runtime/main.js so the dead-key scan sees them.
   * ------------------------------------------------------------------ */
  "seo.about": "游戏介绍",
  "seo.h1": "坦克拉力",
  "seo.lead": "坦克拉力是一场三圈的郊野坦克竞速：一众坦克同场起跑，先冲线的赢。炮弹和道具打不毁对手，只能让他们打转、熄火、慢下来。穿过赛道上的 ? 箱拿一件道具，挑准时机，从内线完成反超。",
  "seo.pitch": "免费、免安装、无需账号：浏览器打开本页即可开跑，电脑键鼠和手机触屏都支持。",
  "seo.chip1": "三圈定胜负",
  "seo.chip2": "? 箱道具",
  "seo.chip3": "涡轮是预算",
  "seo.chip4": "手机可玩",
  "seo.chip5": "郊野环道",
  "seo.hub": "游戏大厅首页",
  "seo.sib1": "尖塔要塞",
  "seo.sib2": "漂移环道",
  "seo.helph": "操作说明",
  "seo.help1": "W/S 或 ↑↓ 行驶，A/D 或 ←→ 转向。",
  "seo.help2": "点击瞄准开炮。炮弹只会让对手打转、熄火、被撞推，没人会被摧毁，人人都能完赛。",
  "seo.help3": "涡轮是预算，不是按钮：满条能喷一小段，耗尽后要等它回满，留到直道再喷更划算。",
  "seo.help4": "穿过 ? 箱拿道具，按 E 使用；身上只能带一件，不用就浪费了。道具共六种：涡轮加速、追踪炮弹、地雷、油污、护盾、烟雾弹。",
  "seo.help5": "卡住了按 R，把你放回身边的路面；H 随时开关玩法卡片。",
  "seo.help6": "手机上左半屏是驾驶摇杆，右半屏排着开火、涡轮、道具和重置四个按钮。",
  "seo.playh": "玩法要点",
  "seo.playb": "同场的车手各有绰号，从铁壁、锈壳到斗牛犬、汤姆少校，都会跟你抢位子。道具也看位次：落后时拿到地雷和油污，会落到领跑者的必经之路上；领跑时它们则落在你身后。位次不同，同一件道具的用法完全不同，冲线前多想一步。",
  "seo.playb2": "东侧冲沟比主路短 42 米，大约省 0.7 秒，但窄而松，要赌一把。涡轮也一样，留到出弯后的直道再喷，比一路按住更划算。对手是本地的电脑车手，全程离线不用联网；冲错了赛道随时按 R 回来，输了马上就能开下一场。",
  "seo.faqh": "常见问题",
  "seo.faq1q": "要下载吗？",
  "seo.faq1a": "不用。浏览器打开即可开跑，手机和平板也能玩，无需账号，也不用注册。",
  "seo.faq2q": "这是射击游戏吗？",
  "seo.faq2a": "不是。开炮只是为了拖慢对手，胜负只看冲线名次；就算一路挨炮，也照样能完赛。",
  "seo.faq3q": "怎么换游戏？",
  "seo.faq3a": "点「游戏大厅首页」回到游戏大厅，那里还有塔防、枪战、弹幕射击等更多免费小游戏。",
};
