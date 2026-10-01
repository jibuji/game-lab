// Race HUD checks. Pure — no renderer, no browser, no room. Run: npm test
//
// Two things are covered. The first is the HUD's output: the memoised how-to-play card, standings table and
// results table, and that each memo is keyed on everything its block reads. The second is its LAYOUT contract:
// the HUD is one stylesheet and one grid of three bands, it places nothing with an ad-hoc left/top offset, it
// brings no utility class the page does not define, and it never swallows a click meant for the cannon. Those
// are the failures that made it unreadable at 1280x720, so they are the ones worth pinning down.
import { describe, test, expect } from "vitest";
import render from "../scripts/ui.js";

const NOW = 100000;
const mk = (n = 3) =>
  [...Array(n)].map((_, i) => ({
    id: "i" + i, name: "Driver" + i, color: "#d9483b", bot: i > 0,
    pos: i + 1, lap: 2, next: 4, prog: 400 - i * 10,
    finishedAt: null, time: null, bestLap: 55210, lapStartAt: 90000,
  }));

function ctxWith(standings, raceOver = {}, viewport = { w: 1280, h: 720 }) {
  const roster = standings.map((s) => ({ id: s.id, name: s.name, bot: s.bot, pid: s.id === "i0" ? "p0" : null }));
  return {
    now: () => NOW,
    viewport,
    place: {
      state: { race: { phase: "racing", raceNo: 7, startAt: 88000, laps: 3, nextAt: NOW + 4000, resultsAt: NOW - 1000, winner: null, standings, ...raceOver }, roster },
      objects: Object.fromEntries(standings.map((s) => [s.id, { feetPosition: { x: 10, y: 0, z: 20 }, state: {} }])),
    },
  };
}
const me = { id: "p0", displayName: "Driver0", state: { tankId: "i0", helpOpen: true } };

// every class name the markup puts on the page
const classesIn = (html) => [...html.matchAll(/class="([^"]*)"/g)].flatMap((m) => m[1].split(/\s+/).filter(Boolean));
const styleIn = (html) => html.slice(html.indexOf("<style>"), html.indexOf("</style>"));

describe("the HUD", () => {
  test("renders a full race screen", () => {
    const out = render(ctxWith(mk()), me);
    expect(typeof out).toBe("string");
    expect(out.length).toBeGreaterThan(200);
    expect(out).toContain("HOW TO PLAY");
    expect(out).toContain("first across the line wins");
    expect(out).toContain("<svg");
  });

  test("every racer appears on the board", () => {
    const s = mk(6);
    const out = render(ctxWith(s), me);
    for (const r of s) expect(out).toContain(r.name);
  });

  test("the board is byte-identical on a re-render with nothing changed", () => {
    const s = mk();
    expect(render(ctxWith(s), me)).toBe(render(ctxWith(s), me));
  });

  test("the board is rebuilt when the order changes", () => {
    const s = mk();
    const before = render(ctxWith(s), me);
    const t = s[2]; s[2] = s[0]; s[0] = t;
    expect(render(ctxWith(s), me)).not.toBe(before);
  });

  test("the how-to-play card can be dismissed and comes back", () => {
    const s = mk();
    const open = render(ctxWith(s), me);
    const closed = render(ctxWith(s), { ...me, state: { ...me.state, helpOpen: false } });
    expect(open).toContain("first across the line wins");
    expect(closed).not.toContain("first across the line wins");
    expect(closed).toContain("sendAction('help')");
  });

  test("the card lists every item the race hands out", () => {
    const out = render(ctxWith(mk()), me);
    for (const item of ["TURBO BOOST", "HOMING SHELL", "MINE", "OIL SLICK", "SHIELD", "SMOKE GRENADE"]) {
      expect(out).toContain(item);
    }
  });

  test("a phone gets the touch controls, a desktop gets the keys", () => {
    expect(render(ctxWith(mk(), {}, { w: 1280, h: 720 }), me)).toContain("<kbd>W</kbd>");
    expect(render(ctxWith(mk(), {}, { w: 390, h: 844 }), me)).toContain("left thumb drives");
  });

  test("a room waiting on racers says so, and says it differently with and without a tank", () => {
    const s = mk();
    expect(render(ctxWith(s, { phase: "waiting" }), me)).toContain("WAITING FOR RACERS");
    const stranger = { id: "pX", displayName: "Guest", state: { helpOpen: true } };
    expect(render(ctxWith(s, { phase: "waiting" }), stranger)).toContain("ROLLING OUT THE TANKS");
  });

  test("the results table appears once the race is done", () => {
    const s = mk();
    s.forEach((r, i) => { r.finishedAt = NOW - (3000 - i * 500); r.time = 175000 - i * 1000; });
    const out = render(ctxWith(s, { phase: "finished", resultsAt: NOW - 500, winner: "i0" }), me);
    expect(out).toContain("RESULTS");
    expect(out).toContain("BEST LAP");
  });

  test("the results table is rebuilt when a time changes", () => {
    const s = mk();
    s.forEach((r, i) => { r.finishedAt = NOW; r.time = 175000 - i * 1000; });
    const before = render(ctxWith(s, { phase: "finished", resultsAt: NOW - 500, winner: "i0" }), me);
    s[0].time -= 750;
    expect(render(ctxWith(s, { phase: "finished", resultsAt: NOW - 500, winner: "i0" }), me)).not.toBe(before);
  });

  test("a field the results table does not read does not invalidate its memo", () => {
    const s = mk();
    s.forEach((r, i) => { r.finishedAt = NOW; r.time = 175000 - i * 1000; });
    const before = render(ctxWith(s, { phase: "finished", resultsAt: NOW - 500, winner: "i0" }), me);
    expect(render(ctxWith(s, { phase: "finished", resultsAt: NOW - 500, winner: "i5" }), me)).toBe(before);
  });
});

// --- the layout contract -------------------------------------------------------------------------------
// The HUD used to be written against utility classes (absolute / fixed / inset-0) that this page does not
// define, so every panel fell into normal document flow: the position number ran a third of the screen
// down, the standings table collided with the map, and the how-to-play card's transform:translate(-50%,-50%)
// dragged it off the left edge. Each of those is a test now.

describe("the HUD layout", () => {
  const closed = () => render(ctxWith(mk(6)), { ...me, state: { ...me.state, helpOpen: false } });

  test("every class the HUD prints is one its own stylesheet defines", () => {
    const out = closed();
    const css = styleIn(out);
    for (const c of new Set(classesIn(out))) {
      if (["TH", "ST", "ND", "RD"].includes(c)) continue;
      expect(css, `class "${c}" has no rule in the HUD stylesheet`).toContain(`.${c}`);
    }
  });

  test("the panels sit in three bands and nothing is placed with a left/top offset", () => {
    const out = closed();
    for (const band of ['class="top"', 'class="centre"', 'class="bot"']) expect(out).toContain(band);
    // a style attribute may carry a declaration, but never one that places the box it is on
    expect(out).not.toMatch(/style="[^"]*(?:;|")\s*(?:left|top|right|bottom):/);
  });

  test("nothing is centred by a half-translate: that is what pushed the card off the left edge", () => {
    const out = closed();
    expect(out).not.toContain("translateX(-50%)");
    expect(out).not.toContain("translateY(-50%)");
  });

  test("the overlay is click-through, and only the buttons and the card take clicks", () => {
    const css = styleIn(closed());
    expect(css).toMatch(/#hud #rh\{[^}]*pointer-events:none/);
    expect(css).toMatch(/\.hb\{[^}]*pointer-events:auto/);
    expect(css).toMatch(/\.veil\{[^}]*pointer-events:auto/);
  });

  test("the how-to-play card is centred by a grid that can only ever fit the viewport, and scrolls", () => {
    const css = styleIn(render(ctxWith(mk()), me));
    expect(css).toMatch(/\.veil\{[^}]*place-items:center/);
    expect(css).toMatch(/\.card\{[^}]*max-width:min\(/);
    expect(css).toMatch(/\.card\{[^}]*max-height:100%/);
    expect(css).toMatch(/\.card\{[^}]*overflow:auto/);
  });

  test("every viewport gets the same HUD: the size comes from CSS, never from markup", () => {
    const s = mk(6);
    const at = (w, h) => render(ctxWith(s, {}, { w, h }), me).replace(/it \|small|stick/g, "");
    expect(at(1920, 1080)).toBe(at(1280, 720));
    expect(at(1024, 640)).toBe(at(1280, 720));
  });

  test("the stylesheet sizes the big numbers off the viewport rather than in pixels", () => {
    const css = styleIn(closed());
    expect(css).toMatch(/--fz-pos:clamp\([^)]*vmin[^)]*\)/);
    expect(css).toMatch(/--pad:clamp\([^)]*vmin[^)]*\)/);
    expect(css).toMatch(/@media \(max-width:620px\)/);
    expect(css).toMatch(/@media \(max-height:520px\)/);
  });
});

// --- what each panel says ------------------------------------------------------------------------------

describe("what the HUD tells you", () => {
  const shut = (state = {}) => ({ ...me, state: { ...me.state, helpOpen: false, ...state } });

  test("where you are: the position and the size of the field", () => {
    const s = mk(6);
    s[0].pos = 4;
    const out = render(ctxWith(s), shut());
    expect(out).toMatch(/id="p4" class="pos"[^>]*>4<span class="sfx">th<\/span><span class="of"> \/ 6<\/span>/);
  });

  test("which lap you are on, out of how many", () => {
    const out = render(ctxWith(mk()), shut());
    expect(out).toMatch(/id="l2" class="mid"[^>]*>2<span class="of"> \/ 3<\/span>/);
  });

  test("the standings are a table: a header, then one aligned row per racer with its colour", () => {
    const s = mk(6);
    const out = render(ctxWith(s), shut());
    expect(out).toContain('<span>P</span><span></span><span>RACER</span>');
    expect((out.match(/class="c" style="background:#d9483b"/g) ?? []).length).toBe(6);
    for (const r of s) expect(out).toContain(`<span class="n">${r.name}</span>`);
    expect(out).toContain('<div class="r me">');           // your own row is marked
  });

  test("the gap to the tank ahead, in seconds", () => {
    const s = mk(6);
    const out = render(ctxWith(s), shut());                 // you are P1 of 6: only one gap to show
    expect(out).toContain('class="gap dn"');
    expect(out).not.toContain('class="gap up"');
    expect(out).toMatch(/-[\d.]+s/);
  });

  test("an empty item slot says EMPTY; a carried item says what it is", () => {
    const empty = render(ctxWith(mk()), shut());
    expect(empty).toContain(">EMPTY</div>");
    const s = mk();
    const withItem = ctxWith(s);
    withItem.place.objects.i0.state.item = "mine";
    withItem.place.objects.i0.state.itemAt = NOW - 5000;
    const out = render(withItem, shut());
    expect(out).toContain(">MINE</div>");
    expect(out).toContain("<svg viewBox=\"0 0 32 32\"");
  });

  test("the clock and the best lap are always on screen, and read as empty before you have one", () => {
    const s = mk();
    s[0].bestLap = null;
    const out = render(ctxWith(s), shut());
    expect(out).toContain("LAP TIME");
    expect(out).toContain("BEST --.--");
    s[0].bestLap = 55210;
    expect(render(ctxWith(s), shut())).toContain("BEST 55.21");
  });

  test("the countdown shows a numeral every second of it, and GO at the end", () => {
    const s = mk();
    const at = (msBeforeGo) => render({ ...ctxWith(s, { phase: "countdown", goAt: NOW + msBeforeGo }), now: () => NOW }, shut());
    for (const [before, word] of [[4000, "READY"], [3200, "READY"], [3000, "3"], [2000, "2"], [1000, "1"], [400, "1"], [0, "GO!"]]) {
      expect(at(before), `${before} ms before GO`).toContain(`>${word}</div>`);
    }
  });

  test("being blinded says so, and the fog comes with it", () => {
    const s = mk();
    const blind = ctxWith(s);
    blind.place.objects.i0.state.blindUntil = NOW + 400;
    const out = render(blind, shut());
    expect(out).toContain("SMOKE · NO AIM");
    expect(out).toContain("radial-gradient");
  });

  test("the map draws the track, the gully, every tank and you", () => {
    const out = render(ctxWith(mk(6)), shut());
    const map = out.slice(out.indexOf("<svg viewBox="), out.indexOf("</svg>"));
    expect(map).toMatch(/viewBox="-18 -18 [\d.]+ [\d.]+"/);
    expect((map.match(/<polygon points="/g) ?? []).length).toBe(2);      // casing + surface
    expect((map.match(/<polyline/g) ?? []).length).toBe(2);               // the gully: casing + dashes
    expect(map).toContain("<line");                                      // the start line
    expect((map.match(/<circle/g) ?? []).length).toBe(7);                // five rivals, and you in two rings
  });
});
