import { readFileSync } from "node:fs";
const src = readFileSync(new URL("../../scripts/lib/data/tank.yml", import.meta.url), "utf8");
const { parseYaml } = await import("../../runtime/loader/yaml-parse.js");
const doc = parseYaml(src);
const c = doc?.contacts;
console.log("contacts type:", Array.isArray(c) ? "array" : typeof c, "len:", c?.length);
console.log("contacts[0]:", JSON.stringify(c?.[0]), "type:", typeof c?.[0], "iterable:", c?.[0] != null && typeof c[0][Symbol.iterator] === "function");
console.log("all entries:", (c ?? []).map((v) => `${typeof v}:${Array.isArray(v) ? JSON.stringify(v) : JSON.stringify(v)}`).join(" | "));