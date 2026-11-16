// Scenery kit wrapper CN (39673) + gate kit pair (w_ 39838).
import { BufferGeometry } from "three";
import {
  c2, willow, farTree, pine, shrub,
  rock, crystal, pillar, mushroom, bracket,
  lantern, fern, vine, drape, reed,
  flower, tuft, banner, brazier, brazierCrystal,
  ruinStone, lilyPad, lotusBud, w_,
} from "./scenery";
import { Ht, yt } from "../util";
import { Yt } from "../palette";

export interface SceneryKit {
  trees: BufferGeometry[];
  accentTrees: BufferGeometry[];
  willows: BufferGeometry[];
  farTrees: BufferGeometry[];
  pines: BufferGeometry[];
  shrubs: BufferGeometry[];
  rocks: BufferGeometry[];
  boulders: BufferGeometry[];
  crystals: BufferGeometry[];
  bigCrystals: BufferGeometry[];
  pillars: BufferGeometry[];
  tallPillars: BufferGeometry[];
  mushrooms: BufferGeometry[];
  brackets: BufferGeometry[];
  lanterns: BufferGeometry[];
  bells: BufferGeometry[];
  ferns: BufferGeometry[];
  vines: BufferGeometry[];
  drapes: BufferGeometry[];
  reeds: BufferGeometry[];
  flowers: BufferGeometry[];
  tufts: BufferGeometry[];
  ruinStones: BufferGeometry[];
  lilyPads: BufferGeometry[];
  lotusBud: BufferGeometry;
  banner: BufferGeometry;
  brazier: BufferGeometry;
  brazierCrystal: BufferGeometry;
  dispose(): void;
}

const n = (count: number, fn: (seed: number) => BufferGeometry, base: number): BufferGeometry[] =>
  Array.from({ length: count }, (_, i) => fn(base + i * 101));

// CN (39673): every scenery geometry, deterministic seeds.
export function sceneryKit(): SceneryKit {
  const kit = {
    trees: n(4, (s) => c2(s), 11),
    accentTrees: [c2(211, { dark: 12085892, mid: 15247800, light: 16770026 }), c2(223, { dark: 9071156, mid: 12884554, light: 15257742 })],
    willows: n(2, willow, 307),
    farTrees: n(3, farTree, 17),
    pines: n(3, pine, 23),
    shrubs: n(3, shrub, 37),
    rocks: n(4, (s) => rock(s, false), 41),
    boulders: n(3, (s) => rock(s, true), 53),
    crystals: n(3, (s) => crystal(s, false), 67),
    bigCrystals: n(2, (s) => crystal(s, true), 79),
    pillars: n(2, (s) => pillar(s, false), 83),
    tallPillars: n(2, (s) => pillar(s, true), 97),
    mushrooms: n(3, mushroom, 103),
    brackets: n(2, bracket, 109),
    lanterns: n(2, (s) => lantern(s, Ht(yt(Yt.env.amber), 1), [1, 0.5, 0.18], 1), 113),
    bells: n(2, (s) => lantern(s, [0.8, 0.8, 0.8], [1, 1, 1], 0.5, true), 211),
    ferns: n(3, fern, 157),
    vines: n(3, vine, 163),
    drapes: n(3, drape, 167),
    reeds: n(2, reed, 173),
    flowers: n(3, flower, 127),
    tufts: n(4, tuft, 131),
    ruinStones: n(3, ruinStone, 139),
    lilyPads: n(2, lilyPad, 149),
    lotusBud: lotusBud(),
    banner: banner(),
    brazier: brazier(),
    brazierCrystal: brazierCrystal(),
  };
  const all: BufferGeometry[] = [];
  for (const v of Object.values(kit)) if (Array.isArray(v)) all.push(...v); else all.push(v);
  return {
    ...(kit as unknown as SceneryKit),
    dispose: () => all.forEach((g) => g.dispose()),
  };
}

export type GateKitPair = ReturnType<typeof w_>;

// Gate kits for both teams.
export function gateKits(): [GateKitPair, GateKitPair] {
  return [w_(0), w_(1)];
}
