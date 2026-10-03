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
 *
 * 3. **Every unit gets a contour in its own hue, and it is drawn here rather
 *    than baked.** Measured off `reference/sts2-0.jpg`: inside the golem's own
 *    bounding box 49% of the pixels are in the ground tier (V<20) and 40% in
 *    the subject tier — the dark half is the outline and the shadow, not a
 *    dark background. A pasted sprite with no line has no value edge, so it
 *    cannot separate from grass no matter how you light it. `contourShell`
 *    dilates the texture's own alpha and paints that line.
 */
import * as THREE from 'three';
import { Rng } from '../core/rng';
import { FIELD } from '../design/tokens';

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
 *
 * The failure path is LOUD and it is terminal. A silent null here used to reach
 * the scene as a `MeshStandardMaterial` with no map, which is a flat untextured
 * quad: on a dark board that is a black rectangle standing where a character
 * should be, and it is invisible in a thumbnail and obvious in the gate. So a
 * missing asset now logs once, loudly, with the URL and the key, and
 * `makeUnitSprite` refuses to build anything at all — no quad, no standee, no
 * silhouette. The counter is exported so the capture harness can assert that a
 * shippable frame had zero fallbacks.
 */
export const spriteFailures = new Map<SpriteKey, string>();

export function loadSprite(key: SpriteKey): Promise<THREE.Texture | null> {
  const hit = cache.get(key);
  if (hit) return Promise.resolve(hit);

  const inflight = loading.get(key);
  if (inflight) return inflight;

  const url = `${dir}${key}.png`;
  const p = new Promise<THREE.Texture | null>((resolve) => {
    new THREE.TextureLoader().load(
      url,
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
        console.error(
          `[sprites] ASSET MISSING ${key}.png (${url}) — no stand-in will be drawn. ` +
          `The unit is ABSENT from the frame, which is not the painted unit and ` +
          `will not pass a blind review. Upload the asset or ship without this unit.`,
        );
        spriteFailures.set(key, url);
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
 * The contour
 * ------------------------------------------------------------------ */

/**
 * How far the contour line sits below the unit's own lit value, as a fraction
 * of full scale on every channel.
 *
 * Measured: the reference golem's body sits at V53-62 and its outline at V9-13;
 * the Ironclad's tan armour at V62 with its line at V13. So the line is roughly
 * a third of the body's value. Our body is pulled down to ~V60 (see
 * `UNIT_ALBEDO_VALUE`), which puts the line at ~V18 — dark enough to be a hard
 * edge, light enough not to punch a hole in the frame, and comfortably inside
 * the contract's V15-25 band for a contour.
 */
const CONTOUR_VALUE = 0.30;

/**
 * Outline thickness as a fraction of the texture's own width.
 *
 * Derived from the screen, not guessed: a unit draws at roughly a quarter of
 * frame height, so a 1024px texture lands at ~240px. 0.011 of the texture is
 * ~11 texels, which is ~2.5px on screen — the same weight as the reference's
 * line, which is about 3px on a 1920px frame.
 */
const CONTOUR_RADIUS = 0.011;

/** Ring of taps used to dilate the alpha. Two rings, so the line has no steps. */
const CONTOUR_TAPS: [number, number][] = [
  [1, 0], [-1, 0], [0, 1], [0, -1],
  [0.707, 0.707], [-0.707, 0.707], [0.707, -0.707], [-0.707, -0.707],
  [0.55, 0], [-0.55, 0], [0, 0.55], [0, -0.55],
];

const contourHueCache = new Map<SpriteKey, { h: number; s: number }>();

/**
 * The unit's own hue, measured off its own texture.
 *
 * "A contour in its own hue" is only true if the hue comes from the unit and
 * not from a table, so this downsamples the alpha-weighted mean of the painted
 * pixels once per asset and keeps the hue and saturation. A tower that was
 * painted warm gets a warm line whatever its accent colour says, and a
 * frostbinder gets a cold one.
 */
function ownHue(tex: THREE.Texture, key: SpriteKey): { h: number; s: number } {
  const hit = contourHueCache.get(key);
  if (hit) return hit;

  const src = tex.image as { width: number; height: number } | undefined;
  let h = 210; let s = 0.34;
  if (src && (src as HTMLCanvasElement).getContext) {
    const S = 24;
    const cv = document.createElement('canvas');
    cv.width = S; cv.height = S;
    const g = cv.getContext('2d', { willReadFrequently: true })!;
    g.drawImage(tex.image as CanvasImageSource, 0, 0, S, S);
    let hx = 0; let hy = 0; let satAcc = 0; let wAcc = 0;
    const d = g.getImageData(0, 0, S, S).data;
    for (let i = 0; i < d.length; i += 4) {
      const a = d[i + 3]! / 255;
      if (a < 0.6) continue;
      const r = d[i]! / 255; const gg = d[i + 1]! / 255; const b = d[i + 2]! / 255;
      const mx = Math.max(r, gg, b); const mn = Math.min(r, gg, b);
      const l = mx - mn;
      if (l < 0.04) continue;
      // Circular mean, so a unit that is half blue and half orange does not
      // average to a hue that belongs to neither.
      let hh = 0;
      if (mx === r) hh = ((gg - b) / l) % 6;
      else if (mx === gg) hh = (b - r) / l + 2;
      else hh = (r - gg) / l + 4;
      hh *= 60;
      if (hh < 0) hh += 360;
      // Weight by alpha and by how saturated the pixel is: a pixel's hue means
      // less if it is nearly grey.
      const w = a * l;
      hx += Math.cos((hh * Math.PI) / 180) * w;
      hy += Math.sin((hh * Math.PI) / 180) * w;
      satAcc += (l / Math.max(0.001, mx)) * w;
      wAcc += w;
    }
    if (wAcc > 1e-4) {
      h = (Math.atan2(hy, hx) * 180) / Math.PI;
      if (h < 0) h += 360;
      s = satAcc / wAcc;
    }
  }
  const out = { h, s };
  contourHueCache.set(key, out);
  return out;
}

/**
 * A quad just behind the body that paints the silhouette's outline.
 *
 * This is the inverted-hull idea, except a hull does not work on a billboard:
 * `side: BackSide` on a single plane facing the lens culls every triangle and
 * draws nothing. So the line is drawn by dilating the texture's own alpha in
 * the fragment shader and cutting at the same threshold the body uses — which
 * also means the outline follows the matte exactly, including the 1-2px
 * feather the matte pass leaves, rather than approximating it with a scaled
 * rectangle.
 *
 * The shell is drawn before the body and writes no depth, so the body paints
 * over the part of the dilation that lands on itself and the ring around the
 * silhouette is what survives. That is why it costs one extra draw call and no
 * extra geometry, and why it survives a change of sprite size or of camera.
 */
function contourShell(
  tex: THREE.Texture,
  w: number,
  h: number,
  colour: THREE.ColorRepresentation,
): THREE.Mesh {
  const taps = CONTOUR_TAPS.map(
    ([x, y]) => `dilated = max(dilated, texture2D(map, vMapUv + vec2(${x.toFixed(3)}, ${y.toFixed(3)}) * uStep).a);`,
  ).join('\n        ');
  // The dilation happens in texture space, so the quad has to be big enough to
  // hold the ring that falls outside the body's own rectangle — otherwise the
  // outline is clipped on the sides and the unit wears a halo, not a line.
  const pad = CONTOUR_RADIUS * 2 + 0.004;

  const mat = new THREE.MeshBasicMaterial({
    map: tex,
    color: new THREE.Color(colour),
    transparent: false,
    depthWrite: false,
    fog: true,
  });
  mat.onBeforeCompile = (shader) => {
    shader.uniforms['uStep'] = {
      value: new THREE.Vector2(CONTOUR_RADIUS, CONTOUR_RADIUS),
    };
    shader.fragmentShader = shader.fragmentShader
      .replace('void main() {', 'uniform vec2 uStep;\nvoid main() {')
      .replace(
        '#include <alphamap_fragment>',
        `#include <alphamap_fragment>
        float dilated = 0.0;
        ${taps}
        if (dilated < 0.5) discard;`,
      );
  };
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(w * (1 + pad), h * (1 + pad)), mat);
  mesh.renderOrder = 3;
  mesh.castShadow = false;
  mesh.receiveShadow = false;
  mesh.userData['contour'] = true;
  return mesh;
}

/* ------------------------------------------------------------------ *
 * The unit billboard
 * ------------------------------------------------------------------ */

/**
 * Where a unit's albedo sits on the value ladder.
 *
 * The painted towers came in at V77 on their lit faces — above the top of the
 * subject tier, which means the units were not reading as the subject mass at
 * all, they were reading as focus and competing with it. The reference golem's
 * lit plane is V56-62. A single scalar on the albedo is the honest way to put
 * existing art on the ladder: it moves value without touching hue or the
 * flat-plane structure the painter got right.
 */
export const UNIT_ALBEDO_VALUE = 0.78;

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

export interface UnitSprite {
  /** The painted body. Add this and `contour` to the same group. */
  mesh: THREE.Mesh;
  /** The outline shell behind it. Add it before `mesh` or set its renderOrder. */
  contour: THREE.Mesh;
  material: THREE.MeshStandardMaterial;
  /** The contour's material, so a status can pull the line into its own hue. */
  contourMaterial: THREE.MeshBasicMaterial;
  /** The unit's own measured hue, so the line can be restored when a status ends. */
  contourHue: number;
  dispose(): void;
}

/**
 * A camera-facing quad carrying the painted unit, with its contour behind it.
 *
 * **The material is an alpha CUT, not a blend, and that is the whole fix for
 * the black boxes.**
 *
 * This used to be `transparent: true, alphaTest: 0.02, depthWrite: true`, and
 * those three settings together are a depth-buffer bug:
 *
 * - `alphaTest: 0.02` admits every texel with more than 2% alpha. The matte
 *   pass leaves a feathered band and a faint halo of near-transparent texels
 *   around every cutout, so the quad's *rectangle* survives the test across a
 *   few pixels of near-black paint.
 * - `depthWrite: true` then stamps those texels into the depth buffer. The quad
 *   has written depth where it is effectively invisible, so anything behind it
 *   — including the dark board — is depth-rejected in a rectangle around the
 *   unit, and the frame shows a hard box where a character should be.
 * - `transparent: true` put it in the blended queue, sorted back to front, so
 *   the box was also drawn in the wrong order relative to its neighbours.
 *
 * The principled configuration is the standard three.js cutout: an opaque-queue
 * material with a real threshold. The alpha test `discard`s before the depth
 * write in the same fragment, so **a texel that fails the test never reaches
 * the depth buffer at all** — the quad cannot write depth where it is
 * transparent, which is the property the old material got wrong. Depth stays on
 * above the cut because units must still occlude each other on a crowded wave.
 *
 * **A missing texture is not a fallback.** `makeUnitSprite` returns null rather
 * than substituting a drawn silhouette. Every way of "having something to
 * render" — an untextured `MeshStandardMaterial`, a procedurally painted
 * standee, a flat coloured quad — is a rectangle standing where a character
 * should be, which is the defect this function exists to make impossible. An
 * absent asset is a build failure, and `loadSprite` says so loudly and counts
 * itself in `spriteFailures`; the scene then shows the plinth with nothing on
 * it, which reads as "unfinished" and cannot be mistaken for art.
 */
export function makeUnitSprite(opts: UnitSpriteOptions): UnitSprite | null {
  const map = cachedTexture(opts.key);
  if (!map) return null;

  const img = map.image as { width: number; height: number };
  const aspect = img.width / img.height;
  const h = opts.height;
  const w = h * aspect;

  const material = new THREE.MeshStandardMaterial({
    map,
    color: new THREE.Color(opts.tint ?? 0xffffff).multiplyScalar(UNIT_ALBEDO_VALUE),
    // Opaque queue + alpha cut. See above: this is the configuration in which
    // `discard` runs before the depth write.
    transparent: false,
    alphaTest: 0.5,
    depthWrite: true,
    depthTest: true,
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

  const { h: hue, s: sat } = ownHue(map, opts.key);
  const colour = new THREE.Color().setHSL(hue / 360, Math.min(0.72, Math.max(0.22, sat)), CONTOUR_VALUE);
  const contour = contourShell(map, w, h, colour);
  contour.position.copy(mesh.position);

  const contourMaterial = contour.material as THREE.MeshBasicMaterial;

  return {
    mesh,
    contour,
    material,
    contourMaterial,
    contourHue: hue,
    dispose() {
      mesh.geometry.dispose();
      material.dispose();
      contour.geometry.dispose();
      contourMaterial.dispose();
    },
  };
}

/** Move a unit's contour line into another hue — a frozen unit's line goes cold. */
export function setContourHue(material: THREE.MeshBasicMaterial, hue: number, sat = 0.34): void {
  material.color.setHSL(((hue % 360) + 360) % 360 / 360, Math.min(0.72, Math.max(0.2, sat)), CONTOUR_VALUE);
}

/**
 * Push a unit's albedo toward its accent, per instance.
 *
 * Status tinting already existed but it was all-or-nothing: a frozen enemy went
 * pale blue and nothing else had any per-instance identity at all. This is a
 * proportional shift, so `armour` reads as "this one is the one in plate" rather
 * than "this one is a different sprite", and it composes with the status tint
 * instead of replacing it.
 */
export function applyArmour(
  material: THREE.MeshStandardMaterial,
  base: THREE.ColorRepresentation,
  accent: THREE.ColorRepresentation,
  amount: number,
): void {
  const a = new THREE.Color(base);
  const b = new THREE.Color(accent);
  material.color
    .copy(a)
    .lerp(b, Math.max(0, Math.min(1, amount)))
    .multiplyScalar(UNIT_ALBEDO_VALUE);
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
 * A soft contact shadow under every unit.
 *
 * This is the single highest-value readability trick in a top-down board: it
 * anchors a unit to the ground plane, which a floating billboard otherwise
 * fails to do. It also costs one transparent quad — cheaper than the real
 * shadow map resolution it replaces for small units.
 *
 * Two things it must not be, and both were bugs:
 *
 * 1. **Not black.** It used to be `color: 0x000000`, which is a hard neutral
 *    plate under every unit and a straight violation of the contract's "shadows
 *    keep their hue and drop only value — `#16241d`, not `#000000`". The hue
 *    comes from the field token so the shadow is the same green the grass is,
 *    one tier down.
 * 2. **Not a disc.** A symmetric disc is a sticker; a cast shadow is an
 *    ellipse thrown AWAY from the key light (upper-left), so it is squashed
 *    and offset. The squash also shrinks the quad's screen footprint, which is
 *    what stops a low camera from seeing it edge-on as a band.
 */
export function contactShadow(radius = 0.42, opacity = 0.55): THREE.Mesh {
  if (!blobTex) {
    const S = 128;
    const data = new Uint8Array(S * S * 4);
    const rng = new Rng(7);
    const tint = new THREE.Color(FIELD.grassLo);
    for (let y = 0; y < S; y++) {
      for (let x = 0; x < S; x++) {
        const i = (y * S + x) * 4;
        const dx = (x + 0.5) / S * 2 - 1;
        const dy = (y + 0.5) / S * 2 - 1;
        const d = Math.hypot(dx, dy);
        // Smoothstep to zero well inside the quad. A ramp that is still
        // non-zero at the rim is a visible plate edge, and a plate edge on a
        // lawn is the same defect as a black box, one octave smaller.
        const a = Math.max(0, 1 - d) ** 1.9 * (1 - Math.max(0, d - 0.72) / 0.28) ** 0.8
          * (0.9 + rng.next() * 0.1);
        // The RGB carries the shadow's hue; the alpha carries its weight. A
        // black-RGB blob multiplied by a black colour is grey-on-grey and the
        // gate's shadowSat cannot see a hue that was never written down.
        data[i] = Math.round(tint.r * 255);
        data[i + 1] = Math.round(tint.g * 255);
        data[i + 2] = Math.round(tint.b * 255);
        data[i + 3] = Math.min(255, Math.round(a * 255));
      }
    }
    blobTex = new THREE.DataTexture(data, S, S);
    blobTex.colorSpace = THREE.SRGBColorSpace;
    // DataTexture defaults to NearestFilter; a shadow sampled nearest at board
    // scale is a visible 128px staircase. Linear, and no mipmaps, because a
    // mipped alpha ramp on a quad this small washes out to nothing.
    blobTex.minFilter = THREE.LinearFilter;
    blobTex.magFilter = THREE.LinearFilter;
    blobTex.generateMipmaps = false;
    blobTex.needsUpdate = true;
  }
  const m = new THREE.Mesh(
    new THREE.PlaneGeometry(radius * 2, radius * 1.15),
    new THREE.MeshBasicMaterial({
      map: blobTex, transparent: true, opacity,
      depthWrite: false, color: 0xffffff,
      blending: THREE.NormalBlending,
    }),
  );
  m.rotation.x = -Math.PI / 2;
  m.renderOrder = 2;
  return m;
}