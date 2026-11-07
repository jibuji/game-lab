// The world tree loader. Reads the authored game data — world.config.yaml, places/<p>/config.yaml,
// places/<p>/cells/*.scene, templates/*.js — and hands the runtime plain objects and module namespaces.
// Everything is fetched from this repository over the dev/preview server; nothing leaves the machine.

import { parseYaml } from "./yaml-parse.js";

// A tree path ("scripts/tank.js") is a URL at this game's web root, not a filesystem path. This is
// the single place that turns a tree path into something fetch() and import() accept. In dev the
// base is "/"; in the hub build vite rewrites it to "/games/tank-rally/" via BASE_URL, so authored
// data served next to the bundle resolves no matter where the game is mounted.
export function treeUrl(path) {
  const base = (import.meta.env?.BASE_URL ?? "/").replace(/\/*$/, "/");
  return base + String(path).replace(/^\/+/, "");
}

export async function fetchText(path) {
  const res = await fetch(treeUrl(path));
  if (!res.ok) throw new Error(`${path}: HTTP ${res.status} ${res.statusText}`);
  return res.text();
}

export async function fetchYaml(path) {
  return parseYaml(await fetchText(path));
}

const modCache = new Map();

// Import a behaviour/geometry/template module by tree path. The cache keeps one instance per path, which
// matters because several modules keep per-object memory in module scope (the `mem` maps in tank.js).
export async function loadModule(path) {
  if (modCache.has(path)) return modCache.get(path);
  const p = import(/* @vite-ignore */ treeUrl(path));
  modCache.set(path, p);
  return p;
}

export function clearModuleCache() { modCache.clear(); }

// --- scene files -------------------------------------------------------------------------------
// Line 1 is the format header: "# scene v2 yaml <cellKey>". What follows is one block per placement,
// keyed by object id, its fields at the row's indent. `objects.scene` holds placements with no plain xz.

export function parseScene(text, file) {
  const lines = text.replace(/\r\n?/g, "\n").split("\n");
  let header = "";
  let start = 0;
  if (lines[0]?.startsWith("#")) { header = lines[0].replace(/^#\s*/, "").trim(); start = 1; }
  const cellKey = header.split(/\s+/).pop() || "";
  // Strip comments and blank lines, keeping indentation, then read two-level blocks: id, then fields.
  const rows = [];
  for (let i = start; i < lines.length; i++) {
    const raw = lines[i];
    if (!raw.trim() || /^\s*#/.test(raw)) continue;
    rows.push({ indent: raw.length - raw.replace(/^ +/, "").length, text: raw.trim(), no: i + 1 });
  }
  const objects = {};
  let cur = null;
  for (const row of rows) {
    if (row.indent === 0) {
      const id = unquote(row.text.replace(/:$/, ""));
      cur = { id };
      objects[id] = cur;
    } else if (cur) {
      // A field line is "key: value"; deeper indents and list items belong to the previous field.
      const m = row.text.match(/^("(?:[^"\\]|\\.)*"|[^:]+):\s*(.*)$/);
      if (m && !/^\s*-/.test(row.text)) {
        const key = unquote(m[1]);
        cur[key] = m[2] === "" ? {} : m[2];
      } else if (cur.__raw) {
        cur.__raw.push(row.text);
      }
    }
  }
  return { header, cellKey, file, objects: hydrate(objects) };
}

function unquote(s) {
  const t = String(s).trim();
  if (t[0] === '"' && t.at(-1) === '"') return t.slice(1, -1).replace(/\\"/g, '"').replace(/\\\\/g, "\\");
  if (t[0] === "'" && t.at(-1) === "'") return t.slice(1, -1).replace(/''/g, "'");
  return t;
}

// Scene fields are YAML values written on one line. Rather than re-run the full block parser per row,
// reuse it on the single line: each field becomes a one-entry map, then merge.
function hydrate(objects) {
  for (const obj of Object.values(objects)) {
    for (const [k, v] of Object.entries(obj)) {
      if (k === "__raw") continue;
      if (typeof v !== "string") continue;
      obj[k] = scalarOrFlow(v);
    }
  }
  return objects;
}

function scalarOrFlow(v) {
  try { return parseYaml(v); } catch { return v; }
}

// --- the tree ----------------------------------------------------------------------------------

export async function loadWorld() {
  // Everything that does not depend on the place name starts at once: the config, the asset index
  // and the tree manifest ride the same first flight instead of queueing behind each other. On a
  // high-latency link a serial chain here cost one round trip per file before the first scene
  // was even asked for.
  const configP = fetchYaml("world.config.yaml");
  const assetsP = loadAssetIndex();
  const filesP = listTreeFiles();

  const config = await configP;
  const placeName = config.defaultPlace || "main";
  const placeDir = `places/${placeName}`;
  const place = await fetchYaml(`${placeDir}/config.yaml`);

  // Every scene cell in the place, keyed by cell. All cells are fetched in one parallel flight —
  // serially this was one round trip per cell, which on a ~1.3 s link put ~25 s on the boot
  // alone. Assembly below walks cellFiles in the authored order, so `cells` keys and the
  // `placements` list come out in exactly the order the serial loader produced: spawn order is
  // unchanged.
  const cellFiles = await listCells(placeDir);
  const texts = await Promise.all(cellFiles.map((f) => fetchText(`${placeDir}/cells/${f}`)));
  const cells = {};
  const placements = [];
  for (let i = 0; i < cellFiles.length; i++) {
    const f = cellFiles[i];
    const cell = parseScene(texts[i], `${placeDir}/cells/${f}`);
    cells[cell.cellKey || f.replace(/\.scene$/, "")] = cell;
    for (const o of Object.values(cell.objects)) placements.push({ ...o, id: o.id, cell: cell.cellKey });
  }

  const [assets, files] = await Promise.all([assetsP, filesP]);

  return { config, place, placeName, placeDir, cells, placements, assets, files };
}

async function listCells(placeDir) {
  // The dev server does not answer a directory request with a listing, so the cell set is authored:
  // cells/index.json when present (generated for a bigger world), otherwise the shipped default below.
  // A dev server falls back to index.html for a missing file, so the content type is checked too.
  const res = await fetch(treeUrl(`${placeDir}/cells/index.json`));
  if (res.ok && (res.headers.get("content-type") || "").includes("json")) {
    try { return (await res.json()).files; } catch { /* fall through to the authored list */ }
  }
  // The authored table is keyed by place name ("main"); the directory is "places/main". Try both so a
  // lookup can never silently come back empty and leave the whole world undressed.
  return DEFAULT_CELLS[placeDir] ?? DEFAULT_CELLS[placeDir.split("/").pop()] ?? [];
}

// The authored cell set, keyed by place. Kept as data so the game boots with no directory listing: a new
// cell is added here (or to cells/index.json) and the loader picks it up on the next load.
const DEFAULT_CELLS = {
  main: [
    "objects.scene",
    "x-1z-1.scene", "x-1z0.scene", "x-1z1.scene", "x-1z2.scene",
    "x0z-1.scene", "x0z-2.scene", "x0z0.scene", "x0z1.scene", "x0z2.scene",
    "x1z-1.scene", "x1z-2.scene", "x1z0.scene", "x1z1.scene", "x1z2.scene",
    "x2z-1.scene", "x2z-2.scene", "x2z0.scene", "x2z1.scene", "x2z2.scene",
  ],
};

async function listTreeFiles() {
  const res = await fetch(treeUrl("tree.json"));
  if (res.ok && (res.headers.get("content-type") || "").includes("json")) {
    try { return (await res.json()).files; } catch { /* fall through to the authored list */ }
  }
  // Without a manifest, the runtime only needs to know which paths exist; the files it touches are the
  // ones the game names. Returning the authored list keeps ctx.world.files honest for the referee.
  return [
    "world.config.yaml", "sim.js", "templates/tank.js", "templates/player.js", "templates/camera.js",
    "scripts/tank.js", "scripts/player.js", "scripts/bot-drive.js", "scripts/arrival.js",
  ];
}

async function loadAssetIndex() {
  const out = { audio: new Map(), textures: new Map(), ui: new Map() };
  const docs = await Promise.all(
    ["world.facts.yaml", "world.assets.yaml"].map(async (f) => {
      try { return await fetchYaml(f); } catch { return null; }
    }),
  );
  for (const doc of docs) {
    const groups = doc?.assets;
    if (!groups) continue;
    for (const [group, list] of Object.entries(groups)) {
      if (!Array.isArray(list)) continue;
      for (const item of list) {
        if (item?.path) out[group]?.set(item.path, item);
      }
    }
  }
  return out;
}

// A template reference is "templates/tank.js#tank": the file, then the export name.
export function splitTemplateRef(ref) {
  const [file, name] = String(ref).split("#");
  return { file, name };
}

export async function loadTemplate(ref) {
  const { file, name } = splitTemplateRef(ref);
  const mod = await loadModule(file);
  const def = mod[name];
  if (!def) throw new Error(`template export not found: ${ref}`);
  return def;
}
