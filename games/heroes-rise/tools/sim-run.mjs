#!/usr/bin/env node
/**
 * Headless sim runner (port side of the parity harness).
 *
 * Bundles src/sim/run.ts with esbuild into .sim/run.mjs, imports it
 * in-process, and forwards the CLI via process.argv:
 *
 *   node tools/sim-run.mjs --seed 42 --hero chijin --difficulty normal
 *        --seconds 150 --no-bots 1 --sample-ticks 30 --out .sim/traj.jsonl
 *
 * Row shape matches tools/record-original.mjs's SAMPLE_JS so the two
 * trajectories can be diffed tick by tick.
 */
import { build } from "esbuild";
import { pathToFileURL } from "node:url";
import path from "node:path";
import { fileURLToPath } from "node:url";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const GAME = path.resolve(HERE, "..");

const argv = process.argv.slice(2);
const wantHelp = argv.includes("--help") || argv.includes("-h");
if (wantHelp) {
  console.log("usage: node tools/sim-run.mjs [--seed N] [--hero id] [--difficulty easy|normal|hard] [--seconds S] [--no-bots 1|0] [--sample-ticks N] [--out file.jsonl]");
  process.exit(0);
}

await build({
  entryPoints: [path.join(GAME, "src/sim/run.ts")],
  bundle: true,
  platform: "node",
  format: "esm",
  outfile: path.join(GAME, ".sim/run.mjs"),
  logLevel: "warning",
});

await import(pathToFileURL(path.join(GAME, ".sim/run.mjs")).href);
