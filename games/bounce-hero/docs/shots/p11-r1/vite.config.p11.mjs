// P11 取证用 vite 启动配置（写在 docs/shots/p11-r1/ 内，不动 local/vite.config.js）。
//
// 为什么需要自己的 server：
//   2026-09-30 20:15 起 :5173 被 P10-R3 的 docs/shots/p10-r3/vite.config.r3.mjs 接管。那个配置是一个裸对象，
//   **没有** local/vite.config.js 里的 `resolve.alias["builtin/tween"]` 和 yaml 插件，于是
//   /@fs/.../scripts/game.js 直接 500（Failed to resolve import "builtin/tween"）——整个页面起不来。
//   本文件照抄 local/vite.config.js 的 alias + yaml 插件，另起一个端口，测量不被别人的重启打断。
//
// 两个 Windows 坑：
//   * 配置文件放在 docs/ 下，`import ... from "vite"` 解析不到（ERR_MODULE_NOT_FOUND）——所以用
//     createRequire 从 local/package.json 解析依赖，并且导出裸对象而不是 defineConfig()。
//   * usePolling：chokidar 的 fs.watch 在别的 agent 写临时文件（*.TMP）时会抛 EBUSY 把 vite 打死
//     （P10-R3 同一个坑），轮询绕开。
import { createRequire } from "node:module";

const require = createRequire("C:/code/projects/empty/game-2/local/package.json");
const yaml = require("js-yaml");
const root = "C:/code/projects/empty/game-2/local";
const PORT = Number(process.env.P11_PORT || 5175);

export default {
  root,
  resolve: { alias: { "builtin/tween": `${root}/src/tween.js` } },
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
    port: PORT,
    strictPort: true,
    // 配置文件放在 docs/ 下会让 vite 的 workspace-root 探测落到 docs/，scripts/ 就在 allow list 之外了
    // （403 Restricted）。显式放行整个仓库。
    fs: { allow: ["C:/code/projects/empty/game-2"] },
    watch: { usePolling: true, interval: 400, ignored: ["**/*.tmp", "**/.*.tmpdir/**", "**/.git/**"] },
  },
};