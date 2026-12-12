import zlib from "node:zlib";
import { localizeHref } from "./content/render.mjs";

const esc = (s) => String(s).replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;");

/**
 * Build a valid 48x48 PNG-backed .ico file matching the game-lab SVG mark
 * (#143018 rounded-square ground, #f2c14e ring + center dot). Google Search
 * requires raster favicons to be multiples of 48x48 px.
 */
export function buildFaviconIco() {
  const W = 48;
  const H = 48;
  const raw = Buffer.alloc(H * (1 + W * 4));
  const bg = [0x14, 0x30, 0x18];
  const fg = [0xf2, 0xc1, 0x4e];
  const R = 10.5;

  const insideRoundRect = (x, y) => {
    const dx = Math.max(R - x, 0, x - (W - 1 - R));
    const dy = Math.max(R - y, 0, y - (H - 1 - R));
    return Math.hypot(dx, dy);
  };

  for (let y = 0; y < H; y++) {
    const rowOff = y * (1 + W * 4);
    raw[rowOff] = 0; // PNG filter type None
    for (let x = 0; x < W; x++) {
      const px = rowOff + 1 + x * 4;
      const edgeDist = insideRoundRect(x + 0.5, y + 0.5);
      const alpha = Math.max(0, Math.min(1, R + 0.5 - edgeDist));
      if (alpha <= 0) continue;

      const d = Math.hypot(x + 0.5 - W / 2, y + 0.5 - H / 2);
      const ring = Math.max(0, 1 - Math.max(0, Math.abs(d - 12.75) - 1.75));
      const dot = Math.max(0, Math.min(1, 5.0 - d));
      const mix = Math.max(ring, dot);

      raw[px] = Math.round(bg[0] * (1 - mix) + fg[0] * mix);
      raw[px + 1] = Math.round(bg[1] * (1 - mix) + fg[1] * mix);
      raw[px + 2] = Math.round(bg[2] * (1 - mix) + fg[2] * mix);
      raw[px + 3] = Math.round(alpha * 255);
    }
  }

  const crcTable = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = (c & 1) ? (0xedb88320 ^ (c >>> 1)) : (c >>> 1);
    crcTable[n] = c >>> 0;
  }
  const crc32 = (buf) => {
    let c = 0xffffffff;
    for (let i = 0; i < buf.length; i++) c = crcTable[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
    return (c ^ 0xffffffff) >>> 0;
  };
  const chunk = (type, data) => {
    const out = Buffer.alloc(12 + data.length);
    out.writeUInt32BE(data.length, 0);
    out.write(type, 4, 4, "ascii");
    data.copy(out, 8);
    out.writeUInt32BE(crc32(out.subarray(4, 8 + data.length)), 8 + data.length);
    return out;
  };

  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(W, 0);
  ihdr.writeUInt32BE(H, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 6; // RGBA
  const png = Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    chunk("IHDR", ihdr),
    chunk("IDAT", zlib.deflateSync(raw, { level: 9 })),
    chunk("IEND", Buffer.alloc(0)),
  ]);

  const icoHeader = Buffer.alloc(22);
  icoHeader.writeUInt16LE(0, 0); // reserved
  icoHeader.writeUInt16LE(1, 2); // type 1 = ICO
  icoHeader.writeUInt16LE(1, 4); // 1 image
  icoHeader[6] = W;
  icoHeader[7] = H;
  icoHeader.writeUInt16LE(1, 10); // color planes
  icoHeader.writeUInt16LE(32, 12); // bpp
  icoHeader.writeUInt32LE(png.length, 14);
  icoHeader.writeUInt32LE(22, 18); // offset
  return Buffer.concat([icoHeader, png]);
}

/**
 * Stamp the static English hub (`dist/en/index.html`) from `site/index.html`.
 * Uses the `GAMES` and `UI.en` objects already declared inside `site/index.html`,
 * so there is one source of truth for copy and game metadata.
 */
export function renderEnglishHub(zhHtml) {
  const gamesMatch = /var GAMES = (\[[\s\S]*?\n  \]);/.exec(zhHtml);
  const uiMatch = /var UI = (\{[\s\S]*?\n  \});/.exec(zhHtml);
  if (!gamesMatch || !uiMatch) {
    throw new Error("site/index.html: could not locate GAMES or UI literal for /en/ hub generation");
  }
  const GAMES = Function(`"use strict"; return (${gamesMatch[1]});`)();
  const UI = Function(`"use strict"; return (${uiMatch[1]});`)();
  const en = UI.en;
  const zombie = GAMES.find((g) => g.id === "zombie");

  const ld = {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "WebSite",
        name: "game-lab",
        url: "https://tot.hk/en/",
        inLanguage: "en",
        description: en.desc,
        publisher: { "@type": "Organization", name: "game-lab", url: "https://tot.hk/" },
      },
      {
        "@type": "ItemList",
        name: "Eight free browser games on game-lab",
        itemListElement: GAMES.map((g, idx) => ({
          "@type": "ListItem",
          position: idx + 1,
          name: g.en.name,
          url: `https://tot.hk${g.href}`,
        })),
      },
      {
        "@type": "FAQPage",
        inLanguage: "en",
        mainEntity: [
          { "@type": "Question", name: en.q1, acceptedAnswer: { "@type": "Answer", text: en.a1 } },
          { "@type": "Question", name: en.q2, acceptedAnswer: { "@type": "Answer", text: en.a2 } },
          { "@type": "Question", name: en.q3, acceptedAnswer: { "@type": "Answer", text: en.a3 } },
          { "@type": "Question", name: en.q4, acceptedAnswer: { "@type": "Answer", text: en.a4 } },
        ],
      },
    ],
  };

  let html = zhHtml
    .replace('<html lang="zh-CN" data-game="zombie">', '<html lang="en" data-game="zombie">')
    .replace(/<title>[\s\S]*?<\/title>/, `<title>${esc(en.title)}</title>`)
    .replace(/<meta name="description" content="[^"]*">/, `<meta name="description" content="${esc(en.desc)}">`)
    .replace('<link rel="canonical" href="https://tot.hk/">', '<link rel="canonical" href="https://tot.hk/en/">')
    .replace('<meta property="og:url" content="https://tot.hk/">', '<meta property="og:url" content="https://tot.hk/en/">')
    .replace(/<meta property="og:title" content="[^"]*">/, `<meta property="og:title" content="${esc(en.title)}">`)
    .replace(/<meta property="og:description" content="[^"]*">/, `<meta property="og:description" content="${esc(en.desc)}">`)
    .replace('<meta property="og:locale" content="zh_CN">', '<meta property="og:locale" content="en_US">')
    .replace('<meta property="og:locale:alternate" content="en_US">', '<meta property="og:locale:alternate" content="zh_CN">')
    .replace(/<meta name="twitter:title" content="[^"]*">/, `<meta name="twitter:title" content="${esc(en.title)}">`)
    .replace(/<meta name="twitter:description" content="[^"]*">/, `<meta name="twitter:description" content="${esc(en.desc)}">`)
    .replace(
      /<script type="application\/ld\+json">[\s\S]*?<\/script>/,
      `<script type="application/ld+json">\n${JSON.stringify(ld, null, 2).replace(/</g, "\\u003c")}\n</script>`,
    )
    .replace('<div class="lang" role="group" aria-label="语言">', `<div class="lang" role="group" aria-label="${esc(en.lang)}">`)
    .replace('<nav class="nav" aria-label="站内导航">', `<nav class="nav" aria-label="${esc(en.siteNav)}">`)
    .replace('<nav aria-label="页脚导航">', `<nav aria-label="${esc(en.footerNav)}">`)
    .replace('<a id="set-zh" href="/" aria-current="page">中文</a>', '<a id="set-zh" href="/">中文</a>')
    .replace('<a id="set-en" href="/en/">English</a>', '<a id="set-en" href="/en/" aria-current="page">English</a>')
    .replace('aria-label="开玩 草坪防守"', `aria-label="${esc(`${en.play} ${zombie.en.name}`)}"`)
    .replace(`alt="${zombie.zh.alt}"`, `alt="${esc(zombie.en.alt)}"`)
    .replace('<p class="game-name" id="game-title" tabindex="-1">草坪防守</p>', `<p class="game-name" id="game-title" tabindex="-1">${esc(zombie.en.name)}</p>`)
    .replace(`<p class="line" id="game-line">${zombie.zh.line}</p>`, `<p class="line" id="game-line">${esc(zombie.en.line)}</p>`)
    .replace('<a class="play" id="play" href="/games/zombie-attack/">开玩</a>', `<a class="play" id="play" href="/games/zombie-attack/">${esc(en.play)}</a>`)
    .replace('aria-label="八个游戏"', `aria-label="${esc(en.nav)}"`);

  for (const g of GAMES) {
    html = html.replace(
      new RegExp(`(<a href="${g.href}" data-id="${g.id}"[^>]*>\\s*<img[^>]*alt=")[^"]*("[^>]*>\\s*<span>)[\\s\\S]*?(<\\/span>)`),
      `$1${esc(g.en.alt)}$2${esc(g.en.name)}$3`,
    );
  }

  html = html.replace(/<([a-z0-9]+)\b([^>]*\bdata-i18n="([^"]+)"[^>]*)>[\s\S]*?<\/\1>/gi, (m, tag, attrs, key) => {
    if (en[key] == null) throw new Error(`site/index.html: missing UI.en.${key}`);
    return `<${tag}${attrs}>${esc(en[key])}</${tag}>`;
  });

  // Rewrite bilingual guide & trust links inside body markup to their /en/ routes
  // (excluding #set-zh which intentionally points back to "/").
  const scriptStart = html.lastIndexOf("<script>");
  const bodyPart = html.slice(0, scriptStart).replace(/<a\b([^>]*)\bhref="(\/[^"]*)"([^>]*)>/g, (m, pre, href, post) => {
    if (pre.includes('id="set-zh"') || post.includes('id="set-zh"')) return m;
    return `<a${pre}href="${localizeHref(href, "en")}"${post}>`;
  });
  html = bodyPart + html.slice(scriptStart);

  // Verify no untranslated CJK remains in the visible / head markup outside the
  // inline script and the `中文` switcher label.
  const withoutScript = html.slice(0, scriptStart).replace(/>中文<\/a>/g, ">ZH</a>");
  const stray = withoutScript.match(/[\u4e00-\u9fff]+/g);
  if (stray) {
    throw new Error(`en/index.html still contains untranslated Chinese: ${stray.slice(0, 5).join(", ")}`);
  }
  return html;
}
