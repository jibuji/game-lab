// P9-r8 · repair: repLine rewrites a WHOLE line, and two of the D-patch's replacements were only a
// prefix. A truncated template literal is still valid JavaScript, so `node --check` passed and the tiles
// silently lost their gradient, their locked-state style and their onclick. This restores the tail.
const { repIn, x, done } = require("./_patchlib.cjs");

repIn(x('style="background:${!open ?\n'),
     x('style="background:${!open ? "#aeb8c6" : cur ? "linear-gradient(#ffd45a,#f0a300)" : n % 5 === 0 ? "linear-gradient(#c77dff,#8b2fd6)" : "linear-gradient(#6aa8ff,#2f6fe0)"};${open ? "" : "cursor:default"}" ${open ? `onclick="sendAction(\'level\',{n:${n}})"` : ""}>\n'),
     "F1 restore the level tile's tail");

done();
