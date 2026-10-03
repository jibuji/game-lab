import { defineConfig } from 'vite';
export default defineConfig({
  server: {
    host: "127.0.0.1",
    port: 5213,
    strictPort: true,
    // The capture harness navigates once and then screenshots for many seconds.
    // An HMR reload mid-capture kills the CDP session ("Inspected target
    // navigated"), so the dev server for captures must not push updates.
    hmr: false,
    watch: { ignored: ["**/shots/**", "**/review/**"] },
  },
  cacheDir: "./.vite-cache",
});
