/**
 * 简体中文 (Simplified Chinese).
 *
 * Plant and zombie names are the ones Chinese PvZ players actually use — 向日葵,
 * 路障僵尸, 高坚果 — not literal translations of the English config, because a
 * name the player does not recognise by heart is a name that costs them a beat
 * of reading mid-fight.
 *
 * Copy is deliberately re-written rather than translated word-for-word: Chinese
 * carries roughly half the characters for the same information, so a literal
 * rendering of "A HUGE WAVE OF ZOMBIES IS APPROACHING!" would either overflow the
 * banner or end up padded with useless characters.
 */
export default {
  "meta.name": "简体中文",
  "meta.native": "简体中文",
  "meta.lang": "zh-CN",
  "meta.title": "草坪防守 · Zombie Attack｜免费浏览器塔防",
  "meta.desc": "在浏览器里玩草坪种植物防守：九列五行草坪、十三种植物，先种向日葵收集阳光。免费、免安装，game-lab 出品。",

  "seo.h1": "草坪防守",
  "seo.lead": "九列五行的草坪，十三种植物。先种向日葵收集阳光，再布下防线，挡住一波波僵尸。",
  "seo.pitch": "这是 game-lab 的免费浏览器塔防。点下方开始即可在本页游玩，无需下载，也无需账号。",
  "seo.chip1": "九列五行",
  "seo.chip2": "十三种植物",
  "seo.chip3": "先种向日葵",
  "seo.chip4": "浏览器即玩",
  "seo.start": "开始游戏",
  "seo.hub": "返回 game-lab",
  "seo.pelican": "鹈鹕骑单车",
  "seo.drift": "漂移环道",
  "seo.helph": "操作说明",
  "seo.help1": "先点底部种子卡片，再点草坪格子种植。也可以把卡片拖到草坪上。",
  "seo.help2": "点击场上的阳光来收集。阳光不够时，先多种向日葵。",
  "seo.help3": "按 S 键铲掉种错的植物。",
  "seo.help4": "按 Esc 打开暂停菜单。手里拿着种子时，Esc 会先放下种子。",
  "seo.help5": "手机上同样是点选和拖拽。游戏里没有单独的加速键。",
  "seo.playh": "玩法要点",
  "seo.playb": "僵尸分波沿车道推进。阳光从天上落下，向日葵也会生产，要点一下才收得到。搭配产阳光的植物和攻击植物，优先守住压力大的行。一局不长，失败了可以换布局再开。",
  "seo.faqh": "常见问题",
  "seo.faq1q": "要下载吗？",
  "seo.faq1a": "不用。浏览器打开即可。",
  "seo.faq2q": "这是某款商业草坪塔防的官方网页版吗？",
  "seo.faq2a": "不是。这是本站自己开发的草坪塔防，代码和美术都是自己写的，不是官方作品，也不是移植。",
  "seo.faq3q": "怎么回首页？",
  "seo.faq3a": "点「返回 game-lab」去 tot.hk 选其他游戏。手机浏览器也能开，无需注册；横屏更舒适。",
  "seo.chip5": "每行一台小推车",
  "seo.playb2": "每行左边各有一台小推车，它只跑一次：清空那一行之后就永远没了，用掉的那一行没有第二次机会。读报僵尸被打掉报纸会狂奔，铁栅门僵尸举着门挡在身前——难缠的老面孔各有各的解法。樱桃炸弹能清掉 3×3 的一圈，火爆辣椒能烧穿一整行，把爆发留到最挤的那一波。",
  "seo.featureh": "特色",
  "seo.feature": "十三种植物各有岗位：向日葵管经济，豌豆射手管输出，坚果墙管站位，寒冰射手管减速。种子槽位开局就要选好，选了就不能换——这一局怎么打，从选卡那一刻就定了。",
  "seo.faq4q": "僵尸有几种？",
  "seo.faq4a": "图鉴里有七种：普通、路障、铁桶、旗帜、读报、橄榄球、铁栅门，血量和速度各有不同。其中铁桶僵尸和橄榄球僵尸只在图鉴里，当前这 12 波里不会出现。",
  "seo.faq5q": "输了怎么办？",
  "seo.faq5a": "僵尸走进房子这一局就结束，可以重新开始，也可以换一批种子再来；小推车用掉的那一行要多加小心。",

  /* ---- HUD chrome ---- */
  "hud.sunTitle": "阳光",
  "hud.shovelLabel": "铲子",
  "hud.shovelTitle": "铲子 (S)",
  "hud.menuLabel": "菜单",
  "hud.menuTitle": "菜单",

  /* ---- progress bar label ---- */
  "hud.levelBase": "第 1 关 · 白天",
  "hud.levelWave": "第 1 关 · 白天 · 第 {wave} / {total} 波",
  "hud.levelWaveOpen": "第 1 关 · 白天 · 第 {wave} 波",

  /* ---- banners ---- */
  "hud.banner.wave": "第 {wave} 波",
  "hud.banner.huge": "一大波僵尸正在接近！",
  "hud.banner.hugeSub": "打头的僵尸举着旗子，快把输出种下。",
  "hud.banner.final": "最后一波！",
  "hud.banner.finalSub": "残存的僵尸全都来了，守住草坪。",

  /* ---- toasts ---- */
  "hud.msg.recharging": "{name} 冷却中 — 还剩 {sec} 秒",
  "hud.msg.tooPoor": "阳光不足，买不起{name}（需要 {cost}）",
  "hud.msg.potatoReady": "土豆地雷已就绪",
  "hud.msg.lastStragglers": "残余的僵尸已经清理干净。",
  "hud.msg.cannotPlantHere": "这里不能种植",

  /* ---- refusal reasons ---- */
  "refuse.unknownPlant": "未知植物",
  "refuse.offLawn": "超出草坪范围",
  "refuse.cellOccupied": "这个格子已经有植物了",
  "refuse.recharging": "冷却中",
  "refuse.notEnoughSun": "阳光不足",

  /* ---- seed tooltip ---- */
  "tip.costs": "消耗 {cost} 阳光",
  "tip.recharges": "{sec} 秒后可用",

  /* ---- title screen ---- */
  "title.line1": "僵尸",
  "title.line2": "进攻",
  "title.tagline": "守住你的草坪",
  "title.hint1": "九列五行，僵尸从右边排着队过来，而且非常饿。",
  "title.hint2": "先种向日葵，再种射手，最后补上能扛住的东西。",
  "title.hintSlots": "{slots} 个种子槽位",
  "title.hintSlotsTail": "——开局后就不能更换了。",
  "title.start": "选择你的种子",
  "title.keyhint": "点击阳光收集 · <kbd>S</kbd> 铲子 · <kbd>Esc</kbd> 菜单",

  /* ---- seed chooser ---- */
  "chooser.heading": "选择你的种子",
  "chooser.sub": "最多选 {slots} 个。向日葵养得起一切——但它不会攻击。",
  "chooser.randomise": "随机",
  "chooser.back": "返回",
  "chooser.start": "开始关卡",
  "chooser.slots": "种子槽位",
  "chooser.needOne": "至少选一个种子。",

  /* ---- pause menu ---- */
  "menu.heading": "已暂停",
  "menu.sub": "第 1 关 · 白天 · 已守住 {n} 波",
  "menu.statSun": "阳光",
  "menu.statScore": "分数",
  "menu.resume": "继续",
  "menu.restart": "重新开始",
  "menu.quit": "返回主菜单",

  /* ---- end screens ---- */
  "end.winTitle": "僵尸全部消灭！",
  "end.winSub": "一个不剩，这片草坪归你了。",
  "end.loseTitle": "僵尸吃掉了你的脑子！",
  "end.loseSub": "它们攻进来了，你的阳光也一起没了。",
  "end.finalScore": "最终得分 — {score}",
  "end.statWaves": "守住波次",
  "end.statSun": "剩余阳光",
  "end.statSeeds": "种子槽位",
  "end.playAgain": "再来一局",
  "end.tryAgain": "再试一次",
  "end.mainMenu": "返回主菜单",

  /* ---- language switcher ---- */
  "lang.label": "语言",
  "lang.switchTo": "切换到{name}",

  /* ---- help page ---- */
  "help.title": "玩法说明",
  "help.sub": "这块草坪要你做的全部事情。",
  "help.back": "返回",
  "help.open": "帮助",

  "help.goal.h": "目标",
  "help.goal.b": "在草坪上守住 {waves} 波僵尸。它们从右边走过来，只要有一只踩进房子，这一关就结束了。",

  "help.sun.h": "阳光是唯一资源",
  "help.sun.b":
    "阳光从天而降，向日葵也会生产。记得点击收集——没人捡的阳光会自己消失。阳光用来买种子，所以先搞经济，再谈输出。",

  "help.controls.h": "操作",
  "help.controls.collect": "点击阳光收集",
  "help.controls.place": "先点种子卡片，再点格子",
  "help.controls.drag": "也可以直接把卡片拖到草坪上",
  "help.controls.shovel": "<kbd>S</kbd> — 铲掉后悔种的植物",
  "help.controls.menu": "<kbd>Esc</kbd> — 暂停菜单",
  "help.controls.cancel": "<kbd>Esc</kbd> — 放下手里拿着的种子",

  "help.plants.h": "植物图鉴",
  "help.plants.note": "价格是你要付的阳光，冷却是买下一次之前的等待时间。两者任一不满足，卡片就会变灰。",
  "help.group.economy": "经济",
  "help.group.offence": "火力",
  "help.group.defence": "防御",
  "help.group.burst": "爆发清场",
  "help.group.amplify": "增伤",

  "help.zombies.h": "僵尸图鉴",
  "help.zombies.note": "所有僵尸啃咬时都是每秒 {dps} 点伤害。",
  "help.zombie.basic": "基准款：慢、不消失，也不会变强。",
  "help.zombie.conehead": "顶了个路障，血量大约翻倍。",
  "help.zombie.buckethead": "顶着铁桶，血量是本体的六倍。带上寒冰，或者带上坚果墙。",
  "help.zombie.flag": "走在大波僵尸最前面。旗子是标记，不是威胁。",
  "help.zombie.newspaper": "你不打它就没事——一旦打掉报纸，它会扔掉报纸，以 {speed} 倍速度狂奔。",
  "help.zombie.football": "戴着头盔，{speed} 倍速度。新生的经济还没长出来，它就已经冲过草坪了。",
  "help.zombie.screendoor": "举着铁栅门挡在身前：普通豌豆打在门上而不是脑袋上。用土豆地雷、倭瓜、樱桃炸弹或火爆辣椒，它们的一次性伤害无视铁门，直接打中本体。",

  "help.mowers.h": "小推车",
  "help.mowers.b":
    "每一行左边各有一台。它只跑一次，清空整行之后就永远没了——用掉小推车的那一行，没有第二次机会。",

  "help.opening.h": "开局该怎么走",
  "help.opening.b1": "先买便宜的。{mine} 阳光的土豆地雷或 {wall} 阳光的坚果墙能给你拖时间，{three} 阳光的三线射手不能。",
  "help.opening.b2": "永远不要把家底花光。手里没攥着的阳光，就等于某一路被突破时你没有的应变。",
  "help.opening.b3": "向日葵死了，它那份收入也一起没了。要守的是后排那几列，不是最前面那列。",

  /* ---- impact words ----
   * Terse on purpose. Two or three characters, the length of a shout. */
  "word.KABOOM": "轰趴！",
  "word.BOOM": "轰！",
  "word.SPUDOW": "噗叽！",
  "word.SPLOT": "噗！",
  "word.CRUNCH": "咔嚓！",
  "word.CHOMP": "啊呜！",
  "word.GULP": "咕咚！",
  "word.SPLAT": "啪叽！",
  "word.FROST": "冰冻！",
  "word.YUM": "真香！",
  "word.BONK": "铛！",

  /* ---- plants ----
   * 数字全部由 config 传入（{cost} {hp} {damage} {interval} {chew} {sun}），
   * 不要写死——改了数值而文案还停在旧数字上，没有任何东西会发现。 */
  "plant.sunflower.name": "向日葵",
  "plant.sunflower.blurb": "每 {interval} 秒结出 {sun} 阳光。经济从这里开始。",
  "plant.peashooter.name": "豌豆射手",
  "plant.peashooter.blurb": "发射豌豆，{damage} 点伤害。便宜、可靠、永远能用。",
  "plant.wallnut.name": "坚果墙",
  "plant.wallnut.blurb": "{hp} 点的「不」。给经济争取时间。",
  "plant.snowpea.name": "寒冰射手",
  "plant.snowpea.blurb": "被冰冻的僵尸速度减半。",
  "plant.repeater.name": "双发射手",
  "plant.repeater.blurb": "一次两发豌豆，一格伤害翻倍。",
  "plant.cherrybomb.name": "樱桃炸弹",
  "plant.cherrybomb.blurb": "3×3 范围 {damage} 点伤害。毁掉一个错误决策。",
  "plant.potatomine.name": "土豆地雷",
  "plant.potatomine.blurb": "起爆很慢，但第一个踩上来的僵尸必死。",
  "plant.chomper.name": "大嘴花",
  "plant.chomper.blurb": "一口吞掉僵尸，然后咀嚼 {chew} 秒。",
  "plant.squash.name": "倭瓜",
  "plant.squash.blurb": "扑向最近的僵尸，把它压扁。",
  "plant.jalapeno.name": "火爆辣椒",
  "plant.jalapeno.blurb": "烧穿一整行，连金属一起。",
  "plant.threepeater.name": "三线射手",
  "plant.threepeater.blurb": "同时攻击本行和上下相邻两行。",
  "plant.torchwood.name": "火炬树桩",
  "plant.torchwood.blurb": "穿过的豌豆被点燃，伤害翻倍。",
  "plant.tallnut.name": "高坚果",
  "plant.tallnut.blurb": "{hp} 点血，而且谁都跳不过去。",

  /* ---- zombies ---- */
  "zombie.basic.name": "普通僵尸",
  "zombie.conehead.name": "路障僵尸",
  "zombie.buckethead.name": "铁桶僵尸",
  "zombie.flag.name": "旗帜僵尸",
  "zombie.football.name": "橄榄球僵尸",
  "zombie.newspaper.name": "读报僵尸",
  "zombie.screendoor.name": "铁栅门僵尸",

  /* ---- gear ---- */
  "armor.cone": "路障",
  "armor.bucket": "铁桶",
  "armor.helmet": "头盔",
  "armor.newspaper": "报纸",
  "armor.screendoor": "铁栅门",
};
