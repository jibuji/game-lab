// App shell (original Xq 77534 + I 77744 + Uq 77073): the phase loop
// title ⇄ hero select → loading → battle → result → again|title, with a
// per-run token (run id) + AbortController guard against stale runs, the
// staged view build with the original progress labels, and window.__port
// mirroring __moba. Slice 6c adds the DOM menus ($H/BH/RH/XH/QH) and the
// tutorial coach (q4/oG, generated coachUi). Slice 7 replaces the audio
// stub with the real DT director (zT) — unlock on first gesture, volumes
// from the settings store.
import { createSim } from "./sim/sim";
import type { Sim, SimEvent } from "./sim/types";
// i18n first: resolves gl.locale / navigator.languages before any menu builds,
// and installs the zh->en DOM overlay (slice 8).
import { installDomI18n, t } from "./i18n/index.js";
import { Hq, qq, debugFlags } from "./app/params";
import { Sq, rafEnv } from "./app/loop";
import { PI, type ModuleFactory } from "./view/modules";
import { moduleFactories } from "./view/viewModules";
import type { ViewContext } from "./view/context";
import type { TerrainStateLike } from "./view/types";
import { createSettings, type SettingsStore } from "./app/settings";
import { createHud, type HudAvoidRect, type HudHost, type HudRoot } from "./ui/hud";
import { Hf, Zn, X8, po, z, G8 } from "./ui/generated/uiKit";
import { pH } from "./ui/generated/icons";
import { xB, F8, j1, c4, gB } from "./ui/generated/portraits3d";
import { $H } from "./ui/generated/menuTitle";
import { XH } from "./ui/generated/menuLoading";
import { QH } from "./ui/generated/menuResult";
import { zT, type DT, type AudioState } from "./audio/director";

const appRoot = document.getElementById("app") ?? document.body;

// Loading-screen handle (XH's return). The original's setProgress takes the
// label optionally (Uq's staged progress callbacks pass only the fraction).
interface LoadingHandle {
  setProgress(p: number, label?: string): void;
  close(): void;
}

// Sim state as the HUD/minimap see it: terrain shape plus the live scalars
// the HUD top bar and death overlay read, plus the fields the audio director
// consumes (config/areas).
type HudStateLike = TerrainStateLike & {
  time: number;
  tick: number;
  nextWaveIn: number;
  wave: number;
  over: boolean;
  winner: number | null;
  endTime?: number;
  teams: { kills: number; towersDestroyed: number; gold: number }[];
  config: { seed: number; playerHero: string };
  areas: { id: number; team: number; pos: { x: number; y: number } }[];
};

interface Choice {
  heroId: string;
  difficulty: string;
}

// Audio director (DT 9062 via zT 9636): self-unlocks on the first gesture
// (pointerdown/touchend/keydown), lazily builds ctx + Ny mixer + Ky music.
// Created inside boot()'s init try (original Xq 77631-77648 wraps theme +
// settings + audio there), so a throwing init reaches the init-fail page
// instead of a blank screen.
let audio: DT;

// --script <path>: parity-harness command list {tick, id, cmd}; fetched
// relative to the page so the capture rig can serve fixtures alongside dist.
async function loadScriptRows(file: string | null): Promise<{ tick: number; id: number; cmd: { type: string } }[]> {
  if (!file) return [];
  try {
    const res = await fetch(file);
    const rows = (await res.json()) as { tick: number; id: number; cmd: { type: string } }[];
    return rows
      .map((row, order) => ({ row, order }))
      .sort((a, b) => a.row.tick - b.row.tick || a.order - b.order)
      .map((e) => e.row);
  } catch (err) {
    console.warn("[moba] script load failed", file, err);
    return [];
  }
}

// _y (76901): app shell CSS — the match stage wrapper, plus the app-layer
// error-dialog detail styles (minimal port of the original's block).
function injectAppStyle(): void {
  Zn(
    "sf-app-style",
    `.sf-match { position: absolute; inset: 0; overflow: hidden; isolation: isolate; background: #070a14; }
.sf-stage { position: absolute; inset: 0; overflow: hidden; }
.sf-err-detail { margin: 0 0 8px; padding: 8px 10px; border-radius: 8px; background: rgba(255, 156, 156, 0.08); color: #ff9c9c; font: 12px/1.6 ui-monospace, Consolas, monospace; white-space: pre-wrap; word-break: break-all; }
.sf-ctx-line { margin: 0 0 8px; color: var(--sf-c-text-2); }
.sf-boot-list { margin: 0 0 8px; padding-left: 20px; color: var(--sf-c-text-2); display: grid; gap: 6px; }`,
  );
}

// R (77743) / X6 (77070): timed and frame-aligned yields.
const R = (ms: number): Promise<void> => new Promise((resolve) => window.setTimeout(resolve, ms));
function zc(): Promise<void> {
  return new Promise((resolve) => {
    let done = false;
    const finish = (): void => {
      if (!done) {
        done = true;
        resolve();
      }
    };
    requestAnimationFrame(() => window.setTimeout(finish, 0));
    window.setTimeout(finish, 160);
  });
}

// Prewarm through the engine's staged generator (RI.prewarmStages 28850).
async function prewarmAsync(view: ViewContext, onProgress: (p: number) => void): Promise<void> {
  const gen = view.prewarmStages();
  for (;;) {
    const r = gen.next();
    if (r.done) return;
    onProgress(Math.max(0, Math.min(1, r.value)));
    await new Promise((resolve) => requestAnimationFrame(resolve));
  }
}

// dl (77051): staged load fractions + shell timing constants.
const dl = { world: 0.05, scene: 0.2, warm: 0.5, hud: 0.92 };
const Cq = 2600; // over → finished delay
const Lq = 1200; // minimum loading-screen time
const Pq = 1500; // portrait prewarm timeout

// Event decimation (zq/Dq 77041-77042 + Nq 77044): at ?speed>1 a frame can
// carry hundreds of steps; the noisy types below are kept only for the
// last step's share. View and audio get the filtered list, the HUD still
// gets the raw one (original rt.handleEvents(lt, v)).
const Dq = 8;
const zq = new Set(["attack", "damage", "heal", "fx", "skillCast", "projectileHit", "gold", "itemBought", "reject"]);
const Nq = (list: { type: string }[], prevCount: number): { type: string }[] => {
  const out: { type: string }[] = [];
  for (let s = 0; s < list.length; s++) {
    const ev = list[s];
    if (s >= prevCount || !zq.has(ev.type)) out.push(ev);
  }
  return out;
};

interface OutcomeQuit {
  kind: "quit";
}
interface OutcomeFinished {
  kind: "finished";
  state: unknown;
  endTime: number;
}

interface Session {
  config: { seed: number; playerHero: string; difficulty: string; autoPlay: boolean; autoBuy: boolean };
  sim: Sim;
  state: HudStateLike;
  view: ViewContext;
  loop: Sq;
  hud: HudRoot | null;
  stage: HTMLElement;
  finished: Promise<OutcomeQuit | OutcomeFinished>;
  disposeHud(): void;
  halt(): void;
  setPause(key: string, paused: boolean): void;
  dispose(): void;
}

// App-shell state (Xq locals 77542-77552). "unsupported" is the pre-loop
// WebGL2-gate phase (F 77803).
type Phase = "boot" | "menu" | "loading" | "match" | "result" | "unsupported";
const params = Hq(location.search, location.hash);
const debug = debugFlags();
let phase: Phase = "boot";
let runId = 0;
let guard: { cancelled: boolean } = { cancelled: false };
let abort = new AbortController();
let session: Session | null = null;
let matches = 0;
let booted = false;
let pendingDispose: (() => void) | null = null;

// Created inside boot()'s init try (see the audio note above).
let settings: SettingsStore;

// Volumes follow the settings store (updateSettings -> DT.setVolumes, 77663):
// applied once after a successful init (Xq 77653) so saved volumes reach the
// mixer even before the first updateSettings, then on every change.
const applyVolumes = (): void => {
  const s = settings.getSettings();
  audio.setVolumes({ master: s.masterVolume, sfx: s.sfxVolume, music: s.musicVolume });
};

// menuHost E (77682): what the menu surfaces + result screen may touch.
const menuHost = {
  getSettings: () => settings.getSettings(),
  updateSettings: (partial: Record<string, unknown>) => settings.updateSettings(partial as never),
  // Getter, not shorthand: audio/settings are assigned by boot(), which runs
  // after this object literal is evaluated.
  get audio(): DT {
    return audio;
  },
  portrait: (id: string): string => {
    try {
      return xB(id);
    } catch (err) {
      console.warn(err);
      return "";
    }
  },
  createHeroPreview: gB,
};

function setPhase(p: Phase): void {
  phase = p;
}

// x (77557): deferred renderer disposal (idle callback after a 2-frame gap).
function disposeSessionDeferred(s: Session): void {
  let done = false;
  const run = (): void => {
    if (done) return;
    done = true;
    if (pendingDispose === run) pendingDispose = null;
    try {
      s.dispose();
    } catch (err) {
      console.error(err);
    }
  };
  pendingDispose = run;
  const fire = (): void => {
    if (typeof window.requestIdleCallback === "function") window.requestIdleCallback(run, { timeout: 1500 });
    else window.setTimeout(run, 0);
  };
  window.setTimeout(() => requestAnimationFrame(() => requestAnimationFrame(fire)), 1100);
}

function flushDeferredDispose(): void {
  const run = pendingDispose;
  pendingDispose = null;
  run?.();
}

// Runtime error dialog (original b:77617-77631 + error log R1): an uncaught
// error/rejection, or a crashed match loop, pauses the run with pause key
// "error" and opens 出了点状况 with 继续游戏 / 重新开始. A fatal (loop) error
// hides 继续游戏 — the loop is already dead, so resume would be a lie.
// ResizeObserver-loop noise is dropped; every kept entry lands in the
// __port.errors log (cap 50). A second error while the dialog is open only
// appends its detail.
const ERROR_LOG_CAP = 50;
const errorLog: string[] = [];
let errorDialog: { body: HTMLElement; close(): void } | null = null;
let errorResumeBtn: HTMLElement | null = null;

function formatError(err: unknown): string {
  return err instanceof Error ? `${err.name}: ${err.message}` : String(err);
}

function reportRuntimeError(err: unknown, fatal: boolean): void {
  const text = formatError(err);
  if (/ResizeObserver loop/i.test(text)) return;
  errorLog.push(text);
  if (errorLog.length > ERROR_LOG_CAP) errorLog.shift();
  if (errorDialog?.body.isConnected) {
    errorDialog.body.appendChild(z("pre", "sf-err-detail", text));
    if (fatal && errorResumeBtn) {
      errorResumeBtn.remove();
      errorResumeBtn = null;
    }
    return;
  }
  session?.setPause("error", true);
  errorResumeBtn =
    !fatal && (!session || session.loop.running)
      ? po({ label: t("set.resume"), sound: "confirm", onClick: () => errorDialog?.close() })
      : null;
  errorResumeBtn?.setAttribute("data-err-btn", "resume");
  const restartBtn = po({
    label: t("err.restart"),
    variant: "primary",
    sound: "confirm",
    onClick: () => {
      errorDialog?.close();
      p();
    },
  });
  restartBtn.setAttribute("data-err-btn", "restart");
  // Not closable: both exits are actions, and a silent close (Escape/scrim)
  // would leave a fatal crash parked behind no dialog.
  errorDialog = X8(appRoot, {
    title: t("err.title"),
    content: z("pre", "sf-err-detail", text),
    footer: [errorResumeBtn, restartBtn],
    width: G8(520),
    cls: "sf-dialog--error",
    closable: false,
    onClose: () => {
      session?.setPause("error", false);
      errorDialog = null;
      errorResumeBtn = null;
    },
  });
}

function installErrorHandlers(): void {
  window.addEventListener("error", (ev) => {
    // Original guard: an error event with neither .error nor .message is
    // not a script error (resource load path); drop it.
    if (!ev.error && !ev.message) return;
    reportRuntimeError(ev.error ?? ev.message, false);
  });
  window.addEventListener("unhandledrejection", (ev) => reportRuntimeError(ev.reason, false));
}

// Uq (77073): battle stage — sim + staged view + HUD + loop, resolving
// `finished` on quit (hud settings panel) or 2.6 s after state.over.
async function startMatch(
  choice: Choice,
  opts: { seed: number; autoPlay: boolean; speed: number; fastLoad: boolean },
  runGuard: { cancelled: boolean },
): Promise<Session | null> {
  setPhase("loading");
  const t0 = performance.now();
  const loading = XH(appRoot, choice, menuHost) as unknown as LoadingHandle;
  const matchRoot = document.createElement("div");
  matchRoot.className = "sf-match";
  const stage = document.createElement("div");
  stage.className = "sf-stage";
  matchRoot.appendChild(stage);

  let hud: HudRoot | null = null;
  let viewRef: ViewContext | null = null;
  let matchGone = false;
  // Resize-dirty flag (Uq 77253-77255): events only mark it; the loop's frame
  // callback consumes it at frame start, before rendering.
  let resizeDirty = false;
  const markResize = (): void => {
    resizeDirty = true;
  };
  let resizeObserver: ResizeObserver | null = null;
  let onVisChange: (() => void) | null = null;
  const teardownMatch = (): void => {
    if (matchGone) return;
    matchGone = true;
    try {
      hud?.dispose();
    } catch (err) {
      console.error(err);
    }
    try {
      viewRef?.dispose();
    } catch (err) {
      console.error(err);
    }
    resizeObserver?.disconnect();
    resizeObserver = null;
    window.removeEventListener("resize", markResize);
    window.removeEventListener("orientationchange", markResize);
    if (onVisChange) document.removeEventListener("visibilitychange", onVisChange);
    onVisChange = null;
    matchRoot.remove();
    loading.close();
  };
  const cancelled = (): boolean => {
    if (runGuard.cancelled) {
      teardownMatch();
      return true;
    }
    return false;
  };

  try {
    // --- sim (Mq) -----------------------------------------------------------
    loading.setProgress(dl.world, "集结双方英雄…");
    await zc();
    if (cancelled()) return null;
    const quality = settings.getSettings().quality;
    // Do not pass SimOpts.noBots here. It is the headless rig's AI-off switch
    // (sim/run.ts), and a real match needs the 9 AI heroes bot-driven.
    const sim = createSim({
      seed: opts.seed,
      playerHero: choice.heroId,
      difficulty: choice.difficulty,
      autoPlay: opts.autoPlay,
      autoBuy: settings.getSettings().autoBuy,
    });
    const state = sim.state as unknown as HudStateLike;
    // The view consumes a plain-map view of the sim state (Lane objects → pts).
    const lanes = state.map.lanes as unknown as { top: { pts: unknown[] }; mid: { pts: unknown[] }; bot: { pts: unknown[] } };
    const flatMap = {
      ...state.map,
      lanes: { top: lanes.top.pts, mid: lanes.mid.pts, bot: lanes.bot.pts },
    } as unknown as TerrainStateLike["map"];
    // HUD/live-state mirror: same array references as sim.state (units/heroes/
    // teams mutate in place), with map.lanes flattened for the minimap. Top
    // level scalars are refreshed from sim.state each frame (below).
    const hudState = { ...(state as unknown as HudStateLike), map: flatMap } as HudStateLike;
    const refreshHudState = (): void => {
      hudState.time = state.time;
      hudState.tick = state.tick;
      hudState.playerId = state.playerId;
      hudState.nextWaveIn = state.nextWaveIn;
      hudState.wave = state.wave;
      hudState.over = state.over;
      hudState.winner = state.winner;
      hudState.endTime = state.endTime;
    };
    const viewState = { ...(state as unknown as HudStateLike), map: flatMap } as HudStateLike;
    // frame.state is this same snapshot — refresh its scalars like
    // refreshHudState (the original re-binds l.state = L on every update;
    // units.ts anim/flash/death timing reads state.time).
    const refreshViewState = (): void => {
      viewState.time = state.time;
      viewState.tick = state.tick;
      viewState.playerId = state.playerId;
      viewState.nextWaveIn = state.nextWaveIn;
      viewState.wave = state.wave;
      viewState.over = state.over;
      viewState.winner = state.winner;
      viewState.endTime = state.endTime;
    };
    loading.setProgress(dl.scene, "铺展星陨高原…");
    await zc();
    if (cancelled()) return null;
    appRoot.appendChild(matchRoot);

    // --- staged view build (qM/PI) + prewarm with progress ------------------
    const sceneStart = dl.scene;
    const sceneEnd = dl.warm;
    const warmEnd = dl.hud;
    // ?only=units,fx — bisect lever for the headless capture rig.
    const search = new URLSearchParams(location.search);
    const only = search.get("only");
    const onlySet = only ? new Set(only.split(",")) : null;
    const factories: ModuleFactory[] = moduleFactories().filter((_, i) => {
      if (!onlySet) return true;
      return onlySet.has(["terrain", "units", "fx", "overlay"][i]);
    });
    const hudOn = !search.get("nohud");
    viewRef = await PI(
      stage,
      viewState,
      { quality, headless: debug.headless },
      factories,
      (p) => loading.setProgress(sceneStart + (sceneEnd - sceneStart) * Math.max(0, Math.min(1, p))),
    );
    const view = viewRef as ViewContext;
    if (debug.topView) view.rig.setTopView(true);
    loading.setProgress(dl.warm, "点亮星辉与光影…");
    await zc();
    if (cancelled()) return null;
    // No full render before prewarm: the original's first render comes after
    // its staged prewarm (bundle 29316 s.render(0,!0)), so every program is
    // compiled by then. A pre-prewarm view.update first-uses the ground/unit
    // programs mid-build and forces a ~3.6s synchronous getProgramInfoLog
    // block before the loading bar can move (measured 2026-11-15, headful).
    // prewarmStages already ticks each module once before compiling.
    await prewarmAsync(view, (p) => loading.setProgress(sceneEnd + (warmEnd - sceneEnd) * p, "点亮星辉与光影…"));
    view.update(0, 1, []);
    loading.setProgress(dl.hud, "布置战斗界面…");
    await zc();
    if (cancelled()) return null;

    // --- scripted commands (parity harness --script) -------------------------
    const scriptRows = await loadScriptRows(params.script);
    let nextRow = 0;
    const applyScript = (): void => {
      while (nextRow < scriptRows.length && scriptRows[nextRow].tick <= state.tick) {
        const row = scriptRows[nextRow++];
        sim.command(row.id, row.cmd as never);
      }
    };

    // --- HUD (FG 68927) ------------------------------------------------------
    Hf();
    const heroIds = (state.heroes as { heroId?: string }[]).map((h) => h.heroId as string);
    // Prewarm the 3D portraits with the original 1.5 s timeout; xB falls back
    // to the silhouette when WebGL is unavailable and F8 keeps going on idle.
    await Promise.race([
      pH({ portrait: (id: string) => xB(id) }, heroIds),
      new Promise<void>((resolve) => window.setTimeout(resolve, Pq)),
    ]);
    await zc();
    if (cancelled()) return null;

    // finished promise (Uq 77132): quit via hud, finished via loop-over timer.
    let resolveFinished: (o: OutcomeQuit | OutcomeFinished) => void = () => {};
    const finished = new Promise<OutcomeQuit | OutcomeFinished>((resolve) => {
      resolveFinished = resolve;
    });
    let finishedDone = false;
    const finish = (o: OutcomeQuit | OutcomeFinished): void => {
      if (!finishedDone) {
        finishedDone = true;
        resolveFinished(o);
      }
    };

    // pause coordination (Uq 77147): keys "hud"/"context" in one set.
    const pauseKeys = new Set<string>();
    let inputOn = false;
    let disposedHud = false;
    const syncPause = (): void => {
      loop.setPaused(pauseKeys.size > 0);
      // HUD input is locked only by non-"hud" pause owners: the HUD must
      // stay interactive while its own pause (Esc menu) is what froze the
      // loop (original A 77142).
      let hudLocked = false;
      for (const key of pauseKeys) if (key !== "hud") hudLocked = true;
      if (!disposedHud) hud?.setInputEnabled(inputOn && !hudLocked);
    };
    const setPause = (key: string, paused: boolean): void => {
      if (paused) pauseKeys.add(key);
      else pauseKeys.delete(key);
      syncPause();
    };

    let dead = false;
    let deathFade = 0;
    // Last HUD overlay-avoid rects (original's `et`): cached so a
    // context-loss rebuild can re-push them to the fresh overlay module.
    let overlayAvoidRects: HudAvoidRect[] | null = null;
    const pushOverlayAvoid = (): void => {
      const ov = viewRef?.getModule("overlay") as { setAvoid?: (r: HudAvoidRect[] | null) => void } | undefined;
      ov?.setAvoid?.(overlayAvoidRects);
    };

    // The host reads viewRef (not the captured build-time `view`) at call
    // time: after a context-loss rebuild the captured view would be disposed.
    const host: HudHost = {
      command: (cmd) => sim.command(state.playerId, cmd as never),
      setAim: (aim) => {
        const fx = viewRef?.getModule("fx") as { setAim(aim: unknown): void } | undefined;
        fx?.setAim(aim);
      },
      screenToGround: (x, y) => (viewRef ? viewRef.screenToGround(x, y) : null),
      // Original ct.worldToScreen(pos, height=0): takes the ground pos object
      // and forwards s.worldToScreen(pos.x, height, pos.y).
      worldToScreen: (pos, height = 0) => {
        const out = { x: 0, y: 0, visible: false };
        if (pos) viewRef?.worldToScreen(pos.x, height, pos.y, out);
        return out;
      },
      pickUnit: (x, y) => {
        const units = viewRef?.getModule("units") as
          | { pickUnit(x: number, y: number, state: unknown): number }
          | undefined;
        return units ? units.pickUnit(x, y, state) : -1;
      },
      setCameraPeek: (pos) => viewRef?.rig.setPeek(pos ? pos.x : null, pos ? pos.y : 0),
      setPaused: (paused) => setPause("hud", paused),
      quit: () => finish({ kind: "quit" }),
      getSettings: () => settings.getSettings(),
      updateSettings: (partial) => settings.updateSettings(partial as never),
      getFps: () => (viewRef ? viewRef.getStats().fps : 0),
      audio,
      portrait: (id) => xB(id),
      setOverlayAvoid: (rects) => {
        overlayAvoidRects = rects;
        pushOverlayAvoid();
      },
    };
    if (hudOn) {
      hud = createHud(appRoot, host, hudState, {
        dimTarget: stage,
        inputEnabled: false,
        onDeathChange: (d) => {
          dead = d;
        },
      });
    }
    void F8;

    // cameraShake setting → rig (Uq 77123/77268)
    view.rig.shakeEnabled = settings.getSettings().cameraShake;
    // Per-key gates like the original (77264-77268): an unrelated update
    // (volume, hints) must not re-issue autoBuy — the sim flips it off when
    // the player sells a recommended item, and re-pushing would undo that.
    const unsubSettings = settings.subscribe((lt) => {
      if (lt.autoBuy !== undefined && !state.over) sim.command(state.playerId, { type: "autoBuy", enabled: lt.autoBuy } as never);
      const v = viewRef;
      if (v && lt.quality !== undefined) v.engine.setQuality(lt.quality);
      if (v && lt.cameraShake !== undefined) v.rig.shakeEnabled = lt.cameraShake;
    });

    // --- loop (Sq 76807) with the original budgets ---------------------------
    const fast = opts.speed > 1;
    let overAt = -1;
    const loop = new Sq(
      {
        step: () => {
          sim.step();
          applyScript();
        },
        drain: () => sim.drainEvents() as unknown as { type: string }[],
        events: (events, steps, prevCount) => {
          refreshViewState();
          const gt = steps > Dq ? Nq(events, prevCount) : events;
          const v = viewRef;
          if (v) for (const m of v.modules) m.handleEvents?.(gt as SimEvent[], viewState);
          if (hud && !disposedHud) hud.handleEvents(events as unknown[], hudState);
          audio.handleEvents(gt as never, state as unknown as AudioState);
        },
        frame: (info) => {
          // Consume the resize flag first, before rendering (original:
          // it && (it = !1, d?.resize())). viewRef is null mid context-loss
          // rebuild — the flag still clears, like the original's d?.
          if (resizeDirty) {
            resizeDirty = false;
            viewRef?.engine.resize();
          }
          // viewRef is null only while a context-loss rebuild is in flight
          // (the "context" pause holds the sim; the HUD sits behind the dialog).
          const v = viewRef;
          if (!v) return;
          // A rAF frame can land after the context died but before the
          // contextlost event dispatches; three's own lost-guard is still off
          // then, and a pending program compile would throw (shaderSource on
          // a null shader) and kill the loop. Ask the context itself.
          if (v.engine.renderer.getContext().isContextLost()) return;
          v.frame.time = state.time;
          refreshHudState();
          refreshViewState();
          // death grade fade (Iq = .6 s ramp toward dead && !over)
          const target = dead && !state.over ? 1 : 0;
          if (deathFade !== target) {
            const step = info.dt / 0.6;
            deathFade = deathFade < target ? Math.min(target, deathFade + step) : Math.max(target, deathFade - step);
            v.engine.setDeathTint(deathFade);
          }
          v.update(info.dt, info.alpha, []);
          if (hud && !disposedHud) hud.update(hudState, info.dt);
          if (!info.paused) audio.update(state as unknown as AudioState, info.dt);
          if (state.over) {
            if (overAt < 0) {
              overAt = info.now;
              loop.speed = 1;
            } else if (info.now - overAt >= Cq) {
              finish({ kind: "finished", state: hudState, endTime: state.endTime ?? state.time });
            }
          }
        },
        error: (err) => {
          console.error("[moba] loop error", err);
          reportRuntimeError(err, true);
        },
      },
      rafEnv(),
      {
        stepDt: 1 / 30,
        maxFrameDt: fast ? 1.0 : 0.25,
        maxSteps: fast ? 30 : 6,
        speed: opts.speed,
        gapResetSec: fast ? Infinity : 5,
        simBudgetMs: fast ? 240 : 80,
      },
    );

    // Resize + tab-visible wiring (Uq 77253-77255): ResizeObserver on the
    // stage plus window resize/orientationchange mark the dirty flag the
    // frame callback consumes; visibilitychange resets the loop clock so
    // returning to a visible tab does not fast-forward the sim through the
    // away time. teardownMatch removes all of it.
    resizeObserver = typeof ResizeObserver === "function" ? new ResizeObserver(markResize) : null;
    resizeObserver?.observe(stage);
    window.addEventListener("resize", markResize);
    window.addEventListener("orientationchange", markResize);
    onVisChange = () => loop.resetClock();
    document.addEventListener("visibilitychange", onVisChange);

    let halted = false;
    const config = {
      seed: opts.seed,
      playerHero: choice.heroId,
      difficulty: choice.difficulty,
      autoPlay: opts.autoPlay,
      autoBuy: settings.getSettings().autoBuy,
    };
    const s: Session = {
      config,
      sim,
      state: hudState,
      view,
      loop,
      hud,
      stage,
      finished,
      disposeHud() {
        if (disposedHud) return;
        disposedHud = true;
        try {
          hud?.dispose();
        } catch (err) {
          console.error(err);
        }
        hud = null;
      },
      halt() {
        if (halted) return;
        halted = true;
        loop.stop();
        finish({ kind: "quit" });
        unsubSettings();
        s.disposeHud();
        try {
          audio.update(null, 0);
        } catch (err) {
          console.error(err);
        }
      },
      setPause,
      dispose() {
        s.halt();
        teardownMatch();
      },
    };

    // Context loss (Xq 77272-77294): lost → preventDefault + "context" pause +
    // dialog mounted on the match root (the match stays visible behind it);
    // 恢复画面 rebuilds the view from the live sim state; restored → auto-close.
    // The original rebuilds synchronously (ot()); PI is async, so viewRef is
    // null for the duration and every view reader above/below dereferences it
    // at call time instead of holding the build-time `view`.
    let ctxDialog: { close(): void } | null = null;
    let rebuilding = false;
    const openContextDialog = (): void => {
      if (matchGone || ctxDialog) return;
      const recoverBtn = po({
        label: t("ctx.recover"),
        variant: "primary",
        sound: "confirm",
        onClick: () => {
          ctxDialog?.close();
          ctxDialog = null;
          if (matchGone) return;
          rebuildView()
            .then((healthy) => {
              if (healthy && !matchGone) setPause("context", false);
            })
            .catch((err) => reportRuntimeError(err, true));
        },
      });
      recoverBtn.setAttribute("data-ctx-btn", "recover");
      const quitBtn = po({
        label: t("set.backToMenu"),
        sound: "confirm",
        onClick: () => {
          ctxDialog?.close();
          ctxDialog = null;
          finish({ kind: "quit" });
        },
      });
      quitBtn.setAttribute("data-ctx-btn", "quit");
      ctxDialog = X8(matchRoot, {
        title: t("ctx.title"),
        content: [z("p", "sf-ctx-line", t("ctx.line1")), z("p", "sf-ctx-line", t("ctx.line2"))],
        footer: [recoverBtn, quitBtn],
        width: G8(520),
        cls: "sf-dialog--context",
        closable: false,
        onClose: () => {
          ctxDialog = null;
        },
      });
    };
    const rebuildView = async (): Promise<boolean> => {
      if (rebuilding || matchGone) return false;
      rebuilding = true;
      setPause("context", true);
      const old = viewRef;
      viewRef = null;
      try {
        try {
          old?.dispose();
        } catch (err) {
          console.error(err);
        }
        stage.replaceChildren();
        const next = await PI(
          stage,
          viewState,
          { quality: settings.getSettings().quality, headless: debug.headless },
          factories,
        );
        if (matchGone) {
          next.dispose();
          return false;
        }
        viewRef = next;
        resizeDirty = true;
        s.view = next;
        if (debug.topView) next.rig.setTopView(true);
        next.rig.shakeEnabled = settings.getSettings().cameraShake;
        // Fresh engine starts at tint 0; re-assert the live death fade (the
        // original resets its applied-tint tracker P in ot()).
        next.engine.setDeathTint(deathFade);
        if (next.engine.renderer.getContext().isContextLost()) {
          // Keep the lost canvas installed for automatic context restoration.
          openContextDialog();
          return false;
        }
        next.update(0, 1, []);
        // Replay the cached avoid rects (original ot(): `et && d.setOverlayAvoid(et)`).
        if (overlayAvoidRects) pushOverlayAvoid();
        return true;
      } finally {
        rebuilding = false;
      }
    };
    stage.addEventListener(
      "webglcontextlost",
      (ev) => {
        // Own-handle guard only (original checks Z, not "any dialog"): a loss
        // while the pause/settings dialog is open must still open this dialog,
        // or closing that dialog would leave a lost context with no recovery
        // UI once the frame guard stops rendering.
        if (matchGone) return;
        ev.preventDefault();
        setPause("context", true);
        if (rebuilding || ctxDialog) return;
        openContextDialog();
      },
      true,
    );
    stage.addEventListener(
      "webglcontextrestored",
      () => {
        if (matchGone || !ctxDialog) return;
        ctxDialog.close();
        ctxDialog = null;
        // One mechanism with the resize wiring: mark dirty and let the next
        // frame consume it (original at(): it = !0).
        resizeDirty = true;
        setPause("context", false);
      },
      true,
    );

    refreshHudState();
    hud?.update(hudState, 0);
    loading.setProgress(1, "进入战场");
    const minLoad = opts.fastLoad ? 0 : Lq - (performance.now() - t0);
    if (minLoad > 0) await R(minLoad);
    await zc();
    if (cancelled()) return null;
    audio.setMusic("battle");
    loading.close();
    setPhase("match");
    inputOn = true;
    syncPause();
    loop.start();
    exposeDebugHandle();
    return s;
  } catch (err) {
    teardownMatch();
    throw err;
  }
}

// window.__port — port equivalent of the original's window.__moba surface.
function exposeDebugHandle(): void {
  (window as unknown as { __port: unknown }).__port = {
    get phase() {
      return phase;
    },
    get state() {
      return session?.sim.state ?? null;
    },
    get world() {
      return session?.sim ?? null;
    },
    get renderer() {
      return session?.view.engine ?? null;
    },
    get view() {
      return session?.view ?? null;
    },
    get loop() {
      return session?.loop ?? null;
    },
    get hud() {
      return session?.hud ?? null;
    },
    get session() {
      return session;
    },
    get settings() {
      return settings.getSettings();
    },
    get audio() {
      return audio;
    },
    updateSettings: (partial: Record<string, unknown>) => settings.updateSettings(partial as never),
    get stats() {
      return session?.view.getStats() ?? { fps: 0, drawCalls: 0, triangles: 0 };
    },
    portrait: (id: string) => xB(id),
    portraitStats: () => ({ cached: j1.size, webglFailed: c4 }),
    get config() {
      return session?.config ?? null;
    },
    get matches() {
      return matches;
    },
    errors: errorLog,
    restart: p,
  };
}

// p (77578): restart — tear the current run down and re-enter the title.
function p(): void {
  if (!booted) {
    try {
      location.reload();
    } catch {
      /* ignore */
    }
    return;
  }
  runId++;
  guard.cancelled = true;
  abort.abort();
  flushDeferredDispose();
  try {
    session?.dispose();
  } catch (err) {
    console.error(err);
  }
  session = null;
  appRoot.replaceChildren();
  run("title");
}

// I (77744): the phase loop. Token (run id) + abort guard per bundle: a
// stale run returns without touching fresh state.
async function runPhaseLoop(start: "title" | "select" | "direct"): Promise<void> {
  const id = ++runId;
  guard = { cancelled: false };
  const runGuard = guard;
  abort = new AbortController();
  const signal = abort.signal;
  let next: "title" | "select" | "direct" = start;
  for (;;) {
    let choice: Choice;
    if (next === "direct") {
      choice = { heroId: params.hero ?? "chijin", difficulty: params.difficulty ?? "normal" };
    } else {
      setPhase("menu");
      choice = (await $H(appRoot, menuHost, { start: next, signal })) as unknown as Choice;
      if (id !== runId) return;
    }
    flushDeferredDispose();
    matches++;
    const s = await startMatch(
      choice,
      {
        seed: params.seed ?? qq(),
        autoPlay: params.auto,
        speed: params.speed,
        fastLoad: next === "direct",
      },
      runGuard,
    );
    if (id !== runId) {
      s?.dispose();
      return;
    }
    if (!s) return;
    session = s;
    const outcome = await s.finished;
    if (id !== runId) return;
    if (outcome.kind === "quit") {
      disposeSessionDeferred(s);
      session = null;
      next = "title";
      continue;
    }
    setPhase("result");
    s.disposeHud();
    // tutorial auto-off after the first completed match (77782)
    if (settings.getSettings().tutorial && !s.config.autoPlay) settings.updateSettings({ tutorial: false });
    const result = QH(appRoot, outcome.state, menuHost, { signal });
    await R(650);
    if (id !== runId) return;
    disposeSessionDeferred(s);
    session = null;
    const action = (await result) as unknown as "again" | "menu";
    if (id !== runId) return;
    next = action === "again" ? "select" : "title";
  }
}

function run(start: "title" | "select" | "direct"): void {
  runPhaseLoop(start).catch((err) => {
    console.error("[moba] loop crashed", err);
    reportRuntimeError(err, true);
  });
}

// Rq (76957): the WebGL2 gate. One throwaway context; released at once via
// WEBGL_lose_context so the probe canvas never holds a GPU context slot
// (deliberate in the original).
function Rq(): boolean {
  try {
    const gl = document.createElement("canvas").getContext("webgl2");
    if (!gl) return false;
    gl.getExtension("WEBGL_lose_context")?.loseContext();
    return true;
  } catch {
    return false;
  }
}

// Init-fail page (Xq catch 77637-77650): a theme/settings/audio init error
// lands on a page-level card whose only exit reloads the page.
function showInitFailPage(detail: string): void {
  const reloadBtn = po({
    label: t("boot.reload"),
    variant: "primary",
    sound: "confirm",
    onClick: () => {
      try {
        location.reload();
      } catch {
        /* ignore */
      }
    },
  });
  reloadBtn.setAttribute("data-boot-btn", "reload");
  X8(appRoot, {
    title: t("boot.failTitle"),
    content: [z("p", "sf-ctx-line", t("boot.failLine")), z("pre", "sf-err-detail", detail)],
    footer: [reloadBtn],
    width: G8(520),
    cls: "sf-dialog--boot",
    closable: false,
  });
}

// Unsupported page (F 77803-77814): no WebGL2 → page-level card with the
// three remedies. 重新检测 re-runs F; on a pass the loop starts exactly like
// a fresh boot (the original's button onClick is F itself, and its dialog
// buttons close before invoking it).
let unsupportedDialog: { close(): void } | null = null;
function showUnsupportedPage(): void {
  const list = z("ul", "sf-boot-list");
  for (const key of ["boot.webgl1", "boot.webgl2", "boot.webgl3"]) {
    list.appendChild(z("li", "", t(key)));
  }
  const recheckBtn = po({
    label: t("boot.recheck"),
    variant: "primary",
    sound: "confirm",
    onClick: () => {
      unsupportedDialog?.close();
      unsupportedDialog = null;
      F();
    },
  });
  recheckBtn.setAttribute("data-boot-btn", "recheck");
  unsupportedDialog = X8(appRoot, {
    title: t("boot.noWebglTitle", { name: t("title.logo") }),
    content: [z("p", "sf-ctx-line", t("boot.noWebglLine")), list],
    footer: [recheckBtn],
    width: G8(520),
    cls: "sf-dialog--boot",
    closable: false,
  });
}

// F (77801): WebGL2 gate, then start the loop; idle-prewarm one portrait
// while the title shows.
function F(): void {
  if (!Rq()) {
    setPhase("unsupported");
    showUnsupportedPage();
    return;
  }
  run(params.skipMenu ? "direct" : "title");
  if (params.skipMenu) return;
  const prewarm = (): void => {
    try {
      menuHost.portrait("chijin");
    } catch {
      /* portrait fallback is fine */
    }
  };
  if (typeof window.requestIdleCallback === "function") window.requestIdleCallback(prewarm, { timeout: 3000 });
  else window.setTimeout(prewarm, 1200);
}

// Boot (Xq 77534): init (theme → settings → audio) inside a try so a throwing
// init reaches the init-fail page; then the WebGL2 gate before any loop starts.
function boot(): void {
  injectAppStyle();
  installErrorHandlers();
  try {
    Hf();
    installDomI18n();
    settings = createSettings(params.quality ?? undefined);
    audio = zT();
  } catch (err) {
    console.error("[moba] init failed", err);
    const text = formatError(err);
    errorLog.push(text);
    // s1-equivalent: the original sets its boot marker on the failure page
    // too (catch runs i.push + s1 + the page dialog).
    (window as unknown as { __portReady: boolean }).__portReady = true;
    showInitFailPage(text);
    return;
  }
  applyVolumes();
  settings.subscribe(applyVolumes);
  booted = true;
  // Original's watchdog marker (__mobaBooted equivalent); boot-bench reads it.
  (window as unknown as { __portReady: boolean }).__portReady = true;
  exposeDebugHandle();
  F();
}

boot();
