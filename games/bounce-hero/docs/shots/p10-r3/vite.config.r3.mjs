// P10-R3 取证用 vite 启动配置（写在 shots 目录内，避免改 local/vite.config.*）。
// 唯一作用：usePolling —— Windows 上 chokidar 原生 fs.watch 会在编辑器写临时文件
// （audio.js~RF*.TMP）时抛 EBUSY 把 vite 打死，轮询模式绕开这个已知坑。
// root 仍是 local/，所以 /src/audio.js 与 /cdn/p10-r3/harness.html 路径不变。
export default {
  root: "C:/code/projects/empty/game-2/local",
  server: {
    port: 5173,
    strictPort: true,
    watch: { usePolling: true, interval: 400 },
  },
};
