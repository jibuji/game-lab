#!/usr/bin/env node
// tools/capture.mjs —— 「弹射小英雄」场景截图取证工具（PNG 原尺寸，文件名带时间戳 + 场景标签）。
// 经 web-access CDP Proxy 驱动浏览器；游戏场景走 window.__bh 的真实输入路径，任意 URL 直接整页截图（盲评对用）。
//
// 前置：CDP proxy 必须已就绪（web-access skill）：
//   node "C:\Users\T14P\.agents\skills\web-access\scripts\check-deps.mjs" --browser chrome
//
// 用法（游戏场景序列）：
//   node tools/capture.mjs [--scenes start,aim,volley,hit,card,boss,gameover]
//                          [--out docs/shots/w0-test] [--url http://localhost:5173/] [--level 1] [--speed 4]
// 用法（任意 URL 截图，做盲评对）：
//   node tools/capture.mjs --url https://example.com --label ref-home [--wait 5000] [--out docs/shots/w0-test]
//
// 场景说明（每个场景都从 startLevel 全新开局，互不污染）：
//   start     开局静置
//   aim       瞄准最下排怪物（预览弹道可见，未发射）
//   volley    发射后的 volley 飞行中
//   hit       volley 中首次命中（combo>0 的瞬间）
//   card      技能卡三选一面板（forceWave(3) 后打完一 volley 进入第 4 波）
//   boss      BOSS 登场（forceWave(9) 后打完一 volley 生成第 10 波 BOSS）
//   gameover  死亡结算面板（setHp(0) 走真实 gameOver 流程）
// 输出：<out>/<YYYYMMDD-HHmmss>_<scene>.png + <out>/manifest.json
// 退出码：0 = 全部场景成功；1 = 基建/场景失败。
import { mkdirSync, writeFileSync, appendFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { openTab, closeTab, evalJson, waitFor, pollJson, sleep, screenshot, wake, PROXY } from "./lib/cdp.mjs";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const SCENES = ["start", "aim", "volley", "hit", "card", "boss", "gameover"];

function parseArgs(argv) {
  const o = { url: "http://localhost:5173/", out: "docs/shots/w0-test", level: 1, speed: 4, scenes: null, label: null, wait: 5000 };
  for (let i = 2; i < argv.length; i++) {
    const a = argv[i], next = () => argv[++i];
    if (a === "--url") o.url = next();
    else if (a === "--out") o.out = next();
    else if (a === "--level") o.level = +next();
    else if (a === "--speed") o.speed = +next();
    else if (a === "--scenes") o.scenes = next().split(",").map((x) => x.trim()).filter(Boolean);
    else if (a === "--label") o.label = next();
    else if (a === "--wait") o.wait = +next();
    else if (a === "--help" || a === "-h") { console.log("see header of tools/capture.mjs"); process.exit(0); }
    else throw new Error("unknown arg: " + a);
  }
  if (o.scenes == null) o.scenes = o.label ? [] : [...SCENES];
  for (const s of o.scenes) if (!SCENES.includes(s)) throw new Error(`unknown scene: ${s} (allowed: ${SCENES.join(",")})`);
  return o;
}
function stamp(d = new Date()) {
  const p = (n) => String(n).padStart(2, "0");
  return `${d.getFullYear()}${p(d.getMonth() + 1)}${p(d.getDate())}-${p(d.getHours())}${p(d.getMinutes())}${p(d.getSeconds())}`;
}

// 页面内一步：瞄最下排怪物并发射（走 __bh 的真实输入路径）
async function aimAndFire(t) {
  const target = await evalJson(t, "__bh.target()");
  if (!target) throw new Error("no monster to aim at");
  const aim = await evalJson(t, `__bh.aimTo({x:${target.x},z:${target.z}})`);
  const fire = await evalJson(t, "__bh.fire()");
  if (!fire?.ok) throw new Error(`fire failed: ${JSON.stringify(fire)}`);
  return { target, aim, fire };
}
async function freshRun(t, level, speed) {
  await evalJson(t, `__bh.startLevel(${level})`);
  await evalJson(t, `__bh.setSpeed(${speed})`);
  await sleep(700);
}

const waitPhase = (t, phases, timeoutMs = 45000) =>
  pollJson(t, "__bh.state().phase", (v) => phases.includes(v), { timeoutMs, intervalMs: 120, what: `phase in ${phases}` });

async function runScene(scene, t, opt) {
  const note = {};
  switch (scene) {
    case "start": {
      await freshRun(t, opt.level, 1);
      await sleep(900);
      break;
    }
    case "aim": {
      await freshRun(t, opt.level, 1);
      const target = await evalJson(t, "__bh.target()");
      if (!target) throw new Error("no monster to aim at");
      note.target = target;
      note.aim = await evalJson(t, `__bh.aimTo({x:${target.x},z:${target.z}})`);
      await sleep(800); // 预览弹道虚线已铺开、枪管已转到位
      break;
    }
    case "volley": {
      await freshRun(t, opt.level, 1);
      note.fire = await aimAndFire(t);
      await pollJson(t, "__bh.state().flyingBalls", (v) => v > 0, { timeoutMs: 5000, intervalMs: 80, what: "flyingBalls>0" });
      await sleep(220);
      break;
    }
    case "hit": {
      await freshRun(t, opt.level, 1);
      note.fire = await aimAndFire(t);
      note.hitState = await pollJson(t, "({combo:__bh.state().combo, dmg:__bh.state().dmg})", (v) => v && (v.combo > 0 || v.dmg > 0), { timeoutMs: 10000, intervalMs: 60, what: "first hit" });
      break; // 命中瞬间立刻截
    }
    case "card": {
      await freshRun(t, opt.level, opt.speed);
      await evalJson(t, "__bh.forceWave(3)"); // cardEvery=3：打完这 volley 进第 4 波 -> 出三选一
      note.fire = await aimAndFire(t);
      await waitPhase(t, ["cards"], 60000);
      await sleep(800); // 卡片弹出动画
      note.cards = (await evalJson(t, "__bh.state()")).cards;
      break;
    }
    case "boss": {
      await freshRun(t, opt.level, opt.speed);
      let boss = null;
      for (let attempt = 1; attempt <= 4 && !boss; attempt++) {
        await evalJson(t, "__bh.forceWave(9)"); // bossEvery=10：打完这 volley 进第 10 波 -> 生成 BOSS
        const s0 = await evalJson(t, "__bh.state()");
        if (s0.boss) { boss = s0.boss; break; }
        await aimAndFire(t).catch(() => {});
        await waitPhase(t, ["aim", "cards", "over", "win"], 60000).catch(() => {});
        let s = await evalJson(t, "__bh.state()");
        if (s.phase === "cards") { await evalJson(t, "__bh.demoStep()"); await sleep(300); s = await evalJson(t, "__bh.state()"); }
        boss = s.boss;
        note.attempt = attempt;
      }
      if (!boss) throw new Error("boss did not spawn in 4 attempts");
      note.boss = boss;
      await evalJson(t, "__bh.setSpeed(1)");
      await sleep(1600); // BOSS 落地动画 + 登场特效
      break;
    }
    case "gameover": {
      await freshRun(t, opt.level, opt.speed);
      await evalJson(t, "__bh.setHp(0)");
      await aimAndFire(t);
      // 全程把 hp 压在 0（真实 gameOver 判定在 nextRound：S.hp<=0 -> gameOver），挡住补血怪/破纪录回血
      await pollJson(t, "(__bh.setHp(0), __bh.state().phase)", (v) => v === "over", { timeoutMs: 60000, intervalMs: 100, what: "phase=over" });
      await evalJson(t, "__bh.setSpeed(1)");
      await sleep(900); // 结算面板动画
      break;
    }
  }
  return note;
}

async function main() {
  const opt = parseArgs(process.argv);
  const outDir = resolve(ROOT, opt.out);
  mkdirSync(outDir, { recursive: true });
  console.log(`[capture] proxy=${PROXY} url=${opt.url} out=${outDir} scenes=${opt.scenes.join(",") || "(page mode)"} label=${opt.label ?? "-"}`);

  let t;
  try {
    t = await openTab(opt.url);
    await wake(t); // 必须：隐藏 tab 里 rAF 暂停，游戏循环不会跑
    await waitFor(t, "document.readyState !== 'loading'", 20000, 250);
  } catch (e) {
    console.error("[capture] 基建失败（CDP proxy / 页面没起来 / bringToFront 失败）:", e.message);
    if (t) await closeTab(t);
    process.exit(1);
  }

  const ts = stamp();
  const manifest = [];
  try {
    if (opt.label) {
      // 任意 URL 截图模式（对标品盲评对）
      await sleep(opt.wait);
      const file = resolve(outDir, `${ts}_${opt.label}.png`);
      const shot = await screenshot(t, file);
      manifest.push({ label: opt.label, url: opt.url, file: shot.file, bytes: shot.bytes });
      console.log(`[capture] ${opt.label}: ${shot.file} (${shot.bytes} bytes)`);
    } else {
      await waitFor(t, "!!(window.__bh && window.__bh.ready)", 20000, 250);
      for (const scene of opt.scenes) {
        try {
          await wake(t).catch(() => {});
          const note = await runScene(scene, t, opt);
          const s = await evalJson(t, "__bh.state()");
          const file = resolve(outDir, `${ts}_${scene}.png`);
          const shot = await screenshot(t, file);
          manifest.push({ scene, file: shot.file, bytes: shot.bytes, state: { phase: s.phase, round: s.round, hp: s.hp, maxHp: s.maxHp, monsters: s.monsterCount, combo: s.combo, cards: s.cards, boss: s.boss }, note });
          console.log(`[capture] ${scene}: ${shot.file} (${shot.bytes} bytes) phase=${s.phase} round=${s.round}`);
        } catch (e) {
          manifest.push({ scene, error: e.message });
          console.error(`[capture] ${scene} FAILED: ${e.message}`);
        }
      }
    }
  } finally {
    const errors = await evalJson(t, "__bh.errors()").catch(() => null);
    if (errors) {
      manifest.push({ consoleErrors: errors });
      const uniq = [...new Set(errors.map((e) => e.msg.split("\n")[0]))];
      console.log(`[capture] consoleErrors=${errors.length} unique=${JSON.stringify(uniq)}`);
    }
    writeFileSync(resolve(outDir, "manifest.json"), JSON.stringify({ t: new Date().toISOString(), url: opt.url, scenes: opt.scenes, label: opt.label, manifest }, null, 2));
    appendFileSync(resolve(outDir, "manifest.jsonl"), manifest.map((m) => JSON.stringify({ t: new Date().toISOString(), ...m })).join("\n") + "\n");
    await closeTab(t);
  }

  const ok = manifest.filter((m) => m.file).length;
  const failed = manifest.filter((m) => m.error).length;
  console.log(`[capture] done: ${ok} shot(s), ${failed} failed -> ${outDir}`);
  process.exit(failed ? 1 : 0);
}

main().catch((e) => { console.error("[capture] fatal:", e); process.exit(1); });
