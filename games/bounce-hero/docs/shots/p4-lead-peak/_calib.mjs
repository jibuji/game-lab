#!/usr/bin/env node
// 标定新 tileCheck 的阈值：拿已知好图（smoke-full.png）与已知坏图（上一轮的平铺帧）比。
import { readFileSync } from "node:fs";
import { resolve, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { decodePng, tileCheck } from "./_lib.mjs";
const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(HERE, "../../..");
for (const f of process.argv.slice(2)) {
  try {
    const img = decodePng(readFileSync(resolve(ROOT, f)));
    const t = tileCheck(img);
    console.log(`${f.padEnd(52)} ${img.w}x${img.h}  minMAD=${String(t.minMad).padStart(7)}  period=${JSON.stringify(t.periodPx)}  => ${t.tiled ? "TILED (BAD)" : "ok"}`);
  } catch (e) { console.log(`${f}  ERR ${String(e.message).slice(0, 80)}`); }
}
