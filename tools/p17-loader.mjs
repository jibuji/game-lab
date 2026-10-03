// p17-loader.mjs — lets plain `node` import the game's data files.
//   node --import ./tools/p17-register.mjs tools/p17-sim.mjs
// The game is authored as `import B from "./lib/data/bots.yml"` and `import ... from "builtin/physics"`;
// neither resolves under bare Node. This reproduces exactly what vite.config.js does (the yaml plugin and
// the builtin/* alias) so a module can be run headless, outside the browser and outside the HMR dev server.

import { pathToFileURL, fileURLToPath } from "node:url";
import { dirname, resolve as rpath, normalize, sep } from "node:path";

const ROOT = rpath(dirname(fileURLToPath(import.meta.url)), "..");

export async function resolve(specifier, context, next) {
  if (specifier.startsWith("builtin/")) {
    return next(pathToFileURL(rpath(ROOT, "runtime/builtins", specifier.slice(8) + ".js")).href, context);
  }
  if (specifier.startsWith("@/")) {
    return next(pathToFileURL(rpath(ROOT, specifier.slice(2))).href, context);
  }
  if ((specifier.startsWith("./") || specifier.startsWith("../")) && context.parentURL?.startsWith("file:")) {
    const base = dirname(decodeURIComponent(new URL(context.parentURL).pathname).replace(/^\//, ""));
    const abs = normalize(rpath(base, specifier));
    if (abs.endsWith(".yml") || abs.endsWith(".yaml")) return { url: pathToFileURL(abs).href, shortCircuit: true, format: "yaml" };
  }
  return next(specifier, context);
}

export async function load(url, context, next) {
  if (context.format === "yaml" || url.endsWith(".yml") || url.endsWith(".yaml")) {
    const { readFileSync } = await import("node:fs");
    const { parseYaml } = await import(pathToFileURL(rpath(ROOT, "runtime/loader/yaml-parse.js")).href);
    const file = url.startsWith("file:") ? decodeURIComponent(new URL(url).pathname).replace(/^\//, "") : url;
    const data = parseYaml(readFileSync(file, "utf8"));
    return { format: "module", shortCircuit: true, source: `export default ${JSON.stringify(data ?? null)};` };
  }
  return next(url, context);
}
