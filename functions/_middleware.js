const CANONICAL_HOST = "tot.hk";
const REDIRECT_HOSTS = new Set([
  "www.tot.hk",
  "game.youme.xin",
  "game-lab-4cg.pages.dev",
]);

const LEGACY_GAMES = [
  ["/games/qq-speed", "/games/drift-circuit"],
  ["/games/cf-transport-ship", "/games/cargo-deck"],
  ["/games/xingyun-moba", "/games/heroes-rise"],
];

const CLEAN_HTML_RE = /^\/(?:(en\/)?(about|contact|terms|privacy))\.html$/;
const SLASH_DIRS = new Set(["/en", "/guides", "/en/guides", "/articles", "/en/articles"]);
const REDIRECT_STATUSES = new Set([301, 302, 303, 307, 308]);

export async function onRequest(context) {
  const { request } = context;
  const url = new URL(request.url);
  const host = url.hostname.toLowerCase();
  const isApi = url.pathname.startsWith("/api/");

  if (!isApi) {
    let targetPath = url.pathname;

    for (const [oldPrefix, newPrefix] of LEGACY_GAMES) {
      if (targetPath === oldPrefix) {
        targetPath = `${newPrefix}/`;
        break;
      }
      if (targetPath.startsWith(`${oldPrefix}/`)) {
        targetPath = newPrefix + targetPath.slice(oldPrefix.length);
        break;
      }
    }

    const cleanMatch = CLEAN_HTML_RE.exec(targetPath);
    if (cleanMatch) {
      targetPath = `/${cleanMatch[1] ?? ""}${cleanMatch[2]}`;
    } else if (SLASH_DIRS.has(targetPath)) {
      targetPath = `${targetPath}/`;
    }

    const needHostRedirect = REDIRECT_HOSTS.has(host);
    if (needHostRedirect || targetPath !== url.pathname) {
      if (needHostRedirect) {
        url.protocol = "https:";
        url.hostname = CANONICAL_HOST;
        url.port = "";
      }
      url.pathname = targetPath;
      return Response.redirect(url.toString(), 301);
    }
  }

  const isExplicit404 = url.pathname === "/404" || url.pathname === "/404.html";
  const isPreviewHost = host.endsWith(".pages.dev");

  let res = await context.next();
  if (isExplicit404 && (REDIRECT_STATUSES.has(res.status) || res.status === 304)) {
    const fallbackUrl = new URL(url);
    fallbackUrl.pathname = "/404";
    // Strip conditional headers (If-None-Match / If-Modified-Since) so ASSETS
    // always returns the full 404 body rather than an empty-body 304.
    const cleanReq = new Request(fallbackUrl.toString(), {
      method: request.method === "HEAD" ? "HEAD" : "GET",
    });
    const assetFetch = context.env?.ASSETS?.fetch
      ? context.env.ASSETS.fetch(cleanReq)
      : null;
    res = assetFetch ? await assetFetch : new Response("Not Found", {
      status: 404,
      headers: { "content-type": "text/plain; charset=utf-8" },
    });
  }

  if (!isExplicit404 && !isPreviewHost) return res;

  const headers = new Headers(res.headers);
  headers.set("X-Robots-Tag", "noindex");
  headers.delete("Location");
  return new Response(res.body, {
    status: isExplicit404 ? 404 : res.status,
    statusText: isExplicit404 ? "Not Found" : res.statusText,
    headers,
  });
}
