// Camera rig WL (27482) + lens constants (27456). Verbatim port: follow /
// peek / top / override modes, aspect interpolation, reach coupling, trauma
// shake, bounds clamping.
import { PerspectiveCamera, Vector3 } from "three";

export const ua = Math.PI / 180;
export const p1 = 46; // base pitch, degrees
export const Bu = 32; // base fov, degrees
export const ab = 27.5; // base distance
export const CL = 1 / Math.tan(p1 * ua);
export const LL = 54; // narrow-aspect pitch
export const IL = 7.5; // narrow-aspect min half-height at target
export const PL = 44; // narrow-aspect fov cap
export const ob = 0.07;
export const DL = 0.14;
export const rb = 0.42;
export const zL = 0.6;
export const lb = 0.5;
export const NL = 0.35;
export const FL = 0.5;
export const UL = 0.8;
export const cb = 0.66;
export const OL = 0.35;
export const BL = 0.86;
export const fb = 0.4;
export const HL = 0.6;
export const db = -0.1;
export const hb = 0.72;
export const $L = 0.35;
export const GL = 2.6;
export const VL = 0.13;

export interface OverrideView {
  pitch: number;
  distance: number;
  yaw?: number;
  fov?: number;
}

export class WL {
  camera: PerspectiveCamera;
  shakeEnabled = true;
  bounds = { minX: -57.5, maxX: 57.5, minZ: -57.5, maxZ: 57.5 };
  pitch = p1 * ua;
  distance = ab;
  lead = 0;
  tall = 0;
  tanHalf = Math.tan((Bu / 2) * ua);
  reach: Vector3 | null = null;
  reachX = 0;
  reachZ = 0;
  pointerPan = 0;
  tallWant = 0;
  tallK = 0;
  aspect = 16 / 9;
  follow = new Vector3();
  peek: Vector3 | null = null;
  focus = new Vector3();
  snapped = false;
  trauma = 0;
  shakeTime = 0;
  topView = false;
  topHalf = 76;
  override: (OverrideView & { yaw: number }) | null = null;

  constructor() {
    this.camera = new PerspectiveCamera(Bu, this.aspect, 1, 900);
    this.camera.up.set(0, 1, 0);
    this.applyLens();
  }

  setAspect(a: number): void {
    this.aspect = a > 0 ? a : 16 / 9;
    this.applyLens();
  }

  applyLens(): void {
    const cam = this.camera;
    cam.aspect = this.aspect;
    if (this.topView) {
      cam.fov = 30;
      const e = Math.tan((cam.fov / 2) * ua);
      this.distance = (this.topHalf * 1.04) / (e * Math.min(1, this.aspect));
      this.pitch = 89.9 * ua;
      this.lead = 0;
      cam.near = 20;
      cam.far = this.distance + 300;
    } else if (this.override) {
      cam.fov = this.override.fov as number;
      this.pitch = this.override.pitch * ua;
      this.distance = this.override.distance;
      this.lead = 0;
      cam.near = 1;
      cam.far = 1600;
    } else {
      const tallK = Math.min(1, Math.max(0, (1 - this.aspect) / 0.4));
      let fov = Bu;
      let dist = ab;
      const target = IL / this.aspect;
      if (dist * Math.tan((fov / 2) * ua) < target) {
        fov = Math.min(PL, (Math.atan(target / dist) * 2) / ua);
        dist = Math.max(dist, target / Math.tan((fov / 2) * ua));
      }
      cam.fov = fov;
      this.tall = tallK;
      this.distance = dist;
      this.pitch = (p1 + (LL - p1) * tallK) * ua;
      this.tanHalf = Math.tan((fov / 2) * ua);
      this.lead = this.groundZ(ob + (DL - ob) * tallK);
      cam.near = 2;
      cam.far = 900;
    }
    cam.updateProjectionMatrix();
  }

  groundZ(v: number): number {
    const e = v * this.tanHalf;
    return (-e * this.distance) / (Math.sin(this.pitch) - e * Math.cos(this.pitch));
  }

  halfWidthAt(z: number): number {
    return (this.distance - z * Math.cos(this.pitch)) * this.tanHalf * this.aspect;
  }

  setReach(x: number | null, y = 0): void {
    if (x === null) this.reach = null;
    else (this.reach ??= new Vector3()).set(x, 0, y);
  }

  setPointerReach(screenY: number | null, range = 0): void {
    if (screenY === null) {
      this.pointerPan = 0;
      return;
    }
    const far = -(hb + ($L - hb) * this.tall);
    const edge = this.groundZ(far) - this.lead;
    const over = Math.max(0, range - edge);
    const t = Math.min(1, Math.max(0, (db - screenY) / (db - far)));
    this.pointerPan = over * t * t * (3 - 2 * t);
  }

  setTallFocus(v: number): void {
    this.tallWant = Math.max(0, v);
  }

  setTopView(on: boolean, half = 76): void {
    this.topView = on;
    this.topHalf = half;
    this.applyLens();
    this.snapped = false;
  }

  get isTopView(): boolean {
    return this.topView;
  }

  get isDebugView(): boolean {
    return this.topView || this.override !== null;
  }

  setOverride(v: OverrideView | null): void {
    this.override = v
      ? { pitch: v.pitch, distance: v.distance, yaw: v.yaw ?? 0, fov: v.fov ?? Bu }
      : null;
    this.applyLens();
    this.snapped = false;
  }

  setFollow(x: number, y: number): void {
    this.follow.set(x, 0, y);
  }

  setPeek(x: number | null, y = 0): void {
    if (x === null) this.peek = null;
    else (this.peek ??= new Vector3()).set(x, 0, y);
  }

  snap(): void {
    this.snapped = false;
  }

  shake(amount: number): void {
    if (this.shakeEnabled) this.trauma = Math.min(1, this.trauma + amount);
  }

  getFocus(out: Vector3): Vector3 {
    return out.copy(this.focus);
  }

  getDistance(): number {
    return this.distance;
  }

  update(dt: number): void {
    const cam = this.camera;
    const bounds = this.bounds;
    let fx: number;
    let fz: number;
    if (this.topView) {
      fx = 0;
      fz = 0;
    } else {
      const focus = this.peek ?? this.follow;
      fx = focus.x;
      fz = focus.z - (this.peek ? 0 : this.lead);
      if (!this.override) {
        let panX = 0;
        let panZ = 0;
        if (this.reach && !this.peek) {
          const dx = this.reach.x - fx;
          const dz = this.reach.z - fz;
          const nearEdge = this.groundZ(UL);
          const farEdge = this.groundZ(-(cb + (OL - cb) * this.tall));
          panZ = dz - Math.min(farEdge, Math.max(nearEdge, dz));
          panZ = Math.min(this.lead - this.groundZ(fb), Math.max(this.lead - this.groundZ(-0.5), panZ));
          const halfNear = this.halfWidthAt(dz - panZ) * BL;
          panX = dx - Math.min(halfNear, Math.max(-halfNear, dx));
          const halfFar = this.halfWidthAt(this.lead - panZ) * HL;
          panX = Math.min(halfFar, Math.max(-halfFar, panX));
        } else if (this.pointerPan > 0 && !this.peek) {
          panZ = Math.min(this.lead - this.groundZ(fb), this.pointerPan);
        }
        const k = this.snapped
          ? 1 - Math.exp(-(this.reach || this.pointerPan > 0 ? 7 : 5) * dt)
          : 1;
        this.reachX += (panX - this.reachX) * k;
        this.reachZ += (panZ - this.reachZ) * k;
        const tallTarget = this.reach || this.pointerPan > 0 || this.peek ? 0 : this.tallWant;
        this.tallK += (tallTarget - this.tallK) * (this.snapped ? 1 - Math.exp(-6 * dt) : 1);
        if (!this.peek) {
          fx += this.reachX;
          fz += this.reachZ - GL * this.tallK;
        }
        const tall = this.tall;
        const halfW = this.halfWidthAt(0) * FL;
        const zMin = -this.groundZ(rb + (zL - rb) * tall);
        const zMax = this.groundZ(-(lb + (NL - lb) * tall));
        fx = Math.min(Math.max(bounds.maxX - halfW, 0), Math.max(Math.min(bounds.minX + halfW, 0), fx));
        fz = Math.min(Math.max(bounds.maxZ - zMax, 0), Math.max(Math.min(bounds.minZ + zMin, 0), fz));
      }
    }
    if (!this.snapped) {
      this.focus.set(fx, 0, fz);
      this.snapped = true;
    } else {
      const dx = fx - this.focus.x;
      const dz = fz - this.focus.z;
      if (dx * dx + dz * dz > 2025) this.focus.set(fx, 0, fz);
      else {
        const k = 1 - Math.exp(-(this.peek ? 14 : 9) * dt);
        this.focus.x += dx * k;
        this.focus.z += dz * k;
      }
    }
    const yaw = this.override ? this.override.yaw * ua : 0;
    const dist =
      this.topView || this.override ? this.distance : this.distance * (1 + VL * this.tallK);
    const horiz = Math.cos(this.pitch) * dist;
    const vert = Math.sin(this.pitch) * dist;
    cam.position.set(
      this.focus.x + Math.sin(yaw) * horiz,
      vert,
      this.focus.z + Math.cos(yaw) * horiz,
    );
    cam.up.set(0, 1, 0);
    if (this.topView) cam.up.set(0, 0, -1);
    cam.lookAt(this.focus.x, 0, this.focus.z);
    if (this.trauma > 0) {
      this.shakeTime += dt;
      const t = this.shakeTime;
      const q = this.trauma * this.trauma;
      const sx = Math.sin(t * 61.3) * 0.6 + Math.sin(t * 37.1 + 1.3) * 0.4;
      const sy = Math.sin(t * 53.7 + 2.1) * 0.6 + Math.sin(t * 29.9 + 0.4) * 0.4;
      const rz = Math.sin(t * 44.3 + 4.2);
      const px = (this.distance * Math.tan((cam.fov / 2) * ua) * Math.min(1, this.aspect)) / 10.4;
      cam.translateX(sx * q * 0.55 * px);
      cam.translateY(sy * q * 0.45 * px);
      cam.rotateZ(rz * q * 0.012);
      this.trauma = Math.max(0, this.trauma - dt * 2.4);
    }
    cam.updateMatrixWorld();
  }
}
