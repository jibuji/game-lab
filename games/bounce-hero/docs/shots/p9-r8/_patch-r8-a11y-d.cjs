// P9-r8 · item 2, continued: revive, result, win, levels, board, progress board.
// Most of these panels put a whole control on ONE source line, so every replacement here rewrites the
// entire line rather than nibbling at a fragment of it.
const { repLine, rep, x, done } = require("./_patchlib.cjs");
const N = "\r\n";
const B = "onclick=\"sendAction('menu',{m:'board',tab:'level'})\"";

// ---------- game over scrim + revive card ----------
rep(x(['    html += `<div class="absolute inset-0 pointer-events-auto" style="background:#0b1030c0;animation:fadein .4s"></div>`;'].join(N)),
    x(['    html += `<div class="absolute inset-0 pointer-events-auto" ${SCRIM} style="background:#0b1030c0;animation:fadein .4s"></div>`;'].join(N)),
    "D1 over scrim");
repLine('${L("复活", "Revive")}<div class="xbtn"',
  '<div class="phead stroke">${L("复活", "Revive")}<button class="xbtn" ${mbtn("x-revive", L("放弃复活", "Give up the revive"), L("Give up the revive", "Give up the revive"))} onclick="declineRevive()">${closeGlyph}</button></div>',
  "D2 revive close");
repLine('<div class="btn pointer-events-auto" style="background:linear-gradient(#5be38a,#27b556);height:54px;font-size:23px;',
  '<button class="btn" ${mbtn("revive", L("免费复活", "Free Revive"), L("Free Revive", "Free Revive"))} style="background:linear-gradient(#5be38a,#27b556);height:54px;font-size:23px;margin:14px auto 10px;width:210px;animation:pulse 1s infinite" onclick="sendAction(\'revive\')"><span class="stroke-s">${L("免费复活", "Free Revive")}</span></button>',
  "D3+4 free revive");
repLine('<div class="pointer-events-auto" style="font-size:15px;color:#6b7597;text-decoration:underline;cursor:pointer;padding:12px 24px" onclick="declineRevive()">',
  '<button class="lnkbtn" ${mbtn("no-thanks", L("不，谢谢", "No thanks"), L("No thanks", "No thanks"))} style="font-size:15px;color:#6b7597;padding:12px 24px" onclick="declineRevive()">${L("不，谢谢", "No thanks")}</button>',
  "D5+6 no thanks");

// ---------- result card ----------
repLine('<div class="btn pointer-events-auto" style="background:linear-gradient(#6aa8ff,#2f6fe0);height:52px;font-size:20px;flex:1" onclick="sendAction(\'restart\')">',
  '<button class="btn" ${mbtn("retry", L("重新挑战", "Try Again"), L("Try Again", "Try Again"))} style="background:linear-gradient(#6aa8ff,#2f6fe0);height:52px;font-size:20px;flex:1" onclick="sendAction(\'restart\')"><span class="stroke-s">${L("重新挑战", "Try Again")}</span></button>',
  "D7+8 retry");
repLine('font-size:20px;width:64px" onclick="sendAction(\'menu\',{m:\'board\',tab:\'level\'})">${trophySvg(26)}</div></div>',
  '<button class="btn" ${mbtn("trophy-result", L("查看排行榜", "Open the leaderboard"), L("Open the leaderboard", "Open the leaderboard"))} style="background:linear-gradient(#ffd45a,#f0a300);height:52px;font-size:20px;width:64px" onclick="sendAction(\'menu\',{m:\'board\',tab:\'level\'})">${trophySvg(26)}</button></div>',
  "D9 result trophy");

// ---------- level clear ----------
repLine('#0b1030b0;animation:fadein .4s"',
  'html += `<div class="absolute inset-0 pointer-events-auto" ${SCRIM} style="background:#0b1030b0;animation:fadein .4s"></div>`;',
  "D10 win scrim");
repLine('${L("下一关 ▶", "Next ▶")}',
  '${(s.level ?? 1) < 20 ? `<button class="btn" ${mbtn("next", L("下一关", "Next level"), L("Next level", "Next level"))} style="background:linear-gradient(#5be38a,#27b556);height:52px;font-size:20px;flex:1.4;animation:pulse 1.2s infinite" onclick="sendAction(\'next\')"><span class="stroke-s">${L("下一关 ▶", "Next ▶")}</span></button>` : `<button class="btn" disabled aria-disabled="true" ${mbtn("allclear", L("已全部通关", "All levels cleared"), L("All levels cleared", "All levels cleared"))} style="background:linear-gradient(#c77dff,#8b2fd6);height:52px;font-size:18px;flex:1.4"><span class="stroke-s">${L("全部通关!", "All clear!")}</span></button>`}',
  "D11-D14 next / all-clear");
repLine('<div class="btn pointer-events-auto" style="background:linear-gradient(#6aa8ff,#2f6fe0);height:52px;font-size:17px;flex:1" onclick="sendAction(\'restart\')">',
  '<button class="btn" ${mbtn("again", L("再来一次", "Play again"), L("Play again", "Play again"))} style="background:linear-gradient(#6aa8ff,#2f6fe0);height:52px;font-size:17px;flex:1" onclick="sendAction(\'restart\')"><span class="stroke-s">${L("再来", "Again")}</span></button>',
  "D15+16 again");
repLine('font-size:20px;width:56px" onclick="sendAction(\'menu\',{m:\'board\',tab:\'level\'})">${trophySvg(26)}</div>',
  '<button class="btn" ${mbtn("trophy-win", L("查看排行榜", "Open the leaderboard"), L("Open the leaderboard", "Open the leaderboard"))} style="background:linear-gradient(#ffd45a,#f0a300);height:52px;font-size:20px;width:56px" onclick="sendAction(\'menu\',{m:\'board\',tab:\'level\'})">${trophySvg(26)}</button>',
  "D17 win trophy");

// ---------- level map ----------
rep(x(['onclick="sendAction(\'menu\',{m:\'levels\'})"></div>`;'].join(N)),
    x(['${SCRIM} onclick="sendAction(\'menu\',{m:\'levels\'})"></div>`;'].join(N)),
    "D18 levels scrim");
repLine('${L("选择关卡", "Levels")}<div class="xbtn"',
  '<div class="phead stroke">${L("选择关卡", "Levels")}<button class="xbtn" ${mbtn("x-levels", L("关闭选关", "Close the level map"), L("Close the level map", "Close the level map"))} onclick="sendAction(\'menu\',{m:\'levels\'})">${closeGlyph}</button></div>',
  "D19 levels close");
repLine('return `<div class="tile" style="background:${!open ?',
  'return `<button class="tile" ${open ? mbtn(`tile-${n}`, `${L("进入关卡", "Go to level")} ${lvTag(n)}${st ? ` ${L("已得", "earned")} ${st} ★` : ""}`, `Go to level ${lvTag(n)}${st ? ` ${st} stars earned` : ""}`) : \'type="button" disabled aria-disabled="true"\'} style="background:${!open ?',
  "D20 tile open");
repLine('color:#fff">${n}</div>`}</div>`; }).join("")}',
  '${open ? `<div class="stroke-s" style="font-size:22px;line-height:1;color:#fff">${n}</div><div style="font-size:10px;letter-spacing:-1px;margin-top:2px">${[1, 2, 3].map((k) => `<span style="color:${k <= st ? "#ffe45c" : "#ffffff55"}">★</span>`).join("")}</div>` : `<svg width="20" height="22" viewBox="0 0 20 22"><rect x="2" y="9" width="16" height="12" rx="3" fill="#fff" stroke="#1d2340" stroke-width="2"/><path d="M6 9V6a4 4 0 0 1 8 0v3" fill="none" stroke="#1d2340" stroke-width="2.4"/></svg><div style="font-size:11px;color:#fff">${n}</div>`}</button>`; }).join("")}',
  "D21 tile close");

// ---------- leaderboard ----------
rep(x(['onclick="sendAction(\'menu\',{m:\'board\'})"></div>`;'].join(N)),
    x(['${SCRIM} onclick="sendAction(\'menu\',{m:\'board\'})"></div>`;'].join(N)),
    "D22 board scrim");
repLine('${L("排行榜", "Leaderboard")}</span><div class="xbtn"',
  '<div class="phead stroke" style="background:linear-gradient(#ffd45a,#f0a300)"><span style="display:inline-flex;align-items:center;gap:6px">${trophySvg(22)}${L("排行榜", "Leaderboard")}</span><button class="xbtn" ${mbtn("x-board", L("关闭排行榜", "Close the leaderboard"), L("Close the leaderboard", "Close the leaderboard"))} onclick="sendAction(\'menu\',{m:\'board\'})">${closeGlyph}</button></div>',
  "D23 board close");

done();
