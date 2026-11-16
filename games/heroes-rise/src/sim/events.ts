import type { Sim, SimEvent, Vec } from "./types";

export const EVENT_CAP = 5e4;

export function emit(sim: Sim, e: SimEvent): void {
  const events = sim.events;
  if (events.length >= EVENT_CAP) events.length = 0;
  events.push(e);
}

export function fx(sim: Sim, key: string, pos: Vec, team: number, extra?: Record<string, unknown>): void {
  emit(sim, { type: "fx", key, pos: { x: pos.x, y: pos.y }, team, ...extra });
}

export function drainEvents(sim: Sim): SimEvent[] {
  const events = sim.events;
  sim.events = [];
  return events;
}
