// P9-r8 · quote the array entries that were written bare (line-indexed, so line endings cannot matter).
const fs = require("fs");
const P = "C:/code/projects/empty/game-2/_dummy";   // unused
const C = "C:/code/projects/empty/game-2/docs/shots/p9-r8/_vp-capture.mjs";
const s = fs.readFileSync(C, "utf8").split(/\r?\n/);
const start = s.findIndex((l) => l.startsWith("const A11Y_EXPR"));
if (start < 0) { console.error("FAIL: A11Y_EXPR not found"); process.exit(1); }
let n = 0;
for (let i = start; i < s.length; i++) {
  if (s[i] === "  }" || s[i].startsWith("  const nameless") || s[i] === "  for (const e of all) {") {
    s[i] = "'" + s[i].replace(/'/g, "\\'") + "'"; n++;
  } else if (s[i].startsWith("    controls.push(") || s[i].startsWith("      name: name.slice")
          || s[i].startsWith("    if (!name) nameless") || s[i].startsWith("    if (e.tabIndex < 0)")
          || s[i] === "  return {" || s[i].startsWith("    controls, controlCount")
          || s[i].startsWith("    menuControls:") || s[i].startsWith("    topbarControls:")
          || s[i].startsWith("    realButtons:") || s[i].startsWith("    nameless, unfocus, bare,")
          || s[i].startsWith("    note: \"a control is anything")) {
    s[i] = "'" + s[i].replace(/'/g, "\\'") + "'"; n++;
  } else if (s[i] === "  };") { s[i] = "'  };'"; n++; }
  if (s[i].startsWith("].join(")) break;
}
fs.writeFileSync(C, s.join("\r\n"));
console.log("ok   quoted " + n + " array entries");
