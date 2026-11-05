import { defineConfig } from "vite";
import { fileURLToPath } from "node:url";
import { dirname, resolve, join } from "node:path";
import { mkdirSync } from "node:fs";
import { yaml } from "./runtime/loader/yaml-plugin.js";

const root = dirname(fileURLToPath(import.meta.url));

// esbuild's service deletes its scratch file when it exits. On Windows that delete fails with
// "Access is denied" if anything else is holding the shared %TEMP%, and the build then aborts *after*
// reporting "modules transformed" — a failure that has nothing to do with the code. Give esbuild a
// private directory inside the repository, created here because this runs before esbuild starts.
const buildTmp = join(root, ".build-tmp");
mkdirSync(buildTmp, { recursive: true });
process.env.TEMP = buildTmp;
process.env.TMP = buildTmp;

// The game tree (scripts/, places/, templates/, ui/, *.yaml) is authored data, not source: it is served
// as-is so a module can import a .yml data file or a .scene placement at runtime, exactly as it would in
// production. Everything under assets/ is served at the web root because the data files name those paths.
export default defineConfig({
  root,
  publicDir: false,
  server: {
    port: 5173,
    strictPort: true,
    open: false,
    // Editors and agents write through `<name>.<uuid>.tmpdir` scratch folders next to the real file.
    // Watching those makes the watcher hit EBUSY on Windows and die, so they are ignored outright.
    watch: {
      ignored: ["**/node_modules/**", "**/.git/**", "**/dist/**", "**/*.tmpdir/**", "**/.?.?*.tmpdir/**", "**/.*/**"],
    },
  },
  plugins: [yaml()],
  resolve: {
    alias: [
      // `import ... from "builtin/vec3"` and friends resolve to this project's runtime modules.
      { find: /^builtin\/(.*)$/, replacement: resolve(root, "runtime/builtins/$1.js") },
      { find: /^@\/(.*)$/, replacement: resolve(root, "$1") },
      // ONE copy of three, everywhere: "three" is the WebGPU build — WebGPURenderer with node
      // materials, which falls back to its own WebGL2 backend where WebGPU is missing. Exact-match
      // regex, so "three/tsl" and "three/examples/jsm/..." keep resolving through the package
      // exports; "three/tsl" lands on the same absolute file, so only one three.js instance loads.
      // The hub serves the same idea through its importmap (see site/build.mjs).
      { find: /^three$/, replacement: "three/webgpu" },
    ],
  },
  build: {
    target: "es2022", outDir: "dist", emptyOutDir: true,
    // The hub build (site/build.mjs) ships the authored tree beside the bundle and injects an
    // importmap that points "three" and "three/tsl" at one vendored copy.
    // Bundling three there would plant a SECOND copy next to that one — the "Multiple instances of
    // Three.js" warning, with objects from one copy silently meeting the other across the
    // bundle/tree boundary. With HUB_EXTERNALS=1 the bundle keeps the bare specifiers and the
    // page's importmap resolves them: one copy, shared by engine bundle and authored tree alike.
    // The game's own `npm run build` keeps bundling three — a standalone dist has no importmap.
    rollupOptions: process.env.HUB_EXTERNALS === "1" ? { external: [/^three(?:\/.*)?$/] } : {},
  },
  // tests/ is the suite; .spawn/tests/ is the platform's own copy (bun:test) and is not ours to run.
  test: { include: ["tests/**/*.test.js"], exclude: [".spawn/**", "node_modules/**", "dist/**"] },
});
