// Team-of-view tint texture iI (27902) + box blur Wu (27898).
import {
  ClampToEdgeWrapping,
  DataTexture,
  LinearFilter,
  NoColorSpace,
  RGBAFormat,
  UnsignedByteType,
} from "three";
import { fs, nb, yl } from "./palette";
import { Color } from "three";

const Yr = 128;
const Vu = new Color();

export function Wu(
  src: Float32Array,
  dst: Float32Array,
  tmp: Float32Array,
  size: number,
  comps: number,
): void {
  const last = size - 1;
  for (let y = 0; y < size; y++)
    for (let x = 0; x < size; x++) {
      const xl = x > 0 ? x - 1 : 0;
      const xr = x < last ? x + 1 : last;
      for (let c = 0; c < comps; c++)
        tmp[(y * size + x) * comps + c] =
          (src[(y * size + xl) * comps + c] +
            src[(y * size + x) * comps + c] * 2 +
            src[(y * size + xr) * comps + c]) *
          0.25;
    }
  for (let y = 0; y < size; y++) {
    const yu = y > 0 ? y - 1 : 0;
    const yd = y < last ? y + 1 : last;
    for (let x = 0; x < size; x++)
      for (let c = 0; c < comps; c++)
        dst[(y * size + x) * comps + c] =
          (tmp[(yu * size + x) * comps + c] +
            tmp[(y * size + x) * comps + c] * 2 +
            tmp[(yd * size + x) * comps + c]) *
          0.25;
  }
}

export class iI {
  texture: DataTexture;
  size = Yr;
  rgb: Float32Array;
  occ: Float32Array;
  bakedRgb: Float32Array;
  bakedOcc: Float32Array;
  bytes: Uint8Array;
  stamps = 0;

  constructor() {
    const n = Yr * Yr;
    this.rgb = new Float32Array(n * 3);
    this.occ = new Float32Array(n);
    this.bakedRgb = new Float32Array(n * 3);
    this.bakedOcc = new Float32Array(n);
    this.bytes = new Uint8Array(n * 4);
    for (let i = 0; i < n; i++) this.bytes[i * 4 + 3] = 255;
    const tex = new DataTexture(this.bytes, Yr, Yr, RGBAFormat, UnsignedByteType);
    tex.name = "moba.lightTint";
    tex.colorSpace = NoColorSpace;
    tex.wrapS = tex.wrapT = ClampToEdgeWrapping;
    tex.minFilter = tex.magFilter = LinearFilter;
    tex.generateMipmaps = false;
    tex.needsUpdate = true;
    this.texture = tex;
  }

  get count(): number {
    return this.stamps;
  }

  private splat(x: number, y: number, radius: number, fn: (idx: number, k: number) => void): void {
    const size = Yr;
    const scale = size / (yl * 2);
    const r = Math.max(0.75, radius);
    const cx = (x + yl) * scale - 0.5;
    const cy = (y + yl) * scale - 0.5;
    const fr = r * scale;
    const x0 = Math.max(0, Math.floor(cx - fr));
    const x1 = Math.min(size - 1, Math.ceil(cx + fr));
    const y0 = Math.max(0, Math.floor(cy - fr));
    const y1 = Math.min(size - 1, Math.ceil(cy + fr));
    const inv = 1 / (fr * fr);
    for (let py = y0; py <= y1; py++)
      for (let px = x0; px <= x1; px++) {
        const d = ((px - cx) * (px - cx) + (py - cy) * (py - cy)) * inv;
        if (d >= 1) continue;
        fn(py * size + px, (1 - d) * (1 - d));
      }
  }

  stamp(x: number, y: number, radius: number, color: number, strength: number): void {
    Vu.set(color);
    const r = Vu.r * strength;
    const g = Vu.g * strength;
    const b = Vu.b * strength;
    const rgb = this.rgb;
    this.splat(x, y, radius, (idx, k) => {
      const i = idx * 3;
      if (r * k > rgb[i]) rgb[i] = r * k;
      if (g * k > rgb[i + 1]) rgb[i + 1] = g * k;
      if (b * k > rgb[i + 2]) rgb[i + 2] = b * k;
    });
    this.stamps++;
  }

  occlude(x: number, y: number, radius: number, strength: number): void {
    const a = Math.min(1, Math.max(0, strength));
    const occ = this.occ;
    this.splat(x, y, radius, (idx, k) => {
      if (a * k > occ[idx]) occ[idx] = a * k;
    });
    this.stamps++;
  }

  clear(): void {
    this.rgb.fill(0);
    this.occ.fill(0);
    this.stamps = 0;
    this.bake();
  }

  bake(): void {
    const size = Yr;
    const n = size * size;
    const tmp = new Float32Array(n * 3);
    Wu(this.rgb, this.bakedRgb, tmp, size, 3);
    Wu(this.bakedRgb, this.bakedRgb, tmp, size, 3);
    const tmp1 = new Float32Array(n);
    Wu(this.occ, this.bakedOcc, tmp1, size, 1);
    Wu(this.bakedOcc, this.bakedOcc, tmp1, size, 1);
    const bytes = this.bytes;
    const last = size - 1;
    for (let y = 0; y < size; y++)
      for (let x = 0; x < size; x++) {
        const i = y * size + x;
        if (x === 0 || y === 0 || x === last || y === last) {
          this.bakedRgb[i * 3] = this.bakedRgb[i * 3 + 1] = this.bakedRgb[i * 3 + 2] = 0;
          this.bakedOcc[i] = 0;
        }
        bytes[i * 4] = Math.min(255, Math.round(this.bakedRgb[i * 3] * 255));
        bytes[i * 4 + 1] = Math.min(255, Math.round(this.bakedRgb[i * 3 + 1] * 255));
        bytes[i * 4 + 2] = Math.min(255, Math.round(this.bakedRgb[i * 3 + 2] * 255));
        bytes[i * 4 + 3] = Math.min(255, Math.round((1 - this.bakedOcc[i]) * 255));
      }
    this.texture.needsUpdate = true;
  }

  sample(x: number, y: number, out?: Color): number {
    const size = Yr;
    const scale = size / (yl * 2);
    const px = Math.min(size - 1, Math.max(0, Math.floor((x + yl) * scale)));
    const py = Math.min(size - 1, Math.max(0, Math.floor((y + yl) * scale)));
    const i = py * size + px;
    if (out) out.setRGB(this.bakedRgb[i * 3], this.bakedRgb[i * 3 + 1], this.bakedRgb[i * 3 + 2]);
    return 1 - this.bakedOcc[i];
  }

  bind(on: boolean): void {
    nb(on ? this.texture : null);
  }

  dispose(): void {
    if ((fs.tLightTint.value as DataTexture) === this.texture) nb(null);
    this.texture.dispose();
  }
}
