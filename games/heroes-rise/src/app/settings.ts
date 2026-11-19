// Settings store: defaults dk + localStorage merge yH + persistence vH come
// from the generated settings model (bundle 61740-61766); this file ports the
// original's $q store (77498) — saved vs current with URL overrides — plus
// the app-shell subscriber fan-out (77663).
import { dk, yH, vH, ey } from "../ui/generated/hudData";
import { MI } from "../view/quality";
import { Hq } from "./params";

export type QualityName = "low" | "medium" | "high";

export interface Settings {
  quality: QualityName;
  masterVolume: number;
  sfxVolume: number;
  musicVolume: number;
  showFps: boolean;
  cameraShake: boolean;
  autoBuy: boolean;
  tutorial: boolean;
  objectiveHints: boolean;
}

export type SettingsOverride = Partial<Settings>;

/** Initial input mode (ey 61729): touch only when touch events + coarse pointer. */
export const detectInputMode = (): "touch" | "kbm" => ey() as "touch" | "kbm";

export const defaultSettings = (): Settings => ({ ...dk }) as Settings;

// $q (77498): saved store + per-session URL overrides + persistence callback.
function $q(n: Settings, t: SettingsOverride, e: (saved: Settings) => void): {
  current: Settings;
  saved: Settings;
  update(o: SettingsOverride): void;
} {
  const s: Settings = { ...n };
  const i: SettingsOverride = {};
  for (const o of Object.keys(t) as (keyof Settings)[]) {
    const r = t[o];
    if (r !== undefined) (i as unknown as Record<string, unknown>)[o] = r;
  }
  const a: Settings = { ...s, ...i };
  return {
    current: a,
    saved: s,
    update(o: SettingsOverride) {
      for (const r of Object.keys(o) as (keyof Settings)[]) {
        const l = o[r];
        if (l !== undefined) {
          (s as unknown as Record<string, unknown>)[r] = l;
          delete (i as unknown as Record<string, unknown>)[r];
        }
      }
      Object.assign(a, s, i);
      e({ ...s });
    },
  };
}

export interface SettingsStore {
  getSettings(): Settings;
  updateSettings(partial: SettingsOverride): void;
  subscribe(fn: (partial: SettingsOverride) => void): () => void;
  store: ReturnType<typeof $q>;
}

// App shell wiring (77629-77667): defaults from yH(localStorage over dk) with
// quality auto-detect, URL overrides on top, persistence via vH.
export function createSettings(qualityOverride?: QualityName): SettingsStore {
  const params = Hq(location.search, location.hash);
  const overrides: SettingsOverride = {};
  if (params.quality) overrides.quality = params.quality;
  if (params.showFps) overrides.showFps = true;
  if (params.autoBuy !== null) overrides.autoBuy = params.autoBuy;
  if (params.tutorial !== null) overrides.tutorial = params.tutorial;
  if (params.objectiveHints !== null) overrides.objectiveHints = params.objectiveHints;
  const store = $q(yH({ quality: qualityOverride ?? MI() }), overrides, vH);
  // Subscribers get the update partial (original onSettings fans `lt` out),
  // so each side effect can gate on `lt.key !== void 0`.
  const subscribers = new Set<(partial: SettingsOverride) => void>();
  return {
    getSettings: () => store.current,
    updateSettings(partial) {
      store.update(partial);
      for (const fn of subscribers) fn(partial);
    },
    subscribe(fn) {
      subscribers.add(fn);
      return () => subscribers.delete(fn);
    },
    store,
  };
}
