// P10-R4: BGM 无缝 loop + SFX 回归场景 离线渲染取证（复用 R3 的 harness，只换输出目录）
// 用法: node docs/shots/p10-r4/render-bgm.mjs [--tag=r4] [--only=loop,volley10,mixedBurst,bgmUnderFire] [--tries=3]
// 前置: dev server http://localhost:5173/ 已运行（R3 的 harness 页 /cdn/p10-r3/harness.html）
// 产物: docs/shots/p10-r4/<tag>-<name>.wav + <tag>-render-analysis.md
import { writeFileSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { launchHeadlessChrome, openPage, pollPage } from "./cdp-lite.mjs";

const here = dirname(fileURLToPath(import.meta.url));
const URL = "http://localhost:5173/cdn/p10-r3/harness.html";
const args = process.argv.slice(2);
const opt = (k, d) => (args.find((a) => a.startsWith(`--${k}=`)) ?? `--${k}=${d}`).split("=")[1];
const tag = opt("tag", "r4");
const only = opt("only", "").split(",").filter(Boolean);   // 空数组 = 不指定 = 渲全套
const light = only.includes("light");
const TRIES = parseInt(opt("tries", "3"), 10);

async function attempt(basePort) {
  const chrome = await launchHeadlessChrome({ port: basePort });
  let cdp;
  try {
    cdp = await openPage(chrome.port, URL);
    await pollPage(cdp, "!!window.__p10r3?.ready", (v) => v === true, { timeoutMs: 60000, intervalMs: 500 });

    const rows = [];
    const todo = only.filter((n) => n !== "light").length
      ? only.filter((n) => n !== "light")
      : ["loop", ...(await cdp.evaluate("window.__p10r3.scenarios"))];
    for (const name of todo) {
      const t0 = Date.now();
      const r = name === "loop"
        ? await cdp.evaluate(`window.__p10r3.renderLoop(${light})`)
        : await cdp.evaluate(`window.__p10r3.renderScenario(${JSON.stringify(name)})`);
      if (r?.error) throw new Error(r.error);
      const base = name === "loop" ? "bgmOnly" : name;
      if (r.wav) writeFileSync(join(here, `${tag}-${base}.wav`), Buffer.from(r.wav, "base64"));
      rows.push({ name: base, ...r.stats });
      console.log(base, JSON.stringify(r.stats), `(${((Date.now() - t0) / 1000).toFixed(1)}s)`);
    }

    const md = [
      `# P10-R4 离线渲染取证（OfflineAudioContext，真实 audio.js 混音路径，tag=${tag}）`,
      "",
      `渲染时间：${new Date().toISOString()}  |  44.1kHz 立体声 16-bit WAV`,
      "",
      "| 场景 | 时长 s | 峰值 dBFS | L 峰值 | R 峰值 | RMS dBFS | Crest dB | L/R corr | L-R 差能量 dB | 削波样本 |",
      "|---|---|---|---|---|---|---|---|---|---|",
      ...rows.map((r) => `| ${r.name} | ${r.durS} | ${r.peakDb} | ${r.peakL} | ${r.peakR} | ${r.rmsDb} | ${r.crestDb} | ${r.lrCorr ?? "-"} | ${r.lrDiffDb} | ${r.clipSamples} |`),
      "",
    ];
    const loop = rows.find((r) => r.name === "bgmOnly");
    if (loop) {
      md.push(
        "## loop 接缝证据（fold 后 wav）",
        "",
        `- 接缝处样本跳变 max(L,R) |x[0]-x[N-1]| = **${loop.seamJump}**，全文件平均相邻样本差 ${loop.meanSampleDelta}，比值 **${loop.seamVsMean}×**`,
        `- 首 1s × 尾 1s 波形相关：L **${loop.corrFirstLast1s}** / R **${loop.corrFirstLast1sR}**`,
        `- L/R 峰值 ${loop.peakL} / ${loop.peakR} dBFS、L/R corr **${loop.lrCorr}**`,
        `- 渲染耗时 ${loop.msRender}ms，fold ${loop.msFold}ms（**同机多 agent，仅作记录，不作性能结论**）`,
        "",
      );
    }
    writeFileSync(join(here, `${tag}-render-analysis.md`), md.join("\n"));
    console.log("wrote", join(here, `${tag}-render-analysis.md`));
  } finally {
    cdp?.close();
    chrome.cleanup();
  }
}

async function main() {
  const ok = await fetch("http://localhost:5173/").then((r) => r.ok).catch(() => false);
  if (!ok) throw new Error("dev server 5173 未运行");
  // 同机并行 120+ chrome，headless 偶尔起不来或 renderer 被饿死 —— 重试几次
  for (let i = 1; i <= TRIES; i++) {
    try {
      await attempt(9364 + i * 2);
      return;
    } catch (e) {
      console.error(`[attempt ${i}/${TRIES}] FAIL: ${e.message}`);
      if (i === TRIES) throw e;
      await new Promise((r) => setTimeout(r, 5000));
    }
  }
}

main().catch((e) => { console.error("FAIL:", e.message); process.exit(1); });
