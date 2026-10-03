// P10-R3: BGM 无缝 loop + SFX 回归场景 离线渲染取证
// 用法: node docs/shots/p10-r3/render-bgm.mjs [--only=loop,volley10,mixedBurst,bgmUnderFire]
// 前置: dev server http://localhost:5173/（harness 页 + /src/audio.js 由 vite 提供）
// 产物: docs/shots/p10-r3/<name>.wav + render-analysis.md
import { writeFileSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { launchHeadlessChrome, openPage, pollPage } from "./cdp-lite.mjs";

const here = dirname(fileURLToPath(import.meta.url));
const URL = "http://localhost:5173/cdn/p10-r3/harness.html";
const only = (process.argv.find((a) => a.startsWith("--only=")) ?? "").split("=")[1]?.split(",");

async function main() {
  const ok = await fetch("http://localhost:5173/").then((r) => r.ok).catch(() => false);
  if (!ok) throw new Error("dev server 5173 未运行（cd local && npx vite --port 5173）");

  const chrome = await launchHeadlessChrome({ port: 9354 });
  let cdp;
  try {
    cdp = await openPage(chrome.port, URL);
    await pollPage(cdp, "!!window.__p10r3?.ready", (v) => v === true, { timeoutMs: 20000 });

    const rows = [];
    const light = only?.includes("light");
    const todo = only?.filter((n) => n !== "light") ?? ["loop", ...await cdp.evaluate("window.__p10r3.scenarios")];
    for (const name of todo) {
      const t0 = Date.now();
      const r = name === "loop"
        ? await cdp.evaluate(`window.__p10r3.renderLoop(${light})`)
        : await cdp.evaluate(`window.__p10r3.renderScenario(${JSON.stringify(name)})`);
      if (r?.error) throw new Error(r.error);
      if (r.wav) writeFileSync(join(here, `${name === "loop" ? "bgmOnly" : name}.wav`), Buffer.from(r.wav, "base64"));
      rows.push({ name, ...r.stats });
      console.log(name, JSON.stringify(r.stats), `(${((Date.now() - t0) / 1000).toFixed(1)}s)`);
    }

    const md = [
      "# P10-R3 离线渲染取证（OfflineAudioContext，真实 audio.js 混音路径）",
      "",
      `渲染时间：${new Date().toISOString()}  |  44.1kHz 立体声 16-bit WAV，与本目录同名 wav 一一对应`,
      "",
      "- **loop / bgmOnly.wav**：120 BPM × 16 小节 = 32.000s + 3.5s 尾巴渲染后 fold 成无缝循环（level=1 参考响度）",
      "- **bgmUnderFire**：BGM 以 in-game 电平 0.75 与 SFX 混战 + major 击杀（验证 duck 与层次保留）",
      "- **volley10 / mixedBurst**：SFX 回归场景，与 R1/R2 表对照（SFX 路径未动，数值应基本一致）",
      "",
      "| 场景 | 时长 s | 峰值 dBFS | L 峰值 | R 峰值 | RMS dBFS | Crest dB | L/R corr | L-R 差能量 dB | 削波样本 |",
      "|---|---|---|---|---|---|---|---|---|---|",
      ...rows.map((r) => `| ${r.name} | ${r.durS} | ${r.peakDb} | ${r.peakL} | ${r.peakR} | ${r.rmsDb} | ${r.crestDb} | ${r.lrCorr ?? "-"} | ${r.lrDiffDb} | ${r.clipSamples} |`),
      "",
    ];
    const loop = rows.find((r) => r.name === "loop");
    if (loop) {
      md.push(
        "## loop 接缝证据（fold 后 bgmOnly.wav）",
        "",
        `- 接缝处样本跳变 |x[0]-x[N-1]| = **${loop.seamJump}**，全文件平均相邻样本差 ${loop.meanSampleDelta}，比值 **${loop.seamVsMean}×**（≈1 = 接缝与普通样本过渡无异）`,
        `- 首 1s × 尾 1s 波形相关：L **${loop.corrFirstLast1s}** / R **${loop.corrFirstLast1sR}**（R2 是 -0.080 / -0.075）`,
        `- L/R 峰值不等（${loop.peakL} / ${loop.peakR} dBFS）、L-R 差能量 ${loop.lrDiffDb} dB、L/R corr **${loop.lrCorr}**（R2 = 0.9623）→ 真立体声`,
        `- 渲染耗时 ${loop.msRender}ms（R2 引擎无 DynamicsCompressor，节点数增加 <40）`,
        "",
      );
    }
    writeFileSync(join(here, "render-analysis.md"), md.join("\n"));
    console.log("\nwrote", join(here, "render-analysis.md"));
  } finally {
    cdp?.close();
    chrome.cleanup();
  }
}

main().catch((e) => { console.error("FAIL:", e.message); process.exit(1); });
