import { defineConfig } from "vite";
import { fileURLToPath } from "node:url";
import { dirname, resolve } from "node:path";
import { yaml } from "./runtime/loader/yaml-plugin.js";

const root = dirname(fileURLToPath(import.meta.url));

// The game tree (scripts/, places/, templates/, ui/, *.yaml) is authored data, not source: it is served
// as-is so a module can import a .yml data file or a .scene placement at runtime, exactly as it would in
// production. Everything under assets/ is served at the web root because the data files name those paths.
export default defineConfig({
  root,
  publicDir: false,
  server: { port: 5173, open: true },
  plugins: [yaml()],
  resolve: {
    alias: [
      // `import ... from "builtin/vec3"` and friends resolve to this project's runtime modules.
      { find: /^builtin\/(.*)$/, replacement: resolve(root, "runtime/builtins/$1.js") },
      { find: /^@\/(.*)$/, replacement: resolve(root, "$1") },
    ],
  },
  build: { target: "es2022", outDir: "dist", emptyOutDir: true },
});
