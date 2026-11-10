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
import TANK from "./lib/data/tank.yml";
import { t, locale, setLocale, tRacer } from "./i18n/index.js";
import { raceNow } from "../places/main/sim.js";

// The HUD's live language switch. This script re-renders every frame, so the
// frame after the click is already in the new locale; the memo caches below
// key on the locale so no stale block survives the switch.
if (typeof window !== "undefined") window.__glLocale = (code) => setLocale(code);

const esc = (s) => String(s ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
const zh = () => locale() === "zh";
const ord = (n) => { if (zh()) return String(n); const s = ["TH", "ST", "ND", "RD"], v = n % 100; return n + (s[(v - 20) % 10] || s[v] || s[0]); };
const ordl = (n) => { if (zh()) return `第${n}`; const o = ord(n); return `${n}<span class="sfx">${o.slice(String(n).length).toLowerCase()}</span>`; };
// a racer's name reads through the dictionary (the race.yml callsigns); a name
// nobody translated — a human player's own — falls back to itself
const nm = (s) => esc(tRacer(s));
// the English house style shouts names; Chinese has no case, so it reads plain
const nmUp = (s) => (zh() ? nm(s) : esc(String(tRacer(s)).toUpperCase()));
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
// the ids the race hands out; names and blurbs read through the i18n
// dictionary (item.<id>.name/.short/.desc), covered by tools/i18n-check.mjs
const ITEM_KEYS = ["boost", "shell", "mine", "oil", "shield", "smoke"];

// The rules the card has to state, read from the files rather than typed in, so it cannot drift from the game.
// A card that quotes a number the referee no longer uses is worse than no card.
const R = RACE.rescue ?? {}, RH = R.humans ?? {};
const FACTS = {
  laps: 0,                                            // filled in per render from the race table
  turboS: Math.round(TANK.turboSeconds ?? 2),
  turboF: Math.round(TANK.turboRefill ?? 8),
  reload: ((TANK.reloadMs ?? 1200) / 1000).toFixed(1),
  shellLife: ITEMCFG.shell?.life ?? 6,
  shieldS: ITEMCFG.shield?.seconds ?? 7,
  smokeDrop: ITEMCFG.smoke?.drop ?? 9,
  smokeLife: ITEMCFG.smoke?.life ?? 9,
  blind: ((ITEMCFG.smoke?.blindMs ?? 1300) / 1000).toFixed(1),
  roll: ((ITEMCFG.boxes?.rollMs ?? 900) / 1000).toFixed(1),
  stuckS: ((RH.stuckMs ?? 6000) / 1000).toFixed(0),
  edgeM: RH.edgeM ?? 8,
  offM: R.offTrackM ?? 20,
  offS: ((RH.offMs ?? 4000) / 1000).toFixed(0),
  half: (TANK.recover?.resetSpeed ?? 14) / 2,        // what R sets a human down rolling at
};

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
/* ONE MATERIAL. Every plate in this interface — position, lap, standings, the clock, the map, the speed,
   the item slot, the results sheet — is this same cream paper with this same thick dark border and this
   same hard offset shadow. Two plates used to be navy (the clock and the map) and read as a second, colder
   interface bolted onto the first; nothing here is dark now. Colour is carried by ink, gold, red and the
   racers' own paint, never by swapping the paper out. */
#rh .plate{background:var(--paper);color:var(--ink);text-shadow:none;border-radius:4px;padding:7px 11px;
  box-shadow:0 0 0 3px var(--ink),4px 4px 0 3px var(--ink)}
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
#rh .timer .mid{letter-spacing:-.01em}
#rh .timer .best{margin-top:4px;opacity:.66}
/* A lap that was never finished. The race is over, this racer was still out on the circuit, and the
   number under RACE OVER is the lap they had when the flag fell — dimmed and struck through, so it can
   never be read as a time they set. A clock that keeps counting a race you are not in is worse than no
   clock, and a struck-through one is unmistakably a lap that did not happen. */
#rh .timer .mid.over{opacity:.42;text-decoration:line-through;text-decoration-thickness:2px}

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
/* the way out: the same tag as HOW TO PLAY, in the paper colour, with a cross instead of a question mark.
   It never stops being there — being stranded is exactly when a player needs to find it. */
#rh .hb.quit{background:var(--paper);animation:none}
#rh .hb.quit .q{background:var(--red);color:var(--paper);font-size:1em}
/* the language tag: 中/EN on the same paper, the active one inked. Same family
   as the help and quit tags — one more small plate in the corner, not a menu. */
#rh .hb.lang{background:var(--paper);animation:none;gap:7px;padding:8px 10px}
#rh .hb.lang .lo{cursor:pointer;opacity:.4;line-height:1.1}
#rh .hb.lang .lo.on{opacity:1;background:var(--ink);color:var(--gold);border-radius:2px;padding:1px 4px}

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
  max-width:min(940px,100%);max-height:100%;overflow:auto;overscroll-behavior:contain;
  box-shadow:0 0 0 4px var(--ink),8px 8px 0 4px var(--ink);animation:rhin .2s}
#rh .card .hd{display:flex;justify-content:space-between;align-items:center;gap:12px}
#rh .card h1{margin:0;font-size:clamp(19px,3.4vmin,30px);font-weight:900;letter-spacing:.04em;line-height:1}
#rh .card .x{background:var(--red);color:var(--paper);border:0;border-radius:3px;padding:8px 14px;font:inherit;
  font-weight:900;letter-spacing:.06em;cursor:pointer;white-space:nowrap;box-shadow:0 0 0 3px var(--ink)}
#rh .card .pitch{font-size:calc(var(--fz-sm)*1.02);line-height:1.38;margin:11px 0 13px;font-weight:600}
#rh .card .pitch b{font-weight:900}
#rh .card .cols{display:grid;grid-template-columns:repeat(auto-fit,minmax(212px,1fr));gap:12px 22px}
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
/* the rules: one line each, a bold lead and the rest of the sentence. They are the reason the card exists —
   a rule the player is never told is a rule they cannot play against. */
#rh .card .rrow{font-size:calc(var(--fz-sm)*.95);line-height:1.28;padding:4px 0 5px;border-bottom:2px solid rgba(20,26,38,.12)}
#rh .card .rrow:last-child{border-bottom:0}
#rh .card .rrow b{font-weight:900}
#rh .card .rrow .q{background:var(--ink);color:var(--gold);border-radius:3px;padding:1px 4px;font-weight:900;font-size:.82em;letter-spacing:.04em}
/* --- the results screen ---------------------------------------------------------------------------
   A sheet of the same paper as every other plate, filling the frame instead of hovering over the tank.
   It is laid out top to bottom in five parts — who won, the finishing order, the two gaps that matter,
   what happens next, and the way out — and every size between a 390-wide phone and a 1920 screen is
   driven by vmin, so the sheet grows with the window instead of overflowing it. */
#rh .veil.screen{padding:calc(var(--pad)*1.5);background:rgba(9,12,19,.93)}
#rh .sheet{width:min(1120px,100%);max-height:100%;overflow:auto;overscroll-behavior:contain;
  background:var(--paper);color:var(--ink);text-shadow:none;border-radius:6px;
  padding:clamp(10px,2.1vmin,22px) clamp(12px,2.4vmin,26px) clamp(9px,1.8vmin,18px);
  box-shadow:0 0 0 4px var(--ink),10px 10px 0 4px var(--ink);animation:rhin .28s;
  font-size:clamp(11px,2.05vmin,19px);line-height:1.1}
#rh .sheet .hd{display:flex;align-items:flex-end;justify-content:space-between;gap:clamp(8px,1.6vmin,18px);flex-wrap:wrap}
#rh .sheet h1{margin:0;font-size:clamp(17px,4.1vmin,42px);font-weight:900;letter-spacing:.03em;line-height:.92}
#rh .sheet .sub{margin-top:5px;font-size:.86em;font-weight:800;letter-spacing:.11em;opacity:.72}
#rh .sheet .sub b{opacity:1}
#rh .sheet .sub .won{color:#8a4b00}

#rh .sheet table{width:100%;border-collapse:collapse;table-layout:fixed;margin-top:clamp(6px,1.2vmin,12px)}
#rh .sheet th{font-size:.68em;letter-spacing:.14em;text-align:left;opacity:.55;padding:0 .7em .45em 0;font-weight:900;
  border-bottom:3px solid rgba(20,26,38,.28)}
#rh .sheet th:nth-child(2){padding-left:0}
/* The five columns, in em of the SHEET's own size. They are set on <col> rather than on the header cells:
   an em on a th would be measured against the header's smaller font, and at a phone's size the time and
   best-lap columns came out too narrow and clipped their own numbers. */
#rh .sheet col.c1{width:3.6em} #rh .sheet col.c3{width:5.2em}
#rh .sheet col.c4{width:4.4em} #rh .sheet col.c5{width:4.6em}
#rh .sheet td{padding:.32em .7em .32em 0;border-bottom:2px solid rgba(20,26,38,.15);white-space:nowrap;overflow:hidden}
#rh .sheet td:nth-child(2){padding-left:.1em}
#rh .sheet tr.me td{background:var(--gold);font-weight:900}
#rh .sheet tr.me td:first-child{border-radius:3px 0 0 3px} #rh .sheet tr.me td:last-child{border-radius:0 3px 3px 0}
#rh .sheet .num{text-align:right}
#rh .sheet th:last-child,#rh .sheet td:last-child{padding-right:0}
#rh .sheet .who{display:flex;align-items:center;gap:.45em;min-width:0}
#rh .sheet .who span{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
#rh .sheet .chip{width:1.05em;height:1.05em;flex:none;border-radius:2px;box-shadow:0 0 0 2px var(--ink)}
#rh .sheet .you{flex:none;font-size:.62em;letter-spacing:.1em;padding:.15em .4em;border-radius:2px;
  background:var(--ink);color:var(--paper)}
#rh .sheet .win{flex:none;font-size:.62em;letter-spacing:.1em;padding:.15em .4em;border-radius:2px;
  background:var(--green);color:var(--ink);box-shadow:0 0 0 2px var(--ink)}

/* the two gaps: the tank ahead and the tank behind, always both or an honest reason there is not one */
#rh .sheet .g2{display:grid;grid-template-columns:1fr 1fr;gap:clamp(6px,1.2vmin,12px);margin-top:clamp(6px,1.2vmin,12px)}
#rh .sheet .gx{display:flex;align-items:center;gap:.5em;padding:.42em .6em;border-radius:4px;
  box-shadow:0 0 0 2px var(--ink)}
#rh .sheet .gx .ar{font-size:.9em}
#rh .sheet .gx.up{background:rgba(228,87,46,.13)} #rh .sheet .gx.dn{background:rgba(127,176,105,.2)}
#rh .sheet .gx.none{background:rgba(20,26,38,.07)}
#rh .sheet .gx .lb{font-size:.66em;letter-spacing:.12em;opacity:.7;flex:none}
#rh .sheet .gx .nm{overflow:hidden;text-overflow:ellipsis;white-space:nowrap;min-width:0}
#rh .sheet .gx .gs{margin-left:auto;font-weight:900;white-space:nowrap}

/* what happens next, and the way out of it */
#rh .sheet .ft{display:flex;align-items:center;justify-content:space-between;gap:clamp(8px,1.6vmin,18px);
  flex-wrap:wrap;margin-top:clamp(7px,1.3vmin,14px);padding-top:clamp(6px,1.1vmin,12px);border-top:3px solid rgba(20,26,38,.28)}
#rh .sheet .nx{display:flex;align-items:baseline;gap:.5em}
#rh .sheet .nx .lb{font-size:.72em;letter-spacing:.14em;opacity:.7}
#rh .sheet .nx .cd{font-size:1.9em;font-weight:900;line-height:.9;color:var(--red)}
#rh .sheet .ft .acts{display:flex;gap:clamp(6px,1.2vmin,12px);flex-wrap:wrap}
#rh .btn{pointer-events:auto;cursor:pointer;font:inherit;font-weight:900;letter-spacing:.06em;
  border:0;border-radius:4px;padding:.62em 1em;background:var(--paper);color:var(--ink);
  box-shadow:0 0 0 3px var(--ink),4px 4px 0 3px var(--ink);white-space:nowrap}
#rh .btn.go{background:var(--gold)}
#rh .btn:hover{filter:brightness(1.07)}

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
  #rh .gaps.no-up{display:none}   /* leading: the only row here is the hidden one, so the rule goes too */
  /* the card stacks to one column on a phone, so it has to be tightened to finish inside the frame: an
     instruction card you have to scroll to the end of is one most players never read to the end. */
  #rh .card{padding:13px 14px}
  #rh .card .pitch{margin:9px 0 10px}
  #rh .card .cols{gap:9px}
  #rh .card .krow{min-height:1.7em}
  #rh .card .irow{min-height:1.7em}
  #rh .card .rrow{padding:3px 0 4px;line-height:1.24;font-size:calc(var(--fz-sm)*.93)}
  /* the results sheet stacks: one gap under the other, the header's button drops beneath the title, and the
     five columns give up their slack so a racer's name is still readable on a phone */
  #rh .sheet .g2{grid-template-columns:1fr}
  #rh .sheet .hd{align-items:flex-start}
  #rh .sheet .ft{align-items:flex-start}
  #rh .sheet .acts{width:100%}
  #rh .sheet .btn{flex:1 1 auto;text-align:center}
  #rh .sheet col.c1{width:3.2em} #rh .sheet col.c3{width:4.8em}
  #rh .sheet col.c4{width:3.8em} #rh .sheet col.c5{width:4em}
  #rh .sheet th{font-size:.6em;letter-spacing:.06em}
}
/* a short window (a phone in landscape): drop the table and the big type rather than overflow */
@media (max-height:520px){
  #rh{--pad:8px;--fz-pos:clamp(22px,5.2vmin,36px);--fz-spd:clamp(20px,4.6vmin,34px);--fz-big:clamp(40px,18vmin,140px)}
  #rh .board{display:none}
  #rh .map svg{width:clamp(74px,14vmin,120px)}
}
</style>`;

function tankState(ctx, player, id) {
  if (ctx.self?.id === id && ctx.self?.state) return ctx.self.state;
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

// The track as a map, drawn for a CREAM plate: the road is a dark-cased blue ribbon, the gully is dashed in
// along it, the start line is a dark dash, every rival is their own paint ringed in ink, and you are the
// one ink disc with a gold ring around it. Nothing on this plate is light-on-dark any more.
function minimap(ctx, race, myId) {
  const road = (w, c) => `<polygon points="${LOOP}" fill="none" stroke="${c}" stroke-width="${w}" stroke-linejoin="round"/>`;
  const dots = (race?.standings ?? []).map((s) => {
    const f = feet(ctx, s.id); if (!f || s.id === myId) return "";
    const [x, y] = mp(f.x, f.z).split(",");
    return `<circle cx="${x}" cy="${y}" r="10" fill="${esc(s.color || "#f6efdd")}" stroke="#141a26" stroke-width="4"/>`;
  }).join("");
  let me = "";
  const f = myId && feet(ctx, myId);
  if (f) {
    const [x, y] = mp(f.x, f.z).split(",");
    me = `<circle cx="${x}" cy="${y}" r="15" fill="#141a26" stroke="#f2c14e" stroke-width="7"/><circle cx="${x}" cy="${y}" r="5" fill="#f2c14e"/>`;
  }
  const line = `<line x1="${SL.x - minX - 12}" y1="${SL.z - minZ}" x2="${SL.x - minX + 12}" y2="${SL.z - minZ}" stroke="#141a26" stroke-width="5" stroke-dasharray="5 5"/>`;
  const cuts = CUTS.map((c) => `<polyline points="${c}" fill="none" stroke="#141a26" stroke-width="13" stroke-linejoin="round" stroke-linecap="round"/>`
    + `<polyline points="${c}" fill="none" stroke="#f2c14e" stroke-width="4.5" stroke-dasharray="7 6" stroke-linejoin="round" stroke-linecap="round"/>`).join("");
  return `<svg viewBox="-18 -18 ${(W + 36).toFixed(0)} ${(H + 36).toFixed(0)}">${road(22, "#141a26")}${road(11, "#8fb8de")}${cuts}${line}${dots}${me}</svg>`;
}

// How many seconds `a` is behind `b`. Two racers who have both finished are separated by their finishing
// times; a racer still out on the track is separated from the rest by metres of track, at the same 20 m/s
// the mid-race gap rows use. Null when neither number is known.
function behind(a, b) {
  if (a?.finishedAt != null && b?.finishedAt != null) return (a.time - b.time) / 1000;
  if (a?.prog != null && b?.prog != null) return (b.prog - a.prog) / (RACE.gapSpeed ?? 20);
  return null;
}
const secs = (v) => `${Math.abs(v).toFixed(1)}s`;
const signed = (v) => `${v >= 0 ? "+" : "-"}${Math.abs(v).toFixed(1)}s`;

// THE RESULTS SCREEN — the whole frame, not a card on the tank. Read top to bottom: who won and where you
// came, the finishing order with every time, the two gaps that decide what you do next, the countdown to
// the next race, and the buttons that get you back on a grid. Your own row is gold and carries a YOU tag.
function results(race, myId, now) {
  const rows = (race.standings ?? []).slice().sort((a, b) => a.pos - b.pos);
  const mine = rows.find((s) => s.id === myId);
  const win = rows.find((s) => s.id === race.winner) ?? rows[0];
  const body = rows.map((s) => {
    const ran = s.finishedAt != null;
    const raw = s === win ? null : behind(s, win);
    // a gap that comes back negative — an unfinished racer whose prog a rescue nudge pushed past the
    // winner's frozen mark — is no gap at all, so it wears the same blank the winner's own row does.
    const g = raw != null && raw < 0 ? null : raw;
    return `<tr${s.id === myId ? ' class="me"' : ""}>`
      + `<td class="num">${ord(s.pos)}</td>`
      + `<td><div class="who"><i class="chip" style="background:${esc(s.color)}"></i><span>${nm(s.name)}</span>`
      + `${s.id === myId ? `<span class="you">${t("res.you")}</span>` : ""}${s.id === win?.id ? `<span class="win">${t("res.win")}</span>` : ""}</div></td>`
      + `<td class="num">${ran ? fmt(s.time) : t("res.lapOf", { n: s.lap, total: race.laps })}</td>`
      + `<td class="num">${g == null ? "—" : signed(g)}</td>`
      + `<td class="num">${fmtLap(s.bestLap)}</td></tr>`;
  }).join("");
  // the two gaps: whoever is directly ahead of you and whoever is directly behind, in seconds. The arrow
  // and the word carry the direction, so the number is just how far away they are.
  const at = rows.findIndex((s) => s.id === myId);
  const cell = (o, up) => {
    const g = behind(mine, o);
    return `<div class="gx ${o ? (up ? "up" : "dn") : "none"}"><span class="ar">${up ? "▲" : "▼"}</span>`
      + `<span class="lb">${up ? t("res.ahead") : t("res.behind")}</span>`
      + `<span class="nm">${o ? nm(o.name) : (up ? t("res.nobodyAhead") : t("res.nobodyBehind"))}</span>`
      + `<span class="gs">${o ? (g == null ? "—" : secs(g)) : ""}</span></div>`;
  };
  const sec = race.nextAt ? Math.max(0, Math.ceil((race.nextAt - now) / 1000)) : null;
  const youWon = !!mine && mine.id === win?.id;
  const head = !mine ? t("res.wins", { name: nm(win?.name ?? "") })
    : youWon ? t("res.youWon")
      : `${t("res.wins", { name: nm(win?.name ?? "") })} · ${t("res.finishedOf", { pos: ord(mine.pos), total: rows.length })}`;
  return `<div class="sheet"><div class="hd"><div><h1>${t("res.title", { no: race.raceNo ?? "" })}</h1>`
    + `<div class="sub">${youWon ? `<b class="won">${head}</b>` : head}</div></div>`
    + `<button class="btn go" onclick="sendAction('quit')">${t("res.again")}</button></div>`
    + `<table><colgroup><col class="c1"><col><col class="c3"><col class="c4"><col class="c5"></colgroup>`
    + `<thead><tr><th class="num">${t("res.th.pos")}</th><th>${t("res.th.racer")}</th><th class="num">${t("res.th.time")}</th><th class="num">${t("res.th.gap")}</th><th class="num">${t("res.th.best")}</th></tr></thead>`
    + `<tbody>${body}</tbody></table>`
    + `<div class="g2">${cell(rows[at - 1], true)}${cell(rows[at + 1], false)}</div>`
    + `<div class="ft"><div class="nx"><span class="lb">${sec != null ? t("res.next") : t("res.crossing")}</span>`
    + `${sec != null ? `<span class="cd">${sec}</span>` : ""}</div>`
    + `<div class="acts"><button class="btn" onclick="sendAction('help')">${t("help.title")}</button>`
    + `<button class="btn" onclick="sendAction('quit')">${t("quit.short")}</button></div></div>`
    + `<div class="lb" style="margin-top:.7em;opacity:.6">${t("res.auto")}</div></div>`;
}

// the tank ahead and behind, in seconds of track, hung under the standings table
function gaps(race, me, phase) {
  if (phase !== "racing" || me.finishedAt != null || me.prog == null) return "";
  const st = race.standings ?? [];
  const row = (o, up) => {
    if (!o || o.prog == null) return "";
    const sec = Math.abs((o.prog - me.prog) / (RACE.gapSpeed ?? 20));
    return `<div class="gap ${up ? "up" : "dn"}"><span>${up ? "▲" : "▼"}</span><span class="gc" style="background:${esc(o.color)}"></span>`
      + `<span class="gn">${nm(o.name)}</span><span class="gs">${o.finishedAt != null ? t("gap.fin") : (up ? "+" : "-") + sec.toFixed(1) + "s"}</span></div>`;
  };
  const a = row(st.find((s) => s.pos === me.pos - 1), true), b = row(st.find((s) => s.pos === me.pos + 1), false);
  // `no-up` says there is nobody ahead. A phone hides the BEHIND row (there is only room for the one that
  // matters), so leading on a phone used to leave the block's top rule and its padding behind with every row
  // hidden: a dead strip of empty paper under the standings. The class lets the stylesheet drop the whole
  // block in that one case and leaves the desktop board exactly as it was.
  return a || b ? `<div class="gaps${a ? "" : " no-up"}">${a}${b}</div>` : "";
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
    out.push(`<div class="banner paper mid" style="font-size:var(--fz-mid)">${myId ? t("wait.racers") : t("wait.tanks")}</div>`);
  }

  // top-left: where you are, which lap, and the order
  let tl = "";
  if (me && phase !== "waiting") {
    const lap = Math.min(me.lap, laps);
    // the order the referee publishes is the order of the array (places/main/sim.js re-sorts and reassigns it),
// so the table reads it as given rather than re-deciding the order here
const order = race.standings.slice(0, 8);
    const rows = cached(boardMemo, `${locale()}|` + order.map((s) => `${s.pos}:${s.id === myId ? 1 : 0}:${s.color}:${s.name}`).join("|"),
      () => order.map((s) => `<div class="r${s.id === myId ? " me" : ""}"><span class="p">${ord(s.pos)}</span>`
        + `<span class="c" style="background:${esc(s.color)}"></span><span class="n">${nm(s.name)}</span></div>`).join(""));
    tl = `<div class="plate"><div class="lbl">${t("hud.pos")}</div><div id="p${me.pos}" class="pos" style="animation:rhkick .25s">${ordl(me.pos)}<span class="of"> / ${n}</span></div></div>
      <div class="plate"><div class="lbl">${t("hud.lap")}</div><div id="l${lap}" class="mid" style="animation:rhkick .25s">${lap}<span class="of"> / ${laps}</span></div></div>
      <div class="plate board"><div class="hd"><span>${t("board.p")}</span><span></span><span>${t("board.racer")}</span></div>${rows}${gaps(race, me, phase)}</div>`;
  }

  // top-centre: the lap clock and your best lap — cream paper like every other plate
  let tc = "";
  if (me && (phase === "racing" || phase === "finished")) {
    // The clock runs only while this racer is racing.
    //
    // It ran on `now` for every racer with a row, and a row survives the flag: when the winner crosses,
    // `phase` becomes "finished" and the rest of the field keeps driving for RACE.graceMs — twenty
    // seconds in which a racer still on LAP 1 / 3 watched a LAP TIME climb past three and a half minutes
    // on a clock that was measuring a race they were no longer in. (Measured: the plate read LAP TIME
    // 3:33.27 under LAP 1 / 3.) A timer running on a car that is not racing reads as broken.
    //
    // So it stops at the flag and says so: the number is the lap this racer had when the race ended, the
    // label is RACE OVER rather than LAP TIME, and the digits are struck through — nothing on the plate
    // can be read as a lap time they set. A racer who crossed the line itself is unchanged: RACE TIME,
    // frozen, which it already did.
    const done = me.finishedAt != null;
    const over = phase === "finished" && !done;
    const clk = raceNow(race, now);
    const cur = done ? me.time : (over ? (race.finishAt ?? clk) : clk) - (me.lapStartAt ?? race.startAt);
    tc = `<div class="plate timer"><div class="lbl">${done ? t("time.race") : over ? t("time.over") : t("time.lap")}</div>`
      + `<div class="mid${over ? " over" : ""}">${fmt(cur)}</div><div class="lbl best">${t("time.best", { t: fmtLap(me.bestLap) })}</div></div>`;
  }

  // top-right: the map, on the same cream paper as everything else
  const tr = race && phase !== "waiting"
    ? `<div class="plate map">${minimap(ctx, race, myId)}</div>` : "";

  // bottom-left: speed and turbo · bottom-centre: what you are carrying · bottom-right: the help tag
  let bot = "";
  if (myId) {
    const kmh = Math.round(Math.abs(ts.speed ?? 0) * 3.6);
    const turbo = Math.max(0, Math.min(1, ts.turbo ?? 0)), on = Math.round(turbo * 10);
    const boosting = (ts.boostUntil ?? 0) > now;
    const segs = Array.from({ length: 10 }, (_, i) => `<i class="${i < on ? (boosting ? "hot" : "on") : ""}"></i>`).join("");
    // the item slot: a roulette rolls every icon, slowing, then the dealt one lands with a kick
    const item = ts.item, rollMs = ITEMCFG.boxes?.rollMs ?? 900, rollLeft = item ? (ts.itemAt ?? 0) - now : 0, rolling = rollLeft > 0;
    // An E press the instant the box was taken: the roll is still turning, so the press did nothing. It used to
    // do nothing SILENTLY — no effect, no banner, nothing on the slot — and a player who pressed E the moment
    // they drove through a box was told nothing for a whole race. scripts/lib/items.js now stamps the refused
    // press; this says so, names the reason, and says how long is left.
    const refused = rolling && ts.itemWaitAt && now - ts.itemWaitAt < 900;
    const KEYS = Object.keys(ICONS);
    const svg = (k) => `<svg viewBox="0 0 32 32" width="100%" height="100%">${ICONS[k]}</svg>`;
    let icon = "";
    if (rolling) { const p = Math.max(0, Math.min(1, 1 - rollLeft / rollMs)), step = Math.floor(16 * (1 - (1 - p) * (1 - p))); icon = svg(KEYS[(step + KEYS.indexOf(item) + KEYS.length - 1) % KEYS.length]); }
    else if (item) icon = svg(item);
    const full = item && !rolling && now - (ts.fullAt ?? 0) < 1400;
    const act = (ts.shieldUntil ?? 0) > now ? [(ts.shieldUntil - now) / 1000 / (ITEMCFG.shield?.seconds ?? 7), "var(--sky)"]
      : (ts.boostUntil ?? 0) > now ? [(ts.boostUntil - now) / 1000 / (ITEMCFG.boost?.seconds ?? 1.8), "var(--red)"] : null;
    const boxBg = rolling ? (Math.floor(now / 90) % 2 ? "var(--gold)" : "var(--paper)") : item ? "var(--gold)" : "var(--paper)";
    const boxRing = refused ? "inset 0 0 0 3px var(--red)" : item || rolling ? "inset 0 0 0 3px var(--ink)" : "inset 0 0 0 3px rgba(20,26,38,.4)";
    bot = `<div class="plate speed"><div class="lbl">${t("speed.kmh")}</div><div id="kmh${Math.round(kmh / 5)}" class="spd">${kmh}</div>
        <div class="lbl" style="margin-top:5px;opacity:1">${t("speed.turbo")}</div><div id="tb${on}" class="segs">${segs}</div></div>
      <div class="plate item"><div class="lbl${full || refused ? " warn" : ""}">${full ? t("item.full") : refused ? t("item.tooSoon") : `${t("item.slot")}${touch || small ? "" : " [E]"}`}</div>
        <div id="ib${rolling ? "roll" : (item ?? "none") + (ts.itemAt ?? "")}" class="box" style="background:${boxBg};box-shadow:${boxRing};animation:${rolling || !item ? "none" : "rhkick .3s"}">
          ${icon || `<span class="mid" style="opacity:.28">?</span>`}${act ? `<span class="act"><i style="width:${Math.round(Math.min(1, act[0]) * 100)}%;background:${act[1]}"></i></span>` : ""}</div>
        <div id="ic${rolling ? "roll" : (item ?? "none") + (ts.itemAt ?? "")}" class="cap${full || refused ? " warn" : ""}">${rolling ? "…" : item ? t(`item.${item}.short`) : t("item.empty")}</div></div>`;
    if (refused) out.push(`<div id="iw${ts.itemWaitAt}" class="banner gold mid">${t("item.rolling", { s: (rollLeft / 1000).toFixed(1) })}</div>`);
  }
  const helpBtn = `<button onclick="sendAction('help')" class="hb"><span class="q">?</span><span class="w">${t("help.title")}</span>${touch || small ? "" : `<span class="k">[H]</span>`}</button>`;
  // the language tag: 中/EN, the active one inked; one click, next frame speaks it
  const langBtn = `<button class="hb lang"><span class="lo${zh() ? " on" : ""}" onclick="__glLocale('zh')">中</span><span class="lo${!zh() ? " on" : ""}" onclick="__glLocale('en')">EN</span></button>`;
  // The way out of a race you have lost. It says what it does, it is in the corner the eye already goes to,
  // and it costs one press: the referee parks everyone on the grid and the next countdown starts by itself.
  const quitBtn = myId && phase !== "waiting"
    ? `<button onclick="sendAction('quit')" class="hb quit"><span class="q">✕</span><span class="w">${t("quit.race")}</span>${touch || small ? "" : `<span class="k">[ESC]</span>`}</button>` : "";

  // incoming homing shell: a blinking red edge with the range, and a warning across the middle
  const hin = ts.homingIn;
  if (myId && phase === "racing" && hin && (hin.until ?? 0) > now) {
    const hf = feet(ctx, hin.id), mf = feet(ctx, myId);
    const dm = hf && mf ? Math.round(Math.hypot(hf.x - mf.x, hf.z - mf.z)) : null;
    const close = dm != null && dm < 40;
    bleed.push(`<div style="box-shadow:inset 0 0 ${close ? 90 : 50}px ${close ? 24 : 10}px rgba(228,87,46,.55);animation:rhblink ${close ? ".25s" : ".6s"} steps(2) infinite"></div>`);
    out.push(`<div class="banner red mid" style="animation:rhblink ${close ? ".25s" : ".6s"} steps(2) infinite">${t("warn.homing")}${dm != null ? ` · ${dm} m` : ""}</div>`);
  }

  // blinded in a rival's smoke: grey fog over the screen and a plate, gone as the blind lifts
  if (myId && (ts.blindUntil ?? 0) > now) {
    const k = Math.min(1, (ts.blindUntil - now) / 900);
    bleed.push(`<div class="fog" style="background:radial-gradient(ellipse at 50% 55%,rgba(200,203,210,${(0.35 * k).toFixed(2)}),rgba(170,174,182,${(0.75 * k).toFixed(2)}))"></div>`);
    bleed.push(`<div style="position:absolute;inset:0;display:grid;place-items:center"><div class="banner paper mid" style="opacity:${k.toFixed(2)}">${t("warn.smoke")}</div></div>`);
  }

  // you got hit: a banner naming the weapon and who fired it, and a red edge that fades (scripts/tank.js writes lastHit)
  const lh = ts.lastHit;
  if (myId && lh && now - lh.at < 1600 && (ts.shieldUntil ?? 0) <= now) {
    const what = { shell: t("hit.shell"), homing: t("hit.homing"), mine: t("hit.mine"), oil: t("hit.oil") }[lh.kind] ?? t("hit.generic");
    bleed.push(`<div style="box-shadow:inset 0 0 110px 30px rgba(228,60,30,.6);animation:rhfade .9s .5s forwards"></div>`);
    out.push(`<div id="hb${lh.at}" class="banner red mid" style="animation:rhin .18s,rhfade .4s 1.2s forwards">${what}${lh.by ? `<span class="who">${t("hit.by", { name: nmUp(lh.by) })}</span>` : ""}</div>`);
  }

  // your shot landed: a gold flag in the middle band
  const ll = ts.lastLanded;
  if (myId && ll && now - ll.at < 1300 && !(lh && now - lh.at < 1600)) {
    out.push(`<div id="hl${ll.at}" class="banner gold mid" style="animation:rhin .18s,rhfade .3s 1s forwards">${ll.kind === "homing" ? t("land.homing") : t("land.hit")}${ll.name ? ` ▸ ${nmUp(ll.name)}` : ""}</div>`);
  }

  // the countdown: three lamps and a numeral that cannot land on a panel — the middle band is its own
  if (phase === "countdown" || (phase === "racing" && now - race.goAt < 1000)) {
    const left = race.goAt - now;
    const sec = Math.max(1, Math.ceil(left / 1000));
    const ready = sec > 3;
    const [txt, col] = left <= 0 ? [t("cd.go"), "var(--green)"] : ready ? [t("cd.ready"), "var(--paper)"] : [String(sec), ["", "var(--gold)", "#f08a4b", "var(--red)"][sec]];
    const lit = left <= 0 ? 4 : ready ? 0 : 4 - sec;
    // The glow is a box-shadow, not more background. It used to be appended to `background` as
    // `#ff3b2e,0 0 16px 3px #ff3b2e`, which is not a colour and not a shorthand: the browser threw the whole
    // declaration away, so every lamp the countdown meant to LIGHT was drawn with no background at all and the
    // plate's cream showed through. The three lamps therefore looked identical for the whole 3-2-1 — the only
    // countdown feedback a player ever got was the numeral. Measured: at "1" all three computed to
    // rgba(0,0,0,0) while the markup said #ff3b2e.
    const lamp = (i) => { const c = left <= 0 ? "#5fe07a" : i < lit ? "#ff3b2e" : "#c9bfa9";
      return `<i style="background:${c}${c === "#ff3b2e" ? ";box-shadow:0 0 0 3px var(--ink),0 0 16px 3px #ff3b2e" : ""}"></i>`; };
    out.push(`<div class="plate lamps">${[0, 1, 2].map(lamp).join("")}</div>`);
    out.push(`<div id="cd${race.raceNo}-${left <= 0 ? "go" : sec}" class="big" style="color:${col};font-size:${ready ? "calc(var(--fz-big)*.42)" : "var(--fz-big)"};animation:rhpop 1s forwards">${txt}</div>`);
  }

  if (me && phase !== "waiting") {
    // A rescue costs a player fifteen metres and comes with no explanation. "BACK ON TRACK" said what had
    // happened and not why, in a soft sky-blue that reads as information rather than as a penalty. It now
    // names the rule, in the wrong-way flag's own red and blink, because being put back on the road should
    // be a rule the player can see themselves break.
    if (me.rescuedAt && now - me.rescuedAt < (RACE.rescue?.humans?.bannerMs ?? 2600)) out.push(`<div id="rs${me.rescuedAt}" class="banner red mid" style="animation:rhblink .5s steps(1) infinite;font-size:calc(var(--fz-mid)*1.2)">${t("warn.rescue")}</div>`);
    // Keyed like every other banner, or the HUD's diff never removes it and WRONG WAY survives into
    // the next race's grid, long after the flag that raised it has fallen.
    if (me.wrongWay) out.push(`<div id="ww${race.raceNo}" class="banner red mid" style="animation:rhblink .5s steps(1) infinite;font-size:calc(var(--fz-mid)*1.6)">${t("warn.wrongWay")}</div>`);
    if (me.finalLapAt && now - me.finalLapAt < 3200 && me.finishedAt == null) out.push(`<div id="fl${me.finalLapAt}" class="big" style="color:var(--gold);font-size:calc(var(--fz-big)*.6);animation:rhslide 3.2s forwards">${t("banner.finalLap")}</div>`);
  }

  // the finish, and then the results screen
  let veil = "";
  if (race && phase === "finished") {
    const clk = raceNow(race, now); // resultsAt/nextAt/finishedAt are race-clock deadlines: pauses do not eat them
    const showResults = clk >= (race.resultsAt ?? Infinity) || (me?.finishedAt != null && clk - me.finishedAt > 4000);
    if (me?.finishedAt != null && !showResults) {
      const win = me.pos === 1;
      out.push(`<div id="fin${race.raceNo}" class="big" style="color:var(--gold);font-size:${win ? "calc(var(--fz-big)*.8)" : "var(--fz-big)"};animation:rhin .35s">${win ? t("fin.win") : ord(me.pos)}</div>`);
      out.push(`<div class="banner paper mid">${fmt(me.time)}</div>`);
    } else if (me && me.finishedAt == null && !showResults) {
      const w = race.standings.find((s) => s.id === race.winner);
      const left = Math.max(0, Math.ceil((race.resultsAt - clk) / 1000));
      out.push(`<div class="banner paper mid" style="display:flex;flex-direction:column;align-items:center;gap:6px"><span class="lbl" style="opacity:1">${t("fin.winsIn", { name: nm(w?.name ?? "") })}</span><span class="pos" style="color:var(--red)">${left}</span></div>`);
    }
    if (showResults) veil = `<div class="veil screen">${cached(resMemo,
      `${locale()}|${race.raceNo}|${myId}|${race.laps}|${race.winner}|${race.nextAt}|${Math.max(0, Math.ceil(((race.nextAt ?? 0) - clk) / 1000))}|${(race.standings ?? []).map((s) => `${s.pos}${s.id}${s.name}${s.color}${s.lap}${s.finishedAt}${s.time}${s.bestLap}${s.prog}`).join("|")}`,
      () => results(race, myId, clk))}</div>`;
  }

  // a warm-up lap for late arrivals
  if (mine?.joinNext && (phase === "racing" || phase === "finished")) {
    out.push(`<div class="banner gold mid" style="display:flex;flex-direction:column;align-items:center;gap:4px"><span class="mid">${t("warm.title")}</span><span class="lbl" style="opacity:1">${t("warm.sub")}</span></div>`);
  }

  if (!touch && myId && phase === "countdown" && !helpOpen) out.push(`<div id="hint${race.raceNo}" class="hint" style="margin-top:auto;animation:rhfade 1s 6s forwards">${t("hint.keys")}</div>`);

  // how to play: open on a first visit until closed, H or the ? tag toggles it
  if (helpOpen) {
    // The card's own memo key names everything it reads. It read a hardcoded "3" for the lap count while the
    // LAP plate beside it read race.laps, so the one number the card states about the race was the one number
    // it could get wrong on its own. It is keyed on `laps` now, and reads the same source the plate does — and
    // on the rule numbers too, so a tuning change in race.yml, items.yml or tank.yml reaches the card.
    veil += `<div class="veil">${cached(helpMemo, `${locale()}|${touch ? 1 : 0}${small ? 1 : 0}:${laps}:${JSON.stringify(FACTS)}`, () => {
      const kk = (k) => `<span class="kk">${k.split(" ").map((x) => `<kbd>${x}</kbd>`).join("")}</span>`;
      const rows = (touch || small)
        ? [[`<span>${t("help.k.stick")}</span>`, t("help.t.stick")], [t("help.k.fire"), t("help.t.fire")], [t("help.k.item"), t("help.t.item")], [t("help.k.turbo"), t("help.t.turbo")], [t("help.k.reset"), t("help.t.reset")], [kk("?"), t("help.t.card")], [kk("✕"), t("help.t.quit")]]
        : [[kk("W S ↑ ↓"), t("help.c.drive")], [kk("A D ← →"), t("help.c.steer")], [kk("CLICK"), t("help.c.fire")], [kk("E"), t("help.c.item")],
           [kk("SHIFT"), t("help.c.turbo")], [kk("R"), t("help.c.reset")],
           [kk("H"), t("help.c.help")], [kk("ESC"), t("help.c.quit")]];
      // Every one of these was a rule the game applied and the card did not say. Each line says what the thing
      // is, what it costs, and when it is not available — which is the whole job of an instruction card.
      const rules = [
        [t("help.r.turbo", { s: FACTS.turboS, f: FACTS.turboF })],
        [t("help.r.oneItem")],
        [t("help.r.behind")],
        [t("help.r.rescue", { half: FACTS.half, stuck: FACTS.stuckS, edge: FACTS.edgeM, off: FACTS.offS, offM: FACTS.offM })],
        [t("help.r.gully")],
        [t("help.r.cannon", { r: FACTS.reload })],
      ];
      return `<div class="card"><div class="hd"><h1>${t("help.title")}</h1>
          <button onclick="sendAction('help')" class="x">${t("help.ok")}${touch || small ? "" : " · H"}</button></div>
        <div class="pitch">${t("help.pitch", { laps })}</div>
        <div class="cols">
          <div><div class="ttl">${t("help.controls")}</div>${rows.map(([k, d]) => `<div class="krow">${k}<span>${d}</span></div>`).join("")}</div>
          <div><div class="ttl">${t("help.items")}</div>${ITEM_KEYS.map((k) => `<div class="irow"><span class="ic"><svg viewBox="0 0 32 32" width="100%" height="100%">${ICONS[k]}</svg></span><span><b>${t(`item.${k}.name`)}</b> — ${t(`item.${k}.desc`)}</span></div>`).join("")}</div>
          <div><div class="ttl">${t("help.rules")}</div>${rules.map(([r]) => `<div class="rrow">${r}</div>`).join("")}</div>
        </div></div>`;
    })}</div>`;
  }

  // the ? tag is always in the bottom band: the how-to-play veil covers it while the card is open, so the
  // bottom band never shifts and the tag is one keypress away the instant the card is closed. The quit tag
  // sits beside it for the whole race, for the same reason: the moment you want to leave is the moment you
  // are least willing to hunt for a menu.
  bot += langBtn + helpBtn + quitBtn;

  return `${THEME}<div id="rh"><div class="frame"><div class="top"><div class="tl">${tl}</div><div class="tc">${tc}</div><div class="tr">${tr}</div></div>`
    + `<div class="centre">${out.join("")}</div><div class="bot">${bot}</div></div>`
    + `${bleed.map((b) => `<div class="bleed">${b}</div>`).join("")}${veil}</div>`;
}
