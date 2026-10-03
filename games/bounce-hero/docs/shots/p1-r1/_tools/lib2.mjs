// 小助手：act() —— pushInput 等返回 undefined 的调用包装（避免 JSON.stringify(undefined) -> '[object Object]'）
export const act = async (target, expr) => {
  const { evalJson } = await import("../../../../tools/lib/cdp.mjs");
  return evalJson(target, `(() => { ${expr}; return "ok"; })()`);
};
export { openTab, closeTab, evalJs, evalJson, waitFor, pollJson, sleep, screenshot, wake } from "../../../../tools/lib/cdp.mjs";
