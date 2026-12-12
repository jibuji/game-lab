import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";
import { buildFaviconIco, renderEnglishHub } from "./hub.mjs";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const INDEX_HTML = path.resolve(HERE, "..", "index.html");

test("renderEnglishHub produces a clean English /en/ hub with reciprocal hreflang and localized links", () => {
  const zh = fs.readFileSync(INDEX_HTML, "utf8");
  const en = renderEnglishHub(zh);
  assert.ok(en.includes('<html lang="en" data-game="zombie">'));
  assert.ok(en.includes('<link rel="canonical" href="https://tot.hk/en/">'));
  assert.ok(en.includes('<link rel="alternate" hreflang="zh-CN" href="https://tot.hk/">'));
  assert.ok(en.includes('<link rel="alternate" hreflang="en" href="https://tot.hk/en/">'));
  assert.ok(en.includes('href="/en/guides/zombie-attack/"'));
  assert.ok(en.includes('href="/en/guides/"'));
  assert.ok(en.includes('href="/en/articles/"'));
  assert.ok(en.includes('href="/en/articles/procedural-pelican-bike/"'));
  assert.ok(en.includes('href="/en/privacy"'));
  assert.ok(en.includes('href="/games/zombie-attack/"'));
  assert.ok(en.includes('<nav class="nav" aria-label="Site">'));
  assert.ok(en.includes('<nav aria-label="Footer">'));
  assert.match(en, /"@type":\s*"FAQPage"/);
});

test("buildFaviconIco emits a valid 48x48 PNG-backed ICO", () => {
  const ico = buildFaviconIco();
  assert.equal(ico.readUInt16LE(0), 0);
  assert.equal(ico.readUInt16LE(2), 1);
  assert.equal(ico.readUInt16LE(4), 1);
  assert.equal(ico[6], 48);
  assert.equal(ico[7], 48);
  assert.deepEqual([...ico.subarray(22, 30)], [137, 80, 78, 71, 13, 10, 26, 10]);
});
