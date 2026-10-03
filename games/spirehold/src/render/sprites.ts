/**
 * sprites.ts — loading the painted art into Three.js.
 *
 * The art pipeline (`tools/assets.mjs`) hands back 1024² PNGs with a proper
 * alpha matte. This turns them into textures and hands out the sprite materials.
 *
 * Two decisions worth stating, because both are what separate "painted game
 * asset" from "sticker on a plane":
 *
 * 1. **Sprites are billboards, not planes laid flat.** A card game read from
 *    three-quarters above needs its units to always face the camera, the way a
 *    painted card figure does. A textured quad standing upright in the world
 *    would foreshorten into a smear at the top of the board.
 *
 * 2. **The painted body is the unit; the plinth is procedural.** StS enemies
 *    are creatures standing on something. Splitting it lets the procedural
 *    geometry carry the contact shadow and the specular the painter can't,
 *    while the painting carries the silhouette and the read — which is the
 *    part the player's eye actually uses.
 */
import * as THREE from 'three';
import { Rng } from '../core/rng';

/** Filename stem -> where it came from. Must match tools/assets.mjs. */
export const SPRITE_KEYS = [
  'tower-warden', 'tower-pyro', 'tower-frost', 'tower-tesla', 'tower-mortar', 'tower-poison',
  'enemy-grunt', 'enemy-runner', 'enemy-brute', 'enemy-bomber', 'enemy-shield', 'enemy-boss',
  'card-strike', 'card-defend', 'card-bolt', 'card-fireball', 'card-frost', 'card-siphon',
  'card-bomb', 'card-buff', 'card-slow', 'card-drain', 'card-tower', 'card-reinforce',
  'relic-ember', 'relic-key',
] as const;

export type SpriteKey = (typeof SPRITE_KEYS)[number];

/** Tower class -> painted sprite. */
const TOWER_SPRITE: Record<string, SpriteKey> = {
  warden: 'tower-warden',
  pyromancer: 'tower-pyro',
  frostbinder: 'tower-frost',
  arcanist: 'tower-tesla',
  mortar: 'tower-mortar',
  poisoner: 'tower-poison',
};

/** Enemy id -> painted sprite. */
const ENEMY_SPRITE: Record<string, SpriteKey> = {
  grunt: 'enemy-grunt',
  runner: 'enemy-runner',
  armored: 'enemy-shield',
  brute: 'enemy-brute',
  flyer: 'enemy-bomber',
  bomber: 'enemy-bomber',
  caster: 'enemy-shield',
  healer: 'enemy-grunt',
  boss: 'enemy-boss',
};

export function spriteForTower(id: string): SpriteKey | null {
  return TOWER_SPRITE[id] ?? null;
}
export function spriteForEnemy(id: string): SpriteKey | null {
  return ENEMY_SPRITE[id] ?? null;
}

/* ------------------------------------------------------------------ *
 * Loading
 * ------------------------------------------------------------------ */

/**
 * Where the sprites live.
 *
 * The 26 PNGs are not in this repository: they are ~37 MB of painted art, and
 * a code repository is the wrong place for that. `deploy/upload-assets.sh`
 * pushes `assets/generated/` to OSS and this URL is where it lands. Override
 * with VITE_ASSET_BASE if you want to serve them from somewhere else (a local
 * mirror while offline, a CDN, a different bucket).
 *
 * Without the override the game reads the bucket directly, so a fresh clone
 * needs no setup beyond the URL being reachable.
 */
const ASSET_BASE =
  import.meta.env.VITE_ASSET_BASE ??
  'https://pub-static1.oss-cn-qingdao.aliyuncs.com/game-lab/spirehold/';
const dir = `${ASSET_BASE}assets/generated/`;

const cache = new Map<SpriteKey, THREE.Texture>();
const loading = new Map<SpriteKey, Promise<THREE.Texture | null>>();

/**
 * Load one sprite. Resolves to null if the asset is missing — a missing tower
 * picture should degrade to "a plain procedural tower", not to a crash or a
 * broken-texture magenta box mid-wave.
 */
export function loadSprite(key: SpriteKey): Promise<THREE.Texture | null> {
  const hit = cache.get(key);
  if (hit) return Promise.resolve(hit);

  const inflight = loading.get(key);
  if (inflight) return inflight;

  const p = new Promise<THREE.Texture | null>((resolve) => {
    new THREE.TextureLoader().load(
      `${dir}${key}.png`,
      (tex) => {
        tex.colorSpace = THREE.SRGBColorSpace;
        // The mats were cut in premultiplied space to kill the key-colour
        // fringe, so they must not be mip-blended naively or the dark halo
        // comes back at small sizes.
        tex.premultiplyAlpha = false;
        tex.anisotropy = 8;
        tex.needsUpdate = true;
        cache.set(key, tex);
        loading.delete(key);
        resolve(tex);
      },
      undefined,
      () => {
        console.warn(`[sprites] missing asset ${key}.png — falling back to procedural`);
        loading.delete(key);
        resolve(null);
      },
    );
  });
  loading.set(key, p);
  return p;
}

/** Load everything up front. Called during boot so nothing pops in mid-wave. */
export async function preloadSprites(): Promise<Map<SpriteKey, THREE.Texture>> {
  const keys = SPRITE_KEYS as readonly SpriteKey[];
  await Promise.all(keys.map((k) => loadSprite(k)));
  return cache;
}

export function cachedTexture(key: SpriteKey): THREE.Texture | null {
  return cache.get(key) ?? null;
}

/* ------------------------------------------------------------------ *
 * The unit billboard
 * ------------------------------------------------------------------ */

export interface UnitSpriteOptions {
  key: SpriteKey;
  /** World height the sprite should occupy. */
  height: number;
  /** 0 = normal, 1 = fully lit. Tinted per status from the sim. */
  emissive?: number;
  /** Tint multiplied over the albedo. */
  tint?: THREE.ColorRepresentation;
  /** Slide the sprite down so it sinks into the plinth rather than floating. */
  anchor?: number;
}

/**
 * A camera-facing quad carrying the painted unit.
 *
 * `depthWrite` stays on. The painter cut clean alpha, so sorting artefacts
 * would only come from turning it off; and units must occlude each other
 * correctly on a crowded wave, which needs the depth buffer.
 */
export function makeUnitSprite(opts: UnitSpriteOptions): {
  mesh: THREE.Mesh;
  material: THREE.MeshStandardMaterial;
  dispose(): void;
} {
  const tex = cachedTexture(opts.key);
  const img = tex?.image as { width: number; height: number } | undefined;
  const aspect = img ? img.width / img.height : 1;
  const h = opts.height;
  const w = h * aspect;

  const material = new THREE.MeshStandardMaterial({
    map: tex,
    color: opts.tint ?? 0xffffff,
    transparent: true,
    alphaTest: 0.02,
    roughness: 0.72,
    metalness: 0.0,
    // A painted figure lit like a painted figure: mostly diffuse with a hint
    // of sheen, and never fully black in shadow — the silhouette has to stay
    // readable against the dark board.
    emissive: new THREE.Color(0x000000),
    emissiveIntensity: opts.emissive ?? 0,
    side: THREE.FrontSide,
  });

  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(w, h), material);
  mesh.userData['aspect'] = aspect;
  mesh.castShadow = false;   // the plinth carries the shadow; a shadow-casting
                             // billboard casts its own rectangle, which is worse
                             // than no shadow at all
  mesh.receiveShadow = false;
  mesh.renderOrder = 4;

  const anchor = opts.anchor ?? 0;
  mesh.position.y = h * 0.5 - h * anchor;

  return {
    mesh,
    material,
    dispose() {
      mesh.geometry.dispose();
      material.dispose();
    },
  };
}

/** Billboards `mesh` to the camera around Y only, so units stay upright. */
export function faceCamera(mesh: THREE.Object3D, camera: THREE.Camera): void {
  mesh.rotation.y = Math.atan2(
    camera.position.x - mesh.getWorldPosition(_v).x,
    camera.position.z - mesh.getWorldPosition(_v).z,
  );
}
const _v = new THREE.Vector3();

/* ------------------------------------------------------------------ *
 * Contact shadow
 * ------------------------------------------------------------------ */

let blobTex: THREE.Texture | null = null;

/**
 * A soft dark disc under every unit.
 *
 * This is the single highest-value readability trick in a top-down board: it
 * anchors a unit to the ground plane, which a floating billboard otherwise
 * fails to do. It also costs one transparent quad — cheaper than the real
 * shadow map resolution it replaces for small units.
 */
export function contactShadow(radius = 0.42, opacity = 0.55): THREE.Mesh {
  if (!blobTex) {
    const S = 128;
    const data = new Uint8Array(S * S * 4);
    const rng = new Rng(7);
    for (let y = 0; y < S; y++) {
      for (let x = 0; x < S; x++) {
        const i = (y * S + x) * 4;
        const dx = (x + 0.5) / S * 2 - 1;
        const dy = (y + 0.5) / S * 2 - 1;
        const d = Math.hypot(dx, dy);
        const a = Math.max(0, 1 - d) ** 1.6 * (0.85 + rng.next() * 0.15);
        data[i] = 0; data[i + 1] = 0; data[i + 2] = 0;
        data[i + 3] = Math.min(255, Math.round(a * 255));
      }
    }
    blobTex = new THREE.DataTexture(data, S, S);
    blobTex.needsUpdate = true;
  }
  const m = new THREE.Mesh(
    new THREE.PlaneGeometry(radius * 2, radius * 2),
    new THREE.MeshBasicMaterial({
      map: blobTex, transparent: true, opacity,
      depthWrite: false, color: 0x000000,
    }),
  );
  m.rotation.x = -Math.PI / 2;
  m.renderOrder = 2;
  return m;
}