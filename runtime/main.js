// main.js — boot the local runtime: load the world tree, build the scene, spawn the static placements,
// add the local player and the camera, then run the frame loop (input -> sim -> physics -> render -> HUD).

import { Runtime } from "./engine/world.js";
import { Renderer } from "./engine/renderer.js";
import { Input } from "./engine/input.js";
import { Audio } from "./engine/audio.js";
import { Hud } from "./engine/hud.js";
import { integrate } from "./builtins/physics.js";
import { stepTweens } from "./builtins/tween.js";
import { loadWorld, loadModule } from "./loader/tree.js";

const canvas = document.getElementById("view");
const overlay = document.getElementById("hud");
const bootMsg = document.getElementById("boot");

async function boot() {
  bootMsg.textContent = "loading the world tree…";
  const world = await loadWorld();

  const runtime = new Runtime(world);
  const renderer = new Renderer(runtime, canvas);
  runtime.renderer = renderer;
  const audio = new Audio();
  runtime.audio = audio;

  bootMsg.textContent = "generating terrain…";
  await runtime.initTerrain();
  renderer.buildTerrain();

  bootMsg.textContent = "placing scenery…";
  await placeStatics(runtime, renderer);

  // The local player: one player, no server, no lobby.
  runtime.place.players = [makeLocalPlayer()];
  const playerRef = world.config.player ?? "templates/player.js#player";
  await runtime.warmTemplate(playerRef);
  runtime.spawn({ template: playerRef, feetPosition: { x: 0, y: 2, z: 0 } });
  // The camera rig from world.config.yaml.
  const camRef = world.config.camera;
  let camObj = null;
  if (camRef) { await runtime.warmTemplate(camRef); camObj = runtime.spawn({ template: camRef, feetPosition: { x: 0, y: 6, z: 12 } }); }

  const input = new Input(canvas, world.config);
  const hud = new Hud(runtime, overlay, input);
  await hud.load();

  // The HUD's sendAction() and the touch buttons.
  window.sendAction = (a) => hud.handleAction(a);
  runtime.on("playSound", (p) => audio.play(p.clip, p));
  runtime.on("decal", () => {});        // scorch marks are cosmetic; accepted and ignored for now
  runtime.on("screenShake", () => {});
  runtime.on("screenFlash", () => {});
  runtime.on("cameraPunch", () => {});
  runtime.on("hitstop", () => {});
  runtime.on("haptic", () => {});
  runtime.on("fx", () => {});
  runtime.on("highlightSet", () => {});
  runtime.on("damageNumber", () => {});
  runtime.on("milestone", () => {});
  runtime.on("stat", () => {});
  runtime.on("flash", () => {});

  addEventListener("resize", () => renderer.resize());
  renderer.resize();
  await renderer.applyLook();

  // A single handle on the running game, for the browser console and for the screenshot harness the
  // critics drive: window.__tankRally.runtime.place.state.race is the referee's table.
  window.__tankRally = { runtime, renderer, input, hud, audio, world, camId: camObj };

  // Hand the controlled object to the renderer and audio each frame.
  let last = performance.now();
  function loop(now) {
    const dtMs = Math.min(50, now - last);
    last = now;
    const frame = input.frame();

    // deliver input to the behaviours
    runtime.deliverInput(frame);
    // attach the local player to the first controlled tank (the referee drives control)
    ensureControl(runtime);
    // the player's camera: the camera object is driven by the controlled tank's onControlBegin; here we
    // simply point the camera rig's target at the controlled tank each frame.
    const controlled = runtime.controlledObject();
    if (camObj) {
      const cam = runtime.objects.get(camObj);
      if (controlled) cam.target = controlled;
    }

    // step the world
    runtime.frame(dtMs / 1);
    integrate(runtime, dtMs / 1000);
    stepTweens(dtMs / 1000);

    // draw the new objects, then sync transforms
    for (const obj of runtime.objects.values()) if (!renderer.meshes.has(obj.id) && obj.id !== camObj) renderer.ensureMesh(obj);
    renderer.syncAll();
    if (camObj) {
      // run the camera behaviour (chase-camera.js) with a ctx whose self is the camera object
      runCamera(runtime, camObj, dtMs / 1000);
      renderer.updateCamera(runtime.objects.get(camObj));
    }
    audio.setListener({ x: renderer.camera.position.x, y: renderer.camera.position.y, z: renderer.camera.position.z });
    renderer.render();
    hud.frame();

    requestAnimationFrame(loop);
  }
  requestAnimationFrame(loop);
  bootMsg.style.display = "none";
}

function makeLocalPlayer() {
  return { id: "player-0", userId: "local", displayName: "Driver", isLocal: true, isGodMode: false, state: { helpOpen: true }, arrival: 0, pocket: null, selection: null, camera: null };
}

// The referee's sim assigns control (tank.js onControlBegin takes the camera). Ensure at least one
// object is marked controlled so the camera has a target: hook the player's tank once it exists.
function ensureControl(runtime) {
  const p = runtime.place.players[0];
  if (!p) return;
  const tankId = p.state.tankId;
  if (tankId && runtime.objects.has(tankId)) {
    const t = runtime.objects.get(tankId);
    if (!t.controller) t.controller = p.id;
  }
}

function runCamera(runtime, camObj, dt) {
  const obj = runtime.objects.get(camObj);
  if (!obj) return;
  // The camera object carries the chase-camera behaviour; call its update with self = the camera.
  const mods = runtime.hooksOf(obj);
  if (!mods) return;
  const ctx = runtime.makeCtx(obj);
  for (const m of mods) {
    if (typeof m.update === "function") { try { m.update(ctx, dt); } catch (e) { runtime.log("camera error", String(e)); } }
  }
}

// Spawn every static placement from the scene cells. A placement carrying `template:` is resolved by
// the runtime's spawn(); a plain one is spawned as authored.
async function placeStatics(runtime, renderer) {
  for (const p of runtime.world.placements) {
    const spec = { ...p, id: p.id };
    delete spec.cell;
    delete spec.__raw;
    runtime.spawn(spec);
  }
  // Let any template loads land, then build every mesh.
  await new Promise((r) => setTimeout(r, 0));
  for (const obj of runtime.objects.values()) await renderer.ensureMesh(obj);
}

boot().catch((e) => {
  console.error(e);
  const b = document.getElementById("boot");
  if (b) { b.style.display = "block"; b.textContent = "failed to start: " + (e?.message ?? e) + "\n\nSee the browser console for the full trace."; }
});
