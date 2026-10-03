// p23-pier.js — measure how far bridge-nesweep's pier colliders stand from the racing centreline, using
// the game's own track definition, and compare that with the referee's off-road threshold. This is the
// "check the collider, not just the picture" measurement: a pier face inside the referee's offTrackM is a
// wall a tank can hit while the referee still thinks it is on the road.
(async () => {
  const { nearestOnTrack } = await import("/scripts/lib/race-track.js");
  const g = window.__tankRally;
  const read = (id) => {
    const o = g.runtime.objects.get(id), three = g.renderer.meshes.get(id);
    if (!o || !three) return null;
    three.updateMatrixWorld(true);
    const E = three.matrixWorld.elements;
    const span = o.primitive.params.span ?? 34;
    const hs = span / 2, halfW = 1.3;           // bridge.js draws and collides a 2.6 m wide pier
    const ax = Math.hypot(E[0], E[2]) || 1;
    const ux = E[0] / ax, uz = E[2] / ax;      // the span axis, in world
    const piers = [-1, 1].map((s) => {
      const lx = s * hs;
      const cx = E[12] + lx * ux, cz = E[14] + lx * uz;
      const fx = cx - s * halfW * ux, fz = cz - s * halfW * uz;   // the face nearest the road
      return {
        pierCentre: [+cx.toFixed(1), +cz.toFixed(1)],
        innerFace: [+fx.toFixed(1), +fz.toFixed(1)],
        faceOffCentrelineM: +nearestOnTrack({ x: fx, z: fz }).d.toFixed(2),
      };
    });
    return { id, span, piers };
  };
  return {
    measured: ["bridge-nesweep", "bridge-west"].map(read),
    referee: { offTrackM: 20, humansOffMs: 4000 },
  };
})()