#!/usr/bin/env node
/**
 * i18n COVERAGE CHECK — static test, no browser, runs in well under a second.
 *
 * Proves the boring half of the translation layer:
 *   1. en/zh define the exact same key set;
 *   2. zh values are actually translated (never byte-identical to en, and no
 *      stray Latin words outside a whitelist);
 *   3. every t('key') in src and every data-i18n attribute in index.html
 *      resolves in BOTH dictionaries;
 *   4. no dead dictionary keys (every key is referenced statically or under a
 *      dynamic prefix like map.*);
 *   5. no un-wired user-visible Chinese left in src — comments and lines
 *      marked `i18n-skip` (stable data ids) are the only escapes.
 *
 * Run: npm run i18n   (node tools/i18n-check.mjs)
 */

import { readdirSync, readFileSync, statSync } from 'fs';
import { join, dirname, relative } from 'path';
import { fileURLToPath, pathToFileURL } from 'url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const SRC = join(ROOT, 'src');

const en = (await import(pathToFileURL(join(SRC, 'i18n/locales/en.js')))).default;
const zh = (await import(pathToFileURL(join(SRC, 'i18n/locales/zh.js')))).default;

const failures = [];
const fail = (msg) => failures.push(msg);

const enKeys = Object.keys(en);
const zhKeys = Object.keys(zh);

/* ------------------------------------------------------------------ */
/* whitelists                                                          */
/* ------------------------------------------------------------------ */

// zh 值允许含 3+ 连续拉丁字母的键：键位名（WASD/Ctrl 是键帽不是文案）、
// 双语标题与链接里的英文品牌词（Drift Circuit / GitHub / WebGL）、门楼横幅的 "START ·" 前缀、
// 内容卡的键帽引用（seo.* 的说明文字同样要写 Shift/Ctrl）。
const ZH_LATIN_ALLOW = (k) =>
  k.startsWith('keys.') || k.startsWith('gate.') || k.startsWith('seo.')
  || k === 'hud.lap' || k === 'hud.itemHint' || k === 'menu.tip' || k === 'meta.title'
  || k === 'menu.repo' || k === 'menu.repoTitle' || k === 'err.webgl';

// 只被 i18n 核心自己读取（dict['meta.*']）、不在 src 里以 t('…') 出现的键。
const CORE_KEYS = new Set(['meta.lang', 'meta.title', 'meta.desc']);

// 只能动态拼接引用（t('map.' + id + '.name')）的前缀：不参与死键判定。
const DYNAMIC_PREFIXES = ['map.', 'mode.', 'skin.', 'item.', 'song.', 'diff.', 'quality.', 'racer.', 'star.'];

// index.html 里允许出现中文的行：静态 zh 默认值都必须带 data-i18n* 接线属性；
// #lang 按钮的 中/EN 是语言标签本身，两种语言都要显示。
const HTML_LINE_ALLOW = (line) =>
  line.includes('data-i18n') || line.includes('<title') || line.includes('name="description"') || line.includes('id="lang"')
  || line.includes('property="og:') || line.includes('name="twitter:') || line.includes('rel="canonical"')
  || line.includes('https://tot.hk/');

const CJK = /[\u3040-\u30ff\u3400-\u4dbf\u4e00-\u9fff]/; // 平假名/片假名/汉字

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
  if (zh[k] === en[k]) fail(`zh: "${k}" is byte-identical to English ("${en[k]}") — untranslated`);
  if (ZH_LATIN_ALLOW(k)) continue;
  const stripped = String(zh[k]).replace(/<[^>]*>/g, '').replace(/\{\w+\}/g, '');
  const latin = stripped.match(/[A-Za-z]{3,}/g);
  if (latin) fail(`zh: "${k}" still contains Latin text ${JSON.stringify(latin)} — "${stripped}"`);
}

/* ------------------------------------------------------------------ */
/* 3. references resolve                                               */
/* ------------------------------------------------------------------ */

function listFiles(dir, out = []) {
  for (const name of readdirSync(dir)) {
    const p = join(dir, name);
    if (statSync(p).isDirectory()) {
      if (name === 'i18n') continue; // locales 本身就是要被检查的字典，不是引用方
      listFiles(p, out);
    } else if (/\.(js|html)$/.test(name)) out.push(p);
  }
  return out;
}

const srcFiles = listFiles(SRC);
const refs = new Set();

for (const f of srcFiles) {
  const content = readFileSync(f, 'utf8');
  if (f.endsWith('.js')) {
    for (const m of content.matchAll(/\bt\(\s*['"]([a-zA-Z][a-zA-Z0-9]*(?:\.[a-zA-Z0-9-]+)+)['"]/g)) refs.add(m[1]);
  } else {
    for (const m of content.matchAll(/data-i18n(?:-html)?="([^"]+)"/g)) refs.add(m[1]);
    for (const m of content.matchAll(/data-i18n-attr="([^"]+)"/g)) {
      for (const pair of m[1].split(';')) {
        const key = pair.split(':')[1]?.trim();
        if (key) refs.add(key);
      }
    }
  }
}

for (const k of refs) {
  if (!(k in en)) fail(`reference "${k}" missing in en`);
  else if (!(k in zh)) fail(`reference "${k}" missing in zh`);
}

/* dead keys: 每个字典键要么被静态引用，要么属于动态前缀，要么是 i18n 核心自用 */
for (const k of enKeys) {
  if (refs.has(k) || CORE_KEYS.has(k)) continue;
  if (DYNAMIC_PREFIXES.some((p) => k.startsWith(p))) continue;
  fail(`dead key "${k}" — never referenced in src (static t() or data-i18n, not under ${DYNAMIC_PREFIXES.join(' ')})`);
}

/* ------------------------------------------------------------------ */
/* 4. no un-wired Chinese in src                                       */
/* ------------------------------------------------------------------ */

// js 行：砍掉尾注 // 与行内 /* */ 后再找中文；命中且无 i18n-skip 标记即失败
function stripJsComment(line) {
  let out = line;
  const idx = out.indexOf('//');
  if (idx >= 0 && out[idx - 1] !== ':') out = out.slice(0, idx); // 不误伤 https://
  return out.replace(/\/\*.*?\*\//g, '');
}

// html 行：砍掉 <!-- --> 与 /* */ 注释后，中文行必须带 data-i18n* 接线
function stripHtmlComment(line) {
  return line.replace(/<!--.*?-->/g, '').replace(/\/\*.*?\*\//g, '');
}

for (const f of srcFiles) {
  const rel = relative(ROOT, f).replaceAll('\\', '/');
  const isHtml = f.endsWith('.html');
  readFileSync(f, 'utf8').split('\n').forEach((line, i) => {
    if (!CJK.test(line)) return;
    const trimmed = line.trim();
    if (trimmed.startsWith('//') || trimmed.startsWith('/*') || trimmed.startsWith('*')) return;
    const stripped = isHtml ? stripHtmlComment(line) : stripJsComment(line);
    if (!CJK.test(stripped)) return;
    if (line.includes('i18n-skip')) return;
    if (isHtml && HTML_LINE_ALLOW(line)) return;
    fail(`${rel}:${i + 1} un-wired user-visible CJK — "${trimmed.slice(0, 90)}"`);
  });
}

/* ------------------------------------------------------------------ */
/* 5. storage key contract                                             */
/* ------------------------------------------------------------------ */

const i18nSrc = readFileSync(join(SRC, 'i18n/index.js'), 'utf8');
if (!i18nSrc.includes("'gl.locale'")) fail('i18n/index.js must use the site-wide storage key "gl.locale"');

/* ------------------------------------------------------------------ */
/* report                                                              */
/* ------------------------------------------------------------------ */

if (failures.length) {
  console.log('i18n-check FAIL — ' + failures.length + ' problem(s)\n');
  for (const f of failures) console.log('  - ' + f);
  process.exit(1);
}

const dynamicKeys = enKeys.filter((k) => DYNAMIC_PREFIXES.some((p) => k.startsWith(p))).length;
console.log('i18n-check PASS — ' + enKeys.length + '/' + enKeys.length + ' keys (en=zh)');
console.log('  static t()/data-i18n references resolved: ' + refs.size);
console.log('  dynamic-prefix keys: ' + dynamicKeys + ' (' + DYNAMIC_PREFIXES.join(' ') + ')');
console.log('  locales: en, zh (storage key: gl.locale)');
