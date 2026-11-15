import fs from "node:fs";
const src = fs.readFileSync("tools/gen-hud.mjs", "utf8");
const m = src.match(/function maskCode[\s\S]*?\n}\n/);
if (!m) { console.log("not found"); process.exit(1); }
const bundle = fs.readFileSync("recon/original/bundle.pretty.js", "utf8").split("\n");
const fn = m[0];
const t0 = Date.now();
for (const [a, b] of [[58895, 59888], [60481, 61663], [63380, 65224], [67294, 69212], [61663, 61987]]) {
  const t1 = Date.now();
  const out = fn + `\nglobalThis.__r = maskCode(bundle.slice(${a}, ${b}).join("\\n"));`;
  fs.writeFileSync(".sim/.masktest-tmp.mjs", `const fs = require("fs");\nconst bundle = fs.readFileSync("recon/original/bundle.pretty.js", "utf8").split("\\n");\n${fn}\nconst t1 = Date.now();\nmaskCode(bundle.slice(${a}, ${b}).join("\\n"));\nconsole.log(${a}, ${b}, Date.now() - t1 + "ms");`);
  await import(`file://` + process.cwd().replace(/\\/g, "/") + `/.sim/.masktest-tmp.mjs`).catch((e) => console.log(a, b, "ERR", e.message?.slice(0, 120)));
}
console.log("total", Date.now() - t0 + "ms");
