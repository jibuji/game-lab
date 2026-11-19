// View assembly qM (29078): engine + layer groups + frame record + unitQuery +
// camera coupling. Port of the original context shape.
import { Group, Scene } from "three";
import { RI } from "./engine";
import type { QualityName } from "./quality";
import type { RI as RIClass } from "./engine";
import type { WL } from "./camera";
import type { sI } from "./lights";
import type { GradeParams } from "./post";
import type { iI } from "./lightTint";
import type { FrameRecord, LayerGroups, UnitQuery, ViewModule } from "./types";
import type { TerrainStateLike } from "./types";

export type { FrameRecord, LayerGroups, UnitQuery, ViewModule } from "./types";

// LI (29009): pick-up height per unit kind.
export function unitHeight(unit: { kind: string; minionType?: string; radius: number }): number {
  switch (unit.kind) {
    case "hero":
      return 2.5;
    case "minion":
      return unit.minionType === "super" || unit.minionType === "siege" ? 2 : 1.5;
    case "tower":
      return 8;
    case "core":
      return 7;
    case "monster":
      return 1.2 + unit.radius * 1.6;
    default:
      return 2;
  }
}

export const defaultTerrain = {
  heightAt: (): number => 0,
  waterLevel: 0,
  inWater: (): boolean => false,
};

export interface ViewContext {
  renderer: WebGLRendererLike;
  scene: Scene;
  camera: WL["camera"];
  rig: WL;
  lights: sI;
  lightTint: iI;
  grade: GradeParams;
  layers: LayerGroups;
  map: TerrainStateLike["map"];
  container: HTMLElement;
  overlayRoot: HTMLDivElement;
  viewport: { width: number; height: number; dpr: number };
  quality: QualityName;
  settings: { groundDetail: number } & Record<string, unknown>;
  frame: FrameRecord;
  unitQuery: UnitQuery;
  terrain: { heightAt(x: number, y: number): number; waterLevel: number; inWater(x: number, y: number): boolean };
  setUnitQuery(q: UnitQuery): void;
  worldToScreen(
    x: number,
    y: number,
    z: number,
    out: { x: number; y: number; visible: boolean },
  ): { x: number; y: number; visible: boolean };
  screenToGround(x: number, y: number): { x: number; y: number } | null;
  getModule(name: string): ViewModule | undefined;
  modules: ViewModule[];
  isDisposed(): boolean;
  dispose(): void;
  update(dt: number, alpha: number, events: unknown[]): void;
  engine: RIClass;
  getStats(): { fps: number; drawCalls: number; triangles: number };
  prewarm(): void;
  prewarmStages(): Generator<number, void, void>;
}

type WebGLRendererLike = { capabilities: { getMaxAnisotropy(): number } } & Record<string, unknown>;

interface AimTarget {
  kind: "position" | "direction" | "self" | "target";
  pointer?: boolean;
  pos?: { x: number; y: number };
  dir?: { x: number; y: number };
  range?: number;
  radius?: number;
}

export function qM(
  container: HTMLElement,
  state: TerrainStateLike,
  opts: { quality: QualityName; headless?: boolean },
): { ctx: ViewContext; api: ViewContext } {
  if (getComputedStyle(container).position === "static") container.style.position = "relative";
  const engine = new RI(container, opts.quality, { headless: opts.headless });
  const overlayRoot = document.createElement("div");
  overlayRoot.style.cssText =
    "position:absolute;left:0;top:0;width:100%;height:100%;overflow:hidden;pointer-events:none;";
  container.appendChild(overlayRoot);
  const layers: LayerGroups = {
    terrain: new Group(),
    units: new Group(),
    fx: new Group(),
  };
  layers.terrain.name = "terrain";
  layers.units.name = "units";
  layers.fx.name = "fx";
  engine.scene.add(layers.terrain, layers.units, layers.fx);

  const findPlayer = (s: TerrainStateLike) => s.heroes.find((h) => h.id === s.playerId) ?? null;

  const frame: FrameRecord = {
    state,
    alpha: 1,
    dt: 0,
    time: 0,
    frame: 0,
    playerTeam: findPlayer(state)?.team ?? 0,
  };

  // unitQuery: interpolated positions from the live state (29078).
  const cache = new Map<number, TerrainStateLike["units"][number]>();
  let cacheFrame = -1;
  const unitById = (id: number): TerrainStateLike["units"][number] | undefined => {
    if (cacheFrame !== frame.frame) {
      cache.clear();
      for (const u of frame.state.units) cache.set(u.id, u);
      cacheFrame = frame.frame;
    }
    return cache.get(id);
  };
  const unitQuery: UnitQuery = {
    getPosition(id, out) {
      const u = unitById(id);
      if (!u) return false;
      const a = frame.alpha;
      out.set(u.prevPos.x + (u.pos.x - u.prevPos.x) * a, 0, u.prevPos.y + (u.pos.y - u.prevPos.y) * a);
      return true;
    },
    getHeight(id) {
      const u = unitById(id);
      return u ? unitHeight(u) : 2;
    },
  };

  const modules: ViewModule[] = [];
  let disposed = false;
  const ctx: ViewContext = {
    renderer: engine.renderer as never,
    scene: engine.scene,
    camera: engine.rig.camera,
    rig: engine.rig,
    lights: engine.lights,
    lightTint: engine.lightTint,
    grade: engine.grade,
    layers,
    map: state.map,
    container,
    overlayRoot,
    viewport: engine.viewport,
    quality: engine.quality,
    settings: engine.settings as never,
    frame,
    unitQuery,
    terrain: defaultTerrain,
    setUnitQuery(q) {
      ctx.unitQuery = q;
    },
    worldToScreen: (x, y, z, out) => engine.worldToScreen(x, y, z, out),
    screenToGround: (x, y) => engine.screenToGround(x, y),
    getModule(name) {
      return modules.find((m) => m.name === name);
    },
    modules,
    isDisposed: () => disposed,
    dispose: () => {
      if (disposed) return;
      disposed = true;
      for (const m of [...modules]) m.dispose?.();
      engine.dispose();
      overlayRoot.remove();
    },
  update: () => {},
  engine,
  getStats: () => engine.getStats(),
  prewarm: () => {
    // A() (29277): run each module's prewarm + one update, then engine prewarm.
    const cancels: (() => void)[] = [];
    for (const m of modules) {
      const cancel = (m as { prewarm?: () => (() => void) | void }).prewarm?.();
      if (cancel) cancels.push(cancel);
    }
    try {
      for (const m of modules) m.update?.(frame);
      engine.prewarm();
    } finally {
      for (const c of cancels) c();
    }
  },
  prewarmStages: function* (): Generator<number, void, void> {
    // I() (29288): module prewarms + updates, then the engine's staged compile.
    const cancels: (() => void)[] = [];
    for (const m of modules) {
      const cancel = (m as { prewarm?: () => (() => void) | void }).prewarm?.();
      if (cancel) cancels.push(cancel);
    }
    try {
      for (const m of modules) m.update?.(frame);
      yield 0.06;
      const stages = engine.prewarmStages();
      for (;;) {
        const r = stages.next();
        if (r.done) break;
        yield 0.06 + 0.94 * r.value;
      }
    } finally {
      for (const c of cancels) c();
    }
  },
};

  const bound = state.map.bound;
  engine.rig.bounds = { minX: -bound, maxX: bound, minZ: -bound, maxZ: bound };
  engine.onQualityChanged = (q) => {
    for (const m of modules) m.setQuality?.(q);
  };
  engine.onResized = () => {
    for (const m of modules) m.resize?.(engine.viewport);
  };
  engine.onContextRestored = () => {
    disposed = false;
  };

  // Camera follows the interpolated player hero position (w 29215).
  const followPlayer = (s: TerrainStateLike, alpha: number): void => {
    const hero = findPlayer(s);
    if (hero)
      engine.rig.setFollow(
        hero.prevPos.x + (hero.pos.x - hero.prevPos.x) * alpha,
        hero.prevPos.y + (hero.pos.y - hero.prevPos.y) * alpha,
      );
  };
  followPlayer(state, 1);
  engine.rig.update(0);

  // Tall-focus scan E (29235): pull the camera up while a large monster is
  // near the player. Once engaged the scan radius widens (9.5 → 11.5) so
  // the focus does not flicker at the boundary.
  let tallOn = false;
  const scanTallFocus = (s: TerrainStateLike): void => {
    const B = findPlayer(s);
    let G = 0;
    if (B && B.alive) {
      const q = tallOn ? 11.5 : 9.5;
      for (const et of s.units) {
        if (et.kind !== "monster" || !et.alive || et.radius < 1.8 || !et.visible[frame.playerTeam]) continue;
        const ct = et.pos.y - B.pos.y;
        if (ct < 3 && Math.hypot(et.pos.x - B.pos.x, ct) < q)
          G = Math.max(G, et.radius >= 2.3 ? 1.5 : 1);
      }
    }
    tallOn = G > 0;
    engine.rig.setTallFocus(G);
  };

  // update entry P (29240): tick modules then render.
  ctx.update = (dt, alpha, events) => {
    if (disposed) return;
    // Original P() clamps the view dt to [0, .1] before any use (29322).
    dt = Math.min(Math.max(dt, 0), 0.1);
    frame.alpha = alpha;
    frame.dt = dt;
    frame.time += dt;
    frame.frame++;
    frame.playerTeam = findPlayer(frame.state)?.team ?? 0;
    followPlayer(frame.state, alpha);
    scanTallFocus(frame.state);
    engine.updateCamera(dt);
    for (const m of modules) m.update?.(frame);
    engine.render(dt);
    void events;
  };

  void (0 as unknown as AimTarget);
  return { ctx, api: ctx };
}
