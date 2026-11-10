import * as THREE from "three";
import { PLANTS, ZOMBIES, GRID } from "./config.js";
import { bus, EV } from "./core/bus.js";
import { getLocale, missingKeys, setLocale } from "./i18n/index.js";

/**
 * Debug / critic API.
 *
 * Exposed as `window.ZOO`. This is how the automated critic *plays* the game
 * and reads its true state: it can drive the simulation deterministically,
 * inspect what is really on the lawn, and jump to any moment in the level.
 *
 * It is intentionally part of the shipped game — a harness that needs the
 * builder to cooperate is a harness that can be lied to.
 */
export function installDebugApi(ctx) {
  const { game, loop, cameraRig, scene, renderer, input, canvas, hud, audio, lawn, fx } = ctx;
  const screenLayer = document.querySelector(".screen-layer");

  const raycaster = new THREE.Raycaster();
  const plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);

  /** Project a client-space point onto the lawn, returning grid + world coords. */
  function pick(clientX, clientY) {
    const rect = canvas.getBoundingClientRect();
    const ndc = new THREE.Vector2(
      ((clientX - rect.left) / rect.width) * 2 - 1,
      -((clientY - rect.top) / rect.height) * 2 + 1,
    );
    raycaster.setFromCamera(ndc, cameraRig.camera);
    const hit = new THREE.Vector3();
    if (!raycaster.ray.intersectPlane(plane, hit)) return null;
    return { world: hit, cell: game.grid.worldToCell(hit.x, hit.z) };
  }

  /** Screen position of the centre of a grid cell. Used to aim synthetic clicks. */
  function cellToScreen(col, row) {
    const v = game.grid.cellCenter(col, row).clone();
    v.y = 0;
    v.project(cameraRig.camera);
    const rect = canvas.getBoundingClientRect();
    return {
      x: rect.left + ((v.x + 1) / 2) * rect.width,
      y: rect.top + ((-v.y + 1) / 2) * rect.height,
    };
  }

  /** Screen position of any world point. */
  function worldToScreen(x, y, z) {
    const v = new THREE.Vector3(x, y, z).project(cameraRig.camera);
    const rect = canvas.getBoundingClientRect();
    return {
      x: rect.left + ((v.x + 1) / 2) * rect.width,
      y: rect.top + ((-v.y + 1) / 2) * rect.height,
    };
  }

  const api = {
    version: 1,
    game,
    loop,
    renderer,
    scene,
    cameraRig,
    audio,
    input,
    hud,
    lawn,
    fx,

    ready: () => window.__READY__ === true,

    /** Self-documenting API list, so a tester never has to guess. */
    help() {
      return {
        inspect: ["state()", "catalog()", "threatByLane()", "eventLog"],
        aim: ["cellToScreen(col,row)", "worldToScreen(x,y,z)", "pick(clientX,clientY)"],
        simulate: ["advance(seconds)", "setSpeed(n)", "pause()", "resume()", "restart(seed)"],
        act: [
          "select(plantId)", "plant(id,col,row)", "remove(col,row)", "shovel(bool)",
          "addSun(n)", "collectAllSun()", "spawn(zombieType,row)", "startWave()",
        ],
        plantTypes: Object.keys(PLANTS),
        zombieTypes: Object.keys(ZOMBIES),
      };
    },

    /**
     * The one-glance read a PvZ player actually performs: for each lane, how
     * close the nearest zombie is to the house and what it is.
     */
    threatByLane() {
      const rows = GRID.ROWS;
      const out = [];
      for (let row = 0; row < rows; row++) {
        const lane = game.zombies.zombies.filter((z) => z.row === row && !z.dead);
        lane.sort((a, b) => a.x - b.x);
        const lead = lane[0] ?? null;
        const plantsInLane = [...game.plants.all()].filter((p) => p.row === row);
        const blockers = plantsInLane
          .filter((p) => lead && p.col <= Math.floor(lead.x / game.grid.cellW))
          .map((p) => ({ type: p.type, col: p.col, hp: Math.round(p.hp) }));
        out.push({
          row,
          zombies: lane.length,
          lead: lead ? { type: lead.type, x: +lead.x.toFixed(2), hp: Math.round(lead.hp) } : null,
          cellsToHouse: lead ? +Math.max(0, lead.x - game.grid.loseX).toFixed(2) : null,
          blockers,
        });
      }
      return out;
    },

    /** Full, honest state of the simulation. */
    state() {
      const plants = [];
      for (const p of game.plants.all()) {
        plants.push({
          type: p.type,
          col: p.col,
          row: p.row,
          hp: Math.round(p.hp),
          maxHp: p.maxHp,
          age: +p.age.toFixed(1),
        });
      }
      const zombies = game.zombies.zombies.map((z) => ({
        type: z.type,
        row: z.row,
        x: +z.x.toFixed(2),
        z: +z.z.toFixed(2),
        hp: Math.round(z.hp),
        armor: Math.round(z.armorHp),
        slow: z.slowTimer > 0,
        eating: !!z.eating,
      }));
      return {
        phase: game.phase,
        elapsed: +game.elapsed.toFixed(2),
        simTime: +loop.elapsed.toFixed(2),
        sun: game.sun,
        score: game.score,
        wave: game.waveIndex,
        waveState: game.director.state,
        progress: +game.director.progress.toFixed(3),
        zombies,
        plants,
        projectiles: game.projectiles.projectiles.length,
        sunsOnGround: game.sunField.suns.filter((s) => !s.collected).length,
        mowers: game.lawnmowers.mowers.map((m) => ({ row: m.row, alive: m.alive, running: m.running })),
        fps: Math.round(loop.fps),
        drawCalls: renderer.info.render.calls,
        triangles: renderer.info.render.triangles,
      };
    },

    /** Screen coordinates for a grid cell — the aiming helper for a bot. */
    cellToScreen,
    worldToScreen,
    pick,

    /** Full list of plants/zombies available, straight from config. */
    catalog() {
      return {
        // `name` here is the CANONICAL English id, deliberately not localised:
        // this is the debug API and a stable string is worth more than a
        // translated one. The UI resolves names through tPlant/tZombie.
        plants: Object.values(PLANTS).map((p) => ({ id: p.id, name: p.name, cost: p.cost, recharge: p.recharge })),
        zombies: Object.values(ZOMBIES).map((z) => ({ id: z.id, name: z.name, hp: z.hp + (z.armor?.hp ?? 0) })),
        grid: { cols: GRID.COLS, rows: GRID.ROWS },
      };
    },

    /**
     * Localisation control, so a scenario can assert the ACTIVE locale, switch
     * it, and read back the strings the HUD is actually rendering — without
     * simulating a click or trusting that a DOM node says what it should.
     */
    locale() {
      return getLocale();
    },
    setLocale(code) {
      return setLocale(code);
    },
    strings() {
      const h = game.hud;
      return {
        locale: getLocale(),
        docLang: document.documentElement.lang,
        shovel: h?.shovelBtn?.querySelector(".tool-label")?.textContent ?? null,
        menu: h?.menuBtn?.querySelector(".tool-label")?.textContent ?? null,
        progress: h?.progressLabel?.textContent ?? null,
        packets: [...(h?.packets?.keys() ?? [])].map((id) => h.packets.get(id).el.querySelector(".packet-name")?.textContent ?? null),
        screenHeading: h?.screenLayer?.querySelector("h1")?.textContent ?? null,
        buttons: [...(h?.screenLayer?.querySelectorAll("button") ?? [])].map((b) => b.textContent.trim()),
        missing: [...missingKeys],
      };
    },

    /** Simulation control. */
    setSpeed(v) {
      return loop.setSpeed(v);
    },
    pause() {
      loop.paused = true;
    },
    resume() {
      loop.paused = false;
    },
    /** Advance exactly `seconds` of game time, ignoring real time. */
    advance(seconds) {
      return loop.stepSeconds(seconds);
    },
    /**
     * Advance even while paused. For scenarios that freeze real time so nothing
     * drifts between screenshots but still need the clock to move. `advance()`
     * deliberately respects the pause flag, so it cannot be used for this.
     */
    advanceDeterministic(seconds) {
      return loop.stepSeconds(seconds, { ignorePause: true });
    },
    restart(seed) {
      // Honour the seed. `begin()` re-seeds from the hub, so a replay that
      // ignored its argument silently produced a different level every time and
      // made A/B comparisons meaningless.
      if (seed !== null && seed !== undefined) game.rng.reset(seed);
      game.restart();
      return { phase: game.phase, seed: game.rng.seed };
    },

    /**
     * Leave the title / seed-chooser and start playing.
     *
     * The game now opens on a title screen like PvZ does, so anything automated
     * — the balance bot, a critic session — has to be able to get past it the
     * way a player does, rather than sitting on `phase: "title"` forever.
     */
    startLevel(seedTypes = null, seed = null) {
      if (seed !== null) game.rng.reset(seed);
      // Clear any mounted overlay first, otherwise the board plays on underneath
      // a full-screen blur and every screenshot is unreadable.
      if (screenLayer) {
        screenLayer.classList.remove("visible");
        screenLayer.innerHTML = "";
      }
      if (typeof hud?.beginLevel === "function" && Array.isArray(seedTypes)) {
        hud.beginLevel(seedTypes, seed);
      } else {
        // Always restart(), never begin(): `begin` does not reset the systems, so
        // a second startLevel layered the new level on top of the previous run's
        // surviving plants and zombies. Two calls with the same seed then produced
        // different levels, which makes every seeded A/B comparison worthless —
        // and an unseeded second call silently stacked levels.
        game.restart(seed ?? game.rng.seed);
      }
      // beginLevel may mount the title again if it decides the level cannot
      // start; if so, fall back to forcing the level.
      if (game.phase !== "playing") game.begin(game.rng.seed);
      return { phase: game.phase, sun: game.sun };
    },

    /** Everything currently on screen, as a flat readable list. */
    screenState() {
      const layer = document.querySelector(".screen-layer");
      return {
        phase: game.phase,
        overlayVisible: !!layer?.classList.contains("visible"),
        overlayText: (layer?.innerText || "").replace(/\s+/g, " ").trim().slice(0, 200),
        buttons: [...(layer?.querySelectorAll("button") ?? [])].map((b) => b.textContent.trim()),
        banners: [...document.querySelectorAll(".banner")].map((b) => b.textContent.trim()),
      };
    },

    /** Audio introspection + controls, for testing a game you cannot listen to. */
    audioState() {
      const a = audio;
      return {
        contextCreated: !!a.ctx,
        contextState: a.ctx?.state ?? null,
        enabled: a.enabled,
        track: a._trackName,
        step: a._step,
        liveVoices: a._voices.size,
        masterGain: a.master ? +a.master.gain.value.toFixed(3) : null,
        musicGain: a.musicBus ? +a.musicBus.gain.value.toFixed(3) : null,
        sfxGain: a.sfxBus ? +a.sfxBus.gain.value.toFixed(3) : null,
      };
    },
    /** Fire a named sound; returns the voice count after, for verification. */
    audioPlay(name) {
      audio.play(name);
      return { name, liveVoices: audio._voices.size, step: audio._step };
    },
    audioTrack(name) {
      audio.startMusic(name);
      return audio._trackName;
    },

    /** Direct actions. Prefer real clicks so input paths get exercised too. */
    select(typeId) {
      input.select(typeId);
      return true;
    },
    deselect() {
      input.clearSelection();
    },
    shovel(on = true) {
      if (on !== input.shovelActive) input.toggleShovel();
      return on;
    },
    plant(typeId, col, row) {
      return !!game.plants.place(typeId, col, row);
    },
    remove(col, row) {
      return game.plants.remove(col, row);
    },
    addSun(n) {
      game.addSun(n);
    },
    spawn(typeId, row) {
      game.zombies.spawn(typeId, row);
    },
    /** Collect every sun currently on the lawn (used by bot playtests). */
    collectAllSun() {
      let n = 0;
      for (const s of game.sunField.suns) {
        if (!s.collected) {
          s.collect();
          n++;
        }
      }
      return n;
    },
    /** Jump the director straight to a wave (skips the wait). */
    startWave() {
      game.director.startWave();
    },
    /** Damage a zombie directly — used to test death feedback. */
    damageZombie(index, amount) {
      const z = game.zombies.zombies[index];
      if (!z) return false;
      z.damage(amount);
      return true;
    },
    eventLog: [],
  };

  // Bus tap so a critic can see what feedback events actually fired.
  const interesting = [
    EV.WAVE_START, EV.WAVE_CLEARED, EV.WAVE_HUGE, EV.GAME_OVER, EV.GAME_WIN,
    EV.ZOMBIE_ESCAPED, EV.MOWER_TRIGGERED, EV.MESSAGE, EV.SUN_COLLECTED,
  ];
  for (const name of interesting) {
    bus.on(name, (payload) => {
      api.eventLog.push({ t: +loop.elapsed.toFixed(2), name, payload: summarise(payload) });
      if (api.eventLog.length > 400) api.eventLog.shift();
    });
  }

  window.ZOO = api;
  window.__ZOO__ = api;
  return api;
}

function summarise(payload) {
  if (!payload || typeof payload !== "object") return payload;
  const out = {};
  for (const [k, v] of Object.entries(payload)) {
    if (v && typeof v === "object" && v.constructor && v.constructor.name === "Zombie") out[k] = v.type;
    else if (v && typeof v === "object" && v.constructor && v.constructor.name === "Plant") out[k] = v.type;
    else if (typeof v === "object") out[k] = Array.isArray(v) ? `[${v.length}]` : "…";
    else out[k] = v;
  }
  return out;
}
