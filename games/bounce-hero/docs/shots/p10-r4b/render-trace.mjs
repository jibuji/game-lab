// render-bgm.mjs 的**逐行追踪版**：除了往 trace.txt 同步写日志，
// 渲染逻辑（harness URL、CDP、evaluate 表达式、统计口径、md 模板）与 render-bgm.mjs 完全一致。
// 目的：查清「为什么 0 行退出」。不改 render-bgm.mjs 本身。
import { writeFileSync, appendFileSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { launchHeadlessChrome, openPage, pollPage } from "./cdp-lite.mjs";

const here = dirname(fileURLToPath(import.meta.url));
const URL = "http://localhost:5173/cdn/p10-r3/harness.html";
const args = process.argv.slice(2);
const tag = (args.find((a) => a.startsWith("--tag=")) ?? "--tag=r4").split("=")[1] || "r4";
const only = (args.find((a) => a.startsWith("--only=")) ?? "").split("=")[1]?.split(",");
// 同机多 agent 并发跑 headless chrome，调试端口会互相抢占；本轮固定用自己的端口。
const PORT = parseInt((args.find((a) => a.startsWith("--port=")) ?? "--port=9411").split("=")[1], 10);

const TRACE = join(here, `${tag}-trace.txt`);
writeFileSync(TRACE, "", "utf-8");
const P = (...a) => appendFileSync(TRACE, a.join(" ") + "\n", "utf-8");
const t0 = Date.now();
const T = () => ((Date.now() - t0) / 1000).toFixed(1) + "s";
P("argv =", JSON.stringify(process.argv));
P("args =", JSON.stringify(args), "| tag =", JSON.stringify(tag), "| only =", JSON.stringify(only), T());

async function main() {
  const ok = await fetch("http://localhost:5173/").then((r) => r.ok).catch(() => false);
  if (!ok) throw new Error("dev server 5173 未运行");
  P("dev server ok", T());

  const chrome = await launchHeadlessChrome({ port: PORT });
  P("chrome up", chrome.port, T());
  let cdp;
  try {
    cdp = await openPage(chrome.port, URL);
    P("page opened", T());
    await pollPage(cdp, "!!window.__p10r3?.ready", (v) => v === true, { timeoutMs: 30000 });
    P("ready", T());

    const rows = [];
    const light = only?.includes("light");
    const scen = await cdp.evaluate("window.__p10r3.scenarios");
    P("scenarios =", JSON.stringify(scen), T());
    const todo = only?.filter((n) => n !== "light") ?? ["loop", ...(await cdp.evaluate("window.__p10r3.scenarios"))];
    P("light =", JSON.stringify(light), "| todo =", JSON.stringify(todo), T());
    for (const name of todo) {
      P("-> render", name, "start", T());
      const r = name === "loop"
        ? await cdp.evaluate(`window.__p10r3.renderLoop(${light})`)
        : await cdp.evaluate(`window.__p10r3.renderScenario(${JSON.stringify(name)})`);
      P("<- render", name, "returned", JSON.stringify(Object.keys(r ?? {})), T());
      if (r?.error) throw new Error(r.error);
      const base = name === "loop" ? "bgmOnly" : name;
      if (r.wav) writeFileSync(join(here, `${tag}-${base}.wav`), Buffer.from(r.wav, "base64"));
      rows.push({ name: base, ...r.stats });
      console.log(base, JSON.stringify(r.stats), `(${((Date.now() - t0) / 1000).toFixed(1)}s)`);
      P("   saved", base, T());
    }

    const md = [
      `# P10-R4B 离线渲染取证（OfflineAudioContext，真实 audio.js 混音路径，tag=${tag}）`,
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
        `- 渲染耗时 ${loop.msRender}ms，fold ${loop.msFold}ms`,
        "",
      );
    }
    writeFileSync(join(here, `${tag}-render-analysis.md`), md.join("\n"));
    console.log("\nwrote", join(here, `${tag}-render-analysis.md`));
    P("md written, rows =", rows.length, T());
  } catch (e) {
    P("THROWN:", e && e.message, T());
    throw e;
  } finally {
    cdp?.close();
    chrome.cleanup();
    P("cleanup done", T());
  }
}

main().catch((e) => { console.error("FAIL:", e.message); process.exit(1); });