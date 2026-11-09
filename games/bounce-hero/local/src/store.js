const PLAYER = "bh-local-player";
const BEST = "bh-local-best";
const KEEP = ["unlocked", "stars", "bestScore", "coins", "lang", "langAuto", "speed", "devOpen"];
const ME = "local";
let wiped = false;

export function loadPlayer() {
  let s = {};
  try { s = JSON.parse(localStorage.getItem(PLAYER) || "{}"); } catch { s = {}; }
  // the local build's devOpen switch (?dev=1 opens every level, ?dev=0 closes; no param keeps the saved switch)
  try {
    const d = new URLSearchParams(location.search).get("dev");
    if (d === "1" || d === "true" || d === "on") s.devOpen = true;
    else if (d === "0" || d === "false" || d === "off") s.devOpen = false;
  } catch {}
  return s;
}
export function savePlayer(state) {
  if (wiped) return; // a reset + reload races the tick loop: keep the wipe final
  const row = {};
  for (const k of KEEP) if (state[k] != null) row[k] = state[k];
  localStorage.setItem(PLAYER, JSON.stringify(row));
}
export function resetSave() {
  wiped = true;
  localStorage.removeItem(PLAYER);
  localStorage.removeItem(BEST);
}

function rows() {
  try { return JSON.parse(localStorage.getItem(BEST) || "[]"); } catch { return []; }
}
function write(list) { if (!wiped) localStorage.setItem(BEST, JSON.stringify(list)); }

export async function sql(strings, ...vals) {
  const head = strings[0].trim();
  const list = rows();
  if (head.startsWith("INSERT")) {
    const [name, level, score, stars, wave, at] = vals;
    const i = list.findIndex((r) => r.user_id === ME && r.level === level);
    if (i < 0) list.push({ user_id: ME, name, level, score, stars, wave, at });
    else {
      const r = list[i];
      r.name = name;
      r.score = Math.max(r.score, score);
      r.stars = Math.max(r.stars, stars);
      r.wave = Math.max(r.wave, wave);
      r.at = at;
    }
    write(list);
    return { rows: [] };
  }
  if (head.includes("SUM(stars)")) {
    const map = new Map();
    for (const r of list) {
      const g = map.get(r.user_id) || { name: r.name, stars: 0, score: 0, levels: 0, me: r.user_id === ME };
      g.stars += r.stars; g.score += r.score; g.levels += 1; g.name = r.name;
      map.set(r.user_id, g);
    }
    const top = [...map.values()].sort((a, b) => b.stars - a.stars || b.score - a.score).slice(0, 10);
    return { rows: top };
  }
  if (head.includes("COUNT(*) + 1")) {
    const level = vals[0];
    const mine = list.find((r) => r.user_id === ME && r.level === level);
    const rank = mine ? 1 + list.filter((r) => r.level === level && r.score > mine.score).length : null;
    return { rows: [{ rank }] };
  }
  if (head.includes("SELECT score FROM")) {
    const level = vals[0];
    return { rows: list.filter((r) => r.user_id === ME && r.level === level).map((r) => ({ score: r.score })) };
  }
  if (head.includes("WHERE level")) {
    const level = vals[0];
    const top = list.filter((r) => r.level === level).sort((a, b) => b.score - a.score || a.at - b.at).slice(0, 10)
      .map((r) => ({ name: r.name, score: r.score, stars: r.stars, wave: r.wave, me: r.user_id === ME }));
    return { rows: top };
  }
  return { rows: [] };
}
