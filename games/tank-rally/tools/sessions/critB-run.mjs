// critB-run.mjs — run a play.mjs session, retrying when vite reloads the page under it.
// Usage: node tools/sessions/critB-run.mjs <session.json> [tries] [dirName]
import { spawn } from "node:child_process";
import { fileURLToPath } from "node:url";
import { dirname, resolve, join } from "node:path";

const here = dirname(fileURLToPath(import.meta.url));
const root = resolve(here, "../..");
const session = process.argv[2];
const tries = Number(process.argv[3] ?? 4);
const dir = process.argv[4] ?? "critB";

const run = () => new Promise((res) => {
  const p = spawn(process.execPath, [join(root, "tools/play.mjs"), "--dir", `.shots/${dir}`, "--script", session], { cwd: root });
  let out = "";
  p.stdout.on("data", (d) => { out += d; process.stdout.write(d); });
  p.stderr.on("data", (d) => { out += d; process.stderr.write(d); });
  p.on("close", (code) => res({ code, out }));
});

for (let i = 1; i <= tries; i++) {
  console.log(`\n===== attempt ${i}/${tries} =====`);
  const r = await run();
  if (r.code === 0) { console.log("session completed"); process.exit(0); }
  const flaky = /Execution context was destroyed|Cannot read properties of undefined|driver lost|timeout waiting|has been closed|Target closed/i.test(r.out);
  console.log(`attempt ${i} failed (code ${r.code})${flaky ? " — reloading page, retrying" : " — NOT retryable"}`);
  if (!flaky) process.exit(r.code ?? 1);
}
console.log("gave up");
process.exit(1);
