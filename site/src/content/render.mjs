import fs from "node:fs";
import path from "node:path";

/**
 * Render the content pages into site/dist: one guide per game, a guide index,
 * and the about / contact / terms pages. Source is site/src/content/*.json,
 * where every string is a {zh, en} pair: zh ships as the static markup, en as
 * an inline dictionary swapped in by the page's own script.
 *
 * The content gate lives here on purpose. AdSense rejected the site for
 * "low value content" while it had ten URLs and nothing but the games, so a
 * page that is thin, half-translated, or links to nothing fails the build
 * instead of shipping.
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
const LIMITS = {
  guide: { zh: 1500, sections: 6, label: ["攻略", "Guides"] },
  about: { zh: 900, sections: 3, label: ["关于", "About"] },
  contact: { zh: 500, sections: 2, label: ["联系", "Contact"] },
  terms: { zh: 900, sections: 4, label: ["使用条款", "Terms"] },
};
const BLOCK_TYPES = ["p", "h3", "ul", "ol", "table", "note"];
const RESERVED_IDS = new Set(["main", "faq", "info", "more-h", "set-zh", "set-en", "toc-h"]);
const CJK = /[\u4e00-\u9fff]/g;
const INLINE_TAGS = ["strong", "em", "kbd", "a", "br", "code"];
const FAVICON = "data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 32 32'%3E%3Crect width='32' height='32' rx='7' fill='%23143018'/%3E%3Ccircle cx='16' cy='16' r='8.5' fill='none' stroke='%23f2c14e' stroke-width='3'/%3E%3Ccircle cx='16' cy='16' r='3' fill='%23f2c14e'/%3E%3C/svg%3E";

const pair = (zh, en) => ({ zh, en });
const gameOf = (slug) => GAMES.find(([s]) => s === slug);
const guideLabel = ([, , zh, en]) => pair(`${zh}攻略`, `${en} guide`);
const GUIDES = pair("攻略", "Guides");
const CHROME = {
  brand: pair("game-lab", "game-lab"),
  skip: pair("跳到正文", "Skip to content"),
  lang: pair("语言", "Language"),
  siteNav: pair("站内导航", "Site"),
  crumbs: pair("面包屑", "Breadcrumb"),
  footer: pair("页脚导航", "Footer"),
  toc: pair("本页目录", "On this page"),
  play: ([, , zh, en]) => pair(`开玩《${zh}》`, `Play ${en}`),
  caption: ([, , zh, en]) => pair(`《${zh}》画面`, `${en} in play`),
  feedback: pair("这一页有错或已经过时？在游戏页面点「反馈」告诉我们。", "Is something on this page wrong or out of date? Tell us with the feedback button on the game page."),
  more: pair("相关攻略", "More guides"),
  copyright: pair("© 2026 game-lab", "© 2026 game-lab"),
  nav: {
    "/": pair("游戏", "Games"),
    "/guides/": GUIDES,
    "/about": pair("关于", "About"),
    "/contact": pair("联系", "Contact"),
  },
  footer: {
    "/": pair("游戏", "Games"),
    "/guides/": GUIDES,
    "/about": pair("关于", "About"),
    "/contact": pair("联系", "Contact"),
    "/terms": pair("使用条款", "Terms"),
    "/privacy": pair("隐私政策", "Privacy"),
  },
  index: {
    title: pair("攻略与玩法说明 · game-lab｜tot.hk", "Guides · game-lab on tot.hk"),
    description: pair("game-lab 八款浏览器小游戏各自的攻略：操作、上手步骤、规则讲解、一览表和常见问题。", "A guide for each of the eight browser games on game-lab: controls, first steps, the rules, reference tables, and questions."),
    h1: pair("攻略与玩法说明", "Guides"),
    lead: pair("每款游戏一页：操作、上手步骤、规则讲解、一览表和常见问题。页面跟着线上版本更新，玩游戏时开着对照用。", "One page per game: controls, first steps, the rules, reference tables, and questions. The pages follow the live version, so keep one open while you play."),
    aboutH: pair("关于这些攻略", "About these guides"),
    about: pair("攻略里的内容和数字都对着游戏当前版本核对过。发现写错或过时，在对应游戏的页面点「反馈」。", "The facts and numbers in the guides were checked against the current version of each game. If something is wrong or out of date, use the feedback button on that game's page."),
    aboutLink: pair("了解 game-lab 本身", "About game-lab itself"),
  },
};

const cjkCount = (s) => (s.match(CJK) || []).length;
const esc = (s) => String(s).replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;");
const forScript = (v) => JSON.stringify(v).replace(/</g, "\\u003c");
const isPair = (v) => v !== null && typeof v === "object" && typeof v.zh === "string" && typeof v.en === "string";
const entityFree = (s) => s.replace(/&[a-z#0-9]+;/gi, "").trim();

/**
 * Walk the inline markup of one string and return its text without the tags.
 * Only strong, em, kbd, a, br and code pass, with no attribute at all except
 * one double-quoted href on a link, and every opened tag must close. A link
 * must point at a clean site path: Cloudflare Pages answers /about.html with
 * a redirect to /about, so a .html link is a redirect on every click. Pass
 * null for `where` to strip a string without reporting.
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
  if (!limits) { bad("kind must be guide, about, contact or terms"); return { zh: 0, en: 0 }; }
  if (doc.kind === "guide" ? !gameOf(doc.slug) : doc.slug !== doc.kind) bad(`slug must be ${doc.kind === "guide" ? "a game" : doc.kind}, got ${doc.slug}`);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(doc.updated ?? "")) bad("updated must be YYYY-MM-DD");
  // One day of slack: a date that is today for the author can still be tomorrow in UTC.
  else if (doc.updated > new Date(Date.now() + 86400000).toISOString().slice(0, 10)) bad(`updated is in the future: ${doc.updated}`);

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

/** Collects the en twin of every zh string written to the page. */
class Page {
  constructor() { this.en = {}; this.n = 0; }
  mark(t) {
    const key = `k${++this.n}`;
    this.en[key] = t.en;
    return `data-i18n-html="${key}"`;
  }
  /** An element whose inner HTML is the pair. */
  el(tag, t, attrs = "") {
    return `<${tag}${attrs ? ` ${attrs}` : ""} ${this.mark(t)}>${t.zh}</${tag}>`;
  }
  /** An attribute whose value is the pair, such as alt or aria-label. */
  attr(name, t) {
    const key = `k${++this.n}`;
    this.en[key] = t.en;
    return `${name}="${esc(t.zh)}" data-i18n-attr="${name}:${key}"`;
  }
}

const linkList = (items, current, page) => items.map(([href, label]) =>
  `<a href="${href}"${href === current ? ' aria-current="page"' : ""} ${page.mark(label)}>${label.zh}</a>`).join("");
const list = (tag, items, page) => `<${tag}>${items.map((item) => `<li ${page.mark(item)}>${item.zh}</li>`).join("")}</${tag}>`;

const table = ({ caption, head, rows }, page) => `<div class="table"><table>${caption ? page.el("caption", caption) : ""}` +
  `<thead><tr>${head.map((cell) => `<th scope="col" ${page.mark(cell)}>${cell.zh}</th>`).join("")}</tr></thead>` +
  `<tbody>${rows.map((row) => `<tr>${row.map((cell) => `<td ${page.mark(cell)}>${cell.zh}</td>`).join("")}</tr>`).join("")}</tbody></table></div>`;

const facts = (rows, page) => `<div class="table"><table><tbody>${rows.map(([k, v]) =>
  `<tr><th scope="row" ${page.mark(k)}>${k.zh}</th><td ${page.mark(v)}>${v.zh}</td></tr>`).join("")}</tbody></table></div>`;

const blocks = (items, page) => items.map((b) => {
  const [type, value] = Object.entries(b)[0];
  if (type === "p" || type === "h3") return page.el(type, value);
  if (type === "note") return page.el("div", value, 'class="note" role="note"');
  if (type === "table") return table(value, page);
  return list(type, value, page);
});

const runtime = (page, title, description) => `<script>
(function () {
  var KEY = "gl.locale";
  var UI = ${forScript({ en: page.en, title, description, lang: CHROME.lang })};
  function stored() { try { return window.localStorage.getItem(KEY); } catch (e) { return null; } }
  function detect() {
    var s = stored();
    if (s === "zh" || s === "en") return s;
    var tags = (navigator.languages && navigator.languages.length) ? navigator.languages : [navigator.language];
    for (var i = 0; i < tags.length; i++) {
      if (!tags[i]) continue;
      return /^zh([-_]|$)/i.test(String(tags[i]).toLowerCase()) ? "zh" : "en";
    }
    return "en";
  }
  var lang = detect();
  var html = document.documentElement;
  var htmlNodes = document.querySelectorAll("[data-i18n-html]");
  var attrNodes = document.querySelectorAll("[data-i18n-attr]");
  var switches = [document.getElementById("set-zh"), document.getElementById("set-en")];
  var meta = document.querySelector('meta[name="description"]');
  function apply() {
    var en = lang === "en";
    html.lang = en ? "en" : "zh-CN";
    switches[0].setAttribute("aria-pressed", String(!en));
    switches[1].setAttribute("aria-pressed", String(en));
    for (var i = 0; i < htmlNodes.length; i++) {
      var node = htmlNodes[i];
      if (en) {
        if (!node.hasAttribute("data-zh")) node.setAttribute("data-zh", node.innerHTML);
        node.innerHTML = UI.en[node.getAttribute("data-i18n-html")];
      } else if (node.hasAttribute("data-zh")) {
        node.innerHTML = node.getAttribute("data-zh");
      }
    }
    for (var j = 0; j < attrNodes.length; j++) {
      var item = attrNodes[j];
      var name = item.getAttribute("data-i18n-attr").split(":")[0];
      var cache = "data-zh-" + name;
      if (en) {
        if (!item.hasAttribute(cache)) item.setAttribute(cache, item.getAttribute(name));
        item.setAttribute(name, UI.en[item.getAttribute("data-i18n-attr").split(":")[1]]);
      } else if (item.hasAttribute(cache)) {
        item.setAttribute(name, item.getAttribute(cache));
      }
    }
    document.title = UI.title[lang];
    if (meta) meta.setAttribute("content", UI.description[lang]);
    var share = [
      ['meta[property="og:title"]', UI.title[lang]],
      ['meta[property="og:description"]', UI.description[lang]],
      ['meta[property="og:locale"]', en ? "en_US" : "zh_CN"],
      ['meta[name="twitter:title"]', UI.title[lang]],
      ['meta[name="twitter:description"]', UI.description[lang]]
    ];
    for (var s = 0; s < share.length; s++) {
      var tag = document.querySelector(share[s][0]);
      if (tag) tag.setAttribute("content", share[s][1]);
    }
  }
  function set(next) { lang = next; try { window.localStorage.setItem(KEY, next); } catch (e) {} apply(); }
  switches[0].addEventListener("click", function () { set("zh"); });
  switches[1].addEventListener("click", function () { set("en"); });
  apply();
})();
</script>`;

/**
 * One static page in the hub's chrome. `crumbs` ends with the page itself,
 * `intro` is the lead-in before the table of contents, `main` everything after it.
 */
const layout = ({ palette, type, title, description, url, current, crumbs, ld, toc = [], intro, main }) => {
  const page = new Page();
  const og = ["title", "description"].map((k) => `<meta property="og:${k}" content="${esc(k === "title" ? title.zh : description.zh)}">`).join("\n");
  const twitter = ["title", "description"].map((k) => `<meta name="twitter:${k}" content="${esc(k === "title" ? title.zh : description.zh)}">`).join("\n");
  const crumbMark = (c) => (isPair(c) ? ` ${page.mark(c)}` : "");
  const crumbsHtml = crumbs.map((c, i) => (i === crumbs.length - 1
    ? `<span${crumbMark(c)}>${c.zh}</span>`
    : `<a href="${c.href ?? "/"}"${crumbMark(c)}>${c.zh}</a>`)).join(" › ");
  const tocHtml = toc.length >= 3
    ? `<nav class="toc" aria-labelledby="toc-h"><p id="toc-h" ${page.mark(CHROME.toc)}>${CHROME.toc.zh}</p>` +
      `<ol>${toc.map(([id, label]) => `<li><a href="#${id}" ${page.mark(label)}>${label.zh}</a></li>`).join("")}</ol></nav>`
    : "";
  return `<!doctype html>
<html lang="zh-CN"${palette ? ` data-game="${palette}"` : ""}>
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(title.zh)}</title>
<meta name="description" content="${esc(description.zh)}">
<link rel="canonical" href="${url}">
<meta property="og:type" content="${type}">
<meta property="og:url" content="${url}">
${og}
<meta property="og:site_name" content="game-lab">
<meta property="og:locale" content="zh_CN">
${twitter}
<link rel="icon" href="${FAVICON}">
<link rel="stylesheet" href="/page.css">
<script type="application/ld+json">${forScript({ "@context": "https://schema.org", "@graph": [
  { "@type": "BreadcrumbList", itemListElement: crumbs.map((c, i) => ({ "@type": "ListItem", position: i + 1, name: c.zh, item: c.href ?? url })) },
  ...ld,
] })}</script>
</head>
<body>
<a class="skip" href="#main" ${page.mark(CHROME.skip)}>${CHROME.skip.zh}</a>
<header class="mast">
<a class="mark" href="/">game-lab</a>
<nav class="nav" ${page.attr("aria-label", CHROME.siteNav)}>${linkList(Object.entries(CHROME.nav), current, page)}</nav>
<div class="lang" ${page.attr("aria-label", CHROME.lang)}>
<button type="button" id="set-zh" aria-pressed="true">中文</button>
<button type="button" id="set-en" aria-pressed="false">English</button>
</div>
</header>
<main id="main" class="wrap">
<nav class="crumbs" ${page.attr("aria-label", CHROME.crumbs)}>${crumbsHtml}</nav>
${intro(page)}
${tocHtml}
${main(page)}
</main>
<footer class="foot">
<nav ${page.attr("aria-label", CHROME.footer)}>${linkList(Object.entries(CHROME.footer), "", page)}</nav>
${page.el("p", CHROME.copyright)}
</footer>
${runtime(page, title, description)}
</body>
</html>
`;
};

const publisher = { "@type": "Organization", name: "game-lab", url: `${SITE}/` };
const stamp = (date) => pair(`更新于 ${date}`, `Updated ${date}`);

const renderGuide = (doc) => {
  const game = gameOf(doc.slug);
  const [slug, palette] = game;
  const url = `${SITE}/guides/${slug}/`;
  const playUrl = `${SITE}/games/${slug}/`;
  const about = { "@type": "VideoGame", name: game[2], alternateName: game[3], url: playUrl };
  const html = layout({
    palette,
    type: "article",
    title: doc.title,
    description: doc.description,
    url,
    current: "/guides/",
    crumbs: [CHROME.brand, { ...GUIDES, href: "/guides/" }, guideLabel(game)],
    ld: [
      { ...about, gamePlatform: "Web browser", applicationCategory: "Game", operatingSystem: "Any", inLanguage: ["zh-CN", "en"], image: `${SITE}${mediaOf(game)}` },
      { "@type": "Article", headline: doc.h1.zh, description: doc.description.zh, inLanguage: "zh-CN", dateModified: doc.updated,
        mainEntityOfPage: url, author: publisher, publisher, image: `${SITE}${mediaOf(game)}`, about },
    ],
    toc: [...doc.sections.map((s) => [s.id, s.h2]), ["faq", doc.faq.h2], ["info", doc.info.h2]],
    intro: (page) => [
      page.el("h1", doc.h1),
      page.el("p", stamp(doc.updated), 'class="meta"'),
      page.el("p", doc.lead, 'class="lead"'),
      `<p class="cta"><a class="play" href="/games/${slug}/" ${page.mark(CHROME.play(game))}>${CHROME.play(game).zh}</a></p>`,
      `<figure><img src="${mediaOf(game)}" width="1280" height="720" ${page.attr("alt", pair(`${game[2]}游戏画面`, `${game[3]} game screen`))} decoding="async">${page.el("figcaption", CHROME.caption(game))}</figure>`,
    ].join("\n"),
    main: (page) => [
      ...doc.sections.map((s) => `<section id="${s.id}">${page.el("h2", s.h2)}\n${blocks(s.blocks, page).join("\n")}</section>`),
      `<section id="faq">${page.el("h2", doc.faq.h2)}\n${doc.faq.items.map((item) => `${page.el("h3", item.q)}\n${page.el("p", item.a)}`).join("\n")}</section>`,
      `<section id="info">${page.el("h2", doc.info.h2)}\n${facts(doc.info.rows, page)}</section>`,
      `<nav class="more" aria-labelledby="more-h">${page.el("h2", CHROME.more, 'id="more-h"')}<ul>${GAMES.filter((g) => g !== game).map((g) =>
        `<li><a href="/guides/${g[0]}/" ${page.mark(guideLabel(g))}>${guideLabel(g).zh}</a></li>`).join("")}</ul></nav>`,
      page.el("p", CHROME.feedback, 'class="feedback"'),
    ].join("\n"),
  });
  return { html, out: `guides/${slug}/index.html` };
};

/** schema.org has a type for the about and contact pages and none for terms. */
const DOC_LD = { about: "AboutPage", contact: "ContactPage", terms: "WebPage" };
const renderDoc = (doc) => {
  const [zh, en] = LIMITS[doc.kind].label;
  const url = `${SITE}/${doc.kind}`;
  const html = layout({
    palette: "",
    type: "website",
    title: doc.title,
    description: doc.description,
    url,
    current: `/${doc.kind}`,
    crumbs: [CHROME.brand, pair(zh, en)],
    ld: [{ "@type": DOC_LD[doc.kind], name: doc.h1.zh, url, inLanguage: ["zh-CN", "en"] }],
    toc: doc.sections.map((s) => [s.id, s.h2]),
    intro: (page) => [page.el("h1", doc.h1), page.el("p", stamp(doc.updated), 'class="meta"'), page.el("p", doc.lead, 'class="lead"')].join("\n"),
    main: (page) => doc.sections.map((s) => `<section id="${s.id}">${page.el("h2", s.h2)}\n${blocks(s.blocks, page).join("\n")}</section>`).join("\n"),
  });
  return { html, out: `${doc.kind}.html` };
};

const renderIndex = (guides) => {
  const html = layout({
    palette: "",
    type: "website",
    title: CHROME.index.title,
    description: CHROME.index.description,
    url: `${SITE}/guides/`,
    current: "/guides/",
    crumbs: [CHROME.brand, GUIDES],
    ld: [{ "@type": "CollectionPage", name: CHROME.index.h1.zh, url: `${SITE}/guides/`, inLanguage: ["zh-CN", "en"] }],
    intro: (page) => [
      page.el("h1", CHROME.index.h1),
      page.el("p", CHROME.index.lead, 'class="lead"'),
      `<ul class="cards">${GAMES.map((game) => {
        const [slug] = game;
        return `<li><a href="/guides/${slug}/"><img src="${mediaOf(game)}" width="1280" height="720" ${page.attr("alt", CHROME.caption(game))} loading="lazy">` +
          `<b ${page.mark(guideLabel(game))}>${guideLabel(game).zh}</b>${page.el("span", guides.find((g) => g.slug === slug).description)}</a></li>`;
      }).join("")}</ul>`,
    ].join("\n"),
    main: (page) => `<section id="about">${page.el("h2", CHROME.index.aboutH)}\n${page.el("p", CHROME.index.about)}\n` +
      `<p>${page.el("a", CHROME.index.aboutLink, 'href="/about"')}</p></section>`,
  });
  return { html, out: "guides/index.html" };
};

/**
 * Validate and write every content page. Throws, and writes nothing, when a
 * page fails its gate, a game has no guide or is missing from GAMES, or a
 * page links to a path the deploy tree does not have.
 */
export const renderContent = ({ contentDir, outDir }) => {
  const problems = [];
  const internal = [];
  const pages = [];
  const stats = [];
  const guides = [];
  const slugs = new Set();
  const sources = [
    ...fs.readdirSync(path.join(contentDir, "guides")).filter((f) => f.endsWith(".json")).map((f) => `guides/${f}`),
    ...Object.keys(LIMITS).filter((k) => k !== "guide").map((k) => `${k}.json`),
  ];
  for (const rel of sources) {
    let doc;
    try { doc = JSON.parse(fs.readFileSync(path.join(contentDir, rel), "utf8")); }
    catch (e) { problems.push(`${rel}: ${e.message}`); continue; }
    if (doc?.kind === "guide") {
      if (slugs.has(doc.slug)) problems.push(`${rel}: another guide already covers ${doc.slug}`);
      slugs.add(doc.slug);
    }
    const failed = problems.length;
    const size = validate(doc, rel, problems, internal);
    if (problems.length > failed) continue;
    if (doc.kind === "guide") guides.push(doc);
    pages.push(doc.kind === "guide" ? renderGuide(doc) : renderDoc(doc));
    stats.push({ out: pages.at(-1).out, ...size });
  }
  for (const game of GAMES) {
    const [slug] = game;
    if (!slugs.has(slug)) problems.push(`guides/${slug}.json: missing. Every game needs a guide.`);
    if (!fs.existsSync(path.join(outDir, mediaOf(game)))) problems.push(`${mediaOf(game)}: missing from the deploy tree`);
  }
  // The build injects a guide link into every built game page, so a game that
  // is built but not listed in GAMES would link to a guide that does not exist.
  const gamesDir = path.join(outDir, "games");
  if (fs.existsSync(gamesDir)) {
    for (const entry of fs.readdirSync(gamesDir, { withFileTypes: true })) {
      if (entry.isDirectory() && !gameOf(entry.name)) problems.push(`games/${entry.name}: built, but not listed in GAMES, so it has no guide`);
    }
  }
  if (!problems.length) {
    pages.push(renderIndex(guides));
    stats.push({ out: "guides/index.html", ...sizeOf([CHROME.index, ...guides.map((g) => g.description)]) });
  }
  // A link may point at a page this pass is about to write, so the check reads
  // the planned outputs as well as the deploy tree. Nothing is written until
  // every check has passed. Cloudflare Pages serves about.html at /about; the
  // fallback keeps a plain local server from failing the check.
  const planned = new Set(pages.map((p) => p.out));
  // Only a file is a page: a directory that exists in the deploy tree is a 404
  // (/games) or a 308 redirect (a bare /games/<slug>) on Cloudflare Pages.
  const exists = (rel) => planned.has(rel) ||
    fs.statSync(path.join(outDir, rel), { throwIfNoEntry: false })?.isFile() === true;
  for (const href of internal) {
    const base = href.endsWith("/") ? `${href}index.html` : href;
    if (!exists(base.replace(/^\//, "")) && !(exists(`${base.replace(/^\//, "")}.html`))) problems.push(`broken internal link: ${href}`);
  }
  if (problems.length) throw new Error(`content pages failed their gate:\n  ${problems.join("\n  ")}`);
  for (const { out, html } of pages) {
    fs.mkdirSync(path.dirname(path.join(outDir, out)), { recursive: true });
    fs.writeFileSync(path.join(outDir, out), html);
  }
  fs.copyFileSync(path.join(contentDir, "page.css"), path.join(outDir, "page.css"));
  return stats;
};
