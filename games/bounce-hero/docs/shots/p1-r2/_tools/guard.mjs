// P1-R2 测具的公共收尾：所有脚本都必须「有 catch + 非零 exitCode」。
// Node 对未处理的 rejection 也会退 1，但那依赖运行时的默认行为；这里显式兜住，
// 保证 CI/人工跑的时候失败一定是失败（退出码可判），不会被当成通过。
export function guard(name, fn) {
  return Promise.resolve()
    .then(() => fn())
    .catch((e) => {
      console.error(`[${name}] fatal:`, e?.stack || e);
      process.exit(1);
    });
}
