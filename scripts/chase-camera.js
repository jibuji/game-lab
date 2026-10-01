// The tank's chase camera (templates/camera.js#camera). It sits back and up from the hull (camera.yml
// chase: dist, height) and aims at the road AHEAD of it (aheadM), so the hull sits low in frame and the
// road, the gantry and the next corner read. Everything about it is the player's window onto the race:
//
//   target    the hull the rig follows. main.js hands it the player's tank and re-hands it whenever the
//             referee rebuilds the grid; with no hull at all the rig HOLDS its pose instead of falling
//             back to spawn, so a results screen never drops the player into the scenery.
//   heading   eases behind the hull's own heading, so in a corner the view swings round after the nose
//             rather than snapping with it. The cursor leans it further, to see into a corner early.
//   aim       a point ahead of the hull sampled on the GROUND's height (ctx.groundY), so a crest lifts
//             the nose and a dip drops it — the road ahead is always the thing on screen.
//   clearance the eye stands above the ground under it, and the line from the eye to the aim point is
//             lifted until it clears every crest between them, which is what keeps a hillside on the far
//             side of the loop from swallowing the camera.
//   lens      widens with speed and again under turbo, so 30 m/s looks like 30 m/s.
import CAM from "./lib/data/camera.yml";
const C = CAM.chase;

var wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
// Working numbers stay on this machine, keyed by rig id: one rig, one bag of easing state.
var MEM = {};
var M = (ctx) => (MEM[ctx.self.id] ??= {});

// How high is the ground here? The place's own generator — the one the terrain mesh is built from too.
function ground(ctx, x, z) {
  var h = typeof ctx.groundY === "function" ? ctx.groundY(x, z) : ctx.place.terrain?.heightAt?.(x, z);
  return Number.isFinite(h) ? h : null;
}

export function onInput(ctx, input) {
  // Point left of the road and the camera looks left with you, which is how you see round a corner before
  // committing to it. No cursor (touch, or keyboard only) and the view centres itself again.
  var s = M(ctx), p = input?.pointer, lx = input?.axes?.lookX ?? 0;
  s.lookGoal = (p ? -(p.x ?? 0) * C.lookSwing : 0) + lx * C.lookSens;
}

export function update(ctx, dt) {
  var s = M(ctx), t = ctx.self.target;
  // No hull: the rig keeps the pose it last wrote. The race has not started yet, or it has just ended.
  if (!t) { s.for = null; return; }

  var goal = (t.rotation?.yaw ?? 0) * Math.PI / 180;
  // A different hull is a different view: take its heading from its own nose, not from where the last one
  // pointed, or the rig swings the long way round on the way back to the grid.
  if (s.for !== t.id) { s.for = t.id; s.heading = goal; s.from = s.at ? { ...s.at } : null; s.glide = 0; }
  // the view trails the hull: ease behind the heading, then behind the cursor's lean on top of that
  s.heading = wrap(s.heading + wrap(goal - s.heading) * (1 - Math.exp(-C.headingRate * dt)));
  var lg = s.lookGoal ?? 0;
  s.lookOff = (s.lookOff ?? 0) + (lg - (s.lookOff ?? 0)) * (1 - Math.exp(-C.lookRate * dt));
  var yaw = wrap(s.heading + s.lookOff);

  // (bx, bz) points behind the hull; -(bx, bz) is the way it is travelling
  var f = t.feetPosition, bx = Math.sin(yaw), bz = Math.cos(yaw);
  var ax = f.x - bx * C.aheadM, az = f.z - bz * C.aheadM;                    // the aim point, on the road ahead
  var ag = ground(ctx, ax, az);
  var ay = (ag == null ? f.y : ag) + C.aimY;

  var ex = f.x + bx * C.dist, ez = f.z + bz * C.dist, ey = f.y + C.height;  // where the eye wants to be
  var g = ground(ctx, ex, ez);
  if (g != null) {
    if (g + C.groundClear > ey) ey = g + C.groundClear;                     // never inside the ground below it
    for (var i = 1; i <= C.sightSteps; i++) {                               // nor behind a crest on the way
      var u = i / (C.sightSteps + 1);
      var sh = ground(ctx, ax + (ex - ax) * u, az + (ez - az) * u);
      if (sh == null) continue;
      var lift = sh + C.sightClear - (ay + (ey - ay) * u);
      if (lift > 0) ey += lift;                                             // eye rides up until the line clears
    }
  }

  // Being told to look somewhere else entirely — a results screen handing back to the next grid — is a
  // glide, not a cut. Driving tracks the hull exactly: the rig only eases once it has been moved further
  // than the race could carry it in a frame, so the normal view carries no lag at all.
  if (!s.from) s.from = { x: ex, y: ey, z: ez };
  else {
    if (s.glide <= 0 && Math.hypot(ex - s.from.x, ey - s.from.y, ez - s.from.z) > C.jumpM) s.glide = C.settle;
    if (s.glide > 0) {
      var k = Math.min(1, dt / C.settle);
      ex += (s.from.x - ex) * k; ey += (s.from.y - ey) * k; ez += (s.from.z - ez) * k;
      s.glide -= dt;
    }
  }
  s.from.x = ex; s.from.y = ey; s.from.z = ez;

  ctx.self.feetPosition = { x: ex, y: ey, z: ez };
  ctx.self.rotation = { lookAt: { x: ax, y: ay, z: az }, include: ["yaw", "pitch"] };
  s.at = { x: ex, y: ey, z: ez };

  // the lens: wider with speed, wider again under turbo
  var ts = t.state ?? {};
  var spd = Math.abs(ts.speed ?? 0), boost = ts.turboOn ? C.turboFov : 0;
  var want = C.fov0 + (C.fov1 - C.fov0) * Math.min(1, spd / C.fovTop) + boost;
  var fov = (s.fov ?? C.fov0) + (want - (s.fov ?? C.fov0)) * (1 - Math.exp(-C.fovRate * dt));
  s.fov = fov;
  // written in hundredths, so a change of speed is a smooth zoom rather than a chain of whole-degree jumps
  if (Math.abs((s.fovW ?? -1) - fov) > 0.04) { s.fovW = fov; ctx.self.fov = Math.round(fov * 100) / 100; }
  ctx.self.state.yaw = (yaw * 180) / Math.PI;
}