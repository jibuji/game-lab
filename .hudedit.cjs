const fs = require("node:fs");
const file = "src/ui/hud.ts";
let s = fs.readFileSync(file, "utf8");
let n = 0;
function rep(a, b) {
  const count = s.split(a).length - 1;
  if (count !== 1) { console.error("MATCH=" + count + " for: " + a.slice(0, 80)); process.exit(1); }
  s = s.replace(a, b); n++;
}
module.exports = { rep, save: () => { fs.writeFileSync(file, s); console.log("applied " + n); } };