// P19's driver: a line-following autopilot for the screenshot runs only.
//
// It presses the same keys a player presses — W, A, D and R — through the real input path, and reads only
// the tank's own pose and the referee row it is already on. It never writes the race table: the finish it
// drives to is a real one. Held throttle alone does not get three laps round the circuit (the tank ends up
// in a hedge), so the session scripts start this and let it drive while the photographs are taken.
//
// Why a module and not a blob of eval text: a page reload (another agent saving a file, or another agent's
// screenshots landing in the watched tree) wipes the page's globals, and a run has to be able to re-arm
// itself with one short line. Importing this re-installs it; `start()` is idempotent.
const PTS = [
  [0, 40], [0, -60], [20, -130], [80, -165], [150, -145], [185, -80], [165, -10], [115, 20],
  [90, 70], [130, 120], [110, 185], [40, 205], [-30, 175], [-55, 110], [-25, 70],
];
const NEXT = [1, 3, 5, 7, 9, 11, 13];   // TRACK.checkpoints, the points the referee requires, in order

export function start() {
  if (window.__ap) return "already";
  const r = window.__tankRally.runtime;
  const keys = new Set();
  const down = (k) => window.dispatchEvent(new KeyboardEvent("keydown", { key: k, bubbles: true }));
  const up = (k) => window.dispatchEvent(new KeyboardEvent("keyup", { key: k, bubbles: true }));
  const set = (k, on) => {
    if (on && !keys.has(k)) { keys.add(k); down(k); }
    else if (!on && keys.has(k)) { keys.delete(k); up(k); }
  };
  let ci = 0, last = -1, still = 0;
  const step = () => {
    const race = r.place.state.race;
    const tank = r.objects.get(r.place.players[0].state.tankId);
    if (!tank || !race || race.phase === "waiting") return;
    const row = race.standings.find((s) => s.id === tank.id) ?? {};
    const p = tank.feetPosition, yaw = (tank.rotation?.yaw ?? 0) * Math.PI / 180;
    let aim = PTS[NEXT[ci % NEXT.length]];
    if (Math.hypot(aim[0] - p.x, aim[1] - p.z) < 30) { ci++; aim = PTS[NEXT[ci % NEXT.length]]; }
    const dx = aim[0] - p.x, dz = aim[1] - p.z, d = Math.hypot(dx, dz) || 1;
    const fx = -Math.sin(yaw), fz = -Math.cos(yaw);
    const cross = fx * (dz / d) - fz * (dx / d);     // > 0: the point is off to the right
    const dot = fx * (dx / d) + fz * (dz / d);
    const prog = row.prog ?? 0;
    if (prog > last + 2) { last = prog; still = 0; }
    else if (++still > 70) { still = 0; down("r"); setTimeout(() => up("r"), 60); }   // beached: R
    set("w", dot > -0.35);
    set("shift", dot > 0.92);        // straight and pointing at the next point: turbo, to get there sooner
    set("d", cross > 0.05);
    set("a", cross < -0.05);
  };
  const iv = setInterval(step, 50);
  window.addEventListener("beforeunload", () => clearInterval(iv));
  window.__ap = { stop: () => { clearInterval(iv); for (const k of [...keys]) up(k); }, ci: () => ci };
  return "started";
}

// Close the how-to-play card the way the harness does — a page reload re-opens it, and a card over the
// results sheet would be a photograph of nothing.
function closed() {
  const r = window.__tankRally.runtime;
  for (const o of r.objects.values()) if ((o.tags ?? []).includes("player")) o.state.helpOpen = false;
}

// What the run needs to know: is the game still the one we started, and is the results sheet up?
export function status() {
  closed();
  const r = window.__tankRally.runtime;
  const race = r.place.state.race;
  const sheet = document.querySelector("#rh .sheet");
  const mine = race?.standings?.find((s) => s.id === r.place.players[0]?.state?.tankId);
  const box = sheet ? sheet.getBoundingClientRect() : null;
  return {
    clock: Math.round(r.clock), raceNo: race?.raceNo ?? null, phase: race?.phase ?? null,
    driving: !!window.__ap, lap: mine?.lap ?? null, pos: mine?.pos ?? null,
    done: mine?.finishedAt != null, finished: (race?.standings ?? []).filter((s) => s.finishedAt != null).length,
    of: (race?.standings ?? []).length,
    sheet: !!sheet,
    box: box ? [Math.round(box.left), Math.round(box.top), Math.round(box.right), Math.round(box.bottom)] : null,
    scrolls: sheet ? sheet.scrollHeight > sheet.clientHeight + 1 : null,
    rows: sheet ? sheet.querySelectorAll("tbody tr").length : 0,
    names: sheet ? [...sheet.querySelectorAll(".who span:first-of-type")].map((e) => e.textContent) : [],
    head: sheet?.querySelector(".sub")?.textContent ?? null,
    cd: sheet?.querySelector(".cd")?.textContent ?? null,
    nextIn: race?.nextAt ? Math.round((race.nextAt - r.clock) / 1000) : null,
  };
}