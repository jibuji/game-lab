// The tank's chase camera (the hull's onControlBegin hands it the layer): a low chase that sits back and up
// (camera.yml chase: dist, height) and aims at the road ahead of the hull (aheadM), so the tank sits low in
// frame and the road, gantry and the next corner read. Heading eases behind the hull; the mouse swings it
// and it recenters; fov widens with speed and turbo.
import CAM from "./lib/data/camera.yml";
const C = CAM.chase;
var wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
var MEM = {}; // working numbers stay on this machine: nothing here needs to be shared state
var M = (ctx) => (MEM[ctx.self.id] ??= {});
export function onInput(ctx, input) { var s = M(ctx), lx = input.axes.lookX ?? 0; if (lx) { s.lookOff = (s.lookOff ?? 0) - lx * C.lookSens; s.rest = 0; } }
export function update(ctx, dt) {
  var t = ctx.self.target, s = M(ctx), cs = ctx.self.state; if (!t) return;
  var goal = t.rotation.yaw * Math.PI / 180, h = s.heading ?? goal;
  s.heading = wrap(h + wrap(goal - h) * (1 - Math.exp(-C.headingRate * dt)));
  s.rest = (s.rest ?? C.rest) + dt;
  if (s.rest > C.rest) s.lookOff = (s.lookOff ?? 0) * Math.exp(-C.recenter * dt);
  s.yaw = wrap(s.heading + (s.lookOff ?? 0));
  if (cs.desiredDist !== C.dist) { cs.heightOffset = C.height; cs.desiredDist = C.dist; cs.lookOffsetY = C.aimY; }
  cs.yaw = s.yaw; // 2026-09-30 buji: shaky in turns. Was written only past 0.02 rad (1.1 deg), so the view turned in steps; the rig's yaw is written every frame now
  s.ghN = (s.ghN ?? 0) + 1;
  var spd = Math.abs(t.state?.speed ?? 0), boost = t.state?.turboOn ? C.turboFov : 0;
  var fg = C.fov0 + (C.fov1 - C.fov0) * Math.min(1, spd / C.fovTop) + boost;
  s.fovS = (s.fovS ?? C.fov0) + (fg - (s.fovS ?? C.fov0)) * (1 - Math.exp(-3 * dt));
  if (Math.abs((s.fovW ?? 0) - s.fovS) > 0.05) { s.fovW = s.fovS; ctx.self.fov = Math.round(s.fovS * 100) / 100; } // was whole degrees: a speed change zoomed in 1-degree jumps
  var f = t.feetPosition, bx = Math.sin(s.yaw), bz = Math.cos(s.yaw); // (bx, bz) points behind; -(bx, bz) ahead
  var ex = f.x + bx * C.dist, ez = f.z + bz * C.dist, ey = f.y + C.height;
  if (s.ghN % 3 === 1 || s.gh == null) { var gh = null; try { gh = ctx.place.terrain?.heightAt?.(ex, ez); } catch (e) {} s.gh = Number.isFinite(gh) ? gh : null; }
  if (s.gh != null) ey = Math.max(ey, s.gh + C.groundClear);
  ctx.self.feetPosition = { x: ex, y: ey, z: ez };
  ctx.self.rotation = { lookAt: { x: f.x - bx * C.aheadM, y: f.y + C.aimY, z: f.z - bz * C.aheadM }, include: ["yaw", "pitch"] };
}
