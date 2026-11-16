// u8 (bundle 37494) equivalent: the schematic map summary the controls-help
// "怎么赢" tab draws. The original assembles it from the terrain geometry
// tables (37304-37508); the port reads the same fields from src/data/map.json
// (bound/lanes/towers/bases/camps/river are one dataset in both).
import { map } from "../data/index";

export function u8(): typeof map {
  return map;
}
