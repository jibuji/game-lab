import { defineConfig } from "vite";

export default defineConfig({
  server: {
    port: 5180,
    strictPort: true,
    host: "127.0.0.1",
    // Vite's native watcher dies with EBUSY on Windows whenever it sees its own
    // scratch files (and locked browser profiles). Polling is slower but stable,
    // and nothing here needs sub-second HMR: the harness reloads the page itself.
    watch: {
      usePolling: true,
      interval: 400,
      ignored: [
        "**/node_modules/**",
        "**/.npm-cache/**",
        "**/.chrome-*/**",
        "**/.browser-slots/**",
        "**/shots/**",
        "**/dist/**",
        "**/tools/**",
        "**/.*",
      ],
    },
  },
  build: {
    target: "es2020",
    outDir: "dist",
    sourcemap: true,
  },
});
