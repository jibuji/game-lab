#!/usr/bin/env node
// 盲评配对器：把两张截图随机配成 A/B，映射只打印给 lead（写入 lead 的对话上下文，不落盘）。
// 用法：node scripts/lead/blindpair.mjs <ours.png> <ref.png> <pairDir>
// 产出：<pairDir>/A.png、<pairDir>/B.png；stdout 打印 "KEY: A=... B=..."（lead 勿传给 critic）。
import { copyFileSync, mkdirSync } from "node:fs";
import { resolve } from "node:path";

const [ours, ref, dir] = process.argv.slice(2);
if (!ours || !ref || !dir) {
  console.error("usage: node scripts/lead/blindpair.mjs <ours.png> <ref.png> <pairDir>");
  process.exit(1);
}
mkdirSync(dir, { recursive: true });
const oursIsA = Math.random() < 0.5;
copyFileSync(ours, resolve(dir, oursIsA ? "A.png" : "B.png"));
copyFileSync(ref, resolve(dir, oursIsA ? "B.png" : "A.png"));
console.log(`KEY: A=${oursIsA ? "ours" : "reference"} B=${oursIsA ? "reference" : "ours"}  (pairDir=${dir})`);
