// P10-R5 靶② 变体生成器：在**不碰** local/src/audio.js 的前提下，造出若干个
// 「audio.js 快照 + 一处已声明的补丁 + 2 行实验室钩子」的副本，供 acf-lab.mjs 并行渲染。
//
// 为什么要有这个：靶②要试 2~4 个变体，每个变体整曲渲染 559 s；变体之间又必须
// 各自绑定一份可校验的源码。这里每个变体落一个文件 + 打印 SHA256，
// 渲染器再逐个校验「去掉钩子后 == 生成时的 audio.js 快照」，保证不会拿错源码渲。
//
// 每个补丁都必须给出**唯一锚点**，出现次数不等于 1 直接退出。
//
// 用法: node lab-variant.mjs <name> <patchKey> [<patchKey> ...]
import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { createHash } from "node:crypto";
import { join, dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const SRC = resolve(here, "../../../local/src/audio.js");
const LABDIR = join(here, "lab");
const sha = (s) => createHash("sha256").update(s).digest("hex");

// ---- 靶② 的候选补丁（全部作用在 bar 8 = breakdown 第二小节）----------------
// 变量选择见 P10-r5 日志 §4：**改「1 秒心跳密度」，不碰 riser**。
const PATCHES = {
  none: [],                       // 基线：当前源码原样（只加 2 行钩子）
  // A) breakdown 的军鼓（step 4/12）跟 plan[0]=0.22 一起塌，比 kick 低 23 dB。
  //    给它一个固定电平下限（和 kick 的 max(plan[0],0.80) 同一手法），bar 8 变成
  //    kick-snare-kick-snare = 结构上 1 s 周期。
  snare: [
    [`        if (s === 4 || s === 12) snare(tj(2, 0.5), G.snare * plan[0] * dynT * gSnare * 0.55, step);`,
     `        if (s === 4 || s === 12) snare(tj(2, 0.5), G.snare * (bar === 8 ? Math.max(plan[0], 0.62) : plan[0]) * dynT * gSnare * 0.55, step);`],
  ],
  // B) 更强一点的军鼓下限（0.62 -> 0.80，与 kick 同一个数）
  snare80: [
    [`        if (s === 4 || s === 12) snare(tj(2, 0.5), G.snare * plan[0] * dynT * gSnare * 0.55, step);`,
     `        if (s === 4 || s === 12) snare(tj(2, 0.5), G.snare * (bar === 8 ? Math.max(plan[0], 0.80) : plan[0]) * dynT * gSnare * 0.55, step);`],
  ],
  // C) 8 分 tick 拉平（0.78/0.30 -> 0.78/0.52），让 8 分栅格本身更均匀
  tick: [
    [`      const tick = (s === 0 || s === 8) ? 0.78 : 0.30;`,
     `      const tick = (s === 0 || s === 8) ? 0.78 : 0.52;`],
  ],
  // D) riser 缩短：step 8 起扫 1.0 s -> step 12 起扫 0.5 s（**有听感风险，默认不做**）
  riser50: [
    [`    if (bar === 8 && s === 8) riser(t, STEP_T * 8, G.riser * dynT, bar);`,
     `    if (bar === 8 && s === 12) riser(t, STEP_T * 4, G.riser * dynT, bar);`],
  ],
  // ---- 以下三个是**纯诊断**变体：只为量化天花板，不是候选方案 ----
  // E) bar 8 完全不排 riser（量 riser 对 ACF 的贡献）
  noriser: [
    [`    if (bar === 8 && s === 8) riser(t, STEP_T * 8, G.riser * dynT, bar);`, ``],
  ],
  // F) 把 bar 8 后半小节的 kick 心跳抬到 2.2 倍（荒谬值，只为量「step 8 的瞬态变大能把 ACF 推多高」）
  kickbig: [
    [`      const kl = bar === 8 ? Math.max(plan[0], 0.80) : plan[0];`,
     `      const kl = bar === 8 ? Math.max(plan[0], 2.20) : plan[0];`],
  ],
  // G) 量化「要多大才够」：kick 心跳下限 1.20 / 1.60（仍是诊断值）
  kick12: [
    [`      const kl = bar === 8 ? Math.max(plan[0], 0.80) : plan[0];`,
     `      const kl = bar === 8 ? Math.max(plan[0], 1.20) : plan[0];`],
  ],
  kick16: [
    [`      const kl = bar === 8 ? Math.max(plan[0], 0.80) : plan[0];`,
     `      const kl = bar === 8 ? Math.max(plan[0], 1.60) : plan[0];`],
  ],
  // H) **候选方案**：在 bar 8 的后半小节（step 8）加一记低 tom/impact 落点。
  //    音乐上完全常规（build 的半拍落点），且 impact 带 300Hz-6kHz 噪声瞬态，
  //    同样的「响度」能给出的谱通量远大于纯低频 kick。
  tom1: [
    [`    if (bar === 8 && s === 8) riser(t, STEP_T * 8, G.riser * dynT, bar);`,
     `    if (bar === 8 && s === 8) riser(t, STEP_T * 8, G.riser * dynT, bar);\n    if (bar === 8 && s === 8) impact(t, G.impact * dynT, bar, 0);`],
  ],
  tom2: [
    [`    if (bar === 8 && s === 8) riser(t, STEP_T * 8, G.riser * dynT, bar);`,
     `    if (bar === 8 && s === 8) riser(t, STEP_T * 8, G.riser * dynT, bar);\n    if (bar === 8 && s === 8) impact(t, G.impact * 2.2 * dynT, bar, 0);`],
  ],
  tom4: [
    [`    if (bar === 8 && s === 8) riser(t, STEP_T * 8, G.riser * dynT, bar);`,
     `    if (bar === 8 && s === 8) riser(t, STEP_T * 8, G.riser * dynT, bar);\n    if (bar === 8 && s === 8) impact(t, G.impact * 4.0 * dynT, bar, 0);`],
  ],
  // I) **只**加重后半小节那一下（step 8），step 0 的心跳保持 0.80。
  //    动机：指标把「窗口右端 drop 的落点」配对到「step 8 的瞬态」，
  //    而 step 0 的心跳会漏进 bar 7 的观测窗 —— 只动 step 8 可���避开这个副作用。
  //    音乐上读作「build 的后半小节心跳加重」，比两下一起加重保守得多。
  kick12h: [
    [`      const kl = bar === 8 ? Math.max(plan[0], 0.80) : plan[0];`,
     `      const kl = bar === 8 ? Math.max(plan[0], s === 8 ? 1.20 : 0.80) : plan[0];`],
  ],
  kick16h: [
    [`      const kl = bar === 8 ? Math.max(plan[0], 0.80) : plan[0];`,
     `      const kl = bar === 8 ? Math.max(plan[0], s === 8 ? 1.60 : 0.80) : plan[0];`],
  ],
  kick20h: [
    [`      const kl = bar === 8 ? Math.max(plan[0], 0.80) : plan[0];`,
     `      const kl = bar === 8 ? Math.max(plan[0], s === 8 ? 2.00 : 0.80) : plan[0];`],
  ],
  // 已被采纳的那一档（最终写进 audio.js 的值）—— 锚点即当前源码里的那行
  kick18h: [
    [`      const kl = bar === 8 ? Math.max(plan[0], s === 8 ? 1.60 : 0.80) : plan[0];`,
     `      const kl = bar === 8 ? Math.max(plan[0], s === 8 ? 1.80 : 0.80) : plan[0];`],
  ],
};

const HOOK_ANCHOR = "  return {\n    ac,\n";
const HOOK = `/*__LAB_PATCH_START__*/
    // ---- P10-R5 靶② 实验室钩子（只有这两行，删掉后与变体源码逐位相同）----
    __labStartStep(v) { bgmState.step = v; },
    __labAirBed(t, dur) { airBed(t, dur); },
/*__LAB_PATCH_END__*/
`;

const [name, ...keys] = process.argv.slice(2);
if (!name || !keys.length) {
  console.error("usage: node lab-variant.mjs <name> <patchKey>...\nkeys: " + Object.keys(PATCHES).join(", "));
  process.exit(1);
}
let src = readFileSync(SRC, "utf8");
const applied = [];
for (const k of keys) {
  const p = PATCHES[k];
  if (!p) { console.error("未知补丁 " + k + "；可用: " + Object.keys(PATCHES).join(", ")); process.exit(1); }
  for (const [from, to] of p) {
    const n = src.split(from).length - 1;
    if (n !== 1) { console.error(`补丁 ${k} 的锚点出现 ${n} 次（应为 1）:\n${from}`); process.exit(1); }
    src = src.replace(from, to);
    if (src.includes("__LAB_PATCH_START__")) { console.error(`补丁 ${k} 破坏了钩子锚点`); process.exit(1); }
    applied.push(k);
  }
}
if (!src.includes(HOOK_ANCHOR)) { console.error("hook 锚点不在"); process.exit(1); }
const out = src.replace(HOOK_ANCHOR, HOOK_ANCHOR + HOOK);
mkdirSync(LABDIR, { recursive: true });
const file = join(LABDIR, `${name}.mjs`);
writeFileSync(file, out, "utf8");
// 落一份 manifest：这个变体是从哪一版 audio.js + 哪些补丁生成的
writeFileSync(join(LABDIR, `${name}.json`), JSON.stringify({
  variant: name, patches: applied, audio_js_sha256: sha(readFileSync(SRC, "utf8")),
  variant_no_hook_sha256: sha(src), variant_file_sha256: sha(out), file: `lab/${name}.mjs`,
}, null, 1), "utf8");
console.log(`variant ${name}  patches=[${applied.join(",")}]  audio.js=${sha(readFileSync(SRC, "utf8")).slice(0, 8)}  file=${sha(out).slice(0, 8)}`);
console.log("wrote", file);
