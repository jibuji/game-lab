/**
 * Same-origin R2 asset route: GET /assets/<key> -> GAME_ASSETS bucket.
 *
 * Game media lives in R2, not in the Pages deploy payload. Serving it through
 * this function keeps assets same-origin with the hub and the games: no CORS
 * rules to maintain, no third hostname, edge-cached like any static path.
 *
 * Bucket layout mirrors the old OSS prefix with `game-lab/` stripped:
 *   spirehold/assets/generated/*.png
 *   bounce-hero/public/{cdn,fonts}/**
 *   tank-rally/assets/**   (future — files don't exist yet)
 *
 * Games build their URLs from base + relative path, e.g.
 *   /assets/spirehold/           + assets/generated/card-bolt.png
 *   /assets/bounce-hero/public   + /cdn/moodboard-toon-vibrant/sfx-x.mp3
 */
export async function onRequestGet({ params, env }) {
  const key = params.path.join("/");
  const obj = await env.GAME_ASSETS.get(key);
  if (!obj) return new Response("asset not found: " + key, { status: 404 });

  const headers = new Headers();
  obj.writeHttpMetadata(headers);
  headers.set("etag", obj.httpEtag);
  // 1 day: sprite/music filenames are stable keys, not content hashes, so a
  // re-upload should propagate within a day. (bounce-hero value.*.png hashes
  // would allow immutable, but one rule for the whole prefix is simpler.)
  headers.set("cache-control", "public, max-age=86400");
  return new Response(obj.body, { headers });
}
