/**
 * Global browser concurrency gate.
 *
 * Every harness run launches a headless Chromium doing *software* WebGL
 * (SwiftShader — there is no GPU available headless here), which is pure CPU and
 * roughly a full core per browser. With a dozen agents testing at once that
 * saturates the machine and makes everything, including the editor and whatever
 * else is running, crawl.
 *
 * So browsers are a scarce shared resource: this is a cross-process semaphore
 * that caps how many may run at once, no matter how many agents ask. Everyone
 * else waits their turn instead of piling on.
 *
 *   ZOO_MAX_BROWSERS=3   (default 3)
 */
import fs from "node:fs";
import path from "node:path";
import { ROOT } from "./cdp.mjs";

const SLOT_DIR = path.join(ROOT, ".browser-slots");
const MAX = Math.max(1, Number(process.env.ZOO_MAX_BROWSERS || 3));
/** A lock older than this belongs to a process that died. Reclaim it. */
const STALE_MS = Number(process.env.ZOO_LOCK_STALE_MS || 10 * 60 * 1000);

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

function slotPath(i) {
  return path.join(SLOT_DIR, `slot-${i}.lock`);
}

function reclaimIfStale(p) {
  try {
    const st = fs.statSync(p);
    if (Date.now() - st.mtimeMs > STALE_MS) {
      fs.unlinkSync(p);
      return true;
    }
  } catch {}
  return false;
}

/**
 * Wait for a free browser slot and take it.
 * @returns {Promise<{index:number, release:()=>void}>}
 */
export async function acquireBrowserSlot(label = "harness") {
  fs.mkdirSync(SLOT_DIR, { recursive: true });
  let announced = false;

  for (;;) {
    for (let i = 0; i < MAX; i++) {
      const p = slotPath(i);
      try {
        // 'wx' fails if the file exists, and is atomic across processes.
        fs.writeFileSync(p, JSON.stringify({ pid: process.pid, label, at: Date.now() }), { flag: "wx" });
        let released = false;
        const release = () => {
          if (released) return;
          released = true;
          try {
            fs.unlinkSync(p);
          } catch {}
        };
        const onExit = () => release();
        process.once("exit", onExit);
        process.once("SIGINT", () => {
          release();
          process.exit(130);
        });
        process.once("SIGTERM", () => {
          release();
          process.exit(143);
        });
        return { index: i, release };
      } catch (err) {
        if (err.code !== "EEXIST") throw err;
        reclaimIfStale(p);
      }
    }
    if (!announced) {
      console.log(`  … waiting for a browser slot (max ${MAX} running)`);
      announced = true;
    }
    await sleep(1200);
  }
}

/** Release everything this process holds. Safe to call repeatedly. */
export function releaseAllSlots() {
  try {
    for (const f of fs.readdirSync(SLOT_DIR)) {
      const p = path.join(SLOT_DIR, f);
      try {
        const info = JSON.parse(fs.readFileSync(p, "utf8"));
        if (info.pid === process.pid) fs.unlinkSync(p);
      } catch {}
    }
  } catch {}
}

export const MAX_BROWSERS = MAX;
