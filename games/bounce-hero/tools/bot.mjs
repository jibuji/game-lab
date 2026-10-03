#!/usr/bin/env node
// tools/bot.mjs —— 「弹射小英雄」自动试玩机器人。
// 经 web-access CDP Proxy 驱动浏览器里的 window.__bh：瞄最下排怪物 -> 发射 -> 等 volley 结束 -> 有卡就选 -> 持续打多波。
// 全部动作走真实输入路径（__bh.aimTo/fire/pickCard -> ctx.pushInput -> game.js onInput）。
//
// 前置：CDP proxy 必须已就绪（web-access skill）：
//   node "C:\Users\T14P\.agents\skills\web-access\scripts\check-deps.mjs" --browser chrome
//   （输出 proxy: ready 即可；proxy 地址默认 http://localhost:3456，可用环境变量 CDP_PROXY 覆盖）
//
// 用法：
//   node tools/bot.mjs [--url http://localhost:5173/] [--level 1] [--waves 30] [--revive] [--speed 2]
//                      [--max-min 15] [--step-ms 250] [--log tools/out/bot-<ts>.jsonl] [--keep-open]
//
// 参数：
//   --url      游戏地址（默认 http://localhost:5173/）
//   --level    开局关卡（默认 1）
//   --waves    目标波数：打到超过该波即停；0 = 不设上限，打到自然结束（通关/死亡/超时）（默认 30）
//   --revive   死亡时用免费复活继续（默认不复活，死了就停）
//   --speed    游戏倍速（默认 2；__bh.setSpeed 直接给 update() 的倍率）
//   --max-min  墙钟时间上限，分钟（默认 15）
//   --log      状态快照 JSONL 落盘路径（默认 tools/out/bot-<时间戳>.jsonl）
//   --keep-open 结束后不关 tab
// 退出码：0 = 正常结束（win/dead/达波数/超时都会打总结）；1 = 基建失败（CDP/页面没起来）。
import { appendFileSync, mkdirSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { openTab, closeTab, evalJson, evalJs, waitFor, sleep, wake, PROXY } from "./lib/cdp.mjs";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..");

function parseArgs(argv) {
  const o = {
    url: "http://localhost:5173/", level: 1, waves: 30, revive: false, speed: 2,
    maxMin: 15, stepMs: 250, keepOpen: false,
    log: resolve(ROOT, "tools", "out", `bot-${stamp().replace(/[:-]/g, "")}.jsonl`),
  };
  for (let i = 2; i < argv.length; i++) {
    const a = argv[i], next = () => argv[++i];
    if (a === "--url") o.url = next();
    else if (a === "--level") o.level = +next();
    else if (a === "--waves") o.waves = +next();
    else if (a === "--revive") o.revive = true;
    else if (a === "--no-revive") o.revive = false;
    else if (a === "--speed") o.speed = +next();
    else if (a === "--max-min") o.maxMin = +next();
    else if (a === "--step-ms") o.stepMs = +next();
    else if (a === "--log") o.log = resolve(ROOT, next());
    else if (a === "--keep-open") o.keepOpen = true;
    else if (a === "--help" || a === "-h") { console.log("see header of tools/bot.mjs"); process.exit(0); }
    else throw new Error("unknown arg: " + a);
  }
  return o;
}
function stamp(d = new Date()) {
  const p = (n) => String(n).padStart(2, "0");
  return `${d.getFullYear()}${p(d.getMonth() + 1)}${p(d.getDate())}-${p(d.getHours())}${p(d.getMinutes())}${p(d.getSeconds())}`;
}

const CARD_PRIORITY = ["power", "multi", "crit", "rocket", "pierce", "blast", "chain", "poison", "freeze", "burn", "vigor", "strong", "heal"];
function chooseCard(cards) {
  if (!cards?.length) return 0;
  for (const id of CARD_PRIORITY) { const i = cards.indexOf(id); if (i >= 0) return i; }
  return 0;
}
// 瞄准策略：最下排（z 最大）优先，其次靠近中线
function pickTarget(s) {
  const ms = (s?.monsters ?? []).filter((m) => m.visible !== false && m.kind !== "heal"); // 不打补血怪（留着回血）
  const pool = ms.length ? ms : (s?.monsters ?? []).filter((m) => m.visible !== false);
  if (!pool.length) return null;
  return [...pool].sort((p, q) => (q.z - p.z) || (Math.abs(p.x) - Math.abs(q.x)))[0];
}

function snap(s) {
  return {
    phase: s.phase, round: s.round, hp: s.hp, maxHp: s.maxHp, ballsLeft: s.ballsLeft,
    combo: s.combo, bestCombo: s.bestCombo, coins: s.coins, kills: s.kills, dmg: s.dmg,
    monsters: s.monsterCount, cards: s.cards, skills: s.skills, boss: s.boss ? `${s.boss.hp}/${s.boss.max}` : null,
  };
}

async function main() {
  const opt = parseArgs(process.argv);
  mkdirSync(dirname(opt.log), { recursive: true });
  const logLine = (obj) => appendFileSync(opt.log, JSON.stringify({ t: new Date().toISOString(), ...obj }) + "\n");
  console.log(`[bot] proxy=${PROXY} url=${opt.url} level=${opt.level} waves=${opt.waves} revive=${opt.revive} speed=${opt.speed}`);

  let target;
  try {
    target = await openTab(opt.url);
    await wake(target); // 必须：隐藏 tab 里 rAF 暂停，游戏循环不会跑
    await waitFor(target, "!!(window.__bh && window.__bh.ready)", 20000, 250);
  } catch (e) {
    console.error("[bot] 基建失败（CDP proxy / 页面没起来 / bringToFront 失败）:", e.message);
    if (target) await closeTab(target);
    process.exit(1);
  }
  logLine({ event: "tab", target });

  await evalJson(target, `__bh.startLevel(${opt.level})`);
  await evalJson(target, `__bh.setSpeed(${opt.speed})`);
  await sleep(400);

  const t0 = Date.now();
  const deadline = t0 + opt.maxMin * 60_000;
  const waveCap = opt.waves > 0 ? opt.waves : Infinity;
  let stop = null, lastRound = 0, actions = 0, cardsPicked = 0, volleys = 0, tick = 0;
  const roundLog = new Set();

  while (!stop) {
    if (Date.now() > deadline) { stop = "timeout"; break; }
    if (tick++ % 20 === 0) await wake(target).catch(() => {}); // 用户切走 tab 时抢回前台，游戏才继续跑
    let s;
    try { s = await evalJson(target, "__bh.state()"); }
    catch (e) { logLine({ event: "eval-error", msg: e.message }); await sleep(500); continue; }

    if (s.round !== lastRound || !roundLog.size) {
      lastRound = s.round;
      roundLog.add(s.round);
      logLine({ event: "snapshot", ...snap(s) });
      console.log(`[bot] wave=${s.round} phase=${s.phase} hp=${s.hp}/${s.maxHp} monsters=${s.monsterCount} ballsLeft=${s.ballsLeft} combo=${s.bestCombo} coins=${s.coins} kills=${s.kills}`);
    }

    if (s.phase === "aim") {
      if (s.round > waveCap) { stop = "waves-reached"; break; }
      const t = pickTarget(s);
      if (!t) { await sleep(200); continue; }
      const r = await evalJson(target, `(__bh.aimTo({x:${t.x},z:${t.z}}), __bh.fire())`);
      actions++; volleys++;
      logLine({ event: "fire", target: t, result: r });
    } else if (s.phase === "cards") {
      const i = chooseCard(s.cards);
      const r = await evalJson(target, `__bh.pickCard(${i})`);
      cardsPicked++;
      logLine({ event: "pickCard", i, card: s.cards?.[i] ?? null, result: r });
    } else if (s.phase === "over") {
      if (opt.revive && !s.revived) {
        const r = await evalJson(target, "__bh.revive()");
        logLine({ event: "revive", result: r });
      } else stop = "dead";
    } else if (s.phase === "win") {
      stop = "win";
    } else {
      await sleep(opt.stepMs); // fire / step：等 volley 打完
      continue;
    }
    await sleep(opt.stepMs);
  }

  const final = await evalJson(target, "__bh.state()").catch(() => null);
  const errors = await evalJson(target, "__bh.errors()").catch(() => null);
  const errList = Array.isArray(errors) ? errors : [];
  const summary = {
    stop, elapsedSec: Math.round((Date.now() - t0) / 1000), wavesPlayed: [...roundLog].sort((a, b) => a - b),
    actions, volleys, cardsPicked,
    final: final ? snap(final) : null,
    result: final?.result ?? null,
    consoleErrors: errors ?? "unavailable",
  };
  logLine({ event: "summary", ...summary });
  const uniq = [...new Set(errList.map((e) => e.msg.split("\n")[0]))];
  console.log("[bot] summary:", JSON.stringify({ ...summary, consoleErrors: { count: errList.length, unique: uniq } }, null, 2));

  if (!opt.keepOpen) await closeTab(target);
  else console.log(`[bot] tab kept open: ${target}`);
  process.exit(0);
}

main().catch((e) => { console.error("[bot] fatal:", e); process.exit(1); });
