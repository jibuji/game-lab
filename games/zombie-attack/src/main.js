import * as THREE from "three";
import { PLANTS, GRID, WAVE } from "./config.js";
import { bus, EV } from "./core/bus.js";
import { Loop } from "./core/loop.js";
import { createRenderer } from "./render/renderer.js";
import { createScene, createBackdropGround } from "./render/scene.js";
import { CameraRig } from "./render/camera.js";
import { Lawn } from "./render/lawn.js";
import { Fx } from "./render/fx.js";
import { Game } from "./game/game.js";
import { PlantSystem } from "./game/plants.js";
import { ZombieSystem } from "./game/zombies.js";
import { ProjectileSystem } from "./game/projectiles.js";
import { SunSystem } from "./game/sun.js";
import { LawnmowerSystem } from "./game/lawnmowers.js";
import { WaveDirector } from "./game/director.js";
import { InputSystem } from "./game/input.js";
import { audio } from "./audio/audio.js";
import { Hud } from "./ui/hud.js";
import { installDebugApi } from "./debug.js";
// i18n resolves a locale at ITS module load (so importing it anywhere settles
// the language), and again here before anything renders. Both happen above the
// `new Hud(...)` further down, which is the part that actually matters: the HUD
// shell is written with innerHTML, so if the locale were resolved after it ran
// the first paint would be English and then visibly jump.
import { detectLocale, getLocale, initLocale, setLocale } from "./i18n/index.js";
import { mountCrawlShell } from "./ui/crawl.js";

const canvas = document.getElementById("stage");
const hudRoot = document.getElementById("hud");

// `?lang=zh` forces a locale for the scenario harness and for eyeballing one
// language without touching the stored preference.
const forced = new URLSearchParams(location.search).get("lang");
initLocale(forced || undefined);
mountCrawlShell();

// Exposed so the harness can assert the ACTIVE locale, exercise the detection
// RULE over synthetic tag lists (a headless Chrome always reports en-US, so the
// rule is otherwise untestable), and force a switch without going through the
// DOM — the same reason window.ZOO exists.
window.ZOO_I18N = { getLocale, setLocale, initLocale, detectLocale };

const renderer = createRenderer(canvas);
const { scene, lights } = createScene();
const cameraRig = new CameraRig();
scene.add(createBackdropGround());

const game = new Game({ scene, camera: cameraRig.camera, renderer, audio });
// The rig, not just the THREE camera: Fx and the debug API need addShake(),
// setViewport() and the fit state, none of which live on the camera itself.
game.cameraRig = cameraRig;
const fx = new Fx(game, { camera: cameraRig.camera });
game.fx = fx;

const hud = new Hud(hudRoot, game);
game.hud = hud;

const input = new InputSystem(game, { canvas, camera: cameraRig.camera, hud });
game.input = input;

const lawn = new Lawn(game);
scene.add(lawn.group);
game.lawn = lawn;

game.register("plants", new PlantSystem(game));
game.register("zombies", new ZombieSystem(game));
game.register("projectiles", new ProjectileSystem(game));
game.register("sunField", new SunSystem(game));
game.register("lawnmowers", new LawnmowerSystem(game));
// 12 waves, not 20. The director's authored curve is 12 long; running more just
// extrapolates nonsense and pads the level with dead air. Fewer, bigger waves is
// the honest fix — a longer tail defers work rather than removing it.
// WAVE.counts is the authored wave table — take its LENGTH, not the array
// itself. Passing the array makes every total-waves comparison NaN, which
// silently disables the progress bar, the final wave and the win condition.
game.register("director", new WaveDirector(game, { totalWaves: WAVE.counts.length }));

// Keep the lawn's pointer highlight in sync with the hovered cell.
bus.on(EV.SEED_SELECTED, () => hud.update());
// The loss condition is lane-scoped and lives in LawnmowerSystem: a zombie that
// escapes spends ITS lane's mower, and the game is only lost when that lane's
// mower was already gone. ZombieSystem already calls lawnmowers.trigger(row).

/* ------------------------------------------------------------------ */
/* audio wiring                                                        */
/* ------------------------------------------------------------------ */
// Sound is the layer that turns correct behaviour into felt behaviour, so the
// events worth listening to are wired here rather than inside the systems.

bus.on(EV.GAME_START, () => audio.startMusic("lawn"));
bus.on(EV.GAME_RESTART, () => audio.startMusic("lawn"));
bus.on(EV.WAVE_HUGE, () => audio.startMusic("huge"));
// The HUD already plays the wave-start cue for every ordinary wave, from its own
// WAVE_START handler. Firing it here too played it twice on every single wave.
bus.on(EV.WAVE_HUGE, () => audio.play("hugeWave"));
bus.on(EV.GAME_WIN, () => audio.startMusic("win"));
bus.on(EV.GAME_OVER, () => audio.stopMusic());

// A zombie arriving is the single most important thing to notice, so it gets a
// voice — throttled inside the engine so a wave of twelve is not twelve groans.
bus.on(EV.ZOMBIE_SPAWNED, () => audio.play("groan"));
// Something is being eaten.
bus.on(EV.PLANT_DAMAGED, () => audio.play("gulp"));
bus.on(EV.MOWER_TRIGGERED, () => audio.play("mowerStart"));
bus.on(EV.SEED_SELECTED, () => audio.play("click"));
// An illegal placement is a mistake; the player should hear it immediately.
bus.on(EV.MESSAGE, () => audio.play("deny"));
// Sun pickup is emitted as an event rather than played at the call site, so the
// sound happens once no matter which system produced the token.
bus.on(EV.SUN_COLLECTED, () => audio.play("sun"));

const loop = new Loop({
  update: (dt) => {
    game.update(dt);
  },
  render: () => {
    cameraRig.update(loop.step);
    input.update();
    // Only paint a cell mark while the player is actually holding something.
    // Keying it off `hovered` alone left the highlight stuck on the board after a
    // cancel, so it looked like a placement was pending when none was.
    const holding = !!(input.selected || input.shovelActive || input.drag?.active);
    if (input.hovered && holding && game.phase === "playing") {
      const { col, row } = input.hovered;
      const ok = input.shovelActive
        ? !!game.plants.plantAt(col, row)
        : input.selected
          ? game.plants.canPlant(col, row, input.selected).ok
          : true;
      lawn.showHighlight(col, row, ok);
    } else {
      lawn.showHighlight(null, null);
    }
    hud.update();
    renderer.render(scene, cameraRig.camera);
  },
});

function resize() {
  const w = window.innerWidth;
  const h = window.innerHeight;
  renderer.setSize(w, h, false);
  cameraRig.setViewport(w, h);
}
window.addEventListener("resize", resize);
resize();

// Any first interaction unlocks WebAudio.
for (const ev of ["pointerdown", "keydown"]) {
  window.addEventListener(ev, () => audio.resume(), { once: true });
}

loop.start();
// The HUD pauses the simulation through game.loop. It must not reach through
// window.ZOO to do it — gameplay code depending on the debug API is backwards,
// and it breaks the moment the debug handle is not installed.
game.loop = loop;
game.begin();
hud.showTitle?.();

installDebugApi({ game, loop, cameraRig, scene, renderer, input, hud, audio, lawn, fx, canvas });

window.__READY__ = true;
