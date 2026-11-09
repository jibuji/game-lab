// main.js — boot the local runtime: load the world tree, build the scene, spawn the static placements,
// add the local player and the camera, then run the frame loop (input -> sim -> physics -> render -> HUD).

import { Runtime } from "./engine/world.js";
import { Renderer } from "./engine/renderer.js";
import { Input } from "./engine/input.js";
import { Audio } from "./engine/audio.js";
import { Hud } from "./engine/hud.js";
import { integrate } from "./builtins/physics.js";
import { wireStaticColliders } from "./builtins/colliders.js";
import { stepTweens } from "./builtins/tween.js";
import { loadWorld, loadModule } from "./loader/tree.js";
import { t, onLocaleChange } from "../scripts/i18n/index.js";

const canvas = document.getElementById("view");
const overlay = document.getElementById("hud");
const bootMsg = document.getElementById("boot");

// The content card at the end of index.html: zh copy ships in the HTML so a crawler
// that never runs script still reads it; this rewrites the nodes to the live locale
// and follows switches. Key literals live HERE, quoted, because tools/i18n-check.mjs
// counts references only in scripts/ui.js and runtime/main.js.
const SEO_TEXT = [
  ["seo-about", "seo.about"],
  ["seo-h1", "seo.h1"],
  ["seo-lead", "seo.lead"],
  ["seo-pitch", "seo.pitch"],
  ["seo-chip1", "seo.chip1"],
  ["seo-chip2", "seo.chip2"],
  ["seo-chip3", "seo.chip3"],
  ["seo-chip4", "seo.chip4"],
  ["seo-chip5", "seo.chip5"],
  ["seo-hub", "seo.hub"],
  ["seo-sib1", "seo.sib1"],
  ["seo-sib2", "seo.sib2"],
  ["seo-helph", "seo.helph"],
  ["seo-help1", "seo.help1"],
  ["seo-help2", "seo.help2"],
  ["seo-help3", "seo.help3"],
  ["seo-help4", "seo.help4"],
  ["seo-help5", "seo.help5"],
  ["seo-help6", "seo.help6"],
  ["seo-playh", "seo.playh"],
  ["seo-playb", "seo.playb"],
  ["seo-playb2", "seo.playb2"],
  ["seo-faqh", "seo.faqh"],
  ["seo-faq1q", "seo.faq1q"],
  ["seo-faq1a", "seo.faq1a"],
  ["seo-faq2q", "seo.faq2q"],
  ["seo-faq2a", "seo.faq2a"],
  ["seo-faq3q", "seo.faq3q"],
  ["seo-faq3a", "seo.faq3a"],
];

function applySeoCard() {
  for (const [id, key] of SEO_TEXT) {
    const el = document.getElementById(id);
    if (el) el.textContent = t(key);
  }
  // the section's aria-label is part of the copy too — swap it with the rest
  document.querySelector(".crawl-card")?.setAttribute("aria-label", t("seo.about"));
}

applySeoCard();
onLocaleChange(applySeoCard);

// The About button (next to the game-lab chip) opens the card as a fullscreen
// scroll layer; Escape closes it. The Escape listener runs in capture and stops
// propagation while the overlay is open, so the HUD's own Escape handler (quit)
// never fires behind it; closed, it intercepts nothing.
const aboutButton = document.getElementById("seo-about");
const seoCard = document.querySelector(".crawl-card");
if (aboutButton && seoCard) {
  const closeSeoCard = () => { seoCard.classList.remove("open"); aboutButton.focus(); };
  aboutButton.addEventListener("click", () => {
    if (seoCard.classList.contains("open")) { closeSeoCard(); return; }
    seoCard.classList.add("open");
    if (!seoCard.hasAttribute("tabindex")) seoCard.tabIndex = -1;
    seoCard.focus();
  });
  addEventListener("keydown", (e) => {
    if (e.key === "Escape" && seoCard.classList.contains("open")) {
      e.stopPropagation();
      closeSeoCard();
    }
  }, true);
}

async function boot() {
  bootMsg.textContent = t("boot.loading");
  const world = await loadWorld();

  const runtime = new Runtime(world);
  const renderer = new Renderer(runtime, canvas);
  runtime.renderer = renderer;
  const audio = new Audio(runtime);
  runtime.audio = audio;
  // A browser will not let a page make a sound until the player touches it, so the engine stays dark
  // (and silent, and quiet in the console) until the first real key or click wakes it.
  if (!audio.unlocked) {
    const wake = () => audio.unlock();
    addEventListener("pointerdown", wake, { once: true, capture: true });
    addEventListener("keydown", wake, { once: true, capture: true });
    addEventListener("touchstart", wake, { once: true, capture: true });
  }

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
  // The camera's own feedback: a hull that lands hard or takes a shell knocks the view, and a cannon
  // going off punches it. The game emits these and they used to land on a no-op. They reach the local
  // camera unless they are addressed to another player; a blast nearby is on this screen — nobody else is.
  const localId = runtime.place.players[0]?.id;
  const forMe = (opts) => {
    const a = opts?.audience;
    if (a == null || a === "all") return true;
    return a.player ? a.player === localId : true;
  };
  runtime.on("screenShake", (p, o) => { if (forMe(o)) renderer.addShake(p?.intensity, p?.duration); });
  runtime.on("cameraPunch", (p, o) => { if (forMe(o)) renderer.addPunch(p?.direction, p?.intensity); });
  runtime.on("screenFlash", () => {});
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
  // The WebGPURenderer brings its backend up asynchronously; render() before that lands only warns
  // and defers to renderAsync. One await here and the loop below never races it.
  await renderer.ready;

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
    // The player's camera: point the rig at the hull THIS player drives, resolved every frame so it
    // re-acquires across a results -> next-grid rebuild and lets go only when the hull is really gone.
    if (camObj) { const cam = runtime.objects.get(camObj); if (cam) cam.target = playerTank(runtime); }

    // step the world
    runtime.frame(dtMs / 1);
    integrate(runtime, dtMs / 1000);
    stepTweens(dtMs / 1000);

    // draw the new objects, then sync transforms
    for (const obj of runtime.objects.values()) if (!renderer.meshes.has(obj.id) && obj.id !== camObj) renderer.ensureMesh(obj);
    renderer.syncAll();
    if (camObj) {
      // run the camera behaviour (chase-camera.js) with a ctx whose self is the camera object, then let
      // the renderer take the pose and the lens from it — the same object the click-to-aim ray is built on
      runCamera(runtime, camObj, dtMs / 1000);
      renderer.updateCamera(runtime.objects.get(camObj), dtMs / 1000);
    }
    audio.setListener({ x: renderer.camera.position.x, y: renderer.camera.position.y, z: renderer.camera.position.z }, renderer.camera);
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

// The hull the camera follows. The referee's roster row carrying this player's id is the answer, because
// it survives a grid rebuild that mints a new tank; the player's own tankId covers the moment before the
// roster exists, and whoever holds control is the last resort. Null means there is genuinely no hull to
// follow, which is the rig's signal to hold its last pose rather than snap back to its spawn point.
function playerTank(runtime) {
  const p = runtime.place.players[0];
  if (!p) return null;
  const row = (runtime.place.state.roster ?? []).find((r) => r.pid === p.id);
  const id = row?.id ?? p.state.tankId;
  if (id) { const o = runtime.objects.get(id); if (o && !o.dead) return o; }
  const c = runtime.controlledObject();
  return c && !c.dead ? c : null;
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
  // Let every template definition land, then build the meshes from whole objects. Building before the
  // definitions arrive hands the renderer a queue of empty groups, which ensureMesh then refuses to
  // revisit — the whole world ends up invisible.
  await runtime.settle();
  // Wall-like scenery (issue #31) takes its solid colliders here. Objects are whole and their feet
  // resolved, and the mesh builds below need nothing from this. A collider that fails to build logs
  // and leaves that object pass-through, the same way a mesh build failure leaves it invisible.
  await wireStaticColliders(runtime);
  for (const obj of runtime.objects.values()) await renderer.ensureMesh(obj);
}

boot().catch((e) => {
  console.error(e);
  const b = document.getElementById("boot");
  if (b) { b.style.display = "block"; b.textContent = t("boot.failed", { msg: (e?.message ?? e) }); }
});
