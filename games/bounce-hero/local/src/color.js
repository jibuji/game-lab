import * as THREE from "three";

const cache = new Map();
let ctx2d;

function pixels(input) {
  if (!ctx2d) ctx2d = document.createElement("canvas").getContext("2d", { willReadFrequently: true });
  ctx2d.clearRect(0, 0, 1, 1);
  ctx2d.fillStyle = "#000";
  ctx2d.fillStyle = input;
  ctx2d.fillRect(0, 0, 1, 1);
  return ctx2d.getImageData(0, 0, 1, 1).data;
}

export function parseColor(input) {
  const s = input == null || input === "" ? "#ffffff" : String(input);
  let hit = cache.get(s);
  if (!hit) {
    const d = pixels(s);
    hit = { r: d[0] / 255, g: d[1] / 255, b: d[2] / 255, a: d[3] / 255 };
    cache.set(s, hit);
  }
  return { color: new THREE.Color(hit.r, hit.g, hit.b), a: hit.a };
}
