#!/usr/bin/env node
/**
 * i18n COVERAGE CHECK — a static test, no browser, runs in well under a second.
 *
 * WHY THIS EXISTS
 *   A translation layer fails in a way code tests cannot see: not because t()
 *   is broken, but because someone added a button with a new string and never
 *   gave it a key. The game still runs, t() just hands back the raw key, and a
 *   player sees "hud.something" in the middle of a firefight. This script
 *   proves the boring half: every key used in src exists in BOTH dictionaries,
 *   no dictionary key is dead, zh is actually translated, and no un-wired
 *   user-visible Chinese string is left in src.
 *
 * WHAT IT DELIBERATELY DOES NOT DO
 *   It does not judge translation QUALITY. A reviewer reads en.js; this proves
 *   nothing was missed, which is the half that is mechanically checkable.
 *
 * WHITELISTS, AND WHY THEY ARE SAFE
 *   · ZH_SAME_ALLOW      — keys whose zh value legitimately equals en (gun model
 *                          names are the same letters in every language).
 *   · ZH_LATIN_ALLOW     — zh values that legitimately contain Latin: brand
 *                          words (CROSSFIRE, MVP, FPS, Chrome), the key-help
 *                          rows (WASD/Shift/Esc are keycaps, not prose), bot
 *                          nicknames, weapon ids, and the bilingual ship signs
 *                          whose sub line is intentionally the other language.
 *   · i18n-skip marker   — src lines that keep Chinese as stable DATA (bot
 *                          nickname table); their display names resolve through
 *                          bot.* dictionary keys instead.
 *   · <title>/description in index.html — the static zh defaults; both are
 *                          overwritten from meta.title/meta.desc at runtime.
 *   · console.*          — developer-facing output, not UI.
 *
 * Run: npm run i18n   (node tools/i18n-check.mjs)
 */

import { readFileSync, readdirSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const SRC = join(ROOT, 'src');

/* ------------------------------------------------------------------ */
/* load                                                                */
/* ------------------------------------------------------------------ */

const en = (await import(pathToFileURL(join(SRC, 'i18n/locales/en.js')))).default;
const zh = (await import(pathToFileURL(join(SRC, 'i18n/locales/zh.js')))).default;
const { WEAPONS, PRIMARIES } = await import(pathToFileURL(join(SRC, 'weapons.js')));
const { BOT_NAMES, DIFF } = await import(pathToFileURL(join(SRC, 'bots.js')));

const failures = [];
const fail = (msg) => failures.push(msg);

const enKeys = Object.keys(en);
const zhKeys = Object.keys(zh);

/* ------------------------------------------------------------------ */
/* whitelists                                                          */
/* ------------------------------------------------------------------ */

// zh 值允许与 en 逐字节相同：型号名任何语言都长一样。
const ZH_SAME_ALLOW = new Set(['weapon.ak47', 'weapon.m4a1', 'weapon.awm', 'weapon.mp5']);

// zh 值允许含 3+ 连续拉丁字母的前缀/键：品牌词、键位名、绰号、双语牌子副行。
const ZH_LATIN_ALLOW = (k) =>
  k === 'meta.title' || k === 'meta.desc' || k === 'menu.subtitle' || k === 'menu.titleAlt'
  || k === 'menu.brief' || k === 'menu.noteStart' || k === 'menu.source' || k === 'load.fail'
  || k === 'hud.mapFps' || k === 'end.mvp' || k === 'toast.fps' || k === 'menu.fov'
  || k.startsWith('keys.') || k.startsWith('sign.') || k.startsWith('bot.') || k.startsWith('weapon.');

// 只被 i18n 核心自己读取、不在 src 里以 t('…') 出现的键。
const CORE_KEYS = new Set(['meta.lang', 'meta.title', 'meta.desc']);

/* ------------------------------------------------------------------ */
/* 1. key parity                                                       */
/* ------------------------------------------------------------------ */

for (const k of enKeys) if (!(k in zh)) fail(`"${k}" defined in en but missing in zh`);
for (const k of zhKeys) if (!(k in en)) fail(`"${k}" defined in zh but missing in en`);

/* ------------------------------------------------------------------ */
/* 2. zh is actually translated                                        */
/* ------------------------------------------------------------------ */

for (const k of enKeys) {
  if (!(k in zh)) continue;
  if (ZH_SAME_ALLOW.has(k)) continue;
  if (zh[k] === en[k]) fail(`zh: "${k}" is byte-identical to English ("${en[k]}") — untranslated`);

  // 去掉标记和占位符后再找拉丁词：{name} 是槽位不是单词。
  if (ZH_LATIN_ALLOW(k)) continue;
  const stripped = String(zh[k]).replace(/<[^>]*>/g, '').replace(/\{\w+\}/g, '');
  const latin = stripped.match(/[A-Za-z]{3,}/g);
  if (latin) fail(`zh: "${k}" still contains Latin text ${JSON.stringify(latin)} — "${stripped}"`);
}

/* ------------------------------------------------------------------ */
/* 3. placeholder parity                                               */
/* ------------------------------------------------------------------ */

const placeholders = (s) => new Set([...String(s).matchAll(/\{(\w+)\}/g)].map((m) => m[1]));
for (const k of enKeys) {
  if (!(k in zh)) continue;
  const a = placeholders(en[k]);
  const b = placeholders(zh[k]);
  for (const p of a) if (!b.has(p)) fail(`zh: "${k}" is missing placeholder {${p}}`);
  for (const p of b) if (!a.has(p)) fail(`zh: "${k}" has placeholder {${p}} the English does not`);
}

/* ------------------------------------------------------------------ */
/* 4. every used key is defined; every defined key is used             */
/* ------------------------------------------------------------------ */

// 静态扫描 src 里所有 t('key') / t("key")。
const used = new Set(CORE_KEYS);
const srcFiles = [];
const walk = (dir) => {
  for (const name of readdirSync(dir, { withFileTypes: true })) {
    const p = join(dir, name.name);
    if (name.isDirectory()) { if (name.name !== 'locales') walk(p); continue; }
    if (/\.(js|html|css)$/.test(name.name)) srcFiles.push(p);
  }
};
walk(SRC);

const T_CALL = /\bt\(\s*['"]([a-zA-Z][\w.]*)['"]/g;
// 去注释后再扫：行尾注释里的引号（如 // 超音速"眫"）不是字符串；
// 去行注释要求 // 前有空白或行首，避免误伤 'https://…'。块注释一并剥掉。
const stripComments = (text) =>
  text.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|\s)\/\/.*$/gm, '$1');
// 拼接键调用（t('team.' + team)）扫出来是 "team." 这样的前缀，交给 DYNAMIC 表。
const isDynamicCall = (key) => key.endsWith('.');
for (const f of srcFiles) {
  const text = stripComments(readFileSync(f, 'utf8'));
  for (const m of text.matchAll(T_CALL)) if (!isDynamicCall(m[1])) used.add(m[1]);
}

// 动态拼出来的键族：数据驱动，表里空了说明数据源挪走了，什么都没被检查到。
const DYNAMIC = [
  ['weapon.', [...Object.keys(WEAPONS), 'world'], 'weapons.js'],
  ['blurb.', PRIMARIES, 'weapons.js'],
  ['bot.', BOT_NAMES.map((_, i) => i), 'bots.js'],
  ['diff.', Object.keys(DIFF), 'bots.js'],
  ['team.', ['BL', 'GR'], 'hud.js'],
  ['slot.', [0, 1, 2, 3], 'hud.js'],
  ['tod.', ['day', 'dusk'], 'hud.js'],
  ['qual.', ['low', 'medium', 'high'], 'hud.js'],
  ['streak.', [2, 3, 4, 5, 6, 7, 8], 'game.js'],
];
for (const [prefix, ids, source] of DYNAMIC) {
  if (!ids.length) {
    fail(`${source}: no ids parsed for "${prefix}" — the table moved, NOTHING is being checked`);
    continue;
  }
  for (const id of ids) used.add(prefix + id);
}

const where = new Map(); // key -> files that use it（只用于报错信息）
for (const f of srcFiles) {
  const text = stripComments(readFileSync(f, 'utf8'));
  for (const m of text.matchAll(T_CALL)) {
    if (isDynamicCall(m[1])) continue;
    if (!where.has(m[1])) where.set(m[1], []);
    where.get(m[1]).push(f.split(/[\\/]/).pop());
  }
}

for (const k of used) {
  if (!(k in en)) fail(`"${k}" used in ${(where.get(k) || ['(dynamic)']).join(', ')} but not defined in en`);
  if (!(k in zh)) fail(`"${k}" used in ${(where.get(k) || ['(dynamic)']).join(', ')} but not defined in zh`);
}
const dead = enKeys.filter((k) => !used.has(k));
if (dead.length) fail('dead keys defined in dictionaries but never wired up: ' + dead.join(', '));

/* ------------------------------------------------------------------ */
/* 5. no un-wired user-visible Chinese left in src                     */
/* ------------------------------------------------------------------ */

// 命中条件：该行"字符串字面量里"还有汉字，且不是注释行、没有 i18n-skip 标记、
// 不属于 title/description（运行时会被 meta.title/meta.desc 覆盖）或 console 输出。
const CN = /[\u4e00-\u9fff]/;
const QUOTED = /(['"`])((?:\\.|(?!\1).)*?\1)/g;
for (const f of srcFiles) {
  if (f.endsWith('style.css')) continue; // 纯样式，无文案
  const rawLines = readFileSync(f, 'utf8').split('\n');
  const lines = stripComments(readFileSync(f, 'utf8')).split('\n');
  const rel = f.slice(SRC.length + 1);
  const isHtml = rel === 'index.html';
  lines.forEach((line, i) => {
    if (!CN.test(line)) return;
    const s = line.trim();
    if (s.startsWith('//') || s.startsWith('*') || s.startsWith('/*') || s.startsWith('<!--')) return;
    if (rawLines[i].includes('i18n-skip')) return; // 标记写在注释里，去注释后要用原行判断
    if (/<title>|name="description"|property="og:|name="twitter:|rel="canonical"/.test(s)) return;
    if (isHtml && /https:\/\/tot\.hk\//.test(s)) return; // og:url 和「返回 game-lab」链接只在 HTML 壳里；JS 行带域名不能免检
    if (/console\.(log|warn|error|info)/.test(s)) return;
    for (const q of line.matchAll(QUOTED)) {
      if (CN.test(q[2])) {
        fail(`${rel}:${i + 1}: unwired Chinese string ${JSON.stringify(q[2].slice(0, 40))} — route it through t() or add an i18n-skip marker`);
        return; // 一行报一次就够
      }
    }
  });
}

/* ------------------------------------------------------------------ */
/* report                                                              */
/* ------------------------------------------------------------------ */

if (failures.length) {
  console.log('i18n-check FAIL — ' + failures.length + ' problem(s)\n');
  for (const f of failures) console.log('  - ' + f);
  process.exit(1);
}

console.log('i18n-check PASS — ' + enKeys.length + '/' + enKeys.length + ' keys');
console.log('  locales: en, zh (storage key: gl.locale)');
console.log('  key references resolved from src: ' + used.size + ' (incl. ' + DYNAMIC.reduce((n, [, ids]) => n + ids.length, 0) + ' dynamic)');
console.log('  zh translated / latin-whitelisted: ' + enKeys.filter((k) => k in zh && zh[k] !== en[k]).length + ' / ' + enKeys.filter((k) => k in zh && zh[k] === en[k]).length);
