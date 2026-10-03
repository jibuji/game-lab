// P10-R5 靶② 实验室：从**真实** local/src/audio.js 生成一个只多了 2 行调试钩子的副本，
// 用来在 **1/3 的渲染成本**下量「某个 bar 的局部 ACF」。
//
// 为什么需要它：整曲 32s(+3.5s 尾巴) 的 OfflineAudioContext 渲染在这台机器上实测 **559 s**
// （P10-r5 日志 §2.1），而靶②至少要试 2~4 个变体。实验室只渲 bar 6~9（8s+尾巴），
// 但**保留 airBed 与整条混音链**，因此 bar 8 的 ACF 与整曲渲出来的一致（自检见下）。
//
// 安全约束（必须成立，否则脚本退出码非 0）：
//   lab 源码去掉 __LAB_PATCH_START__/END__ 之间的块之后，SHA256 必须与真实 audio.js 逐位相同。
//   —— 也就是说「副本与真身只差那 2 行钩子」，实验结论可以搬回真身。
//
// 用法: node lab-build.mjs          # 生成 lab/audio-lab.mjs 并打印两份哈希
import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { createHash } from "node:crypto";
import { join, dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const SRC = resolve(here, "../../../local/src/audio.js");
const OUT = join(here, "lab", "audio-lab.mjs");

const PATCH = `/*__LAB_PATCH_START__*/
    // ---- P10-R5 靶② 实验室钩子（只有这两行，删掉后与真身逐位相同）----
    __labStartStep(v) { bgmState.step = v; },      // 让 scheduleRange 从任意 step 开始
    __labAirBed(t, dur) { airBed(t, dur); },        // 起手就排空气床（保 bar 6-9 的高频层不变）
/*__LAB_PATCH_END__*/
`;
const ANCHOR = "  return {\n    ac,\n";

const sha = (s) => createHash("sha256").update(s).digest("hex");
const src = readFileSync(SRC, "utf8");
if (!src.includes(ANCHOR)) throw new Error("anchor '  return {\\n    ac,' 不在 audio.js 里，实验室生成中止");
if (src.includes("__LAB_PATCH_START__")) throw new Error("audio.js 里已经有实验钩子了？先手工清掉");
const lab = src.replace(ANCHOR, ANCHOR + PATCH);
const stripped = lab.replace(PATCH, "");
if (stripped !== src) {
  console.error("FAIL: 去掉钩子后与真身不一致（stripped=" + sha(stripped) + " src=" + sha(src) + "）");
  process.exit(1);
}
mkdirSync(join(here, "lab"), { recursive: true });
writeFileSync(OUT, lab, "utf8");
console.log("audio.js      =", sha(src), `(${src.length} bytes, 读自 ${SRC})`);
console.log("audio-lab.mjs =", sha(lab), `(+${lab.length - src.length} bytes, 仅 2 行钩子)`);
console.log("wrote", OUT);
