// p26-list.mjs — list every Red Rock Gully row (countryside types 6..10) in the scene cells, with the
// world position of each item's feet, so the dressing can be re-laid from the lane's own half-width.
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";

const DIR = new URL("../places/main/cells/", import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, "$1");
const NAME = { 6: "strata cliff", 7: "scree", 8: "wreck", 9: "drum dump", 10: "ARCH" };
const P = [[165, -10], [158, 55], [130, 120]];

function offOf(wx, wz) {
  let best = { d: 1e9, off: 0, s: 0 }, acc = 0;
  for (let i = 0; i < P.length - 1; i++) {
    const [ax, az] = P[i], [bx, bz] = P[i + 1];
    const vx = bx - ax, vz = bz - az, L = Math.hypot(vx, vz);
    let u = ((wx - ax) * vx + (wz - az) * vz) / (L * L);
    u = Math.max(0, Math.min(1, u));
    const px = ax + vx * u, pz = az + vz * u;
    const d = Math.hypot(wx - px, wz - pz);
    if (d < best.d) best = { d: +d.toFixed(2), off: +(((wx - px) * (-vz) + (wz - pz) * vx) / L).toFixed(2), s: +(acc + L * u).toFixed(1) };
    acc += L;
  }
  return best;
}

for (const f of readdirSync(DIR).filter((n) => n.endsWith(".scene")).sort()) {
  const txt = readFileSync(join(DIR, f), "utf8");
  const re = /ox:\s*(-?[\d.]+),\s*oz:\s*(-?[\d.]+),\s*items:\s*\[/g;
  let m;
  while ((m = re.exec(txt))) {
    const ox = +m[1], oz = +m[2];
    let i = m.index + m[0].length - 1, depth = 0, j = i;
    for (; j < txt.length; j++) {
      if (txt[j] === "[") depth++;
      else if (txt[j] === "]") { depth--; if (!depth) { j++; break; } }
    }
    if (!/countryside\.js/.test(txt.slice(j, j + 80))) continue;
    const arr = JSON.parse(txt.slice(i, j));
    const rows = arr.filter((r) => r[0] >= 6 && r[0] <= 10);
    if (!rows.length) continue;
    console.log(`\n${f}  cell origin (${ox}, ${oz})  ${rows.length} gully rows of ${arr.length}`);
    for (const [t, x, y, z, yaw, s, v] of rows) {
      const wx = ox + x, wz = oz + z, b = offOf(wx, wz);
      console.log(
        `  [${String(t).padStart(2)}] ${NAME[t].padEnd(12)} local (${x}, ${z})  world (${wx.toFixed(2)}, ${wz.toFixed(2)})  ` +
        `off ${String(b.off).padStart(7)}  dist ${String(b.d).padStart(6)}  along ${String(b.s).padStart(6)}  yaw ${String(yaw).padStart(5)}  s ${s}  y ${y}  v ${v}`);
    }
  }
}
