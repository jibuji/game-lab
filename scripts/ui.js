// THE RACE HUD (race lane). Reads ctx.place.state.race + roster (places/main/sim.js) and the viewer's tank.
//
// One grid, three bands, every viewport. The overlay is a fixed, pointer-transparent box holding a grid of
// three rows: a TOP band (where you are / the clock / the map), a MIDDLE band that only transient banners ever
// occupy, and a BOTTOM band (speed / what you are carrying / help). No panel is placed with ad-hoc left/top,
// so no two can overlap or drift off an edge at any size: 1280x720, 1920x1080, 1024x640 or a 390x844 phone.
// Everything here is self-contained CSS on #rh — the markup uses no utility classes the page does not define.
import TRACK from "./lib/data/track.yml";
import RACE from "./lib/data/race.yml";
import ITEMCFG from "./lib/data/items.yml";

const esc = (s) => String(s ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
const ord = (n) => { const s = ["TH", "ST", "ND", "RD"], v = n % 100; return n + (s[(v - 20) % 10] || s[v] || s[0]); };
const ordl = (n) => { const o = ord(n); return `${n}<span class="sfx">${o.slice(String(n).length).toLowerCase()}</span>`; };
const fmt = (ms) => { if (ms == null || !isFinite(ms)) return "--:--.--"; ms = Math.max(0, ms); const m = Math.floor(ms / 60000), s = Math.floor(ms / 1000) % 60, c = Math.floor(ms / 10) % 100; return `${m}:${String(s).padStart(2, "0")}.${String(c).padStart(2, "0")}`; };
// a lap time nobody has set yet reads "--.--", not a full empty clock
const fmtLap = (ms) => (ms == null || !isFinite(ms) ? "--.--" : fmt(ms).replace(/^0:/, ""));

// minimap geometry, once
const PTS = TRACK.points;
const xs = PTS.map((p) => p[0]), zs = PTS.map((p) => p[1]);
const PAD = 14, minX = Math.min(...xs) - PAD, maxX = Math.max(...xs) + PAD, minZ = Math.min(...zs) - PAD, maxZ = Math.max(...zs) + PAD;
const W = maxX - minX, H = maxZ - minZ;
const mp = (x, z) => `${(x - minX).toFixed(1)},${(z - minZ).toFixed(1)}`;
const LOOP = PTS.map((p) => mp(p[0], p[1])).join(" ");
const CUTS = (TRACK.shortcuts ?? []).map((s) => s.points.map((p) => mp(p[0], p[1])).join(" "));
const SL = TRACK.startLine;

const ICONS = {
  boost: `<path d="M18 2 6 18h8l-2 12 14-18h-8l4-10z" fill="#f2c14e" stroke="#141a26" stroke-width="2.5" stroke-linejoin="round"/>`,
  shell: `<path d="M6 13h14l6 3-6 3H6z" fill="#f6efdd" stroke="#141a26" stroke-width="2.5" stroke-linejoin="round"/><rect x="4" y="12" width="4" height="8" fill="#e4572e" stroke="#141a26" stroke-width="2"/><path d="M26 16l4-3M26 16l4 3" stroke="#e4572e" stroke-width="2"/>`,
  mine: `<circle cx="16" cy="18" r="9" fill="#3a5a8a" stroke="#141a26" stroke-width="2.5"/><path d="M16 5v4M16 27v4M3 18h4M25 18h4M7 9l3 3M25 9l-3 3" stroke="#141a26" stroke-width="3"/><circle cx="16" cy="18" r="3.5" fill="#e4572e"/>`,
  oil: `<path d="M16 3C11 11 7 15 7 20a9 9 0 0 0 18 0c0-5-4-9-9-17z" fill="#141a26" stroke="#8fb8de" stroke-width="2.5"/><path d="M11 20a5 5 0 0 0 4 5" stroke="#8fb8de" stroke-width="2.5" fill="none"/>`,
  smoke: `<circle cx="11" cy="19" r="7" fill="#c9ccd2" stroke="#141a26" stroke-width="2.5"/><circle cx="20" cy="14" r="8" fill="#e2e4e8" stroke="#141a26" stroke-width="2.5"/><circle cx="22" cy="22" r="6" fill="#b3b7bf" stroke="#141a26" stroke-width="2.5"/><path d="M4 28l6-4" stroke="#e4572e" stroke-width="3"/>`,
  shield: `<path d="M16 3 5 7v8c0 7 5 12 11 14 6-2 11-7 11-14V7z" fill="#4a6fa5" stroke="#141a26" stroke-width="2.5" stroke-linejoin="round"/><path d="M16 7v18M9 13h14" stroke="#8fb8de" stroke-width="2.5"/>`,
};
// key, full name (the card and the pickup flash), short name (the slot caption), what it does
const ITEMS = [
  ["boost", "TURBO BOOST", "TURBO", "a long shove forward"],
  ["shell", "HOMING SHELL", "HOMING", "hunts the racer ahead"],
  ["mine", "MINE", "MINE", "dropped behind you"],
  ["oil", "OIL SLICK", "OIL", "spins whoever drives in"],
  ["shield", "SHIELD", "SHIELD", "7 s, nothing hurts you"],
  ["smoke", "SMOKE GRENADE", "SMOKE", "blinds the chasers"],
];
const ITEM_SHORT = Object.fromEntries(ITEMS.map(([k, , s]) => [k, s]));

const THEME = `<style>
/* The overlay: a fixed, click-through box. The #hud #rh pair outranks the page's own "#hud > * { pointer-events: auto }",
   so a click still reaches the cannon under the HUD. Panels opt back in with pointer-events:auto. */
#hud #rh{
  --ink:#141a26; --paper:#f6efdd; --gold:#f2c14e; --red:#e4572e; --blue:#4a6fa5; --green:#7fb069; --sky:#8fb8de;
  --pad:clamp(10px,2vmin,20px); --gap:clamp(6px,1.1vmin,12px); --slot:clamp(42px,7vmin,64px);
  --fz-lbl:clamp(9px,1.3vmin,12px); --fz-sm:clamp(11px,1.7vmin,15px);
  --fz-mid:clamp(15px,3vmin,27px); --fz-pos:clamp(26px,6.2vmin,54px); --fz-spd:clamp(24px,5.4vmin,48px);
  --fz-big:clamp(52px,24vmin,210px);
  position:fixed; inset:0; pointer-events:none; z-index:1;
  color:var(--paper); text-shadow:2px 2px 0 rgba(8,11,18,.8);
  font-family:system-ui,"Segoe UI",Roboto,"Helvetica Neue",Arial,sans-serif;
  font-variant-numeric:tabular-nums; font-weight:800; line-height:1.05;
  user-select:none; -webkit-user-select:none;
}
#rh .plate{background:var(--paper);color:var(--ink);text-shadow:none;border-radius:4px;padding:7px 11px;
  box-shadow:0 0 0 3px var(--ink),4px 4px 0 3px var(--ink)}
#rh .plate.dark{background:var(--ink);color:var(--paper);box-shadow:0 0 0 3px var(--paper),4px 4px 0 3px var(--ink)}
#rh .lbl{font-size:var(--fz-lbl);letter-spacing:.14em;opacity:.72;line-height:1.2}
#rh .pos{font-size:var(--fz-pos);font-weight:900;line-height:.88;letter-spacing:-.02em}
#rh .of{font-size:.42em;font-weight:800;opacity:.55;margin-left:.3em}
#rh .sfx{font-size:.4em;font-weight:900;vertical-align:super}
#rh .mid{font-size:var(--fz-mid);font-weight:900;line-height:.95}

/* the three bands */
#rh .frame{position:absolute;inset:0;display:grid;grid-template-rows:minmax(0,auto) minmax(0,1fr) auto;
  gap:var(--gap);padding:calc(var(--pad) + var(--rail-top,0px)) calc(var(--pad) + var(--rail-inset,0px))
  calc(var(--pad) + var(--rail-bottom,0px)) calc(var(--pad) + var(--rail-left,0px))}
#rh .top{display:flex;align-items:flex-start;gap:var(--gap);min-height:0;overflow:hidden}
#rh .tl{display:flex;flex-direction:column;align-items:flex-start;gap:calc(var(--gap)*.7);flex:0 1 auto;min-height:0}
#rh .tc{flex:1 1 auto;min-width:0;display:flex;justify-content:center}
#rh .tr{flex:0 0 auto;display:flex;justify-content:flex-end;min-height:0}
#rh .centre{display:flex;flex-direction:column;align-items:center;justify-content:center;gap:calc(var(--gap)*.8);
  min-height:0;overflow:hidden;text-align:center}
#rh .bot{display:flex;align-items:flex-end;justify-content:space-between;gap:var(--gap)}
#rh .bot > :nth-child(2){margin-inline:auto}

/* the standings table: place, colour chip, name — every column on the same line, every time */
#rh .board{font-size:var(--fz-sm);min-width:clamp(128px,17vmin,196px);max-width:min(44vw,230px);padding:5px 8px;overflow:hidden}
#rh .board .hd,#rh .board .r{display:grid;grid-template-columns:2.2em 10px minmax(0,1fr);gap:8px;align-items:center}
#rh .board .hd{font-size:var(--fz-lbl);letter-spacing:.14em;opacity:.6;padding:0 3px 3px}
#rh .board .r{height:1.5em;padding:0 3px;border-radius:3px}
#rh .board .r.me{background:var(--gold);box-shadow:inset 0 0 0 2px var(--ink)}
#rh .board .p{text-align:right;font-weight:900}
#rh .board .c{width:10px;height:10px;border-radius:2px;box-shadow:0 0 0 2px var(--ink)}
#rh .board .n{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
#rh .gaps{margin-top:5px;padding-top:4px;border-top:2px solid rgba(20,26,38,.22);font-size:.88em}
#rh .gaps .gap{display:grid;grid-template-columns:1em 9px minmax(0,1fr) auto;gap:6px;align-items:center;height:1.5em}
#rh .gaps .gc{width:9px;height:9px;border-radius:2px;box-shadow:0 0 0 2px var(--ink)}
#rh .gaps .gn{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
#rh .gaps .up .gs{color:#b3350f} #rh .gaps .dn .gs{color:#2f6b33}

/* the clock */
#rh .timer{text-align:center;min-width:clamp(92px,13vmin,150px)}
#rh .timer .best{margin-top:4px}

/* the map */
#rh .map{padding:6px;line-height:0}
#rh .map svg{display:block;width:clamp(86px,15vmin,150px);height:auto}

/* speed + turbo */
#rh .speed{min-width:clamp(96px,14vmin,152px)}
#rh .speed .spd{font-size:var(--fz-spd);font-weight:900;line-height:.9}
#rh .segs{display:flex;gap:3px;margin-top:4px}
#rh .segs i{width:clamp(6px,1.1vmin,10px);height:clamp(10px,1.8vmin,16px);background:#cfc6b2;border-radius:1px;box-shadow:inset 0 0 0 2px var(--ink)}
#rh .segs i.on{background:var(--sky)} #rh .segs i.hot{background:var(--gold)}

/* what you are carrying: the icon, or an unmistakable empty slot */
#rh .item{display:flex;flex-direction:column;align-items:center;gap:3px;padding:6px 9px}
#rh .item .box{position:relative;width:var(--slot);height:var(--slot);display:grid;place-items:center;
  padding:5px;border-radius:3px;box-shadow:inset 0 0 0 3px var(--ink)}
#rh .item .cap{font-size:var(--fz-lbl);letter-spacing:.1em;font-weight:900;max-width:100%;overflow:hidden;
  text-overflow:ellipsis;white-space:nowrap}
#rh .item .warn{color:#c23c14;opacity:1}
#rh .item .act{position:absolute;left:5px;right:5px;bottom:5px;height:4px;background:rgba(20,26,38,.3)}
#rh .item .act i{display:block;height:100%}

/* the help tag */
#rh .hb{pointer-events:auto;cursor:pointer;display:flex;align-items:center;gap:8px;background:var(--gold);
  color:var(--ink);border:0;border-radius:4px;font:inherit;font-weight:900;font-size:calc(var(--fz-sm)*1.05);
  letter-spacing:.06em;padding:8px 12px;box-shadow:0 0 0 3px var(--ink),4px 4px 0 3px var(--ink);
  animation:rhb 2.6s ease-in-out infinite}
#rh .hb .q{display:grid;place-items:center;width:1.5em;height:1.5em;border-radius:50%;background:var(--ink);
  color:var(--gold);font-size:1.1em;box-shadow:none}
#rh .hb .k{font-size:.8em;opacity:.55}
#rh .hb:hover{filter:brightness(1.07)}

/* banners live in the middle band and stack: they can never land on a panel or on each other */
#rh .banner{padding:8px 16px;font-weight:900;letter-spacing:.06em;border-radius:4px;
  box-shadow:0 0 0 3px var(--ink),4px 4px 0 3px var(--ink)}
#rh .banner.red{background:var(--red);color:var(--paper)} #rh .banner.gold{background:var(--gold);color:var(--ink)}
#rh .banner.paper{background:var(--paper);color:var(--ink)} #rh .banner.sky{background:var(--sky);color:var(--ink)}
#rh .banner .who{display:block;font-size:.52em;letter-spacing:.12em;opacity:.9}
#rh .big{font-size:var(--fz-big);font-weight:900;line-height:.86;letter-spacing:.02em;
  -webkit-text-stroke:clamp(2px,.55vmin,5px) var(--ink);paint-order:stroke fill}
#rh .lamps{display:flex;gap:9px;align-items:center;padding:8px 12px}
#rh .lamps i{width:clamp(20px,4vmin,38px);height:clamp(20px,4vmin,38px);border-radius:50%;box-shadow:0 0 0 3px var(--ink)}
#rh .hint{font-size:calc(var(--fz-sm)*1.05);font-weight:800;letter-spacing:.04em;opacity:.9}

/* full-bleed effects: the smoke, the hit edges */
#rh .bleed{position:absolute;inset:0;pointer-events:none}
#rh .fog{position:absolute;inset:0;pointer-events:none}

/* the how-to-play card: centred, always inside the viewport, scrolls when the viewport is short */
#rh .veil{position:absolute;inset:0;display:grid;place-items:center;padding:var(--pad);z-index:6;
  background:rgba(8,11,18,.55);pointer-events:auto;animation:rhv .18s ease-out}
#rh .card{background:var(--paper);color:var(--ink);text-shadow:none;border-radius:6px;padding:16px 18px;
  max-width:min(620px,100%);max-height:100%;overflow:auto;overscroll-behavior:contain;
  box-shadow:0 0 0 4px var(--ink),8px 8px 0 4px var(--ink);animation:rhin .2s}
#rh .card .hd{display:flex;justify-content:space-between;align-items:center;gap:12px}
#rh .card h1{margin:0;font-size:clamp(19px,3.4vmin,30px);font-weight:900;letter-spacing:.04em;line-height:1}
#rh .card .x{background:var(--red);color:var(--paper);border:0;border-radius:3px;padding:8px 14px;font:inherit;
  font-weight:900;letter-spacing:.06em;cursor:pointer;white-space:nowrap;box-shadow:0 0 0 3px var(--ink)}
#rh .card .pitch{font-size:calc(var(--fz-sm)*1.02);line-height:1.38;margin:11px 0 13px;font-weight:600}
#rh .card .pitch b{font-weight:900}
#rh .card .cols{display:grid;grid-template-columns:repeat(auto-fit,minmax(228px,1fr));gap:12px 22px}
#rh .card .ttl{font-size:var(--fz-lbl);letter-spacing:.14em;margin:0 0 6px;opacity:.7}
#rh .card .krow{display:grid;grid-template-columns:auto minmax(0,1fr);gap:7px 10px;align-items:center;
  font-size:calc(var(--fz-sm)*.98);min-height:1.9em}
#rh .card .kk{display:flex;gap:4px}
#rh .card kbd{background:var(--ink);color:var(--paper);border-radius:3px;padding:4px 6px;font:inherit;
  font-weight:900;font-size:.9em;line-height:1}
#rh .card .irow{display:grid;grid-template-columns:30px minmax(0,1fr);gap:9px;align-items:center;
  font-size:calc(var(--fz-sm)*.95);min-height:1.9em}
#rh .card .ic{width:30px;height:30px;background:var(--gold);border-radius:3px;padding:3px;box-shadow:0 0 0 2px var(--ink)}
#rh .card .irow b{font-weight:900}
#rh .res{max-width:min(560px,100%)}
#rh .res table{width:100%;border-collapse:collapse;font-size:calc(var(--fz-sm)*1.1)}
#rh .res th{font-size:var(--fz-lbl);letter-spacing:.14em;text-align:left;opacity:.6;padding:0 6px 5px;font-weight:900}
#rh .res td{padding:5px 6px;border-top:2px solid rgba(20,26,38,.18);white-space:nowrap}
#rh .res tr.me td{background:var(--gold)}
#rh .res .num{text-align:right}
#rh .res .who{max-width:9em;overflow:hidden;text-overflow:ellipsis}

@keyframes rhb{0%,100%{transform:translateY(0)}50%{transform:translateY(-3px)}}
@keyframes rhv{from{opacity:0}to{opacity:1}}
@keyframes rhin{from{transform:scale(.6);opacity:0}to{transform:none;opacity:1}}
@keyframes rhpop{0%{transform:scale(2.2);opacity:0}25%{transform:scale(1);opacity:1}80%{opacity:1}100%{transform:scale(.8);opacity:0}}
@keyframes rhblink{50%{opacity:.25}}
@keyframes rhslide{0%{transform:translateX(-120%)}15%{transform:none}85%{transform:none}100%{transform:translateX(120%)}}
@keyframes rhkick{50%{transform:scale(1.22)}}
@keyframes rhfade{to{opacity:0}}

/* a phone in portrait: where you are and the map share the top line, the clock drops below them,
   the help tag collapses to its ?, and only the gap ahead is worth a row */
@media (max-width:620px){
  #rh .top{flex-wrap:wrap}
  #rh .tc{order:3;flex:1 0 100%}
  #rh .board{max-width:min(56vw,230px)}
  #rh .hb .w,#rh .hb .k{display:none}
  #rh .hb{padding:12px 14px}
  #rh .gaps .gap.dn{display:none}
}
/* a short window (a phone in landscape): drop the table and the big type rather than overflow */
@media (max-height:520px){
  #rh{--pad:8px;--fz-pos:clamp(22px,5.2vmin,36px);--fz-spd:clamp(20px,4.6vmin,34px);--fz-big:clamp(40px,18vmin,140px)}
  #rh .board{display:none}
  #rh .map svg{width:clamp(74px,14vmin,120px)}
}
</style>`;

function tankState(ctx, player, id) {
  if (player.controlling?.id === id && player.controlling.state) return player.controlling.state;
  try { return ctx.place.objects?.[id]?.state ?? {}; } catch { return {}; }
}
function feet(ctx, id) { try { return ctx.place.objects?.[id]?.feetPosition ?? null; } catch { return null; } }

// Three blocks here are near-static and were being rebuilt from scratch every frame: the how-to-play card
// (the largest thing in the file, and open by default on a first visit), the standings board and the results
// table. Each is memoised on a key naming everything it reads, so it is rebuilt only when one of those
// really changes. One slot each, not a map: the HUD asks for the same key on every frame, so the previous
// value is always the hit, and nothing accumulates.
const helpMemo = { key: null, html: "" };
const boardMemo = { key: null, html: "" };
const resMemo = { key: null, html: "" };
function cached(slot, key, build) {
  if (slot.key !== key) { slot.key = key; slot.html = build(); }
  return slot.html;
}

// the track as a map: a light road on the dark plate, the gully dashed in, every tank a chip, you a bigger one
function minimap(ctx, race, myId) {
  const road = (w, c) => `<polygon points="${LOOP}" fill="none" stroke="${c}" stroke-width="${w}" stroke-linejoin="round"/>`;
  const dots = (race?.standings ?? []).map((s) => {
    const f = feet(ctx, s.id); if (!f || s.id === myId) return "";
    const [x, y] = mp(f.x, f.z).split(",");
    return `<circle cx="${x}" cy="${y}" r="10" fill="${esc(s.color || "#f6efdd")}" stroke="#f6efdd" stroke-width="4"/>`;
  }).join("");
  let me = "";
  const f = myId && feet(ctx, myId);
  if (f) {
    const [x, y] = mp(f.x, f.z).split(",");
    me = `<circle cx="${x}" cy="${y}" r="15" fill="#141a26" stroke="#f2c14e" stroke-width="7"/><circle cx="${x}" cy="${y}" r="5" fill="#f2c14e"/>`;
  }
  const line = `<line x1="${SL.x - minX - 12}" y1="${SL.z - minZ}" x2="${SL.x - minX + 12}" y2="${SL.z - minZ}" stroke="#f6efdd" stroke-width="5" stroke-dasharray="5 5"/>`;
  const cuts = CUTS.map((c) => `<polyline points="${c}" fill="none" stroke="#141a26" stroke-width="15" stroke-linejoin="round" stroke-linecap="round"/>`
    + `<polyline points="${c}" fill="none" stroke="#f2c14e" stroke-width="5" stroke-dasharray="7 6" stroke-linejoin="round" stroke-linecap="round"/>`).join("");
  return `<svg viewBox="-18 -18 ${(W + 36).toFixed(0)} ${(H + 36).toFixed(0)}">${road(24, "#f6efdd")}${road(12, "#8fb8de")}${cuts}${line}${dots}${me}</svg>`;
}

function results(race, myId, now) {
  const rows = (race.standings ?? []).slice().sort((a, b) => a.pos - b.pos).map((s) => {
    const t = s.finishedAt != null ? fmt(s.time) : `LAP ${s.lap}/${race.laps}`;
    return `<tr class="${s.id === myId ? "me" : ""}"><td class="num">${ord(s.pos)}</td><td class="who">${esc(s.name)}${s.bot ? "" : " ★"}</td><td class="num">${t}</td><td class="num">${fmtLap(s.bestLap)}</td></tr>`;
  }).join("");
  const next = race.nextAt ? Math.max(0, Math.ceil((race.nextAt - now) / 1000)) : null;
  return `<div class="card res" style="animation:rhin .3s">
    <div class="mid" style="text-align:center;margin-bottom:9px">RESULTS</div>
    <table><thead><tr><th class="num"></th><th>RACER</th><th class="num">TIME</th><th class="num">BEST LAP</th></tr></thead><tbody>${rows}</tbody></table>
    <div class="lbl" style="text-align:center;margin-top:11px;opacity:1">${next != null ? `NEXT RACE IN ${next}` : "WAITING FOR THE PACK…"}</div>
  </div>`;
}

// the tank ahead and behind, in seconds of track, hung under the standings table
function gaps(race, me, phase) {
  if (phase !== "racing" || me.finishedAt != null || me.prog == null) return "";
  const st = race.standings ?? [];
  const row = (o, up) => {
    if (!o || o.prog == null) return "";
    const sec = Math.abs((o.prog - me.prog) / (RACE.gapSpeed ?? 20));
    return `<div class="gap ${up ? "up" : "dn"}"><span>${up ? "▲" : "▼"}</span><span class="gc" style="background:${esc(o.color)}"></span>`
      + `<span class="gn">${esc(o.name)}</span><span class="gs">${o.finishedAt != null ? "FIN" : (up ? "+" : "-") + sec.toFixed(1) + "s"}</span></div>`;
  };
  const a = row(st.find((s) => s.pos === me.pos - 1), true), b = row(st.find((s) => s.pos === me.pos + 1), false);
  return a || b ? `<div class="gaps">${a}${b}</div>` : "";
}

export default function render(ctx, player) {
  const race = ctx.place?.state?.race;
  const roster = ctx.place?.state?.roster ?? [];
  const now = ctx.now();
  const mine = roster.find((r) => r.pid === player.id);
  const myId = mine?.id ?? player.state?.tankId;
  const me = race?.standings?.find((s) => s.id === myId);
  const ts = myId ? tankState(ctx, player, myId) : {};
  const phase = race?.phase ?? "waiting";
  const laps = race?.laps ?? TRACK.laps ?? 3;
  const n = race?.standings?.length ?? 0;
  const vp = ctx.viewport ?? (typeof innerWidth === "number" ? { w: innerWidth, h: innerHeight } : null);
  const touch = typeof matchMedia === "function" && (matchMedia("(pointer: coarse)").matches || matchMedia("(hover: none)").matches);
  const small = !!vp && (vp.w < 620 || vp.h < 520);
  const helpOpen = player.state?.helpOpen ?? true;
  const out = [];    // the middle band: transient banners only, stacked so they can never overlap
  const bleed = []; // full-screen effects, above the panels

  if (!race || phase === "waiting" || !myId) {
    out.push(`<div class="banner paper mid" style="font-size:var(--fz-mid)">${myId ? "WAITING FOR RACERS…" : "ROLLING OUT THE TANKS…"}</div>`);
  }

  // top-left: where you are, which lap, and the order
  let tl = "";
  if (me && phase !== "waiting") {
    const lap = Math.min(me.lap, laps);
    // the order the referee publishes is the order of the array (places/main/sim.js re-sorts and reassigns it),
// so the table reads it as given rather than re-deciding the order here
const order = race.standings.slice(0, 8);
    const rows = cached(boardMemo, order.map((s) => `${s.pos}:${s.id === myId ? 1 : 0}:${s.color}:${s.name}`).join("|"),
      () => order.map((s) => `<div class="r${s.id === myId ? " me" : ""}"><span class="p">${ord(s.pos)}</span>`
        + `<span class="c" style="background:${esc(s.color)}"></span><span class="n">${esc(s.name)}</span></div>`).join(""));
    tl = `<div class="plate"><div class="lbl">POS</div><div id="p${me.pos}" class="pos" style="animation:rhkick .25s">${ordl(me.pos)}<span class="of"> / ${n}</span></div></div>
      <div class="plate"><div class="lbl">LAP</div><div id="l${lap}" class="mid" style="animation:rhkick .25s">${lap}<span class="of"> / ${laps}</span></div></div>
      <div class="plate board"><div class="hd"><span>P</span><span></span><span>RACER</span></div>${rows}${gaps(race, me, phase)}</div>`;
  }

  // top-centre: the lap clock and your best lap
  let tc = "";
  if (me && (phase === "racing" || phase === "finished")) {
    const cur = me.finishedAt != null ? me.time : now - (me.lapStartAt ?? race.startAt);
    tc = `<div class="plate dark timer"><div class="lbl">${me.finishedAt != null ? "RACE TIME" : "LAP TIME"}</div>`
      + `<div class="mid">${fmt(cur)}</div><div class="lbl best">BEST ${fmtLap(me.bestLap)}</div></div>`;
  }

  // top-right: the map
  const tr = race && phase !== "waiting"
    ? `<div class="plate dark map">${minimap(ctx, race, myId)}</div>` : "";

  // bottom-left: speed and turbo · bottom-centre: what you are carrying · bottom-right: the help tag
  let bot = "";
  if (myId) {
    const kmh = Math.round(Math.abs(ts.speed ?? 0) * 3.6);
    const turbo = Math.max(0, Math.min(1, ts.turbo ?? 0)), on = Math.round(turbo * 10);
    const boosting = (ts.boostUntil ?? 0) > now;
    const segs = Array.from({ length: 10 }, (_, i) => `<i class="${i < on ? (boosting ? "hot" : "on") : ""}"></i>`).join("");
    // the item slot: a roulette rolls every icon, slowing, then the dealt one lands with a kick
    const item = ts.item, rollMs = ITEMCFG.boxes?.rollMs ?? 900, rollLeft = item ? (ts.itemAt ?? 0) - now : 0, rolling = rollLeft > 0;
    const KEYS = Object.keys(ICONS);
    const svg = (k) => `<svg viewBox="0 0 32 32" width="100%" height="100%">${ICONS[k]}</svg>`;
    let icon = "";
    if (rolling) { const p = Math.max(0, Math.min(1, 1 - rollLeft / rollMs)), step = Math.floor(16 * (1 - (1 - p) * (1 - p))); icon = svg(KEYS[(step + KEYS.indexOf(item) + KEYS.length - 1) % KEYS.length]); }
    else if (item) icon = svg(item);
    const full = item && !rolling && now - (ts.fullAt ?? 0) < 1400;
    const act = (ts.shieldUntil ?? 0) > now ? [(ts.shieldUntil - now) / 1000 / (ITEMCFG.shield?.seconds ?? 7), "var(--sky)"]
      : (ts.boostUntil ?? 0) > now ? [(ts.boostUntil - now) / 1000 / (ITEMCFG.boost?.seconds ?? 1.8), "var(--red)"] : null;
    const boxBg = rolling ? (Math.floor(now / 90) % 2 ? "var(--gold)" : "var(--paper)") : item ? "var(--gold)" : "var(--paper)";
    const boxRing = item || rolling ? "inset 0 0 0 3px var(--ink)" : "inset 0 0 0 3px rgba(20,26,38,.4)";
    bot = `<div class="plate speed"><div class="lbl">KM/H</div><div id="kmh${Math.round(kmh / 5)}" class="spd">${kmh}</div>
        <div class="lbl" style="margin-top:5px;opacity:1">TURBO</div><div class="segs">${segs}</div></div>
      <div class="plate item"><div class="lbl${full ? " warn" : ""}">${full ? "SLOT FULL · USE IT" : `ITEM${touch || small ? "" : " [E]"}`}</div>
        <div id="ib${rolling ? "roll" : (item ?? "none") + (ts.itemAt ?? "")}" class="box" style="background:${boxBg};box-shadow:${boxRing};animation:${rolling || !item ? "none" : "rhkick .3s"}">
          ${icon || `<span class="mid" style="opacity:.28">?</span>`}${act ? `<span class="act"><i style="width:${Math.round(Math.min(1, act[0]) * 100)}%;background:${act[1]}"></i></span>` : ""}</div>
        <div id="ic${rolling ? "roll" : (item ?? "none") + (ts.itemAt ?? "")}" class="cap${full ? " warn" : ""}">${rolling ? "…" : item ? ITEM_SHORT[item] ?? String(item).toUpperCase() : "EMPTY"}</div></div>`;
  }
  const helpBtn = `<button onclick="sendAction('help')" class="hb"><span class="q">?</span><span class="w">HOW TO PLAY</span>${touch || small ? "" : `<span class="k">[H]</span>`}</button>`;

  // incoming homing shell: a blinking red edge with the range, and a warning across the middle
  const hin = ts.homingIn;
  if (myId && phase === "racing" && hin && (hin.until ?? 0) > now) {
    const hf = feet(ctx, hin.id), mf = feet(ctx, myId);
    const dm = hf && mf ? Math.round(Math.hypot(hf.x - mf.x, hf.z - mf.z)) : null;
    const close = dm != null && dm < 40;
    bleed.push(`<div style="box-shadow:inset 0 0 ${close ? 90 : 50}px ${close ? 24 : 10}px rgba(228,87,46,.55);animation:rhblink ${close ? ".25s" : ".6s"} steps(2) infinite"></div>`);
    out.push(`<div class="banner red mid" style="animation:rhblink ${close ? ".25s" : ".6s"} steps(2) infinite">⚠ INCOMING HOMING${dm != null ? ` · ${dm} m` : ""}</div>`);
  }

  // blinded in a rival's smoke: grey fog over the screen and a plate, gone as the blind lifts
  if (myId && (ts.blindUntil ?? 0) > now) {
    const k = Math.min(1, (ts.blindUntil - now) / 900);
    bleed.push(`<div class="fog" style="background:radial-gradient(ellipse at 50% 55%,rgba(200,203,210,${(0.35 * k).toFixed(2)}),rgba(170,174,182,${(0.75 * k).toFixed(2)}))"></div>`);
    bleed.push(`<div style="position:absolute;inset:0;display:grid;place-items:center"><div class="banner paper mid" style="opacity:${k.toFixed(2)}">SMOKE · NO AIM</div></div>`);
  }

  // you got hit: a banner naming the weapon and who fired it, and a red edge that fades (scripts/tank.js writes lastHit)
  const lh = ts.lastHit;
  if (myId && lh && now - lh.at < 1600 && (ts.shieldUntil ?? 0) <= now) {
    const what = { shell: "SHELL HIT", homing: "HOMING HIT", mine: "MINE!", oil: "OIL SLICK" }[lh.kind] ?? "HIT";
    bleed.push(`<div style="box-shadow:inset 0 0 110px 30px rgba(228,60,30,.6);animation:rhfade .9s .5s forwards"></div>`);
    out.push(`<div id="hb${lh.at}" class="banner red mid" style="animation:rhin .18s,rhfade .4s 1.2s forwards">${what}${lh.by ? `<span class="who">BY ${esc(String(lh.by).toUpperCase())}</span>` : ""}</div>`);
  }

  // your shot landed: a gold flag in the middle band
  const ll = ts.lastLanded;
  if (myId && ll && now - ll.at < 1300 && !(lh && now - lh.at < 1600)) {
    out.push(`<div id="hl${ll.at}" class="banner gold mid" style="animation:rhin .18s,rhfade .3s 1s forwards">${ll.kind === "homing" ? "HOMING HIT!" : "HIT!"}${ll.name ? ` ▸ ${esc(String(ll.name).toUpperCase())}` : ""}</div>`);
  }

  // the countdown: three lamps and a numeral that cannot land on a panel — the middle band is its own
  if (phase === "countdown" || (phase === "racing" && now - race.goAt < 1000)) {
    const left = race.goAt - now;
    const sec = Math.max(1, Math.ceil(left / 1000));
    const [txt, col] = left <= 0 ? ["GO!", "var(--green)"] : sec > 3 ? ["READY", "var(--paper)"] : [String(sec), ["", "var(--gold)", "#f08a4b", "var(--red)"][sec]];
    const lit = left <= 0 ? 4 : sec > 3 ? 0 : 4 - sec;
    const lamp = (i) => { const c = left <= 0 ? "#5fe07a" : i < lit ? "#ff3b2e" : "#c9bfa9"; return `<i style="background:${c}${c === "#ff3b2e" ? ",0 0 16px 3px #ff3b2e" : ""}"></i>`; };
    out.push(`<div class="plate lamps">${[0, 1, 2].map(lamp).join("")}</div>`);
    out.push(`<div id="cd${race.raceNo}-${txt}" class="big" style="color:${col};font-size:${txt === "READY" ? "calc(var(--fz-big)*.42)" : "var(--fz-big)"};animation:rhpop 1s forwards">${txt}</div>`);
  }

  if (me && phase !== "waiting") {
    if (me.rescuedAt && now - me.rescuedAt < (RACE.rescue?.humans?.bannerMs ?? 1600)) out.push(`<div id="rs${me.rescuedAt}" class="banner sky mid" style="animation:rhin .25s">BACK ON TRACK</div>`);
    // Keyed like every other banner, or the HUD's diff never removes it and WRONG WAY survives into
    // the next race's grid, long after the flag that raised it has fallen.
    if (me.wrongWay) out.push(`<div id="ww${race.raceNo}" class="banner red mid" style="animation:rhblink .5s steps(1) infinite;font-size:calc(var(--fz-mid)*1.6)">WRONG WAY</div>`);
    if (me.finalLapAt && now - me.finalLapAt < 3200 && me.finishedAt == null) out.push(`<div id="fl${me.finalLapAt}" class="big" style="color:var(--gold);font-size:calc(var(--fz-big)*.6);animation:rhslide 3.2s forwards">FINAL LAP!</div>`);
  }

  // the finish and the results
  let veil = "";
  if (race && phase === "finished") {
    const showResults = now >= (race.resultsAt ?? Infinity) || (me?.finishedAt != null && now - me.finishedAt > 4000);
    if (me?.finishedAt != null && !showResults) {
      const win = me.pos === 1;
      out.push(`<div id="fin${race.raceNo}" class="big" style="color:${win ? "var(--gold)" : "var(--paper)"};font-size:${win ? "calc(var(--fz-big)*.8)" : "var(--fz-big)"};animation:rhin .35s">${win ? "YOU WIN!" : ord(me.pos)}</div>`);
      out.push(`<div class="banner paper mid">${fmt(me.time)}</div>`);
    } else if (me && me.finishedAt == null && !showResults) {
      const w = race.standings.find((s) => s.id === race.winner);
      const left = Math.max(0, Math.ceil((race.resultsAt - now) / 1000));
      out.push(`<div class="banner paper mid" style="display:flex;flex-direction:column;align-items:center;gap:6px"><span class="lbl" style="opacity:1">${esc(w?.name ?? "")} WINS · FINISH IN</span><span class="pos" style="color:var(--red)">${left}</span></div>`);
    }
    if (showResults) veil = `<div class="veil">${cached(resMemo,
      `${race.raceNo}|${myId}|${race.laps}|${race.nextAt}|${Math.max(0, Math.ceil(((race.nextAt ?? 0) - now) / 1000))}|${(race.standings ?? []).map((s) => `${s.pos}${s.name}${s.bot ? 1 : 0}${s.lap}${s.finishedAt}${s.time}${s.bestLap}`).join("|")}`,
      () => results(race, myId, now))}</div>`;
  }

  // a warm-up lap for late arrivals
  if (mine?.joinNext && (phase === "racing" || phase === "finished")) {
    out.push(`<div class="banner gold mid" style="display:flex;flex-direction:column;align-items:center;gap:4px"><span class="mid">WARM-UP</span><span class="lbl" style="opacity:1">you join the next race</span></div>`);
  }

  if (!touch && myId && phase === "countdown" && !helpOpen) out.push(`<div id="hint${race.raceNo}" class="hint" style="margin-top:auto;animation:rhfade 1s 6s forwards">W/S DRIVE · A/D STEER · CLICK TO FIRE WHERE YOU POINT · E ITEM · SHIFT TURBO · R RESET</div>`);

  // how to play: open on a first visit until closed, H or the ? tag toggles it
  if (helpOpen) {
    veil += `<div class="veil">${cached(helpMemo, `${touch ? 1 : 0}${small ? 1 : 0}`, () => {
      const kk = (k) => `<span class="kk">${k.split(" ").map((x) => `<kbd>${x}</kbd>`).join("")}</span>`;
      const rows = (touch || small)
        ? [[`<span>STICK</span>`, "left thumb drives and steers"], ["FIRE", "tap to shoot ahead · hold and drag to aim"], ["ITEM", "use what the box gave you"], ["TURBO", "burst of speed, it refills"], ["RESET", "back on the road"], [kk("?"), "this card, any time"]]
        : [[kk("W S"), "throttle / reverse"], [kk("A D"), "steer"], [kk("CLICK"), "fire the cannon where you point"], [kk("E"), "use your item"], [kk("SHIFT"), "turbo — the bar refills"], [kk("R"), "stuck? back on the road"], [kk("H"), "open and close this card"]];
      return `<div class="card"><div class="hd"><h1>HOW TO PLAY</h1>
          <button onclick="sendAction('help')" class="x">${touch || small ? "GOT IT" : "GOT IT · H"}</button></div>
        <div class="pitch">3 laps. <b>first across the line wins</b>. shoot and trip your rivals — you cannot destroy them.
          drive through a <b>? box</b> for an item; you carry one at a time. the gravel gully on the east side is a shortcut.</div>
        <div class="cols">
          <div><div class="ttl">CONTROLS</div>${rows.map(([k, d]) => `<div class="krow">${k}<span>${d}</span></div>`).join("")}</div>
          <div><div class="ttl">ITEMS</div>${ITEMS.map(([k, n, , d]) => `<div class="irow"><span class="ic"><svg viewBox="0 0 32 32" width="100%" height="100%">${ICONS[k]}</svg></span><span><b>${n}</b> — ${d}</span></div>`).join("")}</div>
        </div></div>`;
    })}</div>`;
  }

  // the ? tag is always in the bottom band: the how-to-play veil covers it while the card is open, so the
  // bottom band never shifts and the tag is one keypress away the instant the card is closed
  bot += helpBtn;

  return `${THEME}<div id="rh"><div class="frame"><div class="top"><div class="tl">${tl}</div><div class="tc">${tc}</div><div class="tr">${tr}</div></div>`
    + `<div class="centre">${out.join("")}</div><div class="bot">${bot}</div></div>`
    + `${bleed.map((b) => `<div class="bleed">${b}</div>`).join("")}${veil}</div>`;
}
