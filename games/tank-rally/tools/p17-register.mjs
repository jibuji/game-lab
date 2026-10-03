// p17-register.mjs — installs the yaml/builtin loader before the entry module runs.
//   node --import ./tools/p17-register.mjs tools/p17-sim.mjs
import { register } from "node:module";
register("./p17-loader.mjs", import.meta.url);
