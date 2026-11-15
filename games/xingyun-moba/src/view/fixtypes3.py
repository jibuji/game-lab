import io

# ---------- cliffs.ts: groove loop reads OutlinePoint .z, pushes plain pts ----------
p = "terrain/cliffs.ts"
s = io.open(p, encoding="utf-8").read()
s = s.replace("      const dPrev = Math.hypot(p.x - prev.x, p.y - prev.y) || 1;\n      const dNext = Math.hypot(next.x - p.x, next.y - p.y) || 1;",
              "      const dPrev = Math.hypot(p.x - prev.x, p.z - prev.z) || 1;\n      const dNext = Math.hypot(next.x - p.x, next.z - p.z) || 1;")
s = s.replace("      points.push({ x: p.x + ((prev.x - p.x) / dPrev) * insetP, y: p.y + ((prev.y - p.y) / dPrev) * insetP });",
              "      points.push({ x: p.x + ((prev.x - p.x) / dPrev) * insetP, y: p.z + ((prev.z - p.z) / dPrev) * insetP });")
s = s.replace("      points.push({ x: p.x, y: p.y });\n      marks.push({ col, groove: 1, niche: 0 });",
              "      points.push({ x: p.x, y: p.z });\n      marks.push({ col, groove: 1, niche: 0 });")
s = s.replace("      points.push({ x: p.x + ((next.x - p.x) / dNext) * insetN, y: p.y + ((next.y - p.y) / dNext) * insetN });",
              "      points.push({ x: p.x + ((next.x - p.x) / dNext) * insetN, y: p.z + ((next.z - p.z) / dNext) * insetN });")
s = s.replace("    } else {\n      points.push({ x: p.x, y: p.y });",
              "    } else {\n      points.push({ x: p.x, y: p.z });")
io.open(p, "w", encoding="utf-8", newline="\n").write(s)

# ---------- index.ts: proper typing for props/motes/fogs, group add, nb ----------
p = "terrain/index.ts"
s = io.open(p, encoding="utf-8").read()
s = s.replace('import type { iI } from "../lightTint";', 'import type { iI } from "../lightTint";\nvoid 0;')
s = s.replace("import { as, mf, KL, Yt } from \"../palette\";", "import { as, mf, KL, Yt } from \"../palette\";\nvoid nb;")
s = s.replace('import type { QualitySettings } from "../quality";',
              'import type { QualitySettings } from "../quality";\nimport type { PropsSinkLite } from "./terrainMap";')
s = s.replace('import { sceneryKit, gateKits, type SceneryKit } from "./kit";',
              'import { sceneryKit, gateKits, type SceneryKit } from "./kit";\nimport type { MoteSource as MoteSrc } from "./atmos";')
s = s.replace('import { sN, jF, oU, type MoteSource } from "./atmos";',
              'import { sN, jF, oU, type MoteSource, type AtmosSpec } from "./atmos";')
s = s.replace("""  const propGrid = new BuilderGrid(32);
  const props = { glows: [], aoBlobs: [], casters: [], ripples: [] };
  const motes: MoteSource[] = [];
  const fogs: AtmosSpecLike[] = [];
  const claims = new QN(8);
  _F(propGrid as never, kit as never, ctx, cliffs, props as never, claims, motes as never, fogs as never);""",
"""  const propGrid = new BuilderGrid(32);
  const props: PropsSinkLite & { glows: { x: number; z: number; y: number; r: number; color: [number, number, number] }[] } = {
    glows: [],
    aoBlobs: [],
    casters: [],
    ripples: [],
  };
  const motes: MoteSource[] = [];
  const fogs: AtmosSpec[] = [];
  const claims = new QN(8);
  _F(propGrid, kit as never, ctx, cliffs, props, claims, motes, fogs);""")
s = s.replace("""    gates,
    ctx,
    borderField,
    props as never,
    claims,
    motes as never,
    cliffs,
    fogs as never,
  );""", """    gates,
    ctx,
    borderField,
    props,
    claims,
    motes,
    cliffs,
    fogs,
  );""")
s = s.replace("""  eU(
    propGrid as never,
    { watcher: ruins.watcher, steles: ruins.steles, fallenSteles: ruins.fallenSteles, starLamp: ruins.starLamp, inlayArcs: ruins.inlayArcs, mooringPosts: ruins.mooringPosts, flag: ruins.flag } as never,
    ctx,
    cliffs,
    props as never,
    claims,
    motes as never,
  );""", """  eU(
    propGrid,
    { watcher: ruins.watcher, steles: ruins.steles, fallenSteles: ruins.fallenSteles, starLamp: ruins.starLamp, inlayArcs: ruins.inlayArcs, mooringPosts: ruins.mooringPosts, flag: ruins.flag },
    ctx,
    cliffs,
    props,
    claims,
    motes,
  );""")
s = s.replace("  counts.curbs = cN(propGrid as never, ctx);", "  counts.curbs = cN(propGrid, ctx);")
s = s.replace("  JN(propGrid as never, kit as never, ctx, cliffs, props as never, claims);",
              "  JN(propGrid, kit, ctx, cliffs, props, claims);")
s = s.replace("  tF(propGrid as never, kit as never, ctx, 1, props as never, claims);",
              "  tF(propGrid, kit, ctx, 1, props, claims);")
s = s.replace("  cF(propGrid as never, kit as never, ctx, borderField, props as never);",
              "  cF(propGrid, kit, ctx, borderField, props);")
s = s.replace("  layer.add(hF(ctx, noise, props as never));", "  layer.add(hF(ctx, noise, props));")
s = s.replace("  lU(view.lightTint, ctx, props as never);", "  lU(view.lightTint, ctx, props);")
s = s.replace("  const atmos = sN(ctx, cliffs, fogs as never, noise, settings);", "  const atmos = sN(ctx, cliffs, fogs, noise, settings);")
# group add wrappers
s = s.replace("""  const cliffGroup = new Group();
  cliffGroup.name = "cliffs";
  layer.add(cliffGroup);""", """  const cliffGroup = new Group();
  cliffGroup.name = "cliffs";
  layer.add(cliffGroup);
  const addObj = (parent: Group, obj: unknown): void => parent.add(obj as never);""")
s = s.replace("  trackMesh(cliffGrid.build(cliffMat, cliffMat, cliffGroup, \"cliff\", uU) as Mesh[]);",
              "  trackMesh(cliffGrid.build(cliffMat, cliffMat, { add: (m) => addObj(cliffGroup, m) }, \"cliff\", uU));")
s = s.replace("  trackMesh(lF(ctx, borderField, borderGroup, cliffMat) as Mesh[]);",
              "  trackMesh(lF(ctx, borderField, { add: (m) => addObj(borderGroup, m) }, cliffMat));")
s = s.replace("  trackMesh(propGrid.build(sceneryMat, canopyMat, sceneryGroup, \"scenery\") as Mesh[]);",
              "  trackMesh(propGrid.build(sceneryMat, canopyMat, { add: (m) => addObj(sceneryGroup, m) }, \"scenery\"));")
# lU nb void removal
s = s.replace("  tint.bake();\n  void nb;\n}", "  tint.bake();\n}")
s = s.replace("import { as, mf, KL, Yt } from \"../palette\";\nvoid nb;", "import { as, mf, KL, Yt } from \"../palette\";")
s = s.replace('import type { iI } from "../lightTint";\nvoid 0;', 'import type { iI } from "../lightTint";')
s = s.replace("  for (const glow of props.glows)\n    if (glow.r >= 1.2)", "  for (const glow of props.glows)\n    if (glow.r >= 1.2)")
# lU props glows typing: use props directly
s = s.replace("""function lU(tint: iI, ctx: qz, props: { glows: { x: number; z: number; r: number; color: [number, number, number] }[]; casters: { x: number; z: number; radius: number }[] }): void {""",
"""function lU(tint: iI, ctx: qz, props: PropsSinkLite): void {""")
# remove AtmosSpecLike interface (now using AtmosSpec)
s = s.replace("""interface AtmosSpecLike {
  kind: string;
  x: number;
  y: number;
  z: number;
  width?: number;
  length?: number;
  color: [number, number, number];
  alpha: number;
}

""", "")
io.open(p, "w", encoding="utf-8", newline="\n").write(s)

# ---------- main.ts: viewState lanes conversion ----------
p = "main.ts"
s = io.open(p, encoding="utf-8").read()
s = s.replace('import type { ViewContext } from "./view/context";',
              'import type { ViewContext } from "./view/context";\nimport type { TerrainStateLike } from "./view/types";')
s = s.replace("""  const state = sim.state;
  loader.setProgress(0.12, "铺展星陨高原…");""", """  const state = sim.state;
  // The view consumes a plain-map view of the sim state (Lane objects → pts).
  const viewState = {
    ...(state as unknown as TerrainStateLike),
    map: {
      ...state.map,
      lanes: {
        top: state.map.lanes.top.pts,
        mid: state.map.lanes.mid.pts,
        bot: state.map.lanes.bot.pts,
      },
    } as unknown as TerrainStateLike["map"],
  };
  loader.setProgress(0.12, "铺展星陨高原…");""")
s = s.replace("""  const view = await PI(
    stage,
    state,""", """  const view = await PI(
    stage,
    viewState,""")
s = s.replace("""      events: (events) => {
        for (const m of view.modules) m.handleEvents?.(events as SimEvent[], state);
      },
      frame: (info) => {
        view.frame.time = state.time;
        view.update(info.dt, info.alpha, []);
        if (state.over && (state.endTime ?? 0) + 2.6 <= state.time) loop.stop();
      },""", """      events: (events) => {
        for (const m of view.modules) m.handleEvents?.(events as SimEvent[], viewState);
      },
      frame: (info) => {
        view.frame.time = state.time;
        view.update(info.dt, info.alpha, []);
        if (state.over && (state.endTime ?? 0) + 2.6 <= state.time) loop.stop();
      },""")
s = s.replace("  view.frame.state = state;\n  loop.start();", "  view.frame.state = viewState;\n  loop.start();")
io.open(p, "w", encoding="utf-8", newline="\n").write(s)

# ---------- modules.ts: accept TerrainStateLike ----------
p = "modules.ts"
s = io.open(p, encoding="utf-8").read()
s = s.replace('import type { TerrainState } from "./terrain";', 'import type { TerrainStateLike } from "./types";')
s = s.replace("  state: TerrainState,", "  state: TerrainStateLike,")
io.open(p, "w", encoding="utf-8", newline="\n").write(s)

print("ok")
