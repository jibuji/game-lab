import { parseYaml } from "./yaml-parse.js";

// Lets game modules import a .yml data file directly:
//   import T from "./lib/data/tank.yml"   ->  const T = <parsed object>
// and a .scene placement file:
//   import cells from "./cells/x0z0.scene"  ->  { header, objects }
// Both are served through the module graph, so they hot-reload with the rest of the tree.
export function yaml() {
  return {
    name: "tank-rally-yaml",
    enforce: "pre",

    // A .yml data file becomes a module whose default export is the parsed value.
    transform(code, id) {
      const [file] = id.split("?");
      if (!file.endsWith(".yml") && !file.endsWith(".yaml")) return null;
      let data;
      try {
        data = parseYaml(code);
      } catch (e) {
        this.error(`YAML parse failed in ${file}: ${e.message}`);
        return null;
      }
      return {
        code: `export default ${JSON.stringify(data ?? null)};`,
        map: null,
      };
    },
  };
}
