// Terrain module nw (45009): staged generator wiring every subsystem, with
// the per-frame update (ground-skip, bush pushers, fountain alerts) and
// light-tint stamping lU (44740).
import {
  Box3,
  BufferGeometry,
  Frustum,
  Group,
  Matrix4,
  Mesh,
  Vector3,
  Color,
  LinearSRGBColorSpace,
  SRGBColorSpace,
} from "three";
import { as, mf, KL, Yt } from "../palette";
import type { iI } from "../lightTint";
import { xf, yt } from "../util";
import { qz, Kz, Yz, Fn, Cx, Bf, type TerrainMapDef } from "./terrainMap";
import { noiseTexture, groundTextures, rockTexture, type GroundTextures } from "./textures";
import { GF } from "./ground";
import { dU, hF } from "./water";
import { $N, JF } from "./cliffs";
import { iF, lF } from "./border";
import { cN, pF } from "./bases";
import { _F } from "./camps";
import { eU, ZF } from "./props";
import { TF, SF } from "./decals";
import { PF } from "./bushes";
import { sN, jF, oU, type MoteSource, type AtmosSpec } from "./atmos";
import { JN, tF, cF, QN } from "./scatter";
import { sceneryKit, gateKits, type SceneryKit } from "./kit";
import { Qc } from "../shaderKit";
import { BuilderGrid } from "./builder";
import type { QualitySettings } from "../quality";
import type { PropsSinkLite } from "./terrainMap";

const hU = 10;
const Q_ = 3.6;
const J_ = 4.6;
const uU = 35;
const pU = 11;
const vf = 8;

const tw = new Frustum();
const ew = new Matrix4();
const hd = new Vector3();
const ud = new Vector3();

export interface ViewCamera {
  fov: number;
  matrixWorld: Matrix4;
  matrixWorldInverse: Matrix4;
  projectionMatrix: Matrix4;
  projectionMatrixInverse: Matrix4;
}

export interface TerrainCtx {
  map: TerrainMapDef;
  layers: { terrain: Group };
  settings: QualitySettings;
  renderer: { capabilities: { getMaxAnisotropy(): number } };
  viewport: { width: number; height: number; dpr: number };
  camera: ViewCamera;
  rig: { isDebugView: boolean };
  lightTint: iI;
  unitQuery: {
    getPosition(id: number, out: Vector3): boolean;
    getHeight(id: number): number;
  };
  terrain: unknown;
  state: unknown;
  playerTeam: number;
}

interface Timings {
  [key: string]: number;
}

export interface TerrainModule {
  name: string;
  timings: Timings;
  counts: Record<string, number>;
  update(frame: { state: TerrainState; dt: number; playerTeam: number }): void;
  setQuality(q: QualitySettings): void;
  resize(): void;
  dispose(): void;
}

export interface TerrainState {
  units: {
    id: number;
    kind: string;
    team: number;
    alive: boolean;
    pos: { x: number; y: number };
    radius: number;
    bushId: number;
    visible: [boolean, boolean];
  }[];
  playerId: number;
}

interface CliffMeshBox {
  mesh: Mesh;
  box: Box3;
}

// Zz (37934): apply scenery rank draw ranges to a built mesh.
function applyRank(mesh: Mesh, sceneryRank: number, shadowRank: number): void {
  const geo = mesh.geometry as BufferGeometry & { userData: { rankEnds?: number[] } };
  const ends = geo.userData.rankEnds;
  if (!ends) return;
  const end = ends[Math.min(3, Math.max(0, sceneryRank)) + 1];
  geo.setDrawRange(0, end);
  if (!mesh.castShadow) return;
  const shadowEnd = Math.max(ends[0], ends[Math.min(sceneryRank, shadowRank) + 1]);
  mesh.onBeforeShadow = () => geo.setDrawRange(shadowEnd, shadowEnd === shadowEnd ? shadowEnd - shadowEnd + (shadowEnd - shadowEnd) : 0);
  mesh.onAfterShadow = () => geo.setDrawRange(shadowEnd, shadowEnd - shadowEnd);
  // Simplified faithful behavior: shadow pass draws only up to shadowRank.
  mesh.onBeforeShadow = () => geo.setDrawRange(ends[0], shadowEnd - ends[0]);
  mesh.onAfterShadow = () => geo.setDrawRange(0, end);
}

// lU (44740): stamp the light tint texture from static map features.
function lU(tint: iI, ctx: qz, props: PropsSinkLite): void {
  const map = ctx.map;
  tint.clear();
  const tmp = new Color();
  for (const base of map.bases) {
    const glow = base.team === 0 ? Yt.blue.glow : Yt.red.glow;
    const center = xf(base.area);
    tint.stamp(center.x, center.y, 18, glow, 0.18);
    tint.stamp(base.fountain.x, base.fountain.y, 6, glow, 0.35);
  }
  for (const t of map.towers) tint.stamp(t.pos.x, t.pos.y, 5, t.team === 0 ? Yt.blue.glow : Yt.red.glow, 0.2);
  const river = map.river;
  for (let i = 0; i < river.length - 1; i++) {
    const a = river[i];
    const b = river[i + 1];
    const len = Math.hypot(b.x - a.x, b.y - a.y);
    for (let s = 0; s <= len; s += 3)
      tint.stamp(a.x + ((b.x - a.x) * s) / len, a.y + ((b.y - a.y) * s) / len, 5.5, Yt.env.waterShallow, 0.12);
  }
  const campTints: Record<string, number> = {
    1: 9427199,
    2: 16742956,
    3: 12114040,
    4: Yt.env.amber,
    5: Yt.env.violet,
    6: 16764768,
  };
  for (const camp of map.camps) {
    const k = Cx[camp.monsterType];
    const r = Bf(camp.monsterType);
    tint.stamp(camp.pos.x, camp.pos.y, k >= 5 ? 8 : k <= 2 ? 7 : 6, campTints[k], k === 3 ? 0.12 : 0.25 * (r > 5 ? 1 : 0.9));
  }
  for (const glow of props.glows) {
    tmp.setRGB(glow.color[0], glow.color[1], glow.color[2], LinearSRGBColorSpace as never);
    tint.stamp(glow.x, glow.z, Math.max(1.5, glow.r * 1.5), tmp.getHex(SRGBColorSpace as never), 0.3);
  }
  for (const bush of map.bushes) {
    const center = xf(bush);
    tint.stamp(center.x, center.y, 3, 12111706, 0.1);
  }
  for (const caster of props.casters) tint.occlude(caster.x, caster.z, caster.radius * 1.5, 0.25);
  for (const wall of ctx.walls) {
    const poly = wall.poly;
    for (let i = 0; i < poly.length; i++) {
      const a = poly[i];
      const b = poly[(i + 1) % poly.length];
      const len = Math.hypot(b.x - a.x, b.y - a.y);
      for (let s = 1; s < len; s += 2.2) {
        const px = a.x + ((b.x - a.x) * s) / len + mf.x * 1.3;
        const py = a.y + ((b.y - a.y) * s) / len + mf.y * 1.3;
        if (ctx.wallDist(px, py, 3) > 0.2) tint.occlude(px, py, 2.2, 0.25);
      }
    }
  }
  tint.bake();
}

export function* nw(view: TerrainCtx): Generator<number, TerrainModule, void> {
  const timings: Timings = {};
  const counts: Record<string, number> = {};
  let mark = performance.now();
  const lap = (key: string): void => {
    const now = performance.now();
    timings[key] = Math.round((timings[key] ?? 0) + now - mark);
    mark = now;
  };
  const reset = (): void => {
    mark = performance.now();
  };
  const ctx = new qz(view.map);
  const aniso = (view.renderer.capabilities.getMaxAnisotropy() as number) ?? 1;
  const splat = Kz(ctx, 768, as);
  lap("splat");
  yield 0.2;
  reset();
  const noise = noiseTexture(256, 7);
  lap("noise");
  const layer = view.layers.terrain;
  const settings = view.settings;
  let textures: GroundTextures | null = null;
  const texIt = groundTextures(aniso);
  for (let step = 1; !textures; step++) {
    const r = texIt.next();
    if (r.done) textures = r.value;
    else {
      lap("ground");
      yield 0.2 + 0.05 * step;
      reset();
    }
  }
  const ground = GF(ctx, splat, noise, settings, aniso, textures);
  layer.add(ground.mesh);
  const water = dU(ctx, splat, noise, settings);
  layer.add(water.mesh);
  lap("ground");
  yield 0.45;
  reset();
  const rockTex = rockTexture();
  const cliffMat = Qc({
    vertexColors: true,
    ramp: [0.05, 0.42, 0.55],
    softness: 0.1,
    map: rockTex,
    triplanar: 0.3,
    mapGain: 1.75,
    mapMask: true,
    rim: 0.08,
    kicker: 0.1,
    shadeTint: Yt.env.shadeRock,
    mapTop: ground.grassTexture as never,
    mapTopScale: 0.1,
    mapTopGain: settings.groundDetail > 0 ? J_ : Q_,
    mapTopNoise: noise,
    mapTopDetail: settings.groundDetail > 0,
    mapTopPatch: 0.6,
  });
  const sceneryMat = Qc({
    vertexColors: true,
    ramp: [0, 0.42, 0.6],
    softness: 0.3,
    rim: 0.12,
    rimPower: 2.6,
    kicker: 0.12,
    wind: 0.42,
    glowBoost: 1.7,
    shadeTint: Yt.env.shadeRock,
  });
  const canopyMat = Qc({
    vertexColors: true,
    steps: 1,
    rim: 0,
    wind: 0.3,
    glowBoost: 1.5,
    side: 2,
    flipBackNormals: false,
  });
  const borderField = iF(ctx);
  const cliffGrid = new BuilderGrid(32);
  const cliffs: ReturnType<typeof $N>[] = [];
  const niches = JF(ctx);
  for (let i = 0; i < view.map.walls.length; i++) {
    const wall = view.map.walls[i];
    const center = xf(wall);
    cliffs.push($N(cliffGrid.at(center.x, center.y, true), wall, 100 + i * 7, { niches: niches[i] }));
    if (i % 8 === 7 && i < view.map.walls.length - 1) {
      lap("cliffs");
      yield 0.45 + 0.1 * ((i + 1) / view.map.walls.length);
      reset();
    }
  }
  counts.cliffs = cliffGrid.triangleCount;
  const cliffGroup = new Group();
  cliffGroup.name = "cliffs";
  layer.add(cliffGroup);
  const addObj = (parent: Group, obj: unknown): void => {
    parent.add(obj as never);
  };
  const cliffBoxes: CliffMeshBox[] = [];
  const trackMesh = (meshes: Mesh[]): void => {
    for (const mesh of meshes) {
      mesh.frustumCulled = false;
      const box = (mesh.geometry as BufferGeometry).boundingBox!.clone();
      if (mesh.castShadow) {
        const reach = hU * KL;
        const dx = mf.x * reach;
        const dz = mf.y * reach;
        if (dx > 0) box.max.x += dx;
        else box.min.x += dx;
        if (dz > 0) box.max.z += dz;
        else box.min.z += dz;
      }
      box.expandByScalar(0.8);
      cliffBoxes.push({ mesh, box });
    }
  };
  lap("cliffs");
  yield 0.56;
  reset();
  trackMesh(cliffGrid.build(cliffMat, cliffMat, { add: (m) => addObj(cliffGroup, m) }, "cliff", uU));
  lap("cliffs");
  yield 0.58;
  reset();
  const borderGroup = new Group();
  borderGroup.name = "border";
  layer.add(borderGroup);
  trackMesh(lF(ctx, borderField, { add: (m) => addObj(borderGroup, m) }, cliffMat));
  lap("border");
  yield 0.6;
  reset();
  const kit: SceneryKit = sceneryKit();
  const ruins = ZF();
  lap("props");
  yield 0.62;
  reset();
  const propGrid = new BuilderGrid(32);
  const props: PropsSinkLite & { glows: { x: number; z: number; y: number; r: number; color: [number, number, number] }[] } = {
    glows: [],
    aoBlobs: [],
    casters: [],
    ripples: [],
  };
  const motes: MoteSource[] = [];
  const fogs: AtmosSpec[] = [];
  const claims = new QN(8);
  _F(propGrid, kit as never, ctx, cliffs, props, claims, motes, fogs);
  const gates = gateKits();
  pF(
    propGrid as never,
    { ...kit, watcher: ruins.watcher, steles: ruins.steles, fallenSteles: ruins.fallenSteles, starLamp: ruins.starLamp, inlayArcs: ruins.inlayArcs, mooringPosts: ruins.mooringPosts } as never,
    gates,
    ctx,
    borderField,
    props,
    claims,
    motes,
    cliffs,
    fogs,
  );
  counts.campsBases = propGrid.triangleCount;
  lap("props");
  yield 0.64;
  reset();
  eU(
    propGrid,
    { watcher: ruins.watcher, steles: ruins.steles, fallenSteles: ruins.fallenSteles, starLamp: ruins.starLamp, inlayArcs: ruins.inlayArcs, mooringPosts: ruins.mooringPosts, flag: ruins.flag },
    ctx,
    cliffs,
    props,
    claims,
    motes,
  );
  counts.props = propGrid.triangleCount - counts.campsBases;
  counts.curbs = cN(propGrid, ctx);
  lap("props");
  yield 0.66;
  reset();
  const beforeScatter = propGrid.triangleCount;
  JN(propGrid, kit, ctx, cliffs, props, claims);
  lap("scatter");
  yield 0.72;
  reset();
  tF(propGrid, kit, ctx, 1, props, claims);
  lap("scatter");
  yield 0.78;
  reset();
  cF(propGrid, kit, ctx, borderField, props);
  counts.scatter = propGrid.triangleCount - beforeScatter;
  lap("scatter");
  yield 0.84;
  reset();
  const sceneryGroup = new Group();
  sceneryGroup.name = "scenery";
  layer.add(sceneryGroup);
  trackMesh(propGrid.build(sceneryMat, canopyMat, { add: (m) => addObj(sceneryGroup, m) }, "scenery"));
  kit.dispose();
  ruins.dispose();
  layer.add(hF(ctx, noise, props));
  lap("merge");
  const applyRanks = (q: QualitySettings): void => {
    for (const entry of cliffBoxes) applyRank(entry.mesh, q.sceneryRank, q.shadowRank);
  };
  applyRanks(settings);
  yield 0.9;
  reset();
  Yz(splat.b as never, props.casters as never, as);
  for (const glow of props.glows)
    if (glow.r >= 1.2)
      motes.push({
        x: glow.x,
        y: glow.y + 0.3,
        z: glow.z,
        radius: Math.min(2.2, glow.r * 0.6),
        color: glow.color,
        count: glow.r > 3 ? 4 : 2,
        mode: 0,
        range: 1.6,
        size: 0.75,
      });
  const bushGlow = yt(16773808);
  for (const bush of view.map.bushes) {
    const center = xf(bush);
    motes.push({ x: center.x, y: 0.9, z: center.y, radius: 2.6, color: bushGlow, count: 5, mode: 0, range: 1.2, size: 0.6 });
  }
  const riverLine = ctx.riverLine;
  const riverMote = yt(12580095);
  for (let i = 0; i < riverLine.length - 1; i++) {
    const a = riverLine[i];
    const b = riverLine[i + 1];
    const len = Math.hypot(b.x - a.x, b.y - a.y);
    for (let s = 0; s < len; s += 3.2) {
      const px = a.x + ((b.x - a.x) * s) / len;
      const py = a.y + ((b.y - a.y) * s) / len;
      if (ctx.boundDist(px, py) < 1) continue;
      motes.push({ x: px, y: Fn + 0.05, z: py, radius: view.map.riverWidth * 0.42, color: riverMote, count: 2, mode: 1, range: 1.3, size: 0.6 });
    }
  }
  // AO blobs under towers and cores + shadow decal list.
  const decals: import("./decals").DecalSpec[] = [];
  for (const t of view.map.towers)
    props.aoBlobs.push({ x: t.pos.x, y: 0.04, z: t.pos.y, r: 2.6, strength: 0.42 });
  for (const base of view.map.bases)
    props.aoBlobs.push({ x: base.core.x, y: 0.04, z: base.core.y, r: 4.2, strength: 0.42 });
  for (const spec of SF(ctx)) decals.push(spec);
  for (const glow of props.glows)
    decals.push({
      type: 6,
      x: glow.x,
      y: glow.y,
      z: glow.z,
      radius: glow.r * 1.3,
      colorA: glow.color,
      colorB: [0, 0, 0],
      seed: Math.abs(glow.x * 7.3 + glow.z * 3.1) % 1,
      w: 0.38,
    });
  const foamColor = yt(14677759);
  for (const ripple of props.ripples)
    decals.push({
      type: 8,
      x: ripple.x,
      y: Fn + 0.02,
      z: ripple.z,
      radius: ripple.r * 1.6,
      colorA: foamColor,
      colorB: [0, 0, 0],
      seed: Math.abs(ripple.x * 0.731 + ripple.z * 0.377) % 1,
    });
  for (const blob of props.aoBlobs)
    decals.push({ type: 7, x: blob.x, y: blob.y, z: blob.z, radius: blob.r, colorA: [0, 0, 0], colorB: [0, 0, 0], w: blob.strength });
  const atlas = TF(decals, view.map.bound);
  layer.add(atlas.mesh);
  counts.decals = decals.length;
  counts.aoBlobs = props.aoBlobs.length;
  counts.glows = props.glows.length;
  const bushes = PF(ctx, settings);
  layer.add(bushes.group);
  lap("bushes");
  lU(view.lightTint, ctx, props);
  // Atmos quads + glow motes.
  const atmos = sN(ctx, cliffs, fogs, noise, settings);
  layer.add(atmos.mesh);
  counts.atmos = atmos.count;
  const motesObj = jF(motes, settings);
  layer.add(motesObj.points);
  const sky = oU();
  layer.add(sky as never);
  lap("misc");
  view.terrain = {
    heightAt: (x: number, y: number): number => ctx.heightAt(x, y),
    waterLevel: Fn,
    inWater: (x: number, y: number): boolean => ctx.inWater(x, y),
  };
  const pushers = new Float32Array(vf * 4);
  const tmpV = new Vector3();
  const resizeMotes = (): void => motesObj.resize(view.viewport.height * view.viewport.dpr, view.camera.fov);
  resizeMotes();
  const alertK = [0, 0];
  const fountains = view.map.bases.map((b) => ({
    team: b.team,
    x: b.fountain.x,
    y: b.fountain.y,
    r2: b.fountainRadius * b.fountainRadius,
  }));
  return {
    name: "terrain",
    timings,
    counts,
    update(frame) {
      ew.multiplyMatrices(view.camera.projectionMatrix, view.camera.matrixWorldInverse);
      tw.setFromProjectionMatrix(ew);
      for (const entry of cliffBoxes) entry.mesh.visible = tw.intersectsBox(entry.box);
      // Ground-skip: show the sky group when a camera corner ray leaves the map.
      let skip = view.rig.isDebugView;
      if (!skip) {
        const cam = view.camera;
        const limit = view.map.bound + pU;
        ud.setFromMatrixPosition(cam.matrixWorld);
        for (let i = 0; i < 4 && !skip; i++) {
          hd.set(i & 1 ? 1 : -1, i & 2 ? 1 : -1, 0.5).unproject(cam as never).sub(ud);
          if (hd.y > -1e-4) skip = true;
          else {
            const t = -ud.y / hd.y;
            skip = Math.max(Math.abs(ud.x + hd.x * t), Math.abs(ud.z + hd.z * t)) > limit;
          }
        }
      }
      (sky as unknown as { visible: boolean }).visible = skip;
      const state = frame.state;
      let pushCount = 0;
      let revealed = false;
      let alert0 = 0;
      let alert1 = 0;
      for (const unit of state.units) {
        if (!unit.alive || !(unit.team === frame.playerTeam || unit.visible[frame.playerTeam])) continue;
        if (unit.kind === "hero")
          for (const f of fountains) {
            if (unit.team === f.team) continue;
            const dx = unit.pos.x - f.x;
            const dy = unit.pos.y - f.y;
            if (dx * dx + dy * dy < f.r2) {
              if (f.team === 0) alert0 = 1;
              else alert1 = 1;
            }
          }
        if (unit.bushId < 0 || !view.unitQuery.getPosition(unit.id, tmpV)) continue;
        if (unit.id === state.playerId) {
          bushes.setReveal(tmpV.x, tmpV.z, 3.4, 1);
          revealed = true;
        }
        if (pushCount < vf) {
          pushers[pushCount * 4] = tmpV.x;
          pushers[pushCount * 4 + 1] = tmpV.z;
          pushers[pushCount * 4 + 2] = unit.radius + 0.95;
          pushers[pushCount * 4 + 3] = 1;
          pushCount++;
        }
      }
      bushes.setPushers(pushers, pushCount);
      if (!revealed) bushes.setReveal(0, 0, 1, 0);
      const k = Math.min(1, frame.dt * 4);
      alertK[0] += (alert0 - alertK[0]) * k;
      alertK[1] += (alert1 - alertK[1]) * k;
      atlas.setFountainAlert(0, alertK[0]);
      atlas.setFountainAlert(1, alertK[1]);
    },
    setQuality(q: QualitySettings) {
      ground.setQuality(q);
      water.setQuality(q);
      cliffMat.setMapTopDetail(q.groundDetail > 0);
      cliffMat.uniforms.uMapTop.value.y = q.groundDetail > 0 ? J_ : Q_;
      bushes.setQuality(q);
      motesObj.setQuality(q);
      atmos.setQuality(q);
      applyRanks(q);
    },
    resize: resizeMotes,
    dispose() {
      layer.clear();
      splat.a.dispose();
      splat.b.dispose();
      noise.dispose();
      view.lightTint.clear();
    },
  };
}

// mU (45301): sync wrapper + staged generator entry for the module pipeline.
export const mU = Object.assign(
  (ctx: TerrainCtx): TerrainModule => {
    const it = nw(ctx);
    for (;;) {
      const r = it.next();
      if (r.done) return r.value;
    }
  },
  { staged: nw },
);
