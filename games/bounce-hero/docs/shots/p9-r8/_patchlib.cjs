// one-shot patcher for scripts/ui.js in P9-r8. Exact, asserted replacement — a fuzzy match must never
// silently drift a CSS line, and this file has already white-screened a page once over a stray backtick.
const fs = require("fs");
const P = "C:/code/projects/empty/game-2/scripts/ui.js";
let src = fs.readFileSync(P, "utf8");
const nl = src.includes("\r\n") ? "\r\n" : "\n";

function rep(from, to, label) {
  const n = src.split(from).length - 1;
  if (n !== 1) { console.error(`FAIL ${label}: anchor found ${n} times`); process.exit(1); }
  src = src.replace(from, to);
  console.log(`ok   ${label}`);
}

// repLine: match on ONE unique fragment, then rewrite that whole line, keeping the line's own leading
// whitespace. Reproducing indentation by hand in a patch script is how a match fails for a reason that
// has nothing to do with the change — this removes that failure mode entirely.
function repLine(marker, replacement, label) {
  const n = src.split(marker).length - 1;
  if (n !== 1) { console.error(`FAIL ${label}: marker found ${n} times`); process.exit(1); }
  const at = src.indexOf(marker);
  const ls = src.lastIndexOf(nl, at) + nl.length;
  let le = src.indexOf(nl, at);
  if (le < 0) le = src.length;
  const line = src.slice(ls, le);
  const indent = (line.match(/^[ \t]*/) || [""])[0];
  src = src.slice(0, ls) + indent + replacement + src.slice(le);
  console.log(`ok   ${label}`);
}

// repIn: surgical replacement of a UNIQUE fragment inside a line, leaving the rest of the line alone.
// This is the one to reach for. repLine rewrites the whole line, which is right when the new line is
// known in full and catastrophic when it is not — a truncated template literal still parses, so
// `node --check` passes and the failure only shows up on screen.
function repIn(marker, replacement, label) {
  const n = src.split(marker).length - 1;
  if (n !== 1) { console.error(`FAIL ${label}: marker found ${n} times`); process.exit(1); }
  src = src.replace(marker, replacement);
  console.log(`ok   ${label}`);
}

const x = (s) => s.replace(/\r?\n/g, nl);
module.exports = { rep, repLine, repIn, x, done: () => fs.writeFileSync(P, src) };
