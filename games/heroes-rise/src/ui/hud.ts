// Typed facade over the generated HUD root (FG 68927): the host contract is
// the original's ct (77171) — command → sim dispatcher, setAim → fx module,
// setPaused → loop, audio → director stub until slice 7.
import { FG } from "./generated/hudC";
import type { Settings } from "../app/settings";

export interface HudAvoidRect {
  left: number;
  top: number;
  right: number;
  bottom: number;
}

export interface HudHost {
  command(cmd: { type: string } & Record<string, unknown>): void;
  setAim(aim: unknown): void;
  screenToGround(x: number, y: number): { x: number; y: number } | null;
  worldToScreen(pos: { x: number; y: number }, height?: number): { x: number; y: number; visible: boolean };
  pickUnit(x: number, y: number): number;
  setCameraPeek(pos: { x: number; y: number } | null): void;
  setPaused(paused: boolean): void;
  quit(): void;
  getSettings(): Settings;
  updateSettings(partial: Partial<Settings>): void;
  getFps(): number;
  audio: { ui(kind: string): void; unlock(): void };
  portrait(heroId: string): string;
  setOverlayAvoid?(rects: HudAvoidRect[] | null): void;
}

export interface HudOpts {
  dimTarget?: HTMLElement | null;
  onDeathChange?(dead: boolean): void;
  inputEnabled?: boolean;
  input?: "touch" | "kbm" | null;
  tipsSeconds?: number;
  autoPause?: boolean;
}

export interface HudRoot {
  el: HTMLDivElement;
  update(state: unknown, dt: number): void;
  handleEvents(events: unknown[], state: unknown): void;
  dispose(): void;
  setShopOpen(v: boolean): void;
  setScoreboardOpen(v: boolean): void;
  openSettings(): void;
  announce(key: string, team: number, unitId: number, victimId: number): void;
  getInputMode(): string;
  setInputEnabled(v: boolean): void;
  setProfiling(v: boolean): void;
  coach: { restartGuide(): void; debug(): void };
  getProfile(): unknown[];
}

export function createHud(
  container: HTMLElement,
  host: HudHost,
  state: unknown,
  opts: HudOpts = {},
): HudRoot {
  return FG(container, host as never, state, opts as never) as HudRoot;
}
