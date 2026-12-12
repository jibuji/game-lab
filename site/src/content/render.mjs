import fs from "node:fs";
import path from "node:path";

/**
 * Render the content pages into site/dist in both languages:
 *   - zh at `/guides/<slug>/`, `/guides/`, `/articles/<slug>/`, `/articles/`, `/about`, `/contact`, `/terms`, `/privacy`
 *   - en at `/en/guides/<slug>/`, `/en/guides/`, `/en/articles/<slug>/`, `/en/articles/`, `/en/about`, `/en/contact`, `/en/terms`, `/en/privacy`
 *
 * Source is site/src/content/*.json, where every string is a {zh, en} pair.
 * Emitting dedicated static HTML per locale with reciprocal hreflang avoids
 * dynamic navigator.languages DOM overwrites that split crawler indexing.
 */

const SITE = "https://tot.hk";
/** [game slug, hub palette key, zh name, en name, capture file stem in site/media] in hub order. */
export const GAMES = [
  ["pelican-bike", "pelican", "鹈鹕骑自行车", "Pelican Bike", "pelican"],
  ["spirehold", "spire", "Spirehold", "Spirehold", "spirehold"],
  ["zombie-attack", "zombie", "草坪防守", "Zombie Attack", "zombie"],
  ["tank-rally", "tank", "坦克拉力", "Tank Rally", "tank"],
  ["heroes-rise", "moba", "英雄崛起", "Heroes Rise", "heroes-rise"],
  ["bounce-hero", "bounce", "弹射小英雄", "Bounce Hero", "bounce"],
  ["cargo-deck", "cargo", "货舱甲板", "Cargo Deck", "cargo"],
  ["drift-circuit", "drift", "漂移环道", "Drift Circuit", "drift"],
];
const mediaOf = (game) => `/media/${game[4]}.jpg`;
const DEFAULT_MEDIA = "/media/zombie.jpg";
const LIMITS = {
  guide: { zh: 1500, sections: 6, label: ["攻略", "Guides"] },
  article: { zh: 1500, sections: 4, label: ["开发日志", "Devlog"] },
  about: { zh: 900, sections: 3, label: ["关于", "About"] },
  contact: { zh: 500, sections: 2, label: ["联系", "Contact"] },
  terms: { zh: 900, sections: 4, label: ["使用条款", "Terms"] },
  privacy: { zh: 500, sections: 4, label: ["隐私政策", "Privacy"] },
};
const BLOCK_TYPES = ["p", "h3", "ul", "ol", "table", "note"];
const RESERVED_IDS = new Set(["main", "faq", "info", "more-h", "set-zh", "set-en", "toc-h"]);
const CJK = /[\u4e00-\u9fff]/g;
const INLINE_TAGS = ["strong", "em", "kbd", "a", "br", "code"];
const EXTERNAL_HREFS = new Set([
  "https://adssettings.google.com",
  "https://policies.google.com/technologies/partner-sites",
]);
const BILINGUAL_EXACT = new Set(["/", "/about", "/contact", "/terms", "/privacy"]);
export const FAVICON_SVG = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32"><rect width="32" height="32" rx="7" fill="#143018"/><circle cx="16" cy="16" r="8.5" fill="none" stroke="#f2c14e" stroke-width="3"/><circle cx="16" cy="16" r="3" fill="#f2c14e"/></svg>`;

const pair = (zh, en) => ({ zh, en });
const gameOf = (slug) => GAMES.find(([s]) => s === slug);
const guideLabel = ([, , zh, en]) => pair(`${zh}攻略`, `${en} guide`);
const GUIDES = pair("攻略", "Guides");
const ARTICLES = pair("开发日志", "Devlog");
const CHROME = {
  brand: pair("game-lab", "game-lab"),
  skip: pair("跳到正文", "Skip to content"),
  lang: pair("语言", "Language"),
  siteNav: pair("站内导航", "Site"),
  crumbs: pair("面包屑", "Breadcrumb"),
  footerNav: pair("页脚导航", "Footer"),
  toc: pair("本页目录", "On this page"),
  play: ([, , zh, en]) => pair(`开玩《${zh}》`, `Play ${en}`),
  readGuide: ([, , zh, en]) => pair(`阅读《${zh}》完整攻略`, `Read the ${en} guide`),
  caption: ([, , zh, en]) => pair(`《${zh}》画面`, `${en} in play`),
  feedback: pair("这一页有错或已经过时？在游戏页面点「反馈」告诉我们。", "Is something on this page wrong or out of date? Tell us with the feedback button on the game page."),
  more: pair("相关攻略", "More guides"),
  moreArticles: pair("更多开发日志", "More from the devlog"),
  copyright: pair("© 2026 game-lab", "© 2026 game-lab"),
  nav: {
    "/": pair("游戏", "Games"),
    "/guides/": GUIDES,
    "/articles/": ARTICLES,
    "/about": pair("关于", "About"),
    "/contact": pair("联系", "Contact"),
  },
  footer: {
    "/": pair("游戏", "Games"),
    "/guides/": GUIDES,
    "/articles/": ARTICLES,
    "/about": pair("关于", "About"),
    "/contact": pair("联系", "Contact"),
    "/terms": pair("使用条款", "Terms"),
    "/privacy": pair("隐私政策", "Privacy"),
  },
  index: {
    title: pair("攻略与玩法说明 · game-lab｜tot.hk", "Guides & Mechanics · game-lab on tot.hk"),
    description: pair("game-lab 八款浏览器小游戏各自的攻略：操作、上手步骤、规则讲解、一览表、游戏对比与常见问题。", "A guide for each of the eight browser games on game-lab: controls, first steps, rules, reference tables, side-by-side comparison, and FAQs."),
    h1: pair("攻略与玩法说明", "Guides & Mechanics"),
    lead: pair("每款游戏一页：操作、上手步骤、规则讲解、一览表和常见问题。页面跟着线上版本更新，玩游戏时可以开着对照。", "One page per game: controls, first steps, core rules, reference tables, and questions. Every page tracks the live version so you can keep it open while playing."),
    compareH: pair("八款游戏速览对比", "Side-by-side comparison"),
    compareIntro: pair("按类型、操控方式和单局时长快速挑一款适合你当前时间的游戏。", "Pick a game by genre, input style, and how much time you have."),
    compareTable: {
      caption: pair("全站八款浏览器游戏一览", "All eight browser games at a glance"),
      head: [
        pair("游戏", "Game"),
        pair("类型", "Genre"),
        pair("操控", "Controls"),
        pair("单局时长", "Session"),
        pair("核心看点", "What makes it tick"),
      ],
      rows: [
        [pair("<a href=\"/guides/zombie-attack/\">草坪防守</a>", "<a href=\"/guides/zombie-attack/\">Zombie Attack</a>"), pair("草坪塔防", "Lawn tower defense"), pair("鼠标 / 触屏", "Mouse or touch"), pair("5–6 分钟", "5–6 min"), pair("13 种植物选 8 张卡，固定 12 波路线可反复复盘", "Pick 8 of 13 plants against a fixed 12-wave choreography")],
        [pair("<a href=\"/guides/spirehold/\">Spirehold</a>", "<a href=\"/guides/spirehold/\">Spirehold</a>"), pair("塔防 + 牌组", "Deckbuilding TD"), pair("鼠标 / 触屏", "Mouse or touch"), pair("10–15 分钟", "10–15 min"), pair("四系可升级防御塔配合回合能量手牌与遗物", "Four upgradeable tower lines paired with turn-based cards and relics")],
        [pair("<a href=\"/guides/heroes-rise/\">英雄崛起</a>", "<a href=\"/guides/heroes-rise/\">Heroes Rise</a>"), pair("5v5 单机 MOBA", "Solo 5v5 MOBA"), pair("键鼠 / 双摇杆", "Mouse+keys / touch"), pair("8–12 分钟", "8–12 min"), pair("1 名玩家与 9 个 AI 三路推塔，无排位压力", "One player and nine AI bots on a three-lane map, zero queue wait")],
        [pair("<a href=\"/guides/tank-rally/\">坦克拉力</a>", "<a href=\"/guides/tank-rally/\">Tank Rally</a>"), pair("3D 道具竞速", "3D combat racing"), pair("键盘+鼠标 / 触屏", "Keys+mouse / touch"), pair("3–4 分钟", "3–4 min"), pair("六辆坦克跑三圈，炮击减速、按名次分配的道具与东侧近路", "Six tanks, three laps, rank-aware items, and a 42 m east gully shortcut")],
        [pair("<a href=\"/guides/drift-circuit/\">漂移环道</a>", "<a href=\"/guides/drift-circuit/\">Drift Circuit</a>"), pair("街机漂移竞速", "Arcade drift racing"), pair("键盘 / 触屏", "Keyboard / touch"), pair("2–4 分钟", "2–4 min"), pair("四张主题赛道，漂移集气接小喷、双喷与氮气", "Four tracks with drift-charge mini-boosts, double-boosts, and nitro")],
        [pair("<a href=\"/guides/cargo-deck/\">货舱甲板</a>", "<a href=\"/guides/cargo-deck/\">Cargo Deck</a>"), pair("第一人称射击", "First-person shooter"), pair("键鼠 / 触屏", "Mouse+keys / touch"), pair("3–5 分钟", "3–5 min"), pair("货轮甲板 V 字集装箱对称图，四档 AI 与程序化枪声", "Symmetric cargo-deck map, four bot tiers, and synthesized gun audio")],
        [pair("<a href=\"/guides/bounce-hero/\">弹射小英雄</a>", "<a href=\"/guides/bounce-hero/\">Bounce Hero</a>"), pair("弹射肉鸽射击", "Ricochet roguelite"), pair("拖拽瞄准", "Drag to aim"), pair("5–10 分钟", "5–10 min"), pair("物理反弹清场、20 个递进关卡与局内技能构筑", "Multi-wall ricochet volleys, 20 stages, and mid-run skill cards")],
        [pair("<a href=\"/guides/pelican-bike/\">鹈鹕骑自行车</a>", "<a href=\"/guides/pelican-bike/\">Pelican Bike</a>"), pair("3D 海岸骑行", "3D coastal cycling"), pair("键盘 / 触屏", "Keyboard / touch"), pair("随开随停", "Drop-in, any length"), pair("零外部贴图的程序化 3D 世界、抓鱼连击与 19 项成就", "Texture-free procedural 3D world, fish combos, and 19 achievements")],
      ],
    },
    startH: pair("从哪一款开始", "Where to start"),
    startItems: [
      pair("<strong>喜欢动脑布局与资源规划：</strong>先试<a href=\"/guides/zombie-attack/\">草坪防守</a>（5 分钟一局、规则直观），想玩更深的牌组搭配再进<a href=\"/guides/spirehold/\">Spirehold</a>。", "<strong>If you enjoy planning and resource math:</strong> start with <a href=\"/guides/zombie-attack/\">Zombie Attack</a> for a brisk 5-minute puzzle, then step up to <a href=\"/guides/spirehold/\">Spirehold</a> for deck-and-tower synergies."),
      pair("<strong>想立刻上手来一把快的：</strong><a href=\"/guides/drift-circuit/\">漂移环道</a>和<a href=\"/guides/tank-rally/\">坦克拉力</a>三分钟就能跑完一场；喜欢瞄准手感的可以试试<a href=\"/guides/bounce-hero/\">弹射小英雄</a>或<a href=\"/guides/cargo-deck/\">货舱甲板</a>。", "<strong>If you want a quick three-minute match:</strong> jump into <a href=\"/guides/drift-circuit/\">Drift Circuit</a> or <a href=\"/guides/tank-rally/\">Tank Rally</a>, or try <a href=\"/guides/bounce-hero/\">Bounce Hero</a> and <a href=\"/guides/cargo-deck/\">Cargo Deck</a> for aiming challenges."),
      pair("<strong>想看游戏背后的算法与平衡设计：</strong>我们把程序化建模、经济数学、WebGPU 架构和 AI 设计记在了<a href=\"/articles/\">开发日志</a>里。", "<strong>If you want the design and engineering story:</strong> read the <a href=\"/articles/\">Devlog</a> for deep dives on procedural 3D, economy math, WebGPU architecture, and browser MOBA AI."),
    ],
    aboutH: pair("关于这些攻略", "About these guides"),
    about: pair("攻略里的数值、冷却和出怪表都对照游戏当前源码核对过。如果发现写错或线上版本已经改动，可以在对应游戏页面右下角点「反馈」提醒我们修订。", "Every number, cooldown, and wave table here is verified against the current game source. If a live balance patch leaves a detail out of date, use the feedback button on that game's page."),
    aboutLink: pair("了解 game-lab 本身", "About game-lab itself"),
  },
  articlesIndex: {
    title: pair("开发日志与设计笔记 · game-lab｜tot.hk", "Devlog & Design Notes · game-lab on tot.hk"),
    description: pair("game-lab 的原创开发日志与设计笔记：拆解浏览器 3D 程序化渲染、塔防经济数学、WebGPU 竞速架构、牌组协同与 5v5 MOBA AI。", "Original devlog and design notes from game-lab: procedural 3D without textures, tower-defense economy math, WebGPU browser racing, deck-tower synergy, and solo 5v5 MOBA AI."),
    h1: pair("开发日志与设计笔记", "Devlog & Design Notes"),
    lead: pair("每款小游戏背后都有一组真实的取舍：怎么在不加载贴图的情况下做出海浪与围巾、为什么草坪防守只给 8 个种子槽、WebGPU 怎么在浏览器里稳住帧率。这里记录我们在开发和调优 game-lab 时的实测经验与设计拆解。", "Behind each game sits a concrete set of trade-offs: rendering ocean waves and cloth with zero textures, pacing a 12-wave economy around 8 seed slots, or running a 5v5 MOBA with nine local bots. These notes document the design and engineering decisions directly from the codebase."),
    moreH: pair("边看边玩", "Play alongside the notes"),
    moreBody: pair("每篇日志都对应一款可以立刻在浏览器里打开实测的游戏。想查具体键位与数值表，请前往<a href=\"/guides/\">攻略与玩法说明</a>；想了解站点更新历程，请看<a href=\"/about\">关于 game-lab</a>。", "Every post maps to a live game you can test right in your browser. For full control tables and reference stats, visit the <a href=\"/guides/\">Guides</a>, or check the <a href=\"/about\">About</a> page for site milestones."),
  },
};

const cjkCount = (s) => (s.match(CJK) || []).length;
const esc = (s) => String(s).replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;");
const forScript = (v) => JSON.stringify(v).replace(/</g, "\\u003c");
const isPair = (v) => v !== null && typeof v === "object" && typeof v.zh === "string" && typeof v.en === "string";
const entityFree = (s) => s.replace(/&[a-z#0-9]+;/gi, "").trim();

export const localizeHref = (href, locale) => {
  if (EXTERNAL_HREFS.has(href) || locale !== "en") return href;
  const [, p, suffix] = /^([^?#]*)(.*)$/.exec(href);
  if (p === "/") return `/en/${suffix}`;
  if (
    BILINGUAL_EXACT.has(p) ||
    p === "/guides/" || /^\/guides\/[^/]+\/$/.test(p) ||
    p === "/articles/" || /^\/articles\/[^/]+\/$/.test(p)
  ) {
    return `/en${p}${suffix}`;
  }
  return href;
};

const renderInline = (s, locale) =>
  String(s).replace(/<a href="([^"]+)">/g, (_, raw) => {
    if (EXTERNAL_HREFS.has(raw)) return `<a href="${raw}" rel="noopener">`;
    const local = raw.startsWith(SITE) ? raw.slice(SITE.length) || "/" : raw;
    return `<a href="${localizeHref(local, locale)}">`;
  });

/**
 * Walk the inline markup of one string and return its text without the tags.
 * Only strong, em, kbd, a, br and code pass, with no attribute at all except
 * one double-quoted href on a link, and every opened tag must close. A link
 * must point at a clean site path (or an explicitly allowlisted Google policy
 * URL): Cloudflare Pages answers /about.html with a redirect to /about, so a
 * .html link is a redirect on every click. Pass null for `where` to strip a
 * string without reporting.
 */
const readMarkup = (s, where, problems, internal) => {
  const bad = (m) => problems?.push(`${where}: ${m}`);
  const open = [];
  let text = "";
  for (let at = 0; at < s.length;) {
    const lt = s.indexOf("<", at);
    if (lt < 0) { text += s.slice(at); break; }
    text += s.slice(at, lt);
    const gt = s.indexOf(">", lt);
    if (gt < 0) { bad(`"<" opens a tag that never ends, near ${s.slice(lt, lt + 24)}`); break; }
    const tag = s.slice(lt + 1, gt).trim();
    const body = (tag.startsWith("/") ? tag.slice(1) : tag).trim();
    const name = body.split(/\s/, 1)[0].toLowerCase();
    const attrs = body.slice(name.length).replace(/\/\s*$/, "").trim();
    at = gt + 1;
    if (!INLINE_TAGS.includes(name)) { bad(`<${name}> is not allowed; inline markup is ${INLINE_TAGS.join(", ")}`); continue; }
    if (tag.startsWith("/")) {
      if (attrs) bad(`</${name}> carries attributes`);
      if (open.pop() !== name) bad(`</${name}> closes nothing that is open`);
      continue;
    }
    if (name === "br") { if (attrs) bad(`<br> carries attributes`); continue; }
    open.push(name);
    if (name !== "a") { if (attrs) bad(`<${name}> carries attributes`); continue; }
    const href = /^href="([^"]*)"$/.exec(attrs);
    if (!href) { bad(`a link carries exactly one href="…" and nothing else, got ${attrs || "no attributes"}`); continue; }
    if (EXTERNAL_HREFS.has(href[1])) continue;
    const rawTarget = href[1].startsWith(SITE) ? href[1].slice(SITE.length) : href[1];
    const target = rawTarget === "" ? "/" : rawTarget;
    const clean = target.split(/[?#]/, 1)[0];
    if (!(target === "/" || /^\/[^/]/.test(target)) || /\/\.{1,2}(\/|$)/.test(target)) bad(`href must be a site path, got ${href[1]}`);
    else if (/\.html?$/i.test(clean)) bad(`link to the clean URL, not the .html file: Cloudflare Pages redirects ${clean}`);
    else internal?.push(clean);
  }
  if (open.length) bad(`<${open[open.length - 1]}> is never closed`);
  return text;
};

const plain = (s) => entityFree(readMarkup(String(s), null, null, null));

/** Check one pair and collect the site-internal links it carries. */
const see = (t, where, problems, internal, sameOk = false) => {
  if (!isPair(t)) { problems.push(`${where}: not a {zh, en} pair`); return; }
  const zh = entityFree(readMarkup(t.zh, where, problems, internal));
  const en = entityFree(readMarkup(t.en, where, problems, internal));
  if (!zh) problems.push(`${where}: zh is empty`);
  if (!en) problems.push(`${where}: en is empty`);
  if (cjkCount(t.en)) problems.push(`${where}: en still contains Chinese`);
  if (!sameOk && cjkCount(zh) && zh === en) problems.push(`${where}: zh and en are identical`);
};

const pairsOf = (v, out = []) => {
  if (isPair(v)) out.push(v);
  else if (v && typeof v === "object") Object.values(v).forEach((x) => pairsOf(x, out));
  return out;
};

const sizeOf = (roots) => {
  const pairs = roots.flatMap((root) => pairsOf(root));
  return {
    zh: pairs.reduce((n, p) => n + cjkCount(plain(p.zh)), 0),
    en: pairs.reduce((n, p) => n + (plain(p.en).match(/[A-Za-z][A-Za-z'-]+/g) ?? []).length, 0),
  };
};

/** Append every problem to `problems` and every internal link to `internal`; return the page's size. */
const validate = (doc, file, problems, internal) => {
  const bad = (m) => problems.push(`${file}: ${m}`);
  const t = (v, where, sameOk) => see(v, `${file}: ${where}`, problems, internal, sameOk);
  const limits = LIMITS[doc?.kind];
  if (!limits) { bad("kind must be guide, article, about, contact, terms or privacy"); return { zh: 0, en: 0 }; }
  const tomorrow = new Date(Date.now() + 86400000).toISOString().slice(0, 10);
  const hasValidUpdated = /^\d{4}-\d{2}-\d{2}$/.test(doc.updated ?? "");
  if (doc.kind === "guide") {
    if (!gameOf(doc.slug)) bad(`slug must be a game, got ${doc.slug}`);
  } else if (doc.kind === "article") {
    if (typeof doc.slug !== "string" || !/^[a-z][a-z0-9-]*$/.test(doc.slug)) bad(`article slug must be kebab-case, got ${doc.slug}`);
    if (doc.game !== undefined && !gameOf(doc.game)) bad(`article game must be a game in GAMES, got ${doc.game}`);
    if (doc.published === undefined) bad("published must be YYYY-MM-DD");
  } else if (doc.slug !== doc.kind) {
    bad(`slug must be ${doc.kind}, got ${doc.slug}`);
  }
  if (!hasValidUpdated) bad("updated must be YYYY-MM-DD");
  else if (doc.updated > tomorrow) bad(`updated is in the future: ${doc.updated}`);
  if (doc.published !== undefined) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(doc.published)) bad("published must be YYYY-MM-DD");
    else if (doc.published > tomorrow) bad(`published is in the future: ${doc.published}`);
    else if (hasValidUpdated && doc.published > doc.updated) bad(`published (${doc.published}) cannot be after updated (${doc.updated})`);
  }

  for (const field of ["title", "description", "h1", "lead"]) t(doc[field], field);
  if (isPair(doc.title) && [...plain(doc.title.zh)].length > 60) bad("title is over 60 characters");
  if (isPair(doc.title) && [...plain(doc.title.en)].length > 75) bad("en title is over 75 characters");
  if (isPair(doc.description) && !(cjkCount(doc.description.zh) >= 30 && [...plain(doc.description.zh)].length <= 110)) {
    bad("description must be 30-110 characters");
  }
  if (isPair(doc.description) && !([...plain(doc.description.en)].length >= 50 && [...plain(doc.description.en)].length <= 165)) {
    bad("en description must be 50-165 characters");
  }

  if (!Array.isArray(doc.sections) || doc.sections.length < limits.sections) bad(`needs at least ${limits.sections} sections`);
  const ids = new Set();
  for (const [i, s] of (Array.isArray(doc.sections) ? doc.sections : []).entries()) {
    const at = `sections[${i}]`;
    if (typeof s?.id !== "string" || !/^[a-z][a-z0-9-]*$/.test(s.id)) bad(`${at}: id must be kebab-case`);
    else if (RESERVED_IDS.has(s.id) || ids.has(s.id)) bad(`${at}: duplicate or reserved id ${s.id}`);
    ids.add(s?.id);
    t(s?.h2, `${at}.h2`);
    let notes = 0;
    for (const [j, b] of (Array.isArray(s?.blocks) ? s.blocks : []).entries()) {
      const keys = Object.keys(b ?? {});
      const type = keys[0];
      const body = b?.[type];
      const here = `${at}.blocks[${j}]`;
      if (keys.length !== 1 || !BLOCK_TYPES.includes(type)) { bad(`${here}: must be exactly one of ${BLOCK_TYPES.join(", ")}`); continue; }
      if (type === "table") {
        if (!Array.isArray(body?.head) || !body.head.length || !Array.isArray(body.rows) || !body.rows.length) { bad(`${here}: table needs a head and at least one row`); continue; }
        if (body.caption !== undefined) t(body.caption, `${here}.caption`);
        body.head.forEach((cell, c) => t(cell, `${here}.head[${c}]`));
        for (const [r, row] of body.rows.entries()) {
          if (!Array.isArray(row) || row.length !== body.head.length) { bad(`${here}.rows[${r}]: expected ${body.head.length} cells`); continue; }
          row.forEach((cell, c) => t(cell, `${here}.rows[${r}][${c}]`, true));
        }
      } else {
        const items = type === "ul" || type === "ol" ? body : [body];
        if (!Array.isArray(items) || !items.length) { bad(`${here}: ${type} must be a list with at least one item`); continue; }
        items.forEach((item, k) => t(item, `${here}[${k}]`));
        if (type === "note" && ++notes > 1) bad(`${at}: more than one note`);
      }
    }
  }

  if (doc.kind === "guide") {
    if (!Array.isArray(doc.faq?.items) || doc.faq.items.length < 5) bad("a guide needs at least 5 FAQ items");
    else {
      t(doc.faq.h2, "faq.h2");
      doc.faq.items.forEach((item, i) => { t(item?.q, `faq.items[${i}].q`); t(item?.a, `faq.items[${i}].a`); });
    }
    if (!Array.isArray(doc.info?.rows) || !doc.info.rows.length) bad("a guide needs an info table");
    else {
      t(doc.info.h2, "info.h2");
      doc.info.rows.forEach(([k, v], i) => { t(k, `info.rows[${i}][0]`, true); t(v, `info.rows[${i}][1]`, true); });
    }
  }

  const { zh, en } = sizeOf([doc]);
  if (zh < limits.zh) bad(`${zh} Chinese characters, the floor is ${limits.zh}`);
  return { zh, en };
};

/** Locale-bound HTML emitter (no runtime DOM-swapping dictionary needed). */
class View {
  constructor(locale) { this.locale = locale; }
  text(t) { return renderInline(t[this.locale], this.locale); }
  el(tag, t, attrs = "") {
    return `<${tag}${attrs ? ` ${attrs}` : ""}>${this.text(t)}</${tag}>`;
  }
  attr(name, t) {
    return `${name}="${esc(plain(t[this.locale]))}"`;
  }
  href(raw) {
    return localizeHref(raw, this.locale);
  }
}

const linkList = (items, current, view) => items.map(([href, label]) =>
  `<a href="${view.href(href)}"${href === current ? ' aria-current="page"' : ""}>${view.text(label)}</a>`).join("");
const list = (tag, items, view) => `<${tag}>${items.map((item) => `<li>${view.text(item)}</li>`).join("")}</${tag}>`;

const table = ({ caption, head, rows }, view) => `<div class="table"><table>${caption ? view.el("caption", caption) : ""}` +
  `<thead><tr>${head.map((cell) => `<th scope="col">${view.text(cell)}</th>`).join("")}</tr></thead>` +
  `<tbody>${rows.map((row) => `<tr>${row.map((cell) => `<td>${view.text(cell)}</td>`).join("")}</tr>`).join("")}</tbody></table></div>`;

const facts = (rows, view) => `<div class="table"><table><tbody>${rows.map(([k, v]) =>
  `<tr><th scope="row">${view.text(k)}</th><td>${view.text(v)}</td></tr>`).join("")}</tbody></table></div>`;

const blocks = (items, view) => items.map((b) => {
  const [type, value] = Object.entries(b)[0];
  if (type === "p" || type === "h3") return view.el(type, value);
  if (type === "note") return view.el("div", value, 'class="note" role="note"');
  if (type === "table") return table(value, view);
  return list(type, value, view);
});

const localeScript = (locale) => `<script>
(function () {
  var KEY = "gl.locale";
  function save(l) { try { window.localStorage.setItem(KEY, l); } catch (e) {} }
  var zh = document.getElementById("set-zh");
  var en = document.getElementById("set-en");
  if (zh) zh.addEventListener("click", function () { save("zh"); });
  if (en) en.addEventListener("click", function () { save("en"); });
  var play = document.querySelector(".play");
  if (play) play.addEventListener("click", function () { save(${forScript(locale)}); });
})();
</script>`;

/**
 * Render one static page for `locale` ("zh" | "en").
 * `zhPath` is the root-relative clean URL for zh (e.g. "/guides/zombie-attack/", "/about").
 */
const layout = ({ locale, palette, type, title, description, zhPath, imagePath, current, crumbs, ld, toc = [], intro, main }) => {
  const view = new View(locale);
  const enPath = localizeHref(zhPath, "en");
  const zhUrl = `${SITE}${zhPath}`;
  const enUrl = `${SITE}${enPath}`;
  const url = locale === "en" ? enUrl : zhUrl;
  const htmlLang = locale === "en" ? "en" : "zh-CN";
  const ogLocale = locale === "en" ? "en_US" : "zh_CN";
  const ogAltLocale = locale === "en" ? "zh_CN" : "en_US";
  const imgUrl = `${SITE}${imagePath}`;
  const crumbsHtml = crumbs.map((c, i) => (i === crumbs.length - 1
    ? `<span>${view.text(c)}</span>`
    : `<a href="${view.href(c.href ?? "/")}">${view.text(c)}</a>`)).join(" › ");
  const tocHtml = toc.length >= 3
    ? `<nav class="toc" aria-labelledby="toc-h"><p id="toc-h">${view.text(CHROME.toc)}</p>` +
      `<ol>${toc.map(([id, label]) => `<li><a href="#${id}">${view.text(label)}</a></li>`).join("")}</ol></nav>`
    : "";
  return `<!doctype html>
<html lang="${htmlLang}"${palette ? ` data-game="${palette}"` : ""}>
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(plain(title[locale]))}</title>
<meta name="description" content="${esc(plain(description[locale]))}">
<link rel="canonical" href="${url}">
<link rel="alternate" hreflang="zh" href="${zhUrl}">
<link rel="alternate" hreflang="zh-CN" href="${zhUrl}">
<link rel="alternate" hreflang="en" href="${enUrl}">
<link rel="alternate" hreflang="x-default" href="${enUrl}">
<meta property="og:type" content="${type}">
<meta property="og:url" content="${url}">
<meta property="og:title" content="${esc(plain(title[locale]))}">
<meta property="og:description" content="${esc(plain(description[locale]))}">
<meta property="og:image" content="${imgUrl}">
<meta property="og:image:width" content="1280">
<meta property="og:image:height" content="720">
<meta property="og:site_name" content="game-lab">
<meta property="og:locale" content="${ogLocale}">
<meta property="og:locale:alternate" content="${ogAltLocale}">
<meta name="twitter:card" content="summary_large_image">
<meta name="twitter:title" content="${esc(plain(title[locale]))}">
<meta name="twitter:description" content="${esc(plain(description[locale]))}">
<meta name="twitter:image" content="${imgUrl}">
<link rel="icon" type="image/svg+xml" href="/favicon.svg">
<link rel="icon" href="/favicon.ico" sizes="48x48">
<link rel="stylesheet" href="/page.css">
<script type="application/ld+json">${forScript({ "@context": "https://schema.org", "@graph": [
  {
    "@type": "BreadcrumbList",
    itemListElement: crumbs.map((c, i) => ({
      "@type": "ListItem",
      position: i + 1,
      name: plain(c[locale]),
      item: c.href ? `${SITE}${view.href(c.href)}` : url,
    })),
  },
  ...ld(url, htmlLang),
] })}</script>
</head>
<body>
<a class="skip" href="#main">${view.text(CHROME.skip)}</a>
<header class="mast">
<a class="mark" href="${view.href("/")}">game-lab</a>
<nav class="nav" ${view.attr("aria-label", CHROME.siteNav)}>${linkList(Object.entries(CHROME.nav), current, view)}</nav>
<div class="lang" ${view.attr("aria-label", CHROME.lang)}>
<a id="set-zh" href="${zhPath}"${locale === "zh" ? ' aria-current="page"' : ""}>中文</a>
<a id="set-en" href="${enPath}"${locale === "en" ? ' aria-current="page"' : ""}>English</a>
</div>
</header>
<main id="main" class="wrap">
<nav class="crumbs" ${view.attr("aria-label", CHROME.crumbs)}>${crumbsHtml}</nav>
${intro(view)}
${tocHtml}
${main(view)}
</main>
<footer class="foot">
<nav ${view.attr("aria-label", CHROME.footerNav)}>${linkList(Object.entries(CHROME.footer), "", view)}</nav>
${view.el("p", CHROME.copyright)}
</footer>
${localeScript(locale)}
</body>
</html>
`;
};

const publisher = { "@type": "Organization", name: "game-lab", url: `${SITE}/` };
const stamp = (date) => pair(`更新于 ${date}`, `Updated ${date}`);
const articleStamp = (published, updated) => (published === updated
  ? pair(`发布于 ${published}`, `Published ${published}`)
  : pair(`发布于 ${published} · 更新于 ${updated}`, `Published ${published} · Updated ${updated}`));

const renderGuidePair = (doc) => {
  const game = gameOf(doc.slug);
  const [slug, palette] = game;
  const zhPath = `/guides/${slug}/`;
  const playUrl = `${SITE}/games/${slug}/`;
  const imagePath = mediaOf(game);
  return ["zh", "en"].map((locale) => {
    const about = {
      "@type": "VideoGame",
      name: locale === "en" ? game[3] : game[2],
      ...(locale === "zh" && game[2] !== game[3] ? { alternateName: game[3] } : {}),
      url: playUrl,
    };
    const html = layout({
      locale,
      palette,
      type: "article",
      title: doc.title,
      description: doc.description,
      zhPath,
      imagePath,
      current: "/guides/",
      crumbs: [CHROME.brand, { ...GUIDES, href: "/guides/" }, guideLabel(game)],
      ld: (url, inLanguage) => [
        {
          ...about,
          isAccessibleForFree: true,
          gamePlatform: "Web browser",
          applicationCategory: "Game",
          operatingSystem: "Any",
          inLanguage: ["zh-CN", "en"],
          image: `${SITE}${imagePath}`,
        },
        {
          "@type": "Article",
          headline: plain(doc.h1[locale]),
          description: plain(doc.description[locale]),
          inLanguage,
          ...(doc.published ? { datePublished: doc.published } : {}),
          dateModified: doc.updated,
          mainEntityOfPage: url,
          author: publisher,
          publisher,
          image: `${SITE}${imagePath}`,
          about,
        },
        {
          "@type": "FAQPage",
          inLanguage,
          mainEntity: doc.faq.items.map((item) => ({
            "@type": "Question",
            name: plain(item.q[locale]),
            acceptedAnswer: { "@type": "Answer", text: plain(item.a[locale]) },
          })),
        },
      ],
      toc: [...doc.sections.map((s) => [s.id, s.h2]), ["faq", doc.faq.h2], ["info", doc.info.h2]],
      intro: (view) => [
        view.el("h1", doc.h1),
        view.el("p", stamp(doc.updated), 'class="meta"'),
        view.el("p", doc.lead, 'class="lead"'),
        `<p class="cta"><a class="play" href="/games/${slug}/">${view.text(CHROME.play(game))}</a></p>`,
        `<figure><img src="${imagePath}" width="1280" height="720" ${view.attr("alt", pair(`${game[2]}游戏画面`, `${game[3]} game screen`))} decoding="async">${view.el("figcaption", CHROME.caption(game))}</figure>`,
      ].join("\n"),
      main: (view) => [
        ...doc.sections.map((s) => `<section id="${s.id}">${view.el("h2", s.h2)}\n${blocks(s.blocks, view).join("\n")}</section>`),
        `<section id="faq">${view.el("h2", doc.faq.h2)}\n${doc.faq.items.map((item) => `${view.el("h3", item.q)}\n${view.el("p", item.a)}`).join("\n")}</section>`,
        `<section id="info">${view.el("h2", doc.info.h2)}\n${facts(doc.info.rows, view)}</section>`,
        `<nav class="more" aria-labelledby="more-h">${view.el("h2", CHROME.more, 'id="more-h"')}<ul>${GAMES.filter((g) => g !== game).map((g) =>
          `<li><a href="${view.href(`/guides/${g[0]}/`)}">${view.text(guideLabel(g))}</a></li>`).join("")}</ul></nav>`,
        view.el("p", CHROME.feedback, 'class="feedback"'),
      ].join("\n"),
    });
    return { html, out: locale === "en" ? `en/guides/${slug}/index.html` : `guides/${slug}/index.html`, locale };
  });
};

/** schema.org has a type for the about and contact pages and none for terms or privacy. */
const DOC_LD = { about: "AboutPage", contact: "ContactPage", terms: "WebPage", privacy: "WebPage" };
const renderDocPair = (doc) => {
  const [zh, en] = LIMITS[doc.kind].label;
  const zhPath = `/${doc.kind}`;
  return ["zh", "en"].map((locale) => {
    const html = layout({
      locale,
      palette: "",
      type: "website",
      title: doc.title,
      description: doc.description,
      zhPath,
      imagePath: DEFAULT_MEDIA,
      current: `/${doc.kind}`,
      crumbs: [CHROME.brand, pair(zh, en)],
      ld: (url, inLanguage) => [{
        "@type": DOC_LD[doc.kind],
        name: plain(doc.h1[locale]),
        description: plain(doc.description[locale]),
        url,
        inLanguage,
      }],
      toc: doc.sections.map((s) => [s.id, s.h2]),
      intro: (view) => [view.el("h1", doc.h1), view.el("p", stamp(doc.updated), 'class="meta"'), view.el("p", doc.lead, 'class="lead"')].join("\n"),
      main: (view) => doc.sections.map((s) => `<section id="${s.id}">${view.el("h2", s.h2)}\n${blocks(s.blocks, view).join("\n")}</section>`).join("\n"),
    });
    return { html, out: locale === "en" ? `en/${doc.kind}.html` : `${doc.kind}.html`, locale };
  });
};

const renderIndexPair = (guides) =>
  ["zh", "en"].map((locale) => {
    const html = layout({
      locale,
      palette: "",
      type: "website",
      title: CHROME.index.title,
      description: CHROME.index.description,
      zhPath: "/guides/",
      imagePath: DEFAULT_MEDIA,
      current: "/guides/",
      crumbs: [CHROME.brand, GUIDES],
      ld: (url, inLanguage) => [{
        "@type": "CollectionPage",
        name: plain(CHROME.index.h1[locale]),
        description: plain(CHROME.index.description[locale]),
        url,
        inLanguage,
      }],
      intro: (view) => [
        view.el("h1", CHROME.index.h1),
        view.el("p", CHROME.index.lead, 'class="lead"'),
        `<ul class="cards">${GAMES.map((game) => {
          const [slug] = game;
          return `<li><a href="${view.href(`/guides/${slug}/`)}"><img src="${mediaOf(game)}" width="1280" height="720" ${view.attr("alt", CHROME.caption(game))} loading="lazy">` +
            `<b>${view.text(guideLabel(game))}</b>${view.el("span", guides.find((g) => g.slug === slug).description)}</a></li>`;
        }).join("")}</ul>`,
      ].join("\n"),
      main: (view) => [
        `<section id="compare">${view.el("h2", CHROME.index.compareH)}\n${view.el("p", CHROME.index.compareIntro)}\n${table(CHROME.index.compareTable, view)}</section>`,
        `<section id="start">${view.el("h2", CHROME.index.startH)}\n${list("ul", CHROME.index.startItems, view)}</section>`,
        `<section id="about">${view.el("h2", CHROME.index.aboutH)}\n${view.el("p", CHROME.index.about)}\n<p><a href="${view.href("/about")}">${view.text(CHROME.index.aboutLink)}</a></p></section>`,
      ].join("\n"),
    });
    return { html, out: locale === "en" ? "en/guides/index.html" : "guides/index.html", locale };
  });

const renderArticlePair = (doc, allArticles) => {
  const game = doc.game ? gameOf(doc.game) : null;
  const palette = game ? game[1] : "";
  const imagePath = game ? mediaOf(game) : DEFAULT_MEDIA;
  const zhPath = `/articles/${doc.slug}/`;
  const others = allArticles.filter((a) => a.slug !== doc.slug);
  return ["zh", "en"].map((locale) => {
    const about = game
      ? {
          "@type": "VideoGame",
          name: locale === "en" ? game[3] : game[2],
          ...(locale === "zh" && game[2] !== game[3] ? { alternateName: game[3] } : {}),
          url: `${SITE}/games/${game[0]}/`,
        }
      : undefined;
    const html = layout({
      locale,
      palette,
      type: "article",
      title: doc.title,
      description: doc.description,
      zhPath,
      imagePath,
      current: "/articles/",
      crumbs: [CHROME.brand, { ...ARTICLES, href: "/articles/" }, doc.h1],
      ld: (url, inLanguage) => [{
        "@type": "Article",
        headline: plain(doc.h1[locale]),
        description: plain(doc.description[locale]),
        inLanguage,
        datePublished: doc.published,
        dateModified: doc.updated,
        mainEntityOfPage: url,
        author: publisher,
        publisher,
        image: `${SITE}${imagePath}`,
        ...(about ? { about } : {}),
      }],
      toc: doc.sections.map((s) => [s.id, s.h2]),
      intro: (view) => [
        view.el("h1", doc.h1),
        view.el("p", articleStamp(doc.published, doc.updated), 'class="meta"'),
        view.el("p", doc.lead, 'class="lead"'),
        ...(game ? [
          `<p class="cta"><a class="play" href="/games/${game[0]}/">${view.text(CHROME.play(game))}</a> · <a href="${view.href(`/guides/${game[0]}/`)}">${view.text(CHROME.readGuide(game))}</a></p>`,
          `<figure><img src="${imagePath}" width="1280" height="720" ${view.attr("alt", pair(`${game[2]}游戏画面`, `${game[3]} game screen`))} decoding="async">${view.el("figcaption", CHROME.caption(game))}</figure>`,
        ] : []),
      ].join("\n"),
      main: (view) => [
        ...doc.sections.map((s) => `<section id="${s.id}">${view.el("h2", s.h2)}\n${blocks(s.blocks, view).join("\n")}</section>`),
        ...(others.length ? [
          `<nav class="more" aria-labelledby="more-h">${view.el("h2", CHROME.moreArticles, 'id="more-h"')}<ul>${others.map((a) =>
            `<li><a href="${view.href(`/articles/${a.slug}/`)}">${view.text(a.h1)}</a></li>`).join("")}</ul></nav>`,
        ] : []),
        view.el("p", CHROME.feedback, 'class="feedback"'),
      ].join("\n"),
    });
    return { html, out: locale === "en" ? `en/articles/${doc.slug}/index.html` : `articles/${doc.slug}/index.html`, locale };
  });
};

const renderArticlesIndexPair = (articles) =>
  ["zh", "en"].map((locale) => {
    const html = layout({
      locale,
      palette: "",
      type: "website",
      title: CHROME.articlesIndex.title,
      description: CHROME.articlesIndex.description,
      zhPath: "/articles/",
      imagePath: DEFAULT_MEDIA,
      current: "/articles/",
      crumbs: [CHROME.brand, ARTICLES],
      ld: (url, inLanguage) => [{
        "@type": "CollectionPage",
        name: plain(CHROME.articlesIndex.h1[locale]),
        description: plain(CHROME.articlesIndex.description[locale]),
        url,
        inLanguage,
      }],
      intro: (view) => [
        view.el("h1", CHROME.articlesIndex.h1),
        view.el("p", CHROME.articlesIndex.lead, 'class="lead"'),
        `<ul class="cards">${articles.map((a) => {
          const game = a.game ? gameOf(a.game) : null;
          const img = game ? mediaOf(game) : DEFAULT_MEDIA;
          const alt = game ? CHROME.caption(game) : a.h1;
          return `<li><a href="${view.href(`/articles/${a.slug}/`)}"><img src="${img}" width="1280" height="720" ${view.attr("alt", alt)} loading="lazy">` +
            `<b>${view.text(a.h1)}</b><span>${esc(a.published)} · ${view.text(a.description)}</span></a></li>`;
        }).join("")}</ul>`,
      ].join("\n"),
      main: (view) => `<section id="more">${view.el("h2", CHROME.articlesIndex.moreH)}\n${view.el("p", CHROME.articlesIndex.moreBody)}</section>`,
    });
    return { html, out: locale === "en" ? "en/articles/index.html" : "articles/index.html", locale };
  });

/**
 * Validate and write every content page in both zh and en. Throws, and writes
 * nothing, when a page fails its gate, a game has no guide or is missing from
 * GAMES, or a page links to a path the deploy tree does not have.
 */
export const renderContent = ({ contentDir, outDir }) => {
  const problems = [];
  const internal = [];
  const pages = [];
  const stats = [];
  const guides = [];
  const articles = [];
  const slugs = new Set();
  const articleSlugs = new Set();
  const articlesDir = path.join(contentDir, "articles");
  const articleSources = fs.existsSync(articlesDir)
    ? fs.readdirSync(articlesDir).filter((f) => f.endsWith(".json")).sort().map((f) => `articles/${f}`)
    : [];
  const sources = [
    ...fs.readdirSync(path.join(contentDir, "guides")).filter((f) => f.endsWith(".json")).sort().map((f) => `guides/${f}`),
    ...articleSources,
    ...Object.keys(LIMITS).filter((k) => k !== "guide" && k !== "article").map((k) => `${k}.json`),
  ];
  const articleSizes = new Map();
  for (const rel of sources) {
    let doc;
    try { doc = JSON.parse(fs.readFileSync(path.join(contentDir, rel), "utf8")); }
    catch (e) { problems.push(`${rel}: ${e.message}`); continue; }
    if (doc?.kind === "guide") {
      if (slugs.has(doc.slug)) problems.push(`${rel}: another guide already covers ${doc.slug}`);
      slugs.add(doc.slug);
    } else if (doc?.kind === "article") {
      const expectedSlug = path.basename(rel, ".json");
      if (doc.slug !== expectedSlug) problems.push(`${rel}: slug ${doc.slug} must match filename ${expectedSlug}`);
      if (articleSlugs.has(doc.slug)) problems.push(`${rel}: duplicate article slug ${doc.slug}`);
      articleSlugs.add(doc.slug);
    }
    const failed = problems.length;
    const size = validate(doc, rel, problems, internal);
    if (problems.length > failed) continue;
    if (doc.kind === "guide") {
      guides.push(doc);
      const rendered = renderGuidePair(doc);
      pages.push(...rendered);
      for (const r of rendered) stats.push({ out: r.out, locale: r.locale, ...size });
    } else if (doc.kind === "article") {
      articles.push(doc);
      articleSizes.set(doc.slug, size);
    } else {
      const rendered = renderDocPair(doc);
      pages.push(...rendered);
      for (const r of rendered) stats.push({ out: r.out, locale: r.locale, ...size });
    }
  }
  articles.sort((a, b) => b.published.localeCompare(a.published) || a.slug.localeCompare(b.slug));
  for (const doc of articles) {
    const rendered = renderArticlePair(doc, articles);
    pages.push(...rendered);
    const size = articleSizes.get(doc.slug);
    for (const r of rendered) stats.push({ out: r.out, locale: r.locale, ...size });
  }
  for (const game of GAMES) {
    const [slug] = game;
    if (!slugs.has(slug)) problems.push(`guides/${slug}.json: missing. Every game needs a guide.`);
    if (!fs.existsSync(path.join(outDir, mediaOf(game)))) problems.push(`${mediaOf(game)}: missing from the deploy tree`);
  }
  const gamesDir = path.join(outDir, "games");
  if (fs.existsSync(gamesDir)) {
    for (const entry of fs.readdirSync(gamesDir, { withFileTypes: true })) {
      if (entry.isDirectory() && !gameOf(entry.name)) problems.push(`games/${entry.name}: built, but not listed in GAMES, so it has no guide`);
    }
  }
  if (!problems.length) {
    const idxSize = sizeOf([CHROME.index, ...guides.map((g) => g.description)]);
    for (const r of renderIndexPair(guides)) {
      pages.push(r);
      stats.push({ out: r.out, locale: r.locale, ...idxSize });
    }
    if (articles.length) {
      const artIdxSize = sizeOf([CHROME.articlesIndex, ...articles.map((a) => [a.h1, a.description])]);
      for (const r of renderArticlesIndexPair(articles)) {
        pages.push(r);
        stats.push({ out: r.out, locale: r.locale, ...artIdxSize });
      }
    }
  }
  const planned = new Set(pages.map((p) => p.out));
  const exists = (rel) => planned.has(rel) ||
    fs.statSync(path.join(outDir, rel), { throwIfNoEntry: false })?.isFile() === true;
  for (const href of internal) {
    for (const target of new Set([href, localizeHref(href, "en")])) {
      const base = target.endsWith("/") ? `${target}index.html` : target;
      const cleanRel = base.replace(/^\//, "");
      if (!exists(cleanRel) && !exists(`${cleanRel}.html`)) problems.push(`broken internal link: ${target}`);
    }
  }
  if (problems.length) throw new Error(`content pages failed their gate:\n  ${problems.join("\n  ")}`);
  for (const { out, html } of pages) {
    fs.mkdirSync(path.dirname(path.join(outDir, out)), { recursive: true });
    fs.writeFileSync(path.join(outDir, out), html);
  }
  fs.copyFileSync(path.join(contentDir, "page.css"), path.join(outDir, "page.css"));
  return stats;
};
