// p25-bots.mjs — the second acceptance number: does the gully appear in a bot's chosen line at least
// sometimes? Nothing is forced. The race runs itself and a watcher samples every tank's distance from the
// lane's centreline once a tenth of a second, so "did anyone take the shortcut" is counted, not asserted.
//
//   node tools/p25-bots.mjs --dir .shots/p25b
import { writeFileSync } from "node:fs";
import { resolve, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const argv = process.argv.slice(2);
const flag = (n, d) => { const i = argv.indexOf(n); return i >= 0 ? argv[i + 1] : d; };

const WATCH = `(() => {
  const g = window.__tankRally; if (!g) return "no game";
  const rt = g.runtime;
  if (window.__b) return "already";
  const GUL = [[165, -10], [158, 55], [130, 120]];
  const dist = (x, z) => {
    let best = 1e9;
    for (let i = 0; i < GUL.length - 1; i++) {
      const a = GUL[i], b = GUL[i + 1], vx = b[0] - a[0], vz = b[1] - a[1], L2 = vx * vx + vz * vz;
      let t = L2 ? ((x - a[0]) * vx + (z - a[1]) * vz) / L2 : 0;
      t = Math.max(0, Math.min(1, t));
      const d = Math.hypot(x - (a[0] + vx * t), z - (a[1] + vz * t));
      if (d < best) best = d;
    }
    return best;
  };
  const S = { inLane: {}, shots: {}, lastShot: 0, races: 0, firstRaceSeen: null };
  window.__b = S;
  const orig = rt.frame.bind(rt);
  let acc = 0;
  rt.frame = (dt) => {
    try {
      acc += dt;
      const r = rt.place.state?.race;
      if (r?.raceNo != null && r.raceNo !== S.firstRaceSeen) { S.firstRaceSeen = r.raceNo; S.races = r.raceNo; }
      if (acc >= 100) {
        acc = 0;
        for (const o of rt.objects.values()) {
          if (!(o.tags ?? []).includes("tank")) continue;
          const nm = rt.place.state?.race?.standings?.find((s) => s.id === o.id)?.name ?? o.id;
          if (o.state?.bot && dist(o.feetPosition.x, o.feetPosition.z) < 12) S.inLane[nm] = (S.inLane[nm] ?? 0) + 0.1;
          // every shell any bot puts into the world, and what it ended on
          if (o.state?.shotsFired != null) { const d = o.state.shotsFired - (S.shots[o.id] ?? 0); if (d > 0) S.shots[o.id] = o.state.shotsFired; }
        }
      }
    } catch (e) { rt.log("p25 bot watcher error", String(e)); }
    orig(dt);
  };
  S.read = () => {
    const tanks = [...rt.objects.values()].filter((o) => (o.tags ?? []).includes("tank"));
    const rows = tanks.map((o) => ({ id: o.id, bot: !!o.state?.bot,
      name: rt.place.state?.race?.standings?.find((s) => s.id === o.id)?.name ?? o.id,
      fired: o.state?.shotsFired ?? 0, landed: o.state?.hitsLanded ?? 0, taken: o.state?.hitsTaken ?? 0 }));
    const bots = rows.filter((r) => r.bot);
    return { race: rt.place.state?.race?.raceNo, phase: rt.place.state?.race?.phase,
      secondsInLane: S.inLane, racesSeen: S.races,
      botShots: bots.reduce((p, r) => p + r.fired, 0), botHits: bots.reduce((p, r) => p + r.landed, 0),
      rows };
  };
  return "bot watcher installed";
})()`;

const SECS = Number(flag("--secs", "170000"));
const plan = [
  { do: "wait", ms: 8000 },
  { do: "eval", js: WATCH },
  { do: "wait", ms: SECS },
  { do: "eval", js: `(() => window.__b.read())()` },
];

const out = resolve(ROOT, "tools/sessions/p25-bots.json");
writeFileSync(out, JSON.stringify(plan, null, 1), "utf8");
console.log(`wrote ${out}: ${plan.length} steps`);
