// Gate tests for the content pages. Every case renders a copy of this
// directory into a scratch deploy tree, so nothing here writes to the worktree.
// Run: node --test site/src/content/render.test.mjs
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";
import { GAMES, renderContent } from "./render.mjs";
import { buildFaviconIco } from "../hub.mjs";

const CONTENT = path.dirname(fileURLToPath(import.meta.url));
const KINDS = ["about", "contact", "terms", "privacy"];
const GUIDE = "guides/zombie-attack.json";

const read = (dir) => {
  const articlesDir = path.join(dir, "articles");
  const articles = fs.existsSync(articlesDir)
    ? fs.readdirSync(articlesDir).filter((f) => f.endsWith(".json")).map((f) => `articles/${f}`)
    : [];
  return Object.fromEntries([
    ...KINDS.map((k) => `${k}.json`),
    ...fs.readdirSync(path.join(dir, "guides")).filter((f) => f.endsWith(".json")).map((f) => `guides/${f}`),
    ...articles,
  ].map((rel) => [rel, JSON.parse(fs.readFileSync(path.join(dir, rel), "utf8"))]));
};

function fixture(t) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "content-gate-"));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  const contentDir = path.join(root, "content");
  const outDir = path.join(root, "dist");
  fs.cpSync(CONTENT, contentDir, { recursive: true, filter: (p) => fs.statSync(p).isDirectory() || /\.(json|css)$/.test(p) });
  for (const game of GAMES) {
    fs.mkdirSync(path.join(outDir, "games", game[0]), { recursive: true });
    fs.writeFileSync(path.join(outDir, "games", game[0], "index.html"), "<html></html>");
    fs.mkdirSync(path.join(outDir, "media"), { recursive: true });
    fs.writeFileSync(path.join(outDir, "media", `${game[4]}.jpg`), "x");
  }
  fs.mkdirSync(path.join(outDir, "en"), { recursive: true });
  for (const f of ["index.html", "404.html", "en/index.html"]) fs.writeFileSync(path.join(outDir, f), "<html></html>");
  const render = () => renderContent({ contentDir, outDir });
  return { contentDir, outDir, docs: read(contentDir), render };
}

const guide = (docs) => docs[GUIDE];
const firstPair = (doc) => doc.sections[0].blocks.find((b) => b.p).p;
const table = (doc) => doc.sections.flatMap((s) => s.blocks).find((b) => b.table).table;
const firstSection = (doc) => doc.sections[0];

const WRITTEN = (outDir) => {
  if (!fs.existsSync(outDir)) return [];
  const top = fs.readdirSync(outDir).filter((f) => f === "guides" || f === "articles" || KINDS.includes(f.replace(/\.html$/, "")));
  const enDir = path.join(outDir, "en");
  const enWritten = fs.existsSync(enDir) ? fs.readdirSync(enDir).filter((f) => f !== "index.html").map((f) => `en/${f}`) : [];
  return [...top, ...enWritten];
};
const says = (expected) => (message) => (typeof expected === "string" ? message.includes(expected) : expected.test(message));

function fails(t, mutate, expected) {
  const f = fixture(t);
  mutate(f.docs);
  for (const [rel, doc] of Object.entries(f.docs)) fs.writeFileSync(path.join(f.contentDir, rel), JSON.stringify(doc));
  let error;
  try { f.render(); } catch (e) { error = e; }
  assert.ok(error, "the gate let a bad page pass");
  assert.match(error.message, /^content pages failed their gate:/);
  assert.ok(says(expected)(error.message), `the gate said:\n${error.message}`);
  assert.deepEqual(WRITTEN(f.outDir), [], "a failed render must write no page");
}

test("the content in this repository passes and writes every zh and en page", (t) => {
  const f = fixture(t);
  const outs = f.render().map((s) => s.out).sort();
  const articleSlugs = Object.keys(f.docs)
    .filter((k) => k.startsWith("articles/"))
    .map((k) => path.basename(k, ".json"));
  const expected = [
    ...GAMES.flatMap((g) => [`guides/${g[0]}/index.html`, `en/guides/${g[0]}/index.html`]),
    "guides/index.html",
    "en/guides/index.html",
    ...articleSlugs.flatMap((s) => [`articles/${s}/index.html`, `en/articles/${s}/index.html`]),
    ...(articleSlugs.length ? ["articles/index.html", "en/articles/index.html"] : []),
    ...KINDS.flatMap((k) => [`${k}.html`, `en/${k}.html`]),
  ].sort();
  assert.deepEqual(outs, expected);
  for (const out of outs) assert.ok(fs.statSync(path.join(f.outDir, out)).size > 0, `${out} is empty`);
  assert.ok(fs.existsSync(path.join(f.outDir, "page.css")));
});

test("trust and guide pages emit clean URLs, reciprocal hreflang, og:image and FAQPage schema", (t) => {
  const f = fixture(t);
  f.render();
  const html = (out) => fs.readFileSync(path.join(f.outDir, out), "utf8");
  for (const out of ["guides/index.html", "en/guides/index.html", ...KINDS.flatMap((k) => [`${k}.html`, `en/${k}.html`])]) {
    assert.doesNotMatch(html(out), /href="\/[^"]*\.html"/, `${out} links an .html file`);
  }
  for (const [kind, type] of [["about", "AboutPage"], ["contact", "ContactPage"], ["terms", "WebPage"], ["privacy", "WebPage"]]) {
    const zh = html(`${kind}.html`);
    const en = html(`en/${kind}.html`);
    assert.match(zh, new RegExp(`"@type":\\s*"${type}"`));
    assert.match(en, new RegExp(`"@type":\\s*"${type}"`));
    assert.ok(zh.includes(`<link rel="canonical" href="https://tot.hk/${kind}">`), `${kind} zh canonical`);
    assert.ok(en.includes(`<link rel="canonical" href="https://tot.hk/en/${kind}">`), `${kind} en canonical`);
    assert.ok(zh.includes(`<link rel="alternate" hreflang="en" href="https://tot.hk/en/${kind}">`), `${kind} zh->en hreflang`);
    assert.ok(en.includes(`<link rel="alternate" hreflang="zh-CN" href="https://tot.hk/${kind}">`), `${kind} en->zh hreflang`);
  }
  const zaZh = html("guides/zombie-attack/index.html");
  const zaEn = html("en/guides/zombie-attack/index.html");
  assert.ok(zaZh.includes('<meta property="og:image" content="https://tot.hk/media/zombie.jpg">'));
  assert.ok(zaEn.includes('<meta name="twitter:card" content="summary_large_image">'));
  assert.match(zaZh, /"@type":\s*"FAQPage"/);
  assert.match(zaEn, /"@type":\s*"FAQPage"/);
  assert.ok(zaEn.includes('href="/en/guides/"'), "en guide breadcrumb/nav stays in /en/");
  assert.ok(zaEn.includes('href="/games/zombie-attack/"'), "en guide play button points to canonical game URL");
  const strippedEn = zaEn.replace(/>中文<\/a>/g, ">ZH</a>");
  assert.doesNotMatch(strippedEn, /[\u4e00-\u9fff]/, "en guide contains no untranslated CJK");

  const privEn = html("en/privacy.html");
  assert.ok(privEn.includes('href="https://adssettings.google.com"'));
  assert.ok(privEn.includes('href="https://policies.google.com/technologies/partner-sites"'));

  const artDoc = f.docs["articles/procedural-pelican-bike.json"];
  const artZh = html("articles/procedural-pelican-bike/index.html");
  const artEn = html("en/articles/procedural-pelican-bike/index.html");
  assert.match(artZh, new RegExp(`"datePublished":\\s*"${artDoc.published}"`));
  assert.match(artEn, new RegExp(`"dateModified":\\s*"${artDoc.updated}"`));
  assert.ok(artEn.includes('<link rel="canonical" href="https://tot.hk/en/articles/procedural-pelican-bike/">'));
  assert.ok(artEn.includes('href="/en/articles/"'));
  assert.doesNotMatch(artEn.replace(/>中文<\/a>/g, ">ZH</a>"), /[\u4e00-\u9fff]/, "en article contains no untranslated CJK");

  const zaDoc = f.docs[GUIDE];
  assert.match(zaZh, new RegExp(`"datePublished":\\s*"${zaDoc.published}"`));
  assert.match(zaZh, new RegExp(`"dateModified":\\s*"${zaDoc.updated}"`));
});

test("the favicon.ico sizes declaration matches the ICO buildFaviconIco emits", (t) => {
  const f = fixture(t);
  f.render();
  const ico = buildFaviconIco();
  const size = `${ico[6] || 256}x${ico[7] || 256}`;
  for (const out of ["about.html", "en/guides/zombie-attack/index.html"]) {
    const html = fs.readFileSync(path.join(f.outDir, out), "utf8");
    assert.ok(html.includes(`<link rel="icon" href="/favicon.ico" sizes="${size}">`), `${out} must declare sizes="${size}"`);
  }
});

test("a link with a fragment and a link with a query pass", (t) => {
  const f = fixture(t);
  firstPair(guide(f.docs)).zh += '<a href="/guides/zombie-attack/#faq">甲</a>';
  firstPair(guide(f.docs)).en += '<a href="/guides/?from=about">a</a><a href="/">home</a><a href="/games/zombie-attack/">game</a>';
  for (const [rel, doc] of Object.entries(f.docs)) fs.writeFileSync(path.join(f.contentDir, rel), JSON.stringify(doc));
  f.render();
  const zaEn = fs.readFileSync(path.join(f.outDir, "en/guides/zombie-attack/index.html"), "utf8");
  assert.ok(zaEn.includes('href="/en/guides/?from=about"'));
  assert.ok(zaEn.includes('href="/en/"'));
});

test("a pair must have Chinese in zh and English in en", (t) => {
  fails(t, (d) => { firstPair(guide(d)).en = "中文"; }, "en still contains Chinese");
  fails(t, (d) => { firstPair(guide(d)).en = " "; }, "en is empty");
  fails(t, (d) => { firstPair(guide(d)).zh = ""; }, "zh is empty");
  fails(t, (d) => { firstPair(guide(d)).en = firstPair(guide(d)).zh; }, "zh and en are identical");
  fails(t, (d) => { table(guide(d)).rows[0][1] = "10%"; }, "not a {zh, en} pair");
  fails(t, (d) => { delete guide(d).faq.items[0].a.en; }, /en is empty|not a \{zh, en\} pair/);
});

test("inline markup is a closed allow-list", (t) => {
  const add = (text) => (d) => { firstPair(guide(d)).zh += text; };
  fails(t, add('<img src=x onerror="alert(1)">'), "<img> is not allowed");
  fails(t, add("<script>x</script>"), "<script> is not allowed");
  fails(t, add('<a href="javascript:alert(1)">x</a>'), "href must be a site path");
  fails(t, add('<a href="https://evil.example/">x</a>'), "href must be a site path, got https://evil.example/");
  fails(t, add("<a href='https://evil.example/'>x</a>"), "a link carries exactly one href");
  fails(t, add('<a href="/guides/" onclick="alert(1)">x</a>'), "a link carries exactly one href");
  fails(t, add('<a href="/guides/" target="_blank">x</a>'), "a link carries exactly one href");
  fails(t, add('<strong style="x" onmouseover="alert(1)">x</strong>'), "<strong> carries attributes");
  fails(t, add("<em class=\"x\">y</em>"), "<em> carries attributes");
  fails(t, add("<code>x"), "<code> is never closed");
  fails(t, add("</strong>"), "</strong> closes nothing that is open");
  fails(t, add("<a href=\"/guides/\"><strong>x</a></strong>"), "</a> closes nothing that is open");
  fails(t, add("<a>x</a>"), "a link carries exactly one href");
});

test("a link must name a page that the deploy tree has", (t) => {
  const add = (text) => (d) => { firstPair(guide(d)).zh += text; };
  fails(t, add('<a href="/nope/">x</a>'), "broken internal link: /nope/");
  fails(t, add('<a href="/games">x</a>'), "broken internal link: /games");
  fails(t, add('<a href="/games/zombie-attack">x</a>'), "broken internal link: /games/zombie-attack");
  fails(t, add('<a href="/games/ninth-game/">x</a>'), "broken internal link: /games/ninth-game/");
  fails(t, add('<a href="/about.html">x</a>'), "link to the clean URL, not the .html file: Cloudflare Pages redirects /about.html");
  fails(t, add('<a href="/about.html?x=1">x</a>'), "link to the clean URL, not the .html file: Cloudflare Pages redirects /about.html");
  fails(t, add('<a href="/about.html#frag">x</a>'), "link to the clean URL, not the .html file: Cloudflare Pages redirects /about.html");
  fails(t, add('<a href="//evil.example/x">x</a>'), "href must be a site path");
  fails(t, add('<a href="/https://tot.hkabout">x</a>'), "broken internal link: /https://tot.hkabout");
  fails(t, add('<a href="/guides/../about">x</a>'), "href must be a site path");
});

test("blocks hold what they say they hold", (t) => {
  const inFirst = (block) => (d) => { firstSection(guide(d)).blocks.push(block); };
  fails(t, inFirst({ note: { zh: "甲", en: "a" }, p: { zh: "乙", en: "b" } }), "must be exactly one of");
  fails(t, inFirst({ span: { zh: "甲", en: "a" } }), "must be exactly one of");
  fails(t, (d) => { const s = firstSection(guide(d)); s.blocks.push({ note: { zh: "甲", en: "a" } }, { note: { zh: "乙", en: "b" } }); }, "more than one note");
  fails(t, inFirst({ table: { head: [{ zh: "甲", en: "a" }], rows: [] } }), "table needs a head and at least one row");
  fails(t, inFirst({ table: { head: [], rows: [] } }), "table needs a head and at least one row");
  fails(t, inFirst({ ul: [] }), "must be a list with at least one item");
  fails(t, inFirst({ ol: [] }), "must be a list with at least one item");
  fails(t, (d) => { table(guide(d)).rows.push(table(guide(d)).rows[0].slice(0, 1)); }, /expected \d+ cells/);
});

test("limits on dates, lengths and counts hold", (t) => {
  fails(t, (d) => { guide(d).title.zh = "题".repeat(61); }, "title is over 60 characters");
  fails(t, (d) => { guide(d).title.en = "a".repeat(76); }, "en title is over 75 characters");
  fails(t, (d) => { guide(d).description.en = "a".repeat(166); }, "en description must be 50-165 characters");
  fails(t, (d) => { guide(d).updated = "2999-01-01"; }, "updated is in the future: 2999-01-01");
  fails(t, (d) => { guide(d).updated = "2026-11-2"; }, "updated must be YYYY-MM-DD");
  fails(t, (d) => { delete guide(d).updated; }, "updated must be YYYY-MM-DD");
  fails(t, (d) => { d["articles/procedural-pelican-bike.json"].published = "2026-12-11"; d["articles/procedural-pelican-bike.json"].updated = "2026-12-01"; }, "cannot be after updated");
  fails(t, (d) => { guide(d).published = "2026-12-05"; guide(d).updated = "2026-11-29"; }, "cannot be after updated");
  fails(t, (d) => { guide(d).faq.items = guide(d).faq.items.slice(0, 4); }, "at least 5 FAQ items");
  fails(t, (d) => { guide(d).sections[0].id = guide(d).sections[1].id; }, "duplicate or reserved id");
  fails(t, (d) => { guide(d).sections[0].id = "1bad"; }, "id must be kebab-case");
  fails(t, (d) => { d["about.json"].slug = "contact"; }, "slug must be about, got contact");
  fails(t, (d) => { d["about.json"].kind = "legal"; }, "kind must be guide, article, about, contact, terms or privacy");
});

test("every game has exactly one guide", (t) => {
  fails(t, (d) => { d["guides/copy.json"] = structuredClone(guide(d)); }, "another guide already covers zombie-attack");
  fails(t, (d) => { d["guides/ninth.json"] = { ...structuredClone(guide(d)), slug: "ninth-game" }; }, "slug must be a game, got ninth-game");

  const f = fixture(t);
  fs.rmSync(path.join(f.contentDir, "guides", "tank-rally.json"));
  assert.throws(f.render, /guides\/tank-rally\.json: missing\. Every game needs a guide\./);
  assert.deepEqual(WRITTEN(f.outDir), []);
});

test("the deploy tree must match GAMES", (t) => {
  const f = fixture(t);
  fs.rmSync(path.join(f.outDir, "media", "bounce.jpg"));
  assert.throws(f.render, /missing from the deploy tree/);
  assert.deepEqual(WRITTEN(f.outDir), []);

  const g = fixture(t);
  fs.mkdirSync(path.join(g.outDir, "games", "ninth-game"));
  assert.throws(g.render, /games\/ninth-game: built, but not listed in GAMES/);
  assert.deepEqual(WRITTEN(g.outDir), []);
});

test("a file that is not valid JSON fails its page and writes nothing", (t) => {
  const f = fixture(t);
  fs.writeFileSync(path.join(f.contentDir, "guides", "tank-rally.json"), "{");
  assert.throws(f.render, /guides\/tank-rally\.json: Expected property name/);
  assert.deepEqual(WRITTEN(f.outDir), []);
});

test("a guide omits datePublished when published is absent rather than aliasing updated", (t) => {
  const f = fixture(t);
  delete guide(f.docs).published;
  for (const [rel, doc] of Object.entries(f.docs)) fs.writeFileSync(path.join(f.contentDir, rel), JSON.stringify(doc));
  f.render();
  const zh = fs.readFileSync(path.join(f.outDir, "guides/zombie-attack/index.html"), "utf8");
  assert.doesNotMatch(zh, /"datePublished":/);
  assert.match(zh, /"dateModified":/);
});

test("the footer nav carries a localized aria-label, never undefined", (t) => {
  const f = fixture(t);
  f.render();
  const zh = fs.readFileSync(path.join(f.outDir, "about.html"), "utf8");
  const en = fs.readFileSync(path.join(f.outDir, "en/about.html"), "utf8");
  assert.doesNotMatch(zh + en, /aria-label="undefined"/);
  assert.match(zh, /<nav aria-label="页脚导航">/);
  assert.match(en, /<nav aria-label="Footer">/);
});

