// Adapter between the HUD context (FG's `l`, which nests command/peek/ground
// access under `host`) and the flattened MinimapHost the ported minimap
// (src/view/minimap.ts) expects. Also adapts the (ctx, dt) update signature
// FG's update fan-out uses to the minimap's update(now), and injects the
// sf-hud-mini CSS that the original mG used to own.
import { mG, type MinimapHost, type MinimapStateLike } from "../view/minimap";
import { Zn } from "./generated/uiKit";
import { hG } from "./generated/hudB";

export interface HudCtxLike {
  state: MinimapStateLike;
  team: number;
  now: number;
  inputBlocked(): boolean;
  host: {
    command(cmd: { type: string } & Record<string, unknown>): void;
    setCameraPeek(pos: { x: number; y: number } | null): void;
    screenToGround(x: number, y: number): { x: number; y: number } | null;
    portrait(heroId: string): string;
  };
}

export function hudMini(n: HudCtxLike): {
  el: HTMLDivElement;
  setGuide(target: { x: number; y: number } | null): void;
  update(ctx: unknown, dt: number): void;
  handleEvent(ev: { type: string } & Record<string, unknown>, ctx: unknown): void;
  dispose(): void;
} {
  Zn("sf-hud-mini", hG);
  const host: MinimapHost = {
    get state() {
      return n.state;
    },
    team: n.team,
    get now() {
      return n.now;
    },
    inputBlocked: () => n.inputBlocked(),
    command: (cmd) => n.host.command(cmd),
    setCameraPeek: (pos) => n.host.setCameraPeek(pos),
    screenToGround: (x, y) => n.host.screenToGround(x, y),
    portrait: (heroId) => n.host.portrait(heroId),
  };
  const mini = mG(host);
  return {
    el: mini.el,
    setGuide: (t) => mini.setGuide(t),
    update: (_ctx, _dt) => mini.update(host.now),
    handleEvent: (ev) => mini.handleEvent(ev, host),
    dispose: () => mini.dispose(),
  };
}
