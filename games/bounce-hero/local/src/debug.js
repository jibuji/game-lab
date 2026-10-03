// window.__bh —— 「弹射小英雄 Bounce Hero」自动化试玩 / 截图取证调试钩子（w0 test infra）
// 约束：零依赖；所有玩家动作都走真实输入路径（ctx.pushInput -> scripts/game.js onInput），不绕过、不修改游戏逻辑。
// 只读引用宿主的 ctx/view/hud 与 scripts/lib/board.js 的投影函数；仅供调试/测试，不参与游戏运行。
import { project, unproject, B, colX, rowZ } from "../../scripts/lib/board.js";

const MONSTER_SCRIPT = "scripts/gen/monster.js";
const VERSION = "w0-1";

// ---------- console 报错取证：从模块加载起收集，供 tools 检查「控制台无报错」 ----------
const ERRORS = [];
function fmtArg(a) {
  if (a instanceof Error) return String(a.stack || a);
  if (typeof a === "object" && a !== null) { try { return JSON.stringify(a); } catch { return String(a); } }
  return String(a);
}
function pushError(kind, args) {
  ERRORS.push({ t: new Date().toISOString(), kind, msg: args.map(fmtArg).join(" ") });
  if (ERRORS.length > 200) ERRORS.shift();
}
const origConsoleError = console.error.bind(console);
console.error = (...args) => { pushError("console.error", args); origConsoleError(...args); };
addEventListener("error", (e) => pushError("window.error", [e.message, `${e.filename || "?"}:${e.lineno || 0}:${e.colno || 0}`]));
addEventListener("unhandledrejection", (e) => pushError("unhandledrejection", [e.reason]));

// ---------- helpers ----------
function monstersOf(ctx) {
  const out = [];
  for (const o of ctx.objects.values()) {
    if (o.primitive?.kind !== "scripted" || o.primitive.script !== MONSTER_SCRIPT) continue;
    let hpText = null;
    for (const c of ctx.objects.values()) {
      if (c.parent === o.id && c.state && c.state.t != null) { hpText = String(c.state.t); break; }
    }
    out.push({
      id: o.id,
      kind: o.primitive.params?.kind ?? "green",
      x: +o.feetPosition.x.toFixed(2),
      z: +o.feetPosition.z.toFixed(2),
      hpText,
      visible: o.visible !== false,
    });
  }
  return out;
}
function flyingBalls(ctx) {
  let n = 0;
  for (const o of ctx.objects.values()) if (o.fx?.script && o.fx.script.includes("pop trail")) n++;
  return n;
}

export function mountDebug(ctx, view, hud) {
  // ---------- 快照 ----------
  function state() {
    const s = ctx.self.state;
    const ms = monstersOf(ctx);
    return {
      phase: s.phase ?? null,
      level: s.level ?? 1,
      levelName: s.levelName ?? null,
      round: s.round ?? 1,
      waves: s.waves ?? 30,
      hp: Math.round(s.hp ?? 0),
      maxHp: Math.round(s.maxHp ?? 0),
      coins: Math.round(s.coins ?? 0),
      combo: s.combo ?? 0,
      bestCombo: s.bestCombo ?? 0,
      balls: s.balls ?? 0,
      ballsLeft: s.ballsLeft ?? 0,
      flyingBalls: flyingBalls(ctx),
      kills: s.kills ?? 0,
      dmg: Math.round(s.dmg ?? 0),
      revives: s.revives ?? 0,
      revived: !!s.revived,
      speed: s.speed || 1,
      paused: !!s.paused,
      menu: s.menu ?? null,
      cards: s.cards ? [...s.cards] : null,
      cardsBonus: !!s.cardsBonus,
      rerolls: s.rerolls ?? 0,
      skills: { ...(s.skills ?? {}) },
      lastPick: s.lastPick ?? null,
      boss: s.boss ? { hp: s.boss.hp, max: s.boss.max } : null,
      monsterCount: ms.length,
      monsters: ms,
      result: s.result ? { ...s.result } : null,
      t: Date.now(),
    };
  }

  // ---------- 瞄准 / 发射（真实输入路径） ----------
  function toScreen(pt) {
    const a = innerWidth / Math.max(1, innerHeight);
    if (pt == null) throw new Error("aimTo: need {x,z} | {u,v} | {px,py}");
    if (typeof pt.u === "number" && typeof pt.v === "number") return { u: pt.u, v: pt.v, a };
    if (typeof pt.x === "number" && typeof pt.z === "number") {
      const p = project({ x: pt.x, y: B.ballY, z: pt.z }, a);
      return { u: p.u, v: p.v, a };
    }
    if (typeof pt.px === "number" && typeof pt.py === "number") return { u: pt.px / innerWidth, v: pt.py / innerHeight, a };
    throw new Error("aimTo: need {x,z} (world) | {u,v} (screen 0..1) | {px,py} (pixel)");
  }
  let lastAim = null;

  // 目标选择策略：最下排（z 最大）优先，其次靠近中线 —— 与 bot 的打法一致
  function pickTarget(s) {
    const ms = (s ?? state()).monsters.filter((m) => m.visible !== false);
    if (!ms.length) return null;
    ms.sort((p, q) => (q.z - p.z) || (Math.abs(p.x) - Math.abs(q.x)));
    return ms[0];
  }

  function aimTo(pt) {
    const sc = toScreen(pt);
    lastAim = sc;
    // 真实指针路径：down -> move（HUD 的 pushInput 包装据此挂起重渲染，与手指拖拽一致）
    ctx.pushInput("aim", { p: "down", u: sc.u, v: sc.v, a: sc.a });
    ctx.pushInput("aim", { p: "move", u: sc.u, v: sc.v, a: sc.a });
    return { ok: true, ...sc, aimedAt: pt };
  }
  function fire() {
    const s = ctx.self.state;
    if (s.phase !== "aim") return { ok: false, reason: `phase=${s.phase}`, phase: s.phase };
    let sc = lastAim;
    if (!sc) { const t = pickTarget(); if (!t) return { ok: false, reason: "no target", phase: s.phase }; sc = toScreen({ x: t.x, z: t.z }); lastAim = sc; }
    ctx.pushInput("aim", { p: "up", u: sc.u, v: sc.v, a: sc.a }); // 松手即发射，走 game.js fire()
    return { ok: s.phase === "fire", phase: ctx.self.state.phase, ...sc };
  }

  // ---------- 其余输入（同样走 ctx.pushInput） ----------
  function pickCard(i = 0) {
    const before = ctx.self.state.lastPick;
    ctx.pushInput("pick", { i: i | 0 });
    return { ok: ctx.self.state.lastPick !== before || ctx.self.state.phase !== "cards", lastPick: ctx.self.state.lastPick, phase: ctx.self.state.phase };
  }
  function startLevel(n = 1) {
    n = Math.max(1, Math.round(n));
    // 调试便利：本地 ctx 不是 isEditor，devOpen=false 时 game.js 只允许 S.unlocked 以内的关卡；
    // 钩子先把 unlocked 提到 n（改 state 不改逻辑），再走真实 level 输入。
    const S = ctx.self.state;
    S.unlocked = Math.max(S.unlocked ?? 1, n);
    ctx.pushInput("level", { n });
    return { ok: S.level === n && S.phase === "aim", level: ctx.self.state.level, phase: ctx.self.state.phase };
  }
  function revive() {
    ctx.pushInput("revive");
    return { ok: !!ctx.self.state.revived, phase: ctx.self.state.phase };
  }
  function setSpeed(x = 1) {
    ctx.self.state.speed = Math.max(0.1, Math.min(20, Number(x) || 1)); // update() 直接读 S.speed 做倍率；真实 speed 输入只在 1/2 之间切
    return { ok: true, speed: ctx.self.state.speed };
  }
  function setHp(x = 0) { // 调试用：直接写 state.hp（真实路径只有 hurt/heal，测试里用来稳定复现 gameover）
    const S = ctx.self.state;
    S.hp = Math.max(0, Math.min(S.maxHp ?? 1e9, Number(x) || 0));
    return { ok: true, hp: S.hp };
  }
  function forceWave(n = 1) { // 跳波测试（仅调试钩子）：改 state.round，不动生成逻辑；下一次出怪/涨血按新波次计算
    const S = ctx.self.state;
    S.round = Math.max(1, Math.min(S.waves ?? 30, Math.round(Number(n) || 1)));
    return { ok: true, round: S.round };
  }

  // ---------- 一步演示：aim→fire / 选卡 / 复活 ----------
  const CARD_PRIORITY = ["power", "multi", "crit", "rocket", "pierce", "blast", "chain", "poison", "freeze", "burn", "vigor", "strong", "heal"];
  function demoStep(opts = {}) {
    const s = state();
    if (s.phase === "cards") {
      let i = 0;
      for (const id of CARD_PRIORITY) { const j = s.cards?.indexOf(id); if (j != null && j >= 0) { i = j; break; } }
      const r = pickCard(i);
      return { action: "pickCard", i, card: s.cards?.[i] ?? null, ...r };
    }
    if (s.phase === "aim") {
      const t = pickTarget(s);
      if (!t) return { action: "wait", phase: s.phase, reason: "no monsters" };
      aimTo({ x: t.x, z: t.z });
      const f = fire();
      return { action: "fire", target: t, ...f };
    }
    if (s.phase === "over") {
      if (opts.revive) return { action: "revive", ...revive() };
      return { action: "over", phase: s.phase, result: s.result };
    }
    if (s.phase === "win") return { action: "win", phase: s.phase, result: s.result };
    return { action: "wait", phase: s.phase };
  }

  // ---------- 投影工具（bot / capture 复算坐标用） ----------
  function worldToScreen(p) {
    const a = innerWidth / Math.max(1, innerHeight);
    const q = project({ x: p.x, y: p.y ?? B.ballY, z: p.z }, a);
    return { u: q.u, v: q.v, a };
  }
  function screenToWorld(p) {
    const a = innerWidth / Math.max(1, innerHeight);
    return unproject(p.u, p.v, a);
  }

  const api = {
    version: VERSION,
    ctx, view, hud, // 宿主引用
    board: B, colX, rowZ,
    state,
    monsters: () => monstersOf(ctx),
    target: () => pickTarget(),
    aimTo, fire,
    pickCard, startLevel, revive,
    setSpeed, setHp, forceWave,
    demoStep,
    worldToScreen, screenToWorld,
    errors: () => ERRORS.slice(),
    ready: true,
  };
  window.__bh = api;
  return api;
}
