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
});
