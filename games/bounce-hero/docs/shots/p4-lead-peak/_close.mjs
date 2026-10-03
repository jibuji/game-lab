#!/usr/bin/env node
// 收尾：只关 lead 给的那一棵无头 Chrome（:9499），用 CDP Browser.close 优雅关整棵树。
// 纪律：绝不 Stop-Process / taskkill 扫 chrome.exe —— 用户自己的浏览器不能碰。
// 关之前先记录全机 chrome.exe 进程数与 PID 清单，关之后逐个核对没多也没少。
import { execFileSync } from "node:child_process";
import { browserWs, sleep, PORT } from "./_lib.mjs";

const before = execFileSync("powershell", ["-NoProfile", "-Command",
  "Get-Process chrome -ErrorAction SilentlyContinue | Select-Object -ExpandProperty Id"], { encoding: "utf8" })
  .split(/\r?\n/).map((s) => s.trim()).filter(Boolean).map(Number).sort((a, b) => a - b);

const owns = before.includes(95924);
console.log(`[close] chrome.exe before = ${before.length} procs; PID 95924 present = ${owns}`);
if (!owns) { console.error("[close] REFUSING: PID 95924 is not running — not touching anything"); process.exit(1); }

const bws = browserWs(PORT);
await bws.ready;
const v = await fetch(`http://127.0.0.1:${PORT}/json/version`).then((r) => r.json()).catch(() => null);
console.log(`[close] target browser = ${v?.Browser} @ ${bws._url}`);
console.log(`[close] target UA      = ${v?.["User-Agent"]}`);
// 判据要看 **User-Agent**：`/json/version` 的 Browser 字段无头实例也报 "Chrome/154..."，
// 只有 UA 里才带 HeadlessChrome（第一次跑就是在这上面拒了 —— 闸门宁可误拒不可误杀）。
if (!/HeadlessChrome/.test(v?.["User-Agent"] ?? "")) {
  console.error("[close] REFUSING: :9499 UA is not HeadlessChrome — refusing to touch it");
  process.exit(1);
}
// 先关掉所有 page target（Browser.close 会带走整棵树，但先把 tab 关干净更保险）
for (const t of (await bws.send("Target.getTargets").catch(() => ({ targetInfos: [] }))).targetInfos ?? []) {
  if (t.type === "page") await bws.send("Target.closeTarget", { targetId: t.targetId }).catch(() => {});
}
await bws.send("Browser.close").catch((e) => console.error("[close] Browser.close:", String(e).slice(0, 120)));
bws.close();
await sleep(2500);

const after = execFileSync("powershell", ["-NoProfile", "-Command",
  "Get-Process chrome -ErrorAction SilentlyContinue | Select-Object -ExpandProperty Id"], { encoding: "utf8" })
  .split(/\r?\n/).map((s) => s.trim()).filter(Boolean).map(Number).sort((a, b) => a - b);
const killed = before.filter((p) => !after.includes(p));
const added = after.filter((p) => !before.includes(p));
console.log(`[close] chrome.exe after  = ${after.length} procs`);
console.log(`[close] gone = [${killed.join(",")}]   unexpectedly new = [${added.join(",")}]`);
console.log(`[close] 95924 gone = ${!after.includes(95924)}`);
try {
  const r = await fetch(`http://127.0.0.1:${PORT}/json/version`, { signal: AbortSignal.timeout(2000) });
  console.log(`[close] port ${PORT} still answering = ${r.ok} (expected false)`);
} catch { console.log(`[close] port ${PORT} released = true`); }
process.exit(after.includes(95924) ? 1 : 0);
