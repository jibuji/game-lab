#!/usr/bin/env node
/**
 * Build the game-lab hub site into site/dist.
 *
 * Each game keeps its own toolchain (vite / esbuild / plain vite in local/);
 * this script only orchestrates installs and collects every build output
 * under site/dist/games/<name>/. The hub shell itself is plain HTML —
 * index.html and 404.html are copied verbatim, no bundler involved.
 *
 * Path layout on the host:
 *   /                      -> hub landing page
 *   /games/<name>/         -> one game per subdirectory (index.html)
 *
 * Vite games MUST be built with --base=/games/<name>/ or every asset
 * request 404s. esbuild games inline everything into one HTML file and
 * need nothing but a copy.
 */
import { spawnSync } from "node:child_process";
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { pathToFileURL, fileURLToPath } from "node:url";
import { FAVICON_SVG, renderContent } from "./src/content/render.mjs";
import { buildFaviconIco, renderEnglishHub } from "./src/hub.mjs";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, "..");
const OUT = path.join(HERE, "dist");

/** Run a command, inheriting stdio; exit the whole build on failure. */
const run = (cmd, args, cwd, envExtra = {}) => {
  console.log(`==> ${cmd} ${args.join(" ")}  (cwd=${path.relative(ROOT, cwd) || "."})`);
  const r = spawnSync(cmd, args, {
    cwd,
    stdio: "inherit",
    // Windows has no npm shim executable without a shell.
    shell: process.platform === "win32",
    // `playwright` (zombie-attack devDep) downloads ~450MB of browsers on
    // postinstall. The games never run playwright; only test harnesses do.
    env: { ...process.env, PLAYWRIGHT_SKIP_BROWSER_DOWNLOAD: "1", ...envExtra },
  });
  if (r.status !== 0) {
    console.error(`FAILED: ${cmd} ${args.join(" ")} (exit ${r.status})`);
    process.exit(r.status ?? 1);
  }
};

/**
 * Make a game ready for its build: install locked deps when node_modules is
 * absent (fast repeat runs), then run the i18n coverage check when
 * package.json has an `i18n` script. Some checks load game modules, so they
 * need the deps. The check runs on every build; a gap stops the build here.
 */
const prepareGame = (dir) => {
  if (!fs.existsSync(path.join(dir, "node_modules"))) {
    run("npm", ["ci", "--no-audit", "--no-fund"], dir);
  }
  const pkg = path.join(dir, "package.json");
  const scripts = fs.existsSync(pkg) ? JSON.parse(fs.readFileSync(pkg, "utf8")).scripts : undefined;
  if (scripts?.i18n) run("npm", ["run", "i18n"], dir);
};

/** Vite game: build straight into the hub output tree with the right base. */
const vite = (dir, name, envExtra = {}) => {
  prepareGame(dir);
  const outDir = path.join(OUT, "games", name);
  run("npx", [
    "vite", "build",
    `--base=/games/${name}/`,
    `--outDir=${outDir}`,
    "--emptyOutDir",
  ], dir, envExtra);
};

/** esbuild single-file game: npm build, then copy dist/index.html over. */
const singleFile = (dir, name) => {
  prepareGame(dir);
  run("node", ["build.mjs"], dir);
  const dest = path.join(OUT, "games", name);
  fs.mkdirSync(dest, { recursive: true });
  fs.copyFileSync(path.join(dir, "dist", "index.html"), path.join(dest, "index.html"));
};

/**
 * tank-rally ships an authored data tree that the runtime fetches and
 * `import()`s at will over HTTP (world yaml, scene cells, templates,
 * behaviour scripts). `vite build` only bundles the JS entry — in dev those
 * files are served transformed straight from the project root, so without
 * the work below the built game fails on boot:
 *
 *   - "world.config.yaml: HTTP 404"        (data tree missing)
 *   - 'Failed to resolve "builtin/tween"'  (vite alias is build-graph only)
 *   - bare .yml imports parsed as JS       (vite yaml plugin is graph only)
 *
 * The fix is static and dev-safe:
 *   1. copy the authored tree next to the bundle, rewriting `from "...yml"`
 *      imports to precompiled `.yml.js` modules sitting beside the data;
 *   2. copy runtime/builtins/ (the alias target) + the three.js ESM builds
 *      they re-export, and inject an importmap into index.html mapping
 *      "builtin/", "three", "three/tsl" and "three/examples/jsm/" onto them.
 * Sources are never touched; the dev server keeps serving the originals.
 */
const tankRallyData = async (dir, name) => {
  const dest = path.join(OUT, "games", name);
  fs.mkdirSync(dest, { recursive: true });

  // --- 1. authored tree, with .yml imports precompiled ---------------------
  const { parseYaml } = await import(
    pathToFileURL(path.join(dir, "runtime", "loader", "yaml-parse.js"))
  );

  // Rewrite `from "x/y.yml"` (and .yaml) to the precompiled module, then emit
  // that module next to the data file: `export default <parsed>` — the same
  // shape the dev-time vite yaml plugin produces.
  const YAML_RE = /(from\s*)("|')([^"']+\.ya?ml)\2/g;
  const ymlDone = new Set();
  const compileYml = (srcFile, rel) => {
    if (ymlDone.has(rel)) return;
    ymlDone.add(rel);
    const data = parseYaml(fs.readFileSync(srcFile, "utf8"));
    const out = path.join(dest, rel + ".js");
    fs.mkdirSync(path.dirname(out), { recursive: true });
    fs.writeFileSync(out, `export default ${JSON.stringify(data ?? null)};\n`);
  };
  const copyTree = (srcDir, relDir) => {
    for (const entry of fs.readdirSync(srcDir, { withFileTypes: true })) {
      const src = path.join(srcDir, entry.name);
      const rel = path.join(relDir, entry.name);
      if (entry.isDirectory()) { copyTree(src, rel); continue; }
      const out = path.join(dest, rel);
      fs.mkdirSync(path.dirname(out), { recursive: true });
      if (/\.(js|mjs)$/.test(entry.name)) {
        const code = fs.readFileSync(src, "utf8");
        const rewritten = code.replace(YAML_RE, (m, from, q, p) => {
          compileYml(path.resolve(path.dirname(src), p), path.join(relDir, path.relative(relDir || ".", path.join(path.dirname(rel), p)).replace(/\\/g, "/")));
          return `${from}${q}${p}.js${q}`;
        });
        fs.writeFileSync(out, rewritten);
      } else {
        fs.copyFileSync(src, out);
      }
    }
  };
  for (const f of ["world.config.yaml", "world.facts.yaml", "world.assets.yaml", "sim.js"]) {
    fs.copyFileSync(path.join(dir, f), path.join(dest, f));
  }
  for (const d of ["places", "templates", "scripts", "ui"]) copyTree(path.join(dir, d), d);

  // --- 1b. the optional manifests, made real --------------------------------
  // The loader probes tree.json and places/<p>/cells/index.json and falls back
  // to authored defaults when they answer 404. On the hub those probes were
  // two red console lines on every boot. Generate both from what was actually
  // copied: cells entries are bare scene file names (fetched as cells/<name>),
  // tree.json entries are game-root paths (ctx.world.files, the referee's
  // includes() reads them).
  for (const place of fs.readdirSync(path.join(dest, "places"))) {
    const cellsDir = path.join(dest, "places", place, "cells");
    if (!fs.existsSync(cellsDir)) continue;
    const scenes = fs.readdirSync(cellsDir).filter((f) => f.endsWith(".scene")).sort();
    fs.writeFileSync(path.join(cellsDir, "index.json"),
      JSON.stringify({ files: scenes }, null, 1) + "\n");
  }
  const treeFiles = [];
  const walk = (relDir) => {
    const abs = path.join(dest, relDir);
    for (const e of fs.readdirSync(abs, { withFileTypes: true })) {
      const rel = `${relDir}/${e.name}`;
      if (e.isDirectory()) walk(rel);
      else if (!rel.endsWith(".js.map")) treeFiles.push(rel);
    }
  };
  for (const top of ["places", "templates", "scripts", "ui"]) walk(top);
  for (const f of ["world.config.yaml", "world.facts.yaml", "world.assets.yaml", "sim.js"]) treeFiles.push(f);
  fs.writeFileSync(path.join(dest, "tree.json"),
    JSON.stringify({ files: treeFiles.sort() }, null, 1) + "\n");

  // --- 2. builtins + three, reachable through an importmap ----------------
  fs.cpSync(path.join(dir, "runtime", "builtins"), path.join(dest, "runtime", "builtins"), { recursive: true });
  const threeBuild = path.join(dir, "node_modules", "three", "build");
  fs.mkdirSync(path.join(dest, "vendor", "three", "build"), { recursive: true });
  // One three, the WebGPU build: the game renders through WebGPURenderer
  // (node materials, WebGL2 backend fallback), so "three" and "three/tsl"
  // both map to this one file — one URL, one instance (invariant 8).
  // The MIN build: same flat export list (TSL included), half the bytes on
  // the wire and half the parse on the main thread. The file name carries a
  // content hash so _headers can cache /vendor/* as immutable without ever
  // pinning a stale copy after a three upgrade — the importmap below is
  // generated from the same name, so they can never drift apart.
  const threeCode = fs.readFileSync(path.join(threeBuild, "three.webgpu.min.js"));
  const threeHash = crypto.createHash("sha256").update(threeCode).digest("hex").slice(0, 10);
  const threeName = `three.webgpu.${threeHash}.min.js`;
  fs.writeFileSync(path.join(dest, "vendor", "three", "build", threeName), threeCode);

  // --- 3. importmap: bare specifiers -> the copied files ------------------
  // Precise per-file mappings, not a "builtin/" prefix scope: browsers do not
  // append .js the way the dev-server resolver does, so "builtin/tween" as a
  // prefix rewrite would fetch an extension-less URL and fail.
  const builtinMap = {};
  for (const f of fs.readdirSync(path.join(dir, "runtime", "builtins"))) {
    if (f.endsWith(".js")) builtinMap[`builtin/${f.slice(0, -3)}`] = `./runtime/builtins/${f}`;
  }
  const threeUrl = `./vendor/three/build/${threeName}`;
  // Preload EVERY authored module the tree ships. The runtime reaches them
  // through chained dynamic import()s — tank.js is only discovered after the
  // referee's first frame, its data modules one round trip later still — and
  // on a high-latency link that cascade alone cost ~20 s of boot. A
  // modulepreload only fetches and compiles, it never evaluates, so module
  // order and behaviour are untouched: the later import()s resolve against the
  // cache instead of the network, and the cascade's round trips go away.
  // The .scene cells and the yaml manifests are data fetched by the loader
  // (already in parallel), not modules — they stay out of this list.
  const modulePreloads = treeFiles
    .filter((f) => f.endsWith(".js"))
    .map((f) => `<link rel="modulepreload" crossorigin href="./${f}">`)
    .join("\n  ");
  const htmlPath = path.join(dest, "index.html");
  const importmap = `<script type="importmap">${JSON.stringify({
    imports: {
      ...builtinMap,
      "three": threeUrl,
      "three/tsl": threeUrl,
    },
  })}</script>
  <link rel="modulepreload" crossorigin href="${threeUrl}">
  ${modulePreloads}`;
  // An import map only governs module loads that start AFTER it registers, so
  // it must precede the first `<script type="module">` / `modulepreload` link
  // in the file. Appending at </head> put it behind the vite entry script —
  // the bundle then raced the map and any bare "three" specifier died with
  // "Failed to resolve module specifier" whenever the fetch won (5 of 6 local
  // loads). Injecting right before the first module trigger keeps <meta
  // charset> first (it must stay inside the first 1024 bytes) and puts the
  // map ahead of every module resolution.
  const html = fs.readFileSync(htmlPath, "utf8");
  const firstModule = html.search(/<script[^>]*?type="module"|<link[^>]*?rel=["']modulepreload/i);
  if (firstModule === -1) {
    throw new Error("tank-rally dist index.html has no module script — importmap has no anchor");
  }
  fs.writeFileSync(htmlPath, `${html.slice(0, firstModule)}${importmap}\n  ${html.slice(firstModule)}`);
};

fs.rmSync(OUT, { recursive: true, force: true });
fs.mkdirSync(OUT, { recursive: true });

// --- hub shell (zh + static /en/ hub, favicons, Pages config) ---
for (const f of ["index.html", "404.html"]) {
  fs.copyFileSync(path.join(HERE, f), path.join(OUT, f));
}
fs.mkdirSync(path.join(OUT, "en"), { recursive: true });
fs.writeFileSync(
  path.join(OUT, "en", "index.html"),
  renderEnglishHub(fs.readFileSync(path.join(HERE, "index.html"), "utf8")),
);
fs.writeFileSync(path.join(OUT, "favicon.svg"), `${FAVICON_SVG}\n`);
fs.writeFileSync(path.join(OUT, "favicon.ico"), buildFaviconIco());
for (const f of ["_headers", "_redirects", "_routes.json", "robots.txt"]) {
  fs.copyFileSync(path.join(HERE, "src", f), path.join(OUT, f));
}

// sitemap.xml: site/src/sitemap.xml stays the source of truth for URLs,
// hreflang alternates, changefreq and priority, with <lastmod>auto</lastmod>.
// Each entry resolves to the newest commit touching that page's own content
// source (never site/build.mjs, which would reset every URL to the same date).
const CONTENT_KINDS = new Set(["about", "contact", "terms", "privacy"]);
{
  const lastmodOf = (paths, fallbackJson) => {
    const r = spawnSync("git", ["log", "-1", "--format=%cs", "--", ...paths],
      { cwd: ROOT, encoding: "utf8" });
    const gitDate = r.status === 0 ? (r.stdout || "").trim() : "";
    if (gitDate) return gitDate;
    if (fallbackJson && fs.existsSync(fallbackJson)) {
      if (fs.statSync(fallbackJson).isDirectory()) {
        const dates = fs.readdirSync(fallbackJson)
          .filter((f) => f.endsWith(".json"))
          .map((f) => JSON.parse(fs.readFileSync(path.join(fallbackJson, f), "utf8"))?.updated)
          .filter((u) => /^\d{4}-\d{2}-\d{2}$/.test(u ?? ""))
          .sort();
        if (dates.length) return dates[dates.length - 1];
      } else {
        const updated = JSON.parse(fs.readFileSync(fallbackJson, "utf8"))?.updated;
        if (/^\d{4}-\d{2}-\d{2}$/.test(updated ?? "")) return updated;
      }
    }
    return "";
  };
  let resolved = 0;
  let undated = 0;
  const out = fs.readFileSync(path.join(HERE, "src", "sitemap.xml"), "utf8")
    .replace(/<url>[\s\S]*?<\/url>/g, (block) => {
      if (!block.includes("<lastmod>")) return block;
      const loc = (block.match(/<loc>([^<]+)<\/loc>/) || [])[1] || "";
      const rel = loc.replace(/^https:\/\/tot\.hk/, "").replace(/^\/en(?=\/|$)/, "") || "/";
      const game = rel.match(/^\/games\/([^/]+)\/$/);
      const guide = rel.match(/^\/guides\/([^/]+)\/$/);
      const article = rel.match(/^\/articles\/([^/]+)\/$/);
      let paths;
      let fallbackJson;
      if (game) {
        paths = [`games/${game[1]}`];
      } else if (rel === "/guides/") {
        paths = ["site/src/content/guides", "site/src/content/render.mjs"];
      } else if (guide) {
        const jsonRel = `site/src/content/guides/${guide[1]}.json`;
        paths = [jsonRel];
        fallbackJson = path.join(ROOT, jsonRel);
      } else if (rel === "/articles/") {
        paths = ["site/src/content/articles"];
        fallbackJson = path.join(ROOT, "site", "src", "content", "articles");
      } else if (article) {
        const jsonRel = `site/src/content/articles/${article[1]}.json`;
        paths = [jsonRel];
        fallbackJson = path.join(ROOT, jsonRel);
      } else if (CONTENT_KINDS.has(rel.slice(1))) {
        const jsonRel = `site/src/content/${rel.slice(1)}.json`;
        paths = [jsonRel];
        fallbackJson = path.join(ROOT, jsonRel);
      } else {
        if (rel !== "/") console.warn(`sitemap: unrecognized loc ${loc}, using hub sources`);
        paths = ["site/index.html", "site/media"];
      }
      const date = lastmodOf(paths, fallbackJson);
      if (!date) {
        undated++;
        return block.replace(/\n?\s*<lastmod>[^<]*<\/lastmod>/, "");
      }
      resolved++;
      return block.replace(/<lastmod>[^<]*<\/lastmod>/, `<lastmod>${date}</lastmod>`);
    });
  fs.writeFileSync(path.join(OUT, "sitemap.xml"), out);
  console.log(`sitemap: ${resolved} lastmod resolved, ${undated} without a date`);
}
// Hub captures of the seven games, plus self-hosted faces. JSON beside
// the pictures is a local record and is not deployed.
{
  const mediaSrc = path.join(HERE, "media");
  if (fs.existsSync(mediaSrc)) {
    fs.cpSync(mediaSrc, path.join(OUT, "media"), {
      recursive: true,
      filter: (src) => !src.endsWith(".json"),
    });
  }
}
{
  const fontSrc = path.join(HERE, "fonts");
  if (fs.existsSync(fontSrc)) {
    fs.cpSync(fontSrc, path.join(OUT, "fonts"), { recursive: true });
  }
}

// --- games ---
// spirehold's own script runs `tsc && vite build`; the typecheck is for dev
// only and adds a minute of CI for zero deploy value, so build vite directly.
vite(path.join(ROOT, "games", "spirehold"), "spirehold");
// HUB_EXTERNALS=1: keep "three*" bare in the bundle — the importmap tankRallyData injects
// resolves them onto the one vendored copy (see games/tank-rally/vite.config.js).
vite(path.join(ROOT, "games", "tank-rally"), "tank-rally", { HUB_EXTERNALS: "1" });
await tankRallyData(path.join(ROOT, "games", "tank-rally"), "tank-rally");
// heroes-rise: plain vite game (three.js bundled normally, no special env).
vite(path.join(ROOT, "games", "heroes-rise"), "heroes-rise");
// zombie-attack wraps vite in tools/build.mjs (workspace-local TEMP/TMP for
// esbuild scratch files on this machine). Extra argv is passed through to
// `vite build`, so the base/outDir flags reach vite untouched.
{
  const dir = path.join(ROOT, "games", "zombie-attack");
  prepareGame(dir);
  run("node", [
    path.join("tools", "build.mjs"),
    `--base=/games/zombie-attack/`,
    `--outDir=${path.join(OUT, "games", "zombie-attack")}`,
    "--emptyOutDir",
  ], dir);
}

singleFile(path.join(ROOT, "games", "pelican-bike"), "pelican-bike");
singleFile(path.join(ROOT, "games", "cargo-deck"), "cargo-deck");
singleFile(path.join(ROOT, "games", "drift-circuit"), "drift-circuit");

vite(path.join(ROOT, "games", "bounce-hero", "local"), "bounce-hero");
// bounce-hero's OSS-off fallback points at the site root ("/fonts/..."),
// which is outside its subpath. Rewrite to relative so the fonts shipped in
// its own dist actually resolve on the hub (and ?assets=local keeps working).
{
  const bhDir = path.join(OUT, "games", "bounce-hero");
  const bh = path.join(bhDir, "index.html");
  let html = fs.readFileSync(bh, "utf8");
  // Two spellings: JS uses "...", the <link onerror> attribute uses '...'.
  html = html.replaceAll('"/fonts/silkscreen.css"', '"./fonts/silkscreen.css"');
  html = html.replaceAll("'/fonts/silkscreen.css'", "'./fonts/silkscreen.css'");
  fs.writeFileSync(bh, html);
  // Keep local/public harnesses untouched for bounce-hero dev scripts, but do
  // not ship test harnesses or progress trackers into the production deploy tree.
  for (const junk of ["progress.html", "cdn/p10-r1", "cdn/p10-r2", "cdn/p10-r3"]) {
    fs.rmSync(path.join(bhDir, junk), { recursive: true, force: true });
  }
}

// --- content pages: guides, about, contact, terms, privacy (zh + /en/) ---
// The renderer validates the content and throws on a thin, half-translated,
// or broken-link page, which stops the build here. It runs after the games
// because its link check reads the deploy tree.
for (const row of renderContent({ contentDir: path.join(HERE, "src", "content"), outDir: OUT })) {
  if (row.locale === "zh") {
    console.log(`content: /${row.out.replace(/index\.html$/, "")} (+ /en)  zh ${row.zh} chars, en ${row.en} words`);
  }
}

{
  const fbOut = path.join(OUT, "feedback");
  fs.mkdirSync(fbOut, { recursive: true });
  fs.copyFileSync(
    path.join(HERE, "src", "feedback", "feedback.js"),
    path.join(fbOut, "feedback.js"),
  );
  const tag = `<script type="module" src="/feedback/feedback.js"></script>`;
  // The back-to-hub chip is authored zh in the game sources; this swap names
  // it in English for English players on deployed pages, and back to Chinese
  // when the player switches language inside the game — the games repaint
  // live and set <html> lang/data-locale, so a MutationObserver re-runs the
  // swap instead of freezing the load-time locale. Same locale resolution as
  // the games (gl.locale -> first navigator.languages tag, zh* -> zh -> en).
  // Anchor href="https://tot.hk/" stays unchanged in the DOM (heroes-rise
  // queries it by selector), while the injected guide link points to /en/guides/
  // when the active locale is English.
  const hubLink = `<script data-gl="hub-link">(function(){try{var ZH="返回 game-lab",EN="Back to game-lab";function loc(){var s=null;try{s=localStorage.getItem("gl.locale")}catch(e){}if(s!=="zh"&&s!=="en"){var t=(navigator.languages&&navigator.languages[0])||navigator.language||"";s=/^zh/i.test(t)?"zh":"en"}return s}function swap(){var en=loc()==="en";var a=document.querySelectorAll('a[href="https://tot.hk/"]:not([data-i18n])');for(var i=0;i<a.length;i++){var x=a[i].textContent.trim();if(en&&x===ZH)a[i].textContent=EN;else if(!en&&x===EN)a[i].textContent=ZH}var g=document.querySelectorAll('a[data-gl="guide"]');for(var j=0;j<g.length;j++){g[j].textContent=en?"Full guide":"完整攻略";var h=g[j].getAttribute("href")||"";g[j].setAttribute("href",h.replace(/^\\/(?:en\\/)?guides\\//,en?"/en/guides/":"/guides/"))}}swap();document.addEventListener("click",function(ev){var el=ev.target&&ev.target.closest&&ev.target.closest('a[href="https://tot.hk/"]');if(el&&loc()==="en"&&!ev.metaKey&&!ev.ctrlKey&&!ev.shiftKey&&!ev.altKey&&ev.button===0){ev.preventDefault();location.href="/en/"}},false);if(typeof MutationObserver!=="undefined")new MutationObserver(swap).observe(document.documentElement,{attributes:true,attributeFilter:["lang","data-locale"]})}catch(e){}})();</script>`;
  // Every game page links its guide from the intro card, beside the hub link.
  // Three anchors, tried in turn: the card's hub link by id (five games), the
  // same link marked data-i18n="seo.hub" (drift-circuit), or the first hub
  // link that is not the fixed chip (heroes-rise, pelican-bike). The label is
  // swapped to English by the hub-link script; each game's own i18n pass
  // leaves the link alone because it carries no key.
  const HUB_IN_CARD = [
    /<a\b[^>]*\bid="seo-hub"[^>]*>[\s\S]*?<\/a>/,
    /<a\b[^>]*\bdata-i18n="seo\.hub"[^>]*>[\s\S]*?<\/a>/,
    /<a\b(?![^>]*position:fixed)[^>]*href="https:\/\/tot\.hk\/"[^>]*>[\s\S]*?<\/a>/,
  ];
  const guideLink = (name) => `<a data-gl="guide" href="/guides/${name}/">完整攻略</a>`;
  let injected = 0;
  const gamesDir = path.join(OUT, "games");
  if (fs.existsSync(gamesDir)) {
    for (const name of fs.readdirSync(gamesDir)) {
      const file = path.join(gamesDir, name, "index.html");
      if (!fs.existsSync(file)) continue;
      const source = fs.readFileSync(file, "utf8");
      let html = source;
      if (!html.includes('data-gl="guide"')) {
        const anchor = HUB_IN_CARD.find((re) => re.test(html));
        if (anchor) html = html.replace(anchor, (m) => `${m}${guideLink(name)}`);
        else console.warn(`inject: no hub link in a card on /games/${name}/, guide link skipped`);
      }
      let snippets = "";
      if (!html.includes("/feedback/feedback.js")) snippets += `  ${tag}\n`;
      if (!html.includes('data-gl="hub-link"')) snippets += `  ${hubLink}\n`;
      if (!snippets && html === source) continue;
      const at = html.lastIndexOf("</body>");
      if (at === -1) {
        console.warn(`inject: no </body> in ${file}, skipped`);
        continue;
      }
      fs.writeFileSync(file, html.slice(0, at) + snippets + html.slice(at));
      injected++;
    }
  }
  console.log(`feedback + hub-link + guide-link: injected into ${injected} game page(s)`);

  // Regression gate: fullscreen-canvas games that ship an About modal (.crawl-card)
  // must hide it with display:none when closed so it is never occluded behind a
  // fixed canvas inside overflow:hidden (hidden-text spam risk).
  const MODAL_GAMES = ["spirehold", "tank-rally", "heroes-rise", "bounce-hero", "cargo-deck", "drift-circuit"];
  for (const name of MODAL_GAMES) {
    const dir = path.join(OUT, "games", name);
    const files = [path.join(dir, "index.html")];
    const assetsDir = path.join(dir, "assets");
    if (fs.existsSync(assetsDir)) {
      for (const f of fs.readdirSync(assetsDir)) {
        if (f.endsWith(".css")) files.push(path.join(assetsDir, f));
      }
    }
    const combined = files.filter((f) => fs.existsSync(f)).map((f) => fs.readFileSync(f, "utf8")).join("\n");
    if (!/\.crawl-card\s*\{[^}]*display\s*:\s*none/.test(combined)) {
      throw new Error(`crawl-card gate failed: /games/${name}/ must hide closed .crawl-card with display:none`);
    }
    if (!/\.crawl-card\.open\s*\{[^}]*display\s*:\s*block/.test(combined)) {
      throw new Error(`crawl-card gate failed: /games/${name}/ must restore display:block on .crawl-card.open`);
    }
  }
  console.log(`crawl-card gate: ${MODAL_GAMES.length} fullscreen game(s) verified`);
}

// --- Google AdSense (see DEPLOY.md § AdSense) ---
//
// The script `client=` param keeps the product prefix (`ca-pub-…`). ads.txt
// must list the same account with that prefix removed (`pub-…`). Google's
// Sites checker reports Unauthorized when the file exists but does not
// contain the account's pub- ID.
// https://support.google.com/adsense/answer/12171612
// https://support.google.com/adsense/answer/9785052
const injectAdSense = () => {
  let cfg = {};
  try {
    cfg = JSON.parse(fs.readFileSync(path.join(HERE, "src", "ads.config.json"), "utf8"));
  } catch { /* missing or broken config = ads off */ }
  const client = typeof cfg.adsenseClient === "string" ? cfg.adsenseClient.trim() : "";
  if (!cfg.enabled || !/^ca-pub-\d{16}$/.test(client)) {
    console.log("adsense: disabled or client not set (site/src/ads.config.json) — no ad code injected");
    return;
  }
  // fetchpriority=low: the ad fetch yields its bandwidth to the game's bytes during
  // the boot window (three.js alone was 3.5 s of a 76 s cold boot on a slow link).
  // The request still fires and the slot still fills — only its priority changes.
  const snippet = `<script async src="https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=${client}" crossorigin="anonymous" fetchpriority="low"></script>`;
  // Only text-rich reading/landing pages carry AdSense: the zh and en hubs,
  // the eight per-game guides in both locales, and the devlog articles in both
  // locales. Fullscreen WebGL canvas game pages (/games/*), 404.html, directory
  // indexes (/guides/, /en/guides/, /articles/, /en/articles/) and trust pages
  // (about/contact/terms/privacy) carry none.
  const subpageTargets = (dir) => (fs.existsSync(dir)
    ? fs.readdirSync(dir, { withFileTypes: true })
        .filter((e) => e.isDirectory())
        .map((e) => path.join(dir, e.name, "index.html"))
    : []);
  const targets = [
    path.join(OUT, "index.html"),
    path.join(OUT, "en", "index.html"),
    ...subpageTargets(path.join(OUT, "guides")),
    ...subpageTargets(path.join(OUT, "en", "guides")),
    ...subpageTargets(path.join(OUT, "articles")),
    ...subpageTargets(path.join(OUT, "en", "articles")),
  ];
  let injected = 0;
  for (const file of targets) {
    if (!fs.existsSync(file)) continue;
    let html = fs.readFileSync(file, "utf8");
    if (html.includes("adsbygoogle.js")) continue; // idempotent on re-runs
    if (!html.includes("</head>")) {
      console.warn(`adsense: no </head> in ${file}, skipped`);
      continue;
    }
    fs.writeFileSync(file, html.replace("</head>", `  ${snippet}\n</head>`));
    injected++;
  }
  // Drop the product prefix (`ca-`, or `ca-video-` if a future client uses it).
  // `ca-pub-4340…` → `pub-4340…`. The 16-digit account id is unchanged.
  const publisherId = client.replace(/^(?:ca-video-|ca-)/, "");
  fs.writeFileSync(
    path.join(OUT, "ads.txt"),
    `google.com, ${publisherId}, DIRECT, f08c47fec0942fa0\n`,
  );
  console.log(`adsense: ${client} injected into ${injected} page(s), ads.txt written (${publisherId})`);
};
injectAdSense();

// --- summary ---
const size = (p) => {
  let n = 0;
  for (const e of fs.readdirSync(p, { withFileTypes: true, recursive: true })) {
    if (e.isFile()) n += fs.statSync(path.join(e.parentPath ?? e.path, e.name)).size;
  }
  return n;
};
console.log("\n=== build done ===");
for (const entry of fs.readdirSync(path.join(OUT, "games"))) {
  const dir = path.join(OUT, "games", entry);
  console.log(`  /games/${entry}/  ${(size(dir) / 1024 / 1024).toFixed(1)} MB`);
}
console.log(`  total: ${(size(OUT) / 1024 / 1024).toFixed(1)} MB -> ${path.relative(ROOT, OUT)}`);
