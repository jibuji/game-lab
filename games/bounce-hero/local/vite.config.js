import { defineConfig } from "vite";
import yaml from "js-yaml";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.dirname(fileURLToPath(import.meta.url));

export default defineConfig({
  root,
  resolve: {
    alias: {
      "builtin/tween": path.join(root, "src/tween.js"),
    },
  },
  plugins: [
    {
      name: "yaml",
      transform(code, id) {
        if (!id.endsWith(".yml") && !id.endsWith(".yaml")) return null;
        return { code: `export default ${JSON.stringify(yaml.load(code))}`, map: null };
      },
    },
  ],
  server: {
    host: true,
    port: 5173,
    strictPort: true,
    watch: {
      // 轮询模式：Windows 上 chokidar 的原生 fs.watch 会在编辑器写临时文件
      // （audio.js~RF*.TMP 这类）时抛 EBUSY (win32 1175) 把 vite 进程打死。
      // 2026-10-01 P10-R3 因此另起了一份只有 usePolling 的配置抢占 5173，
      // 代价是丢了 resolve.alias 与 yaml 插件 —— 正是 20:30「整页白屏」事故的成因。
      // 现在把轮询合并进标准配置，别再用旁路配置。
      usePolling: true,
      interval: 400,
      ignored: ["**/*.tmp", "**/.*.tmpdir/**", "**/.git/**"],
    },
  },
});
