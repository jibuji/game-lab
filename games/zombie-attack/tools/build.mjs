#!/usr/bin/env node
/**
 * Production build.
 *
 * Wraps `vite build` with a workspace-local TEMP/TMP. esbuild writes its
 * transpile scratch files to the system temp directory, which is denied on
 * this machine, so the build dies with a bare "Access is denied" that looks
 * like a bundler bug rather than an environment one.
 */
import { spawn } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { ROOT } from "./cdp.mjs";

const tmp = path.join(ROOT, ".buildtmp");
fs.mkdirSync(tmp, { recursive: true });

const vite = path.join(ROOT, "node_modules", "vite", "bin", "vite.js");
const child = spawn(process.execPath, [vite, "build", ...process.argv.slice(2)], {
  cwd: ROOT,
  stdio: "inherit",
  env: { ...process.env, TEMP: tmp, TMP: tmp, TMPDIR: tmp },
});
child.on("exit", (code) => process.exit(code ?? 1));
