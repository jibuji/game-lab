import { openTab, closeTab, evalJs, evalJson, sleep, wake, waitFor, req } from "../../../../tools/lib/cdp.mjs";
const t = await openTab("http://localhost:5173/");
try {
  await wake(t);
  await sleep(4000);
  const probe = await evalJson(t, `({
    hasBh: typeof window.__bh !== "undefined",
    ready: window.__bh?.ready ?? null,
    err: window.__bootError ?? null,
    canvases: document.querySelectorAll("canvas").length,
    bodyLen: document.body?.innerHTML?.length ?? 0,
    scripts: [...document.querySelectorAll("script")].map(s => s.type + ":" + (s.src || "inline")).slice(0, 10)
  })`).catch((e) => ({ probeError: String(e).slice(0, 300) }));
  console.log("PROBE:", JSON.stringify(probe, null, 1));
  const list = await req("/targets").catch((e) => ({ err: String(e).slice(0, 200) }));
  const ts = (list?.result ?? list)?.targetInfos ?? list?.targets ?? null;
  if (ts) console.log("TABS:", ts.filter(x => x.type === "page").map(x => x.title + " | " + x.url).join("\n      "));
} finally { await closeTab(t).catch(() => {}); }
process.exit(0);
