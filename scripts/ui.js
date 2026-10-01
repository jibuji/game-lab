// THE RACE HUD (race lane). Reads ctx.place.state.race + roster (places/main/sim.js) and the viewer's tank.
// Chunky 1999 arcade plates: hard ink outlines, offset shadows, the world's palette. Phone-safe sizes.
import TRACK from "./lib/data/track.yml";
import RACE from "./lib/data/race.yml";
import ITEMCFG from "./lib/data/items.yml";

const esc = (s) => String(s ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
const ord = (n) => { const s = ["TH", "ST", "ND", "RD"], v = n % 100; return n + (s[(v - 20) % 10] || s[v] || s[0]); };
const ordl = (n) => { const o = ord(n); return `${n}<span class="sfx">${o.slice(String(n).length).toLowerCase()}</span>`; };
const fmt = (ms) => { if (ms == null || !isFinite(ms)) return "--:--.--"; ms = Math.max(0, ms); const m = Math.floor(ms / 60000), s = Math.floor(ms / 1000) % 60, c = Math.floor(ms / 10) % 100; return `${m}:${String(s).padStart(2, "0")}.${String(c).padStart(2, "0")}`; };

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
  boost: `<path d="M18 2 6 18h8l-2 12 14-18h-8l4-10z" fill="#f2c14e" stroke="#1a1f2e" stroke-width="2.5" stroke-linejoin="round"/>`,
  shell: `<path d="M6 13h14l6 3-6 3H6z" fill="#d9d2c0" stroke="#1a1f2e" stroke-width="2.5" stroke-linejoin="round"/><rect x="4" y="12" width="4" height="8" fill="#e4572e" stroke="#1a1f2e" stroke-width="2"/><path d="M26 16l4-3M26 16l4 3" stroke="#e4572e" stroke-width="2"/>`,
  mine: `<circle cx="16" cy="18" r="9" fill="#2a3a5a" stroke="#1a1f2e" stroke-width="2.5"/><path d="M16 5v4M16 27v4M3 18h4M25 18h4M7 9l3 3M25 9l-3 3" stroke="#1a1f2e" stroke-width="3"/><circle cx="16" cy="18" r="3" fill="#e4572e"/>`,
  oil: `<path d="M16 3C11 11 7 15 7 20a9 9 0 0 0 18 0c0-5-4-9-9-17z" fill="#1a1f2e" stroke="#000" stroke-width="2"/><path d="M11 20a5 5 0 0 0 4 5" stroke="#8fb8de" stroke-width="2.5" fill="none"/>`,
  smoke: `<circle cx="11" cy="19" r="7" fill="#c9ccd2" stroke="#1a1f2e" stroke-width="2.5"/><circle cx="20" cy="14" r="8" fill="#e2e4e8" stroke="#1a1f2e" stroke-width="2.5"/><circle cx="22" cy="22" r="6" fill="#b3b7bf" stroke="#1a1f2e" stroke-width="2.5"/><path d="M4 28l6-4" stroke="#e4572e" stroke-width="3"/>`,
  shield: `<path d="M16 3 5 7v8c0 7 5 12 11 14 6-2 11-7 11-14V7z" fill="#4a6fa5" stroke="#1a1f2e" stroke-width="2.5" stroke-linejoin="round"/><path d="M16 7v18M9 13h14" stroke="#8fb8de" stroke-width="2.5"/>`,
};

const THEME = `<style>
html,body{cursor:url(/assets/ui/scope.png) 16 16,crosshair}
#rh{--ink:#1a1f2e;--paper:#f4ecd8;--gold:#f2c14e;--red:#e4572e;--blue:#4a6fa5;--green:#7fb069;--sky:#8fb8de;--rail-inset:0px;--rail-top:0px;color:var(--paper);text-shadow:3px 3px 0 var(--ink);line-height:1;user-select:none}
#rh .plate{background:var(--paper);color:var(--ink);text-shadow:none;box-shadow:0 0 0 4px var(--ink),6px 6px 0 4px var(--ink);padding:8px 14px}
#rh .dark{background:var(--ink);color:var(--paper);box-shadow:0 0 0 4px var(--paper),6px 6px 0 4px var(--ink)}
#rh .lbl{font-size:clamp(11px,1.6vmin,15px);letter-spacing:.12em;opacity:.7}
#rh .pos{font-size:clamp(46px,10vmin,96px)}
#rh .sfx{font-size:.45em;vertical-align:top;margin-left:2px}
#rh .of{font-size:clamp(18px,3.4vmin,32px);opacity:.6}
#rh .mid{font-size:clamp(20px,4vmin,38px)}
#rh .big{position:absolute;left:0;right:0;text-align:center;-webkit-text-stroke:3px var(--ink);text-shadow:8px 8px 0 var(--ink)}
#rh .seg{display:inline-block;width:clamp(8px,1.6vmin,14px);height:clamp(12px,2.4vmin,20px);margin-right:3px;background:#c9c1ad;box-shadow:0 0 0 2px var(--ink)}
#rh .seg.on{background:var(--sky)} #rh .seg.hot{background:var(--gold)}
#rh table{border-collapse:collapse} #rh td{padding:4px 10px;font-size:clamp(15px,2.6vmin,24px)}
#rh tr.me td{background:var(--gold)}
@keyframes rhpop{0%{transform:scale(2.2);opacity:0}25%{transform:scale(1);opacity:1}80%{opacity:1}100%{transform:scale(.8);opacity:0}}
@keyframes rhblink{50%{opacity:.25}}
@keyframes rhslide{0%{transform:translateX(-120%)}15%{transform:none}85%{transform:none}100%{transform:translateX(120%)}}
@keyframes rhkick{50%{transform:scale(1.25)}}
@keyframes rhfade{to{opacity:0}}
@keyframes rhin{from{transform:scale(.6);opacity:0}}
@media (max-width:640px),(max-height:520px){#rh .board{display:none}}
@media (max-height:520px),(max-width:600px){#rh > .absolute:not(.help-card){zoom:.66} #rh .help-card{zoom:.8} #rh .big{zoom:.7}}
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

function minimap(ctx, race, myId) {
  const dots = (race?.standings ?? []).map((s) => {
    const f = feet(ctx, s.id); if (!f) return "";
    const [x, y] = mp(f.x, f.z).split(",");
    return s.id === myId ? "" : `<circle cx="${x}" cy="${y}" r="7" fill="${esc(s.color || "#d9d2c0")}" stroke="#1a1f2e" stroke-width="3"/>`;
  }).join("");
  let me = "";
  const f = myId && feet(ctx, myId);
  if (f) { const [x, y] = mp(f.x, f.z).split(","); me = `<circle cx="${x}" cy="${y}" r="12" fill="#f2c14e" stroke="#1a1f2e" stroke-width="4"/>`; }
  const line = `<line x1="${SL.x - minX - 11}" y1="${SL.z - minZ}" x2="${SL.x - minX + 11}" y2="${SL.z - minZ}" stroke="#f4ecd8" stroke-width="5" stroke-dasharray="4 4"/>`;
  return `<svg viewBox="0 0 ${W.toFixed(0)} ${H.toFixed(0)}" style="width:clamp(96px,20vmin,170px);height:auto;display:block">
    <polygon points="${LOOP}" fill="none" stroke="#1a1f2e" stroke-width="20" stroke-linejoin="round"/>
    ${CUTS.map((c) => `<polyline points="${c}" fill="none" stroke="#1a1f2e" stroke-width="12" stroke-linejoin="round"/><polyline points="${c}" fill="none" stroke="#b5653a" stroke-width="5" stroke-dasharray="6 5"/>`).join("")}
    <polygon points="${LOOP}" fill="none" stroke="#8fb8de" stroke-width="10" stroke-linejoin="round"/>
    ${line}${dots}${me}</svg>`;
}

function results(race, myId, now) {
  const rows = (race.standings ?? []).slice().sort((a, b) => a.pos - b.pos).map((s) => {
    const t = s.finishedAt != null ? fmt(s.time) : `LAP ${s.lap}/${race.laps}`;
    return `<tr class="${s.id === myId ? "me" : ""}"><td style="text-align:right">${ord(s.pos)}</td><td style="max-width:40vw;overflow:hidden;white-space:nowrap">${esc(s.name)}${s.bot ? "" : " ★"}</td><td style="text-align:right">${t}</td><td style="text-align:right;opacity:.7">${fmt(s.bestLap)}</td></tr>`;
  }).join("");
  const next = race.nextAt ? Math.max(0, Math.ceil((race.nextAt - now) / 1000)) : null;
  return `<div id="res${race.raceNo}" class="absolute plate" style="left:50%;top:50%;transform:translate(-50%,-50%);animation:rhin .3s;max-width:calc(100vw - 2*(var(--rail-inset,0px) + 24px))">
    <div class="mid" style="text-align:center;margin-bottom:8px">RESULTS</div>
    <table><tr class="lbl"><td></td><td>RACER</td><td style="text-align:right">TIME</td><td style="text-align:right">BEST LAP</td></tr>${rows}</table>
    ${next != null ? `<div class="lbl" style="text-align:center;margin-top:10px;opacity:1">NEXT RACE IN ${next}</div>` : `<div class="lbl" style="text-align:center;margin-top:10px">WAITING FOR THE PACK…</div>`}
  </div>`;
}

// the tank ahead and behind, as seconds of track (race.standings[].prog = metres past the line since GO)
function gaps(race, me, phase) {
  if (phase !== "racing" || me.finishedAt != null || me.prog == null) return "";
  const st = race.standings, i = st.findIndex((s) => s.id === me.id), v = RACE.gapSpeed ?? 20;
  const row = (o, up) => {
    if (!o || o.prog == null) return "";
    const sec = Math.abs((o.prog - me.prog) / v);
    return `<div style="display:flex;gap:6px;align-items:center;padding:2px 0"><span style="color:${up ? "var(--red)" : "var(--green)"}">${up ? "▲" : "▼"}</span><span style="width:10px;height:10px;background:${esc(o.color)};box-shadow:0 0 0 2px var(--ink)"></span><span style="max-width:6.5em;overflow:hidden;white-space:nowrap">${esc(o.name)}</span><span style="margin-left:auto;padding-left:8px">${o.finishedAt != null ? "FIN" : (up ? "+" : "-") + sec.toFixed(1) + "s"}</span></div>`;
  };
  const a = row(st[i - 1], true), b = row(st[i + 1], false);
  return a || b ? `<div class="plate dark" style="font-size:clamp(13px,2.1vmin,19px);min-width:clamp(150px,24vmin,220px);padding:6px 10px">${a}${b}</div>` : "";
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
  const touch = typeof matchMedia === "function" && (matchMedia("(pointer: coarse)").matches || matchMedia("(hover: none)").matches);
  const small = typeof innerHeight === "number" && (innerHeight < 520 || innerWidth < 600);
  const helpOpen = player.state?.helpOpen ?? true;
  const helpBtn = (pos) => `<button onclick="sendAction('help')" class="${pos ? "absolute " : ""}plate" style="${pos}pointer-events:auto;cursor:pointer;background:var(--gold);display:flex;align-items:center;gap:10px;font-weight:900;font-size:clamp(15px,2.4vmin,21px);padding:8px 14px;animation:rhhelp 2.4s ease-in-out infinite"><span style="display:inline-flex;align-items:center;justify-content:center;width:1.6em;height:1.6em;border-radius:50%;background:var(--ink);color:var(--gold);font-size:1.15em">?</span>HOW TO PLAY${touch || small ? "" : `<span style="opacity:.6;font-size:.8em">[H]</span>`}</button>`;
  const helpInColumn = (touch || small) && !helpOpen;
  const out = [];

  if (!race || phase === "waiting" || !myId) {
    out.push(`<div class="absolute plate mid" style="left:50%;top:24px;transform:translateX(-50%)">${myId ? "WAITING FOR RACERS…" : "ROLLING OUT THE TANKS…"}</div>`);
  }

  // top-left: position + lap + the pack
  if (me && phase !== "waiting") {
    const lap = Math.min(me.lap, laps);
    const board = cached(boardMemo, race.standings.slice(0, 8).map((s) => `${s.pos}:${s.id === myId ? 1 : 0}:${s.color}:${s.name}`).join("|"),
      () => race.standings.slice(0, 8).map((s) => `<div style="display:flex;gap:8px;padding:2px 0;${s.id === myId ? "color:var(--gold)" : ""}"><span style="width:2.2em;text-align:right">${ord(s.pos)}</span><span style="width:12px;height:12px;margin-top:2px;background:${esc(s.color)};box-shadow:0 0 0 2px var(--ink)"></span><span style="max-width:9em;overflow:hidden;white-space:nowrap">${esc(s.name)}</span></div>`).join(""));
    out.push(`<div class="absolute" style="left:24px;top:24px;display:flex;flex-direction:column;gap:14px;align-items:flex-start">
      <div class="plate"><div class="lbl">POS</div><div id="p${me.pos}" class="pos" style="animation:rhkick .25s">${ordl(me.pos)}<span class="of"> / ${n}</span></div></div>
      <div class="plate"><div class="lbl">LAP</div><div id="l${lap}" class="mid" style="animation:rhkick .25s">${lap}<span class="of"> / ${laps}</span></div></div>
      ${gaps(race, me, phase)}
      <div class="board" style="font-size:clamp(13px,2vmin,18px)">${board}</div>${helpInColumn ? helpBtn("") : ""}</div>`);
  }

  // top-centre: lap timer + best
  if (me && (phase === "racing" || phase === "finished")) {
    const cur = me.finishedAt != null ? me.time : now - (me.lapStartAt ?? race.startAt);
    out.push(`<div class="absolute dark plate" style="left:50%;top:24px;transform:translateX(-50%);text-align:center;min-width:clamp(120px,22vmin,200px)">
      <div class="lbl">${me.finishedAt != null ? "RACE TIME" : "LAP TIME"}</div><div class="mid">${fmt(cur)}</div>
      <div class="lbl" style="margin-top:4px">BEST ${fmt(me.bestLap)}</div></div>`);
  }

  // top-right: the minimap (steps clear of the rail when a host reserves one)
  if (race && phase !== "waiting") {
    out.push(`<div class="absolute plate" style="top:24px;padding:6px;right:clamp(24px,(220px - var(--rail-top,0px))*999,var(--rail-inset,0px) + 24px)">${minimap(ctx, race, myId)}</div>`);
  }

  // incoming homing shell: its mark gets a blinking red warning with the range, and a red edge
  const hin = ts.homingIn;
  if (myId && phase === "racing" && hin && (hin.until ?? 0) > now) {
    const hf = feet(ctx, hin.id), mf = feet(ctx, myId);
    const dm = hf && mf ? Math.round(Math.hypot(hf.x - mf.x, hf.z - mf.z)) : null;
    const close = dm != null && dm < 40;
    out.push(`<div class="absolute" style="inset:0;pointer-events:none;box-shadow:inset 0 0 ${close ? 90 : 50}px ${close ? 24 : 10}px rgba(228,87,46,.55);animation:rhblink ${close ? ".25s" : ".6s"} steps(2) infinite"></div>`);
    out.push(`<div class="absolute plate mid" style="left:50%;top:clamp(96px,16vmin,150px);transform:translateX(-50%);background:var(--red);color:var(--paper);white-space:nowrap;animation:rhblink ${close ? ".25s" : ".6s"} steps(2) infinite">⚠ INCOMING HOMING${dm != null ? ` · ${dm} m` : ""}</div>`);
  }

  // drove through a box with an item still in hand: one at a time
  if (myId && ts.item && now - (ts.fullAt ?? 0) < 1400) out.push(`<div id="full${ts.fullAt}" class="absolute plate mid" style="left:50%;bottom:clamp(150px,27vmin,240px);transform:translateX(-50%);background:var(--red);color:var(--paper);white-space:nowrap;animation:rhin .18s, rhfade .3s 1.1s forwards">SLOT FULL · USE IT${touch || small ? "" : " [E / RIGHT CLICK]"}</div>`);
  // blinded in a rival's smoke: grey fog over the screen and a plate, gone as the blind lifts
  if (myId && (ts.blindUntil ?? 0) > now) {
    const k = Math.min(1, (ts.blindUntil - now) / 900);
    out.push(`<div class="absolute" style="inset:0;pointer-events:none;background:radial-gradient(ellipse at 50% 55%,rgba(200,203,210,${(0.35 * k).toFixed(2)}),rgba(170,174,182,${(0.75 * k).toFixed(2)}))"></div>`);
    out.push(`<div class="absolute plate mid" style="left:50%;top:clamp(92px,15vmin,140px);transform:translateX(-50%);background:var(--paper);white-space:nowrap;opacity:${k.toFixed(2)}">SMOKE · NO AIM</div>`);
  }
  // you got hit: a banner naming the weapon and who fired it, and a red edge that fades (scripts/tank.js writes lastHit)
  const lh = ts.lastHit;
  if (myId && lh && now - lh.at < 1600 && (ts.shieldUntil ?? 0) <= now) {
    const what = { shell: "SHELL HIT", homing: "HOMING HIT", mine: "MINE!", oil: "OIL SLICK" }[lh.kind] ?? "HIT";
    out.push(`<div id="hv${lh.at}" class="absolute" style="inset:0;pointer-events:none;box-shadow:inset 0 0 110px 30px rgba(228,60,30,.6);animation:rhfade .9s .5s forwards"></div>`);
    out.push(`<div id="hb${lh.at}" class="absolute plate mid" style="left:50%;top:clamp(92px,15vmin,140px);transform:translateX(-50%);background:${lh.kind === "oil" ? "var(--ink)" : "var(--red)"};color:var(--paper);white-space:nowrap;font-size:clamp(20px,4.2vmin,36px);animation:rhin .18s, rhfade .4s 1.2s forwards">${what}${lh.by ? `<span class="lbl" style="display:block;opacity:1;text-align:center">BY ${esc(String(lh.by).toUpperCase())}</span>` : ""}</div>`);
  }

  // your shot landed: a gold strip under the timer
  const ll = ts.lastLanded;
  if (myId && ll && now - ll.at < 1300 && !(lh && now - lh.at < 1600)) out.push(`<div id="hl${ll.at}" class="absolute plate mid" style="left:50%;top:clamp(92px,15vmin,140px);transform:translateX(-50%);background:var(--gold);white-space:nowrap;font-size:clamp(20px,4.2vmin,36px);animation:rhin .18s, rhfade .3s 1s forwards">${ll.kind === "homing" ? "HOMING HIT!" : "HIT!"}${ll.name ? ` ▸ ${esc(String(ll.name).toUpperCase())}` : ""}</div>`);

  // bottom-centre: speed, turbo, item
  if (myId) {
    const kmh = Math.round(Math.abs(ts.speed ?? 0) * 3.6);
    const turbo = Math.max(0, Math.min(1, ts.turbo ?? 0)), on = Math.round(turbo * 10);
    const boosting = (ts.boostUntil ?? 0) > now;
    const segs = Array.from({ length: 10 }, (_, i) => `<span class="seg ${i < on ? (boosting ? "hot" : "on") : ""}"></span>`).join("");
    // item slot (items lane): a pickup rolls every icon for rollMs, slowing, then the dealt one lands with a kick
    const item = ts.item, rollMs = ITEMCFG.boxes?.rollMs ?? 900, rollLeft = item ? (ts.itemAt ?? 0) - now : 0, rolling = rollLeft > 0;
    const IK = ["boost", "shell", "mine", "oil", "shield", "smoke"];
    const svg = (k) => `<svg viewBox="0 0 32 32" width="100%" height="100%">${ICONS[k]}</svg>`;
    let icon = "";
    if (rolling) { const p = Math.max(0, Math.min(1, 1 - rollLeft / rollMs)), step = Math.floor(16 * (1 - (1 - p) * (1 - p))); icon = svg(IK[(step + IK.indexOf(item) + IK.length - 1) % IK.length]); }
    else if (item) icon = ICONS[item] ? svg(item) : `<span class="mid">${esc(String(item).slice(0, 3).toUpperCase())}</span>`;
    const slotBg = rolling ? (Math.floor(now / 90) % 2 ? "var(--gold)" : "var(--paper)") : item ? "var(--gold)" : "var(--paper)";
    const act = (ts.shieldUntil ?? 0) > now ? ["shield", (ts.shieldUntil - now) / 1000 / (ITEMCFG.shield?.seconds ?? 7), "var(--sky)"] : (ts.boostUntil ?? 0) > now ? ["boost", (ts.boostUntil - now) / 1000 / (ITEMCFG.boost?.seconds ?? 1.8), "var(--red)"] : null;
    const actBar = act ? `<div style="position:absolute;left:4px;right:4px;bottom:-14px;height:7px;background:var(--ink)"><div style="height:100%;width:${Math.round(Math.min(1, act[1]) * 100)}%;background:${act[2]}"></div></div>` : "";
    const NAMES = { boost: "TURBO BOOST", shell: "HOMING SHELL", mine: "MINE", oil: "OIL SLICK", shield: "SHIELD", smoke: "SMOKE GRENADE" };
    if (item && !rolling && now - (ts.itemAt ?? 0) < 1500) out.push(`<div id="in${ts.itemAt}" class="absolute plate mid" style="left:50%;bottom:clamp(150px,27vmin,240px);transform:translateX(-50%);background:var(--gold);white-space:nowrap;animation:rhin .2s, rhfade .3s 1.2s forwards">${NAMES[item] ?? esc(String(item).toUpperCase())}${touch || small ? "" : " · E"}</div>`);
    out.push(`<div class="absolute" style="left:50%;bottom:24px;transform:translateX(-50%);display:flex;gap:18px;align-items:flex-end">
      <div class="plate" style="min-width:clamp(120px,22vmin,190px)"><div class="lbl">KM/H</div><div class="pos" style="font-size:clamp(34px,7vmin,64px)">${kmh}</div>
        <div class="lbl" style="margin-top:6px">TURBO</div><div style="margin-top:4px;white-space:nowrap">${segs}</div></div>
      <div class="plate" style="width:clamp(56px,11vmin,92px);height:clamp(56px,11vmin,92px);padding:6px;display:flex;align-items:center;justify-content:center;position:relative;background:${slotBg}">
        <div class="lbl" style="position:absolute;top:-22px;left:0;color:var(--paper);opacity:1;text-shadow:2px 2px 0 var(--ink)">ITEM${touch || small ? "" : " [E]"}</div>
        <div id="it${rolling ? "roll" : (item ?? "none") + (ts.itemAt ?? "")}" style="width:100%;height:100%;display:flex;align-items:center;justify-content:center;animation:${rolling ? "none" : "rhkick .3s"}">${icon || (rolling ? "" : `<span class="mid" style="opacity:.25">?</span>`)}</div>${actBar}</div></div>`);
  }

  // countdown numerals
  if (phase === "countdown" || (phase === "racing" && now - race.goAt < 1000)) {
    const left = race.goAt - now;
    const sec = Math.ceil(left / 1000);
    const [txt, col] = left <= 0 ? ["GO!", "var(--green)"] : sec > 3 ? ["READY", "var(--paper)"] : [String(sec), ["", "var(--gold)", "#f08a4b", "var(--red)"][sec]];
    const lit = left <= 0 ? 4 : sec > 3 ? 0 : 4 - sec;
    const lamp = (i) => { const on = left <= 0 ? "#5fe07a" : i < lit ? "#ff3b2e" : "#3a2a2a"; return `<span style="display:inline-block;width:clamp(26px,5vmin,46px);height:clamp(26px,5vmin,46px);border-radius:50%;margin:0 5px;background:${on};box-shadow:0 0 0 3px var(--ink)${on !== "#3a2a2a" ? `,0 0 18px 4px ${on}` : ""}"></span>`; };
    out.push(`<div class="absolute dark plate" style="left:50%;top:clamp(100px,16vmin,150px);transform:translateX(-50%);padding:8px 10px;white-space:nowrap">${[0, 1, 2].map(lamp).join("")}</div>`);
    out.push(`<div id="cd${race.raceNo}-${txt}" class="big" style="top:30%;font-size:${txt === "READY" ? "clamp(60px,14vmin,140px)" : "clamp(130px,32vmin,300px)"};color:${col};animation:rhpop 1s forwards">${txt}</div>`);
  }

  if (me && phase !== "waiting") {
    if (me.rescuedAt && now - me.rescuedAt < (RACE.rescue?.humans?.bannerMs ?? 1600)) out.push(`<div id="rs${me.rescuedAt}" class="absolute plate" style="left:50%;top:40%;transform:translateX(-50%);background:var(--sky);font-size:clamp(28px,6vmin,56px);animation:rhin .25s">BACK ON TRACK</div>`);
    if (me.wrongWay) out.push(`<div class="absolute plate" style="left:50%;top:40%;transform:translateX(-50%);background:var(--red);color:var(--paper);font-size:clamp(34px,8vmin,72px);animation:rhblink .5s steps(1) infinite">WRONG WAY</div>`);
    if (me.finalLapAt && now - me.finalLapAt < 3200 && me.finishedAt == null) out.push(`<div id="fl${me.finalLapAt}" class="big" style="top:22%;font-size:clamp(50px,12vmin,120px);color:var(--gold);animation:rhslide 3.2s forwards">FINAL LAP!</div>`);
  }

  // the finish and the results
  if (race && phase === "finished") {
    const showResults = now >= (race.resultsAt ?? Infinity) || (me?.finishedAt != null && now - me.finishedAt > 4000);
    if (me?.finishedAt != null && !showResults) {
      const win = me.pos === 1;
      out.push(`<div id="fin${race.raceNo}" class="big" style="top:28%;font-size:${win ? "clamp(70px,17vmin,170px)" : "clamp(100px,24vmin,230px)"};color:${win ? "var(--gold)" : "var(--paper)"};animation:rhin .35s">${win ? "YOU WIN!" : ord(me.pos)}</div>
        <div class="big mid" style="top:calc(28% + clamp(110px,25vmin,240px))">${fmt(me.time)}</div>`);
    } else if (me && me.finishedAt == null && !showResults) {
      const w = race.standings.find((s) => s.id === race.winner);
      const left = Math.max(0, Math.ceil((race.resultsAt - now) / 1000));
      out.push(`<div class="absolute plate" style="left:50%;top:22%;transform:translateX(-50%);text-align:center"><div class="lbl">${esc(w?.name ?? "")} WINS · FINISH IN</div><div class="pos" style="color:var(--red)">${left}</div></div>`);
    }
    if (showResults) out.push(cached(resMemo,
      `${race.raceNo}|${myId}|${race.laps}|${race.nextAt}|${Math.max(0, Math.ceil(((race.nextAt ?? 0) - now) / 1000))}|${(race.standings ?? []).map((s) => `${s.pos}${s.name}${s.bot ? 1 : 0}${s.lap}${s.finishedAt}${s.time}${s.bestLap}`).join("|")}`,
      () => results(race, myId, now)));
  }

  // a warm-up lap for late arrivals
  if (mine?.joinNext && (phase === "racing" || phase === "finished")) {
    out.push(`<div class="absolute plate" style="left:50%;top:24px;transform:translateX(-50%);text-align:center"><div class="mid">WARM-UP</div><div class="lbl" style="opacity:1">you join the next race</div></div>`);
  }

  if (!touch && myId && phase === "countdown" && !(player.state?.helpOpen ?? true)) out.push(`<div id="hint${race.raceNo}" class="absolute" style="left:0;right:0;bottom:clamp(150px,26vmin,230px);text-align:center;font-size:clamp(14px,2.2vmin,20px);padding:0 calc(var(--rail-inset,0px) + 24px);animation:rhfade 1s 6s forwards">W/S DRIVE · A/D STEER · CLICK TO FIRE WHERE YOU POINT · E ITEM · SHIFT TURBO · R RESET</div>`);


  // how to play: open on a first visit until closed, H or the ? tag toggles it
  if (helpOpen) {
    out.push(cached(helpMemo, `${touch ? 1 : 0}${small ? 1 : 0}`, () => {
    const key = (k) => `<span style="display:inline-block;min-width:1.7em;padding:3px 6px;margin-right:6px;background:var(--ink);color:var(--paper);text-align:center;font-weight:900">${k}</span>`;
    const rowsK = touch || small
      ? [["STICK", "left thumb: drive and steer"], ["FIRE", "tap: shoot ahead · hold + drag: aim, let go to fire"], ["ITEM", "use what the box gave you"], ["TURBO", "burst of speed, refills"], ["RESET", "back on the road"]]
      : [[key("W") + key("S"), "throttle / reverse"], [key("A") + key("D"), "steer"], [key("CLICK") , "fire the cannon where you point"], [key("E") + key("R-CLICK"), "use your item"], [key("SHIFT"), "turbo, the bar refills"], [key("R"), "stuck? back on the road"], [key("H"), "this card"]];
    const items = [["boost", "TURBO BOOST", "a long shove forward"], ["shell", "HOMING SHELL", "hunts the racer ahead"], ["mine", "MINE", "dropped behind you"], ["oil", "OIL SLICK", "spins whoever drives in"], ["shield", "SHIELD", "7 s, nothing hurts you"], ["smoke", "SMOKE", "blinds and slows chasers"]];
    return `<div class="absolute plate help-card" style="left:50%;top:50%;transform:translate(-50%,-50%);width:${small ? "min(760px,80vw)" : "min(560px,86vw)"};max-height:${small ? 100 : 78}vh;overflow:auto;padding:18px 22px;pointer-events:auto;animation:rhin .2s">
      <div style="display:flex;justify-content:space-between;align-items:center"><div class="mid" style="font-size:clamp(24px,4.5vmin,38px)">HOW TO PLAY</div>
        <button onclick="sendAction('help')" style="background:var(--red);color:var(--paper);font-weight:900;padding:6px 14px;box-shadow:0 0 0 3px var(--ink);cursor:pointer">${touch || small ? "GOT IT" : "GOT IT · H"}</button></div>
      <div style="margin:10px 0 12px;font-size:clamp(14px,2.2vmin,18px);line-height:1.3">3 laps. <b>first across the line wins</b>. shoot and trip your rivals, you can't destroy them. drive through the <b style="color:#b8860b">? boxes</b> for an item, you hold one at a time. the gravel gully on the east side is a shortcut.</div>
      <div style="display:flex;flex-wrap:wrap;gap:12px 22px"><div style="flex:1 1 230px;display:grid;grid-template-columns:auto 1fr;gap:7px 14px;align-items:center;font-size:clamp(13px,2vmin,17px)">${rowsK.map(([k, d]) => `<div style="white-space:nowrap">${k}</div><div>${d}</div>`).join("")}</div>
      <div style="flex:1 1 230px"><div class="lbl" style="margin:0 0 6px;opacity:1">ITEMS</div>
      <div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(${small ? 120 : 160}px,1fr));gap:8px;font-size:clamp(12px,1.8vmin,15px)">${items.map(([k, n, d]) => `<div style="display:flex;gap:8px;align-items:center"><div style="width:34px;height:34px;flex:none;background:var(--gold);box-shadow:0 0 0 2px var(--ink);padding:3px"><svg viewBox="0 0 32 32" width="100%" height="100%">${ICONS[k] ?? ""}</svg></div><div><b>${n}</b><br>${d}</div></div>`).join("")}</div></div></div></div>`;
    }));
  } else {
    if (!(helpInColumn && me && phase !== "waiting")) out.push(helpBtn(`left:24px;${touch || small ? "top:clamp(150px,30vh,260px)" : "bottom:24px"};`));
    out.push(`<style>@keyframes rhhelp{0%,100%{transform:translateY(0)}50%{transform:translateY(-3px)}}#rh button:hover{filter:brightness(1.08)}</style>`);
  }
  return `${THEME}<div id="rh" class="fixed inset-0 pointer-events-none">${out.join("")}</div>`;
}
