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
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, "..");
const OUT = path.join(HERE, "dist");

/** Run a command, inheriting stdio; exit the whole build on failure. */
const run = (cmd, args, cwd) => {
  console.log(`==> ${cmd} ${args.join(" ")}  (cwd=${path.relative(ROOT, cwd) || "."})`);
  const r = spawnSync(cmd, args, {
    cwd,
    stdio: "inherit",
    // Windows has no npm shim executable without a shell.
    shell: process.platform === "win32",
    // `playwright` (zombie-attack devDep) downloads ~450MB of browsers on
    // postinstall. The games never run playwright; only test harnesses do.
    env: { ...process.env, PLAYWRIGHT_SKIP_BROWSER_DOWNLOAD: "1" },
  });
  if (r.status !== 0) {
    console.error(`FAILED: ${cmd} ${args.join(" ")} (exit ${r.status})`);
    process.exit(r.status ?? 1);
  }
};

/** Install locked deps only when node_modules is absent (fast repeat runs). */
const npmCi = (dir) => {
  if (fs.existsSync(path.join(dir, "node_modules"))) return;
  run("npm", ["ci", "--no-audit", "--no-fund"], dir);
};

/** Vite game: build straight into the hub output tree with the right base. */
const vite = (dir, name) => {
  npmCi(dir);
  const outDir = path.join(OUT, "games", name);
  run("npx", [
    "vite", "build",
    `--base=/games/${name}/`,
    `--outDir=${outDir}`,
    "--emptyOutDir",
  ], dir);
};

/** esbuild single-file game: npm build, then copy dist/index.html over. */
const singleFile = (dir, name) => {
  npmCi(dir);
  run("node", ["build.mjs"], dir);
  const dest = path.join(OUT, "games", name);
  fs.mkdirSync(dest, { recursive: true });
  fs.copyFileSync(path.join(dir, "dist", "index.html"), path.join(dest, "index.html"));
};

fs.rmSync(OUT, { recursive: true, force: true });
fs.mkdirSync(OUT, { recursive: true });

// --- hub shell (plain files, no build step) ---
for (const f of ["index.html", "404.html"]) {
  fs.copyFileSync(path.join(HERE, f), path.join(OUT, f));
}
fs.copyFileSync(path.join(HERE, "src", "_headers"), path.join(OUT, "_headers"));

// --- games ---
// spirehold's own script runs `tsc && vite build`; the typecheck is for dev
// only and adds a minute of CI for zero deploy value, so build vite directly.
vite(path.join(ROOT, "games", "spirehold"), "spirehold");
vite(path.join(ROOT, "games", "tank-rally"), "tank-rally");
// zombie-attack wraps vite in tools/build.mjs (workspace-local TEMP/TMP for
// esbuild scratch files on this machine). Extra argv is passed through to
// `vite build`, so the base/outDir flags reach vite untouched.
{
  const dir = path.join(ROOT, "games", "zombie-attack");
  npmCi(dir);
  run("node", [
    path.join("tools", "build.mjs"),
    `--base=/games/zombie-attack/`,
    `--outDir=${path.join(OUT, "games", "zombie-attack")}`,
    "--emptyOutDir",
  ], dir);
}

singleFile(path.join(ROOT, "games", "pelican-bike"), "pelican-bike");
singleFile(path.join(ROOT, "games", "cf-transport-ship"), "cf-transport-ship");
singleFile(path.join(ROOT, "games", "qq-speed"), "qq-speed");

vite(path.join(ROOT, "games", "bounce-hero", "local"), "bounce-hero");
// bounce-hero's OSS-off fallback points at the site root ("/fonts/..."),
// which is outside its subpath. Rewrite to relative so the fonts shipped in
// its own dist actually resolve on the hub (and ?assets=local keeps working).
{
  const bh = path.join(OUT, "games", "bounce-hero", "index.html");
  let html = fs.readFileSync(bh, "utf8");
  // Two spellings: JS uses "...", the <link onerror> attribute uses '...'.
  html = html.replaceAll('"/fonts/silkscreen.css"', '"./fonts/silkscreen.css"');
  html = html.replaceAll("'/fonts/silkscreen.css'", "'./fonts/silkscreen.css'");
  fs.writeFileSync(bh, html);
}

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
