// YAML → JavaScript, covering exactly the constructs this game's data files use:
//   block mappings and sequences, nested by indentation
//   flow mappings {a: 1, b: [2, 3]} and flow sequences [1, 2, {x: 1}]
//   scalars: plain, 'single', "double" (with escapes), numbers, booleans, null/~
//   block scalars: | (literal) and > (folded), with chomping indicators
//   comments (# at line start or after whitespace outside quotes)
//   multi-line plain scalars folded onto one line
//   keys that are quoted strings (scene files quote every object id)
// Not supported, and not needed here: anchors, aliases, tags, merge keys, complex keys, multiple documents.

const NUM = /^[+-]?(\d+\.?\d*|\.\d+)([eE][+-]?\d+)?$/;

function parseScalar(raw) {
  const s = raw.trim();
  if (s === "" || s === "~" || s === "null" || s === "Null" || s === "NULL") return null;
  if (s === "true" || s === "True" || s === "TRUE") return true;
  if (s === "false" || s === "False" || s === "FALSE") return false;
  if (NUM.test(s)) return Number(s);
  if (s[0] === '"') return unescapeDouble(s);
  if (s[0] === "'") return unescapeSingle(s);
  return s;
}

function unescapeDouble(s) {
  let out = "";
  for (let i = 1; i < s.length - 1; i++) {
    const c = s[i];
    if (c !== "\\") { out += c; continue; }
    const n = s[++i];
    if (n === "n") out += "\n";
    else if (n === "t") out += "\t";
    else if (n === "r") out += "\r";
    else if (n === "0") out += "\0";
    else if (n === "b") out += "\b";
    else if (n === "f") out += "\f";
    else if (n === "u") { out += String.fromCharCode(parseInt(s.slice(i + 1, i + 5), 16)); i += 4; }
    else if (n === "x") { out += String.fromCharCode(parseInt(s.slice(i + 1, i + 3), 16)); i += 2; }
    else out += n;
  }
  return out;
}
function unescapeSingle(s) { return s.slice(1, -1).replace(/''/g, "'"); }

// Strip a trailing comment from a plain (unquoted) scalar run: " #" starts one.
function stripComment(s) {
  let inS = false, inD = false;
  for (let i = 0; i < s.length; i++) {
    const c = s[i];
    if (c === "'" && !inD) inS = !inS;
    else if (c === '"' && !inS) inD = !inD;
    else if (c === "#" && !inS && !inD && (i === 0 || /\s/.test(s[i - 1]))) return s.slice(0, i);
  }
  return s;
}

class Reader {
  constructor(text) {
    // Normalise newlines, drop a UTF-8 BOM, expand tabs to spaces (YAML forbids tab indentation).
    this.lines = text.replace(/^﻿/, "").replace(/\r\n?/g, "\n").replace(/\t/g, "  ").split("\n");
    this.i = 0;
  }
  // The next line that carries content, as {indent, text, raw, no}. EOF is null.
  peek() {
    while (this.i < this.lines.length) {
      const raw = this.lines[this.i];
      if (/^\s*$/.test(raw) || /^\s*#/.test(raw)) { this.i++; continue; }
      const indent = raw.length - raw.replace(/^ +/, "").length;
      return { indent, text: raw.slice(indent), raw, no: this.i };
    }
    return null;
  }
  next() { const p = this.peek(); if (p) this.i++; return p; }
}

export function parseYaml(text) {
  const r = new Reader(text);
  const first = r.peek();
  if (!first) return null;
  const v = parseNode(r, first.indent);
  return v;
}

// A block node at exactly `indent`: a sequence, a mapping, a bare flow collection or a bare scalar.
function parseNode(r, indent) {
  const p = r.peek();
  if (!p || p.indent < indent) return null;
  if (p.text === "-" || p.text.startsWith("- ")) return parseSeq(r, p.indent);
  // A bare scalar or a bare flow collection is a value in its own right — a whole document that is just
  // "barrier-3" or "[0, 40]", and a sequence item written inline. It is not a mapping.
  if (!isMapEntry(p.text)) {
    r.next();
    return parseFlowOrScalar(r, p.text, p.indent - 1);
  }
  return parseMap(r, p.indent);
}

function parseSeq(r, indent) {
  const out = [];
  for (;;) {
    const p = r.peek();
    if (!p || p.indent !== indent) break;
    if (!(p.text === "-" || p.text.startsWith("- "))) break;
    r.next();
    const rest = p.text === "-" ? "" : p.text.slice(2);
    const itemIndent = indent + 2;
    if (rest.trim() === "") {
      // "-" alone: the item is whatever block follows at a deeper indent, else null.
      const nx = r.peek();
      out.push(nx && nx.indent > indent ? parseNode(r, nx.indent) : null);
    } else if (isMapEntry(rest)) {
      // "- key: value" — an inline mapping whose remaining keys line up under `key`, which starts at
      // the column just past "- " (and past any extra spaces the author typed after the dash).
      const lead = rest.search(/\S/);
      const contIndent = p.indent + 2 + (lead < 0 ? 0 : lead);
      out.push(parseInlineMapEntry(r, rest, contIndent, contIndent));
    } else {
      out.push(parseFlowOrScalar(r, rest, indent));
    }
  }
  return out;
}

// A "- key: value" line: the entry's map starts on this line, its siblings align under `key`.
function parseInlineMapEntry(r, rest, entryIndent, contIndent) {
  const map = {};
  applyEntry(r, map, rest, contIndent);
  // Sibling keys of the same mapping, at contIndent.
  for (;;) {
    const p = r.peek();
    if (!p || p.indent !== contIndent) break;
    if (p.text === "-" || p.text.startsWith("- ")) break;
    if (!isMapEntry(p.text)) break;
    r.next();
    applyEntry(r, map, p.text, contIndent);
  }
  return map;
}

function parseMap(r, indent) {
  const out = {};
  for (;;) {
    const p = r.peek();
    if (!p || p.indent !== indent) break;
    if (p.text === "-" || p.text.startsWith("- ")) break; // a sequence at this level ends the map
    if (!isMapEntry(p.text)) break;
    r.next();
    applyEntry(r, out, p.text, indent);
  }
  return out;
}

// Split "key: value" at the first top-level ": " (or a trailing ":"), respecting quotes and flow marks.
// The comment is removed first: a "#" after whitespace ends the line, so a colon inside a comment must
// never be mistaken for a separator. Without this, "- [1, 2]   # note: here" reads as a mapping.
function splitKey(text) {
  const t = stripComment(text);
  let inS = false, inD = false, depth = 0;
  for (let i = 0; i < t.length; i++) {
    const c = t[i];
    if (c === "'" && !inD) inS = !inS;
    else if (c === '"' && !inS) inD = !inD;
    else if (!inS && !inD) {
      if (c === "[" || c === "{") depth++;
      else if (c === "]" || c === "}") depth--;
      else if (c === ":" && depth === 0) {
        const after = t[i + 1];
        if (after === undefined || after === " ") return [t.slice(0, i), t.slice(i + 1)];
      }
    }
  }
  return null;
}

function isMapEntry(text) { return splitKey(text) !== null; }

function applyEntry(r, map, text, indent) {
  const sp = splitKey(text);
  const rawKey = sp[0].trim();
  const key = parseScalar(rawKey);
  const rest = sp[1];
  map[key] = parseValue(r, rest, indent);
}

// The value after "key:" — inline on this line, or a block below.
// A trailing comment is not part of the value: "points:   # the centreline" has no inline value.
function parseValue(r, rest, indent) {
  const v = stripComment(rest).trim();
  if (v === "|" || v === ">" || /^[|>][-+]?\d*$/.test(v)) return parseBlockScalar(r, v, indent);
  if (v === "") {
    const nx = r.peek();
    // A block sequence may sit at the same indent as its key (common in hand-written YAML).
    if (nx && (nx.indent > indent || (nx.indent === indent && (nx.text === "-" || nx.text.startsWith("- "))))) {
      return parseNode(r, nx.indent);
    }
    return null;
  }
  return parseFlowOrScalar(r, rest, indent);
}

// A scalar or flow collection on one line; a multi-line flow collection continues onto following lines.
function parseFlowOrScalar(r, text, indent) {
  const v = stripComment(text).trim();
  if (v[0] === "[" || v[0] === "{") {
    let joined = v;
    while (!balanced(joined) && r.i < r.lines.length) joined += " " + stripComment(r.lines[r.i++]).trim();
    return parseFlow(joined);
  }
  if (v[0] === '"' || v[0] === "'") {
    // A quoted scalar may wrap; keep consuming until the closing quote.
    const q = v[0];
    if (!closedQuote(v, q)) {
      let joined = v;
      while (r.i < r.lines.length) {
        joined += " " + r.lines[r.i++].trim();
        if (closedQuote(joined, q)) break;
      }
      return parseScalar(joined);
    }
  }
  // A plain multi-line scalar folds: "key: a long\n  value" reads as "a long value".
  let out = v;
  for (;;) {
    const p = r.peek();
    if (!p || p.indent <= indent || isMapEntry(p.text) || p.text.startsWith("- ")) break;
    r.next();
    out += " " + stripComment(p.text).trim();
  }
  return parseScalar(out);
}

function closedQuote(s, q) {
  let i = 1;
  while (i < s.length) {
    if (s[i] === "\\" && q === '"') { i += 2; continue; }
    if (s[i] === q) {
      if (q === "'" && s[i + 1] === "'") { i += 2; continue; }
      return true;
    }
    i++;
  }
  return false;
}

function balanced(s) {
  let d = 0, inS = false, inD = false;
  for (let i = 0; i < s.length; i++) {
    const c = s[i];
    if (c === "'" && !inD) inS = !inS;
    else if (c === '"' && !inS) inD = !inD;
    else if (!inS && !inD) {
      if (c === "[" || c === "{") d++;
      else if (c === "]" || c === "}") d--;
    }
  }
  return d <= 0;
}

function parseBlockScalar(r, header, indent) {
  const style = header[0];
  const chomp = header.includes("-") ? "strip" : header.includes("+") ? "keep" : "clip";
  const lines = [];
  let blockIndent = null;
  while (r.i < r.lines.length) {
    const raw = r.lines[r.i];
    if (/^\s*$/.test(raw)) { lines.push(""); r.i++; continue; }
    const ind = raw.length - raw.replace(/^ +/, "").length;
    if (ind <= indent) break;
    if (blockIndent === null) blockIndent = ind;
    lines.push(raw.slice(blockIndent));
    r.i++;
  }
  while (lines.length && lines.at(-1) === "") lines.pop();
  let out;
  if (style === "|") {
    out = lines.join("\n");
    if (chomp !== "strip") out += "\n";
  } else {
    // Folded: blank lines become newlines, adjacent non-blank lines join with a space.
    out = "";
    for (let i = 0; i < lines.length; i++) {
      if (lines[i] === "") { out += "\n"; continue; }
      if (i > 0 && lines[i - 1] !== "") out += " ";
      out += lines[i];
    }
    if (chomp !== "strip") out += "\n";
  }
  return out;
}

// Flow collections: [a, b] and {k: v, k2: [1, 2]}.
function parseFlow(s) {
  const p = { s, i: 0 };
  const v = flowValue(p);
  return v;
}

// Whitespace only. Commas are structure, not filler: the collection loops below must see them to know
// where one item ends, so they are never eaten here.
function flowSkip(p) { while (p.i < p.s.length && /\s/.test(p.s[p.i])) p.i++; }

function flowValue(p) {
  flowSkip(p);
  const c = p.s[p.i];
  if (c === "[") return flowSeq(p);
  if (c === "{") return flowMap(p);
  return flowScalar(p);
}

function flowSeq(p) {
  p.i++; // [
  const out = [];
  for (;;) {
    flowSkip(p);
    if (p.i >= p.s.length) break;
    if (p.s[p.i] === "]") { p.i++; break; }
    out.push(flowValue(p));
    flowSkip(p);
    if (p.i >= p.s.length) break;
    if (p.s[p.i] === ",") { p.i++; continue; }
    if (p.s[p.i] === "]") { p.i++; break; }
    p.i++; // junk between items
  }
  return out;
}

function flowMap(p) {
  p.i++; // {
  const out = {};
  for (;;) {
    flowSkip(p);
    if (p.i >= p.s.length) break;
    if (p.s[p.i] === "}") { p.i++; break; }
    const key = flowScalar(p, true);
    flowSkip(p);
    if (p.s[p.i] === ":") p.i++;
    const name = typeof key === "string" ? key : String(key);
    out[name === "__proto__" ? "_proto_" : name] = flowValue(p);
    flowSkip(p);
    if (p.i >= p.s.length) break;
    if (p.s[p.i] === ",") { p.i++; continue; }
    if (p.s[p.i] === "}") { p.i++; break; }
    p.i++; // junk between entries
  }
  return out;
}

function flowScalar(p, isKey = false) {
  flowSkip(p);
  const c = p.s[p.i];
  if (c === '"' || c === "'") {
    const q = c; let j = p.i + 1, out = "";
    while (j < p.s.length) {
      if (p.s[j] === "\\" && q === '"') { out += p.s[j] + p.s[j + 1]; j += 2; continue; }
      if (p.s[j] === q) {
        if (q === "'" && p.s[j + 1] === "'") { out += "'"; j += 2; continue; }
        j++; break;
      }
      out += p.s[j++];
    }
    p.i = j;
    return q === '"' ? unescapeDouble('"' + out + '"') : out;
  }
  // Plain: run to the next , ] } or : (a key ends at its colon).
  const stop = isKey ? /[,}\]:]/ : /[,}\]]/;
  let j = p.i;
  while (j < p.s.length && !stop.test(p.s[j])) j++;
  const raw = p.s.slice(p.i, j).trim();
  p.i = j;
  if (isKey) return raw.replace(/^["']|["']$/g, "");
  return parseScalar(raw);
}

export default parseYaml;
