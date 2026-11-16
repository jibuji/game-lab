import { defineConfig } from 'vite';
export default defineConfig({
  server: {
    host: "127.0.0.1",
    port: 5217,
    strictPort: true,
    hmr: false,
    watch: { ignored: ["**/recon/**", "**/review/**", "**/shots/**"] },
  },
  cacheDir: "./.vite-cache",
  build: {
    rollupOptions: {
      output: {
        // three is a third-party constant per release: its own chunk parses
        // once and caches immutably while game code iterates (hub _headers
        // caches /assets by content hash anyway). Boot parses both in
        // parallel; game chunk shrinks by ~450KB.
        manualChunks(id) {
          if (id.includes("node_modules/three")) return "three";
        },
      },
    },
  },
});
