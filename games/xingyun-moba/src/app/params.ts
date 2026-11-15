// URL params (Hq 77383 + Bq 77374 + truthy helpers C1/l5 + default seed qq).
// Search params first, hash params as fallback (same semantics as the original).
export const Oq = 64;
export const HERO_IDS = ["panyue", "chijin", "xingli", "fengling", "yeque"] as const;
export type HeroId = (typeof HERO_IDS)[number];

export const C1 = (v: string | null): boolean => v !== null && v !== "0" && v !== "false" && v !== "off";
const l5 = (v: string | null): boolean | null => (v === null ? null : C1(v));

// Bq (77374): hash params — "demo" shorthand or a single flag or a query string.
function Bq(hash: string): URLSearchParams {
  const t = hash.replace(/^#/, "");
  if (t === "") return new URLSearchParams();
  if (t.includes("=") || t.includes("&")) return new URLSearchParams(t);
  const params = new URLSearchParams();
  if (t === "demo") {
    params.set("skipmenu", "1");
    params.set("auto", "1");
  } else params.set(t, "1");
  return params;
}

export interface AppParams {
  hero: HeroId | null;
  difficulty: "easy" | "normal" | "hard" | null;
  seed: number | null;
  skipMenu: boolean;
  auto: boolean;
  speed: number;
  quality: "low" | "medium" | "high" | null;
  showFps: boolean;
  autoBuy: boolean | null;
  tutorial: boolean | null;
  objectiveHints: boolean | null;
  script: string | null;
}

export function Hq(search: string, hash = ""): AppParams {
  const params = new URLSearchParams(search);
  const hashParams = Bq(hash);
  const get = (key: string): string | null => params.get(key) ?? hashParams.get(key);
  const hero = get("hero");
  const difficulty = get("difficulty");
  const quality = get("quality");
  let seed: number | null = null;
  const seedRaw = get("seed");
  if (seedRaw !== null && seedRaw.trim() !== "") {
    const n = Number(seedRaw);
    if (Number.isFinite(n)) seed = Math.floor(Math.abs(n)) >>> 0;
  }
  let speed = 1;
  const speedRaw = get("speed");
  if (speedRaw !== null) {
    const n = Number(speedRaw);
    if (Number.isFinite(n) && n > 0) speed = Math.min(Oq, Math.max(0.1, n));
  }
  return {
    hero: hero !== null && (HERO_IDS as readonly string[]).includes(hero) ? (hero as HeroId) : null,
    difficulty:
      difficulty === "easy" || difficulty === "normal" || difficulty === "hard" ? difficulty : null,
    seed,
    skipMenu: C1(get("skipmenu")),
    auto: C1(get("auto")),
    speed,
    quality:
      quality === "low" || quality === "medium" || quality === "high"
        ? (quality as "low" | "medium" | "high")
        : null,
    showFps: C1(get("fps")),
    autoBuy: l5(get("autobuy")),
    tutorial: l5(get("tutorial")),
    objectiveHints: l5(get("hints")),
    script: get("script"),
  };
}

// qq (77522): default seed mixed from Date.now and Math.random.
export function qq(): number {
  return ((Date.now() & 16777215) * 257 + Math.floor(Math.random() * 2147483647)) >>> 0;
}

// Extra debug params used by the port's capture rig (not in the original).
export function debugFlags(): { headless: boolean; topView: boolean; capture: boolean } {
  const params = new URLSearchParams(location.search);
  const flag = (key: string): boolean => C1(params.get(key));
  return {
    headless: flag("headless") || (typeof navigator !== "undefined" && navigator.webdriver === true),
    topView: flag("topview"),
    capture: flag("capture"),
  };
}
