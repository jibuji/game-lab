// The ? box rows: one manager lays a row of boxes across the road at every track.yml itemRows entry (and
// follows the file when it changes), hands an item to a tank that drives through one (lib/items.js
// pickItem, weighted by race position), hides the box and brings it back after items.yml respawn.
// A new race sweeps the road of mines, oil and shells.
import TRACK from "./lib/data/track.yml";
import I from "./lib/data/items.yml";
import { pickItem, SFX, FX } from "./lib/items.js";
import { animate } from "builtin/tween";

export const updateSchedule = { every: I.boxes.checkEvery };
const PTS = TRACK.points.map(([x, z]) => ({ x, z }));
const mem = { laid: false, last: {}, raceNo: undefined };
function groundY(ctx, x, z) { let h = null; try { h = ctx.place.terrain?.heightAt?.(x, z); } catch {} return Number.isFinite(h) ? h : TRACK.groundY ?? 0; }

function layout(ctx) {
  const out = [];
  (TRACK.itemRows ?? []).forEach((r, row) => {
    const a = PTS[r.seg % PTS.length], b = PTS[(r.seg + 1) % PTS.length];
    const dx = b.x - a.x, dz = b.z - a.z, L = Math.hypot(dx, dz) || 1, tx = dx / L, tz = dz / L;
    const cx = a.x + dx * r.t, cz = a.z + dz * r.t, rx = -tz, rz = tx;
    I.boxes.offsets.forEach((o, i) => {
      const x = cx + rx * o, z = cz + rz * o;
      out.push({ id: `item-box-${row}-${i}`, row, i, x, z, y: groundY(ctx, x, z) + I.boxes.lift, yaw: (Math.atan2(-tx, -tz) * 180) / Math.PI });
    });
  });
  return out;
}
function lay(ctx) {
  const want = layout(ctx), ids = new Set(want.map((w) => w.id));
  for (const w of want) {
    const o = ctx.getObject(w.id);
    if (!o) ctx.spawn(w.id, { template: "templates/item-box.js#itemBox", feetPosition: { x: w.x, y: w.y, z: w.z }, rotation: { yaw: w.yaw }, state: { row: w.row, i: w.i, readyAt: 0 } });
    else { const f = o.feetPosition; if (Math.hypot(f.x - w.x, f.z - w.z) > 0.5) o.feetPosition = { x: w.x, y: w.y, z: w.z }; }
  }
  for (const q of ctx.query({ tags: ["item-box"], radius: 3000 })) if (!ids.has(q.id)) ctx.destroy(q.id);
  mem.boxes = want;
}
function segDist(p, a, b) {
  const dx = b.x - a.x, dz = b.z - a.z, L2 = dx * dx + dz * dz;
  const t = L2 > 0 ? Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.z - a.z) * dz) / L2)) : 0;
  return Math.hypot(p.x - (a.x + dx * t), p.z - (a.z + dz * t));
}
function sweep(ctx) {
  for (const t of ["item-hazard", "item-shell"]) for (const q of ctx.query({ tags: [t], radius: 3000 })) ctx.destroy(q.id);
  for (const w of mem.boxes ?? []) { const o = ctx.getObject(w.id); if (o && !o.visible) { o.visible = true; o.state.readyAt = 0; } }
}

export function update(ctx) {
  if (!mem.laid) { mem.laid = true; lay(ctx); }
  const now = ctx.now();
  const raceNo = ctx.place.state.race?.raceNo;
  if (mem.raceNo !== undefined && raceNo !== mem.raceNo) sweep(ctx);
  mem.raceNo = raceNo;
  const tanks = ctx.query({ tags: ["tank"], radius: 3000 });
  const R = I.boxes.pickRadius;
  for (const w of mem.boxes) {
    const o = ctx.getObject(w.id); if (!o) continue;
    if (!o.visible) {
      if (now >= (o.state.readyAt ?? 0)) { o.visible = true; animate(ctx, o, { scale: [0.2, 1.15, 1] }, { duration: 0.35, easing: "easeOutCubic" }); }
      continue;
    }
    for (const t of tanks) {
      const p = t.feetPosition, l = mem.last[t.id] ?? p;
      if (Math.abs(p.x - w.x) > 40 || Math.abs(p.z - w.z) > 40) continue;
      if (segDist(w, l, p) > R) continue;
      if (t.state?.frozen) continue;
      o.visible = false; o.state.readyAt = now + I.boxes.respawn * 1000;
      const pos = { x: w.x, y: w.y + 0.75, z: w.z };
      ctx.emit("fx", { position: pos, script: FX.pickup });
      ctx.emit("playSound", { clip: SFX.pickup, position: pos, volume: 0.75, maxDistance: 60, pitch: 0.95 + ctx.random() * 0.1 });
      if (t.state.item) { const h = ctx.getObject(t.id); if (h) h.state.fullAt = now; } // one item at a time: the HUD says use it
      else {
        const h = ctx.getObject(t.id);
        if (h) { h.state.item = pickItem(ctx, t.id); h.state.itemAt = now + I.boxes.rollMs; if (h.controller) ctx.emit("haptic", { kind: "light" }, { audience: { player: h.controller } }); }
      }
      break;
    }
  }
  for (const t of tanks) mem.last[t.id] = { x: t.feetPosition.x, z: t.feetPosition.z };
}
