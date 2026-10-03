// p24-serve.mjs — a static file server for the built snapshot. The shared dev server on 5173 reloads the
// page whenever another agent saves, which silently restarts a race under a measurement; a built bundle
// served from disk never changes while a run is in flight.
import { createServer } from "node:http";
import { readFile, stat } from "node:fs/promises";
import { join, extname, resolve, normalize } from "node:path";
import { dirname } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const DIR = resolve(ROOT, process.argv[2] ?? "dist");
const PORT = Number(process.argv[3] ?? 5199);
const TYPES = { ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".mjs": "text/javascript; charset=utf-8",
  ".json": "application/json", ".yml": "text/yaml; charset=utf-8", ".yaml": "text/yaml; charset=utf-8",
  ".scene": "text/yaml; charset=utf-8", ".css": "text/css", ".png": "image/png", ".jpg": "image/jpeg",
  ".mp3": "audio/mpeg", ".svg": "image/svg+xml" };

createServer(async (req, res) => {
  try {
    let p = decodeURIComponent(new URL(req.url, "http://x").pathname);
    if (p.endsWith("/")) p += "index.html";
    const file = join(DIR, normalize(p).replace(/^([/\\])+/, ""));
    if (!file.startsWith(DIR)) { res.writeHead(403).end(); return; }
    const s = await stat(file);
    const body = await readFile(s.isDirectory() ? join(file, "index.html") : file);
    res.writeHead(200, { "content-type": TYPES[extname(file)] ?? "application/octet-stream", "cache-control": "no-store" });
    res.end(body);
  } catch { res.writeHead(404).end("not found"); }
}).listen(PORT, () => console.log(`serving ${DIR} on http://localhost:${PORT}/`));
