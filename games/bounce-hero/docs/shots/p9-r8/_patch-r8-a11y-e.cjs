// P9-r8 · item 2, last of it: the leaderboard's two tabs and its level stepper, the progress board's
// close, and a stable data-k on the top bar so item 3 covers the top bar too.
// Fragment-level (repIn) throughout: these are surgical edits inside lines that already carry a lot of
// markup, and rewriting a whole line is how the tile row lost its onclick in the previous patch.
const { repIn, x, done } = require("./_patchlib.cjs");
const N = "\r\n";
const Z = (s) => s.replace(/\r?\n/g, N);

// ---------- leaderboard tabs ----------
repIn('<div class="tab" style="background:${tab === "level"',
     '<button class="tab" ${mbtn("tab-level", `${L("本关排行榜", "Leaderboard for")} ${lvTag(lvl)}`, `Leaderboard for ${lvTag(lvl)}`)} aria-pressed="${tab === "level"}" style="background:${tab === "level"',
     "E1 tab level open");
repIn(x('lvl:${lvl}})">${lvTag(lvl)}</div>'),
     x('lvl:${lvl}})">${lvTag(lvl)}</button>'),
     "E2 tab level close");
repIn('<div class="tab" style="background:${tab === "stars"',
     '<button class="tab" ${mbtn("tab-stars", L("总星榜", "Total stars board"), L("Total stars board", "Total stars board"))} aria-pressed="${tab === "stars"}" style="background:${tab === "stars"',
     "E3 tab stars open");
repIn(x('"Total Stars")}</div></div>'),
     x('"Total Stars")}</button></div>'),
     "E4 tab stars close");

// ---------- leaderboard level stepper: two square keys, disabled at the ends ----------
repIn('<span class="pointer-events-auto" style="cursor:pointer;padding:2px 10px;${lvl > 1 ? "" : "opacity:.3"}" ${lvl > 1 ? `onclick="sendAction(\'menu\',{m:\'board\',tab:\'level\',lvl:${lvl - 1}})"` : ""}>◀</span>',
     '<button class="navstep" ${lvl > 1 ? `${mbtn("board-prev", L("上一关的排行榜", "Previous level board"), L("Previous level board", "Previous level board"))} onclick="sendAction(\'menu\',{m:\'board\',tab:\'level\',lvl:${lvl - 1}})"` : \'type="button" disabled aria-disabled="true" style="opacity:.3"\'}>◀</button>',
     "E5 stepper prev");
repIn('<span class="pointer-events-auto" style="cursor:pointer;padding:2px 10px;${lvl < 20 ? "" : "opacity:.3"}" ${lvl < 20 ? `onclick="sendAction(\'menu\',{m:\'board\',tab:\'level\',lvl:${lvl + 1}})"` : ""}>▶</span>',
     '<button class="navstep" ${lvl < 20 ? `${mbtn("board-next", L("下一关的排行榜", "Next level board"), L("Next level board", "Next level board"))} onclick="sendAction(\'menu\',{m:\'board\',tab:\'level\',lvl:${lvl + 1}})"` : \'type="button" disabled aria-disabled="true" style="opacity:.3"\'}>▶</button>',
     "E6 stepper next");

// ---------- progress board close (editor only, but it is a control and it was a bare span) ----------
repIn('<span style="float:right;cursor:pointer" onclick="sendAction(\'progress\')">✕</span>',
     '<button class="lnkbtn" ${mbtn("progress-close", L("关闭进度面板", "Close the progress board"), L("Close the progress board", "Close the progress board"))} style="float:right;font-size:14px;padding:0 2px" onclick="sendAction(\'progress\')">✕</button>',
     "E7 progress close");

// ---------- top bar: data-k only, nothing else changes ----------
// R5/R6's role=button-on-a-div stays as it is; all this adds is the name that survives a rebuild, so
// losing the pause key on one state tick does not lose it on the next one either.
repIn('<div class="rbtn pointer-events-auto"${a11y(s.paused ? "继续游戏"',
     '<div class="rbtn pointer-events-auto" data-k="pause"${a11y(s.paused ? "继续游戏"',
     "E8 topbar pause");
repIn('<div class="rbtn spd pointer-events-auto"${a11y(fast ? "关闭 2 倍速"',
     '<div class="rbtn spd pointer-events-auto" data-k="speed"${a11y(fast ? "关闭 2 倍速"',
     "E9 topbar speed");
repIn('<div class="pointer-events-auto lvchip"${a11y(`选择关卡',
     '<div class="pointer-events-auto lvchip" data-k="lvchip"${a11y(`选择关卡',
     "E10 topbar level");
repIn('<div class="rbtn pointer-events-auto"${a11y("排行榜", "Leaderboard")}',
     '<div class="rbtn pointer-events-auto" data-k="board"${a11y("排行榜", "Leaderboard")}',
     "E11 topbar board");
repIn('<div class="rbtn pointer-events-auto helpbtn"${a11y("玩法帮助"',
     '<div class="rbtn pointer-events-auto helpbtn" data-k="help"${a11y("玩法帮助"',
     "E12 topbar help");
repIn('<div class="pointer-events-auto langchip" role="button"',
     '<div class="pointer-events-auto langchip" data-k="lang" role="button"',
     "E13 topbar lang");

done();
