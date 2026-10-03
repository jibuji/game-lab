/**
 * Where the media lives.
 *
 * Nothing under `assets/` is in this repository — it is a text-first game and a
 * git repository is the wrong home for 40-odd mp3s and a texture set. The tree
 * still *names* those paths (`world.assets.yaml`, `runtime/builtins/audio.js`),
 * and this is the one place that turns a tree path into something fetch() and
 * THREE.TextureLoader accept.
 *
 * By default they resolve against OSS:
 *
 *     https://pub-static1.oss-cn-qingdao.aliyuncs.com/game-lab/tank-rally/assets/...
 *
 * Set VITE_ASSET_BASE to serve them from somewhere else — a local mirror while
 * offline, a CDN, a different bucket. Set it to "/" and you are back to the web
 * root, which is what you want when you have dropped real files into `assets/`
 * and are serving them with vite.
 *
 * A missing file is never an error at either end: a silent sound is silent, and
 * a missing texture falls back to the material's flat colour. That tolerance is
 * the whole reason media can live off-box.
 */

const DEFAULT_BASE =
  'https://pub-static1.oss-cn-qingdao.aliyuncs.com/game-lab/tank-rally/';

const base = (import.meta.env?.VITE_ASSET_BASE ?? DEFAULT_BASE).replace(/\/*$/, '/');

/** One tree path (`assets/audio/clip.mp3`) to one absolute URL. */
export function assetUrl(path) {
  return base + String(path).replace(/^\/+/, '');
}

export const ASSET_BASE = base;
