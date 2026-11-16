// Lights sI (27804) with camera-fit shadow frustum (fitShadow) and point-light
// pulses. Verbatim port.
import {
  DirectionalLight,
  HemisphereLight,
  PointLight,
  Scene,
  Vector3,
} from "three";
import type { Camera } from "three";
import type { QualitySettings } from "./quality";
import { Yt, as } from "./palette";

const ZL = 3.1;
const QL = 1.45;
const JL = 2;
const tI = 10;
const eI = 160;
const nI: [number, number][] = [
  [-1, -1],
  [1, -1],
  [1, 1],
  [-1, 1],
];
const id = new Vector3();
const $u = new Vector3();
const Gu = new Vector3();
const i3 = new Vector3().crossVectors(new Vector3(0, 1, 0), as).normalize();
const pb = new Vector3().crossVectors(as, i3).normalize();

interface Pulse {
  light: PointLight;
  life: number;
  duration: number;
  peak: number;
}

export class sI {
  sun: DirectionalLight;
  hemi: HemisphereLight;
  pulses: Pulse[] = [];
  scene: Scene;
  mapSize = 0;

  constructor(scene: Scene) {
    this.scene = scene;
    this.sun = new DirectionalLight(Yt.env.sun, ZL);
    this.sun.position.copy(as).multiplyScalar(80);
    this.sun.shadow.bias = -5e-4;
    this.sun.shadow.normalBias = 0.06;
    scene.add(this.sun);
    scene.add(this.sun.target);
    this.hemi = new HemisphereLight(Yt.env.sky, Yt.env.bounce, QL);
    this.hemi.groundColor.multiplyScalar(JL);
    scene.add(this.hemi);
  }

  applyQuality(q: QualitySettings): void {
    this.sun.castShadow = q.shadows;
    if (q.shadows && q.shadowMapSize !== this.mapSize) {
      this.mapSize = q.shadowMapSize;
      this.sun.shadow.mapSize.set(q.shadowMapSize, q.shadowMapSize);
      this.sun.shadow.map?.dispose();
      (this.sun.shadow as unknown as { map: null }).map = null;
    }
    const pcf = q.shadowType === "pcf";
    this.sun.shadow.radius = pcf ? q.shadowRadius : 1;
    this.sun.shadow.bias = pcf ? -6e-4 : -5e-4;
    this.sun.shadow.normalBias = pcf ? 0.07 : 0.06;
    while (this.pulses.length > q.pointLights) {
      const p = this.pulses.pop();
      if (p) this.scene.remove(p.light);
    }
    while (this.pulses.length < q.pointLights) {
      const light = new PointLight(16777215, 0, 10, 1.6);
      light.position.set(0, -50, 0);
      this.scene.add(light);
      this.pulses.push({ light, life: 0, duration: 1, peak: 0 });
    }
  }

  pulse(
    x: number,
    y: number,
    z: number,
    color: number,
    peak: number,
    distance: number,
    duration: number,
  ): void {
    if (this.pulses.length === 0) return;
    let oldest = this.pulses[0];
    for (const p of this.pulses) if (p.life < oldest.life) oldest = p;
    oldest.light.position.set(x, y, z);
    oldest.light.color.set(color);
    oldest.light.distance = distance;
    oldest.peak = peak;
    oldest.duration = Math.max(0.05, duration);
    oldest.life = oldest.duration;
    oldest.light.intensity = peak;
  }

  update(dt: number): void {
    for (const p of this.pulses) {
      if (p.life <= 0) continue;
      p.life -= dt;
      const k = Math.max(0, p.life / p.duration);
      p.light.intensity = p.peak * k * k;
      if (p.life <= 0) {
        p.light.intensity = 0;
        p.light.position.y = -50;
      }
    }
  }

  fitShadow(camera: Camera): void {
    if (!this.sun.castShadow) return;
    let minX = Infinity,
      maxX = -Infinity,
      minZ = Infinity,
      maxZ = -Infinity,
      minY = Infinity,
      maxY = -Infinity;
    id.setFromMatrixPosition(camera.matrixWorld);
    const reach = Math.max(eI, id.y * 2.5);
    for (const [sx, sy] of nI) {
      $u.set(sx, sy, 0.5).unproject(camera).sub(id).normalize();
      for (let i = 0; i < 2; i++) {
        const groundY = i === 0 ? 0 : tI;
        let t = $u.y < -1e-4 ? (groundY - id.y) / $u.y : reach;
        if (t < 0 || t > reach) t = t < 0 ? 0 : reach;
        Gu.copy($u).multiplyScalar(t).add(id);
        const a = Gu.dot(i3);
        const b = Gu.dot(pb);
        const c = Gu.dot(as);
        if (a < minX) minX = a;
        if (a > maxX) maxX = a;
        if (b < minZ) minZ = b;
        if (b > maxZ) maxZ = b;
        if (c < minY) minY = c;
        if (c > maxY) maxY = c;
      }
    }
    const half = Math.ceil(Math.max(maxX - minX, maxZ - minZ) / 4 + 0.25) * 4;
    const texel = half / Math.max(1, this.sun.shadow.mapSize.x);
    const tx = Math.round((minX + maxX) / 2 / texel) * texel;
    const tz = Math.round((minZ + maxZ) / 2 / texel) * texel;
    const midY = (minY + maxY) / 2;
    const depth = Math.ceil(((maxY - minY) / 2 + 60) / 4) * 4;
    const sun = this.sun;
    sun.target.position
      .set(0, 0, 0)
      .addScaledVector(i3, tx)
      .addScaledVector(pb, tz)
      .addScaledVector(as, midY);
    sun.position.copy(sun.target.position).addScaledVector(as, depth);
    sun.target.updateMatrixWorld();
    const cam = sun.shadow.camera;
    if (cam.right !== half || cam.far !== depth * 2 + 20) {
      cam.left = -half;
      cam.right = half;
      cam.top = half;
      cam.bottom = -half;
      cam.near = 1;
      cam.far = depth * 2 + 20;
      cam.updateProjectionMatrix();
    }
  }

  dispose(): void {
    this.sun.shadow.map?.dispose();
    this.scene.remove(this.sun, this.sun.target, this.hemi);
    for (const p of this.pulses) this.scene.remove(p.light);
    this.pulses.length = 0;
  }
}
