// P9-r8 · item 2: every menu control becomes a real <button> with a stable data-k. One line at a time,
// matched on a unique fragment, with the whole replacement line written out — the patch never depends on
// reproducing somebody else's indentation, and never touches a line it was not aimed at.
const { repLine, rep, x, done } = require("./_patchlib.cjs");
const N = "\r\n";

// ---------- help panel: the dismiss scrim and its close key ----------
rep(x(['onclick="sendAction(\'menu\',{m:\'help\'})"></div>',
      '    <div class="panel pointer-events-auto" style="top:calc(${topPad} + 10px);z-index:41;animation:pop .25s ease-out">'].join(N)),
    x(['${SCRIM} onclick="sendAction(\'menu\',{m:\'help\'})"></div>',
      '    <div class="panel pointer-events-auto" style="top:calc(${topPad} + 10px);z-index:41;animation:pop .25s ease-out">'].join(N)),
    "C1 help scrim");
repLine('玩法帮助", "How to Play")}<div class="xbtn"',
  '<div class="phead stroke" style="background:linear-gradient(#ffd45a,#f0a300)">${L("玩法帮助", "How to Play")}<button class="xbtn" ${mbtn("x-help", "关闭玩法帮助", "Close how to play")} onclick="sendAction(\'menu\',{m:\'help\'})">${closeGlyph}</button></div>',
  "C2 help close");

// ---------- skill cards ----------
repLine('#0b1030b0;animation:fadein .2s',
  'html += `<div class="absolute inset-0 pointer-events-auto" ${SCRIM} style="background:#0b1030b0;animation:fadein .2s"></div>',
  "C3 cards scrim");
repLine('class="card" id="card-',
  '${s.cards.map((id, i) => { const c = { name: cardName(id), desc: cardDesc(id) }, lvl = s.skills?.[id] ?? 0; return `<button class="card" id="card-${i}-${id}-${s.cardsAt}" ${mbtn(`card-${i}`, `${L("选择技能卡", "Choose skill card")}: ${c.name ?? id}`, `Choose skill card: ${c.name ?? id}`)} style="animation:pop .3s ${i * 0.07}s ease-out both" onclick="sendAction(\'pick\',{i:${i}})">',
  "C4 skill card open");
repLine('<div style="font-size:12px;color:#5a6484;font-weight:400;line-height:1.3">${c.desc ?? ""}</div></div></div>`; }).join("")}',
  '<div style="font-size:12px;color:#5a6484;font-weight:400;line-height:1.3">${c.desc ?? ""}</div></div></button>`; }).join("")}',
  "C5 skill card close");
repLine('free ? "" : "off"}" style="background:linear-gradient(#5be38a,#27b556);height:44px;',
  '<button class="btn ${free ? "" : "off"}" ${mbtn("reroll-free", `${L("免费重置技能卡", "Free reroll")} x${s.rerolls ?? 0}`, `Free reroll x${s.rerolls ?? 0}`)} style="background:linear-gradient(#5be38a,#27b556);height:44px;',
  "C6 reroll free open");
repLine('<span class="stroke-s" style="font-size:12px">×${s.rerolls ?? 0}</span></div>',
  '<span class="stroke-s" style="font-size:12px">×${s.rerolls ?? 0}</span></button>',
  "C7 reroll free close");
repLine('rich ? "" : "off"}" style="background:linear-gradient(#ffd966,#f5a300);height:44px;',
  '<button class="btn ${rich ? "" : "off"}" ${mbtn("reroll-paid", `${L("花金币重置技能卡", "Reroll with coins")} ${REROLL_COST}`, `Reroll with coins ${REROLL_COST}`)} style="background:linear-gradient(#ffd966,#f5a300);height:44px;',
  "C8 reroll paid open");
repLine('<span class="stroke-s">${L("重置", "Reroll")}</span></div>',
  '<span class="coin" style="width:18px;height:18px"></span><span class="stroke-s" style="font-size:13px">${REROLL_COST}</span><span class="stroke-s">${L("重置", "Reroll")}</span></button>',
  "C9 reroll paid close");

// ---------- paused ----------
repLine('#0b1030a8;gap:16px;',
  'if (s.paused) html += `<div class="absolute inset-0 pointer-events-auto flex flex-col items-center justify-center" ${SCRIM} style="background:#0b1030a8;gap:16px;padding-right:${RAIL};padding-left:12px" onclick="sendAction(\'pause\')"><div class="stroke" style="font-size:46px;letter-spacing:2px">${L("暂停", "Paused")}</div><button class="btn" ${mbtn("resume", "继续游戏", "Resume")} style="background:linear-gradient(#5be38a,#27b556);height:54px;width:200px;font-size:22px"><span class="stroke-s">${L("继续", "Resume")}</span></button><div style="font-size:13px;opacity:.75;font-weight:400">${L("点击任意处继续 · P / ESC", "Tap anywhere to resume · P / ESC")}</div></div>`;',
  "C10 paused");

done();
