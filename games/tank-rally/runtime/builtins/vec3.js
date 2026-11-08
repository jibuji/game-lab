// builtin/vec3 — the vector helpers the game scripts import.
// Every function takes and returns plain {x, y, z}; the rotation helpers take degrees, because every
// rotation in the game tree is authored in degrees.

export const v3 = (x = 0, y = 0, z = 0) => ({ x, y, z });
export const clone = (a) => ({ x: a.x, y: a.y, z: a.z });

export const add = (a, b) => ({ x: a.x + b.x, y: a.y + b.y, z: a.z + b.z });
export const sub = (a, b) => ({ x: a.x - b.x, y: a.y - b.y, z: a.z - b.z });
export const scale = (a, s) => ({ x: a.x * s, y: a.y * s, z: a.z * s });
export const dot = (a, b) => a.x * b.x + a.y * b.y + a.z * b.z;
export const len = (a) => Math.hypot(a.x, a.y, a.z);
export const lenSq = (a) => a.x * a.x + a.y * a.y + a.z * a.z;

export function cross(a, b) {
  return { x: a.y * b.z - a.z * b.y, y: a.z * b.x - a.x * b.z, z: a.x * b.y - a.y * b.x };
}

export function normalize(a) {
  const l = Math.hypot(a.x, a.y, a.z);
  return l > 1e-9 ? { x: a.x / l, y: a.y / l, z: a.z / l } : { x: 0, y: 0, z: 0 };
}

export const lerp = (a, b, t) => ({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t, z: a.z + (b.z - a.z) * t });

export const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);

// Euler rotation in degrees. The renderer draws { yaw, pitch, roll } as a three.js "YXZ" Euler — pitch
// and roll are carried inside the yawed frame — so the vector gets roll, then pitch, then yaw, and the
// same rotation a mesh draws is the direction this function returns.
const D2R = Math.PI / 180;

export function rotate(rot, v) {
  const { yaw = 0, pitch = 0, roll = 0 } = rot ?? {};
  let { x, y, z } = v;
  if (roll) {
    const cr = Math.cos(roll * D2R), sr = Math.sin(roll * D2R);
    const x2 = x * cr - y * sr;
    y = x * sr + y * cr;
    x = x2;
  }
  if (pitch) {
    const cp = Math.cos(pitch * D2R), sp = Math.sin(pitch * D2R);
    const y2 = y * cp - z * sp;
    z = y * sp + z * cp;
    y = y2;
  }
  // Yaw about +Y. The tree's forward is -Z, so a yaw of 0 sends (0,0,-1) to (0,0,-1) and a positive yaw
  // turns it toward -X, matching yawToward() = atan2(-dx, -dz).
  const cy = Math.cos(yaw * D2R), sy = Math.sin(yaw * D2R);
  return { x: x * cy + z * sy, y, z: -x * sy + z * cy };
}

// The inverse of rotate(): world direction -> the object's local frame.
export function unrotate(rot, v) {
  const { yaw = 0, pitch = 0, roll = 0 } = rot ?? {};
  let { x, y, z } = v;
  if (yaw) {
    const cy = Math.cos(-yaw * D2R), sy = Math.sin(-yaw * D2R);
    const x2 = x * cy + z * sy;
    z = -x * sy + z * cy;
    x = x2;
  }
  if (pitch) {
    const cp = Math.cos(-pitch * D2R), sp = Math.sin(-pitch * D2R);
    const y2 = y * cp - z * sp;
    z = y * sp + z * cp;
    y = y2;
  }
  if (roll) {
    const cr = Math.cos(-roll * D2R), sr = Math.sin(-roll * D2R);
    const x2 = x * cr - y * sr;
    y = x * sr + y * cr;
    x = x2;
  }
  return { x, y, z };
}

export const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
export const lerpNum = (a, b, t) => a + (b - a) * t;

// Smooth 0..1 ramp, matching smoothstep() from GLSL.
export const smoothstep = (a, b, v) => {
  const t = clamp((v - a) / (b - a || 1e-9), 0, 1);
  return t * t * (3 - 2 * t);
};

// A yaw in degrees for a direction, matching the tree's yawToward(dx, dz) = atan2(-dx, -dz) in degrees.
export const yawToward = (dx, dz) => (Math.atan2(-dx, -dz) * 180) / Math.PI;
