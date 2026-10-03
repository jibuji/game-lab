// p23-cam.js — a free camera for scouting: stop the chase camera writing the viewer's pose, then put the
// eye exactly where it is asked to be. For looking at a corner of the world from a chosen spot, not for
// playing: `window.__camOff = true` hands the view back to the chase camera.
((q) => {
  const g = window.__tankRally;
  if (!g) return "no game";
  const R = g.renderer, cam = R.camera;
  if (!R.__p23Patched) {
    R.__p23Patched = true;
    R.__p23Update = R.updateCamera.bind(R);
    R.updateCamera = () => {};
  }
  const place = () => {
    cam.position.set(q.from[0], q.from[1], q.from[2]);
    cam.lookAt(q.to[0], q.to[1], q.to[2]);
    cam.updateMatrixWorld(true);
  };
  window.__camOff = true;
  place();
  const loop = () => { if (window.__camOff) { place(); requestAnimationFrame(loop); } };
  requestAnimationFrame(loop);
  return { from: q.from, to: q.to };
})