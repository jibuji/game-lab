// Module factories for the pipeline [terrain, unitViews, fx, overlay] (U8 58842).
// Terrain is the staged generator from slice 6a1; units/fx/overlay are the
// mechanical ports (lB 57983, cz 36260, Nz 37225).
import { mU } from "./terrain";
import { lB } from "./units";
import { cz } from "./fx/fxkit";
import { Nz } from "./overlayGen";
import type { ModuleFactory } from "./modules";
import type { ViewContext } from "./context";

export const terrainModule: ModuleFactory = mU as unknown as ModuleFactory;

// lB (57983): per-model-key GPU-skinned instanced batches + per-unit puppets.
export const unitViewsModule: ModuleFactory = lB as unknown as ModuleFactory;

// cz (36260): fx kit + projectiles/areas/statuses/aim/ambience + event dispatch.
export const fxModule: ModuleFactory = cz as unknown as ModuleFactory;

// Nz (37225): 2D overlay canvas (hp bars / floaters / status marks).
export const overlayModule: ModuleFactory = Nz as unknown as ModuleFactory;

export const moduleFactories = (): ModuleFactory[] => [
  terrainModule,
  unitViewsModule,
  fxModule,
  overlayModule,
];

export type { ViewContext };
