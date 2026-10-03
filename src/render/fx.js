import * as THREE from "three";
import { EV } from "../core/bus.js";
import { onLocaleChange, t } from "../i18n/index.js";
import { radialTexture } from "./textures.js";

/**
 * Fx — the juice layer.
 *
 * DESIGN.md: "Nothing happens without a sound, a squash, a flash or a shake."
 * This file is that sentence, written down. Everything here is pooled and
 * pre-allocated: `update()` performs zero allocations (no object literals, no
 * closures, no array methods that build new arrays), so the profiler sees a flat
 * line while a hundred particles are in flight.
 *
 * Public surface (all safe before `game.begin()` and after the game ends):
 *   impact(x, z, kind, opts)        small directional hit puff, colour-matched
 *   explosion(x, z, radius, opts)   ring + fireball + debris + scorch + shake
 *   fireBurst(x, z, opts)           flame-weighted explosion (Jalapeno, fire pea)
 *   frostBurst(x, z, opts)          ice shards + a frost shell on the target
 *   leafBurst(x, z, opts)           plant death: green chunks + dust
 *   scuff(x, z, opts)               a lasting hole in the grass where a plant died
 *   scorch(x, z, r)                 the lasting burn a bomb leaves behind
 *   torchwoodFlare(x, z)            a pea crossing a Torchwood cell
 *   sunCollect(position, opts)      gold sparkle that flies to the sun counter
 *   attachChill(zombie, duration)   keeps a frost shell on a slowed zombie
 *   puff(position, colour, n, size) generic soft puff at a world point
 *   plantPuff(x, z)                 the kick of dirt when a seed goes in
 *   squashStamp(x, y, z, colour)    a pea visibly compressing on impact
 *   hitReaction(zombie|point, dir)  directional flinch + squash, then a settle
 *   deathArc(zombie)                lift, back-drift, tumble and land on death
 *   word(id, x, z, opts)            a pooled comic impact word (SPUDOW!!)
 *   shake(amount)                   forwards to the camera rig
 *   setEnabled(bool)                mute FX (and audio) without a restart
 *   update(dt) / reset() / clearAll()
 */

/* ------------------------------------------------------------------ */
/* textures                                                            */
/* ------------------------------------------------------------------ */

const texCache = new Map();

function canvasTex(key, size, draw) {
  const hit = texCache.get(key);
  if (hit) return hit;
  const c = document.createElement("canvas");
  c.width = size;
  c.height = size;
  draw(c.getContext("2d"), size);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.needsUpdate = true;
  texCache.set(key, t);
  return t;
}

/** Soft glow dot. The workhorse for flashes, embers and scorch. */
const softTex = () => radialTexture("rgba(255,255,255,0.95)", "rgba(255,255,255,0)", 1.5);
/** Tight hot core, for sparks that must read against a bright lawn. */
const hotTex = () => radialTexture("rgba(255,255,255,1)", "rgba(255,255,255,0)", 3.0);
/** Fluffy, low-contrast blob for smoke. */
const smokeTex = () => radialTexture("rgba(255,255,255,0.5)", "rgba(255,255,255,0)", 2.2);

/** Four-point sparkle — the PvZ sun glint. Also the pea trail's head. */
export function sparkTexture() {
  return canvasTex("fx-spark", 128, (g, s) => {
    const c = s / 2;
    const core = g.createRadialGradient(c, c, 0, c, c, s * 0.22);
    core.addColorStop(0, "rgba(255,255,255,1)");
    core.addColorStop(1, "rgba(255,255,255,0)");
    g.fillStyle = core;
    g.fillRect(0, 0, s, s);
    g.save();
    g.translate(c, c);
    for (let i = 0; i < 4; i++) {
      g.rotate(Math.PI / 2);
      const arm = g.createLinearGradient(0, 0, 0, -s * 0.48);
      arm.addColorStop(0, "rgba(255,255,255,0.95)");
      arm.addColorStop(1, "rgba(255,255,255,0)");
      g.fillStyle = arm;
      g.beginPath();
      g.moveTo(-s * 0.045, 0);
      g.lineTo(0, -s * 0.48);
      g.lineTo(s * 0.045, 0);
      g.closePath();
      g.fill();
    }
    g.restore();
  });
}

/**
 * Horizontal streak with a hot head and a fading tail, UV x running 0 (tail)
 * to 1 (head). This is the single thing that makes shooting read as shooting,
 * so projectiles import it rather than reinventing it.
 */
export function streakTexture() {
  return canvasTex("fx-streak", 128, (g, s) => {
    const grad = g.createLinearGradient(0, 0, s, 0);
    grad.addColorStop(0, "rgba(255,255,255,0)");
    grad.addColorStop(0.55, "rgba(255,255,255,0.30)");
    grad.addColorStop(0.86, "rgba(255,255,255,0.85)");
    grad.addColorStop(1, "rgba(255,255,255,0)");
    g.fillStyle = grad;
    // Taper vertically so the streak is a lens, not a bar.
    for (let y = 0; y < s; y++) {
      const t = Math.abs(y / (s - 1) - 0.5) * 2;
      g.globalAlpha = Math.max(0, 1 - t * t);
      g.fillRect(0, y, s, 1);
    }
    g.globalAlpha = 1;
  });
}

/** Soft-edged ring for ground shockwaves. */
function ringTex() {
  return canvasTex("fx-ring", 256, (g, s) => {
    const c = s / 2;
    const grad = g.createRadialGradient(c, c, 0, c, c, c);
    grad.addColorStop(0.0, "rgba(255,255,255,0)");
    grad.addColorStop(0.58, "rgba(255,255,255,0)");
    grad.addColorStop(0.78, "rgba(255,255,255,0.85)");
    grad.addColorStop(0.92, "rgba(255,255,255,1)");
    grad.addColorStop(1.0, "rgba(255,255,255,0)");
    g.fillStyle = grad;
    g.fillRect(0, 0, s, s);
  });
}

/** Chunky shard for ice and leaf debris. */
function shardTex() {
  return canvasTex("fx-shard", 64, (g, s) => {
    g.fillStyle = "rgba(255,255,255,1)";
    g.beginPath();
    g.moveTo(s * 0.5, s * 0.06);
    g.lineTo(s * 0.92, s * 0.46);
    g.lineTo(s * 0.6, s * 0.94);
    g.lineTo(s * 0.12, s * 0.6);
    g.closePath();
    g.fill();
  });
}

/** Hard-edged ink splat: a round core with radiating teardrops and a dark rim. */
function splatTex() {
  return canvasTex("fx-splat", 128, (g, s) => {
    const c = s / 2;
    const blob = () => {
      g.beginPath();
      g.ellipse(c, c, s * 0.24, s * 0.19, 0, 0, Math.PI * 2);
      g.fill();
      for (let i = 0; i < 7; i++) {
        const a = (i / 7) * Math.PI * 2 + 0.31;
        const len = s * (i % 2 ? 0.47 : 0.35);
        g.save();
        g.translate(c, c);
        g.rotate(a);
        g.beginPath();
        g.moveTo(0, -s * 0.05);
        g.lineTo(len * 0.55, -s * 0.1);
        g.lineTo(len, 0);
        g.lineTo(len * 0.55, s * 0.1);
        g.lineTo(0, s * 0.05);
        g.closePath();
        g.fill();
        g.restore();
      }
    };
    // Dark rim first, then the body: the material tints both, so the rim ends
    // up a dark version of the pea colour and the body a bright one.
    g.fillStyle = "rgba(46,46,46,1)";
    g.save();
    g.translate(c, c);
    g.scale(1.22, 1.22);
    g.translate(-c, -c);
    blob();
    g.restore();
    g.fillStyle = "rgba(255,255,255,1)";
    blob();
  });
}

/** Frost shell: a soft vertical cocoon that wraps a chilled zombie. */
function frostTex() {
  return canvasTex("fx-frost", 128, (g, s) => {
    const c = s / 2;
    const grad = g.createRadialGradient(c, c, s * 0.06, c, c, s * 0.5);
    grad.addColorStop(0, "rgba(190,240,255,0)");
    grad.addColorStop(0.62, "rgba(200,245,255,0.45)");
    grad.addColorStop(0.88, "rgba(235,252,255,0.85)");
    grad.addColorStop(1, "rgba(255,255,255,0)");
    g.fillStyle = grad;
    g.fillRect(0, 0, s, s);
    // A few crystal flecks so the shell reads as ice, not as fog.
    g.globalAlpha = 0.85;
    g.fillStyle = "rgba(255,255,255,0.95)";
    for (let i = 0; i < 14; i++) {
      const a = (i / 14) * Math.PI * 2 + 0.4;
      const r = s * (0.3 + 0.08 * ((i * 7919) % 5) / 5);
      const px = c + Math.cos(a) * r;
      const py = c + Math.sin(a) * r;
      const sz = s * (0.022 + 0.014 * ((i * 104729) % 3) / 3);
      g.fillRect(px - sz / 2, py - sz / 2, sz, sz);
    }
    g.globalAlpha = 1;
  });
}

/**
 * A hole in the grass. THE lawn-remembering texture.
 *
 * PvZ's board does not reset: reference/pvz/level1-10.png has a brown crater
 * under the plant that was just eaten, and dark patches everywhere else. That
 * residue is the single most "lived-in" signal in the reference frame, and a
 * still frame of our game had nothing at all — every plant that died left the
 * lawn exactly as clean as it started, so a screenshot taken ten seconds after
 * the fighting was indistinguishable from one taken before it.
 *
 * Only the ALPHA channel matters here: the material is tinted per decal, so one
 * canvas serves dirt brown and bomb black. The rim is chewed rather than
 * circular (a wobbled closed path), with spilled clumps and specks thrown
 * around it, because a perfect circle reads as a decal and an irregular one
 * reads as damage.
 */
function scuffTex() {
  return canvasTex("fx-scuff", 128, (g, s) => {
    const c = s / 2;
    const softBlob = (r0, r1, a) => {
      const grad = g.createRadialGradient(c, c, s * r0, c, c, s * r1);
      grad.addColorStop(0, `rgba(255,255,255,${a})`);
      grad.addColorStop(0.72, `rgba(255,255,255,${a * 0.86})`);
      grad.addColorStop(1, "rgba(255,255,255,0)");
      return grad;
    };

    // The hole itself: an irregular closed path, feathered from the middle out.
    g.fillStyle = softBlob(0.06, 0.5, 1);
    g.beginPath();
    for (let i = 0; i <= 44; i++) {
      const a = (i / 44) * Math.PI * 2;
      const wob = 0.34 + 0.09 * Math.sin(a * 3 + 0.7) + 0.05 * Math.sin(a * 7 + 1.9);
      const px = c + Math.cos(a) * s * wob;
      const py = c + Math.sin(a) * s * wob * 0.94;
      if (i === 0) g.moveTo(px, py);
      else g.lineTo(px, py);
    }
    g.closePath();
    g.fill();

    // Spilled dirt: clumps just outside the rim, plus thrown specks.
    g.fillStyle = softBlob(0, 0.12, 0.85);
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * Math.PI * 2 + 0.55;
      const d = s * (0.3 + 0.05 * ((i * 7919) % 3) / 3);
      g.beginPath();
      g.ellipse(c + Math.cos(a) * d, c + Math.sin(a) * d * 0.92, s * 0.085, s * 0.07, a, 0, Math.PI * 2);
      g.fill();
    }
    g.fillStyle = "rgba(255,255,255,0.5)";
    for (let i = 0; i < 9; i++) {
      const a = (i / 9) * Math.PI * 2 + 0.24;
      const d = s * (0.36 + 0.06 * ((i * 104729) % 4) / 4);
      const r = s * (0.014 + 0.012 * ((i * 31337) % 3) / 3);
      g.beginPath();
      g.ellipse(c + Math.cos(a) * d, c + Math.sin(a) * d * 0.92, r, r * 0.8, a, 0, Math.PI * 2);
      g.fill();
    }
  });
}

/* ------------------------------------------------------------------ */
/* IMPACT WORDS — the thing PvZ is known for and we had none of         */
/* ------------------------------------------------------------------ */

/**
 * Every word is drawn into the SAME canvas box (so one aspect ratio covers
 * all of them and the pop-in scale is identical), then blitted on a pooled
 * camera-facing sprite. Bold condensed, fat dark outline, skewed, with a
 * punchy scale-pop, a short hold and a lift-and-fade.
 *
 * Nothing here is allocated per event: the texture is built once per word and
 * cached on the word record, the sprite comes out of a fixed pool, and the
 * tween is arithmetic on numbers.
 */
const WORD_W = 512;
const WORD_H = 176;
/** Sprite height = width / this, so the canvas is never stretched. */
const WORD_ASPECT = WORD_W / WORD_H;
/**
 * Impact first, then the heavy grotesques: both read at 60px tall.
 *
 * The CJK families are NOT decoration. Impact and Arial Black have no Han glyphs
 * at all, so without them every Chinese impact word silently fell back to a
 * generic sans at whatever weight the stack could offer — and the "900" weight
 * the whole comic look depends on was simply not available, so a shout came out
 * as a whisper. 微软雅黑 / PingFang carry real weight at 900 and have full
 * coverage on the machines that will actually run this.
 */
const WORD_FAMILY =
  'Impact,"Arial Black","Arial Bold","Haettenschweiler","Franklin Gothic Heavy",' +
  '"Microsoft YaHei","微软雅黑","PingFang SC","Hiragino Sans GB","Noto Sans CJK SC",' +
  '"Source Han Sans SC",system-ui,sans-serif';

const WORD_PALETTE = {
  boom: { top: "#fff7cf", bottom: "#ff8f1e", edge: "#541600", hi: "rgba(255,255,255,0.85)" },
  plant: { top: "#e8ffb4", bottom: "#4fae28", edge: "#0f3509", hi: "rgba(255,255,255,0.80)" },
  splat: { top: "#f4ffd6", bottom: "#8ed63f", edge: "#1a3c0a", hi: "rgba(255,255,255,0.80)" },
  // Bright chrome-blue, not silver: on a saturated green lawn a grey gradient
  // reads as translucent no matter how opaque it is.
  metal: { top: "#ffffff", bottom: "#79b4ea", edge: "#0d1824", hi: "rgba(255,255,255,0.95)" },
  meat: { top: "#ffdcf0", bottom: "#ff4f9a", edge: "#460a26", hi: "rgba(255,255,255,0.85)" },
  sun: { top: "#fffcd4", bottom: "#ffc32b", edge: "#573000", hi: "rgba(255,255,255,0.90)" },
  ice: { top: "#f6ffff", bottom: "#74d0ff", edge: "#0a3250", hi: "rgba(255,255,255,0.95)" },
  fire: { top: "#ffe4c0", bottom: "#ff5f22", edge: "#4f1100", hi: "rgba(255,255,255,0.85)" },
};

/**
 * The whole vocabulary. PvZ is terse and comic: eleven words, no more.
 *   size  — on-screen width in world units (a cell is 1.0)
 *   y     — height above the lawn the word sits at, so it is over the action
 *   cool  — minimum seconds between two of this word (the spam guard)
 *   skew  — forward lean; tilt is the baseline rotation, so no two are identical
 *   prio  — a bigger number may evict a smaller one already showing in its lane,
 *           so GULP can never swallow the SPUDOW that follows it two seconds later
 *
 * `y` was measured, not guessed: in reference/pvz/level1-10.png the bottom edge
 * of SPUDOW!! sits ON the crater it is announcing. Ours floated ~85 px above the
 * lane it belonged to, so the words were cut from their event. Every height here
 * came down by ~12% to close that gap; the SIZE was already right (measured at
 * 21.2% of the lawn's on-screen width against PvZ's 22.3%) and is unchanged.
 */
const WORDS = {
  KABOOM: { text: "KABOOM!", pal: "boom", size: 2.0, y: 1.36, cool: 1.2, prio: 5, skew: -0.22, tilt: -0.05 },
  BOOM: { text: "BOOM!", pal: "boom", size: 1.75, y: 1.28, cool: 1.2, prio: 4, skew: -0.20, tilt: 0.045 },
  SPUDOW: { text: "SPUDOW!", pal: "plant", size: 1.95, y: 1.30, cool: 0.85, prio: 4, skew: -0.25, tilt: -0.06 },
  SPLOT: { text: "SPLOT!", pal: "plant", size: 1.75, y: 1.30, cool: 0.85, prio: 3, skew: -0.22, tilt: 0.05 },
  CRUNCH: { text: "CRUNCH!", pal: "metal", size: 1.75, y: 1.43, cool: 0.7, prio: 3, skew: -0.27, tilt: -0.04 },
  CHOMP: { text: "CHOMP!", pal: "meat", size: 1.85, y: 1.37, cool: 1.1, prio: 3, skew: -0.25, tilt: -0.05 },
  GULP: { text: "GULP!", pal: "meat", size: 1.5, y: 1.32, cool: 2.4, prio: 1, skew: -0.18, tilt: 0.06 },
  SPLAT: { text: "SPLAT!", pal: "splat", size: 1.45, y: 1.32, cool: 1.0, prio: 2, skew: -0.20, tilt: -0.03 },
  FROST: { text: "FROST!", pal: "ice", size: 1.6, y: 1.41, cool: 2.0, prio: 2, skew: -0.21, tilt: -0.05 },
  YUM: { text: "YUM!", pal: "sun", size: 1.45, y: 1.32, cool: 2.8, prio: 1, skew: -0.16, tilt: 0.055 },
  BONK: { text: "BONK!", pal: "fire", size: 1.8, y: 1.37, cool: 1.0, prio: 3, skew: -0.27, tilt: 0.035 },
};

/**
 * Shrink the type until it fits — and GROW it until it fills.
 *
 * English shouts are 5-7 narrow glyphs; Chinese shouts are 2-3 full-width ones.
 * At the same point size the Chinese word occupies roughly half the box, so on a
 * lawn where a Latin "KABOOM!" reads as an alarm, "轰趴！" read as a footnote.
 *
 * So the rule is fit-to-BOX, not fit-to-a-guessed-size: short strings grow until
 * they occupy the same width as a long one. The cap keeps a single glyph from
 * becoming a billboard, and the canvas is 176px tall so the 30% outline stroke
 * still has somewhere to go.
 */
function fitWordFont(g, text, maxW, startPx, maxPx = 150) {
  let px = startPx;
  for (let i = 0; i < 12; i++) {
    g.font = `900 ${px}px ${WORD_FAMILY}`;
    const w = g.measureText(text).width;
    if (w <= maxW) {
      if (w >= maxW * 0.75 || px >= maxPx) return px;
      px *= Math.min(maxW / Math.max(w, 1), maxPx / px);
      continue;
    }
    px *= Math.max(0.62, maxW / w);
  }
  return px;
}

/**
 * Re-resolve every word's text and rebuild its texture in the active language.
 *
 * The textures are baked into canvases ONCE at boot — that is deliberate, a text
 * pass in the middle of a fight is a visible hitch — which is exactly why this
 * function has to exist: a variable cannot follow a baked string. Called on boot
 * and again whenever the player switches language.
 *
 * Called while words are on screen: the swap is atomic per texture, so the worst
 * case is one word changing language mid-pop. That is strictly better than
 * leaving the lawn permanently in the wrong language.
 */
export function rebuildWordTextures() {
  for (const id in WORDS) {
    const w = WORDS[id];
    const next = t(`word.${id}`);
    if (w.text === next && w._tex) continue;
    w.text = next;
    const old = w._tex;
    w._tex = buildWordTexture(w);
    if (old) old.dispose();
  }
}

/** Draw one word into a fresh canvas texture. Called once per word, at boot. */
function buildWordTexture(word) {
  const pal = WORD_PALETTE[word.pal] ?? WORD_PALETTE.boom;
  const c = document.createElement("canvas");
  c.width = WORD_W;
  c.height = WORD_H;
  const g = c.getContext("2d");
  g.clearRect(0, 0, WORD_W, WORD_H);
  g.save();
  g.translate(WORD_W * 0.5, WORD_H * 0.5);
  g.rotate(word.tilt ?? -0.05);
  // Skew: x' = x + skew*y, so the TOP of the glyph leans right. Comic italics.
  g.transform(1, 0, word.skew ?? -0.22, 1, 0, 0);
  g.textAlign = "center";
  g.textBaseline = "middle";
  const px = fitWordFont(g, word.text, WORD_W * 0.82, 132);
  g.font = `900 ${px}px ${WORD_FAMILY}`;
  g.lineJoin = "round";
  g.miterLimit = 2;

  // 1. The outline: a fat round-joined stroke plus eight radial flicks, so the
  //    border is chunky and slightly uneven the way a marker outline is.
  const lw = px * 0.3;
  g.strokeStyle = pal.edge;
  g.fillStyle = pal.edge;
  g.lineWidth = lw * 0.6;
  g.strokeText(word.text, 0, 0);
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2 + 0.39;
    g.fillText(word.text, Math.cos(a) * lw * 0.5, Math.sin(a) * lw * 0.5);
  }

  // 2. The body: a vertical gradient, bright at the top.
  const grad = g.createLinearGradient(0, -px * 0.52, 0, px * 0.56);
  grad.addColorStop(0, pal.top);
  grad.addColorStop(1, pal.bottom);
  g.fillStyle = grad;
  g.fillText(word.text, 0, 0);

  // 3. A light edge just inside the top of the glyph: the cel-shading cheat.
  g.strokeStyle = pal.hi;
  g.lineWidth = Math.max(1.5, px * 0.05);
  g.strokeText(word.text, 0, -px * 0.035);
  g.restore();

  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.needsUpdate = true;
  t.generateMipmaps = false;
  t.minFilter = THREE.LinearFilter;
  return t;
}

const WORD_COUNT = 10;

function makeWordSlot() {
  const m = new THREE.SpriteMaterial({
    transparent: true,
    depthWrite: false,
    // Words must never be half-hidden behind a plant; PvZ draws them on top.
    depthTest: false,
    toneMapped: false,
  });
  const o = new THREE.Sprite(m);
  o.visible = false;
  o.frustumCulled = false;
  o.renderOrder = 900;
  return {
    o, m, active: false, t: 0, life: 0.92,
    x: 0, y: 0, z: 0, size: 2, row: -1, tilt: 0, wob: 0, drift: 0, id: "", prio: 1,
  };
}

/* ------------------------------------------------------------------ */
/* pool                                                                */
/* ------------------------------------------------------------------ */

const MODE_BALLISTIC = 0;
const MODE_FLASH = 1;
const MODE_HOMING = 2;
const MODE_SMOKE = 3;

/**
 * A fixed-size pool of Object3D particles. When it runs dry it recycles the
 * oldest live particle rather than allocating a new one, so the worst case is a
 * slightly wrong-looking particle, never a GC spike.
 */
class FxPool {
  constructor(root, count, factory) {
    this.root = root;
    this.items = new Array(count);
    this.free = [];
    for (let i = 0; i < count; i++) {
      const it = factory();
      it.active = false;
      it.o.visible = false;
      this.items[i] = it;
      this.free.push(it);
      root.add(it.o);
    }
    this.cursor = 0;
  }

  take() {
    if (this.free.length) return this.free.pop();
    const n = this.items.length;
    for (let i = 0; i < n; i++) {
      const idx = (this.cursor + i) % n;
      if (this.items[idx].active) {
        this.cursor = (idx + 1) % n;
        return this.items[idx];
      }
    }
    return this.items[0];
  }

  clear() {
    this.free.length = 0;
    for (let i = 0; i < this.items.length; i++) {
      const it = this.items[i];
      it.active = false;
      it.o.visible = false;
      this.free.push(it);
    }
    this.cursor = 0;
  }
}

const quadGeo = new THREE.PlaneGeometry(1, 1);

function makeSprite() {
  const m = new THREE.SpriteMaterial({
    transparent: true,
    depthWrite: false,
    depthTest: true,
    blending: THREE.AdditiveBlending,
  });
  const o = new THREE.Sprite(m);
  o.visible = false;
  o.frustumCulled = false;
  return {
    o, m, flat: false, active: false,
    x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, ax: 0, ay: 0, az: 0,
    drag: 0, life: 0, maxLife: 1, size0: 0.2, size1: 0.02, opacity: 1,
    mode: MODE_BALLISTIC, spin: 0, rot: 0, depthTest: true,
    tx: 0, ty: 0, tz: 0, ease: 0,
  };
}

function makeFlat(blending = THREE.NormalBlending) {
  const m = new THREE.MeshBasicMaterial({
    transparent: true,
    depthWrite: false,
    depthTest: true,
    blending,
    side: THREE.DoubleSide,
  });
  const o = new THREE.Mesh(quadGeo, m);
  o.rotation.x = -Math.PI / 2;
  o.visible = false;
  o.frustumCulled = false;
  o.renderOrder = 2;
  return {
    o, m, flat: true, active: false,
    x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, ax: 0, ay: 0, az: 0,
    drag: 0, life: 0, maxLife: 1, size0: 0.2, size1: 0.02, opacity: 1,
    mode: MODE_BALLISTIC, spin: 0, rot: 0, depthTest: true,
    tx: 0, ty: 0, tz: 0, ease: 0,
  };
}

const SPRITE_COUNT = 384;
const FLAT_COUNT = 40;
/**
 * Ground residue. Fixed, like every other pool here: when it runs dry the OLDEST
 * mark is recycled, so a long fight leaves the last ~12 seconds of carnage on
 * the grass and never accumulates into mud. 24 marks is 24 extra draw calls,
 * which is the real price of "the lawn remembers" and is the number to quote.
 */
const SCUFF_COUNT = 24;
/** Seconds a mark survives. Long enough to be in a screenshot, short enough to heal. */
const SCUFF_LIFE = 12;
const CHILL_COUNT = 20;
/** Impact squash stamps: a pea compressing on the frame it lands. */
const SQUASH_COUNT = 18;
/** Live hit/death reactions. Far more zombies than can be hit in one frame. */
const REACT_COUNT = 24;

const REACT_HIT = 0;
const REACT_DIE = 1;

/**
 * One lasting mark on the grass. Not a particle: it has no velocity, no gravity
 * and no blending tricks, it just sits on the lawn and fades. Pinned above the
 * surface at y = SCUFF_Y, which is the same height the explosion's scorch ring
 * has always used, so neither z-fights the lawn.
 */
const SCUFF_Y = 0.028;

function makeScuff() {
  const m = new THREE.MeshBasicMaterial({
    transparent: true,
    depthWrite: false,
    depthTest: true,
    blending: THREE.NormalBlending,
    side: THREE.DoubleSide,
  });
  const o = new THREE.Mesh(quadGeo, m);
  o.rotation.x = -Math.PI / 2;
  o.visible = false;
  o.frustumCulled = false;
  o.renderOrder = 1; // under the particles, under the plants
  return { o, m, active: false, t: 0, life: SCUFF_LIFE, size: 1, peak: 1 };
}

function makeSquash() {
  const m = new THREE.SpriteMaterial({
    transparent: true,
    depthWrite: false,
    depthTest: true,
    blending: THREE.NormalBlending,
  });
  const o = new THREE.Sprite(m);
  o.visible = false;
  o.frustumCulled = false;
  o.renderOrder = 6;
  return {
    o, m, active: false, x: 0, y: 0, z: 0,
    t: 0, life: 0.15, w0: 0.34, w1: 0.62, h0: 0.3, h1: 0.04, op: 1,
  };
}

/**
 * One hit/death reaction. Holds the node it drives, the entity it is driving it
 * on, and the four numbers of the tween. `probe` is the periodic liveness check:
 * an entity can be swept out of the world without ever setting `removable`.
 */
function makeReact() {
  return {
    node: null, z: null, mode: REACT_HIT, active: false,
    t: 0, dur: 0.36, dir: 1, mag: 1, probe: 0,
  };
}

/* ------------------------------------------------------------------ */
/* scratch config — one reusable object, so _burst() never allocates    */
/* ------------------------------------------------------------------ */

const CFG = {
  x: 0, y: 0, z: 0,
  count: 6,
  dx: 0, dy: 1, dz: 0,
  speed: 1.6, speedVar: 0.6, spread: 0.5, jitter: 0,
  color: 0xffffff, size0: 0.2, size1: 0.02,
  life: 0.3, lifeVar: 0.12,
  gravity: -3.4, drag: 2.2,
  mode: MODE_BALLISTIC, spin: 0, ease: 0,
  blending: THREE.AdditiveBlending, tex: null,
  order: 0, depthTest: true, flat: false, opacity: 1,
  tx: 0, ty: 0, tz: 0,
};

const IMPACT_SKIN = {
  pea: { core: 0xe4ffc4, spark: 0x8be35f, count: 7, size: 0.2, speed: 1.9, tone: 0x5fbf3f },
  snowpea: { core: 0xffffff, spark: 0x9fe9ff, count: 9, size: 0.22, speed: 2.2, tone: 0x3f9fd0, shard: true },
  firepea: { core: 0xfff2c8, spark: 0xff8a2b, count: 10, size: 0.25, speed: 2.7, tone: 0xd24a10, ember: true },
  default: { core: 0xe4ffc4, spark: 0x8be35f, count: 7, size: 0.2, speed: 1.9, tone: 0x5fbf3f },
};

/* ------------------------------------------------------------------ */
/* Fx                                                                  */
/* ------------------------------------------------------------------ */

export class Fx {
  constructor(game, { camera, rig } = {}) {
    this.game = game ?? null;
    this.camera = camera ?? game?.camera ?? null;
    this.enabled = true;

    /** Shake accumulated when no camera rig can be found (see shake()). */
    this.shakeAmount = 0;
    this._rig = rig ?? null;

    this.root = new THREE.Group();
    this.root.name = "fxRoot";
    if (game?.root) game.root.add(this.root);

    this.soft = softTex();
    this.hot = hotTex();
    this.smoke = smokeTex();
    this.spark = sparkTexture();
    this.streak = streakTexture();
    this.ring = ringTex();
    this.shard = shardTex();
    this.splat = splatTex();
    this.frost = frostTex();
    this.dirt = scuffTex();

    this.sprites = new FxPool(this.root, SPRITE_COUNT, makeSprite);
    this.flats = new FxPool(this.root, FLAT_COUNT, () => makeFlat());
    /** Ground residue: the holes and burns the lawn keeps. */
    this.scuffs = new FxPool(this.root, SCUFF_COUNT, makeScuff);

    /** Impact words and pea-squash stamps. Fixed size, recycled, never grown. */
    this.words = new FxPool(this.root, WORD_COUNT, makeWordSlot);
    this.squash = new FxPool(this.root, SQUASH_COUNT, makeSquash);
    /** Free-floating hit/death reaction slots (no Object3D of their own). */
    this.reacts = [];
    for (let i = 0; i < REACT_COUNT; i++) this.reacts.push(makeReact());

    /**
     * Game-time clock used only by the word cooldown guards. Words must not be
     * spammed by a machine gun of peas; a per-word cooldown plus a one-word-per-
     * lane gate is the whole rule, and both need a monotonic clock.
     */
    this.time = 0;
    this._chompScan = 0;
    /** Pre-bound so the chomper watcher never allocates a closure per frame. */
    this._scanChomper = (p) => this._noteChomper(p);

    /** Persistent lights: always in the scene so no shader ever recompiles. */
    this.lights = [];
    for (let i = 0; i < 2; i++) {
      const l = new THREE.PointLight(0xffa040, 0, 7, 2);
      l.visible = false;
      this.root.add(l);
      this.lights.push({ l, life: 0, maxLife: 1, peak: 0 });
    }

    /** Frost shells that follow chilled zombies (2 sprites per zombie). */
    this.chill = new FxPool(this.root, CHILL_COUNT * 2, makeSprite);

    // scratch vectors — never allocate inside update()
    this._v = new THREE.Vector3();
    this._camPos = new THREE.Vector3();

    // Draw every word ONCE, here, rather than on the frame a bomb goes off: a
    // canvas text pass in the middle of a fight is a visible hitch.
    for (const id in WORDS) WORDS[id].key = id;
    rebuildWordTextures();
    // A language switch mid-level has to re-bake these; see rebuildWordTextures.
    this._unwireLocale = onLocaleChange(() => rebuildWordTextures());

    this.wire();
  }

  /* ---------------------------------------------------------------- */
  /* wiring                                                            */
  /* ---------------------------------------------------------------- */

  wire() {
    const bus = this.game?.bus;
    if (!bus) return;
    this._unwire = [];
    const on = (ev, fn) => this._unwire.push(bus.on(ev, fn));
    on(EV.SHAKE, (amount) => this.shake(amount));
    on(EV.GAME_RESTART, () => this.clearAll());
    on(EV.GAME_START, () => this.clearAll());

    /* ---------------------------------------------------------------- */
    /* PLANT: the two beats that must be words                          */
    /* ---------------------------------------------------------------- */

    on(EV.PLANT_DESTROYED, ({ plant, cause }) => {
      if (!plant) return;
      const type = plant.type ?? plant.def?.id ?? "";
      const x = plant.x;
      const z = plant.z;
      const row = plant.row ?? 0;
      // A bomb that kills itself is the biggest beat in the game. src/game/
      // plants.js only raises a tiny puff for it, so the real explosion — and
      // the word — are fired from here, where the type is still known.
      if (cause === "exploded") {
        if (type === "cherrybomb") {
          this.explosion(x, z, 1.55, { look: "cherry", shake: 1.6 });
          this.word("KABOOM", x, z, { row });
        } else if (type === "jalapeno") {
          this.explosion(x, z, 1.9, { look: "jalapeno", shake: 1.9 });
          this.word("KABOOM", x, z, { row });
        } else if (type === "potatomine") {
          this.explosion(x, z, 1.25, { look: "mine", shake: 1.0 });
          this.word("BOOM", x, z, { row });
        } else {
          this.explosion(x, z, 1.2, { shake: 0.9 });
        }
        return;
      }
      if (cause === "squashed") {
        this.explosion(x, z, 1.2, { look: "squash", shake: 1.15 });
        this.word("BOOM", x, z, { row });
        return;
      }
      this.leafBurst(x, z);
      this.dust(x, z, { count: 5, speed: 1.1 });
      // The lawn keeps the hole. This is what makes a frame photographed ten
      // seconds later still read as a board somebody has been fighting on.
      this.scuff(x, z);
      if (cause === "eaten") this.word("SPUDOW", x, z, { row });
      else this.word("SPLOT", x, z, { row });
    });

    // A shovelled plant leaves dirt too — it did not go into the ground by
    // itself. Deliberately NOT on every PLANT_REMOVED: a death also emits that
    // event, and double-stamping would put two marks in one hole.
    on(EV.PLANT_REMOVED, ({ col, row, cause }) => {
      if (cause !== "shovel") return;
      const g = this.game?.grid;
      // Guarded on the numbers themselves: a decal stamped at NaN is invisible
      // but permanently occupies a pool slot, and this pool recycles by age.
      if (!g || typeof col !== "number" || typeof row !== "number") return;
      this.scuff(g.cellCenterX(col), g.cellCenterZ(row), { size: 0.92, opacity: 0.68 });
    });

    on(EV.PLANT_PLANTED, ({ col, row }) => {
      const g = this.game?.grid;
      if (!g) return;
      this.plantPuff(g.cellCenterX(col), g.cellCenterZ(row));
    });

    /* ---------------------------------------------------------------- */
    /* ZOMBIE: flinch, stagger, death arc, armour                       */
    /* ---------------------------------------------------------------- */

    on(EV.ZOMBIE_DAMAGED, ({ zombie, amount, blocked }) => {
      if (!zombie || zombie.dead || zombie.hp <= 0) return;
      // Burn ticks are 1.25 damage every 0.25s. Only a real hit flings a body.
      if (!(amount >= 15)) return;
      const heavy = zombie.type === "football";
      this.hitReaction(zombie, 1, { strength: (heavy ? 1.6 : 1) * (blocked ? 0.55 : 1) });
      if (heavy) this.word("BONK", zombie.x, zombie.z, { row: zombie.row, cooldown: 4 });
    });

    on(EV.ZOMBIE_DIED, ({ zombie }) => {
      if (!zombie) return;
      this.deathArc(zombie);
      this.dust(zombie.x, zombie.z, { count: 6, speed: 1.3 });
    });

    on(EV.ZOMBIE_ARMOR_BROKEN, ({ zombie }) => {
      if (!zombie) return;
      this.metalSpark(zombie.x, 0.95, zombie.z);
      this.word("CRUNCH", zombie.x, zombie.z, { row: zombie.row, cooldown: 0.7 });
      if (!zombie.dead) this.hitReaction(zombie, 1, { strength: 1.5 });
    });

    on(EV.ZOMBIE_EATING, ({ zombie, plant, started }) => {
      if (!started || !zombie) return;
      const x = plant ? plant.x : zombie.x;
      const z = plant ? plant.z : zombie.z;
      this.word("GULP", x, z, { row: zombie.row, y: 1.05 });
    });

    /* ---------------------------------------------------------------- */
    /* COMBAT + ECONOMY                                                 */
    /* ---------------------------------------------------------------- */

    on(EV.PROJECTILE_HIT, ({ x, z, type, zombie }) => {
      const skin = IMPACT_SKIN[type] ?? IMPACT_SKIN.default;
      // The pea does not just wink out: it compresses against the body.
      this.squashStamp(x, 0.62, z, skin.tone);
      if (type === "snowpea") this.word("FROST", x, z, { row: zombie?.row });
      // A word on EVERY pea would be unreadable, so it is reserved for the pea
      // that actually finished the zombie.
      if (zombie?.dead) this.word("SPLAT", x, z, { row: zombie.row });
    });

    on(EV.SUN_SPAWNED, ({ x, z, fromSky }) => {
      if (fromSky) return; // sky sun is not an event, a sunflower payout is
      const cell = this.game?.grid?.worldToCell?.(x, z);
      this.word("YUM", x, z, { row: cell ? cell.row : 0, y: 1.15 });
    });

    on(EV.MOWER_TRIGGERED, ({ row }) => {
      const g = this.game?.grid;
      if (!g) return;
      const r = row ?? 0;
      const x = g.cellCenterX(0);
      const z = g.cellCenterZ(r);
      this.dust(x, z, { count: 14, speed: 3.4 });
      this.dust(x + 0.8, z, { count: 8, speed: 2.2 });
      // A mower firing is a real event beat: it gets the camera.
      this.shake(0.32);
      this.word("BONK", x + 0.7, z, { row: r, y: 1.25 });
    });

    on(EV.WAVE_HUGE, () => this.shake(0.3));
  }

  dispose() {
    for (const off of this._unwire ?? []) off();
    this._unwire = [];
  }

  /* ---------------------------------------------------------------- */
  /* lifecycle                                                         */
  /* ---------------------------------------------------------------- */

  /**
   * Mute/unmute effects. Also drops anything currently in flight, so switching
   * FX off mid-explosion does not leave debris hanging in the air.
   */
  setEnabled(on) {
    const v = !!on;
    if (v === this.enabled) return this.enabled;
    this.enabled = v;
    if (!v) this.clearAll();
    return this.enabled;
  }

  /** Alias so callers can treat Fx like an audio engine. */
  toggle() {
    return this.setEnabled(!this.enabled);
  }

  reset() {
    this.clearAll();
    this.shakeAmount = 0;
    this.time = 0;
  }

  clearAll() {
    this.sprites.clear();
    this.flats.clear();
    this.scuffs.clear();
    this.chill.clear();
    this.words.clear();
    this.squash.clear();
    for (let i = 0; i < this.reacts.length; i++) this._reactRelease(this.reacts[i]);
    for (let i = 0; i < this.lights.length; i++) {
      const e = this.lights[i];
      e.life = 0;
      e.l.visible = false;
      e.l.intensity = 0;
    }
    // The cooldown guards live on the module-level word records, and the clock
    // they are compared against starts again at 0 — so they have to start again
    // at 0 too, or the first word of the next run would be suppressed.
    this.time = 0;
    for (const id in WORDS) WORDS[id].nextAt = 0;
    const ps = this.game?.plants;
    if (ps?.plants) for (const p of ps.plants.values()) p.__fxChomp = undefined;
  }

  /** False before the scene exists or while muted. Every spawner checks it. */
  get live() {
    return this.enabled && !!this.root && !!this.root.parent;
  }

  /* ---------------------------------------------------------------- */
  /* screen shake                                                      */
  /* ---------------------------------------------------------------- */

  /**
   * The camera rig owns shake. main.js currently hands Fx the bare
   * PerspectiveCamera, so probe for anything with addShake, and keep a local
   * accumulator as a fallback that decays for free.
   */
  resolveRig() {
    if (this._rig && typeof this._rig.addShake === "function") return this._rig;
    const g = this.game;
    const candidates = [this.rig, g?.cameraRig, g?.rig, g?.camera, this.camera];
    for (let i = 0; i < candidates.length; i++) {
      const c = candidates[i];
      if (c && typeof c.addShake === "function") {
        this._rig = c;
        return c;
      }
    }
    // Bridge until main.js publishes `game.cameraRig`; the debug API already
    // carries the live rig, so shake works today without touching that file.
    const zoo = globalThis.ZOO;
    if (zoo?.cameraRig && typeof zoo.cameraRig.addShake === "function") {
      this._rig = zoo.cameraRig;
      return this._rig;
    }
    return null;
  }

  shake(amount) {
    if (!amount || !this.enabled) return 0;
    const rig = this.resolveRig();
    if (rig) {
      rig.addShake(amount);
    } else {
      this.shakeAmount = Math.min(1.4, this.shakeAmount + amount);
    }
    return amount;
  }

  /* ---------------------------------------------------------------- */
  /* effects                                                           */
  /* ---------------------------------------------------------------- */

  /**
   * Small directional puff where a projectile lands. Sprays back along the
   * projectile's travel direction so the player can read where shots come from.
   * kind: "pea" | "snowpea" | "firepea"
   */
  impact(x, z, kind = "pea", { y = 0.62, scale = 1 } = {}) {
    if (!this.live) return;
    const s = IMPACT_SKIN[kind] ?? IMPACT_SKIN.default;
    const k = scale;

    this._flash(x, y, z, s.core, 0.3 * k, 0.13, s.core);

    CFG.x = x; CFG.y = y; CFG.z = z;
    CFG.count = s.count;
    CFG.dx = -1; CFG.dy = 0.22; CFG.dz = 0;
    CFG.speed = s.speed * k; CFG.speedVar = 0.75; CFG.spread = 0.62; CFG.jitter = 0.05;
    CFG.size0 = s.size * k; CFG.size1 = 0.015;
    CFG.life = 0.3; CFG.lifeVar = 0.14;
    CFG.gravity = -3.6; CFG.drag = 2.6;
    CFG.mode = MODE_BALLISTIC; CFG.spin = 0; CFG.ease = 0;
    CFG.blending = THREE.AdditiveBlending; CFG.tex = this.soft;
    CFG.order = 3; CFG.depthTest = true; CFG.flat = false; CFG.opacity = 0.95;
    this._burst();

    // Tinted body chunks give the puff a solid, non-glowy core.
    CFG.count = 3;
    CFG.speed = s.speed * 0.55 * k; CFG.speedVar = 0.9; CFG.spread = 0.8;
    CFG.color = s.tone; CFG.size0 = 0.12 * k; CFG.size1 = 0.03;
    CFG.life = 0.26; CFG.lifeVar = 0.1; CFG.gravity = -5.0; CFG.drag = 3.0;
    CFG.blending = THREE.NormalBlending; CFG.tex = this.soft; CFG.opacity = 0.9;
    this._burst();

    if (s.shard) this._shards(x, y, z, 0xbfeaff, 3, k);
    if (s.ember) this._embers(x, y, z, 0xff8a2b, 4, k);
    if (kind === "firepea") this.shake(0.035 * k);
  }

  /**
   * A real explosion: ground ring, fireball, debris, embers, smoke, a scorch
   * decal and a flash light. Used by Cherry Bomb / Jalapeno / Squash / Potato
   * Mine. `opts.look` picks the palette ("cherry" | "jalapeno" | "squash").
   */
  explosion(x, z, radius = 1.5, opts = {}) {
    if (!this.live) return;
    const r = Math.max(0.4, radius);
    const look = opts.look ?? "cherry";
    const pal = EXPLOSION_PALETTE[look] ?? EXPLOSION_PALETTE.cherry;
    const y = opts.y ?? 0.12;

    // The one beat that must always be felt: the camera.
    this.shake((opts.shake ?? 1) * 0.5 * Math.min(2, r / 1.5));

    // --- ground shockwave rings -----------------------------------------
    this._ring(x, 0.05, z, r * 0.5, r * 2.4, 0.42, pal.ring, 0.9, THREE.AdditiveBlending);
    this._ring(x, 0.06, z, r * 0.2, r * 1.55, 0.24, 0xffffff, 1.0, THREE.AdditiveBlending);
    if (opts.scorch !== false) {
      this._ring(x, 0.03, z, r * 0.9, r * 2.05, 1.5, 0x2a1a10, 0.45, THREE.NormalBlending, this.soft);
      // ...and the burn that is still there after the ring has gone.
      this.scorch(x, z, r);
    }

    // --- fireball -------------------------------------------------------
    this._flash(x, y + r * 0.55, z, pal.core, r * 1.5, 0.16, pal.core);
    CFG.x = x; CFG.y = y + r * 0.5; CFG.z = z;
    CFG.count = 6; CFG.dx = 0; CFG.dy = 1; CFG.dz = 0;
    CFG.speed = 1.1; CFG.speedVar = 0.9; CFG.spread = 0.9; CFG.jitter = r * 0.25;
    CFG.color = pal.mid; CFG.size0 = r * 0.95; CFG.size1 = r * 1.55;
    CFG.life = 0.4; CFG.lifeVar = 0.16; CFG.gravity = 1.2; CFG.drag = 1.4;
    CFG.mode = MODE_FLASH; CFG.ease = 0; CFG.spin = 0;
    CFG.blending = THREE.AdditiveBlending; CFG.tex = this.soft;
    CFG.order = 4; CFG.depthTest = true; CFG.flat = false; CFG.opacity = 0.95;
    this._burst();

    CFG.count = 4; CFG.color = pal.core; CFG.size0 = r * 0.6; CFG.size1 = r * 1.0;
    CFG.speed = 1.8; CFG.jitter = r * 0.18; CFG.life = 0.26; CFG.lifeVar = 0.1;
    this._burst();

    // --- debris ---------------------------------------------------------
    CFG.count = Math.round(6 + r * 4);
    CFG.dy = 1; CFG.speed = 3.2 * r; CFG.speedVar = 1.0; CFG.spread = 0.85; CFG.jitter = 0.08;
    CFG.color = pal.debris; CFG.size0 = 0.16 * Math.min(1.6, r); CFG.size1 = 0.05;
    CFG.life = 0.85; CFG.lifeVar = 0.35; CFG.gravity = -11; CFG.drag = 0.5;
    CFG.mode = MODE_BALLISTIC; CFG.spin = 7; CFG.ease = 0;
    CFG.blending = THREE.NormalBlending; CFG.tex = this.shard; CFG.opacity = 1;
    this._burst();

    // --- embers ---------------------------------------------------------
    this._embers(x, y + 0.25, z, pal.ember, Math.round(8 + r * 5), r);

    // --- smoke ----------------------------------------------------------
    CFG.count = 5 + Math.round(r * 2);
    CFG.dy = 1; CFG.speed = 1.4 * r; CFG.speedVar = 0.7; CFG.spread = 0.7; CFG.jitter = r * 0.2;
    CFG.color = 0x4c443c; CFG.size0 = r * 0.45; CFG.size1 = r * 1.05;
    CFG.life = 1.5; CFG.lifeVar = 0.5; CFG.gravity = 0.9; CFG.drag = 1.1;
    CFG.mode = MODE_SMOKE; CFG.spin = 1.2; CFG.ease = 0;
    CFG.blending = THREE.NormalBlending; CFG.tex = this.smoke; CFG.opacity = 0.34;
    this._burst();

    // Warm pop, deliberately small. At 5 + r*4 over 6.5 units this blew a white
    // pancake onto the grass that outlived the fireball and read as a bug; the
    // blast is meant to be seen, not to light the lawn.
    this._flashLight(x, y + 0.9, z, pal.light ?? 0xffa040, 2.4 + r * 2.0, 0.26, 3.4 + r * 1.4);
  }

  /** Flame-weighted explosion: no scorch, lots of embers. Jalapeno, fire pea. */
  fireBurst(x, z, opts = {}) {
    this.explosion(x, z, opts.radius ?? 1.2, { look: "jalapeno", ...opts });
  }

  /** Ice shatter plus a frost shell that stays on the zombie while it is slowed. */
  frostBurst(x, z, opts = {}) {
    if (!this.live) return;
    const zombie = opts.zombie ?? null;
    const y = opts.y ?? 0.6;
    const k = opts.scale ?? 1;

    this._flash(x, y, z, 0xffffff, 0.42 * k, 0.16, 0xcdefff);
    this._ring(x, 0.05, z, 0.2, 1.5 * k, 0.38, 0x9fe9ff, 0.75, THREE.AdditiveBlending);

    this._shards(x, y, z, 0xd7f4ff, 7, k);

    CFG.x = x; CFG.y = y; CFG.z = z;
    CFG.count = 10; CFG.dx = -0.4; CFG.dy = 0.6; CFG.dz = 0;
    CFG.speed = 2.2 * k; CFG.speedVar = 1.0; CFG.spread = 0.95; CFG.jitter = 0.1;
    CFG.color = 0xaee9ff; CFG.size0 = 0.14 * k; CFG.size1 = 0.02;
    CFG.life = 0.42; CFG.lifeVar = 0.2; CFG.gravity = -2.4; CFG.drag = 2.2;
    CFG.mode = MODE_BALLISTIC; CFG.spin = 5; CFG.ease = 0;
    CFG.blending = THREE.AdditiveBlending; CFG.tex = this.spark;
    CFG.order = 4; CFG.depthTest = true; CFG.flat = false; CFG.opacity = 1;
    this._burst();

    if (zombie) this.attachChill(zombie);
  }

  /**
   * A lasting hole in the grass where a plant was destroyed.
   *
   * This is the "the lawn remembers" beat and it is deliberately NOT a particle.
   * A puff of green disappears in half a second, so a screenshot taken three
   * seconds later shows a lawn that has never been fought over; PvZ's does not,
   * and that residue is most of what makes the reference frame read as a battle
   * rather than a diagram. The mark is pooled, fixed-size and self-healing: it
   * fades out over SCUFF_LIFE so the board carries the last dozen seconds of
   * carnage and never silts up into mud.
   */
  scuff(x, z, opts = {}) {
    if (!this.live) return null;
    const it = this.scuffs.take();
    if (!it) return null;
    it.active = true;
    it.t = 0;
    it.life = opts.life ?? SCUFF_LIFE;
    // Just over one cell across: a plant's footprint plus the dirt it throws.
    it.size = (opts.size ?? 1.06) * (0.88 + Math.random() * 0.24);
    it.peak = opts.opacity ?? 0.8;
    it.o.visible = true;
    it.m.map = this.dirt;
    it.m.color.setHex(opts.color ?? 0x4a3520);
    it.m.blending = THREE.NormalBlending;
    it.m.opacity = 0;
    // A hair above the surface, and turned a little so no two holes line up.
    it.o.position.set(x + (Math.random() - 0.5) * 0.1, SCUFF_Y, z + (Math.random() - 0.5) * 0.1);
    it.o.rotation.set(-Math.PI / 2, 0, Math.random() * Math.PI * 2);
    it.o.scale.set(it.size * 0.7, it.size * 0.7, 1);
    return it;
  }

  /** The burn a bomb leaves. Same pool as a plant's hole, but wider and darker. */
  scorch(x, z, radius = 1.5) {
    const r = Math.max(0.5, radius);
    // First pass used r*2.0 at near-black 0.72 and two bombs turned a lane into
    // an oil slick that ran off the edge of the lawn. Scorch is a bruise on the
    // grass, not a hole in the world: about the blast's own footprint, brown
    // rather than black, and gone on the same clock as a plant's hole.
    return this.scuff(x, z, {
      size: r * 1.25,
      color: 0x3b2a1c,
      opacity: 0.5,
      life: SCUFF_LIFE,
    });
  }

  /**
   * Plant death: the lawn remembers it, and the bits of the plant visibly come
   * apart. The chunk colours are the important part — a GREEN chunk on a GREEN
   * lawn is invisible at board distance, which is exactly what the old version
   * threw. So the mass is pale (cream/pale-green, what PvZ's flying debris
   * looks like), the dirt is dark brown, and only the fluttering leaves stay
   * green because they are up in the air against the sky rather than on the grass.
   */
  leafBurst(x, z, opts = {}) {
    if (!this.live) return;
    const y = opts.y ?? 0.45;
    const k = opts.scale ?? 1;

    // 1. The plant coming apart: pale chunks, flung wide, still in the air when
    //    the shutter opens. Long life on purpose — a chunk that lands in 0.3s is
    //    a chunk nobody ever sees in a still frame.
    CFG.x = x; CFG.y = y; CFG.z = z;
    CFG.count = 10; CFG.dx = 0; CFG.dy = 1; CFG.dz = 0;
    CFG.speed = 2.5 * k; CFG.speedVar = 0.95; CFG.spread = 1.0; CFG.jitter = 0.14;
    CFG.color = 0xe4eea8; CFG.size0 = 0.21 * k; CFG.size1 = 0.07;
    CFG.life = 1.0; CFG.lifeVar = 0.35; CFG.gravity = -7.5; CFG.drag = 1.1;
    CFG.mode = MODE_BALLISTIC; CFG.spin = 8; CFG.ease = 0;
    CFG.blending = THREE.NormalBlending; CFG.tex = this.shard; CFG.opacity = 1;
    this._burst();

    // 2. Dirt torn out of the ground with it: dark, low, fast, and it lands
    //    hard, which is what sells the thing having been torn up.
    CFG.count = 6; CFG.color = 0x6b4a2a; CFG.speed = 3.1 * k; CFG.speedVar = 0.9;
    CFG.spread = 1.0; CFG.size0 = 0.14 * k; CFG.size1 = 0.045;
    CFG.life = 0.8; CFG.lifeVar = 0.25; CFG.gravity = -12; CFG.drag = 0.7;
    CFG.spin = 11;
    this._burst();

    // 3. Leaves that flutter down rather than fall. Slow, spinning, long — the
    //    one part of the burst still drifting a full second later.
    CFG.count = 4; CFG.color = 0x69b53a; CFG.speed = 1.2 * k; CFG.speedVar = 0.8;
    CFG.spread = 1.0; CFG.size0 = 0.15 * k; CFG.size1 = 0.1 * k;
    CFG.life = 1.8; CFG.lifeVar = 0.5; CFG.gravity = -1.1; CFG.drag = 1.6;
    CFG.spin = 5;
    this._burst();

    // 4. The dust that goes with it.
    CFG.count = 5; CFG.color = 0xa98a62; CFG.speed = 1.3 * k; CFG.size0 = 0.2 * k;
    CFG.size1 = 0.5 * k; CFG.life = 0.8; CFG.gravity = -0.6; CFG.spin = 1.5;
    CFG.blending = THREE.NormalBlending; CFG.tex = this.smoke; CFG.opacity = 0.45;
    this._burst();
  }

  /** A pea crossing a Torchwood cell ignites. */
  torchwoodFlare(x, z, opts = {}) {
    if (!this.live) return;
    const y = opts.y ?? 0.62;
    this._flash(x, y, z, 0xffe6a8, 0.55, 0.16, 0xff9a3c);
    this._ring(x, 0.05, z, 0.15, 0.95, 0.3, 0xffb04a, 0.8, THREE.AdditiveBlending);
    this._embers(x, y, z, 0xff9a3c, 7, 0.7);
    this.shake(0.03);
  }

  /** Armour popping off: bright metal shards, no fire. */
  metalSpark(x, y, z) {
    if (!this.live) return;
    this._flash(x, y, z, 0xffffff, 0.4, 0.12, 0xd8d8d8);
    CFG.x = x; CFG.y = y; CFG.z = z;
    CFG.count = 8; CFG.dx = -0.5; CFG.dy = 0.8; CFG.dz = 0;
    CFG.speed = 2.6; CFG.speedVar = 1.0; CFG.spread = 1.0; CFG.jitter = 0.14;
    CFG.color = 0xcfd4d8; CFG.size0 = 0.12; CFG.size1 = 0.02;
    CFG.life = 0.45; CFG.lifeVar = 0.2; CFG.gravity = -8; CFG.drag = 1.1;
    CFG.mode = MODE_BALLISTIC; CFG.spin = 9; CFG.ease = 0;
    CFG.blending = THREE.NormalBlending; CFG.tex = this.shard; CFG.opacity = 1;
    this._burst();
  }

  /** Lawnmower / dirt kick. */
  dust(x, z, opts = {}) {
    if (!this.live) return;
    CFG.x = x; CFG.y = opts.y ?? 0.12; CFG.z = z;
    CFG.count = opts.count ?? 7; CFG.dx = 1; CFG.dy = 0.7; CFG.dz = 0;
    CFG.speed = opts.speed ?? 2.2; CFG.speedVar = 0.9; CFG.spread = 0.9; CFG.jitter = 0.1;
    CFG.color = opts.color ?? 0xa98a62;
    CFG.size0 = 0.16; CFG.size1 = 0.55;
    CFG.life = 0.7; CFG.lifeVar = 0.25; CFG.gravity = -0.5; CFG.drag = 1.8;
    CFG.mode = MODE_SMOKE; CFG.spin = 1.4; CFG.ease = 0;
    CFG.blending = THREE.NormalBlending; CFG.tex = this.smoke; CFG.opacity = 0.5;
    this._burst();
  }

  /* ---------------------------------------------------------------- */
  /* IMPACT LANGUAGE — words, squash, flinch, arcs                    */
  /* ---------------------------------------------------------------- */

  /**
   * Generic soft puff at a world point. This is the hook src/game/plants.js
   * has been calling as `fx.puff(vec, colour, count, size)` for the plant
   * dirt kick and every `boom()` — without it those calls silently did
   * nothing, which is why planting and detonating had no dust at all.
   *
   * `size` is the caller-scaled 0..1 strength that system passes, not a radius.
   */
  puff(position, colour = 0x8a6a46, count = 6, size = 0.4, opts = {}) {
    if (!this.live || !position) return;
    const x = position.x ?? 0;
    const y = position.y ?? 0.14;
    const z = position.z ?? 0;
    const k = size > 0 ? size : 0.4;
    CFG.x = x; CFG.y = y; CFG.z = z;
    CFG.count = count; CFG.dx = 0; CFG.dy = 1; CFG.dz = 0;
    CFG.speed = 1.1 + 2.0 * k; CFG.speedVar = 1.0; CFG.spread = 0.95; CFG.jitter = 0.14;
    CFG.color = colour;
    CFG.size0 = 0.09 + 0.2 * k; CFG.size1 = 0.04 + 0.28 * k;
    CFG.life = 0.42 + 0.24 * k; CFG.lifeVar = 0.16;
    CFG.gravity = -3.0; CFG.drag = 2.0;
    CFG.mode = MODE_BALLISTIC; CFG.spin = 0; CFG.ease = 0;
    CFG.blending = opts.blending ?? THREE.NormalBlending;
    CFG.tex = opts.tex ?? this.soft; CFG.opacity = opts.opacity ?? 0.85;
    CFG.order = 3; CFG.depthTest = true; CFG.flat = false;
    this._burst();
  }

  /**
   * The kick when a seed goes into the ground: a few hard dirt clods thrown
   * out sideways. The soft dust that accompanies it comes from the plant
   * system's own `dirt()` -> `fx.puff()`, so this deliberately does not repeat it.
   */
  plantPuff(x, z, opts = {}) {
    if (!this.live) return;
    CFG.x = x; CFG.y = 0.1; CFG.z = z;
    CFG.count = opts.count ?? 5; CFG.dx = 0; CFG.dy = 1; CFG.dz = 0;
    CFG.speed = 2.3; CFG.speedVar = 0.9; CFG.spread = 1.0; CFG.jitter = 0.16;
    CFG.color = 0x8a6a46; CFG.size0 = 0.12; CFG.size1 = 0.04;
    CFG.life = 0.42; CFG.lifeVar = 0.14; CFG.gravity = -9.5; CFG.drag = 0.9;
    CFG.mode = MODE_BALLISTIC; CFG.spin = 9; CFG.ease = 0;
    CFG.blending = THREE.NormalBlending; CFG.tex = this.shard; CFG.opacity = 1;
    CFG.order = 3; CFG.depthTest = true; CFG.flat = false;
    this._burst();
  }

  /**
   * A pea compressing on the frame it lands: wide and flat, thinning out in
   * about a seventh of a second. Pooled; when the pool is dry the oldest stamp
   * is recycled rather than a new sprite allocated.
   */
  squashStamp(x, y, z, colour = 0xd6ff9a, scale = 1) {
    if (!this.live) return null;
    const it = this.squash.take();
    if (!it) return null;
    it.active = true;
    it.x = x; it.y = y; it.z = z;
    it.t = 0;
    it.life = 0.17;
    // Wide and thin at the end: a ball that hit a body and lost its roundness.
    it.w0 = 0.42 * scale; it.w1 = 0.98 * scale;
    it.h0 = 0.42 * scale; it.h1 = 0.13 * scale;
    it.op = 1;
    it.o.visible = true;
    it.o.renderOrder = 6;
    it.m.map = this.splat;
    it.m.color.setHex(colour);
    it.m.opacity = it.op;
    it.o.position.set(x, y, z);
    it.o.scale.set(it.w0, it.h0, 1);
    return it;
  }

  /**
   * THE hook. A directional hit reaction on a body: a fast lean away from the
   * impact, a snap back through centre, a squash on the frame of contact and a
   * one-step stagger, then an exact return to rest.
   *
   * `target` is a Zombie (anything with `.group` and `.mesh`), or a bare world
   * point, in which case the beat degrades to a squash stamp — so any system can
   * call `fx.hitReaction(pos, dir)` without knowing which it holds.
   */
  hitReaction(target, dir = 1, opts = {}) {
    if (!this.enabled) return false;
    const z =
      target && target.mesh && target.group ? target : null;
    if (!z) {
      const p = target;
      if (p) {
        this.squashStamp(p.x ?? 0, p.y ?? 0.62, p.z ?? 0, opts.color ?? 0xd6ff9a, opts.scale ?? 1);
      }
      return false;
    }
    if (z.dead) return false;
    const node = this._nodeFor(z);
    if (!node) return false;

    let slot = this._slotFor(z);
    if (!slot) {
      slot = this._reactTake();
      if (!slot) return false;
      slot.z = z;
      slot.node = node;
      slot.mode = REACT_HIT;
    }
    if (slot.mode === REACT_DIE) return false;
    slot.mode = REACT_HIT;
    slot.dir = dir < 0 ? -1 : 1;
    slot.mag = Math.min(1.8, (opts.strength ?? 1));
    slot.dur = 0.36;
    slot.t = 0;
    slot.active = true;
    return true;
  }

  /**
   * A death must not be a fade in place. The corpse is shoved up and back off
   * its feet, tumbles a little on the depth axis and lands with a squash.
   *
   * Deliberately restrained in rotation: src/art/zombies.js already owns the
   * big in-plane topple on the view, and this composes with it from the node
   * above rather than replacing it.
   */
  deathArc(zombie) {
    if (!this.enabled || !zombie || !zombie.group || !zombie.mesh) return false;
    const node = this._nodeFor(zombie);
    if (!node) return false;
    let slot = this._slotFor(zombie);
    if (!slot) {
      slot = this._reactTake();
      if (!slot) return false;
      slot.z = zombie;
      slot.node = node;
    }
    slot.mode = REACT_DIE;
    slot.dir = 1;
    slot.mag = 1;
    slot.dur = 1.0;
    slot.t = 0;
    slot.active = true;
    return true;
  }

  /**
   * The node a reaction writes to: inserted BETWEEN the logic's group and the
   * art's view, so nothing either of them owns is touched. `Object3D.add`
   * re-parents automatically, so this is two calls and no removal.
   *
   * If some other system has already restructured the hierarchy we bail out and
   * the reaction simply does not play — a missing flinch is a far smaller bug
   * than a corpse stuck tipped over.
   */
  _nodeFor(z) {
    const g = z?.group;
    const v = z?.mesh;
    if (!g || !v || !g.add) return null;
    if (z.__fxNode) return z.__fxNode;
    if (v.parent !== g) return null;
    try {
      const n = new THREE.Group();
      n.name = "fx-react";
      g.add(n);
      n.add(v); // re-parents `v` out of `g` and into `n`
      z.__fxNode = n;
      return n;
    } catch {
      return null;
    }
  }

  _slotFor(z) {
    for (let i = 0; i < this.reacts.length; i++) {
      const s = this.reacts[i];
      if (s.active && s.z === z) return s;
    }
    return null;
  }

  _reactTake() {
    for (let i = 0; i < this.reacts.length; i++) {
      if (!this.reacts[i].active) return this.reacts[i];
    }
    // All busy: steal the oldest, which is the one closest to finishing.
    let best = this.reacts[0];
    for (let i = 1; i < this.reacts.length; i++) {
      if (this.reacts[i].t / this.reacts[i].dur > best.t / best.dur) best = this.reacts[i];
    }
    this._reactRelease(best);
    return best;
  }

  _reactRelease(slot) {
    slot.active = false;
    slot.t = 0;
    slot.z = null;
    slot.node = null;
    slot.probe = 0;
  }

  /** A pooled comic word over the action. PvZ's SPUDOW!!. */
  word(id, x, z, opts = {}) {
    if (!this.live) return false;
    const w = typeof id === "string" ? WORDS[id] : id;
    if (!w || !w._tex) return false;
    const now = this.time;
    if (now < (w.nextAt ?? -1e9)) return false; // per-word cooldown
    const prio = w.prio ?? 1;
    const row = opts.row ?? -1;
    // One word per lane: PvZ stacks them, a strategy game cannot. A louder word
    // may evict a quieter one already showing, so the beat that matters wins.
    const items = this.words.items;
    let occupant = null;
    for (let i = 0; i < items.length; i++) {
      if (items[i].active && items[i].row === row) { occupant = items[i]; break; }
    }
    if (occupant) {
      if (prio <= (occupant.prio ?? 1)) return false;
      occupant.active = false;
      occupant.o.visible = false;
      this.words.free.push(occupant);
    }
    const it = this.words.take();
    if (!it) return false;
    w.nextAt = now + (opts.cooldown ?? w.cool);

    it.active = true;
    it.t = 0;
    it.life = 0.92;
    // The word's KEY, never its rendered text: `it.id` is what the impact
    // scenario and any telemetry match on, and an identifier that changes when
    // the player changes language is an identifier that breaks under test.
    it.id = w.key ?? id;
    it.prio = prio;
    it.x = x + (Math.random() - 0.5) * 0.14;
    it.y = opts.y ?? w.y;
    it.z = z;
    it.size = (opts.size ?? w.size) * (opts.scale ?? 1);
    it.row = row;
    it.tilt = w.tilt ?? -0.05;
    it.wob = (Math.random() - 0.5) * 0.09;
    it.drift = (Math.random() - 0.5) * 0.18;
    it.o.visible = true;
    it.m.map = w._tex;
    it.m.rotation = it.tilt;
    it.m.opacity = 1;
    it.o.position.set(it.x, it.y + 0.16, it.z);
    it.o.scale.set(it.size * 0.55, (it.size * 0.55) / WORD_ASPECT, 1);
    return true;
  }

  /**
   * Gold sparkle that flies to the sun counter, so collecting sun reads as a
   * journey and not as a number ticking over.
   */
  sunCollect(position, opts = {}) {
    if (!this.live || !position) return;
    const x = position.x, y = position.y, z = position.z;
    const target = this.sunCounterTarget();

    this._flash(x, y, z, 0xfff6cf, 0.55, 0.2, 0xffd84a);

    CFG.x = x; CFG.y = y; CFG.z = z;
    CFG.count = opts.count ?? 7;
    CFG.dx = 0; CFG.dy = 1; CFG.dz = 0;
    CFG.speed = 1.2; CFG.speedVar = 1.0; CFG.spread = 1.0; CFG.jitter = 0.16;
    CFG.color = 0xffd84a; CFG.size0 = 0.2; CFG.size1 = 0.06;
    CFG.life = 0.55; CFG.lifeVar = 0.2;
    CFG.gravity = 0; CFG.drag = 0;
    CFG.mode = MODE_HOMING; CFG.spin = 3; CFG.ease = 1;
    CFG.tx = target.x; CFG.ty = target.y; CFG.tz = target.z;
    CFG.blending = THREE.AdditiveBlending; CFG.tex = this.spark;
    CFG.order = 30; CFG.depthTest = false; CFG.flat = false; CFG.opacity = 1;
    this._burst();

    // A couple of slower, larger motes so the trail has a body.
    CFG.count = 3; CFG.color = 0xfff0a8; CFG.size0 = 0.34; CFG.size1 = 0.08;
    CFG.life = 0.62; CFG.lifeVar = 0.12; CFG.jitter = 0.26; CFG.spin = 2;
    this._burst();
  }

  /**
   * World-space point of the sun counter, so homing sparkles land on the HUD
   * number. Falls back to an anchor above the house when there is no camera.
   */
  sunCounterTarget() {
    const v = this._v;
    const el =
      (typeof document !== "undefined" &&
        (document.querySelector(".sun-bank") || document.getElementById("sunCount"))) ||
      null;
    if (el && this.camera) {
      const r = el.getBoundingClientRect();
      const nx = ((r.left + r.width * 0.32) / window.innerWidth) * 2 - 1;
      const ny = -(((r.top + r.height * 0.5) / window.innerHeight) * 2 - 1);
      v.set(nx, ny, 0.5).unproject(this.camera);
      return v;
    }
    v.set(-2.2, 3.4, 0.4);
    return v;
  }

  /**
   * Stick a frost shell on a chilled zombie for as long as it is slowed.
   * Two pooled sprites: a soft cocoon plus an orbiting glint.
   */
  attachChill(zombie) {
    if (!this.live || !zombie) return;
    // Idempotent: a zombie hit by twenty snow peas gets one shell, not twenty.
    const items = this.chill.items;
    for (let i = 0; i < items.length; i++) {
      const it = items[i];
      if (it.active && it.zombie === zombie) return;
    }
    const shell = this._chillTake();
    const glint = this._chillTake();
    if (!shell || !glint) return;
    shell.zombie = zombie;
    glint.zombie = zombie;
    shell.isShell = true;
    glint.isShell = false;
    shell.age = 0;
    glint.age = 0;
    shell.o.visible = true;
    glint.o.visible = true;
    shell.m.map = this.frost;
    shell.m.color.setHex(0xcfeaff);
    // NORMAL blending, not additive. Additive white over green grass does not
    // tint the zombie, it fogs the lawn: four chilled zombies were painting a
    // pale mint wash over a third of the board, and it was the first thing the
    // eye landed on in a still frame. Normal blending paints the crust on the
    // body and leaves the grass alone.
    shell.m.blending = THREE.NormalBlending;
    shell.m.depthTest = true;
    shell.m.opacity = 0;
    glint.m.map = this.spark;
    glint.m.color.setHex(0xffffff);
    glint.m.blending = THREE.AdditiveBlending;
    glint.m.depthTest = false;
    glint.m.opacity = 0;
    shell.o.renderOrder = 5;
    glint.o.renderOrder = 6;
  }

  _chillTake() {
    const it = this.chill.take();
    if (!it) return null;
    it.active = true;
    it.zombie = null;
    it.age = 0;
    it.o.visible = true;
    it.o.renderOrder = 5;
    return it;
  }

  /* ---------------------------------------------------------------- */
  /* primitive emitters (fill CFG, then _burst)                        */
  /* ---------------------------------------------------------------- */

  /** A single pop: bright core that inflates and vanishes. */
  _flash(x, y, z, color, size, life, core) {
    CFG.x = x; CFG.y = y; CFG.z = z;
    CFG.count = 1;
    CFG.dx = 0; CFG.dy = 0; CFG.dz = 0;
    CFG.speed = 0; CFG.speedVar = 0; CFG.spread = 0; CFG.jitter = 0;
    CFG.color = color; CFG.size0 = size * 0.45; CFG.size1 = size;
    CFG.life = life; CFG.lifeVar = 0;
    CFG.gravity = 0; CFG.drag = 0;
    CFG.mode = MODE_FLASH; CFG.spin = 0; CFG.ease = 0;
    CFG.blending = THREE.AdditiveBlending; CFG.tex = this.soft;
    CFG.order = 4; CFG.depthTest = true; CFG.flat = false; CFG.opacity = 1;
    this._burst();
  }

  /** Expanding ground ring. */
  _ring(x, y, z, size0, size1, life, color, opacity, blending, tex) {
    CFG.x = x; CFG.y = y; CFG.z = z;
    CFG.count = 1;
    CFG.dx = 0; CFG.dy = 0; CFG.dz = 0;
    CFG.speed = 0; CFG.speedVar = 0; CFG.spread = 0; CFG.jitter = 0;
    CFG.color = color; CFG.size0 = size0; CFG.size1 = size1;
    CFG.life = life; CFG.lifeVar = 0;
    CFG.gravity = 0; CFG.drag = 0;
    CFG.mode = MODE_FLASH; CFG.spin = 0; CFG.ease = 0;
    CFG.blending = blending; CFG.tex = tex ?? this.ring;
    CFG.order = 3; CFG.depthTest = true; CFG.flat = true; CFG.opacity = opacity;
    this._burst();
  }

  _embers(x, y, z, color, count, scale) {
    CFG.x = x; CFG.y = y; CFG.z = z;
    CFG.count = count; CFG.dx = 0; CFG.dy = 1; CFG.dz = 0;
    CFG.speed = 3.4 * scale; CFG.speedVar = 1.0; CFG.spread = 1.0; CFG.jitter = 0.12;
    CFG.color = color; CFG.size0 = 0.11 * scale; CFG.size1 = 0.015;
    CFG.life = 0.75; CFG.lifeVar = 0.4; CFG.gravity = -5.5; CFG.drag = 1.0;
    CFG.mode = MODE_BALLISTIC; CFG.spin = 0; CFG.ease = 0;
    CFG.blending = THREE.AdditiveBlending; CFG.tex = this.hot;
    CFG.order = 4; CFG.depthTest = true; CFG.flat = false; CFG.opacity = 1;
    this._burst();
  }

  _shards(x, y, z, color, count, scale) {
    CFG.x = x; CFG.y = y; CFG.z = z;
    CFG.count = count; CFG.dx = 0; CFG.dy = 0.8; CFG.dz = 0;
    CFG.speed = 2.6 * scale; CFG.speedVar = 1.0; CFG.spread = 1.0; CFG.jitter = 0.1;
    CFG.color = color; CFG.size0 = 0.15 * scale; CFG.size1 = 0.04;
    CFG.life = 0.6; CFG.lifeVar = 0.25; CFG.gravity = -9; CFG.drag = 0.8;
    CFG.mode = MODE_BALLISTIC; CFG.spin = 11; CFG.ease = 0;
    CFG.blending = THREE.NormalBlending; CFG.tex = this.shard;
    CFG.order = 4; CFG.depthTest = true; CFG.flat = false; CFG.opacity = 1;
    this._burst();
  }

  /** Pooled point-light flash. Lights always live in the scene, so no recompile. */
  _flashLight(x, y, z, color, intensity, life, distance) {
    let slot = null;
    for (let i = 0; i < this.lights.length; i++) {
      if (this.lights[i].life <= 0) { slot = this.lights[i]; break; }
    }
    if (!slot) return;
    slot.life = life;
    slot.maxLife = life;
    slot.peak = intensity;
    slot.l.visible = true;
    slot.l.color.setHex(color);
    slot.l.distance = distance;
    slot.l.intensity = intensity;
    slot.l.position.set(x, y, z);
  }

  /** Consume CFG and fill `count` pooled particles. No allocation. */
  _burst() {
    const c = CFG;
    const pool = c.flat ? this.flats : this.sprites;
    for (let i = 0; i < c.count; i++) {
      const it = pool.take();
      if (!it) return;
      let dx = c.dx;
      let dy = c.dy;
      let dz = c.dz;
      if (c.spread > 0) {
        dx += (Math.random() - 0.5) * 2 * c.spread;
        dy += (Math.random() - 0.5) * 2 * c.spread;
        dz += (Math.random() - 0.5) * 2 * c.spread;
      }
      const len = Math.sqrt(dx * dx + dy * dy + dz * dz) || 1;
      const sp = c.speed * (1 - c.speedVar * 0.5 + Math.random() * c.speedVar);
      const life = Math.max(0.03, c.life + (Math.random() - 0.5) * 2 * c.lifeVar);

      it.active = true;
      it.x = c.x + (Math.random() - 0.5) * c.jitter;
      it.y = c.y + (Math.random() - 0.5) * c.jitter;
      it.z = c.z + (Math.random() - 0.5) * c.jitter;
      it.vx = (dx / len) * sp;
      it.vy = (dy / len) * sp;
      it.vz = (dz / len) * sp;
      it.ax = 0;
      it.ay = c.gravity;
      it.az = 0;
      it.drag = c.drag;
      it.life = life;
      it.maxLife = life;
      it.size0 = c.size0;
      it.size1 = c.size1;
      it.opacity = c.opacity;
      it.mode = c.mode;
      it.spin = c.spin;
      it.rot = Math.random() * Math.PI * 2;
      it.ease = c.ease;
      it.tx = c.tx;
      it.ty = c.ty;
      it.tz = c.tz;
      it.depthTest = c.depthTest;
      it.o.visible = true;
      it.o.renderOrder = c.order;
      it.m.map = c.tex;
      it.m.color.setHex(c.color);
      it.m.blending = c.blending;
      it.m.depthTest = c.depthTest;
      it.m.opacity = c.opacity;
      it.m.rotation = 0;
      it.o.position.set(it.x, it.y, it.z);
      it.o.scale.set(it.size0, it.size0, 1);
    }
  }

  /* ---------------------------------------------------------------- */
  /* update — allocation free                                          */
  /* ---------------------------------------------------------------- */

  update(dt) {
    if (!(dt > 0)) return;
    this.time += dt;
    this._stepPool(this.sprites, dt);
    this._stepPool(this.flats, dt);
    this._stepScuffs(dt);
    this._stepChill(dt);
    this._stepLights(dt);
    this._stepWords(dt);
    this._stepSquash(dt);
    this._stepReact(dt);
    this._stepChomper(dt);
    if (this.shakeAmount > 0) {
      const n = this.shakeAmount - 3.2 * dt;
      this.shakeAmount = n > 0 ? n : 0;
    }
  }

  /**
   * Impact-word tween: punchy scale-pop with an overshoot, a short hold, then a
   * lift and a fade. Pure arithmetic on the slot's own numbers.
   */
  _stepWords(dt) {
    const items = this.words.items;
    const POP = 0.13;
    const HOLD = 0.44;
    for (let i = 0; i < items.length; i++) {
      const it = items[i];
      if (!it.active) continue;
      it.t += dt;
      const t = it.t;
      if (t >= it.life) {
        it.active = false;
        it.o.visible = false;
        this.words.free.push(it);
        continue;
      }
      // easeOutBack, c1 = 1.9: lands slightly past 1 and settles.
      const u = t < POP ? t / POP : 1;
      const pop = u >= 1 ? 1 : 1 + 2.9 * (u - 1) ** 3 + 1.9 * (u - 1) ** 2;
      const w = it.size * (0.55 + 0.45 * pop);
      it.o.scale.set(w, w / WORD_ASPECT, 1);

      // Drop into place on the pop, then lift away for the rest of its life.
      const settle = t < POP ? 0.16 * (1 - u) : 0;
      const rise = t > POP ? Math.min(0.55, (t - POP) * 0.9) : 0;
      it.o.position.set(it.x + it.drift * (t / it.life), it.y + settle + rise, it.z);

      let op = 1;
      if (t > HOLD) {
        const f = (t - HOLD) / (it.life - HOLD);
        op = 1 - f * f;
      }
      it.m.opacity = op;
      // A short damped wobble so the words are hand-placed, not stamped.
      it.m.rotation = it.tilt + it.wob * Math.sin(t * 26) * Math.exp(-t * 7);
    }
  }

  /** Peas compressing on impact: one short, wide, thinning stamp. */
  _stepSquash(dt) {
    const items = this.squash.items;
    for (let i = 0; i < items.length; i++) {
      const it = items[i];
      if (!it.active) continue;
      it.t += dt;
      const u = it.t / it.life;
      if (u >= 1) {
        it.active = false;
        it.o.visible = false;
        this.squash.free.push(it);
        continue;
      }
      const e = 1 - (1 - u) * (1 - u);
      it.o.scale.set(it.w0 + (it.w1 - it.w0) * e, it.h0 + (it.h1 - it.h0) * e, 1);
      // Hold, then snap out: a cartoon splat does not dissolve politely.
      it.m.opacity = it.op * (u < 0.45 ? 1 : 1 - (u - 0.45) / 0.55);
    }
  }

  /**
   * Ground residue. No velocity, no gravity: the mark appears over ~0.2s, holds,
   * then heals away over the last 40% of its life so the lawn can never silt up.
   * Pure arithmetic on the record's own numbers — no allocation per frame.
   */
  _stepScuffs(dt) {
    const items = this.scuffs.items;
    for (let i = 0; i < items.length; i++) {
      const it = items[i];
      if (!it.active) continue;
      it.t += dt;
      if (it.t >= it.life) {
        it.active = false;
        it.o.visible = false;
        this.scuffs.free.push(it);
        continue;
      }
      const u = it.t / it.life;
      const g = it.t < 0.2 ? it.t / 0.2 : 1;
      const e = 1 - (1 - g) * (1 - g); // easeOutQuad on the way in
      const s = it.size * (0.7 + 0.3 * e);
      it.o.scale.set(s, s, 1);
      it.m.opacity = it.peak * (0.35 + 0.65 * e) * (u > 0.6 ? 1 - (u - 0.6) / 0.4 : 1);
    }
  }

  /**
   * Hit flinch and death arc. Writes only to the node fx.js inserted between
   * the logic group and the art view, so neither of those layers is fighting
   * us for a transform.
   */
  _stepReact(dt) {
    const list = this.reacts;
    for (let i = 0; i < list.length; i++) {
      const s = list[i];
      if (!s.active) continue;
      const z = s.z;
      const node = s.node;
      if (!node || !z) {
        this._reactRelease(s);
        continue;
      }
      s.t += dt;
      const u = s.t / s.dur;
      if (u >= 1) {
        node.position.set(0, 0, 0);
        node.rotation.set(0, 0, 0);
        node.scale.set(1, 1, 1);
        this._reactRelease(s);
        continue;
      }
      // Liveness: an entity can be swept out of the world (a reset, a director
      // cleanup) without ever becoming `removable`. Cheap periodic check.
      s.probe -= dt;
      if (s.probe <= 0) {
        s.probe = 0.5;
        const list0 = this.game?.zombies?.zombies;
        if (list0 && list0.indexOf(z) === -1) {
          this._reactRelease(s);
          continue;
        }
      }

      if (s.mode === REACT_HIT) {
        // Attack over the first 22% of the beat, then a slower settle back.
        const k =
          u < 0.22
            ? 1 - (1 - u / 0.22) ** 3
            : 1 - (1 - (u - 0.22) / 0.78) ** 2;
        const m = s.mag;
        // Overshoot through centre on the way back: that is the head snap.
        const snap = Math.sin(u * 32) * 0.45 * Math.exp(-u * 8) * m;
        node.rotation.z = -s.dir * 0.3 * m * k + snap * 0.3;
        node.rotation.y = -s.dir * 0.11 * m * k;
        node.rotation.x = Math.sin(u * 24) * 0.05 * m * k;
        node.position.x = s.dir * 0.11 * m * k;
        node.position.y = 0.02 + 0.06 * m * k;
        const sq = 0.11 * m * k;
        node.scale.set(1 + sq * 0.85, 1 - sq, 1 + sq * 0.5);
      } else {
        // Lift, drift back, tumble on the depth axis, land with a squash.
        const rise = u < 0.26 ? 1 - (1 - u / 0.26) ** 2 : Math.max(0, 1 - (u - 0.26) / 0.46);
        const push = 1 - (1 - Math.min(1, u / 0.5)) ** 2;
        node.position.y = 0.3 * rise;
        node.position.x = 0.36 * push;
        node.rotation.x = 0.4 * push;
        const land = u > 0.46 && u < 0.72 ? Math.sin(((u - 0.46) / 0.26) * Math.PI) : 0;
        node.scale.set(1 + land * 0.2, 1 - land * 0.22, 1 + land * 0.1);
      }
    }
  }

  /**
   * CHOMP needs an event that does not exist. src/game/plants.js has no bus
   * event for a chomper bite, so the state machine is watched instead, ten
   * times a second, read-only. `Map.forEach` with a pre-bound callback so this
   * allocates nothing.
   */
  _stepChomper(dt) {
    this._chompScan -= dt;
    if (this._chompScan > 0) return;
    this._chompScan = 0.1;
    const ps = this.game?.plants;
    if (!ps?.plants) return;
    ps.plants.forEach(this._scanChomper);
  }

  _noteChomper(p) {
    if (p.behaviour !== "chomper") return;
    const st = p.state;
    if (p.__fxChomp === st) return;
    p.__fxChomp = st;
    if (st === "biting") this.word("CHOMP", p.x, p.z, { row: p.row, y: 1.34 });
  }

  _stepPool(pool, dt) {
    const items = pool.items;
    for (let i = 0; i < items.length; i++) {
      const it = items[i];
      if (!it.active) continue;
      it.life -= dt;
      if (it.life <= 0) {
        it.active = false;
        it.o.visible = false;
        pool.free.push(it);
        continue;
      }
      const t = it.life / it.maxLife; // 1 at birth -> 0 at death
      let size;

      if (it.mode === MODE_HOMING) {
        // Accelerating homing curve: slow lift, then a snap to the counter.
        const k = 1 - t;
        const pull = 1 - Math.exp(-(3.5 + 16 * k * k) * dt);
        it.x += (it.tx - it.x) * pull;
        it.y += (it.ty - it.y) * pull;
        it.z += (it.tz - it.z) * pull;
        it.rot += it.spin * dt;
        size = it.size1 + (it.size0 - it.size1) * t * t;
        it.m.opacity = it.opacity * Math.min(1, t * 2.6);
      } else if (it.mode === MODE_FLASH) {
        // Fast inflation: 1 - (1-t)^3 reads as a real pop.
        const e = 1 - (1 - t) * (1 - t) * (1 - t);
        size = it.size0 + (it.size1 - it.size0) * e;
        it.m.opacity = it.opacity * t * t;
        it.x += it.vx * dt;
        it.y += it.vy * dt;
        it.z += it.vz * dt;
      } else if (it.mode === MODE_SMOKE) {
        it.vy += it.ay * dt;
        it.vx += it.vx * -it.drag * dt;
        it.vz += it.vz * -it.drag * dt;
        it.x += it.vx * dt;
        it.y += it.vy * dt;
        it.z += it.vz * dt;
        it.rot += it.spin * dt;
        size = it.size0 + (it.size1 - it.size0) * (1 - t * t);
        const fade = t < 0.25 ? t / 0.25 : 1;
        it.m.opacity = it.opacity * fade * Math.pow(t, 0.7);
      } else {
        it.vx += it.ax * dt;
        it.vy += it.ay * dt;
        it.vz += it.az * dt;
        if (it.drag > 0) {
          const f = Math.exp(-it.drag * dt);
          it.vx *= f;
          it.vy *= f;
          it.vz *= f;
        }
        it.x += it.vx * dt;
        it.y += it.vy * dt;
        it.z += it.vz * dt;
        if (it.spin > 0) it.rot += it.spin * dt;
        size = it.size1 + (it.size0 - it.size1) * t;
        const fade = t < 0.3 ? t / 0.3 : 1;
        it.m.opacity = it.opacity * fade;
      }

      if (size <= 0.0015) {
        it.active = false;
        it.o.visible = false;
        pool.free.push(it);
        continue;
      }

      it.o.position.set(it.x, it.y, it.z);
      it.o.scale.set(size, size, 1);
      if (it.spin > 0) it.m.rotation = it.rot;
    }
  }

  _stepChill(dt) {
    const items = this.chill.items;
    for (let i = 0; i < items.length; i++) {
      const it = items[i];
      if (!it.active) continue;
      const z = it.zombie;
      // Hold while the zombie lives and stays slowed; drop the moment it does not.
      if (!z || z.dead || z.escaped || !(z.slowTimer > 0)) {
        it.active = false;
        it.o.visible = false;
        it.zombie = null;
        this.chill.free.push(it);
        continue;
      }
      it.age += dt;
      const g = z.group?.position;
      const zx = g ? g.x : z.x;
      const zz = g ? g.z : z.z;
      const pulse = 0.94 + 0.06 * Math.sin(it.age * 4.2);
      if (it.m.map === this.frost) {
        // Sized to the body, not to the lane: a cocoon wider than the zombie
        // reads as fog, and it is the zombie that is supposed to be frozen.
        it.o.position.set(zx, 0.84, zz);
        it.o.scale.set(0.64 * pulse, 1.06 * pulse, 1);
        it.m.opacity = 0.34 + 0.08 * Math.sin(it.age * 2.4);
      } else {
        const a = it.age * 2.1;
        it.o.position.set(zx + Math.cos(a) * 0.34, 1.08 + Math.sin(a * 1.7) * 0.12, zz + Math.sin(a) * 0.3);
        it.o.scale.set(0.2, 0.2, 1);
        const tw = 0.5 + 0.5 * Math.sin(it.age * 9);
        it.m.opacity = 0.2 + 0.5 * tw * tw;
        it.m.rotation = a;
      }
    }
  }

  _stepLights(dt) {
    for (let i = 0; i < this.lights.length; i++) {
      const e = this.lights[i];
      if (e.life <= 0) continue;
      e.life -= dt;
      if (e.life <= 0) {
        e.l.visible = false;
        e.l.intensity = 0;
        continue;
      }
      const t = e.life / e.maxLife;
      e.l.intensity = e.peak * t * t;
    }
  }

  /* ---------------------------------------------------------------- */
  /* introspection (used by the combat scenario)                       */
  /* ---------------------------------------------------------------- */

  get stats() {
    let live = 0;
    for (let i = 0; i < this.sprites.items.length; i++) if (this.sprites.items[i].active) live++;
    let decals = 0;
    for (let i = 0; i < this.flats.items.length; i++) if (this.flats.items[i].active) decals++;
    let scuffs = 0;
    for (let i = 0; i < this.scuffs.items.length; i++) if (this.scuffs.items[i].active) scuffs++;
    let chills = 0;
    for (let i = 0; i < this.chill.items.length; i++) {
      const it = this.chill.items[i];
      if (it.active && it.isShell) chills++;
    }
    let words = 0;
    for (let i = 0; i < this.words.items.length; i++) if (this.words.items[i].active) words++;
    let squashes = 0;
    for (let i = 0; i < this.squash.items.length; i++) if (this.squash.items[i].active) squashes++;
    let reactions = 0;
    for (let i = 0; i < this.reacts.length; i++) if (this.reacts[i].active) reactions++;
    return {
      particles: live,
      decals,
      scuffs,
      chilled: chills,
      words,
      squashes,
      reactions,
      enabled: this.enabled,
      shake: +this.shakeAmount.toFixed(3),
    };
  }
}

const EXPLOSION_PALETTE = {
  // `debris` used to be a dark red-brown (0x7a2b18 and friends), which is
  // invisible for the ~0.9s it takes to land against a lawn the blast has just
  // lit to near-white. Lifted until the chunks actually read in the air.
  cherry: {
    core: 0xfff0c0, mid: 0xff7a2f, ring: 0xffb45a,
    debris: 0xa8542a, ember: 0xffb347, light: 0xffa040,
  },
  jalapeno: {
    core: 0xfff6d0, mid: 0xff5a1e, ring: 0xff8a2b,
    debris: 0xb04a20, ember: 0xffc03a, light: 0xff7a20,
  },
  squash: {
    core: 0xffffff, mid: 0xd8e6a0, ring: 0xc9dd8a,
    debris: 0x76924a, ember: 0xe8f0b0, light: 0xdfe8a0,
  },
  mine: {
    core: 0xffffff, mid: 0xffb03a, ring: 0xffd06a,
    debris: 0x5c4630, ember: 0xffd06a, light: 0xffa030,
  },
};

export default Fx;