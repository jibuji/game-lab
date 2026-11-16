// Shared view-layer types (kept free of imports to avoid module cycles).
import type { Group, Vector3 } from "three";
import type { QualitySettings } from "./quality";

export interface LayerGroups {
  terrain: Group;
  units: Group;
  fx: Group;
}

export interface SimUnitLite {
  id: number;
  kind: string;
  team: number;
  alive: boolean;
  pos: { x: number; y: number };
  prevPos: { x: number; y: number };
  radius: number;
  bushId: number;
  visible: [boolean, boolean];
  minionType?: string;
  monsterType?: string;
}

export interface TerrainStateLike {
  map: {
    bound: number;
    half: number;
    lanes: Record<string, { x: number; y: number }[]>;
    laneWidth: number;
    river: { x: number; y: number }[];
    riverWidth: number;
    walls: { x: number; y: number }[][];
    bushes: { x: number; y: number }[][];
    bases: {
      team: number;
      core: { x: number; y: number };
      fountain: { x: number; y: number };
      fountainRadius: number;
      area: { x: number; y: number }[];
    }[];
    towers: { team: number; lane: string; tier: number; pos: { x: number; y: number } }[];
    camps: {
      id: number;
      side: number;
      monsterType: string;
      pos: { x: number; y: number };
      spawns: { x: number; y: number }[];
      firstSpawn: number;
      respawn: number;
    }[];
  };
  units: SimUnitLite[];
  heroes: SimUnitLite[];
  playerId: number;
}

export interface FrameRecord {
  state: TerrainStateLike;
  alpha: number;
  dt: number;
  time: number;
  frame: number;
  playerTeam: number;
}

export interface UnitQuery {
  getPosition(id: number, out: Vector3): boolean;
  getHeight(id: number): number;
}

export interface ViewModule {
  name: string;
  update?(frame: FrameRecord): void;
  setQuality?(q: QualitySettings): void;
  resize?(viewport: { width: number; height: number; dpr: number }): void;
  handleEvents?(events: unknown[], state: TerrainStateLike): void;
  dispose?(): void;
}
