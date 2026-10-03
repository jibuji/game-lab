// P10-R5 离线渲染器（基于 docs/shots/p10-r4b/render-trace.mjs 改写）
//
// 与 r4b 版的三点差异（都是本轮必须修的）：
//  1) `todo` 为空时**直接抛错退出**（exitCode=1）。r4b/render-bgm.mjs 的
//     `only?.filter(...) ?? [默认]` 在不带 --only 时得到 []（空数组不是 nullish，
//     ?? 不生效）→ 一个场景都不渲、exitCode=0、只写一张空表 md。静默产出空结果。
//  2) 支持 `--repeat=N`（同一场景连渲 N 次，落在 <tag>-<name>-r<k>.wav），
//     用来量「同码同场景的渲染噪声地板」——靶③的验收需要它。
//  3) 渲染**前后各校验一次** local/src/audio.js 的 SHA256，���进 trace 与 md。
//     如果两次不一致，退出码非 0：本轮产物不能证明是哪一版源码渲的。
//
// 用法：
//   node render-r5.mjs --tag=base --only=loop,volley10 --port=9415
//   node render-r5.mjs --tag=sfx6 --only=volley10 --repeat=6 --port=9415
import { writeFileSync, appendFileSync, readFileSync } from "node:fs";
import { createHash } from "node:crypto";
import { join, dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { launchHeadlessChrome, openPage, pollPage } from "./cdp-lite.mjs";

const here = dirname(fileURLToPath(import.meta.url));
const URL = "http://localhost:5173/cdn/p10-r3/harness.html";
const SRC = resolve(here, "../../../local/src/audio.js");

const args = process.argv.slice(2);
const opt = (k, d) => (args.find((a) => a.startsWith(`--${k}=`)) ?? `--${k}=${d}`).split("=").slice(1).join("=");
const tag = opt("tag", "r5");
const only = opt("only", "").split(",").map((s) => s.trim()).filter(Boolean);
const repeat = Math.max(1, parseInt(opt("repeat", "1"), 10) || 1);
const PORT = parseInt(opt("port", "9415"), 10);

const TRACE = join(here, `${tag}-trace.txt`);
writeFileSync(TRACE, "", "utf-8");
const P = (...a) => appendFileSync(TRACE, a.join(" ") + "\n", "utf-8");
const t0 = Date.now();
const T = () => ((Date.now() - t0) / 1000).toFixed(1) + "s";
const sha = (p) => createHash("sha256").update(readFileSync(p)).digest("hex");
const srcHash = () => sha(SRC);

P("argv =", JSON.stringify(process.argv));
P(`tag=${tag} only=${JSON.stringify(only)} repeat=${repeat} port=${PORT}`, T());
P("audio.js BEFORE =", srcHash(), T());

async function main() {
  const ok = await fetch("http://localhost:5173/").then((r) => r.ok).catch(() => false);
  if (!ok) throw new Error("dev server 5173 未运行（不要重复起、不要换端口）");
  P("dev server ok", T());

  // --only 为空 → 默认渲 loop + 全部场景；显式给了就照给的来，但一个都没有就是用法错误
  let todo = only.length ? only : ["loop"];
  const chrome = await launchHeadlessChrome({ port: PORT });
  P("chrome up pid=" + chrome.proc.pid + " port=" + chrome.port, T());
  let cdp;
  try {
    cdp = await openPage(chrome.port, URL);
    P("page opened", T());
    await pollPage(cdp, "!!window.__p10r3?.ready", (v) => v === true, { timeoutMs: 30000 });
    const scen = await cdp.evaluate("window.__p10r3.scenarios");
    P("scenarios =", JSON.stringify(scen), T());
    if (!only.length) todo = ["loop", ...scen];
    if (!todo.length) throw new Error("todo 为空：--only 给了非法场景名（合法值 = " + JSON.stringify(scen) + " , loop）");
    for (const n of todo) {
      if (n !== "loop" && !scen.includes(n)) throw new Error(`未知场景 ${n}；合法值 = ${JSON.stringify(scen)}, loop`);
    }
    P("todo =", JSON.stringify(todo), T());

    const rows = [];
    for (const name of todo) {
      for (let k = 0; k < repeat; k++) {
        const suffix = repeat > 1 ? `-r${k + 1}` : "";
        P("-> render", name + suffix, "start", T());
        const r = name === "loop"
          ? await cdp.evaluate("window.__p10r3.renderLoop(false)")
          : await cdp.evaluate(`window.__p10r3.renderScenario(${JSON.stringify(name)})`);
        P("<- render", name + suffix, "returned", JSON.stringify(Object.keys(r ?? {})), T());
        if (r?.error) throw new Error(r.error);
        const base = (name === "loop" ? "bgmOnly" : name) + suffix;
        if (r.wav) writeFileSync(join(here, `${tag}-${base}.wav`), Buffer.from(r.wav, "base64"));
        rows.push({ name: base, ...r.stats });
        console.log(base, JSON.stringify(r.stats), `(${((Date.now() - t0) / 1000).toFixed(1)}s)`);
        P("   saved", base, T());
      }
    }

    const h2 = srcHash();
    P("audio.js AFTER  =", h2, T());
    const md = [
      `# P10-R5 离线渲染取证（OfflineAudioContext，真实 audio.js 混音路径，tag=${tag}）`,
      "",
      `渲染时间：${new Date().toISOString()}  |  44.1kHz 立体声 16-bit WAV`,
      "",
      `- \`local/src/audio.js\` SHA256 = \`${h2}\``,
      `- 场景：${JSON.stringify(todo)}（repeat=${repeat}）`,
      "",
      "| 场景 | 时长 s | 峰值 dBFS | L 峰值 | R 峰值 | RMS dBFS | Crest dB | L/R corr | L-R 差能量 dB | 削波样本 |",
      "|---|---|---|---|---|---|---|---|---|---|",
      ...rows.map((r) => `| ${r.name} | ${r.durS} | ${r.peakDb} | ${r.peakL} | ${r.peakR} | ${r.rmsDb} | ${r.crestDb} | ${r.lrCorr ?? "-"} | ${r.lrDiffDb} | ${r.clipSamples} |`),
      "",
    ];
    const loop = rows.find((r) => r.name === "bgmOnly" || r.name.startsWith("bgmOnly-"));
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
    console.log("wrote", join(here, `${tag}-render-analysis.md`));
    writeFileSync(join(here, `${tag}-srchash.txt`), h2 + "\n");
    P("done, rows =", rows.length, T());
  } finally {
    cdp?.close();
    chrome.cleanup();
    P("cleanup done (chrome pid " + chrome.proc.pid + ")", T());
  }
}

const H1 = srcHash();
main()
  .then(() => {
    const H2 = srcHash();
    if (H1 !== H2) {
      console.error(`FAIL: 渲染期间 local/src/audio.js 被改动 (${H1} -> ${H2})，本轮产物不能作为证据`);
      process.exit(2);
    }
    console.log(`audio.js hash stable: ${H2}`);
  })
  .catch((e) => { console.error("FAIL:", e && e.message); process.exit(1); });
