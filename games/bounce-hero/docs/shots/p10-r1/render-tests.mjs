// P10-R1: OfflineAudioContext 渲染取证
// 用法: node docs/shots/p10-r1/render-tests.mjs [--only scenario1,scenario2]
// 前置: dev server http://localhost:5173/ 在跑（harness 页 + /src/audio.js 由 vite 提供）
// 产物: docs/shots/p10-r1/<scenario>.wav + render-analysis.md
import { writeFileSync, existsSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { launchHeadlessChrome, openPage, pollPage } from "./cdp-lite.mjs";

const here = dirname(fileURLToPath(import.meta.url));
const outDir = here;
const URL = "http://localhost:5173/cdn/p10-r1/harness.html";
const only = (process.argv.find((a) => a.startsWith("--only=")) ?? "").split("=")[1]?.split(",");

async function main() {
  const ok = await fetch("http://localhost:5173/").then((r) => r.ok).catch(() => false);
  if (!ok) throw new Error("dev server 5173 未运行（cd local && npx vite --port 5173）");

  const chrome = await launchHeadlessChrome({ port: 9333 });
  let cdp;
  try {
    cdp = await openPage(chrome.port, URL);
    await pollPage(cdp, "!!window.__p10", (v) => v === true, { timeoutMs: 15000 });
    const names = await cdp.evaluate("window.__p10.scenarios");
    const todo = only ? names.filter((n) => only.includes(n)) : names;
    console.log("scenarios:", todo.join(", "));

    const rows = [];
    for (const name of todo) {
      const t0 = Date.now();
      const r = await cdp.evaluate(`window.__p10.render(${JSON.stringify(name)})`);
      if (r?.error) throw new Error(r.error);
      writeFileSync(join(outDir, `${name}.wav`), Buffer.from(r.wav, "base64"));
      rows.push({ name, ...r.stats });
      console.log(name, "peak", r.stats.peakDb, "rms", r.stats.rmsDb, "clip", r.stats.clipSamples, "transients", r.stats.transients, `(${Date.now() - t0}ms)`);
    }

    const md = [
      "# P10-R1 离线渲染取证（OfflineAudioContext，真实 audio.js 混音路径）",
      "",
      `渲染时间：${new Date().toISOString()}  |  采样率 44.1kHz 立体声 16-bit WAV，与本目录同名 wav 一一对应`,
      "",
      "| 场景 | 时长 s | 峰值 dBFS | L 峰值 | R 峰值 | RMS dBFS | Crest dB | 削波样本 | 可辨瞬态数 |",
      "|---|---|---|---|---|---|---|---|---|",
      ...rows.map((r) => `| ${r.name} | ${r.durS} | ${r.peakDb} | ${r.peakL} | ${r.peakR} | ${r.rmsDb} | ${r.crestDb} | ${r.clipSamples} | ${r.transients} |`),
      "",
      "## 50ms RMS 剖面（dB，密度/duck/层次证据）",
      "",
      ...rows.map((r) => `- **${r.name}**：\`${r.rmsProfileDb.join(" ")}\``),
      "",
    ].join("\n");
    writeFileSync(join(outDir, "render-analysis.md"), md);
    console.log("\nwrote", join(outDir, "render-analysis.md"));
  } finally {
    cdp?.close();
    chrome.cleanup();
  }
}

main().catch((e) => { console.error("FAIL:", e.message); process.exit(1); });
