// helper: ordered list of [from, to] exact-match edits applied to src/ui/hud.ts
const fs = require("node:fs");
const file = "src/ui/hud.ts";
let s = fs.readFileSync(file, "utf8");
let n = 0;
const edits = JSON.parse(fs.readFileSync(process.argv[2], "utf8"));
for (const [a, b] of edits) {
  const count = s.split(a).length - 1;
  if (count !== 1) {
    console.error("MATCH=" + count + " for: " + a.slice(0, 90));
    process.exit(1);
  }
  s = s.replace(a, b);
  n++;
}
fs.writeFileSync(file, s);
console.log("applied " + n);